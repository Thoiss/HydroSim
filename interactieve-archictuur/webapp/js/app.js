// HydroSim PERA viewer - app-shell: hash-router, navigatie, SVG-koppeling, events.
'use strict';

const SECTIONS = [
  { id: 'overview', label: 'Overzicht', subs: [] },
  { id: 'architecture', label: 'Architectuur', subs: [['diagram', 'PERA-diagram'], ['segmentatie', 'Netwerksegmentatie'], ['componenten', 'Componenten']] },
  { id: 'kwetsbaarheden', label: 'Kwetsbaarheden', subs: [['register', 'Register'], ['maatregelen', 'Maatregelen'], ['risicomatrix', 'Risicomatrix']] },
  { id: 'scenarios', label: 'Scenario’s', subs: [['aanval', 'Aanvalsscenario’s'], ['purple', 'Purple team'], ['practicum', 'Practicum']] },
  { id: 'operations', label: 'Operations', subs: [['toegang', 'Toegang & poorten'], ['monitoring', 'Monitoring & logbronnen'], ['detectie', 'Detectie & alerting']] },
  { id: 'bronnen', label: 'Bronnen & methode', subs: [] }
];
// entity-prefix -> onderliggende sectie/sub + drawerbouwer
const ENTITY = {
  vuln: { section: 'kwetsbaarheden', sub: 'register', get: id => { const v = vulnById(id); return v && vulnDrawer(v); } },
  component: { section: 'architecture', sub: 'componenten', get: id => { const c = compById(id); return c && componentDrawer(c); } },
  scenario: { section: 'scenarios', sub: 'aanval', get: id => { const s = ATTACK_SCENARIOS.find(x => x.id === id); return s && scenarioDrawer(s); } },
  purple: { section: 'scenarios', sub: 'purple', get: id => { const s = PURPLE_SCENARIOS.find(x => x.id === id); return s && purpleDrawer(s); } },
  detectie: { section: 'operations', sub: 'detectie', get: id => { const d = DETECTIONS.find(x => x.id === id); return d && detectionDrawer(d); } },
  level: { section: 'architecture', sub: 'diagram', get: id => levelDrawer(id) }
};

