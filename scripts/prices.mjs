// สร้าง js/prices.js: รายการสินค้าและราคาตาม R04 ที่หน้าเว็บและ Worker ใช้ร่วมกัน (ผู้เล่นส่งราคาเองไม่ได้)
// ใช้: node scripts/prices.mjs (ต้องต่ออินเทอร์เน็ต) เมื่อ R04 หรือรายชื่อ Spell ของแคมเปญเปลี่ยน แล้วรัน tests/rules.mjs
import fs from 'node:fs';
import { loadAll, norm } from '../js/rules/data.js';
import { catalog, NOVIA_GUNS } from '../js/rules/shop.js';
import { inventoryRows, costText } from '../js/rules/inventory.js';
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
export async function build(db) {
  const kind = i => String(i.type || '').split('|')[0], magic = i => !!i.rarity && i.rarity !== 'none', cp = n => Math.round(n * 100) / 100;
  const list = catalog(db).map(x => ({ cat: x.cat, name: x.name, cp: cp(x.cp), item: x.item, service: x.service }));
  // สัตว์พาหนะ อาน และรถลากอยู่ในบทอุปกรณ์ของ Player's Handbook (2024) เหมือนกัน (ไม่รวมเรือและเรือเหาะ)
  for (const i of db.items) if (i.source === 'XPHB' && ['MNT', 'TAH', 'VEH'].includes(kind(i)) && i.value && !magic(i)) list.push({ cat: 'สัตว์พาหนะ', name: i.name, cp: cp(i.value), item: i });
  const BUY = list.map(x => {
    if (x.service || /^Stabling/.test(x.name)) return [x.cat, x.name, x.cp, []];
    if (!x.item) return [x.cat, x.name, x.cp];
    const rows = inventoryRows(db, [{ name: x.name, qty: 1, src: x.item.source }]).map(r => [r.name, r.qty, r.cost ?? '', r.weight ?? 0]);
    if (x.cat.startsWith('ปืน')) rows[0][2] = costText(x.cp);
    if (x.cat === 'สัตว์พาหนะ' && kind(x.item) === 'VEH') rows[0][3] = 0; // ไม่ได้แบก ไม่นับน้ำหนัก
    return [x.cat, x.name, x.cp, rows];
  });
  // ราคาเต็มของสิ่งที่ขายได้ (HALF = ครึ่งราคา, FULL = Trade Good เต็มราคา, GEM = อัญมณีและงานศิลปะ เต็มราคาตามช่อง COST) และชื่อ Magic Item ที่ขายไม่ได้
  // ราคามาจาก Player's Handbook (2024) และ Dungeon Master's Guide (2024) เท่านั้น ส่วนชื่อ Magic Item เก็บจากทุกเล่มเพราะใช้กันขายอย่างเดียว
  const CORE = ['XPHB', 'XDMG'], HALF = {}, FULL = {}, MAGIC = [], GEM = [];
  for (const [k, all] of db.itemsByName) {
    const i = all[0], gun = NOVIA_GUNS.find(g => g.cp && norm(g.name) === k);
    if (magic(i) || (!CORE.includes(i.source) && all.some(magic))) MAGIC.push(k); else if (!CORE.includes(i.source)) continue; else if (gun) HALF[k] = gun.cp; else if (['$G', '$A'].includes(kind(i))) GEM.push(k); else if (i.value && kind(i) !== '$C') (['TG', 'TB'].includes(kind(i)) ? FULL : HALF)[k] = cp(i.value);
  }
  return `// สร้างด้วย scripts/prices.mjs ห้ามแก้ด้วยมือ\n// [หมวด, ชื่อ, ราคา CP, แถวที่ลง Inventory [ชื่อ, จำนวน, COST, WEIGHT]] ไม่มีแถว = ชื่อเดียวกัน 1 ชิ้น\nexport const BUY = [\n${BUY.map(x => JSON.stringify(x)).join(',\n')}\n];\nexport const HALF = ${JSON.stringify(HALF)};\nexport const FULL = ${JSON.stringify(FULL)};\nexport const GEM = ${JSON.stringify(GEM.sort().join('|'))};\nexport const MAGIC = ${JSON.stringify(MAGIC.sort().join('|'))};\n`;
}
if (process.argv[1]?.endsWith('prices.mjs')) {
  const text = await build(await loadAll(JSON.parse(read('../js/rules/campaign.json'))));
  fs.writeFileSync(new URL('../js/prices.js', import.meta.url), text); console.log('js/prices.js ' + Math.round(text.length / 1024) + ' KB');
}
