// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { derive, sanitizeBlob } from '../../server/derive';
import type { CareerMeta, CareerYear } from '../career/career';
import { categoryValues } from '../career/categories';
import { primeOverall } from '../career/create';
import { careerDreams, dreamProgress, dreamsOpen, toggleDream } from '../career/dreams';
import { lastGenerationTargets } from '../career/generations';
import { careerRankReason, countsForCareerRewards } from '../career/modes';
import { squadStarLine, squadStars, starPrime } from '../career/squadStar';
import type { UniverseLineage } from '../career/universe';
import { donor } from '../career/wheel';
import { CareerDreams } from '../components/career/CareerDreams';
import { GenerationChase } from '../components/career/GenerationChase';
import { nextSharedRun, untilTomorrow } from '../components/perfect/NextStep';
import { PerfectChallenge } from '../components/perfect/PerfectChallenge';
import { newPerfectRun, pickCoach, playToEnd, quickSpinCard, pickPlayer, summary, tradePending, type PerfectRun } from '../perfect/run';
import { careerCacheOf } from '../profile/profile';
import { loadPerfectRecords, savePerfectRun, type PerfectRecords } from '../perfect/storage';
import type { SeasonStatTotals } from '../simulation/types';
import { loadHistoryForTests } from './helpers/nbaHistoryFixture';

vi.mock(import('../history/nbaHistoryData'), async importOriginal => ({ ...await importOriginal(), loadNbaHistory: () => loadHistoryForTests() }));
afterEach(() => { cleanup(); localStorage.clear(); vi.useRealTimers(); });
const text = () => document.body.textContent!.replace(/\s+/g, ' ');

const year = (season: string, awards: string[], points = 1500, teamId: string | null = 'BOS'): CareerYear => ({
  season, age: 22, teamId, teamName: teamId ?? 'Free agent', overall: 70, training: [],
  stats: { gamesPlayed: 70, points, oreb: 50, dreb: 300, ast: 300, stl: 70, blk: 30 } as SeasonStatTotals,
  awards: awards.map(key => ({ key, label: key })),
});
const active = (years: CareerYear[], extra: Partial<CareerMeta> = {}) =>
  ({ id: 'c3', playerId: 'Kid Cole', years, bigMoments: [], status: 'active', ...extra }) as unknown as CareerMeta;
const lineage: UniverseLineage = {
  careerId: 'c2', playerId: 'Jay Cole', draft: { pick: 3, teamId: 'BOS', teamName: 'Boston', season: '2030-31' },
  seasons: [{ season: '2031', teamId: 'BOS', teamName: 'Boston', awards: [{ key: 'champion', label: 'Champion' }, { key: 'allStar', label: 'All-Star' }] },
    { season: '2032', teamId: 'BOS', teamName: 'Boston', awards: [{ key: 'mvp', label: 'MVP' }, { key: 'allStar', label: 'All-Star' }] }],
  retired: { season: '2040', hallOfFame: 'yes', legacy: 52.4 },
};

/** A whole quick 82-0 run, played by always taking the card on offer. */
async function finishedRun(seed = 7): Promise<{ h: Awaited<ReturnType<typeof loadHistoryForTests>>; run: PerfectRun }> {
  const h = await loadHistoryForTests();
  let run = newPerfectRun(h, 'quick', seed);
  while (run.stage === 'draft') run = pickPlayer(h, run, quickSpinCard(h, run).id);
  if (run.stage === 'coach') run = pickCoach(h, run, run.coachOffer![0]);
  run = playToEnd(h, run, 'season');
  if (tradePending(run)) run = playToEnd(h, { ...run, trade: { ...run.trade!, done: true } }, 'season');
  if (run.stage !== 'done') run = playToEnd(h, run, 'playoffs');
  expect(run.stage).toBe('done');
  return { h, run };
}

