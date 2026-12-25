import { describe, expect, it } from 'vitest';
import { careerRankReason } from '../career/modes';
import { makeScenarioCode, readScenarioCode, scenarioProgress } from '../retention/scenarioCode';
import { canWatchFilm, removeFilmMoment, saveFilmMoment } from '../simulation/filmRoom';
import { changeFranchiseRole, franchiseRoleOf } from '../simulation/coachOnly';
import { teamGameInput } from '../simulation/league';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { discussCareerRole } from '../career/careerOffice';
import type { CareerMeta } from '../career/career';
import { playoffGamePlan, playoffPlanKey } from '../simulation/playoffPlans';
import { simulateGame } from '../simulation/engine/game';
import { clutchPossessions, runClutchPossession } from '../simulation/takeTheCourt';
import { isOfficialLeague } from '../simulation/frontOffice';
import { DEFAULT_GAME_SETTINGS } from '../simulation/types';

const start = () => generateFullLeague(2026, 4, 10, 8, '2026');

describe('Update 51 sharing and replay', () => {
  it('round-trips the starting schedule, players, rules and contracts in an unranked challenge', () => {
    const { league, extras } = start();
    const teamId = league.teams[0].teamId;
    const code = makeScenarioCode(league, extras, teamId, { name: 'Rookie challenge', goal: 'title', seasons: 2 });
    const restored = readScenarioCode(code);
    expect(restored.controlledTeamId).toBe(teamId);
    expect(restored.league.teams).toEqual(league.teams);
    expect(restored.league.schedule).toEqual(league.schedule);
    expect(restored.league.rulesSettings).toEqual(league.rulesSettings);
    expect(restored.extras.contracts).toEqual(extras.contracts);
    expect(isOfficialLeague(restored.league)).toBe(false);
    expect(scenarioProgress(restored.league)?.status).toBe('active');
    const won = { ...restored.league, franchiseHistory: [
      { season: league.season!, championTeamId: teamId, championTeamName: league.teams[0].name, mvpPlayerId: null, mvpTeamName: null, dpoyPlayerId: null, royPlayerId: null, fmvpPlayerId: null },
    ] };
    expect(scenarioProgress(won)?.status).toBe('won');
    expect(() => readScenarioCode(code.slice(0, 18))).toThrow();
  });

  it('uses the on-court players for a rematch and saves the exact replay index', () => {
    const { league } = start();
    const [home, away] = league.teams;
    const game = simulateGame({ home, away, settings: { ...DEFAULT_GAME_SETTINGS, seed: 433, injuriesEnabled: false } });
    const last = game.possessionLog.length - 1;
    game.possessionLog[last - 1] = { ...game.possessionLog[last - 1], homeScoreAfter: 100, awayScoreAfter: 99 };
    game.possessionLog[last] = { ...game.possessionLog[last], clockSeconds: 6 };
    const moment = clutchPossessions(game, home.seasons, away.seasons).at(-1)!;
    expect(moment.index).toBe(last);
    const handler = moment.offense.find(p => p.playerId === moment.entry.ballHandlerId)!;
    const receiver = moment.offense.find(p => p !== handler)!;
    const before = JSON.stringify(game);
    const result = runClutchPossession(game, moment, handler.playerId, 'pass', receiver.playerId,
      { ...DEFAULT_GAME_SETTINGS, turnoverFrequencyMultiplier: 0, foulFrequency: 0 });
    expect(result.events).toContain(`Pass to ${receiver.playerId}`);
    expect(result.ballHandlerId).toBe(handler.playerId);
    expect(JSON.stringify(game)).toBe(before);
    const scheduled = league.schedule[0];
    const played = { ...league, schedule: [{ ...scheduled, played: true, result: game }] };
    const film = { title: 'Last shot', index: last, clock: 'Q4 · 0:06', kind: 'Shot', playerId: handler.playerId, teamId: moment.entry.offenseTeamId };
    const saved = saveFilmMoment(played, scheduled.id, film);
    const renamed = saveFilmMoment(saved, scheduled.id, { ...film, title: 'Winning possession' });
    expect(renamed.filmRoom).toHaveLength(1);
    expect(renamed.filmRoom?.[0].title).toBe('Winning possession');
    expect(canWatchFilm(renamed, renamed.filmRoom![0])).toBe(true);
    expect(canWatchFilm({ ...renamed, season: '2027-28', schedule: [] }, renamed.filmRoom![0])).toBe(true);
    const full = saveFilmMoment(renamed, scheduled.id, { ...film, wholeGame: true, index: 0 });
    expect(full.filmRoom).toHaveLength(2);
    expect(Object.keys(full.filmGames ?? {})).toHaveLength(1);
    const one = removeFilmMoment(full, full.filmRoom![0].id);
    const none = removeFilmMoment(one, one.filmRoom![0].id);
    expect(none.filmGames).toEqual({});
  });

  it('applies coach requests and playoff plans against the real roster', () => {
    const { league, extras } = start();
    const [home, away] = league.teams;
    const player = home.seasons[0];
    const meta = { playerId: player.playerId } as CareerMeta;
    const role = discussCareerRole({ id: 'test', league, extras, phase: 'inSeason' }, meta, 'starter');
    expect(role?.text).toContain('Coach wants');
    const starters = home.seasons.slice(0, 5).map(row => row.playerId);
    const closing = home.seasons.slice(-5).map(row => row.playerId);
    const original = { coach: home.coach, rotationOrder: home.rotationOrder };
    const plan = playoffGamePlan({ ...league, playoffPlans: { [playoffPlanKey(home.teamId, away.teamId)]: {
      teamId: home.teamId, opponentId: away.teamId, season: league.season!, starters, closing, scheme: 'switch', double: away.seasons[0].playerId,
    } } }, home, away.teamId, home.seasons);
    expect(plan.rotationOrder).toEqual(expect.arrayContaining(starters));
    expect(plan.coach?.rotationPolicy?.closing).toEqual(closing);
    expect(plan.coach?.defensiveScheme).toBe('switch');
    expect(plan.doubleTargetId).toBe(away.seasons[0].playerId);
    expect(playoffGamePlan(league, home, away.teamId, home.seasons)).toEqual(original);
  });

  it('preserves manual coaching for Coach + GM and delegates game inputs for GM-only saves', () => {
    const { league } = start();
    const [team, other] = league.teams;
    const player = team.seasons[0];
    const rotation = [player.playerId];
    const placed = { ...league, coachingUserTeamId: team.teamId, teams: [
      { ...team, rotationOrder: rotation, seasons: [{ ...player, minutes: { mode: 'EXACT' as const, target: 36 } }, ...team.seasons.slice(1)] },
      ...league.teams.slice(1),
    ] };
    const gm = changeFranchiseRole(placed, 'gm');
    expect(teamGameInput(gm, team.teamId).seasons[0].minutes.mode).toBe('AI');
    expect(teamGameInput(gm, team.teamId).rotationOrder).toBeUndefined();
    expect(teamGameInput(gm, other.teamId).rotationOrder).toBe(other.rotationOrder);
    const combined = changeFranchiseRole(gm, 'combined');
    expect(teamGameInput(combined, team.teamId).rotationOrder).toEqual(rotation);
    expect(teamGameInput(combined, team.teamId).seasons[0].minutes).toEqual({ mode: 'EXACT', target: 36 });
    expect(franchiseRoleOf({ ...league, settings: { ...league.settings, coachOnly: true } })).toBe('coach');
  });

  it('keeps eligibility consistent for Rookie, Universe, and Create Anything', () => {
    expect(careerRankReason({ mode: 'wheel', difficulty: 'pro' })).toBeNull();
    expect(careerRankReason({ mode: 'wheel', difficulty: 'rookie' })).toContain('Rookie');
    expect(careerRankReason({ mode: 'sandbox', difficulty: 'rookie' })).toContain('Create Anything');
    expect(careerRankReason({ mode: 'universe', difficulty: 'pro' })).toContain('Universe');
    expect(careerRankReason({ mode: 'yourplayer' })).toContain('Your Player');
  });
});
