// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { DevNotice, DevSnapshot } from '../cloud/devRewards';
import type { RewardMultiplier } from '../profile/rewardMultipliers';
import type { PlayerBoost } from '../profile/devBoosts';

const state = vi.hoisted(() => ({
  account: { status: 'signedIn', userId: 'one', profile: { username: 'player' } },
  updates: [] as DevNotice[],
  multipliers: [] as RewardMultiplier[],
  boosts: [] as PlayerBoost[],
}));
vi.mock('../cloud/account', () => ({ useAccount: () => state.account }));
vi.mock('../cloud/notifications', () => ({ markInboxRead: vi.fn() }));
vi.mock('../cloud/devRewards', () => {
  let current: DevSnapshot | undefined;
  return {
    DEV_REWARDS_EVENT: 'dev-reward-test',
    currentDevRewards: () => current,
    loadDevRewards: async (userId: string) => {
      current = { title: null, boosts: userId === 'one' ? state.boosts : [], updates: userId === 'one' ? state.updates : [], multipliers: userId === 'one' ? state.multipliers : [] };
      window.dispatchEvent(new Event('dev-reward-test'));
    },
  };
});

import { markInboxRead } from '../cloud/notifications';
import { DeveloperRewards, MainMenuRewardBoosts } from '../components/cloud/DeveloperRewards';
import { Modal } from '../components/Modal';

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
  state.multipliers = [];
  state.boosts = [];
  state.account = { status: 'signedIn', userId: 'one', profile: { username: 'player' } };
  state.updates = [{ id: 'gift:1', kind: 'gift', title: 'A developer sent you a gift', body: '150 coins', at: '2026-12-01T00:00:00Z' }];
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

