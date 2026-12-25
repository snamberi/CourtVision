/* Bundle with Rolldown for Node. Each comparison uses the same player, matchups, and seeds. */
import { readFileSync } from 'node:fs';
import { NBA_HISTORY_URL, parseNbaHistory } from '../../src/history/nbaHistoryData';
import { prepareHunt } from '../../src/milestone/player';
import type { HuntConfig } from '../../src/milestone/model';
import { teamGameInput } from '../../src/simulation/league';
import { simulateGame } from '../../src/simulation/engine/game';
import { RNG } from '../../src/simulation/engine/rng';

const data = parseNbaHistory(readFileSync(`public/${NBA_HISTORY_URL}`));
const games = Number(process.argv[2] ?? 1_200);
const requested = process.argv.slice(3).filter(arg => !arg.startsWith('--'));
const versions = process.argv.includes('--historic-only') ? ['historic-v2'] as const : ['streaks-v1', 'historic-v2'] as const;
for (const [player, endYear] of [['curryst01', 2016], ['bryanko01', 2006], ['chambwi01', 1962]] as const) {
  if (requested.length && !requested.includes(player)) continue;
  const config: HuntConfig = {
    player, endYear, seed: 1201, mode: 'independent', sample: 'fixed', attempts: games, minutes: 15,
    continuous: false, resources: 1, injuries: true, pace: 'realistic', difficulty: 'normal', seasonGames: 0, milestones: [],
  };
  const { league, teamId, playerId } = prepareHunt(data, config);
  const schedule = league.schedule.filter(game => game.homeTeamId === teamId || game.awayTeamId === teamId);
  const teams = new Map(league.teams.map(team => [team.teamId, teamGameInput(league, team.teamId)]));
  const seeds = new RNG(config.seed + endYear);
  const fixtures = Array.from({ length: games }, () => {
    const seed = seeds.nextInt(2_000_000_000);
    const { homeTeamId, awayTeamId } = schedule[new RNG(seed).nextInt(schedule.length)];
    return { seed, home: teams.get(homeTeamId)!, away: teams.get(awayTeamId)! };
  });
  for (const version of versions) {
    const scoring: number[] = [];
    let maxAttemptSeed = 0;
    const totals = { points: 0, attempts: 0, threes: 0, minutes: 0, fgMade: 0, maxPoints: 0, maxAttempts: 0, maxMinutes: 0,
      points50: 0, points60: 0, points70: 0, attempts40: 0, attempts50: 0, attempts60: 0, threes20to25: 0, minutes40: 0, minutes44: 0 };
    for (const { home, away, seed } of fixtures) {
      const result = simulateGame({ home, away, capture: 'box', rules: league.rulesSettings,
        settings: { ...league.settings, seed, milestonePerformance: version, ratingBalance: 'classic' } });
      const line = result.homeBox.players[playerId] ?? result.awayBox.players[playerId];
      scoring.push(line.points);
      if (line.fga > totals.maxAttempts) maxAttemptSeed = seed;
      totals.points += line.points; totals.attempts += line.fga; totals.threes += line.tpa; totals.minutes += line.minutes; totals.fgMade += line.fgm;
      totals.maxPoints = Math.max(totals.maxPoints, line.points); totals.maxAttempts = Math.max(totals.maxAttempts, line.fga); totals.maxMinutes = Math.max(totals.maxMinutes, line.minutes);
      totals.points50 += Number(line.points >= 50); totals.points60 += Number(line.points >= 60); totals.points70 += Number(line.points >= 70);
      totals.attempts40 += Number(line.fga >= 40); totals.attempts50 += Number(line.fga >= 50); totals.attempts60 += Number(line.fga >= 60);
      totals.threes20to25 += Number(line.tpa >= 20 && line.tpa <= 25); totals.minutes40 += Number(line.minutes >= 40); totals.minutes44 += Number(line.minutes >= 44);
    }
    const { points, attempts, threes, minutes, fgMade, ...tail } = totals;
    console.log(JSON.stringify({ player, endYear, version, games, ppg: points / games, medianPoints: scoring.sort((a, b) => a - b)[Math.floor(games / 2)],
      fga: attempts / games, tpa: threes / games, mpg: minutes / games, fgPct: 100 * fgMade / Math.max(1, attempts), maxAttemptSeed, ...tail }));
  }
}
