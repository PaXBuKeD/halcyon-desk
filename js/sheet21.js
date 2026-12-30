// แผนที่ช่องของ Halcyon Chronicle GSheet 2.1 (campaign) ใช้ทั้งใน Worker หน้าเว็บ และเทสต์
// แก้ตำแหน่งช่องที่ไฟล์นี้ไฟล์เดียว

/** ลายเซ็นของ 2.1: ชีทรุ่นอื่น (Config, Engine, v3, v4, ต้นฉบับ Avrae) ไม่มีข้อความนี้ */
export const SIGN = { cell: 'AR59', starts: '▽ web:' };
export const RANGES = ['v2.1!A1:AS178', 'Additional!A1:AS81', 'Inventory!A1:AM78'];

const ABIL = [['STR', 15, 13], ['DEX', 20, 18], ['CON', 25, 23], ['INT', 30, 28], ['WIS', 35, 33], ['CHA', 40, 38]];
/** ช่อง MAX (สูตร) และช่อง SLOTS ที่ผู้เล่นจดเองข้างกัน */
const SLOT = { 1: 'AK101', 2: 'E107', 3: 'AK113', 4: 'E119', 5: 'AK124', 6: 'E129', 7: 'AK134', 8: 'E138', 9: 'AK142' }, LEFT = { 1: 'AG101', 2: 'I107', 3: 'AG113', 4: 'I119', 5: 'AG124', 6: 'I129', 7: 'AG134', 8: 'I138', 9: 'AG142' };
const CMW = [['C', 'D'], ['M', 'N'], ['W', 'X']], MWA = [['M', 'N'], ['W', 'X'], ['AG', 'AH']];
/** [แถวแรก, แถวสุดท้าย, คู่คอลัมน์ช่องเตรียมกับชื่อ] / แท็บ Additional ใช้คอลัมน์เดียวกัน แถวลบ 79 */
export const SPELLS = { 0: [96, 98, MWA], 1: [100, 104, CMW], 2: [106, 110, MWA], 3: [112, 116, CMW], 4: [118, 121, MWA], 5: [123, 126, CMW], 6: [128, 131, MWA], 7: [133, 135, CMW], 8: [137, 139, MWA], 9: [141, 143, CMW] };
export const EXTRA = 79;
export const MONEY = { cp: 'D3', sp: 'D6', ep: 'D9', gp: 'D12', pp: 'D15' };
export const BAGS = [['I', 'J', 'R', 'U'], ['Z', 'AA', 'AI', 'AL']];

export const colNum = s => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
export const at = (rows, a1) => { const m = /^([A-Z]+)(\d+)$/.exec(a1); const v = rows?.[m[2] - 1]?.[colNum(m[1]) - 1]; return v == null ? '' : v; };
const txt = v => String(v).trim();
const num = v => { if (typeof v === 'number') return v; const n = Number(txt(v).replace(/,/g, '')); return txt(v) !== '' && Number.isFinite(n) ? n : null; };
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

export const is21 = main => txt(at(main, SIGN.cell)).startsWith(SIGN.starts);

