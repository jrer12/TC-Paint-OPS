// common.js  (version 1)
// Shared by index.html, scan.html, sqdc.html and inventory_count.html.
// Upload this file next to the pages. Pages import it as "./common.js?v=1", so when this file's
// version changes, the pages that need the new version change their import number too.
//
// What lives here: the Firebase connection, sign-in roles, the shift and break time math,
// the page-link buttons and the list of job types. Anything specific to one page stays in that page.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import * as FSM from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";   // the same module, used by the read counter below
import { getAuth } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";

export const COMMON_VERSION = 5;
try { window.__tcCommon = COMMON_VERSION; } catch (e) {}

// If a page needs a newer common.js than the one that was uploaded, say so on screen.
export function needCommon(n) {
  if (COMMON_VERSION >= n) return;
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;background:#c92a2a;color:#fff;padding:10px;font:600 14px Arial,sans-serif;text-align:center';
  d.textContent = 'This page needs a newer common.js (version ' + n + '). Upload the new common.js, then refresh.';
  document.body.appendChild(d);
}

// ---------- Firebase ----------
export const firebaseConfig = {
  apiKey: "AIzaSyCaes5VNDPDNt6ouy87OCfqHlxX2P-clSI",
  authDomain: "tc-paint-ops.firebaseapp.com",
  projectId: "tc-paint-ops",
  storageBucket: "tc-paint-ops.firebasestorage.app",
  messagingSenderId: "1047860171597",
  appId: "1:1047860171597:web:c17ce5e3cd278ad9a65d04"
};
export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

// ---------- roles (operator | lead | admin) ----------
export const isLeadRole = r => r === 'lead' || r === 'admin';
export const isAdminRole = r => r === 'admin';

// ---------- shift hours and breaks ----------
// Stored in Firestore as settings/shift: { start:'HH:MM', end:'HH:MM', days:[1..5], breaks:[{start,end}] }.
// This is the one place the default lives. Time in a step and waits count only the minutes
// inside the shift on working days, minus the breaks.
export const DEFAULT_SHIFT_DOC = {
  start: '08:30', end: '17:30', days: [1, 2, 3, 4, 5],
  breaks: [{ start: '10:30', end: '10:45' }, { start: '12:30', end: '13:00' }, { start: '14:30', end: '14:45' }]
};
export const hm = s => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s || '')); return m ? (+m[1]) * 60 + (+m[2]) : null; };
// Turns a settings/shift document into minutes since midnight. Keeps `cur` for anything missing or invalid.
export function shiftFromDoc(d, cur) {
  const base = cur || shiftFromDoc(DEFAULT_SHIFT_DOC, { start: 510, end: 1050, days: [1, 2, 3, 4, 5], breaks: [] });
  d = d || {};
  const st = hm(d.start), en = hm(d.end);
  if (st == null || en == null || en <= st) return base;
  let bk = base.breaks;
  if (Array.isArray(d.breaks)) bk = d.breaks.map(x => [hm(x && x.start), hm(x && x.end)]).filter(x => x[0] != null && x[1] != null && x[1] > x[0]);
  return { start: st, end: en, days: Array.isArray(d.days) && d.days.length ? d.days : base.days, breaks: bk };
}
export const defaultShift = () => shiftFromDoc(DEFAULT_SHIFT_DOC, { start: 510, end: 1050, days: [1, 2, 3, 4, 5], breaks: [] });

// Seconds between two times (ms) that fall inside the shift on a working day, minus the break windows.
export function workSec(a, b, SHIFT) {
  if (!(b > a)) return 0;
  let tot = 0; const d = new Date(a); d.setHours(0, 0, 0, 0);
  const bk = (SHIFT.breaks || []).filter(x => x[1] > x[0] && x[0] >= SHIFT.start && x[1] <= SHIFT.end).sort((p, q) => p[0] - q[0]);
  const parts = []; let cur = SHIFT.start;
  bk.forEach(x => { if (x[0] > cur) parts.push([cur, x[0]]); cur = Math.max(cur, x[1]); });
  if (SHIFT.end > cur) parts.push([cur, SHIFT.end]);
  for (let n = 0; n < 10 && d.getTime() < b; n++) {
    if (SHIFT.days.includes(d.getDay())) parts.forEach(([m1, m2]) => {
      const s = new Date(d), e = new Date(d);
      s.setHours(Math.floor(m1 / 60), m1 % 60, 0, 0); e.setHours(Math.floor(m2 / 60), m2 % 60, 0, 0);
      const lo = Math.max(a, s.getTime()), hi = Math.min(b, e.getTime());
      if (hi > lo) tot += (hi - lo) / 1000;
    });
    d.setDate(d.getDate() + 1);
  }
  return tot;
}

