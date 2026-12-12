import { read, write } from './store.js';
import { portfolio, normText } from './core.js';
import { evaluateSell, evaluate, RULES, stopLevel } from './engine.js';
import { tehran } from './time.js';
import { status, symbolItem, config } from './jobs.js';
import { listBackups } from './backup.js';
import { flat } from './rss.js';
import { feedState } from './monitor.js';
import { trendHealth } from './flow.js';

const top = (a, n, f) => [...a].sort(f).slice(0, n);
const sampleDown = (a, n) => a.length <= n ? a : Array.from({ length: n }, (_, i) => a[Math.round(i * (a.length - 1) / (n - 1))]);
const slim = r => ({ id: r.id, symbol: r.symbol, price: r.price, change: r.change, value: r.value, sector: r.sector });

export function positions() {
  const txs = read('txs', []), { positions } = portfolio(txs), mk = new Map(read('market', { rows: [] }).rows.map(r => [r.id, r])), stops = read('stops', {}), day = tehran().day;
  const nameOf = new Map(txs.map(t => [t.key, t.symbol])), mkSym = new Map([...mk.values()].map(r => [flat(r.symbol), r])), open = new Set(), lastBuy = {};
  for (const t of txs) if (t.side === 'buy' && !t.opening && (!lastBuy[t.key] || t.date > lastBuy[t.key])) lastBuy[t.key] = t.date;
  let dirty = false;
  const out = positions.filter(p => p.qty > 0).map(p => {
    open.add(p.key);
    const row = mk.get(p.key) ?? mkSym.get(flat(nameOf.get(p.key) ?? '')), price = row?.price ?? symbolItem(p.key)?.price ?? null, avg = p.cost / p.qty;
    const it = symbolItem(p.key), sell = it?.candles?.length ? evaluateSell(it.candles) : null, st = stops[p.key] ??= {};
    // اوج پایانی از زمان ورود (یا اولین باری که دیده شد) نگه داشته می‌شود تا حد ضرر متحرک هرگز پایین نیاید
    const peak = Math.max(st.peak ?? avg, avg, price ?? 0); if (peak !== st.peak) { st.peak = peak; dirty = true; }
    const sl = stopLevel(avg, peak, st.stop), stop = sl.level, target = st.target ?? avg * (1 + RULES.target / 100);
    const days = lastBuy[p.key] ? Math.round((Date.parse(day) - Date.parse(lastBuy[p.key])) / 864e5) : null, hitStop = price != null && price <= stop;
    return { key: p.key, ins: row?.id ?? p.key, symbol: row?.symbol ?? nameOf.get(p.key) ?? p.key, qty: p.qty, avg, price, change: row?.change ?? null, stop, trailing: sl.trailing, locked: (stop / avg - 1) * 100, peak, target, days,
      pnl: price != null ? p.qty * price - p.cost : null, pnlPct: price != null ? (price * p.qty / p.cost - 1) * 100 : null, cost: p.cost, realized: p.realized,
      sell: sell?.sell ?? null, sellReasons: sell?.reasons ?? [], nearStop: price != null && !hitStop && price <= stop * 1.015, hitStop, hitTarget: price != null && price >= target,
      review: days != null && days >= RULES.reviewDays && !hitStop && !sell?.sell, sector: row?.sector ?? null };
  });
  const cfg = config();
  for (const p of out) p.trend = trendHealth(p, { item: symbolItem(p.key) ?? symbolItem(p.ins), sector: p.sector, cfg });
  for (const k of Object.keys(stops)) if (!open.has(k)) { delete stops[k]; dirty = true; }
  if (dirty) write('stops', stops);
  return out;
}

