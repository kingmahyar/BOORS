import crypto from 'node:crypto';
import { normText } from './core.js';
import { ent } from './telegram.js';
const TEST = process.env.BY_TEST === '1';
export const DEFAULT_FEEDS = process.env.FEEDS_DEFAULT ?? 'https://donya-e-eqtesad.com/feeds/';
export const feedList = s => String(s ?? '').split(/\s+/).filter(Boolean);
export const validFeed = u => { try { const x = new URL(u); return x.protocol === 'https:' || (TEST && x.protocol === 'http:'); } catch { return false; } };
const get = (x, tag) => { const m = x.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i')); return m ? m[1].replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '') : ''; };
const plain = s => ent(ent(s).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
// RSS و Atom؛ داده بیرونی غیرقابل‌اعتماد است، فقط متن ساده و پیوند https نگه داشته می‌شود
export function parseFeed(xml, src) {
  const out = [];
  for (const it of xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? []) {
    const title = normText(plain(get(it, 'title'))).slice(0, 300);
    let link = plain(get(it, 'link')) || it.match(/<link[^>]*href="([^"]+)"/i)?.[1] || '';
    link = ent(link).trim(); if (!/^https:\/\//i.test(link)) link = '';
    const when = Date.parse(get(it, 'pubDate') || get(it, 'published') || get(it, 'updated') || get(it, 'dc:date'));
    const text = normText(plain(get(it, 'description') || get(it, 'summary') || get(it, 'content:encoded'))).slice(0, 700);
    const cats = [...it.matchAll(/<category[^>]*?(?:term="([^"]+)")?[^>]*>([^<]*)<\/category>|<category[^>]*term="([^"]+)"[^>]*\/>/gi)].map(m => normText(plain(m[1] || m[2] || m[3] || ''))).filter(Boolean).slice(0, 4);
    if (!title || isNaN(when)) continue;
    out.push({ id: 'rss:' + crypto.createHash('sha1').update(link || title).digest('hex').slice(0, 16), src, at: new Date(when).toISOString(), title, text: text === title ? '' : text, link, cats });
  }
  return out;
}
export async function fetchFeed(url) {
  if (!validFeed(url)) throw new Error('نشانی فید نامعتبر است (فقط https)');
  const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'Mozilla/5.0', accept: 'application/rss+xml, application/xml, text/xml, */*' } });
  if (!r.ok) throw new Error(`HTTP ${r.status} از ${new URL(url).hostname}`);
  const list = parseFeed((await r.text()).slice(0, 3e6), new URL(url).hostname.replace(/^www\./, ''));
  if (!list.length) throw new Error('خبری در فید نبود یا قالب آن RSS/Atom نیست: ' + new URL(url).hostname);
  return list;
}
// تشخیص نماد در متن: هشتگ صریح همیشه، و نام نماد به‌صورت کلمه کامل (نه کلمه‌های رایج که اتفاقاً نماد هم هستند)
const COMMON = new Set(['خودرو', 'فولاد', 'کاشی', 'سیمان', 'دارو', 'برق', 'شیمی', 'نفت', 'طلا', 'بانک', 'بورس', 'بیمه', 'قند', 'شکر', 'روغن', 'کشت', 'حمل', 'ساخت', 'پتروشیمی', 'سرمایه', 'گذاری', 'صنعت', 'معدن', 'مس', 'سنگ', 'آهن']);
export function detectTags(text, bySym) {
  const found = new Map(), norm = normText(text);
  for (const t of norm.match(/#[A-Za-z0-9_\u0621-\u063A\u0641-\u064A\u0660-\u0669\u066E-\u06D3\u06F0-\u06FF]{2,40}/g) ?? []) { const s = t.slice(1).replace(/_/g, ' '), r = bySym.get(flat(s)); found.set(flat(s), { tag: s, ins: r?.id ?? null, symbol: r?.symbol ?? null }); }
  for (const w of norm.split(/[^A-Za-z0-9\u0621-\u063A\u0641-\u064A\u0660-\u0669\u066E-\u06D3\u06F0-\u06FF]+/)) { const f = flat(w); if (f.length < 3 || COMMON.has(f) || found.has(f)) continue; const r = bySym.get(f); if (r) found.set(f, { tag: r.symbol, ins: r.id, symbol: r.symbol }); }
  return [...found.values()];
}
export const flat = s => String(s).replace(/[\s_‌]/g, '');
