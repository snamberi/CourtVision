// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { EMAIL_RETURN, captureEmailLink, dropEmailLink, exchangeAuthCallback, exchangeEmailLink, insideToken, readAuthCallback, waitingEmailLink } from '../cloud/authCallback';
import { LINK_USED, explainAuthError } from '../cloud/account';

afterEach(() => { dropEmailLink(); vi.unstubAllGlobals(); });

it('keeps the flow ID for exchange while removing callback secrets and preserving the route', async () => {
  const callback = readAuthCallback('https://courtvisiongame.com/?code=single-use&sb_flow_id=flow123&campaign=test#/career');
  expect(callback.cleanUrl).toBe('/?campaign=test#/career');
  const exchangeCodeForSession = vi.fn().mockResolvedValue({ error: null });
  const client = { auth: { exchangeCodeForSession } } as unknown as SupabaseClient;
  await exchangeAuthCallback(client, callback.code!, callback.flowId);
  expect(exchangeCodeForSession).toHaveBeenCalledWith('single-use', { flowId: 'flow123' });
});
it('supports older redirects without a flow ID', async () => {
  const exchangeCodeForSession = vi.fn().mockResolvedValue({ error: null });
  await exchangeAuthCallback({ auth: { exchangeCodeForSession } } as unknown as SupabaseClient, 'old-code', null);
  expect(exchangeCodeForSession).toHaveBeenCalledWith('old-code', undefined);
});
it('preserves the original network error instead of retrying with a removed verifier', async () => {
  const exchangeCodeForSession = vi.fn().mockResolvedValueOnce({ error: { message: 'Failed to fetch' } }).mockResolvedValue({ error: { message: 'PKCE verifier missing' } });
  expect(await exchangeAuthCallback({ auth: { exchangeCodeForSession } } as unknown as SupabaseClient, 'code', null)).toBe('Failed to fetch');
  expect(exchangeCodeForSession).toHaveBeenCalledTimes(1);
});
it('captures provider errors and removes their query fields', () => {
  expect(readAuthCallback('https://courtvisiongame.com/?error=access_denied&error_description=Cancelled&error_code=403#home')).toMatchObject({ failed: 'Cancelled', cleanUrl: '/#home' });
});

