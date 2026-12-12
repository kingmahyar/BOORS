// صفحهٔ صندوق‌ها: دسته‌بندی از روی نام صندوق (کمان‌دار نوع صندوق را جدا نمی‌دهد) و مقایسهٔ بازده و پول حقیقی دسته‌ها.
const CATS = [['اهرمی', /اهرمی/], ['درآمد ثابت', /درآمد\s*ثابت|در\s*آمد\s*ثابت|ثابت/], ['طلا', /طلا|گوهر|عیار|زر\b|لوتوس|کهربا/], ['نقره', /نقره/], ['کالایی', /کالایی|زعفران|سکه/], ['املاک و مستغلات', /املاک|زمین|مسکن|ساختمان|مستغلات/],
  ['بخشی', /بخشی/], ['شاخصی', /شاخصی|شاخص/], ['مختلط', /مختلط/], ['سهامی', /سهامی|سهام/], ['تضمین سرمایه', /تضمین|پشتیبان/]];
export const fundCat = name => { const n = String(name ?? ''); return (CATS.find(([, re]) => re.test(n)) ?? ['سایر'])[0]; };
export function fundBoard(rows) {
  const funds = rows.filter(r => String(r.sector ?? '').includes('صندوق') && r.value > 0), by = new Map();
  for (const r of funds) { const c = fundCat(r.name), x = by.get(c) ?? { cat: c, n: 0, value: 0, cw: 0, sum: 0, money: 0, mN: 0, funds: [] }; x.n++; x.value += r.value; x.cw += (r.change ?? 0) * r.value; x.sum += r.change ?? 0; if (r.money != null) { x.money += r.money; x.mN++; }
    x.funds.push({ id: r.id, symbol: r.symbol, name: r.name, price: r.price, change: r.change, value: r.value, money: r.money ?? null }); by.set(c, x); }
  const cats = [...by.values()].map(x => ({ cat: x.cat, n: x.n, value: x.value, change: x.value ? x.cw / x.value : x.sum / x.n, money: x.mN ? x.money : null, funds: x.funds.sort((a, b) => b.value - a.value) })).sort((a, b) => b.value - a.value);
  const best = funds.reduce((m, r) => (m == null || r.change > m.change ? r : m), null);
  return { total: funds.length, cats, avgChange: funds.length ? funds.reduce((a, r) => a + (r.change ?? 0), 0) / funds.length : null, best: best ? { symbol: best.symbol, change: best.change } : null, hasMoney: cats.some(c => c.money != null) };
}
