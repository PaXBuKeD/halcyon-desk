// Rebuild: Sheet เดิม → ข้อมูลตั้งต้นของ Character Builder และ ตัวละครใหม่ + ของที่เก็บไว้ → ช่องที่ต้องเขียน (ไม่แตะหน้าเว็บ เทสต์ใน Node ได้)
import { norm, spellFilter } from './rules/data.js';
import * as R from './rules/rules.js';
import { build21Payload } from './rules/sheet21.js';
import { classString, spellLayout } from './rules/sheet.js';
import { featureGroups, layoutFeatures } from './rules/sheetv4.js';
import { stateOf, spellOf, bare, ALL_FEATS } from './levelup.js';
import { spellSlots, SPELLS, FEATS, BAGS } from './sheet21.js';
import { cellOf } from './trade.js';

const text = v => String(v ?? '').trim(), listOf = (t, sep) => text(t).split(sep).map(x => x.trim()).filter(Boolean), uniq = a => [...new Map(a.map(x => [norm(x), x])).values()];
const minus = (a, b) => { const s = new Set(b.map(norm)); return a.filter(x => !s.has(norm(x))); };
const profs = c => [...listOf(c.I51, ', ').map(x => ['I51', x]), ...listOf(c.I52, ', ').map(x => ['I52', x]), ...listOf(c.I53, '; ').filter(x => !/^(Weapon Mastery|ภาษาเพิ่ม)/.test(x)).map(x => ['I53', x])];

/** ตัวตั้งต้น: Species, Background, Class ทุก Level, ภาษา และ Spell มาจาก Sheet / Ability Score, Feat, Skill และตัวเลือกอื่นให้เลือกใหม่ เพราะ Sheet ไม่ได้จดว่าได้มาตอนไหน */
export function prefill(db, s) {
  const { st: b, d } = stateOf(db, s), st = R.newCharacter(); if (!d) return null;
  Object.assign(st, { name: s.name, mode: 'create', species: { ...st.species, sheet: b.species.sheet, version: b.species.version || '', option: b.species.option || '', choices: b.species.choices?.option2 ? { option2: b.species.choices.option2 } : {} }, languages: [b.languages[0] || '', b.languages[1] || ''], wildShape: b.wildShape, prepared: structuredClone(b.prepared) });
  st.background.sheet = b.background.sheet; st.levels = b.levels.map(l => ({ cls: l.cls, ...(l.subclass ? { subclass: l.subclass } : {}) }));
  const pool = {}; for (const l of b.levels) { const p = (pool[l.cls] ||= { cantrips: [], book: [] }); p.cantrips.push(...(l.spells?.cantrips || [])); p.book.push(...(l.spells?.book || [])); }
  const d1 = R.derive(db, st);
  for (const row of d1.levelRows) for (const c of R.levelChoices(db, st, d1, row)) if (c.type === 'spells') { const p = pool[row.clsName], can = p.cantrips.splice(0, c.cantrips || 0), book = []; for (let i = 0; i < p.book.length && book.length < (c.book || 0);) { if ((spellOf(db, p.book[i])?.level || 9) <= c.maxLevel) book.push(...p.book.splice(i, 1)); else i++; } row.lv.spells = { cantrips: can, book }; }
  // Spell ที่คัดลอกเพิ่มระหว่างเล่นยังเตรียมไม่ได้ในหน้า Builder จึงเอาออกจากรายการเตรียม
  if (st.prepared.Wizard) { const book = new Set(st.levels.flatMap(l => l.spells?.book || []).map(norm)); st.prepared.Wizard = st.prepared.Wizard.filter(n => book.has(norm(n))); }
  st.rebuild = { level: st.levels.length, name: s.name }; return st;
}

