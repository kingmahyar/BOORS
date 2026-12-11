import { sma, rsi } from './core.js';
import { macd, bollinger } from './ta.js';
// خروج فقط با سیگنال فروش یا حد ضرر (ثابت، و پس از سود، متحرک). «هدف» و «مهلت ۵ روزه» فقط یادآوری‌اند و خروج نمی‌سازند
export const RULES = { version: 'v3-signal-exit', minScore: 4, minValue: 5e10, stop: 4, trail: 4, trailStart: 3, target: 7, reviewDays: 5, cost: 1.25 };
// سطح حد ضرر: ثابت از قیمت ورود؛ وقتی اوج پایانی دست‌کم trailStart٪ بالای ورود رفت، trail٪ زیر اوج دنبال می‌شود (هرگز پایین نمی‌آید)
export function stopLevel(entry, peak, manual, rules = RULES) {
  const init = manual ?? entry * (1 - rules.stop / 100), tr = peak >= entry * (1 + rules.trailStart / 100) ? peak * (1 - rules.trail / 100) : 0;
  return { level: Math.max(init, tr), trailing: tr > init };
}

// فقط از داده تا روز i استفاده می‌کند (بدون نگاه به آینده)
export function evaluate(candles, i = candles.length - 1, rules = RULES) {
  if (i < 59) return { verdict: 'داده ناکافی', buy: false, score: 0, pros: [], cons: ['کمتر از ۶۰ روز معاملاتی'] };
  const w = candles.slice(Math.max(0, i - 199), i + 1), c = w.map(k => k.close), last = w.at(-1);
  const s5 = sma(c, 5), s20 = sma(c, 20), r = rsi(c), m = macd(c), b = bollinger(c);
  const avgVol = sma(w.slice(-21, -1).map(k => k.volume), 20), avgValue = sma(w.map(k => k.value), 20);
  const pros = [], cons = [], vetoes = [];
  const check = (ok, yes, no) => (ok ? pros : cons).push(ok ? yes : no);
  check(last.close > s20, 'قیمت بالای میانگین ۲۰ روزه است', 'قیمت بالای میانگین ۲۰ روزه نیست');
  check(s5 > s20, 'میانگین ۵ بالای ۲۰ است (شتاب کوتاه‌مدت)', 'میانگین ۵ بالای ۲۰ نیست');
  check(m.line > m.signal, 'MACD بالای خط سیگنال است', 'MACD زیر خط سیگنال است');
  check(r >= 45 && r <= 70, 'RSI در محدوده ۴۵ تا ۷۰ است', `RSI برابر ${r.toFixed(0)} و بیرون محدوده ۴۵ تا ۷۰ است`);
  check(last.volume >= 1.2 * avgVol, 'حجم حداقل ۱٫۲ برابر میانگین ۲۰ روز است', 'حجم تأییدکننده نیست');
  const score = pros.length;
  if (avgValue < rules.minValue) vetoes.push('نقدشوندگی کم: میانگین ارزش معاملات زیر ۵ میلیارد تومان');
  if (last.close > b.high) vetoes.push('قیمت بالای باند بولینگر است (خطر خرید در اوج)');
  if (last.high === last.low) vetoes.push('روز تک‌قیمتی (احتمال صف و اجرا نشدن سفارش)');
  const buy = score >= rules.minScore && !vetoes.length;
  return { verdict: buy ? 'نامزد خرید' : vetoes.length ? 'فعلاً نخرید' : 'زیر نظر', buy, score, pros, cons: [...vetoes, ...cons] };
}

const lockedUp = k => k.high === k.low && k.close > k.yesterday;
const lockedDown = k => k.high === k.low && k.close < k.yesterday;

// سیگنال در پایان روز i؛ خرید در بازگشایی روز بعد. خروج: پایانی زیر حد ضرر (ثابت/متحرک) یا سیگنال فروش؛ اجرا در بازگشایی روز بعد
export function simulate(candles, i, rules = RULES) {
  const e = candles[i + 1];
  if (!e) return { status: 'pending' };
  if (lockedUp(e)) return { status: 'missed', exit: i + 1 };
  const entry = e.open, net = price => ((price / entry) * (1 - rules.cost / 100) - 1) * 100;
  let reason = null, peak = entry;
  for (let j = i + 1; j < candles.length; j++) {
    const k = candles[j];
    if (reason && !lockedDown(k)) return { status: 'closed', reason, entry, exit: j, ret: net(k.open), days: j - (i + 1) };
    peak = Math.max(peak, k.close);
    if (!reason) {
      const t = stopLevel(entry, peak, undefined, rules);
      if (k.close <= t.level) reason = t.trailing ? 'حد ضرر متحرک' : 'حد ضرر';
      else if (j >= 59 && evaluateSell(candles, j).sell) reason = 'سیگنال فروش';
    }
  }
  return { status: 'open', entry, ret: net(candles.at(-1).close), days: candles.length - 1 - (i + 1) };
}

