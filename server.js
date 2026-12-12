import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, DIR, read, write } from './lib/store.js';
import { canNotify, send as send_, outbox } from './lib/notify.js';
import { monitorInfo, applyHolidays, parseHolidays } from './lib/monitor.js';
import { refreshMarket, refreshIndices, refreshNotices, refreshTelegram, refreshSocial, refreshFeeds, refreshRates, refreshSymbols, loadSymbol, symbolItem, config, DEFAULT_CONFIG, startScheduler, trackedList } from './lib/jobs.js';
import { home, positions } from './lib/home.js';
import { sectorTable, flowBoard, sectorHistory, flowState, candidates, trendOutcomes } from './lib/flow.js';
import { metrics } from './lib/analysis.js';
import { tseSearch } from './lib/fetchers.js';
import { apply, FILTERS } from './lib/screen.js';
import { FIELDS, FLAGS, PRESETS, clean as cleanScreen, run as runScreen } from './lib/screener.js';
import { shortlist, evaluate, simulate, backtest, realTrades, RULES } from './lib/engine.js';
import { validChannel } from './lib/telegram.js';
import { detectTags, flat, feedList, validFeed } from './lib/rss.js';
import { portfolio } from './lib/core.js';
import { readTable } from './lib/xlsx.js';
import { detect, detectSummary, parseSummary, detectLedger, parseLedger, parseTrades, parseHoldings } from './lib/importer.js';
import { behavior, summaryReport } from './lib/behavior.js';
import { tehran } from './lib/time.js';
import { fundBoard } from './lib/funds.js';
import { fetchNav, fetchAssembly, fetchCodal, navQuota } from './lib/brs.js';
import crypto from 'node:crypto';
import { runBackup, restore, listBackups, backupPath } from './lib/backup.js';