let KNOWN = null;
/** ชื่อที่มาจากหนังสือ: บรรทัดที่ไม่อยู่ในนี้คือสิ่งที่ผู้เล่นหรือ DM จดเอง */
function known(db) {
  if (KNOWN) return KNOWN; const out = new Set(['abilityscoreimprovement', 'wildshape', 'feat', 'fightingstyle', 'invocation', 'maneuver']), add = n => { if (n) { out.add(norm(n)); out.add(norm(String(n).replace(/\s*\([^)]*\)\s*$/, ''))); } };
  const deep = a => { for (const e of [].concat(a || [])) if (e && typeof e === 'object') { if (e.name) add(e.name); deep(e.entries); deep(e.items); } };
  for (const c of db.campaign.classes) { const cl = R.getClass(db, c.name), subs = R.campSubclasses(db, c.name).map(x => R.getSubclass(db, c.name, x.sheet)).filter(Boolean); for (let l = 1; l <= 20; l++) for (const f of [...R.classFeaturesAt(db, cl, l), ...subs.flatMap(q => R.subclassFeaturesAt(db, q, l))]) { add(f.ref.split('|')[0]); add(f.data?.name); deep(f.data?.entries); } }
  for (const f of R.featPickerItems(db, [...ALL_FEATS, 'fightingStyles'])) { add(f.label); add(f.feat.name); } for (const o of db.campaign.otherOptions) { add(o.sheet); add(o.name); } for (const o of db.optionalfeatures) add(o.name);
  for (const sp of db.campaign.species) for (const v of [undefined, ...(sp.chooseVersion ? R.speciesVersions(db, sp).map(x => x._versionName) : [])]) { try { for (const e of R.getRace(db, { species: { sheet: sp.sheet, version: v || '', option: '', choices: {} }, levels: [] })?.entries || []) if (e?.name) add(e.name); } catch { /* บางเผ่าต้องเลือกสายก่อน */ } }
  return (KNOWN = out);
}
const mine = (db, t, own) => { const K = known(db), cut = t.replace(/\s*\([^)]*\)\s*$/, ''); return !own.has(norm(t)) && ![t, cut, bare(t), bare(cut), t.split(':')[0]].some(x => K.has(norm(x))); };

/** บรรทัดที่ผู้เล่นหรือ DM จดเอง ไม่ได้มาจากกฎของตัวละครนี้ */
export function ownLines(db, lines, st, d) { const own = new Set(featureGroups(db, st, d).flatMap(g => g.items).map(norm)); return lines.filter(l => mine(db, l.text, own)); }

/** สิ่งที่ต้องถามก่อนส่ง: ของที่คืน และสิ่งที่ได้ระหว่างเล่นซึ่งตัวใหม่ไม่ได้มาเอง / on = ค่าที่ติ๊กให้ก่อน */
export function choices(db, s, st) {
  const { st: b, d: d0 } = stateOf(db, s), d = R.derive(db, st), P = build21Payload(db, st, d, null), v = P.cells['v2.1'], has = c => d.classOrder.includes(c), had = c => d0.classOrder.includes(c);
  const plans = new Set(!has('Artificer') || !d.optionals.length ? d0.optionals.filter(o => o.cls === 'Artificer').flatMap(o => o.chosen.map(x => norm(bare(x)))) : []);
  const drop = i => (had('Wizard') && !has('Wizard') && /^spellbook$/i.test(i.name) ? 'เป็นของ Wizard' : plans.has(norm(i.name)) ? 'สร้างด้วย Feature ของ Artificer' : '');
  const items = s.items.map(i => ({ id: cellOf(i), name: i.name, qty: i.qty, why: drop(i), on: !!drop(i) }));
  const own = new Set([...featureGroups(db, b, d0), ...featureGroups(db, st, d)].flatMap(g => g.items).map(norm)), lines = s.lines.filter(l => mine(db, l.text, own)).map(l => ({ id: l.text, name: l.text, on: true }));
  const now = Array.from({ length: 11 }, (_, i) => v['R' + (46 + i)]).filter(Boolean), langs = minus(s.langs, ['Common', ...now]).map(n => ({ id: n, name: n, on: false }));
  const tools = profs(s.cells).filter(([, n]) => !profs(v).some(([, m]) => norm(m) === norm(n))).map(([cell, n]) => ({ id: cell + '|' + n, name: n, on: false }));
  const feats = b.extraFeats.filter(f => !d.feats.some(x => x.name === f.name)).map(f => ({ id: f.sheet || f.name, name: f.sheet || f.name, on: false }));
  const book0 = b.levels.flatMap(l => l.spells?.book || []), wiz = d.spellcasting.find(c => c.bookMax), max0 = d0.spellcasting.find(c => c.bookMax)?.bookMax || 0, all1 = wiz ? spellLayout(db, d).placed.map(p => p.name) : [], can = wiz ? new Set(spellFilter(db, `class=${wiz.listClass}`).map(x => norm(x.name))) : new Set(), over = book0.length > max0;
  const spells = wiz ? minus(book0, all1).filter(n => can.has(norm(n))).map(n => ({ id: n, name: n, on: over })) : [];
  return { items, lines, langs, tools, feats, spells, over: over ? book0.length - max0 : 0 };
}
export const startKeep = c => ({ drop: c.items.filter(i => i.on).map(i => i.id + '|' + i.name), ...Object.fromEntries(['lines', 'langs', 'tools', 'feats', 'spells'].map(k => [k, c[k].filter(x => x.on).map(x => x.id)])) });

