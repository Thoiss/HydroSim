// HydroSim PERA viewer - architectuurdata: componenten, netwerksegmentatie, monitoring, bronnen.

// ---------------- Componentdocumentatie ----------------
// `node` koppelt aan de knoop/knopen in de PERA-plaat (data-node).
const COMPONENTS = [
  { id: 'website', node: ['website'], name: 'Website / wiki', icon: '🌐', level: 3, net: ['intranet', 'database'], ports: '80 → 80 (host)', image: 'hydrosim-website (build)',
    role: 'PHP 8.3 + Apache. Bewust kwetsbaar gemaakte wiki die als educatief startpunt van de aanvalsketen dient. Deelt de MySQL-gebruikerstabel met ScadaLTS.',
    config: 'website/ · website-deploy/Dockerfile · website-deploy/php.ini',
    facts: ['Entry-point op host :80', 'Bevat een chatbot-relay (chat-proxy.php) naar Anthropic', 'Diagnostics-/api_test-endpoints lekken env en sessie', 'Deelt DB-netwerk en gebruikerstabel met ScadaLTS'],
    docs: 'https://github.com/Thoiss/HydroSim/tree/main/website' },
  { id: 'scada', node: ['scada'], name: 'ScadaLTS (SCADA / HMI)', icon: '🖥️', level: 2, net: ['intranet', 'database', 'plc_network'], ports: '8081 → 8080 (host)', image: 'scadalts/scadalts:v2.7.5.2',
    role: 'Bedienings- en visualisatielaag van het gesimuleerde waternet. Operators zien proceswaarden en alarmen en sturen commando\'s. Zit tegelijk in intranet, database én plc_network en vormt daarmee de IT↔OT-brug.',
    config: 'scadalts/ · HydroSimV*.zip (handmatige import)',
    facts: ['Draait v2.7.5.2 (CVE-2023-33472 van toepassing)', 'Brugt drie Docker-netwerken — geen DMZ', 'Deelt de MySQL-gebruikerstabel met de website', 'HMI-waarden/alarmen manipuleerbaar na admin'],
    docs: 'https://github.com/Thoiss/HydroSim/blob/main/docs/scadalts.md' },
  { id: 'plc', node: ['plc0', 'plc1', 'plc2', 'plc3', 'plc4'], name: 'OpenPLC (zones 0–4)', icon: '🎛️', level: 1, net: ['plc_network'], ports: '8082–8086 → 8080 (web) · 5022–5026 → 502 (Modbus)', image: 'openplc (build, per zone)',
    role: 'Vijf OpenPLC-containers die elk een PLC simuleren op een 50ms-taak. Zone 0 regelt 4 pompen en 9 kleppen (watertanks); zones 1–4 elk 1 pomp en 2 kleppen (woonwijken). Veiligheidsinterlock: als Valve0 dicht is, wordt de pompopdracht geforceerd uit.',
    config: 'openplc/zone_0.st … zone_4.st · openplc/Dockerfile',
    facts: ['Outputs volgen command-bits: Pump_Run := Pump_Cmd', 'Modbus-coils/registers host-gepubliceerd (5022–5026)', 'Web-UI :8082–8086 (logic-upload mogelijk)', 'OpenPLC-logs via fluentd-driver → Fluent Bit'],
    docs: 'https://github.com/Thoiss/HydroSim/blob/main/docs/openplc.md' },
  { id: 'epanet', node: ['epanet'], name: 'EPANET (digitale twin)', icon: '💧', level: 0, net: ['plc_network'], ports: '— (geen host-poort)', image: 'epanet (build)',
    role: 'Hydraulische simulatie (epyt) van het waterdistributienet: reservoir, pompen, tanks, kleppen, leidingen en woonwijken. Leest PLC-coils, past ze toe op het model, zet een hydraulische stap en schrijft telemetrie (druk, flow, klepstand) terug naar de PLC-registers en naar MQTT.',
    config: 'epanet/app/epanet.py · scenario.inp',
    facts: ['Main loop: read_plc → set_node/link → stap → write_plc → MQTT', 'Zones z0..z4 via Modbus-clients', 'Publiceert snapshots naar MQTT (TLS)', 'tls_insecure_set(True) → verifieert broker-cert niet (HS-33)'],
    docs: 'https://github.com/Thoiss/HydroSim/blob/main/docs/epanet.md' },
  { id: 'mqtt', node: ['mqtt'], name: 'Mosquitto (MQTT/TLS)', icon: '📡', level: 3, net: ['(compose-default)'], ports: '8883 → 8883 (host)', image: 'eclipse-mosquitto:2',
    role: 'Beveiligde koppeling (mutual TLS, poort 8883) van de simulatie naar een eventuele fysieke opstelling. Transportconfig is op zich goed; de PKI eromheen is zwak (HS-31..HS-34).',
    config: 'mqtt/conf/mosquitto.conf · mqtt/certs/** · mqtt/generate_*.sh',
    facts: ['require_certificate, allow_anonymous false, use_identity_as_username', 'Geen acl_file → elke client op alle topics (HS-34)', 'CA-key wereldleesbaar + in epanet-container gemount (HS-31)', 'Geen expliciet Docker-netwerk in compose'],
    docs: 'https://github.com/Thoiss/HydroSim/blob/main/docs/mqtt.md' },
  { id: 'db', node: ['db'], name: 'MySQL-database', icon: '🗄️', level: 3, net: ['database'], ports: '3307 → 3306 (host)', image: 'mysql/mysql-server:8.0.32',
    role: 'Gedeelde gebruikers- en configuratiedatabase van ScadaLTS en de website. De gedeelde gebruikerstabel is de brug tussen website-identiteiten en SCADA-identiteiten.',
    config: 'docker-compose.yaml (database) · my.cnf',
    facts: ['root/root voor alle accounts (HS-26)', 'Host-poort 3307, bind 0.0.0.0', 'webapp/waterdb-credential (practicum)', 'Adminer in de webroot (HS-12)'],
    docs: 'https://github.com/Thoiss/HydroSim/blob/main/docs/scadalts.md' },
  { id: 'fluent', node: ['fluent'], name: 'Fluent Bit', icon: '📥', level: 3, net: ['opensearch-net'], ports: '24224 → 24224 (host)', image: 'fluent-bit (build)',
    role: 'Logcollector. Ontvangt OpenPLC-events via de fluentd-driver (24224) en leest mounts van ScadaLTS/Tomcat, EPANET, Mosquitto en Zeek. Stuurt genormaliseerde events door naar Data Prepper.',
    config: 'fluent-bit/fluent-bit.conf · docker-compose.yaml (volumes)',
    facts: ['Mounts: scadalts/tomcat_log, epanet/app, mqtt/log, zeek/logs', 'Ontvangt openplc.zone0..4 via fluentd', 'Draait als user 0:0', 'Buffer op fluent-bit-buffer-volume'],
    docs: 'https://github.com/Thoiss/HydroSim/blob/main/docs/opensearch.md' },
  { id: 'prep', node: ['prep'], name: 'Data Prepper', icon: '🔀', level: 3, net: ['opensearch-net'], ports: '2021/2022 → (host)', image: 'data-prepper (build)',
    role: 'Transformeert en indexeert de logstroom richting OpenSearch.',
    config: 'opensearch/ · docker-compose.yaml (data-prepper)',
    facts: ['Ontvangt van Fluent Bit', 'Indexeert naar OpenSearch', 'Poorten 2021/2022 host-exposed'],
    docs: 'https://github.com/Thoiss/HydroSim/blob/main/docs/opensearch.md' },
  { id: 'search', node: ['search'], name: 'OpenSearch', icon: '🔎', level: 3, net: ['opensearch-net'], ports: '9200/9600 → (host)', image: 'opensearchproject/opensearch:latest',
    role: 'Index- en zoekmachine voor alle logging; de datastore van het blue team.',
    config: 'opensearch/opensearch.env · docker-compose.yaml',
    facts: ['admin:Patat123! (HS-24)', 'SSL-verificatie none, security-plugin uit', ':latest (ongepind, HS-30)', '9200/9600 host-exposed'],
    docs: 'https://github.com/Thoiss/HydroSim/blob/main/docs/opensearch.md' },
  { id: 'dash', node: ['dash'], name: 'OpenSearch Dashboards', icon: '📊', level: 3, net: ['opensearch-net'], ports: '5601 → 5601 (host)', image: 'opensearch-dashboards:latest',
    role: 'Visuele loganalyse en (met Alerting) de plek voor detectiemonitors en dashboards.',
    config: 'docker-compose.yaml (opensearch-dashboards)',
    facts: ['Index patterns: apache*, epanet_logs*', 'DISABLE_SECURITY_DASHBOARDS_PLUGIN=true', 'Host-poort 5601'],
    docs: 'https://github.com/Thoiss/HydroSim/blob/main/docs/opensearch.md' },
  { id: 'zeek', node: [], name: 'Zeek (Modbus-sniffer)', icon: '🐝', level: 2, net: ['host (br-… bridge)'], ports: '— (network_mode: host)', image: 'zeek/zeek:latest',
    role: 'Passieve netwerksensor die het plc_network-bridgeverkeer afluistert en Modbus-events logt (grondslag voor OT-detectie, o.a. register-writes).',
    config: 'zeek/local.zeek · zeek/logs/',
    facts: ['NET_ADMIN/NET_RAW, host-capture', 'Logt naar zeek/logs → Fluent Bit', 'Modbus-policy filtert ruis', 'Basis voor D-02/D-09 (register-writes)'],
    docs: 'https://github.com/Thoiss/HydroSim/tree/main/zeek' },
  { id: 'hardware', node: ['hardware'], name: 'Fysieke koppeling (gedocumenteerd)', icon: '🔌', level: 0, net: ['— (MQTT)'], ports: '—', image: '—',
    role: 'MQTT JSON → Raspberry Pi → Modbus → fysieke PLC en watermodel. Aanwezigheid in de draaiende opstelling is niet live aangetoond.',
    config: 'README (fysieke hardware)',
    facts: ['Raspberry Pi vertaalt JSON → Modbus', 'Geen vast IP/poort in de compose', 'Optioneel demonstratiemodel'],
    docs: 'https://github.com/Thoiss/HydroSim#physical-hardware' }
];
// SVG-knoop -> component-id
const NODE_TO_COMPONENT = { website: 'website', scada: 'scada', db: 'db', mqtt: 'mqtt', epanet: 'epanet',
  fluent: 'fluent', prep: 'prep', search: 'search', dash: 'dash', hardware: 'hardware',
  plc0: 'plc', plc1: 'plc', plc2: 'plc', plc3: 'plc', plc4: 'plc' };