/** ช่องเตรียม + ชื่อ Spell ทุกคู่ของ Level นั้น หน้าแรกก่อน แล้วแท็บ Additional */
export const spellSlots = lv => { const [a, b, cols] = SPELLS[lv]; return [['v2.1', 0], ['Additional', EXTRA]].flatMap(([tab, off]) => cols.flatMap(([bub, name]) => range(a - off, b - off).map(r => ({ tab, box: bub + r, cell: name + r })))); };
/** ช่วงที่อ่านสีพื้น: Spell ที่ได้จาก Feature และเตรียมไว้ตลอดมีพื้นเทา #d9d9d9 (Character Builder ลงสีให้) */
export const COLOR_RANGES = ['v2.1!C96:AH143', 'Additional!C17:AH64'];
/** รายการ Feature: อ่าน Note เดิมไว้ด้วย เพราะตอนอัปเวลอาจต้องเลื่อนบรรทัด */
export const FEATS = { cols: ['C', 'P', 'AC'], rows: [59, 84], range: 'v2.1!C59:AC84' };
export function notesOf(sheets) {
  const out = {};
  for (const s of sheets || []) if (s.properties?.title === 'v2.1') for (const d of s.data || []) (d.rowData || []).forEach((row, i) => (row.values || []).forEach((v, j) => { if (v.note) out[letter((d.startColumn || 0) + j + 1) + ((d.startRow || 0) + i + 1)] = v.note; }));
  return out;
}
const letter = n => { let t = ''; while (n > 0) { n--; t = String.fromCharCode(65 + n % 26) + t; n = Math.floor(n / 26); } return t; };
/** บรรทัดท้ายโน้ตของ Spell ที่เปลี่ยนตอน Rest บอกว่าได้จากอะไร (ช่องพื้นเทาอย่างเดียวบอกไม่ได้) เช่น "Spell จาก Occultist" */
export const givenBy = note => (/(?:^|\n)(?:Spell|Cantrip) จาก (.+?)\s*$/.exec(note || '') || [])[1] || '';
/** โน้ตที่มีบรรทัดนั้น ชื่อช่องพร้อมแท็บ เช่น 'Additional!D21' */
export function givenNotes(sheets) {
  const out = {}; for (const s of sheets || []) for (const d of s.data || []) (d.rowData || []).forEach((row, i) => (row.values || []).forEach((v, j) => { if (givenBy(v.note)) out[`${s.properties.title}!${letter((d.startColumn || 0) + j + 1)}${(d.startRow || 0) + i + 1}`] = v.note; }));
  return out;
}
/** ผลจาก spreadsheets.get → Set ของช่องพื้นเทา เช่น 'v2.1!D100' */
export function greyCells(sheets) {
  const out = new Set();
  for (const s of sheets || []) for (const d of s.data || []) (d.rowData || []).forEach((row, i) => (row.values || []).forEach((v, j) => {
    const c = v.userEnteredFormat?.backgroundColor; if (!c) return; const q = [c.red || 0, c.green || 0, c.blue || 0];
    if (q.every(x => x > 0.83 && x < 0.87) && Math.max(...q) - Math.min(...q) < 0.01) out.add(`${s.properties.title}!${letter((d.startColumn || 0) + j + 1)}${(d.startRow || 0) + i + 1}`);
  }));
  return out;
}

/** ข้อความที่ถูกตัดลงหลายช่อง → ข้อความเดียว ภาษาไทยไม่เว้นวรรคระหว่างคำ จึงต่อกันเลยเมื่อสองข้างเป็นอักษรไทย */
const TH = /[\u0e00-\u0e7f]/;
export const joinLines = a => a.map(v => String(v)).filter(v => v.trim()).reduce((t, v) => (!t ? v : /\s$/.test(t) || (TH.test(t[t.length - 1]) && TH.test(v[0])) ? t + v : t + ' ' + v), '').trim();

