import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { DIR, ROOT, read, write, listAll, forget } from './store.js';

const BK = process.env.BY_BACKUPS || path.join(ROOT, 'backups');
// این فایل‌ها حاوی کلید یا قابل بازسازی‌اند و در پشتیبان نمی‌روند
const SKIP = n => n === 'config' || n === 'status' || n.startsWith('sym/');
export const listBackups = () => fs.existsSync(BK) ? fs.readdirSync(BK).filter(f => /^backup-.*\.json\.gz$/.test(f)).sort().reverse().map(f => ({ name: f, size: fs.statSync(path.join(BK, f)).size })) : [];

export function makeSnapshot() {
  const data = {}; for (const n of listAll()) if (!SKIP(n)) data[n] = read(n, null);
  return { app: 'bourse-yar', version: 1, at: new Date().toISOString(), data };
}
async function sendBale(file, cfg) {
  const fd = new FormData(); fd.set('chat_id', cfg.baleChat);
  fd.set('document', new Blob([fs.readFileSync(file)]), path.basename(file)); fd.set('caption', 'پشتیبان بورس‌یار');
  const r = await fetch(`https://tapi.bale.ai/bot${cfg.baleToken}/sendDocument`, { method: 'POST', body: fd, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error('ارسال به بله ناموفق: HTTP ' + r.status);
}
export async function runBackup() {
  const cfg = { ...read('config', {}) }, snap = makeSnapshot(), name = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json.gz`;
  fs.mkdirSync(BK, { recursive: true });
  const file = path.join(BK, name); fs.writeFileSync(file, zlib.gzipSync(JSON.stringify(snap)));
  for (const f of listBackups().slice(30)) fs.rmSync(path.join(BK, f.name), { force: true });
  const notes = [];
  if (cfg.backupDir) { // هر پوشه‌ای، از جمله پوشه هم‌گام‌شده گوگل درایو، دراپ‌باکس یا فلش
    try { fs.mkdirSync(cfg.backupDir, { recursive: true }); fs.copyFileSync(file, path.join(cfg.backupDir, name)); notes.push('کپی در پوشه اضافه'); }
    catch (e) { notes.push('پوشه اضافه ناموفق: ' + e.message); }
  }
  if (cfg.baleToken && cfg.baleChat) { try { await sendBale(file, cfg); notes.push('ارسال به بله'); } catch (e) { notes.push(e.message); } }
  write('status', { ...read('status', {}), backup: { ok: true, name, size: fs.statSync(file).size, notes, at: Date.now() } });
  return { name, notes };
}
export function restore(buf) {
  let snap; try { snap = JSON.parse(zlib.gunzipSync(buf).toString()); } catch { try { snap = JSON.parse(buf.toString()); } catch { throw new Error('فایل پشتیبان معتبر نیست'); } }
  if (snap?.app !== 'bourse-yar' || typeof snap.data !== 'object') throw new Error('این فایل پشتیبان بورس‌یار نیست');
  let n = 0; for (const [k, v] of Object.entries(snap.data)) { if (SKIP(k) || !/^[\w/-]+$/.test(k) || k.includes('..')) continue; write(k, v); n++; }
  forget(); return n;
}
export const backupPath = name => /^backup-[\w.-]+\.json\.gz$/.test(name) && fs.existsSync(path.join(BK, name)) ? path.join(BK, name) : null;
