import { readFileSync } from 'node:fs';
import { NBA_HISTORY_URL, parseNbaHistory, type HistSeasonRow } from '../../src/history/nbaHistoryData';
import { buildHistoricalLeague } from '../../src/history/historicalLeague';
import type { GameResult, TeamBoxScore } from '../../src/simulation/boxscore';
import { teamGameInput } from '../../src/simulation/league';
import { simulateGame, type TeamInput } from '../../src/simulation/engine/game';
import { historicalImpactOverall, type HistoricalRole } from '../../src/simulation/engine/impactPreview';
import { calculateOverall } from '../../src/simulation/engine/overall';
import type { PlayerSeason, PositionSuitability } from '../../src/simulation/types';

const fixtures = [
  { year: 2015, team: 'GSW', players: ['curryst01', 'thompkl01', 'greendr01', 'livinsh01'] },
  { year: 1995, team: 'CHI', players: ['jordami01', 'rodmade01', 'kerrst01', 'longllu01'] },
  { year: 2012, team: 'MIA', players: ['jamesle01', 'boshch01', 'battish01', 'chalmma01'] },
  { year: 2007, team: 'BOS', players: ['garneke01', 'piercpa01', 'allenra02', 'rondora01'] },
  { year: 2017, team: 'HOU', players: ['hardeja01', 'paulch01', 'capelca01', 'tuckepj01'] },
] as const;

const repeats = Number(process.argv[2] ?? 12);
const seedOffset = Number(process.argv[4] ?? 0);
const selected = fixtures.filter(fixture => process.argv[3] ? fixture.team === process.argv[3] : fixture.team !== 'BOS' && fixture.team !== 'HOU');
if (!Number.isSafeInteger(repeats) || repeats < 2 || !selected.length || !Number.isSafeInteger(seedOffset)) {
  throw new Error('Use at least two seasons, optionally GSW, CHI, MIA, BOS, or HOU, and an optional integer seed offset.');
}
const history = parseNbaHistory(readFileSync(`public/${NBA_HISTORY_URL}`));

function actualSeason(id: string, year: number): HistSeasonRow | undefined {
  const player = history.byId.get(id);
  const rows = player == null ? [] : (history.seasonsByPlayer.get(player.idx) ?? []).filter(r => r.season === year && r.league === 'NBA');
  return rows.find(r => r.isAggregate) ?? rows.sort((a, b) => (b.stats.mp ?? 0) - (a.stats.mp ?? 0))[0];
}

function buildHistoricalRoles(year: number): Map<string, HistoricalRole> {
  const roles = new Map<string, HistoricalRole>();
  for (const player of history.players) {
    const row = actualSeason(player.id, year);
    if (!row || (row.stats.mp ?? 0) < 80 || row.stats.fga == null || row.stats.ast == null) continue;
    const { stats, adv } = row;
    const mp = stats.mp!, attempts = stats.fga ?? 0;
    const threes = stats.x3pa ?? 0, twos = attempts - threes;
    // Weak samples lean toward the ordinary engine and league shooting percentages.
    roles.set(player.id, {
      shotRate: Math.max(.09, (attempts + .4 * (stats.fta ?? 0) + 38) / (mp + 100)),
      assistRate: (row.stats.ast + 8) / (mp + 100),
      threeShare: stats.x3pa == null || attempts < 15 ? undefined : threes / attempts,
      twoAccuracy: stats.fg == null || twos <= 0 ? undefined : (stats.fg - (stats.x3p ?? 0) + 15) / (twos + 30),
      threeAccuracy: stats.x3p == null || threes <= 0 ? undefined : (stats.x3p + 7) / (threes + 20),
      offensiveReboundRate: adv?.orb_percent ?? undefined,
      defensiveReboundRate: adv?.drb_percent ?? undefined,
    });
  }
  return roles;
}

function historicalRotation(team: TeamInput, year: number, gamesPerTeam: number): TeamInput {
  const rotation = team.seasons.map(player => {
    const season = player.real && actualSeason(player.real.id, year);
    const games = season?.stats.g ?? 0;
    const minutes = season?.stats.mp ?? 0;
    return { player, games, minutes, starts: season?.stats.gs ?? 0 };
  }).sort((a, b) => b.starts - a.starts || b.minutes - a.minutes);
  const starters = rotation.slice(0, 5);
  const reserves = rotation.slice(5).sort((a, b) => b.minutes - a.minutes);
  const playing = [...starters, ...reserves.slice(0, 4)];
  return {
    ...team,
    rotationOrder: [...starters, ...reserves].map(p => p.player.playerId),
    seasons: rotation.map(entry => {
      const firstUnit = starters.includes(entry);
      const active = playing.includes(entry) && entry.games > 0;
      const target = Math.min(42, entry.minutes / Math.max(1, entry.games)) * (firstUnit ? 1 : .65 + .35 * entry.games / gamesPerTeam);
      return { ...entry.player, rotationRole: firstUnit ? 'starter' : 'bench',
        minutes: active ? { mode: 'TARGET', target } : { mode: 'AI', target: 0 } };
    }),
  };
}

