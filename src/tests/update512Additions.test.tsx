// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import type { CareerMeta, CareerYear } from '../career/career';
import { careerSummary } from '../career/finished';
import { generationBests, generationRows } from '../career/generations';
import type { UniverseLineage } from '../career/universe';
import { compareGms, compareSummary } from '../cloud/gmCompare';
import type { GmAward } from '../cloud/gmAwards';
import { gmHistory } from '../cloud/awardHistory';
import { UniverseArchive } from '../components/career/UniverseArchive';
import { DraftPage } from '../components/DraftPage';
import { GmCompare } from '../components/cloud/GmCompare';
import { simEntireDraft } from '../simulation/aiGM';
import { draftGrades, draftLetter, pickValue } from '../simulation/draftGrades';
import { DEFAULT_CAP_SETTINGS, DEFAULT_GM_FLAGS, DEFAULT_TRADE_SETTINGS, generateDraftClass, type GMLeagueExtras } from '../simulation/gm';
import type { League } from '../simulation/league';
import { buildDemoTeam } from '../simulation/presets/samplePlayers';
import { DEFAULT_GAME_SETTINGS, type SeasonStatTotals } from '../simulation/types';

const mocks = vi.hoisted(() => ({ account: {} as Record<string, unknown>, awards: [] as unknown }));
vi.mock('../cloud/account', async original => ({ ...await original<object>(), useAccount: () => mocks.account }));
vi.mock('../components/cloud/GmAwards', async original => ({ ...await original<object>(), useGmAwards: () => mocks.awards }));
afterEach(cleanup);
const text = () => document.body.textContent!.replace(/\s+/g, ' ');

const year = (season: string, awards: string[]): CareerYear => ({
  season, age: 22, teamId: 'BOS', teamName: 'Boston', overall: 70, training: [],
  stats: { gamesPlayed: 70, points: 1500, oreb: 50, dreb: 300, ast: 300, stl: 70, blk: 30 } as SeasonStatTotals,
  awards: awards.map(key => ({ key, label: key })),
}) as unknown as CareerYear;
const career = (years: CareerYear[], extra: Partial<CareerMeta> = {}) =>
  ({ id: 'c3', playerId: 'Kid Cole', years, bigMoments: [], status: 'active', ...extra }) as unknown as CareerMeta;

const lineage: UniverseLineage = {
  careerId: 'c2', playerId: 'Jay Cole', draft: { pick: 3, teamId: 'BOS', teamName: 'Boston', season: '2030-31' },
  seasons: [{ season: '2031', teamId: 'BOS', teamName: 'Boston', awards: [{ key: 'champion', label: 'Champion' }, { key: 'allStar', label: 'All-Star' }] },
    { season: '2032', teamId: 'BOS', teamName: 'Boston', awards: [{ key: 'mvp', label: 'MVP' }, { key: 'allStar', label: 'All-Star' }] }],
  retired: { season: '2040', hallOfFame: 'yes', legacy: 52.4 }, job: { teamId: 'BOS', role: 'gm' },
  past: [{ careerId: 'c1', playerId: 'Old Cole', draft: { pick: null, teamId: null, teamName: '', season: '2020-21' }, seasons: [], retired: { season: '2030', hallOfFame: 'no', legacy: 12 }, stashed: true }],
};
const universe = { teams: [{ teamId: 'BOS', name: 'Boston', seasons: [] }], schedule: [], universe: lineage } as unknown as League;