function parseHash() {
  const raw = (location.hash || '#overview').replace(/^#/, '');
  const [head, tail] = raw.split('/');
  if (ENTITY[head]) { const e = ENTITY[head]; return { section: e.section, sub: e.sub, entity: head, id: tail }; }
  const section = SECTIONS.find(s => s.id === head) ? head : 'overview';
  const sec = SECTIONS.find(s => s.id === section);
  const sub = (sec.subs.find(x => x[0] === tail) || sec.subs[0] || [])[0] || null;
  return { section, sub, entity: null, id: null };
}

const VIEW = {
  overview: () => renderOverview(),
  architecture: sub => renderArchitecture(sub),
  kwetsbaarheden: sub => renderVulns(sub),
  scenarios: sub => renderScenarios(sub),
  operations: sub => renderOperations(sub),
  bronnen: () => renderSources()
};

function renderNav(active) {
  document.getElementById('nav').innerHTML = SECTIONS.map(s =>
    `<button class="nav-btn ${s.id === active ? 'active' : ''}" data-goto="#${s.id}">${esc(s.label)}</button>`).join('');
}
function renderSubnav(section, sub) {
  const sec = SECTIONS.find(s => s.id === section), el = document.getElementById('subnav');
  if (!sec.subs.length) { el.innerHTML = ''; el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = sec.subs.map(([id, label]) =>
    `<button class="sub-btn ${id === sub ? 'active' : ''}" data-goto="#${section}/${id}">${esc(label)}</button>`).join('');
}

function route() {
  const r = parseHash();
  renderNav(r.section);
  renderSubnav(r.section, r.sub);
  document.getElementById('view').innerHTML = VIEW[r.section](r.sub);
  window.scrollTo({ top: 0, behavior: 'instant' in document.documentElement.style ? 'instant' : 'auto' });
  afterRender(r);
  if (r.entity && ENTITY[r.entity]) {
    const d = ENTITY[r.entity].get(r.id);
    if (d) Drawer.open(d.eyebrow, d.title, d.body); else Drawer.close();
  } else { Drawer.close(); }
}

// view-specifieke bedrading na elke render
function afterRender(r) {
  if (r.section === 'architecture' && r.sub === 'diagram') { mountSvg(); }
  if (r.section === 'kwetsbaarheden' && r.sub === 'register') {
    fillVulnTable();
    const q = document.getElementById('vq'); if (q) q.oninput = e => { vState.q = e.target.value; fillVulnTable(); };
    const sv = document.getElementById('vsev'); if (sv) sv.onchange = e => { vState.sev = e.target.value; fillVulnTable(); };
    const cp = document.getElementById('vcomp'); if (cp) cp.onchange = e => { vState.comp = e.target.value; fillVulnTable(); };
  }
  if (r.section === 'kwetsbaarheden' && r.sub === 'risicomatrix') bindMatrix();
  if (r.section === 'scenarios' && r.sub === 'aanval') {
    fillAttack();
    const f = document.getElementById('sfam'); if (f) f.onchange = e => { sState.fam = e.target.value; fillAttack(); };
    const o = document.getElementById('sorig'); if (o) o.onchange = e => { sState.origin = e.target.value; fillAttack(); };
  }
  if (r.section === 'operations' && r.sub === 'toegang') {
    fillAccess();
    const ip = document.getElementById('hostip'); if (ip) ip.oninput = fillAccess;
  }
}

function bindMatrix() {
  const scored = VULNS.filter(v => v.risk.impact > 0 && v.risk.likelihood > 0);
  const buckets = {};
  scored.forEach(v => { const k = v.risk.likelihood + '-' + v.risk.impact; (buckets[k] = buckets[k] || []).push(v); });
  document.querySelectorAll('[data-cell]').forEach(c => c.onclick = () => {
    const list = buckets[c.dataset.cell] || [], [l, i] = c.dataset.cell.split('-');
    document.getElementById('mcell').innerHTML = `<h3>Kans ${l} × impact ${i} = ${l * i}</h3><p>${list.length} bevinding(en).</p>${list.map(v => `<button class="link-row" data-goto="#vuln/${v.id}">${sevBadge(v.severity)} <b>${v.id}</b> · ${esc(v.title)}</button>`).join('') || '<p class="muted">Geen bevindingen in deze cel.</p>'}`;
  });
}

// ---- PERA-plaat ----
function mountSvg() {
  const host = document.getElementById('svgHost'); if (!host) return;
  host.innerHTML = document.getElementById('archTemplate').innerHTML;
  const open = node => {
    if (node === 'net') { location.hash = '#architecture/segmentatie'; return; }
    const cid = NODE_TO_COMPONENT[node] || node;
    if (compById(cid)) location.hash = '#component/' + cid;
  };
  host.querySelectorAll('[data-node]').forEach(el => {
    el.addEventListener('click', () => open(el.dataset.node));
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(el.dataset.node); } });
  });
  host.querySelectorAll('[data-level]').forEach(el => {
    el.addEventListener('click', () => { location.hash = '#level/' + el.dataset.level; });
    el.addEventListener('keydown', e => { if (e.key === 'Enter') location.hash = '#level/' + el.dataset.level; });
  });
}

// ---- globale events ----
function initGlobal() {
  Drawer.init();
  // delegated navigatie
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-goto]');
    if (g) { e.preventDefault(); location.hash = g.dataset.goto; }
  });
  // topbar-acties
  document.getElementById('btnBadges').onclick = e => { document.body.classList.toggle('hiddenbadges'); e.currentTarget.classList.toggle('on'); };
  document.getElementById('btnPrint').onclick = () => window.print();
  const gs = document.getElementById('globalSearch');
  gs.addEventListener('keydown', e => { if (e.key === 'Enter') { vState.q = gs.value; location.hash = '#kwetsbaarheden/register'; } });
  window.addEventListener('hashchange', route);
}

document.addEventListener('DOMContentLoaded', () => { initGlobal(); route(); });