describe('email links', () => {
  const session = 'https://courtvisiongame.com/?signin=email&campaign=x#access_token=a.b.c&expires_at=1&expires_in=3600&refresh_token=r1&sb=&token_type=bearer&type=magiclink';
  it('reads Supabase\'s own link and ours, and leaves nothing of them in the address', () => {
    expect(readAuthCallback(session)).toEqual({ code: null, flowId: null, failed: null, link: { kind: 'session', access: 'a.b.c', refresh: 'r1' }, cleanUrl: '/?campaign=x' });
    const hash = 'a1'.repeat(28);
    expect(readAuthCallback(`https://courtvisiongame.com/?token_hash=${hash}#/career`)).toMatchObject({ link: { kind: 'token', hash }, cleanUrl: '/#/career' });
    expect(readAuthCallback(`https://courtvisiongame.com/?token_hash=pkce_${hash}&type=email`).link).toEqual({ kind: 'token', hash: `pkce_${hash}` });
    for (const bad of ['', 'short', `${hash}%22%3E%3Cscript%3E`, 'x'.repeat(300)]) expect(readAuthCallback(`https://courtvisiongame.com/?token_hash=${bad}`)).toMatchObject({ link: null, cleanUrl: '/' });
  });
  it('reads an error Supabase writes after the #, and never mistakes a page of the game for one', () => {
    expect(readAuthCallback('https://courtvisiongame.com/?signin=email#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&sb=')).toMatchObject({ failed: 'Email link is invalid or has expired', link: null, cleanUrl: '/' });
    expect(readAuthCallback('https://courtvisiongame.com/#/u/error=1&access_token=2&refresh_token=3')).toMatchObject({ failed: null, link: null, cleanUrl: '/#/u/error=1&access_token=2&refresh_token=3' });
    expect(readAuthCallback('https://courtvisiongame.com/')).toMatchObject({ failed: null, link: null, code: null, cleanUrl: '/' });
  });
  it('takes the link out of the address at once and keeps it for this tab until it is dropped', () => {
    history.replaceState(null, '', '/?signin=email#access_token=a.b.c&refresh_token=r1');
    captureEmailLink();
    expect(location.href).not.toMatch(/token|signin/); expect(waitingEmailLink()).toEqual({ kind: 'session', access: 'a.b.c', refresh: 'r1' });
    expect(Object.keys(localStorage)).toEqual([]); expect(sessionStorage).toHaveLength(1);
    captureEmailLink(); expect(waitingEmailLink()).not.toBeNull();
    dropEmailLink(); expect(waitingEmailLink()).toBeNull(); expect(sessionStorage).toHaveLength(0);
  });
  it('leaves a code and an error where they are, for the start of the accounts', () => {
    history.replaceState(null, '', '/?code=abc'); captureEmailLink(); expect(location.search).toBe('?code=abc'); expect(waitingEmailLink()).toBeNull(); history.replaceState(null, '', '/');
  });
  it('asks the server whether a sign-in is still open before it touches its refresh token', async () => {
    const auth = { getUser: vi.fn().mockResolvedValue({ error: { name: 'AuthApiError', status: 403, message: 'invalid JWT: token is expired' } }), refreshSession: vi.fn().mockResolvedValue({ error: null }), verifyOtp: vi.fn().mockResolvedValue({ error: null }) };
    const client = { auth } as unknown as SupabaseClient, link = { kind: 'session', access: 'a', refresh: 'r' } as const;
    expect(await exchangeEmailLink(client, link)).toEqual({ problem: 'invalid JWT: token is expired', again: false }); expect(auth.refreshSession).not.toHaveBeenCalled();
    auth.getUser.mockResolvedValue({ error: null }); expect(await exchangeEmailLink(client, link)).toBeNull(); expect(auth.refreshSession).toHaveBeenCalledWith({ refresh_token: 'r' });
    auth.getUser.mockResolvedValue({ error: { name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' } }); expect(await exchangeEmailLink(client, link)).toMatchObject({ again: true });
    expect(await exchangeEmailLink(client, { kind: 'token', hash: 'h' })).toBeNull(); expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: 'h', type: 'email' });
  });
  it('reads a name in an access token with any letters, and nothing from what isn\'t one', () => {
    const inside = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({ email: 'საბა@x.test', session_id: 's1' })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
    expect(insideToken(`h.${inside}.s`)).toEqual({ email: 'საბა@x.test', session_id: 's1' }); expect(insideToken('nope')).toEqual({});
  });
  it('says what went wrong in words that help', () => {
    for (const m of ['Email link is invalid or has expired', 'Token has expired or is invalid', 'Session from session_id claim in JWT does not exist', 'Invalid Refresh Token: Already Used', 'invalid JWT: unable to parse or verify signature, token has invalid claims: token is expired']) expect(explainAuthError(m), m).toBe(LINK_USED);
    expect(explainAuthError('email rate limit exceeded')).toMatch(/all the sign-in emails.*Google/);
    expect(explainAuthError('For security purposes, you can only request this after 37 seconds.')).toMatch(/another link in 37 seconds/);
    expect(explainAuthError('Email address "a@b.c" cannot be used as it is not authorized')).toMatch(/can't send an email to that address/);
    expect(explainAuthError('Request rate limit reached')).toMatch(/Too many sign-in attempts/);
    expect(explainAuthError('invalid request: both auth code and code verifier should be non-empty')).toMatch(/started in another browser/);
    expect(explainAuthError('Failed to fetch')).toMatch(/connection dropped/);
  });
  it('the email templates know the game\'s own requests, lead only to the game, and keep Supabase\'s link for the rest', () => {
    for (const file of ['magic_link', 'confirm_sign_up']) {
      const text = readFileSync(`supabase/templates/${file}.html`, 'utf8'), [ours, rest] = text.split('{{ else }}');
      expect(text.startsWith(`{{ if eq .RedirectTo "https://courtvisiongame.com/${EMAIL_RETURN}" }}`)).toBe(true); expect(text.trim().endsWith('{{ end }}')).toBe(true);
      expect([...ours.matchAll(/href="([^"]+)"/g)].map(m => m[1])).toEqual(['https://courtvisiongame.com/?token_hash={{ .TokenHash }}']);
      expect([...rest.matchAll(/href="([^"]+)"/g)].map(m => m[1])).toEqual(['{{ .ConfirmationURL }}']);
    }
  });
  it('the first thing the page runs takes the link out of the address, and the offline copy never keeps one', () => {
    expect(readFileSync('src/main.tsx', 'utf8').startsWith("import './cloud/captureLink'")).toBe(true);
    const worker = readFileSync('scripts/sw.template.js', 'utf8'), signsIn = new Function(`${/const signsIn = .*;/.exec(worker)![0]} return signsIn;`)() as (u: string) => boolean;
    for (const u of ['/?code=1', '/?token_hash=1', '/?signin=email#access_token=1', '/?a=1&code=2']) expect(signsIn(`https://x.test${u}`), u).toBe(true);
    for (const u of ['/', '/#/career', '/guides/league-hunt.html?utm=code', '/#/u/code']) expect(signsIn(`https://x.test${u}`), u).toBe(false);
    expect(worker).toContain('res.ok && !signsIn(req.url)');
  });
});