describe('Generations table', () => {
  it('lists every generation in order, with the career being played last', () => {
    const rows = generationRows(lineage, career([year('2041', ['allStar'])]));
    expect(rows.map(r => r.name)).toEqual(['Old Cole', 'Jay Cole', 'Kid Cole']);
    expect(rows[1]).toMatchObject({ number: 2, draft: '#3 · Boston', seasons: 2, titles: 1, mvps: 1, allStars: 2, legacy: 52.4, hallOfFame: 'yes', job: { role: 'gm' }, current: false });
    expect(rows[0].draft).toBe('Undrafted');
    expect(rows[2]).toMatchObject({ seasons: 1, allStars: 1, current: true });
    expect(rows[2].legacy).toBeGreaterThan(0);
    expect(generationBests(rows)).toMatchObject({ seasons: 'c2', titles: 'c2', mvps: 'c2', allStars: 'c2', legacy: 'c2' });
  });

  it('marks no best where generations tie or nobody has one', () => {
    const rows = generationRows(lineage, career([year('2041', ['champion']), year('2042', [])]));
    const bests = generationBests(rows);
    expect(bests.titles).toBeUndefined();
    expect(bests.seasons).toBeUndefined();
    expect(generationBests(generationRows({ ...lineage, seasons: [] }))).not.toHaveProperty('mvps');
  });

  it('counts the same from the short copy of a career that a second device gets', () => {
    const full = career([year('2041', ['champion', 'allStar']), year('2042', ['mvp'])], { status: 'retired', retired: { age: 38, season: '2042', legacy: 31.5, rank: null, hallOfFame: 'no', jerseys: [] } as unknown as CareerMeta['retired'] });
    const short = careerSummary(full);
    expect((short as CareerMeta).summary).toBeTruthy();
    const numbers = (c: CareerMeta) => { const { draft: _draft, ...row } = generationRows(lineage, c).at(-1)!; return row; };
    expect(numbers(short)).toEqual(numbers(full));
    expect(numbers(short)).toMatchObject({ seasons: 2, titles: 1, mvps: 1, allStars: 1, legacy: 31.5, current: false });
  });

  it('shows on the Universe page, and in a Franchise once two generations are done', () => {
    render(<UniverseArchive league={universe} active={career([year('2041', [])])} />);
    const rows = within(screen.getByRole('region', { name: 'Generations side by side' })).getAllByRole('row');
    expect(rows).toHaveLength(4);
    expect(rows[2].textContent).toBe('2Jay Cole#3 · Boston211252.4InductedGM · Boston');
    expect(rows[3].textContent).toContain('Kid Cole (playing now)');
    expect(rows[3].textContent).toContain('so far');
    cleanup();
    render(<UniverseArchive league={universe} />);
    expect(within(screen.getByRole('table', { name: 'Generations side by side' })).getAllByRole('row')).toHaveLength(3);
    cleanup();
    render(<UniverseArchive league={{ ...universe, universe: { ...lineage, past: undefined } }} />);
    expect(screen.queryByRole('region', { name: 'Generations side by side' })).toBeNull();
  });
});

