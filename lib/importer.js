import crypto from 'node:crypto';
import { normText } from './core.js';
import { flat } from './rss.js';

const DIG = { '۰': 0, '۱': 1, '۲': 2, '۳': 3, '۴': 4, '۵': 5, '۶': 6, '۷': 7, '۸': 8, '۹': 9, '٠': 0, '١': 1, '٢': 2, '٣': 3, '٤': 4, '٥': 5, '٦': 6, '٧': 7, '٨': 8, '٩': 9 };
const latin = s => String(s).replace(/[۰-۹٠-٩]/g, d => DIG[d]).replace(/[٬،,\s]/g, '').replace(/٫/g, '.');
export function num(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = latin(v ?? ''); if (!s) return null; const neg = /^\(.*\)$/.test(s) || s.startsWith('-'); s = s.replace(/[()\-]/g, '');
  return /^\d+(\.\d+)?$/.test(s) ? (neg ? -1 : 1) * Number(s) : null;
}
export function j2g(jy, jm, jd) {
  jy += 1595; let days = -355668 + 365 * jy + Math.floor(jy / 33) * 8 + Math.floor(((jy % 33) + 3) / 4) + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097); days %= 146097;
  if (days > 36524) { gy += 100 * Math.floor(--days / 36524); days %= 36524; if (days >= 365) days++; }
  gy += 4 * Math.floor(days / 1461); days %= 1461; if (days > 365) { gy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
  let gd = days + 1; const sal = [0, 31, (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; let gm = 0;
  for (; gm < 13 && gd > sal[gm]; gm++) gd -= sal[gm];
  return [gy, gm, gd];
}
const p2 = n => String(n).padStart(2, '0'), valid = (y, m, d) => y > 1990 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31;
// تاریخ شمسی یا میلادی، متن یا شماره سریال اکسل یا yyyymmdd
export function parseDate(v) {
  if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5).toISOString().slice(0, 10);
  const s = latin(String(v ?? '').trim().replace(/[tT\s].*$/, '')); let m = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/) ?? s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (!m) return null; let [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (y < 1700) { if (mo < 1 || mo > 12 || d < 1 || d > 31) return null; [y, mo, d] = j2g(y, mo, d); }
  return valid(y, mo, d) ? `${y}-${p2(mo)}-${p2(d)}` : null;
}
const KEYS = {
  symbol: ['نماد', 'نامنماد', 'سهم', 'نامسهم', 'symbol', 'ticker', 'اوراق', 'نامورقه'], date: ['تاریخ', 'date', 'روزمعامله', 'تاریخمعامله'],
  side: ['نوع', 'نوعمعامله', 'خریدوفروش', 'عملیات', 'side', 'type', 'معامله', 'وضعیت'], qty: ['تعداد', 'حجم', 'تعدادسهم', 'quantity', 'qty', 'volume', 'مانده', 'موجودی', 'تعدادموجود'],
  price: ['قیمت', 'نرخ', 'قیمتواحد', 'price', 'میانگینقیمت', 'قیمتمیانگین', 'بهایتمامشدهواحد', 'قیمتخرید', 'میانگینخرید'], fee: ['کارمزد', 'fee', 'commission', 'مجموعکارمزد'],
  amount: ['ارزش', 'مبلغ', 'ارزشمعامله', 'ارزشناخالص', 'ارزشخالص', 'amount', 'value', 'بهایتمامشده'],
};
const norm = s => flat(normText(String(s ?? ''))).toLowerCase();
export function detect(rows) {
  let best = { score: 0, row: 0, map: {} };
  for (let r = 0; r < Math.min(rows.length, 20); r++) {
    const map = {}, used = new Set(); let score = 0;
    for (const [f, keys] of Object.entries(KEYS)) { // تطبیق دقیق اول، سپس شامل بودن
      let c = rows[r].findIndex((x, i) => !used.has(i) && keys.includes(norm(x)));
      if (c < 0) c = rows[r].findIndex((x, i) => !used.has(i) && norm(x).length >= 3 && keys.some(k => k.length >= 3 && norm(x).includes(k)));
      if (c >= 0) { map[f] = c; used.add(c); score++; }
    }
    if (score > best.score) best = { score, row: r, map };
  }
  return { header: best.row, map: best.map, ok: best.score >= 3 && best.map.symbol != null };
}
const sideOf = v => { const s = norm(v); if (!s) return null; if (/خرید|buy|^b$|^خ$|purchase|^long/.test(s)) return 'buy'; if (/فروش|sell|^s$|^ف$|sale|^short/.test(s)) return 'sell'; return null; };
const h = (...a) => crypto.createHash('sha1').update(a.join('|')).digest('hex').slice(0, 16);

// تاریخچه معاملات → فهرست معامله. شناسه قطعی است تا بارگذاری هفتگیِ هم‌پوشان تکرار نسازد
// ساعتِ داخل سلول تاریخ (اگر باشد) برای ترتیب معاملات هم‌روز
const timeOf = v => { const m = String(v ?? '').match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/); return m ? ((+m[1] * 60 + +m[2]) * 60 + +(m[3] ?? 0)) * 1000 : 0; };
export function parseTrades(rows, map, header, ctx) {
  const out = [], skipped = [], seen = new Map(); let signed = 0;
  for (let r = header + 1; r < rows.length; r++) {
    const row = rows[r]; if (!row.some(x => x !== '')) continue;
    const symRaw = normText(String(row[map.symbol] ?? '')).trim(), date = parseDate(row[map.date]);
    let qty = num(row[map.qty]), price = num(row[map.price]), side = map.side != null ? sideOf(row[map.side]) : null;
    const amount = map.amount != null ? num(row[map.amount]) : null; let fee = map.fee != null ? num(row[map.fee]) : null;
    const why = !symRaw ? 'نماد خالی' : !date ? 'تاریخ نامعتبر' : qty == null ? 'تعداد نامعتبر' : null;
    if (why) { if (symRaw || row.filter(x => x !== '').length > 2) skipped.push({ row: r + 1, why }); continue; }
    if (!side && qty < 0) { side = 'sell'; qty = -qty; signed++; } else if (!side && map.side == null && qty > 0) side = 'buy';
    if (!side) { skipped.push({ row: r + 1, why: 'نوع خرید/فروش مشخص نیست' }); continue; }
    qty = Math.abs(qty); if (!(price > 0) && amount && qty) price = Math.abs(amount) / qty;
    if (!(qty > 0) || !Number.isInteger(Math.round(qty * 1e6) / 1e6) || !(price > 0)) { skipped.push({ row: r + 1, why: 'تعداد یا قیمت نامعتبر' }); continue; }
    qty = Math.round(qty); let feeEst = false;
    if (fee == null || fee < 0) { fee = Math.round(qty * price * ctx.feePct / 100); feeEst = true; } else fee = Math.round(fee);
    const f = flat(symRaw), res = ctx.resolve(f), base = h(res.key, date, side, qty, price), n = (seen.get(base) ?? 0) + 1; seen.set(base, n);
    out.push({ id: 'imp:' + h(base, n), key: res.key, symbol: res.symbol ?? symRaw, side, qty, price, fee, feeEst, date, at: (Date.parse(date) || Date.now()) + timeOf(row[map.date]), src: 'import', resolved: res.known });
  }
  return { trades: out, skipped, signed };
}
// پورتفوی فعلی → [نماد، تعداد، میانگین قیمت]
export function parseHoldings(rows, map, header, ctx) {
  const out = [], skipped = [];
  for (let r = header + 1; r < rows.length; r++) {
    const row = rows[r]; if (!row.some(x => x !== '')) continue;
    const symRaw = normText(String(row[map.symbol] ?? '')).trim(), qty = num(row[map.qty]);
    let price = num(row[map.price]); const amount = map.amount != null ? num(row[map.amount]) : null;
    if (!symRaw || !(qty > 0)) { if (symRaw) skipped.push({ row: r + 1, why: 'تعداد نامعتبر' }); continue; }
    if (!(price > 0) && amount > 0) price = amount / qty;
    if (!(price > 0)) { skipped.push({ row: r + 1, why: 'قیمت میانگین مشخص نیست' }); continue; }
    const res = ctx.resolve(flat(symRaw)); out.push({ key: res.key, symbol: res.symbol ?? symRaw, qty: Math.round(qty), price, resolved: res.known });
  }
  return { holdings: out, skipped };
}