const PORT = +(process.env.PORT || 8765), HOST = process.env.BY_HOST || '127.0.0.1', PIN = process.env.BY_PIN || '';
const LOOP = /^(127\.0\.0\.1|localhost|::1|\[::1\])$/.test(HOST);
if (!LOOP && !PIN) { console.error('برای دسترسی از موبایل/شبکه باید رمز تعیین کنید: BY_PIN=رمز-حداقل-۶-نویسه (README را ببینید)'); process.exit(1); }
if (PIN && PIN.length < 6) { console.error('رمز (BY_PIN) باید حداقل ۶ نویسه باشد'); process.exit(1); }
// نشست: توکن از رمز و یک نمک تصادفیِ محلی ساخته می‌شود؛ تغییر رمز همه نشست‌ها را باطل می‌کند. نمک در بکاپ نمی‌رود
const salt = (() => { const f = path.join(DIR, '.auth-salt'); try { return fs.readFileSync(f, 'utf8'); } catch { fs.mkdirSync(DIR, { recursive: true }); const v = crypto.randomBytes(24).toString('hex'); fs.writeFileSync(f, v, { mode: 0o600 }); return v; } })();
const TOKEN = PIN ? crypto.createHmac('sha256', salt).update(PIN).digest('hex') : '';
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const cookieOf = req => Object.fromEntries((req.headers.cookie ?? '').split(/;\s*/).map(c => c.split(/=(.*)/s).slice(0, 2)).filter(c => c[0]));
const authed = req => !PIN || same(cookieOf(req).by_s ?? '', TOKEN);
const tries = new Map(); // ip → { n, until }
const OPEN = new Set(['/manifest.webmanifest', '/sw.js', '/icon.png', '/icon-192.png', '/icon-512.png', '/icon-maskable.png', '/apple-touch-icon.png', '/favicon.ico']);
const LOGIN = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#1d5fd1"><link rel="manifest" href="/manifest.webmanifest"><title>ورود به بورس‌یار</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:linear-gradient(160deg,#e9f1ff,#fdeefa 45%,#e8fbf1);font:16px/1.8 Vazirmatn,Tahoma,sans-serif;color:#182230}form{background:#fff;padding:24px;border-radius:18px;box-shadow:0 8px 30px #0002;width:min(90vw,340px);display:grid;gap:12px}input,button{font:inherit;padding:12px;border-radius:12px;border:1px solid #d5dbe6}button{background:#1d5fd1;color:#fff;border:0;font-weight:700}p{margin:0;color:#c4372c;min-height:1.6em}</style></head><body><form id="f"><b style="font-size:20px">بورس‌یار</b><input id="p" type="password" autocomplete="current-password" placeholder="رمز ورود" autofocus><button>ورود</button><p id="e" role="alert"></p></form><script>f.onsubmit=async e=>{e.preventDefault();const r=await fetch('/api/login',{method:'POST',body:JSON.stringify({pin:p.value})});if(r.ok)location.reload();else document.getElementById('e').textContent=(await r.json()).error||'خطا'}</script></body></html>`;
const PUB = path.join(ROOT, 'public'), MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const send = (res, code, body, type = 'application/json; charset=utf-8', extra = {}) => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
const body = (req, max = 50e6) => new Promise((ok, no) => { const c = []; let n = 0; req.on('data', d => { n += d.length; if (n > max) { no(new Error('حجم زیاد')); req.destroy(); } else c.push(d); }); req.on('end', () => ok(Buffer.concat(c))); req.on('error', no); });
const json = async (req, max = 1e6) => { try { return JSON.parse((await body(req, max)).toString() || '{}'); } catch { throw new Error('درخواست نامعتبر'); } };
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : null; };
// خبر یکپارچه: RSS، پیام‌های کمان‌دار و (اختیاری) تلگرام؛ هشتگ‌ها همان نمادهای تشخیص‌داده‌شده‌اند
function news(u) {
  const rows = read('market', { rows: [] }).rows, bySym = new Map(rows.map(r => [flat(r.symbol), r])), ins = u.searchParams.get('ins'), tag = u.searchParams.get('tag');
  const want = ins ? flat(rows.find(r => r.id === ins)?.symbol ?? read('watch', []).find(w => w.ins === ins)?.symbol ?? '\u0000') : null, lim = Math.min(+u.searchParams.get('limit') || 40, 100);
  const all = [
    ...read('rss', []).map(p => ({ id: p.id, src: p.src, at: p.at, title: p.title, text: p.text, link: p.link, tags: detectTags(p.title + ' ' + p.text, bySym), cats: p.cats })),
    ...read('notices', []).map(n => ({ id: 'k:' + n.id, src: 'کمان‌دار', at: n.at, title: n.title, text: n.text === n.title ? '' : n.text.slice(0, 500), link: '',
      tags: n.symbols.map(s => ({ tag: s, ins: bySym.get(flat(s))?.id ?? null, symbol: bySym.get(flat(s))?.symbol ?? null })) })),
    ...read('social', []).map(p => ({ id: p.id, src: p.official ? 'کمان‌دار (رسمی)' : 'شبکه کمان‌دار', at: p.at, title: p.text.split('\n').find(l => l.trim())?.slice(0, 160) ?? '', text: p.text, link: '', by: p.by, likes: p.likes, comments: p.comments, official: p.official,
      tags: [...new Map([...p.cash.map(c => ({ tag: c, ins: bySym.get(flat(c))?.id ?? null, symbol: bySym.get(flat(c))?.symbol ?? null })), ...detectTags(p.text, bySym)].map(t => [flat(t.tag), t])).values()] })),
    ...read('tg', []).map(p => ({ id: p.id, src: 'تلگرام ' + p.ch, at: p.at, title: p.text.split('\n')[0].slice(0, 160), text: p.text, link: 'https://t.me/' + p.id, tags: detectTags(p.text, bySym) })),
  ];
  return all.sort((a, b) => b.at.localeCompare(a.at)).filter(p => (!want || p.tags.some(t => flat(t.tag) === want)) && (!tag || p.tags.some(t => flat(t.tag) === flat(tag)))).slice(0, lim);
}
// ---- بارگذاری اکسل ----
const pending = new Map();
const ctxFor = () => {
  const rows = read('market', { rows: [] }).rows, bySym = new Map(rows.map(r => [flat(r.symbol), r])), old = new Map();
  for (const t of read('txs', [])) if (/^\d+$/.test(t.key)) old.set(flat(t.symbol), { key: t.key, symbol: t.symbol });
  return { feePct: config().feePct, resolve: f => { const r = bySym.get(f); if (r) return { key: r.id, symbol: r.symbol, known: true }; const o = old.get(f); return o ? { ...o, known: true } : { key: 'x:' + f, symbol: null, known: false }; } };
};
const addDay = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
// فروش بیش از موجودی یعنی تاریخچه قبل از شروع فایل ناقص است؛ «مانده اول دوره» با قیمت همان فروش (بدون سود و زیان) اضافه می‌شود و در آمار نمی‌آید
function openings(txs) {
  const base = txs.filter(t => !t.id.startsWith('openfix:')), held = {}, add = [];
  for (const t of [...base].sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at)) {
    const h = held[t.key] ?? 0;
    if (t.side === 'buy') held[t.key] = h + t.qty; else if (t.qty > h) { const need = t.qty - h; add.push({ id: 'openfix:' + crypto.createHash('sha1').update(t.id + need).digest('hex').slice(0, 12), key: t.key, symbol: t.symbol, side: 'buy', qty: need, price: t.price, fee: 0, date: addDay(t.date, -1), at: Date.parse(t.date) - 1, opening: true, src: 'import' }); held[t.key] = 0; } else held[t.key] = h - t.qty;
  }
  return [...base, ...add];
}
// پرتفوی فعلی: سهم‌های کم‌شمار در سابقه به‌صورت «مانده اولیه» (با قیمت میانگین خرید، کارمزد داخل قیمت) اضافه می‌شود و عکس پرتفوی ذخیره می‌شود
// موجودی نهایی همان چیزی است که فایل پرتفوی می‌گوید. «مانده اولیه» = موجودی فایل منهای خالص خرید و فروش‌های ثبت‌شده (می‌تواند منفی باشد، مثل فروشی که خریدش قبل از فایل بوده)
const rawNet = txs => { const m = new Map(); for (const t of txs) m.set(t.key, (m.get(t.key) ?? 0) + (t.side === 'buy' ? t.qty : -t.qty)); return m; };
function applyHoldings(list, snapExtra = {}, record = true, asOf = null) {
  const day = tehran().day, base = read('txs', []).filter(t => !t.id.startsWith('hold:') && !t.id.startsWith('openfix:')), cur = rawNet(base), add = []; let extra = 0;
  for (const h of list) { const diff = h.qty - (cur.get(h.key) ?? 0); if (diff > 0) add.push({ id: 'hold:' + crypto.createHash('sha1').update(h.key + h.qty + h.price).digest('hex').slice(0, 12), key: h.key, symbol: h.symbol, side: 'buy', qty: diff, price: h.price, fee: 0, date: '2000-01-01', at: 0, opening: true, src: 'import' }); else if (diff < 0) extra++; }
  write('txs', openings([...base, ...add]));
  if (record) { const snaps = read('snaps', []); snaps.push({ date: day, at: Date.now(), asOf, holdings: list.map(h => ({ ...h, ...(snapExtra[h.key] ?? {}) })) }); write('snaps', snaps.slice(-300)); }
  return { added: add.length, extra };
}
function runImport(b, commit) {
  const pd = pending.get(b.token); if (!pd) throw new Error('بارگذاری منقضی شده؛ فایل را دوباره انتخاب کنید');
  const sh = pd.sheets[+b.sheet]; if (!sh) throw new Error('برگه نامعتبر'); const map = {}; for (const [k, v] of Object.entries(b.map ?? {})) if (v !== '' && v != null && Number.isInteger(+v) && +v >= 0 && +v < 200) map[k] = +v;
  if (sh.sum) { // فرمت خروجی پرتفوی: خودکار تشخیص داده می‌شود و نیازی به نگاشت ستون نیست
    const r = parseSummary(sh.rows, sh.sum, ctxFor()), open = r.records.filter(x => x.qty > 0), closed = r.records.filter(x => x.sellQtyAll > 0);
    const res = { kind: 'summary', count: r.records.length, open: open.length, closed: closed.length, realized: closed.reduce((a, x) => a + (x.realizedAll ?? 0), 0), skipped: r.skipped.slice(0, 15), unresolved: [...new Set(r.records.filter(x => !x.known).map(x => x.symbol))],
      sample: open.slice(0, 8).map(x => ({ symbol: x.symbol, qty: x.qty, avg: x.avgBuyLast, last: x.last, pct: x.pnlNowPct })) };
    if (!commit) return res;
    const old = read('summaries', {}); // برای هر نماد رکوردِ تازه‌تر می‌ماند؛ در تساوی، رکوردِ دارای موجودی
    for (const x of r.records) { const k = flat(x.symbol), o = old[k]; if (!o || (x.lastDate ?? '') > (o.lastDate ?? '') || ((x.lastDate ?? '') === (o.lastDate ?? '') && (x.qty > 0 || !(o.qty > 0)))) old[k] = x; } write('summaries', old);
    const isPortfolio = sh.sum.idx.value != null, added = !isPortfolio ? 0 : applyHoldings(open.filter(x => x.avgBuyLast > 0).map(x => ({ key: x.key, symbol: x.symbol, qty: x.qty, price: x.avgBuyLast })), Object.fromEntries(open.map(x => [x.key, { last: x.last, value: x.value }])), true, r.records.map(x => x.lastDate).filter(Boolean).sort().at(-1) ?? null).added;
    write('status', { ...read('status', {}), import: { ok: true, kind: 'summary', added, at: Date.now() } }); pending.delete(b.token); return { ...res, added, saved: r.records.length };
  }
  if (map.symbol == null && !sh.led) throw new Error('ستون «نماد» را مشخص کنید'); const hdr = Math.max(0, Math.min(+b.header || 0, 50)), ctx = ctxFor();
  if (pd.kind === 'holdings') {
    if (map.qty == null || (map.price == null && map.amount == null)) throw new Error('ستون‌های «تعداد» و «قیمت میانگین (یا ارزش)» را مشخص کنید');
    const r = parseHoldings(sh.rows, map, hdr, ctx), pos = new Map(portfolio(read('txs', [])).positions.map(p => [p.key, p.qty])), day = tehran().day;
    const plan = r.holdings.map(h => ({ ...h, have: pos.get(h.key) ?? 0, diff: h.qty - (pos.get(h.key) ?? 0) }));
    const res = { kind: 'holdings', count: plan.length, skipped: r.skipped.slice(0, 15), unresolved: [...new Set(plan.filter(x => !x.resolved).map(x => x.symbol))], plan: plan.slice(0, 60), toAdd: plan.filter(x => x.diff > 0).length, extra: plan.filter(x => x.diff < 0).length };
    if (!commit) return res;
    const added = applyHoldings(r.holdings.map(({ key, symbol, qty, price }) => ({ key, symbol, qty, price }))).added;
    write('status', { ...read('status', {}), import: { ok: true, kind: 'holdings', added, at: Date.now() } }); pending.delete(b.token); return { ...res, added };
  }
  let r;
  if (sh.led) r = parseLedger(sh.rows, sh.led, ctx);
  else { for (const k of ['date', 'qty']) if (map[k] == null) throw new Error('ستون‌های «تاریخ» و «تعداد» را مشخص کنید'); if (map.price == null && map.amount == null) throw new Error('ستون «قیمت» (یا «ارزش») را مشخص کنید'); r = parseTrades(sh.rows, map, hdr, ctx); }
  const have = new Set(read('txs', []).map(t => t.id)), fresh = r.trades.filter(t => !have.has(t.id));
  const res = { kind: 'trades', ledger: !!sh.led, count: r.trades.length, fresh: fresh.length, dup: r.trades.length - fresh.length, skipped: r.skipped.slice(0, 15), skippedCount: r.skipped.length, otherCount: r.other?.length ?? 0, feeStats: r.feeStats ?? null, feeEst: r.trades.filter(t => t.feeEst).length,
    unresolved: [...new Set(r.trades.filter(t => !t.resolved).map(t => t.symbol))], sample: r.trades.slice(0, 8), from: r.trades.map(t => t.date).sort()[0] ?? null, to: r.trades.map(t => t.date).sort().at(-1) ?? null };
  if (!commit) return res;
  // ترتیب: ۱) معامله‌های تازه ۲) تطبیق دوباره با آخرین عکس پرتفوی (تا سهم دوبار شمرده نشود) ۳) «مانده اول دوره» برای فروش‌های بی‌خرید
  write('txs', [...read('txs', []).filter(t => !t.id.startsWith('hold:') && !t.id.startsWith('openfix:')), ...fresh]);
  const snap = read('snaps', []).at(-1), warn = [];
  if (snap) { applyHoldings(snap.holdings.map(({ key, symbol, qty, price }) => ({ key, symbol, qty, price })), {}, false); const last = r.trades.map(t => t.date).sort().at(-1);
    if (snap.asOf && last && last > snap.asOf) warn.push(`آخرین معامله گردش حساب (${last}) جدیدتر از آخرین تراکنش فایل پرتفوی (${snap.asOf}) است؛ فایل پرتفوی را هم دوباره بگیرید و بارگذاری کنید تا موجودی‌ها دقیق شود.`); }
  else write('txs', openings(read('txs', [])));
  const merged = read('txs', []);
  write('status', { ...read('status', {}), import: { ok: true, kind: 'trades', added: fresh.length, at: Date.now() } }); pending.delete(b.token);
  return { ...res, added: fresh.length, warn, openings: merged.filter(t => t.id.startsWith('openfix:')).length };
}
const rowFor = (key, sym) => { const m = read('market', { rows: [] }).rows; return m.find(r => r.id === key) ?? (sym ? m.find(r => flat(r.symbol) === flat(sym)) : null); };
const SECRET = ['brsUrl', 'baleToken'];

