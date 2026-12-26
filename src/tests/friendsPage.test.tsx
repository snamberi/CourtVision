// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
vi.mock('../cloud/account', async () => (await import('./helpers/followsDb')).accountMock());
const cloud = vi.hoisted(() => ({
  gifts: { day: '2026-12-26', sentTo: [] as string[], left: 10, perDay: 10, waiting: [] as Record<string, unknown>[] },
  sendGift: vi.fn(async () => ({ ok: true, left: 9 })), sendGifts: vi.fn(async (to: string[]) => ({ ok: true, sent: to, left: 10 - to.length })),
  claimGifts: vi.fn(async () => ({ coins: 150, lucky: 1, from: ['ben'] })), acceptInvite: vi.fn(), readInvite: vi.fn(), createInvite: vi.fn(async () => ({ code: 'A'.repeat(48), days: 7 })), signIn: vi.fn(),
}));
vi.mock('../cloud/social', () => ({ loadGifts: async () => cloud.gifts, loadVisitors: async () => ({ today: 1, week: 3 }), sendGift: cloud.sendGift, sendGifts: cloud.sendGifts, claimGifts: cloud.claimGifts, acceptInvite: cloud.acceptInvite, readInvite: cloud.readInvite, createInvite: cloud.createInvite }));
vi.mock('../cloud/boards', () => ({ friendActivity: async () => [{ at: '2026-12-26T10:00:00Z', username: 'ana', text: 'scored 900 on the Weekly Hunt' }], searchUsers: async (q: string) => (await import('./helpers/followsDb')).db.users.filter(u => String(u.username).startsWith(q)), loadBoard: async () => ({ rows: [], total: 0, you: null }) }));
vi.mock('../cloud/rivals', async original => ({ ...await original<object>(), loadRivalAlerts: async () => [], loadHeadToHead: async () => ({ boards: [{ board: 'hunt', mine: 800, theirs: 900 }, { board: 'career', mine: null, theirs: null }], wins: 0, losses: 1 }) }));
vi.mock('../cloud/signIn', () => ({ openSignIn: cloud.signIn }));
vi.mock('../cloud/publicTitles', () => ({ usePublicDeveloperTitle: () => null }));
vi.mock('../cloud/awardMarks', () => ({ useAwardMark: () => null }));
import { db, me, resetDb } from './helpers/followsDb';
import { resetFollows } from '../cloud/friends';
import { heldInvite, holdInvite } from '../cloud/friendInvite';
import { FriendsPage } from '../components/cloud/FriendsPage';