// ---- فرمت «خروجی پرتفوی» (یک ردیف خلاصه برای هر نماد، نه تک‌تک معامله‌ها) ----
const SUM = { symbol: 'نام نماد', date: 'تاریخ آخرین تراکنش و رویداد', qty: 'تعداد دارایی', value: 'ارزش فعلی', last: 'آخرین قیمت', pnlNow: 'سود و زیان فعلی', pnlNowPct: 'درصد سود و زیان فعلی',
  avgBuyLast: 'قیمت میانگین خرید در آخرین دوره با لحاظ کارمزد', avgBuyAll: 'قیمت میانگین کل خرید با لحاظ کارمزد', buyValueAll: 'ارزش کل خرید ها با لحاظ کارمزد', sellValueAll: 'ارزش کل فروش ها با لحاظ کارمزد',
  buyQtyAll: 'تعداد کل سهام خریداری شده', sellQtyAll: 'تعداد کل سهام فروخته شده', realizedAll: 'سود و زیان کل حاصل از فروش سهام با لحاظ کارمزد', name: 'توضیح نماد' };
export function detectSummary(rows) {
  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const idx = {}; for (const [k, h] of Object.entries(SUM)) { const c = rows[r].findIndex(x => norm(x) === norm(h)); if (c >= 0) idx[k] = c; }
    if (idx.symbol != null && idx.qty != null && idx.avgBuyAll != null && idx.sellQtyAll != null) return { header: r, idx };
  }
  return null;
}
export function category(name) {
  const n = normText(name ?? ''), fund = /^(صندوق|ص\.|ص\s)/.test(n);
  if (/^ح\s*\./.test(n)) return 'حق تقدم';
  if (!fund) return 'سهم';
  return /اهرمی/.test(n) ? 'صندوق اهرمی' : /درآمد\s*ثابت/.test(n) ? 'صندوق درآمد ثابت' : /طلا|زر|عیار|گوهر|جواهر/.test(n) ? 'صندوق طلا' : 'صندوق سهامی/سایر';
}
export function parseSummary(rows, d, ctx) {
  const out = [], skipped = [], g = (row, k) => d.idx[k] == null ? null : num(row[d.idx[k]]);
  for (let r = d.header + 1; r < rows.length; r++) {
    const row = rows[r]; if (!row.some(x => x !== '')) continue;
    const raw = normText(String(row[d.idx.symbol] ?? '')).trim(); if (!raw || /^(جمع|مجموع)/.test(raw)) continue;
    const qty = g(row, 'qty'), avgAll = g(row, 'avgBuyAll'), sold = g(row, 'sellQtyAll');
    if (qty == null || sold == null) { skipped.push({ row: r + 1, why: 'تعداد نامعتبر' }); continue; }
    const res = ctx.resolve(flat(raw)), name = normText(String(row[d.idx.name] ?? '')).trim();
    out.push({ key: res.key, symbol: res.symbol ?? raw, known: res.known, name, cat: category(name), qty: Math.round(qty), last: g(row, 'last'), value: g(row, 'value'), avgBuyLast: g(row, 'avgBuyLast'), avgBuyAll: avgAll,
      buyValueAll: g(row, 'buyValueAll'), sellValueAll: g(row, 'sellValueAll'), buyQtyAll: g(row, 'buyQtyAll'), sellQtyAll: sold, realizedAll: g(row, 'realizedAll'), pnlNow: g(row, 'pnlNow'), pnlNowPct: g(row, 'pnlNowPct'), lastDate: parseDate(row[d.idx.date]), updatedAt: Date.now() });
  }
  return { records: out, skipped };
}

