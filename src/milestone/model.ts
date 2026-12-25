import type { CareerSetup } from '../career/career';
import type { CareerPlayerBuild } from '../career/playerBuild';
import type { GameSettings } from '../simulation/types';
import type { HistoricalAttributeModel } from '../history/realPlayers';

export type Scope = 'game' | 'season' | 'playoffs' | 'career';
export type Unit = Scope | 'playoffGame' | 'series';
export type Operator = '>' | '>=' | '=' | '<' | '<=';

export const UNITS: Record<Unit, { label: string; scope: Scope }> = {
  game: { label: 'Single game', scope: 'game' },
  season: { label: 'Season', scope: 'season' },
  playoffs: { label: 'Playoff run', scope: 'playoffs' },
  playoffGame: { label: 'Playoff game', scope: 'playoffs' },
  series: { label: 'Playoff series', scope: 'playoffs' },
  career: { label: 'Career', scope: 'career' },
};
export const SCOPES: Scope[] = ['game', 'season', 'playoffs', 'career'];
export const OPERATORS: Operator[] = ['>=', '>', '=', '<=', '<'];

export interface Counts { games: number; seasons: number; careers: number }
export const emptyCounts = (): Counts => ({ games: 0, seasons: 0, careers: 0 });
export const HUNT_RECORD_STATS = { points: 'Points', rebounds: 'Rebounds', ast: 'Assists', stl: 'Steals', blk: 'Blocks', tpm: 'Threes' } as const;
export type HuntRecords = Partial<Record<keyof typeof HUNT_RECORD_STATS, { value: number; season: string; detail: string; playoff: boolean }>>;

export interface Condition { metric: string; op: Operator; value: number; minimum: number }
/** OR between groups, AND inside a group. Every condition in a group shares one observation. */
export interface HuntOpponent {
  player?: string;
  topFiveDefense?: boolean;
  away?: boolean;
  homeCourtAdvantage?: boolean;
}
export interface Milestone { id: number; unit: Unit; groups: Condition[][]; streak?: number; opponent?: HuntOpponent }
export const HUNT_ROTATIONS = {
  realistic: { label: 'Realistic (Default)', description: 'Original rotation', range: undefined, role: undefined },
  bench: { label: 'Bench player', description: '10–18 minutes', range: [10, 18], role: 'bench' },
  sixth: { label: 'Sixth man', description: '20–28 minutes', range: [20, 28], role: 'bench' },
  starter: { label: 'Starter', description: '30–34 minutes', range: [30, 34], role: 'starter' },
  superstar: { label: 'Superstar', description: '36–40 minutes', range: [36, 40], role: 'starter' },
  custom: { label: 'Custom', description: '1–48 minutes', range: undefined, role: undefined },
} as const;

export interface HuntPlayerTuning {
  rotation?: keyof typeof HUNT_ROTATIONS;
  customMinutes?: number;
  usage?: number;
  threePointVolume?: number;
  ignoreFatigue?: boolean;
}

export interface HuntCareerPlayer {
  name: string;
  season: string;
  teamId: string | null;
  build: CareerPlayerBuild;
  reconstructed?: boolean;
}

export interface HuntConfig {
  player: string;
  playerSource?: 'career';
  careerPlayer?: HuntCareerPlayer;
  endYear: number;
  seed: number;
  mode: 'independent' | 'combined';
  sample: 'first' | 'fixed';
  attempts: number;
  minutes: number | 'unlimited';
  continuous: boolean;
  resources: number;
  injuries: boolean;
  pace: 'realistic' | 'balanced' | 'arcade';
  difficulty: 'easy' | 'normal' | 'hard';
  seasonGames: number;
  performance?: 'streaks-v1' | 'historic-v2';
  ratingBalance?: GameSettings['ratingBalance'];
  attributeModel?: HistoricalAttributeModel;
  simulationDetail?: 'full' | 'fast';
  lightweight?: boolean;
  careerStart?: Partial<Omit<CareerSetup, 'teamId'>> & { teamId?: string };
  playerTuning?: HuntPlayerTuning;
  milestones: Milestone[];
  comparison?: HuntScenario;
  recordBook?: boolean;
}