/** tabs = { 'v2.1': แถว, Additional: แถว, Inventory: แถว } → ข้อมูลตัวละคร (null = ไม่ใช่ 2.1) */
export function parseSheet(tabs, grey = new Set()) {
  const m = tabs['v2.1'] || [], x = tabs.Additional || [], inv = tabs.Inventory || [];
  if (!is21(m)) return null;
  const T = a => txt(at(m, a)), N = a => num(at(m, a)), list = (c, a, b) => range(a, b).map(r => T(c + r)).filter(Boolean), X = a => txt(at(x, a)), xs = c => range(69, 78).map(r => X(c + r)).filter(Boolean), long = (c, a, b) => joinLines(range(a, b).map(r => at(m, c + r)));

  const spells = [];
  for (const lv of Object.keys(SPELLS)) for (const p of spellSlots(lv)) {
    const rows = p.tab === 'Additional' ? x : m, n = txt(at(rows, p.cell)); if (!n) continue;
    spells.push({ lv: +lv, name: n, on: +lv === 0 || !['', '0', 'false'].includes(txt(at(rows, p.box)).toLowerCase()), raw: at(rows, p.box), always: grey.has(`${p.tab}!${p.cell}`), ...p });
  }
  const groups = [], lines = [];
  for (const c of ['C', 'P', 'AC']) for (const r of range(59, 84)) {
    const f = T(c + r); if (!f) continue;
    // หัวหมวดที่ Character Builder เขียนเป็นตัวพิมพ์ใหญ่ทั้งบรรทัด
    const h = f.replace(/\s*\(cont\.\)\s*$/i, ''); // หมวดที่ล้นไปคอลัมน์ถัดไปมี (cont.) ต่อท้าย
    if (/[A-Z]{3}/.test(h) && h === h.toUpperCase()) { if (h === f || groups[groups.length - 1]?.head !== h) groups.push({ head: h, items: [] }); }
    else { if (!groups.length) groups.push({ head: '', items: [] }); groups[groups.length - 1].items.push(f); lines.push({ cell: c + r, text: f, head: groups[groups.length - 1].head }); }
  }
  // raw = ค่าจริงในช่อง # COST WEIGHT ไว้เทียบก่อนเขียน / free = แถวว่างทั้งแถว
  const items = [], free = [];
  for (const [b, [q, n, c, w]] of BAGS.entries()) for (const r of range(3, 76)) {
    const name = txt(at(inv, n + r)), raw = [q, c, w].map(k => at(inv, k + r));
    if (!name) { if (txt(raw[0]) === '' && txt(raw[1]) === '' && ['', '0'].includes(txt(raw[2]))) free.push({ bag: b, row: r, w: raw[2] }); continue; }
    items.push({ name, qty: num(raw[0]) ?? 1, cost: raw[1], weight: num(raw[2]), row: r, col: n, bag: b, raw });
  }
  return {
    name: T('C6'), cls: T('T5'), species: T('T7'), background: T('AJ11'), alignment: T('AJ28'), level: N('AL6'), dt: N('AE7'), dtRaw: T('AE7'),
    img: /^https:\/\//.test(T('C176')) ? T('C176') : '',
    player: T('AE5'), hpNow: N('R17'), hpTemp: N('R21'), condition: T('U20'), hitDice: T('R25').replace(/^-$/, ''), inspiration: ['', '0'].includes(T('H11')) ? '' : T('H11'),
    about: { personality: long('AE', 12, 14), ideals: long('AE', 16, 18), bonds: long('AE', 20, 22), flaws: long('AE', 24, 26), allies: long('R', 147, 162), story: long('R', 164, 177) },
    looks: { age: T('C148'), height: T('F148'), weight: T('I148'), size: T('L148'), gender: T('C150'), eyes: T('F150'), hair: T('I150'), skin: T('L150') },
    prof: { armor: T('I49').replace(/^Autofills.*/, ''), weapon: T('I50').replace(/^Autofills.*/, ''), vehicle: T('I51'), tool: T('I52'), other: T('I53'), speeds: T('I54').replace(/^-$/, '') },
    defense: { resist: xs('T'), immune: xs('AB'), vuln: xs('AI') },
    pb: N('H14'), ac: N('R12'), init: T('V12'), speed: T('Z12'), hp: N('U16'), passive: N('C45'),
    // base = ช่องใหญ่ที่กรอกค่า / bonus = ช่องเล็กข้างกัน (คอลัมน์ D) ที่บางคนใช้จดค่าที่บวกเพิ่ม สูตรใน Sheet รวมสองช่อง
    abilities: ABIL.map(([k, s, mod], i) => ({ k, score: N('C' + s), base: N('C' + (s + 1)), bonus: N('D' + (s + 1)) || 0, cell: 'C' + (s + 1), mod: N('C' + mod), save: N('I' + (17 + i)), prof: T('H' + (17 + i)) === '1' })),
    skills: range(25, 42).map(r => ({ name: T('J' + r), v: N('I' + r), prof: T('H' + r).toLowerCase(), cell: 'H' + r, raw: at(m, 'H' + r) })).filter(s => s.name),
    attacks: range(32, 36).map(r => ({ name: T('R' + r), hit: T('Y' + r), dmg: T('AC' + r) })).filter(a => a.name),
    // แท็บ Additional มีช่องอาวุธอีก 22 ช่อง
    attacksMore: [['B', 'I', 'M'], ['W', 'AD', 'AH']].flatMap(([a, b, c]) => range(3, 13).map(r => ({ name: X(a + r), hit: X(b + r), dmg: X(c + r) }))).filter(a => a.name),
    mastery: list('R', 37, 42), masteryCells: range(37, 42).map(r => ({ cell: 'R' + r, text: T('R' + r) })), gear: list('AC', 45, 56), langs: list('R', 45, 56),
    casting: T('C91') ? { cls: T('C91'), ability: T('U91'), dc: N('AB91'), atk: T('AI91') } : null,
    // ช่องที่อัปเวลต่อท้ายได้ ค่าดิบไว้เทียบก่อนเขียน
    cells: Object.fromEntries(['T5', 'AE7', 'R17', 'C91', 'I51', 'I52', 'I53', 'AR60', 'AR61', 'AR62', 'AS57', ...range(45, 56).flatMap(r => ['AC' + r, 'R' + r]), ...range(32, 42).map(r => 'R' + r), ...FEATS.cols.flatMap(c => range(...FEATS.rows).map(r => c + r))].map(a => [a, at(m, a)])), resist: at(x, 'AR80'),
    slots: Object.entries(SLOT).map(([lv, c]) => ({ lv: +lv, n: N(c) || 0, left: N(LEFT[lv]) })).filter(s => s.n),
    spells, features: groups, lines, items, free, coins: Object.fromEntries(Object.entries(MONEY).map(([k, c]) => [k, at(inv, c)])), money: Object.fromEntries(Object.entries(MONEY).map(([k, c]) => [k, num(at(inv, c)) || 0])),
  };
}

/** ID ไฟล์จากลิงก์ Google Sheets */
export const sheetId = v => (/^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,})/.exec(String(v || '').trim()) || [])[1] || '';
