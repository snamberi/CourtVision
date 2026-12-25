import { readFileSync } from 'node:fs';
import { NBA_HISTORY_URL, parseNbaHistory, type HistSeasonRow } from '../../src/history/nbaHistoryData';
import { buildHistoricalLeague } from '../../src/history/historicalLeague';
import type { GameResult, TeamBoxScore } from '../../src/simulation/boxscore';
import { teamGameInput, type League } from '../../src/simulation/league';
import { generateFullLeague } from '../../src/simulation/leagueGenerator';
import { simulateGame } from '../../src/simulation/engine/game';
import { simulateBackgroundGame } from '../../src/simulation/engine/backgroundGame';
import { displayRating, gameOverall } from '../../src/simulation/engine/overall';
import type { PlayerSeason } from '../../src/simulation/types';

const seasons = [1995, 2012, 2015];
const extraSeasons = [2007, 2017];
const exampleIds = new Set(['curryst01', 'thompkl01', 'greendr01', 'livinsh01', 'jordami01', 'rodmade01',
  'kerrst01', 'longllu01', 'jamesle01', 'boshch01', 'battish01', 'chalmma01']);
const repeats = Number(process.argv[2] ?? 3);
const input = process.argv[3];
const selected = input == null || input === '--fast' ? seasons : [...seasons, ...extraSeasons].filter(year => year === Number(input));
if (!Number.isSafeInteger(repeats) || repeats < 1 || (!selected.length && input !== 'generated')) {
  throw new Error('Pass a positive repeat count and optionally 1995, 2007, 2012, 2015, 2017, or generated. Add --fast for the background engine.');
}
const fast = process.argv.includes('--fast');
const history = input === 'generated' ? undefined : parseNbaHistory(readFileSync(`public/${NBA_HISTORY_URL}`));

function seasonLine(player: PlayerSeason, end: number): HistSeasonRow | undefined {
  const id = player.real && history?.byId.get(player.real.id)?.idx;
  const rows = id == null ? [] : (history?.seasonsByPlayer.get(id) ?? []).filter(r => r.season === end && r.league === 'NBA');
  return rows.find(row => row.isAggregate) ?? rows.sort((a, b) => (b.stats.mp ?? 0) - (a.stats.mp ?? 0))[0];
}

function totals() {
  return { games: 0, minutes: 0, points: 0, rebounds: 0, assists: 0, threes: 0, steals: 0, blocks: 0, turnovers: 0 };
}
function rates(sum: ReturnType<typeof totals>) {
  const games = Math.max(1, sum.games);
  return { minutes: sum.minutes / games, points: sum.points / games, rebounds: sum.rebounds / games,
    assists: sum.assists / games, threes: sum.threes / games, steals: sum.steals / games,
    blocks: sum.blocks / games, turnovers: sum.turnovers / games };
}
const metrics = ['minutes', 'points', 'rebounds', 'assists', 'threes', 'steals', 'blocks', 'turnovers'] as const;

