import { describe, expect, it, vi } from 'vitest';
import { LOGIN_REFUSED, REFUSE_AFTER_MS, askedFrom, handleLogin } from '../../server/login';
import type { SupaEnv } from '../../server/supabase';

const env: SupaEnv = { url: 'https://p.test', serviceKey: 'service', publicKey: 'public' };
const ask = (body: unknown, headers: Record<string, string> = {}) => new Request('https://courtvision.test/api/login', { method: 'POST', headers: { 'cf-connecting-ip': '1.2.3.4', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
/** Supabase, answering by path. */
const supabase = (answers: Record<string, () => Response>) => vi.fn(async (input: string | URL | Request, init?: RequestInit) => { void init; const key = Object.keys(answers).find(k => String(input).includes(k)); return key ? answers[key]() : reply(null); });
const run = async (req: Request, f: ReturnType<typeof supabase>) => { const waits: number[] = []; const res = await handleLogin(req, env, f as unknown as typeof fetch, async ms => { waits.push(ms); }); return { status: res.status, body: await res.json() as Record<string, unknown>, waited: waits.length > 0, waits }; };
const found = () => reply({ user: 'u1', email: 'ana@x.test' });

describe('/api/login', () => {
  it('lets Supabase check the password and hands back the sign-in, without the address', async () => {
    const f = supabase({ cv_login_try: found, 'token?grant_type=password': () => reply({ access_token: 'A', refresh_token: 'R', user: { email: 'ana@x.test' } }) });
    const got = await run(ask({ name: 'Ana_23', password: 'Splash 30' }), f);
    expect(got).toMatchObject({ status: 200, body: { access_token: 'A', refresh_token: 'R' }, waited: false }); expect(JSON.stringify(got.body)).not.toContain('@');
    const calls = f.mock.calls.map(([u, init]) => ({ url: String(u), body: String(init?.body), headers: init?.headers as Record<string, string> }));
    // The password goes to Supabase's sign-in and to nothing else.
    expect(calls.filter(c => c.body.includes('Splash 30') || c.url.includes('Splash')).map(c => c.url)).toEqual(['https://p.test/auth/v1/token?grant_type=password']);
    expect(calls[1].headers.apikey).toBe('public'); expect(calls.at(-1)!.url).toContain('cv_login_ok');
  });
  it('gives the same answer, after the same wait, to a wrong password, an unknown name and an impossible one', async () => {
    const wrong = supabase({ cv_login_try: found, token: () => reply({ error_code: 'invalid_credentials' }, 400) }), nobody = supabase({ cv_login_try: () => reply({}) });
    const all = [await run(ask({ name: 'Ana_23', password: 'x' }), wrong), await run(ask({ name: 'Nobody', password: 'x' }), nobody), await run(ask({ name: 'a b', password: 'x' }), nobody), await run(ask({ name: 'x'.repeat(40), password: 'x' }), nobody)];
    for (const r of all) { expect(r).toMatchObject({ status: 401, body: { error: LOGIN_REFUSED }, waited: true }); expect(r.waits[0]).toBeGreaterThan(REFUSE_AFTER_MS - 300); }
    expect(nobody.mock.calls.every(([u]) => !String(u).includes('/token'))).toBe(true);
  });
  it('says how long to wait, and asks Supabase nothing then', async () => {
    const f = supabase({ cv_login_try: () => reply({ wait: 600 }) });
    expect(await run(ask({ name: 'Ana_23', password: 'x' }), f)).toMatchObject({ status: 429, body: { wait: 600, all: false } }); expect(f).toHaveBeenCalledTimes(1);
  });
  it('points to the email before the database file has run, and when Supabase is busy or down', async () => {
    expect((await run(ask({ name: 'Ana', password: 'x' }), supabase({ cv_login_try: () => reply({ code: 'PGRST202', message: 'Could not find the function' }, 404) }))).body.error).toMatch(/Use your email instead/);
    expect(await run(ask({ name: 'Ana', password: 'x' }), supabase({ cv_login_try: found, token: () => reply({}, 429) }))).toMatchObject({ status: 503, body: { error: expect.stringMatching(/use your email/) as string } });
    expect(await run(ask({ name: 'Ana', password: 'x' }), supabase({ cv_login_try: found, token: () => reply({}, 500) }))).toMatchObject({ status: 502 });
  });
  it('refuses what isn\'t a log in', async () => {
    const f = supabase({});
    for (const bad of ['{', '[]', 'null', { name: 1, password: 'x' }, { name: 'Ana' }, { name: 'Ana', password: '' }, { name: 'Ana', password: 'x'.repeat(3_000) }]) expect((await run(ask(bad), f)).status).toBe(400);
    expect(f).not.toHaveBeenCalled(); expect((await handleLogin(ask({}), null)).status).toBe(503); expect((await handleLogin(new Request('https://x.test', { method: 'PUT' }), env)).status).toBe(405);
  });
  it('stores a scrambled connection, one for a whole home network', async () => {
    const from = (ip: string, secret = 's') => askedFrom(new Request('https://x.test', { headers: { 'cf-connecting-ip': ip } }), secret);
    expect(await from('1.2.3.4')).toMatch(/^[0-9a-f]{24}$/); expect(await from('1.2.3.4')).not.toBe(await from('1.2.3.5')); expect(await from('1.2.3.4')).not.toBe(await from('1.2.3.4', 'other'));
    expect(await from('2001:db8:1:2::9')).toBe(await from('2001:0db8:0001:0002:aaaa:bbbb:cccc:dddd')); expect(await from('2001:db8:1:2::9')).not.toBe(await from('2001:db8:1:3::9')); expect(await from('2001:db8::1')).toBe(await from('2001:db8:0:0:5::1'));
  });
  it('tells which buttons work, and keeps Discord\'s off when it can\'t tell', async () => {
    const get = async (f: ReturnType<typeof supabase>) => { const r = await handleLogin(new Request('https://x.test/api/login'), env, f as unknown as typeof fetch); expect(r.headers.get('cache-control')).toBe('public, max-age=300'); return r.json() as Promise<unknown>; };
    expect(await get(supabase({ cv_sign_in_ways: () => reply({ discord: true }) }))).toEqual({ discord: true }); expect(await get(supabase({ cv_sign_in_ways: () => reply({}, 404) }))).toEqual({ discord: false });
  });
});
