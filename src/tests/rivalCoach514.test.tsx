// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { rivalCoachId, simulateFullRound, teamGameInput, type League } from '../simulation/league';
import { simulateGame } from '../simulation/engine/game';
import { benchOf, commandsFor, readsFor, rivalRead, rivalText } from '../simulation/engine/rivalCoach';
import { compactGameResult, emptyStatLine, type TeamBoxScore } from '../simulation/boxscore';
import { DEFAULT_LEAGUE_RULES } from '../simulation/leagueRules';
import { WhyResult } from '../components/nights/WhyResult';

afterEach(cleanup);
const { league } = generateFullLeague(77, 30, 13, 20, '2026'), a = league.teams[0], b = league.teams[1];
const box = (teamId: string, rows: Record<string, Partial<ReturnType<typeof emptyStatLine>>>): TeamBoxScore => { const players = Object.fromEntries(Object.entries(rows).map(([id, r]) => [id, { ...emptyStatLine(id), ...r }])); return { teamId, points: Object.values(players).reduce((n, l) => n + l.points, 0), players }; };
const game = (seed: number, on = true) => simulateGame({ home: teamGameInput(league, a.teamId), away: teamGameInput(league, b.teamId), soloTeamId: a.teamId, settings: { ...league.settings, seed }, rules: league.rulesSettings, ...(on ? { rivalCoach: b.teamId } : {}) });

describe('the coach on the other bench', () => {
  it('doubles a star who is beating him, and goes back when the others punish it', () => {
    const his = box('B', { X: { points: 40, fgm: 15, fga: 40 } });
    const hot = rivalRead(benchOf('man'), his, box('A', { Star: { points: 24, fgm: 9, fga: 14 }, Two: { points: 14, fgm: 6, fga: 14 } }), 0.4, null);
    expect(hot.moves[0]).toEqual({ k: 'double', who: 'Star' });
    expect(commandsFor('B', 70, benchOf('man'), hot.next)).toContainEqual({ kind: 'double', atPossession: 70, teamId: 'B', target: 'Star' });
    const later = rivalRead(hot.next, box('B', { X: { points: 50, fgm: 15, fga: 40 } }), box('A', { Star: { points: 26, fgm: 10, fga: 16 }, Two: { points: 46, fgm: 18, fga: 30 } }), 0.65, { yours: 38, star: 24 });
    expect(later.moves[0]).toEqual({ k: 'single', who: 'Star' });
    expect(later.next.double).toBeUndefined();
  });
  it('answers threes and drives with the right scheme, and presses when he is far behind late', () => {
    const his = box('B', { X: { points: 50, fgm: 20, fga: 45 } });
    expect(rivalRead(benchOf('man'), his, box('A', { P: { points: 20, fgm: 7, fga: 14, tpm: 6, tpa: 11 }, Q: { points: 20, fgm: 7, fga: 14, tpm: 6, tpa: 11 }, R: { points: 15, fgm: 7, fga: 18 } }), 0.5, null).next).toMatchObject({ defense: 'switch', why: 'line' });
    expect(rivalRead(benchOf('man'), his, box('A', { P: { points: 20, fgm: 10, fga: 14 }, Q: { points: 20, fgm: 10, fga: 14 }, R: { points: 14, fgm: 7, fga: 10 } }), 0.5, null).next).toMatchObject({ defense: 'drop', why: 'paint' });
    expect(rivalRead(benchOf('zone'), his, box('A', { P: { points: 25, fgm: 10, fga: 25 }, Q: { points: 25, fgm: 10, fga: 25 }, R: { points: 25, fgm: 10, fga: 25 } }), 0.8, null).next.defense).toBe('pressure');
    expect(readsFor(80).length).toBeGreaterThan(readsFor(20).length);
  });
  it('plays inside real games: the same game replays the same, and nothing changes before his first look', () => {
    const one = game(5), again = game(5), plain = game(5, false);
    expect(one.rivalMoves).toEqual(again.rivalMoves);
    expect([one.homeScore, one.awayScore]).toEqual([again.homeScore, again.awayScore]);
    const games = Array.from({ length: 12 }, (_, i) => game(100 + i));
    expect(games.filter(g => g.rivalMoves?.length).length).toBeGreaterThan(9);
    for (const g of games) { expect(g.rivalMoves?.length ?? 0).toBeLessThanOrEqual(12); for (const m of g.rivalMoves ?? []) expect(rivalText(m, 'Dallas')).not.toContain('undefined'); }
    const first = one.rivalMoves?.[0].at ?? one.possessionLog.length;
    expect(one.possessionLog.slice(0, first).map(p => p.homeScoreAfter)).toEqual(plain.possessionLog.slice(0, first).map(p => p.homeScoreAfter));
    expect(plain.rivalMoves).toBeUndefined();
    expect(compactGameResult(one)).not.toHaveProperty('rivalMoves');
  });
  it('only sits across from you, and can be switched off', { tags: 'long' }, () => {
    const mine = { ...league, coachingUserTeamId: a.teamId } as League;
    expect(rivalCoachId(mine, a.teamId, b.teamId)).toBe(b.teamId);
    expect(rivalCoachId(mine, b.teamId, a.teamId)).toBe(b.teamId);
    expect(rivalCoachId(mine, b.teamId, league.teams[2].teamId)).toBeUndefined();
    expect(rivalCoachId({ ...mine, soloPlayerId: a.seasons[0].playerId }, a.teamId, b.teamId)).toBeUndefined();
    expect(rivalCoachId({ ...mine, rulesSettings: { ...DEFAULT_LEAGUE_RULES, rivalCoaches: false } }, a.teamId, b.teamId)).toBeUndefined();
    let l = mine; for (let i = 0; i < 6; i++) l = simulateFullRound(l, 7);
    const yours = l.schedule.filter(g => g.result && (g.homeTeamId === a.teamId || g.awayTeamId === a.teamId)), others = l.schedule.filter(g => g.result && !yours.includes(g));
    expect(yours.some(g => g.result!.rivalMoves?.length)).toBe(true);
    expect(others.some(g => g.result!.rivalMoves?.length)).toBe(false);
  });
  it('is part of why you won or lost', () => {
    const g = game(5);
    render(<WhyResult result={{ ...g, rivalMoves: [{ k: 'double', who: 'Star Man', q: 2, at: 60 }, { k: 'slow', q: 4, at: 180 }] }} team={a} rival="Dallas Mavericks" />);
    expect(screen.getByText(/Dallas Mavericks send a second defender at Star Man in the second quarter/)).toBeTruthy();
    expect(screen.queryByText(/slow it down/)).toBeNull();
  });
});
