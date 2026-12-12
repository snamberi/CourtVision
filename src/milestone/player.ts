import { buildHistoricalLeague, FIRST_START_YEAR, seedFor } from '../history/historicalLeague';
import { importableSeasons, importHistoricalPlayer } from '../history/importPlayer';
import { NBA_HISTORY_DATASET } from '../history/datasetInfo';
import type { NbaHistory } from '../history/nbaHistoryData';
import { buildRealPlayer } from '../history/realPlayers';
import { calculateOverall } from '../simulation/engine/overall';
import { computeAskingSalary, signFreeAgent, type GMLeagueExtras } from '../simulation/gm';
import { generateSeasonSchedule, type League } from '../simulation/league';
import type { HuntConfig } from './model';

export function playerPreview(h: NbaHistory, id: string, end: number) {
  const player = h.byId.get(id);
  const version = player && importableSeasons(h, player).find(s => s.end === end);
  if (!player || !version || end - 1 < FIRST_START_YEAR) return;
  const seed = seedFor(h, player, end, [end - 1, end - 2, end]);
  const ratings = buildRealPlayer(seed, String(end - 1), version.team, version.age ?? 27, seed.rating.ovr, NBA_HISTORY_DATASET);
  return { player, version, ratings, overall: calculateOverall(ratings) };
}

export interface HuntWorld { league: League; extras: GMLeagueExtras; playerId: string; teamId: string; start: number }

export function prepareHunt(h: NbaHistory, config: HuntConfig): HuntWorld {
  const start = config.endYear - 1;
  const { league, extras } = buildHistoricalLeague(h, start, { realDevelopment: false, difficulty: config.difficulty });
  let world = { league, extras };
  let team = league.teams.find(t => t.seasons.some(p => p.real?.id === config.player));
  let player = team?.seasons.find(p => p.real?.id === config.player);
  if (!player) {
    const fa = extras.freeAgents.find(p => p.real?.id === config.player);
    const stint = h.seasonsByPlayer.get(h.byId.get(config.player)?.idx ?? -1)
      ?.filter(row => row.season === config.endYear && row.league !== 'ABA' && !row.isAggregate).at(-1);
    if (!stint || !league.teams.some(t => t.teamId === stint.team)) throw new Error('This player version has no start-of-season team.');
    const placed = fa ? { ...signFreeAgent(league, extras, fa.playerId, stint.team, {
      annualSalary: computeAskingSalary(calculateOverall(fa), extras.capSettings), yearsRemaining: 1, playerOption: false, teamOption: false,
    }), playerId: fa.playerId } : importHistoricalPlayer(h, config.player, config.endYear, league, extras, stint.team);
    world = placed;
    team = world.league.teams.find(t => t.teamId === stint.team);
    player = team?.seasons.find(p => p.playerId === placed.playerId);
  }
  if (!team || !player) throw new Error('The selected NBA player could not be placed on their recorded team.');
  const games = config.seasonGames;
  return {
    ...world, playerId: player.playerId, teamId: team.teamId, start,
    league: {
      ...world.league,
      settings: { ...world.league.settings, injuriesEnabled: config.injuries, pacePreset: config.pace,
        milestonePerformance: config.performance ?? 'classic',
        ...(games ? { yearAccurate: false, gamesPerSeason: games } : {}) },
      schedule: games ? generateSeasonSchedule(world.league.teams.map(t => t.teamId), games) : world.league.schedule,
    },
  };
}
