import { sma, rsi } from './core.js';
// تعدیل: اگر «قیمت دیروز» با پایانی روز قبل فرق کند، روزهای قبل با همان نسبت اصلاح می‌شوند
export function adjust(rows) {
  const s = rows.filter(r => r.qTotTran5J > 0 && r.pClosing > 0).sort((a, b) => a.dEven - b.dEven);
  const out = []; let f = 1;
  for (let i = s.length - 1; i >= 0; i--) {
    const r = s[i], d = String(r.dEven);
    out.push({ day: `${d.slice(0,4)}-${d.slice(4,6)}-${d.slice(6)}`, open: r.priceFirst * f, high: r.priceMax * f, low: r.priceMin * f,
      close: r.pClosing * f, last: r.pDrCotVal * f, yesterday: r.priceYesterday * f, volume: r.qTotTran5J, value: r.qTotCap });
    // روزهای بدون معامله حذف شده‌اند و قیمت پایانی آن‌ها تغییر نمی‌کند
    if (i > 0 && r.priceYesterday > 0) f *= r.priceYesterday / s[i - 1].pClosing;
  }
  return out.reverse();
}
const ema = (a, n) => a.reduce((o, x, i) => (o.push(i ? o[i - 1] + (x - o[i - 1]) * 2 / (n + 1) : x), o), []);
export function macd(a) {
  if (a.length < 35) return null;
  const slow = ema(a, 26), line = ema(a, 12).map((v, i) => v - slow[i]), sig = ema(line, 9);
  return { line: line.at(-1), signal: sig.at(-1) };
}
export function bollinger(a, n = 20) {
  const m = sma(a, n); if (m === null) return null;
  const sd = Math.sqrt(a.slice(-n).reduce((s, x) => s + (x - m) ** 2, 0) / n);
  return { low: m - 2 * sd, mid: m, high: m + 2 * sd };
}
// قدرت خریدار = سرانه خرید حقیقی تقسیم بر سرانه فروش حقیقی
export function clientStats(c) {
  if (!c || !c.buy_CountI || !c.sell_CountI || !c.sell_I_Volume) return null;
  return { power: (c.buy_I_Volume / c.buy_CountI) / (c.sell_I_Volume / c.sell_CountI), netVolume: c.buy_I_Volume - c.sell_I_Volume };
}
export function summary(item) {
  const c = item.candles, a = c.map(k => k.close), v = c.map(k => k.volume);
  const avg = sma(v.slice(0, -1), 20);
  return { rsi: rsi(a), macd: macd(a), boll: bollinger(a), sma20: sma(a, 20), sma50: sma(a, 50),
    volumeRatio: avg ? v.at(-1) / avg : null, client: clientStats(item.client) };
}

// حمایت و مقاومت: قله‌ها و دره‌های محلی ۱۲۰ روز اخیر که نزدیک هم باشند ادغام می‌شوند؛ هرچه بیشتر لمس شده باشد قوی‌تر است
export function levels(candles, win = 3, tol = 0.015) {
  const c = candles.slice(-120), last = c.at(-1)?.close;
  if (c.length < 20 || !last) return { support: null, resistance: null };
  const pts = [];
  for (let i = win; i < c.length - win; i++) {
    const seg = c.slice(i - win, i + win + 1);
    if (c[i].low === Math.min(...seg.map(k => k.low))) pts.push(c[i].low);
    if (c[i].high === Math.max(...seg.map(k => k.high))) pts.push(c[i].high);
  }
  const zones = [];
  for (const p of pts.sort((a, b) => a - b)) {
    const z = zones.at(-1);
    if (z && p / z.max - 1 <= tol) { z.n++; z.max = p; z.sum += p; } else zones.push({ n: 1, max: p, sum: p });
  }
  const mid = zones.map(z => ({ price: z.sum / z.n, touches: z.n }));
  const below = mid.filter(z => z.price < last).at(-1), above = mid.find(z => z.price > last);
  const lo = Math.min(...c.slice(-20).map(k => k.low)), hi = Math.max(...c.slice(-20).map(k => k.high));
  return { support: below ?? { price: lo, touches: 0 }, resistance: above ?? { price: hi, touches: 0 } };
}
