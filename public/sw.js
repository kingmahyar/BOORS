// سرویس‌ورکر: پوسته برنامه آفلاین باز می‌شود و آخرین پاسخ هر صفحه داده در دستگاه می‌ماند
const V = 'by-v2.3', SHELL = ['/', '/app.js', '/ui.js', '/style.css', '/theme2.css', '/lib/core.js', '/manifest.webmanifest', '/icon-192.png', '/cover.js'];
const SKIP = /^\/api\/(backup|backups|config|restore|import)/; // داده حساس یا حجیم در حافظه پنهان نمی‌رود
addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => skipWaiting())); });
addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => clients.claim())); });
const good = r => r && r.ok && !r.headers.get('x-by-login'); // صفحه ورود هرگز ذخیره نشود
addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith('/api/')) {
    if (SKIP.test(u.pathname)) return;
    e.respondWith((async () => { const c = await caches.open(V); try { const n = await fetch(r); if (good(n)) c.put(r, n.clone()); return n; } catch { const h = await c.match(r); return h ? new Response(h.body, { status: h.status, headers: [...h.headers, ['x-by-cache', '1']] }) : new Response(JSON.stringify({ error: 'آفلاین هستید و این داده هنوز ذخیره نشده' }), { status: 503, headers: { 'content-type': 'application/json; charset=utf-8' } }); } })());
    return;
  }
  e.respondWith((async () => { const c = await caches.open(V), h = await c.match(r, { ignoreSearch: true }), n = fetch(r).then(x => { if (good(x)) c.put(r, x.clone()); return x; }).catch(() => null);
    return h ?? (await n) ?? (r.mode === 'navigate' ? await c.match('/') : null) ?? new Response('آفلاین', { status: 503 }); })());
});
