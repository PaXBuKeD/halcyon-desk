// สร้างจาก js/sheet.js ของ Character Builder ด้วย scripts/sync_rules.mjs
import { norm } from './data.js';
import { findItem } from './equip.js';
export function costText(cp) {
  if (!cp) return undefined;
  if (cp % 100 === 0) return cp / 100;
  if (cp % 10 === 0) return `${cp / 10} sp`;
  return `${cp} cp`;
}
const itemData = (db, it) => (it.src ? findItem(db, `${it.name}|${it.src}`) : null) || findItem(db, it.name);
export function inventoryRows(db, items) {
  const rows = []; const byName = new Map();
  const push = (name, qty, data) => {
    const k = norm(name);
    if (byName.has(k)) { byName.get(k).qty += qty; return; }
    const r = { name, qty, cost: costText(data?.value), weight: data?.weight || undefined };
    byName.set(k, r); rows.push(r);
  };
  for (const it of items) {
    if (it.custom) { rows.push({ name: it.name, qty: it.qty, cost: it.cp >= 100 ? it.cp / 100 : costText(it.cp), weight: it.w || undefined }); continue; } // typed by the player: its own price, its own row
    const data = itemData(db, it);
    if (data?.packContents?.length) {
      for (const c of data.packContents) {
        if (typeof c === 'string') { const x = findItem(db, c); push(x?.name || c.split('|')[0], it.qty, x); }
        else if (c.item) { const x = findItem(db, c.item); push(c.displayName || x?.name || c.item.split('|')[0], (c.quantity || 1) * it.qty, x); }
        else if (c.special) push(c.special, (c.quantity || 1) * it.qty, null);
      }
    } else push(it.name, it.qty, data);
  }
  return rows;
}

