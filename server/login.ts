import { json, rest, type Fetch, type SupaEnv } from './supabase';

/*
 * /api/login: a GM name and a password, for a player who doesn't type their email. The server finds the account's address
 * (supabase/migrations/20261227190000_password_login.sql), lets Supabase Auth check the password, and hands back only the
 * sign-in. The address never leaves the server, and every "no" is the same one, after the same time.
 * A player who types their email goes to Supabase directly. How it all fits together: docs/PASSWORDS.md.
 *   GET  which sign-in buttons work ({ discord: boolean })
 */

export const LOGIN_REFUSED = 'That name and password don\'t match.';
const NO_BY_NAME = 'Logging in by name isn\'t available right now. Use your email instead.';
/** No answer to a wrong try comes sooner than this, whether the name exists, has a password, or neither. */
export const REFUSE_AFTER_MS = 900;
const refused = (why: string, status: number, more: object = {}) => json({ error: why, ...more }, status);

/** Who is asking, as a scrambled value: the address itself is never stored. A home's IPv6 addresses count as one. */
export async function askedFrom(req: Request, secret: string): Promise<string> {
  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '';
  const net = ip.includes(':') ? network(ip) : ip;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${secret}|login|${net}`));
  return [...new Uint8Array(digest).slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('');
}
/** The first four groups of an IPv6 address (a /64), written out in full. */
function network(ip: string): string {
  const [head, tail = ''] = ip.toLowerCase().split('::'), a = head.split(':').filter(Boolean), b = tail.split(':').filter(Boolean);
  const all = ip.includes('::') ? [...a, ...Array<string>(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b] : a;
  return all.slice(0, 4).map(g => g.replace(/^0+(?=.)/, '')).join(':');
}

export async function handleLogin(req: Request, env: SupaEnv | null, f: Fetch = fetch, sleep: (ms: number) => Promise<unknown> = ms => new Promise(r => setTimeout(r, ms))): Promise<Response> {
  if (!env) return refused('Accounts are not set up on this site yet.', 503);
  if (req.method === 'GET') {
    const ways = await rest(env, 'POST', 'rpc/cv_sign_in_ways', {}, undefined, f).catch(() => null) as { discord?: boolean } | null;
    return new Response(JSON.stringify({ discord: ways?.discord === true }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' } });
  }
  if (req.method !== 'POST') return refused('Method not allowed.', 405);
  const began = Date.now();
  const no = async (why: string, status: number, more?: object) => { await sleep(Math.max(0, REFUSE_AFTER_MS - (Date.now() - began))); return refused(why, status, more); };
  let name: unknown, password: unknown;
  try { const text = await req.text(); if (text.length > 2_000) throw new Error('too long'); ({ name, password } = JSON.parse(text) as Record<string, unknown>); } catch { return refused('Bad request.', 400); }
  if (typeof name !== 'string' || typeof password !== 'string' || !password) return refused('Enter your name and your password.', 400);
  if (!/^[A-Za-z0-9_]{1,18}$/.test(name)) return no(LOGIN_REFUSED, 401);
  try {
    const from = await askedFrom(req, env.serviceKey);
    const found = await rest(env, 'POST', 'rpc/cv_login_try', { p_name: name, p_from: from }, undefined, f) as { user?: string; email?: string; wait?: number; all?: boolean } | null;
    if (found?.wait) return no('Too many tries.', 429, { wait: found.wait, all: !!found.all });
    if (!found?.email || !found.user) return no(LOGIN_REFUSED, 401);
    const res = await f(`${env.url}/auth/v1/token?grant_type=password`, {
      method: 'POST', headers: { apikey: env.publicKey, 'Content-Type': 'application/json', 'User-Agent': req.headers.get('user-agent') ?? '' },
      body: JSON.stringify({ email: found.email, password }),
    });
    const got = await res.json().catch(() => null) as { access_token?: string; refresh_token?: string; error_code?: string } | null;
    if (res.ok && got?.access_token && got.refresh_token) {
      await rest(env, 'POST', 'rpc/cv_login_ok', { p_user: found.user, p_from: from }, undefined, f).catch(() => null);
      return json({ access_token: got.access_token, refresh_token: got.refresh_token });
    }
    if (res.status === 429) return no('The log in server is busy. Wait a minute, or use your email instead of your name.', 503);
    if (res.status >= 500) return no('The log in server didn\'t answer. Try again in a moment.', 502);
    return no(LOGIN_REFUSED, 401);
  } catch (e) {
    // The database file hasn't run yet.
    if (/PGRST202|42883|Could not find the function/.test(String(e))) return no(NO_BY_NAME, 503);
    return no('The log in server didn\'t answer. Try again in a moment.', 502);
  }
}
