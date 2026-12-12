// غربالگر: شرط‌های ترکیبی روی دادهٔ بازار. ورودی کاربر همیشه اعتبارسنجی می‌شود.
export const FIELDS = {
  change: { label: 'تغییر قیمت ٪', unit: '٪', get: r => r.change, scale: 1 },
  value: { label: 'ارزش معاملات', unit: 'میلیارد تومان', get: r => r.value, scale: 1e10 },
  money: { label: 'خالص پول حقیقی', unit: 'میلیارد تومان', get: r => r.money, scale: 1e10 },
  power: { label: 'قدرت خریدار', unit: 'برابر', get: r => r.power, scale: 1 },
  volRatio: { label: 'حجم به حجم مبنا', unit: 'برابر', get: r => r.volRatio, scale: 1 },
  pe: { label: 'P/E', unit: '', get: r => r.pe, scale: 1 },
  price: { label: 'قیمت', unit: 'تومان', get: r => r.price, scale: 10 }
};
export const FLAGS = { buyQueue: 'فقط صف خرید', sellQueue: 'فقط صف فروش', noQueue: 'بدون صف' };
const C = (f, op, v) => ({ f, op, v });
export const PRESETS = [
  { id: 'smart', title: 'ورود پول هوشمند', desc: 'پول حقیقی وارد شده، خریدار قوی‌تر از فروشنده و نقدشونده', conds: [C('money', '>=', 1), C('power', '>=', 1.5), C('value', '>=', 5)], sort: 'money' },
  { id: 'volume', title: 'حجم غیرعادی', desc: 'حجم امروز حداقل ۳ برابر حجم مبنا، بدون جهش شدید قیمت', conds: [C('volRatio', '>=', 3), C('change', '<=', 4), C('change', '>=', -3), C('value', '>=', 3)], sort: 'volRatio' },
  { id: 'cheap', title: 'ارزان و نقدشونده', desc: 'P/E مثبت و کمتر از ۶ با ارزش معاملات قابل‌قبول', conds: [C('pe', '>=', 0.1), C('pe', '<=', 6), C('value', '>=', 3)], sort: 'value' },
  { id: 'buyq', title: 'صف خرید', desc: 'نمادهای در صف خرید، بر اساس ارزش معاملات', conds: [], flag: 'buyQueue', sort: 'value' },
  { id: 'quiet', title: 'صعود آرام', desc: 'رشد ۰٫۵ تا ۳٪ با ورود پول و بدون صف', conds: [C('change', '>=', 0.5), C('change', '<=', 3), C('money', '>=', 0.5), C('value', '>=', 3)], flag: 'noQueue', sort: 'money' },
  { id: 'dip', title: 'افت با ورود پول', desc: 'قیمت منفی ولی پول حقیقی در حال ورود؛ برای بررسی بیشتر', conds: [C('change', '<=', -1), C('money', '>=', 0.5), C('value', '>=', 3)], flag: 'noQueue', sort: 'money' },
  { id: 'outflow', title: 'خروج پول', desc: 'بیشترین خروج پول حقیقی در نمادهای نقدشونده', conds: [C('money', '<=', -1), C('value', '>=', 5)], sort: 'money', asc: true }
];
const flagTest = { buyQueue: r => r.buyQueue, sellQueue: r => r.sellQueue, noQueue: r => !r.buyQueue && !r.sellQueue };
export function clean(b) {
  const conds = (Array.isArray(b?.conds) ? b.conds : []).slice(0, 8).map(c => {
    if (!FIELDS[c?.f] || !['>=', '<='].includes(c?.op) || !Number.isFinite(Number(c?.v))) throw new Error('شرط نامعتبر است');
    return { f: c.f, op: c.op, v: Number(c.v) };
  });
  if (b?.flag && !FLAGS[b.flag]) throw new Error('گزینهٔ صف نامعتبر');
  if (b?.sort && !FIELDS[b.sort]) throw new Error('مرتب‌سازی نامعتبر');
  return { conds, flag: b?.flag || null, sector: typeof b?.sector === 'string' && b.sector ? b.sector.slice(0, 60) : null, sort: b?.sort || 'value', asc: !!b?.asc };
}
export function run(rows, spec, limit = 100) {
  const s = clean(spec), tests = s.conds.map(c => { const F = FIELDS[c.f], lim = c.v * F.scale; return r => { const x = F.get(r); return x != null && Number.isFinite(x) && (c.op === '>=' ? x >= lim : x <= lim); }; });
  const f = s.flag ? flagTest[s.flag] : null, g = FIELDS[s.sort].get;
  const out = rows.filter(r => (!s.sector || r.sector === s.sector) && (!f || f(r)) && tests.every(t => t(r)));
  out.sort((a, b) => ((g(b) ?? -Infinity) - (g(a) ?? -Infinity)) * (s.asc ? -1 : 1));
  return { total: out.length, rows: out.slice(0, limit) };
}