function historicalRoleEvidence(row: HistSeasonRow): number {
  const defense = history.teamAwards.find(a => a.season === row.season && a.player === row.player && a.award === 'allDefense');
  const allStar = history.allStars.some(a => a.season === row.season && a.player === row.player && a.league === 'NBA');
  const rebounding = Math.max(0, Math.min(1.7, ((row.adv?.trb_percent ?? 0) - 16) * .17));
  return (defense?.rank === 1 ? 1.8 : defense?.rank === 2 ? 1 : 0) + rebounding + (allStar ? .65 : 0);
}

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
  const historicalRoles = buildHistoricalRoles(fixture.year + 1);
  const actualTeam = history.teams.find(t => t.season === fixture.year + 1 && t.abbr === fixture.team);
  const teams = new Map(league.teams.map(team => [team.teamId, teamGameInput(league, team.teamId)]));
  const gamesPerTeam = league.settings.gamesPerSeason ?? 82;
  const previewTeams = new Map([...teams].map(([id, team]) => [id, historicalRotation(team, fixture.year + 1, gamesPerTeam)]));
  const focal = previewTeams.get(fixture.team)!;
  const tracked = fixture.players.map(id => {
    const player = focal.seasons.find(p => p.real?.id === id);
    if (!player) throw new Error(`Missing ${id} from ${fixture.team}`);
    return player;
  });
  const pool = [...league.teams.filter(t => t.teamId !== fixture.team).flatMap(t => t.seasons), ...extras.freeAgents]
    .flatMap(player => {
      const real = player.real && actualSeason(player.real.id, fixture.year + 1);
      if (!real || real.adv?.bpm == null || (real.stats.mp ?? 0) < 250 || (real.stats.mp ?? 0) / Math.max(1, real.stats.g ?? 0) > 22) return [];
      return [{ player, bpm: real.adv.bpm, position: position(player) }];
    });
  const replacements = tracked.map(p => {
    const options = pool.filter(candidate => candidate.position === position(p))
      .sort((a, b) => Math.abs(a.bpm + 2) - Math.abs(b.bpm + 2) || a.player.playerId.localeCompare(b.player.playerId)).slice(0, 4);
    if (options.length < 2) throw new Error(`Need at least two same-position fringe players for ${p.playerId}`);
    return options.map(({ player: fringe, bpm }) => {
      return {
        name: fringe.playerId, bpm,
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
  const totals = [false, true].map(impactPreview => ({
    impactPreview, wins: Array.from({ length: repeats }, () => 0), points: 0, allowed: 0,
    players: tracked.map(player => ({ player, total: playerTotals() })),
  }));
  const counterfactuals = tracked.map(() => ({ added: 0, saved: 0, exposure: 0, samples: [] as { margin: number; exposure: number }[] }));
  for (let season = 0; season < repeats; season++) {
    for (const [index, game] of schedule.entries()) {
      const seed = seedOffset + 6919 + fixture.year * 8191 + season * 100003 + index * 797;
      const input = {
        home: teams.get(game.homeTeamId)!, away: teams.get(game.awayTeamId)!,
        settings: { ...league.settings, seed, injuriesEnabled: false, ratingBalance: 'calibrated-v1' as const },
        capture: 'box' as const, rules: league.rulesSettings,
      };
      for (const total of totals) {
        const preview = total.impactPreview ? { ...input, home: previewTeams.get(game.homeTeamId)!, away: previewTeams.get(game.awayTeamId)! } : input;
        const result = simulateGame({ ...preview, impactPreview: total.impactPreview, historicalRoles });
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
          const fallback = summary(simulateGame({ ...preview, impactPreview: true, historicalRoles,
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
    team: fixture.team, year: fixture.year, gamesPerSeason: schedule.length, repeats, seedOffset,
    actualTeam: actualTeam && { wins: actualTeam.w, losses: actualTeam.l },
    records: totals.map(total => ({ wins: total.wins, meanWins: total.wins.reduce((sum, wins) => sum + wins, 0) / repeats,
      ppg: total.points / games, oppPpg: total.allowed / games })),
    players: tracked.map((player, index) => {
      const { added, saved, exposure, samples } = counterfactuals[index];
      const impact = 100 * (added + saved) / exposure;
      const error = Math.sqrt(samples.reduce((sum, sample) => sum + (sample.margin - impact * sample.exposure / 100) ** 2, 0)
        * samples.length / Math.max(1, samples.length - 1)) * 196 / exposure;
      const row = actualSeason(player.real!.id, fixture.year + 1)!;
      const games = row.stats.g || 1;
      const bpm = row.adv?.bpm ?? null;
      const roleEvidence = historicalRoleEvidence(row);
      return { player: player.playerId, currentOverall: calculateOverall(player),
        previewOverall: historicalImpactOverall(impact, error, bpm, row.stats.mp ?? 0, roleEvidence), bpm, roleEvidence,
        actual: { ppg: (row.stats.pts ?? 0) / games, rpg: (row.stats.trb ?? 0) / games, apg: (row.stats.ast ?? 0) / games,
          mpg: (row.stats.mp ?? 0) / games, threeAttempts: (row.stats.x3pa ?? 0) / games },
        impact, error, added: added * 100 / exposure, saved: saved * 100 / exposure,
        replacements: replacements[index].map(({ name, bpm }) => ({ name, bpm })),
        stats: totals.map(t => prettyPlayer(t.players[index].total)),
      };
    }),
  }));
}
