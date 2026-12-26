// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { awardHash, awardViewOf, type AwardView } from '../navigation/awardRoute';
import { analyticsPath } from '../navigation/routes';
import { historySample, liveSample, sample } from './fixtures/awardSample';

const mocks = vi.hoisted(() => ({ account: { status: 'signedIn', userId: 'u1' as string | null, profile: { username: 'Demo_Rook' } as { username: string } | null }, races: null as unknown, status: 200, history: [] as unknown[], calls: [] as string[] }));
vi.mock('../cloud/account', async original => ({ ...await original<object>(), cloudEnabled: true, useAccount: () => mocks.account, getAccount: () => mocks.account, supa: async () => { throw new Error('the database was asked directly'); } }));

let Page: typeof import('../components/cloud/GmAwardsPage').GmAwardsPage;
let Board: typeof import('../components/cloud/GmAwards').GmAwardsBoard;
function App({ start }: { start: string }) {
  const [view, setView] = useState<AwardView>(() => awardViewOf(start)!);
  return <><output data-testid="hash">{awardHash(view)}</output><Page view={view} onView={setView} onExit={() => {}} /></>;
}
const open = async (start = '#/awards') => { render(<App start={start} />); await act(async () => { await vi.advanceTimersByTimeAsync(5); }); };
const hash = () => screen.getByTestId('hash').textContent;
const text = () => document.body.textContent!.replace(/\s+/g, ' ');

beforeEach(async () => {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 26, 16, 21) });
  localStorage.clear();
  mocks.account = { status: 'signedIn', userId: 'u1', profile: { username: 'Demo_Rook' } };
  Object.assign(mocks, { races: liveSample(), status: 200, history: [], calls: [] });
  vi.stubGlobal('fetch', vi.fn(async (url: string) => { mocks.calls.push(url); return url.includes('history') ? Response.json(mocks.history) : new Response(JSON.stringify(mocks.races), { status: mocks.status }); }));
  vi.resetModules(); // each test starts without the minute-long copies
  ({ GmAwardsPage: Page } = await import('../components/cloud/GmAwardsPage'));
  ({ GmAwardsBoard: Board } = await import('../components/cloud/GmAwards'));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('award addresses', () => {
  it('round-trips every view and never sends a name to analytics', () => {
    for (const h of ['#/awards', '#/awards/month', '#/awards/year', '#/awards/teams', '#/awards/legacy', '#/awards/history', '#/awards/history/2026', '#/awards/gm/Demo_Rook']) expect(awardHash(awardViewOf(h)!)).toBe(h);
    expect(awardViewOf('#/awards/nonsense')).toEqual({ page: 'races', race: 'week' });
    expect(awardViewOf('#/awards/history/20')).toEqual({ page: 'history', year: null });
    expect(awardViewOf('#/awards/gm/%E0%A4%A')).toEqual({ page: 'history', year: null });
    expect(awardViewOf('#/awardsx')).toBeNull();
    expect(['#/awards/teams', '#/awards/gm/Demo_Rook'].map(analyticsPath)).toEqual(['/award-races', '/award-history']);
  });
});

