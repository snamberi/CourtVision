// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { simulateFullRound, simulateRemainingSeason, type League, type ScheduledGame } from '../simulation/league';
import { DEFAULT_LEAGUE_RULES } from '../simulation/leagueRules';
import { clinched, currentRun, heatOf, periodScores, playedKeys, spanBetween, starOf, teamNights } from '../simulation/gameNights';
import { nextPostseasonGame, playToTeamGame } from '../simulation/bigGames';
import { generateConferencePlayoffBracket, type PlayoffBracket } from '../simulation/playoffs';
import { GameNights } from '../components/nights/GameNights';
import { resetFranchiseOptions } from '../lib/franchiseOptions';
import { ChampionshipCelebration } from '../components/ChampionshipCelebration';
import { shortSeason } from './helpers/shortSeason';

const { league: made } = generateFullLeague(55, 30, 13, 20, '2026');
const fresh: League = { ...made, rulesSettings: { ...DEFAULT_LEAGUE_RULES, allStarEnabled: false } };
const me = fresh.schedule[0].homeTeamId;
const isMine = (g: ScheduledGame) => g.homeTeamId === me || g.awayTeamId === me;
/** Plays rounds until your team has played `n` more games. */
const play = (l: League, n = 1) => { const target = playedKeys(l, null, me).size + n; for (let i = 0; i < 60 && playedKeys(l, null, me).size < target; i++) l = simulateFullRound(l, 7); return l; };
/** Rewrites your played games as wins and losses, oldest first. */
const results = (l: League, wins: boolean[]) => { let i = 0; return { ...l, schedule: l.schedule.map(g => { if (!g.played || !g.result || !isMine(g)) return g; const won = wins[i++] ?? true, home = g.homeTeamId === me; return { ...g, result: { ...g.result, homeScore: won === home ? 110 : 100, awayScore: won === home ? 100 : 110 } }; }) }; };
/** The same season, over, for the tests about its end. */
const done = simulateRemainingSeason(shortSeason(fresh), 3);
const look = (league: League, bracket: PlayoffBracket | null = null) => ({ league, bracket });

describe('what a night came to', () => {
  it('one game: the score, your star and points by period that add up', () => {
    const after = play(fresh), span = spanBetween(look(fresh), look(after), me)!;
    expect(span.nights).toHaveLength(1);
    const n = span.nights[0], mine = after.schedule.find(g => g.played && isMine(g))!;
    expect([n.us, n.them].sort()).toEqual([mine.result!.homeScore, mine.result!.awayScore].sort());
    expect(n.won).toBe(n.us > n.them);
    const rows = periodScores(n.result);
    expect(rows.reduce((s, r) => s + r.home, 0)).toBe(n.result.homeScore);
    expect(rows.length).toBeGreaterThanOrEqual(4);
    expect(Object.keys((n.home ? n.result.homeBox : n.result.awayBox).players)).toContain(starOf(span.nights)!.playerId);
    expect(spanBetween(look(after), look(after), me)).toBeNull();
  });

  it('counts a run, heats it up, and says when it starts, grows and ends', () => {
    const five = results(play(fresh, 6), [false, true, true, true, true, true]);
    expect(currentRun(five, me)).toBe(5);
    expect([0, 2, 3, 5, 8, 12].map(heatOf)).toEqual([0, 0, 1, 2, 3, 4]);
    const last = teamNights(five, null, me).at(-1)!.key;
    const before = { ...five, schedule: five.schedule.map(g => g.id === last ? { ...g, played: false, result: undefined } : g) };
    expect(spanBetween(look(before), look(five), me)!.moments).toContainEqual(expect.objectContaining({ kind: 'streak', heat: 2, title: '5 wins in a row' }));
    const lost = results(five, [true, true, true, true, true, false]);
    expect(spanBetween(look(before), look(lost), me)!.moments.map(m => m.title)).toContain('The 5-game run is over');
  });

  it('a 50-point game is a moment, and a broken record says so instead', () => {
    const after = play(fresh), g = after.schedule.find(x => x.played && isMine(x))!, side = g.homeTeamId === me ? 'homeBox' : 'awayBox';
    const who = Object.keys(g.result![side].players)[0];
    const big = { ...after, schedule: after.schedule.map(x => x.id !== g.id ? x : { ...x, result: { ...x.result!, [side]: { ...x.result![side], players: { ...x.result![side].players, [who]: { ...x.result![side].players[who], points: 56, minutes: 40 } } } } }) };
    const calm = { ...fresh, recordBook: { game: {} } } as League;
    expect(spanBetween(look(calm), look(big), me)!.moments[0]).toMatchObject({ kind: 'fifty', playerId: who, title: '56 points' });
    const book = { ...fresh, recordBook: { game: { 'p:rs:pts': [{ value: 52, playerId: 'Old Star' }] } } } as unknown as League;
    expect(spanBetween(look(book), look(big), me)!.moments[0]).toMatchObject({ kind: 'record', title: '56 points, a new record' });
  });

  it('a spot is clinched only when nobody can take it, and once', () => {
    expect(clinched(fresh, me)).toBeNull();
    const top = [...done.teams].map(t => t.teamId).filter(id => clinched(done, id) === 'top');
    expect(top.length).toBeLessThanOrEqual(2);
    const bracket = generateConferencePlayoffBracket(done);
    for (const s of bracket.rounds[0]) if (s.teamAId) expect(clinched(done, s.teamAId)).not.toBeNull();
    const seeded = top[0];
    if (seeded) expect(spanBetween(look(fresh), look(done), seeded)!.moments.map(m => m.title)).toContain('The No. 1 seed is yours');
  });

  it('plays your postseason a game at a time, with everyone else playing along', { tags: 'long' }, () => {
    let bracket = generateConferencePlayoffBracket(done), league = done;
    const mine = bracket.rounds[0][2].teamAId!;
    expect(nextPostseasonGame(bracket, mine)).toBe('Play Game 1');
    for (let i = 1; i < 30 && nextPostseasonGame(bracket, mine); i++) {
      const was = look(league, bracket), step = playToTeamGame(bracket, league, mine);
      ({ bracket, league } = step);
      if (!step.game) break;
      const span = spanBetween(was, look(league, bracket), mine)!;
      expect(span.nights).toHaveLength(1);
      const s = span.nights[0].series!;
      expect(s.us + s.them).toBe(s.game);
      if (s.over === 'won') expect(span.moments[0].kind).toBe(s.finals ? 'title' : 'series');
      // Nobody else's series is over before yours has begun.
      if (i === 1) expect(Math.max(...bracket.rounds[0].map(x => x.games.length))).toBeLessThanOrEqual(2);
    }
    expect(teamNights(league, bracket, mine).filter(n => n.series).length).toBeGreaterThanOrEqual(4);
  });
});

