import { readFileSync } from 'node:fs';
import { DEFAULT_AWARD_SETTINGS } from '../../src/simulation/awards';
import { autoPlayFromDraft, autoPlayToDraftAsync } from '../../src/simulation/autoPlay';
import { generateFullLeague } from '../../src/simulation/leagueGenerator';
import { simulateRoundPhased } from '../../src/simulation/league';
import { simulateBackgroundGame } from '../../src/simulation/engine/backgroundGame';
import { runEngineJob } from '../../src/workers/engineJob';
import { simulateCareerRound } from '../../src/workers/careerRound';
import { NBA_HISTORY_URL, parseNbaHistory } from '../../src/history/nbaHistoryData';
import { prepareHunt } from '../../src/milestone/player';
import { simulateGame, type SimulateGameOptions } from '../../src/simulation/engine/game';
import { teamGameInput } from '../../src/simulation/league';
import { RNG } from '../../src/simulation/engine/rng';

const scenario = process.argv[2] ?? 'games';
const fast = process.argv.includes('--fast');
const fixture = generateFullLeague(384, 30, 13, 82, '2025', { priorSeasons: false });

if (scenario === 'volume') {
  const history = parseNbaHistory(readFileSync(`public/${NBA_HISTORY_URL}`));
  const curry = history.players.find(p => p.displayName === 'Stephen Curry')!;
  const world = prepareHunt(history, { player: curry.id, endYear: 2016, seasonGames: 0, performance: 'streaks-v1',
    mode: 'independent', sample: 'first', attempts: 1200, minutes: 1, continuous: false, resources: 1,
    injuries: true, pace: 'realistic', difficulty: 'normal', seed: 789, milestones: [] });
  const choices = world.league.schedule.filter(g => g.homeTeamId === world.teamId || g.awayTeamId === world.teamId);
  const count = 1200;
  for (const rules of ['classic', 'streaks-v1'] as const) {
    let points = 0, threes = 0, rareVolume = 0, fifty = 0, close = 0, closeMinutes = 0;
    for (let index = 0; index < count; index++) {
      const seed = new RNG(index * 7919 + 1609).nextInt(2_000_000_000);
      const game = choices[new RNG(seed).nextInt(choices.length)];
      const box = simulateGame({ home: teamGameInput(world.league, game.homeTeamId), away: teamGameInput(world.league, game.awayTeamId),
        settings: { ...world.league.settings, seed, milestonePerformance: rules }, capture: 'box' });
      const line = box.homeBox.players[world.playerId] ?? box.awayBox.players[world.playerId];
      points += line.points;
      threes += line.tpa;
      if (line.tpa >= 20 && line.tpa <= 25) rareVolume++;
      if (line.points >= 50) fifty++;
      if (Math.abs(box.homeScore - box.awayScore) <= 10) { close++; closeMinutes += line.minutes; }
    }
    console.log(JSON.stringify({ rules, count, ppg: points / count, threeAttempts: threes / count, rareVolume, fifty, closeMinutes: closeMinutes / close }));
  }
} else if (scenario === 'games') {
  for (const sim of [(input: SimulateGameOptions) => runEngineJob(input, false), simulateBackgroundGame] as const) {
    const totals = { pts: 0, fga: 0, fgm: 0, tpa: 0, tpm: 0, fta: 0, reb: 0, ast: 0, tov: 0, stl: 0, blk: 0, homeWins: 0, betterWins: 0, unequal: 0 };
    const teams = fixture.league.teams;
    const quality = (team: typeof teams[number]) => team.seasons.reduce((sum, p) => sum + p.attributes.mental.basketballIQ, 0);
    const count = 450;
    for (let i = -30; i < 0; i++) sim({ home: teams[0], away: teams[1], settings: { ...fixture.league.settings, seed: i } });
    const started = performance.now();
    for (let i = 0; i < count; i++) {
      const home = teams[i % 30], away = teams[(i % 30 + Math.floor(i / 30) + 1) % 30];
      const { result } = sim({ home, away, settings: { ...fixture.league.settings, seed: 1000 + i } });
      const homeWon = result.homeScore > result.awayScore;
      const spread = quality(home) - quality(away);
      if (homeWon) totals.homeWins++;
      if (Math.abs(spread) >= 36) { totals.unequal++; if (homeWon === (spread > 0)) totals.betterWins++; }
      for (const box of [result.homeBox, result.awayBox]) for (const p of Object.values(box.players)) {
        totals.pts += p.points; totals.fga += p.fga; totals.fgm += p.fgm; totals.tpa += p.tpa; totals.tpm += p.tpm; totals.fta += p.fta;
        totals.reb += p.oreb + p.dreb; totals.ast += p.ast; totals.tov += p.tov; totals.stl += p.stl; totals.blk += p.blk;
      }
    }
    console.log(JSON.stringify({ model: sim === simulateBackgroundGame ? 'background' : 'detailed', count, meanMs: (performance.now() - started) / count,
      perTeam: Object.fromEntries(Object.entries(totals).slice(0, 11).map(([stat, value]) => [stat, value / (count * 2)])),
      homeWinRate: totals.homeWins / count, strongerWinRate: totals.betterWins / totals.unequal }));
  }
} else {
  const player = fixture.league.teams[0].seasons[0];
  const seasons = Number(process.argv[3] ?? 1);
  let { league, extras } = fixture;
  const started = performance.now();
  for (let index = 0; index < seasons; index++) {
    const seed = 698 + index * 381;
    const half = await autoPlayToDraftAsync(league, extras, null, DEFAULT_AWARD_SETTINGS, seed,
      (l, sd) => fast ? simulateCareerRound(l, sd, player.playerId)
        : simulateRoundPhased(l, sd, async inputs => inputs.map(input => runEngineJob(input, false))),
      false, completed => {
        const games = completed.schedule.filter(game => game.played && game.result);
        console.log(JSON.stringify({ mode: fast ? 'mixed' : 'detailed', season: index + 1, games: games.length,
          background: games.filter(game => game.result?.simulationDetail === 'background').length,
          elapsedMs: performance.now() - started }));
      });
    if (index + 1 < seasons) ({ league, extras } = autoPlayFromDraft(half.league, half.extras, null, seed, half.partial));
  }
  console.log(JSON.stringify({ mode: fast ? 'mixed' : 'detailed', seasons, totalMs: performance.now() - started }));
}
