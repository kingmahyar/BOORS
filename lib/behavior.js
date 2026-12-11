import { portfolio } from './core.js';
const med = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

// معامله‌های کامل‌شده به روش FIFO؛ سهم‌های «مانده اول دوره» (نامعلوم) شمرده نمی‌شوند
export function roundTrips(txs) {
  const lots = {}, out = [];
  for (const t of [...txs].sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at)) {
    const q = lots[t.key] ??= [];
    if (t.side === 'buy') { q.push({ ...t, left: t.qty }); continue; }
    let rest = t.qty;
    while (rest > 0 && q.length) {
      const lot = q[0], n = Math.min(rest, lot.left), cost = n * lot.price + lot.fee * n / lot.qty, got = n * t.price - t.fee * n / t.qty;
      if (!lot.opening) out.push({ key: t.key, symbol: t.symbol, buy: lot.date, sell: t.date, qty: n, entry: lot.price, exit: t.price, cost, pnl: got - cost, ret: (got / cost - 1) * 100, days: dayDiff(lot.date, t.date) });
      lot.left -= n; rest -= n; if (!lot.left) q.shift();
    }
  }
  return out;
}

export function behavior(txs, { priceOf = () => null, candlesOf = () => null } = {}) {
  const real = txs.filter(t => !t.opening), trips = roundTrips(txs), f = [], tips = [];
  const wins = trips.filter(t => t.ret > 0), loss = trips.filter(t => t.ret <= 0);
  const sum = a => a.reduce((x, t) => x + t.pnl, 0), gw = sum(wins), gl = -sum(loss);
  const stats = { txs: real.length, trips: trips.length, from: real.map(t => t.date).sort()[0] ?? null, to: real.map(t => t.date).sort().at(-1) ?? null,
    winRate: trips.length ? wins.length / trips.length * 100 : null, avgWin: mean(wins.map(t => t.ret)), avgLoss: mean(loss.map(t => t.ret)), expectancy: mean(trips.map(t => t.ret)),
    payoff: wins.length && loss.length ? mean(wins.map(t => t.ret)) / -mean(loss.map(t => t.ret)) : null, profitFactor: gl > 0 ? gw / gl : null, pnl: sum(trips),
    holdWin: med(wins.map(t => t.days)), holdLoss: med(loss.map(t => t.days)), holdAll: med(trips.map(t => t.days)), fees: real.reduce((s, t) => s + t.fee, 0), best: trips.length ? Math.max(...trips.map(t => t.ret)) : null, worst: trips.length ? Math.min(...trips.map(t => t.ret)) : null };
  const weeks = stats.from ? Math.max(1, dayDiff(stats.from, stats.to) / 7) : 1; stats.perWeek = real.length / weeks;
  const add = (level, title, text, tip) => { f.push({ level, title, text }); if (tip) tips.push(tip); };

  if (trips.length < 10) add('info', 'نمونه هنوز کوچک است', `فقط ${trips.length} معامله کامل‌شده دارم. تا حدود ۳۰ معامله، هر الگویی که ببینید ممکن است تصادفی باشد؛ این نتیجه‌ها را قطعی نگیرید.`);
  if (trips.length >= 5) {
    if (stats.winRate >= 55 && stats.payoff >= 1) add('good', 'ترکیب برد و اندازه سود مناسب است', `درصد برد ${stats.winRate.toFixed(0)}٪ و نسبت میانگین سود به میانگین ضرر ${stats.payoff.toFixed(2)} است.`);
    if (stats.payoff != null && stats.payoff < 1) add(stats.winRate < 60 ? 'bad' : 'warn', 'ضررهایتان از سودهایتان بزرگ‌ترند', `میانگین سود ${stats.avgWin.toFixed(1)}٪ و میانگین ضرر ${stats.avgLoss.toFixed(1)}٪ است (نسبت ${stats.payoff.toFixed(2)}). با این نسبت لازم است بیش از ${(100 / (1 + stats.payoff)).toFixed(0)}٪ معامله‌ها سودده باشد تا به سر بسر برسید.`, 'حد ضرر را از پیش و ثابت تعیین کنید و در لحظه جابه‌جایش نکنید؛ سود را هم با حد ضرر متحرک رها کنید تا بزرگ‌تر شود.');
    if (stats.worst <= -10 && stats.avgLoss != null && stats.worst <= 2.5 * stats.avgLoss) add('bad', 'یک ضرر بسیار بزرگ‌تر از معمول', `بدترین معامله ${stats.worst.toFixed(1)}٪ بوده، در حالی که ضرر معمولی ${stats.avgLoss.toFixed(1)}٪ است. معمولاً یک ضرر بزرگ چند معامله خوب را می‌خورد.`, 'سقف ضرر برای هر معامله (مثلاً ۴ تا ۶٪) تعیین کنید و در برنامه «حد ضرر» را برای هر خرید ثبت کنید.');
  }
  if (wins.length >= 4 && loss.length >= 4 && stats.holdWin > 0 && stats.holdLoss >= 1.5 * stats.holdWin) add('warn', 'ضررها را بیشتر از سودها نگه می‌دارید', `میانه نگهداری معامله‌های سودده ${stats.holdWin} روز و ضررده ${stats.holdLoss} روز است. این الگو (ناخواسته امیدوار ماندن به برگشت) در معامله‌گران زیاد دیده می‌شود.`, 'قاعده بگذارید: بدون سیگنال خرید دوباره، سهم زیان‌ده را از سقف زمانی مشخصی بیشتر نگه ندارید.');
  if (wins.length >= 4 && loss.length >= 4 && stats.holdWin > 0 && stats.holdWin < 0.5 * stats.holdLoss && stats.avgWin < -stats.avgLoss) add('info', 'سودها زود بسته می‌شوند', 'سودها کوتاه‌تر و کوچک‌تر از ضررها هستند؛ ممکن است از ترس برگشت، زود فروخته باشید.', 'برای بخشی از سهم هدف جدا بگذارید و بقیه را با حد ضرر متحرک نگه دارید.');
  if (stats.perWeek > 8 || (gw > 0 && stats.fees > 0.3 * gw)) add('warn', 'تعداد معامله یا هزینه کارمزد بالاست', `به‌طور میانگین ${stats.perWeek.toFixed(1)} معامله در هفته و مجموع کارمزد ${Math.round(stats.fees / 10).toLocaleString('fa-IR')} تومان است${gw > 0 ? ` (${(stats.fees / gw * 100).toFixed(0)}٪ از مجموع سودهای ناخالص)` : ''}.`, 'فقط وارد معامله‌هایی شوید که سود مورد انتظارشان چند برابر کارمزد رفت‌وبرگشت است.');
  // بعد از ضرر: خرید سریع و بزرگ‌تر
  const buys = real.filter(t => t.side === 'buy'), avgBuy = mean(buys.map(t => t.qty * t.price));
  if (loss.length >= 4 && avgBuy) { const post = []; for (const l of loss) for (const b of buys) { const d = dayDiff(l.sell, b.date); if (d >= 0 && d <= 2 && b.key !== l.key) post.push(b.qty * b.price); }
    if (post.length >= 4 && mean(post) >= 1.5 * avgBuy) add('warn', 'بعد از ضرر، خریدهای بزرگ‌تر می‌کنید', 'خریدهای ۲ روز بعد از فروش زیان‌ده به‌طور میانگین ۱٫۵ برابر خرید معمولی شماست؛ نشانه تلاش برای جبران سریع.', 'بعد از هر ضرر، یک روز مکث کنید و اندازه خرید بعدی را کوچک‌تر یا مساوی نگه دارید.'); }
  // نیاز به تاریخچه قیمت
  let chase = [], early = [];
  for (const t of trips) { const c = candlesOf(t.key); if (!c?.length) continue;
    const i = c.findLastIndex(k => k.day < t.buy); if (i >= 5) chase.push((c[i].close / c[i - 5].close - 1) * 100);
    const j = c.findIndex(k => k.day > t.sell); if (j >= 0 && j + 9 < c.length) early.push((c[j + 9].close / t.exit - 1) * 100); }
  if (chase.length >= 5) { const hot = chase.filter(x => x >= 8).length / chase.length; if (hot >= 0.4) add('warn', 'پس از رشد زیاد وارد می‌شوید', `${(hot * 100).toFixed(0)}٪ از ورودها پس از رشد ۸٪ یا بیشتر در ۵ روز قبل بوده (روی ${chase.length} معامله دارای تاریخچه). ورود دیرهنگام معمولاً ریسک بالا و سود کوچک دارد.`, 'ورود پس از رشد بیش از ۸٪ را فقط با تأیید حجم و بدون صف فروش انجام دهید.'); }
  if (early.length >= 5) { const up = early.filter(x => x >= 8).length / early.length; if (up >= 0.4) add('info', 'بعد از فروش، سهم اغلب بالاتر رفته', `در ${(up * 100).toFixed(0)}٪ از فروش‌ها، قیمت ۱۰ روز بعد ۸٪ یا بیشتر بالاتر بوده (روی ${early.length} معامله). این یعنی احتمالاً زود خارج می‌شوید، ولی ممکن است ارتباطی به خروج بدون سیگنال هم داشته باشد.`); }
  // پرتفوی باز
  const nm = new Map(txs.map(t => [t.key, t.symbol])), pos = portfolio(txs).positions.filter(p => p.qty > 0).map(p => ({ ...p, price: priceOf(p.key) })).filter(p => p.price != null);
  const invested = pos.reduce((s, p) => s + p.cost, 0), top = [...pos].sort((a, b) => b.cost - a.cost)[0];
  if (top && invested > 0 && pos.length >= 1 && top.cost / invested > 0.4 && pos.length > 1) add('warn', 'تمرکز زیاد روی یک سهم', `${top.cost / invested * 100 > 0 ? (top.cost / invested * 100).toFixed(0) : 0}٪ از پول درگیر در یک سهم است.`, 'سقفی برای سهم هر نماد از کل سرمایه (مثلاً ۲۵٪) تعیین کنید.');
  const sitting = pos.filter(p => p.price * p.qty / p.cost - 1 <= -0.08);
  if (sitting.length) add('warn', 'سهم‌های باز با ضرر بیش از ۸٪', `${sitting.length} سهم باز زیان بیش از ۸٪ دارند (مثلاً ${sitting.slice(0, 3).map(p => nm.get(p.key) ?? p.key).join('، ')}). تصمیم درباره آن‌ها را به تأخیر نیندازید.`);
  let style = null;
  if (trips.length >= 5) style = stats.holdAll <= 3 ? 'نوسان‌گیر خیلی کوتاه‌مدت' : stats.holdAll <= 10 ? 'نوسان‌گیر چند روزه' : stats.holdAll <= 40 ? 'سوئینگ (چند هفته‌ای)' : 'نگهدارنده میان‌مدت';
  if (!f.some(x => x.level === 'warn' || x.level === 'bad') && trips.length >= 10) add('good', 'الگوی نگران‌کننده‌ای پیدا نشد', 'در معیارهای بالا مشکل مشخصی دیده نشد. همچنان ثبت منظم معاملات را ادامه دهید تا اعداد دقیق‌تر شوند.');
  return { stats, style, findings: f, tips: [...new Set(tips)], trips: trips.slice(-40).reverse(), openPositions: pos.length };
}

