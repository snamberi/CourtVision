// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { AccountState } from '../cloud/account';

const h = vi.hoisted(() => ({ proved: false }));
const base: AccountState = { status: 'signedIn', userId: 'ann', email: 'a@x.test', provider: 'google', hasPassword: false, profile: { id: 'ann', username: 'snam', title: '', frame: '', level: 41, xp: 0, stats: {} }, sync: { state: 'ok', at: 1, message: null } };
let account = base;
const google = vi.fn<(p: string) => Promise<void>>(), logIn = vi.fn<(who: string, pw: string) => Promise<{ moving?: true; problem?: string }>>(), restore = vi.fn<() => Promise<void>>(), save = vi.fn<(pw: string, old?: string) => Promise<{ problem?: string; prove?: true }>>();
vi.mock('../cloud/account', async importOriginal => ({ ...await importOriginal<typeof import('../cloud/account')>(), cloudEnabled: true, useAccount: () => account, getAccount: () => account, signInWith: (p: string) => google(p), restoreSession: () => restore() }));
vi.mock('../cloud/accountSwitch', async importOriginal => ({ ...await importOriginal<typeof import('../cloud/accountSwitch')>(), logIn: (w: string, p: string) => logIn(w, p) }));
vi.mock('../cloud/password', async importOriginal => ({ ...await importOriginal<typeof import('../cloud/password')>(), savePassword: (p: string, o?: string) => save(p, o), justProved: () => h.proved }));
import { CloudRoot } from '../components/cloud/CloudRoot';
import { AccountBar } from '../components/cloud/Accounts';
import { AGE_OK_KEY } from '../components/cloud/SignIn';
import { closeSignIn, openPassword, openSignIn } from '../cloud/signIn';
import { showNote } from '../cloud/accountSwitch';
import { askIsDue, askLater, forgot, rememberForgot } from '../cloud/password';

const guest = { ...base, status: 'signedOut' as const, userId: null, email: null, profile: null };
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); location.hash = '#/menu'; account = base; h.proved = false; for (const f of [google, restore]) f.mockReset().mockResolvedValue(undefined); logIn.mockReset().mockResolvedValue({}); save.mockReset().mockResolvedValue({}); closeSignIn(); showNote(null); vi.stubGlobal('fetch', vi.fn(async () => Response.json({ discord: false }))); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('logging in', () => {
  it('takes a name or an email and a password, without the age box, and closes', async () => {
    account = guest; openSignIn({ login: true }); render(<CloudRoot />);
    const submit = [...document.querySelectorAll<HTMLButtonElement>('button[type=submit]')].find(b => b.textContent === 'Log in')!; expect(submit.disabled).toBe(true);
    type('GM name or email', 'snam'); type('Password', 'Splash 30'); expect(submit.disabled).toBe(false); fireEvent.click(submit);
    await waitFor(() => expect(logIn).toHaveBeenCalledWith('snam', 'Splash 30')); await waitFor(() => expect(restore).toHaveBeenCalled()); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
  it('shows what went wrong and keeps what was typed; the password can be shown', async () => {
    account = guest; logIn.mockResolvedValue({ problem: 'That doesn\'t match.' }); openSignIn({ login: true }); render(<CloudRoot />);
    type('GM name or email', 'snam'); type('Password', 'nope nope'); fireEvent.submit(document.querySelector('.signin-login')!);
    expect((await screen.findByRole('alert')).textContent).toBe('That doesn\'t match.'); const box = screen.getByLabelText('Password') as HTMLInputElement; expect(box.value).toBe('nope nope'); expect(box.type).toBe('password'); expect(box.autocomplete).toBe('current-password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' })); expect(box.type).toBe('text'); expect(restore).not.toHaveBeenCalled();
  });
  it('a guest sees what an account gives first, and Log in one press away', () => {
    account = guest; openSignIn(new Event('click')); render(<CloudRoot />);
    const w = screen.getByRole('dialog', { name: 'Join Court Vision' }); expect(w.textContent).toContain('It\'s free'); expect(w.textContent).toContain('Your welcome pack'); expect(w.textContent).toContain('Next you pick your GM name and a password'); expect(screen.queryByLabelText('Password')).toBeNull();
    fireEvent.click(within(screen.getByRole('group', { name: 'Log in or create an account' })).getByRole('button', { name: 'Log in' })); expect(screen.getByRole('dialog', { name: 'Welcome back' })).toBeTruthy(); expect(screen.getByLabelText('Password')).toBeTruthy();
  });
  it('does not say again what the page before it has just said', () => {
    account = guest; openSignIn({ create: true }); render(<CloudRoot />); const w = screen.getByRole('dialog', { name: 'Join Court Vision' }); expect(w.textContent).not.toContain('Your welcome pack'); expect(within(w).getByRole('button', { name: /Continue with Google/ })).toBeTruthy();
  });
  it('an email typed to log in goes along to the email step, and comes back', async () => {
    account = guest; localStorage.setItem(AGE_OK_KEY, '1'); openSignIn({ login: true }); render(<CloudRoot />); type('GM name or email', 'you@x.test'); fireEvent.click(screen.getByRole('button', { name: /Continue with email/ }));
    expect(screen.getByRole('dialog', { name: 'Continue with email' })).toBeTruthy(); expect((screen.getByLabelText('Your email') as HTMLInputElement).value).toBe('you@x.test'); type('Your email', 'me@x.test'); fireEvent.click(screen.getByRole('button', { name: 'Back' })); expect((screen.getByLabelText('GM name or email') as HTMLInputElement).value).toBe('me@x.test');
  });
  it('forgotten: Google or email, and the game remembers why', async () => {
    account = guest; localStorage.setItem(AGE_OK_KEY, '1'); openSignIn({ login: true }); render(<CloudRoot />);
    fireEvent.click(screen.getByRole('button', { name: 'Forgot your password?' })); expect(screen.getByRole('dialog', { name: 'Forgot your password?' }).textContent).toMatch(/then you choose a new password/); expect(forgot()).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ })); await waitFor(() => expect(google).toHaveBeenCalledWith('google')); expect(forgot()).toBe(true);
  });
  it('shows Discord only when it works', async () => {
    account = guest; openSignIn({ login: true }); const a = render(<CloudRoot />); await act(async () => { await Promise.resolve(); }); expect(screen.queryByRole('button', { name: /Discord/ })).toBeNull(); a.unmount();
  });
});