function compare(a, b) {
  const A = symbolItem(a), B = symbolItem(b); if (!A || !B) throw new Error('ابتدا هر دو نماد باید بارگیری شوند');
  return { a: metrics(A), b: metrics(B) };
}
function performance() {
  const per = [], tr = trackedList(60), cm = new Map();
  let all = { n: 0, w: 0, s: 0, d: 0, nt: 0, wt: 0, st: 0, dt: 0 };
  for (const t of tr) {
    const it = symbolItem(t.ins); if (!it || it.candles.length < 140) continue; cm.set(t.ins, it.candles);
    const c = it.candles, cut = Math.floor(59 + (c.length - 59) * 0.7), tra = backtest(c, RULES, 59, cut), tes = backtest(c, RULES, cut, c.length);
    per.push({ symbol: t.symbol, train: tra, test: tes });
    for (const [x, k] of [[tra, ''], [tes, 't']]) if (x.n) { all['n' + k] += x.n; all['w' + k] += x.win * x.n / 100; all['s' + k] += x.avg * x.n; all['d' + k] += (x.days ?? 0) * x.n; }
  }
  const sum = (n, w, s, d) => ({ n, win: n ? w / n * 100 : null, avg: n ? s / n : null, days: n ? d / n : null });
  const sigAll = read('signals', []), fwList = sigAll.filter(x => x.rules === RULES.version), fw = fwList.map(s => { const c = symbolItem(s.ins)?.candles, i = c ? c.findIndex(k => k.day === s.day) : -1; return { ...s, ...(i >= 0 ? simulate(c, i) : { status: 'pending' }) }; });
  const done = fw.filter(x => x.status === 'closed');
  const real = realTrades(read('txs', []), key => symbolItem(key)?.candles);
  return { rules: RULES, symbols: per.length, train: sum(all.n, all.w, all.s, all.d), test: sum(all.nt, all.wt, all.st, all.dt),
    forward: { total: fw.length, older: sigAll.length - fwList.length, open: fw.filter(x => x.status === 'open').length, openAvg: (o => o.length ? o.reduce((a, x) => a + x.ret, 0) / o.length : null)(fw.filter(x => x.status === 'open')), days: done.length ? done.reduce((a, x) => a + x.days, 0) / done.length : null, closed: done.length, win: done.length ? done.filter(x => x.ret > 0).length / done.length * 100 : null, avg: done.length ? done.reduce((s, x) => s + x.ret, 0) / done.length : null, recent: fw.slice(-15).reverse() },
    real: { n: real.length, win: real.length ? real.filter(x => x.ret > 0).length / real.length * 100 : null, avg: real.length ? real.reduce((s, x) => s + x.ret, 0) / real.length : null,
      byVerdict: Object.entries(real.reduce((m, x) => { (m[x.signal] ??= []).push(x); return m; }, {})).map(([k, v]) => ({ verdict: k, n: v.length, avg: v.reduce((s, x) => s + x.ret, 0) / v.length })) }, per };
}

