// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { CAREER_GOALS, careerGoalsDone, careerGoalsFor, loadCareerDaily, noteCareerSeason } from '../career/dailyGoals';
import type { CareerYear } from '../career/career';
import { mergeValue, SYNC_KEYS, type ProgressBlob } from '../cloud/merge';
import { CareerGoalsCard } from '../components/DailyGoalsCard';
import { MainMenu } from '../components/MainMenu';
import { PlayHub } from '../components/menu/PlayHub';
import { WeekStandings } from '../components/menu/WeekStandings';
import { loadBoard } from '../cloud/boards';
import { goalsFor, updateDailyGoals } from '../profile/dailyGoals';
import { totalXp } from '../profile/profile';
import { totalTrophies, TROPHIES } from '../profile/trophyRoad';
import { weekKey } from '../retention/week';
import { lastWeekKey, noteWeekPoints, noteWeekRun, readWeekLog, WEEK_LOG_KEY } from '../retention/weekLog';
import { addPoints, POINT_CAP, POINT_RULES, pointsKey, weekTotal } from '../retention/weekPoints';
import { isNewcomer } from '../tutorial/firstGame';
import { loadRelics, saveRelics } from '../relics/relics';
import type { League } from '../simulation/league';
import { derive } from '../../server/derive';
import { computeHonors } from '../../server/honors';

const mocks = vi.hoisted(() => ({ account: { status: 'signedOut', userId: null, profile: null, sync: { state: 'idle', at: null } } as Record<string, unknown> }));
vi.mock('../cloud/account', async o => ({ ...await o<object>(), cloudEnabled: true, useAccount: () => mocks.account, getAccount: () => mocks.account, supa: async () => { throw new Error('offline'); } }));
vi.mock('../cloud/boards', async o => ({ ...await o<object>(), loadBoard: vi.fn(async () => ({ rows: [], total: 0, you: null })) }));

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('scrollTo', () => {});
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); mocks.account = { status: 'signedOut', userId: null, profile: null, sync: { state: 'idle', at: null } }; });

const week = weekKey();
const pts = () => readWeekLog()[week]?.pts ?? {};

describe('weekly points', () => {
  it('scores a finished run once, a won one double, and stops at the mode’s cap', () => {
    noteWeekRun('perfect', { score: 1, line: 'x' }, 'a');
    noteWeekRun('perfect', { score: 1, line: 'x' }, 'a');
    expect(pts().perfect).toBe(15);
    noteWeekRun('perfect', { score: 1, line: 'x', won: true }, 'b');
    expect(pts().perfect).toBe(45);
    for (let i = 0; i < 40; i++) noteWeekRun('perfect', { score: 1, line: 'x', won: true }, `c${i}`);
    expect(pts().perfect).toBe(POINT_CAP);
    // The recap keeps what it kept before, without the new mark.
    expect(readWeekLog()[week].best.perfect).toEqual({ score: 1, line: 'x' });
  });
  it('puts every minigame under one name and counts the days and seasons too', () => {
    noteWeekRun('guess', { score: 1, line: 'x', won: true }, 'g'); noteWeekRun('quiz', { score: 1, line: 'x' }, 'q');
    noteWeekPoints('daily', 20); noteWeekPoints('franchise', 3); noteWeekPoints('franchise', 0);
    expect(pts()).toEqual({ quick: 15, daily: 20, franchise: 3 });
    expect(weekTotal(readWeekLog()[week])).toMatchObject({ total: 38, modes: 3, top: 'daily' });
  });
  it('counts runs finished earlier in the week the update arrived', () => {
    localStorage.setItem(WEEK_LOG_KEY, JSON.stringify({ [week]: { seconds: 60, runs: { hunt: 2, guess: 1 }, best: {}, records: 0 } }));
    noteWeekPoints('career', 10);
    expect(pts()).toEqual({ hunt: 30, quick: 5, career: 10 });
  });
  it('ignores made-up modes and numbers over the cap', () => {
    expect(weekTotal({ pts: { franchise: 1e9, cheat: 500, hunt: Number.NaN } as never })).toMatchObject({ total: POINT_CAP, modes: 1, top: 'franchise' });
    expect(addPoints({ daily: 130 }, 'daily', 20).daily).toBe(POINT_RULES.daily.cap);
  });
  it('keeps the larger count of each mode from two devices, also next to a copy without points', () => {
    const log = (p?: object) => JSON.stringify({ [week]: { seconds: 1, runs: {}, best: {}, records: 0, ...(p ? { pts: p } : {}) } });
    const merged = (a: string, b: string) => JSON.parse(mergeValue('cv-week-log', a, b)!)[week].pts;
    expect(merged(log({ hunt: 30, career: 10 }), log({ hunt: 15, story: 30 }))).toEqual({ hunt: 30, career: 10, story: 30 });
    expect(merged(log(), log({ hunt: 15 }))).toEqual({ hunt: 15 });
    expect(merged(log(), log())).toBeUndefined();
  });
});