describe('a career for an 82-0 player', () => {
  it('lists the ten with the MVP first, and builds the prime from the exact season', { tags: 'long' }, async () => {
    const { h, run } = await finishedRun();
    const stars = squadStars(h, run);
    expect(stars).toHaveLength(10);
    expect(stars.slice(1).map(c => c.ovr)).toEqual([...stars.slice(1).map(c => c.ovr)].sort((a, b) => b - a));
    const prime = starPrime(h, stars[0].id)!;
    expect(prime.threePoint).toEqual(categoryValues(donor(h, stars[0].id), 'threePoint'));
    expect(primeOverall(prime, 'balanced', 'SG')).toBeGreaterThan(40);
    expect(starPrime(h, 'nobody@1999')).toBeNull();
    expect(squadStars(h, { squad: ['made-up', stars[0].id], lines: {} })).toHaveLength(1);
    expect(squadStarLine(h, { cardId: stars[0].id, record: '78–4', champion: true })).toBe(`From your 78–4 82–0 team, the champions: ${stars[0].end} ${stars[0].name}`);
    expect(squadStarLine(h, undefined)).toBeNull();
  });

  it('is offered at the end of a run, for whichever player you pick', { tags: 'long' }, async () => {
    const { h, run } = await finishedRun();
    savePerfectRun(run);
    const onCareer = vi.fn();
    render(<PerfectChallenge onExit={() => {}} onCareer={onCareer} />);
    expect(await screen.findByText('What’s next', {}, { timeout: 20_000 })).toBeTruthy();
    const stars = squadStars(h, run), s = summary(run);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${stars[3].name} ${stars[3].end}`) }));
    expect(text()).toContain(`Give ${stars[3].name} his own career`);
    fireEvent.click(screen.getByText('Start his career'));
    expect(onCareer).toHaveBeenCalledWith(expect.objectContaining({ cardId: stars[3].id, record: `${s.w}–${s.l}` }));
    fireEvent.click(screen.getByText('Play the Daily'));
    expect(JSON.parse(localStorage.getItem('cv-perfect-run')!)).toMatchObject({ daily: new Date().toISOString().slice(0, 10), stage: 'draft' });
  });

  it('points to the Daily, then the weekly, then tomorrow', () => {
    const now = new Date('2026-12-30T21:40:00Z');
    const none = loadPerfectRecords();
    expect(nextSharedRun(none, now)).toBe('daily');
    const best = { w: 60, l: 22, score: 1, pw: 0, pl: 0, champion: false, mode: 'quick' as const, tries: 1 };
    const daily = { ...none, daily: { '2026-12-30': best }, harderDaily: { '2026-12-30': best } } as PerfectRecords;
    expect(nextSharedRun(daily, now)).toBe('weekly');
    expect(nextSharedRun({ ...daily, weekCat: { '2026-W53': best }, harderWeekCat: { '2026-W53': best } } as unknown as PerfectRecords, now)).toBeNull();
    expect(untilTomorrow(now)).toBe('2 hours');
    expect(untilTomorrow(new Date('2026-12-30T23:30:00Z'))).toBe('30 minutes');
  });

  it('earns XP and rewards but stays off the Legacy leaderboard, on the server too', () => {
    expect(careerRankReason({ mode: 'squad' })).toContain('stay off the Legacy leaderboard');
    expect(countsForCareerRewards({ mode: 'squad' })).toBe(true);
    const retired = { version: 1, id: 'career-1', status: 'retired', playerId: 'Star', identity: { name: 'Star', pos: 'SG', jersey: 1 }, createdAt: 1, updatedAt: 2, prime: {}, progress: {}, training: [], notes: [],
      years: [year('2027', ['mvp', 'champion'], 2500)], retired: { age: 35, season: '2040', legacy: 80, rank: 40, hallOfFame: 'yes' } };
    const result = (mode: string) => derive(sanitizeBlob({ version: 1, updatedAt: 1, storage: {}, careers: [{ ...retired, mode }] } as never)!, new Date('2026-12-28T12:00:00Z'));
    expect(JSON.stringify(result('wheel'))).toContain('Star');
    expect(result('squad').players).toEqual([]);
    // Your own XP counts it in full; the public profile treats it like a Your Player career.
    expect(careerCacheOf([{ ...retired, mode: 'squad' }])).toEqual(careerCacheOf([{ ...retired, mode: 'wheel' }]));
    expect(result('squad').profile).toEqual(result('yourplayer').profile);
  });
});

describe('career dreams', () => {
  it('keeps three known dreams and toggles them', () => {
    expect(careerDreams(['mvp:1', 'nope', 'mvp:1', 'titles:3', 'pts:20000', 'hof']).map(d => d.id)).toEqual(['mvp:1', 'titles:3', 'pts:20000']);
    expect(toggleDream(['mvp:1'], 'titles:1')).toEqual(['mvp:1', 'titles:1']);
    expect(toggleDream(['mvp:1', 'titles:1'], 'mvp:1')).toEqual(['titles:1']);
    expect(toggleDream(['mvp:1', 'titles:1', 'hof'], 'jersey')).toEqual(['mvp:1', 'titles:1', 'hof']);
  });
  it('tracks progress and the one-team dream', () => {
    const meta = active(Array.from({ length: 10 }, (_, i) => year(String(2041 + i), i === 4 ? ['champion'] : [], 2100)), { dreams: ['titles:1', 'pts:25000', 'oneTeam'] });
    const p = Object.fromEntries(dreamProgress(meta).map(d => [d.id, d]));
    expect(p['titles:1'].hit).toBe(true);
    expect(p['pts:25000']).toMatchObject({ have: 21000, hit: false, text: '21,000 of 25,000 points' });
    expect(p.oneTeam.hit).toBe(true);
    expect(dreamProgress(active([year('2041', []), year('2042', [], 1500, 'LAL')], { dreams: ['oneTeam'] }))[0].have).toBe(0);
  });
  it('are picked before the rookie season, then only followed', () => {
    const onDreams = vi.fn();
    const { rerender } = render(<CareerDreams meta={active([])} onDreams={onDreams} />);
    fireEvent.click(screen.getByText('Win MVP'));
    expect(onDreams).toHaveBeenCalledWith(['mvp:1']);
    rerender(<CareerDreams meta={active([], { dreams: ['mvp:1', 'titles:1', 'hof'] })} onDreams={onDreams} />);
    expect((screen.getByText('Win 3 MVPs') as HTMLButtonElement).disabled).toBe(true);
    const played = active([year('2041', ['mvp'])], { dreams: ['mvp:1', 'titles:1'] });
    expect(dreamsOpen(played)).toBe(false);
    rerender(<CareerDreams meta={played} onDreams={onDreams} />);
    expect(screen.queryByText('Win 3 MVPs')).toBeNull();
    rerender(<CareerDreams meta={played} />);
    expect(text()).toContain('1 of 2 done');
    rerender(<CareerDreams meta={{ ...played, status: 'retired' }} />);
    expect(text()).toContain('1 of 2 reached');
  });
  it('show nothing for an older career that never had any', () => {
    const { container } = render(<CareerDreams meta={active([year('2041', [])])} onDreams={() => {}} />);
    expect(container.textContent).toBe('');
  });
});

describe('beat the last generation', () => {
  it('chases the generation just before and marks what is passed', () => {
    const meta = active([year('2041', ['champion', 'allStar']), year('2042', ['champion', 'allStar']), year('2043', ['allStar'])]);
    const chase = lastGenerationTargets(lineage, meta)!;
    const by = Object.fromEntries(chase.targets.map(t => [t.id, t]));
    expect(by.titles).toMatchObject({ theirs: 1, yours: 2, passed: true });
    expect(by.mvps).toMatchObject({ theirs: 1, yours: 0, passed: false });
    expect(by.allStars).toMatchObject({ theirs: 2, yours: 3, passed: true });
    expect(by.legacy.theirs).toBe(52.4);
    render(<GenerationChase lineage={lineage} meta={meta} />);
    expect(text()).toContain('3 of 5 passed');
    expect(text()).toContain('Chasing Jay Cole');
    expect(text()).toContain('2 / 1 · passed');
  });
  it('has nothing to chase in the first generation', () => {
    expect(lastGenerationTargets(undefined, active([]))).toBeNull();
  });
});
