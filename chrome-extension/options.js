import { getBase, fetchHome, DEFAULT_BASE } from './common.js';
const u = document.getElementById('u'), r = document.getElementById('r');
u.value = await getBase();
document.getElementById('s').onclick = async () => {
  let url; try { url = new URL(u.value.trim() || DEFAULT_BASE); if (!/^https?:$/.test(url.protocol)) throw 0; } catch { r.textContent = 'نشانی نامعتبر است.'; return; }
  const origin = url.origin + '/*';
  if (!/^(127\.0\.0\.1|localhost)$/.test(url.hostname)) {
    if (url.protocol === 'http:') { r.textContent = 'برای سرور غیرمحلی فقط https پذیرفته می‌شود.'; return; }
    const ok = await chrome.permissions.request({ origins: [origin] });
    if (!ok) { r.textContent = 'اجازه دسترسی به این نشانی داده نشد.'; return; }
  }
  await chrome.storage.local.set({ base: url.origin });
  const x = await fetchHome();
  r.textContent = x.state === 'ok' ? 'ذخیره شد و اتصال برقرار است ✓' : x.state === 'login' ? 'ذخیره شد؛ برنامه را یک بار در تب باز کنید و وارد شوید.' : 'ذخیره شد، اما به سرور وصل نشد (برنامه روشن است؟).';
  chrome.runtime.sendMessage('poll');
};