/** ตัวใหม่รวมสิ่งที่เก็บไว้จากการเล่น */
export function withKept(db, s, st0, keep) {
  const st = structuredClone(st0), b = stateOf(db, s).st; st.start5 = false; st.magicItem = {}; st.shop = { log: [] }; st.mode = 'create'; st.rebuild = st.rebuild || { level: st.levels.length };
  st.extraFeats = b.extraFeats.filter(f => (keep.feats || []).includes(f.sheet || f.name));
  const w = st.levels.filter(l => l.cls === 'Wizard').pop(); if (w && keep.spells?.length) { w.spells = { cantrips: [], book: [], ...w.spells }; w.spells.book = uniq([...w.spells.book, ...keep.spells]); }
  return st;
}
/** → { d, changes, rows, gone, warn, stop } rows = [หัวข้อ, เดิม, ใหม่] */
export function rebuildPlan(db, s, st0, keep = {}) {
  const base = stateOf(db, s), st = withKept(db, s, st0, keep), d = R.derive(db, st), P = build21Payload(db, st, d, null), V = P.cells['v2.1'], N = P.notes['v2.1'] || {}, Z = P.styles['v2.1'] || {}, C = s.cells, changes = [], warn = [], stop = [];
  const put = (tab, cell, from, to, more = {}) => { to = to ?? ''; if (from === null || text(from) !== text(to) || more.note !== undefined || more.fill || more.head !== undefined) changes.push({ cell: `${tab}!${cell}`, from, to: typeof to === 'number' ? to : String(to), ...more }); }, main = (cell, to, more) => put('v2.1', cell, C[cell] ?? '', to, more);
  if (st.levels.length !== s.level) stop.push(`คำขอนี้เป็น Level ${st.levels.length} แต่ใน Sheet เป็น Level ${s.level} ให้แก้ใน Character Builder`);
  if (d.levelRows.length !== st.levels.length) stop.push('ยังเลือก Class ไม่ครบทุก Level');

  put('v2.1', 'C6', s.name, st.name || s.name); main('T5', classString(db, st, d)); put('v2.1', 'T7', s.species, V.T7); put('v2.1', 'AJ11', s.background, V.AJ11);
  for (const a of s.abilities) { put('v2.1', a.cell, a.base ?? '', V[a.cell]); if (a.bonus) put('v2.1', 'D' + a.cell.slice(1), a.bonus, ''); }
  for (const k of s.skills) { const to = V[k.cell] ?? 0; if (text(k.raw || 0).toLowerCase() !== text(to)) put('v2.1', k.cell, k.raw, to); }
  // ---- ภาษา Tool และ Proficiency
  const langs = uniq([...Array.from({ length: 11 }, (_, i) => V['R' + (46 + i)]).filter(Boolean), ...(keep.langs || [])]); for (let i = 0; i < 11; i++) main('R' + (46 + i), langs[i] || ''); if (langs.length > 11) warn.push(`ช่องภาษาเต็ม ต้องจดเอง: ${langs.slice(11).join(', ')}`); main('AS57', 1 + Math.min(11, langs.length));
  for (const [cell, sep] of [['I51', ', '], ['I52', ', '], ['I53', '; ']]) main(cell, uniq([...listOf(V[cell], sep), ...(keep.tools || []).filter(t => t.startsWith(cell + '|')).map(t => t.slice(cell.length + 1))]).join(sep));
  for (let r = 37; r <= 42; r++) main('R' + r, V['R' + r] || '');
  for (const c of ['AR60', 'AR61', 'AR62']) main(c, V[c] || ''); if (text(s.resist) !== text(P.cells.Additional.AR80)) put('Additional', 'AR80', s.resist, P.cells.Additional.AR80 || '');
  main('C91', d.spellcasting[0]?.cls || '');
  if (Number.isFinite(s.hpNow) && text(C.R17)) main('R17', d.hp.total);

  // ---- Spell ทุกช่อง
  const cur = new Map(s.spells.map(x => [`${x.tab}!${x.cell}`, x]));
  for (const lv of Object.keys(SPELLS)) for (const p of spellSlots(+lv)) {
    const T = P.cells[p.tab] || {}, name = text(T[p.cell]), was = cur.get(`${p.tab}!${p.cell}`); if (!name && !was) continue;
    const grey = P.styles[p.tab]?.[p.cell] === 'always', box = +lv ? (T[p.box] ? 1 : 0) : 'c', same = was && norm(was.name) === norm(name), paint = !was || was.always !== grey ? { fill: grey ? 'grey' : 'none' } : {};
    if (!same || paint.fill) put(p.tab, p.cell, was ? was.name : null, name, { ...(same ? {} : { note: P.notes[p.tab]?.[p.cell] || '' }), ...paint });
    if (!was || text(was.raw) !== text(box) || paint.fill) put(p.tab, p.box, was ? was.raw : null, box, paint);
  }
  const lost = spellLayout(db, d).overflow; if (lost.length) warn.push(`ช่อง Spell ใน Sheet ไม่พอ ต้องจดเอง: ${lost.flatMap(o => o.names).join(', ')}`);

  // ---- รายการ Feature: ของตัวใหม่ แล้วต่อด้วยบรรทัดที่จดเอง
  const kept = s.lines.filter(l => (keep.lines || []).includes(l.text)), lay = layoutFeatures([...featureGroups(db, st, d), ...(kept.length ? [{ head: 'NOTES', items: kept.map(l => l.text) }] : [])]), noted = new Map(kept.map(l => [l.text, s.notes?.[l.cell] || ''])), byText = new Map(Object.entries(V).filter(([a]) => /^(C|P|AC)(59|[67]\d|8[0-4])$/.test(a)).map(([a, t]) => [t, N[a] || '']));
  for (const c of FEATS.cols) for (let r = FEATS.rows[0]; r <= FEATS.rows[1]; r++) { const a = c + r, now = text(lay.cells[a]), was = text(C[a]), head = lay.headers.includes(a), note = now && !head ? (noted.get(now) ?? byText.get(now) ?? '') : ''; if (now === was && note === (s.notes?.[a] || '')) continue; main(a, now, { ...(note !== (s.notes?.[a] || '') ? { note } : {}), head }); }
  if (lay.overflow.length) warn.push(`ช่อง Feature ใน Sheet ไม่พอ ต้องจดเอง: ${lay.overflow.join(', ')}`);

  // ---- ของที่คืน รวมช่องที่สวมและ Attack ที่เป็นชื่อเดียวกัน
  const gone = []; for (const i of s.items) { if (!(keep.drop || []).includes(cellOf(i) + '|' + i.name)) continue; const [q, n, c, w] = BAGS[i.bag].map(x => x + i.row); gone.push(i.name); [[q, i.raw[0], ''], [n, i.name, ''], [c, i.raw[1], ''], [w, i.raw[2], 0]].forEach(([a, f, t]) => put('Inventory', a, f, t, a === n ? { note: '' } : {})); }
  const left = s.items.filter(i => !(keep.drop || []).includes(cellOf(i) + '|' + i.name)).map(i => norm(i.name)), off = new Set(gone.map(norm).filter(n => !left.includes(n)));
  for (const a of [...Array.from({ length: 12 }, (_, i) => 'AC' + (45 + i)), ...Array.from({ length: 5 }, (_, i) => 'R' + (32 + i))]) if (off.has(norm(C[a]))) main(a, '', { note: '' });
  const missing = (keep.drop || []).filter(k => !s.items.some(i => cellOf(i) + '|' + i.name === k)); if (missing.length) warn.push(`ของที่เลือกคืนไม่อยู่ที่เดิมใน Sheet แล้ว: ${missing.map(k => k.split('|')[1]).join(', ')}`);

  // ---- เทียบก่อนกับหลัง
  const J = a => uniq(a.filter(Boolean)).join(', '), d0 = base.d, ab = f => R.ABIL.map(k => `${k.toUpperCase()} ${f(k)}`).join(' '), prof = x => J(Object.keys(x)), opts = x => J(x.optionals.flatMap(o => o.chosen.map(bare))), sp = f => J(s.spells.filter(f).map(x => x.name)), pl = spellLayout(db, d).placed;
  const rows = [['ชื่อ', s.name, st.name || s.name], ['Class', s.cls, classString(db, st, d)], ['Species', s.species, V.T7], ['Background', s.background, V.AJ11], ['Ability', ab(k => { const a = s.abilities.find(x => x.k.toLowerCase() === k); return a.score ?? a.base; }), ab(k => d.ab[k].total)], ['Feat', J(d0?.feats.map(f => f.sheet || f.name) || []), J(d.feats.map(f => f.sheet || f.name))], ['Skill', J(s.skills.filter(k => ['1', 'e'].includes(k.prof)).map(k => k.name + (k.prof === 'e' ? ' (Expertise)' : ''))), J(Object.keys(d.skills).map(k => k + (d.skills[k].exp ? ' (Expertise)' : '')))], ['ตัวเลือกของ Class', d0 ? opts(d0) : '', opts(d)], ['ภาษา', J(minus(s.langs, ['Common'])), J(langs)], ['Tool และ Proficiency', J(profs(C).map(x => x[1])), J(changesTo(changes, C))], ['Cantrip', sp(x => !x.lv), J(pl.filter(x => !x.level).map(x => x.name))], ['Spell', sp(x => x.lv), J(pl.filter(x => x.level).map(x => x.name))]]
    .filter(r => { const f = t => text(t).split(', ').map(norm).sort().join('|'); return f(r[1]) !== f(r[2]); });
  const dup = changes.map(c => c.cell).filter((c, i, a) => a.indexOf(c) !== i); if (dup.length) { console.error('duplicate cells', dup); stop.push('ระบบคิดช่องที่จะเขียนซ้ำกัน แจ้ง DM'); }
  return { d, st, changes, rows, gone, warn, stop, hp: d.hp.total, issues: d.issues, check: d.warnings || [] };
}
const changesTo = (ch, C) => { const get = c => ch.find(x => x.cell === 'v2.1!' + c)?.to ?? C[c]; return profs({ I51: get('I51'), I52: get('I52'), I53: get('I53') }).map(x => x[1]); };
