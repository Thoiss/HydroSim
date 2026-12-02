import base64
import hashlib
import json
import os
import ssl
import subprocess
import urllib.request
from datetime import datetime, timezone

OS_URL = os.getenv("OPENSEARCH_URL", "https://opensearch-node1:9200")
OS_USER = os.getenv("OPENSEARCH_USER", "admin")
OS_PASS = os.getenv("OPENSEARCH_PASSWORD", "")
IMAGES = [s.strip() for s in os.getenv("SCAN_IMAGES", "").split(",") if s.strip()]
SEV = os.getenv("SCAN_SEVERITIES", "CRITICAL,HIGH")
REPO = os.getenv("REPO_PATH", "/repo")

_SSL = ssl.create_default_context()
_SSL.check_hostname = False
_SSL.verify_mode = ssl.CERT_NONE
_AUTH = "Basic " + base64.b64encode(f"{OS_USER}:{OS_PASS}".encode()).decode()
RUN_TS = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")


def log(m):
    print(f"[scanner] {m}", flush=True)


def trivy(args):
    try:
        out = subprocess.run(["trivy"] + args, capture_output=True, text=True, timeout=1800)
        if out.returncode != 0:
            log(f"WARN trivy {args[:2]} rc={out.returncode}: {out.stderr[:300]}")
        return json.loads(out.stdout) if out.stdout.strip() else {}
    except Exception as e:  # noqa: BLE001
        log(f"WARN trivy {args[:2]} mislukt: {e}")
        return {}


def _id(*parts):
    return hashlib.sha1("|".join(p or "" for p in parts).encode()).hexdigest()


def bulk(index, docs):
    if not docs:
        log(f"geen bevindingen voor {index}")
        return
    body = ""
    for d in docs:
        doc_id = d.pop("_id")
        body += json.dumps({"index": {"_index": index, "_id": doc_id}}) + "\n" + json.dumps(d) + "\n"
    req = urllib.request.Request(
        f"{OS_URL}/_bulk", data=body.encode(), method="POST",
        headers={"Content-Type": "application/x-ndjson", "Authorization": _AUTH},
    )
    try:
        with urllib.request.urlopen(req, context=_SSL, timeout=60) as r:
            res = json.loads(r.read())
            if res.get("errors"):
                log(f"WARN bulk {index} meldde fouten: {json.dumps(res)[:300]}")
            else:
                log(f"{len(docs)} bevinding(en) -> {index}")
    except Exception as e:  # noqa: BLE001
        log(f"WARN bulk naar {index} mislukt: {e}")


def scan_images():
    docs = []
    for img in IMAGES:
        log(f"image-scan: {img}")
        data = trivy(["image", "-q", "--scanners", "vuln", "--severity", SEV, "-f", "json", img])
        for res in data.get("Results", []):
            for v in (res.get("Vulnerabilities") or []):
                docs.append({
                    "_id": _id("vuln", img, v.get("VulnerabilityID"), v.get("PkgName")),
                    "@timestamp": RUN_TS, "scan_id": RUN_TS, "scan_type": "image-vuln",
                    "image": img, "target": res.get("Target", ""),
                    "vuln_id": v.get("VulnerabilityID"), "pkg": v.get("PkgName"),
                    "installed_version": v.get("InstalledVersion"),
                    "fixed_version": v.get("FixedVersion", ""),
                    "severity": v.get("Severity"), "title": (v.get("Title") or "")[:300],
                    "url": v.get("PrimaryURL", ""),
                })
    bulk("sec_vuln", docs)


def scan_config():
    log(f"config-scan: {REPO}")
    data = trivy(["config", "-q", "-f", "json", REPO])
    docs = []
    for res in data.get("Results", []):
        for mc in (res.get("Misconfigurations") or []):
            if mc.get("Status") != "FAIL":
                continue
            docs.append({
                "_id": _id("sca", res.get("Target", ""), mc.get("ID")),
                "@timestamp": RUN_TS, "scan_id": RUN_TS, "scan_type": "config",
                "target": res.get("Target", ""), "check_id": mc.get("ID"),
                "severity": mc.get("Severity"), "title": (mc.get("Title") or "")[:300],
                "message": (mc.get("Message") or "")[:500],
                "resolution": (mc.get("Resolution") or "")[:300],
            })
    bulk("sec_sca", docs)


def main():
    if not OS_PASS:
        log("LET OP: geen OPENSEARCH_PASSWORD gezet.")
    log(f"start run {RUN_TS} · images={len(IMAGES)} · severities={SEV}")
    if IMAGES:
        scan_images()
    scan_config()
    log("klaar")


if __name__ == "__main__":
    main()
