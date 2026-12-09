// common.js  (version 1)
// Shared by index.html, scan.html, sqdc.html and inventory_count.html.
// Upload this file next to the pages. Pages import it as "./common.js?v=1", so when this file's
// version changes, the pages that need the new version change their import number too.
//
// What lives here: the Firebase connection, sign-in roles, the shift and break time math,
// the page-link buttons and the list of job types. Anything specific to one page stays in that page.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";

export const COMMON_VERSION = 1;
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
  chart: '<svg viewBox="0 0 24 24"><path d="M4 20h16M7 20v-7M12 20V6M17 20v-10"/></svg>'
};
const NAV_ITEMS = [   // page key, link, label, icon, who may see it
  ['planner', 'index.html', 'Planner', NI.plan, isLeadRole],
  ['scan', 'scan.html', 'Scan station', NI.scan, () => true],
  ['count', 'inventory_count.html', 'Count', NI.count, isLeadRole],
  ['sqdc', 'sqdc.html', 'SQDC', NI.chart, isAdminRole]
];
const NAV_CSS = '.hnavs{display:flex;gap:8px;flex-wrap:wrap;} a.hnav{display:inline-flex;align-items:center;justify-content:center;gap:7px;background:#2e3238;border:1px solid #4a4f57;border-radius:6px;padding:7px 14px;font-size:.84rem;font-weight:600;color:var(--paper,#e8e6e1);text-decoration:none;}' +
  ' a.hnav svg{width:16px;height:16px;stroke:var(--safety,#f08a3a);fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none;} a.hnav:hover{border-color:var(--safety,#f08a3a);} a.hnav svg circle{fill:var(--safety,#f08a3a);stroke:none;}';
// Buttons for every other page this role may open. The shared style goes first in <head>, so a page's own CSS still wins.
export function navHtml(current, role) {
  if (!document.getElementById('tcNavCss')) { const s = document.createElement('style'); s.id = 'tcNavCss'; s.textContent = NAV_CSS; document.head.prepend(s); }
  return NAV_ITEMS.filter(([k, , , , ok]) => k !== current && ok(role)).map(([, href, label, icon]) => `<a class="hnav" href="${href}">${icon} ${label}</a>`).join('');
}
