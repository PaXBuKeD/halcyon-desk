// Sheet รุ่นเก่าที่รู้จัก ใช้ทั้งใน Worker และหน้าเว็บ (ไฟล์นี้ต้องไม่ import กฎหนังสือ เพราะ Worker โหลดด้วย)
/** รุ่นของไฟล์จากชื่อแท็บ '' = ไม่รู้จัก */
export const kindOf = titles => (titles.includes('v1.4') ? '1.4' : titles.includes('v2.1') && titles.includes('Additional') && titles.includes('Inventory') ? (titles.includes('Config') ? 'Config' : titles.includes('Engine') ? 'Engine' : titles.includes('Attack Info') ? '2.1' : '3 แท็บ') : '');
/** ช่วงที่ต้องอ่านจากไฟล์เก่าแต่ละรุ่น */
export const oldRanges = kind => [kind === '1.4' ? 'v1.4!A1:AS178' : 'v2.1!A1:AS178', 'Additional!A1:AS81', ...(kind === '1.4' ? [] : ['Inventory!A1:AM78']), ...(['Config', 'Engine', '2.1'].includes(kind) ? ['Attack Info!A7:AN340', 'Gear Info!A7:AL340'] : []), ...(kind === 'Config' || kind === 'Engine' ? [kind + '!A1:D49'] : [])];
export const oldNotes = kind => (kind === '1.4' ? ['v1.4!C96:AH143', 'v1.4!J60:J83', 'v1.4!AA60:AA83'] : ['v2.1!C59:AN84', 'v2.1!R32:R42', 'v2.1!AC45:AC56', 'v2.1!C96:AH143', 'Additional!C17:AH64', 'Inventory!J3:J76', 'Inventory!AA3:AA76']);

/** คอลัมน์ในแท็บ Attack Info และ Gear Info เหมือนกันทุกรุ่น */
export const ATK = ['B', 'G', 'I', 'M', 'P', 'T', 'V', 'Y', 'AA', 'AD', 'AF', 'AN'], GEAR = ['B', 'H', 'J', 'M', 'R', 'U', 'Y', 'AC', 'AF', 'AH', 'AJ'];
