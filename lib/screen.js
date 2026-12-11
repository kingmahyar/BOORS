// فیلتر کل بازار: ساختار BrsApi و کمان‌دار
import { SECTORS } from './sectors.js';
import { normText } from './core.js';
// کمان‌دار حقیقی/حقوقی، صف و P/E ندارد؛ این‌ها خالی می‌مانند. اختیار و حق تقدم حذف می‌شوند.
export function parseKamandar(list) {
  if (!Array.isArray(list)) throw new Error('ساختار پاسخ کمان‌دار تغییر کرده است');
  const live = list.filter(r => r && ['stock','fund','other'].includes(r.assetType) && r.volume > 0 && r.closing > 0 && r.prevClose > 0
    && (r.assetType === 'fund' || (r.sector && r.sector !== '69' && !String(r.isin).startsWith('IRB'))));
  const session = Math.max(...live.map(r => r.sessionDeven));
  const rows = live.filter(r => r.sessionDeven === session).map(r => {
    const h = String(r.lastTradeHeven ?? '').padStart(6, '0');
    const sector = r.assetType === 'fund' || r.sector === '68' ? SECTORS['68'] ?? 'صندوق' : SECTORS[r.sector] ?? 'نامشخص';
    return { id: String(r.insCode), symbol: normText(r.symbol), name: normText(r.name), sector, time: `${h.slice(0,2)}:${h.slice(2,4)}`,
      price: r.closing, change: (r.closing / r.prevClose - 1) * 100, value: r.value, pe: null, power: null, money: null, volRatio: null, buyQueue: null, sellQueue: null };
  });
  if (!rows.length) throw new Error('هیچ نماد معامله‌شده‌ای در پاسخ نبود');
  const d = String(session);
  return { rows, day: `${d.slice(0,4)}-${d.slice(4,6)}-${d.slice(6)}` };
}
export function parseMarket(list) {
  if (!Array.isArray(list)) throw new Error('پاسخ، فهرست نمادها نیست (کلید یا نشانی را بررسی کنید)');
  const rows = list.filter(r => r && r.l18 && r.tvol > 0).map(r => {
    const power = r.Buy_CountI > 0 && r.Sell_CountI > 0 && r.Sell_I_Volume > 0
      ? (r.Buy_I_Volume / r.Buy_CountI) / (r.Sell_I_Volume / r.Sell_CountI) : null;
    return { id: typeof r.id === 'string' || Number.isSafeInteger(r.id) ? String(r.id) : null, symbol: String(r.l18), name: String(r.l30), sector: String(r.cs), time: String(r.time),
      price: r.pc, change: r.pcp, value: r.tval, pe: r.pe, power,
      money: (r.Buy_I_Volume - r.Sell_I_Volume) * r.pc,
      volRatio: r.bvol > 1 ? r.tvol / r.bvol : null,
      buyQueue: r.qd1 > 0 && r.pd1 === r.tmax, sellQueue: r.qo1 > 0 && r.po1 === r.tmin };
  });
  if (!rows.length) throw new Error('هیچ نماد معامله‌شده‌ای در پاسخ نبود');
  return rows;
}
export const FILTERS = {
  all: ['همه (بر اساس ارزش معاملات)', () => true, 'value'],
  money: ['ورود پول حقیقی', r => r.money > 0, 'money'],
  power: ['قدرت خریدار حداقل ۲', r => r.power >= 2, 'power'],
  volume: ['حجم حداقل ۳ برابر حجم مبنا', r => r.volRatio >= 3, 'volRatio'],
  buyQueue: ['صف خرید', r => r.buyQueue, 'value'],
  sellQueue: ['صف فروش', r => r.sellQueue, 'value']
};
export const apply = (rows, id) => { const [, test, by] = FILTERS[id]; return rows.filter(test).sort((a, b) => (b[by] ?? 0) - (a[by] ?? 0)); };
