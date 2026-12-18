import { conditionPasses, type Match } from './evaluate';
import { emptyCounts, planHunt, type Counts, type HuntConfig, type HuntRecords, type Scope } from './model';
import type { Attempt } from './simulate';

export interface RecordedMatch extends Match { attempt: number; scopeAttempt?: number; seed: number; scope: Scope; elapsed: number }
interface PairedCounts { attempts: number; both: number; primary: number; comparison: number }
interface MilestoneStatus {
  evaluated: number;
  eligible: number;
  successes: number;
  first?: RecordedMatch;
  best?: RecordedMatch;
  nextClosest?: RecordedMatch;
  latest?: RecordedMatch;
  conditions?: { checked: number; failed: number; onlyMiss: number }[][];
  paired?: PairedCounts;
}
export interface HuntState {
  version: 1;
  id: string;
  started: number;
  config: HuntConfig;
  attempts: number;
  counts: Counts;
  elapsed: number;
  nextLane: number;
  lanes: { scope: Scope; ids: number[]; attempts: number }[];
  milestones: Record<number, MilestoneStatus>;
  jointSuccesses: number;
  jointFirst?: Record<number, RecordedMatch>;
  records?: HuntRecords;
  comparisonRecords?: HuntRecords;
  jointPaired?: PairedCounts;
  reason?: 'achieved' | 'sample' | 'time' | 'stopped';
  /** History only: kept past the history limit, and your own name for the hunt. */
  pinned?: boolean;
  label?: string;
}
export interface Task { attempt: number; lane: number; ordinal: number; scope: Scope; seed: number; ids: number[] }
export const HARD_ATTEMPTS = 10_000_000;
export const HARD_MINUTES = 24 * 60;
export const attemptLimit = (config: HuntConfig) => config.continuous ? Infinity : Math.max(0, Math.min(HARD_ATTEMPTS, config.attempts));
export function runtimeLimit(config: HuntConfig) {
  if (config.minutes === 'unlimited') return Infinity;
  const minutes = Number.isFinite(config.minutes) ? config.minutes : HARD_MINUTES;
  return Math.max(1, Math.min(HARD_MINUTES, minutes)) * 60_000;
}

/** Worker count and pause/resume do not change a scope's sequence of seeds. */
function huntSeed(base: number, ordinal: number, scope: Scope): number {
  const salt = { game: 951, season: 2311, playoffs: 4603, career: 7177 }[scope];
  let n = (base ^ Math.imul(ordinal, 0x9e3779b1) ^ salt) >>> 0;
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) % 2_000_000_000;
}

export function newHunt(config: HuntConfig, id: string = crypto.randomUUID(), started = Date.now()): HuntState {
  if (config.comparison) config = { ...config, sample: 'fixed' };
  return {
    version: 1, id, started, config, attempts: 0, counts: emptyCounts(), elapsed: 0, nextLane: 0,
    lanes: planHunt(config).map(lane => ({ ...lane, attempts: 0 })),
    milestones: Object.fromEntries(config.milestones.map(m => [m.id, { evaluated: 0, eligible: 0, successes: 0 }])),
    jointSuccesses: 0,
  };
}

export function mergeHuntRecords(previous?: HuntRecords, current?: HuntRecords): HuntRecords | undefined {
  if (!current) return previous;
  const merged = { ...previous };
  for (const stat of Object.keys(current) as (keyof HuntRecords)[]) {
    const line = current[stat]!;
    if (line.value > (merged[stat]?.value ?? -1)) merged[stat] = line;
  }
  return merged;
}

function conditionCounts(state: MilestoneStatus, match: Match | undefined, milestone: HuntConfig['milestones'][number]) {
  if (!match) return state.conditions;
  return milestone.groups.map((group, g) => {
    const passed = group.map(condition => conditionPasses(milestone.unit, condition, match.observation));
    const misses = passed.filter(value => value !== true).length;
    return group.map((_, i) => {
      const old = state.conditions?.[g]?.[i] ?? { checked: 0, failed: 0, onlyMiss: 0 };
      return { checked: old.checked + Number(passed[i] !== undefined), failed: old.failed + Number(passed[i] === false),
        onlyMiss: old.onlyMiss + Number(passed[i] === false && misses === 1) };
    });
  });
}

function pairedCounts(previous: PairedCounts | undefined, a: boolean, b: boolean): PairedCounts {
  const old = previous ?? { attempts: 0, both: 0, primary: 0, comparison: 0 };
  return { attempts: old.attempts + 1, both: old.both + Number(a && b),
    primary: old.primary + Number(a && !b), comparison: old.comparison + Number(b && !a) };
}

function activeIds(state: HuntState, ids: number[]) {
  if (state.config.mode === 'combined' || state.config.sample === 'fixed') return ids;
  return ids.filter(id => !state.milestones[id].first);
}

