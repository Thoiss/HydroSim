// HydroSim PERA viewer - weergaven (render-functies per sectie en de drawer-inhoud).
'use strict';

// ---------- gedeelde kleine renderers ----------
const sevBadge = s => `<span class="badge ${sevKey(s)}">${esc(s)}</span>`;
const riskBadge = r => { const k = riskClass(r.impact * r.likelihood); return `<span class="badge ${k.key}">${k.label} · ${r.impact * r.likelihood}</span>`; };
const chip = (t, cls = '') => `<span class="chip ${cls}">${esc(t)}</span>`;
const compName = id => (VULN_COMPONENTS[id] || id);

function kpi(label, value, cls = '') { return `<div class="kpi ${cls}"><div class="kpi-val">${value}</div><div class="kpi-lab">${esc(label)}</div></div>`; }

// =================================================================
// OVERZICHT
// =================================================================
function renderOverview() {
  const active = VULNS.filter(v => !['n.v.t.', 'Historisch', 'Gemitigeerd'].includes(v.severity));
  const bySev = s => VULNS.filter(v => v.severity === s).length;
  const comps = COMPONENTS.length;
  const stack = COMPONENTS.filter(c => c.id !== 'hardware').map(c =>
    `<button class="stack-card" data-goto="#component/${c.id}"><span class="stack-ico">${c.icon}</span><b>${esc(c.name)}</b><small>Niveau ${c.level} · ${esc(c.ports)}</small></button>`).join('');
  return `
  <section class="hero">
    <div>
      <div class="eyebrow">Interactief architectuur- & documentatiemodel</div>
      <h1>HydroSim — centraal overzicht</h1>
      <p class="lead">Eén plek voor de OT-architectuur (PERA/Purdue), de netwerksegmentatie, de componentdocumentatie, de geconsolideerde kwetsbaarheden, aanval- en purple-team-scenario's en de monitoring & detectie van het HydroSim-waterdistributielab.</p>
      <div class="cta-row">
        <button class="btn primary" data-goto="#architecture/diagram">Bekijk de architectuur</button>
        <button class="btn" data-goto="#kwetsbaarheden/register">Kwetsbaarheden</button>
        <button class="btn" data-goto="#scenarios/aanval">Aanvalsscenario's</button>
        <button class="btn" data-goto="#operations/detectie">Detectie</button>
      </div>
    </div>
  </section>
  <div class="kpi-row">
    ${kpi('Kwetsbaarheden in register', VULNS.length)}
    ${kpi('Actueel (excl. historisch/n.v.t.)', active.length)}
    ${kpi('Kritiek', bySev('Kritiek'), 'r-krit')}
    ${kpi('Hoog', bySev('Hoog'), 'r-hoog')}
    ${kpi('Gedocumenteerde componenten', comps)}
    ${kpi('Detectiefilters', DETECTIONS.length)}
  </div>
  <h2 class="section-h">De stack in één oogopslag</h2>
  <div class="stack-grid">${stack}</div>
  <div class="legend-row">
    <span class="legend-title">Legenda ernst:</span>
    ${['Kritiek','Hoog','Middel','Laag','Info','Gemitigeerd','Historisch'].map(sevBadge).join('')}
  </div>`;
}

// =================================================================
// ARCHITECTUUR
// =================================================================
function renderArchitecture(sub) {
  if (sub === 'segmentatie') return renderSegmentation();
  if (sub === 'componenten') return renderComponents();
  return renderDiagram();
}

function renderDiagram() {
  return `
  <div class="view-intro"><b>Volledige HydroSim PERA-architectuur.</b> Klik op een component, een Purdue-niveau of de netwerkgrens voor details. Gebruik “Kwetsbaarheden tonen” in de balk om de risicobadges te wisselen.</div>
  <div class="paper" id="svgHost"></div>
  <p class="hint">P = waterdruk · F = flow · S = klepstand. De kleuren tonen de functionele Purdue-lagen; de badges tonen waar kwetsbaarheden zijn gedocumenteerd.</p>`;
}

