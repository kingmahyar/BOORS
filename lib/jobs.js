import { read, write, listAll } from './store.js';
import { fetchMarket, fetchIndices, fetchNotices, fetchBrs, tseLoad } from './fetchers.js';
import { evaluate, shortlist, RULES } from './engine.js';
import { portfolio } from './core.js';
import { tehran } from './time.js';
import { runBackup } from './backup.js';
import { fetchSocial, fetchSocialTrends } from './fetchers.js';
import { fetchChannel, validChannel } from './telegram.js';
import { fetchFeed, feedList, validFeed, DEFAULT_FEEDS } from './rss.js';
import { fetchRates } from './rates.js';
import { fetchTse } from './tsemarket.js';
import { notifyAlerts, send } from './notify.js';
import { beat, recordCycle, feedState, marketSig, applyHolidays } from './monitor.js';

export const DEFAULT_CONFIG = { brsUrl: '', backupDir: '', baleToken: '', baleChat: '', feePct: 0.6, autoBackup: true, notify: true, notifyBuy: false, holidays: '', scaleOut1: 30, scaleOut2: 35, trendValueRatio: 0.8, channels: '', feeds: DEFAULT_FEEDS, ratesUrl: '' };
export const config = () => ({ ...DEFAULT_CONFIG, ...read('config', {}) });
export const status = () => read('status', {});
const setStatus = (k, v) => write('status', { ...status(), [k]: { ...v, at: Date.now() } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const running = new Set();

// هر کار فقط یک‌بار هم‌زمان اجرا می‌شود و خطایش ثبت می‌شود، نه اینکه برنامه بیفتد
async function job(name, fn) {
  if (running.has(name)) return status()[name];
  running.add(name);
  try { const info = await fn(); setStatus(name, { ok: true, ...info }); }
  catch (e) { setStatus(name, { ok: false, error: String(e.message ?? e).slice(0, 300), last: status()[name]?.last ?? status()[name]?.at }); }
  finally { running.delete(name); }
  return status()[name];
}

const marketJob = () => job('market', async () => {
  let rows, day, src = 'کمان‌دار', kErr = null, tse = null;
  try { ({ rows, day } = await fetchMarket()); } catch (e) { kErr = e; }
  try { tse = await fetchTse(); setStatus('tse', { ok: true, matched: tse.matched, buyQueues: tse.buyQueues, sellQueues: tse.sellQueues }); }
  catch (e) { setStatus('tse', { ok: false, error: String(e.message).slice(0, 200), last: status().tse?.last ?? status().tse?.at }); }
  if (!rows) { if (!tse?.rows.length) throw kErr ?? new Error('هیچ منبع بازاری در دسترس نیست'); rows = tse.rows; day = tehran().day; src = 'TSETMC'; }
  let enriched = 0;
  if (tse) for (const r of rows) { const x = tse.enrich.get(r.id); if (x) { Object.assign(r, x); enriched++; } }
  let brs = 0; const cfg = config();
  // سقف روزانهٔ AllSymbols در BrsApi ۱۰۰ درخواست است؛ برای نوسان و راه‌اندازی دوباره ۱۰ تا کنار گذاشته می‌شود
  const q = read('brsQuota', {}), today = tehran().day, used = q.day === today ? q.n : 0, BRS_DAILY_MAX = 90;
  if (cfg.brsUrl && used >= BRS_DAILY_MAX) setStatus('brs', { ok: false, error: `سقف روزانهٔ BrsApi (${BRS_DAILY_MAX} از ۱۰۰) پر شده؛ تا فردا فقط منبع رایگان`, used });
  else if (cfg.brsUrl) {
    write('brsQuota', { day: today, n: used + 1 });
    try {
      const extra = await fetchBrs(cfg.brsUrl), byId = new Map(extra.filter(x => x.id).map(x => [x.id, x])), bySym = new Map(extra.map(x => [x.symbol, x]));
      for (const r of rows) { const x = byId.get(r.id) ?? bySym.get(r.symbol); if (x) { Object.assign(r, { pe: x.pe, power: x.power, money: x.money, volRatio: x.volRatio, buyQueue: x.buyQueue, sellQueue: x.sellQueue }); brs++; } }
    } catch (e) { setStatus('brs', { ok: false, error: String(e.message).slice(0, 200) }); }
  }
  // اگر در ساعت بازار، امضای داده با دریافت قبلی (همان روز) یکی باشد یعنی منبع یخ‌زده است
  const prev = read('market', {}), sig = marketSig(rows), now = Date.now();
  const frozen = tehran().open && prev.day === day && prev.sig === sig && prev.at && now - prev.at < 60 * 60e3 ? (prev.frozen ?? 0) + 1 : 0;
  write('market', { day, rows, at: now, src, sig, frozen });
  write('daily/' + day, { day, rows: rows.map(({ id, symbol, sector, price, change, value, money, power, pe }) => ({ id, symbol, sector, price, change, value, money, power, pe })) });
  return { count: rows.length, day, src, enriched, brs, frozen };
});
export const refreshMarket = async () => {
  const t0 = Date.now(), r = await marketJob();
  recordCycle({ at: t0, ms: Date.now() - t0, ok: !!r?.ok, count: r?.count ?? 0, src: r?.src ?? null, frozen: r?.frozen ?? 0, error: r?.ok ? undefined : r?.error });
  return r;
};

export const refreshIndices = () => job('indices', async () => {
  const list = await fetchIndices(), day = tehran().day;
  write('indices', { list, at: Date.now() });
  const h = read('indicesHist', {}); h[day] = Object.fromEntries(list.map(x => [x.code, x.value]));
  write('indicesHist', Object.fromEntries(Object.entries(h).sort().slice(-400)));
  return { count: list.length };
});

export const refreshNotices = () => job('notices', async () => {
  const fresh = await fetchNotices(), old = read('notices', []), ids = new Set(old.map(n => n.id));
  const merged = [...fresh.filter(n => !ids.has(n.id)), ...old].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 600);
  write('notices', merged);
  return { count: fresh.length, added: merged.length - old.length };
});

export const refreshTelegram = () => job('telegram', async () => {
  const chs = config().channels.split(/[\s,،]+/).filter(validChannel); let added = 0, fail = [];
  if (!chs.length) return { added: 0, channels: 0, off: true };
  let old = read('tg', []); const ids = new Set(old.map(p => p.id));
  for (const c of chs) { try { const l = await fetchChannel(c); for (const p of l) if (!ids.has(p.id)) { old.push(p); ids.add(p.id); added++; } } catch (e) { fail.push(c + ': ' + e.message); } await sleep(800); }
  write('tg', old.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 800));
  if (fail.length && fail.length === chs.length) throw new Error(fail.join(' | '));
  return { added, channels: chs.length, warn: fail.join(' | ') || undefined };
});

