// HydroSim PERA viewer - gedeelde helpers (escaping, element-bouw, risico, drawer, router-state).
'use strict';

// HTML-escape voor tekst die in innerHTML belandt.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

// Severity -> volgorde/kleurklasse (CSS: .sev-kritiek etc.)
const SEV_ORDER = { 'Kritiek': 5, 'Hoog': 4, 'Middel': 3, 'Laag': 2, 'Info': 1, 'Historisch': 0, 'Gemitigeerd': 0, 'n.v.t.': 0 };
const sevKey = s => 'sev-' + String(s || '').toLowerCase().replace(/[^a-z]/g, '');

// Risico = impact x kans -> klasse + kleur. Gebruikt door register en matrix.
function riskClass(score) {
  if (score >= 20) return { label: 'Kritiek', key: 'r-krit' };
  if (score >= 12) return { label: 'Hoog', key: 'r-hoog' };
  if (score >= 6) return { label: 'Middel', key: 'r-mid' };
  return { label: 'Laag', key: 'r-laag' };
}

// Lookup-helpers over de datasets (globaal gedefinieerd in data-*.js).
const vulnById = id => (typeof VULNS !== 'undefined' ? VULNS.find(v => v.id === id) : null);
const compById = id => (typeof COMPONENTS !== 'undefined' ? COMPONENTS.find(c => c.id === id) : null);

// Scenario's die aan een kwetsbaarheid hangen.
function scenariosFor(vulnId) {
  if (typeof ATTACK_SCENARIOS === 'undefined') return [];
  return ATTACK_SCENARIOS.filter(s => (s.vulns || []).includes(vulnId));
}
function purpleFor(vulnId) {
  if (typeof PURPLE_SCENARIOS === 'undefined') return [];
  return PURPLE_SCENARIOS.filter(s => (s.vulns || []).includes(vulnId));
}

// --- Detail-drawer (één consistente component voor de hele site) -----------
const Drawer = {
  el: null, title: null, eyebrow: null, body: null,
  init() {
    this.el = document.getElementById('drawer');
    this.title = document.getElementById('drawerTitle');
    this.eyebrow = document.getElementById('drawerEyebrow');
    this.body = document.getElementById('drawerBody');
    document.getElementById('drawerClose').onclick = () => this.close();
    this.el.addEventListener('click', e => { if (e.target === this.el) this.close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') this.close(); });
  },
  open(eyebrow, title, bodyHtml) {
    this.eyebrow.textContent = eyebrow;
    this.title.textContent = title;
    this.body.innerHTML = bodyHtml;
    this.el.classList.add('open');
    document.getElementById('drawerClose').focus();
  },
  close() { this.el.classList.remove('open'); }
};

// Kleine DOM-helper.
function h(tag, attrs = {}, html = '') {
  const e = document.createElement(tag);
  for (const k in attrs) {
    if (k === 'class') e.className = attrs[k];
    else if (k.startsWith('data') || k === 'role' || k === 'tabindex' || k === 'aria-label') e.setAttribute(k, attrs[k]);
    else e[k] = attrs[k];
  }
  if (html) e.innerHTML = html;
  return e;
}
