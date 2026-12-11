// کمک‌های مشترک: خواندن نشانی سرور و گرفتن خلاصه از /api/home
export const DEFAULT_BASE = 'http://127.0.0.1:3000';
export async function getBase() {
  const { base } = await chrome.storage.local.get('base');
  return String(base || DEFAULT_BASE).replace(/\/+$/, '');
}
export async function fetchHome() {
  const base = await getBase();
  let r;
  try { r = await fetch(base + '/api/home', { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(8000) }); }
  catch { return { state: 'offline', base }; }
  if (r.status === 401 || r.headers.get('x-by-login')) return { state: 'login', base };
  if (!r.ok) return { state: 'error', base, status: r.status };
  try { return { state: 'ok', base, home: await r.json() }; } catch { return { state: 'error', base }; }
}