export const refreshFeeds = () => job('feeds', async () => {
  const urls = feedList(config().feeds).filter(validFeed); let added = 0; const fail = [];
  if (!urls.length) throw new Error('فید خبری تنظیم نشده است');
  const old = read('rss', []), ids = new Set(old.map(p => p.id));
  for (const u of urls) { try { for (const p of await fetchFeed(u)) if (!ids.has(p.id)) { old.push(p); ids.add(p.id); added++; } } catch (e) { fail.push(e.message); } await sleep(500); }
  write('rss', old.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 600));
  if (fail.length === urls.length) throw new Error(fail.join(' | '));
  return { added, feeds: urls.length, warn: fail.join(' | ') || undefined };
});

export const refreshSocial = () => job('social', async () => {
  const fresh = await fetchSocial(), old = read('social', []), ids = new Set(old.map(p => p.id));
  const merged = [...fresh.filter(p => !ids.has(p.id)), ...old.map(o => fresh.find(f => f.id === o.id) ?? o)].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 400);
  write('social', merged);
  try { write('socialTrends', { at: Date.now(), list: await fetchSocialTrends() }); } catch {}
  return { count: fresh.length, added: merged.length - old.length };
});

export const refreshRates = () => job('rates', async () => {
  const items = await fetchRates(config().ratesUrl), now = Date.now();
  write('rates', { at: now, items });
  const h = read('ratesHist', {});
  for (const it of items) { const a = h[it.key] ??= []; if (!a.length || now - a.at(-1)[0] > 5 * 60e3) a.push([now, it.price]); if (a.length > 300) a.splice(0, a.length - 300); }
  write('ratesHist', h);
  return { count: items.length };
});