// ---------- job types ----------
// A job's `kind` field. Jobs saved before types existed have no kind and count as production.
export const JOB_KINDS = {
  production: { label: 'Production', tag: '' },
  rework:     { label: 'Rework',     tag: 'REWORK' },
  prototype:  { label: 'Prototype',  tag: 'PROTOTYPE' },
  rma:        { label: 'RMA',        tag: 'RMA' }
};
export const kindOf = j => (j && j.kind && JOB_KINDS[j.kind]) ? j.kind : 'production';
// Production and rework feed the company numbers (yield, waits, delivery). Prototypes and RMAs are tracked on their own.
export const feedsCompanyNumbers = j => { const k = kindOf(j); return k === 'production' || k === 'rework'; };

// ---------- page-link buttons ----------
const NI = {
  plan: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  scan: '<svg viewBox="0 0 24 24"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/></svg>',
  count: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h10M7 16h10"/><circle cx="9" cy="8" r="1.9"/><circle cx="14" cy="8" r="1.9"/><circle cx="8.5" cy="12" r="1.9"/><circle cx="10" cy="16" r="1.9"/><circle cx="15" cy="16" r="1.9"/></svg>',
  chart: '<svg viewBox="0 0 24 24"><path d="M4 20h16M7 20v-7M12 20V6M17 20v-10"/></svg>',
  usage: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.6 2.7-6 6-6s6 2.4 6 6M16 5.5a3 3 0 0 1 0 5.6M18 14.4c1.8.8 3 2.6 3 5.6"/></svg>',
  chk: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 12l3 3 5-6"/></svg>',
  cost: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M14.8 9.2c-.5-1-1.5-1.5-2.8-1.5-1.6 0-2.7.8-2.7 2s1 1.7 2.7 2.1c1.7.4 2.9.9 2.9 2.2s-1.2 2-2.9 2c-1.4 0-2.5-.6-3-1.7M12 6v1.7M12 16.3V18"/></svg>',
  flow: '<svg viewBox="0 0 24 24"><rect x="2.5" y="8" width="5" height="8" rx="1"/><rect x="16.5" y="8" width="5" height="8" rx="1"/><path d="M7.5 12h9M14 9.5l2.5 2.5-2.5 2.5"/></svg>'
};
const NAV_ITEMS = [   // page key, link, label, icon, who may see it
  ['planner', 'index.html', 'Planner', NI.plan, isLeadRole],
  ['scan', 'scan.html', 'Scan station', NI.scan, () => true],
  ['count', 'inventory_count.html', 'Count', NI.count, isLeadRole],
  ['sqdc', 'sqdc.html', 'SQDC', NI.chart, isAdminRole],
  ['vsm', 'vsm.html', 'Flow map', NI.flow, isAdminRole],
  ['usage', 'usage.html', 'Usage', NI.usage, isAdminRole],
  ['cost', 'costing.html', 'Job costing', NI.cost, isAdminRole],
  ['check', 'datacheck.html', 'Data check', NI.chk, isAdminRole]
];
const NAV_CSS = '.hnavs{display:flex;gap:8px;flex-wrap:wrap;} a.hnav{display:inline-flex;align-items:center;justify-content:center;gap:7px;background:#2e3238;border:1px solid #4a4f57;border-radius:6px;padding:7px 14px;font-size:.84rem;font-weight:600;color:var(--paper,#e8e6e1);text-decoration:none;}' +
  ' a.hnav svg{width:16px;height:16px;stroke:var(--safety,#f08a3a);fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none;} a.hnav:hover{border-color:var(--safety,#f08a3a);} a.hnav svg circle{fill:var(--safety,#f08a3a);stroke:none;}';
// Buttons for every other page this role may open. The shared style goes first in <head>, so a page's own CSS still wins.
export function navHtml(current, role) {
  if (!document.getElementById('tcNavCss')) { const s = document.createElement('style'); s.id = 'tcNavCss'; s.textContent = NAV_CSS; document.head.prepend(s); }
  return NAV_ITEMS.filter(([k, , , , ok]) => k !== current && ok(role)).map(([, href, label, icon]) => `<a class="hnav" href="${href}">${icon} ${label}</a>`).join('');
}

