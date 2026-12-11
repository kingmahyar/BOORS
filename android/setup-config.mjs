// تنظیم پوشه پشتیبان اضافه روی حافظه گوشی (فقط اگر کاربر قبلاً چیزی نگذاشته باشد)
import { read, write } from '../lib/store.js';
const c = read('config', {});
if (!c.backupDir) { write('config', { ...c, backupDir: process.argv[2] }); console.log('Backup folder set to', process.argv[2]); }
