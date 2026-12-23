// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RankedMode } from '../components/RankedMode';
import { includeLocalRankedResults, loadRankedRun, localRankedResult, rankedHunt, recordRun, saveRankedRun, weeklyHunt } from '../hunt/storage';
import { currentSeason, rankedHuntSeason } from '../cloud/ranked';
import { weekKey } from '../retention/week';
import type { HuntRun } from '../hunt/run';
import type { ClutchRound, RankedPassState } from '../cloud/rankedChallenges';
import type { RankedEvent } from '../cloud/ranked';

const cloud = vi.hoisted(() => ({
  ledger: vi.fn<() => Promise<RankedEvent[]>>(),
  place: vi.fn(),
  syncNow: vi.fn().mockResolvedValue(undefined),
  syncSoon: vi.fn(),
  clutch: vi.fn(),
  pass: vi.fn(),
  recaps: vi.fn(),
}));
vi.mock('../cloud/rankedLedger', () => ({ loadRankedLedger: cloud.ledger, loadSeasonPlace: cloud.place, loadSeasonRecaps: cloud.recaps }));
vi.mock('../cloud/account', () => ({
  cloudEnabled: true,
  useAccount: () => ({ status: 'signedIn', userId: 'my-account', sync: { state: 'ok', at: null } }),
}));
vi.mock('../cloud/sync', () => ({ syncNow: cloud.syncNow, syncSoon: cloud.syncSoon }));
vi.mock('../cloud/rankedChallenges', () => ({ callClutch: cloud.clutch, rankedPass: cloud.pass }));
vi.mock('../components/cloud/Community', () => ({
  Ranked: ({ currentPlace }: { currentPlace?: number }) => <h2>Standings for #{currentPlace}</h2>,
}));
vi.mock('../components/hunt/LeagueHunt', () => ({
  LeagueHunt: () => <h2>Official run opened</h2>,
}));

const now = new Date();
const week = weekKey(now);
const accountId = 'my-account';
const run = {
  version: 3, ranked: true, weekly: week, seed: 51, stage: 'lost', seriesIndex: 2,
  series: Array.from({ length: 10 }), squad: [], results: [{ won: true }, { won: true }, { won: false }],
} as unknown as HuntRun;
const props = () => ({ inHunt: false, onBack: vi.fn(), onHunt: vi.fn(), onLeaveHunt: vi.fn(),
  onDaily: vi.fn(), onRebuild: vi.fn(), onCareer: vi.fn(), onUser: vi.fn() });
beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  cloud.ledger.mockResolvedValue([]);
  cloud.place.mockResolvedValue(null);
});
afterEach(cleanup);

it('opens the most recent completed month and shows live placement when switching to this season', async () => {
  const active = currentSeason();
  const previous = currentSeason(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)));
  cloud.recaps.mockResolvedValue([
    { season: active, place: 7, best_place: 5, players: 25, points: 25, points_by_mode: { cc: 25 }, finalized: false },
    { season: previous, place: 12, best_place: 3, players: 40, points: 500,
      points_by_mode: { rh: 240, cc: 240, dg: 20 }, finalized: true },
  ]);
  render(<RankedMode {...props()} />);
  expect(cloud.recaps).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Season Recap' }));
  const recap = screen.getByRole('region', { name: 'Season Recap' });
  expect(await within(recap).findByText('Final place')).toBeTruthy();
  expect(within(recap).getByText('#12')).toBeTruthy();
  expect(within(recap).getByText('#3')).toBeTruthy();
  expect(within(recap).getAllByText('Gold').some(element => element.tagName === 'DD')).toBe(true);
  expect(within(recap).getByText('Ranked Hunt · Clutch Calls')).toBeTruthy();
  fireEvent.change(within(recap).getByRole('combobox', { name: 'Season' }), { target: { value: active } });
  expect(within(recap).getByText('Latest place')).toBeTruthy();
  expect(within(recap).getByText('#7')).toBeTruthy();
  expect(within(recap).getByText('#5')).toBeTruthy();
});

