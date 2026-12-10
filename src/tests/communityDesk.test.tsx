// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { CommunityDesk } from '../components/devCommunity/CommunityDesk';
import { CommunityPanel } from '../components/menu/CommunityPanel';
import { ReportCommunityButton } from '../components/cloud/ReportCommunityButton';
import { UpdatesHub } from '../components/UpdatesHub';

const mocks = vi.hoisted(() => ({ owner: vi.fn(), player: vi.fn() }));
vi.mock('../cloud/communityDesk', async original => ({
  ...await original<object>(), deskOwner: mocks.owner, deskPlayer: mocks.player,
}));

const ticket = {
  id: 'sync-one', category: 'Bug', subject: 'Career sync', message: 'The Career is missing from my new device.',
  username: 'player', status: 'Open', priority: 'Normal', tags: '', duplicate_of: null, created_at: '2026-12-10T10:00:00Z',
};
beforeEach(() => {
  mocks.player.mockReset().mockResolvedValue({});
  mocks.owner.mockReset().mockImplementation(async (op: string) => {
    if (op === 'overview') return { cases: 1, reports: 0, appeals: 0, nominations: 0 };
    if (op === 'cases') return { cases: [ticket], replies: [{ id: 'template', label: 'Sync tips', body: 'Open Settings and retry sync.' }] };
    if (op === 'case_thread') return [];
    if (op === 'moderation') return { reports: [], appeals: [] };
    if (op === 'giveaways') return { eligible: 12, runs: [] };
    if (op === 'event_activity') return { start: '2026-12-01', before: '2026-11-22', end: '2026-12-10', tracking_since: '2026-12-10T12:00:00Z', players: 0, seconds: 0, previous_players: 0, previous_seconds: 0, returning: 0 };
    return [];
  });
});
afterEach(cleanup);

it('opens all seven desk views, can use a saved support reply, and previews a proposed boost', async () => {
  render(<CommunityDesk refresh={0} openTool={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: /Career sync/ }));
  fireEvent.change(screen.getByLabelText('Use a saved reply'), { target: { value: 'template' } });
  expect((within(screen.getByRole('group', { name: 'Reply to player' })).getByLabelText('Message') as HTMLTextAreaElement).value).toBe('Open Settings and retry sync.');
  fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
  await waitFor(() => expect(mocks.owner).toHaveBeenCalledWith('case_reply', { id: 'sync-one', body: 'Open Settings and retry sync.' }));

  fireEvent.click(screen.getByRole('button', { name: 'Calendar' }));
  expect(screen.getByRole('heading', { name: 'Community calendar' })).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Proposed multiplier (optional)'), { target: { value: '3' } });
  expect(screen.getByText('3× Luck')).toBeTruthy();
  const remaining = [
    ['Poll follow-ups', 'Poll follow-ups'], ['Player history', 'Player history'],
    ['Moderation', 'Reported messages and clans'], ['Results', 'Giveaway results'], ['Spotlights', 'Spotlight nominations'],
  ];
  for (const [tab, heading] of remaining) {
    fireEvent.click(screen.getByRole('button', { name: tab }));
    expect(screen.getByRole('heading', { name: heading })).toBeTruthy();
  }
});

it('links a shipped poll to the matching release and scopes the release view', () => {
  const view = render(<CommunityPanel userId={null} error="" onRetry={() => {}} onClose={() => {}} feed={{
    roadmap: [{ poll_id: 'p', question: 'What next?', choice: 'A better menu', status: 'Shipped', note: '', release: '50.1', updated_at: '2026-12-10' }],
    spotlights: [],
  }} />);
  expect(screen.getByRole('link', { name: 'Update 50.1 notes' }).getAttribute('href')).toBe('#/updates/50.1');
  view.rerender(<UpdatesHub onExit={() => {}} release="50.1" />);
  expect(screen.getByRole('heading', { name: /Update 50.1/ })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'View all updates' }).getAttribute('href')).toBe('#/updates');
});

it('sends a clan report with the clicked clan ID and player reason', async () => {
  render(<ReportCommunityButton kind="clan" object="clan-id" label="Report Fast Break" />);
  fireEvent.click(screen.getByRole('button', { name: 'Report Fast Break' }));
  fireEvent.change(screen.getByLabelText('What should we review?'), { target: { value: 'Please review the description.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send report' }));
  expect(await screen.findByRole('status')).toBeTruthy();
  expect(mocks.player).toHaveBeenCalledWith('report', { kind: 'clan', object: 'clan-id', reason: 'Please review the description.' });
});