describe('a password for the account in use', () => {
  it('is created from the account line, with the rules said in words', async () => {
    render(<><AccountBar /><CloudRoot /></>); fireEvent.click(screen.getByRole('button', { name: 'Create password' }));
    const w = screen.getByRole('dialog', { name: 'Create a password' }); expect(w.textContent).toMatch(/@snam or a@x\.test/); expect(w.textContent).toMatch(/don't use your Gmail password/); expect(w.textContent).toMatch(/another phone or computer, it will ask you to log in again/);
    type('Password', 'short'); fireEvent.click(within(w).getByRole('button', { name: 'Save password' })); expect((await screen.findByRole('alert')).textContent).toMatch(/at least 8/); expect(save).not.toHaveBeenCalled();
    type('Password', 'Splash Brothers'); fireEvent.click(within(w).getByRole('button', { name: 'Save password' })); await waitFor(() => expect(save).toHaveBeenCalledWith('Splash Brothers', undefined));
    expect(await screen.findByText(/Password saved. Next time you can log in with @snam or your email/)).toBeTruthy(); expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('needs the old one to change it, but not from somebody who has just come in another way', async () => {
    account = { ...base, hasPassword: true }; openPassword(); const a = render(<CloudRoot />);
    const w = screen.getByRole('dialog', { name: 'Change your password' }); type('New password', 'Splash Brothers'); expect((within(w).getByRole('button', { name: 'Save password' }) as HTMLButtonElement).disabled).toBe(true);
    type('Current password', 'the old one'); fireEvent.click(within(w).getByRole('button', { name: 'Save password' })); await waitFor(() => expect(save).toHaveBeenCalledWith('Splash Brothers', 'the old one')); a.unmount();
    h.proved = true; openPassword(); render(<CloudRoot />); expect(screen.getByRole('dialog', { name: 'Choose a new password' })).toBeTruthy(); expect(screen.queryByLabelText('Current password')).toBeNull();
  });
  it('sends a player whose sign-in is too old through Google first', async () => {
    save.mockResolvedValue({ prove: true }); openPassword(); render(<CloudRoot />); type('Password', 'Splash Brothers'); fireEvent.click(screen.getByRole('button', { name: 'Save password' }));
    expect((await screen.findByRole('dialog', { name: 'First, show it\'s you' })).textContent).toMatch(/It has been a while since you logged in this way/);
  });
});

describe('asking players without one', () => {
  const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  beforeEach(() => { vi.useFakeTimers(); });
  it('asks on the main menu, once nothing else is open, and Not now puts it off', async () => {
    const other = document.body.appendChild(document.createElement('dialog')); render(<CloudRoot />); await wait(5_000); expect(screen.queryByRole('dialog', { name: 'Create a password' })).toBeNull();
    other.remove(); await wait(1_500); expect(screen.getByRole('dialog', { name: 'Create a password' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' })); expect(askIsDue()).toBe(false); await wait(10_000); expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('leaves everyone else alone', async () => {
    const nobody = async () => { const r = render(<CloudRoot />); await wait(6_000); expect(screen.queryByRole('dialog', { name: /password/ })).toBeNull(); r.unmount(); };
    account = { ...base, hasPassword: true }; await nobody(); account = guest; await nobody(); account = base; location.hash = '#/league/1'; await nobody(); location.hash = '#/menu'; askLater(); await nobody();
  });
  it('comes at once, anywhere, for someone who forgot theirs and is back', async () => {
    account = { ...base, hasPassword: true }; h.proved = true; location.hash = '#/profile'; rememberForgot(); render(<CloudRoot />); await wait(1_500); expect(screen.getByRole('dialog', { name: 'Choose a new password' })).toBeTruthy(); expect(forgot()).toBe(false);
  });
});
