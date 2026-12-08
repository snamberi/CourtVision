import { describe, expect, it } from 'vitest';
import { careerRankReason } from '../career/modes';
import { makeScenarioCode, readScenarioCode, scenarioProgress } from '../retention/scenarioCode';
import { canWatchFilm, saveFilmMoment } from '../simulation/filmRoom';
import { generateFullLeague } from '../simulation/leagueGenerator';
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
    expect(canWatchFilm({ ...renamed, season: '2027-28' }, renamed.filmRoom![0])).toBe(false);
  });

  it('keeps eligibility consistent for Rookie, Universe, and Create Anything', () => {
    expect(careerRankReason({ mode: 'wheel', difficulty: 'pro' })).toBeNull();
    expect(careerRankReason({ mode: 'wheel', difficulty: 'rookie' })).toContain('Rookie');
    expect(careerRankReason({ mode: 'sandbox', difficulty: 'rookie' })).toContain('Create Anything');
    expect(careerRankReason({ mode: 'universe', difficulty: 'pro' })).toContain('Universe');
    expect(careerRankReason({ mode: 'yourplayer' })).toContain('Your Player');
  });
});