describe('Franchise goals', () => {
  const box = (points: number) => ({ points, players: {} });
  const league = (n: number) => ({ season: '2026', schedule: Array.from({ length: n }, (_, i) => ({ id: `g${i}`, played: true, homeTeamId: 'ME', awayTeamId: 'X', result: { homeScore: 100, awayScore: 99, homeBox: box(100), awayBox: box(99) } })) }) as unknown as League;
  it('still pay as before and add a point a win and ten a goal', () => {
    const day = Array.from({ length: 60 }, (_, i) => `2026-12-${String(i % 28 + 1).padStart(2, '0')}`).find(d => goalsFor(d)[0].id === 'win3')!;
    updateDailyGoals('s', league(2), 'ME', true, day);
    expect(pts()).toEqual({});
    const done = updateDailyGoals('s', league(5), 'ME', true, day);
    expect(done.map(g => g.id)).toContain('win3');
    expect(pts()).toEqual({ franchise: 3, goals: done.length * 10 });
    updateDailyGoals('sandbox', league(0), 'ME', false, day);
    updateDailyGoals('sandbox', league(6), 'ME', false, day);
    expect(pts().franchise).toBe(3);
  });
});

const year = (season: string, more: Partial<CareerYear> = {}): CareerYear => ({
  season, age: 22, teamId: 'BOS', teamName: 'Boston', overall: 80, training: [], awards: [], record: { w: 55, l: 27 },
  stats: { gamesPlayed: 80, minutes: 2800, points: 2000, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 100, dreb: 600, ast: 200, stl: 100, blk: 80, tov: 0, pf: 0, ba: 0, blkAtt: 0, clutchPoints: 0 },
  playoffs: { gamesPlayed: 10 } as never, highs: { doubleDoubles: 30, gameHighPoints: 45 } as never, ...more });

describe('Career’s daily goals', () => {
  it('are the same three for everyone: a number of seasons and two different feats', () => {
    const seen = new Set<string>();
    for (let i = 1; i <= 28; i++) {
      const day = `2027-01-${String(i).padStart(2, '0')}`, goals = careerGoalsFor(day);
      expect(goals).toEqual(careerGoalsFor(day));
      expect(new Set(goals.map(g => g.id)).size).toBe(3);
      expect(goals[0].target).toBeGreaterThan(1);
      goals.forEach(g => seen.add(g.id));
    }
    expect(seen.size).toBeGreaterThan(CAREER_GOALS.length - 3);
  });
  it('count each season once and pay trophies and points, never XP', () => {
    const day = '2027-01-05', xp = totalXp(), trophies = totalTrophies(), need = careerGoalsFor(day)[0].target;
    const years = Array.from({ length: need }, (_, i) => year(String(2027 + i), { overall: 80 + i * 3, awards: [{ key: 'allStar', label: 'All-Star' }] }));
    for (const y of years) { noteCareerSeason({ id: 'c', mode: 'wheel', years }, y, day); noteCareerSeason({ id: 'c', mode: 'wheel', years }, y, day); }
    expect(loadCareerDaily(day).goals.every(g => g.done)).toBe(true);
    expect(careerGoalsDone()).toBe(3);
    expect(totalXp()).toBe(xp);
    expect(totalTrophies() - trophies).toBe(3 * TROPHIES.dailyGoal);
    expect(pts()).toEqual({ career: need * 10, goals: 30 });
  });
  it('leave out careers that earn no rewards, and start over each day', () => {
    for (const mode of ['sandbox', 'universe']) expect(noteCareerSeason({ id: mode, mode, years: [] }, year('2027'), '2027-01-05')).toEqual([]);
    expect(pts()).toEqual({});
    noteCareerSeason({ id: 'c', mode: 'wheel', years: [] }, year('2027'), '2027-01-05');
    expect(loadCareerDaily('2027-01-05').goals[0].progress).toBe(1);
    expect(loadCareerDaily('2027-01-06').goals.every(g => !g.done && !g.progress)).toBe(true);
  });
  it('travel with the account: the better count of each day', () => {
    expect(SYNC_KEYS).toContain('cv-career-daily');
    expect(JSON.parse(mergeValue('cv-career-daily', '{"2027-01-01":1,"2027-01-02":3}', '{"2027-01-01":2}')!)).toEqual({ '2027-01-01': 2, '2027-01-02': 3 });
  });
  it('show in the Career Office, with a word about careers that don’t count', () => {
    render(<CareerGoalsCard counts={false} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText(/don’t count toward daily goals/)).toBeTruthy();
  });
});

