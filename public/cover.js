// جلد برنامه: هر بار که برنامه تازه باز می‌شود یک‌بار نشان داده می‌شود (با لمس یا بعد از چند ثانیه بسته می‌شود).
(function () {
  var c = document.getElementById('cover');
  if (!c) return;
  var skip = false;
  try { skip = sessionStorage.getItem('by-cover') === '1'; } catch (e) { }
  var h = location.hash || '';
  if (skip || (h && h !== '#' && h !== '#/' && h !== '#/home')) { c.remove(); return; }   // لینک مستقیم اعلان‌ها جلد را رد می‌کند
  document.documentElement.classList.add('cv-open');
  var closed = false;
  function close() {
    if (closed) return; closed = true;
    try { sessionStorage.setItem('by-cover', '1'); } catch (e) { }
    c.classList.add('out');
    document.documentElement.classList.remove('cv-open');
    setTimeout(function () { c.remove(); }, 500);
  }
  c.addEventListener('click', close);
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') close(); });
  setTimeout(close, 7000);
})();