export const symbolItem = ins => read('sym/' + ins, null);
export async function loadSymbol(ins, symbol, name) {
  const it = await tseLoad({ ins, symbol, name });
  write('sym/' + ins, it); return it;
}

// نمادهایی که باید تاریخچه‌شان تازه باشد: دیده‌بان، پرتفوی و فهرست کوتاه غربال
export function trackedList(limit = 25) {
  const m = read('market', { rows: [] }).rows, by = new Map(m.map(r => [r.id, r])), out = new Map();
  const add = (ins, symbol, name) => { if (ins && !out.has(ins)) out.set(ins, { ins, symbol: symbol ?? by.get(ins)?.symbol, name: name ?? by.get(ins)?.name }); };
  for (const w of read('watch', [])) add(w.ins, w.symbol, w.name);
  const symOf = new Map(read('txs', []).map(t => [t.key, t.symbol])), byFlat = new Map(m.map(r => [r.symbol.replace(/[\s_\u200c]/g, ''), r]));
  for (const p of portfolio(read('txs', [])).positions) if (p.qty > 0) { const r = by.get(p.key) ?? byFlat.get((symOf.get(p.key) ?? '').replace(/[\s_\u200c]/g, '')); if (r) add(r.id, r.symbol, r.name); }
  const recent = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10), seen = new Set();
  for (const t of [...read('txs', [])].sort((a, b) => b.date.localeCompare(a.date))) { if (t.date < recent || seen.size >= 30) break; if (/^\d+$/.test(t.key) && !seen.has(t.key)) { seen.add(t.key); add(t.key, t.symbol); } }
  for (const r of shortlist(m).slice(0, limit)) add(r.id, r.symbol, r.name);
  return [...out.values()].filter(x => x.symbol);
}

export const refreshSymbols = (force = false) => job('symbols', async () => {
  const day = tehran().day; let ok = 0, fail = 0, skipped = 0, lastErr = '';
  for (const t of trackedList()) {
    const cur = symbolItem(t.ins);
    if (!force && cur && Date.now() - cur.updated < 6 * 3600e3) { skipped++; continue; }
    try { await loadSymbol(t.ins, t.symbol, t.name); ok++; } catch (e) { fail++; lastErr = e.message; }
    await sleep(500);
  }
  logSignals(day);
  return { ok, fail, skipped, lastErr };
});

// ثبت سیگنال‌های امروز برای آزمون پیشرو (هر نماد در هر روز یک‌بار)
export function logSignals(day) {
  const sig = read('signals', []), seen = new Set(sig.map(s => s.ins + s.day));
  for (const t of trackedList()) {
    const it = symbolItem(t.ins); if (!it?.candles?.length) continue;
    const d = it.candles.at(-1).day, e = evaluate(it.candles);
    if (e.buy && !seen.has(t.ins + d)) sig.push({ day: d, ins: t.ins, symbol: t.symbol, price: it.candles.at(-1).close, score: e.score, rules: RULES.version });
  }
  write('signals', sig.slice(-2000));
}