describe('the server', () => {
  const now = new Date(), last = lastWeekKey(now);
  const entry = (p: object) => ({ seconds: 1, runs: {}, best: {}, records: 0, pts: p });
  const blob = (log: object): ProgressBlob => ({ version: 1, updatedAt: 1, careers: [], storage: { [WEEK_LOG_KEY]: JSON.stringify(log) } });
  it('publishes this week’s and last week’s points, held to each mode’s cap', () => {
    const d = derive(blob({ [week]: entry({ hunt: 9999, career: 20 }), [last]: entry({ story: 30 }), '2026-W40': entry({ story: 30 }) }), now);
    expect(d.profile.stats.weekPts).toEqual({ [pointsKey(week)]: { p: 320, n: 2, t: 'hunt' }, [pointsKey(last)]: { p: 30, n: 1, t: 'story' } });
    expect(derive(blob({}), now).profile.stats.weekPts).toEqual({});
  });
  it('gives the Weekly Champion title to first place of last week, in a field of three or more', async () => {
    const d = derive(blob({ [last]: entry({ story: 60 }) }), now), asked: string[] = [];
    const answer = (others: number, ahead: number) => (async (url: string) => {
      asked.push(url);
      const n = !url.includes('weekPts') ? 0 : url.includes('=gt.0') ? others : ahead;
      return new Response('[]', { headers: { 'content-range': `0-0/${n}` } });
    }) as never;
    const env = { url: 'https://x.test', serviceKey: 's', publicKey: 'a' };
    expect(await computeHonors(env, 'me', d, now, [], answer(2, 0))).toContain('weekly-1');
    expect(asked.some(u => u.includes(`stats->weekPts->${pointsKey(last)}->p=gt.60`))).toBe(true);
    expect(await computeHonors(env, 'me', d, now, [], answer(2, 1))).not.toContain('weekly-1');
    expect(await computeHonors(env, 'me', d, now, [], answer(1, 0))).not.toContain('weekly-1');
  });
});

describe('the weekly standings', () => {
  it('list the week’s GMs, your own place and where your points came from', async () => {
    mocks.account = { ...mocks.account, status: 'signedIn', userId: 'me' };
    noteWeekRun('hunt', { score: 1, line: 'x', won: true }, 'h');
    vi.mocked(loadBoard).mockResolvedValueOnce({ total: 9, you: { rank: 7, score: 30 }, rows: [{ rank: 1, userId: 'a', username: 'TopGM', score: 420, detail: '4 modes', you: false }] });
    render(<WeekStandings week={week} onBoards={() => {}} />);
    expect(await screen.findByText('TopGM')).toBeTruthy();
    expect(screen.getByText('You').closest('li')!.textContent).toBe('7You30 pts');
    expect(screen.getByRole('heading', { name: 'Your week: 30 points' })).toBeTruthy();
    expect(loadBoard).toHaveBeenLastCalledWith({ kind: 'week', week }, 5);
    fireEvent.click(screen.getByRole('button', { name: /Full standings/ }));
    expect(within(screen.getByRole('dialog')).getByRole('tab', { name: 'All modes' }).getAttribute('aria-selected')).toBe('true');
  });
});

