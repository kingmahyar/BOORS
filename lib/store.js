import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const DIR = process.env.BY_DATA || path.join(ROOT, 'data');
fs.mkdirSync(DIR, { recursive: true });
const cache = new Map();
const file = name => { const f = path.join(DIR, name + '.json'); if (!f.startsWith(DIR)) throw new Error('bad name'); return f; };
export function read(name, def) {
  if (cache.has(name)) return cache.get(name);
  let v = def;
  try { v = JSON.parse(fs.readFileSync(file(name), 'utf8')); } catch {}
  cache.set(name, v); return v;
}
// نوشتن اتمی: اول فایل موقت، بعد جایگزینی؛ قطع برق فایل نیمه‌کاره نمی‌گذارد
export function write(name, v) {
  cache.set(name, v);
  const f = file(name); fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + '.tmp', JSON.stringify(v)); fs.renameSync(f + '.tmp', f);
}
export const forget = () => cache.clear();
export function listAll(dir = DIR, base = '') {
  const out = [];
  for (const e of fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) {
    const rel = base ? base + '/' + e.name : e.name;
    if (e.isDirectory()) out.push(...listAll(path.join(dir, e.name), rel));
    else if (e.name.endsWith('.json')) out.push(rel.slice(0, -5));
  }
  return out;
}