export type HuntScenario = Pick<HuntConfig, 'player' | 'playerSource' | 'careerPlayer' | 'endYear' | 'careerStart' | 'playerTuning'>;

export function huntScenario({ player, playerSource, careerPlayer, endYear, careerStart, playerTuning }: HuntScenario): HuntScenario {
  return { player, playerSource, careerPlayer, endYear, careerStart, playerTuning };
}

interface Metric { id: string; label: string; min?: number; max?: number; integer?: boolean; sample?: 'games' | string }
export const COUNTING = [
  ['points', 'Points'], ['rebounds', 'Rebounds'], ['ast', 'Assists'], ['stl', 'Steals'], ['blk', 'Blocks'],
  ['tpm', 'Three-pointers made'], ['tpa', 'Three-point attempts'], ['fgm', 'Field goals made'], ['fga', 'Field-goal attempts'],
  ['ftm', 'Free throws made'], ['fta', 'Free-throw attempts'], ['minutes', 'Minutes'], ['tov', 'Turnovers'], ['pf', 'Personal fouls'],
  ['oreb', 'Offensive rebounds'], ['dreb', 'Defensive rebounds'], ['ba', 'Shots blocked against'], ['clutchPoints', 'Clutch points'],
] as const;
export const AWARDS = [
  ['mvp', 'MVP'], ['dpoy', 'Defensive Player of the Year'], ['mip', 'Most Improved Player'], ['roy', 'Rookie of the Year'],
  ['smoy', 'Sixth Man of the Year'], ['cpoy', 'Clutch Player of the Year'], ['hustle', 'Hustle Award'],
  ['teammate', 'Teammate of the Year'], ['scoringChamp', 'Scoring title'], ['reboundingChamp', 'Rebounding title'],
  ['assistsChamp', 'Assists leader'], ['stealsChamp', 'Steals leader'], ['blocksChamp', 'Blocks leader'],
  ['sharpshooter', 'Sharpshooter'], ['floorGeneral', 'Floor General'], ['paintScorer', 'Paint Scorer'], ['ironMan', 'Iron Man'],
  ['rookieDefender', 'Rookie Defender'], ['allLeague', 'All-NBA'], ['allDefense', 'All-Defensive'], ['allRookie', 'All-Rookie'],
  ['allStar', 'All-Star'], ['fmvp', 'Finals MVP'], ['champion', 'Championships'],
] as const;
export const RATE_STATS = [['fgPct', 'Field-goal %', 'fga'], ['tpPct', 'Three-point %', 'tpa'], ['ftPct', 'Free-throw %', 'fta'],
  ['tsPct', 'True shooting %', 'shotAttempts']] as const;
export const DOUBLES = [['doubleDoubles', 'Double-doubles'], ['tripleDoubles', 'Triple-doubles'],
  ['quadrupleDoubles', 'Quadruple-doubles'], ['quintupleDoubles', 'Quintuple-doubles']] as const;
export const HIGHS = [['gameHighPoints', 'Game-high points'], ['gameHighRebounds', 'Game-high rebounds'],
  ['gameHighAssists', 'Game-high assists'], ['gameHighSteals', 'Game-high steals'], ['gameHighBlocks', 'Game-high blocks']] as const;
export const FEATS = [['fiftyPointGames', '50-point games'], ['buzzerBeaters', 'Buzzer-beaters'],
  ['gameWinners', 'Game-winning shots'], ['games20', '20-point games'], ['best20Streak', 'Longest 20-point streak']] as const;
export const RANKS = [['points', 'Points'], ['rebounds', 'Rebounds'], ['assists', 'Assists'],
  ['steals', 'Steals'], ['blocks', 'Blocks'], ['threes', 'Three-pointers']] as const;

