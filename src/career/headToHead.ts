import type { PlayerStatLine } from '../simulation/boxscore';
import type { UniverseGame } from './universe';

export type MatchupStage = 'regular' | 'postseason';
const FIELDS = ['pts', 'reb', 'ast', 'stl', 'blk', 'fgm', 'fga'] as const;
type MatchupLine = Record<typeof FIELDS[number], number>;

export interface MatchupTotals {
  games: number;
  wins: number;
  player: MatchupLine;
  opponent: MatchupLine;
}

export interface CareerMatchup {
  opponentId: string;
  regular?: MatchupTotals;
  postseason?: MatchupTotals;
  series?: { won: number; lost: number };
  best?: { player: number; opponent: number; score: string; stage?: string };
}

const zeroLine = (): MatchupLine => ({ pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, fgm: 0, fga: 0 });
const emptyMatchup = (): MatchupTotals => ({ games: 0, wins: 0, player: zeroLine(), opponent: zeroLine() });

function addLine(total: MatchupLine, line: PlayerStatLine) {
  total.pts += line.points;
  total.reb += line.oreb + line.dreb;
  total.ast += line.ast;
  total.stl += line.stl;
  total.blk += line.blk;
  total.fgm += line.fgm;
  total.fga += line.fga;
}

/** Count box scores only when both players logged minutes on opposing teams. */
export function careerMatchups(games: readonly UniverseGame[], playerId: string): CareerMatchup[] {
  const byOpponent = new Map<string, CareerMatchup>();
  const seriesSeen = new Map<string, Set<string>>();
  for (const game of games) {
    const atHome = (game.home.players[playerId]?.minutes ?? 0) > 0;
    const team = atHome ? game.home : game.away;
    const opponent = atHome ? game.away : game.home;
    const player = team.players[playerId];
    if (!player || player.minutes <= 0) continue;
    const stage: MatchupStage = game.stage ? 'postseason' : 'regular';
    for (const line of Object.values(opponent.players)) {
      if (line.minutes <= 0 || line.playerId === playerId) continue;
      let row = byOpponent.get(line.playerId);
      if (!row) {
        row = { opponentId: line.playerId };
        byOpponent.set(line.playerId, row);
      }
      const totals = row[stage] ??= emptyMatchup();
      totals.games++;
      if (team.points > opponent.points) totals.wins++;
      addLine(totals.player, player);
      addLine(totals.opponent, line);
      if (!row.best || player.points > row.best.player) {
        row.best = { player: player.points, opponent: line.points, score: `${team.teamId} ${team.points}–${opponent.points} ${opponent.teamId}`, stage: game.stage };
      }
      if (game.series) {
        const seen = seriesSeen.get(game.series.id) ?? new Set<string>();
        if (!seen.has(line.playerId)) {
          const series = row.series ??= { won: 0, lost: 0 };
          if (game.series.winner === team.teamId) series.won++;
          else series.lost++;
          seen.add(line.playerId);
          seriesSeen.set(game.series.id, seen);
        }
      }
    }
  }
  return [...byOpponent.values()];
}

export function matchupTotals(row: CareerMatchup, stage: MatchupStage | 'all'): MatchupTotals | undefined {
  if (stage !== 'all') return row[stage];
  const { regular, postseason } = row;
  if (!regular || !postseason) return regular ?? postseason;
  const total = emptyMatchup();
  total.games = regular.games + postseason.games;
  total.wins = regular.wins + postseason.wins;
  for (const key of FIELDS) {
    total.player[key] = regular.player[key] + postseason.player[key];
    total.opponent[key] = regular.opponent[key] + postseason.opponent[key];
  }
  return total;
}

export interface CareerRival { opponentId: string; games: number; wins: number }

/** The opponents faced most often across seasons, ties broken by name. */
export function topRivals(seasons: readonly (readonly CareerMatchup[] | undefined)[], limit = 3): CareerRival[] {
  const totals = new Map<string, CareerRival>();
  for (const rows of seasons) for (const row of rows ?? []) {
    const games = (row.regular?.games ?? 0) + (row.postseason?.games ?? 0);
    if (!games) continue;
    const entry = totals.get(row.opponentId) ?? { opponentId: row.opponentId, games: 0, wins: 0 };
    entry.games += games;
    entry.wins += (row.regular?.wins ?? 0) + (row.postseason?.wins ?? 0);
    totals.set(row.opponentId, entry);
  }
  return [...totals.values()].sort((a, b) => b.games - a.games || a.opponentId.localeCompare(b.opponentId)).slice(0, limit);
}
