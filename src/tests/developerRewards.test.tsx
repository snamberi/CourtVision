// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { DevNotice } from '../cloud/devRewards';

const state = vi.hoisted(() => ({
  account: { status: 'signedIn', userId: 'one', profile: { username: 'player' } },
  updates: [] as DevNotice[],
}));
vi.mock('../cloud/account', () => ({ useAccount: () => state.account }));
vi.mock('../cloud/notifications', () => ({ markInboxRead: vi.fn() }));
vi.mock('../cloud/devRewards', () => {
  let current: { title: null; boosts: []; updates: DevNotice[] } | undefined;
  return {
    DEV_REWARDS_EVENT: 'dev-reward-test',
    currentDevRewards: () => current,
    loadDevRewards: async (userId: string) => {
      current = { title: null, boosts: [], updates: userId === 'one' ? state.updates : [] };
      window.dispatchEvent(new Event('dev-reward-test'));
    },
  };
});

import { markInboxRead } from '../cloud/notifications';
import { DeveloperRewards } from '../components/cloud/DeveloperRewards';
import { Modal } from '../components/Modal';

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
  state.account = { status: 'signedIn', userId: 'one', profile: { username: 'player' } };
  state.updates = [{ id: 'gift:1', kind: 'gift', title: 'A developer sent you a gift', body: '150 coins', at: '2026-12-01T00:00:00Z' }];
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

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
