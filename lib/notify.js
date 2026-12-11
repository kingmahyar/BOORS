// اعلان اندروید از طریق Termux:API (دستور termux-notification). بدون آن، بی‌صدا غیرفعال است.
import { spawn, spawnSync } from 'node:child_process';
import { read, write } from './store.js';

const URL_BASE = `http://localhost:${process.env.PORT || 8765}/`;
const ANDROID = !!process.env.BY_ANDROID;   // نسخه مستقل APK: اعلان‌ها در صف می‌ماند و خود برنامه اندروید آن‌ها را نشان می‌دهد
let have = null;
export const canNotify = () => ANDROID || (have ??= (() => { try { return spawnSync('termux-notification', ['--help'], { stdio: 'ignore', timeout: 4000 }).status !== null; } catch { return false; } })());

// یک اعلان؛ id ثابت یعنی اعلان تکراری جایگزین قبلی می‌شود
export function send({ id, title, text, page = 'portfolio', high = true }) {
  if (!canNotify()) return false;
  if (ANDROID) {
    const o = read('outbox', { seq: 0, items: [] });
    o.seq += 1; o.items.push({ seq: o.seq, id: Number(id) || 0, title: String(title).slice(0, 80), text: String(text).slice(0, 300), page, high: !!high, at: Date.now() });
    o.items = o.items.slice(-50); write('outbox', o); return true;
  }
  const a = ['--id', String(id), '--title', String(title).slice(0, 80), '--content', String(text).slice(0, 300), '--group', 'bourse', '--action', `termux-open-url ${URL_BASE}#/${page}`];
  if (high) a.push('--priority', 'high', '--vibrate', '250,150,250');
  try { spawn('termux-notification', a, { stdio: 'ignore', detached: true }).unref(); return true; } catch { return false; }
}

const hash = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };

// هشدارهای مهم پرتفوی را (حد ضرر، نزدیک حد ضرر، سیگنال فروش، رسیدن به هدف) هر کدام روزی یک‌بار اعلان می‌کند
export function notifyAlerts(alerts, day, cfg, feed = null) {
  if (!cfg.notify || !canNotify()) return 0;
  const done = read('notified', {}), keep = Object.fromEntries(Object.entries(done).filter(([, d]) => d >= day.slice(0, 8) || d === day));
  let n = 0;
  for (const a of alerts) {
    const mine = a.level === 'bad' || a.level === 'warn' || a.level === 'good' && a.ins && /هدف/.test(a.title);
    if (/داده بازار تازه نیست/.test(a.title)) { const k0 = day + '|' + a.title; if (!keep[k0] && send({ id: 778, title: a.title, text: a.text, page: 'settings', high: false })) { keep[k0] = day; n++; } continue; }
    const buy = cfg.notifyBuy && /نامزد خرید/.test(a.title);
    if (!mine && !buy) continue;
    if (/یادآوری بارگذاری|روز از خرید|^پایش /.test(a.title)) continue;
    // با داده کهنه یا یخ‌زده هیچ هشدار قیمتی نمی‌دهیم؛ فقط خودِ هشدار کهنگی
    if (feed?.stale && !/داده بازار تازه نیست/.test(a.title)) continue;
    const k = day + '|' + a.title; if (keep[k]) continue;
    if (send({ id: hash(a.title) % 100000, title: a.title, text: a.text ?? '', page: buy ? 'market' : 'portfolio', high: a.level === 'bad' })) { keep[k] = day; n++; }
  }
  write('notified', keep);
  return n;
}

// صف اعلان‌ها برای برنامه اندروید (فقط از loopback خوانده می‌شود)
export const outbox = after => { const o = read('outbox', { seq: 0, items: [] }); return { max: o.seq, items: o.items.filter(x => x.seq > after) }; };
