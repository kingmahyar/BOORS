import { fetchHome, getBase } from './common.js';
const $ = id => document.getElementById(id), fa = n => Number(n).toLocaleString('fa-IR', { maximumFractionDigits: 2 });
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const card = (title, ...kids) => { const c = mk('div', 'card'); c.append(mk('h4', '', title), ...kids); return c; };
const toman = r => fa(Math.round(r / 10));   // داخل برنامه ریال است، نمایش تومان

async function render() {
  const m = $('m'); m.replaceChildren(mk('p', 'mut', 'در حال بارگذاری…'));
  const r = await fetchHome(), base = r.base;
  const st = $('st');
  if (r.state !== 'ok') {
    st.textContent = r.state === 'login' ? 'نیازمند ورود' : 'قطع';
    const msg = r.state === 'login' ? 'برای ادامه باید یک بار در برنامه وارد شوید (PIN).' : r.state === 'offline' ? 'به سرور وصل نشد: ' + base + '\nمطمئن شوید برنامه روشن است و نشانی در تنظیمات درست است.' : 'پاسخ نامعتبر از سرور.';
    m.replaceChildren(card('وضعیت', mk('p', '', msg)));
    return;
  }
  const h = r.home, out = [];
  st.textContent = h.now?.open ? 'بازار باز' : 'بازار بسته';
  const al = h.alerts ?? [];
  const alc = card('هشدارها' + (al.length ? ' (' + fa(al.length) + ')' : ''));
  if (!al.length) alc.append(mk('div', 'mut', 'هشدار فعالی نیست.'));
  for (const a of al.slice(0, 6)) { const d = mk('div', 'al ' + (a.level ?? '')); d.append(mk('b', '', a.title), mk('span', '', a.text ?? '')); alc.append(d); }
  out.push(alc);
  if (h.indices?.length) {
    const c = card('شاخص‌ها');
    for (const x of h.indices.slice(0, 3)) { const row = mk('div', 'row'), p = x.pct ?? x.change ?? null; row.append(mk('span', '', x.name), mk('span', p == null ? 'mut' : p >= 0 ? 'up' : 'dn', p == null ? '—' : (p > 0 ? '+' : '') + fa(p) + '٪')); c.append(row); }
    out.push(c);
  }
  const pf = h.portfolio;
  if (pf?.positions?.length) {
    const c = card('پرتفوی'), row = mk('div', 'row'), pnl = pf.pnl ?? 0;
    row.append(mk('span', '', fa(pf.positions.length) + ' پوزیشن'), mk('span', pnl >= 0 ? 'up' : 'dn', (pnl > 0 ? '+' : '') + toman(pnl) + ' تومان'));
    c.append(row); out.push(c);
  }
  if (h.stale) out.push(card('تازگی داده', mk('div', 'mut', 'داده بازار قدیمی است؛ عددها را قطعی نگیرید.')));
  m.replaceChildren(...out);
}
$('rf').onclick = async () => { await chrome.runtime.sendMessage('poll'); render(); };
$('open').onclick = async () => chrome.tabs.create({ url: (await getBase()) + '/#/home' });
$('win').onclick = async () => chrome.windows.create({ url: (await getBase()) + '/#/home', type: 'popup', width: 430, height: 820 });
$('opt').onclick = e => { e.preventDefault(); chrome.runtime.openOptionsPage(); };
render();