const count = (id: string, label: string, max?: number): Metric => ({ id, label, min: 0, max, integer: true });
const flag = (id: string, label: string) => count(id, label, 1);
const rates = RATE_STATS.map(([id, label, sample]): Metric => ({ id, label, sample, min: 0, max: id === 'tsPct' ? undefined : 100 }));
const counts = COUNTING.map(([id, label]): Metric => ({ id, label, min: 0, integer: id !== 'minutes' }));
const aggregate = [
  ...counts,
  ...COUNTING.map(([id, label]): Metric => ({ id: `avg.${id}`, label: `${label} per game`, sample: 'games', min: 0 })),
  ...rates, count('games', 'Games played'),
];
const game = [...counts, ...rates, ...DOUBLES.map(([id, label]) => flag(id, label)), flag('win', 'Team win'),
  { id: 'margin', label: 'Team point differential', integer: true },
  ...([['touches', 'Touches'], ['possessionsUsed', 'Possessions used'], ['rimAttempts', 'Rim attempts'], ['rimMakes', 'Rim makes'],
    ['midrangeAttempts', 'Midrange attempts'], ['midrangeMakes', 'Midrange makes']] as const).map(([id, label]) => count(id, label))];
const record = [count('wins', 'Team wins'), count('losses', 'Team losses'), { id: 'margin', label: 'Team point differential', integer: true }];
const postseason = [flag('champion', 'Championship'), flag('fmvp', 'Finals MVP')];
export const METRICS: Record<Unit, Metric[]> = {
  game,
  season: [...aggregate, ...record, ...[...DOUBLES, ...HIGHS, ...FEATS].map(([id, label]) => count(id, label)),
    ...AWARDS.map(([id, label]) => flag(id, label))],
  playoffs: [...aggregate, ...record, ...postseason, flag('undefeated', 'Undefeated championship run'), count('seriesWins', 'Series won')],
  playoffGame: game,
  series: [...aggregate, ...record, flag('win', 'Won the series'), flag('sweep', 'Won the series in a sweep')],
  career: [...aggregate, ...[...DOUBLES, ...HIGHS, ...FEATS].map(([id, label]) => count(id, label)),
    ...AWARDS.map(([id, label]) => count(id, label)), count('seasons', 'Seasons played'), count('age', 'Retirement age'),
    flag('hof', 'Hall of Fame qualification'), count('hofScore', 'Hall of Fame score'),
    ...RANKS.map(([id, label]): Metric => ({ id: `rank.${id}`, label: `All-time ${label.toLowerCase()} rank`, min: 1, integer: true }))],
};

const metricsById = Object.fromEntries(Object.entries(METRICS).map(([unit, fields]) =>
  [unit, new Map(fields.map(metric => [metric.id, metric]))])) as Record<Unit, Map<string, Metric>>;
export function metricFor(unit: Unit, id: string) { return metricsById[unit].get(id); }
export const defaultCondition = (): Condition => ({ metric: 'points', op: '>=', value: 40, minimum: 1 });
export const newMilestone = (id: number): Milestone => ({ id, unit: 'game', groups: [[defaultCondition()]] });

export function formatHuntRuntime(minutes: HuntConfig['minutes']) {
  if (minutes === 'unlimited') return 'No runtime limit';
  const [amount, unit] = minutes >= 60 && minutes % 60 === 0 ? [minutes / 60, 'hour'] : [minutes, 'minute'];
  return `${amount} ${unit}${amount === 1 ? '' : 's'}`;
}

export function describeMilestone(m: Milestone) {
  const conditions = m.groups.map(group => group.map(c => {
    const metric = metricFor(m.unit, c.metric);
    const sample = !metric?.sample ? '' : ` (min. ${c.minimum} ${metric.sample === 'games' ? 'games' : 'attempts'})`;
    return `${metric?.label ?? c.metric} ${c.op} ${c.value}${sample}`;
  }).join(' AND ')).join(' OR ');
  const opponent = [m.opponent?.player && `vs. ${m.opponent.player}`, m.opponent?.topFiveDefense && 'vs. a top-five defense',
    m.opponent?.away && 'away', m.opponent?.homeCourtAdvantage && 'opponent has home-court advantage'].filter(Boolean).join(' · ');
  return conditions + (m.streak && m.streak > 1 ? ` · ${m.streak} consecutive games` : '') + (opponent ? ` · ${opponent}` : '');
}