// حلقه زمان‌بندی: هر دقیقه یک‌بار بررسی می‌کند
async function watchCodal(cfg) {
  const { fetchCodal } = await import('./brs.js'), { positions } = await import('./home.js'), rows = read('market', { rows: [] }).rows;
  const names = [...new Set([...positions().map(p => p.symbol), ...read('watch', []).map(w => w.symbol)])].filter(n => rows.some(r => r.symbol === n)).slice(0, 6);
  const seen = read('codalSeen', {});
  for (const n of names) {
    try {
      const r = await fetchCodal(cfg.brsUrl, n), old = new Set(seen[n] ?? []), fresh = r.items.filter(x => !old.has(x.no));
      if (seen[n]) for (const x of fresh.filter(x => x.kind !== 'other').slice(0, 3)) send({ id: 9000 + (Number(x.no) % 90000), title: `کدال ${n}`, text: x.title, page: 'portfolio', high: false });
      seen[n] = r.items.map(x => x.no);
    } catch (e) { console.error('codal', n, e.message); break; }
  }
  write('codalSeen', seen);
}
export function startScheduler() {
  applyHolidays(config().holidays);
  const tick = async () => {
    const t = tehran(), st = status(), age = k => Date.now() - (st[k]?.at ?? 0), cfg = config();
    // ضربان: اگر پایش در ساعت بازار قطع شده بوده (گوشی خواب، Termux بسته، خاموشی)، همین‌جا اعلام می‌شود
    const gap = beat();
    if (gap && cfg.notify) { const f = ms => { const q = tehran(new Date(ms)); return String(Math.floor(q.min / 60)).padStart(2, '0') + ':' + String(q.min % 60).padStart(2, '0'); }; send({ id: 777, title: `پایش ${gap.missed} دقیقه از ساعت بازار قطع بود`, text: `از ${f(gap.from)} تا ${f(gap.to)}؛ هشدارهای این بازه ممکن است از دست رفته باشد. تنظیمات باتری Termux را بررسی کنید.`, page: 'settings' }); }
    const marketEvery = t.open ? 10 * 60e3 : 3 * 3600e3;
    if (age('market') > marketEvery) await refreshMarket();
    if (age('indices') > marketEvery) await refreshIndices();
    if (age('notices') > (t.open ? 15 * 60e3 : 3 * 3600e3)) await refreshNotices();
    if (age('rates') > 2 * 60e3) await refreshRates();
    if (age('feeds') > (t.open ? 15 * 60e3 : 60 * 60e3)) await refreshFeeds();
    if (age('social') > (t.open ? 10 * 60e3 : 60 * 60e3)) await refreshSocial();
    if (age('telegram') > (t.open ? 10 * 60e3 : 60 * 60e3)) await refreshTelegram();
    if (t.trading && t.min > 13 * 60 + 30 && read('status', {}).symbols?.day !== t.day || !st.symbols) {
      const r = await refreshSymbols(); if (r?.ok) write('status', { ...status(), symbols: { ...status().symbols, day: t.day } });
    }
    if (age('market') < 20 * 60e3 && !t.open) { const { positions } = await import('./home.js'); const { logTrend } = await import('./flow.js'); logTrend(t.day, positions()); }
    // هشدارهای پرتفوی (حد ضرر، سیگنال فروش، هدف) فقط وقتی داده بازار تازه است
    if (cfg.notify && age('market') < 20 * 60e3 && (t.open || t.min < 13 * 60 + 45)) { const { home } = await import('./home.js'); notifyAlerts(home().alerts ?? [], t.day, cfg, feedState()); }
    // اطلاعیه‌های تازهٔ کدال برای نمادهای پرتفوی و دیده‌بان؛ روزی یک بار بعد از بسته‌شدن بازار و حداکثر ۶ نماد (سقف روزانه ۲۰)
    if (cfg.brsUrl && cfg.notify && !t.open && t.min >= 14 * 60 && t.min < 22 * 60 && read('codalDay', {}).day !== t.day && age('market') < 3 * 3600e3) { write('codalDay', { day: t.day }); await watchCodal(cfg).catch(e => console.error('codal:', e.message)); }
    if (cfg.autoBackup && age('backup') > 20 * 3600e3 && st.market?.ok) await runBackup();
  };
  const safe = () => tick().catch(e => console.error('scheduler:', e.message));
  setTimeout(safe, 1500); return setInterval(safe, 60e3);
}
