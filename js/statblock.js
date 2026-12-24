// stat block ของสัตว์และ companion ที่เปลี่ยนได้ตอน Rest
import { CONFIG } from './rules/config.js';
import { expandVersions, norm } from './rules/data.js';
import { renderEntries, renderTags, entriesToText, tagsToText } from './rules/render.js';
import { crNum, crText } from './rules/wildshape.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SIZE = { T: 'Tiny', S: 'Small', M: 'Medium', L: 'Large', H: 'Huge', G: 'Gargantuan' }, AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'], cap = s => String(s)[0].toUpperCase() + String(s).slice(1);
const md = n => { const v = Math.floor((n - 10) / 2); return (v >= 0 ? '+' : '−') + Math.abs(v); }, sg = n => (n >= 0 ? '+' : '−') + Math.abs(n);

// companion ที่ข้อมูลอยู่ในไฟล์ stat มอนสเตอร์ ไม่ใช่ในข้อความของ Subclass: [ไฟล์ใน bestiary, ตัวเลือก → ชื่อ stat block]
const FILES = ['bestiary/bestiary-xphb.json', 'bestiary/bestiary-au.json'];
const FROM = { primalCompanion: ['XPHB', v => v], vestigeType: ['AU', v => `Vestige Companion (${v})`], primalSpirit: ['GrimHollowPG24', v => v] };
/** โหลดเพิ่มหลังโหลดกฎ ไม่สำเร็จก็ยังใช้หน้า Rest ได้ */
export async function loadCompanions(db) {
  const got = await Promise.allSettled(FILES.map(f => fetch(CONFIG.dataBase + f).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); })));
  got.filter(g => g.reason).forEach(g => console.error(g.reason));
  const all = [...got.flatMap(g => g.value?.monster || []), ...(db.raw.monster || [])].filter(m => m.summonedByClass);
  db.companions = all.flatMap(m => [m, ...expandVersions(m).map(v => ({ ...v, name: v._versionName || v.name }))]); return db;
}
export function companionOf(db, id, option) { const f = FROM[id]; return f ? (db.companions || []).find(m => m.source === f[0] && norm(m.name) === norm(f[1](option))) || null : null; }

