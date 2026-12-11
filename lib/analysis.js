import { analyst } from './engine.js';
import { summary } from './ta.js';
export function metrics(item) {
  const s = summary(item), a = analyst(item), c = item.candles, l = c.at(-1), eps = parseFloat(item.eps?.estimatedEPS);
  const ret = n => c.length > n ? (l.close / c.at(-1 - n).close - 1) * 100 : null;
  return { ins: item.ins, symbol: item.symbol, name: item.name, price: item.price, change: item.change, day: l.day, updated: item.updated,
    ret5: ret(5), ret20: ret(20), ret60: ret(60), rsi: s.rsi, sma20: s.sma20, sma50: s.sma50, volRatio: s.volumeRatio,
    power: s.client?.power ?? null, net: s.client?.netVolume ?? null, pe: eps > 0 ? item.price / eps : null,
    support: a.lv.support?.price ?? null, supportTouches: a.lv.support?.touches ?? null, resistance: a.lv.resistance?.price ?? null, resistanceTouches: a.lv.resistance?.touches ?? null,
    dS: a.dS, dR: a.dR, risk: a.risk, state: a.state, buyScore: a.buy.score, sellScore: a.sell.score, pros: a.buy.pros, cons: a.buy.cons, sellReasons: a.sell.reasons, text: a.text,
    candles: c.slice(-120).map(k => [k.day, k.open, k.high, k.low, k.close]) };
}