export function checkMilestone(m: Milestone, seasonGames: number): { error?: string; impossible: boolean } {
  if (!UNITS[m.unit] || !m.groups.length || m.groups.some(g => !g.length)) return { error: 'Add at least one supported condition.', impossible: false };
  const gameUnit = m.unit === 'game' || m.unit === 'playoffGame';
  if (m.streak !== undefined && (!gameUnit || !Number.isSafeInteger(m.streak) || m.streak < 1 || m.streak > 100))
    return { error: 'Use 1–100 consecutive games for a game milestone.', impossible: false };
  if (m.opponent && !gameUnit) return { error: 'Opponent filters require a game milestone.', impossible: false };
  if (m.opponent?.homeCourtAdvantage && m.unit !== 'playoffGame') return { error: 'Home-court advantage requires a playoff game milestone.', impossible: false };
  if (m.unit === 'game' && seasonGames && (m.streak ?? 1) > seasonGames) return { impossible: true };
  for (const c of m.groups.flat()) {
    if (!metricFor(m.unit, c.metric) || !OPERATORS.includes(c.op)) return { error: 'Choose a supported statistic and comparison.', impossible: false };
    if (!Number.isFinite(c.value) || !Number.isSafeInteger(c.minimum) || c.minimum < 1)
      return { error: 'Enter a finite threshold and a positive whole-number sample.', impossible: false };
  }
  const impossible = m.groups.every(group => {
    const bounds = new Map<string, { lo: number; hi: number; openLo: boolean; openHi: boolean }>();
    for (const c of group) {
      const metric = metricFor(m.unit, c.metric)!;
      const maxGames = m.unit === 'series' ? 7 : m.unit === 'season' && seasonGames > 0 ? seasonGames : Infinity;
      if (metric.sample === 'games' && c.minimum > maxGames) return true;
      const max = ['games', 'wins', 'losses'].includes(c.metric) ? maxGames : metric.max ?? Infinity;
      const b = bounds.get(c.metric) ?? { lo: metric.min ?? -Infinity, hi: max, openLo: false, openHi: false };
      if (c.op === '>' || c.op === '>=' || c.op === '=') {
        if (c.value >= b.lo) { b.openLo = c.op === '>' || (c.value === b.lo && b.openLo); b.lo = c.value; }
      }
      if (c.op === '<' || c.op === '<=' || c.op === '=') {
        if (c.value <= b.hi) { b.openHi = c.op === '<' || (c.value === b.hi && b.openHi); b.hi = c.value; }
      }
      bounds.set(c.metric, b);
    }
    return [...bounds].some(([id, b]) => {
      if (b.lo > b.hi || (b.lo === b.hi && (b.openLo || b.openHi))) return true;
      if (!metricFor(m.unit, id)?.integer) return false;
      return (b.openLo ? Math.floor(b.lo) + 1 : Math.ceil(b.lo)) > (b.openHi ? Math.ceil(b.hi) - 1 : Math.floor(b.hi));
    });
  });
  return { impossible };
}

export function planHunt(config: HuntConfig): { scope: Scope; ids: number[] }[] {
  const possible = config.milestones.filter(m => !checkMilestone(m, config.seasonGames).impossible);
  const scopeFor = (m: Milestone) => m.unit === 'game' && (m.streak ?? 1) > 1 ? 'season' : UNITS[m.unit].scope;
  const scopes = new Set(possible.map(scopeFor));
  if (config.mode === 'combined') {
    const scope = SCOPES.findLast(candidate => scopes.has(candidate));
    return scope && possible.length === config.milestones.length ? [{ scope, ids: possible.map(m => m.id) }] : [];
  }
  return SCOPES.filter(scope => scopes.has(scope) && !(scope === 'season' && scopes.has('playoffs'))).map(scope => ({
    scope,
    ids: possible.filter(m => scopeFor(m) === scope || (scope === 'playoffs' && scopeFor(m) === 'season')).map(m => m.id),
  }));
}
