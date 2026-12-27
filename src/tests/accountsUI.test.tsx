// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { AccountState } from '../cloud/account';
import type { SavedAccount } from '../cloud/accountSlots';

const out = vi.fn<() => Promise<boolean>>(), google = vi.fn<(p: string) => Promise<void>>();
const base: AccountState = { status: 'signedIn', userId: 'ann', email: 'a@x.test', provider: 'google', profile: { id: 'ann', username: 'snam', title: '', frame: '', level: 41, xp: 0, stats: {} }, sync: { state: 'ok', at: 1, message: null } };
let account = base;
vi.mock('../cloud/account', async () => {
  const real = await vi.importActual<typeof import('../cloud/account')>('../cloud/account');
  return { ...real, cloudEnabled: true, useAccount: () => account, getAccount: () => account, signOut: () => out(), signInWith: (p: string) => google(p), restoreSession: () => restore() };
});
const finish = vi.fn<() => Promise<{ moving?: true; problem?: string; again?: boolean }>>(), refuse = vi.fn<() => Promise<void>>(), restore = vi.fn<() => Promise<void>>();
const change = vi.fn<(slot: number) => Promise<string | null>>(), remove = vi.fn<(slot: number, anyway?: boolean) => Promise<string | null>>();
vi.mock('../cloud/accountSwitch', async () => {
  const real = await vi.importActual<typeof import('../cloud/accountSwitch')>('../cloud/accountSwitch');
  return { ...real, switchAccount: (s: number) => change(s), removeAccount: (s: number, a?: boolean) => remove(s, a), readyToAdd: async () => null, finishEmailLink: () => finish(), refuseEmailLink: () => refuse(), describeHere: async () => ({ leagues: 2, careers: 1 }) };
});
import { CloudRoot } from '../components/cloud/CloudRoot';
import { AGE_OK_KEY } from '../components/cloud/SignIn';
import { AccountBar } from '../components/cloud/Accounts';
import { OthersHub } from '../components/menu/OthersHub';
import { loadRelics } from '../relics/relics';
import { REGISTRY_KEY, updateRegistry } from '../cloud/accountSlots';
import { closeSignIn, openAccounts, openEmailLink, openSignIn } from '../cloud/signIn';
import { captureEmailLink, dropEmailLink } from '../cloud/authCallback';
import { LINK_USED, setAuthError } from '../cloud/account';
import { showNote } from '../cloud/accountSwitch';

const saved = (slots: Record<number, SavedAccount>) => { localStorage.setItem(REGISTRY_KEY, JSON.stringify({ v: 1, active: 0, epoch: 0, slots })); updateRegistry(r => r); };
const ann: SavedAccount = { user: 'ann', name: 'snam', level: 41, provider: 'google' }, bob: SavedAccount = { user: 'bob', name: 'Goat', level: 7, provider: 'discord', leagues: 1, careers: 0 };
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); account = base; out.mockReset().mockResolvedValue(true); google.mockReset().mockResolvedValue(undefined); change.mockReset().mockResolvedValue(null); remove.mockReset().mockResolvedValue(null); closeSignIn(); showNote(null); });
afterEach(cleanup);

describe('the account line on the Profile and in Settings', () => {
  it('says who is signed in, and signs out with one press', async () => {
    saved({ 0: ann });
    render(<><AccountBar /><CloudRoot /></>);
    expect(screen.getByRole('group', { name: 'Your account' }).textContent).toContain('@snamSigned in with Google');
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText(/Signed out of @snam on this device. Its progress is synced/)).toBeTruthy();
    expect(out).toHaveBeenCalledTimes(1);
  });
  it('says so when the progress could not be synced', async () => {
    saved({ 0: ann }); out.mockResolvedValue(false);
    render(<><AccountBar /><CloudRoot /></>);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText(/couldn't sync, so it stays on this device/)).toBeTruthy();
  });
  it('a guest, a signed-out player and one who is offline each see their own line', () => {
    account = { ...base, status: 'signedOut', userId: null, profile: null };
    saved({});
    const { rerender } = render(<AccountBar />);
    expect(screen.getByText('Playing as a guest')).toBeTruthy(); expect(screen.queryByRole('button', { name: /account/i })).toBeNull();
    saved({ 0: ann }); rerender(<AccountBar />);
    expect(screen.getByText('@snam\'s progress is still on this device')).toBeTruthy(); expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
    account = { ...account, waiting: true }; rerender(<AccountBar />);
    expect(screen.getByText('Signs in again when you\'re back online')).toBeTruthy(); expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
  });
});

