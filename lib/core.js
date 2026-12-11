// منطق خالص (بدون وابستگی به کروم) تا قابل آزمایش باشد
export const toNum = v => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[,٬%\s]/g, '').replace('٫', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
};
export const normText = s => String(s ?? '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/‌/g, ' ').trim();

// نام‌های احتمالی هر فیلد (حروف کوچک، بدون _). اگر سایتی نام دیگری داشت همین‌جا اضافه کنید.
export const ALIASES = {
  symbol: ['symbol','namad','lval18afc','instrumentsymbol','smallsymbolname','نماد'],
  name: ['name','fundname','lval30','title','companyname','fullname','نام'],
  id: ['regno','inscode','isin','fundid','id'],
  price: ['closingprice','closeprice','pclosing','finalprice','lastprice','pdrcotval','price','قیمتپایانی'],
  nav: ['cancelnav','redemptionnav','navredemption','nav','ناوابطال'],
  change: ['dailyefficiency','closingpricechangepercent','pricechangepercent','changepercent','dailyreturn'],
  month: ['monthlyefficiency','monthlyreturn','return1month'],
  year: ['annualefficiency','yearlyreturn','annualreturn','return1year'],
  value: ['qtotcap','tradevalue','value'],
  volume: ['qtottran5j','tradevolume','volume'],
  size: ['netasset','fundsize','aum']
};

export function normalizeRow(row, source) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const flat = {};
  for (const [k, v] of Object.entries(row)) flat[k.toLowerCase().replace(/[_\s]/g, '')] = v;
  const pick = f => { for (const a of ALIASES[f]) if (flat[a] !== undefined && flat[a] !== null && flat[a] !== '') return flat[a]; return null; };
  const symbol = normText(pick('symbol')), name = normText(pick('name'));
  const out = { source, symbol, name: name || symbol };
  for (const f of ['price','nav','change','month','year','value','volume','size']) out[f] = toNum(pick(f));
  if (!out.name || (out.price === null && out.nav === null)) return null;
  out.kind = out.nav !== null ? 'fund' : 'stock';
  out.key = [source, String(pick('id') ?? (symbol || name))].join('|');
  return out;
}

// هر JSON را می‌گردد و ردیف‌های قابل‌شناسایی را بیرون می‌کشد
export function extractRows(json, source, depth = 0, out = []) {
  if (depth > 5 || !json || typeof json !== 'object' || out.length > 5000) return out;
  if (Array.isArray(json)) {
    for (const r of json) { const n = normalizeRow(r, source); if (n) out.push(n); else extractRows(r, source, depth + 1, out); }
  } else for (const v of Object.values(json)) extractRows(v, source, depth + 1, out);
  return out;
}

export const valueOf = i => i.price ?? i.nav;
export const sma = (a, n) => a.length < n ? null : a.slice(-n).reduce((s, x) => s + x, 0) / n;
export function rsi(a, n = 14) {
  if (a.length <= n) return null;
  let g = 0, l = 0;
  for (let i = a.length - n; i < a.length; i++) { const d = a[i] - a[i - 1]; if (d > 0) g += d; else l -= d; }
  return g + l === 0 ? 50 : 100 * g / (g + l);
}

// تحلیل قاعده‌محور و شفاف؛ پیش‌بینی نیست
export function analyze(item, history) {
  const a = history.map(h => h.v).filter(v => v > 0), notes = [];
  if (item.price && item.nav) {
    const p = (item.price / item.nav - 1) * 100;
    notes.push(`فاصله قیمت از NAV: ${p.toFixed(1)}٪`);
  }
  if (a.length < 20) return { label: 'داده ناکافی', notes: [...notes, `${a.length} روز تاریخچه از ۲۰ روز لازم`] };
  const s5 = sma(a, 5), s20 = sma(a, 20), r = rsi(a);
  notes.push(s5 > s20 ? 'میانگین ۵ روزه بالای ۲۰ روزه' : 'میانگین ۵ روزه پایین‌تر یا برابر ۲۰ روزه');
  if (r !== null) notes.push(`RSI: ${r.toFixed(0)}`);
  const label = r > 70 ? 'اشباع خرید' : r < 30 ? 'اشباع فروش' : s5 > s20 ? 'روند صعودی' : s5 < s20 ? 'روند نزولی' : 'خنثی';
  return { label, notes };
}

// میانگین موزون؛ مبالغ به ریال
export function portfolio(txs) {
  const m = new Map(), errors = [];
  for (const t of [...txs].sort((x, y) => x.date.localeCompare(y.date) || x.at - y.at)) {
    const p = m.get(t.key) ?? { key: t.key, qty: 0, cost: 0, realized: 0 };
    if (t.side === 'buy') { p.qty += t.qty; p.cost += t.qty * t.price + t.fee; }
    else {
      if (t.qty > p.qty) { errors.push(t); continue; }
      const avg = p.cost / p.qty;
      p.realized += t.qty * t.price - t.fee - avg * t.qty;
      p.cost -= avg * t.qty; p.qty -= t.qty;
    }
    m.set(t.key, p);
  }
  return { positions: [...m.values()], errors };
}
