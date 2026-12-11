import type { GameResult, PlayerStatLine } from '../simulation/boxscore';
import type { SeasonStatTotals } from '../simulation/types';
import { COUNTING, DOUBLES, RATE_STATS, metricFor, type Milestone, type Operator, type Unit } from './model';

export interface Observation {
  unit: Unit;
  key: string;
  season: string;
  team: string;
  detail: string;
  stats: Record<string, number>;
}
export interface Match { observation: Observation; distance: number; success: boolean }

function matches(actual: number, op: Operator, target: number) {
  switch (op) {
    case '>': return actual > target;
    case '>=': return actual >= target;
    case '=': return Math.abs(actual - target) <= 1e-9;
    case '<': return actual < target;
    case '<=': return actual <= target;
  }
}

export function evaluate(milestone: Milestone, observation: Observation): Match | undefined {
  if (milestone.unit !== observation.unit) return undefined;
  let distance = Infinity;
  for (const group of milestone.groups) {
    let gap = 0;
    for (const condition of group) {
      const metric = metricFor(milestone.unit, condition.metric);
      const value = observation.stats[condition.metric];
      if (!metric || !Number.isFinite(value)
        || (metric.sample && (observation.stats[metric.sample] ?? 0) < condition.minimum)) {
        gap = Infinity;
        break;
      }
      if (!matches(value, condition.op, condition.value)) gap += Math.max(1e-6, Math.abs(value - condition.value) / Math.max(1, Math.abs(condition.value)));
    }
    if (gap === 0) return { observation, distance: 0, success: true };
    distance = Math.min(distance, gap);
  }
  return Number.isFinite(distance) ? { observation, distance, success: false } : undefined;
}

const monotonic = new Set<string>([...COUNTING.map(([id]) => id), ...DOUBLES.map(([id]) => id), 'games', 'seasons']);

/** Once every branch exceeds an upper bound on a counting stat, no future season can recover it. */
export function cannotRecover(milestone: Milestone, stats: Record<string, number>) {
  return milestone.unit === 'career' && milestone.groups.every(group => group.some(condition => {
    if (!monotonic.has(condition.metric)) return false;
    const value = stats[condition.metric];
    if (condition.op === '<') return value >= condition.value;
    if (condition.op === '<=' || condition.op === '=') return value > condition.value + 1e-9;
    return false;
  }));
}

export function lineFor(game: GameResult, id: string): { line: PlayerStatLine; team: string; margin: number } | undefined {
  const home = game.homeBox.players[id];
  const line = home ?? game.awayBox.players[id];
  if (!line || line.minutes <= 0) return;
  return { line, team: home ? game.homeTeamId : game.awayTeamId,
    margin: (game.homeScore - game.awayScore) * (home ? 1 : -1) };
}

export function numbersFor(line: PlayerStatLine | SeasonStatTotals, games?: number) {
  const values: Record<string, number> = { ...line as SeasonStatTotals, rebounds: line.oreb + line.dreb, shotAttempts: line.fga + line.fta };
  delete values.playerId;
  delete values.turnoverBreakdown;
  for (const [id, , divisor] of RATE_STATS) {
    if (id === 'tsPct') { if (values[divisor] > 0) values[id] = 100 * line.points / (2 * (line.fga + 0.44 * line.fta)); }
    else if (values[divisor] > 0) values[id] = 100 * values[divisor.replace('a', 'm')] / values[divisor];
  }
  if (games !== undefined) {
    values.games = games;
    if (games > 0) for (const [id] of COUNTING) values[`avg.${id}`] = values[id] / games;
  } else {
    const doubles = [line.points, line.oreb + line.dreb, line.ast, line.stl, line.blk].filter(stat => stat >= 10).length;
    DOUBLES.forEach(([id], index) => { values[id] = Number(doubles >= index + 2); });
  }
  return values;
}
