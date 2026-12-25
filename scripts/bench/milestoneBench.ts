/* Run through Rolldown with the Node platform. See docs/milestone-hunt.md. */
import { generateFullLeague } from '../../src/simulation/leagueGenerator';
import { simulateGame } from '../../src/simulation/engine/game';
import { autoPlayFromDraft, autoPlayToDraft } from '../../src/simulation/autoPlay';
import { DEFAULT_AWARD_SETTINGS } from '../../src/simulation/awards';

const gameLeague = generateFullLeague(381, 8, 12, 14, '2026', { priorSeasons: false });
const careerLeague = generateFullLeague(382, 4, 12, 6, '2026', { priorSeasons: false });
const playerId = careerLeague.league.teams[0].seasons[0].playerId;
careerLeague.league.teams[0].seasons[0] = { ...careerLeague.league.teams[0].seasons[0], age: 33 };
careerLeague.league.settings.gamesPerSeason = 6;
const mode = process.argv[2] ?? 'detailed';
const headless = mode === 'rapid';

function measure<T>(label: string, count: number, execute: (index: number) => T) {
  const start = performance.now();
  let last: T | undefined;
  for (let index = 0; index < count; index++) last = execute(index);
  console.log(JSON.stringify({ mode, scenario: label, count, meanMs: (performance.now() - start) / count, last }));
}

for (let i = 0; i < 30; i++) simulateGame({ home: gameLeague.league.teams[0], away: gameLeague.league.teams[1], settings: { ...gameLeague.league.settings, seed: i } });
measure('single game', 200, i => {
  const game = simulateGame({ home: gameLeague.league.teams[0], away: gameLeague.league.teams[(i % 7) + 1],
    settings: { ...gameLeague.league.settings, seed: i + 500 }, ...(headless ? { capture: 'box' as const } : {}) });
  return [game.homeScore, game.awayScore];
});
measure('8-team 14-game season plus playoffs and awards', 3, i => {
  let games = 0;
  autoPlayToDraft(gameLeague.league, gameLeague.extras, null, DEFAULT_AWARD_SETTINGS, 310 + i, season => {
    games = season.schedule.filter(g => g.played).length + (season.playoffBracket?.rounds.flat().reduce((sum, s) => sum + s.games.length, 0) ?? 0);
  }, headless);
  return games;
});
measure('4-team 6-game late-career timeline', 3, i => {
  let { league, extras } = careerLeague;
  let seasons = 0;
  while (!league.retiredPlayers?.some(record => record.playerId === playerId) && seasons < 35) {
    const seed = i * 10000 + seasons * 101 + 380;
    const half = autoPlayToDraft(league, extras, null, DEFAULT_AWARD_SETTINGS, seed, undefined, headless);
    ({ league, extras } = half.league.retiredPlayers?.some(record => record.playerId === playerId)
      ? half : autoPlayFromDraft(half.league, half.extras, null, seed, half.partial));
    seasons++;
  }
  return seasons;
});

if (process.argv.includes('--full')) {
  const nba = generateFullLeague(384, 30, 13, 82, '2026', { priorSeasons: false });
  measure('30-team 82-game season plus playoffs and awards', 1, () => {
    let games = 0;
    autoPlayToDraft(nba.league, nba.extras, null, DEFAULT_AWARD_SETTINGS, 698, season => {
      games = season.schedule.filter(g => g.played).length + (season.playoffBracket?.rounds.flat().reduce((sum, s) => sum + s.games.length, 0) ?? 0)
        + (season.playoffBracket?.playIn?.filter(g => g.result).length ?? 0);
    }, headless);
    return games;
  });
}
