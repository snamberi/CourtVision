import { readFileSync } from 'node:fs';
import { NBA_HISTORY_URL, parseNbaHistory } from '../../src/history/nbaHistoryData';
import { buildHistoricalLeague } from '../../src/history/historicalLeague';
import { rescaleToOverall } from '../../src/history/realPlayers';
import type { GameResult, TeamBoxScore } from '../../src/simulation/boxscore';
import { teamGameInput } from '../../src/simulation/league';
import { simulateGame, type TeamInput } from '../../src/simulation/engine/game';
import { impactOverall } from '../../src/simulation/engine/impactPreview';
import { calculateOverall } from '../../src/simulation/engine/overall';
import type { PlayerSeason, PositionSuitability } from '../../src/simulation/types';

const fixtures = [
  { year: 2015, team: 'GSW', players: ['curryst01', 'thompkl01', 'greendr01', 'livinsh01'] },
  { year: 1995, team: 'CHI', players: ['jordami01', 'rodmade01', 'kerrst01', 'longllu01'] },
  { year: 2012, team: 'MIA', players: ['jamesle01', 'boshch01', 'battish01', 'chalmma01'] },
] as const;

const repeats = Number(process.argv[2] ?? 12);
const selected = fixtures.filter(fixture => !process.argv[3] || fixture.team === process.argv[3]);
if (!Number.isSafeInteger(repeats) || repeats < 2 || !selected.length) throw new Error('Use at least two seasons and optionally GSW, CHI, or MIA.');
const history = parseNbaHistory(readFileSync(`public/${NBA_HISTORY_URL}`));

const positions: (keyof PositionSuitability)[] = ['PG', 'SG', 'SF', 'PF', 'C'];
function position(player: PlayerSeason): keyof PositionSuitability {
  return positions.reduce((best, pos) => player.positions[pos] > player.positions[best] ? pos : best);
}

function possessions(box: TeamBoxScore): number {
  return Object.values(box.players).reduce((n, p) => n + p.fga + .44 * p.fta - p.oreb + p.tov, 0);
}

function summary(result: GameResult, team: string) {
  const isHome = result.homeTeamId === team;
  const us = isHome ? result.homeBox : result.awayBox;
  const them = isHome ? result.awayBox : result.homeBox;
  return { us, them, margin: us.points - them.points, possessions: (possessions(us) + possessions(them)) / 2 };
}

function playerTotals() {
  return { games: 0, min: 0, points: 0, rebounds: 0, ast: 0, stl: 0, blk: 0, fga: 0, fgm: 0, tpa: 0, tpm: 0, fta: 0 };
}

function prettyPlayer(total: ReturnType<typeof playerTotals>) {
  const gp = Math.max(1, total.games);
  return {
    games: total.games, mpg: total.min / gp, ppg: total.points / gp, rpg: total.rebounds / gp,
    apg: total.ast / gp, spg: total.stl / gp, bpg: total.blk / gp, threeAttempts: total.tpa / gp,
    fgPct: 100 * total.fgm / Math.max(1, total.fga), threePct: 100 * total.tpm / Math.max(1, total.tpa),
    trueShooting: 100 * total.points / Math.max(1, 2 * (total.fga + .44 * total.fta)),
  };
}

