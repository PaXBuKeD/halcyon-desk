// สร้างจาก js/sheet.js ของ Character Builder ด้วย scripts/sync_rules.mjs
import { entriesToText } from './render.js';
const SCHOOL = { A: 'Abjuration', C: 'Conjuration', D: 'Divination', E: 'Enchantment', V: 'Evocation', I: 'Illusion', N: 'Necromancy', T: 'Transmutation' };
const UNIT = { action: 'Action', bonus: 'Bonus Action', reaction: 'Reaction', minute: 'minute', hour: 'hour' };
export function spellNote(s) {
  const school = SCHOOL[s.school] || s.school;
  const head = s.level ? `Level ${s.level} ${school}` : `${school} Cantrip`;
  const time = (s.time || []).map((t) => `${t.number} ${UNIT[t.unit] || t.unit}${t.number > 1 && !['action', 'bonus', 'reaction'].includes(t.unit) ? 's' : ''}${t.condition ? ', ' + entriesToText([t.condition]).trim() : ''}`).join(' or ') + (s.meta?.ritual ? ' or Ritual' : '');
  const r = s.range || {};
  const range = r.distance ? (['self', 'touch', 'sight', 'unlimited'].includes(r.distance.type) ? r.distance.type[0].toUpperCase() + r.distance.type.slice(1) : `${r.distance.amount} ${r.distance.type}`) + (r.type && !['point'].includes(r.type) ? ` (${r.type})` : '') : r.type || '';
  const c = s.components || {};
  const comp = [c.v && 'V', c.s && 'S', c.m && `M (${entriesToText([typeof c.m === 'object' ? c.m.text : c.m]).trim()})`].filter(Boolean).join(', ');
  const dur = (s.duration || []).map((x) => (x.type === 'timed' ? `${x.concentration ? 'Concentration, up to ' : ''}${x.duration.amount} ${x.duration.type}${x.duration.amount > 1 ? 's' : ''}` : x.type === 'instant' ? 'Instantaneous' : x.type === 'permanent' ? 'Until dispelled' : x.type)).join(' or ');
  const body = entriesToText(s.entries) + (s.entriesHigherLevel ? '\n\n' + entriesToText(s.entriesHigherLevel) : '');
  return `${head}\nCasting Time: ${time}\nRange: ${range}\nComponents: ${comp}\nDuration: ${dur}\n\n${body}`.slice(0, 20000);
}

