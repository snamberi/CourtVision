import type { GameResult, PlayerStatLine } from '../simulation/boxscore';
import type { SeasonStatTotals } from '../simulation/types';
import { AWARDS, COUNTING, DOUBLES, FEATS, HIGHS, RATE_STATS, metricFor, type Condition, type Milestone, type Operator, type Unit } from './model';

export interface Observation {
  unit: Unit;
  key: string;
  season: string;
  team: string;
  detail: string;
  stats: Record<string, number>;
  opponent?: { players: string[]; topFiveDefense: boolean; away: boolean; homeCourtAdvantage?: boolean };
}
export interface Match { observation: Observation; distance: number; success: boolean; streak?: number }

function matches(actual: number, op: Operator, target: number) {
  switch (op) {
    case '>': return actual > target;
    case '>=': return actual >= target;
    case '=': return Math.abs(actual - target) <= 1e-9;
    case '<': return actual < target;
    case '<=': return actual <= target;
  }
}

export function conditionPasses(unit: Unit, condition: Condition, observation: Observation) {
  const metric = metricFor(unit, condition.metric);
  const value = observation.stats[condition.metric];
  if (!metric || !Number.isFinite(value) || (metric.sample && (observation.stats[metric.sample] ?? 0) < condition.minimum)) return undefined;
  return matches(value, condition.op, condition.value);
}

export function evaluate(milestone: Milestone, observation: Observation): Match | undefined {
  if (milestone.unit !== observation.unit) return undefined;
  const filter = milestone.opponent;
  const opponentName = filter?.player?.trim().toLowerCase();
  if (opponentName && !observation.opponent?.players.some(name => name.toLowerCase() === opponentName)) return undefined;
  if (filter?.topFiveDefense && !observation.opponent?.topFiveDefense) return undefined;
  if (filter?.away && !observation.opponent?.away) return undefined;
  if (filter?.homeCourtAdvantage && !observation.opponent?.homeCourtAdvantage) return undefined;
  let distance = Infinity;
  for (const group of milestone.groups) {
    let gap = 0;
    for (const condition of group) {
      const pass = conditionPasses(milestone.unit, condition, observation);
      const value = observation.stats[condition.metric];
      if (pass === undefined) {
        gap = Infinity;
        break;
      }
      if (!pass) gap += Math.max(1e-6, Math.abs(value - condition.value) / Math.max(1, Math.abs(condition.value)));
    }
    if (gap === 0) return { observation, distance: 0, success: true };
    distance = Math.min(distance, gap);
  }
  return Number.isFinite(distance) ? { observation, distance, success: false } : undefined;
}

const monotonic = new Set<string>([...COUNTING.map(([id]) => id), ...DOUBLES.map(([id]) => id), 'games', 'seasons']);
const permanent = new Set<string>([...monotonic, ...AWARDS.map(([id]) => id), ...FEATS.map(([id]) => id), ...HIGHS.map(([id]) => id)]);

/** These branches cannot flip from a success to a failure after another game. */
export function permanentCareerGoal(milestone: Milestone): Milestone {
  return { ...milestone, groups: milestone.groups.filter(group => group.every(condition =>
    permanent.has(condition.metric) && (condition.op === '>' || condition.op === '>='))) };
}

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

const rateById = new Map<string, string>(RATE_STATS.map(([id, , attempts]) => [id, attempts]));
const minDoubleCategories = new Map<string, number>(DOUBLES.map(([id], index) => [id, index + 2]));

export function numbersFor(line: PlayerStatLine | SeasonStatTotals, games?: number, required?: ReadonlySet<string>) {
  if (required) {
    const stats: Record<string, number> = {};
    const read = (key: string) => key === 'rebounds' ? line.oreb + line.dreb : key === 'shotAttempts' ? line.fga + line.fta
      : (line as Partial<SeasonStatTotals & PlayerStatLine>)[key as keyof SeasonStatTotals] as number | undefined;
    for (const key of required) {
      let value: number | undefined;
      const rate = rateById.get(key);
      const needed = minDoubleCategories.get(key);
      if (key === 'games') value = games;
      else if (key.startsWith('avg.')) {
        const total = read(key.slice(4));
        if (total !== undefined && games) value = total / games;
      } else if (rate) {
        const attempts = read(rate) ?? 0;
        if (attempts > 0) value = key === 'tsPct' ? 100 * line.points / (2 * (line.fga + 0.44 * line.fta))
          : 100 * (read(rate.replace('a', 'm')) ?? 0) / attempts;
      } else if (needed && games === undefined) {
        const categories = Number(line.points >= 10) + Number(line.oreb + line.dreb >= 10) + Number(line.ast >= 10) + Number(line.stl >= 10) + Number(line.blk >= 10);
        value = Number(categories >= needed);
      } else value = read(key);
      if (value !== undefined) stats[key] = value;
    }
    return stats;
  }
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