function audit(league: League, year: number) {
  const roster = league.teams.flatMap(team => team.seasons);
  const historicalRows = new Map(roster.map(player => [player.playerId, seasonLine(player, year + 1)]));
  const teams = new Map(league.teams.map(team => [team.teamId, teamGameInput(league, team.teamId)]));
  const versions = (['role-v3', 'role-v4'] as const).map(ratingBalance => ({
    ratingBalance, wins: new Map<string, number>(), players: new Map(roster.map(p => [p.playerId, totals()])), teamPoints: 0,
  }));
  const record = (version: typeof versions[number], box: TeamBoxScore) => {
    version.teamPoints += box.points;
    for (const line of Object.values(box.players)) {
      const sum = version.players.get(line.playerId);
      if (!sum || line.minutes <= 0) continue;
      sum.games++;
      sum.minutes += line.minutes; sum.points += line.points; sum.rebounds += line.oreb + line.dreb;
      sum.assists += line.ast; sum.threes += line.tpa;
      sum.steals += line.stl; sum.blocks += line.blk; sum.turnovers += line.tov;
    }
  };
  for (let run = 0; run < repeats; run++) for (const [i, game] of league.schedule.entries()) {
    const seed = 2300033 + year * 8191 + run * 100003 + i * 997;
    for (const version of versions) {
      const options = {
        home: teams.get(game.homeTeamId)!, away: teams.get(game.awayTeamId)!, capture: 'box' as const,
        rules: league.rulesSettings, settings: { ...league.settings, seed, injuriesEnabled: false, ratingBalance: version.ratingBalance },
      };
      const result: GameResult = fast ? simulateBackgroundGame(options, true).result : simulateGame(options);
      const winner = result.homeScore > result.awayScore ? result.homeTeamId : result.awayTeamId;
      version.wins.set(winner, (version.wins.get(winner) ?? 0) + 1);
      record(version, result.homeBox);
      record(version, result.awayBox);
    }
  }
  const errors = versions.map(() => totals());
  let compared = 0, ratingsMoved = 0;
  const players = roster.flatMap(player => {
    const overalls = versions.map(version => gameOverall(player, version.ratingBalance));
    if (overalls[0] !== overalls[1]) ratingsMoved++;
    if (!overalls.every(Number.isFinite)) throw new Error(`Invalid OVR for ${player.playerId}`);
    const lines = versions.map(version => version.players.get(player.playerId)!);
    const sims = lines.map(rates);
    const row = historicalRows.get(player.playerId);
    const actual = row && rates({ games: row.stats.g ?? 0, minutes: row.stats.mp ?? 0, points: row.stats.pts ?? 0,
      rebounds: row.stats.trb ?? 0, assists: row.stats.ast ?? 0, threes: row.stats.x3pa ?? 0,
      steals: row.stats.stl ?? 0, blocks: row.stats.blk ?? 0, turnovers: row.stats.tov ?? 0 });
    if (actual && (row?.stats.mp ?? 0) >= 400 && lines.every(line => line.games > 0)) {
      compared++;
      for (const [i, sim] of sims.entries()) for (const stat of metrics) errors[i][stat] += Math.abs(sim[stat] - actual[stat]);
    }
    return exampleIds.has(player.real?.id ?? '') ? [{ name: player.playerId, overalls: overalls.map(displayRating),
      specialtyGain: overalls[1] - overalls[0], sims, actual }] : [];
  });
  const results = league.teams.map(team => ({
    team: team.teamId, wins: versions.map(version => (version.wins.get(team.teamId) ?? 0) / repeats),
    actual: history?.teams.find(t => t.season === year + 1 && t.league === 'NBA' && t.abbr === team.teamId)?.w ?? undefined,
  }));
  const actualRecords = results.filter(result => result.actual != null);
  const teamWinError = versions.map((_, index) => actualRecords.reduce((sum, result) => sum + Math.abs(result.wins[index] - result.actual!), 0) / Math.max(1, actualRecords.length));
  console.log(JSON.stringify({
    year, engine: fast ? 'fast' : 'detailed', gamesPerVersion: repeats * league.schedule.length, roster: roster.length,
    ratingsMoved, compared, teamWinError,
    meanAbsoluteError: errors.map(version => Object.fromEntries(metrics.map(stat => [stat, version[stat] / Math.max(1, compared)]))),
    teamPoints: versions.map(version => version.teamPoints / (2 * league.schedule.length * repeats)),
    examples: results.filter(t => ['CHI', 'MIA', 'GSW', 'BOS', 'HOU'].includes(t.team)), players,
  }));
}

if (history) {
  for (const year of selected) audit(buildHistoricalLeague(history, year, { realDevelopment: false, difficulty: 'normal' }).league, year);
} else {
  audit(generateFullLeague(384, 30, 13, 24, '2025', { priorSeasons: false }).league, 2025);
}
