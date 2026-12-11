import { normText } from './core.js';
import { SECTORS } from './sectors.js';
const T = process.env.TSETMC_BASE || 'https://cdn.tsetmc.com';
const MW = '/api/ClosingPrice/GetMarketWatch?market=0&' + Array.from({ length: 9 }, (_, i) => `paperTypes%5B${i}%5D=${i + 1}`).join('&') + '&showTraded=true&withBestLimits=true';
async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(45000), headers: { 'user-agent': 'Mozilla/5.0', accept: 'application/json' } });
  if (!r.ok) throw new Error('HTTP ' + r.status + ' از tsetmc');
  return r.json();
}
const n = v => { const x = Number(v); return Number.isFinite(x) ? x : null; };
// پول حقیقی، قدرت خریدار، P/E و صف خرید/فروش کل بازار؛ بدون کلید. ورودی‌ها همان دو پاسخ عمومی TSETMC هستند
export function parseTse(clientAll, mw) {
  const cl = clientAll?.clientTypeAllDto, list = mw?.marketwatch;
  if (!Array.isArray(cl) || !Array.isArray(list)) throw new Error('ساختار پاسخ TSETMC تغییر کرده است');
  const byIns = new Map(cl.filter(c => c?.insCode).map(c => [String(c.insCode), c]));
  const live = list.filter(m => m?.insCode && m.lva && m.qtj > 0 && m.pdv > 0);
  const active = cl.filter(c => c.buy_I_Volume > 0).length;
  if (active < 30) throw new Error('داده پول حقیقی خالی است (بازار تعطیل یا هنوز شروع نشده؟)');
  const enrich = new Map(), rows = [];
  for (const m of live) {
    const id = String(m.insCode), c = byIns.get(id), price = m.pdv, b0 = m.blDs?.[0] ?? {};
    const buyQ = b0.qmd > 0 && b0.pmd > 0 && b0.pmd >= m.pMax && !(b0.qmo > 0), sellQ = b0.qmo > 0 && b0.pmo > 0 && b0.pmo <= m.pMin && !(b0.qmd > 0);
    const pe = n(m.pe) > 0 ? n(m.pe) : m.eps > 0 ? price / m.eps : null;
    const power = c && c.buy_CountI > 0 && c.sell_CountI > 0 && c.buy_I_Volume > 0 && c.sell_I_Volume > 0 ? (c.buy_I_Volume / c.buy_CountI) / (c.sell_I_Volume / c.sell_CountI) : null;
    enrich.set(id, { pe, power, money: c ? (c.buy_I_Volume - c.sell_I_Volume) * price : null, buyQueue: buyQ, sellQueue: sellQ, queueValue: buyQ ? b0.qmd * b0.pmd : sellQ ? b0.qmo * b0.pmo : null });
    if (/^IRO[13]|^IRT/.test(m.insID) && m.pcl > 0 && m.py > 0) {
      const h = String(m.hEven ?? '').padStart(6, '0'), fund = /^IRT/.test(m.insID) || /^(صندوق|ص\.)/.test(normText(m.lvc));
      rows.push({ id, symbol: normText(m.lva), name: normText(m.lvc), sector: fund ? SECTORS['68'] ?? 'صندوق' : SECTORS[String(m.csv).trim()] ?? 'نامشخص', time: `${h.slice(0, 2)}:${h.slice(2, 4)}`,
        price: m.pcl, change: (m.pcl / m.py - 1) * 100, value: m.qtc, pe: null, power: null, money: null, volRatio: null, buyQueue: null, sellQueue: null });
    }
  }
  return { enrich, rows, matched: live.filter(m => byIns.has(String(m.insCode))).length, buyQueues: [...enrich.values()].filter(x => x.buyQueue).length, sellQueues: [...enrich.values()].filter(x => x.sellQueue).length };
}
export async function fetchTse() { const [a, b] = await Promise.all([getJson(T + '/api/ClientType/GetClientTypeAll'), getJson(T + MW)]); return parseTse(a, b); }
