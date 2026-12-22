import { WAREHOUSES as W, CATEGORIES, COMPANY, stepFor } from './seed.js?v=2';
import * as db from './store.js?v=2';
import { total, status, getItem, whName, norm, round, mismatches } from './store.js?v=2';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = n => (Number(n) || 0).toLocaleString('en-GB', { maximumFractionDigits: 2 }).replace('-', '−');
const signed = n => (n > 0 ? '+' : '') + fmt(n);
const plural = (n, one, many = one + 's') => `${fmt(n)} ${n === 1 ? one : many}`;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const DAY = 864e5;
const day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const ISO = t => { const d = new Date(t); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString(); };
function when(t) {
  const d = new Date(t), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / DAY);
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return days === 0 ? `Today ${time}` : days === 1 ? `Yesterday ${time}` : `${day(t)} ${time}`;
}
const options = (list, sel, first) => (first ? `<option value="">${esc(first)}</option>` : '') +
  list.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(l)}</option>`; }).join('');
const whOptions = W.map(w => [w.id, w.name]);
const TYPES = { received: 'Received', issued: 'Issued', returned: 'Returned', corrected: 'Count correction', reversal: 'Cancellation' };
const categories = () => [...new Set([...CATEGORIES, ...db.S.items.map(i => i.category)])].sort();
const changed = new Set();

/* ---------- Messages and dialogs ---------- */
function toast(text, action, fn) {
  const t = document.createElement('div'); t.className = 'toast';
  t.innerHTML = `<span>${esc(text)}</span>`;
  if (action) { const b = document.createElement('button'); b.textContent = action; b.onclick = () => { t.remove(); fn(); }; t.append(b); }
  $('#toasts').replaceChildren(t);
  setTimeout(() => t.remove(), action ? 8000 : 4000);
}
function openDialog(cls, html, label) {
  const d = document.createElement('dialog');
  d.className = cls; d.setAttribute('aria-label', label); d.innerHTML = html;
  document.body.append(d);
  d.close2 = v => {
    if (d.classList.contains('closing')) return;
    d.classList.add('closing');
    setTimeout(() => { d.close(); d.remove(); d.done?.(v); }, calm() ? 0 : 170);
  };
  d.addEventListener('cancel', e => { e.preventDefault(); d.close2(); });
  d.addEventListener('mousedown', e => {
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close2();
  });
  d.addEventListener('click', e => { if (e.target.closest('[data-close]')) d.close2(); });
  d.showModal();
  return d;
}
function ask(title, text, yes, danger) {
  return new Promise(res => {
    const d = openDialog('box', `<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="acts"><button class="btn" data-close>Keep as is</button><button class="btn ${danger ? 'danger' : 'main'}" data-yes>${esc(yes)}</button></div>`, title);
    d.done = v => res(!!v);
    $('[data-yes]', d).onclick = () => d.close2(true);
  });
}
function download(name, rows) {
  // A leading quote stops spreadsheets from running text cells as formulas.
  const cell = v => { let s = String(v ?? ''); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`${name} downloaded`);
}
const today = () => ISO(Date.now()).slice(0, 10);

/* ---------- Item picker ---------- */
let pickerId = 0;
function picker(host, selected, onPick) {
  const id = `pick${++pickerId}`;
  host.innerHTML = `<div class="combo"><input class="in" id="${host.dataset.for}" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}" autocomplete="off" placeholder="Type a name or code"><ul class="opts" id="${id}" role="listbox" aria-label="Items" hidden></ul></div>`;
  const input = $('input', host), list = $('ul', host);
  let hits = [], at = 0, value = selected;
  const label = i => i ? i.name : '';
  input.value = label(getItem(value));
  const show = () => {
    const q = value && input.value === label(getItem(value)) ? '' : input.value;
    hits = search(db.S.items, q).sort((a, b) => a.name.localeCompare(b.name));
    at = Math.max(0, hits.findIndex(i => i.id === value));
    list.hidden = false; input.setAttribute('aria-expanded', 'true');
    list.innerHTML = hits.map((i, n) => `<li role="option" id="${id}-${n}" data-n="${n}"><span>${esc(i.name)}</span><span class="muted num">${fmt(total(i))} ${esc(i.unit)}</span></li>`).join('') || '<li class="none">No item matches</li>';
    mark();
  };
  const mark = () => {
    $$('[role=option]', list).forEach((li, n) => li.setAttribute('aria-selected', n === at));
    if (hits.length) { input.setAttribute('aria-activedescendant', `${id}-${at}`); $(`#${id}-${at}`).scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  };
  const hide = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const choose = n => { if (!hits[n]) return; value = hits[n].id; input.value = label(hits[n]); hide(); onPick(value); };
  input.onfocus = () => input.select();
  input.onclick = show;
  input.oninput = () => { value = null; onPick(null); show(); };
  input.onblur = () => { if (!value) { const m = db.S.items.find(i => norm(i.name) === norm(input.value)); if (m) { value = m.id; onPick(value); } } hide(); };
  input.onkeydown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (list.hidden) return show(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % (hits.length || 1); mark(); }
    else if (e.key === 'Enter' && !list.hidden) { e.preventDefault(); choose(at); }
    else if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); hide(); }
  };
  list.onmousedown = e => { e.preventDefault(); const li = e.target.closest('[data-n]'); if (li) choose(+li.dataset.n); };
}
function search(items, q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter(i => { const t = `${i.name} ${i.code} ${i.category} ${i.supplier}`.toLowerCase(); return words.every(w => t.includes(w)); });
}

/* ---------- Stock ---------- */
const F = { view: 'all', q: '', wh: '', cat: '', sort: 'status', dir: 1 };
const RANK = { out: 0, low: 1, ok: 3 };
const lastMove = () => { const m = {}; for (const x of db.S.moves) if (!m[x.itemId] || x.at > m[x.itemId]) m[x.itemId] = x.at; return m; };
const statusText = { out: 'Out of stock', low: 'Below reorder level', ok: 'In stock' };
const rank = i => status(i) === 'ok' && mismatches(i.id).length ? 2 : RANK[status(i)];
const SORTS = { name: 'Name', code: 'Code', category: 'Category', har: W[0].name, mil: W[1].name, nor: W[2].name, total: 'Total', reorder: 'Reorder level', status: 'Status', last: 'Last movement' };

