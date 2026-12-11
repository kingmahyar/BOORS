import { fetchHome, getBase } from './common.js';

const SEEN = 'seen';   // { 'YYYY-MM-DD|title': 1 } : هر هشدار در روز فقط یک بار اعلان می‌شود
const wanted = a => !/^پایش/.test(a.title) && (a.level === 'bad' || a.level === 'warn' || (a.level === 'good' && /هدف/.test(a.title)));

async function badge(text, color) {
  await chrome.action.setBadgeText({ text });
  if (text) await chrome.action.setBadgeBackgroundColor({ color });
}

async function poll() {
  const r = await fetchHome();
  await chrome.storage.local.set({ last: { state: r.state, at: Date.now(), home: r.home ? { alerts: r.home.alerts, stale: r.home.stale, now: r.home.now } : null } });
  if (r.state === 'login') return badge('!', '#e08a00');
  if (r.state !== 'ok') return badge('×', '#8a94a6');
  const h = r.home, day = h.now?.day ?? '';
  const alerts = h.alerts ?? [];
  const bad = alerts.filter(a => a.level === 'bad').length, warn = alerts.filter(a => a.level === 'warn').length;
  await badge(bad ? String(bad) : warn ? String(warn) : '', bad ? '#d63c3c' : '#e08a00');
  // وقتی داده بازار تازه نیست، هشدار قیمتی نده (همان قاعده سرور)
  const stale = alerts.some(a => a.title === 'داده بازار تازه نیست');
  const { [SEEN]: seen = {} } = await chrome.storage.local.get(SEEN);
  const keep = {}; for (const k of Object.keys(seen)) if (k.startsWith(day + '|')) keep[k] = 1;
  for (const a of alerts.filter(wanted)) {
    if (stale && a.title !== 'داده بازار تازه نیست') continue;
    const key = day + '|' + a.title;
    if (keep[key]) continue;
    keep[key] = 1;
    chrome.notifications.create('by-' + Math.abs([...key].reduce((s, c) => (s * 31 + c.charCodeAt(0)) | 0, 7)), {
      type: 'basic', iconUrl: 'icon-128.png', title: a.title, message: a.text || '', priority: a.level === 'bad' ? 2 : 1, requireInteraction: a.level === 'bad',
    });
  }
  await chrome.storage.local.set({ [SEEN]: keep });
}

function schedule() { chrome.alarms.create('poll', { periodInMinutes: 1, delayInMinutes: 0.1 }); }
chrome.runtime.onInstalled.addListener(() => { schedule(); poll(); });
chrome.runtime.onStartup.addListener(() => { schedule(); poll(); });
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'poll') poll(); });
chrome.notifications.onClicked.addListener(async id => { chrome.notifications.clear(id); chrome.tabs.create({ url: (await getBase()) + '/#/home' }); });
chrome.runtime.onMessage.addListener((m, _s, reply) => { if (m === 'poll') poll().then(() => reply(true)); return true; });
