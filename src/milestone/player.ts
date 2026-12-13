import { buildHistoricalLeague, FIRST_START_YEAR, franchiseMapper, seedFor } from '../history/historicalLeague';
import { importableSeasons, importHistoricalPlayer } from '../history/importPlayer';
import { NBA_HISTORY_DATASET } from '../history/datasetInfo';
import type { NbaHistory } from '../history/nbaHistoryData';
import { buildRealPlayer } from '../history/realPlayers';
import { calculateOverall } from '../simulation/engine/overall';
import { computeAskingSalary, hasRosterRoom, movePlayerToTeam, signFreeAgent, waiveToFreeAgency, type GMLeagueExtras } from '../simulation/gm';
import { CAREER_PROGRESSION, findPlayer, replacePlayer } from '../career/career';
import { collectPlayerIds, uniquePlayerId } from '../simulation/playerIds';
import { generateSeasonSchedule, type League } from '../simulation/league';
import type { GameSettings, PlayerSeason } from '../simulation/types';
import { HUNT_ROTATIONS, type HuntConfig } from './model';

export function playerPreview(h: NbaHistory, id: string, end: number) {
  const player = h.byId.get(id);
  const version = player && importableSeasons(h, player).find(s => s.end === end);
  if (!player || !version || end - 1 < FIRST_START_YEAR) return;
  const seed = seedFor(h, player, end, [end - 1, end - 2, end]);
  const ratings = buildRealPlayer(seed, String(end - 1), version.team, version.age ?? 27, seed.rating.ovr, NBA_HISTORY_DATASET);
  return { player, version, ratings, overall: calculateOverall(ratings) };
}

export interface HuntWorld { league: League; extras: GMLeagueExtras; playerId: string; teamId: string; start: number; simulationDetail?: HuntConfig['simulationDetail']; lightweight?: boolean }

export function huntStartingTeams(h: NbaHistory, season: number) {
  return h.teams.filter(t => t.season === season + 1 && (t.league === 'NBA' || t.league === 'BAA'))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function huntOriginalTeam(h: NbaHistory, originalAbbr: string, season: number) {
  const teamId = franchiseMapper(h, season + 1).mapTeam(originalAbbr);
  return huntStartingTeams(h, season).find(team => team.abbr === teamId);
}

function recordedWorld(h: NbaHistory, config: HuntConfig) {
  const start = config.endYear - 1;
  const attributeModel = config.attributeModel ?? 'legacy';
  const { league, extras } = buildHistoricalLeague(h, start, { realDevelopment: false, difficulty: config.difficulty, attributeModel });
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
    }), playerId: fa.playerId } : importHistoricalPlayer(h, config.player, config.endYear, league, extras, stint.team, attributeModel);
    world = placed;
    team = world.league.teams.find(t => t.teamId === stint.team);
    player = team?.seasons.find(p => p.playerId === placed.playerId);
  }
  if (!team || !player) throw new Error('The selected NBA player could not be placed on their recorded team.');
  return { ...world, player, teamId: team.teamId };
}

function openRosterSpot(league: League, extras: GMLeagueExtras, teamId: string, playerId: string) {
  const team = league.teams.find(t => t.teamId === teamId);
  if (!team) throw new Error('Choose a starting team that played in the selected season.');
  if (!team.seasons.some(p => p.playerId === playerId) && !hasRosterRoom(team, extras.capSettings)) {
    const cut = [...team.seasons].sort((a, b) => calculateOverall(a) - calculateOverall(b))[0];
    return waiveToFreeAgency(league, extras, cut.playerId, teamId);
  }
  return { league, extras };
}

