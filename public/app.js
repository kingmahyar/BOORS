import { el, fmt, signed, money, table, card, btn, tile, field, msg } from '/ui.js';
const api = async (p, o = {}) => { const r = await fetch('/api/' + p, { method: o.method ?? (o.body || o.raw ? 'POST' : 'GET'), body: o.raw ?? (o.body ? JSON.stringify(o.body) : undefined) }); const j = await r.json().catch(() => ({})); staleBanner(r.headers.get('x-by-cache')); if (r.status === 401) { location.reload(); throw new Error('ورود لازم است'); } if (!r.ok) throw new Error(j.error ?? 'خطا ' + r.status); return j; };
const view = document.querySelector('#view'), $t = document.querySelector('#title'), $s = document.querySelector('#sub');
const PAGES = [['home', 'خانه'], ['rates', 'طلا و ارز'], ['market', 'بازار'], ['funds', 'صندوق‌ها'], ['screener', 'غربالگر'], ['sectors', 'صنایع'], ['symbol', 'تحلیل نماد'], ['news', 'اخبار'], ['compare', 'مقایسه'], ['portfolio', 'پرتفوی'], ['import', 'بارگذاری اکسل'], ['behavior', 'تحلیل رفتار'], ['perf', 'عملکرد'], ['settings', 'تنظیمات']];
const nav = document.querySelector('#nav');
const tmn = (v, colored) => v == null ? '—' : colored ? signed(Math.round(v / 10)) : fmt(Math.round(v / 10));
const signedText = v => (v >= 0 ? '+' : '−') + fmt(Math.abs(v));
const pct = v => v == null ? '—' : fmt(v) + '٪';
const ago = t => { if (!t) return 'هرگز'; const m = Math.round((Date.now() - t) / 60e3); return m < 1 ? 'هم‌اکنون' : m < 60 ? fmt(m) + ' دقیقه پیش' : m < 1440 ? fmt(Math.round(m / 60)) + ' ساعت پیش' : fmt(Math.round(m / 1440)) + ' روز پیش'; };
const go = (page, q = '') => { location.hash = '#/' + page + (q ? '?' + q : ''); };
const symLink = (r, key) => el('a', { className: 'sym', textContent: r.symbol ?? r, onclick: () => go('symbol', 'ins=' + (key ?? r.id ?? r.ins) + '&symbol=' + encodeURIComponent(r.symbol ?? r)) });
const list = items => el('ul', { className: 'l' }, items.map(t => el('li', { textContent: t })));
const pill = (t, c = '') => el('span', { className: 'pill ' + c, textContent: t });
const svg = (tag, a = {}, ...k) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [x, y] of Object.entries(a)) e.setAttribute(x, y); e.append(...k); return e; };