export function nextTasks(state: HuntState, slots: number, outstanding: Iterable<Task> = []): Task[] {
  const tasks: Task[] = [];
  if (state.reason || !state.lanes.length) return tasks;
  const reservations = state.lanes.map(lane => lane.attempts);
  const cap = attemptLimit(state.config);
  let lane = state.nextLane;
  let attempt = state.attempts;
  for (const reserved of outstanding) {
    reservations[reserved.lane] = reserved.ordinal;
    lane = (reserved.lane + 1) % state.lanes.length;
    attempt = reserved.attempt;
  }
  let checked = 0;
  while (tasks.length < slots && attempt < cap && checked < state.lanes.length) {
    const index = lane;
    const { ids, scope } = state.lanes[index];
    lane = (lane + 1) % state.lanes.length;
    const active = activeIds(state, ids);
    if (!active.length) { checked++; continue; }
    checked = 0;
    const ordinal = ++reservations[index];
    tasks.push({ attempt: ++attempt, lane: index, ordinal, scope, seed: huntSeed(state.config.seed, ordinal, scope), ids: active });
  }
  return tasks;
}

/** Results are reduced in order even when workers finish out of order. */
export function acceptAttempt(state: HuntState, task: Task, result: Attempt, elapsed: number): HuntState {
  const milestones = { ...state.milestones };
  const joint: Record<number, RecordedMatch> = {};
  const record = (match: Match): RecordedMatch => ({ ...match, attempt: task.attempt, scopeAttempt: task.ordinal, seed: task.seed, scope: task.scope, elapsed });
  for (const id of activeIds(state, task.ids)) {
    const match = result.matches[id];
    const old = milestones[id];
    const recorded = match && record(match);
    const latest = result.latestMatches?.[id];
    const improved = recorded && (!old.best || recorded.distance < old.best.distance);
    const nextClosest = improved ? old.best : recorded && (!old.nextClosest || recorded.distance < old.nextClosest.distance)
      ? recorded : old.nextClosest;
    if (recorded?.success) joint[id] = recorded;
    const goal = state.config.milestones.find(m => m.id === id)!;
    milestones[id] = {
      evaluated: old.evaluated + 1, eligible: old.eligible + Number(!!match),
      successes: old.successes + Number(!!match?.success),
      first: old.first ?? (recorded?.success ? recorded : undefined),
      best: improved ? recorded : old.best,
      nextClosest,
      latest: latest && latest !== match ? record(latest) : recorded ?? old.latest,
      conditions: conditionCounts(old, match, goal),
      ...(result.comparison ? { paired: pairedCounts(old.paired, !!match?.success, !!result.comparison.matches[id]?.success) } : {}),
    };
  }
  const completedTogether = state.config.mode === 'combined' && Object.keys(joint).length === state.config.milestones.length;
  const next = {
    ...state, milestones, attempts: task.attempt, elapsed, records: mergeHuntRecords(state.records, result.records),
    comparisonRecords: mergeHuntRecords(state.comparisonRecords, result.comparison?.records),
    jointPaired: result.comparison && state.config.mode === 'combined' ? pairedCounts(state.jointPaired, completedTogether,
      state.config.milestones.every(m => result.comparison?.matches[m.id]?.success)) : state.jointPaired,
    counts: { games: state.counts.games + result.counts.games + (result.comparison?.counts.games ?? 0),
      seasons: state.counts.seasons + result.counts.seasons + (result.comparison?.counts.seasons ?? 0),
      careers: state.counts.careers + result.counts.careers + (result.comparison?.counts.careers ?? 0) },
    nextLane: (task.lane + 1) % state.lanes.length,
    lanes: state.lanes.map((lane, i) => i === task.lane ? { ...lane, attempts: task.ordinal } : lane),
    jointSuccesses: state.jointSuccesses + Number(completedTogether),
    jointFirst: state.jointFirst ?? (completedTogether ? joint : undefined),
  };
  if (state.config.sample === 'first') {
    const done = state.config.mode === 'combined' ? !!next.jointFirst : state.lanes.every(lane => lane.ids.every(id => milestones[id].first));
    if (done) return { ...next, reason: 'achieved' };
  }
  return next.attempts >= attemptLimit(state.config) ? { ...next, reason: 'sample' } : next;
}

/** Wilson interval for a fixed sample of attempts, including zero-success samples. */
export function rarity(successes: number, total: number) {
  if (total < 100) return;
  const rate = successes / total;
  const z = 1.96;
  const midpoint = (rate + z * z / (2 * total)) / (1 + z * z / total);
  const radius = z * Math.sqrt((rate * (1 - rate) + z * z / (4 * total)) / total) / (1 + z * z / total);
  return { rate, low: Math.max(0, midpoint - radius), high: Math.min(1, midpoint + radius) };
}

/** The goals a finished hunt never completed. In a combined hunt, goals that never happened even on their own come first;
 *  if each one happened alone but never together, all of them still count as missed. */
export function missedGoals(state: HuntState): number[] {
  const ids = state.config.milestones.map(m => m.id);
  if (state.config.mode === 'combined') {
    if (state.jointSuccesses > 0) return [];
    const never = ids.filter(id => !state.milestones[id]?.first);
    return never.length ? never : ids;
  }
  return ids.filter(id => !state.milestones[id]?.first);
}

/** Same player and settings, keeping only the goals you missed. Null when nothing was missed or every goal was. */
export function rerunMissedConfig(state: HuntState): HuntConfig | null {
  const missed = new Set(missedGoals(state));
  if (!missed.size || missed.size === state.config.milestones.length) return null;
  return { ...state.config, milestones: state.config.milestones.filter(m => missed.has(m.id)) };
}
