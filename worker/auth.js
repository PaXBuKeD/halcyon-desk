// ล็อกอินด้วย Discord แบบเดียวกับ halcyon-bastion
const enc = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const hkey = s => crypto.subtle.importKey('raw', enc.encode(s), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
export async function sign(o, secret) { const p = b64(enc.encode(JSON.stringify(o))); return p + '.' + b64(await crypto.subtle.sign('HMAC', await hkey(secret), enc.encode(p))); }
export async function verify(t, secret, use) {
  try {
    const [p, s] = String(t).split('.');
    if (!await crypto.subtle.verify('HMAC', await hkey(secret), unb64(s), enc.encode(p))) return null;
    const o = JSON.parse(new TextDecoder().decode(unb64(p)));
    return o.use === use && o.exp > Date.now() ? o : null;
  } catch { return null; }
}
const UA = { 'User-Agent': 'DiscordBot (https://github.com/PaXBuKeD/halcyon-desk, 1.0)' };
const COOKIE = 'Path=/auth; HttpOnly; Secure; SameSite=Lax';
/** DM ล็อกอินใหม่ทุกวัน ผู้เล่นทุก 7 วัน */
export const DM_DAYS = 1;
export async function login(env, u) {
  const nonce = b64(crypto.getRandomValues(new Uint8Array(18))).replace(/[^a-zA-Z0-9]/g, 'x');
  const state = await sign({ use: 'state', nonce, n: String(u.searchParams.get('n') || '').replace(/[^a-z0-9]/gi, '').slice(0, 40), to: ['builder', 'atlas', 'dm', 'hub'].includes(u.searchParams.get('to')) ? u.searchParams.get('to') : '', exp: Date.now() + 6e5 }, env.SESSION_SECRET);
  const q = new URLSearchParams({ client_id: env.DISCORD_CLIENT_ID, response_type: 'code', redirect_uri: u.origin + '/auth/callback', scope: 'identify guilds.members.read', state, prompt: 'none' });
  return new Response(null, { status: 302, headers: { Location: 'https://discord.com/oauth2/authorize?' + q, 'Set-Cookie': `hd_state=${nonce}; Max-Age=600; ${COOKIE}` } });
}
/** กลับไปที่เว็บที่กดล็อกอินมา */
export const backWith = (env, h, to = '') => new Response(null, { status: 302, headers: { Location: ((to === 'builder' && env.BUILDER_URL) || (to === 'atlas' && env.ATLAS_URL) || (to === 'dm' && env.DM_URL) || (to === 'hub' && env.HUB_URL) || env.SITE_URL) + '#' + new URLSearchParams(h), 'Set-Cookie': `hd_state=; Max-Age=0; ${COOKIE}`, 'Referrer-Policy': 'no-referrer' } });
export async function callback(req, env, u) {
  const st = await verify(u.searchParams.get('state'), env.SESSION_SECRET, 'state');
  const back = h => backWith(env, h, st?.to);
  const ck = /(?:^|;\s*)hd_state=([a-zA-Z0-9]+)/.exec(req.headers.get('Cookie') || '');
  if (!st || !ck || ck[1] !== st.nonce) return back({ err: 'state' });
  if (!u.searchParams.get('code')) return back({ err: 'cancel' });
  const tr = await fetch('https://discord.com/api/v10/oauth2/token', { method: 'POST', headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.DISCORD_CLIENT_ID, client_secret: env.DISCORD_CLIENT_SECRET, grant_type: 'authorization_code', code: u.searchParams.get('code'), redirect_uri: u.origin + '/auth/callback' }), signal: AbortSignal.timeout(15e3) });
  if (!tr.ok) return back({ err: 'discord' });
  const { access_token } = await tr.json();
  const mr = await fetch(`https://discord.com/api/v10/users/@me/guilds/${env.GUILD_ID}/member`, { headers: { ...UA, Authorization: 'Bearer ' + access_token }, signal: AbortSignal.timeout(15e3) });
  if (!mr.ok) { const j = await mr.json().catch(() => ({})); return back({ err: j.code === 10004 || j.code === 10007 ? 'not_member' : 'discord' }); }
  const m = await mr.json(), d = m.user;
  const dm = !!env.DM_ROLE_ID && (m.roles || []).includes(env.DM_ROLE_ID);
  const token = await sign({ use: 'session', uid: d.id, name: m.nick || d.global_name || d.username, avatar: d.avatar ? `https://cdn.discordapp.com/avatars/${d.id}/${d.avatar}.png?size=64` : '',
    dm, exp: Date.now() + (dm ? DM_DAYS : 7) * 864e5 }, env.SESSION_SECRET);
  return back({ token, n: st.n });
}