it('waits for another dialog to close, then opens the gift screen once', async () => {
  const view = render(<><Modal label="Choose your GM name">Choose your GM name</Modal><DeveloperRewards /></>);
  expect(screen.queryByRole('dialog', { name: 'A developer sent you a gift' })).toBeNull();
  view.rerender(<DeveloperRewards />);
  expect(await screen.findByRole('dialog', { name: 'A developer sent you a gift' })).toBeTruthy();
  expect(screen.getByText('150 coins')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Open Gifts' }));
  expect(window.location.hash).toBe('#/friend-list');
  expect(markInboxRead).toHaveBeenCalledWith('one', ['gift:1']);
  expect(screen.queryByRole('dialog')).toBeNull();
  view.unmount();
  render(<DeveloperRewards />);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('queues developer announcements and titles as individual alerts', async () => {
  state.updates = [
    { id: 'dev:2', kind: 'announcement', title: 'Event Weekend', body: 'Welcome!', at: '2026-12-02T00:00:00Z' },
    { id: 'dev:1', kind: 'title', title: 'You received a custom title', body: 'Captain of the Court', at: '2026-12-01T00:00:00Z' },
  ];
  render(<DeveloperRewards />);
  expect(await screen.findByRole('dialog', { name: 'You received a custom title' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
  expect(await screen.findByRole('dialog', { name: 'Event Weekend' })).toBeTruthy();
});

it('counts down in the main menu and popup and removes expired boosts from the stack', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-10T00:00:00Z'));
  const short: RewardMultiplier = {
    id: 'holiday-boost', kind: 'xp', factor: 2, starts_at: '2026-12-10T00:00:00Z',
    expires_at: '2026-12-10T00:00:02Z', event_key: 'christmas-2026',
  };
  const permanent: RewardMultiplier = { ...short, id: 'permanent', factor: 3, expires_at: null, event_key: null };
  state.multipliers = [short, permanent];
  state.updates = [{ id: 'multiplier:holiday-boost', kind: 'boost', title: '2× XP is live', body: '', at: short.starts_at, multiplier: short }];

  render(<><MainMenuRewardBoosts /><DeveloperRewards /></>);
  const menu = within(screen.getByRole('region', { name: 'Active boosts' }));
  const popup = within(screen.getByRole('dialog', { name: '2× XP is live' }));
  expect(menu.getByText('6× XP')).toBeTruthy();
  expect(menu.getByText('Permanent')).toBeTruthy();
  expect(popup.getByText('Winter Wonderland')).toBeTruthy();
  expect(popup.getByText('More XP on new progress synced while the boost is active.')).toBeTruthy();
  expect(popup.getByText('6× total XP with your other boosts')).toBeTruthy();
  expect(popup.getByText('00:00:02')).toBeTruthy();
  act(() => vi.advanceTimersByTime(1000));
  expect(menu.getByText('00:00:01')).toBeTruthy();
  expect(popup.getByText('00:00:01')).toBeTruthy();
  act(() => vi.advanceTimersByTime(1000));
  expect(menu.getByText('3× XP')).toBeTruthy();
  expect(menu.queryByRole('timer')).toBeNull();
  expect(popup.getByText('Expired')).toBeTruthy();
  expect(popup.queryByText('6× total XP with your other boosts')).toBeNull();
});

it('shows a future boost when its start time arrives', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-10T00:00:00Z'));
  state.updates = [];
  state.multipliers = [{
    id: 'future-coins', kind: 'coins', factor: 4, starts_at: '2026-12-10T00:00:02Z',
    expires_at: '2026-12-11T01:05:02Z', event_key: null,
  }];
  render(<><MainMenuRewardBoosts /><DeveloperRewards /></>);
  expect(screen.queryByRole('region', { name: 'Active boosts' })).toBeNull();
  act(() => vi.advanceTimersByTime(2000));
  const menu = within(screen.getByRole('region', { name: 'Active boosts' }));
  expect(menu.getByText('4× Coin')).toBeTruthy();
  expect(menu.getByText('1d 01:05:00')).toBeTruthy();
});

it('shows a percent boost without any multipliers and fills in the popup timer', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-10T00:00:00Z'));
  const luck: PlayerBoost = { id: 'luck', kind: 'luck', amount: 500, expires_at: '2026-12-10T00:00:03Z' };
  const spin: PlayerBoost = { id: 'spin', kind: 'ovr', amount: 15, expires_at: null };
  state.boosts = [luck, spin];
  state.updates = [{ id: 'dev:luck', kind: 'boost', title: 'Lucky streak', body: '', at: '2026-12-10T00:00:00Z', ability: luck }];
  render(<><MainMenuRewardBoosts /><DeveloperRewards /></>);

  const menu = within(screen.getByRole('region', { name: 'Active boosts' }));
  const popup = within(screen.getByRole('dialog', { name: 'Lucky Streak +500%' }));
  expect(menu.getByText('Lucky Streak +500%')).toBeTruthy();
  expect(menu.getByText('Spin Power +15 OVR')).toBeTruthy();
  expect(menu.getByText('Permanent')).toBeTruthy();
  expect(popup.getByText('Extra luck on eligible solo runs and Career wheel rolls.')).toBeTruthy();
  expect(popup.getByText('00:00:03')).toBeTruthy();
  act(() => vi.advanceTimersByTime(1000));
  expect(menu.getByText('00:00:02')).toBeTruthy();
  expect(popup.getByText('00:00:02')).toBeTruthy();
  fireEvent.click(popup.getByRole('button', { name: 'Got it' }));
  act(() => vi.advanceTimersByTime(2000));
  expect(menu.queryByText('Lucky Streak +500%')).toBeNull();
  expect(menu.getByText('Spin Power +15 OVR')).toBeTruthy();
});

it('does not reopen a revoked ability boost', () => {
  const revoked: PlayerBoost = { id: 'revoked', kind: 'comeback', amount: 1, expires_at: null, revoked_at: '2026-12-10T00:00:00Z' };
  state.updates = [{ id: 'dev:revoked', kind: 'boost', title: 'Second Wind unlocked', body: '', at: '2026-12-09T00:00:00Z', ability: revoked }];
  render(<><MainMenuRewardBoosts /><DeveloperRewards /></>);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByRole('region', { name: 'Active boosts' })).toBeNull();
});
