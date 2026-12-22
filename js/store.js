import { makeSeed, WAREHOUSES } from './seed.js?v=3';
const KEY = 'store-inventory-demo-v1';
export let S;
export let storageOk = true;
export const ME = 'You';

export function load() {
  S = null;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const d = JSON.parse(raw); if (d.version === 1 && Array.isArray(d.items) && Array.isArray(d.moves)) S = d; }
    localStorage.setItem(KEY + '-test', '1'); localStorage.removeItem(KEY + '-test');
  } catch { storageOk = storageWorks(); }
  // Untouched demo data is rebuilt on every visit so its dates stay recent.
  S ??= makeSeed();
}
function storageWorks() { try { localStorage.setItem(KEY + '-test', '1'); localStorage.removeItem(KEY + '-test'); return true; } catch { return false; } }
export function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); storageOk = true; } catch { storageOk = false; } }
export function reset() { try { localStorage.removeItem(KEY); } catch {} S = makeSeed(); }
export const isStoreKey = k => k === KEY || k === null;

const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const round = n => Math.round(n * 100) / 100;
export const getItem = id => S.items.find(i => i.id === id);
export const total = i => round(Object.values(i.stock).reduce((s, n) => s + n, 0));
export const status = i => { const t = total(i); return t <= 0 ? 'out' : i.reorder > 0 && t < i.reorder ? 'low' : 'ok'; };
export const mismatches = id => S.counts.filter(c => !id || c.itemId === id);
export const whName = id => WAREHOUSES.find(w => w.id === id)?.name ?? id;
export const norm = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export function addMove(m) {
  const item = getItem(m.itemId);
  const next = round((item.stock[m.wh] ?? 0) + m.qty);
  if (next < 0) throw new Error(`Only ${item.stock[m.wh] ?? 0} ${item.unit} at ${whName(m.wh)}.`);
  item.stock[m.wh] = next;
  const move = { id: uid('m'), at: Date.now(), by: ME, ...m };
  S.moves.unshift(move); save();
  return move;
}
export function voidMove(id) {
  const m = S.moves.find(x => x.id === id);
  if (!m || m.voided) return;
  addMove({ type: 'reversal', itemId: m.itemId, wh: m.wh, qty: -m.qty, note: `Cancels ${m.type} entry` });
  m.voided = true; save();
}
export function saveCounts(wh, entries) {
  let off = 0;
  for (const [itemId, counted] of entries) {
    const expected = getItem(itemId).stock[wh] ?? 0;
    S.counts = S.counts.filter(c => !(c.itemId === itemId && c.wh === wh));
    if (counted !== expected) { off++; S.counts.unshift({ id: uid('c'), itemId, wh, expected, counted, at: Date.now(), by: ME }); }
    S.lastCounted[`${itemId}|${wh}`] = Date.now();
  }
  save(); return off;
}
export function resolveCount(id, useCounted) {
  const c = S.counts.find(x => x.id === id);
  if (!c) return;
  if (useCounted) {
    const have = getItem(c.itemId).stock[c.wh] ?? 0;
    const qty = Math.max(-have, round(c.counted - c.expected));
    if (qty) addMove({ type: 'corrected', itemId: c.itemId, wh: c.wh, qty, note: `Counted ${c.counted}, system had ${c.expected}` });
  }
  S.counts = S.counts.filter(x => x.id !== id); save();
}
const PREFIX = c => (c.replace(/[^A-Za-z]/g, '') + 'XX').slice(0, 2).toUpperCase();
export function saveItem(data, id) {
  if (id) { Object.assign(getItem(id), data); save(); return getItem(id); }
  const p = PREFIX(data.category);
  const max = S.items.filter(i => i.code.startsWith(p + '-')).reduce((m, i) => Math.max(m, parseInt(i.code.slice(3)) || 0), 100);
  const item = { id: uid('i'), code: `${p}-${max + 1}`, ...data };
  S.items.push(item); save(); return item;
}
export function deleteItem(id) {
  const item = getItem(id);
  S.moves.forEach(m => { if (m.itemId === id) { m.name = item.name; m.unit = item.unit; } });
  S.counts = S.counts.filter(c => c.itemId !== id);
  S.items = S.items.filter(i => i.id !== id); save();
}
/** Quantity issued minus returned in a period. Cancelled entries do not count. */
export function used(id, from, to) {
  return round(S.moves.reduce((s, m) => m.itemId === id && !m.voided && (m.type === 'issued' || m.type === 'returned') && m.at > from && m.at <= to ? s - m.qty : s, 0));
}