function segPanel(data, improved) {
  const zones = data.zones.map(z =>
    `<div class="zone zk-${z.kind}"><div class="zone-h">${esc(z.label)}</div><div class="zone-items">${z.items.map(i => `<span>${esc(i)}</span>`).join('')}</div></div>`).join(
      improved ? '<div class="conduit">▼ firewall / conduit (deny-by-default)</div>' : '<div class="flat-link">— gedeeld / direct —</div>');
  return `<div class="seg-panel ${improved ? 'good' : 'bad'}"><h3>${esc(data.title)}</h3><div class="zone-stack">${zones}</div></div>`;
}

function renderSegmentation() {
  const probs = NETWORK.current.problems.map(([t, d]) => `<li><b>${esc(t)}.</b> ${esc(d)}</li>`).join('');
  const meas = NETWORK.improved.measures.map(([t, d]) => `<li><b>${esc(t)}.</b> ${esc(d)}</li>`).join('');
  const src = NETWORK.sources.map(([t, d, u]) => `<a class="src-pill" href="${u}" target="_blank" rel="noopener"><b>${esc(t)}</b><span>${esc(d)}</span></a>`).join('');
  return `
  <div class="view-intro"><b>Netwerksegmentatie.</b> De huidige, platte opstelling naast een doelbeeld volgens het zone/conduit-model. Het doelbeeld is een <b>aanbeveling</b> op basis van NIST SP 800-82 Rev. 3 en IEC 62443 — geen bestaande installatie.</div>
  <div class="seg-compare">${segPanel(NETWORK.current, false)}${segPanel(NETWORK.improved, true)}</div>
  <div class="seg-legend">
    ${chip('IT / gebruikers', 'zk-it')} ${chip('IT/OT-DMZ', 'zk-dmz')} ${chip('Operations (nv.3)', 'zk-mon')} ${chip('Supervisory / SCADA (nv.2)', 'zk-scada')} ${chip('Control / Process (nv.0–1)', 'zk-ot')} ${chip('Dataszone', 'zk-data')}
  </div>
  <div class="two-col">
    <div class="pane danger"><h3>Wat is er nu niet goed?</h3><ul class="prose-list">${probs}</ul></div>
    <div class="pane success"><h3>Hoe kan het beter? (zones & conduits)</h3><ul class="prose-list">${meas}</ul></div>
  </div>
  <h3 class="section-h">Betrouwbare OT/IT-bronnen voor het doelbeeld</h3>
  <div class="src-pills">${src}</div>`;
}

function renderComponents() {
  const cards = COMPONENTS.map(c => {
    const rel = VULNS.filter(v => VULN_NODE[v.component] && (c.node || []).includes(VULN_NODE[v.component])).length
      || VULNS.filter(v => (NODE_TO_COMPONENT[(c.node || [])[0]] === c.id)).length;
    const nv = VULNS.filter(v => (c.node || []).some(n => VULN_NODE[v.component] === n)).length;
    return `<button class="comp-card" data-goto="#component/${c.id}">
      <div class="comp-top"><span class="comp-ico">${c.icon}</span><div><b>${esc(c.name)}</b><small>Niveau ${c.level} · ${esc((c.net || []).join(', '))}</small></div></div>
      <p>${esc(c.role.slice(0, 150))}${c.role.length > 150 ? '…' : ''}</p>
      <div class="comp-meta"><span class="chip">${esc(c.ports)}</span>${nv ? `<span class="chip warn">${nv} bevinding(en)</span>` : ''}</div>
    </button>`;
  }).join('');
  return `<div class="view-intro"><b>Componentdocumentatie.</b> Per dienst in de HydroSim-stack: rol, Purdue-niveau, netwerken, poorten, configuratielocatie en gekoppelde kwetsbaarheden. Klik een kaart voor details.</div><div class="comp-grid">${cards}</div>`;
}

// =================================================================
// KWETSBAARHEDEN
// =================================================================
let vState = { q: '', sev: 'all', comp: 'all' };
function renderVulns(sub) {
  if (sub === 'maatregelen') return renderMeasures();
  if (sub === 'risicomatrix') return renderMatrix();
  return renderRegister();
}

