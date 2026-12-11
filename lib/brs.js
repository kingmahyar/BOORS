// سرویس‌های کلیددار BrsApi. کلید از همان brsUrl ذخیره‌شده خوانده می‌شود و هیچ‌جا برگردانده نمی‌شود.
import { read, write } from './store.js';
import { tehran } from './time.js';
import { getJsonBig } from './fetchers.js';

const BASE = 'https://api.brsapi.ir/Tsetmc/';
// سقف روزانهٔ هر سرویس طبق پنل (AllSymbols/Index: ۱۰۰ و بقیه ۲۰)؛ دو درخواست برای راه‌اندازی دوباره کنار می‌ماند
const MAX = { Nav: 18, Candlestick: 18, History: 18, Symbol: 18 };
const ttl = 30 * 60e3, cache = new Map();

export const keyOf = url => { try { return new URL(url).searchParams.get('key') || ''; } catch { return ''; } };
function spend(svc) {
  const q = read('brsServiceQuota', {}), day = tehran().day;
  if (q.day !== day) { q.day = day; q.n = {}; }
  if ((q.n[svc] ?? 0) >= MAX[svc]) throw new Error(`سقف روزانهٔ ${svc} (${MAX[svc]} از ۲۰) پر شده است`);
  q.n[svc] = (q.n[svc] ?? 0) + 1; write('brsServiceQuota', q);
}
const first = j => Array.isArray(j) ? j[0] : Array.isArray(j?.data) ? j.data[0] : j?.data ?? j;

// NAV ابطال و صدور صندوق ETF: psubtran=صدور، predtran=ابطال (ریال)
export async function fetchNav(cfgUrl, symbol) {
  const key = keyOf(cfgUrl); if (!key) throw new Error('کلید BrsApi تنظیم نشده است');
  const hit = cache.get(symbol); if (hit && Date.now() - hit.at < ttl) return hit.v;
  spend('Nav');
  const j = first(await getJsonBig(`${BASE}Nav.php?key=${encodeURIComponent(key)}&l18=${encodeURIComponent(symbol)}`)), issue = Number(j?.psubtran), redeem = Number(j?.predtran);
  if (!Number.isFinite(redeem) || redeem <= 0) throw new Error('پاسخ Nav ساختار انتظار‌شده را ندارد (' + JSON.stringify(j ?? null).slice(0, 120) + ')');
  const v = { symbol, issue: Number.isFinite(issue) ? issue : null, redeem, date: String(j.date ?? ''), time: String(j.time ?? '') };
  cache.set(symbol, { at: Date.now(), v }); return v;
}
export const navQuota = () => { const q = read('brsServiceQuota', {}); return q.day === tehran().day ? q.n : {}; };