// ---------------- Netwerksegmentatie (huidig vs. verbeterd) ----------------
// Bron voor het doelbeeld: NIST SP 800-82 Rev.3 (zones & conduits, IT/OT-DMZ) en
// IEC 62443-3-3 (zone/conduit-model), aangevuld met NCSC OT secure connectivity en CISA OT-mitigaties.
const NETWORK = {
  current: {
    title: 'Huidige opstelling — platte, gedeelde Docker-netwerken',
    zones: [
      { id: 'intranet', label: 'intranet', kind: 'it', items: ['Website :80', 'ScadaLTS'] },
      { id: 'database', label: 'database', kind: 'data', items: ['MySQL :3307', 'Website', 'ScadaLTS'] },
      { id: 'plc', label: 'plc_network', kind: 'ot', items: ['ScadaLTS', 'OpenPLC 0–4', 'EPANET', 'Modbus 5022–26'] },
      { id: 'osnet', label: 'opensearch-net', kind: 'mon', items: ['Fluent Bit', 'Data Prepper', 'OpenSearch', 'Dashboards'] }
    ],
    problems: [
      ['Geen IT/OT-DMZ', 'Er is geen enkele gateway, reverse proxy of jump host tussen externe/IT-toegang en de OT-diensten. Verkeer gaat rechtstreeks de omgeving in. NIST SP 800-82r3 schrijft juist een DMZ op niveau 3,5 voor.'],
      ['ScadaLTS overbrugt drie zones', 'ScadaLTS zit tegelijk in intranet, database én plc_network. Eén gecompromitteerde HMI geeft daarmee een directe route van IT naar de Modbus-laag — precies de conduit die een zonemodel wil vermijden.'],
      ['OT-poorten op de host gepubliceerd', 'Modbus (5022–5026), de PLC-web-UIs (8082–8086) en MySQL (3307) staan rechtstreeks op de Docker-host. Een aanvaller op het hostnetwerk bereikt de OT-laag zonder ook maar één barrière te passeren.'],
      ['Gedeelde vertrouwensrelaties', 'De website heeft het database-netwerk en de gebruikerstabel gedeeld met ScadaLTS. Een webcompromittering raakt daardoor direct de centrale database en indirect de OT-laag.'],
      ['Onversleutelde conduits', 'Modbus, HTTP en de DB-verbinding zijn onversleuteld/ongeauthenticeerd. Zonder conduit-controle is laterale beweging en MitM triviaal (HS-51).']
    ]
  },
  improved: {
    title: 'Doelbeeld — zones & conduits met IT/OT-DMZ (NIST SP 800-82r3 / IEC 62443)',
    zones: [
      { id: 'it', label: 'IT / gebruikers', kind: 'it', items: ['Externe toegang', 'Beheer-VPN / jump host'] },
      { id: 'dmz', label: 'IT/OT-DMZ (niveau 3,5)', kind: 'dmz', items: ['Reverse proxy', 'Broker / historian-replica', 'Gateway'] },
      { id: 'ops', label: 'Operations (niveau 3)', kind: 'mon', items: ['Website', 'OpenSearch-stack', 'MySQL (intern)'] },
      { id: 'scadaz', label: 'Supervisory (niveau 2)', kind: 'scada', items: ['ScadaLTS (HMI)'] },
      { id: 'otz', label: 'Control/Process (niveau 0–1)', kind: 'ot', items: ['OpenPLC 0–4', 'EPANET', 'Modbus'] }
    ],
    measures: [
      ['Plaats een IT/OT-DMZ', 'Laat alle IT→OT-verkeer via een DMZ op niveau 3,5 lopen (reverse proxy, gateway of broker/historian-replica). Geen directe IT→PLC-conduit. [NIST SP 800-82r3 §5.2]'],
      ['Eén zone per Purdue-niveau', 'Scheid operations (3), supervisory/SCADA (2) en control/process (0–1) in aparte zones met eigen vertrouwensniveau. ScadaLTS mag niet langer drie netwerken overbruggen. [IEC 62443-3-3]'],
      ['Conduits met deny-by-default', 'Sta alleen expliciet toegestane stromen toe (bv. SCADA→specifieke PLC-adressen/-functiecodes). Firewall tussen elke zone; al het andere geblokkeerd en gelogd. [NCSC OT secure connectivity]'],
      ['Verwijder host-gepubliceerde OT-poorten', 'Modbus (5022–26), PLC-UIs (8082–86) en MySQL (3307) niet meer op de host; alleen bereikbaar via de DMZ/jump host. [CISA OT primary mitigations]'],
      ['Beheer via jump host / VPN', 'Beheerinterfaces (SCADA, OpenPLC, OpenSearch, DB) uitsluitend via een apart beheervlak met MFA en least privilege. [NIST SP 800-82r3]'],
      ['Eigen monitoringzone', 'Houd de OpenSearch-stack in een aparte zone met beveiligde, append-only ingest; monitor juist de geweigerde conduit-verbindingen. [IEC 62443 / NIST]']
    ]
  },
  sources: [
    ['NIST SP 800-82 Rev. 3', 'Guide to Operational Technology Security — zones, conduits, IT/OT-DMZ', 'https://csrc.nist.gov/pubs/sp/800/82/r3/final'],
    ['IEC 62443-3-3', 'System security requirements & security levels (zone/conduit-model)', 'https://www.isa.org/standards-and-publications/isa-standards/isa-iec-62443-series-of-standards'],
    ['NCSC UK', 'Secure connectivity for operational technology', 'https://www.ncsc.gov.uk/collection/operational-technology/secure-connectivity/principle-4'],
    ['CISA', 'Primary mitigations to reduce cyber threats to OT (2025)', 'https://www.cisa.gov/sites/default/files/2025-05/fact-sheet-primary-mitigations-to-reduce-cyber-threats-to-operational-technology-508c.pdf']
  ]
};

