// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { answers, desk } from './fixtures/devPanelSample';

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), account: { status: 'signedIn', userId: 'owner' as string | null }, gift: vi.fn(async () => {}) }));
vi.mock('../cloud/account', async original => ({
  ...await original<object>(), useAccount: () => mocks.account, getAccount: () => mocks.account,
  supa: async () => ({ rpc: mocks.rpc, from: () => ({ select: () => ({ order: () => ({ order: async () => ({ data: [], error: null }), limit: async () => ({ data: [], error: null }) }) }) }) }),
}));
vi.mock('../cloud/social', async original => ({ ...await original<object>(), sendOwnerGift: mocks.gift }));
vi.mock('../cloud/eventsClient', async original => ({ ...await original<object>(), listEvents: async () => [] }));

const { default: DevDashboard } = await import('../components/DevDashboard');
const calls = (name: string) => mocks.rpc.mock.calls.filter(c => c[0] === name).length;
const go = async (page: string) => { await act(async () => { location.hash = page; window.dispatchEvent(new HashChangeEvent('hashchange')); }); };
let missing = new Set<string>();

beforeEach(() => {
  missing = new Set();
  location.hash = '';
  localStorage.clear();
  window.scrollTo = vi.fn() as never;
  mocks.account = { status: 'signedIn', userId: 'owner' };
  mocks.gift.mockClear();
  mocks.rpc.mockReset().mockImplementation(async (name: string, args?: { operation?: string }) => {
    if (missing.has(name)) return { data: null, error: { code: 'PGRST202', message: `Could not find the function public.${name}` } };
    if (name === 'cv_desk_owner') return { data: desk[args!.operation!] ?? [], error: null };
    return name in answers ? { data: answers[name], error: null } : { data: null, error: { code: 'PGRST202', message: 'no sample' } };
  });
});
afterEach(cleanup);