const routes = {
  'GET /api/home': () => home(),
  'GET /api/market': (_, u) => { const f = u.searchParams.get('filter') || 'all', m = read('market', { rows: [] }); if (f !== 'short' && !FILTERS[f]) throw new Error('فیلتر نامعتبر');
    const rows = f === 'short' ? shortlist(m.rows) : apply(m.rows, f); const q = u.searchParams.get('q'); return { day: m.day, at: m.at, total: m.rows.length, filters: Object.fromEntries(Object.entries(FILTERS).map(([k, v]) => [k, v[0]])), rows: (q ? rows.filter(r => r.symbol.includes(q) || (r.name ?? '').includes(q)) : rows).slice(0, 200) }; },
  'GET /api/screener': () => { const m = read('market', { rows: [] }); return { day: m.day, total: m.rows.length, sectors: [...new Set(m.rows.map(r => r.sector))].sort((a, b) => a.localeCompare(b, 'fa')), fields: Object.fromEntries(Object.entries(FIELDS).map(([k, v]) => [k, { label: v.label, unit: v.unit }])), flags: FLAGS, presets: PRESETS, saved: read('screens', []) }; },
  'POST /api/screener/run': async req => { const m = read('market', { rows: [] }), r = runScreen(m.rows, await json(req)); return { day: m.day, total: r.total, rows: r.rows.map(x => ({ id: x.id, symbol: x.symbol, name: x.name, sector: x.sector, price: x.price, change: x.change, value: x.value, money: x.money, power: x.power, volRatio: x.volRatio, pe: x.pe })) }; },
  'POST /api/screener/save': async req => { const b = await json(req), name = String(b.name ?? '').trim().slice(0, 40); if (!name) throw new Error('نام لازم است'); const list = read('screens', []); if (list.length >= 20) throw new Error('حداکثر ۲۰ غربال ذخیره می‌شود'); write('screens', [...list, { id: crypto.randomUUID(), name, ...cleanScreen(b) }]); return { ok: true }; },
  'DELETE /api/screener/save': (_, u) => { write('screens', read('screens', []).filter(x => x.id !== u.searchParams.get('id'))); return { ok: true }; },
  'GET /api/search': async (_, u) => { const q = (u.searchParams.get('q') || '').trim(); if (q.length < 2) return []; const m = read('market', { rows: [] }).rows.filter(r => r.symbol.includes(q) || (r.name ?? '').includes(q)).slice(0, 12).map(r => ({ ins: r.id, symbol: r.symbol, name: r.name }));
    if (m.length) return m; return (await tseSearch(q)).slice(0, 12); },
  'GET /api/symbol': async (_, u) => { const ins = u.searchParams.get('ins'); if (!/^\d+$/.test(ins ?? '')) throw new Error('شناسه نامعتبر'); let it = symbolItem(ins);
    if (!it || Date.now() - it.updated > 6 * 3600e3) { const r = read('market', { rows: [] }).rows.find(x => x.id === ins); try { it = await loadSymbol(ins, r?.symbol ?? u.searchParams.get('symbol') ?? ins, r?.name ?? ''); } catch (e) { if (!it) throw e; } }
    return metrics(it); },
  'GET /api/compare': (_, u) => compare(u.searchParams.get('a'), u.searchParams.get('b')),
  'GET /api/news': (_, u) => news(u),
  'GET /api/social/trends': () => read('socialTrends', { list: [] }),
  'GET /api/rates': () => { const r = read('rates', { items: [] }), h = read('ratesHist', {}); return { at: r.at ?? null, items: r.items.map(i => ({ ...i, spark: (h[i.key] ?? []).slice(-60).map(x => x[1]) })) }; },
  'POST /api/import/upload': async (req, u) => { const kind = u.searchParams.get('kind'); if (!['trades', 'holdings'].includes(kind)) throw new Error('نوع نامعتبر');
    const sheets = readTable(await body(req, 15e6), u.searchParams.get('name') ?? '').filter(x => x.rows.length), token = crypto.randomUUID(); if (!sheets.length) throw new Error('فایل داده‌ای ندارد');
    for (const [k, v] of pending) if (Date.now() - v.at > 30 * 60e3) pending.delete(k); if (pending.size > 5) pending.delete(pending.keys().next().value); pending.set(token, { kind, sheets, at: Date.now() });
    sheets.forEach(x => { x.sum = detectSummary(x.rows); x.led = x.sum ? null : detectLedger(x.rows); });
    const info = sheets.map((x, i) => { const d = detect(x.rows); return { i, name: x.name, summary: !!x.sum, ledger: !!x.led, rows: x.rows.length, header: d.header, map: d.map, ok: d.ok, columns: (x.rows[d.header] ?? []).map(c => String(c ?? '')), preview: x.rows.slice(d.header + 1, d.header + 6).map(r => r.map(c => String(c ?? '').slice(0, 30))) }; });
    return { token, kind, sheets: info, chosen: Math.max(0, info.findIndex(x => x.ok || x.summary || x.ledger)) }; },
  'POST /api/import/preview': async req => runImport(await json(req, 2e6), false),
  'POST /api/import/commit': async req => runImport(await json(req, 2e6), true),
  'GET /api/behavior': () => { const priceOf = (k, sym) => rowFor(k, sym)?.price ?? symbolItem(k)?.price ?? null, sm = Object.values(read('summaries', {}));
    return { ...behavior(read('txs', []), { priceOf: k => priceOf(k), candlesOf: k => symbolItem(k)?.candles ?? null }), summary: sm.length ? summaryReport(sm, priceOf) : null }; },
  'GET /api/behavior-old': () => behavior(read('txs', []), { priceOf: k => read('market', { rows: [] }).rows.find(r => r.id === k)?.price ?? symbolItem(k)?.price ?? null, candlesOf: k => symbolItem(k)?.candles ?? null }),
  'GET /api/watch': () => read('watch', []),
  'POST /api/watch': async req => { const b = await json(req); if (!/^\d+$/.test(b.ins ?? '') || !b.symbol) throw new Error('نماد نامعتبر'); const w = read('watch', []); if (!w.some(x => x.ins === b.ins)) write('watch', [...w, { ins: b.ins, symbol: String(b.symbol).slice(0, 40), name: String(b.name ?? '').slice(0, 80) }]); return { ok: true }; },
  'DELETE /api/watch': (_, u) => { write('watch', read('watch', []).filter(x => x.ins !== u.searchParams.get('ins'))); return { ok: true }; },
  'GET /api/portfolio': () => { const txs = read('txs', []); return { positions: positions(), txs: [...txs].sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at), feePct: config().feePct }; },
  'POST /api/tx': async req => { const b = await json(req), txs = read('txs', []), qty = num(b.qty), price = num(b.price), fee = num(b.fee) ?? 0;
    if (!/^\d+$/.test(b.key ?? '') || !['buy', 'sell'].includes(b.side) || !(qty > 0) || !Number.isInteger(qty) || !(price > 0) || fee < 0 || !/^\d{4}-\d\d-\d\d$/.test(b.date ?? '')) throw new Error('اطلاعات معامله نامعتبر است');
    const t = { id: crypto.randomUUID(), key: b.key, symbol: String(b.symbol ?? '').slice(0, 40), side: b.side, qty, price, fee, date: b.date, at: Date.now() };
    if (portfolio([...txs, t]).errors.length) throw new Error('تعداد فروش از موجودی بیشتر است');
    write('txs', [...txs, t]); return { ok: true }; },
  'DELETE /api/tx': (_, u) => { const id = u.searchParams.get('id'), rest = read('txs', []).filter(t => t.id !== id); if (portfolio(rest).errors.length) throw new Error('حذف این معامله باعث ناسازگاری فروش‌های بعدی می‌شود'); write('txs', rest); return { ok: true }; },
  'POST /api/stop': async req => { const b = await json(req); if (!/^(\d+|x:\S{1,40})$/.test(b.key ?? '')) throw new Error('نامعتبر'); const s = read('stops', {}); s[b.key] = { ...s[b.key], stop: num(b.stop) || undefined, target: num(b.target) || undefined }; write('stops', s); return { ok: true }; },
  'GET /api/performance': () => performance(),
  'POST /api/refresh': async (_, u) => { const w = u.searchParams.get('what'), f = { market: refreshMarket, indices: refreshIndices, notices: refreshNotices, telegram: refreshTelegram, social: refreshSocial, feeds: refreshFeeds, rates: refreshRates, symbols: () => refreshSymbols(true) }[w];
    if (!f) { for (const x of [refreshMarket, refreshIndices, refreshNotices, refreshFeeds, refreshRates, refreshSocial, refreshTelegram]) await x(); await refreshSymbols(true); } else await f(); return read('status', {}); },
  'POST /api/notify/test': () => ({ ok: send_({ id: 1, title: 'بورس‌یار', text: 'اعلان آزمایشی: اگر این را می‌بینید، هشدارهای حد ضرر و سیگنال فروش به همین شکل می‌رسند.', high: false }), canNotify: canNotify() }),
  'GET /api/outbox': (_r, u) => outbox(Number(u.searchParams.get('after')) || 0),
  'GET /api/sectors': () => sectorTable(read('market', { rows: [] }).rows),
  'GET /api/sector': (_r, u) => {
    const name = u.searchParams.get('name') ?? '', rows = read('market', { rows: [] }).rows.filter(r => r.sector === name && r.value > 0), h = (sectorHistory().by.get(name) ?? []);
    return { sector: name, flow: flowState(h), series: h.map(x => ({ day: x.day, money: x.money, value: x.value, change: x.change })), symbols: rows.sort((a, b) => b.value - a.value).slice(0, 40).map(r => ({ id: r.id, symbol: r.symbol, price: r.price, change: r.change, value: r.value, money: r.money, power: r.power })) };
  },
  'GET /api/peers': (_r, u) => {
    const ins = u.searchParams.get('ins') ?? '', rows = read('market', { rows: [] }).rows, me = rows.find(r => r.id === ins); if (!me) return { sector: null, peers: [] };
    const peers = rows.filter(r => r.sector === me.sector && r.id !== ins && r.value > 0).sort((a, b) => b.value - a.value).slice(0, 14).map(r => ({ id: r.id, symbol: r.symbol, change: r.change }));
    return { sector: me.sector, me: { symbol: me.symbol, change: me.change }, flow: flowState(sectorHistory().by.get(me.sector) ?? []), peers };
  },
  'GET /api/nav': async (_r, u) => {
    const ins = u.searchParams.get('ins') ?? '', cfg = config(), me = read('market', { rows: [] }).rows.find(r => r.id === ins);
    if (!cfg.brsUrl) return { ok: false, error: 'کلید BrsApi در تنظیمات وارد نشده است' };
    if (!me) return { ok: false, error: 'نماد در بازار امروز پیدا نشد' };
    try {
      const n = await fetchNav(cfg.brsUrl, me.symbol), price = me.price;
      return { ok: true, ...n, price, premium: price && n.redeem ? (price / n.redeem - 1) * 100 : null, quota: navQuota().Nav ?? 0 };
    } catch (e) { return { ok: false, error: String(e.message).slice(0, 200) }; }
  },
  'GET /api/assembly': async (_r, u) => {
    const ins = u.searchParams.get('ins') ?? '', cfg = config(), me = read('market', { rows: [] }).rows.find(r => r.id === ins);
    if (!cfg.brsUrl) return { ok: false, error: 'کلید BrsApi در تنظیمات وارد نشده است' };
    if (!me) return { ok: false, error: 'نماد در بازار امروز پیدا نشد' };
    try { return { ok: true, ...(await fetchAssembly(cfg.brsUrl, me.symbol)), quota: navQuota().Symbol ?? 0 }; } catch (e) { return { ok: false, error: String(e.message).slice(0, 200) }; }
  },
  'GET /api/codal': async (_r, u) => {
    const ins = u.searchParams.get('ins') ?? '', cfg = config(), me = read('market', { rows: [] }).rows.find(r => r.id === ins);
    if (!cfg.brsUrl) return { ok: false, error: 'کلید BrsApi در تنظیمات وارد نشده است' };
    if (!me) return { ok: false, error: 'نماد در بازار امروز پیدا نشد' };
    try { return { ok: true, ...(await fetchCodal(cfg.brsUrl, me.symbol)) }; } catch (e) { return { ok: false, error: String(e.message).slice(0, 200) }; }
  },
  'GET /api/overview': () => {
    const m = read('market', { rows: [], day: null }), idx = read('indices', { list: [] }), hist = read('indicesHist', {}), days = Object.keys(hist).sort(), stocks = m.rows.filter(r => !r.sector.includes('صندوق') && r.value > 0);
    const MAIN = ['32097828799138957', '5798407779416661', '49579049405614711'], edges = [-4.5, -3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5, 4.5], bins = Array(edges.length + 1).fill(0);
    for (const r of stocks) { if (!Number.isFinite(r.change)) continue; let i = edges.findIndex(e => r.change < e); bins[i < 0 ? edges.length : i]++; }
    const withMoney = stocks.filter(r => r.money != null);
    return { day: m.day, histDays: days.length, bins, up: stocks.filter(r => r.change > 0).length, down: stocks.filter(r => r.change < 0).length, flat: stocks.filter(r => r.change === 0).length,
      buyQueues: stocks.filter(r => r.buyQueue).length, sellQueues: stocks.filter(r => r.sellQueue).length, hasQueues: stocks.some(r => r.buyQueue || r.sellQueue),
      value: stocks.reduce((a, r) => a + r.value, 0), money: withMoney.length ? withMoney.reduce((a, r) => a + r.money, 0) : null,
      indices: idx.list.map(x => ({ code: x.code, name: x.name, value: x.value, change: x.change, main: MAIN.includes(x.code) || /^شاخص (کل|هم.?وزن)/.test(x.name) || /فرابورس/.test(x.name), series: days.slice(-120).map(d => ({ day: d, v: hist[d]?.[x.code] })).filter(p => p.v != null) }))
        .sort((a, b) => (b.main - a.main)).slice(0, 24) };
  },
  'GET /api/flowboard': (_r, u) => { const r = u.searchParams.get('range') ?? 'today'; return flowBoard(read('market', { rows: [] }).rows, r === 'today' ? 'today' : Math.min(60, Math.max(1, parseInt(r, 10) || 5))); },
  'GET /api/funds': () => ({ day: read('market', { rows: [] }).day ?? null, ...fundBoard(read('market', { rows: [] }).rows) }),
  'GET /api/trend': () => {
    const pos = positions(), rows = read('market', { rows: [] }).rows, held = new Set(pos.flatMap(p => [p.key, p.ins])), cfg = config();
    const weak = pos.some(p => p.trend?.state === 'weak' || p.trend?.state === 'broken');
    return { positions: pos.map(p => ({ key: p.key, ins: p.ins, symbol: p.symbol, qty: p.qty, price: p.price, pnlPct: p.pnlPct, trend: p.trend })), candidates: weak ? candidates({ tracked: trackedList(40), held, rows, feePct: cfg.feePct }) : [], outcomes: trendOutcomes(), feePct: cfg.feePct };
  },
  'GET /api/monitor': () => monitorInfo(),
  'GET /api/status': () => read('status', {}),
  'GET /api/config': () => { const c = config(); return { ...Object.fromEntries(Object.entries(c).filter(([k]) => !SECRET.includes(k))), hasBrs: !!c.brsUrl, hasBale: !!c.baleToken, canNotify: canNotify() }; },
  'POST /api/config': async req => { const b = await json(req), c = config(), n = { ...c };
    for (const k of Object.keys(DEFAULT_CONFIG)) if (k in b) { if (SECRET.includes(k) && b[k] === '') continue; n[k] = typeof DEFAULT_CONFIG[k] === 'number' ? num(b[k]) ?? c[k] : typeof DEFAULT_CONFIG[k] === 'boolean' ? !!b[k] : String(b[k]).trim(); }
    if (feedList(n.feeds).some(f => !validFeed(f))) throw new Error('نشانی فید خبری نامعتبر است (فقط https)');
    if (n.ratesUrl && !validFeed(n.ratesUrl)) throw new Error('نشانی نرخ‌ها نامعتبر است (فقط https)');
    if (n.channels.split(/[\s,،]+/).filter(Boolean).some(c => !validChannel(c))) throw new Error('نام کانال تلگرام نامعتبر است (فقط نام کاربری، مثل C0dal724)');
    if (b.clearBrs) n.brsUrl = ''; if (b.clearBale) { n.baleToken = ''; n.baleChat = ''; }
    if (n.brsUrl) { const u = new URL(n.brsUrl); if (u.protocol !== 'https:' || !/(^|\.)brsapi\.ir$/i.test(u.hostname)) throw new Error('فقط نشانی https از brsapi.ir پذیرفته می‌شود'); }
    n.scaleOut1 = Math.min(90, Math.max(5, n.scaleOut1)); n.scaleOut2 = Math.min(90, Math.max(5, n.scaleOut2)); n.trendValueRatio = Math.min(1.2, Math.max(0.3, n.trendValueRatio));
    const hr = parseHolidays(n.holidays);
    if (hr.bad.length) throw new Error('تاریخ تعطیلی نامعتبر: ' + hr.bad.slice(0, 3).join('، '));
    write('config', n); applyHolidays(n.holidays); return { ok: true, holidays: hr.days.size }; },
  'GET /api/backups': () => listBackups(),
  'POST /api/backup': () => runBackup(),
  'POST /api/restore': async req => ({ restored: restore(await body(req)) }),
};

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x'), key = req.method + ' ' + u.pathname;
    const rip = req.socket.remoteAddress ?? '?', ip = /^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(rip) ? String(req.headers['x-forwarded-for'] ?? rip).split(',')[0].trim() : rip, host = req.headers.host ?? '';
    if (key === 'POST /api/login') {
      if (!PIN) return send(res, 200, { ok: true });
      const t = tries.get(ip) ?? { n: 0, until: 0 }; if (Date.now() < t.until) return send(res, 429, { error: 'تلاش زیاد؛ یک دقیقه بعد دوباره امتحان کنید' });
      const o = req.headers.origin; if (o && new URL(o).host !== host) return send(res, 403, { error: 'مجاز نیست' });
      const b = await json(req);
      if (same(crypto.createHmac('sha256', salt).update(String(b.pin ?? '')).digest('hex'), TOKEN)) { tries.delete(ip); const secure = req.headers['x-forwarded-proto'] === 'https' || req.socket.encrypted ? '; Secure' : ''; return send(res, 200, { ok: true }, undefined, { 'set-cookie': `by_s=${TOKEN}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000${secure}` }); }
      t.n++; if (t.n >= 5) { t.until = Date.now() + 60e3; t.n = 0; } tries.set(ip, t); return send(res, 401, { error: 'رمز اشتباه است' });
    }
    if (PIN && !authed(req) && !OPEN.has(u.pathname)) return u.pathname.startsWith('/api/') ? send(res, 401, { error: 'ورود لازم است' }) : send(res, 200, LOGIN, 'text/html; charset=utf-8', { 'x-by-login': '1' });
    // نوشتن: بدون رمز فقط از همین رایانه؛ با رمز فقط هم‌مبدأ (کوکی SameSite=Strict هم جلوی CSRF را می‌گیرد)
    if (req.method !== 'GET') { const h = req.headers.origin; const ok = PIN ? (!h || new URL(h).host === host) : (/^127\.0\.0\.1:\d+$|^localhost:\d+$/.test(host) && (!h || /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(h))); if (!ok) return send(res, 403, { error: 'مجاز نیست' }); }
    if (key === 'GET /api/backup/file') { const f = backupPath(u.searchParams.get('name') ?? ''); if (!f) return send(res, 404, { error: 'یافت نشد' }); return send(res, 200, fs.readFileSync(f), 'application/gzip', { 'content-disposition': `attachment; filename="${path.basename(f)}"` }); }
    const h = routes[key];
    if (h) return send(res, 200, await h(req, u));
    if (req.method !== 'GET') return send(res, 404, { error: 'یافت نشد' });
    let p = u.pathname === '/' ? '/index.html' : u.pathname; const file = p === '/lib/core.js' ? path.join(ROOT, 'lib/core.js') : path.join(PUB, path.normalize(p));
    if (!file.startsWith(PUB) && p !== '/lib/core.js') return send(res, 403, 'no', 'text/plain');
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, 'not found', 'text/plain');
    send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] ?? 'application/octet-stream');
  } catch (e) { send(res, 400, { error: String(e.message ?? e) }); }
});
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `پورت ${PORT} پر است؛ شاید برنامه از قبل باز است: http://${HOST}:${PORT}` : e.message); process.exit(1); });
server.listen(PORT, HOST, () => { console.log(`بورس‌یار آماده است: http://${HOST}:${PORT}${PIN ? '  (با رمز)' : ''}  (برای بستن، این پنجره را ببندید)`); startScheduler(); });