// ---------- browser tab icon: an orange crosshair, the same on every page ----------
export const FAVICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#e8590c"/><g fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"><circle cx="32" cy="32" r="16"/><path d="M32 6v12M32 46v12M6 32h12M46 32h12"/></g><circle cx="32" cy="32" r="3.5" fill="#fff"/></svg>';
(function setTabIcon() { try {
  if (document.querySelector('link[rel="icon"]')) return;
  const a = document.createElement('link'); a.rel = 'icon'; a.type = 'image/svg+xml'; a.href = 'data:image/svg+xml,' + encodeURIComponent(FAVICON_SVG); document.head.appendChild(a);
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');       // a PNG copy for browsers that ignore SVG icons
  x.fillStyle = '#e8590c'; x.beginPath(); if (x.roundRect) x.roundRect(0, 0, 64, 64, 12); else x.rect(0, 0, 64, 64); x.fill();
  x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineWidth = 4; x.lineCap = 'round'; x.beginPath(); x.arc(32, 32, 16, 0, Math.PI * 2); x.stroke();
  [[32,6,32,18],[32,46,32,58],[6,32,18,32],[46,32,58,32]].forEach(([x1,y1,x2,y2]) => { x.beginPath(); x.moveTo(x1,y1); x.lineTo(x2,y2); x.stroke(); });
  x.beginPath(); x.arc(32, 32, 3.5, 0, Math.PI * 2); x.fill();
  const b = document.createElement('link'); b.rel = 'icon'; b.type = 'image/png'; b.sizes = '64x64'; b.href = c.toDataURL('image/png'); document.head.appendChild(b);
} catch (e) {} })();

// ---------- units held back (a step that cannot be finished, but is not rework) ----------
export const HOLD_REASONS = ['Out of stencils', 'Out of paint', 'Missing part', 'Equipment down', 'Other'];

// ---------- Firestore read counter: who is using the reads ----------
// Pages import getDoc, getDocs, onSnapshot and runTransaction from here instead of from Firebase. They work exactly the
// same, but every read the app is billed for is added to a small total that is saved about every 5 minutes to
// usage/<date>__<email> (reads per page). The Usage page (admins) adds these up per person.
// It is an estimate: reads Firebase does behind the scenes (like the staff-list lookups in the security rules) are not seen here.
const _PAGE = (location.pathname.split('/').pop() || 'index').replace(/\.html?$/i, '') || 'index';
let _n = 0, _t = null, _opened = false, _fails = 0;
const _day = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
function _count(n) { if (n > 0 && _fails < 3) { _n += n; if (!_t) _t = setTimeout(_flush, 60000); } }
async function _flush() {
  _t = null;
  const em = String((auth.currentUser && auth.currentUser.email) || '').toLowerCase();
  if (!em) { if (_n && _fails < 3) _t = setTimeout(_flush, 60000); return; }       // not signed in yet: keep the count and try again
  if (!_n && _opened) return;
  const n = _n, d = _day(); _n = 0;
  const body = { email: em, date: d, last: Date.now(), reads: { [_PAGE]: FSM.increment(n) } };
  if (!_opened) body.opens = { [_PAGE]: FSM.increment(1) };
  try { await FSM.setDoc(FSM.doc(db, 'usage', d + '__' + em), body, { merge: true }); _opened = true; _fails = 0; }
  catch (e) { _n += n; _fails++; }                                                  // rules not updated yet, or offline: give up quietly after 3 tries
}
try { addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') _flush(); }); addEventListener('pagehide', () => { _flush(); }); } catch (e) {}
try { window.__tcUsage = { flush: _flush, get pending() { return _n; } }; } catch (e) {}
const _fromCache = s => !!(s && s.metadata && s.metadata.fromCache);
const _pend = d => !!(d && d.metadata && d.metadata.hasPendingWrites);
export const getDocs = (...a) => FSM.getDocs(...a).then(s => { if (!_fromCache(s)) _count(Math.max(1, s.size || 0)); return s; });
export const getDoc = (...a) => FSM.getDoc(...a).then(s => { if (!_fromCache(s)) _count(1); return s; });
export function onSnapshot(ref, ...a) {
  const wrap = cb => { let first = true; return s => { try {
    if (!_fromCache(s) && !_pend(s)) {
      if (typeof s.docChanges === 'function') _count(first ? Math.max(1, s.size || 0) : s.docChanges().filter(c => !_pend(c.doc)).length);
      else _count(1);                                                               // a single document
    } } catch (e) {} first = false; return cb(s); }; };
  const fi = a.findIndex(x => typeof x === 'function');
  if (fi >= 0) a[fi] = wrap(a[fi]);
  else { const oi = a.findIndex(x => x && typeof x.next === 'function'); if (oi >= 0) a[oi] = Object.assign({}, a[oi], { next: wrap(a[oi].next.bind(a[oi])) }); }
  return FSM.onSnapshot(ref, ...a);
}
export const runTransaction = (d, fn, o) => FSM.runTransaction(d, tx => fn(new Proxy(tx, { get: (t, k) => {
  if (k === 'get') return async (...b) => { const s = await t.get(...b); _count(1); return s; };
  return typeof t[k] === 'function' ? t[k].bind(t) : t[k]; } })), o);
