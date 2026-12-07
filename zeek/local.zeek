##! HydroSim — Zeek site-config voor Modbus-monitoring
##! Draait met host-capture op de plc_network-bridge (zie docker-compose.snippet.yaml).

# Log als JSON met ISO8601-tijd, zodat Data Prepper / OpenSearch er @timestamp uit haalt.
redef LogAscii::use_json = T;
redef LogAscii::json_timestamps = JSON::TS_ISO8601;

# Schrijf naar de gemounte map.
redef Log::default_logdir = "/logs";

# De Modbus-analyzer (base/protocols/modbus) is standaard geladen en logt modbus.log
# voor TCP/502-verkeer: tijd, uid, bron/doel-host+poort, en de functiecode (bv.
# WRITE_SINGLE_COIL / WRITE_MULTIPLE_COILS).
#
# Optioneel (gedetailleerde coil-adressen/waarden): laad het track-memmap beleid.
# @load policy/protocols/modbus/track-memmap

# --- Schijfbesparing: beperk modbus.log tot de detectie-relevante events ---
# Zonder dit groeit modbus.log ~9 GB/dag door de baseline-writes van de simulator.
# We loggen alleen WRITE-commando's van een bron BUITEN de allowlist
# (plc-sim 172.21.0.10, scadalts 172.21.0.8) — precies de afwijkingen die D03 nodig heeft.
# READ-polls en de legitieme baseline-writes komen zo niet meer op schijf.
# Moderne Zeek: filter via de policy-hook van de modbus-logstream.
# 'break' veto't het loggen van dit record. We loggen dus ALLEEN WRITE-commando's
# van een bron BUITEN de allowlist (plc-sim 172.21.0.10, scadalts 172.21.0.8).
hook Modbus::log_policy(rec: Modbus::Info, id: Log::ID, filter: Log::Filter)
	{
	if ( ! rec?$func || /WRITE/ !in rec$func )
		break;
	if ( rec$id$orig_h == 172.21.0.10 || rec$id$orig_h == 172.21.0.9 || rec$id$orig_h == 172.21.0.8 )
		break;
	}
