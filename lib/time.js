// بازار ایران شنبه تا چهارشنبه باز است؛ تعطیلات رسمی را کاربر در تنظیمات می‌دهد
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], z = n => String(n).padStart(2, '0');
const FMT = (() => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); } catch { return null; } })();
let holidays = new Set();
export const setHolidays = s => { holidays = s; };
function parts(d) {
  if (FMT) return Object.fromEntries(FMT.formatToParts(d).map(x => [x.type, x.value]));
  // ICU بدون منطقه زمانی (برخی ساخت‌های اندروید): ایران ساعت تابستانی ندارد، یعنی UTC+3:30 ثابت
  const t = new Date(d.getTime() + 210 * 60e3);
  return { year: t.getUTCFullYear(), month: z(t.getUTCMonth() + 1), day: z(t.getUTCDate()), weekday: DAYS[t.getUTCDay()], hour: z(t.getUTCHours()), minute: z(t.getUTCMinutes()) };
}
export function tehran(d = new Date()) {
  const p = parts(d), wd = DAYS.indexOf(p.weekday), min = +p.hour * 60 + +p.minute, day = `${p.year}-${p.month}-${p.day}`;
  const holiday = holidays.has(day), trading = wd !== 4 && wd !== 5 && !holiday;
  return { day, wd, min, trading, holiday, open: trading && min >= 525 && min <= 780 };
}