describe('the account list', () => {
  it('switches with one press and shows which sign-ins have ended', async () => {
    saved({ 0: ann, 1: bob, 2: { user: 'cat', name: 'Cat', provider: 'google' } }); localStorage.setItem('courtvision-auth-1', 'x');
    render(<><AccountBar /><CloudRoot /></>);
    fireEvent.click(screen.getByRole('button', { name: 'Switch account' }));
    const list = within(await screen.findByRole('dialog', { name: 'Accounts on this device' }));
    expect(list.getByText('Level 41 · Playing now')).toBeTruthy(); expect(list.getByText('Level 7 · Ready, no sign-in needed')).toBeTruthy(); expect(list.getByText('Sign in again to use it (you used Google)')).toBeTruthy();
    expect(list.getByText('3 of 3 saved')).toBeTruthy(); expect((list.getByRole('button', { name: 'Add an account' }) as HTMLButtonElement).disabled).toBe(true);
    change.mockResolvedValue('Couldn\'t switch: storage is full. Nothing was changed.');
    fireEvent.click(list.getByRole('button', { name: 'Switch to @Goat' }));
    expect(change).toHaveBeenCalledWith(1); expect((await list.findByRole('alert')).textContent).toMatch(/storage is full/);
  });
  it('warns about what is only on this device before removing, and asks again when it can\'t sync', async () => {
    saved({ 0: ann, 1: bob }); localStorage.setItem('courtvision-auth-1', 'x'); openAccounts();
    render(<CloudRoot />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove @Goat from this device' }));
    expect(screen.getByText(/1 GM league is only on this device and will be deleted/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' })); expect(remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Remove @snam from this device' }));
    expect(await screen.findByText(/2 GM leagues and 1 unfinished career are only on this device/)).toBeTruthy();
    remove.mockResolvedValueOnce('unsynced');
    fireEvent.click(screen.getByRole('button', { name: 'Remove from this device' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remove and lose it' }));
    await waitFor(() => expect(remove).toHaveBeenLastCalledWith(0, true));
  });
  it('adds an account next to the one in use', async () => {
    saved({ 0: ann }); localStorage.setItem(AGE_OK_KEY, '1'); openAccounts();
    render(<CloudRoot />);
    fireEvent.click(screen.getByRole('button', { name: 'Add an account' }));
    const add = within(await screen.findByRole('dialog', { name: 'Add an account' }));
    expect(add.getByText(/@snam stays saved on this device/)).toBeTruthy();
    fireEvent.click(add.getByRole('button', { name: /Continue with Google/ })); expect(google).toHaveBeenCalledWith('google');
  });
});

it('More has the account list under Account', async () => {
  saved({ 0: ann }); const go = () => {};
  render(<><OthersHub saves={[]} wallet={loadRelics()} onOpen={go} onProfile={go} onBoards={go} onRelics={go} onShop={go} onCloset={go} onLocker={go} onFriendList={go} onRoad={go} onAchievements={go} onSettings={go} onPhone={go} /><CloudRoot /></>);
  fireEvent.click(screen.getByRole('button', { name: /Accounts/ }));
  expect(await screen.findByRole('dialog', { name: 'Accounts on this device' })).toBeTruthy();
});
it('a sign-in that has ended opens the sign-in window with whose it was', async () => {
  account = { ...base, status: 'signedOut', userId: null, profile: null, expired: true }; saved({ 0: ann });
  render(<CloudRoot />);
  const again = within(await screen.findByRole('dialog', { name: 'Sign in again' }));
  expect(again.getByText(/Your sign-in for @snam on this device has ended/)).toBeTruthy(); expect(again.getByText(/was signed in here with Google/)).toBeTruthy();
});
it('Sign in from anywhere still opens the window for a new account for a guest', () => {
  account = { ...base, status: 'signedOut', userId: null, profile: null }; saved({});
  render(<CloudRoot />); openSignIn(new Event('click'));
  return screen.findByRole('dialog', { name: 'Create your account' }).then(d => expect(d.textContent).toContain('Your account is free'));
});

describe('finishing a link from an email', () => {
  const inside = btoa(JSON.stringify({ email: 'gm@x.test' })).replace(/=/g, '');
  const arrive = (address: string) => { history.replaceState(null, '', address); captureEmailLink(); openEmailLink(); };
  beforeEach(() => { finish.mockReset().mockResolvedValue({}); refuse.mockReset().mockResolvedValue(undefined); restore.mockReset().mockResolvedValue(undefined); setAuthError(null); account = { ...base, status: 'signedOut', userId: null, profile: null }; saved({}); });
  afterEach(() => { dropEmailLink(); setAuthError(null); });
  it('names the account, waits for the press, and ignores a second one', async () => {
    arrive(`/?signin=email#access_token=h.${inside}.s&refresh_token=r`);
    let answer = (_: object) => {}; finish.mockImplementation(() => new Promise(r => { answer = r; }));
    render(<CloudRoot />);
    const w = screen.getByRole('dialog', { name: 'Finish signing in' }); expect(w.textContent).toContain('Sign in as gm@x.test in this browser?'); expect(finish).not.toHaveBeenCalled();
    fireEvent.click(within(w).getByRole('button', { name: 'Sign in' }));
    const busy = within(w).getByRole('button', { name: 'Signing in…' }) as HTMLButtonElement; expect(busy.disabled).toBe(true); fireEvent.click(busy); expect(finish).toHaveBeenCalledTimes(1);
    answer({}); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull()); expect(restore).toHaveBeenCalledTimes(1);
  });
  it('says who stays saved when somebody is signed in here', () => {
    account = base; saved({ 0: ann }); arrive(`/?token_hash=${'a1'.repeat(28)}`);
    render(<CloudRoot />);
    expect(screen.getByRole('dialog', { name: 'Finish signing in' }).textContent).toMatch(/Press Sign in to use your link.*You're playing as @snam\..*@snam stays saved/);
  });
  it('without a connection it stays and can be tried again', async () => {
    arrive(`/?token_hash=${'a1'.repeat(28)}`); finish.mockResolvedValueOnce({ problem: 'The connection dropped.', again: true });
    render(<CloudRoot />); fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect((await screen.findByRole('alert')).textContent).toBe('The connection dropped.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' })); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull()); expect(finish).toHaveBeenCalledTimes(2);
  });
  it('a used link goes on to the window for a new one', async () => {
    arrive(`/?token_hash=${'a1'.repeat(28)}`); finish.mockResolvedValueOnce({ problem: LINK_USED, again: false });
    render(<CloudRoot />); fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('dialog', { name: 'Get a new sign-in link' })).toBeTruthy(); expect(restore).not.toHaveBeenCalled();
  });
  it('Not now signs nobody in', () => {
    arrive(`/?token_hash=${'a1'.repeat(28)}`); render(<CloudRoot />); fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(refuse).toHaveBeenCalledTimes(1); expect(finish).not.toHaveBeenCalled(); expect(screen.queryByRole('dialog')).toBeNull();
  });
});