describe('Dev Panel', () => {
  it('shows nothing until the database has agreed that this is the owner', async () => {
    mocks.rpc.mockImplementation(async () => ({ data: null, error: { code: '42501', message: 'Not found' } }));
    render(<DevDashboard />);
    expect(await screen.findByRole('heading', { name: '404' })).toBeTruthy();
    expect(mocks.rpc.mock.calls.map(c => c[0])).toEqual(['cv_dev_dashboard']);
    cleanup();
    mocks.account = { status: 'signedOut', userId: null };
    render(<DevDashboard />);
    expect(screen.getByText('Not found.')).toBeTruthy();
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });

  it('closes again if a refresh says this account is no longer the owner', async () => {
    render(<DevDashboard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Refresh this page' }));
    await screen.findByRole('heading', { name: 'Overview' });
    mocks.rpc.mockImplementation(async () => ({ data: null, error: { code: '42501' } }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Refresh this page' })); });
    expect(await screen.findByRole('heading', { name: '404' })).toBeTruthy();
  });

  const pages: [string, string, string][] = [
    ['overview', 'Overview', 'Players each day'], ['audience', 'Audience', 'Busy hours'], ['playtime', 'Playtime', 'Time per player'], ['retention', 'Coming back', 'Week by week'], ['modes', 'Game modes', 'Runs started'],
    ['simulation', 'Simulation', 'How long a season takes'], ['economy', 'Gifts & social', 'Gifts each day'], ['records', 'Records', 'Top 100 by Court Score'], ['live', 'Live now', 'Live players'], ['directory', 'Player directory', 'Select a player'],
    ['gifts', 'Gifts', 'Gift audience'], ['boosts', 'Boosts & luck', 'Player and community boosts'], ['desk', 'Community Desk', 'Support inbox'], ['events', 'Events', 'Community events'], ['storage', 'Storage', 'What takes the space'],
    ['release', 'Release workspace', 'Release workspace'], ['audit', 'Change log', 'Your changes'],
  ];
  it('opens every page from its address, with its heading and first card', async () => {
    render(<DevDashboard />);
    await screen.findByRole('heading', { name: 'Overview' });
    for (const [id, title, card] of pages) {
      await go(id);
      expect(screen.getByRole('heading', { level: 1 }).textContent, id).toBe(title);
      expect((await screen.findAllByRole('heading', { name: card })).length, id).toBeGreaterThan(0);
      await waitFor(() => expect(screen.queryAllByText('Loading…'), id).toHaveLength(0));
      expect(document.body.textContent, id).not.toMatch(/NaN|undefined|Infinity|\[object/);
    }
  });

  it('reads each answer once while the owner moves around, and again on refresh', async () => {
    render(<DevDashboard />);
    await screen.findByRole('heading', { name: 'Overview' });
    expect(calls('cv_dev_console_details')).toBe(0); // the heavy one waits for a page that shows it
    for (const [id] of pages) await go(id);
    for (const [id] of pages) await go(id);
    for (const name of ['cv_dev_dashboard', 'cv_dev_engagement', 'cv_dev_console_details', 'cv_dev_insights', 'cv_dev_mode_snapshot', 'cv_dev_operation_report']) expect(calls(name), name).toBe(1);
    await go('storage');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Refresh this page' })); });
    expect(calls('cv_dev_insights')).toBe(2);
    expect(calls('cv_dev_mode_snapshot')).toBe(1); // not on this page
    await go('modes');
    await waitFor(() => expect(calls('cv_dev_mode_snapshot')).toBe(2));
  });

  it('works before the database file has been run, and says once where the rest will be', async () => {
    missing.add('cv_dev_insights');
    render(<DevDashboard />);
    await screen.findByRole('heading', { name: 'Overview' });
    fireEvent.click(await screen.findByRole('button', { name: 'How to turn them on' }));
    expect(await screen.findByRole('heading', { name: 'One database file turns on the rest' })).toBeTruthy();
    for (const [id, title] of pages) {
      await go(id);
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(title);
      expect(document.body.textContent, id).not.toMatch(/NaN|undefined|Infinity/);
    }
  });

  it('swaps a graph for its table, and reads a day with the keyboard', async () => {
    render(<DevDashboard />);
    const card = (await screen.findByRole('heading', { name: 'New accounts' })).closest('section')!;
    const plot = within(card).getByRole('img', { name: /New accounts/ });
    fireEvent.keyDown(plot, { key: 'End' });
    expect(within(card).getByRole('status').textContent).toMatch(/25 Dec 2026.*3 New accounts/);
    fireEvent.keyDown(plot, { key: 'Escape' });
    fireEvent.click(within(card).getByRole('button', { name: 'Show New accounts as a table' }));
    expect(within(card).getAllByRole('row')).toHaveLength(31);
  });

  it('goes to a tool from the Overview, and back with the browser', async () => {
    render(<DevDashboard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Start an event' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Events');
    expect(location.hash).toBe('#events');
    await go('');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Overview');
  });

  it('still sends a gift with the same checks', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    location.hash = 'gifts';
    render(<DevDashboard />);
    const row = (await screen.findAllByRole('cell', { name: 'Demo_Dunk' }))[0].closest('tr')!;
    fireEvent.click(within(row).getByRole('button', { name: 'Select' }));
    const send = () => fireEvent.click(screen.getByRole('button', { name: 'Review & send gift' }));
    send();
    expect(screen.getByText('Add at least one reward.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Coins'), { target: { value: '500' } });
    send();
    expect(mocks.gift).not.toHaveBeenCalled();
    await act(async () => send());
    expect(mocks.gift).toHaveBeenCalledWith(expect.objectContaining({ to: 'u2', coins: 500 }));
    confirm.mockRestore();
  });

  it('remembers a picked look and follows the device otherwise', async () => {
    render(<DevDashboard />);
    const button = await screen.findByRole('button', { name: /^Look: same as this device/ });
    expect(document.documentElement.dataset.devLook).toBe('light');
    fireEvent.click(button); fireEvent.click(screen.getByRole('button', { name: /^Look: light/ }));
    expect(document.documentElement.dataset.devLook).toBe('dark');
    expect(localStorage.getItem('cv-dev-look')).toBe('dark');
  });
});
