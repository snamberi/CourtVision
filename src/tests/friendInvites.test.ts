import { describe, expect, it } from 'vitest';
import { GIFTS_PER_DAY, handleSocial, INVITE_DAYS, makeInvite, readInvite } from '../../server/social';
import { INVITE_LINK, inviteUrl } from '../cloud/friendInvite';

const ANA = '11111111-1111-4111-8111-111111111111', BEN = '22222222-2222-4222-8222-222222222222';
const env = { url: 'https://db.test', serviceKey: 'svc-key', publicKey: 'pub' };
const now = new Date('2026-12-26T10:00:00Z');
const ok = (body: unknown) => new Response(JSON.stringify(body));

/** Accounts by bearer token; what was written; and what the follow guard says, if anything. */
function server({ guard, follows = [] as string[], sent = [] as string[] }: { guard?: string; follows?: string[]; sent?: string[] } = {}) {
  const wrote: { path: string; body: unknown; prefer: string | null }[] = [];
  let signedInChecks = 0;
  const f = (async (url: string, init?: RequestInit) => {
    const u = new URL(url), path = u.pathname.replace('/rest/v1/', '');
    if (u.pathname === '/auth/v1/user') { signedInChecks++; const t = new Headers(init?.headers).get('authorization'); return t === 'Bearer ana' ? ok({ id: ANA }) : t === 'Bearer ben' ? ok({ id: BEN }) : new Response('{}', { status: 401 }); }
    if (init?.method === 'POST') {
      if (guard && path === 'follows') return new Response(JSON.stringify({ code: 'P0001', details: null, hint: null, message: guard }), { status: 400 });
      wrote.push({ path, body: JSON.parse(String(init.body)), prefer: new Headers(init.headers).get('prefer') }); return new Response('', { status: 201 });
    }
    if (path === 'lb_users') return ok(u.searchParams.get('id') === `eq.${ANA}` ? [{ id: ANA, username: 'ana', level: 12 }] : []);
    if (path === 'follows') return ok(follows.map(target_id => ({ target_id })));
    if (path === 'gifts') return ok(sent.map(recipient => ({ recipient })));
    return new Response('not found', { status: 404 });
  }) as typeof fetch;
  const call = async (token: string | null, body: unknown, at = now) => {
    const r = await handleSocial(new Request('https://x/api/social', { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify(body) }), env, at, f);
    return { status: r.status, ...await r.json() as { code?: string; from?: { username: string }; error?: string; sent?: string[]; left?: number; username?: string } };
  };
  return { call, wrote, checks: () => signedInChecks };
}

describe('friend invite links', () => {
  it('names its maker, works for a week, and fits the link the game opens', async () => {
    const code = await makeInvite(env, ANA, now);
    expect(inviteUrl(code, 'https://game.test').replace('https://game.test/', '')).toMatch(INVITE_LINK);
    expect(await readInvite(env, code, now)).toBe(ANA);
    expect(await readInvite(env, code, new Date(now.getTime() + (INVITE_DAYS * 86_400 - 1) * 1000))).toBe(ANA);
    expect(await readInvite(env, code, new Date(now.getTime() + (INVITE_DAYS * 86_400 + 1) * 1000))).toBeNull();
  });
  it('can\'t be made or changed by a player', async () => {
    const code = await makeInvite(env, ANA, now);
    for (let i = 0; i < 48; i++) {
      const other = code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1);
      expect(await readInvite(env, other, now), `letter ${i}`).toBeNull();
    }
    expect(await readInvite({ ...env, serviceKey: 'another' }, code, now)).toBeNull();
    for (const bad of [undefined, 7, '', 'short', `${code}A`, `${code.slice(0, 47)}!`]) expect(await readInvite(env, bad, now)).toBeNull();
  });
  it('shows who asked before signing in, and makes both follow each other only on accept', async () => {
    const s = server();
    const made = await s.call('ana', { action: 'invite' });
    expect((await s.call(null, { action: 'invite-info', code: made.code })).from).toMatchObject({ username: 'ana' });
    expect(s.wrote).toEqual([]);
    expect((await s.call(null, { action: 'invite-accept', code: made.code })).status).toBe(401);
    expect(await s.call('ben', { action: 'invite-accept', code: made.code })).toMatchObject({ status: 200, username: 'ana' });
    expect(s.wrote).toEqual([{ path: 'follows', prefer: expect.stringContaining('ignore-duplicates'), body: [{ user_id: BEN, target_id: ANA }, { user_id: ANA, target_id: BEN }] }]);
  });
  it('refuses your own link, an ended link and a made-up one', async () => {
    const s = server(), code = await makeInvite(env, ANA, now);
    expect(await s.call('ana', { action: 'invite-accept', code })).toMatchObject({ status: 400 });
    expect(await s.call('ben', { action: 'invite-accept', code }, new Date('2027-01-03T10:00:00Z'))).toMatchObject({ status: 410, error: expect.stringContaining('ended') });
    expect((await s.call(null, { action: 'invite-info', code: 'A'.repeat(48) })).status).toBe(410);
    expect(s.wrote).toEqual([]);
  });
  it('passes on what the follow guard says', async () => {
    const code = await makeInvite(env, ANA, now);
    expect(await server({ guard: 'You can\'t follow this GM.' }).call('ben', { action: 'invite-accept', code })).toMatchObject({ status: 403, error: 'You can\'t follow this GM.' });
  });
});

describe('gifts to everyone at once', () => {
  const gm = (n: number) => `33333333-3333-4333-8333-${String(n).padStart(12, '0')}`;
  it('sends only to GMs you follow who have none from you today, up to what is left', async () => {
    const follows = Array.from({ length: 12 }, (_, i) => gm(i));
    const s = server({ follows, sent: [gm(0), gm(1)] });
    const out = await s.call('ana', { action: 'send-many', to: [...follows, gm(99), ANA, 'nonsense'] });
    expect(out).toMatchObject({ status: 200, left: 0, sent: follows.slice(2, 2 + GIFTS_PER_DAY - 2) });
    expect((s.wrote[0].body as { recipient: string; coins: number }[]).map(g => [g.recipient, g.coins])).toEqual(out.sent!.map(x => [x, 150]));
  });
  it('says when today\'s gifts are used up, and when nobody was picked', async () => {
    const all = Array.from({ length: GIFTS_PER_DAY }, (_, i) => gm(i));
    expect((await server({ follows: [gm(50)], sent: all }).call('ana', { action: 'send-many', to: [gm(50)] })).status).toBe(429);
    expect((await server().call('ana', { action: 'send-many', to: [] })).status).toBe(400);
  });
});
