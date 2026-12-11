import { normText } from './core.js';
const BASE = process.env.TELEGRAM_BASE || 'https://t.me';
export const validChannel = c => /^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(c);
export const ent = s => s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => {
  const t = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[e.toLowerCase()]; if (t) return t;
  const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; });
export const hashtags = text => [...new Set((text.match(/#[A-Za-z0-9_\u0621-\u063A\u0641-\u064A\u0660-\u0669\u066E-\u06D3\u06F0-\u06FF\u200c]{2,40}/g) ?? []).map(t => normText(t.slice(1)).replace(/_/g, ' ')))];
// صفحه پیش‌نمایش عمومی t.me/s/نام_کانال؛ داده غیرقابل‌اعتماد است و فقط متن ساده نگه داشته می‌شود
export function parseChannel(html, ch) {
  const out = [];
  for (const blk of html.split(/(?=<div class="tgme_widget_message_wrap)/)) {
    const post = blk.match(/data-post="([A-Za-z0-9_]+)\/(\d+)"/); if (!post || post[1].toLowerCase() !== ch.toLowerCase()) continue;
    const m = blk.match(/<div class="tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/); if (!m) continue;
    const text = ent(m[1].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/\n{3,}/g, '\n\n').trim().slice(0, 1500);
    const at = blk.match(/<time[^>]*datetime="([^"]+)"/)?.[1];
    if (text && at && !isNaN(Date.parse(at))) out.push({ id: `${ch}/${post[2]}`, ch, n: +post[2], at: new Date(at).toISOString(), text, tags: hashtags(text) });
  }
  return out;
}
export async function fetchChannel(ch) {
  if (!validChannel(ch)) throw new Error('نام کانال نامعتبر است');
  const r = await fetch(`${BASE}/s/${ch}`, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'Mozilla/5.0' } });
  if (!r.ok) throw new Error(`HTTP ${r.status} از تلگرام (فیلتر بودن؟)`);
  const list = parseChannel(await r.text(), ch);
  if (!list.length) throw new Error('پیامی پیدا نشد؛ کانال عمومی نیست یا ساختار صفحه تغییر کرده');
  return list;
}
