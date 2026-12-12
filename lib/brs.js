// سرویس‌های کلیددار BrsApi. کلید از همان brsUrl ذخیره‌شده خوانده می‌شود و هیچ‌جا برگردانده نمی‌شود.
import { read, write } from './store.js';
import { tehran } from './time.js';
import { getJsonBig } from './fetchers.js';

const BASE = 'https://api.brsapi.ir/Tsetmc/';
// سقف روزانهٔ هر سرویس طبق پنل (AllSymbols/Index: ۱۰۰ و بقیه ۲۰)؛ دو درخواست برای راه‌اندازی دوباره کنار می‌ماند
const MAX = { Nav: 18, Candlestick: 18, History: 18, Symbol: 18, Codal: 18 };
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

// مجامع و اطلاعیه‌های مجمع از سرویس جامع نماد (assembly[]: title، date_title، date_send، date_publish، content)
export async function fetchAssembly(cfgUrl, symbol) {
  const key = keyOf(cfgUrl); if (!key) throw new Error('کلید BrsApi تنظیم نشده است');
  const k = 'asm:' + symbol, hit = cache.get(k); if (hit && Date.now() - hit.at < 6 * ttl) return hit.v;
  spend('Symbol');
  const j = first(await getJsonBig(`${BASE}Symbol.php?key=${encodeURIComponent(key)}&l18=${encodeURIComponent(symbol)}`)), list = Array.isArray(j?.assembly) ? j.assembly : [];
  if (!j || typeof j !== 'object') throw new Error('پاسخ جامع نماد ساختار انتظار‌شده را ندارد');
  const v = { symbol, items: list.slice(0, 8).map(a => ({ title: String(a.title ?? '').slice(0, 300), dateTitle: String(a.date_title ?? ''), dateSend: String(a.date_send ?? ''), datePublish: String(a.date_publish ?? ''), content: String(a.content ?? '').slice(0, 600) })),
    info: { board: j.m_board ?? null, sub: j.cs_sub ?? null, ff: j.ff ?? null, eps: j.eps ?? null, pe: j.pe ?? null, gpe: j.g_pe ?? null, ps: j.ps ?? null } };
  cache.set(k, { at: Date.now(), v }); return v;
}

// اطلاعیه‌های کدال (نسخهٔ ۲). همه با یک درخواست؛ دسته‌بندی از روی عنوان انجام می‌شود تا سقف روزانه خرج نشود.
export const codalKind = t => /صورت\s*(های\s*)?مالی|گزارش فعالیت|عملکرد/.test(t) ? 'fin' : /مجمع/.test(t) ? 'asm' : /افزایش سرمایه/.test(t) ? 'cap' : /تقسیم سود|سود نقدی/.test(t) ? 'div' : 'other';
const safeLink = u => { try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)codal\.ir$/.test(x.hostname) ? x.href : null; } catch { return null; } };
export async function fetchCodal(cfgUrl, symbol) {
  const key = keyOf(cfgUrl); if (!key) throw new Error('کلید BrsApi تنظیم نشده است');
  const k = 'codal:' + symbol, hit = cache.get(k); if (hit && Date.now() - hit.at < 2 * 3600e3) return hit.v;
  spend('Codal');
  const j = await getJsonBig(`https://api.brsapi.ir/Codal/v2/Announcement.php?key=${encodeURIComponent(key)}&l18=${encodeURIComponent(symbol)}`);
  if (!j || j.successful === false || !Array.isArray(j.data)) throw new Error(j?.message_error ? String(j.message_error).slice(0, 160) : 'پاسخ کدال ساختار انتظار‌شده را ندارد');
  const v = { symbol, total: Number(j.count_announcement) || j.data.length, account: j.account ? { today: j.account.usage_today, limit: j.account.usage_today_limit } : null,
    items: j.data.slice(0, 20).map(a => ({ no: String(a.tracing_no ?? ''), title: String(a.title ?? '').slice(0, 300), code: String(a.code ?? ''), kind: codalKind(String(a.title ?? '')), date: String(a.date_send ?? a.date_publish ?? ''), time: String(a.time_send ?? ''),
      link: safeLink(a.link), pdf: safeLink(a.link_pdf), excel: safeLink(a.link_excel), attach: safeLink(a.link_attachment) })) };
  cache.set(k, { at: Date.now(), v }); return v;
}
