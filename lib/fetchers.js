import { parseKamandar, parseMarket } from './screen.js';
import { adjust } from './ta.js';
import { normText } from './core.js';
const K = process.env.KAMANDAR_BASE || 'https://kamandar.ir', T = process.env.TSETMC_BASE || 'https://cdn.tsetmc.com';
async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'Mozilla/5.0', accept: 'application/json' } });
  if (!r.ok) throw new Error('HTTP ' + r.status + ' از ' + new URL(url).hostname);
  return r.json();
}
// شناسه‌های ۱۶ رقمی به بالا در JSON عددی دقتشان را از دست می‌دهند؛ پیش از خواندن به رشته تبدیل می‌شوند
export async function getJsonBig(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'Mozilla/5.0', accept: 'application/json' } });
  if (!r.ok) throw new Error('HTTP ' + r.status + ' از ' + new URL(url).hostname);
  return JSON.parse((await r.text()).replace(/"(id|insCode|ins_code)"\s*:\s*(\d{16,})/g, '"$1":"$2"'));
}
export const fetchMarket = async () => parseKamandar(await getJson(K + '/api/market/quotes'));
export async function fetchIndices() {
  const l = await getJson(K + '/api/market/indices');
  if (!Array.isArray(l)) throw new Error('ساختار شاخص‌ها تغییر کرده است');
  return l.filter(x => x?.code && Number.isFinite(x.value)).map(x => ({ code: String(x.code), name: normText(x.name), value: x.value, change: x.changePercent }));
}
export async function fetchNotices() {
  const l = await getJson(K + '/api/notifications/market?filter=all');
  if (!Array.isArray(l)) throw new Error('ساختار پیام‌ها تغییر کرده است');
  return l.filter(n => n?.id && n.createdAt).map(n => ({ id: String(n.id), at: String(n.createdAt), kind: String(n.kind ?? ''), title: String(n.title ?? ''), text: String(n.text ?? ''),
    symbols: [...new Set([n.symbol, ...(Array.isArray(n.symbols) ? n.symbols : [])].filter(Boolean).map(normText))] }));
}
// BrsApi اختیاری است: پول حقیقی و صف و P/E را اضافه می‌کند
export async function fetchBrs(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !/(^|\.)brsapi\.ir$/i.test(u.hostname)) throw new Error('نشانی BrsApi معتبر نیست');
  return parseMarket(await getJsonBig(u.href));
}
export async function tseSearch(q) {
  const j = await getJson(T + '/api/Instrument/GetInstrumentSearch/' + encodeURIComponent(q.trim()));
  return (j.instrumentSearch ?? []).map(x => ({ ins: String(x.insCode), symbol: normText(x.lVal18AFC), name: normText(x.lVal30), market: x.flowTitle }));
}
async function clientOf(ins, day, current) {
  if (current?.buy_CountI > 0) return current;
  try {
    const old = (await getJson(`${T}/api/ClientType/GetClientTypeHistory/${ins}/${day.replaceAll('-', '')}`)).clientType;
    return old?.buy_I_Count > 0 ? { ...old, buy_CountI: old.buy_I_Count, sell_CountI: old.sell_I_Count, day } : null;
  } catch { return null; }
}
export async function tseLoad({ ins, symbol, name }) {
  const [h, c, i] = await Promise.allSettled([getJson(`${T}/api/ClosingPrice/GetClosingPriceDailyList/${ins}/0`), getJson(`${T}/api/ClientType/GetClientType/${ins}/1/0`), getJson(`${T}/api/Instrument/GetInstrumentInfo/${ins}`)]);
  if (h.status === 'rejected') throw h.reason;
  const candles = adjust(h.value.closingPriceDaily ?? []);
  if (!candles.length) throw new Error('تاریخچه‌ای دریافت نشد');
  const last = candles.at(-1);
  return { ins, symbol, name, price: last.close, change: last.yesterday ? (last.close / last.yesterday - 1) * 100 : null, updated: Date.now(),
    client: await clientOf(ins, last.day, c.status === 'fulfilled' ? c.value.clientType : null), eps: i.status === 'fulfilled' ? i.value.instrumentInfo?.eps ?? null : null,
    candles: candles.slice(-500).map(k => ({ day: k.day, open: k.open, high: k.high, low: k.low, close: k.close, yesterday: k.yesterday, volume: k.volume, value: k.value })) };
}

// شبکه اجتماعی کمان‌دار (فید عمومی، بدون ورود). پست‌ها نوشتهٔ کاربران‌اند و غیرقابل‌اعتماد؛ فقط متن ساده نگه داشته می‌شود
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
export async function fetchSocial() {
  let j; try { j = await getJson(K + '/api/social/feed?scope=public&limit=30'); } catch (e) { if (/HTTP 4\d\d/.test(e.message)) j = await getJson(K + '/api/social/feed?scope=public&limit=10'); else throw e; }
  if (!Array.isArray(j?.items)) throw new Error('ساختار شبکه کمان‌دار تغییر کرده است');
  return j.items.filter(p => p && typeof p.id === 'string' && typeof p.text === 'string' && !isNaN(Date.parse(p.createdAt))).map(p => ({
    id: 'ks:' + p.id.slice(0, 60), at: new Date(p.createdAt).toISOString(), text: normText(str(p.text, 3000)), official: p.author?.official === true,
    by: normText(str(p.author?.name, 60)), handle: str(p.author?.handle, 40), likes: Number.isFinite(p.likes) ? p.likes : 0, comments: Number.isFinite(p.commentsCount) ? p.commentsCount : 0,
    cash: (Array.isArray(p.cashtags) ? p.cashtags : []).filter(x => typeof x === 'string').map(x => normText(x.replace(/^\$/, '')).slice(0, 30)).slice(0, 8), image: typeof p.image === 'string' && p.image.startsWith('/media/') }));
}
export async function fetchSocialTrends() {
  const l = await getJson(K + '/api/social/trends');
  if (!Array.isArray(l)) throw new Error('ساختار موضوعات داغ تغییر کرده است');
  return l.filter(x => x && typeof x.label === 'string').map(x => ({ label: normText(x.label).slice(0, 40), symbol: x.kind === 'ticker' ? normText(str(x.symbol, 30)) : null, posts: +x.posts || 0, authors: +x.authors || 0 })).slice(0, 12);
}
