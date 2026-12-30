// ซื้อขายตาม R04: ใช้ชุดเดียวกันทั้งหน้าเว็บ (แสดงผล) และ Worker (คิดจริง) หน้าเว็บส่งมาแค่ว่าซื้อขายอะไรกี่ชิ้น
import { BUY, HALF, FULL, GEM, MAGIC } from './prices.js';
import { BAGS, MONEY } from './sheet21.js';
const norm = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const VAL = { pp: 1000, gp: 100, ep: 50, sp: 10, cp: 1 };
const ENTRY = new Map(BUY.map(([cat, name, cp, rows]) => [`${cat}|${name}`, { id: `${cat}|${name}`, cat, name, cp, rows: rows || [[name, 1, '', 0]], service: cat === 'Spellcasting Service' }]));
const magic = new Set(MAGIC.split('|')), gem = new Set(GEM.split('|'));
export const goods = () => [...ENTRY.values()];
/** ของที่ร้านไม่มีในรายการ ผู้เล่นพิมพ์ชื่อและราคาเอง (Diamond 300 GP ฯลฯ) id เก็บทุกอย่างไว้ในตัว Worker จึงคิดเองได้เหมือนของในร้าน */
export const CUSTOM = 'พิมพ์เอง', MAX_CP = 100000000;
export function customGood(name, cp, w = 0) {
  const n = plain(name, 60).replace(/^[\s=+@'\-−]+/, ''); w = Math.round((Number(w) || 0) * 100) / 100; if (!/[\p{L}\p{N}]/u.test(n) || !Number.isInteger(cp) || cp < 1 || cp > MAX_CP || w < 0 || w > 9999) return null;
  return { id: `${CUSTOM}|${n}|${cp}|${w}`, cat: CUSTOM, name: n, cp, w, custom: true, rows: [[n, 1, cp >= 100 ? cp / 100 : cp % 10 ? `${cp} cp` : `${cp / 10} sp`, w]] };
}
/** ราคาของชื่อนี้ในร้านหรือในหนังสือ (0 = ร้านไม่มี) พิมพ์เองถูกกว่านี้ไม่ได้ ไม่งั้นซื้อ Plate Armor 1 GP แล้วขายคืนได้ */
const LISTED = new Map(goods().filter(e => !e.service && e.rows.length === 1 && e.rows[0][1] === 1).map(e => [norm(e.name), e.cp]));
export const listed = n => { const k = norm(n); return Math.max(LISTED.get(k) || 0, HALF[k] || 0, FULL[k] || 0); };
const typed = id => { const m = /^พิมพ์เอง\|([^|]+)\|(\d{1,9})\|(\d+(?:\.\d+)?)$/.exec(String(id)), g = m && customGood(m[1], Number(m[2]), Number(m[3])); return g?.id === id && g.cp >= listed(g.name) ? g : undefined; };
export const good = id => ENTRY.get(id) || typed(id);
/** ชื่อที่ร้านค้าขายไม่ได้ตาม R04 (Magic Item ถาวร) */
export const isMagic = n => magic.has(norm(n)) || /[+]\d/.test(n);
/** มี Feat Crafter ไหม: ดูจากรายการ Feature และช่องซ่อนของ Feat ใน Sheet */
export const isCrafter = s => [...(s.lines || []).map(l => l.text), ...String(s.cells?.AR60 || '').split(/(?=\bfeat: )/i)].some(t => /^(feat:\s*)?crafter(\s*\(.*\))?$/i.test(String(t).trim()));
/** ราคาที่จ่ายจริง: Crafter ลด 20% กติกาเดียวกับร้านค้าใน Character Builder (Magic Item, Potion, Spell Scroll และบริการไม่ลด) full = ราคาเต็ม มีเฉพาะตอนที่ลด
 *  ของที่ร้านรับซื้อคืนเต็มราคา (Trade Good, Trade Bar, อัญมณี) ไม่ลด ไม่งั้นซื้อแล้วขายคืนได้กำไรไม่จำกัด */
export function priced(e, crafter) {
  if (!e || !crafter || e.service || ['Potion', 'Spell Scroll', 'Trade Good / Bar'].includes(e.cat) || /^\s*(potion|elixir|spell scroll)\b/i.test(e.name) || isMagic(e.name) || FULL[norm(e.name)] || gem.has(norm(e.name))) return e;
  const cp = e.cp < 1 ? e.cp * 0.8 : Math.max(1, Math.round(e.cp * 0.8)); return cp < e.cp ? { ...e, cp, full: e.cp } : e;
}
export const MAX_QTY = 999, MAX_LINES = 60;

/** 46514 → "465 GP 1 SP 4 CP" */
export function coinText(cp) {
  const n = Math.abs(cp), gp = Math.floor(n / 100), sp = Math.floor(n % 100 / 10), c = Math.round(n % 10 * 10) / 10;
  return (cp < 0 ? '−' : '') + ([gp && gp.toLocaleString('en-US') + ' GP', sp && sp + ' SP', c && c + ' CP'].filter(Boolean).join(' ') || '0 GP');
}
export const total = s => Math.round(Object.keys(VAL).reduce((n, k) => n + (s.money[k] || 0) * VAL[k], 0));
/** ช่อง COST: ตัวเลข = GP หรือ "5 sp" */
const costCp = v => { const m = /^(\d+(?:\.\d+)?)\s*(gp|sp|cp|pp|ep)?\.?$/i.exec(String(v ?? '').replace(/,/g, '').trim()); return m ? Number(m[1]) * VAL[(m[2] || 'gp').toLowerCase()] : 0; };

/** ขายได้ชิ้นละเท่าไร { cp } หรือ { off: เหตุผล } */
export function sellInfo(i) {
  const k = norm(i.name), c = costCp(i.cost);
  if (String(i.raw[0]).trim() !== '' && !(Number.isInteger(i.qty) && i.qty > 0)) return { off: 'ช่องจำนวนใน Sheet ไม่ใช่จำนวนเต็ม' };
  if (/^spellscroll/.test(k) || (/^potion|^elixir/.test(k) && !HALF[k])) return { off: 'ร้านไม่รับซื้อ Potion และ Spell Scroll' };
  if (magic.has(k) || /[+]\d/.test(i.name)) return { off: 'Magic Item ขายให้ร้านค้าไม่ได้' };
  if (gem.has(k)) return c ? { cp: c, how: 'เต็มราคาตามช่อง COST' } : { off: 'ใส่มูลค่าในช่อง COST ก่อน' };
  if (FULL[k]) return { cp: FULL[k], how: 'เต็มราคา' };
  if (HALF[k]) return { cp: HALF[k] / 2, how: 'ครึ่งราคา' };
  return c ? { cp: c / 2, how: 'ครึ่งหนึ่งของช่อง COST' } : { off: 'ไม่รู้ราคา ใส่ราคาในช่อง COST ก่อน' };
}
export const cellOf = i => i.col + i.row;
/** ลายนิ้วมือของเงิน ของ และส่วนลด Crafter ใน Sheet: เปลี่ยนไปหลังเปิดหน้า (หรือกดบันทึกซ้ำ) = ไม่ทำรายการ */
export const stamp = s => { const t = JSON.stringify([s.coins, s.items.map(i => [cellOf(i), i.name, i.raw]), ...(isCrafter(s) ? ['crafter'] : [])]); let a = 5381, b = 52711; for (let n = 0; n < t.length; n++) { const c = t.charCodeAt(n); a = a * 33 ^ c; b = b * 31 + c | 0; } return `${t.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`; };

/** หักหรือเพิ่มเงินโดยแตะเหรียญชนิดอื่นเท่าที่จำเป็น PP และ EP แลกเมื่อเหรียญอื่นไม่พอ */
export function pay(money, delta) {
  const m = { ...money }, all = Math.round(Object.keys(VAL).reduce((n, k) => n + (m[k] || 0) * VAL[k], 0)) + delta;
  const flat = () => ({ pp: 0, ep: 0, gp: Math.floor(all / 100), sp: Math.floor(all % 100 / 10), cp: all % 10 });
  if (all < 0) return null; if (!delta) return m;
  if (Object.keys(VAL).some(k => !Number.isInteger(m[k]) || m[k] < 0)) return flat();
  const s = Math.sign(delta), d = Math.abs(delta); m.gp += s * Math.floor(d / 100); m.sp += s * Math.floor(d % 100 / 10); m.cp += s * (d % 10);
  while (m.cp < 0) { m.cp += 10; m.sp--; } while (m.sp < 0) { m.sp += 10; m.gp--; }
  while (m.gp < 0 && m.sp >= 10) { m.sp -= 10; m.gp++; } while (m.gp < 0 && m.cp >= 100) { m.cp -= 100; m.gp++; }
  while (m.gp < 0 && m.pp > 0) { m.pp--; m.gp += 10; }
  return m.gp < 0 ? flat() : m;
}

/**
 * log = [{ act: 'buy', id: 'หมวด|ชื่อ', qty } | { act: 'sell', id: 'J12', qty }]
 * → { lines, before, after, changes, fresh: ชื่อของที่ลงแถวใหม่, gone: ชื่อที่ขายหมด, stop: '' | 'bad_item' | 'no_money' | 'bag_full' | 'bad_money' }
 */
export function tradePlan(s, log, notes = {}) {
  const out = { lines: [], before: total(s), after: 0, changes: [], fresh: [], gone: [], stop: '' }, no = c => ({ ...out, stop: out.stop || c });
  if (!Array.isArray(log) || log.length > MAX_LINES || new Set(log.map(l => l?.act + '|' + l?.id)).size !== log.length) return no('bad_item');
  if (Object.values(s.coins).some(v => String(v).trim() !== '' && !(Number(String(v).replace(/,/g, '')) >= 0))) return no('bad_money');
  const off = isCrafter(s), rows = s.items.map(i => ({ i, name: i.name, n: i.qty, ok: String(i.raw[0]).trim() === '' || Number.isInteger(i.qty) })), add = [];
  for (const l of log) {
    if (!l || !Number.isInteger(l.qty) || l.qty < 1 || l.qty > MAX_QTY) return no('bad_item');
    if (l.act === 'sell') {
      const r = rows.find(x => cellOf(x.i) === l.id), p = r && sellInfo(r.i); if (!p?.cp || l.qty > r.n) return no('bad_item');
      r.n -= l.qty; out.lines.push({ act: 'sell', name: r.name, qty: l.qty, cp: Math.floor(p.cp * l.qty + 1e-6) });
    } else if (l.act === 'buy') {
      const e = priced(good(l.id), off); if (!e) return no('bad_item');
      add.push(...e.rows.map(([name, q, cost, w]) => [name, q * l.qty, cost, w, e.custom])); out.lines.push({ act: e.service ? 'hire' : 'buy', name: e.name, qty: l.qty, ...(e.custom ? { custom: true } : {}), ...(e.full ? { off: true } : {}), cp: -Math.ceil(e.cp * l.qty - 1e-6) });
    } else return no('bad_item');
  }
  const delta = out.lines.reduce((n, l) => n + l.cp, 0); out.after = out.before + delta;
  const money = pay(s.money, delta); if (!money) return no('no_money');
  for (const [k, c] of Object.entries(MONEY)) if (money[k] !== s.money[k]) out.changes.push({ cell: 'Inventory!' + c, from: s.coins[k], to: money[k] });
  // ของที่พิมพ์เองและอัญมณีรวมแถวกันเฉพาะที่ราคาเท่ากัน Diamond 50 GP กับ 300 GP ใช้ร่าย Spell คนละบท
  const key = n => norm(n) || String(n).toLowerCase().trim(), strict = (n, c) => c || gem.has(norm(n));
  for (const [name, q, cost, w, own] of add) { const r = rows.find(x => key(x.name) === key(name) && x.ok && (!strict(name, own) || costCp(x.i ? x.i.cost : x.cost) === costCp(cost))); if (r) r.n += q; else rows.push({ name, n: q, cost, w, ok: true }); }
  const free = [...s.free];
  for (const r of rows) {
    if (r.i) {
      if (r.n === r.i.qty) continue; const [q, n, c, w] = BAGS[r.i.bag].map(k => `Inventory!${k}${r.i.row}`), [a, b, d] = r.i.raw;
      if (r.n > 0) { out.changes.push({ cell: q, from: a, to: r.n }); continue; }
      out.gone.push(r.name); out.changes.push({ cell: q, from: a, to: '' }, { cell: n, from: r.i.name, to: '', note: '' }, { cell: c, from: b, to: '' }, { cell: w, from: d, to: 0 });
    } else {
      const f = free.shift(); if (!f) return no('bag_full'); const [q, n, c, w] = BAGS[f.bag].map(k => `Inventory!${k}${f.row}`), note = typeof notes?.[r.name] === 'string' ? notes[r.name].slice(0, 20000) : '';
      out.fresh.push(r.name); out.changes.push({ cell: q, from: '', to: r.n }, { cell: n, from: '', to: r.name, note }, { cell: c, from: '', to: r.cost }, { cell: w, from: f.w, to: r.w });
    }
  }
  return out;
}

export const plain = (t, n = 80) => String(t ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, ' ').replace(/[*_~`|\\<>[\]#]/g, '').replace(/:\/\//g, ' ').replace(/\s+/g, ' ').trim().slice(0, n).replace(/[\ud800-\udbff]$/, ''); // ไม่ทิ้ง emoji ครึ่งตัวไว้ท้ายข้อความ
/** โพสต์ของ Tally ใน thread (รูปแบบเดียวกับร้านค้าของ Character Builder) */
export function tradeText(who, p) {
  const has = a => p.lines.some(l => l.act === a), did = [has('buy') && has('sell') ? 'ซื้อขายของ' : has('buy') ? 'ซื้อของ' : has('sell') ? 'ขายของ' : '', has('hire') ? 'ใช้บริการร่าย Spell' : ''].filter(Boolean).join('และ');
  const L = p.lines.map(l => `• ${{ buy: 'ซื้อ', sell: 'ขาย', hire: 'จ้าง' }[l.act]} ${plain(l.name)}${l.qty > 1 ? ` ×${l.qty}` : ''} · ${l.cp < 0 ? '−' : '+'}${coinText(Math.abs(l.cp))}${l.custom ? ` (พิมพ์เอง${l.qty > 1 ? ` ชิ้นละ ${coinText(Math.abs(l.cp) / l.qty)}` : ''})` : ''}${l.off ? ' (ลด 20% จาก Crafter)' : ''}`);
  const top = `⚙️ **บันทึกการค้า · The Halcyon Society**\nคุณ **${plain(who) || 'สมาชิก'}** ได้ทำการ${did} ตามรายการนี้`, end = `ยอดเงินคงเหลือ: **${coinText(p.after)}**\n_Tally บันทึกลงทะเบียนสมาชิกเรียบร้อยแล้ว ขอให้โชคดีในภารกิจครั้งหน้า_`;
  let n = L.length; const make = () => [top, ...L.slice(0, n), ...(n < L.length ? [`… และอีก ${L.length - n} รายการ ดูได้ใน Sheet`] : []), end].join('\n');
  while (make().length > 1900) n--; return make();
}