export function backtest(candles, rules = RULES, from = 59, to = candles.length) {
  const trades = []; let missed = 0, open = null;
  for (let i = Math.max(59, from); i < to - 1; i++) {
    if (!evaluate(candles, i, rules).buy) continue;
    const t = simulate(candles.slice(0, to), i, rules);
    if (t.status === 'missed') { missed++; continue; }
    if (t.status !== 'closed') { if (t.status === 'open') open = t; break; }
    trades.push(t); i = t.exit - 1;
  }
  return { ...stats(trades.map(t => t.ret)), missed, days: trades.length ? trades.reduce((a, t) => a + t.days, 0) / trades.length : null, open: open ? { ret: open.ret, days: open.days } : null,
    hold: candles.length > from ? (candles[to - 1].close / candles[Math.max(59, from)].close - 1) * 100 : null };
}
export function stats(returns) {
  let eq = 1, peak = 1, dd = 0;
  for (const r of returns) { eq *= 1 + r / 100; peak = Math.max(peak, eq); dd = Math.max(dd, 1 - eq / peak); }
  const n = returns.length;
  return { n, win: n ? returns.filter(r => r > 0).length / n * 100 : null, avg: n ? returns.reduce((a, b) => a + b, 0) / n : null,
    total: n ? (eq - 1) * 100 : null, drawdown: n ? dd * 100 : null };
}
// تطبیق خرید و فروش واقعی به روش «اولین خرید، اولین فروش»؛ بازده بدون کارمزد ثبت‌نشده
export function realTrades(txs, candlesOf) {
  const lots = {}, out = [];
  for (const t of [...txs].sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at)) {
    const q = lots[t.key] ??= [];
    if (t.side === 'buy') { q.push({ ...t, left: t.qty }); continue; }
    let rest = t.qty;
    while (rest > 0 && q.length) {
      const lot = q[0], n = Math.min(rest, lot.left);
      const cost = n * lot.price + lot.fee * n / lot.qty, got = n * t.price - t.fee * n / t.qty;
      const c = candlesOf(t.key), i = c ? c.findLastIndex(k => k.day < lot.date) : -1;
      if (!lot.opening) out.push({ key: t.key, date: lot.date, sold: t.date, ret: (got / cost - 1) * 100, signal: i >= 59 ? evaluate(c, i).verdict : 'نامشخص' });
      lot.left -= n; rest -= n; if (!lot.left) q.shift();
    }
  }
  return out;
}
// مرحله اول غربال روی کل بازار
export const shortlist = rows => rows.every(r => r.money == null)
  ? rows.filter(r => r.id && !r.sector.includes('صندوق') && r.value >= RULES.minValue && r.change > 0 && r.change < 4.5).sort((a, b) => b.value - a.value)
  : rows.filter(r => r.id && !r.sector.includes('صندوق') && r.value >= RULES.minValue && r.money > 0 && r.power >= 1.2 && !r.buyQueue && !r.sellQueue)
  .sort((a, b) => b.money / b.value - a.money / a.value);

import { levels } from './ta.js';
// سیگنال فروش: فقط از داده تا روز i
export function evaluateSell(candles, i = candles.length - 1) {
  if (i < 59) return { sell: false, score: 0, reasons: ['داده ناکافی'] };
  const w = candles.slice(Math.max(0, i - 199), i + 1), c = w.map(k => k.close), last = w.at(-1);
  const s5 = sma(c, 5), s20 = sma(c, 20), r = rsi(c), m = macd(c), reasons = [];
  const lv = levels(w.slice(0, -1));
  if (last.close < s20) reasons.push('قیمت زیر میانگین ۲۰ روزه است');
  if (s5 < s20) reasons.push('میانگین ۵ زیر ۲۰ است');
  if (m.line < m.signal) reasons.push('MACD زیر خط سیگنال است');
  if (r > 70) reasons.push(`RSI برابر ${r.toFixed(0)} است (اشباع خرید)`);
  if (lv.support && last.close < lv.support.price * 0.995) reasons.push('حمایت قبلی شکسته شده است');
  return { sell: reasons.length >= 3, score: reasons.length, reasons };
}
export function analyst(item) {
  const c = item.candles, last = c.at(-1), buy = evaluate(c), sell = evaluateSell(c), lv = levels(c);
  const pct = p => p ? (p / last.close - 1) * 100 : null;
  const dS = pct(lv.support?.price), dR = pct(lv.resistance?.price);
  const risk = dS != null && dR != null && dS < 0 ? dR / -dS : null; // پاداش به ریسک
  const text = [];
  if (lv.support) text.push(`حمایت نزدیک ${Math.round(lv.support.price).toLocaleString('fa-IR')} (${Math.abs(dS).toFixed(1)}٪ پایین‌تر، ${lv.support.touches} بار لمس)`);
  if (lv.resistance) text.push(`مقاومت نزدیک ${Math.round(lv.resistance.price).toLocaleString('fa-IR')} (${dR.toFixed(1)}٪ بالاتر، ${lv.resistance.touches} بار لمس)`);
  if (risk != null) text.push(`نسبت سود به ریسک تا این سطوح: ${risk.toFixed(1)}`);
  const nearWall = buy.buy && ((dR != null && dR < 2) || (risk != null && risk < 1));
  if (nearWall) text.push('هشدار: قیمت نزدیک مقاومت است و سود تا آن کم‌تر از ریسک تا حمایت است');
  return { buy, sell, lv, dS, dR, risk, text, state: sell.sell ? 'سیگنال فروش' : nearWall ? 'خرید مشروط (نزدیک مقاومت)' : buy.buy ? 'سیگنال خرید' : 'بدون سیگنال' };
}
