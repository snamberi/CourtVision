/* Bundle with Rolldown for Node. Run with --cpu-prof to locate execution and GC costs. */
import { createHash } from 'node:crypto';
import { generateFullLeague } from '../../src/simulation/leagueGenerator';
import { simulateHuntAttempt } from '../../src/milestone/simulate';
import type { HuntWorld } from '../../src/milestone/player';
import type { Milestone, Scope, Unit } from '../../src/milestone/model';

const makeWorld = (teams: number, games: number): HuntWorld => {
  const { league, extras } = generateFullLeague(8192, teams, 12, games, '2026', { priorSeasons: false });
  league.settings.gamesPerSeason = games;
  const team = league.teams[0];
  team.seasons[0] = { ...team.seasons[0], age: 38 };
  return { league, extras, teamId: team.teamId, playerId: team.seasons[0].playerId, start: 2026,
    simulationDetail: 'fast' };
};
const goal = (id: number, unit: Unit, metric: string, value: number): Milestone => ({
  id, unit, groups: [[{ metric, op: '>=', value, minimum: 1 }]],
});

async function measure(name: string, world: HuntWorld, scope: Scope, runs: number, goals: Milestone[]) {
  const hash = createHash('sha256');
  const cpuStarted = process.cpuUsage();
  const started = performance.now();
  let games = 0;
  let seasons = 0;
  let careers = 0;
  for (let index = 0; index < runs; index++) {
    const result = await simulateHuntAttempt(world, scope, 23123 + index, goals);
    games += result.counts.games;
    seasons += result.counts.seasons;
    careers += result.counts.careers;
    hash.update(JSON.stringify(goals.map(goal => {
      const match = result.matches[goal.id];
      const metric = goal.groups[0][0].metric;
      return match && [match.distance, match.success, match.observation.key, match.observation.stats[metric]];
    })));
  }
  const seconds = (performance.now() - started) / 1000;
  const cpu = process.cpuUsage(cpuStarted);
  console.log(JSON.stringify({ name, runs, games, seasons, careers, seconds, cpuSeconds: (cpu.user + cpu.system) / 1_000_000,
    gamesPerSecond: games / seconds, checksum: hash.digest('hex') }));
}

const game = makeWorld(8, 14);
const season = makeWorld(30, 82);
const career = makeWorld(12, 20);
await simulateHuntAttempt(game, 'game', 556, [goal(1, 'game', 'points', 60)]);
await measure('games', game, 'game', 240, [goal(1, 'game', 'points', 60), goal(2, 'game', 'fgPct', 80)]);
await measure('seasons', season, 'season', 3, [goal(1, 'season', 'champion', 1), goal(2, 'season', 'mvp', 1), goal(3, 'season', 'avg.points', 30)]);
await measure('careers', career, 'career', 4,
  [goal(1, 'career', 'age', 45), goal(2, 'career', 'champion', 1), goal(3, 'career', 'points', 25_000), goal(4, 'game', 'points', 65)]);