function placeInDifferentSeason(h: NbaHistory, config: HuntConfig, start: number, teamId: string, source: PlayerSeason) {
  let { league, extras } = buildHistoricalLeague(h, start, { realDevelopment: false, difficulty: config.difficulty, attributeModel: config.attributeModel ?? 'legacy' });
  const existing = [...league.teams.flatMap(t => t.seasons), ...extras.freeAgents].find(p => p.real?.id === config.player);
  if (existing) {
    const contracts = { ...extras.contracts };
    delete contracts[existing.playerId];
    league = { ...league, teams: league.teams.map(team => ({ ...team, seasons: team.seasons.filter(p => p.playerId !== existing.playerId) })) };
    extras = { ...extras, contracts, freeAgents: extras.freeAgents.filter(p => p.playerId !== existing.playerId) };
  }
  const playerId = uniquePlayerId(source.playerId, collectPlayerIds(league, extras));
  ({ league, extras } = openRosterSpot(league, extras, teamId, playerId));
  const player: PlayerSeason = {
    ...source, playerId, season: String(start), teamId: null,
    careerHistory: source.careerHistory?.filter(year => Number.parseInt(year.season, 10) < start),
    importedFrom: { season: config.endYear, realId: config.player },
    real: source.real ? { ...source.real, rating: { ...source.real.rating, startYear: start }, frames: [], appliedSeason: String(start), coverageEndYear: start,
      impact: source.real.impact ? { ...source.real.impact, season: String(start) } : undefined } : undefined,
  };
  const signed = signFreeAgent(league, { ...extras, freeAgencyOpen: true, freeAgents: [...extras.freeAgents, player] }, playerId, teamId,
    { annualSalary: computeAskingSalary(calculateOverall(player), extras.capSettings), yearsRemaining: 2, playerOption: false, teamOption: false });
  const historical = signed.league.historical;
  const removeFrom = <T extends { id: string }>(entries: Record<string, T[]>) => Object.fromEntries(Object.entries(entries)
    .map(([year, seeds]) => [year, seeds.filter(seed => seed.id !== config.player)]));
  return {
    league: historical ? { ...signed.league, historical: { ...historical, futureClasses: removeFrom(historical.futureClasses), futureDebuts: removeFrom(historical.futureDebuts) } } : signed.league,
    extras: { ...signed.extras, freeAgencyOpen: extras.freeAgencyOpen },
    playerId,
  };
}

function gameOverride(config: HuntConfig, playerId: string): GameSettings['playerGameOverride'] {
  const tune = config.playerTuning;
  if (!tune) return;
  const rotation = HUNT_ROTATIONS[tune.rotation ?? 'realistic'] ?? HUNT_ROTATIONS.realistic;
  const limit = (n: number | undefined, low: number, high: number, fallback: number) =>
    n != null && Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : fallback;
  const custom = Math.round(limit(tune.customMinutes, 1, 48, 36));
  const regulationMinutes = tune.rotation === 'custom' ? [custom, custom] as const : rotation.range;
  const usageMultiplier = limit(tune.usage, .25, 25, 1);
  const threePointMultiplier = limit(tune.threePointVolume, .25, 12, 1);
  if (regulationMinutes || usageMultiplier !== 1 || threePointMultiplier !== 1 || tune.ignoreFatigue) {
    return { playerId, regulationMinutes, rotationRole: rotation.role, usageMultiplier, threePointMultiplier, ignoreFatigue: tune.ignoreFatigue };
  }
}

export function prepareHunt(h: NbaHistory, config: HuntConfig): HuntWorld {
  const original = recordedWorld(h, config);
  const start = config.careerStart?.seasonYear ?? config.endYear - 1;
  const teamId = config.careerStart?.teamId ?? (start === config.endYear - 1 ? original.teamId : huntOriginalTeam(h, original.teamId, start)?.abbr);
  if (!teamId) throw new Error('The original franchise did not play in this era. Choose a starting team.');
  let { league, extras, playerId } = start === config.endYear - 1
    ? { league: original.league, extras: original.extras, playerId: original.player.playerId }
    : placeInDifferentSeason(h, config, start, teamId, original.player);
  if (start === config.endYear - 1 && teamId !== original.teamId) {
    ({ league, extras } = openRosterSpot(league, extras, teamId, playerId));
    ({ league, extras } = movePlayerToTeam(league, extras, playerId, teamId));
  }
  const age = config.careerStart?.age, progression = config.careerStart?.progression;
  if (age !== undefined || progression) {
    const found = findPlayer(league, extras, playerId);
    if (!found) throw new Error('The selected player could not be added to this league.');
    const player = found.player;
    const pickedAge = age != null && Number.isFinite(age) ? Math.max(18, Math.min(45, Math.round(age))) : player.age;
    ({ league, extras } = replacePlayer(league, extras, {
      ...player, age: pickedAge,
      ...(age != null && player.real ? { real: { ...player.real, frames: [] } } : {}),
      development: { ...player.development, progressionMultiplier: progression ? CAREER_PROGRESSION[progression] ?? 1 : undefined },
    }));
  }
  const games = config.seasonGames;
  return {
    extras, playerId, teamId, start, simulationDetail: config.simulationDetail, lightweight: config.lightweight,
    league: {
      ...league,
      settings: { ...league.settings, injuriesEnabled: config.injuries, pacePreset: config.pace,
        milestonePerformance: config.performance ?? 'classic', ratingBalance: config.ratingBalance ?? 'classic',
        playerGameOverride: gameOverride(config, playerId),
        ...(games ? { yearAccurate: false, gamesPerSeason: games } : {}) },
      schedule: games ? generateSeasonSchedule(league.teams.map(t => t.teamId), games) : league.schedule,
    },
  };
}
