// نقطه ورود نسخهٔ APK: خطاهای راه‌اندازی را در فایل node.log می‌نویسد و اجازه نمی‌دهد خطا کل برنامهٔ اندروید را ببندد.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const LOG = path.join(path.dirname(process.env.BY_DATA || '.'), 'node.log');
const log = (...a) => { try { fs.appendFileSync(LOG, new Date().toISOString().slice(11, 19) + ' ' + a.map(x => x?.stack || String(x)).join(' ') + '\n'); } catch { /* ignore */ } };
try { fs.writeFileSync(LOG, ''); } catch { /* ignore */ }
log('node', process.version, process.arch, 'cwd=' + (() => { try { return process.cwd(); } catch (e) { return 'ERR ' + e.message; } })());

// بعضی تابع‌های os روی اندروید استثنا می‌دهند
const safe = { userInfo: () => ({ username: 'app', uid: 0, gid: 0, shell: null, homedir: process.env.HOME || '/' }), networkInterfaces: () => ({}), cpus: () => [] };
for (const k of Object.keys(safe)) { const f = os[k]; os[k] = (...a) => { try { return f.apply(os, a); } catch (e) { log('os.' + k, e.message); return safe[k](); } }; }

process.on('uncaughtException', e => log('uncaughtException', e));
process.on('unhandledRejection', e => log('unhandledRejection', e));
process.exit = c => log('process.exit(' + c + ') نادیده گرفته شد', new Error().stack.split('\n').slice(1, 4).join(' | '));

try { await import('./server.js'); log('server.js loaded'); } catch (e) { log('IMPORT FAIL', e); }
setTimeout(() => {
  http.get('http://127.0.0.1:' + (process.env.PORT || 8765) + '/api/status', r => { log('self-check HTTP', r.statusCode); r.resume(); }).on('error', e => log('self-check FAIL', e.message));
}, 4000);