// ---------------- Monitoring & logbronnen ----------------
// Afgeleid uit docker-compose.yaml (mounts, fluentd-driver), opensearch.md en de Zeek-service.
const LOG_SOURCES = [
  { system: 'OpenPLC 0–4', channel: 'fluentd-driver → Fluent Bit :24224 (tag openplc.zoneN)', have: true, captures: 'Runtime-/container-events per zone', gap: 'Geen per-coil/registerwaarde; procescontext ontbreekt' },
  { system: 'ScadaLTS / Tomcat', channel: 'mount scadalts/tomcat_log → Fluent Bit', have: true, captures: 'Access-log (bron-IP, pad, status), login', gap: 'Event Handler-/rechtenwijzigingen niet apart geaudit' },
  { system: 'EPANET', channel: 'mount epanet/app (ro) → Fluent Bit', have: true, captures: 'Applicatielog van de simulatie', gap: 'Proceswaarden niet getypeerd geïndexeerd (druk/flow/klep)' },
  { system: 'Mosquitto (MQTT)', channel: 'mount mqtt/log (ro) → Fluent Bit', have: true, captures: 'Verbindings-/TLS-/clientlog', gap: 'Topic-ACL-weigeringen beperkt (geen ACL actief, HS-34)' },
  { system: 'Modbus (plc_network)', channel: 'Zeek host-capture → zeek/logs → Fluent Bit', have: true, captures: 'Modbus-events (bron/doel, functiecode)', gap: 'Correlatie met SCADA-commando nog te bouwen (D-09)' },
  { system: 'Website / PHP-wiki', channel: 'Apache/PHP — nog niet in de pijplijn', have: false, captures: 'HTTP-access; applicatie-auditlog ontbreekt', gap: 'Geen audit op rolwijziging, token, diagnostics, SSRF (D-01/D-08)' },
  { system: 'MySQL-database', channel: 'Geen audit/flow in de pijplijn', have: false, captures: '—', gap: 'Geen detectie van privilege-escalatie of root-login (D-06)' },
  { system: 'OpenSearch-stack zelf', channel: 'Interne metrics', have: true, captures: 'Ingest-/index-/bufferstatus', gap: 'Geen alert op uitval/ontbrekende bron (D-07)' }
];