function vulnRows() {
  return VULNS.filter(v =>
    (vState.sev === 'all' || v.severity === vState.sev) &&
    (vState.comp === 'all' || v.component === vState.comp) &&
    [v.id, v.legacy, v.title, v.detail, v.location, v.component].join(' ').toLowerCase().includes(vState.q.toLowerCase())
  );
}
function renderRegister() {
  const comps = [...new Set(VULNS.map(v => v.component))];
  return `
  <div class="view-intro"><b>Geconsolideerd kwetsbaarhedenregister.</b> Eén nummering (HS-##) uit het onderzoeksrapport; het veld <i>Herkomst</i> toont de oorspronkelijke code (W4, MQ1, CVE-…). Het <i>risico</i> is ingeschat in de HydroSim-context (impact × kans). Klik een rij voor details, maatregel en scenario's.</div>
  <div class="filters">
    <input id="vq" class="inp" placeholder="Zoek op HS-id, herkomst, component, locatie…" value="${esc(vState.q)}">
    <select id="vsev" class="inp"><option value="all">Alle ernst</option>${['Kritiek','Hoog','Middel','Laag','Info','Gemitigeerd','Historisch','n.v.t.'].map(s => `<option ${s === vState.sev ? 'selected' : ''}>${s}</option>`).join('')}</select>
    <select id="vcomp" class="inp"><option value="all">Alle componenten</option>${comps.map(c => `<option value="${c}" ${c === vState.comp ? 'selected' : ''}>${compName(c)}</option>`).join('')}</select>
    <span class="count" id="vcount"></span>
  </div>
  <div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Herkomst</th><th>Bevinding</th><th>Component</th><th>Ernst</th><th>Risico (HydroSim)</th><th>Status</th></tr></thead><tbody id="vbody"></tbody></table></div>`;
}
function fillVulnTable() {
  const body = document.getElementById('vbody'); if (!body) return;
  const rows = vulnRows();
  const cnt = document.getElementById('vcount'); if (cnt) cnt.textContent = rows.length + ' van ' + VULNS.length;
  body.innerHTML = rows.map(v => `<tr data-goto="#vuln/${v.id}"><td><b>${v.id}</b></td><td><code>${esc(v.legacy || '')}</code></td><td>${esc(v.title)}</td><td>${esc(compName(v.component))}</td><td>${sevBadge(v.severity)}</td><td>${riskBadge(v.risk)}</td><td><small>${esc(v.status)}</small></td></tr>`).join('')
    || '<tr><td colspan="7" class="muted">Geen resultaten.</td></tr>';
}
function renderMeasures() {
  const rows = VULNS.filter(v => v.severity !== 'n.v.t.').sort((a, b) => (SEV_ORDER[b.severity] - SEV_ORDER[a.severity]))
    .map(v => `<tr data-goto="#vuln/${v.id}"><td><b>${v.id}</b></td><td>${esc(v.title)}</td><td>${esc(v.mitigation)}</td><td>${sevBadge(v.severity)}</td><td><a href="${esc(v.ref)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Richtlijn</a></td></tr>`).join('');
  return `<div class="view-intro"><b>Maatregelen & patches.</b> Per bevinding het concrete herstel, gesorteerd op ernst en gekoppeld aan een officiële richtlijn. Een patch geldt pas als geïmplementeerd na wijziging, acceptatietest en aantoonbare controle.</div>
  <div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Bevinding</th><th>Concreet herstel</th><th>Ernst</th><th>Ref</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
function renderMatrix() {
  const scored = VULNS.filter(v => v.risk.impact > 0 && v.risk.likelihood > 0);
  const buckets = {};
  scored.forEach(v => { const k = v.risk.likelihood + '-' + v.risk.impact; (buckets[k] = buckets[k] || []).push(v); });
  let grid = '<div class="matrix"><div class="m-corner">Kans ↓ / Impact →</div>' + [1, 2, 3, 4, 5].map(i => `<div class="m-head">${i}</div>`).join('');
  for (let l = 5; l >= 1; l--) {
    grid += `<div class="m-head">${l}</div>`;
    for (let i = 1; i <= 5; i++) {
      const list = buckets[l + '-' + i] || [], k = riskClass(l * i);
      grid += `<div class="m-cell ${k.key}" data-cell="${l}-${i}" title="kans ${l} × impact ${i} = ${l * i}">${list.length || '·'}</div>`;
    }
  }
  grid += '</div>';
  return `<div class="view-intro"><b>Risicomatrix (HydroSim-context).</b> Impact (proces/OT-veiligheid, data, beschikbaarheid) × kans (blootstelling, bevestiging). Een voorlopige prioritering — geen CVSS. Historische/n.v.t.-bevindingen staan niet in de matrix. Klik een cel voor de bevindingen.</div>
  <div class="matrix-wrap"><div>${grid}<p class="muted">Groen = Laag · geel = Middel · oranje = Hoog · rood = Kritiek (kans × impact).</p></div>
  <div class="pane" id="mcell"><h3>Bevindingen per cel</h3><p class="muted">Selecteer een cel in de matrix.</p></div></div>`;
}

// =================================================================
// SCENARIO'S
// =================================================================
let sState = { fam: 'all', origin: 'all' };
function renderScenarios(sub) {
  if (sub === 'purple') return renderPurple();
  if (sub === 'practicum') return renderPracticum();
  return renderAttack();
}
const FAMILIES = [['all', 'Alle'], ['web', 'Web'], ['scada', 'SCADA'], ['ot', 'PLC / Modbus'], ['mqtt', 'MQTT'], ['db', 'Database'], ['arch', 'Architectuur']];
function renderAttack() {
  return `<div class="view-intro"><b>Aanvalsscenario's.</b> Offensieve ketens. <span class="badge orig-eigen">Eigen</span> = zelf opgesteld op basis van de HydroSim-broncode/practicum; <span class="badge orig-mitre">MITRE</span> = afgeleid van een MITRE ATT&CK-techniek en beoordeeld op haalbaarheid. Klik een kaart voor stappen, bron en gekoppelde kwetsbaarheden.</div>
  <div class="filters">
    <select id="sfam" class="inp">${FAMILIES.map(([v, t]) => `<option value="${v}" ${v === sState.fam ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <select id="sorig" class="inp"><option value="all">Eigen + MITRE</option><option value="eigen" ${sState.origin === 'eigen' ? 'selected' : ''}>Alleen eigen</option><option value="mitre" ${sState.origin === 'mitre' ? 'selected' : ''}>Alleen MITRE</option></select>
  </div>
  <div class="scen-grid" id="scenGrid"></div>`;
}
function fillAttack() {
  const grid = document.getElementById('scenGrid'); if (!grid) return;
  const list = ATTACK_SCENARIOS.filter(s => (sState.fam === 'all' || s.family === sState.fam) && (sState.origin === 'all' || s.origin === sState.origin));
  grid.innerHTML = list.map(s => `<button class="scen-card" data-goto="#scenario/${s.id}">
    <div class="scen-top"><span class="badge orig-${s.origin}">${s.origin === 'eigen' ? 'Eigen' : 'MITRE'}</span><code>${s.id}</code></div>
    <b>${esc(s.title)}</b><p>${esc(s.summary)}</p>
    <div class="scen-meta">${(s.mitre || []).map(m => chip(m.id)).join('')}${s.vulns.map(v => chip(v, 'warn')).join('')}</div>
  </button>`).join('') || '<p class="muted">Geen scenario\'s voor deze filter.</p>';
}
function renderPurple() {
  const cards = PURPLE_SCENARIOS.map(s => `<button class="scen-card" data-goto="#purple/${s.id}">
    <div class="scen-top"><span class="badge orig-purple">Purple team</span><code>${s.id}</code></div>
    <b>${esc(s.title)}</b><p>${esc(s.goal)}</p>
    <div class="scen-meta">${chip('→ ' + s.detection)}${s.vulns.map(v => chip(v, 'warn')).join('')}</div>
  </button>`).join('');
  return `<div class="view-intro"><b>Purple-team scenario's.</b> Niet-destructieve validatie-oefeningen die controleren of een aanval een detecteerbaar spoor nalaat. Apart van de offensieve aanvalsscenario's; elk scenario koppelt aan een detectiefilter (D-##) en heeft stopcriteria.</div><div class="scen-grid">${cards}</div>`;
}
function renderPracticum() {
  const p = PRACTICUM;
  const chain = p.chain.map(c => `<div class="step"><div class="step-ph">${esc(c.phase)}</div><div class="step-body"><p>${esc(c.text)}</p><div class="scen-meta">${c.vulns.map(v => chip(v, 'warn')).join('')}${chip('MITRE ' + c.mitre)}</div></div></div>`).join('');
  return `<div class="view-intro"><b>Practicum als aanvalsketen.</b> ${esc(p.intro)}</div>
  <div class="pane objective"><span class="smallcaps">Opdracht</span><p class="obj">“${esc(p.objective)}”</p></div>
  <div class="chain">${chain}</div>
  <div class="pane success"><h3>Blue-team-koppeling</h3><p>${esc(p.blueteam)}</p></div>`;
}

// =================================================================
// OPERATIONS
// =================================================================
let host = '192.168.20.11';
function renderOperations(sub) {
  if (sub === 'monitoring') return renderMonitoring();
  if (sub === 'detectie') return renderDetections();
  return renderAccess();
}
const PORTS = [
  ['Website / wiki', 'HTTP', 80, 80, 'intranet + database', '/', true], ['ScadaLTS HMI', 'HTTP', 8081, 8080, 'intranet+database+plc_network', '/Scada-LTS/', true],
  ['MySQL', 'MySQL TCP', 3307, 3306, 'database', null, false], ['OpenPLC zone 0', 'HTTP', 8082, 8080, 'plc_network', '/', true],
  ['OpenPLC zone 1', 'HTTP', 8083, 8080, 'plc_network', '/', true], ['OpenPLC zone 2', 'HTTP', 8084, 8080, 'plc_network', '/', true],
  ['OpenPLC zone 3', 'HTTP', 8085, 8080, 'plc_network', '/', true], ['OpenPLC zone 4', 'HTTP', 8086, 8080, 'plc_network', '/', true],
  ['Modbus zone 0–4', 'Modbus TCP', '5022–5026', 502, 'plc_network', null, false], ['OpenSearch Dashboards', 'HTTP', 5601, 5601, 'opensearch-net', '/', true],
  ['OpenSearch', 'HTTP(S)', 9200, 9200, 'opensearch-net', '/', true], ['Data Prepper', 'HTTP/TCP', '2021/2022', 2021, 'opensearch-net', null, false],
  ['Fluent Bit', 'Fluentd', 24224, 24224, 'opensearch-net', null, false], ['Mosquitto MQTT', 'MQTT TLS', 8883, 8883, '(compose-default)', null, false]
];
function renderAccess() {
  return `<div class="view-intro"><b>Toegang & poorten.</b> Host-gepubliceerde poorten uit de huidige <code>docker-compose.yaml</code>. Vul het actuele host-IP in om de links te vormen. Toegang vereist de geautoriseerde lab-VPN; HTTP-links werken alleen vanaf een netwerk waarop de diensten echt bereikbaar zijn.</div>
  <label class="iplabel">Host-IP / DNS: <input id="hostip" class="inp" value="${esc(host)}"></label>
  <div class="table-wrap"><table class="tbl"><thead><tr><th>Dienst</th><th>Host → container</th><th>Toegang / URL</th><th>Docker-netwerk</th></tr></thead><tbody id="accBody"></tbody></table></div>
  <h3 class="section-h">Interne bereikbaarheid (Docker-DNS)</h3>
  <div class="reach">${[['website:80', 'Website'], ['scadalts:8080', 'SCADA'], ['database:3306', 'MySQL'], ['plc-zone0:502', 'Modbus z0'], ['opensearch-node1:9200', 'OpenSearch'], ['mosquitto:8883', 'MQTT']].map(([a, b]) => `<div class="reach-card"><b>${b}</b><code>${a}</code></div>`).join('')}</div>`;
}
function fillAccess() {
  const b = document.getElementById('accBody'); if (!b) return;
  host = (document.getElementById('hostip').value || '').trim() || host;
  b.innerHTML = PORTS.map(([t, proto, h, c, net, path, isUrl]) => {
    const url = isUrl ? `http://${host}:${h}${path}` : null;
    const show = url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(url)}</a>` : `<code>${esc(host)}:${h}</code> · ${esc(proto)}`;
    return `<tr><td><b>${esc(t)}</b></td><td>${h} → ${c}</td><td>${show}</td><td>${esc(net)}</td></tr>`;
  }).join('');
}
function renderMonitoring() {
  const rows = LOG_SOURCES.map(s => `<tr><td><b>${esc(s.system)}</b></td><td>${esc(s.channel)}</td><td>${s.have ? '<span class="badge r-laag">Aanwezig</span>' : '<span class="badge r-hoog">Toevoegen</span>'}</td><td>${esc(s.captures)}</td><td class="muted">${esc(s.gap)}</td></tr>`).join('');
  return `<div class="view-intro"><b>Monitoring & logbronnen.</b> Welke logs de huidige stack per systeem oplevert en waar de gaten zitten. De keten is <b>Fluent Bit → Data Prepper → OpenSearch → Dashboards</b>; OpenPLC levert via de fluentd-driver, Zeek snifft Modbus op het plc_network.</div>
  <div class="table-wrap"><table class="tbl"><thead><tr><th>Systeem</th><th>Logkanaal</th><th>Status</th><th>Wat wordt vastgelegd</th><th>Gat / nog te doen</th></tr></thead><tbody>${rows}</tbody></table></div>
  <div class="pane"><h3>Samenhangen om te monitoren</h3><ul class="prose-list">
    <li><b>Website → database → OT.</b> De wiki deelt het database-netwerk en de gebruikerstabel met ScadaLTS; correleer web-auth, DB-login en SCADA-toegang om de practicum-keten te zien.</li>
    <li><b>SCADA ↔ Modbus.</b> Correleer een SCADA-commando met de Zeek-Modbus-write naar dezelfde zone/coil; een write zonder commando is verdacht (D-09).</li>
    <li><b>EPANET ↔ PLC.</b> Een proceswaarde die niet past bij de laatste klep-/pompstand wijst op manipulatie (D-04).</li>
    <li><b>Keten zelf.</b> Bewaak dat elke bron blijft leveren; een plots zwijgende bron is zelf een signaal (D-07).</li>
  </ul></div>`;
}
function renderDetections() {
  const rows = DETECTIONS.map(d => `<tr data-goto="#detectie/${d.id}"><td><b>${d.id}</b><br><span class="chip ${d.prio === 'P1' ? 'warn' : ''}">${d.prio}</span></td><td><b>${esc(d.name)}</b><br><small class="muted">${esc(d.source)}</small></td><td>${d.have ? '<span class="badge r-laag">Bron aanwezig</span>' : '<span class="badge r-hoog">Bron toevoegen</span>'}</td><td>${d.vulns.map(v => chip(v, 'warn')).join('')}</td><td><code>${esc(d.mitre)}</code></td></tr>`).join('');
  return `<div class="view-intro"><b>Detectiecatalogus.</b> Detectiefilters (D-##) voor alle kwetsbaarheden plus HydroSim-specifieke extra's. Inclusief de twee expliciet gevraagde: <b>D-02</b> (privilege-escalatie vanuit de SQL-database) en <b>D-09</b> (OpenPLC-waarden worden overschreven). Klik een rij voor de regel, velden en validatietest.</div>
  <div class="table-wrap"><table class="tbl"><thead><tr><th>ID / prio</th><th>Detectie & bron</th><th>Status</th><th>Kwetsbaarheden</th><th>MITRE</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// =================================================================
// BRONNEN
// =================================================================
function renderSources() {
  const items = SOURCES.map(s => `<div class="src-item"><span class="chip">${esc(s.type)}</span><b>${s.url ? `<a href="${s.url}" target="_blank" rel="noopener">${esc(s.title)}</a>` : esc(s.title)}</b><p>${esc(s.desc)}</p></div>`).join('');
  return `<div class="view-intro"><b>Bronnen & methode.</b> De site onderscheidt gedocumenteerde/historische bevindingen, read-only verificatie, statische code-review en normatieve OT/IT-bronnen. Herkomst 'AI' wordt niet toegekend zonder expliciet bewijs in de bron.</div>
  ${items}
  <div class="pane"><h3>Herkomst van dit model</h3><p class="muted">Gegenereerd uit de documenten in <code>known_vulnerabilities/</code> en <code>docs/</code> van de repository, en uit de broncode in <code>website/</code>, <code>openplc/</code>, <code>mqtt/</code> en <code>docker-compose.yaml</code>. Leidende codebasis: <a href="https://github.com/Thoiss/HydroSim" target="_blank" rel="noopener">Thoiss/HydroSim</a>. Nieuwe GitHub-code wordt niet stilzwijgend een geverifieerde kwetsbaarheid; een wijziging vraagt beoordeling en versiebeheer.</p></div>`;
}

// =================================================================
// DRAWER-INHOUD
// =================================================================
function dlRow(a, b) { return `<dt>${esc(a)}</dt><dd>${b}</dd>`; }
function vulnDrawer(v) {
  const atk = scenariosFor(v.id), pur = purpleFor(v.id);
  const node = VULN_NODE[v.component];
  const fields = `<dl class="fields">${dlRow('Herkomst (origineel)', `<code>${esc(v.legacy || '—')}</code>`)}${dlRow('Component', esc(compName(v.component)))}${dlRow('Ernst', sevBadge(v.severity))}${dlRow('Risico (HydroSim)', riskBadge(v.risk) + ' <small>· ' + esc(v.risk.rationale) + '</small>')}${dlRow('Status', esc(v.status))}${dlRow('OWASP / CWE', esc([v.owasp, v.cwe].filter(Boolean).join(' · ')))}${v.cve ? dlRow('CVE', esc(v.cve)) : ''}${dlRow('Locatie', `<code>${esc(v.location)}</code>`)}${dlRow('Bron', v.origin === 'assessment' ? 'Kwetsbaarheden-assessment §3' : 'Bekende kwetsbaarheden §5.7')}</dl>`;
  const scen = atk.length ? `<h3>Gekoppelde aanvalsscenario's</h3>${atk.map(s => `<button class="link-row" data-goto="#scenario/${s.id}"><span class="badge orig-${s.origin}">${s.origin === 'eigen' ? 'Eigen' : 'MITRE'}</span> <b>${s.id}</b> · ${esc(s.title)}</button>`).join('')}` : '';
  const purp = pur.length ? `<h3>Purple-team validatie</h3>${pur.map(s => `<button class="link-row" data-goto="#purple/${s.id}"><span class="badge orig-purple">Purple</span> <b>${s.id}</b> · ${esc(s.title)}</button>`).join('')}` : '';
  const det = DETECTIONS.filter(d => d.vulns.includes(v.id));
  const dets = det.length ? `<h3>Detectie</h3>${det.map(d => `<button class="link-row" data-goto="#detectie/${d.id}"><b>${d.id}</b> · ${esc(d.name)}</button>`).join('')}` : '';
  return { eyebrow: 'KWETSBAARHEID', title: v.id + ' · ' + v.title, body:
    `${fields}<h3>Wat is er vastgesteld?</h3><p>${esc(v.detail)}</p><h3>Mogelijke impact</h3><p>${esc(v.impact)}</p><h3>Aanbevolen maatregel</h3><p>${esc(v.mitigation)}</p><p><a href="${esc(v.ref)}" target="_blank" rel="noopener">Officiële richtlijn openen</a></p>${scen}${purp}${dets}${node ? `<button class="link-row" data-goto="#component/${NODE_TO_COMPONENT[node] || node}">Bekijk component in de architectuur</button>` : ''}` };
}
function componentDrawer(c) {
  const rel = VULNS.filter(v => (c.node || []).some(n => VULN_NODE[v.component] === n));
  const facts = (c.facts || []).map(f => `<li>${esc(f)}</li>`).join('');
  const vulns = rel.length ? `<h3>Gekoppelde kwetsbaarheden (${rel.length})</h3>${rel.map(v => `<button class="link-row" data-goto="#vuln/${v.id}">${sevBadge(v.severity)} <b>${v.id}</b> · ${esc(v.title)}</button>`).join('')}` : '<p class="muted">Geen specifieke kwetsbaarheid in dit register gekoppeld.</p>';
  return { eyebrow: 'COMPONENT · NIVEAU ' + c.level, title: c.name, body:
    `<dl class="fields">${dlRow('Purdue-niveau', esc(String(c.level)))}${dlRow('Netwerk(en)', esc((c.net || []).join(', ')))}${dlRow('Poorten', `<code>${esc(c.ports)}</code>`)}${dlRow('Image', `<code>${esc(c.image)}</code>`)}${dlRow('Config', `<code>${esc(c.config)}</code>`)}</dl><h3>Rol</h3><p>${esc(c.role)}</p><h3>Kernpunten</h3><ul class="prose-list">${facts}</ul>${vulns}<p><a href="${esc(c.docs)}" target="_blank" rel="noopener">Documentatie in de repository</a></p>` };
}
function scenarioDrawer(s) {
  const steps = s.steps.map(x => `<li>${esc(x)}</li>`).join('');
  const mitre = (s.mitre || []).map(m => `<a class="chip" href="https://attack.mitre.org/techniques/${m.id.replace('.', '/')}/" target="_blank" rel="noopener">${m.id} · ${esc(m.name)}</a>`).join(' ');
  const vulns = s.vulns.map(id => { const v = vulnById(id); return `<button class="link-row" data-goto="#vuln/${id}">${v ? sevBadge(v.severity) : ''} <b>${id}</b> · ${esc(v ? v.title : '')}</button>`; }).join('');
  return { eyebrow: (s.origin === 'eigen' ? 'EIGEN AANVALSSCENARIO' : 'MITRE ATT&CK-SCENARIO') + ' · ' + s.id, title: s.title, body:
    `<p class="lead">${esc(s.summary)}</p><div class="scen-meta">${mitre}</div><h3>Stappen</h3><ol class="steps">${steps}</ol><h3>${s.origin === 'eigen' ? 'Broncode / grondslag' : 'Haalbaarheid in HydroSim'}</h3><p><code>${esc(s.source)}</code></p><h3>Resultaat</h3><p>${esc(s.result)}</p><h3>Gekoppelde kwetsbaarheden</h3>${vulns}<p class="footnote">Scenario's zijn bedoeld voor een geautoriseerd, geïsoleerd lab. Geen direct uitvoerbare exploits of destructieve OT-wijzigingen op de gedeelde omgeving.</p>` };
}
function purpleDrawer(s) {
  const d = DETECTIONS.find(x => x.id === s.detection);
  return { eyebrow: 'PURPLE-TEAM SCENARIO · ' + s.id, title: s.title, body:
    `<p class="lead">${esc(s.goal)}</p><h3>Veilige aanpak</h3><ol class="steps">${s.approach.map(x => `<li>${esc(x)}</li>`).join('')}</ol><h3>Bewijs / waarneembare sporen</h3><ul class="prose-list">${s.evidence.map(x => `<li>${esc(x)}</li>`).join('')}</ul><h3>Stopcriteria</h3><ul class="prose-list">${s.stop.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${d ? `<h3>Detectie</h3><button class="link-row" data-goto="#detectie/${d.id}"><b>${d.id}</b> · ${esc(d.name)}</button>` : ''}<h3>Kwetsbaarheden</h3>${s.vulns.map(id => `<button class="link-row" data-goto="#vuln/${id}"><b>${id}</b></button>`).join('')}` };
}
function detectionDrawer(d) {
  return { eyebrow: 'DETECTIEFILTER · ' + d.prio, title: d.id + ' · ' + d.name, body:
    `<dl class="fields">${dlRow('Status', d.have ? 'Logbron (deels) aanwezig' : 'Logbron toevoegen')}${dlRow('Bron', esc(d.source))}${dlRow('MITRE', `<code>${esc(d.mitre)}</code>`)}</dl><h3>Detectielogica</h3><p>${esc(d.rule)}</p><h3>Velden</h3><p><code>${esc(d.fields)}</code></p><h3>Validatietest</h3><p>${esc(d.test)}</p><h3>Kwetsbaarheden</h3>${d.vulns.map(id => { const v = vulnById(id); return `<button class="link-row" data-goto="#vuln/${id}">${v ? sevBadge(v.severity) : ''} <b>${id}</b> · ${esc(v ? v.title : '')}</button>`; }).join('')}` };
}
function levelDrawer(n) {
  const L = { '4': ['Enterprise', 'Enterprise-IT valt buiten de OT-scope. Geen bestaande HydroSim-componenten geclaimd.'], '3': ['Operationeel beheer', 'Webapp, centrale database, logging en monitoring. De plaatsing is functioneel; de Docker-netwerktoegang staat apart.'], '2': ['Supervisory / SCADA', 'ScadaLTS biedt SCADA/HMI: proceswaarden, alarmen en commando\'s.'], '1': ['Basisbesturing', 'Vijf OpenPLC-besturingen. Zone 0 watertanks, zones 1–4 woonwijken.'], '0': ['Proces', 'EPANET simuleert het waternet; de hardwarebrug is optioneel en niet live geverifieerd.'] }[n];
  return { eyebrow: 'PURDUE / PERA', title: 'Niveau ' + n + ' · ' + L[0], body: `<p>${esc(L[1])}</p><p class="footnote">De Purdue-indeling beschrijft functionele verantwoordelijkheden. Virtuele Docker-netwerken zijn geen bewijs van afzonderlijke fysieke beveiligingszones.</p>` };
}