describe('the menu', () => {
  const nothing = () => {};
  const menu = (saves: never[] = [], onFirstGame = vi.fn(), onFirstCareer = vi.fn()) => {
    render(<MainMenu section="play" onSection={nothing} onStart={nothing} onFirstGame={onFirstGame} onFirstCareer={onFirstCareer} busy={null} saves={saves} onOpenContinue={nothing} onResume={nothing} onOpenMode={nothing} onOpenHoliday={nothing} onCode={() => null}
      onCommunity={nothing} onProfile={nothing} onProfileTab={nothing} onLocker={nothing} onFriends={nothing} onFriendList={nothing} onCloset={nothing} onSettings={nothing} onRelics={nothing} onShop={nothing} onRoad={nothing} />);
    return onFirstGame;
  };
  const save = { id: 'l', name: 'My League', createdAt: 1, updatedAt: 2, teamCount: 30 } as never;
  it('opens on the first game for someone new, with a way in for people who have an account', async () => {
    const career = vi.fn(), pick = menu([], undefined, career);
    // Career comes first: it's the quicker one to finish.
    expect(within(await screen.findByRole('group', { name: 'Modes' })).getAllByRole('button').map(b => b.querySelector('strong')?.textContent)).toEqual(['Career', 'Franchise']);
    fireEvent.click(screen.getByRole('button', { name: /Franchise/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(screen.getByRole('button', { name: /Career/ }));
    expect(career).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: /Franchise/ }));
    fireEvent.click(screen.getByRole('button', { name: 'All 30 teams' }));
    expect(within(screen.getByRole('group', { name: 'Teams' })).getAllByRole('button')).toHaveLength(30);
    expect(screen.getByRole('button', { name: 'I have an account' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Boston/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Chicago/ }));
    expect(pick.mock.calls).toEqual([['BOS']]);
  });
  it('lets them look around first without any window, and doesn’t come back', async () => {
    menu();
    fireEvent.click(await screen.findByRole('button', { name: 'See every mode first' }));
    expect(screen.getByRole('heading', { name: 'Play' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(isNewcomer()).toBe(false);
  });
  it('never shows it to anyone who has been here, has a league or is logged in', () => {
    for (const [key, value] of [['cv-theme', 'original'], ['cv-signin-asked', '1'], ['cv-play-time', '{"total":60,"areas":{"gm":60}}'], [WEEK_LOG_KEY, `{"${week}":{"seconds":0,"runs":{"story":1},"best":{},"records":0}}`]]) {
      localStorage.clear(); localStorage.setItem(key, value);
      expect(isNewcomer()).toBe(false);
    }
    localStorage.clear();
    menu([save]);
    expect(screen.getByRole('heading', { name: 'Play' })).toBeTruthy();
    cleanup(); localStorage.clear();
    mocks.account = { ...mocks.account, status: 'signedIn', userId: 'me' };
    menu();
    expect(screen.getByRole('heading', { name: 'Play' })).toBeTruthy();
  });
  it('asks about an account only after they have played', async () => {
    localStorage.setItem('cv-first-game', 'played');
    menu();
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();
    menu([save]);
    expect(await screen.findByRole('dialog', { name: 'Welcome to Court Vision' })).toBeTruthy();
  });
  it('opens the daily chest once and points at the spins waiting', () => {
    const spins = vi.fn();
    render(<PlayHub onOpen={nothing} onContinue={nothing} onResume={nothing} saves={[]} busy={null} onSpins={spins} />);
    const box = screen.getByRole('region', { name: 'Ready to open' }), before = loadRelics();
    fireEvent.click(within(box).getByRole('button', { name: /Open your daily chest/ }));
    const after = loadRelics();
    expect(after.spins).toBe(before.spins + 2);
    expect(after.coins).toBeGreaterThanOrEqual(before.coins + 200);
    expect(within(box).getByRole('status').textContent).toContain(`${(after.coins - before.coins).toLocaleString()} coins`);
    expect(within(box).queryByRole('button', { name: /daily chest/ })).toBeNull();
    fireEvent.click(within(box).getByRole('button', { name: /spins waiting/ }));
    expect(spins).toHaveBeenCalledOnce();
    // Opened and nothing waiting: the section steps aside until tomorrow.
    cleanup();
    saveRelics({ ...after, spins: 0, luckySpins: 0 });
    render(<PlayHub onOpen={nothing} onContinue={nothing} onResume={nothing} saves={[]} busy={null} />);
    expect(screen.queryByRole('region', { name: 'Ready to open' })).toBeNull();
  });
  it('shows the day’s goals in both modes and offers a look until one is picked', () => {
    localStorage.setItem('cv-play-time', '{"total":60,"areas":{"gm":60}}');
    const resume = vi.fn(), week = vi.fn();
    render(<PlayHub onOpen={nothing} onContinue={nothing} onResume={resume} saves={[save]} busy={null} onWeek={week} />);
    const goals = screen.getByRole('region', { name: 'Today’s goals' });
    expect(within(goals).getAllByRole('listitem')).toHaveLength(6);
    fireEvent.click(within(goals).getByRole('button', { name: 'Play Franchise' }));
    expect(resume).toHaveBeenCalledWith('l');
    fireEvent.click(within(goals).getByRole('button', { name: /weekly standings/ }));
    expect(week).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: /Pick your look/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Play in this look' }));
    expect(screen.queryByRole('button', { name: /Pick your look/ })).toBeNull();
  });
});
