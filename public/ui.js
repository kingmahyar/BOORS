import { toNum } from '/lib/core.js';
// همه متن‌ها بدون innerHTML درج می‌شوند (داده سایت‌ها غیرقابل‌اعتماد است)
export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.flat().filter(k => k !== null)); return e; };
export const fmt = v => v == null ? '—' : v.toLocaleString('fa-IR', { maximumFractionDigits: 2 });
const num = (v, text, cls = '') => { const s = el('span', { className: cls, textContent: text }); if (v != null) s.dataset.v = v; return s; };
const tone = v => v > 0 ? 'up' : v < 0 ? 'dn' : '';
export const signed = v => num(v, fmt(v), tone(v));
// مبالغ ریالی بزرگ به میلیارد تومان
export const money = (v, colored) => num(v, v == null ? '—' : fmt(v / 1e10), colored ? tone(v) : '');
const value = td => { const s = td.querySelector('[data-v]'); if (s) return Number(s.dataset.v); const t = td.textContent; return toNum(t.replace(/[‎‏]/g, '').replace('−', '-')) ?? t; };
export function table(head, rows, empty = 'هنوز داده‌ای نیست.') {
  if (!rows.length) return el('div', { className: 'empty' }, empty);
  const body = el('tbody', {}, rows.map(r => el('tr', {}, r.map(c => el('td', {}, c ?? '')))));
  let col = -1, dir = 1;
  const sort = i => {
    dir = col === i ? -dir : -1; col = i;
    body.append(...[...body.rows].sort((a, b) => {
      const x = value(a.cells[i]), y = value(b.cells[i]);
      if (x === '—' || y === '—') return (x === '—') - (y === '—');
      return dir * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fa'));
    }));
  };
  return el('div', { className: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, head.map((h, i) => el('th', { title: h ? 'مرتب‌سازی' : '', onclick: () => h && sort(i) }, h)))), body));
}
export const card = (title, ...kids) => el('section', {}, el('h3', {}, title), ...kids);
export const btn = (t, onclick) => el('button', { type: 'button', textContent: t, onclick });
export const tile = (title, content) => el('div', { className: 'tile' }, el('small', {}, title), el('b', {}, content));
export const field = (text, control) => el('label', {}, text, control);
let timer;
export const msg = t => { const m = document.querySelector('#msg'); m.textContent = t; clearTimeout(timer); m.onclick = () => m.textContent = ''; if (t && !t.endsWith('…')) timer = setTimeout(m.onclick, 10000); };