function stockRows() {
  const last = lastMove();
  let list = search(db.S.items, F.q).filter(i => (!F.wh || F.wh in i.stock) && (!F.cat || i.category === F.cat));
  const n = { all: list.length, low: 0, out: 0, off: 0 };
  for (const i of list) { const s = status(i); if (s !== 'ok') n[s]++; if (mismatches(i.id).length) n.off++; }
  if (F.view === 'off') list = list.filter(i => mismatches(i.id).length);
  else if (F.view !== 'all') list = list.filter(i => status(i) === F.view);
  const val = { name: i => i.name, code: i => i.code, category: i => i.category, total, reorder: i => i.reorder, status: rank, last: i => last[i.id] ?? 0 }[F.sort] ?? (i => i.stock[F.sort] ?? -1);
  list.sort((a, b) => { const x = val(a), y = val(b); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * F.dir || a.name.localeCompare(b.name); });
  return { list, n, last };
}
function stockView() {
  const th = (k, label, cls = '') => `<th scope="col" class="${cls}" data-th="${k}"><button type="button" data-sort="${k}">${label}</button></th>`;
  main.innerHTML = `
  <div class="head"><div><h1>Stock</h1><p>${COMPANY}, ${plural(db.S.items.length, 'item')} in ${W.length} warehouses</p></div>
    <div class="row not-s"><button class="btn" data-act="csv-stock">Download CSV</button><a class="btn main" href="#/count">Count stock</a></div></div>
  <div class="views" role="group" aria-label="Show"></div>
  <div class="tools">
    <input class="in search" id="q" type="search" placeholder="Search name, code or supplier" aria-label="Search stock" value="${esc(F.q)}">
    <select class="in" id="f-wh" aria-label="Warehouse">${options(whOptions, F.wh, 'All warehouses')}</select>
    <select class="in" id="f-cat" aria-label="Category">${options(categories(), F.cat, 'All categories')}</select>
    <select class="in sortsel" id="f-sort" aria-label="Sort by">${Object.entries(SORTS).map(([k, l]) => `<option value="${k}">Sort: ${esc(l)}</option>`).join('')}</select>
  </div>
  <table class="stock-t list"><caption class="sr">Stock by item. Choose a column heading to sort.</caption><thead><tr>
    ${th('name', 'Item')}${th('code', 'Code', 'c-code')}${th('category', 'Category', 'c-cat')}${W.map(w => th(w.id, w.short, 'num')).join('')}${th('total', 'Total', 'num')}<th scope="col">Unit</th>${th('reorder', 'Reorder level', 'num')}<th scope="col" class="c-lvl">Level</th>${th('status', 'Status')}${th('last', 'Last moved', 'c-last')}
  </tr></thead><tbody></tbody></table><div id="none"></div>`;
  $('#q').oninput = e => { F.q = e.target.value; drawStock(); };
  $('#f-wh').onchange = e => { F.wh = e.target.value; drawStock(); };
  $('#f-cat').onchange = e => { F.cat = e.target.value; drawStock(); };
  $('#f-sort').onchange = e => { F.sort = e.target.value; F.dir = ['total', 'last', 'har', 'mil', 'nor', 'reorder'].includes(F.sort) ? -1 : 1; drawStock(); };
  $('.stock-t thead').onclick = e => {
    const k = e.target.closest('[data-sort]')?.dataset.sort; if (!k) return;
    if (F.sort === k) F.dir *= -1; else { F.sort = k; F.dir = 1; }
    drawStock();
  };
  $('.views').onclick = e => { const b = e.target.closest('[data-view]'); if (b) { F.view = b.dataset.view; drawStock(); } };
  const body = $('.stock-t tbody');
  body.onclick = e => { const r = e.target.closest('tr'); if (r) itemPanel(r.dataset.id); };
  body.onkeydown = e => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const r = e.target.closest('tr'), n = e.key === 'ArrowDown' ? r.nextElementSibling : r.previousElementSibling;
    if (n) { e.preventDefault(); $('.name', n).focus(); }
  };
  drawStock(true);
}
function stockCells(i, last) {
  const s = status(i), t = total(i), off = mismatches(i.id);
  const pct = s === 'out' ? 0 : i.reorder ? Math.min(100, t / i.reorder * 50) : 100;
  return `<td class="s-left r1"><button type="button" class="name">${esc(i.name)}</button><span class="sites">${W.filter(w => w.id in i.stock).map(w => `${esc(w.short)} ${fmt(i.stock[w.id])}`).join(' · ')}</span></td>
  <td class="c-code muted hide-s">${esc(i.code)}</td><td class="muted hide-s c-cat">${esc(i.category)}</td>
  ${W.map(w => `<td class="num hide-s ${F.wh === w.id ? 'on' : F.wh ? 'dim' : ''}">${w.id in i.stock ? fmt(i.stock[w.id]) : '<span class="dim" title="Not kept here">–</span>'}</td>`).join('')}
  <td class="num tot s-right r1">${fmt(t)}<span class="unit only-s"> ${esc(i.unit)}</span></td><td class="muted hide-s u">${esc(i.unit)}</td>
  <td class="num hide-s">${i.reorder ? fmt(i.reorder) : '<span class="dim">–</span>'}</td>
  <td class="hide-s c-lvl"><span class="lvl ${s}" aria-hidden="true"><i style="width:${pct}%"></i>${i.reorder ? '<u></u>' : ''}</span></td>
  <td class="s-full">${s === 'ok' && off.length ? '' : `<span class="st-${s}">${statusText[s]}</span>`}${off.length ? `<span class="st-low" title="${off.map(c => `${esc(whName(c.wh))}: counted ${fmt(c.counted)}, system ${fmt(c.expected)}`).join('. ')}">${s === 'ok' ? 'Count' : ', count'} off by ${off.map(c => signed(round(c.counted - c.expected))).join(', ')}</span>` : ''}</td>
  <td class="c-last muted hide-s">${last[i.id] ? when(last[i.id]).replace(/ \d\d:\d\d$/, '') : '–'}</td>`;
}
function drawStock(first) {
  const body = $('.stock-t tbody'); if (!body) return;
  const { list, n, last } = stockRows();
  $('.views').innerHTML = [['all', 'All<span class="long"> items</span>', n.all], ['low', 'Below reorder<span class="long"> level</span>', n.low], ['out', 'Out of stock', n.out], ['off', 'Count<span class="long"> does not match</span><span class="only-s"> off</span>', n.off]]
    .map(([k, l, c]) => `<button type="button" data-view="${k}" class="${c && (k === 'out' || k === 'low') ? k : k === 'off' && c ? 'low' : ''}" aria-pressed="${F.view === k}">${l}<b>${c}</b></button>`).join('');
  if (document.activeElement === document.body && !first) $(`[data-view=${F.view}]`).focus({ preventScroll: true });
  $$('[data-th]').forEach(th => th.dataset.th === F.sort ? th.setAttribute('aria-sort', F.dir > 0 ? 'ascending' : 'descending') : th.removeAttribute('aria-sort'));
  $('#f-sort').value = F.sort;
  const old = new Map($$('tr', body).map(r => [r.dataset.id, r])), move = !first && !calm();
  const before = new Map(); if (move) old.forEach((r, id) => before.set(id, r.getBoundingClientRect().top));
  const rows = list.map(i => { const r = old.get(i.id) ?? document.createElement('tr'); r.dataset.id = i.id; r.innerHTML = stockCells(i, last); return r; });
  body.replaceChildren(...rows);
  if (move) {
    const tops = rows.map(r => r.getBoundingClientRect().top), h = innerHeight;
    rows.forEach((r, k) => {
      if (tops[k] > h) return;
      const from = before.get(r.dataset.id);
      if (from === undefined) r.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
      else if (Math.abs(from - tops[k]) > 1) r.animate([{ transform: `translateY(${Math.max(-h, Math.min(h, from - tops[k]))}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' });
    });
  }
  for (const r of rows) if (changed.has(r.dataset.id)) $$('td', r).forEach(td => td.animate([{ backgroundColor: '#cfe0ff' }, { backgroundColor: '#cfe0ff', offset: .4 }, { backgroundColor: 'transparent' }], { duration: 2200 }));
  changed.clear();
  $('.stock-t').hidden = !list.length;
  $('#none').innerHTML = list.length ? '' : !db.S.items.length
    ? '<div class="empty"><strong>No items yet</strong><p>Add your first item on the <a href="#/items">Items</a> screen.</p></div>'
    : `<div class="empty"><strong>${F.q || F.wh || F.cat || F.view === 'all' ? 'No items match' : 'Nothing here right now'}</strong><p><button class="link" data-act="clear">Show all items</button></p></div>`;
}

/* ---------- Item panel ---------- */
function historyChart(item) {
  const from = Date.now() - 42 * DAY, w = 440, h = 120;
  const ms = db.S.moves.filter(m => m.itemId === item.id && m.at > from).sort((a, b) => b.at - a.at);
  let bal = total(item); const pts = [[Date.now(), bal]];
  for (const m of ms) { pts.push([m.at, bal]); bal = round(bal - m.qty); pts.push([m.at, bal]); }
  pts.push([from, bal]); pts.reverse();
  const max = Math.max(...pts.map(p => p[1]), item.reorder, 1) * 1.08;
  const x = t => (t - from) / (Date.now() - from) * w, y = v => h - v / max * h;
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Total stock over the last 6 weeks. From ${fmt(pts[0][1])} to ${fmt(total(item))} ${esc(item.unit)}.">
    <path d="M0 ${h}H${w}" stroke="#d4d4d4" vector-effect="non-scaling-stroke"/>
    ${item.reorder ? `<path d="M0 ${y(item.reorder)}H${w}" stroke="#a84a08" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>` : ''}
    <path d="M${pts.map(p => `${x(p[0]).toFixed(1)} ${y(p[1]).toFixed(1)}`).join('L')}" fill="none" stroke="#2563eb" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
    <p class="muted" style="font-size:12.5px;display:flex;justify-content:space-between;margin-top:6px"><span>${day(from)}</span>${item.reorder ? '<span>Dashed line: reorder level</span>' : ''}<span>Today</span></p>`;
}
function itemPanel(id) {
  const i = getItem(id); if (!i) return;
  const d = openDialog('panel', '', i.name);
  const draw = () => {
    const s = status(i), ms = db.S.moves.filter(m => m.itemId === id);
    d.innerHTML = `<div class="p-top"><div><h2>${esc(i.name)}</h2><p class="muted">${esc(i.code)}, ${esc(i.category)}</p></div><button class="btn small" data-close>Close</button></div>
    <div class="p-body"><p class="big">${fmt(total(i))} <span class="muted" style="font-size:15px;font-weight:400;letter-spacing:0">${esc(i.unit)}</span></p>
    <p class="st-${s}">${statusText[s]}${i.reorder ? `<span class="muted" style="font-weight:400">, reorder level ${fmt(i.reorder)}</span>` : ''}</p>
    <div class="row" style="margin-top:14px"><a class="btn main go" href="#/receive?item=${id}">Receive</a><a class="btn go" href="#/issue?item=${id}">Issue</a><button class="btn" data-edit>Edit item</button></div>
    ${mismatches(id).map(c => `<div class="notebox"><p><strong>Count does not match at ${esc(whName(c.wh))}.</strong> ${esc(c.by)} counted ${fmt(c.counted)}, the system had ${fmt(c.expected)}.</p>
      <div class="row"><button class="btn small" data-use="${c.id}">Use counted quantity</button><button class="btn small" data-keep="${c.id}">Keep system quantity</button></div></div>`).join('')}
    <h3>By warehouse</h3><table><thead><tr><th scope="col">Warehouse</th><th scope="col" class="num">Quantity</th><th scope="col">Last counted</th></tr></thead><tbody>
    ${W.filter(w => w.id in i.stock).map(w => `<tr><td>${esc(w.name)}</td><td class="num">${fmt(i.stock[w.id])}</td><td class="muted">${db.S.lastCounted[`${id}|${w.id}`] ? day(db.S.lastCounted[`${id}|${w.id}`]) : 'Never'}</td></tr>`).join('')}</tbody></table>
    <h3>Last 6 weeks</h3>${historyChart(i)}
    <p style="margin-top:14px" class="muted">Supplier: ${esc(i.supplier || 'not set')}</p>
    <h3>Recent movements</h3>${ms.length ? `<table><tbody>${ms.slice(0, 8).map(m => `<tr class="${m.voided ? 'void' : ''}"><td>${TYPES[m.type]}${m.voided ? ' (cancelled)' : ''}<br><span class="muted">${when(m.at)}, ${esc(whName(m.wh))}</span></td><td class="num strike">${signed(m.qty)}</td></tr>`).join('')}</tbody></table>
    <p style="margin-top:12px"><button class="link" data-all>See all ${plural(ms.length, 'movement')}</button></p>` : '<p class="muted">Nothing recorded yet.</p>'}</div>`;
  };
  draw();
  d.addEventListener('click', async e => {
    const go = e.target.closest('.go'), t = e.target;
    if (go) d.close2();
    if (t.dataset.use || t.dataset.keep) { settle(t.dataset.use || t.dataset.keep, !!t.dataset.use); draw(); $('[data-close]', d).focus(); }
    if (t.matches('[data-edit]')) { d.close2(); itemForm(id); }
    if (t.matches('[data-all]')) { d.close2(); Object.assign(M, { q: i.name, type: '', wh: '', from: '', to: '', n: 100 }); location.hash = '#/movements'; }
  });
}
function settle(id, use) {
  const c = db.S.counts.find(x => x.id === id), i = getItem(c.itemId);
  db.resolveCount(id, use); changed.add(i.id);
  toast(use ? `${i.name} corrected to the counted quantity` : `${i.name} kept at the system quantity`);
  refresh();
}

/* ---------- Receive and issue ---------- */
const setErr = (form, name, text) => {
  const el = $(`[data-err=${name}]`, form), input = $(`[name=${name}], #${name}`, form);
  el.textContent = text || ''; if (input) { text ? input.setAttribute('aria-invalid', 'true') : input.removeAttribute('aria-invalid'); }
  return text ? input : null;
};
const parseQty = v => { const n = round(parseFloat(String(v).replace(',', '.'))); return n > 0 && n <= 1e6 ? n : null; };
const field = (name, label, control, hint = '') => `<div class="field"><label for="${name}">${label}</label>${control}${hint}<p class="err" data-err="${name}" role="alert"></p></div>`;
function recent(types, title) {
  const ms = db.S.moves.filter(m => types.includes(m.type)).slice(0, 12);
  return `<h2>${title}</h2>${ms.length ? `<table class="list"><thead><tr><th scope="col">When</th><th scope="col">Item</th><th scope="col">Warehouse</th><th scope="col" class="num">Quantity</th></tr></thead><tbody>${ms.map(m => `<tr class="${m.voided ? 'void' : ''}" data-id="${m.id}">
    <td class="muted s-left r2">${when(m.at)}</td><td class="s-left r1">${esc(getItem(m.itemId)?.name ?? m.name)}${m.voided ? ' (cancelled)' : ''}</td><td class="muted s-right r2">${esc(whName(m.wh))}</td><td class="num s-right r1 strike">${signed(m.qty)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Nothing recorded yet.</p>'}`;
}
function moveForm(kind, itemId) {
  const isIn = kind === 'receive';
  let item = getItem(itemId) ?? null;
  main.innerHTML = `<div class="head"><div><h1>${isIn ? 'Receive stock' : 'Issue stock'}</h1><p>${isIn ? 'Record a delivery, or items that came back unused.' : 'Record items leaving a warehouse.'}</p></div></div>
  <div class="split"><form novalidate>
    ${isIn ? `<fieldset><legend>What is this?</legend><label class="radio"><input type="radio" name="kind" value="received" checked> Delivery from a supplier</label><label class="radio"><input type="radio" name="kind" value="returned"> Returned unused</label></fieldset>` : ''}
    <div class="field"><label for="item">Item</label><div id="pick" data-for="item"></div><p class="err" data-err="item" role="alert"></p></div>
    <div class="two">${field('wh', 'Warehouse', `<select class="in" name="wh" id="wh"></select>`)}
    ${field('qty', 'Quantity', `<input class="in" name="qty" id="qty" inputmode="decimal" autocomplete="off">`)}</div>
    <p class="hint" id="after" style="margin:-10px 0 14px" aria-live="polite"></p>
    ${isIn ? `<div class="two" data-for-kind="received">${field('supplier', 'Supplier', `<select class="in" name="supplier" id="supplier">${options(db.S.suppliers, '', 'Choose a supplier')}</select>`)}${field('ref', 'Delivery note number', '<input class="in" name="ref" id="ref" maxlength="40" autocomplete="off">')}</div>
      <div data-for-kind="returned" hidden>${field('place', 'Returned from', `<select class="in" name="place" id="place">${options(db.S.places, '', 'Choose a place')}</select>`)}</div>`
    : `<div class="two">${field('place', 'Used at', `<select class="in" name="place" id="place">${options(db.S.places, '', 'Choose a place')}</select>`)}${field('person', 'Given to', '<input class="in" name="person" id="person" maxlength="60" autocomplete="off">')}</div>
      ${field('note', 'Reason', '<input class="in" name="note" id="note" maxlength="120" autocomplete="off">')}`}
    <button class="btn main" type="submit">${isIn ? 'Add to stock' : 'Issue stock'}</button>
  </form><section id="recent"></section></div>`;
  const form = $('form'), el = form.elements;
  const mode = () => isIn ? el.kind.value : 'issued';
  const drawRecent = () => { $('#recent').innerHTML = recent(isIn ? ['received', 'returned'] : ['issued'], isIn ? 'Latest deliveries and returns' : 'Latest issues'); };
  const fillWh = () => {
    const keep = el.wh.value, list = W.filter(w => isIn || !item || (item.stock[w.id] ?? 0) > 0);
    el.wh.innerHTML = options(list.map(w => [w.id, item ? `${w.name} (${fmt(item.stock[w.id] ?? 0)})` : w.name]), keep, list.length ? 'Choose a warehouse' : 'None in stock');
  };
  const preview = () => {
    const q = parseQty(el.qty.value), out = $('#after');
    if (!item || !q || !el.wh.value) { out.textContent = item ? `Total now: ${fmt(total(item))} ${item.unit}` : ''; out.className = 'hint'; return; }
    const have = item.stock[el.wh.value] ?? 0, next = round(total(item) + (isIn ? q : -q));
    const short = !isIn && q > have, low = item.reorder && next < item.reorder;
    out.className = 'hint ' + (short ? 'st-out' : low ? 'st-low' : '');
    out.textContent = short ? `Only ${fmt(have)} ${item.unit} at ${whName(el.wh.value)}` : `Total after this: ${fmt(next)} ${item.unit}${low ? `, below the reorder level of ${fmt(item.reorder)}` : ''}`;
  };
  const setItem = id => { item = getItem(id) ?? null; fillWh(); if (item && isIn && db.S.suppliers.includes(item.supplier)) el.supplier.value = item.supplier; if (item) setErr(form, 'item'); preview(); };
  picker($('#pick'), itemId, setItem); setItem(itemId); drawRecent();
  form.oninput = e => { if (e.target.name && $(`[data-err=${e.target.name}]`, form)) setErr(form, e.target.name); preview(); };
  form.onchange = () => { if (isIn) $$('[data-for-kind]').forEach(b => { b.hidden = b.dataset.forKind !== mode(); }); preview(); };
  form.onsubmit = e => {
    e.preventDefault();
    const type = mode(), q = parseQty(el.qty.value), wh = el.wh.value;
    const need = (n, t) => setErr(form, n, el[n].value.trim() ? '' : t);
    const bad = [setErr(form, 'item', item ? '' : 'Choose an item from the list.'), need('wh', 'Choose a warehouse.'),
      setErr(form, 'qty', !q ? 'Enter a number above 0.' : !isIn && wh && item && q > (item.stock[wh] ?? 0) ? `Only ${fmt(item.stock[wh] ?? 0)} available.` : ''),
      ...(type === 'received' ? [need('supplier', 'Choose a supplier.'), need('ref', 'Enter the delivery note number.')] : [need('place', 'Choose a place.')]),
      ...(type === 'issued' ? [need('person', 'Enter who took it.'), need('note', 'Enter a reason.')] : [])].filter(Boolean);
    if (bad.length) return bad[0].focus();
    const extra = type === 'received' ? { supplier: el.supplier.value, ref: el.ref.value.trim() } : type === 'returned' ? { place: el.place.value } : { place: el.place.value, person: el.person.value.trim(), note: el.note.value.trim() };
    const m = db.addMove({ type, itemId: item.id, wh, qty: isIn ? q : -q, ...extra });
    changed.add(item.id); storageNote();
    toast(`${TYPES[type]} ${fmt(q)} ${item.unit} of ${item.name}`, 'Undo', () => { tryVoid(m.id); });
    moveForm(kind); $('#item').focus();
    if (!calm()) $$(`#recent tr[data-id="${m.id}"] td`).forEach(td => td.animate([{ backgroundColor: '#cfe0ff' }, { backgroundColor: 'transparent' }], { duration: 1800 }));
  };
}
function tryVoid(id) {
  const m = db.S.moves.find(x => x.id === id);
  if (!m || !getItem(m.itemId)) return toast('This item was deleted, so the entry cannot be cancelled.');
  try { db.voidMove(id); changed.add(m.itemId); toast('Entry cancelled and stock put back'); refresh(); }
  catch (e) { toast(`Cannot cancel this entry. ${e.message}`); }
}

/* ---------- Count ---------- */
const C = { wh: 'har', cat: 'Cleaning', hide: false, draft: {} };
function countView() {
  const open = db.S.counts;
  main.innerHTML = `<div class="head"><div><h1>Count stock</h1><p>Type what is on the shelf. Anything that does not match is listed for you to settle.</p></div></div>
  ${open.length ? `<section class="section"><h2>${plural(open.length, 'count')} to settle</h2><table class="list"><thead><tr><th scope="col">Item</th><th scope="col">Warehouse</th><th scope="col" class="num">System</th><th scope="col" class="num">Counted</th><th scope="col" class="num">Difference</th><th scope="col">Counted by</th><th scope="col"><span class="sr">Actions</span></th></tr></thead><tbody>
  ${open.map(c => `<tr><td class="s-left r1">${esc(getItem(c.itemId).name)}</td><td class="muted s-left r2">${esc(whName(c.wh))}</td><td class="num hide-s">${fmt(c.expected)}</td><td class="num hide-s">${fmt(c.counted)}</td><td class="num st-low s-right r1">${signed(round(c.counted - c.expected))}</td><td class="muted s-right r2">${esc(c.by)}, ${day(c.at)}</td>
  <td class="s-full"><div class="row" style="justify-content:flex-end"><button class="btn small" data-use="${c.id}" aria-label="Use counted quantity for ${esc(getItem(c.itemId).name)}">Use counted</button><button class="btn small" data-keep="${c.id}" aria-label="Keep system quantity for ${esc(getItem(c.itemId).name)}">Keep system</button></div></td></tr>`).join('')}</tbody></table></section>` : ''}
  <section><h2>New count</h2><div class="tools" style="margin-top:10px"><select class="in" id="c-wh" aria-label="Warehouse">${options(whOptions, C.wh)}</select><select class="in" id="c-cat" aria-label="Category">${options(categories(), C.cat, 'All categories')}</select>
  <label class="radio"><input type="checkbox" id="c-hide" ${C.hide ? 'checked' : ''}> Hide system quantity</label></div><form id="c-form"></form></section>`;
  $('#c-wh').onchange = e => { C.wh = e.target.value; list(); };
  $('#c-cat').onchange = e => { C.cat = e.target.value; list(); };
  $('#c-hide').onchange = e => { C.hide = e.target.checked; list(); };
  const form = $('#c-form');
  const read = v => { const n = parseFloat(String(v).replace(',', '.')); return String(v).trim() === '' ? null : n >= 0 && n <= 1e6 && /^\s*\d+([.,]\d+)?\s*$/.test(v) ? round(n) : NaN; };
  const drafts = () => Object.entries(C.draft).filter(([k, v]) => k.endsWith('|' + C.wh) && getItem(k.split('|')[0]) && read(v) !== null).map(([k, v]) => [k.split('|')[0], read(v)]);
  const diff = (i, v) => { const n = read(v); return n === null ? '' : Number.isNaN(n) ? '<span class="st-out">Not a number</span>' : C.hide ? 'Entered' : n === i.stock[C.wh] ? 'Matches' : `<span class="st-low">${signed(round(n - i.stock[C.wh]))}</span>`; };
  const bar = () => {
    const d = drafts(), bad = d.filter(x => Number.isNaN(x[1])).length, off = d.filter(([id, n]) => n !== getItem(id).stock[C.wh]).length;
    $('#c-sum').textContent = !d.length ? 'Nothing counted yet' : bad ? `${plural(bad, 'entry', 'entries')} to fix` : `${plural(d.length, 'item')} counted${C.hide ? '' : off ? `, ${off} not matching` : ', all match'}`;
    $('#c-save').disabled = !d.length || bad > 0;
  };
  function list() {
    const items = db.S.items.filter(i => C.wh in i.stock && (!C.cat || i.category === C.cat)).sort((a, b) => a.name.localeCompare(b.name));
    form.innerHTML = items.length ? `<table class="list"><thead><tr><th scope="col">Item</th><th scope="col">Code</th><th scope="col">Last counted</th><th scope="col" class="num">System</th><th scope="col" class="num">Counted</th><th scope="col" class="num" style="width:120px">Difference</th></tr></thead><tbody>
    ${items.map(i => { const k = `${i.id}|${C.wh}`; return `<tr data-id="${i.id}"><td class="s-left r1">${esc(i.name)}</td><td class="muted hide-s">${esc(i.code)}</td><td class="muted hide-s">${db.S.lastCounted[k] ? day(db.S.lastCounted[k]) : 'Never'}</td><td class="num s-left r2">${C.hide ? '<span class="muted">Hidden</span>' : `${fmt(i.stock[C.wh])} <span class="unit">${esc(i.unit)}</span>`}</td><td class="num s-right r1"><input class="in count-in" inputmode="decimal" autocomplete="off" aria-label="Counted quantity of ${esc(i.name)}" value="${esc(C.draft[k] ?? '')}"></td><td class="num muted s-right r2 df">${diff(i, C.draft[k] ?? '')}</td></tr>`; }).join('')}</tbody></table>
    <div class="savebar"><p id="c-sum" aria-live="polite"></p><button class="btn main" id="c-save">Save count</button></div>` : '<div class="empty"><strong>No items here</strong><p>Choose another category or warehouse.</p></div>';
    if (items.length) bar();
  }
  form.oninput = e => { const r = e.target.closest('tr'); C.draft[`${r.dataset.id}|${C.wh}`] = e.target.value; $('.df', r).innerHTML = diff(getItem(r.dataset.id), e.target.value); bar(); };
  form.onkeydown = e => {
    if (!e.target.matches('.count-in') || !['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault(); const all = $$('.count-in', form); all[all.indexOf(e.target) + (e.key === 'ArrowUp' ? -1 : 1)]?.focus();
  };
  form.onsubmit = e => {
    e.preventDefault(); const d = drafts(); if (!d.length || d.some(x => Number.isNaN(x[1]))) return;
    const off = db.saveCounts(C.wh, d); d.forEach(([id]) => { delete C.draft[`${id}|${C.wh}`]; changed.add(id); });
    toast(`Count saved. ${off ? `${plural(off, 'item does', 'items do')} not match.` : 'Everything matches.'}`); storageNote(); countView(); scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
  };
  $('.section')?.addEventListener('click', e => { const t = e.target.dataset; if (t.use || t.keep) settle(t.use || t.keep, !!t.use); });
  list();
}

/* ---------- Movements ---------- */
const M = { q: '', type: '', wh: '', from: '', to: '', n: 100 };
const detail = m => m.type === 'received' ? [m.supplier, m.ref].filter(Boolean).join(', ') : m.type === 'issued' ? `${m.place} to ${m.person}${m.note ? `, ${m.note.toLowerCase()}` : ''}` : m.type === 'returned' ? `From ${m.place}` : m.note ?? '';
function moveRows() {
  const f = M.from ? new Date(M.from + 'T00:00').getTime() : 0, t = M.to ? new Date(M.to + 'T23:59:59').getTime() : Infinity, words = M.q.toLowerCase().split(/\s+/).filter(Boolean);
  return db.S.moves.filter(m => (!M.type || m.type === M.type) && (!M.wh || m.wh === M.wh) && m.at >= f && m.at <= t && words.every(w => `${getItem(m.itemId)?.name ?? m.name} ${detail(m)} ${m.by}`.toLowerCase().includes(w)));
}
function movesView() {
  main.innerHTML = `<div class="head"><div><h1>Movements</h1><p id="m-count" aria-live="polite"></p></div><div class="row"><button class="btn" data-act="csv-moves">Download CSV</button></div></div>
  <div class="tools"><input class="in search" id="m-q" type="search" placeholder="Search item, person, supplier or note" aria-label="Search movements" value="${esc(M.q)}">
  <select class="in" id="m-type" aria-label="Type">${options(Object.entries(TYPES), M.type, 'All types')}</select><select class="in" id="m-wh" aria-label="Warehouse">${options(whOptions, M.wh, 'All warehouses')}</select>
  <input class="in" id="m-from" type="date" aria-label="From date" value="${M.from}"><input class="in" id="m-to" type="date" aria-label="To date" value="${M.to}"></div><div id="m-list"></div>`;
  for (const k of ['q', 'type', 'wh', 'from', 'to']) $(`#m-${k}`).addEventListener('input', e => { M[k] = e.target.value; M.n = 100; drawMoves(); });
  $('#m-list').onclick = async e => {
    if (e.target.matches('[data-more]')) { M.n += 100; drawMoves(); }
    const id = e.target.dataset.void; if (!id) return;
    const m = db.S.moves.find(x => x.id === id), i = getItem(m.itemId);
    if (await ask('Cancel this entry?', `${TYPES[m.type]} ${fmt(Math.abs(m.qty))} ${i.unit} of ${i.name}. The stock is put back and both entries stay in the list.`, 'Cancel entry', true)) tryVoid(id);
  };
  drawMoves();
}
function drawMoves() {
  const all = moveRows();
  $('#m-count').textContent = plural(all.length, 'entry', 'entries');
  $('#m-list').innerHTML = all.length ? `<table class="list sticky"><thead><tr><th scope="col">When</th><th scope="col">Type</th><th scope="col">Item</th><th scope="col">Warehouse</th><th scope="col" class="num">Quantity</th><th scope="col">Details</th><th scope="col">By</th><th scope="col"><span class="sr">Actions</span></th></tr></thead><tbody>
  ${all.slice(0, M.n).map(m => { const i = getItem(m.itemId); return `<tr class="${m.voided ? 'void' : ''}"><td class="muted s-right r2">${when(m.at)}</td><td class="s-left r2">${TYPES[m.type]}${m.voided ? ' (cancelled)' : ''}</td><td class="s-left r1" style="font-weight:500">${esc(i?.name ?? m.name)}</td><td class="muted hide-s">${esc(whName(m.wh))}</td><td class="num s-right r1 strike">${signed(m.qty)} <span class="unit">${esc(i?.unit ?? m.unit)}</span></td><td class="muted s-left r3">${esc(detail(m))}</td><td class="muted hide-s">${esc(m.by)}</td><td class="num s-right r3">${i && !m.voided && m.type !== 'reversal' ? `<button class="link quiet" data-void="${m.id}" aria-label="Cancel entry: ${TYPES[m.type]} ${esc(i.name)}, ${when(m.at)}">Cancel</button>` : ''}</td></tr>`; }).join('')}</tbody></table>
  ${all.length > M.n ? `<button class="btn more" data-more>Show ${Math.min(100, all.length - M.n)} more</button>` : ''}` : '<div class="empty"><strong>No movements match</strong><p><button class="link" data-act="clear">Clear search and filters</button></p></div>';
}

/* ---------- Weekly report ---------- */
let back = 0;
function reportData() {
  const end = Date.now() - back * 7 * DAY, start = end - 7 * DAY;
  const live = db.S.moves.filter(m => m.at > start && m.at <= end && !m.voided && m.type !== 'reversal');
  const order = db.S.items.filter(i => status(i) !== 'ok').map(i => {
    const use = db.used(i.id, Date.now() - 28 * DAY, Date.now()) / 4, weekly = use >= 10 ? Math.round(use) : Math.round(use * 10) / 10, have = total(i), step = stepFor(i.reorder);
    return { i, have, weekly: Math.max(0, weekly), left: weekly > 0 ? have / weekly : null, buy: Math.ceil((i.reorder + Math.max(0, weekly) * 4 - have) / step) * step };
  }).sort((a, b) => (a.left ?? 99) - (b.left ?? 99) || a.i.name.localeCompare(b.i.name));
  const top = db.S.items.map(i => ({ i, n: db.used(i.id, start, end), p: db.used(i.id, start - 7 * DAY, start) })).filter(x => x.n > 0)
    .map(x => ({ ...x, share: x.i.reorder ? x.n / x.i.reorder : 0 })).sort((a, b) => b.share - a.share).slice(0, 8);
  const days = [...Array(7)].map((_, k) => { const a = new Date(end); a.setHours(0, 0, 0, 0); a.setDate(a.getDate() - 6 + k); const b = new Date(a); b.setDate(b.getDate() + 1); const m = live.filter(x => x.at >= a && x.at < b); return { a, out: m.filter(x => x.type === 'issued').length, in: m.filter(x => x.type === 'received').length }; });
  return { start, end, live, order, top, days };
}
const leftText = l => l === null ? 'No recent use' : l === 0 ? 'None left' : l < 1 ? 'Under 1 week' : `${l.toFixed(1)} weeks`;
function reportView() {
  const r = reportData(), max = Math.max(1, ...r.days.flatMap(d => [d.out, d.in])), n = t => r.live.filter(m => m.type === t).length;
  const topMax = Math.max(...r.top.map(x => x.share), .01);
  main.innerHTML = `<div class="head"><div><h1>Weekly report</h1><p>${plural(n('issued'), 'issue')}, ${plural(n('received'), 'delivery', 'deliveries')} and ${plural(n('corrected'), 'count correction')} from ${day(r.start)} to ${day(r.end)}</p></div>
  <div class="row"><select class="in" id="r-back" aria-label="Period" style="width:auto">${options([['0', 'Last 7 days'], ['1', '1 week earlier'], ['2', '2 weeks earlier'], ['3', '3 weeks earlier']], String(back))}</select><button class="btn" data-act="copy-report">Copy as text</button><button class="btn" data-act="csv-report">Order list CSV</button></div></div>
  <section class="section"><h2>${r.order.length ? `${plural(r.order.length, 'item')} to order now` : 'Nothing to order'}</h2><p class="sub">Suggested quantity brings stock up to the reorder level plus 4 weeks of use. Use is the average of the last 4 weeks.</p>
  ${r.order.length ? `<table class="list"><thead><tr><th scope="col">Item</th><th scope="col">Supplier</th><th scope="col" class="num">In stock</th><th scope="col" class="num">Reorder level</th><th scope="col" class="num">Use per week</th><th scope="col">Lasts</th><th scope="col" class="num">Order</th></tr></thead><tbody>${r.order.map(o => `<tr><td class="s-left r1" style="font-weight:500">${esc(o.i.name)}</td><td class="muted s-left r2">${esc(o.i.supplier || '–')}</td><td class="num hide-s ${o.have ? 'st-low' : 'st-out'}">${fmt(o.have)}</td><td class="num hide-s">${fmt(o.i.reorder)}</td><td class="num hide-s">${fmt(o.weekly)}</td><td class="s-right r2 ${o.left !== null && o.left < 1 ? 'st-out' : ''}">${leftText(o.left)}</td><td class="num tot s-right r1">${fmt(o.buy)} <span class="unit">${esc(o.i.unit)}</span></td></tr>`).join('')}</tbody></table>` : ''}</section>
  <div class="facts"><section class="section"><h2>Issues and deliveries by day</h2><div class="key" style="margin-top:6px"><span>Issues</span><span class="r">Deliveries</span></div>
  <div class="bars" role="img" aria-label="${r.days.map(d => `${d.a.toLocaleDateString('en-GB', { weekday: 'long' })}: ${d.out} issues, ${d.in} deliveries`).join('. ')}">${r.days.map(d => `<div title="${d.out} issues, ${d.in} deliveries"><i style="height:${d.out / max * 100}%"></i><i class="r" style="height:${d.in / max * 100}%"></i></div>`).join('')}</div>
  <div class="days" aria-hidden="true">${r.days.map(d => `<span>${d.a.toLocaleDateString('en-GB', { weekday: 'short' })}</span>`).join('')}</div></section>
  <section class="section"><h2>Used most, compared with reorder level</h2>${r.top.length ? `<table><thead><tr><th scope="col">Item</th><th scope="col" class="num">Used</th><th scope="col" class="num">Week before</th><th scope="col" style="width:90px"><span class="sr">Share</span></th></tr></thead><tbody>${r.top.map(t => `<tr><td>${esc(t.i.name)}</td><td class="num">${fmt(t.n)}</td><td class="num muted">${fmt(Math.max(0, t.p))}</td><td><span class="ubar" style="width:${t.share / topMax * 100}%"></span></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Nothing was issued in this period.</p>'}</section></div>
  <section class="section"><h2>${db.S.counts.length ? `${plural(db.S.counts.length, 'count')} not matching` : 'All counts match'}</h2>${db.S.counts.length ? `<table><tbody>${db.S.counts.map(c => `<tr><td>${esc(getItem(c.itemId).name)}</td><td class="muted">${esc(whName(c.wh))}</td><td class="num st-low">${signed(round(c.counted - c.expected))}</td></tr>`).join('')}</tbody></table><p style="margin-top:12px"><a href="#/count" class="link">Settle these counts</a></p>` : ''}</section>`;
  $('#r-back').onchange = e => { back = +e.target.value; reportView(); $('#r-back').focus(); };
}
function reportText() {
  const r = reportData();
  return [`Weekly stock report, ${day(r.start)} to ${day(r.end)}`, '', `To order now (${r.order.length}):`, ...r.order.map(o => `- ${o.i.name}: ${fmt(o.have)} ${o.i.unit} left, order ${fmt(o.buy)} from ${o.i.supplier || 'supplier not set'}`), '', 'Used most:', ...r.top.map(t => `- ${t.i.name}: ${fmt(t.n)} ${t.i.unit} (week before: ${fmt(Math.max(0, t.p))})`), '', `Counts not matching (${db.S.counts.length}):`, ...db.S.counts.map(c => `- ${getItem(c.itemId).name}, ${whName(c.wh)}: ${signed(round(c.counted - c.expected))}`)].join('\n');
}

/* ---------- Items ---------- */
let itemQ = '', itemTab = 'items';
function itemsView() {
  const tabs = [['items', 'Items', db.S.items.length], ['suppliers', 'Suppliers', db.S.suppliers.length], ['places', 'Places', db.S.places.length]];
  main.innerHTML = `<div class="head"><div><h1>Items</h1><p>The lists used in every form.</p></div>${itemTab === 'items' ? '<div class="row"><button class="btn" data-act="template">CSV template</button><button class="btn" data-act="import">Import CSV</button><button class="btn main" data-act="new-item">Add item</button></div>' : ''}</div>
  <div class="views" role="group" aria-label="List">${tabs.map(([k, l, n]) => `<button type="button" data-tab="${k}" aria-pressed="${itemTab === k}">${l}<b>${n}</b></button>`).join('')}</div>
  <input type="file" id="file" accept=".csv,text/csv" hidden>
  ${itemTab === 'items' ? `<div class="tools"><input class="in search" id="i-q" type="search" placeholder="Search items" aria-label="Search items" value="${esc(itemQ)}"></div><div id="i-list"></div>`
    : itemTab === 'suppliers' ? nameList('suppliers', 'Suppliers you receive stock from', 'supplier') : nameList('places', 'Places where stock is used', 'place')}`;
  $('.views').onclick = e => { const k = e.target.closest('[data-tab]')?.dataset.tab; if (k) { itemTab = k; itemsView(); $(`[data-tab=${k}]`).focus(); } };
  $('#file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importCsv(f); };
  if (itemTab !== 'items') return wireNames();
  $('#i-q').oninput = e => { itemQ = e.target.value; draw(); };
  const draw = () => {
    const l = search(db.S.items, itemQ).sort((a, b) => a.name.localeCompare(b.name));
    $('#i-list').innerHTML = l.length ? `<table class="list sticky"><thead><tr><th scope="col">Item</th><th scope="col">Code</th><th scope="col">Category</th><th scope="col">Unit</th><th scope="col" class="num">Reorder level</th><th scope="col">Supplier</th><th scope="col"><span class="sr">Actions</span></th></tr></thead><tbody>${l.map(i => `<tr><td class="s-left r1" style="font-weight:500">${esc(i.name)}</td><td class="muted s-left r2">${esc(i.code)}</td><td class="muted hide-s">${esc(i.category)}</td><td class="muted hide-s">${esc(i.unit)}</td><td class="num hide-s">${fmt(i.reorder)}</td><td class="muted hide-s">${esc(i.supplier || '–')}</td><td class="num s-right r1"><button class="link" data-edit="${i.id}" aria-label="Edit ${esc(i.name)}">Edit</button> &nbsp; <button class="link" data-del="${i.id}" aria-label="Delete ${esc(i.name)}">Delete</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty"><strong>No items match</strong><p>Try another word, or add a new item.</p></div>';
  };
  $('#i-list').onclick = async e => {
    if (e.target.dataset.edit) return itemForm(e.target.dataset.edit);
    const i = getItem(e.target.dataset.del); if (!i) return;
    if (await ask(`Delete ${i.name}?`, `${total(i) ? `There are still ${fmt(total(i))} ${i.unit} in stock. ` : ''}Its past movements stay in the list.`, 'Delete item', true)) { db.deleteItem(i.id); toast(`${i.name} deleted`); itemsView(); }
  };
  draw();
}
function wireNames() {
  $$('[data-list]').forEach(s => { s.onclick = async e => {
    const key = s.dataset.list, v = e.target.dataset.rm; if (v === undefined) return;
    const name = db.S[key][+v];
    if (await ask(`Remove ${name}?`, 'It can no longer be chosen in forms. Past movements stay as they are.', 'Remove', true)) { db.S[key].splice(+v, 1); if (key === 'suppliers') db.S.items.forEach(i => { if (i.supplier === name) i.supplier = ''; }); db.save(); toast(`${name} removed`); itemsView(); }
  };
  $('form', s).onsubmit = e => {
    e.preventDefault(); const key = s.dataset.list, inp = $('input', s), v = inp.value.trim(), err = $('.err', s);
    err.textContent = !v ? 'Enter a name.' : db.S[key].some(x => norm(x) === norm(v)) ? 'This name is already in the list.' : '';
    if (err.textContent) return inp.focus();
    db.S[key].push(v); db.save(); toast(`${v} added`); itemsView(); $(`[data-list=${key}] input`).focus();
  }; });
}
const nameList = (key, title, one) => `<section class="names" data-list="${key}"><h2>${title}</h2><table><tbody>${db.S[key].map((n, k) => `<tr><td>${esc(n)}</td><td class="num"><button class="link" data-rm="${k}" aria-label="Remove ${esc(n)}">Remove</button></td></tr>`).join('') || '<tr><td class="muted">None yet</td></tr>'}</tbody></table>
  <form class="row" style="margin-top:12px;flex-wrap:nowrap" novalidate><input class="in" aria-label="New ${one}" placeholder="New ${one}" maxlength="60" autocomplete="off"><button class="btn">Add</button></form><p class="err" role="alert"></p></section>`;
function itemForm(id) {
  const i = getItem(id) ?? { name: '', category: '', unit: 'pieces', reorder: 0, supplier: '', stock: { har: 0 } };
  const units = [...new Set(['pieces', 'packs', 'pairs', 'rolls', 'bottles', 'bags', 'kg', 'litres', i.unit, ...db.S.items.map(x => x.unit)])];
  const d = openDialog('box', `<h2>${id ? 'Edit item' : 'Add item'}</h2><form novalidate>${field('name', 'Name', `<input class="in" name="name" id="name" maxlength="80" autocomplete="off" value="${esc(i.name)}">`)}
  <div class="two">${field('category', 'Category', `<select class="in" name="category" id="category">${options(categories(), i.category, 'Choose a category')}</select>`)}${field('unit', 'Counted in', `<select class="in" name="unit" id="unit">${options(units, i.unit)}</select>`)}
  ${field('reorder', 'Reorder level', `<input class="in" name="reorder" id="reorder" inputmode="decimal" value="${i.reorder}">`)}${field('sup', 'Supplier', `<select class="in" name="sup" id="sup">${options(db.S.suppliers, i.supplier, 'Not set')}</select>`)}</div>
  <fieldset><legend>Kept at</legend>${W.map(w => `<label class="radio"><input type="checkbox" name="wh" value="${w.id}" ${w.id in i.stock ? 'checked' : ''} ${i.stock[w.id] > 0 ? 'disabled title="Still has stock"' : ''}> ${esc(w.name)}</label>`).join('')}<p class="err" data-err="wh" role="alert"></p></fieldset>
  <div class="acts"><button type="button" class="btn" data-close>Close</button><button class="btn main">Save item</button></div></form>`, id ? 'Edit item' : 'Add item');
  const form = $('form', d), el = form.elements;
  form.oninput = e => { const n = e.target.name; if (n && $(`[data-err=${n}]`, d)) setErr(d, n); };
  form.onsubmit = e => {
    e.preventDefault();
    const name = el.name.value.trim(), reorder = round(parseFloat(el.reorder.value.replace(',', '.') || '0')), sites = [...el.wh].filter(c => c.checked).map(c => c.value);
    const bad = [setErr(d, 'name', !name ? 'Enter a name.' : db.S.items.some(x => x.id !== id && norm(x.name) === norm(name)) ? 'An item with this name exists already.' : ''), setErr(d, 'category', el.category.value ? '' : 'Choose a category.'), setErr(d, 'reorder', reorder >= 0 ? '' : 'Enter 0 or more.'), setErr(d, 'wh', sites.length ? '' : 'Choose at least one warehouse.')].filter(Boolean);
    if (bad.length) return bad[0].focus();
    const saved = db.saveItem({ name, category: el.category.value, unit: el.unit.value, reorder, supplier: el.sup.value, stock: Object.fromEntries(sites.map(w => [w, i.stock[w] ?? 0])) }, id);
    db.S.counts = db.S.counts.filter(c => c.itemId !== saved.id || c.wh in saved.stock); db.save();
    changed.add(saved.id); d.close2(); toast(`${name} saved`); refresh();
  };
}

/* ---------- CSV import ---------- */
function parseCsv(text) {
  text = text.replace(/^\ufeff/, ''); const first = text.split(/\r?\n/, 1)[0];
  const sep = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let row = [], cell = '', q = false;
  for (let k = 0; k < text.length; k++) { const c = text[k];
    if (q) { if (c === '"') { if (text[k + 1] === '"') { cell += '"'; k++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
}
const HEAD = ['Item', 'Category', 'Unit', 'Reorder level', 'Supplier', ...W.map(w => w.name)];
async function importCsv(file) {
  let rows; try { rows = parseCsv(await file.text()); } catch { return toast('This file could not be read.'); }
  const head = (rows.shift() ?? []).map(norm), col = n => head.indexOf(norm(n));
  const fail = t => { openDialog('box', `<h2>File not imported</h2><p>${esc(t)}</p><div class="acts"><button class="btn main" data-close>Close</button></div>`, 'File not imported'); };
  if (col('Item') < 0) return fail('There is no "Item" column. Download the CSV template to see the expected columns. Excel files need to be saved as CSV first.');
  if (!rows.length) return fail('The file has column headings but no rows.');
  const seen = new Set(db.S.items.map(i => norm(i.name)));
  const get = (r, n) => col(n) < 0 ? '' : r[col(n)] ?? '', num = v => v === '' ? 0 : /^\d+([.,]\d+)?$/.test(v) ? round(parseFloat(v.replace(',', '.'))) : NaN;
  const out = rows.map(r => {
    const name = get(r, 'Item').slice(0, 80), reorder = num(get(r, 'Reorder level')), stock = {}; W.forEach(w => { const v = get(r, w.name); if (v !== '') stock[w.id] = num(v); });
    let why = !name ? 'No name' : seen.has(norm(name)) ? 'Already in the list' : [reorder, ...Object.values(stock)].some(Number.isNaN) ? 'A quantity is not a number' : '';
    if (!why) seen.add(norm(name)); if (!Object.keys(stock).length) stock.har = 0;
    return { why, name, reorder, stock, category: get(r, 'Category') || 'Other', unit: get(r, 'Unit') || 'pieces', supplier: get(r, 'Supplier') };
  });
  const good = out.filter(o => !o.why);
  const d = openDialog('box wide', `<h2>Import ${plural(good.length, 'new item')}?</h2><p class="muted">${out.length - good.length ? `${plural(out.length - good.length, 'row')} will be skipped.` : 'All rows can be imported.'}</p><div style="max-height:46vh;overflow:auto;margin-top:12px"><table><thead><tr><th scope="col">Item</th><th scope="col" class="num">Stock</th><th scope="col" class="num">Reorder level</th><th scope="col">Result</th></tr></thead><tbody>${out.slice(0, 200).map(o => `<tr class="${o.why ? 'void' : ''}"><td>${esc(o.name || '–')}</td><td class="num">${o.why ? '–' : fmt(total(o))}</td><td class="num">${o.why ? '–' : fmt(o.reorder)}</td><td class="${o.why ? 'st-low' : ''}">${o.why || 'Will be added'}</td></tr>`).join('')}</tbody></table></div><div class="acts"><button class="btn" data-close>Close</button><button class="btn main" data-ok ${good.length ? '' : 'disabled'}>Import</button></div>`, 'Import items');
  $('[data-ok]', d).onclick = () => {
    for (const { why, stock, ...o } of good) {
      if (o.supplier && !db.S.suppliers.includes(o.supplier)) db.S.suppliers.push(o.supplier);
      const i = db.saveItem({ ...o, stock: Object.fromEntries(Object.keys(stock).map(w => [w, 0])) });
      for (const [wh, qty] of Object.entries(stock)) if (qty) db.addMove({ type: 'received', itemId: i.id, wh, qty, supplier: o.supplier, ref: 'Imported opening stock' });
      changed.add(i.id);
    }
    d.close2(); toast(`${plural(good.length, 'item')} imported`); refresh();
  };
}

/* ---------- Navigation ---------- */
const ROUTES = { stock: ['Stock', stockView], receive: ['Receive', p => moveForm('receive', p.get('item'))], issue: ['Issue', p => moveForm('issue', p.get('item'))], count: ['Count', countView], movements: ['Movements', movesView], report: ['Weekly report', reportView], items: ['Items', itemsView] };
$('#tabs').innerHTML = Object.entries(ROUTES).map(([k, [l]]) => `<a href="#/${k}" data-r="${k}">${l}</a>`).join('') + '<span class="bar"></span>';
const MAIN4 = ['stock', 'receive', 'issue', 'count'], REST = ['movements', 'report', 'items'];
$('#bottom').innerHTML = MAIN4.map(k => `<a href="#/${k}" data-r="${k}">${ROUTES[k][0]}</a>`).join('') + `<button type="button" id="more" aria-expanded="false" aria-controls="menu">More</button><div class="menu" id="menu" hidden>${REST.map(k => `<a href="#/${k}" data-r="${k}">${ROUTES[k][0]}</a>`).join('')}</div>`;
const menu = open => { $('#menu').hidden = !open; $('#more').setAttribute('aria-expanded', open); };
$('#more').onclick = () => menu($('#menu').hidden);
document.addEventListener('click', e => { if (!e.target.closest('#more')) menu(false); });
let current;
function parse() { const [r, p] = location.hash.replace(/^#\/?/, '').split('?'); return [ROUTES[r] ? r : 'stock', new URLSearchParams(p)]; }
function moveBar() { const a = $('#tabs [aria-current]'); if (a?.offsetWidth) $('#tabs .bar').style.transform = `translateX(${a.offsetLeft}px) scaleX(${a.offsetWidth})`; }
function storageNote() { if (!db.storageOk && !$('.warn')) main.insertAdjacentHTML('afterbegin', '<p class="warn" role="alert">Your browser is not saving data for this site, so changes will be lost when you close this page.</p>'); }
function refresh() { const [r, p] = parse(); r === 'stock' && $('.stock-t') ? drawStock() : ROUTES[r][1](p); storageNote(); }
function go(first) {
  if (location.hash === '#main') return;
  const [r, p] = parse(); menu(false);
  $$('[data-r]').forEach(a => a.dataset.r === r ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  REST.includes(r) ? $('#more').setAttribute('aria-current', 'page') : $('#more').removeAttribute('aria-current');
  moveBar();
  ROUTES[r][1](p); storageNote();
  document.title = r === 'stock' ? 'Store Inventory – stock levels, counts and weekly report' : `${ROUTES[r][0]} – Store Inventory`;
  if (!first) { scrollTo(0, 0); main.focus({ preventScroll: true }); if (r !== current && !calm()) main.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' }); }
  current = r;
}
const ACT = {
  async reset() { if (await ask('Reset demo data?', 'Everything you changed in this browser is replaced with the original sample data.', 'Reset')) { db.reset(); C.draft = {}; changed.clear(); clearFilters(); refresh(); if ($('.stock-t')) stockView(); toast('Demo data reset'); } },
  clear() { clearFilters(); ROUTES[parse()[0]][1](parse()[1]); $('.search')?.focus(); },
  'csv-stock'() { download(`stock-${today()}.csv`, [['Item', 'Code', 'Category', 'Unit', 'Supplier', ...W.map(w => w.name), 'Total', 'Reorder level', 'Status'], ...stockRows().list.map(i => [i.name, i.code, i.category, i.unit, i.supplier, ...W.map(w => i.stock[w.id] ?? ''), total(i), i.reorder, statusText[status(i)]])]); },
  'csv-moves'() { download(`movements-${today()}.csv`, [['Date', 'Type', 'Item', 'Warehouse', 'Quantity', 'Unit', 'Details', 'By', 'Cancelled'], ...moveRows().map(m => { const i = getItem(m.itemId) ?? m; return [ISO(m.at).slice(0, 16).replace('T', ' '), TYPES[m.type], i.name, whName(m.wh), m.qty, i.unit, detail(m), m.by, m.voided ? 'Yes' : '']; })]); },
  'csv-report'() { download(`order-list-${today()}.csv`, [['Item', 'Code', 'Supplier', 'In stock', 'Reorder level', 'Use per week', 'Order quantity', 'Unit'], ...reportData().order.map(o => [o.i.name, o.i.code, o.i.supplier, o.have, o.i.reorder, o.weekly, o.buy, o.i.unit])]); },
  async 'copy-report'() { const text = reportText(); try { await navigator.clipboard.writeText(text); toast('Report copied'); } catch { openDialog('box', `<h2>Copy this text</h2><textarea class="in" style="height:300px;padding:10px" readonly aria-label="Report text">${esc(text)}</textarea><div class="acts"><button class="btn main" data-close>Close</button></div>`, 'Copy this text'); } },
  template() { download('items-template.csv', [HEAD, ['Oven cloths', 'Kitchen', 'pieces', 30, db.S.suppliers[0] ?? '', 20, 15, 10]]); },
  import() { $('#file').click(); }, 'new-item'() { itemForm(); },
};
function clearFilters() { Object.assign(F, { view: 'all', q: '', wh: '', cat: '', sort: 'status', dir: 1 }); Object.assign(M, { q: '', type: '', wh: '', from: '', to: '', n: 100 }); itemQ = ''; }
document.addEventListener('click', e => { const a = e.target.closest('[data-act]'); if (a) ACT[a.dataset.act](); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') menu(false);
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.target.closest('input,select,textarea,dialog')) { const s = $('.search'); if (s) { e.preventDefault(); s.focus(); } }
});
$('.skip').onclick = e => { e.preventDefault(); main.focus(); };
addEventListener('hashchange', () => go());
addEventListener('resize', moveBar); document.fonts?.ready.then(moveBar);
addEventListener('storage', e => { if (db.isStoreKey(e.key)) { db.load(); refresh(); } });
db.load(); go(true);
