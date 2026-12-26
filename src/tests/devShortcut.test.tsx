// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MenuMasthead } from '../components/MenuMasthead';
import { setAccount, type AccountState } from '../cloud/account';
import { isAccountKey } from '../cloud/accountSlots';
import { OWNER_ACCESS_KEY, noteOwnerAccess } from '../profile/ownerAccess';
import { loadRelics } from '../relics/relics';

const go = () => {};
const header = () => render(<MenuMasthead xp={0} wallet={loadRelics()} onShop={go} onSettings={go} onBoards={go} onProfile={go} onFriends={go} onFriendList={go} />);
const signedIn = (userId: string, name: string): Partial<AccountState> => ({ status: 'signedIn', waiting: false, userId, profile: { id: userId, username: name, title: '', frame: '', level: 1, xp: 0, stats: {} } });
const link = () => screen.queryByRole('link', { name: /Dev Panel/ });
const online = (on: boolean) => { vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(on); window.dispatchEvent(new Event(on ? 'online' : 'offline')); };

beforeEach(() => { localStorage.clear(); setAccount({ status: 'signedOut', userId: null, waiting: false, profile: null }); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('the way to the Dev Panel on the main menu', () => {
  it('the owner sees it, and it opens the panel', () => {
    noteOwnerAccess(true); setAccount(signedIn('own', 'owner'));
    header();
    expect(link()?.getAttribute('href')).toBe('/dev');
  });

  it('another account and a signed-out player see nothing of it, not even a gap', () => {
    const { container } = header();
    const icons = () => container.querySelector('.arena-header-icons')!;
    const guest = icons().innerHTML;
    expect(link()).toBeNull(); expect(container.innerHTML).not.toMatch(/arena-dev|\/dev"/);
    act(() => setAccount(signedIn('bob', 'bob')));
    expect(link()).toBeNull(); expect(icons().innerHTML).toBe(guest);
  });

  it('goes when the owner signs out or the sign-in has ended, even before the role is forgotten', () => {
    noteOwnerAccess(true); setAccount(signedIn('own', 'owner'));
    header(); expect(link()).toBeTruthy();
    act(() => setAccount({ status: 'signedOut', userId: null, profile: null, waiting: false, expired: true }));
    expect(link()).toBeNull();
  });

  it('appears as soon as a sign-in brings the role, and goes when the role is taken away', () => {
    setAccount(signedIn('own', 'owner')); header();
    expect(link()).toBeNull();
    act(() => { noteOwnerAccess(true); setAccount({ profile: { id: 'own', username: 'owner', title: '', frame: '', level: 2, xp: 0, stats: {} } }); });
    expect(link()).toBeTruthy();
    act(() => { noteOwnerAccess(false); setAccount({ profile: null }); });
    expect(link()).toBeNull();
  });

  it('stays while the owner is offline, but doesn\'t leave the game for a page that can\'t open', () => {
    noteOwnerAccess(true); setAccount({ status: 'signedOut', userId: null, waiting: true });
    online(false); header();
    const dev = screen.getByRole('link', { name: 'Dev Panel (needs a connection)' });
    expect(dev.getAttribute('aria-disabled')).toBe('true');
    expect(fireEvent.click(dev)).toBe(false);
    act(() => online(true));
    expect(link()?.getAttribute('aria-disabled')).toBeNull();
  });

  it('another account that is offline doesn\'t get it', () => {
    setAccount({ status: 'signedOut', userId: null, waiting: true }); online(false); header();
    expect(link()).toBeNull();
  });

  it('the role is put away with its account', () => { expect(isAccountKey(OWNER_ACCESS_KEY)).toBe(true); });
});
