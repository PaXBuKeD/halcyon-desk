// ตัวละครสมมติสำหรับโหมดทดลองและเทสต์ ไม่ใช่ตัวละครของผู้เล่นคนไหน
import { colNum } from './sheet21.js';
const M = { AR59: '▽ web: feats / invocations / fighting styles (AR60:AR62)', C6: 'Maren Holloway', T5: 'Life Cleric 5', T7: 'Human', AJ11: 'Acolyte', AJ28: 'Neutral Good', AL6: 5, AE7: 30, H14: 3, R12: 18, V12: 0, Z12: '30', U16: 38, C45: 14,
  C15: 14, C13: 2, C20: 10, C18: 0, C25: 14, C23: 2, C30: 8, C28: -1, C35: 18, C33: 4, C40: 12, C38: 1, I17: 2, I18: 0, I19: 2, I20: -1, I21: 7, I22: 4, H21: '1', H22: '1',
  R32: 'Mace', Y32: 5, AC32: '1d6+2[bludgeoning]|Simple Melee Weapon Attack', AC45: 'Chain Mail', AC46: 'Shield', R45: 'Common', R46: 'Celestial', R47: 'Dwarvish',
  C91: 'Cleric', U91: 'Wisdom', AB91: 15, AI91: 7, AK101: 4, E107: 3, AK113: 2,
  C59: 'ORIGIN · HUMAN · ACOLYTE', C60: 'Resourceful', C61: 'Skillful', C62: 'Magic Initiate', P59: 'CLERIC 5 · LIFE', P60: 'Spellcasting', P61: 'Divine Order', P62: 'Protector', P63: 'Channel Divinity', P64: 'Disciple of Life', P65: 'Preserve Life', P66: 'Sear Undead', AC59: 'FEATS & FIGHTING STYLES', AC60: 'War Caster' };
['Acrobatics', 'Animal Handling', 'Arcana', 'Athletics', 'Deception', 'History', 'Insight', 'Intimidation', 'Investigation', 'Medicine', 'Nature', 'Perception', 'Performance', 'Persuasion', 'Religion', 'Sleight of Hand', 'Stealth', 'Survival'].forEach((n, i) => { const p = { Insight: 1, Medicine: 1, Religion: 1, Persuasion: 1 }[n] ? '1' : '0'; M['J' + (25 + i)] = n; M['H' + (25 + i)] = p; M['I' + (25 + i)] = [0, 4, -1, 2, 1, -1, 7, 1, -1, 7, -1, 4, 1, 4, 2, 0, 0, 4][i]; });
const put = (list, col, row, on) => list.forEach((n, i) => { M[col[1] + (row + i)] = n; M[col[0] + (row + i)] = on; });
put(['Guidance', 'Sacred Flame', 'Spare the Dying'], ['M', 'N'], 96, 'c'); put(['Light'], ['W', 'X'], 96, 'c');
put(['Bless', 'Cure Wounds', 'Healing Word', 'Shield of Faith', 'Guiding Bolt'], ['C', 'D'], 100, 1); put(['Sanctuary', 'Detect Magic'], ['M', 'N'], 100, 1);
put(['Aid', 'Lesser Restoration', 'Spiritual Weapon'], ['M', 'N'], 106, 1); put(['Hold Person'], ['W', 'X'], 106, 1);
put(['Mass Healing Word', 'Revivify', 'Spirit Guardians'], ['C', 'D'], 112, 1); put(['Dispel Magic'], ['M', 'N'], 112, 1);
const I = { D3: 8, D6: 14, D12: 465 };
[['Chain Mail', 1, 75, 55], ['Shield', 1, 10, 6], ['Mace', 1, 5, 4], ['Holy Symbol', 1, 5, 1], ['Potion of Healing', 2, 50, 0.5], ['Rope', 1, 1, 5], ['Ration', 6, '5 sp', 2]].forEach(([n, q, c, w], i) => { const r = 3 + i; Object.assign(I, { ['J' + r]: n, ['I' + r]: q, ['R' + r]: c, ['U' + r]: w }); });
export const grid = o => { const rows = []; for (const [a, v] of Object.entries(o)) { const [, c, r] = /^([A-Z]+)(\d+)$/.exec(a); (rows[r - 1] = rows[r - 1] || [])[colNum(c) - 1] = v; } return Array.from(rows, r => Array.from(r || [], v => v ?? '')); };
/** Domain Spells ของ Life Domain เตรียมไว้ตลอด */
export const GREY_DEMO = ['v2.1!D100', 'v2.1!D101', 'v2.1!N106', 'v2.1!N107', 'v2.1!D112', 'v2.1!D113'];
export const setCell = (tabs, a1, v) => { const [, tab, c, r] = /^(.+)!([A-Z]+)(\d+)$/.exec(a1); (tabs[tab][r - 1] = tabs[tab][r - 1] || [])[colNum(c) - 1] = v; };
export const CELLS = { 'v2.1': M, Additional: {}, Inventory: I };
export const TABS = () => Object.fromEntries(Object.entries(CELLS).map(([k, o]) => [k, grid(o)]));
const row = (thread, name, cls, x = {}) => ({ thread, name, player: '@player_a', cls, type: 'GSheet 2.1', status: 'Active', link: 'https://docs.google.com/', threadUrl: 'https://discord.com/', img: '', mine: true, clash: false, can: true, ...x });
export const DEMO = { list: [row('100000000000000001', 'Maren Holloway', 'Life Cleric 5'), row('100000000000000002', 'Tobin Ashgrove', 'Scout Rogue 3'), row('100000000000000003', 'Iselle Varr', 'Fighter 4', { type: 'Sheet เก่า' }), row('100000000000000004', 'Corvin Dale', 'Bard 2', { mine: false, can: false, player: '@player_b' })] };
