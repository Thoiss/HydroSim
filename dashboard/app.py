#!/usr/bin/env python3
"""HydroSim OT-dashboard — server-side proxy naar OpenSearch.

Serveert de statische dashboardpagina + een read-only /api/state.
De OpenSearch-credentials blijven op de server (uit env) en komen NOOIT in de
browserpagina. De pagina doet alleen een same-origin fetch naar /api/state.

Geen write-acties: uitsluitend _search-queries (monitoring blijft passief).
"""
import os
import time

import requests
import urllib3
from flask import Flask, jsonify, send_from_directory

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

OS_URL = os.getenv("OPENSEARCH_URL", "https://opensearch-node1:9200")
OS_USER = os.getenv("OPENSEARCH_USER", "admin")
OS_PASS = os.getenv("OPENSEARCH_PASS", "")
EPANET_INDEX = os.getenv("EPANET_INDEX", "epanet_logs")
ALERTS_INDEX = os.getenv("ALERTS_INDEX", ".opendistro-alerting-alerts")
WINDOW = os.getenv("STATE_WINDOW", "now-5m")  # laatste waarde per device binnen dit venster
PORT = int(os.getenv("PORT", "8089"))

# Lookup monitor_name -> {code, titel, MITRE-techniek, ernst}. De namen komen 1-op-1
# uit de alerting-config (_plugins/_alerting/monitors). Pas gerust technieken aan je
# Detectiecatalogus aan. Onbekende monitors vallen terug op _map_monitor().
MONITOR_MAP = {
    "D03 Ongeautoriseerde Modbus coil-write":
        {"code": "D03", "title": "Ongeautoriseerde Modbus coil-write", "technique": "T0855", "severity": "critical"},
    "D04a — EPANET abnormaal veel pompen AAN":
        {"code": "D04a", "title": "Abnormaal veel pompen AAN", "technique": "T0831", "severity": "critical"},
    "D04b - EPANET pompen actief in te veel zones tegelijk":
        {"code": "D04b", "title": "Pompen actief in te veel zones", "technique": "T0831", "severity": "critical"},
    "D02c — ScadaLTS SQLi-indicator":
        {"code": "D02c", "title": "ScadaLTS SQLi-indicator", "technique": "T0819", "severity": "critical"},
    "D05a — MQTT geweigerd certificaat":
        {"code": "D05a", "title": "MQTT geweigerd certificaat", "technique": "T0886", "severity": "warning"},
    "D07 — Monitoring bron stilgevallen (epanet_logs)":
        {"code": "D07", "title": "Monitoring-bron stilgevallen", "technique": "T0814", "severity": "warning"},
}


def _map_monitor(name: str) -> dict:
    if name in MONITOR_MAP:
        return MONITOR_MAP[name]
    # Fallback voor een onbekende/nieuwe monitor: eerste token als code, rest als titel.
    raw = (name or "ALERT").replace("—", "-")
    head, _, tail = raw.partition("-")
    code = (head.strip().split() or ["ALERT"])[0]
    return {"code": code, "title": (tail.strip() or raw.strip()), "technique": "", "severity": "warning"}


app = Flask(__name__, static_folder=None)

_sess = requests.Session()
_sess.auth = (OS_USER, OS_PASS)
_sess.verify = False


def _search(index: str, body: dict) -> dict:
    r = _sess.post(f"{OS_URL}/{index}/_search", json=body, timeout=8)
    r.raise_for_status()
    return r.json()


def process_state():
    """Laatste waarde per device, gegroepeerd per dtype (PUMP/TCV/TANK/METER)."""
    body = {
        "size": 0,
        "query": {"range": {"@timestamp": {"gte": WINDOW}}},
        "aggs": {
            "per_type": {
                "terms": {"field": "dtype.keyword", "size": 10},
                "aggs": {
                    "per_device": {
                        "terms": {"field": "device.keyword", "size": 200},
                        "aggs": {
                            "latest": {
                                "top_hits": {
                                    "size": 1,
                                    "sort": [{"@timestamp": {"order": "desc"}}],
                                    "_source": ["value", "fvalue", "state", "metric", "@timestamp"],
                                }
                            }
                        },
                    }
                },
            }
        },
    }
    res = _search(EPANET_INDEX, body)
    pumps, valves, tanks, flow = {}, {}, {}, {}
    newest = None
    for t in res.get("aggregations", {}).get("per_type", {}).get("buckets", []):
        dtype = t["key"]
        for d in t["per_device"]["buckets"]:
            dev = d["key"]
            src = d["latest"]["hits"]["hits"][0]["_source"]
            ts = src.get("@timestamp")
            if ts and (newest is None or ts > newest):
                newest = ts
            if dtype == "PUMP":
                pumps[dev] = int(src.get("value", 0) or 0)
            elif dtype == "TCV":
                valves[dev] = src.get("state", "DICHT")
            elif dtype == "TANK":
                tanks[dev] = src.get("fvalue")
            elif dtype == "METER":
                flow[dev] = src.get("fvalue")
    return pumps, valves, tanks, flow, newest


# Alerts komen via de Alerting-plugin-API, NIET via een directe _search: de
# .opendistro-alerting-* indices zijn beschermde system-indices en geven bij een
# directe _search 0 hits terug (ook voor admin). De plugin-API leest er wél
# geautoriseerd doorheen. We tonen lopende alerts (ACTIVE + ACKNOWLEDGED).
ALERT_STATES_SHOWN = {"ACTIVE", "ACKNOWLEDGED"}


def alerts_state():
    """Lopende alerts via GET _plugins/_alerting/monitors/alerts, gemapt via MONITOR_MAP."""
    try:
        r = _sess.get(
            f"{OS_URL}/_plugins/_alerting/monitors/alerts",
            params={"alertState": "ALL", "size": 50, "sortString": "start_time", "sortOrder": "desc"},
            timeout=8,
        )
        r.raise_for_status()
        out = []
        for a in r.json().get("alerts", []):
            if a.get("state") not in ALERT_STATES_SHOWN:
                continue
            name = a.get("monitor_name")
            m = _map_monitor(name)
            sev = m["severity"]
            if name not in MONITOR_MAP:  # onbekende monitor → ernst uit numerieke severity (1=hoogst)
                sev = "critical" if str(a.get("severity")) in ("1", "2") else "warning"
            st = a.get("start_time")
            ts = (
                time.strftime("%H:%M:%S", time.localtime(st / 1000))
                if isinstance(st, (int, float))
                else ""
            )
            out.append(
                {
                    "code": m["code"],
                    "severity": sev,
                    "zone": None,  # alert-doc bevat de zone niet; later evt. uit de monitor-context
                    "title": m["title"],
                    "detail": a.get("trigger_name", ""),
                    "technique": m["technique"],
                    "ts": ts,
                }
            )
        return out
    except Exception:
        return []  # plugin-API onbereikbaar → geen alerts (dashboard blijft werken)


@app.route("/api/state")
def api_state():
    try:
        pumps, valves, tanks, flow, newest = process_state()
    except Exception as e:  # noqa: BLE001 — endpoint mag nooit 500'en voor de UI
        return jsonify({"error": str(e)}), 502
    return jsonify(
        {
            "pumps": pumps,
            "valves": valves,
            "tanks": tanks,
            "flow": flow,
            "alerts": alerts_state(),
            "ts": newest,
        }
    )


@app.route("/")
def index():
    return send_from_directory("static", "index.html")


@app.route("/healthz")
def healthz():
    return "ok", 200


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=PORT)