const list = v => (v || []).flatMap(x => (typeof x === 'string' ? [x] : [`${[].concat(x.resist || x.immune || x.vulnerable || x.conditionImmune || []).join(', ')} ${x.note || ''}`.trim()])).filter(Boolean).map(cap).join(', ');
const speed = s => Object.entries(s || {}).filter(([k]) => k !== 'canHover').map(([k, v]) => `${k === 'walk' ? '' : cap(k) + ' '}${v.number ?? v} ft.${v.condition ? ' ' + v.condition : ''}`).join(', ');
const WORDS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, ten: 10 }, NAME = { Strength: 'STR', Dexterity: 'DEX', Constitution: 'CON', Intelligence: 'INT', Wisdom: 'WIS', Charisma: 'CHA' };
/** แทนสูตรที่อ้างผู้เล่นด้วยตัวเลขจาก Sheet (me = { sheet, cls, level }) คืน '' ถ้าคิดไม่ได้ */
export function mine(kind, text, me) {
  if (!me) return ''; const ab = n => me.sheet.abilities.find(a => a.k === NAME[n])?.mod;
  if (kind === 'ac') { const m = /^(\d+) (?:plus|\+) your (\w+) modifier/i.exec(text), v = m && ab(m[2]); return v == null ? '' : String(+m[1] + v); }
  if (kind === 'hp') { const m = /^(\d+) (?:plus|\+) (\w+) times your (\w+) level/i.exec(text); return m && WORDS[m[2].toLowerCase()] && m[3] === me.cls ? String(+m[1] + WORDS[m[2].toLowerCase()] * me.level) : ''; }
  return '';
}
const atk = me => (me && norm(me.sheet.casting?.cls) === norm(me.cls) && Number.isFinite(parseInt(me.sheet.casting.atk, 10)) ? sg(parseInt(me.sheet.casting.atk, 10)) : '');
function core(m, me) {
  const ac = [].concat(m.ac || [])[0], acT = ac?.special || String(ac?.ac ?? ac ?? '–'), hpT = m.hp?.special || `${m.hp?.average ?? '–'}${m.hp?.formula ? ` (${m.hp.formula})` : ''}`;
  const val = (k, t, special) => { const n = special ? mine(k, t, me) : ''; return n ? [n, t] : [t, '']; }, type = [].concat(m.type?.type?.choose || m.type?.type || m.type || []).map(cap).join(' / ');
  return { type: `${(m.size || []).map(s => SIZE[s]).join(' / ')} ${type}`, ac: val('ac', acT, ac?.special), hp: val('hp', hpT, m.hp?.special),
    more: [['Speed', speed(m.speed)], ['Skills', Object.entries(m.skill || {}).map(([k, v]) => `${cap(k)} ${v}`).join(', ')], ['Resistance', list(m.resist)], ['Immunity', [list(m.immune), list(m.conditionImmune)].filter(Boolean).join(', ')], ['Senses', [...(m.senses || []).map(tagsToText), m.passive != null && `Passive Perception ${m.passive}`].filter(Boolean).join(', ')], ['Languages', (m.languages || []).join(', ')], ['CR', m.cr != null ? crText(crNum(m.cr)) : ''], ['Proficiency Bonus', m.pbNote ? (me?.sheet.pb ? sg(me.sheet.pb) : m.pbNote) : '']].filter(x => x[1]) };
}
const PARTS = [['trait', 'Traits'], ['action', 'Actions'], ['bonus', 'Bonus Actions'], ['reaction', 'Reactions']];
export function statHtml(m, me, sub = '') {
  const c = core(m, me), a = atk(me), row = (k, [v, why]) => `<li><b>${k}</b> ${renderTags(v)}${why ? ` <small>${renderTags(why)}</small>` : ''}</li>`;
  const fix = e => (a ? JSON.parse(JSON.stringify(e).replace(/\{@hitYourSpellAttack [^}]*\}/g, `${a} (Spell attack)`)) : e);
  return `<h3>${esc(m.name)}</h3><p class="mut">${esc([c.type, sub].filter(Boolean).join(' / '))}</p><ul class="facts">${row('AC', c.ac)}${row('HP', c.hp)}${c.more.map(([k, v]) => row(k, [v, ''])).join('')}</ul>
  <dl class="abil mini">${AB.map(k => `<div><dt>${k.toUpperCase()}</dt><dd>${m[k]}</dd><small>${md(m[k])}</small></div>`).join('')}</dl>
  <div class="ent">${PARTS.filter(([k]) => m[k]?.length).map(([k, t]) => `<h4>${t}</h4>${m[k].map(x => { const h = renderEntries(fix(x.entries)), n = `<b>${renderTags(x.name)}.</b> `; return h.startsWith('<p>') ? '<p>' + n + h.slice(3) : `<p>${n}</p>${h}`; }).join('')}`).join('')}</div>`;
}
/** ข้อความสำหรับ Note ใน Sheet: เก็บสูตรไว้ ไม่ใส่ตัวเลข เพราะ Note ไม่เปลี่ยนตาม Level */
export function statText(m) {
  const c = core(m), L = [`${m.name} · ${c.type}`, [`AC ${c.ac[0]}`, `HP ${c.hp[0]}`, ...c.more.map(([k, v]) => `${k} ${v}`)].map(tagsToText).join('\n'), AB.map(k => `${k.toUpperCase()} ${m[k]} (${md(m[k])})`).join('  ')];
  for (const [k, t] of PARTS) if (m[k]?.length) L.push(t.toUpperCase(), ...m[k].map(x => entriesToText([{ name: x.name, entries: x.entries }]))); return L.join('\n\n');
}
