// เติมข้อความของ Item ที่ข้อมูลเก็บไว้ที่อื่น: แม่แบบ {#itemEntry …}, หมวดของ Focus และ Property ที่มีเงื่อนไข (เช่น Lance)
// ทำหลังโหลดข้อมูล ก่อนใช้ทั้งในหน้าร้านค้าและ Note ของ Sheet
const PROP = { '2H': 'Two-Handed' }, cap = s => String(s)[0].toUpperCase() + String(s).slice(1);
export function fixItems(db) {
  const T = new Map((db.raw.itemEntry || []).map(e => [`${e.name}|${e.source}`.toLowerCase(), e.entriesTemplate])), groups = db.raw.itemGroup || [];
  const fill = (t, i) => t.replace(/\{\{(?:\w+ )?item\.(\w+)\}\}/g, (_, k) => [].concat(i[k] ?? '').map(x => (typeof x === 'string' ? (k === 'resist' ? cap(x) : x) : '')).filter(Boolean).join(', '));
  for (const i of db.items) {
    if (i.entries?.some(e => typeof e === 'string' && e.includes('{#itemEntry'))) i.entries = i.entries.flatMap(e => { const m = typeof e === 'string' && /^\{#itemEntry ([^}]+)\}$/.exec(e), [n, s] = m ? m[1].split('|') : [], t = m && T.get(`${n}|${s || i.source}`.toLowerCase()); return t ? t.map(x => (typeof x === 'string' ? fill(x, i) : x)) : [e]; });
    if (!i.entries?.length && i.group && i.source === 'XPHB') { const g = groups.find(x => x.source === 'XPHB' && i.group.includes(x.name)); if (g?.entries) i.entries = g.entries.filter(e => typeof e === 'string'); }
    if (i.property?.some(p => p?.uid)) i.property = i.property.map(p => (p?.uid ? `${PROP[p.uid.split('|')[0]] || p.uid.split('|')[0]}${p.note ? ` (${p.note})` : ''}` : p));
  }
  return db;
}