describe('Ranked Hunt', () => {
  it('separates the seeded road and uses the month of Monday for cross-month weeks', () => {
    expect(rankedHunt(week)).toEqual(rankedHunt(week));
    expect(rankedHunt(week).seed).not.toBe(weeklyHunt(week).seed);
    expect(rankedHuntSeason('2027-W13')).toBe('2027-03');
    expect(rankedHuntSeason('2027-W54')).toBeNull();
  });

  it('isolates the checkpoint and result across accounts and never replaces a finished local score', () => {
    saveRankedRun(accountId, run);
    recordRun(run, accountId);
    recordRun({ ...run, stage: 'won' }, accountId);
    expect(loadRankedRun(accountId, week)?.seed).toBe(51);
    expect(loadRankedRun('other', week)).toBeNull();
    expect(localRankedResult(accountId, week)).toMatchObject({ won: false, wins: 2 });
    expect(localRankedResult('other', week)).toBeUndefined();

    recordRun({ ...run, seriesIndex: 0, results: [{ won: false }] } as HuntRun, 'other');
    expect(localRankedResult(accountId, week)).toMatchObject({ wins: 2 });
    const storage: Record<string, string> = {};
    includeLocalRankedResults(accountId, storage);
    expect(JSON.parse(storage['cv-hunt-records']).ranked[week]).toMatchObject({ accountId, wins: 2 });
  });

  it('plays a Clutch round from Ranked and shows the confirmed score', async () => {
    const question: ClutchRound = { id: 'round-one', step: 4, correct: 3, points: 0,
      question: { situation: 'Down one with a clear lane.', choices: ['Go to the rim', 'Hold', 'Force a three'] }, last: null };
    cloud.clutch.mockResolvedValueOnce(question).mockResolvedValueOnce({ id: question.id, step: 5, correct: 4, points: 5,
      question: null, last: { correct: true, answer: 'Go to the rim', explanation: 'Two points take the lead.' } });
    render(<RankedMode {...props()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Clutch Calls' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Go to the rim' }));
    expect(await screen.findByText('+5 Ranked points confirmed')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Play again' }) as HTMLButtonElement).disabled).toBe(false);
    expect(cloud.clutch).toHaveBeenLastCalledWith('answer', { round: 'round-one', step: 4, pick: 0 }, 'normal');
  });

  it('claims unlocked Ranked Pass rewards and leaves the next milestone locked', async () => {
    const pass: RankedPassState = { xp: 50, receipts: [], rewards: [
      { tier: 1, xp: 50, cosmetic: null, coins: 125, spins: 0, lucky: 0, gems: 0, claimed: false },
      { tier: 2, xp: 100, cosmetic: null, coins: 0, spins: 1, lucky: 0, gems: 0, claimed: false },
      { tier: 31, xp: 1600, cosmetic: 'ranked-pass-clock', coins: 0, spins: 0, lucky: 0, gems: 0, claimed: false },
    ] };
    cloud.pass.mockResolvedValueOnce(pass).mockResolvedValueOnce({ ...pass, rewards: [
      { ...pass.rewards[0], claimed: true }, ...pass.rewards.slice(1),
    ] });
    render(<RankedMode {...props()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ranked Pass' }));
    expect(await screen.findByText('125 coins')).toBeTruthy();
    expect(screen.getByText('50 Ranked Pass XP')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Claim available rewards' }));
    expect(await screen.findByText('Rewards collected in your vault.')).toBeTruthy();
    expect(screen.getByText('Locked')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Claim available rewards' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cosmetics · 31–45' }));
    expect(screen.getByText('Shot Clock')).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'Cosmetic tiers' })).getByText('Locked')).toBeTruthy();
  });

  it('checks the server before opening a scored attempt, even on the direct route', async () => {
    let resolve!: (events: RankedEvent[]) => void;
    cloud.ledger.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    render(<RankedMode {...props()} inHunt />);
    expect(screen.getByText('Checking this week’s attempt…')).toBeTruthy();
    expect(screen.queryByText('Official run opened')).toBeNull();
    await act(async () => { resolve([{ event: `rh:${week}`, season: rankedHuntSeason(week)!, points: 72 }]); });
    expect(screen.getByText('72 rank points confirmed')).toBeTruthy();
    expect(screen.queryByText('Official run opened')).toBeNull();
  });

  it('syncs a local result and displays the confirmed score and personal place', async () => {
    recordRun(run, accountId);
    cloud.ledger.mockResolvedValueOnce([]).mockResolvedValue([{
      event: `rh:${week}`, season: rankedHuntSeason(week)!, points: 36,
    }]);
    cloud.place.mockResolvedValue({ rank: 106, total: 350 });
    render(<RankedMode {...props()} />);
    expect(await screen.findByText('24 points saved on this device')).toBeTruthy();
    await screen.findByText('#106');
    fireEvent.click(screen.getByRole('button', { name: 'Sync result' }));
    expect(await screen.findByText('36 rank points confirmed')).toBeTruthy();
    expect(cloud.syncNow).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Standings' }));
    expect(await screen.findByRole('heading', { name: 'Standings for #106' })).toBeTruthy();
  });
});