describe('the result on screen', () => {
  beforeEach(() => { localStorage.clear(); resetFranchiseOptions(); });
  afterEach(cleanup);
  const props = () => ({ bracket: null, saveId: 'a', teamId: me, busy: false, quiet: { current: false }, open: { current: false }, onBox: vi.fn(), onWatch: vi.fn(), onSelectPlayer: vi.fn(), onClosed: vi.fn() });

  it('shows after a game, goes on to the next one, and one summary covers a week', () => {
    const p = props(), go = vi.fn(), one = play(fresh), week = play(one, 4);
    const { rerender } = render(<GameNights {...p} league={fresh} next={{ label: 'Next game', go }} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<GameNights {...p} league={one} next={{ label: 'Next game', go }} />);
    expect(screen.getByRole('dialog', { name: /^(Win|Loss): / })).toBeTruthy();
    expect(p.open.current).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Next game' }));
    expect(go).toHaveBeenCalled();
    expect(p.open.current).toBe(false);
    rerender(<GameNights {...p} league={week} />);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog', { name: /Your last \d+ games/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stays out of the way: a game you watch, another league, a busy season, or switched off', () => {
    const p = props(), one = play(fresh), two = play(one);
    const { rerender } = render(<GameNights {...p} league={fresh} />);
    p.quiet.current = true;
    rerender(<GameNights {...p} league={one} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(p.quiet.current).toBe(false);
    rerender(<GameNights {...p} saveId="b" league={two} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    const three = play(two);
    rerender(<GameNights {...p} saveId="b" busy league={three} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<GameNights {...p} saveId="b" league={three} />);
    fireEvent.click(screen.getByRole('button', { name: "Don't show these" }));
    rerender(<GameNights {...p} saveId="b" league={play(three)} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a first game watched before this was ready does not silence the next one', () => {
    const p = props(), one = play(fresh);
    p.quiet.current = true;
    const { rerender } = render(<GameNights {...p} league={one} />);
    rerender(<GameNights {...p} league={play(one)} />);
    expect(screen.getByRole('dialog', { name: /^(Win|Loss): / })).toBeTruthy();
  });

  it('your title: the trophy waits for you to lift it', () => {
    render(<ChampionshipCelebration yours league={fresh} info={{ teamId: me, season: '2026', fmvpId: fresh.teams.find(t => t.teamId === me)!.seasons[0].playerId }} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Lift the trophy' }));
    expect(document.querySelector('.cc-hoist')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Lift the trophy' })).toBeNull();
  });
});
