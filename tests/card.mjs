// ทดสอบการ์ดและการเปิดโพสต์: node tests/card.mjs (จำลอง Discord, Notion, Google) / --serve = เปิดไว้ลองหน้าเว็บ
import assert from 'node:assert/strict';
import worker from '../worker/worker.js';
const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const pem = '-----BEGIN PRIVATE KEY-----\n' + Buffer.from(await crypto.subtle.exportKey('pkcs8', kp.privateKey)).toString('base64') + '\n-----END PRIVATE KEY-----\n';
const env = { SITE_URL: 'https://paxbuked.github.io/halcyon-desk/', GUILD_ID: '77', SESSION_SECRET: 'x'.repeat(40), REGISTRY_DB: 'reg', REBUILD_DB: 'remakes', NOTION_TOKEN: 'nt', CHARACTER_FORUM: 'forum', BUG_CHANNEL: '99', LIVE: 'on', DISCORD_WEBHOOK: 'https://discord.com/api/webhooks/1/abc', GOOGLE_KEY: JSON.stringify({ client_email: 'bot@p.iam', private_key: pem, private_key_id: 'k' }) };
const ID = c => c.repeat(30), T = i => '15800000000000000' + i, U = i => '10000000000000000' + i, OLD = 'https://paxbuked.github.io/Halcyon-Chronicle-Character-Builder/card.html';
const sheets = { [ID('a')]: { tab: 'v2.1', C6: 'Maren', T5: 'Life Cleric 5', T7: 'Human', C150: 'Female', AR59: '▽ web: x' }, [ID('b')]: { tab: 'v2.1', C6: 'Bob', T5: 'Bard 2', T7: 'Elf', AR59: '' }, [ID('n')]: { tab: 'v2.1', C6: 'Nova', T5: 'Wizard 5 / Rogue 1', T7: 'Orc', C150: 'Male', C176: 'https://img.test/n.png', AR59: '▽ web: x', maker: U(1) }, [ID('o')]: { tab: 'Sheet หลัก', C6: 'Olda', T5: 'Monk 3' }, [ID('e')]: { tab: 'v2.1', C6: '' } };
const text = s => ({ rich_text: [{ plain_text: s }] }), row = (id, name, uid, sheet, thread) => ({ id, properties: { 'ชื่อตัวละคร': { title: [{ plain_text: name }] }, 'ผู้เล่น': text('@p' + uid.at(-1)), 'Discord ID': text(uid), 'ประเภท Sheet': { select: { name: 'GSheet 2.1' } }, 'สถานะ': { select: { name: 'Active' } }, 'ลิงก์ Sheet': { url: `https://docs.google.com/spreadsheets/d/${sheet}/edit` }, Thread: { url: 'https://discord.com/channels/77/' + thread } } });
const reg = [row('r1', 'Maren', U(1), ID('a'), T(1)), row('r2', 'Bob', U(2), ID('b'), T(2))];
const msgs = { [T(1)]: { content: `**Player:** <@${U(1)}>\n📜 [อัปเดตการ์ดจาก Sheet](<${OLD}?s=${ID('a')}&t=${T(1)}>)`, embeds: [{ title: 'Maren', image: { url: 'https://cdn.discordapp.com/attachments/1/5/old.png?ex=1' } }], attachments: [{ id: '5', filename: 'old.png', url: 'https://cdn.discordapp.com/attachments/1/5/old.png?ex=2' }] }, [T(2)]: { content: 'x', embeds: [], attachments: [] } };
const patches = [], made = []; const rb = []; let writes = 0, notionDown = false, hookDown = 0;
const near = globalThis.fetch;
/** เหมือน Discord จริง: ไฟล์ที่ embed ใช้ผ่าน attachment:// ไม่อยู่ใน attachments ถ้า embed ใช้ลิงก์ตรง ไฟล์จะโผล่แยก (ภาพขึ้นสองครั้ง) */
let fileNo = 900;
function claim(x, body) {
  let files = x.files || x.attachments || []; if (body.attachments) files = [...files.filter(f => body.attachments.some(a => a.id === f.id)), ...(body.file ? [{ id: String(++fileNo), filename: body.file, url: `https://cdn.discordapp.com/attachments/1/${fileNo}/${body.file}?ex=9` }] : [])];
  const url = body.embeds[0].image?.url || '', own = url.startsWith('attachment://') && files.find(f => f.filename === url.slice(13)); x.files = files; x.attachments = files.filter(f => f !== own);
  x.embeds = body.embeds.map((e, i) => (i || !url.startsWith('attachment://') ? e : { ...e, image: own ? { url: own.url } : undefined }));
}
globalThis.fetch = async (url, init = {}) => {
  const J = (o, status = 200) => new Response(JSON.stringify(o), { status }), u = new URL(url);
  if (u.host === 'oauth2.googleapis.com') return J({ access_token: 't', expires_in: 3600 });
  if (u.host === 'img.test') return u.pathname === '/n.png' ? new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/png' } }) : new Response('<html>', { headers: { 'Content-Type': 'text/html' } });
  if (u.host === 'cdn.discordapp.com') return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/png' } });
  if (u.host === 'api.notion.com' && (u.pathname.includes('remakes') || (init.body && JSON.parse(init.body).parent?.database_id === 'remakes'))) {
    const b = JSON.parse(init.body), show = p => JSON.parse(JSON.stringify(p), (k, v) => (v?.text?.content !== undefined ? { plain_text: v.text.content } : v));
    if (u.pathname.endsWith('/query')) return J({ results: rb.filter(r => (b.filter.select ? r.properties['สถานะ'].select.name === b.filter.select.equals : r.properties.Thread.rich_text[0].plain_text === b.filter.rich_text.equals)).slice().reverse() });
    const r = { id: 'rq' + rb.length, created_time: new Date().toISOString(), properties: show(b.properties) }; rb.push(r); return J(r);
  }
  if (u.host === 'api.notion.com') { if (u.pathname.endsWith('/query')) return J({ results: reg }); if (notionDown) return J({}, 500); const b = JSON.parse(init.body); if (init.method === 'PATCH') { const r = reg.find(x => u.pathname.endsWith(x.id)); Object.assign(r.properties, JSON.parse(JSON.stringify(b.properties), (k, v) => (v?.text?.content !== undefined ? { plain_text: v.text.content } : v))); return J({}); } assert.equal(b.parent.database_id, 'reg'); reg.push({ id: 'r' + (reg.length + 1), children: b.children, properties: JSON.parse(JSON.stringify(b.properties), (k, v) => (v?.text?.content !== undefined ? { plain_text: v.text.content } : v)) }); return J({}); }
  if (u.host === 'discord.com') {
    const body = init.body instanceof FormData ? { ...JSON.parse(init.body.get('payload_json')), file: init.body.get('files[0]')?.name } : init.body && JSON.parse(init.body), m = /\/messages\/(\d+)/.exec(u.pathname);
    if (m) { const x = msgs[m[1]]; if (!x) return J({ code: 10008 }, 404); if (init.method === 'PATCH') { assert.deepEqual(body.allowed_mentions, { parse: [] }); patches.push(body); if (body.embeds) claim(x, body); x.content = body.content; } return J(x); }
    if (init.method !== 'POST') return J({ channel_id: 'forum', name: 'Tally' }); if (hookDown) return J({}, hookDown); const id = T(made.length + 3); made.push(body); msgs[id] = { content: body.content, embeds: body.embeds, attachments: [] }; return J({ id, channel_id: id });
  }
  const id = /\/(?:spreadsheets|files)\/([\w-]+)/.exec(u.pathname)[1], f = sheets[id]; if (!f) return J({}, 404);
  if (init.method && init.method !== 'GET') writes++;
  if (u.pathname.endsWith(':batchGet')) { const rs = u.searchParams.getAll('ranges').map(r => /^'(.+)'!([A-Z]+\d+):/.exec(r)); if (rs.some(r => !r || r[1] !== f.tab)) return J({ error: 'range' }, 400); return J({ valueRanges: rs.map(r => (f[r[2]] ? { values: [[f[r[2]]]] } : {})) }); }
  if (u.searchParams.get('fields')?.startsWith('developerMetadata')) return J(f.maker ? { developerMetadata: [{ metadataId: 1, metadataKey: 'halcyonMaker', metadataValue: JSON.stringify({ uid: f.maker, cells: {} }) }] } : {});
  if (u.searchParams.has('ranges')) return J({ sheets: [] });
  if (u.host === 'www.googleapis.com') return J({ name: f.C6, capabilities: { canEdit: true } });
  return J({ sheets: [{ properties: { title: 'ซ่อน', hidden: true } }, { properties: { title: f.tab } }] });
};
const tok = (uid, dm) => worker._sign({ use: 'session', uid, name: 'N', avatar: '', dm, exp: Date.now() + 1e6 }, env.SESSION_SECRET);
if (process.argv.includes('--serve')) { sheets[ID('r')] = { tab: 'v2.1', C6: 'Bob', T5: 'Wizard 3', T7: 'Elf', AR59: '▽ web: x' };
  const http = await import('node:http'); console.log(await tok(U(9), true)); console.log(await tok(U(1), false)); console.log(await tok(U(2), false));
  http.createServer(async (q, s) => { let b = ''; for await (const x of q) b += x; const r = await worker.fetch(new Request('http://w' + q.url, { method: q.method, headers: q.headers, body: b || undefined }), env); s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(await r.text()); }).listen(8798);
} else {
  let n = 0; const t = async (name, f) => { await f(); n++; console.log('✓', name); }, L = c => `https://docs.google.com/spreadsheets/d/${ID(c)}/edit`;
  const req = async (path, who, dm, body) => { const r = await worker.fetch(new Request('https://w.test' + path, { method: 'POST', headers: who ? { Authorization: 'Bearer ' + await tok(who, dm) } : {}, body: JSON.stringify(body) }), env); return { s: r.status, ...await r.json() }; };
  const card = (who, b, dm = false, th = T(1)) => req(`/chars/${th}/card`, who, dm, b), post = (b, dm = true) => req('/posts', U(9), dm, b);
  await t('อัปเดตการ์ด: เฉพาะเจ้าของหรือ DM และเอา Sheet ของคนอื่นมาใส่ไม่ได้', async () => {
    assert.equal((await card('', {})).error, 'login'); assert.equal((await card(U(2), {})).error, 'forbidden'); assert.equal((await card(U(1), { link: L('b') })).error, 'in_use'); assert.equal((await card(U(1), {}, false, T(8))).error, 'no_char'); assert.equal((await card(U(1), { link: 'https://evil.test' })).error, 'bad_link'); assert.equal((await card(U(1), { link: L('e') })).error, 'card_empty'); assert.equal((await card(U(1), { img: 'http://x' })).error, 'bad_img'); assert.equal(patches.length, 0);
  });
  await t('ดูตัวอย่างไม่แก้อะไร อัปเดตแล้วเปลี่ยนลิงก์เก่า คงบรรทัดเดิมและภาพเดิม', async () => {
    let r = await card(U(1), { look: true }); assert.equal(r.embed.title, 'Maren'); assert.equal(r.embed.image.url, 'https://cdn.discordapp.com/attachments/1/5/old.png?ex=1'); assert.equal(patches.length, 0);
    r = await card(U(1), {}); assert(r.ok && r.saved); const p = patches.at(-1), c = p.content; assert(c.startsWith(`**Player:** <@${U(1)}>\n✏️ [**แก้ไขหัวโพสต์และลิงก์ Sheet**](<${env.SITE_URL}#/c/${T(1)}/card>) ใช้เมื่อ `)); assert.equal(c.split('\n').length, 4); assert(!c.includes('card.html')); assert(!('attachments' in p)); assert.equal(p.embeds[0].image.url, 'attachment://old.png');
    await card(U(1), {}); assert.equal(patches.at(-1).content, c);
    const { cardLine, withLink } = await import('../worker/discord.js'); assert.equal(withLink(env, T(1), c, 'GSheet 2.1'), c); assert(c.endsWith(cardLine(env, T(1), 'GSheet 2.1')));
  });
  await t('รอบตรวจการ์ด: เปลี่ยนชื่อลิงก์เดิมทุกแบบ บรรทัดอื่นคงเดิม ทำซ้ำไม่แก้อีก และไม่เพิ่มให้การ์ดที่ไม่มีลิงก์', async () => {
    const { linkCard, relabel, editLine } = await import('../worker/discord.js'), m = msgs[T(1)], keep = m.content, e = editLine(env, T(1)), P = `${env.SITE_URL}#/c/${T(1)}/card`;
    for (const old of [`🖼️ [อัปเดตการ์ดจาก Sheet](<${OLD}?s=x&t=${T(1)}>)`, `📜 [อัปเดตการ์ดจาก Sheet](<${P}>)`, `🔄 [อัปเดตการ์ดจาก Sheet](<${P}>)`, `[ชื่ออื่น](<${P}>)`]) { m.content = `**Player:** <@${U(1)}>\n${old}\nบรรทัดของผู้เล่น [ลิงก์](<https://x.test/card>)`; assert.equal(await linkCard(env, T(1), false, 'GSheet 2.1'), 'added'); assert.deepEqual(m.content.split('\n').slice(0, 3), [`**Player:** <@${U(1)}>`, e, 'บรรทัดของผู้เล่น [ลิงก์](<https://x.test/card>)'], old); assert.equal(await linkCard(env, T(1), false, 'GSheet 2.1'), 'same'); }
    assert.equal(relabel(env, T(1), 'ไม่มีลิงก์'), 'ไม่มีลิงก์'); assert.equal(relabel(env, T(1), `x [a](<${env.SITE_URL}#/c/${T(2)}/card>)`), `x [a](<${env.SITE_URL}#/c/${T(2)}/card>)`); m.content = keep;
  });
  await t('ย้าย Sheet: ภาพแนบใหม่ ทะเบียนเปลี่ยนตาม', async () => { const r = await card(U(1), { link: L('n') }); assert(r.saved); const p = patches.at(-1); assert.equal(p.file, 'card.png'); assert.equal(p.embeds[0].image.url, 'attachment://card.png'); assert.equal(reg[0].properties['ลิงก์ Sheet'].url, L('n')); assert.equal(reg[0].properties['Class / Level'].rich_text[0].plain_text, 'Wizard 5 / Rogue 1'); await card(U(1), { link: L('a'), img: 'https://img.test/page' }); assert.equal(patches.at(-1).embeds[0].image.url, 'https://img.test/page'); assert.deepEqual(patches.at(-1).attachments, []); });
  await t('เปิดโพสต์: เฉพาะ DM เดาเจ้าของจากคนที่สร้าง Sheet และไม่เปิดซ้ำ', async () => {
    assert.equal((await post({ link: L('n') }, false)).error, 'forbidden'); assert.equal((await post({ link: L('a'), look: true })).error, 'has_post'); let r = await post({ link: L('n'), look: true }); assert.deepEqual([r.name, r.uid, r.player, r.players.length], ['Nova', U(1), '@p1', 2]); assert.equal(made.length, 0);
    assert.equal((await post({ link: L('n'), uid: 'valennite', player: 'x' })).error, 'bad_uid'); assert.equal((await post({ link: L('n'), uid: U(1) })).error, 'no_player');
    r = await post({ link: L('n'), uid: U(1), player: 'p1' }); assert(r.ok && r.saved && r.links); const m = made[0]; assert.equal(m.thread_name, 'Nova'); assert.deepEqual(m.allowed_mentions, { users: [U(1)] }); assert(m.applied_tags.length >= 4 && m.applied_tags.length <= 5); assert.equal(m.file, 'card.png');
    const c = msgs[r.thread].content; assert(c.includes(`#/c/${r.thread}/card>`) && c.includes(`#/c/${r.thread}>`)); const x = reg.at(-1); assert.equal(x.properties['ผู้เล่น'].rich_text[0].plain_text, '@p1'); assert.equal(x.properties.Thread.url, r.url); assert.equal(x.children[0].image.external.url, 'https://img.test/n.png'); assert.equal((await post({ link: L('n'), uid: U(1), player: 'p1' })).error, 'has_post'); assert.equal(made.length, 1);
  });
  await t('ลงทะเบียนไม่สำเร็จ ทำต่อได้โดยไม่เปิดโพสต์ซ้ำ / Discord ไม่ตอบ บอกว่าอาจเปิดไปแล้ว / Sheet เก่าที่ไม่มีแท็บ v2.1', async () => {
    hookDown = 500; assert.equal((await post({ link: L('o'), uid: U(3), player: '@new' })).error, 'post_unsure'); hookDown = 0; notionDown = true; let r = await post({ link: L('o'), uid: U(3), player: '@new' }); assert(r.ok && !r.saved); notionDown = false; const k = made.length;
    assert.equal((await post({ link: L('o'), uid: U(4), player: 'z', thread: r.thread })).error, 'no_char'); r = await post({ link: L('o'), uid: U(3), player: '@new', thread: r.thread }); assert(r.saved); assert.equal(made.length, k); assert.equal(reg.at(-1).properties['ประเภท Sheet'].select.name, 'Sheet เก่า');
  });
  await t('Rebuild แบบ manual: DM บันทึกหลังตรวจ นับสิทธิ์เดือนนี้ แก้การ์ด โพสต์ และไม่เขียน Sheet', async () => {
    const go = (b, dm = true) => req('/rebuilds', dm ? U(9) : U(1), dm, { thread: T(2), ...b }), ok = { from: 'Bard 2', to: 'Wizard 5', note: '- เปลี่ยน Class **x**\nคืน Lute' };
    sheets[ID('r')] = { tab: 'v2.1', C6: 'Bob', T5: 'Wizard 5', T7: 'Elf', AR59: '▽ web: x' }; writes = 0;
    assert.equal((await go(ok, false)).error, 'forbidden'); let r = await go({ link: L('r'), look: true }); assert.deepEqual([r.to, r.moved, r.used, r.wait], ['Wizard 5', true, '', false]); assert.equal(rb.length, 0);
    assert.equal((await go({ ...ok, note: ' ' })).error, 'manual_blank'); assert.equal((await go({ ...ok, link: L('a') })).error, 'in_use'); assert.equal((await go({ ...ok, thread: '9'.repeat(18) })).error, 'no_char'); assert.equal(rb.length, 0);
    r = await go({ ...ok, link: L('r') }); assert.equal(r.s, 200, r.error); assert(r.card.ok && r.card.saved && r.post.ok); assert.equal(rb.length, 1); assert.equal(rb[0].properties['สถานะ'].select.name, 'ผ่าน'); assert(rb[0].properties['ตัดสินเมื่อ'].date.start);
    assert.match(r.post.text, /Class: Bard 2 → \*\*Wizard 5\*\*\n• เปลี่ยน Class x\n• คืน Lute/); assert.equal(reg[1].properties['ลิงก์ Sheet'].url, L('r')); assert.equal(reg[1].properties['Class / Level'].rich_text[0].plain_text, 'Wizard 5'); assert.equal(writes, 0);
    assert.equal((await go(ok)).error, 'rebuild_used_dm'); assert.equal((await go({ ...ok, waive: true })).error, 'rebuild_why'); assert((await (await worker.fetch(new Request(`https://w.test/chars/${T(2)}/rebuild`, { headers: { Authorization: 'Bearer ' + await tok(U(2)) } }), env)).json()).used, 'เว็บเห็นว่าใช้สิทธิ์ไปแล้ว');
    delete msgs[T(2)]; r = await go({ ...ok, waive: true, why: 'กฎเปลี่ยน' }); assert.equal(r.s, 200, r.error); assert.equal(r.card.code, 'card_not_ours'); assert.equal(rb.length, 2); assert.equal(rb[1].properties['ขอยกเว้นเดือนละครั้ง'].checkbox, true);
    rb[1].properties['สถานะ'].select.name = 'รอตรวจ'; assert.equal((await go({ ...ok, waive: true, why: 'x' })).error, 'rebuild_wait_dm'); rb[1].properties['สถานะ'].select.name = 'ผ่าน';
  });
  await t('แก้ Level ใน Sheet เอง: รอบตรวจแก้ทะเบียนและการ์ด คงภาพเดิม ตรงแล้วไม่แตะ การ์ดหายก็ยังแก้ทะเบียน สะดุดชั่วคราวลองใหม่รอบหน้า', async () => {
    const { followAll, followSheet, clsOf } = await import('../worker/card.js'), cls = i => reg[i].properties['Class / Level'].rich_text[0].plain_text, res = (r, th) => r.list.find(x => x.thread === th).res;
    assert.deepEqual([clsOf('Openhand Monk', '7'), clsOf('Life Cleric 5', '6'), clsOf('Monk', ''), clsOf('', '3'), clsOf('Monk', '99')], ['Openhand Monk 7', 'Life Cleric 5', 'Monk', '', 'Monk']);
    await followAll(env); const m = msgs[T(1)]; m.embeds = [{ title: 'Maren', image: { url: 'https://cdn.discordapp.com/attachments/1/5/own.png?ex=1' } }]; m.files = m.attachments = [{ id: '5', filename: 'own.png', url: 'https://cdn.discordapp.com/attachments/1/5/own.png?ex=2' }]; Object.assign(sheets[ID('a')], { T5: 'Life Cleric 6', C176: 'https://img.test/n.png' }); let k = patches.length;
    let r = await followAll(env); assert.equal(res(r, T(1)), 'changed'); assert.equal(cls(0), 'Life Cleric 6'); assert.equal(patches.length, k + 1); const p = patches.at(-1); assert.equal(p.embeds[0].image.url, 'attachment://own.png'); assert(!p.file && !('attachments' in p)); assert.equal(p.embeds[0].fields[0].value, 'Life Cleric 6');
    r = await followAll(env); assert(r.list.every(x => x.res === 'same'), JSON.stringify(r)); assert.equal(patches.length, k + 1);
    Object.assign(sheets[ID('a')], { T5: 'Life Cleric', AL6: '7' }); assert.equal(await followSheet(env, T(1)), 'changed'); assert.equal(cls(0), 'Life Cleric 7');
    const keep = msgs[T(1)]; delete msgs[T(1)]; sheets[ID('a')].AL6 = '8'; assert.equal(res(await followAll(env), T(1)), 'row_only'); assert.equal(cls(0), 'Life Cleric 8'); msgs[T(1)] = keep;
    sheets[ID('a')].AL6 = '9'; const real = globalThis.fetch; globalThis.fetch = async (u, i) => (String(u).includes('/messages/') ? new Response('{}', { status: 503 }) : real(u, i)); assert.equal(res(await followAll(env), T(1)), 'post_failed'); globalThis.fetch = real; assert.equal(cls(0), 'Life Cleric 8'); assert.equal(res(await followAll(env), T(1)), 'changed');
    reg[0].properties['สถานะ'].select.name = 'Retired'; sheets[ID('a')].AL6 = '10'; assert(!(await followAll(env)).list.some(x => x.thread === T(1))); assert.equal(await followSheet(env, T(1)), 'skip'); reg[0].properties['สถานะ'].select.name = 'Active'; Object.assign(sheets[ID('a')], { T5: '' }); assert.equal(res(await followAll(env), T(1)), 'same'); assert.equal(cls(0), 'Life Cleric 9');
    sheets[ID('a')].T5 = 'Life Cleric 11'; const wait = []; let went = 0; globalThis.fetch = async (u, i) => { if (!/oauth2/.test(u)) went++; return real(u, i); }; worker.scheduled({ cron: '5-59/10 * * * *', scheduledTime: 0 }, env, { waitUntil: x => wait.push(x) }); await Promise.all(wait); globalThis.fetch = real; assert.equal(cls(0), 'Life Cleric 11'); assert(went < 50);
  });
  await t('ภาพบนการ์ดไม่ขึ้นสองครั้ง: แก้ Level กี่รอบก็เหลือใบเดียว การ์ดที่ซ้ำอยู่แล้วถูกเก็บ และไฟล์เดิมหายจะแนบใหม่', async () => {
    const { followSheet } = await import('../worker/card.js'), { linkCard, twice } = await import('../worker/discord.js'), m = msgs[T(1)], url = 'https://cdn.discordapp.com/attachments/1/5/own%20a.avif?ex=1', f = { id: '5', filename: 'own a.avif', url };
    const set = (embed, listed) => { m.embeds = [{ title: 'Maren', image: { url: embed } }]; m.files = [f]; m.attachments = listed ? [f] : []; }, lvl = async n => { sheets[ID('a')].T5 = 'Life Cleric ' + n; assert.equal(await followSheet(env, T(1)), 'changed'); };
    set(url, false); for (const n of [12, 13, 14]) { await lvl(n); assert(!twice(m)); assert.equal(m.attachments.length, 0); assert.equal(m.embeds[0].image.url, url); }
    set(url, true); assert(twice(m)); let k = patches.length; assert.equal((await linkCard(env, T(1), true, 'GSheet 2.1')).twice, true); assert.equal(patches.length, k); assert.equal(await linkCard(env, T(1), false, 'GSheet 2.1'), 'untwinned'); assert(!twice(m)); assert.equal(m.embeds[0].title, 'Maren'); assert.equal(m.embeds[0].image.url, url); k = patches.length; assert.equal(await linkCard(env, T(1), false, 'GSheet 2.1'), 'same'); assert.equal(patches.length, k);
    set(url, false); m.files = []; await lvl(15); assert.equal(patches.at(-1).file, 'card.png'); assert(m.embeds[0].image.url.includes('/card.png') && !m.attachments.length);
    m.embeds = [{ title: 'x', image: { url: 'https://i.imgur.com/a.png' } }]; m.files = m.attachments = []; await lvl(16); assert.equal(m.embeds[0].image.url, 'https://i.imgur.com/a.png');
    m.channel_id = T(1); m.embeds = [{ title: 'x', image: { url } }]; await lvl(17); assert.equal(m.embeds[0].image.url, url); delete m.channel_id; // ไฟล์ของห้องอื่น คงลิงก์เดิม
  });
  console.log(`ผ่านครบ ${n} ข้อ`);
}
