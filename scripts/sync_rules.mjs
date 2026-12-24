// คัดลอกไฟล์กฎจาก Character Builder มาไว้ที่ js/rules (ห้ามแก้ไฟล์ใน js/rules ด้วยมือ ยกเว้น config.js)
// ใช้: node scripts/sync_rules.mjs <โฟลเดอร์ Character Builder> เมื่อแก้กฎหรือ campaign.json ฝั่ง Builder แล้ว
import fs from 'node:fs';
const src = process.argv[2]; if (!src) throw new Error('ใส่โฟลเดอร์ของ Character Builder');
const read = f => fs.readFileSync(`${src}/${f}`, 'utf8'), put = (f, t) => fs.writeFileSync(new URL('../js/rules/' + f, import.meta.url), t);
for (const f of ['render', 'rules', 'wildshape', 'featurechoices', 'magicitems', 'filters', 'equip', 'shop', 'sheet', 'sheet21', 'sheetv4', 'wrap']) put(f + '.js', read(`js/${f}.js`));
put('data.js', read('js/data.js')); // แคชในเบราว์เซอร์ใช้ร่วมกับ Builder (อยู่โดเมนเดียวกัน ดึงจากที่เดียวกัน) โหลดครั้งเดียวใช้ได้ทั้งสองเว็บ
const s = read('js/sheet.js'), cut = (a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) throw new Error('หา ' + a + ' ไม่เจอ'); return s.slice(i, j); };
put('spellnote.js', `// สร้างจาก js/sheet.js ของ Character Builder ด้วย scripts/sync_rules.mjs\nimport { entriesToText } from './render.js';\n${cut('const SCHOOL =', '// the sheet')}${cut('export function spellNote', '// Notes for features')}`);
put('inventory.js', `// สร้างจาก js/sheet.js ของ Character Builder ด้วย scripts/sync_rules.mjs\nimport { norm } from './data.js';\nimport { findItem } from './equip.js';\n${cut('export function costText', '// Inventory: qty I')}`);
// สิ่งที่ Subclass ให้ (Skill, Tool, ภาษา, Expertise, เกราะ) อยู่คนละไฟล์ใน Builder รวมไว้ในไฟล์เดียว ขาดไปหน้าอัปเวลจะไม่ถามและไม่ลงให้
put('campaign.json', JSON.stringify({ ...JSON.parse(read('data/campaign.json')), subclassGrants: JSON.parse(read('data/subclass_grants.json')) }));