describe('Award Races', () => {
  it('shows the week: clock, podium, your place, what passes the GM ahead, and everyone’s score', async () => {
    await open();
    expect(screen.getByRole('heading', { name: 'Award Races' })).toBeTruthy();
    expect(screen.getByRole('timer').textContent).toBe('01days07hrs39min00sec'); // Monday 00:00 UTC
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByRole('timer').textContent).toBe('01days07hrs38min59sec');
    const you = screen.getByRole('complementary', { name: 'Your race' });
    expect(you.textContent).toContain('#2');
    expect(you.textContent).toContain('of 10 in the race');
    expect(you.textContent).toMatch(/To pass @Demo_Maya, who is 10\.2 ahead/);
    expect(you.textContent).toMatch(/\+[\d,]+ XP/);
    expect(you.textContent).toContain("You lead 2 of this week's boards");
    const standings = screen.getByRole('heading', { name: /Standings/ }).closest('section')!;
    expect(standings.querySelectorAll('ol > li')).toHaveLength(10);
    expect(within(standings).getAllByText('Weekly board wins').length).toBeGreaterThan(0);
    expect(standings.textContent).toContain('−10.2');
    expect(screen.getAllByTitle('Up 1 since the last daily snapshot').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.aw-plot polyline')).toHaveLength(5);
    expect(mocks.calls.sort()).toEqual(['/api/awards', '/api/awards?view=history']);
  });

  it('reads out a day of the chart from the keyboard', async () => {
    await open();
    fireEvent.keyDown(document.querySelector('.aw-plot svg')!, { key: 'Home' });
    expect(document.querySelector('.aw-tip')!.textContent).toMatch(/^Dec 22, daily snapshot73\.0 @Demo_Rook/);
    fireEvent.keyDown(document.querySelector('.aw-plot svg')!, { key: 'End' });
    expect(document.querySelector('.aw-tip')!.textContent).toMatch(/^Now68\.9 @Demo_Maya/);
  });

  it('projects the All-GM Teams with the open spots', async () => {
    await open('#/awards/teams');
    expect(screen.getAllByText('Open spot')).toHaveLength(2);
    expect(text()).toContain('2 spots are open.');
    expect(text()).toContain('3 of 5 filled');
    expect(text()).toContain('You make the First Team');
    mocks.account = { status: 'signedIn', userId: 'u7', profile: { username: 'Demo_Sol' } };
    cleanup(); await open('#/awards/teams');
    expect(text()).toMatch(/You make the Second Team.*from the First Team.*To pass @Demo_Nene/);
  });

  it('says who is just outside once all fifteen spots are taken', async () => {
    mocks.races = sample(17);
    await open('#/awards/teams');
    expect(screen.queryByText('Open spot')).toBeNull();
    expect(text()).toMatch(/Just outside16@Demo_16/);
  });

  it('switches race from the tabs and keeps the address in step', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Year' }));
    expect(hash()).toBe('#/awards/year');
    expect(text()).toContain('2026 · counting since Dec 18');
    fireEvent.click(screen.getByRole('button', { name: 'Legacy Maker' }));
    expect(text()).toMatch(/1Jordan Hayes@Demo_Rook395leads/);
    expect(text()).toContain('55 careers by 14 GMs this month.');
    fireEvent.click(screen.getByRole('button', { name: 'Award History' }));
    expect(hash()).toBe('#/awards/history');
  });

  it('asks a guest to sign in, tells a newcomer how to join, and leaves the owner out', async () => {
    mocks.account = { status: 'signedOut', userId: null, profile: null };
    await open();
    expect(text()).toContain("Sign in to join the week's race.");
    mocks.account = { status: 'signedIn', userId: 'u77', profile: { username: 'New_GM' } };
    cleanup(); await open();
    expect(text()).toContain("You aren't in the week's race yet.");
    expect(screen.getAllByText('Done')).toHaveLength(2); // the account and the name
    localStorage.setItem('courtvision-owner', '1');
    cleanup(); await open();
    expect(text()).toContain('your account sits the GM awards out');
    expect(screen.queryByText('Done')).toBeNull();
  });

  it('keeps working on the first day, before the database update, and offline', async () => {
    mocks.races = sample(0);
    await open();
    expect(text()).toContain('A new race has just started.');
    cleanup(); await open('#/awards/teams');
    expect(screen.getAllByText('Open spot')).toHaveLength(15);
  });
  it('says the races open soon while the database update is missing', async () => {
    Object.assign(mocks, { status: 503, races: { error: 'x', setup: true } });
    await open();
    expect(screen.getByRole('heading', { name: 'The races open soon' })).toBeTruthy();
  });
  it('offers another try when the server does not answer, and refreshes on its own', async () => {
    Object.assign(mocks, { status: 502, races: { error: 'x' } });
    await open();
    Object.assign(mocks, { status: 200, races: liveSample() });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Try again' })); await vi.advanceTimersByTimeAsync(5); });
    expect(text()).toContain('of 10 in the race');
    const before = mocks.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(4 * 60_000); });
    expect(mocks.calls.length).toBe(before);
    await act(async () => { await vi.advanceTimersByTimeAsync(80_000); });
    expect(mocks.calls.length).toBe(before + 1);
  });
});