export function home() {
  const t = tehran(), m = read('market', { rows: [], day: null }), rows = m.rows, idx = read('indices', { list: [] }), hist = read('indicesHist', {});
  const days = Object.keys(hist).sort(), prev = hist[days.at(-2)] ?? {};
  const indices = idx.list.filter(x => ['32097828799138957', '5798407779416661', '49579049405614711'].includes(x.code) || /کل|هم.?وزن|فرابورس/.test(x.name)).slice(0, 4)
    .map(x => ({ ...x, spark: days.slice(-30).map(d => hist[d]?.[x.code]).filter(v => v != null) }));
  const stocks = rows.filter(r => !r.sector.includes('صندوق'));
  const up = stocks.filter(r => r.change > 0).length, down = stocks.filter(r => r.change < 0).length;
  const pos = positions(), watch = read('watch', []), mine = new Set([...watch.map(w => w.symbol), ...pos.map(p => p.symbol)]);
  const alerts = [], feed = feedState(), mon = read('monitor', { gaps: [] });
  if (feed.stale) alerts.push({ level: 'warn', title: 'داده بازار تازه نیست', text: feed.reason + ' تا تازه‌شدن، هشدارهای قیمتی اعلان نمی‌شوند و عددهای این صفحه را قطعی نگیرید.' });
  const g = mon.gaps?.[0]; if (g && tehran(new Date(g.to)).day === t.day) alerts.push({ level: 'warn', title: `پایش امروز ${g.missed} دقیقه از ساعت بازار قطع بود`, text: 'سیگنال‌ها و هشدارهای آن بازه ممکن است دیده نشده باشند. جزئیات: تنظیمات ← وضعیت پایش.' });
  for (const p of pos) {
    const lvl = `${Math.round(p.stop).toLocaleString('fa-IR')} ریال`;
    if (p.hitStop) alerts.push({ level: 'bad', title: `${p.symbol}: به حد ضرر${p.trailing ? ' متحرک' : ''} رسید`, text: `قیمت به ${lvl} یا زیر آن رسیده است؛ طبق برنامه خروج بررسی شود.`, ins: p.key });
    else if (p.nearStop) alerts.push({ level: 'warn', title: `${p.symbol}: نزدیک حد ضرر${p.trailing ? ' متحرک' : ''}`, text: `فاصله تا ${lvl} کمتر از ۱٫۵٪ است.`, ins: p.key });
    if (p.sell && !p.hitStop) alerts.push({ level: 'warn', title: `${p.symbol}: سیگنال فروش`, text: p.sellReasons.slice(0, 3).join('؛ '), ins: p.key });
    else if (p.hitTarget && !p.hitStop) alerts.push({ level: 'good', title: `${p.symbol}: از هدف گذشت`, text: `سهم هنوز سیگنال فروش نداده؛ حد ضرر متحرک (${lvl}) سود را حفظ می‌کند.`, ins: p.key });
    if ((p.trend?.state === 'weak' || p.trend?.state === 'broken') && !p.hitStop) alerts.push({ level: 'warn', title: `${p.symbol}: ${p.trend.label} (${p.trend.active} از ${p.trend.avail} سیگنال)`, text: (p.trend.suggest?.text ? p.trend.suggest.text + ' ' : '') + 'دلیل‌ها: ' + p.trend.signals.filter(x => x.on).map(x => x.title).join('، ') + '.', ins: p.key });
    if (!(p.hitStop || p.sell || p.hitTarget) && p.review) alerts.push({ level: 'info', title: `${p.symbol}: ${p.days} روز از خرید گذشته`, text: 'سیگنال فروشی نیست و در حد ضرر هم نیست؛ فقط یادآوری برای بازبینی. نگه‌داشتن تصمیم شماست.', ins: p.key });
  }
  const imp = read('status', {}).import;
  if (imp?.at && Date.now() - imp.at > 7 * 864e5) alerts.push({ level: 'info', title: 'یادآوری بارگذاری هفتگی', text: `آخرین بارگذاری اکسل ${Math.round((Date.now() - imp.at) / 864e5)} روز پیش بوده. فایل جدید معامله‌ها یا پرتفوی را در صفحه «بارگذاری اکسل» بگذارید.` });
  const buys = [];
  for (const w of watch) { const it = symbolItem(w.ins); if (it?.candles?.length) { const e = evaluate(it.candles); if (e.buy) buys.push({ ins: w.ins, symbol: w.symbol, score: e.score }); } }
  for (const b of buys) alerts.push({ level: 'good', title: `${b.symbol}: نامزد خرید از دیده‌بان`, text: `امتیاز ${b.score} از ۵`, ins: b.ins });
  const myNews = read('notices', []).filter(n => n.symbols.some(s => mine.has(s))).slice(0, 5);
  for (const n of myNews.slice(0, 3)) alerts.push({ level: 'info', title: `پیام برای ${n.symbols.find(s => mine.has(s))}`, text: n.title });
  const bySector = new Map();
  for (const r of stocks) { const s = bySector.get(r.sector) ?? { sector: r.sector, value: 0, w: 0, n: 0 }; s.value += r.value; s.w += r.change * r.value; s.n++; bySector.set(r.sector, s); }
  const sectors = [...bySector.values()].filter(s => s.value > 0 && s.n >= 3).map(s => ({ sector: s.sector, change: s.w / s.value, value: s.value }));
  const sig = read('signals', []), lastSig = sig.length ? sig.at(-1).day : null;
  const st = status(), bk = listBackups();
  const heat = top(stocks, 70, (a, b) => b.value - a.value).map(r => ({ id: r.id, symbol: r.symbol, change: r.change, value: r.value }));
  const charts = [];
  for (const x of idx.list) { const pts = days.map(d => hist[d]?.[x.code]).filter(v => v != null); if (pts.length >= 3 && charts.length < 3) charts.push({ id: 'i' + x.code, label: x.name, pts: sampleDown(pts, 120) }); }
  for (const t of [...watch, ...pos.map(p => ({ ins: p.key, symbol: p.symbol })), ...top(rows.filter(r => !r.sector.includes('صندوق')), 5, (a, b) => b.value - a.value).map(r => ({ ins: r.id, symbol: r.symbol }))]) {
    if (charts.length >= 8 || charts.some(c => c.id === 's' + t.ins)) continue; const it = symbolItem(t.ins);
    if (it?.candles?.length > 20) charts.push({ id: 's' + t.ins, label: t.symbol, ins: t.ins, pts: it.candles.slice(-120).map(k => k.close) });
  }
  const rates = read('rates', { items: [] }), rh = read('ratesHist', {});
  return { now: { ...t, at: Date.now() }, marketDay: m.day, marketAt: m.at ?? null, stale: m.at ? Date.now() - m.at > (t.open ? 30 : 600) * 60e3 : true,
    indices, breadth: { up, down, flat: stocks.length - up - down }, alerts,
    portfolio: { positions: pos, pnl: pos.reduce((s, p) => s + (p.pnl ?? 0), 0), cost: pos.reduce((s, p) => s + p.cost, 0), value: pos.reduce((s, p) => s + (p.price ?? 0) * p.qty, 0) },
    topValue: top(stocks, 8, (a, b) => b.value - a.value).map(slim), gainers: top(stocks.filter(r => r.value >= 5e10), 6, (a, b) => b.change - a.change).map(slim),
    losers: top(stocks.filter(r => r.value >= 5e10), 6, (a, b) => a.change - b.change).map(slim),
    sectorsUp: top(sectors, 5, (a, b) => b.change - a.change), sectorsDown: top(sectors, 5, (a, b) => a.change - b.change),
    news: read('notices', []).slice(0, 8), watch: watch.map(w => { const r = rows.find(x => x.id === w.ins); return { ...w, price: r?.price ?? null, change: r?.change ?? null }; }),
    heat, charts, rates: { at: rates.at ?? null, items: rates.items.map(i => ({ ...i, spark: (rh[i.key] ?? []).slice(-40).map(x => x[1]) })) },
    system: { status: st, hasBrs: !!config().brsUrl, backups: bk.length, lastBackup: st.backup?.at ?? null, signals: sig.length, lastSig } };
}
