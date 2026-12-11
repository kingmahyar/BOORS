// پایش پایش: ضربان، فاصله‌های قطع‌شدن در ساعت بازار، تازگی داده و تقویم تعطیلات
import { read, write } from './store.js';
import { tehran, setHolidays } from './time.js';
import { j2g } from './importer.js';

const M = () => read('monitor', { heartbeat: 0, gaps: [], cycles: [] });

// چند دقیقه از بازه [from, to] داخل ساعت باز بازار بوده است
export function openMinutesBetween(from, to, capMin = 7 * 24 * 60) {
  let n = 0, left = capMin;
  for (let t = Math.ceil(from / 60e3) * 60e3; t <= to && left-- > 0; t += 60e3) if (tehran(new Date(t)).open) n++;
  return n;
}

// هر دقیقه صدا زده می‌شود. اگر از ضربان قبلی ≥۵ دقیقه گذشته و ≥۱۰ دقیقه‌اش ساعت بازار بوده، یک «قطع» ثبت و برگردانده می‌شود
export function beat(now = Date.now()) {
  const m = M(); let gap = null;
  if (m.heartbeat && now - m.heartbeat > 5 * 60e3) {
    const missed = openMinutesBetween(m.heartbeat, now);
    if (missed >= 10) { gap = { from: m.heartbeat, to: now, minutes: Math.round((now - m.heartbeat) / 60e3), missed }; m.gaps = [gap, ...m.gaps].slice(0, 50); }
  }
  m.heartbeat = now; write('monitor', m); return gap;
}

export function recordCycle(c) { const m = M(); m.cycles = [...m.cycles, c].slice(-300); write('monitor', m); }

// حالت تازگی داده: فقط در ساعت بازار معنا دارد
export function feedState(now = Date.now()) {
  const t = tehran(new Date(now)), mk = read('market', {}), st = read('status', {}).market ?? {};
  if (!t.open) return { stale: false, open: false, reason: '' };
  const age = mk.at ? Math.round((now - mk.at) / 60e3) : null;
  if (age == null) return { stale: true, open: true, reason: 'هنوز داده‌ای دریافت نشده است.' };
  if (age > 25) return { stale: true, open: true, reason: `آخرین دریافت موفق ${age} دقیقه پیش بوده${st.ok === false ? ' (دریافت اخیر خطا داد)' : ''}.` };
  if ((mk.frozen ?? 0) >= 1) return { stale: true, open: true, reason: 'منبع داده بین دو دریافت پیاپی هیچ تغییری نکرده؛ احتمالاً داده «یخ‌زده» است.' };
  return { stale: false, open: true, reason: '' };
}

// امضای ساده داده بازار برای تشخیص یخ‌زدگی منبع
export const marketSig = rows => rows.length + ':' + Math.round(rows.reduce((s, r) => s + (r.value || 0), 0)) + ':' + Math.round(rows.reduce((s, r) => s + (r.price || 0), 0));

// «1405/09/20» یا «2026-12-11» در هر خط؛ تاریخ‌های نامعتبر نادیده گرفته می‌شوند
export function parseHolidays(text) {
  const out = new Set(), bad = [];
  for (const tok of String(text ?? '').split(/[\n,،؛;]+/).map(x => x.trim()).filter(Boolean)) {
    const f = tok.replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c));
    const m = f.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
    if (!m) { bad.push(tok); continue; }
    let [y, mo, d] = m.slice(1).map(Number);
    if (y < 1700) { const g = j2g(y, mo, d); [y, mo, d] = Array.isArray(g) ? g : [g.gy ?? g.y, g.gm ?? g.m, g.gd ?? g.d]; }
    if (mo < 1 || mo > 12 || d < 1 || d > 31) { bad.push(tok); continue; }
    out.add(`${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return { days: out, bad };
}
export const applyHolidays = text => { const r = parseHolidays(text); setHolidays(r.days); return r; };

export const monitorInfo = () => { const m = M(), mk = read('market', {}); return { heartbeat: m.heartbeat, gaps: m.gaps.slice(0, 10), cycles: m.cycles.slice(-30).reverse(), feed: feedState(), market: { at: mk.at ?? null, src: mk.src ?? null, frozen: mk.frozen ?? 0 } }; };