for (const fixture of selected) {
  const { league, extras } = buildHistoricalLeague(history, fixture.year, { realDevelopment: false, difficulty: 'normal' });
  const focal = teamGameInput(league, fixture.team);
  const tracked = fixture.players.map(id => {
    const player = focal.seasons.find(p => p.real?.id === id);
    if (!player) throw new Error(`Missing ${id} from ${fixture.team}`);
    return player;
  });
  const pool = [...league.teams.filter(t => t.teamId !== fixture.team).flatMap(t => t.seasons), ...extras.freeAgents]
    .filter(p => p.real)
    .map(p => ({ player: p, ovr: calculateOverall(p), position: position(p) }));
  const replacements = tracked.map(p => {
    const options = pool.filter(candidate => candidate.position === position(p))
      .sort((a, b) => Math.abs(a.ovr - 40) - Math.abs(b.ovr - 40) || a.player.playerId.localeCompare(b.player.playerId)).slice(0, 4);
    if (options.length < 2) throw new Error(`Need at least two same-position fringe players for ${p.playerId}`);
    return options.map(({ player, ovr }) => {
      const fringe = rescaleToOverall(player, 40);
      return {
        name: player.playerId, originalOvr: ovr, ovr: calculateOverall(fringe),
        team: {
          ...focal,
          seasons: focal.seasons.map(original => original === p ? {
            ...original, attributes: fringe.attributes, tendencies: fringe.tendencies, badges: fringe.badges,
            ballHandlerPriority: fringe.ballHandlerPriority,
            // The fringe player takes over the same rotation slot and matchup position.
            real: fringe.real,
          } : original),
        } satisfies TeamInput,
      };
    });
  });
  const schedule = league.schedule.filter(g => g.homeTeamId === fixture.team || g.awayTeamId === fixture.team);
  const teams = new Map(league.teams.map(t => [t.teamId, teamGameInput(league, t.teamId)]));
  const totals = [false, true].map(impactPreview => ({
    impactPreview, wins: Array.from({ length: repeats }, () => 0), points: 0, allowed: 0,
    players: tracked.map(player => ({ player, total: playerTotals() })),
  }));
  const counterfactuals = tracked.map(() => ({ added: 0, saved: 0, exposure: 0, samples: [] as { margin: number; exposure: number }[] }));
  for (let season = 0; season < repeats; season++) {
    for (const [index, game] of schedule.entries()) {
      const seed = 6919 + fixture.year * 8191 + season * 100003 + index * 797;
      const input = {
        home: teams.get(game.homeTeamId)!, away: teams.get(game.awayTeamId)!,
        settings: { ...league.settings, seed, injuriesEnabled: false, ratingBalance: 'calibrated-v1' as const },
        capture: 'box' as const, rules: league.rulesSettings,
      };
      for (const total of totals) {
        const result = simulateGame({ ...input, impactPreview: total.impactPreview });
        const outcome = summary(result, fixture.team);
        total.wins[season] += Number(outcome.margin > 0);
        total.points += outcome.us.points;
        total.allowed += outcome.them.points;
        for (const [i, { player, total: stats }] of total.players.entries()) {
          const line = outcome.us.players[player.playerId];
          if (!line?.minutes) continue;
          stats.games++;
          stats.min += line.minutes;
          stats.points += line.points; stats.rebounds += line.oreb + line.dreb; stats.ast += line.ast;
          stats.stl += line.stl; stats.blk += line.blk; stats.fga += line.fga; stats.fgm += line.fgm;
          stats.tpa += line.tpa; stats.tpm += line.tpm; stats.fta += line.fta;
          if (!total.impactPreview) continue;
          const choices = replacements[i];
          const alternate = choices[(season + index) % choices.length].team;
          const fallback = summary(simulateGame({ ...input, impactPreview: true,
            ...(game.homeTeamId === fixture.team ? { home: alternate } : { away: alternate }),
          }), fixture.team);
          const duration = Object.values(outcome.us.players).reduce((minutes, p) => minutes + p.minutes, 0) / 5;
          const exposure = outcome.possessions * (line.minutes / duration);
          const counterfactual = counterfactuals[i];
          counterfactual.added += outcome.us.points - fallback.us.points;
          counterfactual.saved += fallback.them.points - outcome.them.points;
          counterfactual.exposure += exposure;
          counterfactual.samples.push({ margin: outcome.margin - fallback.margin, exposure });
        }
      }
    }
  }
  const games = schedule.length * repeats;
  console.log(JSON.stringify({
    team: fixture.team, year: fixture.year, gamesPerSeason: schedule.length, repeats,
    records: totals.map(total => ({ wins: total.wins, meanWins: total.wins.reduce((sum, wins) => sum + wins, 0) / repeats,
      ppg: total.points / games, oppPpg: total.allowed / games })),
    players: tracked.map((player, index) => {
      const { added, saved, exposure, samples } = counterfactuals[index];
      const impact = 100 * (added + saved) / exposure;
      const error = Math.sqrt(samples.reduce((sum, sample) => sum + (sample.margin - impact * sample.exposure / 100) ** 2, 0)
        * samples.length / Math.max(1, samples.length - 1)) * 196 / exposure;
      return { player: player.playerId, currentOverall: calculateOverall(player), previewOverall: impactOverall(impact),
        impact, error, added: added * 100 / exposure, saved: saved * 100 / exposure,
        replacements: replacements[index].map(({ name, originalOvr, ovr }) => ({ name, originalOvr, ovr })),
        stats: totals.map(t => prettyPlayer(t.players[index].total)),
      };
    }),
  }));
}
