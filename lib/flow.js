// جریان پول گروه‌ها، «سلامت روند» پوزیشن‌ها، سنجش سیگنال‌ها و کاندیدهای تازه‌شروع.
// همه‌چیز از عکس‌های روزانهٔ بازار (daily/*) و کندل‌های ذخیره‌شده ساخته می‌شود؛ هیچ منبع تازه‌ای صدا زده نمی‌شود.
import path from 'node:path';
import { read, write, listAll, DIR } from './store.js';
import { tehran } from './time.js';
import { sma } from './core.js';
import { evaluate, RULES } from './engine.js';

const isFund = s => String(s ?? '').includes('صندوق');
const fa = n => Number(n).toLocaleString('fa-IR', { maximumFractionDigits: 1 });
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;

export const dailyDays = () => listAll(path.join(DIR, 'daily'), 'daily').map(n => n.slice(6)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
// روزهایی که معامله‌شان کامل شده است (امروز فقط بعد از پایان بازار)
export const doneDays = (days, t = tehran()) => days.filter(d => d < t.day || (!t.open && (t.min > 780 || !t.trading)));

function aggregate(rows) {
  const m = new Map();
  for (const r of rows) {
    if (isFund(r.sector) || !(r.value > 0)) continue;
    const s = m.get(r.sector) ?? { value: 0, money: 0, mN: 0, cw: 0, n: 0 }; s.value += r.value; s.cw += (r.change ?? 0) * r.value; s.n++;
    if (r.money != null) { s.money += r.money; s.mN++; }
    m.set(r.sector, s);
  }
  return m;
}
let memo = { key: '', v: null };
// تاریخچهٔ گروه‌ها: sector → [{day, value, money, mN, n, change}] از قدیم به جدید
export function sectorHistory(maxDays = 12, t = tehran()) {
  const days = doneDays(dailyDays(), t).slice(-maxDays), key = days.join() + '|' + t.day;
  if (memo.key === key) return memo.v;
  const by = new Map();
  for (const d of days) for (const [sec, s] of aggregate(read('daily/' + d, { rows: [] }).rows ?? [])) { (by.get(sec) ?? by.set(sec, []).get(sec)).push({ day: d, value: s.value, money: s.money, mN: s.mN, n: s.n, change: s.value ? s.cw / s.value : 0 }); }
  memo = { key, v: { days, by } }; return memo.v;
}
// «خروج» یعنی خالص پول حقیقی گروه در دو روز کامل پیاپی منفی بوده باشد
export function flowState(series) {
  const d = series.slice(-2);
  if (d.length < 2 || d.some(x => x.mN < Math.max(2, x.n / 2))) return { state: null, streak: 0, note: 'تاریخچهٔ کافی نیست (حداقل دو روز کامل لازم است)' };
  let streak = 0; for (let i = series.length - 1; i >= 0 && series[i].money < 0; i--) streak++;
  let up = 0; for (let i = series.length - 1; i >= 0 && series[i].money > 0; i--) up++;
  if (d.every(x => x.money < 0)) return { state: 'out', streak, note: `خالص پول حقیقی گروه ${fa(streak)} روز پیاپی منفی بوده` };
  if (d.every(x => x.money > 0)) return { state: 'in', streak: up, note: `خالص پول حقیقی گروه ${fa(up)} روز پیاپی مثبت بوده` };
  return { state: 'mixed', streak: 0, note: 'جریان پول گروه یک‌دست نیست' };
}

export function sectorTable(rows, t = tehran()) {
  const live = aggregate(rows), hist = sectorHistory(12, t), out = [];
  for (const [sector, s] of live) {
    if (s.n < 3) continue;
    const h = hist.by.get(sector) ?? [], past = h.slice(-10), av = avg(past.map(x => x.value));
    out.push({ sector, n: s.n, change: s.value ? s.cw / s.value : 0, value: s.value, money: s.mN ? s.money : null, moneyPct: s.mN && s.value ? s.money / s.value * 100 : null,
      valueRatio: av ? s.value / av : null, partial: t.open, money5: h.length ? h.slice(-5).reduce((a, x) => a + x.money, 0) : null,
      series: h.slice(-8).map(x => x.money), flow: flowState(h) });
  }
  return { day: hist.days.at(-1) ?? null, histDays: hist.days.length, rows: out };
}

// ---- سلامت روند یک پوزیشن
export const TREND_DEFAULTS = { scaleOut1: 30, scaleOut2: 35, trendValueRatio: 0.8 };
export function trendHealth(pos, { item, sector, cfg = {}, t = tehran() }) {
  const th = { ...TREND_DEFAULTS, ...Object.fromEntries(Object.entries(cfg).filter(([k]) => k in TREND_DEFAULTS)) };
  const c = item?.candles;
  if (!c || c.length < 25) return { state: 'unknown', label: 'داده کافی نیست', signals: [], active: 0, avail: 0, suggest: null };
  const closes = c.map(k => k.close), vals = c.map(k => k.value), base = avg(vals.slice(-22, -2).filter(v => v > 0)), last2 = vals.slice(-2);
  const sig = [];
  const hist = sectorHistory(12, t), fl = sector ? flowState(hist.by.get(sector) ?? []) : { state: null, note: 'گروه نامعلوم' };
  sig.push({ key: 'sector', title: 'خروج پول از گروه', on: fl.state === 'out' ? true : fl.state == null ? null : false, text: fl.note });
  const lowVal = base && last2.length === 2 && last2.every(v => v < base * th.trendValueRatio);
  sig.push({ key: 'value', title: 'افت ارزش معاملات سهم', on: base ? !!lowVal : null, text: base ? `ارزش دو روز اخیر ${last2.map(v => fa(Math.round(v / base * 100)) + '٪').join(' و ')} میانگین ۲۰ روزه (آستانه ${fa(Math.round(th.trendValueRatio * 100))}٪)` : 'میانگین ارزش معاملات در دسترس نیست' });
  const s10 = sma(closes, 10), px = closes.at(-1);
  sig.push({ key: 'price', title: 'ضعف قیمت', on: s10 ? px < s10 : null, text: s10 ? `قیمت پایانی ${px < s10 ? 'زیر' : 'بالای'} میانگین ۱۰ روزه است` : 'داده کافی نیست' });
  const active = sig.filter(x => x.on === true).length, avail = sig.filter(x => x.on !== null).length;
  const broken = pos.hitStop || pos.sell || active >= 3, state = broken ? 'broken' : active === 2 ? 'weak' : active === 1 ? 'watch' : 'strong';
  const label = { strong: 'روند سالم', watch: 'حواست باشد', weak: 'ضعف روند', broken: 'روند شکسته' }[state];
  let suggest = null;
  if (state === 'weak' || state === 'broken') {
    const pct = state === 'weak' ? th.scaleOut1 : th.scaleOut2, qty = Math.floor(pos.qty * pct / 100), price = pos.price ?? px;
    suggest = pos.pnlPct != null && pos.pnlPct > 0
      ? { pct, qty, step: state === 'weak' ? 1 : 2, value: qty * price, fee: qty * price * (cfg.feePct ?? 0.6) / 100, text: `سیو سود: فروش ${fa(pct)}٪ از موجودی فعلی (حدود ${fa(qty)} سهم). باقی‌مانده با حد ضرر متحرک می‌ماند.` }
      : { pct: null, qty: 0, step: 0, text: 'ضعف روند هست ولی سهم در سود نیست؛ تصمیم با حد ضرر و برنامهٔ خروج خودت است.' };
  }
  return { state, label, signals: sig, active, avail, suggest, sector: fl };
}

// ---- کاندیدای تازه‌شروع: چند روز پیش بالای میانگین ۲۰ روزه آمده و هنوز زیاد نرفته
export function freshTrend(item) {
  const c = item?.candles; if (!c || c.length < 40) return null;
  const cl = c.map(k => k.close), n = cl.length, s20 = i => avg(cl.slice(i - 19, i + 1));
  let j = -1; for (let i = n - 1; i >= 19; i--) if (cl[i] < s20(i)) { j = i; break; }
  if (j < 19) return null;
  const since = n - 1 - j; if (since < 1 || since > 8) return null;
  const low = Math.min(...c.slice(j).map(k => k.low)), gain = (cl[n - 1] / low - 1) * 100;
  if (gain > 12 || cl[n - 1] < s20(n - 1)) return null;
  const e = evaluate(c); if (e.score < RULES.minScore - 1) return null;
  return { since, gain, score: e.score };
}
export function candidates({ tracked, held, rows, t = tehran(), feePct = 0.6 }) {
  const by = new Map(rows.map(r => [r.id, r])), hist = sectorHistory(12, t), out = [];
  for (const x of tracked) {
    if (held.has(x.ins)) continue; const it = read('sym/' + x.ins, null), f = freshTrend(it), r = by.get(x.ins);
    if (!f || !r || r.buyQueue || r.sellQueue) continue;
    const fl = flowState(hist.by.get(r.sector) ?? []);
    if (fl.state === 'out') continue;
    out.push({ ins: x.ins, symbol: x.symbol, sector: r.sector, change: r.change, ...f, flow: fl.state, need: feePct * 2 });
  }
  return out.sort((a, b) => a.since - b.since || b.score - a.score).slice(0, 5);
}

// ---- ثبت و سنجش سیگنال‌ها
export function logTrend(day, positions) {
  const log = read('trendLog', []), seen = new Set(log.map(e => e.key + e.day + e.state));
  for (const p of positions) {
    const s = p.trend?.state; if (s !== 'weak' && s !== 'broken') continue;
    if (seen.has(p.key + day + s)) continue;
    log.push({ day, key: p.key, ins: p.ins, symbol: p.symbol, state: s, price: p.price, signals: p.trend.signals.filter(x => x.on).map(x => x.key) });
  }
  write('trendLog', log.slice(-500));
}
export function trendOutcomes() {
  const log = read('trendLog', []), H = [5, 10, 20], events = [];
  for (const e of log) {
    const c = read('sym/' + e.ins, null)?.candles ?? [], i = c.findIndex(k => k.day === e.day), ret = {};
    for (const h of H) ret[h] = i >= 0 && c[i + h] && e.price > 0 ? (c[i + h].close / e.price - 1) * 100 : null;
    events.push({ ...e, ret });
  }
  const sum = {};
  for (const st of ['weak', 'broken']) for (const h of H) { const v = events.filter(e => e.state === st && e.ret[h] != null).map(e => e.ret[h]); sum[st + h] = { n: v.length, avg: avg(v), down: v.length ? v.filter(x => x < 0).length / v.length * 100 : null }; }
  return { events: events.slice(-60).reverse(), sum };
}

// مقایسهٔ جریان پول حقیقی گروه‌ها در یک بازه: 'today' از دادهٔ زنده، بقیه جمع N روز کامل از عکس‌های روزانه
export function flowBoard(rows, range, t = tehran()) {
  const m = new Map(); let used = 0;
  const add = rs => { for (const [sec, s] of aggregate(rs)) { if (!s.mN) continue; const x = m.get(sec) ?? { sector: sec, money: 0, value: 0, n: s.n }; x.money += s.money; x.value += s.value; m.set(sec, x); } };
  if (range === 'today') { add(rows); used = 1; }
  else { const use = doneDays(dailyDays(), t).slice(-Math.min(60, Math.max(1, +range || 5))); for (const d of use) add(read('daily/' + d, { rows: [] }).rows ?? []); used = use.length; }
  const list = [...m.values()].filter(x => x.n >= 3).sort((a, b) => b.money - a.money);
  const tiles = sectorTable(rows, t).rows.sort((a, b) => b.value - a.value).slice(0, 12).map(r => ({ sector: r.sector, change: r.change, money: r.money }));
  return { range, days: used, rows: list, tiles };
}