// ---- فرمت «گردش حساب» کارگزاری: «خرید 3000 سهم فزر به نرخ 332600» با بدهکار/بستانکار ----
export function detectLedger(rows) {
  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const h = rows[r].map(norm), c = { date: h.indexOf('تاریخ'), desc: h.indexOf('شرح'), debit: h.indexOf('بدهکار'), credit: h.indexOf('بستانکار') };
    if (c.date >= 0 && c.desc >= 0 && c.debit >= 0 && c.credit >= 0) return { header: r, ...c };
  }
  return null;
}
const LEDGER_RE = /^(خرید|فروش)\s+(?:تعداد\s+)?([\d٬,،۰-۹٠-٩]+)\s+(?:سهم|واحد|حق\s*تقدم)?\s*(.+?)\s+به\s+نرخ\s+([\d٬,،.۰-۹٠-٩٫]+)(?:\s+به\s+شماره.*)?\s*$/;
// کارمزد و مالیات از اختلاف مبلغ حساب با تعداد×نرخ به دست می‌آید؛ پس واقعی است نه تخمینی
export function parseLedger(rows, d, ctx) {
  const out = [], skipped = [], other = [], seen = new Map(), rates = { buy: [], sell: [] };
  // گردش حساب معمولاً از جدید به قدیم است؛ ترتیب هم‌روز را زمانی می‌کنیم تا خرید قبل از فروش حساب شود
  const ds = rows.slice(d.header + 1).map(x => parseDate(x[d.date])).filter(Boolean), rev = ds.length > 1 && ds[0] > ds.at(-1);
  for (let r = d.header + 1; r < rows.length; r++) {
    const row = rows[r]; if (!row.some(x => x !== '')) continue;
    const desc = normText(String(row[d.desc] ?? '')).replace(/\s+/g, ' ').trim(), date = parseDate(row[d.date]), m = desc.match(LEDGER_RE);
    if (!m) { other.push({ row: r + 1, desc: desc.slice(0, 60) }); continue; }
    const qty = num(m[2]), price = num(m[4]), side = m[1] === 'خرید' ? 'buy' : 'sell';
    if (!date || !(qty > 0) || !(price > 0)) { skipped.push({ row: r + 1, why: !date ? 'تاریخ نامعتبر' : 'تعداد یا نرخ نامعتبر' }); continue; }
    const gross = qty * price, cash = side === 'buy' ? num(row[d.debit]) : num(row[d.credit]);
    let fee = cash > 0 ? (side === 'buy' ? cash - gross : gross - cash) : null, feeEst = false;
    if (fee == null || fee < 0 || fee > gross * 0.03) { fee = Math.round(gross * ctx.feePct / 100); feeEst = true; } else { fee = Math.round(fee); rates[side].push(fee / gross * 100); }
    const pm = m[3].match(/\(([^()]+)\)\s*$/), symRaw = (pm ? pm[1].replace(/[\d۰-۹٠-٩]+$/, '') : m[3]).trim(), res = ctx.resolve(flat(symRaw)), base = h(res.key, date, side, qty, price), n = (seen.get(base) ?? 0) + 1; seen.set(base, n);
    out.push({ id: 'imp:' + h(base, n), key: res.key, symbol: res.symbol ?? symRaw, side, qty, price, fee, feeEst, date, at: (Date.parse(date) || Date.now()) + (rev ? rows.length - r : r) * 1000, src: 'import', resolved: res.known });
  }
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  return { trades: out, skipped, other, feeStats: { buy: avg(rates.buy), sell: avg(rates.sell) } };
}
