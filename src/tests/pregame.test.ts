import { describe, expect, it } from 'vitest';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { simulateFullRound, simulateNextGame, type League } from '../simulation/league';
import { simulateGame } from '../simulation/engine/game';
import { nextGameFor, pregameHomeChance, seasonGames, seasonRecord } from '../simulation/pregame';
import { autoGeneratePlayoffBracket, simulatePlayoffGameDay } from '../simulation/playoffs';
import { computeStandings } from '../simulation/league';

const { league: fresh } = generateFullLeague(44, 8, 13, 12, '2025', { priorSeasons: false });
const team = fresh.teams[0].teamId;

describe('the header games list', () => {
  it('lists results in order with the season record, and the next game after them', () => {
    let league: League = fresh;
    for (let i = 0; i < 4; i++) league = simulateFullRound(league, 7);
    const games = seasonGames(league, team, null);
    const row = computeStandings(league).find(r => r.teamId === team)!;
    expect(seasonRecord(league, team)).toEqual({ wins: row.wins, losses: row.losses });
    expect(games).toHaveLength(row.wins + row.losses);
    expect(games.filter(g => g.won)).toHaveLength(row.wins);
    expect(games.every(g => g.gameId)).toBe(true);
    const next = nextGameFor(league, team, null)!;
    expect(league.schedule.find(g => g.id === next.key)?.played).toBe(false);
    expect([next.homeTeamId, next.awayTeamId]).toContain(team);
  });

  it('gives a win chance that matches how often the engine really gives that game to the home team', { tags: 'long' }, () => {
    const next = nextGameFor(fresh, team, null)!;
    const input = next.input()!;
    const chance = pregameHomeChance(input);
    expect(pregameHomeChance(input)).toBe(chance);
    let wins = 0; const n = 200;
    for (let i = 0; i < n; i++) { const r = simulateGame({ ...input, settings: { ...input.settings, seed: 5 + i * 31 } }); if (r.homeScore > r.awayScore) wins++; }
    expect(Math.abs(chance - wins / n)).toBeLessThan(.13);
  });

  it('always reads the same for the same game: asked again, from a saved league, or with god mode on and off again', () => {
    const chance = (league: League) => pregameHomeChance(nextGameFor(league, team, null)!.input()!, 24);
    const first = chance(fresh), god = (on: boolean): League => ({ ...fresh, settings: { ...fresh.settings, sandboxMode: on } });
    expect(chance(fresh)).toBe(first);
    expect(chance(JSON.parse(JSON.stringify(fresh)))).toBe(first);
    expect(chance({ ...fresh, settings: { ...fresh.settings, seed: 987 } })).toBe(first);
    expect(chance(god(true))).toBe(first);
    expect(chance(god(false))).toBe(first);
  });

  it('knows a much stronger team should win', () => {
    const next = nextGameFor(fresh, team, null)!, input = next.input()!;
    const better = input.home.seasons.map(p => ({ ...p, attributes: { ...p.attributes, offense: Object.fromEntries(Object.entries(p.attributes.offense).map(([k, v]) => [k, Math.min(99, v + 12)])) as unknown as typeof p.attributes.offense } }));
    expect(pregameHomeChance({ ...input, home: { ...input.home, seasons: better } }, 40)).toBeGreaterThan(pregameHomeChance(input, 40) + .1);
  });

  it('leaves the league as it was', () => {
    const before = JSON.stringify(fresh.schedule.map(g => g.played));
    nextGameFor(fresh, team, null)!.input();
    expect(JSON.stringify(fresh.schedule.map(g => g.played))).toBe(before);
    expect(simulateNextGame(fresh, 3).schedule.filter(g => g.played)).toHaveLength(1);
  });

  it('follows the team into the postseason', () => {
    let league: League = fresh;
    while (league.schedule.some(g => !g.played)) { const l = simulateFullRound(league, 7); if (l === league) { league = { ...league, rulesSettings: { ...league.rulesSettings!, allStarEnabled: false } as League['rulesSettings'] }; continue; } league = l; }
    let bracket = autoGeneratePlayoffBracket(league);
    league = { ...league, seasonPhase: 'playoffs' };
    const inIt = bracket.rounds[0][0].teamAId!;
    expect(nextGameFor(league, inIt, bracket)?.label).toBe('Round 1, game 1');
    const day = simulatePlayoffGameDay(bracket, league, 9); bracket = day.bracket; league = day.league;
    expect(seasonGames(league, inIt, bracket).at(-1)?.label).toBe('Round 1, game 1');
    expect(nextGameFor(league, inIt, bracket)?.label).toBe('Round 1, game 2');
  });
});