describe('Award History', () => {
  it('counts down to the first award while there are none', async () => {
    await open('#/awards/history');
    expect(text()).toContain('No GM award has been given yet.');
    expect(document.querySelectorAll('.aw-next li')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: "See who's leading" }));
    expect(hash()).toBe('#/awards');
  });

  it('keeps every year with its teams, months, weeks and final scores', async () => {
    mocks.history = historySample();
    await open('#/awards/history');
    const y2026 = screen.getByRole('region', { name: 'Awards of 2026' });
    expect(within(y2026).getAllByRole('region').map(r => r.getAttribute('aria-label'))).toEqual(['All-GM First Team', 'All-GM Second Team', 'All-GM Third Team']);
    expect(y2026.textContent).toContain('Beat @Demo_Maya by 10.2');
    expect(y2026.textContent).toMatch(/December.*GM of the Month@Demo_Rook79\.1.*Legacy Maker@Demo_Rook395 with Jordan Hayes/);
    expect(y2026.textContent).toMatch(/Week 53, 2026@Demo_Rook91\.2/);
    const records = screen.getByRole('heading', { name: 'Record book' }).closest('section')!.textContent!;
    expect(records).toContain('Highest winning score95.6@Demo_Maya');
    expect(records).toContain('Closest race0.4 points');
    expect(records).toContain('Longest GM of the Week streak3 in a row@Demo_Rook');
    expect(screen.getByRole('heading', { name: 'Most decorated GMs' }).closest('section')!.querySelector('li')!.textContent).toMatch(/^1@Demo_Rook/);
  });

  it('filters by year and by award', async () => {
    mocks.history = historySample();
    await open('#/awards/history');
    fireEvent.change(screen.getByLabelText('Year'), { target: { value: '2026' } });
    expect(hash()).toBe('#/awards/history/2026');
    expect(screen.queryByRole('region', { name: 'Awards of 2027' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Award'), { target: { value: 'legacy' } });
    expect(screen.getByRole('heading', { name: 'Legacy Maker in 2026' })).toBeTruthy();
    expect(document.querySelectorAll('.aw-lines li')).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('Year'), { target: { value: '' } });
    expect(document.querySelectorAll('.aw-lines li')).toHaveLength(3);
    fireEvent.change(screen.getByLabelText('Award'), { target: { value: 'all-gm-3' } });
    expect(document.querySelectorAll('.aw-lines li')).toHaveLength(3);
  });

  it("opens one GM's own history", async () => {
    mocks.history = historySample();
    await open('#/awards/history');
    fireEvent.click(screen.getAllByRole('button', { name: '@Demo_Maya' })[0]);
    expect(hash()).toBe('#/awards/gm/Demo_Maya');
    expect(text()).toMatch(/Most decorated#2.*Best winning score95\.6/);
    expect(text()).toContain('GM of the Month ×2');
    fireEvent.click(screen.getByRole('button', { name: 'All winners' }));
    expect(hash()).toBe('#/awards/history');
    cleanup(); await open('#/awards/gm/Nobody');
    expect(text()).toContain('No GM awards yet.');
  });
});

describe('on your profile', () => {
  it('gives your place this week and the way to both pages', async () => {
    mocks.history = historySample();
    render(<Board />);
    await act(async () => { await vi.advanceTimersByTimeAsync(5); });
    expect(text()).toContain("You're #2 of 10 in this week's race, with a score of 58.7. @Demo_Maya leads by 10.2.");
    expect(screen.getAllByRole('link').map(l => l.getAttribute('href'))).toEqual(['#/awards', '#/awards/history', '#/awards/gm/Demo_Rook']);
  });
});