function spark(vals, w = 110, h = 32) {
  if (vals.length < 2) return el('span');
  const lo = Math.min(...vals), hi = Math.max(...vals), pts = vals.map((v, i) => `${(i / (vals.length - 1) * w).toFixed(1)},${(h - 3 - (v - lo) / ((hi - lo) || 1) * (h - 6)).toFixed(1)}`).join(' ');
  return svg('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}` }, svg('polyline', { points: pts, fill: 'none', stroke: '#fff', 'stroke-width': 2 }));
}
// نوار دوطرفه: خط وسط صفر است؛ مثبت (سبز) به یک سمت و منفی (قرمز) به سمت دیگر
const divBar = (v, mx, text) => { const f = v == null || !mx ? 0 : Math.min(1, Math.abs(v) / mx);
  return el('span', { className: 'dv' }, el('span', { className: 'dvt' }, el('i', { className: 'dvb ' + (v > 0 ? 'up' : v < 0 ? 'dn' : ''), style: `width:${(f * 50).toFixed(1)}%` })), el('b', { textContent: text ?? '—', className: v > 0 ? 'up' : v < 0 ? 'dn' : '' })); };

// ===== اجزای ظاهری جدید =====
const chgPill = v => el('span', { className: 'cp ' + (v > 0 ? 'up' : v < 0 ? 'dn' : ''), textContent: v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(Math.abs(v))}٪` });
// نمایشگر نیم‌دایره‌ای ۰ تا max؛ رنگ از قرمز تا سبز
function gauge(value, max = 5, label = '') {
  const R = 54, C = Math.PI * R, f = Math.max(0, Math.min(1, (value ?? 0) / max)), hue = Math.round(f * 130);
  return el('div', { className: 'gauge' }, svg('svg', { viewBox: '0 0 140 84', role: 'img', 'aria-label': `${label} ${value ?? '—'} از ${max}` },
    svg('path', { d: 'M16 74a54 54 0 0 1 108 0', fill: 'none', stroke: '#e6ebf2', 'stroke-width': 13, 'stroke-linecap': 'round' }),
    value == null ? '' : svg('path', { d: 'M16 74a54 54 0 0 1 108 0', fill: 'none', stroke: `hsl(${hue} 70% 44%)`, 'stroke-width': 13, 'stroke-linecap': 'round', 'stroke-dasharray': `${(C * f).toFixed(1)} ${C.toFixed(1)}` }),
    svg('text', { x: 70, y: 66, 'text-anchor': 'middle', 'font-size': 30, 'font-weight': 800, fill: 'currentColor' }, value == null ? '—' : fmt(Math.round(value * 10) / 10)),
    svg('text', { x: 14, y: 82, 'font-size': 9, fill: '#98a2b3', 'text-anchor': 'middle' }, '۰'), svg('text', { x: 126, y: 82, 'font-size': 9, fill: '#98a2b3', 'text-anchor': 'middle' }, fmt(max))),
    label ? el('small', { textContent: label }) : '');
}
// ردیف نماد: نام و قیمت در یک سمت، درصد تغییر و ارزش معاملات در سمت دیگر
const symRow = r => el('button', { type: 'button', className: 'srow', onclick: () => go('symbol', 'ins=' + (r.ins ?? r.id) + '&symbol=' + encodeURIComponent(r.symbol)) },
  el('span', { className: 'sn' }, el('b', { textContent: r.symbol }), el('small', { textContent: fmt(r.price) })), chgPill(r.change), r.value != null ? el('small', { className: 'sv' }, money(r.value)) : '');
// کارت با چند زبانهٔ قابل‌تعویض
function tabCard(title, tabs) {
  const body = el('div', { className: 'srows' }), bar = el('div', { className: 'chips seg' });
  const show = i => { body.replaceChildren(...(tabs[i][1].length ? tabs[i][1].map(symRow) : [el('div', { className: 'empty' }, 'داده‌ای نیست.')])); [...bar.children].forEach((b, j) => b.classList.toggle('on', j === i)); };
  tabs.forEach(([t], i) => bar.append(el('button', { type: 'button', textContent: t, onclick: () => show(i) }))); show(0);
  return card(title, bar, body);
}
const statusPill = (t, c) => el('span', { className: 'pill ' + c, textContent: t });
function indicatorRows(m) {
  const rsi = m.rsi == null ? null : m.rsi < 30 ? ['اشباع فروش', 'good'] : m.rsi > 70 ? ['اشباع خرید', 'bad'] : ['خنثی', ''],
    vol = m.volRatio == null ? null : m.volRatio >= 1.5 ? ['قوی', 'good'] : m.volRatio < 0.7 ? ['ضعیف', 'bad'] : ['خنثی', ''],
    pw = m.power == null ? null : m.power >= 1.2 ? ['قوی', 'good'] : m.power < 0.8 ? ['ضعیف', 'bad'] : ['خنثی', ''],
    tr = m.sma20 && m.sma50 ? (m.price > m.sma20 && m.sma20 > m.sma50 ? ['صعودی', 'good'] : m.price < m.sma20 && m.sma20 < m.sma50 ? ['نزولی', 'bad'] : ['خنثی', '']) : null;
  return el('div', { className: 'irows' }, [['RSI', fmt(m.rsi), rsi], ['روند (قیمت و میانگین‌ها)', `${fmt(m.sma20)} / ${fmt(m.sma50)}`, tr], ['حجم نسبت به ۲۰ روز', fmt(m.volRatio), vol], ['قدرت خریدار', fmt(m.power), pw]]
    .map(([n, v, st]) => el('div', { className: 'irow' }, el('span', { textContent: n }), el('b', { textContent: v }), st ? statusPill(st[0], st[1]) : el('span'))));
}

function chart(m) {
  const c = m.candles, W = 900, H = 280, P = 10, lo = Math.min(...c.map(k => k[3]), m.support ?? Infinity), hi = Math.max(...c.map(k => k[2]), m.resistance ?? 0);
  const x = i => P + i / (c.length - 1) * (W - 2 * P), y = v => H - P - (v - lo) / ((hi - lo) || 1) * (H - 2 * P), s = svg('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
  const line = (v, col, t) => { if (v == null) return; s.append(svg('line', { x1: P, x2: W - P, y1: y(v), y2: y(v), stroke: col, 'stroke-dasharray': '6 4', 'stroke-width': 1.5 })); s.append(svg('text', { x: W - 70, y: y(v) - 5, fill: col, 'font-size': 13, 'text-anchor': 'middle' }, t)); };
  line(m.resistance, '#c4372c', 'مقاومت'); line(m.support, '#087a4c', 'حمایت');
  c.forEach((k, i) => { const up = k[4] >= k[1], col = up ? '#087a4c' : '#c4372c', cx = x(i);
    s.append(svg('line', { x1: cx, x2: cx, y1: y(k[2]), y2: y(k[3]), stroke: col }), svg('rect', { x: cx - 2.5, width: 5, y: y(Math.max(k[1], k[4])), height: Math.max(1, Math.abs(y(k[1]) - y(k[4]))), fill: col })); });
  return s;
}

const postCard = p => el('div', { className: 'alert news' + (p.official ? ' good' : '') }, el('div', {}, pill(p.src), p.by && !p.official ? el('small', { textContent: ' ' + p.by + ' ·' }) : '', el('small', {}, ' ' + (d => d.toLocaleDateString('fa-IR') + ' ' + d.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }))(new Date(p.at)))),
  p.link ? el('a', { href: p.link, target: '_blank', rel: 'noopener noreferrer', className: 'ntitle', textContent: p.title }) : el('b', { className: 'ntitle', textContent: p.title }),
  (b => b ? el('div', { className: 'ptext', textContent: b.length > 280 ? b.slice(0, 280) + '…' : b }) : '')(p.text?.startsWith(p.title) ? p.text.slice(p.title.length).trim() : p.text !== p.title ? p.text : ''),
  p.likes || p.comments ? el('small', { className: 'hint', textContent: `♥ ${fmt(p.likes ?? 0)}   💬 ${fmt(p.comments ?? 0)}` }) : '',
  el('div', { className: 'chips' }, p.tags.map(t => t.ins ? el('button', { type: 'button', className: 'tag on', textContent: '#' + t.symbol, title: 'صفحه نماد', onclick: () => go('symbol', 'ins=' + t.ins + '&symbol=' + encodeURIComponent(t.symbol)) })
    : el('button', { type: 'button', className: 'tag', textContent: '#' + t.tag, title: 'فقط خبرهای این هشتگ', onclick: () => go('news', 'tag=' + encodeURIComponent(t.tag)) }))));
async function news() {
  const qs = new URLSearchParams(location.hash.split('?')[1] ?? ''), tag = qs.get('tag'), l = await api('news?limit=100' + (tag ? '&tag=' + encodeURIComponent(tag) : '')), tr = await api('social/trends').catch(() => ({ list: [] }));
  $t.textContent = tag ? 'اخبار #' + tag : 'آخرین اخبار'; $s.textContent = 'از فیدهای خبری، پیام‌ها و شبکهٔ اجتماعی کمان‌دار. پست‌های شبکه نوشتهٔ کاربران است و ممکن است نادرست یا تبلیغاتی باشد. تشخیص نماد خودکار است و گاهی اشتباه می‌کند.';
  const F = { all: ['همه', () => true], off: ['رسمی', p => p.official || p.src === 'کمان‌دار'], net: ['شبکه کمان‌دار', p => p.src === 'شبکه کمان‌دار'], rss: ['خبرگزاری و تلگرام', p => !/کمان‌دار/.test(p.src)] };
  let cur = 'all'; const bar = el('div', { className: 'chips seg' }), box = el('div', {});
  const draw = () => { [...bar.children].forEach((b, i) => b.classList.toggle('on', Object.keys(F)[i] === cur)); const L = l.filter(F[cur][1]);
    box.replaceChildren(...(L.length ? L.map(postCard) : [el('div', { className: 'empty' }, 'خبری در این بخش نیست. وضعیت منابع در تنظیمات دیده می‌شود.')])); };
  Object.entries(F).forEach(([k, v]) => bar.append(el('button', { type: 'button', textContent: v[0], onclick: () => { cur = k; draw(); } })));
  const hot = tr.list?.length ? card('موضوعات داغ ۲۴ ساعت اخیر', el('div', { className: 'chips' }, tr.list.map(x => el('button', { type: 'button', className: 'tag', textContent: `${x.label} (${fmt(x.posts)})`, onclick: () => go('news', 'tag=' + encodeURIComponent(x.symbol || x.label)) })))) : '';
  view.replaceChildren(tag ? btn('همه اخبار', () => go('news')) : '', hot, bar, box); draw();
}

// نقشه حرارتی: مستطیل‌چینی ساده (squarify) بر اساس ریشه ارزش معاملات
function squarify(items, x, y, w, h) {
  const out = []; let rest = items.slice(), total = rest.reduce((a, i) => a + i.w, 0);
  while (rest.length) {
    const vert = w < h, side = vert ? w : h, scale = (w * h) / total; let row = [], best = Infinity, sum = 0;
    const worst = (r, sm) => { const s2 = sm * scale, hh = s2 / side; return Math.max(...r.map(i => Math.max((i.w * scale / hh) / hh, hh / (i.w * scale / hh)))); };
    while (rest.length) { const t = [...row, rest[0]], sm = sum + rest[0].w, wv = worst(t, sm); if (row.length && wv > best) break; row = t; sum = sm; best = wv; rest.shift(); }
    const thick = sum * scale / side; let o = 0;
    for (const i of row) { const len = i.w * scale / thick; out.push({ ...i, x: vert ? x + o : x, y: vert ? y : y + o, w: vert ? len : thick, h: vert ? thick : len }); o += len; }
    if (vert) { y += thick; h -= thick; } else { x += thick; w -= thick; } total -= sum;
  }
  return out;
}
const heatColor = c => c >= 3 ? ['#12a150', '#fff'] : c >= 1 ? ['#34c27a', '#fff'] : c > 0.15 ? ['#9be3b9', '#12301f'] : c >= -0.15 ? ['#ffd166', '#3d2c00'] : c > -1 ? ['#ffb3a7', '#4a1410'] : c > -3 ? ['#ff7a6b', '#fff'] : ['#e0364c', '#fff'];
function heatmap(rows) {
  const items = rows.filter(r => r.value > 0).map(r => ({ ...r, w: Math.sqrt(r.value) })).sort((a, b) => b.w - a.w), box = el('div', { className: 'tmap' });
  for (const c of squarify(items, 0, 0, 100, 100)) { const [bg, fg] = heatColor(c.change), big = c.w > 18 && c.h > 14;
    box.append(el('div', { className: 'tm', title: `${c.symbol}: ${fmt(c.change)}٪`, style: `left:${c.x}%;top:${c.y}%;width:${c.w}%;height:${c.h}%;background:${bg};color:${fg}`, onclick: () => go('symbol', 'ins=' + c.id + '&symbol=' + encodeURIComponent(c.symbol)) },
      el('b', { textContent: c.symbol }), big ? el('small', { textContent: fmt(c.change) + '٪', style: `color:${fg}` }) : '')); }
  return box;
}
function areaChart(pts, up) {
  const W = 800, H = 260, P = 8, lo = Math.min(...pts), hi = Math.max(...pts), x = i => P + i / (pts.length - 1) * (W - 2 * P), y = v => H - 18 - (v - lo) / ((hi - lo) || 1) * (H - 40);
  const line = pts.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' '), col = up ? '#12a150' : '#e0364c', id = 'g' + Math.random().toString(36).slice(2, 7);
  return svg('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' }, svg('defs', {}, svg('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, svg('stop', { offset: '0%', 'stop-color': col, 'stop-opacity': .35 }), svg('stop', { offset: '100%', 'stop-color': col, 'stop-opacity': 0 }))),
    svg('polygon', { points: `${P},${H} ${line} ${W - P},${H}`, fill: `url(#${id})` }), svg('polyline', { points: line, fill: 'none', stroke: col, 'stroke-width': 3, 'stroke-linejoin': 'round' }));
}
function chartCard(charts) {
  if (!charts.length) return card('روند', el('div', { className: 'empty' }, 'هنوز داده‌ای برای نمودار نیست. با جمع شدن تاریخچه نمادها، نمودار نمایش داده می‌شود.'));
  const box = el('div'), tabs = el('div', { className: 'chips' }), draw = c => { const up = c.pts.at(-1) >= c.pts[0], ch = (c.pts.at(-1) / c.pts[0] - 1) * 100;
    box.replaceChildren(el('div', { className: 'row' }, el('b', { textContent: c.label }), el('span', { className: ch >= 0 ? 'up' : 'dn', textContent: ` ${fmt(ch)}٪ در این بازه` }), c.ins ? btn('تحلیل کامل', () => go('symbol', 'ins=' + c.ins + '&symbol=' + encodeURIComponent(c.label))) : ''), areaChart(c.pts, up));
    tabs.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', charts[i] === c)); };
  tabs.append(...charts.map(c => btn(c.label, () => draw(c)))); draw(charts[0]);
  return card('روند قیمت و شاخص', tabs, box);
}
const rateTile = (r, mini) => el('div', { className: 'rtile g-' + r.group + (mini ? ' mini' : '') }, el('small', {}, r.label), el('b', { textContent: fmt(r.price) }), el('div', {}, el('span', { textContent: r.unit + ' ' }), r.change == null ? '' : el('span', { className: 'chg ' + (r.change >= 0 ? 'upb' : 'dnb'), textContent: (r.change >= 0 ? '▲ ' : '▼ ') + fmt(Math.abs(r.change)) + '٪' })), mini ? '' : spark(r.spark, 120, 30));

// ===== صفحهٔ اول: وضعیت صنایع و مقایسهٔ جریان نقدینگی حقیقی =====
function sectorTiles(tiles) {
  if (!tiles.length) return el('div', { className: 'empty' }, 'داده صنایع هنوز نیامده است.');
  const mx = Math.max(1, ...tiles.map(t => Math.abs(t.change)));
  return el('div', { className: 'stiles' }, tiles.map(t => { const a = Math.min(1, Math.abs(t.change) / mx), bg = t.change >= 0 ? `hsl(145 ${45 + a * 25}% ${86 - a * 38}%)` : `hsl(4 ${55 + a * 25}% ${88 - a * 40}%)`;
    return el('button', { type: 'button', className: 'stile' + (a > .55 ? ' dark' : ''), style: `background:${bg}`, onclick: () => go('screener', 'sec=' + encodeURIComponent(t.sector)) }, el('b', { textContent: t.sector }), el('small', { textContent: `${t.change > 0 ? '+' : t.change < 0 ? '−' : ''}${fmt(Math.abs(t.change))}٪` })); }));
}
function flowChart(rows) {
  if (!rows.length) return el('div', { className: 'empty' }, 'برای این بازه دادهٔ پول حقیقی نیست (نیازمند منبع BrsApi و چند روز تاریخچه).');
  const B = 1e10, vals = rows.map(r => r.money / B), mx = Math.max(1, ...vals.map(Math.abs)), bw = 34, w = Math.max(340, rows.length * bw + 20), h = 330, mid = h / 2 - 10, k = (mid - 34) / mx;
  const lab = n => n.length > 15 ? n.slice(0, 14) + '…' : n;
  const g = rows.map((r, i) => { const v = vals[i], x = 10 + i * bw, hh = Math.max(2, Math.abs(v) * k), y = v >= 0 ? mid - hh : mid;
    return svg('g', {}, svg('rect', { x: x + 4, y, width: bw - 8, height: hh, rx: 4, fill: v >= 0 ? '#12a874' : '#e5484d' }),
      svg('text', { x: x + bw / 2, y: v >= 0 ? y - 4 : y + hh + 11, 'font-size': 10, 'font-weight': 700, 'text-anchor': 'middle', fill: v >= 0 ? '#0a8f5b' : '#d6382f' }, (v < 0 ? '−' : '') + fmt(Math.round(Math.abs(v)))),
      svg('text', { transform: `translate(${x + bw / 2 + 4},${v >= 0 ? mid + 8 : mid - 8}) rotate(-90)`, 'font-size': 10, 'text-anchor': v >= 0 ? 'end' : 'start', fill: '#44546b' }, lab(r.sector))); });
  return el('div', { className: 'flowscroll' }, svg('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, style: 'direction:ltr' }, svg('line', { x1: 0, x2: w, y1: mid, y2: mid, stroke: '#7a889c', 'stroke-width': 1.5 }), ...g));
}
async function flowBoardCard() {
  const box = el('div'), bar = el('div', { className: 'chips seg' }), R = [['today', 'امروز'], ['5', '۵ روز'], ['20', '۲۰ روز'], ['60', '۶۰ روز']], note = el('p', { className: 'hint' });
  const tiles = el('div'); let cur = 'today';
  const load = async r => { cur = r; [...bar.children].forEach((b, i) => b.classList.toggle('on', R[i][0] === r)); try { const d = await api('flowboard?range=' + r);
    box.replaceChildren(flowChart(d.rows)); note.textContent = r === 'today' ? 'خالص پول حقیقی امروز (میلیارد تومان). بازار باز است؟ عدد تا پایان روز تغییر می‌کند.' : `مجموع ${fmt(d.days)} روز کامل اخیر (میلیارد تومان)${d.days < +r ? ` — فقط ${fmt(d.days)} روز تاریخچه داریم` : ''}.`;
    if (!tiles.childNodes.length) tiles.replaceChildren(sectorTiles(d.tiles)); } catch (e) { box.textContent = e.message; } };
  R.forEach(([r, t]) => bar.append(el('button', { type: 'button', textContent: t, onclick: () => load(r) })));
  await load('today');
  return [card('وضعیت صنایع امروز', el('p', { className: 'hint' }, 'رنگ: تغییر قیمت (وزن‌دهی‌شده با ارزش). با لمس هر صنعت، نمادهایش را ببینید.'), tiles),
    card('مقایسهٔ جریان نقدینگی حقیقی', bar, box, note)];
}

// ===== صفحهٔ صندوق‌ها =====
async function funds() {
  const d = await api('funds'); $t.textContent = 'صندوق‌ها'; $s.textContent = `${fmt(d.total)} صندوق قابل معامله — روز ${d.day ?? '—'}`;
  if (!d.total) { view.replaceChildren(el('div', { className: 'empty' }, 'هنوز داده صندوق‌ها نیامده است.')); return; }
  const mx = Math.max(0.01, ...d.cats.map(c => Math.abs(c.change))), list = el('div'); let open = null;
  const show = c => { open = open === c.cat ? null : c.cat; list.replaceChildren(...(open ? [card(`${c.cat} — ${fmt(c.n)} صندوق`, el('div', { className: 'srows' }, c.funds.map(f => symRow({ ...f, ins: f.id }))))] : [])); [...grid.children].forEach((b, i) => b.classList.toggle('sel', open === d.cats[i].cat)); };
  const grid = el('div', { className: 'stiles' }, d.cats.map(c => { const a = Math.min(1, Math.abs(c.change) / mx), bg = c.change >= 0 ? `hsl(145 ${45 + a * 25}% ${86 - a * 38}%)` : `hsl(4 ${55 + a * 25}% ${88 - a * 40}%)`;
    return el('button', { type: 'button', className: 'stile' + (a > .55 ? ' dark' : ''), style: `background:${bg}`, onclick: () => show(c) }, el('b', { textContent: c.cat }), el('small', { textContent: `${c.change > 0 ? '+' : c.change < 0 ? '−' : ''}${fmt(Math.abs(c.change))}٪ · ${fmt(c.n)} صندوق` })); }));
  view.replaceChildren(el('div', { className: 'tiles' }, tile('تعداد دسته‌ها', fmt(d.cats.length)), tile('میانگین تغییر قیمت', (d.avgChange > 0 ? '+' : d.avgChange < 0 ? '−' : '') + fmt(Math.abs(d.avgChange)) + '٪'), d.best ? tile('بیشترین رشد', `${d.best.symbol} ${d.best.change > 0 ? '+' : ''}${fmt(d.best.change)}٪`) : ''),
    card('وضعیت امروز صندوق‌های قابل معامله', el('p', { className: 'hint' }, 'دسته‌بندی از روی نام صندوق است و ممکن است چند صندوق نادرست جا بگیرد. رنگ: میانگین تغییر قیمت وزن‌دهی‌شده با ارزش معاملات. با لمس هر دسته، صندوق‌هایش را ببینید.'), grid), list,
    d.hasMoney ? card('جریان نقدینگی حقیقی دسته‌ها (امروز)', flowChart(d.cats.filter(c => c.money != null).sort((a, b) => b.money - a.money).map(c => ({ sector: c.cat, money: c.money }))), el('p', { className: 'hint' }, 'میلیارد تومان.')) : el('p', { className: 'hint' }, 'جریان پول حقیقی دسته‌ها فقط با منبع BrsApi نشان داده می‌شود.'));
}

async function home() {
  const h = await api('home'), tg = await api('news?limit=6').catch(() => []);
  $t.textContent = 'خانه'; $s.textContent = `${h.marketDay ? 'آخرین داده بازار: ' + h.marketDay + ' — ' + ago(h.marketAt) : 'هنوز داده‌ای دریافت نشده'}${h.now.open ? ' — بازار باز است' : h.now.trading ? ' — بازار بسته است' : ' — امروز تعطیل است'}`;
  const out = [];
  if (!h.marketAt) out.push(card('شروع', el('p', {}, 'برنامه در حال دریافت اولین داده‌هاست؛ چند ثانیه بعد صفحه را تازه کنید. اگر خطا ماند، به تنظیمات بروید.'), btn('دریافت اکنون', async () => { msg('در حال دریافت…'); await api('refresh', { method: 'POST' }); msg('انجام شد'); route(); })));
  if (h.stale && h.marketAt) out.push(el('div', { className: 'alert warn' }, el('b', {}, 'داده بازار کهنه است'), 'آخرین دریافت موفق ' + ago(h.marketAt) + ' بوده است. اتصال اینترنت را بررسی کنید.'));
  const tot = h.breadth.up + h.breadth.down + h.breadth.flat || 1;
  out.push(el('div', { className: 'tiles' }, h.indices.slice(0, 2).map(i => el('div', { className: 'tile' }, el('small', {}, i.name), el('b', {}, fmt(i.value)), el('div', {}, signed(i.change), '٪ '), spark(i.spark))),
    el('div', { className: 'tile' }, el('small', {}, 'صعودی / نزولی'), el('b', {}, `${fmt(h.breadth.up)} / ${fmt(h.breadth.down)}`), el('div', { className: 'bar2' }, el('i', { style: `width:${h.breadth.up / tot * 100}%` }), el('u', { style: `width:${h.breadth.down / tot * 100}%` }))),
    el('div', { className: 'tile' }, el('small', {}, 'سود و زیان پرتفوی (تومان)'), el('b', {}, h.portfolio.positions.length ? signed(Math.round(h.portfolio.pnl / 10)) : '—'), el('small', {}, h.portfolio.positions.length ? fmt(h.portfolio.positions.length) + ' نماد' : 'موجودی ثبت نشده'))));
  out.push(...await flowBoardCard().catch(() => []));
  out.push(el('div', { className: 'hero' }, chartCard(h.charts), card('نقشه بازار (اندازه = ارزش معاملات، رنگ = تغییر قیمت)', h.heat.length ? heatmap(h.heat) : el('div', { className: 'empty' }, 'داده بازار هنوز نیامده.'))));
  const tbl = rows => table(['نماد', 'قیمت', 'تغییر ٪', 'ارزش (میلیارد تومان)'], rows.map(r => [symLink(r), fmt(r.price), signed(r.change), money(r.value)]));
  out.push(card('نیاز به توجه', h.alerts.length ? h.alerts.map(a => el('div', { className: 'alert ' + a.level }, el('b', {}, a.title), a.text, ' ', a.ins ? btn('تحلیل', () => go('symbol', 'ins=' + a.ins + '&symbol=' + encodeURIComponent(a.title.split(':')[0]))) : null)) : el('div', { className: 'empty' }, 'فعلاً هشداری نیست. نمادها را به دیده‌بان یا پرتفوی اضافه کنید تا زیر نظر بگیرم.')));
  out.push(el('div', { className: 'grid2' }, tabCard('بیشترین‌ها', [['رشد', h.gainers], ['ریزش', h.losers], ['ارزش معاملات', h.topValue]]),
    card('صنعت‌های قوی و ضعیف', el('p', { className: 'hint' }, 'با لمس هر صنعت، نمادهایش فهرست می‌شود.'), (() => { const L = [...h.sectorsUp, ...h.sectorsDown], mx = Math.max(0.01, ...L.map(x => Math.abs(x.change))); return L.length ? el('div', { className: 'srows' }, L.map(x => el('button', { type: 'button', className: 'srow dvrow', onclick: () => go('screener', 'sec=' + encodeURIComponent(x.sector)) }, el('span', { className: 'sn' }, el('b', { textContent: x.sector })), divBar(x.change, mx, (x.change > 0 ? '+' : x.change < 0 ? '−' : '') + fmt(Math.abs(x.change)) + '٪')))) : el('div', { className: 'empty' }, 'برای محاسبه صنعت‌ها دادهٔ بیشتری لازم است.'); })()),
    card('طلا و ارز', h.rates.items.length ? el('div', { className: 'rgrid' }, h.rates.items.filter(r => ['price_dollar_rl', 'price_eur', 'geram18', 'sekee', 'ons'].includes(r.key)).map(r => rateTile(r, true))) : el('div', { className: 'empty' }, 'نرخ‌ها هنوز نیامده؛ وضعیت در تنظیمات.'), btn('کیوسک طلا و ارز', () => go('rates'))),
    card('آخرین اخبار', ...(tg.length ? [...tg.map(postCard), btn('همه اخبار', () => go('news'))] : [el('div', { className: 'empty' }, 'هنوز خبری دریافت نشده.')])),
    card('دیده‌بان', h.watch.length ? table(['نماد', 'قیمت', 'تغییر ٪'], h.watch.map(w => [symLink(w, w.ins), fmt(w.price), signed(w.change)])) : el('div', { className: 'empty' }, 'در صفحه «تحلیل نماد» نمادها را اضافه کنید.')),
    card('وضعیت سامانه', sysInfo(h.system))));
  view.replaceChildren(...out);
}
async function rates() {
  const r = await api('rates'); $t.textContent = 'کیوسک طلا و ارز'; $s.textContent = r.at ? 'آخرین به‌روزرسانی: ' + ago(r.at) + ' — خودکار هر ۲ دقیقه، و این صفحه هر یک دقیقه تازه می‌شود' : 'هنوز دریافت نشده';
  if (!r.items.length) { view.replaceChildren(el('div', { className: 'alert warn' }, el('b', {}, 'نرخی دریافت نشده'), 'وضعیت منبع در تنظیمات دیده می‌شود. منبع پیش‌فرض tgju است.'), btn('دریافت اکنون', async () => { msg('در حال دریافت…'); await api('refresh?what=rates', { method: 'POST' }); route(); })); return; }
  view.replaceChildren(...['ارز', 'طلا', 'سکه'].map(g => card(g, el('div', { className: 'rgrid' }, r.items.filter(x => x.group === g).map(x => rateTile(x))))),
    el('p', { className: 'hint' }, 'قیمت‌ها به تومان و آزاد است، مگر انس که به دلار است. منبع tgju؛ دقت و تأخیر با خود منبع است.'));
}
async function ticker() {
  try { const r = await api('rates'), want = ['price_dollar_rl', 'geram18', 'sekee', 'ons', 'price_eur'], box = document.querySelector('#ticker');
    box.replaceChildren(...r.items.filter(i => want.includes(i.key)).map(i => el('span', { className: 'tk' }, i.label + ' ', el('b', { textContent: fmt(i.price) }), i.change == null ? '' : el('span', { className: i.change >= 0 ? 'up' : 'dn', textContent: (i.change >= 0 ? ' ▲' : ' ▼') + fmt(Math.abs(i.change)) + '٪' }))), r.at ? el('small', {}, ' ' + ago(r.at)) : ''); } catch {}
}
function sysInfo(s) {
  const st = s.status, row = (n, k) => el('div', {}, st[k]?.ok ? pill('سالم', 'good') : st[k] ? pill('خطا', 'bad') : pill('—'), ` ${n}: ${ago(st[k]?.at)}`, st[k]?.error ? el('small', {}, ' — ' + st[k].error) : '');
  return el('div', {}, row('بازار', 'market'), row('پول حقیقی و صف (TSETMC)', 'tse'), row('شاخص‌ها', 'indices'), row('پیام‌ها', 'notices'), row('اخبار (RSS)', 'feeds'), row('شبکه کمان‌دار', 'social'), row('طلا و ارز', 'rates'), st.telegram && !st.telegram.off ? row('تلگرام', 'telegram') : '', row('تاریخچه نمادها', 'symbols'), row('پشتیبان‌گیری', 'backup'),
    el('div', { className: 'hint' }, st.tse?.ok ? `پول حقیقی و صف: فعال (${fmt(st.tse.matched)} نماد، ${fmt(st.tse.buyQueues)} صف خرید، ${fmt(st.tse.sellQueues)} صف فروش)` : s.hasBrs ? 'پول حقیقی و صف: از BrsApi' : 'پول حقیقی و صف بازار: فعلاً در دسترس نیست (خارج از ساعت بازار طبیعی است)'), el('div', { className: 'hint' }, `سیگنال ثبت‌شده برای آزمون پیشرو: ${fmt(s.signals)}`));
}

// نمودار سطحی ساده با محور و نقطهٔ پایانی
function idxChart(pts, w = 340, h = 150) {
  if (pts.length < 2) return el('div', { className: 'empty' }, 'تاریخچهٔ شاخص هنوز جمع نشده؛ هر روز یک نقطه اضافه می‌شود.');
  const vs = pts.map(p => p.v), lo = Math.min(...vs), hi = Math.max(...vs), pad = 16, X = i => pad + i / (pts.length - 1) * (w - 2 * pad), Y = v => h - 18 - (v - lo) / ((hi - lo) || 1) * (h - 40), up = vs.at(-1) >= vs[0], col = up ? '#0a8f5b' : '#d6382f';
  const line = pts.map((p, i) => `${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join(' ');
  return el('div', { className: 'areac' }, svg('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': 'نمودار شاخص', style: 'direction:ltr' },
    svg('defs', {}, svg('linearGradient', { id: 'ag', x1: 0, y1: 0, x2: 0, y2: 1 }, svg('stop', { offset: '0%', 'stop-color': col, 'stop-opacity': .28 }), svg('stop', { offset: '100%', 'stop-color': col, 'stop-opacity': 0 }))),
    svg('polygon', { points: `${X(0)},${h - 18} ${line} ${X(pts.length - 1)},${h - 18}`, fill: 'url(#ag)' }), svg('polyline', { points: line, fill: 'none', stroke: col, 'stroke-width': 2.2, 'stroke-linejoin': 'round' }),
    svg('circle', { cx: X(pts.length - 1), cy: Y(vs.at(-1)), r: 4, fill: col }),
    svg('text', { x: pad, y: 12, 'font-size': 10, fill: '#98a2b3' }, fmt(Math.round(hi))), svg('text', { x: pad, y: h - 4, 'font-size': 10, fill: '#98a2b3' }, fmt(Math.round(lo))),
    svg('text', { x: w - pad, y: h - 4, 'font-size': 10, fill: '#98a2b3', 'text-anchor': 'end' }, pts.at(-1).day)));
}
async function overviewCards() {
  const o = await api('overview').catch(() => null); if (!o) return [];
  const RNG = [[5, '۵ روز'], [20, '۲۰ روز'], [120, 'همه']]; let sel = o.indices[0]?.code, range = 20; const chart = el('div'), head = el('div', { className: 'idxhead' }), bar = el('div', { className: 'chips' }), rbar = el('div', { className: 'chips seg' });
  const draw = () => { const x = o.indices.find(i => i.code === sel); if (!x) return; [...bar.children].forEach((b, i) => b.classList.toggle('on', o.indices[i].code === sel)); [...rbar.children].forEach((b, i) => b.classList.toggle('on', RNG[i][0] === range));
    const pts = x.series.slice(-range); head.replaceChildren(el('b', { className: 'big', textContent: fmt(Math.round(x.value)) }), chgPill(x.change), pts.length > 1 ? el('small', { textContent: `${fmt(pts.length)} روز: ` }, chgPill((pts.at(-1).v / pts[0].v - 1) * 100)) : ''); chart.replaceChildren(idxChart(pts)); };
  o.indices.forEach(x => bar.append(el('button', { type: 'button', textContent: x.name, onclick: () => { sel = x.code; draw(); } })));
  RNG.forEach(([r, t]) => rbar.append(el('button', { type: 'button', textContent: t, onclick: () => { range = r; draw(); } })));
  draw();
  const L = ['< −۴٫۵', '−۴٫۵', '−۳٫۵', '−۲٫۵', '−۱٫۵', '−۰٫۵', '۰٫۵', '۱٫۵', '۲٫۵', '۳٫۵', '> ۴٫۵'], mx = Math.max(1, ...o.bins), mid = 5;
  const hist = el('div', { className: 'hist' }, o.bins.map((n, i) => el('div', { className: 'hcol' }, el('small', { textContent: fmt(n) }), el('i', { className: i < mid ? 'dn' : i > mid ? 'up' : '', style: `height:${Math.max(2, n / mx * 100)}%` }), el('small', { className: 'hl', textContent: i === mid ? '۰' : i < mid ? L[i] : L[i] }))));
  return [card('شاخص‌ها', bar, head, chart, rbar, el('p', { className: 'hint' }, `تاریخچه از زمان نصب جمع می‌شود (${fmt(o.histDays)} روز تا امروز).`)),
    card('گسترهٔ بازار', el('div', { className: 'row' }, pill(`${fmt(o.up)} مثبت`, 'good'), pill(`${fmt(o.down)} منفی`, 'bad'), pill(`${fmt(o.flat)} بدون تغییر`, '')), hist, el('p', { className: 'hint' }, 'محور افقی: درصد تغییر قیمت پایانی؛ ارتفاع: تعداد نماد.')),
    el('div', { className: 'tiles', style: 'margin:12px 0' }, tile('ارزش کل معاملات', fmt(Math.round(o.value / 1e10)) + ' میلیارد تومان'), o.money == null ? '' : tile('خالص پول حقیقی', (o.money < 0 ? '−' : '+') + fmt(Math.abs(Math.round(o.money / 1e10))) + ' میلیارد تومان'), o.hasQueues ? tile('صف خرید / فروش', `${fmt(o.buyQueues)} / ${fmt(o.sellQueues)}`) : '')];
}

async function market() {
  const f = (location.hash.match(/f=(\w+)/) ?? [])[1] ?? 'short', q = decodeURIComponent((location.hash.match(/q=([^&]*)/) ?? [])[1] ?? '');
  const m = await api(`market?filter=${f}&q=${encodeURIComponent(q)}`);
  $t.textContent = 'بازار'; $s.textContent = `${fmt(m.total)} نماد — روز ${m.day ?? '—'}`;
  const chips = { short: 'فهرست کوتاه (غربال خرید)', ...m.filters };
  const ov = f === 'short' && !q ? await overviewCards() : [];
  view.replaceChildren(...ov, el('div', { className: 'chips' }, Object.entries(chips).map(([k, v]) => el('button', { type: 'button', className: k === f ? 'on' : '', textContent: v, onclick: () => go('market', 'f=' + k) }))),
    card(chips[f], f === 'short' ? el('p', { className: 'hint' }, 'ورودی غربال: نقدشونده، دارای ورود پول حقیقی و بدون صف. تأیید نهایی در صفحه تحلیل هر نماد انجام می‌شود.') : '',
      table(['نماد', 'نام', 'صنعت', 'قیمت', 'تغییر ٪', 'ارزش (میلیارد تومان)', 'پول حقیقی (میلیارد تومان)', 'قدرت خریدار', 'P/E'], m.rows.map(r => [symLink(r), r.name, r.sector, fmt(r.price), signed(r.change), money(r.value), r.money == null ? '—' : money(r.money, true), r.power == null ? '—' : fmt(r.power), r.pe == null ? '—' : fmt(r.pe)]), 'نمادی با این شرط نیست یا داده بازار هنوز نیامده.')));
}

function searchBox(onPick) {
  const out = el('div', { className: 'chips' }), inp = el('input', { placeholder: 'نام نماد، مثلاً فملی', type: 'search' });
  const form = el('form', { onsubmit: async e => { e.preventDefault(); try { const r = await api('search?q=' + encodeURIComponent(inp.value)); out.replaceChildren(...r.map(x => btn(x.symbol + ' — ' + x.name, () => onPick(x)))); if (!r.length) out.textContent = 'چیزی پیدا نشد'; } catch (er) { msg(er.message); } } }, field('جستجو', inp), el('button', { textContent: 'بگرد' }));
  return el('div', {}, form, out);
}
const key = (m, k) => m.find(x => x[0] === k)?.[1];
async function symbol() {
  const qs = new URLSearchParams(location.hash.split('?')[1] ?? ''), ins = qs.get('ins');
  $t.textContent = 'تحلیل نماد'; $s.textContent = '';
  const out = [card('انتخاب نماد', searchBox(x => go('symbol', 'ins=' + x.ins + '&symbol=' + encodeURIComponent(x.symbol)))), ];
  if (ins) {
    msg('در حال بارگیری تاریخچه…');
    try {
      const m = await api(`symbol?ins=${ins}&symbol=${encodeURIComponent(qs.get('symbol') ?? '')}`); msg(''); const symNews = await api(`news?ins=${ins}&limit=8`).catch(() => []); const w = await api('watch'); const pr = await api('peers?ins=' + ins).catch(() => null); const fund = /صندوق|ETF/i.test(`${m.name} ${pr?.sector ?? ''}`) ? await api('nav?ins=' + ins).catch(() => null) : null;
      const peerCard = pr?.sector ? card('همگروه‌ها: ' + pr.sector, el('div', { className: 'row' }, flowPill(pr.flow), el('small', {}, pr.flow.note)), el('div', { className: 'chips' }, pr.peers.map(x => el('button', { type: 'button', className: x.change > 0 ? 'pc up' : x.change < 0 ? 'pc dn' : 'pc', textContent: `${x.symbol} ${signedText(x.change)}٪`, onclick: () => go('symbol', 'ins=' + x.id + '&symbol=' + encodeURIComponent(x.symbol)) }))), el('p', { className: 'hint' }, 'چهارده نماد پرمعامله‌تر همین گروه با درصد تغییر امروز. اگر بیشتر آن‌ها هم‌جهت‌اند، حرکت سهم بیشتر از گروه است تا از خودش.')) : '';
      const KIND = { all: 'همه', fin: 'صورت مالی و عملکرد', asm: 'مجامع', cap: 'افزایش سرمایه', div: 'سود نقدی' };
      const cBox = el('div', {}), cBar = el('div', { className: 'chips seg' }); let cData = null, cKind = 'all';
      const drawC = () => { [...cBar.children].forEach((b, i) => b.classList.toggle('on', Object.keys(KIND)[i] === cKind)); const L = cData.items.filter(x => cKind === 'all' || x.kind === cKind);
        cBox.replaceChildren(L.length ? el('div', { className: 'irows' }, L.map(x => el('div', { className: 'asm' }, el('b', { textContent: x.title }), el('small', { textContent: `${x.date} ${x.time}${x.code ? ' · ' + x.code : ''}` }),
          el('div', { className: 'row' }, ...[[x.link, 'صفحهٔ اطلاعیه'], [x.pdf, 'PDF'], [x.excel, 'Excel'], [x.attach, 'پیوست']].filter(l => l[0]).map(([h, t]) => el('a', { href: h, target: '_blank', rel: 'noopener noreferrer', textContent: t })))))) : el('div', { className: 'empty' }, 'در ۲۰ اطلاعیهٔ اخیر مورد مرتبطی نیست.'), el('small', { className: 'hint', textContent: `${fmt(cData.total)} اطلاعیه در کل${cData.account ? ` — مصرف امروز ${fmt(cData.account.today)} از ${fmt(cData.account.limit)}` : ''}` })); };
      Object.entries(KIND).forEach(([k, v]) => cBar.append(el('button', { type: 'button', textContent: v, onclick: () => { cKind = k; if (cData) drawC(); } })));
      const asmCard = card('اطلاعیه‌های کدال', el('p', { className: 'hint' }, 'صورت مالی، مجامع، افزایش سرمایه و سود نقدی. سقف سرویس روزی ۲۰ بار است، پس فقط با لمس دکمه خوانده می‌شود.'), cBar, cBox,
        btn('نمایش اطلاعیه‌ها', async () => { try { const a = await api('codal?ins=' + ins); if (!a.ok) { cBox.replaceChildren(el('div', { className: 'alert bad' }, a.error)); return; } cData = a; drawC(); } catch (e) { msg(e.message); } }));
      const navCard = fund ? card('NAV صندوق', fund.ok ? el('div', {}, el('div', { className: 'row' }, el('b', { textContent: `NAV ابطال ${fund.redeem / 10}` }), el('small', { textContent: ` تومان — صدور ${fund.issue ? fund.issue / 10 : '—'}` })), el('p', { className: fund.premium > 0 ? 'hint up' : 'hint dn', textContent: fund.premium == null ? '' : `قیمت بازار ${Math.abs(fund.premium).toFixed(2)}٪ ${fund.premium > 0 ? 'بالاتر از' : 'پایین‌تر از'} NAV ابطال` }), el('p', { className: 'hint', textContent: `زمان اعلام ${fund.date} ${fund.time} — مصرف امروز ${fund.quota} از ۲۰` })) : el('p', { className: 'hint', textContent: fund.error })) : '';
      $t.textContent = m.symbol; $s.textContent = `${m.name} — آخرین کندل: ${m.day}`;
      const st = m.state.includes('فروش') ? 'bad' : m.state.includes('خرید') ? 'good' : '';
      out.push(el('div', { className: 'symhead' }, el('div', {}, el('b', { className: 'big', textContent: fmt(m.price) }), chgPill(m.change)), el('small', { textContent: 'ریال' })),
        el('div', { className: 'grid2' }, card('امتیاز خرید', gauge(m.buyScore, 5, m.state), el('p', { className: 'hint', textContent: m.risk == null ? '' : `سود به ریسک: ${fmt(m.risk)}` })), card('وضعیت اندیکاتورها', indicatorRows(m))),
        card('نظر تحلیلگر', el('div', {}, pill(m.state, st)), m.text.length ? list(m.text) : el('p', {}, 'سطح معتبری پیدا نشد.'), chart(m),
          el('div', { className: 'row' }, w.some(x => x.ins === ins) ? btn('حذف از دیده‌بان', async () => { await api('watch?ins=' + ins, { method: 'DELETE' }); route(); }) : btn('افزودن به دیده‌بان', async () => { await api('watch', { body: { ins, symbol: m.symbol, name: m.name } }); msg('اضافه شد'); route(); }),
            btn('ثبت خرید', () => go('portfolio', 'ins=' + ins + '&symbol=' + encodeURIComponent(m.symbol) + '&price=' + m.price)))),
        navCard, asmCard, peerCard, symNews.length ? card('اخبار این نماد', ...symNews.map(postCard)) : '', el('div', { className: 'grid2' }, card('دلایل موافق', m.pros.length ? list(m.pros) : '—'), card('دلایل مخالف', m.cons.length ? list(m.cons) : '—'),
          card('سیگنال فروش', m.sellReasons.length ? list(m.sellReasons) : '—'),
          card('شاخص‌ها', table(['شاخص', 'مقدار'], [['RSI', fmt(m.rsi)], ['بازده ۵ / ۲۰ / ۶۰ روز', [m.ret5, m.ret20, m.ret60].map(v => v == null ? '—' : fmt(v) + '٪').join(' / ')], ['میانگین ۲۰ و ۵۰', fmt(m.sma20) + ' / ' + fmt(m.sma50)], ['نسبت حجم به ۲۰ روز', fmt(m.volRatio)], ['قدرت خریدار', fmt(m.power)], ['P/E', fmt(m.pe)], ['حمایت', fmt(m.support) + (m.supportTouches != null ? ` (${fmt(m.supportTouches)} لمس)` : '')], ['مقاومت', fmt(m.resistance) + (m.resistanceTouches != null ? ` (${fmt(m.resistanceTouches)} لمس)` : '')]]))));
    } catch (e) { msg(''); out.push(el('div', { className: 'alert bad' }, el('b', {}, 'بارگیری نشد'), e.message, el('div', {}, btn('تلاش دوباره', () => route())))); }
  }
  view.replaceChildren(...out);
}

async function compare() {
  const qs = new URLSearchParams(location.hash.split('?')[1] ?? ''), a = qs.get('a'), b = qs.get('b'), sym = n => qs.get('s' + n) ?? '';
  $t.textContent = 'مقایسه دو سهم'; $s.textContent = '';
  const pick = n => searchBox(x => { qs.set(n, x.ins); qs.set('s' + n, x.symbol); go('compare', qs.toString()); });
  const out = [el('div', { className: 'grid2' }, card('سهم اول ' + (sym('a') ? '— ' + sym('a') : ''), pick('a')), card('سهم دوم ' + (sym('b') ? '— ' + sym('b') : ''), pick('b')))];
  if (a && b) {
    try {
      msg('در حال بارگیری…'); await Promise.all([a, b].map((x, i) => api(`symbol?ins=${x}&symbol=${encodeURIComponent(sym(i ? 'b' : 'a'))}`))); const { a: A, b: B } = await api(`compare?a=${a}&b=${b}`); msg('');
      const rows = [['قیمت', 'price', fmt], ['بازده ۵ روز ٪', 'ret5', fmt, 1], ['بازده ۲۰ روز ٪', 'ret20', fmt, 1], ['بازده ۶۰ روز ٪', 'ret60', fmt, 1], ['RSI', 'rsi', fmt], ['نسبت حجم', 'volRatio', fmt, 1], ['قدرت خریدار', 'power', fmt, 1], ['P/E', 'pe', fmt, -1], ['امتیاز خرید', 'buyScore', fmt, 1], ['سود به ریسک', 'risk', fmt, 1], ['وضعیت', 'state', x => x]];
      const best = (k, d) => A[k] == null || B[k] == null || !d || A[k] === B[k] ? 0 : (A[k] - B[k]) * d > 0 ? 1 : 2;
      const sc = [0, 0, 0]; for (const r of rows) sc[best(r[1], r[3])]++;
      out.push(card('جدول مقایسه', table(['شاخص', A.symbol, B.symbol, 'برتری'], rows.map(r => { const w = best(r[1], r[3]); return [r[0], r[2](A[r[1]]), r[2](B[r[1]]), w ? pill([A, B][w - 1].symbol, 'good') : '—']; })),
        el('p', {}, `از ${fmt(rows.filter(r => r[3]).length)} شاخص قابل‌سنجش: ${A.symbol} ${fmt(sc[1])} برتری، ${B.symbol} ${fmt(sc[2])} برتری.`), el('p', { className: 'hint' }, 'این مقایسه فقط ابزار کمک‌تصمیم است و توصیه خرید نیست؛ برتری شاخص‌ها وزن یکسان دارد.')));
    } catch (e) { msg(''); out.push(el('div', { className: 'alert bad' }, e.message)); }
  }
  view.replaceChildren(...out);
}

async function portfolio() {
  const qs = new URLSearchParams(location.hash.split('?')[1] ?? ''), p = await api('portfolio');
  $t.textContent = 'پرتفوی'; $s.textContent = 'خرید و فروش‌هایتان را ثبت کنید؛ سود و زیان و هشدار حد ضرر خودکار محاسبه می‌شود.';
  const f = { ins: el('input', { type: 'hidden', value: qs.get('ins') ?? '' }), sym: el('input', { value: qs.get('symbol') ?? '', required: true, oninput: () => { f.ins.value = ''; } }), side: el('select', {}, el('option', { value: 'buy', textContent: 'خرید' }), el('option', { value: 'sell', textContent: 'فروش' })),
    qty: el('input', { type: 'number', min: 1, step: 1, required: true }), price: el('input', { type: 'number', min: 1, required: true, value: qs.get('price') ?? '' }), date: el('input', { type: 'date', required: true, value: new Date().toISOString().slice(0, 10) }), fee: el('input', { type: 'number', min: 0, placeholder: 'خودکار' }) };
  const pick = el('div', { className: 'chips' });
  const form = el('form', { onsubmit: async e => { e.preventDefault(); const qty = +f.qty.value, price = +f.price.value;
    try {
      if (!/^\d+$/.test(f.ins.value)) { const r = await api('search?q=' + encodeURIComponent(f.sym.value.trim())), exact = r.filter(x => x.symbol === f.sym.value.trim());
        const one = exact.length === 1 ? exact[0] : r.length === 1 ? r[0] : null;
        if (!one) { pick.replaceChildren(...(r.length ? [el('small', {}, 'کدام یکی؟ '), ...r.map(x => btn(x.symbol + ' — ' + x.name, () => { f.ins.value = x.ins; f.sym.value = x.symbol; pick.replaceChildren(); form.requestSubmit(); }))] : [el('small', {}, 'نمادی با این نام پیدا نشد')])); return; }
        f.ins.value = one.ins; f.sym.value = one.symbol; }
      await api('tx', { body: { key: f.ins.value, symbol: f.sym.value, side: f.side.value, qty, price, date: f.date.value, fee: f.fee.value === '' ? Math.round(qty * price * p.feePct / 100) : +f.fee.value } }); msg('ثبت شد'); go('portfolio'); route(); } catch (er) { msg(er.message); } } },
    field('نماد (نام سهم، مثلاً فملی)', f.sym), pick, field('نوع', f.side), field('تعداد', f.qty), field('قیمت (ریال)', f.price), field('تاریخ', f.date), field('کارمزد (ریال)', f.fee), el('button', { textContent: 'ثبت' }));
  const pos = p.positions;
  const trend = await trendCards().catch(() => []);
  view.replaceChildren(card('ثبت معامله', el('p', { className: 'hint' }, 'فقط نام سهم را بنویسید؛ شناسه خودکار پیدا می‌شود. قیمت‌ها به ریال است.'), form),
    ...trend,
    card('موجودی فعلی', el('p', { className: 'hint' }, 'خروج فقط با «سیگنال فروش» یا «حد ضرر» است. حد ضرر از ورود ۴٪ پایین‌تر است و وقتی سهم ۳٪ سود داد، ۴٪ زیر بالاترین قیمت دنبال می‌کند و هرگز پایین نمی‌آید. «هدف» و ۵ روز فقط یادآوری‌اند.'),
      table(['نماد', 'تعداد', 'میانگین خرید', 'قیمت فعلی', 'سود/زیان ٪', 'سود/زیان (تومان)', 'حد ضرر', 'روز', 'وضعیت', ''], pos.map(x => [symLink(x.symbol, x.ins ?? x.key), fmt(x.qty), fmt(Math.round(x.avg)), fmt(x.price), signed(x.pnlPct), tmn(x.pnl, true),
      el('span', {}, fmt(Math.round(x.stop)), x.trailing ? pill(' متحرک: ' + signedText(x.locked) + '٪ از ورود', 'good') : ''), x.days == null ? '—' : fmt(x.days),
      x.hitStop ? pill('حد ضرر', 'bad') : x.sell ? pill('سیگنال فروش', 'warn') : x.nearStop ? pill('نزدیک حد ضرر', 'warn') : x.review ? pill('بازبینی', '') : x.hitTarget ? pill('از هدف گذشت', 'good') : pill('عادی'),
      btn('تنظیم حد', async () => { const s = prompt('حد ضرر اولیه (ریال):', Math.round(x.stop)), t = prompt('هدف یادآوری (ریال):', Math.round(x.target)); if (s && t) { await api('stop', { body: { key: x.key, stop: +s, target: +t } }); route(); } })]), 'موجودی ندارید.')),
    card('تاریخچه معاملات', table(['تاریخ', 'نماد', 'نوع', 'تعداد', 'قیمت', ''], p.txs.map(t => [t.date, t.symbol, t.side === 'buy' ? 'خرید' : 'فروش', fmt(t.qty), fmt(t.price), btn('حذف', async () => { if (confirm('حذف شود؟')) { try { await api('tx?id=' + t.id, { method: 'DELETE' }); route(); } catch (er) { msg(er.message); } } })]))));
}

async function perf() {
  const [p, tr] = await Promise.all([api('performance'), api('trend').catch(() => null)]); $t.textContent = 'عملکرد و اعتبار قواعد'; $s.textContent = `نسخه قواعد ${p.rules.version} — ${fmt(p.symbols)} نماد با تاریخچهٔ کافی`;
  const F = { n: p.forward.closed, win: p.forward.win, avg: p.forward.avg, days: p.forward.days };
  const srcs = [['معاملات واقعی شما', p.real, 'مهم‌ترین'], ['آزمون پیشرو', F, 'سیگنال‌های ثبت‌شده'], ['بک‌تست آزمون (۳۰٪ آخر)', p.test, 'گذشته'], ['بک‌تست آموزش (۷۰٪ اول)', p.train, 'گذشته']];
  const mx = Math.max(1, ...srcs.map(x => Math.abs(x[1].avg ?? 0)));
  const level = n => n >= 30 ? ['نمونه کافی', 'good'] : n >= 10 ? ['نمونه کم', 'warn'] : ['نمونه خیلی کم', 'bad'];
  const done = (p.real.n ?? 0) + (F.n ?? 0), good = done >= 20 && F.avg > 0 && (F.win ?? 0) >= 50, bad = done >= 20 && !good;
  const head = el('div', { className: 'pverdict ' + (done < 20 ? 'wait' : good ? 'ok' : 'no') },
    el('b', { textContent: done < 20 ? 'هنوز زود است برای قضاوت' : good ? 'تا اینجا نتیجه مثبت است' : 'تا اینجا قواعد هزینه‌ها را جبران نکرده‌اند' }),
    el('p', { textContent: done < 20 ? `فقط ${fmt(done)} معاملهٔ بسته‌شده (واقعی و پیشرو) داریم. زیر ۲۰ معامله، هر درصدی تصادفی است و نباید به آن تکیه کرد.` : good ? 'آزمون پیشرو و معاملات واقعی هنوز مثبت‌اند. این هم تضمین آینده نیست؛ دنبال کردن را ادامه بده.' : 'اگر این وضعیت با نمونهٔ بیشتر هم ادامه یافت، قواعد را عوض کن یا کوچک‌تر معامله کن.' }),
    el('div', { className: 'pprog' }, el('i', { style: `width:${Math.min(100, done / 30 * 100).toFixed(0)}%` })), el('small', { textContent: `${fmt(Math.min(done, 30))} از ۳۰ معامله برای نمونهٔ قابل‌اتکا` }));
  const box = ([t, x, sub]) => { const lv = level(x.n ?? 0); return el('div', { className: 'pstat' }, el('div', { className: 'ph' }, el('b', { textContent: t }), pill(lv[0], lv[1])), el('small', { textContent: `${sub} · ${fmt(x.n ?? 0)} معاملهٔ بسته${x.days != null ? ' · نگهداری ' + fmt(x.days) + ' روز' : ''}` }),
    x.n ? el('div', { className: 'pm' }, el('div', {}, el('small', { textContent: 'درصد برد' }), el('span', { className: 'wb' }, el('i', { style: `width:${Math.max(0, Math.min(100, x.win ?? 0))}%` })), el('b', { textContent: pct(x.win) })),
      el('div', {}, el('small', { textContent: 'میانگین سود هر معامله (پس از کارمزد)' }), divBar(x.avg, mx, x.avg == null ? '—' : `${x.avg > 0 ? '+' : x.avg < 0 ? '−' : ''}${fmt(Math.abs(x.avg))}٪`))) : el('small', { className: 'hint', textContent: 'هنوز معامله‌ای بسته نشده است.' })); };
  const rec = p.forward.recent.map(x => el('div', { className: 'srow' }, el('span', { className: 'sn' }, el('b', { textContent: x.symbol }), el('small', { textContent: `${x.day} · امتیاز ${fmt(x.score)} · قیمت ${fmt(x.price)}` })),
    x.status === 'closed' ? chgPill(x.ret) : pill(x.status === 'missed' ? 'صف بود' : x.status === 'open' ? 'باز' : 'در جریان', ''), el('small', { className: 'sv', textContent: x.status === 'closed' ? `${x.reason}، ${fmt(x.days)} روز` : x.status === 'open' ? `تا امروز ${pct(x.ret)}` : x.status === 'missed' ? 'اجرا نمی‌شد' : '' })));
  const sm = tr?.outcomes?.sum, ST = { weak: 'ضعف روند', broken: 'روند شکسته' };
  view.replaceChildren(head, el('div', { className: 'pgrid2' }, srcs.map(box)),
    p.real.byVerdict.length ? card('معاملات شما به تفکیک نظر سامانه', table(['نظر سامانه هنگام خرید', 'تعداد', 'میانگین سود ٪'], p.real.byVerdict.map(v => [v.verdict, fmt(v.n), signed(v.avg)]))) : '',
    card('سیگنال‌های اخیر', rec.length ? el('div', { className: 'srows' }, rec) : el('div', { className: 'empty' }, 'هنوز سیگنالی ثبت نشده؛ هر روز پس از بسته شدن بازار ثبت می‌شود.')),
    sm && Object.values(sm).some(x => x.n) ? card('بعد از هشدار «ضعف روند» قیمت چه شد؟', el('p', { className: 'hint' }, 'میانگین بازده نماد بعد از ۵، ۱۰ و ۲۰ جلسه از روز هشدار. اگر بعد از هشدار معمولاً منفی باشد، قاعدهٔ سیو سود کار می‌کند.'),
      table(['حالت', 'بعد از', 'تعداد', 'میانگین ٪', 'کاهشی ٪'], ['weak', 'broken'].flatMap(st => [5, 10, 20].map(h => { const x = sm[st + h]; return x?.n ? [ST[st], fmt(h) + ' جلسه', fmt(x.n), signed(x.avg), pct(x.down)] : null; }).filter(Boolean)))) : '',
    el('details', { className: 'card' }, el('summary', {}, 'قاعدهٔ خروج و محدودیت‌های این آمار'),
      el('p', { className: 'hint' }, 'خروج فقط با سیگنال فروش (۳ دلیل از ۵) یا بسته‌شدن زیر حد ضرر است و هر دو در بازگشایی روز بعد اجرا می‌شوند. حد ضرر ۴٪ و متحرک (۴٪ زیر اوج، پس از ۳٪ سود). معامله‌های هنوز باز در آمار نمی‌آیند و نسخهٔ قواعد جدید با آمار قدیمی قابل مقایسه نیست.'),
      el('p', { className: 'hint' }, 'بک‌تست روی گذشته است و تضمین آینده نیست. فقط نمادهای فهرست کوتاه و دیده‌بان بررسی می‌شوند و نمونه کوچک و گرفتار سوگیری بقاست. وزن اصلی را به «معاملات واقعی» و «آزمون پیشرو» بده.')),
    el('details', { className: 'card' }, el('summary', {}, 'جزئیات بک‌تست به تفکیک نماد'),
      table(['نماد', 'آموزش: تعداد', 'برد ٪', 'میانگین ٪', 'آزمون: تعداد', 'برد ٪', 'میانگین ٪'], p.per.map(x => [x.symbol, fmt(x.train.n), pct(x.train.win), pct(x.train.avg), fmt(x.test.n), pct(x.test.win), pct(x.test.avg)]))));
}

async function settings() {
  const c = await api('config'), bk = await api('backups'), mon = await api('monitor').catch(() => null); $t.textContent = 'تنظیمات و پشتیبان'; $s.textContent = '';
  const i = (v, ph = '', type = 'text') => el('input', { value: v ?? '', placeholder: ph, type, size: 40 }), brs = i('', c.hasBrs ? 'ذخیره شده (برای تغییر، نشانی جدید بنویسید)' : 'https://brsapi.ir/Api/Tsetmc/AllSymbols.php?key=...'),
    chs = i(c.channels, 'اختیاری، مثلاً C0dal724'), feeds = el('textarea', { rows: 4, cols: 50, value: c.feeds, placeholder: 'هر فید در یک خط، https' }), rurl = i(c.ratesUrl, 'خالی = tgju (پیش‌فرض)'), dir = i(c.backupDir, 'مثلاً پوشه Google Drive روی رایانه'), tok = i('', c.hasBale ? 'ذخیره شده' : 'توکن ربات بله'), chat = i('', 'شناسه چت'), fee = i(c.feePct, '', 'number');
  const sc1 = el('input', { type: 'number', min: 5, max: 90, value: c.scaleOut1 ?? 30 }), sc2 = el('input', { type: 'number', min: 5, max: 90, value: c.scaleOut2 ?? 35 }), tvr = el('input', { type: 'number', min: 30, max: 120, value: Math.round((c.trendValueRatio ?? 0.8) * 100) });
  const hol = el('textarea', { rows: 3, cols: 50, value: c.holidays ?? '', placeholder: 'مثلاً 1405/09/20 (هر تاریخ در یک خط یا با ویرگول)' });
  const auto = el('input', { type: 'checkbox', checked: c.autoBackup }), ntf = el('input', { type: 'checkbox', checked: c.notify }), ntb = el('input', { type: 'checkbox', checked: c.notifyBuy });
  const save = async extra => { try { await api('config', { body: { brsUrl: brs.value, backupDir: dir.value, channels: chs.value, feeds: feeds.value, ratesUrl: rurl.value, baleToken: tok.value, baleChat: chat.value || (c.hasBale ? undefined : ''), feePct: fee.value, autoBackup: auto.checked, notify: ntf.checked, notifyBuy: ntb.checked, holidays: hol.value, scaleOut1: +sc1.value, scaleOut2: +sc2.value, trendValueRatio: (+tvr.value || 80) / 100, ...extra } }); msg('ذخیره شد'); route(); } catch (e) { msg(e.message); } };
  const file = el('input', { type: 'file', accept: '.gz,.json', onchange: async () => { if (!file.files[0] || !confirm('اطلاعات فعلی با پشتیبان جایگزین می‌شود. ادامه؟')) return; try { const r = await api('restore', { raw: await file.files[0].arrayBuffer() }); msg(fmt(r.restored) + ' بخش بازیابی شد'); } catch (e) { msg(e.message); } } });
  view.replaceChildren(card('دریافت خودکار داده', el('p', {}, 'در ساعت بازار هر ۱۰ دقیقه و خارج از آن هر چند ساعت، خودکار انجام می‌شود (تا وقتی برنامه باز است).'), sysInfo({ status: await api('status'), hasBrs: c.hasBrs, signals: 0 }),
      btn('دریافت همه اکنون', async () => { msg('در حال دریافت…'); try { await api('refresh', { method: 'POST' }); msg('انجام شد'); route(); } catch (e) { msg(e.message); } })),
    card('منبع اختیاری: BrsApi (پول حقیقی، صف، P/E)', field('نشانی کامل همراه کلید', brs), el('p', { className: 'hint' }, 'کلید فقط روی همین رایانه و بدون ورود به پشتیبان ذخیره می‌شود.'), el('div', { className: 'row' }, btn('ذخیره', () => save()), c.hasBrs ? btn('حذف کلید', () => save({ clearBrs: true })) : '')),
    card('منابع خبر و نرخ', field('فیدهای خبری RSS (هر خط یک نشانی https)', feeds), el('p', { className: 'hint' }, 'پیش‌فرض: دنیای اقتصاد. هر سایت خبری که RSS دارد را می‌توانید اضافه کنید؛ فیدی که کار نکند فقط خودش خطا می‌دهد.'),
      field('منبع نرخ طلا و ارز (JSON شبیه tgju)', rurl), el('details', {}, el('summary', {}, 'تلگرام (اختیاری؛ فقط اگر فیلتر نیست)'), field('کانال‌های عمومی، با کاما', chs)), btn('ذخیره', () => save())),
    card('وضعیت پایش', mon ? el('div', {}, el('p', {}, mon.feed.stale ? 'هشدار: ' + mon.feed.reason : mon.feed.open ? 'داده بازار تازه است.' : 'بازار بسته است.'),
        el('p', { className: 'hint' }, 'آخرین ضربان برنامه: ' + (mon.heartbeat ? new Date(mon.heartbeat).toLocaleString('fa-IR') : '—')),
        table(['از', 'تا', 'دقیقه از ساعت بازار از دست رفت'], mon.gaps.map(g => [new Date(g.from).toLocaleString('fa-IR'), new Date(g.to).toLocaleString('fa-IR'), fmt(g.missed)]), 'قطعی ثبت نشده.'),
        table(['زمان دریافت', 'نتیجه'], (mon.cycles ?? []).slice(0, 8).map(x => [new Date(x.at ?? x.t ?? 0).toLocaleTimeString('fa-IR'), x.ok === false ? 'خطا' : 'موفق']), 'هنوز دریافتی ثبت نشده.')) : el('p', {}, 'در دسترس نیست.')),
    card('قاعده‌های سلامت روند', field('پلهٔ اول سیو سود (٪ از موجودی)', sc1), field('پلهٔ دوم سیو سود (٪ از موجودی)', sc2), field('افت ارزش معاملات سهم: زیر چند درصد میانگین ۲۰ روزه سیگنال است', tvr), el('p', { className: 'hint' }, 'پلهٔ اول با دو سیگنال از سه سیگنال و پلهٔ دوم با سه سیگنال یا رسیدن به حد ضرر فعال می‌شود.'), btn('ذخیره', () => save())),
    card('تعطیلات رسمی', field('تاریخ‌های تعطیل (شمسی یا میلادی)', hol), el('p', { className: 'hint' }, 'در این روزها پایش و هشدار قیمت اجرا نمی‌شود و قطعی‌ها حساب نمی‌شوند.'), btn('ذخیره', () => save())),
    card('اعلان اندروید', el('p', {}, c.canNotify ? 'اعلان‌ها فعال است: حد ضرر، نزدیک حد ضرر، سیگنال فروش و رسیدن به هدف روی خود گوشی اعلان می‌شود، حتی وقتی صفحه برنامه بسته است.' : 'این قابلیت فقط در نسخه اندروید (برنامه APK یا Termux) کار می‌کند. روی این دستگاه فعلاً در دسترس نیست.'),
      el('label', {}, 'اعلان هشدارهای پرتفوی ', ntf), el('label', {}, 'اعلان نامزدهای خرید دیده‌بان ', ntb),
      el('div', { className: 'row' }, btn('ذخیره', () => save()), btn('اعلان آزمایشی', async () => { try { const r = await api('notify/test', { method: 'POST' }); msg(r.canNotify ? 'اعلان فرستاده شد' : 'اعلان روی این دستگاه پشتیبانی نمی‌شود'); } catch (e) { msg(e.message); } }))),
    card('پشتیبان‌گیری', el('p', {}, 'هر روز یک نسخه فشرده در پوشه backups کنار برنامه ساخته می‌شود (۳۰ نسخه آخر).'), el('label', {}, 'پشتیبان خودکار روزانه ', auto),
      field('کپی اضافه در این پوشه (هر پوشه همگام‌شده ابری یا فلش)', dir), field('ضریب کارمزد پیش‌فرض (درصد)', fee), el('details', {}, el('summary', {}, 'ارسال به بله (اختیاری، آزمایش‌نشده)'), field('توکن', tok), field('شناسه چت', chat), c.hasBale ? btn('حذف', () => save({ clearBale: true })) : ''),
      el('div', { className: 'row' }, btn('ذخیره تنظیمات', () => save()), btn('پشتیبان‌گیری اکنون', async () => { try { const r = await api('backup', { method: 'POST' }); msg('ساخته شد: ' + r.name + (r.notes.length ? ' — ' + r.notes.join('، ') : '')); route(); } catch (e) { msg(e.message); } })),
      table(['فایل', 'اندازه', ''], bk.map(b => [b.name, fmt(Math.round(b.size / 1024)) + ' KB', el('a', { href: '/api/backup/file?name=' + encodeURIComponent(b.name), textContent: 'دانلود' })]), 'هنوز پشتیبانی نیست.'),
      field('بازیابی از فایل پشتیبان', file)));
}

const FIELDS = { trades: [['symbol', 'نماد'], ['date', 'تاریخ'], ['side', 'نوع (خرید/فروش)'], ['qty', 'تعداد'], ['price', 'قیمت'], ['fee', 'کارمزد'], ['amount', 'ارزش (اگر قیمت نیست)']], holdings: [['symbol', 'نماد'], ['qty', 'تعداد'], ['price', 'قیمت میانگین خرید'], ['amount', 'ارزش (اگر قیمت نیست)']] };
function importCard(kind, title, hint) {
  const box = el('div'), file = el('input', { type: 'file', accept: '.xlsx,.csv,.txt' });
  file.onchange = async () => {
    const f = file.files[0]; if (!f) return; box.replaceChildren(el('p', {}, 'در حال خواندن فایل…'));
    try { const up = await api(`import/upload?kind=${kind}&name=${encodeURIComponent(f.name)}`, { raw: await f.arrayBuffer() }); mapping(up); } catch (e) { box.replaceChildren(el('div', { className: 'alert bad' }, e.message)); }
  };
  function mapping(up) {
    let cur = up.sheets[up.chosen]; const sheetSel = el('select', {}, up.sheets.map(x => el('option', { value: x.i, textContent: `${x.name} (${fmt(x.rows)} ردیف)`, selected: x.i === up.chosen })));
    const selects = {}, out = el('div'); let draw = () => {
      for (const [k] of FIELDS[kind]) { selects[k] = el('select', {}, el('option', { value: '', textContent: '— ندارد —' }), ...cur.columns.map((c, i) => el('option', { value: i, textContent: `ستون ${i + 1}: ${c || '(بدون عنوان)'}`, selected: cur.map[k] === i }))); }
      out.replaceChildren(el('p', { className: 'hint' }, cur.ok ? 'ستون‌ها خودکار تشخیص داده شد؛ اگر اشتباه است اصلاح کنید.' : 'ستون‌ها را نتوانستم با اطمینان تشخیص دهم؛ لطفاً خودتان انتخاب کنید.'),
        el('div', { className: 'row' }, FIELDS[kind].map(([k, l]) => field(l, selects[k]))), table(cur.columns.map((c, i) => c || 'ستون ' + (i + 1)), cur.preview, 'ردیفی نیست'), el('div', { className: 'row' }, btn('پیش‌نمایش', () => go2(false))));
    };
    const body = () => ({ token: up.token, sheet: cur.i, header: cur.header, map: Object.fromEntries(Object.entries(selects).map(([k, e]) => [k, e.value])) });
    const go2 = async commit => { try { const r = await api('import/' + (commit ? 'commit' : 'preview'), { body: body() }); commit ? done(r) : review(r); } catch (e) { msg(e.message); } };
    const review = r => {
      const w = [], items = [];
      if (r.kind === 'summary') { items.push(el('p', {}, `${fmt(r.count)} نماد خوانده شد: ${fmt(r.open)} دارایی فعلی و ${fmt(r.closed)} نماد با فروش. جمع سود و زیان تحقق‌یافته: ${tmn(r.realized, true)} تومان.`),
        r.sample.length ? table(['نماد', 'تعداد', 'میانگین خرید (ریال)', 'آخرین قیمت', 'سود و زیان ٪'], r.sample.map(x => [x.symbol, fmt(x.qty), fmt(Math.round(x.avg)), fmt(x.last), signed(x.pct)])) : ''); }
      else if (r.kind === 'trades') { items.push(el('p', {}, `${fmt(r.count)} معامله خوانده شد (${r.from} تا ${r.to}): ${fmt(r.fresh)} جدید و ${fmt(r.dup)} تکراری (قبلاً ثبت شده).`));
        if (r.feeStats?.buy != null) items.push(el('p', { className: 'hint' }, `کارمزد واقعی خوانده‌شده از حساب: خرید ${fmt(r.feeStats.buy)}٪ و فروش ${fmt(r.feeStats.sell)}٪ (فروش شامل مالیات است). رفت‌وبرگشت حدود ${fmt((r.feeStats.buy ?? 0) + (r.feeStats.sell ?? 0))}٪.`));
        if (r.otherCount) w.push(`${fmt(r.otherCount)} ردیف غیرمعامله (مثل واریز، برداشت یا سود نقدی) نادیده گرفته شد.`);
        if (r.feeEst) w.push(`${fmt(r.feeEst)} معامله کارمزد نداشت و با ضریب پیش‌فرض تنظیمات تخمین زده می‌شود.`);
        items.push(table(['تاریخ', 'نماد', 'نوع', 'تعداد', 'قیمت'], r.sample.map(t => [t.date, t.symbol, t.side === 'buy' ? 'خرید' : 'فروش', fmt(t.qty), fmt(t.price)]))); }
      else { items.push(el('p', {}, `${fmt(r.count)} سهم در پرتفوی فایل است؛ ${fmt(r.toAdd)} مورد در سابقه معامله‌ها کم یا ناقص است و به‌عنوان «مانده اولیه» اضافه می‌شود.`));
        if (r.extra) w.push(`${fmt(r.extra)} سهم در سابقه شما بیشتر از فایل است؛ احتمالاً فروش‌های ثبت‌نشده دارید و تغییری داده نمی‌شود.`);
        items.push(table(['نماد', 'تعداد فایل', 'تعداد در سابقه', 'اختلاف'], r.plan.map(x => [x.symbol, fmt(x.qty), fmt(x.have), fmt(x.diff)]))); }
      if (r.unresolved.length) w.push('این نمادها در بازار فعلی پیدا نشدند (تغییر نام یا حذف؟) و بدون قیمت زنده ثبت می‌شوند: ' + r.unresolved.slice(0, 15).join('، '));
      if (r.skipped.length) w.push(`${fmt(r.skippedCount ?? r.skipped.length)} ردیف رد شد؛ مثلاً ردیف ${r.skipped[0].row}: ${r.skipped[0].why}`);
      out.append(el('hr'), ...items, ...w.map(x => el('div', { className: 'alert warn' }, x)), el('div', { className: 'row' }, btn('ثبت نهایی', () => go2(true))));
    };
    const done = r => box.replaceChildren(...(r.warn ?? []).map(x => el('div', { className: 'alert warn' }, x)), el('div', { className: 'alert good' }, el('b', {}, 'ثبت شد'), (r.added ? `${fmt(r.added)} مورد اضافه شد.` : 'موردی اضافه نشد (همه تکراری بودند).') + (r.openings ? ` برای ${fmt(r.openings)} فروش که خرید قبلی‌اش در فایل نبود، «مانده اولیه» ثبت شد و در آمار نمی‌آید.` : '')), btn('تحلیل رفتار', () => go('behavior')), btn('پرتفوی', () => go('portfolio')));
    const origDraw = draw; draw = () => { if (cur.summary || cur.ledger) { out.replaceChildren(el('p', { className: 'hint' }, cur.ledger ? 'قالب «گردش حساب» تشخیص داده شد؛ تک‌تک خرید و فروش‌ها و کارمزد واقعی از متن و مبلغ هر ردیف خوانده می‌شود.' : 'قالب «خروجی پرتفوی» تشخیص داده شد؛ خلاصه هر نماد (بدون نیاز به انتخاب ستون) خوانده می‌شود.')); go2(false); } else origDraw(); };
    sheetSel.onchange = () => { cur = up.sheets[+sheetSel.value]; draw(); }; draw();
    box.replaceChildren(up.sheets.length > 1 ? field('برگه', sheetSel) : '', out);
  }
  return card(title, el('p', { className: 'hint' }, hint), file, box);
}
async function importPage() {
  const st = await api('status'); $t.textContent = 'بارگذاری اکسل'; $s.textContent = st.import ? `آخرین بارگذاری: ${ago(st.import.at)}` : 'هنوز چیزی بارگذاری نشده';
  view.replaceChildren(el('div', { className: 'alert' }, el('b', {}, 'روش کار'), 'فایل اکسل (xlsx) یا csv را انتخاب کنید. ستون‌ها خودکار تشخیص داده می‌شوند و قبل از ثبت، پیش‌نمایش می‌بینید. بارگذاری هفتگی امن است: معامله‌های تکراری دوباره ثبت نمی‌شوند. فایل فقط روی همین رایانه پردازش می‌شود. فرمت قدیمی xls را در اکسل به xlsx تبدیل کنید.'),
    importCard('trades', 'تاریخچه خرید و فروش', 'ستون‌های لازم: نماد، تاریخ (شمسی یا میلادی)، نوع (خرید/فروش)، تعداد و قیمت. کارمزد اختیاری است.'),
    importCard('holdings', 'پرتفوی فعلی', 'ستون‌های لازم: نماد، تعداد و قیمت میانگین. اگر سهمی در سابقه معامله‌ها نباشد، به‌عنوان مانده اولیه اضافه می‌شود. هر بارگذاری یک عکس از پرتفوی هم ذخیره می‌کند.'));
}
function sumSection(r) {
  const st = r.stats, o = r.ostats, rows = a => a.map(x => [x.symbol, x.cat, signed(x.ret), tmn(x.pnl, true)]);
  return el('div', {}, el('h2', { textContent: 'بر پایه گزارش خلاصه نمادها' }), el('p', { className: 'hint' }, 'برد و باخت اینجا در سطح هر نماد است (همه معامله‌های یک نماد روی هم). تاریخ تک‌تک معامله‌ها در این فایل نبود.'),
    el('div', { className: 'tiles' }, tile('نماد فروخته‌شده', fmt(st.symbols)), tile('درصد نمادهای سودده', pct(st.winRate)), tile('سود و زیان تحقق‌یافته (تومان)', tmn(st.pnl, true)), tile('ارزش فعلی دارایی (تومان)', tmn(o.value)), tile('سود و زیان باز ٪', o.cost ? fmt(o.pnl / o.cost * 100) + '٪' : '—')),
    card('یافته‌ها', ...r.findings.map(x => el('div', { className: 'alert ' + lvl[x.level] }, el('b', {}, x.title), x.text))), r.tips.length ? card('پیشنهادهای عملی', list(r.tips)) : '',
    el('div', { className: 'grid2' }, card('به تفکیک نوع دارایی', table(['نوع', 'تعداد', 'درصد برد', 'بازده ٪', 'سود و زیان (تومان)'], r.byCat.map(c => [c.cat, fmt(c.n), pct(c.winRate), signed(c.ret), tmn(c.pnl, true)]))),
      card('بهترین نمادها', table(['نماد', 'نوع', 'بازده ٪', 'سود (تومان)'], rows(r.best))), card('بدترین نمادها', table(['نماد', 'نوع', 'بازده ٪', 'زیان (تومان)'], rows(r.worst)))),
    card('دارایی‌های فعلی', table(['نماد', 'نوع', 'تعداد', 'قیمت', 'ارزش (تومان)', 'سود و زیان ٪'], r.open.map(x => [x.symbol, x.cat, fmt(x.qty), fmt(x.price), tmn(x.value), signed(x.pct)]))));
}
const lvl = { good: 'good', warn: 'warn', bad: 'bad', info: '' };
async function behavior() {
  const r = await api('behavior'), st = r.stats; $t.textContent = 'تحلیل رفتار معاملاتی'; $s.textContent = r.style ? 'سبک شما بر پایه داده: ' + r.style : '';
  const sum = r.summary && r.summary.stats.symbols ? sumSection(r.summary) : null;
  if (!st.trips && sum) { view.replaceChildren(sum); return; }
  if (!st.trips) { view.replaceChildren(el('div', { className: 'empty' }, 'هنوز معامله کامل‌شده‌ای ثبت نشده. معامله‌ها را در «پرتفوی» ثبت کنید یا از «بارگذاری اکسل» وارد کنید.'), btn('بارگذاری اکسل', () => go('import'))); return; }
  view.replaceChildren(el('div', { className: 'alert' }, el('b', {}, 'درباره این تحلیل'), 'این یک تحلیل آماری از رفتار معاملاتی شماست (نه تشخیص شخصیت یا روان). با تعداد کم معامله ممکن است گمراه‌کننده باشد و توصیه مالی نیست.'),
    el('div', { className: 'tiles' }, tile('معامله کامل‌شده', fmt(st.trips)), tile('درصد برد', pct(st.winRate)), tile('میانگین سود / ضرر', `${fmt(st.avgWin)}٪ / ${fmt(st.avgLoss)}٪`), tile('سود و زیان خالص (تومان)', signed(Math.round(st.pnl / 10))), tile('میانه نگهداری', st.holdAll == null ? '—' : fmt(st.holdAll) + ' روز')),
    card('یافته‌ها', ...r.findings.map(x => el('div', { className: 'alert ' + lvl[x.level] }, el('b', {}, x.title), x.text))),
    r.tips.length ? card('پیشنهادهای عملی', list(r.tips)) : '',
    card('آمار تکمیلی', table(['شاخص', 'مقدار'], [['نسبت سود به ضرر', fmt(st.payoff)], ['ضریب سود (profit factor)', fmt(st.profitFactor)], ['میانگین بازده هر معامله', pct(st.expectancy)], ['میانه نگهداری سودها / ضررها', `${st.holdWin ?? '—'} / ${st.holdLoss ?? '—'} روز`], ['بهترین / بدترین معامله', `${pct(st.best)} / ${pct(st.worst)}`], ['معامله در هفته', fmt(st.perWeek)], ['مجموع کارمزد (تومان)', fmt(Math.round(st.fees / 10))], ['بازه داده', `${st.from} تا ${st.to}`]])),
    card('آخرین معامله‌های کامل‌شده', table(['نماد', 'خرید', 'فروش', 'روز', 'بازده خالص ٪'], r.trips.map(t => [t.symbol, t.buy, t.sell, fmt(t.days), signed(t.ret)]))), sum ?? '');
}

// ---- صنایع: جریان پول گروه‌ها
const barsSvg = (vals, w = 76, h = 26) => {
  const v = document.createElementNS(NS, 'svg'); v.setAttribute('viewBox', `0 0 ${w} ${h}`); v.setAttribute('class', 'mini');
  const mx = Math.max(1, ...vals.map(Math.abs)), bw = w / Math.max(vals.length, 1);
  vals.forEach((x, i) => { const r = document.createElementNS(NS, 'rect'), hh = Math.max(1.5, Math.abs(x) / mx * (h / 2 - 1)); r.setAttribute('x', i * bw + 1); r.setAttribute('width', Math.max(2, bw - 2)); r.setAttribute('height', hh); r.setAttribute('y', x >= 0 ? h / 2 - hh : h / 2); r.setAttribute('fill', x >= 0 ? 'var(--up)' : 'var(--dn)'); v.append(r); });
  return v;
};
const flowPill = f => f.state === 'out' ? pill(`خروج پول ${fmt(f.streak)} روز`, 'bad') : f.state === 'in' ? pill(`ورود پول ${fmt(f.streak)} روز`, 'good') : f.state === 'mixed' ? pill('جریان یک‌دست نیست') : pill('تاریخچه کم');
const COLS = { money: ['پول حقیقی امروز', r => r.money, v => money(v, true)], money5: ['پول ۵ روز', r => r.money5, v => money(v, true)], moneyPct: ['پول به ارزش ٪', r => r.moneyPct, v => signed(v)],
  change: ['بازده امروز ٪', r => r.change, v => signed(v)], value: ['ارزش معاملات', r => r.value, v => money(v)], valueRatio: ['ارزش به میانگین', r => r.valueRatio, v => fmt(v) + '×'] };
async function sectors() {
  const d = await api('sectors'), q = new URLSearchParams(location.hash.split('?')[1] ?? ''), col = COLS[q.get('c')] ? q.get('c') : 'money', asc = q.get('o') === 'asc';
  $t.textContent = 'صنایع'; $s.textContent = d.histDays ? `${fmt(d.histDays)} روز کامل تاریخچه` : 'تاریخچه هنوز جمع نشده';
  const [, get, show] = COLS[col], rows = [...d.rows].sort((a, b) => { const x = get(a), y = get(b); if (x == null || y == null) return (x == null) - (y == null); return asc ? x - y : y - x; });
  const go2 = (c, o) => go('sectors', `c=${c}&o=${o}`), mxAbs = Math.max(1e-9, ...rows.map(r => Math.abs(get(r) ?? 0)));
  const list = rows.map(r => {
    const det = el('div', { className: 'secdet' }, 'در حال بارگیری…'); let loaded = false;
    const box = el('details', { className: 'secrow', ontoggle: async () => { if (!box.open || loaded) return; loaded = true; try { const x = await api('sector?name=' + encodeURIComponent(r.sector));
      det.replaceChildren(el('p', { className: 'hint' }, x.flow.note), table(['نماد', 'قیمت', 'تغییر ٪', 'ارزش', 'پول حقیقی', 'قدرت خریدار'], x.symbols.map(y => [symLink(y), fmt(y.price), signed(y.change), money(y.value), y.money == null ? '—' : money(y.money, true), y.power == null ? '—' : fmt(y.power)]), 'نمادی نیست.')); } catch (e) { det.textContent = e.message; } } },
      el('summary', {}, el('span', { className: 'secname' }, r.sector, el('small', {}, ` ${fmt(r.n)} نماد`)), el('span', { className: 'secval' }, divBar(get(r), mxAbs, get(r) == null ? '—' : (show(get(r)).textContent ?? String(show(get(r)))))), el('span', { className: 'secflow' }, flowPill(r.flow)), r.series.length ? barsSvg(r.series) : ''), det);
    return box;
  });
  view.replaceChildren(el('div', { className: 'chips' }, Object.entries(COLS).map(([k, v]) => el('button', { type: 'button', className: k === col ? 'on' : '', textContent: v[0], onclick: () => go2(k, asc ? 'asc' : 'desc') })), el('button', { type: 'button', textContent: asc ? 'کمترین‌ها اول ↑' : 'بیشترین‌ها اول ↓', onclick: () => go2(col, asc ? 'desc' : 'asc') })),
    card('گروه‌ها بر اساس: ' + COLS[col][0], el('p', { className: 'hint' }, 'ستون‌نمای کوچک: خالص پول حقیقی ۸ روز کامل اخیر (سبز ورود، قرمز خروج). «خروج پول» یعنی خالص پول حقیقی گروه در دو روز کامل پیاپی منفی بوده است. با لمس هر گروه، نمادهایش باز می‌شود.'),
      rows.some(r => r.partial) ? el('p', { className: 'hint' }, 'بازار باز است؛ «ارزش به میانگین» تا پایان روز کمتر از مقدار نهایی دیده می‌شود.') : '', rows.length ? el('div', { className: 'seclist' }, list) : el('div', { className: 'empty' }, 'هنوز داده بازار دریافت نشده است.')));
}
// ---- سلامت روند در صفحه پرتفوی
const STATE_CLS = { strong: 'good', watch: '', weak: 'warn', broken: 'bad', unknown: '' };
// ===== غربالگر =====
let scr = { conds: [], flag: '', sector: '', sort: 'value', asc: false };
const sel = (opts, val, on, id) => { const e = el('select', { id }, opts.map(([k, v]) => el('option', { value: k, textContent: v, selected: String(k) === String(val) }))); e.onchange = () => on(e.value); return e; };
const scrRow = r => el('button', { type: 'button', className: 'srow big', onclick: () => go('symbol', 'ins=' + r.id + '&symbol=' + encodeURIComponent(r.symbol)) },
  el('span', { className: 'sn' }, el('b', { textContent: r.symbol }), el('small', { textContent: `${r.name} · ${r.sector}` })), chgPill(r.change),
  el('span', { className: 'sm' }, el('small', {}, 'قیمت ', fmt(r.price)), el('small', {}, 'ارزش ', money(r.value), ' م.ت'), r.money != null ? el('small', { className: 'dvs' }, 'پول حقیقی ', divBar(r.money, 5e10, (r.money > 0 ? '+' : r.money < 0 ? '−' : '') + fmt(Math.abs(r.money) / 1e10))) : '', r.power != null ? el('small', {}, 'قدرت ', fmt(r.power)) : ''));
async function screener() {
  const meta = await api('screener'), qs = new URLSearchParams(location.hash.split('?')[1] ?? ''), pid = qs.get('p'), sid = qs.get('s');
  $t.textContent = 'غربالگر'; $s.textContent = `${fmt(meta.total)} نماد — روز ${meta.day ?? '—'}`;
  const preset = meta.presets.find(x => x.id === pid), saved = meta.saved.find(x => x.id === sid), src = preset ?? saved;
  if (qs.get('sec')) scr = { conds: [], flag: '', sector: qs.get('sec'), sort: 'value', asc: false };
  if (src) scr = { conds: src.conds.map(c => ({ ...c })), flag: src.flag ?? '', sector: src.sector ?? '', sort: src.sort ?? 'value', asc: !!src.asc };
  const results = el('div', { className: 'srows' }), count = el('small', { className: 'hint' });
  const spec = () => ({ conds: scr.conds.filter(c => c.v !== '' && Number.isFinite(Number(c.v))), flag: scr.flag || null, sector: scr.sector || null, sort: scr.sort, asc: scr.asc });
  const run = async () => { try { const r = await api('screener/run', { body: spec() }); count.textContent = `${fmt(r.total)} نماد پیدا شد${r.total > r.rows.length ? ' (۱۰۰ مورد اول)' : ''}`; results.replaceChildren(...(r.rows.length ? r.rows.map(scrRow) : [el('div', { className: 'empty' }, 'نمادی با این شرط‌ها نیست. شرط‌ها را سبک‌تر کنید.')])); } catch (e) { msg(e.message); } };
  const fieldOpts = Object.entries(meta.fields).map(([k, v]) => [k, v.label + (v.unit ? ` (${v.unit})` : '')]);
  const condBox = el('div', { className: 'conds' });
  const drawConds = () => { condBox.replaceChildren(...scr.conds.map((c, i) => el('div', { className: 'cond' }, sel(fieldOpts, c.f, v => { c.f = v; }), sel([['>=', 'حداقل'], ['<=', 'حداکثر']], c.op, v => { c.op = v; }),
    el('input', { type: 'number', step: 'any', inputMode: 'decimal', value: c.v, oninput: e => { c.v = e.target.value; } }), el('button', { type: 'button', className: 'x', textContent: '×', title: 'حذف شرط', onclick: () => { scr.conds.splice(i, 1); drawConds(); } })))); };
  drawConds();
  const name = el('input', { placeholder: 'نام این غربال', maxLength: 40 });
  const builder = el('details', { open: !!(saved || (!preset && scr.conds.length) || qs.get('sec')) }, el('summary', {}, 'ساخت یا ویرایش غربال دلخواه'), condBox,
    el('div', { className: 'row' }, btn('+ شرط', () => { if (scr.conds.length < 8) { scr.conds.push({ f: 'change', op: '>=', v: '' }); drawConds(); } }),
      sel([['', 'همهٔ صنعت‌ها'], ...meta.sectors.map(x => [x, x])], scr.sector, v => { scr.sector = v; }), sel([['', 'صف: مهم نیست'], ...Object.entries(meta.flags)], scr.flag, v => { scr.flag = v; }),
      sel(Object.entries(meta.fields).map(([k, v]) => [k, 'مرتب‌سازی: ' + v.label]), scr.sort, v => { scr.sort = v; })),
    el('div', { className: 'row' }, btn('اجرا', run), name, btn('ذخیره', async () => { try { await api('screener/save', { body: { name: name.value, ...spec() } }); msg('ذخیره شد'); route(); } catch (e) { msg(e.message); } })));
  view.replaceChildren(
    card('غربال‌های آماده', el('div', { className: 'pgrid' }, meta.presets.map(x => el('button', { type: 'button', className: 'pcard' + (x.id === pid ? ' on' : ''), onclick: () => go('screener', 'p=' + x.id) }, el('b', { textContent: x.title }), el('small', { textContent: x.desc })))),
      meta.saved.length ? el('div', { className: 'chips', style: 'margin-top:10px' }, meta.saved.map(x => el('span', { className: 'savedchip' }, el('button', { type: 'button', className: x.id === sid ? 'on' : '', textContent: x.name, onclick: () => go('screener', 's=' + x.id) }), el('button', { type: 'button', className: 'x', textContent: '×', title: 'حذف', onclick: async () => { await api('screener/save?id=' + x.id, { method: 'DELETE' }); route(); } })))) : ''),
    card('شرط‌ها', builder), card('نتیجه', count, results));
  await run();
}

async function trendCards() {
  const t = await api('trend'), out = [];
  const items = t.positions.filter(p => p.trend);
  out.push(card('سلامت روند پوزیشن‌ها', el('p', { className: 'hint' }, 'سه سیگنال: خروج پول از گروه، افت ارزش معاملات سهم، و ضعف قیمت. با دو سیگنال، پلهٔ اول سیو سود پیشنهاد می‌شود؛ با سه سیگنال یا حد ضرر، پلهٔ دوم. تصمیم همیشه با خودت است و درصدها در تنظیمات قابل تغییرند.'),
    items.length ? el('div', {}, items.map(p => el('div', { className: 'tr' }, el('div', { className: 'trh' }, p.trend.avail ? gauge(Math.round((p.trend.avail - p.trend.active) / p.trend.avail * 50) / 10, 5, 'سلامت') : '', el('div', { className: 'trt' }, symLink(p.symbol, p.ins ?? p.key), pill(p.trend.label, STATE_CLS[p.trend.state]), p.trend.avail ? el('small', {}, `${fmt(p.trend.active)} از ${fmt(p.trend.avail)} سیگنال`) : '')),
      p.trend.signals.length ? el('ul', { className: 'l sg' }, p.trend.signals.map(g => el('li', { className: g.on === true ? 'on' : '' }, (g.on === true ? '⚠ ' : g.on === false ? '✓ ' : '؟ ') + g.title + ' — ' + g.text))) : '',
      p.trend.suggest ? el('div', { className: 'alert ' + (p.trend.suggest.step ? 'warn' : '') }, p.trend.suggest.text, p.trend.suggest.fee ? el('small', {}, ` کارمزد تقریبی این فروش: ${fmt(Math.round(p.trend.suggest.fee / 10))} تومان.`) : '') : ''))) : el('div', { className: 'empty' }, 'موجودی باز ندارید.')));
  if (t.candidates.length) out.push(card('مقایسهٔ عوض‌کردن', el('p', { className: 'hint' }, `سهم‌های تازه‌شروعی که از میانگین ۲۰ روزه بالا آمده‌اند، هنوز خیلی نرفته‌اند و پول گروهشان خارج نمی‌شود. هزینهٔ فروش و خرید دوباره حدود ${fmt(t.feePct * 2)}٪ است؛ کاندیدا باید بیش از این رشد کند تا عوض‌کردن بیارزد.`),
    table(['نماد', 'گروه', 'روز از شروع', 'رشد از کف ٪', 'امتیاز', 'پول گروه'], t.candidates.map(c => [symLink(c), c.sector, fmt(c.since), fmt(c.gain), fmt(c.score) + ' از ۵', c.flow === 'in' ? pill('ورودی', 'good') : pill('نامشخص')]), '')));
  const S = t.outcomes.sum, row = (st, name) => [name, ...[5, 10, 20].map(h => { const x = S[st + h]; return x.n ? `${signedText(x.avg)}٪ (${fmt(x.n)} مورد، ${fmt(Math.round(x.down))}٪ منفی)` : '—'; })];
  out.push(card('سنجش سیگنال‌های ضعف روند', el('p', { className: 'hint' }, 'بعد از هر هشدار ضعف روند، قیمت ۵ و ۱۰ و ۲۰ جلسه بعد با قیمت هشدار مقایسه می‌شود. میانگین منفی یعنی هشدار به‌موقع بوده. تا ده‌ها مورد جمع نشده، نتیجه را قطعی نگیرید.'),
    table(['نوع', '۵ جلسه بعد', '۱۰ جلسه بعد', '۲۰ جلسه بعد'], [row('weak', 'ضعف روند (پلهٔ اول)'), row('broken', 'روند شکسته (پلهٔ دوم)')], ''),
    t.outcomes.events.length ? table(['روز', 'نماد', 'وضعیت', '۵ جلسه', '۱۰ جلسه', '۲۰ جلسه'], t.outcomes.events.slice(0, 15).map(e => [e.day, e.symbol, e.state === 'weak' ? 'ضعف' : 'شکسته', ...[5, 10, 20].map(h => e.ret[h] == null ? '—' : signed(e.ret[h]))]), '') : el('div', { className: 'empty' }, 'هنوز سیگنالی ثبت نشده است.')));
  return out;
}

const routes = { funds, screener, sectors, import: importPage, behavior, rates, news, home, market, symbol, compare, portfolio, perf, settings };
// ---- ظاهر موبایل: نوار بالا، تب‌های پایین و برگه «بیشتر»
const NS = 'http://www.w3.org/2000/svg';
const ICON = { home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', market: 'M4 20V10M10 20V4M16 20v-8M22 20H2', screener: 'M3 5h18l-7 8v6l-4 2v-8z', symbol: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5', portfolio: 'M3 7h18v13H3zM8 7V4h8v3', more: 'M5 12h.01M12 12h.01M19 12h.01' };
const icon = k => { const v = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); v.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', ICON[k]); v.append(p); return v; };
const TABS = ['home', 'market', 'screener', 'symbol', 'portfolio'], LABEL = Object.fromEntries(PAGES);
const $tabs = document.querySelector('#tabs'), $sheet = document.querySelector('#sheet'), $sb = document.querySelector('#sheetbody'), $back = document.querySelector('#back'), $rf = document.querySelector('#rf');
const closeSheet = () => { $sheet.hidden = true; };
function openSheet() { $sb.replaceChildren(el('h3', {}, 'بیشتر'), ...PAGES.filter(([k]) => !TABS.includes(k)).map(([k, v]) => el('button', { type: 'button', textContent: v, onclick: () => { closeSheet(); go(k); } }))); $sheet.hidden = false; }
document.querySelector('#sheetbg').onclick = closeSheet; addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
$back.onclick = () => history.length > 1 ? history.back() : go('home');
$rf.onclick = async () => { $rf.disabled = true; $rf.classList.add('spin'); try { msg('در حال دریافت…'); await api('refresh', { method: 'POST' }); msg('انجام شد'); await route(); } catch (e) { msg(e.message); } finally { $rf.disabled = false; $rf.classList.remove('spin'); } };
const offEl = document.querySelector('#off');
function staleBanner(stale) { offEl.textContent = stale ? 'برنامه خاموش · داده قدیمی' : 'آفلاین'; offEl.hidden = !stale && navigator.onLine; }
const online = () => { offEl.hidden = navigator.onLine; }; addEventListener('online', online); addEventListener('offline', online); online();
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('/sw.js').catch(() => {});
async function route() {
  const page = (location.hash.match(/^#\/(\w+)/) ?? [])[1] ?? 'home';
  nav.replaceChildren(...PAGES.map(([k, v]) => el('button', { type: 'button', className: k === page ? 'on' : '', textContent: v, onclick: () => go(k) })));
  $tabs.replaceChildren(...TABS.map(k => el('button', { type: 'button', className: k === page ? 'on' : '', onclick: () => go(k) }, icon(k), el('span', { textContent: LABEL[k] }))), el('button', { type: 'button', className: TABS.includes(page) ? '' : 'on', onclick: openSheet }, icon('more'), el('span', { textContent: TABS.includes(page) ? 'بیشتر' : LABEL[page] ?? 'بیشتر' })));
  document.querySelector('#bt').textContent = LABEL[page] ?? 'بورس‌یار'; $back.hidden = page === 'home';
  try { await (routes[page] ?? home)(); } catch (e) { msg(''); view.replaceChildren(el('div', { className: 'alert bad' }, el('b', {}, 'خطا'), e.message)); }
}
addEventListener('hashchange', () => { closeSheet(); scrollTo(0, 0); route(); }); route();
setInterval(() => { ticker(); if (!document.hidden && ['', '#/home', '#/rates'].includes(location.hash)) route(); }, 60e3); ticker();
