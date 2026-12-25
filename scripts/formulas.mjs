// สร้าง worker/formulas.js จากต้นฉบับ GSheet 2.1 รันทุกครั้งที่แก้สูตรในต้นฉบับ:  node scripts/formulas.mjs ผลจาก_spreadsheets.get.json
// ไฟล์ที่ใส่ = spreadsheets.get ของต้นฉบับ (includeGridData, fields: sheets.properties, sheets.data ที่มี userEnteredValue)
// สคริปต์จำต้นฉบับรุ่นก่อนไว้ใน scripts/template.json สูตรเดิมของช่องที่เปลี่ยนจะกลายเป็น "สูตรรุ่นเก่าที่รู้จัก" ให้เอง
import fs from 'node:fs';
import { hash } from '../worker/fhash.js';
import { colNum } from '../js/sheet21.js';
const at = p => new URL(p, import.meta.url), MAIN = ['v2.1', 'Additional', 'Inventory'], SKIP = ['?', 'Changelog'];
const L = n => { let t = ''; while (n > 0) { n--; t = String.fromCharCode(65 + n % 26) + t; n = Math.floor(n / 26); } return t; };
const j = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), book = j.content || j, now = {}, formula = new Set();
for (const s of book.sheets) for (const d of s.data || []) (d.rowData || []).forEach((r, y) => (r.values || []).forEach((v, x) => { const u = v?.userEnteredValue; if (!u) return; const k = `${s.properties.title}!${L((d.startColumn || 0) + x + 1)}${(d.startRow || 0) + y + 1}`; now[k] = Object.values(u)[0]; if ('formulaValue' in u) formula.add(k); }));
// สูตรที่ขึ้น error ในต้นฉบับห้ามออกไปถึง Sheet ผู้เล่น (ต้องดึงช่อง effectiveValue มาด้วย)
const errs = book.sheets.flatMap(s => (s.data || []).flatMap(d => (d.rowData || []).flatMap((r, y) => (r.values || []).map((v, x) => v?.effectiveValue?.errorValue && `${s.properties.title}!${L((d.startColumn || 0) + x + 1)}${(d.startRow || 0) + y + 1} ${v.effectiveValue.errorValue.message || ''}`).filter(Boolean)))), seen = book.sheets.some(s => (s.data || []).some(d => (d.rowData || []).some(r => (r.values || []).some(v => v?.effectiveValue))));
if (errs.length || !seen) { console.error(seen ? `ต้นฉบับมี error ${errs.length} ช่อง ยังไม่ได้สร้างไฟล์\n${errs.slice(0, 5).join('\n')}` : 'ไม่มีช่อง effectiveValue ตรวจ error ไม่ได้ ดึงต้นฉบับใหม่'); process.exit(1); }
const snap = fs.existsSync(at('template.json')) ? JSON.parse(fs.readFileSync(at('template.json'), 'utf8')) : { cells: {}, old: {} }, old = snap.old;
if (process.argv[3]) for (const [k, c] of Object.entries(JSON.parse(fs.readFileSync(process.argv[3], 'utf8')).cells)) old[k] = [...new Set([...(old[k] || []), ...c.old.map(hash)])]; // รุ่นเก่าที่รวบรวมเองครั้งแรก
// แท็บหลัก: ตามเฉพาะช่องสูตร (ช่องอื่นเป็นของผู้เล่น) และช่องที่เคยตามมาก่อน / แท็บข้อมูล: ตามทุกช่อง
const watch = k => !SKIP.includes(k.split('!')[0]) && (formula.has(k) || !MAIN.includes(k.split('!')[0]) || k in snap.cells || k in old), cells = {};
for (const k of new Set([...Object.keys(now), ...Object.keys(snap.cells), ...Object.keys(old)])) if (watch(k)) cells[k] = hash(now[k]);
if (Object.keys(snap.cells).length) for (const [k, h] of Object.entries(cells)) { const was = snap.cells[k] ?? hash(''); if (was !== h && !(k in snap.cells ? false : MAIN.includes(k.split('!')[0]))) old[k] = [...new Set([...(old[k] || []), was])]; }
// คำอธิบายยาวจากหนังสือไม่เอาลง repo (repo เปิดสาธารณะ)
const out = {}; for (const k of Object.keys(old).sort((a, b) => { const [t, x] = a.split('!'), [u, y] = b.split('!'), p = /([A-Z]+)(\d+)/.exec(x), q = /([A-Z]+)(\d+)/.exec(y); return t.localeCompare(u) || colNum(p[1]) - colNum(q[1]) || p[2] - q[2]; })) { const o = old[k].filter(h => h !== cells[k]); if (o.length && (formula.has(k) || String(now[k] ?? '').length < 200)) { const [t, a] = k.split('!'); (out[t] ||= {})[a] = [now[k] ?? '', o.join(' ')]; } }
const version = hash(JSON.stringify(out));
fs.writeFileSync(at('../worker/formulas.js'), `// สร้างจาก scripts/formulas.mjs ห้ามแก้เอง\n// แท็บ → ช่อง → [สูตรหรือค่าล่าสุด, ลายนิ้วมือของรุ่นเก่าที่รู้จัก]\nexport const VERSION = '${version}';\nexport const LATEST = ${JSON.stringify(out).replace(/\],"/g, '],\n"')};\n`);
fs.writeFileSync(at('template.json'), JSON.stringify({ cells, old }).replace(/,"/g, ',\n"') + '\n');
console.log('รุ่น', version, Object.entries(out).map(([t, c]) => `${t} ${Object.keys(c).length}`).join(', '));