describe('Draft grades', () => {
  it('grades value against the board, steals and reaches', () => {
    expect([draftLetter(0.4, 0), draftLetter(0, 0.5), draftLetter(-0.9, 1)]).toEqual(['A+', 'B', 'F']);
    // The best of a bad draft is no A, and the last of a good one no F.
    expect([draftLetter(-0.3, 0), draftLetter(0.1, 1), draftLetter(-0.05, 1)]).toEqual(['B', 'B', 'B-']);
    expect(pickValue({ pickNumber: 0, teamId: 'A', playerId: 'x' })).toBe(0);
    const grades = draftGrades([
      { pickNumber: 0, teamId: 'A', playerId: 'p0', boardRank: 0 },
      { pickNumber: 1, teamId: 'B', playerId: 'p9', boardRank: 9 },
      { pickNumber: 2, teamId: 'C', playerId: 'p1', boardRank: 1 },
      { pickNumber: 20, teamId: 'B', playerId: 'p30', boardRank: 30 },
    ]);
    expect(grades.teams[0].teamId).toBe('C');
    expect(grades.teams.at(-1)?.teamId).toBe('B');
    expect(grades.reach).toMatchObject({ playerId: 'p9', gap: 8 });
    expect(grades.steal).toBeUndefined();
  });

  const teams = Array.from({ length: 30 }, (_, i) => `T${i}`);
  const league = { teams: teams.map(id => ({ teamId: id, name: `Team ${id}`, seasons: buildDemoTeam(id, id).seasons })), schedule: [], settings: { ...DEFAULT_GAME_SETTINGS } } as unknown as League;
  const extras = { contracts: {}, freeAgents: [], draftClass: generateDraftClass(70, 1, '2026-27'), capSettings: { ...DEFAULT_CAP_SETTINGS }, tradeSettings: { ...DEFAULT_TRADE_SETTINGS },
    ...DEFAULT_GM_FLAGS, draftDayOpen: true, draftOrder: [...teams, ...teams], draftPickIndex: 0, draftPicksMade: [] } as unknown as GMLeagueExtras;
  const page = (l: League, e: GMLeagueExtras) => render(<DraftPage league={l} extras={e} controlledTeamId="T3" onChange={() => {}} onSelectPlayer={() => {}} />);

  it('stays off the page during the draft and grades every team after a real one', () => {
    page(league, extras);
    expect(screen.queryByRole('region', { name: 'Draft night grades' })).toBeNull();
    cleanup();
    const done = simEntireDraft(league, extras, null);
    expect(done.extras.draftDayOpen).toBe(false);
    expect(done.extras.draftPicksMade).toHaveLength(60);
    page(done.league, done.extras);
    const panel = within(screen.getByRole('region', { name: 'Draft night grades' }));
    expect(panel.getByText(/Your class · 2 picks · top prospect: /)).toBeTruthy();
    expect(panel.getByText('Best haul:')).toBeTruthy();
    expect(panel.getAllByRole('listitem')).toHaveLength(30);
    // Computer teams stray far from the board, so the letters are spread over the draft instead of piling up at both ends.
    const graded = draftGrades(done.extras.draftPicksMade!).teams, count = (l: string) => graded.filter(t => t.letter[0] === l).length;
    expect(count('F')).toBeLessThanOrEqual(1);
    expect(count('B')).toBeGreaterThan(count('A'));
    expect(count('A')).toBeGreaterThan(2);
    const order = graded.map(t => ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D', 'F'].indexOf(t.letter));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
});

describe('Compare with a GM', () => {
  const award = (over: Partial<GmAward>): GmAward => ({ kind: 'week', period: '2026-W52', place: 1, userId: 'u2', username: 'Demo_Rook', value: 8740, awardedAt: '2026-12-28T00:00:00Z', ...over }) as GmAward;
  const them = { id: 'u2', username: 'Demo_Rook', level: 20, xp: 9000, stats: { trophies: 100, huntWins: 2 } };

  it('marks who leads each row', () => {
    const rows = compareGms({ level: 30, xp: 5000, stats: { trophies: 100, ranked: { '2026-12': 900 } }, awards: 1 }, { ...them, awards: 0 }, '2026-12');
    const by = Object.fromEntries(rows.map(r => [r.id, r]));
    expect([by.level.lead, by.xp.lead, by.trophies.lead, by.huntWins.lead]).toEqual(['you', 'them', 'even', 'them']);
    expect(by.ranked.you).toContain('900');
    expect(compareSummary(rows)).toEqual({ you: 3, them: 2, even: 4 });
  });

  it('counts awards as the award pages do', () => {
    const awards = [award({}), award({ period: '2026-W53' }), award({ kind: 'year', period: '2026' }), award({ userId: 'u1', username: 'me' })];
    mocks.account = { status: 'signedIn', profile: { id: 'u1', username: 'me', level: 30, xp: 5000, stats: {} } };
    mocks.awards = awards;
    render(<GmCompare them={them} />);
    const row = screen.getByRole('row', { name: /GM awards won/ });
    expect(within(row).getAllByRole('cell').map(c => c.textContent)).toEqual(['1', String(gmHistory(awards, 'Demo_Rook')!.awards.length)]);
    expect(text()).toContain('Compare with @Demo_Rook');
  });

  it('stays off your own profile and for guests', () => {
    mocks.account = { status: 'signedIn', profile: { id: 'u2', username: 'Demo_Rook', level: 1, xp: 0, stats: {} } };
    const { container, rerender } = render(<GmCompare them={them} />);
    expect(container.innerHTML).toBe('');
    mocks.account = { status: 'signedOut', profile: null };
    rerender(<GmCompare them={them} />);
    expect(container.innerHTML).toBe('');
  });
});
