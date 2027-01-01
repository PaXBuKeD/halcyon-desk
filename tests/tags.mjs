// ทดสอบ Tag โพสต์ตัวละคร: node tests/tags.mjs
import assert from 'node:assert/strict';
import { FORUM_TAGS as F, levelTags, forumTags, classParts } from '../js/cardembed.js';
import { followTags, lastTags } from '../worker/tags.js';
const [T1, T2, T3, T4] = F.tier, C = F.cls; let n = 0; const t = async (name, f) => { await f(); n++; console.log('✓', name); };
await t('อ่าน Class และ Tier จากข้อความ', () => {
  for (const [s, want] of [['Heroic  Sorcerer 5 Paladin 2', [T2, C.Sorcerer, C.Paladin]], ['Wizard 5 / Rogue 1', [T2, C.Wizard, C.Rogue]], ['Paladin 2 Adventurers Bard 3', [T2, C.Bard, C.Paladin]], ['Paladin Slaughter 5', [T2, C.Paladin]], ['wizard 2', [T1, C.Wizard]], ['Druid 4', [T1, C.Druid]], ['Druid 10', [T2, C.Druid]], ['Druid 11', [T3, C.Druid]], ['Druid 16', [T3, C.Druid]], ['Druid 17', [T4, C.Druid]], ['Druid 20', [T4, C.Druid]], ['Wizard', []], ['', []], ['Blob 3', []], ['Path of the Primal Spirit Barbarian 7', [T2, C.Barbarian]]]) assert.deepEqual(levelTags(s), want, s);
  assert.equal(classParts('Monk 1 Rogue 2')[0].name, 'Rogue');
  assert.deepEqual(forumTags({ T5: 'Bard 1 Monk 2 Rogue 3 Wizard 4', C150: 'Female' }), [T2, F.gender.Female, C.Wizard, C.Rogue, C.Monk]);
});
{
  const { DatabaseSync } = await import('node:sqlite'), sql = new DatabaseSync(':memory:');
  const stmt = (q, a = []) => ({ bind: (...b) => stmt(q, b), first: async () => sql.prepare(q).get(...a) ?? null, run: async () => sql.prepare(q).run(...a) }), DB = { prepare: q => stmt(q), batch: async l => { for (const s of l) await s.run(); } };
  const id = i => '15800000000000000' + i, reg = {}, posts = {}; let patches = [], deny = '', dudes = 0, down = false;
  const bot = { id: 'tally', perm: 0n, allow: 1n << 34n, token: 'Bot t' }, see = String((1n << 10n) | (1n << 16n));
  const put = (i, cls, tags, archived = false, parent = 'forum') => { reg[id(i)] = cls; posts[id(i)] = { id: id(i), name: 'n' + i, parent_id: parent, applied_tags: tags, thread_metadata: { archived, archive_timestamp: '2026-12-01T00:00:00Z' } }; };
  globalThis.fetch = async (url, o = {}) => {
    const u = new URL(url), J = (x, status = 200) => new Response(JSON.stringify(x), { status });
    if (u.host === 'api.notion.com') return J({ results: Object.entries(reg).map(([th, c]) => ({ id: th, properties: { 'Class / Level': { rich_text: [{ plain_text: c }] }, Thread: { url: 'https://discord.com/channels/77/' + th } } })) });
    assert.equal(u.host, 'discord.com'); if (down) return J({ message: 'down' }, 503); if (o.headers.Authorization !== bot.token) return J({ message: '401: Unauthorized' }, 401);
    if (u.pathname.endsWith('/users/@me')) return J({ id: bot.id, username: 'Tally' });
    if (u.pathname.endsWith('/roles')) return J([{ id: '77', permissions: see }, { id: 'r1', permissions: String(bot.perm) }, { id: 'r2', permissions: '8' }]);
    if (u.pathname.endsWith('/members/tally')) return J({ roles: ['r1'] });
    if (u.pathname.endsWith('/channels/forum')) return J({ permission_overwrites: [{ id: 'r1', allow: String(bot.allow), deny: '0' }] });
    if (u.pathname.endsWith('/threads/active')) return J({ threads: Object.values(posts).filter(p => !p.thread_metadata.archived) });
    if (u.pathname.endsWith('/archived/public')) return J({ threads: Object.values(posts).filter(p => p.thread_metadata.archived), has_more: false });
    const p = posts[u.pathname.split('/').at(-1)], b = JSON.parse(o.body); assert.equal(o.method, 'PATCH'); if (p.id === deny) return J({ code: 50013, message: 'Missing Permissions' }, 403);
    if (p.thread_metadata.archived && b.archived !== false) return J({ code: 50083, message: 'Thread is archived' }, 400);
    patches.push(p.id); if (b.applied_tags) { assert(b.applied_tags.length <= 5); p.applied_tags = b.applied_tags; } if ('archived' in b) p.thread_metadata.archived = b.archived; return J(p);
  };
  const env = { GUILD_ID: '77', CHARACTER_FORUM: 'forum', DISCORD_CLIENT_ID: 'tally', REGISTRY_DB: 'r', NOTION_TOKEN: 'n', BOT_TOKEN: 't', ATLAS_NOTES: DB, FORUM_TAGS: 'dry', DUDE: { fetch: async (u, o) => { dudes++; return Response.json({ list: JSON.parse(o.body).posts.map(p => ({ thread: p.thread, res: 'same' })) }); } } };
  const { forget } = await import('../worker/registry.js'), run = async () => { forget(); patches = []; return Object.fromEntries((await followTags(env)).list.map(x => [x.thread, x.res])); }, G = F.gender.Male;
  put(1, 'Druid 5', [T1, G, C.Druid]); put(2, 'Monk 3', [C.Monk, T1, F.retire]); put(3, 'Bard 1 Monk 2 Rogue 3 Wizard 4', [G, '999', T1]); put(4, 'Rogue 5', [T1, C.Rogue], true); put(5, 'ไม่มีเลข', [T1]);
  await t('dry ไม่แก้อะไร', async () => { const r = await run(); assert.equal(r[id(1)], 'would'); assert.equal(patches.length, 0); });
  await t('Tally ยังไม่พร้อม = น้อง Dude ทำแทน และจดว่าใครทำ', async () => {
    const who = async () => { dudes = 0; await run(); const l = await lastTags(env); assert.equal(dudes, l.by === 'dude' ? 1 : 0); assert.equal(patches.length, 0); return l.by + l.why; };
    assert.equal(await who(), 'tally'); env.BOT_TOKEN = ''; assert.equal(await who(), 'dudetags_token'); env.BOT_TOKEN = 'bad'; assert.equal(await who(), 'dudetags_token'); env.BOT_TOKEN = 't';
    bot.id = 'dude'; assert.equal(await who(), 'dudetags_token'); bot.id = 'tally'; bot.allow = 0n; assert.equal(await who(), 'dudetags_perm'); bot.perm = 8n; assert.equal(await who(), 'tally'); bot.perm = 0n; bot.allow = 1n << 34n;
    down = true; dudes = 0; await assert.rejects(run()); assert.equal(dudes, 0); down = false; const d = env.DUDE; delete env.DUDE; assert.equal(await who(), 'tally'); bot.allow = 0n; await assert.rejects(run()); bot.allow = 1n << 34n; env.DUDE = d;
  });
  env.FORUM_TAGS = 'on';
  await t('เปลี่ยน Tier/Class คง Tag อื่น ตัด Class ที่ Level น้อย โพสต์ที่เก็บแล้วยังเก็บอยู่ อ่านไม่ออกไม่แตะ', async () => {
    const r = await run(); assert.deepEqual([1, 2, 3, 4].map(i => r[id(i)]), ['changed', 'same', 'changed', 'changed']);
    assert.deepEqual(posts[id(1)].applied_tags, [G, T2, C.Druid]); assert.deepEqual(posts[id(3)].applied_tags, [G, '999', T2, C.Wizard, C.Rogue]); assert.deepEqual(posts[id(4)].applied_tags, [T2, C.Rogue]); assert(posts[id(4)].thread_metadata.archived); assert.deepEqual(posts[id(5)].applied_tags, [T1]);
    assert.equal(sql.prepare('SELECT count(*) c FROM desk_tags').get().c, 3); assert.deepEqual(JSON.parse(sql.prepare('SELECT old FROM desk_tags WHERE thread=?').get(id(1)).old), [T1, G, C.Druid]);
  });
  await t('ทำซ้ำไม่แก้อีก', async () => { await run(); assert.equal(patches.length, 0); });
  await t('ไม่มีสิทธิ์ โพสต์หาย หรืออยู่ห้องอื่น ไม่ทำให้ตัวอื่นพลาด และไม่ทิ้ง log ค้าง', async () => { deny = id(1); reg[id(1)] = 'Druid 11'; reg[id(9)] = 'Monk 1'; put(6, 'Monk 1', [], false, 'other'); reg[id(2)] = 'Monk 5'; const r = await run(); assert.match(r[id(1)], /failed/); assert.equal(r[id(9)], 'missing'); assert.equal(r[id(6)], 'missing'); assert.equal(r[id(2)], 'changed'); assert(posts[id(2)].applied_tags.includes(F.retire)); assert.equal(sql.prepare('SELECT count(*) c FROM desk_tags').get().c, 4); deny = ''; });
  await t('แก้ไม่เกิน 8 ต่อรอบ ที่เหลือรอบหน้า', async () => { for (let i = 10; i < 22; i++) put(i, 'Bard 5', []); let r = await run(); assert.equal(Object.values(r).filter(x => x === 'changed').length, 8); assert(Object.values(r).includes('later')); r = await run(); assert(!Object.values(r).includes('later')); });
}
console.log(n + ' ผ่าน');