const follow = (user_id: string, target_id: string, days = 1) => ({ user_id, target_id, created_at: new Date(Date.now() - days * 86_400_000).toISOString() });
const onUser = vi.fn();
const open = () => render(<FriendsPage onExit={() => {}} onUser={onUser} onCommunity={() => {}} onClubs={() => {}} onOnline={() => {}} />);
const row = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`), expanded: false }).closest('li')!;
beforeEach(() => {
  localStorage.clear(); resetDb(); resetFollows(); vi.clearAllMocks(); holdInvite(null);
  cloud.gifts = { day: '2026-12-26', sentTo: [], left: 10, perDay: 10, waiting: [] };
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });
  // ana and me follow each other, I follow cal, ben follows me; dan is a stranger.
  db.users = ['ana', 'ben', 'cal', 'dan'].map((id, i) => ({ id, username: id, level: 10 + i, lastSeen: new Date(Date.now() - i * 3_600_000).toISOString() }));
  db.follows = [follow('me', 'ana'), follow('ana', 'me', 40), follow('me', 'cal'), follow('ben', 'me')];
});
afterEach(cleanup);

describe('the Friends page', () => {
  it('sorts everyone into Friends, Following and Followers', async () => {
    open();
    await screen.findByRole('button', { name: /^Friends 1$/ });
    const views = within(screen.getByRole('group', { name: 'Which GMs to show' }));
    const names = () => screen.getAllByRole('button', { expanded: false }).map(b => b.textContent).filter(t => /Level/.test(t ?? '')).map(t => t!.slice(0, 3));
    expect(names()).toEqual(['ana']);
    fireEvent.click(views.getByRole('button', { name: 'Following 2' }));
    expect(names()).toEqual(['ana', 'cal']);
    fireEvent.click(views.getByRole('button', { name: 'Followers 2' }));
    expect(names()).toEqual(['ana', 'ben']);
  });
  it('shows a new follower with Follow back, which makes you friends', async () => {
    open();
    const fresh = await screen.findByRole('region', { name: 'New followers' });
    fireEvent.click(within(fresh).getByRole('button', { name: 'Follow @ben back' }));
    await screen.findByRole('button', { name: /^Friends 2$/ });
    expect(db.follows.some(f => f.user_id === 'me' && f.target_id === 'ben')).toBe(true);
    expect(within(fresh).getByRole('button', { name: 'You and @ben are friends. Unfollow' })).toBeTruthy();
  });
  it('asks before unfollowing', async () => {
    open();
    await screen.findByRole('button', { name: /^Friends 1$/ });
    fireEvent.click(row('ana').querySelector('.friend-main')!);
    fireEvent.click(await screen.findByRole('button', { name: 'You and @ana are friends. Unfollow' }));
    expect(db.follows.some(f => f.user_id === 'me' && f.target_id === 'ana')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Unfollow @ana?' }));
    await waitFor(() => expect(db.follows.some(f => f.user_id === 'me' && f.target_id === 'ana')).toBe(false));
  });
  it('gifts one GM, or everyone left at once, friends first', async () => {
    open();
    await screen.findByRole('button', { name: /^Friends 1$/ });
    fireEvent.click(await screen.findByRole('button', { name: 'Gift 2 GMs' }));
    await screen.findByText(/Sent 2 gifts/);
    expect(cloud.sendGifts).toHaveBeenCalledWith(['ana', 'cal']);
    expect(within(row('ana')).getByRole('button', { name: 'Sent today' })).toHaveProperty('disabled', true);
  });
  it('collects gifts and offers to send one back', async () => {
    cloud.gifts.waiting = [{ id: 'g1', from: 'ana', fromId: 'ana', coins: 150, lucky: 1, at: '' }, { id: 'g2', from: 'ben', fromId: 'ben', coins: 150, lucky: 1, at: '' }];
    open();
    const inbox = await screen.findByRole('region', { name: 'Gifts for you' });
    await within(inbox).findByRole('button', { name: 'Follow @ben back' });
    fireEvent.click(within(inbox).getByRole('button', { name: 'Send one back' }));
    await screen.findByText(/@ana gets 150 coins/);
    expect(cloud.sendGift).toHaveBeenCalledWith('ana');
    fireEvent.click(within(inbox).getByRole('button', { name: 'Collect all' }));
    await screen.findByText(/Collected 150 coins · 1 Lucky Spin/);
    expect(screen.queryByRole('region', { name: 'Gifts for you' })).toBeNull();
  });
  it('opens a friend for this week\'s head to head, latest results and the weekly rival', async () => {
    open();
    await screen.findByRole('button', { name: /^Friends 1$/ });
    fireEvent.click(row('ana').querySelector('.friend-main')!);
    expect(await screen.findByText('Weekly Hunt')).toBeTruthy();
    expect(screen.queryByText('Career of the Week')).toBeNull();
    expect(await screen.findByText('scored 900 on the Weekly Hunt')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Make weekly rival' }));
    expect(JSON.parse(localStorage.getItem('cv-weekly-rival')!)).toEqual({ userId: 'ana', username: 'ana' });
    fireEvent.click(screen.getByRole('button', { name: 'View profile' }));
    expect(onUser).toHaveBeenCalledWith('ana');
  });
  it('blocks after a second press and can unblock', async () => {
    open();
    await screen.findByRole('button', { name: /^Friends 1$/ });
    fireEvent.click(row('ana').querySelector('.friend-main')!);
    fireEvent.click(await screen.findByRole('button', { name: 'Block' }));
    expect(db.blocks).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Block' }));
    const blocked = await screen.findByText('Blocked GMs (1)');
    expect(db.follows.some(f => f.user_id === 'ana' || f.target_id === 'ana')).toBe(false);
    const details = blocked.closest('details')!;
    details.open = true; fireEvent(details, new Event('toggle'));
    fireEvent.click(await screen.findByRole('button', { name: 'Unblock' }));
    await waitFor(() => expect(db.blocks).toEqual([]));
  });
  it('leaves Block out until the database has it', async () => {
    db.blocks = null;
    open();
    await screen.findByRole('button', { name: /^Friends 1$/ });
    fireEvent.click(row('ana').querySelector('.friend-main')!);
    await screen.findByText('Weekly Hunt');
    expect(screen.queryByRole('button', { name: 'Block' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove follower' })).toBeNull();
  });
  it('finds GMs by name with a Follow button right there', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Find GMs' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'GM name' }), { target: { value: 'dan' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    const find = screen.getByRole('heading', { name: 'Find a GM' }).closest('section')!;
    fireEvent.click(await within(find).findByRole('button', { name: 'Follow @dan' }));
    await within(find).findByRole('button', { name: 'You follow @dan. Unfollow' });
  });
  it('keeps a suggestion in its place after you follow it', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Find GMs' }));
    const list = (await screen.findByRole('heading', { name: 'GMs to follow' })).closest('section')!;
    await within(list).findByRole('button', { name: 'Follow @dan' });
    expect(within(list).getAllByRole('listitem').map(li => li.querySelector('.name-tag')!.textContent)).toEqual(['ben', 'dan']);
    fireEvent.click(within(list).getByRole('button', { name: 'Follow @ben back' }));
    await within(list).findByRole('button', { name: 'You and @ben are friends. Unfollow' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
  });
  it('makes an invite link', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Find GMs' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Get my invite link' }));
    expect(((await screen.findByRole('textbox', { name: 'Your invite link' })) as HTMLInputElement).value).toContain(`/#/friends/join/${'A'.repeat(48)}`);
  });
  it('asks before accepting an invite, then shows your new friend', async () => {
    holdInvite('B'.repeat(48));
    cloud.readInvite.mockResolvedValue({ id: 'dan', username: 'dan', level: 13 });
    cloud.acceptInvite.mockImplementation(async () => { db.follows.push(follow('me', 'dan'), follow('dan', 'me')); return { ok: true, id: 'dan', username: 'dan' }; });
    open();
    const invite = await screen.findByRole('region', { name: 'Friend invite' });
    fireEvent.click(await within(invite).findByRole('button', { name: 'Accept' }));
    await screen.findByText('You and @dan are friends now.');
    await screen.findByRole('button', { name: /^Friends 2$/ });
    expect(heldInvite()).toBeNull();
  });
  it('keeps an invite through signing in, and lets a guest look for GMs', async () => {
    me.userId = null; holdInvite('B'.repeat(48));
    cloud.readInvite.mockResolvedValue({ id: 'dan', username: 'dan', level: 13 });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in to accept' }));
    expect(cloud.signIn).toHaveBeenCalled();
    expect(heldInvite()).toBe('B'.repeat(48));
    expect(screen.getByRole('heading', { name: 'Find a GM' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(heldInvite()).toBeNull();
  });
});
