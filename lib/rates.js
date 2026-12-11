import { toNum } from './core.js';
const URL_DEFAULT = process.env.RATES_URL || 'https://call.tgju.org/ajax.json';
// کلید → [نام، گروه، واحد]؛ مقدار tgju ریال است و به تومان نشان داده می‌شود (انس به دلار)
export const RATE_KEYS = {
  price_dollar_rl: ['دلار آزاد', 'ارز'], price_eur: ['یورو', 'ارز'], price_gbp: ['پوند', 'ارز'], price_aed: ['درهم امارات', 'ارز'], price_try: ['لیر ترکیه', 'ارز'],
  geram18: ['طلای ۱۸ عیار (گرم)', 'طلا'], geram24: ['طلای ۲۴ عیار (گرم)', 'طلا'], mesghal: ['مثقال طلا', 'طلا'], ons: ['انس جهانی طلا', 'طلا', 'دلار'],
  sekee: ['سکه امامی', 'سکه'], sekeb: ['سکه بهار آزادی', 'سکه'], nim: ['نیم‌سکه', 'سکه'], rob: ['ربع‌سکه', 'سکه'], gerami: ['سکه گرمی', 'سکه'] };
export const ratesUrl = c => c || URL_DEFAULT;
export async function fetchRates(url) {
  const u = new URL(ratesUrl(url)); if (u.protocol !== 'https:' && process.env.BY_TEST !== '1') throw new Error('نشانی نرخ‌ها باید https باشد');
  const r = await fetch(u, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'Mozilla/5.0', accept: 'application/json' } });
  if (!r.ok) throw new Error(`HTTP ${r.status} از ${u.hostname}`);
  return parseRates(await r.json());
}
export function parseRates(j) {
  const cur = j?.current ?? j; if (!cur || typeof cur !== 'object') throw new Error('ساختار نرخ‌ها تغییر کرده است');
  const items = [];
  for (const [k, [label, group, unit]] of Object.entries(RATE_KEYS)) {
    const x = cur[k]; const p = toNum(x?.p ?? x?.price ?? x); if (!(p > 0)) continue;
    let dp = toNum(x?.dp); if (dp != null) dp = x?.dt === 'low' ? -Math.abs(dp) : Math.abs(dp);
    items.push({ key: k, label, group, unit: unit ?? 'تومان', price: unit ? p : p / 10, change: dp, time: String(x?.t ?? '') });
  }
  if (!items.length) throw new Error('هیچ نرخ شناخته‌شده‌ای در پاسخ نبود (ساختار منبع تغییر کرده؟)');
  return items;
}