// ---------------- Bronnen ----------------
const SOURCES = [
  { type: 'Onderzoeksrapport', title: 'HydroSim — Bekende kwetsbaarheden (§5, incl. §5.7 overzichtstabel)', desc: 'Geconsolideerde lijst van gedocumenteerde én nieuwe kwetsbaarheden, per component, met status (uitgevoerd / niet werkend / alleen overgenomen). Primaire bron voor het register.', url: '' },
  { type: 'Onderzoeksrapport', title: 'HydroSim — Kwetsbaarheden-assessment PTES/OWASP (2026-11-04)', desc: 'Read-only code-/configuratiereview van de PHP-wiki, chatbot, monitoring, infra en MQTT. Levert W1–W21, L1–L2, M1–M2, I1–I5, MQ1–MQ5 met exacte codelocaties (Bijlage A).', url: '' },
  { type: 'Verificatie', title: 'HydroSim — Verificatie Kwetsbaarheden / Runtime-verificatie CVEs (2026-11-04)', desc: 'Read-only versie-/broncodechecks: bevestigt versies en status van bekende CVE\'s (o.a. SVG-upload gepatcht, versie ScadaLTS 2.7.5.2).', url: '' },
  { type: 'Practicum', title: 'Practicum OT — Module 8 (instructors version, v2.0, april 2026)', desc: 'Volledige, gescoorde aanvalsketen (registratie-privesc → diagnostics → DB-bruteforce → SCADA → file:// → chatbot → CVE-2023-33472 → PLC/Modbus). Basis voor het practicum-scenario.', url: '' },
  { type: 'Eerder onderzoek', title: 'CST groep 3 — Eindverslag HydroSim (juni 2025)', desc: 'Historische, deels in de praktijk geteste aanvallen (Shellshock, Event Handlers, SVG-XSS, Modbus register-writes).', url: 'https://github.com/coecs-hhs/HydroSim' },
  { type: 'Repo-documentatie', title: 'docs/ (epanet, openplc, scadalts, mqtt, opensearch, vulnerabilities, vulnerability_modbus)', desc: 'Functionele documentatie van de componenten en de bewust ingebouwde kwetsbaarheden.', url: 'https://github.com/Thoiss/HydroSim/tree/main/docs' },
  { type: 'Actuele codebasis', title: 'Thoiss/HydroSim — docker-compose.yaml + broncode', desc: 'Leidende bron voor services, netwerken, poorten en de PLC-/website-broncode waarop de scenario\'s zijn gebaseerd.', url: 'https://github.com/Thoiss/HydroSim' },
  { type: 'OT/IT-standaarden', title: 'NIST SP 800-82r3 · IEC 62443 · NCSC OT · CISA OT · MITRE ATT&CK for ICS', desc: 'Normatieve bronnen voor de netwerksegmentatie, risicoafweging en de MITRE-techniekkoppeling.', url: 'https://attack.mitre.org/matrices/ics/' }
];
