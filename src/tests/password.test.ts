// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ token: null as string | null, user: 'me' as string | null }));
vi.mock('../cloud/account', async importOriginal => ({ ...await importOriginal<typeof import('../cloud/account')>(), accessToken: () => h.token, getAccount: () => ({ userId: h.user, email: 'me@x.test' }) }));
import { askIsDue, askLater, dropForgot, forgot, justProved, passwordProblem, rememberForgot } from '../cloud/password';
import { wayIn } from '../cloud/authCallback';
import { explainAuthError, LOGIN_WRONG } from '../cloud/account';

const token = (...amr: [string, number][]) => `h.${btoa(JSON.stringify({ amr: amr.map(([method, ago]) => ({ method, timestamp: Math.floor((Date.now() - ago) / 1000) })) }))}.s`;
const MIN = 60_000, DAY = 86_400_000;
beforeEach(() => { localStorage.clear(); h.token = null; h.user = 'me'; });

describe('what makes a password', () => {
  const me = { name: 'PixelGM_23', email: 'baller@gmail.com' };
  it('says what is wrong with a weak one, and takes a good one', () => {
    for (const [pw, why] of [['short', /at least 8/], ['pixelgm_23', /too close/], ['PixelGM_23!!', null], ['baller99', /too close/], ['baller@gmail.com', /too close/], ['password', /easy to guess/], ['Password123', /easy to guess/], ['basketball1!', /easy to guess/], ['aaaaaaaaaa', /easy to guess/], ['12345678', /easy to guess/], ['987654321', /easy to guess/],
    ['correct horse', null], ['დიდი კალათი', null], ['x'.repeat(72), /easy to guess/], ['ab'.repeat(37), /72 characters at most/], ['🏀🏀🏀🏀🏀🏀🏀', /at least 8/]] as const) {
      const got = passwordProblem(pw, me); if (why) expect(got, pw).toMatch(why); else expect(got, pw).toBeNull();
    }
  });
  it('a short GM name inside a longer password is fine', () => expect(passwordProblem('ace-of-the-court', { name: 'ace' })).toBeNull());
});

describe('when the old password isn\'t needed', () => {
  it('only right after coming in with Google, Discord or an email link', () => {
    expect(justProved()).toBe(false);
    h.token = token(['oauth', 5 * MIN]); expect(justProved()).toBe(true); h.token = token(['otp', MIN]); expect(justProved()).toBe(true);
    h.token = token(['oauth', 16 * MIN]); expect(justProved()).toBe(false); h.token = token(['password', MIN]); expect(justProved()).toBe(false);
  });
  it('names a password as the way in only when it was used', () => { expect(wayIn(token(['password', DAY]), 'google')).toBe('password'); expect(wayIn(token(['oauth', DAY]), 'google')).toBe('google'); expect(wayIn('rubbish', 'email')).toBe('email'); });
});

describe('asking', () => {
  it('waits longer each time the window is closed', () => {
    const t = 1_800_000_000_000; expect(askIsDue(t)).toBe(true);
    for (const days of [3, 7, 14, 30, 30]) { askLater(t); expect(askIsDue(t + days * DAY - 1)).toBe(false); expect(askIsDue(t + days * DAY)).toBe(true); }
  });
  it('remembers a forgotten password for an hour, for whoever asked', () => {
    expect(forgot('me')).toBe(false); rememberForgot(); expect(forgot('me')).toBe(true); expect(forgot('someone')).toBe(false);
    h.user = null; rememberForgot(); expect(forgot('someone')).toBe(true);
    vi.useFakeTimers({ now: Date.now() + 61 * MIN }); expect(forgot('someone')).toBe(false); vi.useRealTimers(); dropForgot(); expect(localStorage.length).toBe(0);
  });
});

it('explains the errors passwords and a broken provider bring, without the server\'s own words', () => {
  expect(explainAuthError('Invalid login credentials')).toBe(LOGIN_WRONG);
  for (const raw of ['Unable to exchange external code: 1a2b', 'Error getting user profile from external provider']) { expect(explainAuthError(raw)).toMatch(/problem is on our side/); expect(explainAuthError(raw)).not.toContain('external'); }
});