// گزارش بر پایه خلاصه هر نماد (بدون تاریخ تک‌تک معامله‌ها): برد و باخت «در سطح نماد»
export function summaryReport(recs, priceOf = () => null) {
  const f = [], tips = [], add = (level, title, text, tip) => { f.push({ level, title, text }); if (tip) tips.push(tip); };
  const closed = recs.filter(r => r.sellQtyAll > 0 && r.avgBuyAll > 0 && r.realizedAll != null).map(r => ({ symbol: r.symbol, cat: r.cat, pnl: r.realizedAll, cost: r.avgBuyAll * r.sellQtyAll, ret: r.realizedAll / (r.avgBuyAll * r.sellQtyAll) * 100, last: r.lastDate }));
  const wins = closed.filter(x => x.pnl > 0), loss = closed.filter(x => x.pnl <= 0), gw = wins.reduce((a, x) => a + x.pnl, 0), gl = -loss.reduce((a, x) => a + x.pnl, 0);
  const stats = { symbols: closed.length, winRate: closed.length ? wins.length / closed.length * 100 : null, avgWin: mean(wins.map(x => x.ret)), avgLoss: mean(loss.map(x => x.ret)), pnl: gw - gl, profitFactor: gl > 0 ? gw / gl : null, medianRet: med(closed.map(x => x.ret)) };
  stats.payoff = stats.avgWin != null && stats.avgLoss != null ? stats.avgWin / -stats.avgLoss : null;
  const cats = {}; for (const x of closed) { const c = cats[x.cat] ??= { cat: x.cat, n: 0, win: 0, pnl: 0, cost: 0 }; c.n++; c.win += x.pnl > 0; c.pnl += x.pnl; c.cost += x.cost; }
  const byCat = Object.values(cats).map(c => ({ ...c, winRate: c.win / c.n * 100, ret: c.pnl / c.cost * 100 })).sort((a, b) => b.pnl - a.pnl);
  const open = recs.filter(r => r.qty > 0).map(r => { const price = priceOf(r.key, r.symbol) ?? r.last, base = r.avgBuyLast ?? r.avgBuyAll; return { symbol: r.symbol, cat: r.cat, qty: r.qty, price, value: price * r.qty, cost: base * r.qty, pct: base ? (price / base - 1) * 100 : null }; }).sort((a, b) => b.value - a.value);
  const total = open.reduce((a, x) => a + x.value, 0), share = pred => total ? open.filter(pred).reduce((a, x) => a + x.value, 0) / total * 100 : 0;
  const ostats = { n: open.length, value: total, cost: open.reduce((a, x) => a + x.cost, 0), top1: total ? open[0].value / total * 100 : 0, top3: share((x, i) => open.indexOf(x) < 3), lev: share(x => x.cat === 'صندوق اهرمی'), fixed: share(x => x.cat === 'صندوق درآمد ثابت') };
  ostats.pnl = ostats.value - ostats.cost;
  if (closed.length < 20) add('info', 'نمونه نمادها کوچک است', `فقط ${closed.length} نماد فروخته‌شده دارم؛ نتیجه‌ها هنوز قطعی نیستند.`);
  if (closed.length >= 8) {
    if (stats.winRate >= 55 && stats.payoff >= 1) add('good', 'نمادهای سودده بیشتر و بزرگ‌تر از زیان‌دهاند', `${stats.winRate.toFixed(0)}٪ نمادها با سود بسته شده‌اند و میانگین سود (${stats.avgWin.toFixed(1)}٪) از میانگین ضرر (${stats.avgLoss.toFixed(1)}٪) بزرگ‌تر است.`);
    if (stats.payoff != null && stats.payoff < 1) add('warn', 'میانگین ضرر از میانگین سود بزرگ‌تر است', `میانگین سود ${stats.avgWin.toFixed(1)}٪ و میانگین ضرر ${stats.avgLoss.toFixed(1)}٪ (در سطح هر نماد).`, 'حد ضرر مشخص و ثابت برای هر خرید تعیین کنید و سود را با حد ضرر متحرک رها کنید.');
    if (stats.winRate < 45) add('warn', 'کمتر از نیمی از نمادها با سود بسته شده‌اند', `درصد برد در سطح نماد ${stats.winRate.toFixed(0)}٪ است.`);
    const top3 = [...loss].sort((a, b) => a.pnl - b.pnl).slice(0, 3), s3 = top3.reduce((a, x) => a - x.pnl, 0);
    if (gl > 0 && s3 / gl > 0.5) add('info', 'چند ضرر بزرگ بیشتر ضرر کل را ساخته‌اند', `سه زیان بزرگ (${top3.map(x => x.symbol).join('، ')}) ${(s3 / gl * 100).toFixed(0)}٪ از کل زیان‌ها را تشکیل می‌دهند. کنترل ضرر بزرگ مؤثرتر از بهبود بقیه است.`, 'سقف ضرر برای هر معامله (مثلاً ۴ تا ۶٪) بگذارید.');
  }
  const lev = byCat.find(c => c.cat === 'صندوق اهرمی');
  if (ostats.lev > 25) add('warn', 'سهم بالای صندوق‌های اهرمی در پرتفوی', `${ostats.lev.toFixed(0)}٪ ارزش فعلی در صندوق‌های اهرمی است؛ این صندوق‌ها نوسان بیشتری از شاخص دارند.${lev ? ` سود و زیان تحقق‌یافته آن‌ها تاکنون ${(lev.pnl / 10).toLocaleString('fa-IR', { maximumFractionDigits: 0 })} تومان بوده است.` : ''}`, 'سقفی برای مجموع صندوق‌های اهرمی (مثلاً ۲۰٪ پرتفوی) تعیین کنید.');
  if (ostats.top1 > 35 && open.length > 1) add('warn', 'تمرکز زیاد روی یک دارایی', `${open[0].symbol} به‌تنهایی ${ostats.top1.toFixed(0)}٪ ارزش فعلی را دارد.`, 'سقفی برای سهم هر نماد از کل سرمایه (مثلاً ۲۵٪) تعیین کنید.');
  const sit = open.filter(x => x.pct != null && x.pct <= -8); if (sit.length) add('warn', 'دارایی‌های باز با زیان بیش از ۸٪', sit.map(x => `${x.symbol} (${x.pct.toFixed(1)}٪)`).join('، '));
  if (ostats.fixed > 20) add('info', 'بخشی از سرمایه کم‌ریسک است', `${ostats.fixed.toFixed(0)}٪ ارزش فعلی در صندوق درآمد ثابت است.`);
  add('info', 'محدودیت این فایل', 'در این گزارش فقط خلاصه هر نماد هست، نه تاریخ تک‌تک معامله‌ها. مدت نگهداری، تعداد معامله در هفته، و ورود پس از رشد زیاد را نمی‌شود سنجید؛ برای آن‌ها فایل «تک‌تک معامله‌ها» لازم است.');
  const rank = [...closed].sort((a, b) => b.pnl - a.pnl);
  return { stats, byCat, open, ostats, findings: f, tips: [...new Set(tips)], best: rank.slice(0, 5), worst: rank.slice(-5).reverse() };
}
