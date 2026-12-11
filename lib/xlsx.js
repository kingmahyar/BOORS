// خواندن xlsx و csv بدون هیچ وابستگی. ورودی غیرقابل‌اعتماد است: سقف حجم، فقط متن سلول‌ها
import zlib from 'node:zlib';
const MAXOUT = 40e6;
const ent = s => s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()] ?? (() => { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; })()));
function unzip(buf) {
  let e = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65600); i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('فایل xlsx معتبر نیست');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); const files = new Map();
  for (let k = 0; k < n && p + 46 <= buf.length && buf.readUInt32LE(p) === 0x02014b50; k++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl); p += 46 + nl + el + cl;
    if (!/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(name)) continue;
    if (buf.readUInt32LE(off) !== 0x04034b50) continue;
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), raw = buf.subarray(start, start + csize);
    files.set(name, method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: MAXOUT }) : null);
  }
  return files;
}
const colIdx = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
const text = x => ent((x.match(/<t[^>]*>([\s\S]*?)<\/t>/g) ?? []).map(t => t.replace(/<[^>]+>/g, '')).join(''));
function readXlsx(buf) {
  const f = unzip(buf), txt = n => (f.get(n)?.toString('utf8') ?? '').replace(/<(\/?)[A-Za-z][\w.-]*:(?=[A-Za-z])/g, '<$1');
  const shared = (txt('xl/sharedStrings.xml').match(/<si[\s>][\s\S]*?<\/si>/g) ?? []).map(text);
  const rels = Object.fromEntries([...txt('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map(m => [m[0].match(/\bId="([^"]+)"/)?.[1], m[0].match(/\bTarget="([^"]+)"/)?.[1]]));
  const sheets = [];
  for (const m of txt('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)) {
    const name = ent(m[0].match(/\bname="([^"]*)"/)?.[1] ?? 'Sheet'), rid = m[0].match(/\br:id="([^"]+)"/)?.[1];
    const target = (rels[rid] ?? '').replace(/^\/?(xl\/)?/, ''), xml = txt('xl/' + target); if (!xml) continue;
    const rows = []; let cells = 0;
    for (const r of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const row = [];
      for (const c of r[1].matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        if (++cells > 400000) throw new Error('فایل بیش از حد بزرگ است');
        const ref = c[1].match(/\br="([A-Z]+\d+)"/)?.[1], t = c[1].match(/\bt="(\w+)"/)?.[1]; if (!ref) continue;
        const v = c[2]?.match(/<v>([\s\S]*?)<\/v>/)?.[1]; let val = '';
        if (t === 's') val = shared[+v] ?? ''; else if (t === 'inlineStr') val = text(c[2] ?? ''); else if (v != null) val = t === 'str' || t === 'e' ? ent(v) : Number(v);
        row[colIdx(ref)] = val;
      }
      rows.push(Array.from(row, x => x ?? ''));
    }
    sheets.push({ name, rows });
  }
  if (!sheets.length) throw new Error('هیچ برگه‌ای در فایل پیدا نشد');
  return sheets;
}
function readCsv(buf) {
  let s = buf.toString('utf8').replace(/^﻿/, ''); const first = s.split(/\r?\n/)[0] ?? '';
  const d = [',', ';', '\t'].map(x => [x, first.split(x).length]).sort((a, b) => b[1] - a[1])[0][0], rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < s.length; i++) { const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === d) { row.push(cur); cur = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => x !== '')) rows.push(row); row = []; } else cur += ch; }
  if (cur || row.length) { row.push(cur); if (row.some(x => x !== '')) rows.push(row); }
  return [{ name: 'CSV', rows: rows.slice(0, 100000) }];
}
export function readTable(buf, filename = '') {
  if (buf.length < 4) throw new Error('فایل خالی است');
  if (buf.readUInt32BE(0) === 0xD0CF11E0) throw new Error('فرمت قدیمی xls پشتیبانی نمی‌شود؛ در اکسل «Save As» و فرمت xlsx یا csv را انتخاب کنید');
  if (buf[0] === 0x50 && buf[1] === 0x4B) return readXlsx(buf);
  if (/\.csv$|\.txt$/i.test(filename) || !buf.subarray(0, 2000).includes(0)) return readCsv(buf);
  throw new Error('فرمت فایل پشتیبانی نمی‌شود (xlsx یا csv)');
}
