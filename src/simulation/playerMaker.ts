import { rescaleToOverall } from '../history/realPlayers';
import { ARCHETYPES, archetypeByKey } from './archetypes';
import { OVERALL_OFFSET, calculateOverall, displayOverall, displayPotential } from './engine/overall';
import { RNG } from './engine/rng';
import type { DraftProspect, GMLeagueExtras } from './gm';
import type { League } from './league';
import { generatePlayer } from './leagueGenerator';
import { appendHistoryEvent } from './playerHistory';
import { collectPlayerIds, withUniquePlayerId } from './playerIds';
import type { Course, PlayerSeason, TeamId } from './types';

/*
 * God mode's player maker: a player from a short plan (a name, a position, a level). The plan is all that is saved for
 * a prospect who waits for a later draft, and the same plan always makes the same player. The tools that use it are in
 * godDraft.ts; what the season change needs is here, so that it stays small.
 */

export const POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C'] as const;
export type Pos = typeof POSITIONS[number];
export const POSITION_NAME: Record<Pos, string> = { PG: 'Point guard', SG: 'Shooting guard', SF: 'Small forward', PF: 'Power forward', C: 'Center' };
/** Levels as the pages show them. Above `NORMAL_TOP` a player's skills go past 99. */
export const LEVEL = { min: 10, max: 99, normalTop: 79 } as const;
export const HEIGHT = { min: 66, max: 92 } as const;
export const AGE = { min: 17, max: 42 } as const;

export interface PlayerPlan {
  name: string; pos: Pos; age: number;
  /** As the pages show them. */ overall: number; potential: number;
  /** The same seed gives the same skills, badges and body. */ seed: number;
  /** An archetype's key; left out, one that fits the position. */ style?: string;
  /** In inches; left out, what suits the position. */ height?: number;
  from?: string; college?: string; number?: number;
  /** Prospects only: scouts see less, or more, than he is. Left out, they see him right. */ scouts?: 'less' | 'more';
  /** What you set by hand, by path ("offense.threePoint", "shot.rim"). Everything else follows from the level and the style. */ set?: Record<string, number>;
  /** The level of what you didn't set, when what you did set moved his overall. */ base?: number;
  badges?: string[];
  /** How he turns out. Left out, he grows like everybody else. */ turn?: Turn;
  /** What you changed in it. */ path?: Partial<Path>;
}
/** A prospect who waits for his own draft. `year` is the season label his class carries. */
export type WaitingProspect = PlayerPlan & { year: string };
/** What god mode keeps about drafts to come. Only there while there is something to keep. */
export interface GodDraft {
  waiting?: WaitingProspect[];
  /** Whose pick lands where, both rounds: the original teams, before trades. */ order?: { year: string; teams: TeamId[] };
  /** A historical league rebuilds each real class on draft day, unless you changed this one. */ kept?: string;
}

/* ------------------------------------------------------------ every rating, by hand */

const ATTRIBUTES = ['physical', 'offense', 'defense', 'mental'], TENDENCIES = ['shot', 'passing', 'driving', 'role'];
/** Sets single ratings, measurements and tendencies, by path. */
export function withSet(p: PlayerSeason, set: Record<string, number> | undefined): PlayerSeason {
  if (!set || !Object.keys(set).length) return p;
  const attributes = { ...p.attributes } as unknown as Record<string, Record<string, number>>, tendencies = { ...p.tendencies } as unknown as Record<string, Record<string, number>>;
  for (const [path, value] of Object.entries(set)) {
    const [group, key] = path.split('.'), home = ATTRIBUTES.includes(group) ? attributes : TENDENCIES.includes(group) ? tendencies : null;
    if (path === 'ballDominance') (tendencies as unknown as { ballDominance: number }).ballDominance = value;
    else if (home && typeof home[group]?.[key] === 'number' && Number.isFinite(value)) home[group] = { ...home[group], [key]: Math.max(0, Math.min(path === 'physical.weightLbs' ? 400 : 199, value)) };
  }
  return { ...p, attributes: attributes as unknown as PlayerSeason['attributes'], tendencies: tendencies as unknown as PlayerSeason['tendencies'] };
}
/** The level for everything you didn't set that brings `make` to the overall you asked for, or as near as what you set allows. */
export function baseFor(overall: number, make: (base: number) => PlayerSeason): number {
  let low: number = LEVEL.min, high: number = LEVEL.max;
  while (low < high) { const mid = Math.floor((low + high) / 2); if (displayOverall(make(mid)) < overall) low = mid + 1; else high = mid; }
  return low > LEVEL.min && overall - displayOverall(make(low - 1)) < displayOverall(make(low)) - overall ? low - 1 : low;
}
/** Another overall for a plan. What you set by hand stays, and the rest of him moves. */
export function planAt(plan: PlayerPlan, overall: number): PlayerPlan {
  if (!plan.set) return { ...plan, overall, base: undefined };
  return settled({ ...plan, base: baseFor(overall, base => buildPlayer({ ...plan, base }, '2026', null)) });
}
/** A plan whose overall is what he really comes to, with everything set by hand counted. */
export function settled(plan: PlayerPlan): PlayerPlan {
  if (!plan.set || !Object.keys(plan.set).length) { const { set: _, base, ...rest } = plan; return { ...rest, overall: base ?? plan.overall }; }
  const next = { ...plan, base: plan.base ?? plan.overall }, overall = displayOverall(buildPlayer(next, '2026', null));
  return { ...next, overall, potential: Math.max(plan.potential, Math.min(LEVEL.max, overall)) };
}

/* ------------------------------------------------------------ how he turns out */

export const TURNS = ['expected', 'sure', 'steal', 'late', 'early', 'flash', 'bust'] as const;
export type Turn = typeof TURNS[number];
/** His road, in the numbers the pages show. */
export interface Path {
  /** The best he really gets. */ peak: number; /** How far off that can be, either way. 0: exactly that, whatever happens. */ give: number;
  shape: Course['shape']; /** The age his prime begins, and how many years it lasts. */ prime: number; lasts: number; /** Points lost a year after it. */ fall: number;
  ethic: number; injury: number;
}
const CALM = { give: 3, shape: 'even', prime: 26, lasts: 4, fall: 2, ethic: 60, injury: 30 } as const;
/** What each way of turning out means for a player of this level with this potential. */
export function roadOf(turn: Turn | undefined, overall: number, potential: number, age: number): Path {
  const room = Math.max(0, potential - overall), by = (prime: number, years: number) => age <= 28 ? Math.max(prime, age + years) : prime, 
    // Someone past the usual start of a prime still gets three good years.
    prime = by(CALM.prime, 2), road: Path = { ...CALM, prime, lasts: Math.max(CALM.lasts, age - prime + 3), peak: potential };
  switch (turn) {
    case 'sure': return { ...road, give: 0, prime: by(25, 2), lasts: road.lasts + 2, fall: 1, ethic: 85, injury: 5 };
    case 'steal': return { ...road, peak: Math.min(LEVEL.max, Math.max(potential + 4, Math.min(LEVEL.normalTop, potential + 12))), ethic: 80 };
    case 'late': return { ...road, shape: 'late', prime: Math.max(29, Math.min(38, age + 3)), lasts: 4, ethic: 75 };
    case 'early': return { ...road, shape: 'early', prime: by(23, 3), lasts: road.lasts + 3 };
    case 'flash': return { ...road, shape: 'early', prime: by(22, 2), lasts: 2, fall: 5, ethic: 40, injury: 60 };
    case 'bust': return { ...road, peak: overall + Math.round(room * 0.25), lasts: 3, ethic: 25, injury: 45 };
    default: return road;
  }
}
/** Writes his road into him. `seed` settles how far off his peak is. Without a turn he grows like everybody else. */
export function withTurn(p: PlayerSeason, turn: Turn | undefined, path: Partial<Path> | undefined, seed: number): PlayerSeason {
  const overall = displayOverall(p), road = { ...roadOf(turn, overall, displayPotential(p), p.age), ...path }, { course: _, ...was } = p.development;
  const body = { ...(turn || path?.ethic != null ? { workEthic: road.ethic } : {}), ...(turn || path?.injury != null ? { injuryRisk: road.injury } : {}),
    ...(turn || path?.prime != null ? { peakAge: road.prime } : {}), ...(turn || path?.lasts != null ? { primeLengthYears: road.lasts } : {}) };
  if (!turn) return { ...p, development: { ...was, ...body } };
  const off = Math.round((new RNG(seed ^ 0x2545f491).next() * 2 - 1) * road.give);
  const peak = Math.max(overall, Math.min(LEVEL.max, road.peak + off)) + OVERALL_OFFSET;
  return { ...p, development: { ...was, ...body, course: { peak, shape: road.shape, fall: road.fall, ...(road.give <= 0 ? { sure: true } : {}) } } };
}
/** A road read back from a player who has one, or null. */
export function turnOf(p: PlayerSeason): Path | null {
  const { course: c, peakAge: prime, primeLengthYears: lasts = 4, workEthic: ethic, injuryRisk: injury } = p.development;
  return c ? { peak: c.peak - OVERALL_OFFSET, give: c.sure ? 0 : 1, shape: c.shape, fall: c.fall, prime, lasts, ethic, injury } : null;
}

/* ------------------------------------------------------------ the player */

/** The styles that suit a position, best first. */
export const stylesFor = (pos: Pos) => ARCHETYPES.filter(a => a.positions[pos] >= 60 && a.positions[pos] >= Math.max(...Object.values(a.positions)) - 15).sort((a, b) => b.positions[pos] - a.positions[pos]);
const styleOf = (plan: PlayerPlan) => {
  if (plan.style && archetypeByKey(plan.style)) return plan.style;
  const fits = stylesFor(plan.pos), list = fits.length ? fits : ARCHETYPES;
  return list[new RNG(plan.seed ^ 0x5bd1e995).weightedPick(list.map(a => a.weight))].key;
};

const SKILLS = ['offense', 'defense', 'mental'] as const;
const BODY = ['speed', 'acceleration', 'agility', 'vertical', 'strength', 'stamina', 'durability', 'balance'] as const;
/** Every skill times `by`, up to `cap`. */
function lifted(p: PlayerSeason, by: number, cap: number): PlayerSeason {
  const up = (n: number) => Math.min(cap, Math.round(n * by)), attributes = { ...p.attributes, physical: { ...p.attributes.physical } };
  for (const g of SKILLS) (attributes as unknown as Record<string, unknown>)[g] = Object.fromEntries(Object.entries(p.attributes[g]).map(([k, v]) => [k, up(v as number)]));
  const phys = attributes.physical as unknown as Record<string, number>;
  for (const k of BODY) if (typeof phys[k] === 'number') phys[k] = up(phys[k]);
  return { ...p, attributes, highRatings: cap > 99 ? true : undefined };
}
/** The smallest `x` between `low` and `high` whose player reaches the level. */
function reach(level: number, low: number, high: number, steps: number, make: (x: number) => PlayerSeason): PlayerSeason {
  for (let i = 0; i < steps; i++) { const mid = (low + high) / 2; if (displayOverall(make(mid)) < level) low = mid; else high = mid; }
  return make(high);
}
const levelOf = (n: number) => Math.max(LEVEL.min, Math.min(LEVEL.max, Math.round(n)));
/** The same kind of player at another level. Up to the normal top his skills stay under 99. */
export function atLevel(p: PlayerSeason, overall: number): PlayerSeason {
  const level = levelOf(overall), normal = Math.min(level, LEVEL.normalTop);
  if (displayOverall(p) === level) return p;
  let next: PlayerSeason = { ...p, highRatings: undefined, overall: { ...p.overall, mode: 'AUTO', manualOverall: undefined } };
  // One raise moves a big man or a low skill only so far, so the far ones take a few.
  for (let i = 0; i < 8 && displayOverall(next) !== normal; i++) {
    const step = rescaleToOverall(next, normal, displayOverall);
    if (Math.abs(displayOverall(step) - normal) >= Math.abs(displayOverall(next) - normal)) break;
    next = step;
  }
  const from = next;
  if (level > displayOverall(next)) next = reach(normal, 1, 6, 12, by => lifted(from, by, 99));
  return level > displayOverall(next) ? reach(level, 1, 2.4, 11, by => lifted(from, by, 199)) : next;
}
/** His ceiling as the pages show it. Never below what he is today. */
export const withPotential = (p: PlayerSeason, potential: number): PlayerSeason => ({ ...p, development: { ...p.development, potential: Math.max(calculateOverall(p), levelOf(potential) + OVERALL_OFFSET) } });

/** What a position measures, give or take an inch. A style alone would make some point guards forwards. */
const TALL: Record<Pos, number> = { PG: 75, SG: 77, SF: 79, PF: 81, C: 83 };
/** The full player of a plan. */
export function buildPlayer(plan: PlayerPlan, season: string, teamId: TeamId | null): PlayerSeason {
  const style = styleOf(plan), words = plan.name.split(' ');
  const body = (caliber: number): PlayerSeason => {
    const p = generatePlayer(plan.name, season, teamId, plan.age, 0, new RNG(plan.seed), { caliber, archetype: style, origin: { name: plan.name, nationality: plan.from ?? 'USA', college: plan.college ?? null } });
    const best = Math.min(99, Math.max(...Object.values(p.positions)) + 1), phys = p.attributes.physical, height = plan.height ?? TALL[plan.pos] + plan.seed % 3 - 1, taller = height - phys.heightInches;
    p.positions = { ...Object.fromEntries(Object.entries(p.positions).map(([k, v]) => [k, Math.min(v, best - 1)])) as unknown as PlayerSeason['positions'], [plan.pos]: best };
    phys.heightInches = height; phys.wingspanInches += taller; phys.standingReachInches += Math.round(taller * 1.32);
    phys.weightLbs = Math.round(Math.max(150, 192 + (height - 75) * 7.5 + (phys.strength - 50) * 0.35));
    return p;
  };
  const level = plan.base ?? plan.overall, natural = atLevel(reach(Math.min(levelOf(level), LEVEL.normalTop), 12, 170, 9, body), level);
  const p: PlayerSeason = { ...withSet(natural, plan.set), ...(plan.badges ? { badges: plan.badges } : {}), source: 'user', firstName: words[0], lastName: words.slice(1).join(' '), ...(plan.number != null ? { jerseyNumber: plan.number } : {}) };
  return withTurn(withPotential(p, plan.potential), plan.turn, plan.path, plan.seed);
}

/** A made prospect, with what the scouts think of him. */
export const buildProspect = (plan: PlayerPlan, year: string): DraftProspect => scouted(appendHistoryEvent(buildPlayer(plan, year, null), 'created', 'Made in god mode', null), plan.scouts);
const MISS = 14;
export function scouted(p: PlayerSeason, scouts?: PlayerPlan['scouts']): DraftProspect {
  return { playerId: p.playerId, trueSeason: p, scoutedPotential: Math.max(40, Math.min(119, p.development.potential + (scouts === 'less' ? -MISS : scouts === 'more' ? MISS : 0))), scoutingAccuracy: scouts ? 0.5 : 0.95 };
}
/** What scouts think of him, read back: a miss of eight or more counts. */
export const scoutsSee = (p: DraftProspect): PlayerPlan['scouts'] => p.scoutedPotential <= p.trueSeason.development.potential - 8 ? 'less' : p.scoutedPotential >= p.trueSeason.development.potential + 8 ? 'more' : undefined;
export interface ProspectChange { /** Him as you changed him; the rest of these come on top. */ player?: PlayerSeason; overall?: number; potential?: number; age?: number; /** null: they see him right. */ scouts?: PlayerPlan['scouts'] | null }
/** Another level, age or reputation for a prospect. The rest of him stays. */
export function changedProspect(d: DraftProspect, to: ProspectChange): DraftProspect {
  const was = to.player ? { ...to.player, playerId: d.playerId } : d.trueSeason, old = d.trueSeason.development.potential;
  const sized = to.overall != null ? atLevel(was, to.overall) : was, aged = to.age != null ? { ...sized, age: Math.max(AGE.min, Math.min(AGE.max, Math.round(to.age))) } : sized;
  const next = withPotential(aged, to.potential ?? was.development.potential - OVERALL_OFFSET);
  if (to.scouts !== undefined && (to.scouts ?? undefined) !== scoutsSee(d)) return scouted(next, to.scouts ?? undefined);
  return { ...d, trueSeason: next, scoutedPotential: Math.max(40, Math.min(119, d.scoutedPotential + next.development.potential - old)) };
}

/* ------------------------------------------------------------ the season change */

/** The year a season label starts in ("2026", "2026-27"). */
const at = (label: string) => parseInt(label, 10);

/** Prospects who waited for this class join it, once. */
export function joinWaiting(league: League, extras: GMLeagueExtras, draftClass: DraftProspect[], year: string): DraftProspect[] {
  const mine = extras.godDraft?.waiting?.filter(w => at(w.year) <= at(year)) ?? [];
  if (!mine.length) return draftClass;
  const taken = collectPlayerIds(league, { ...extras, draftClass, godDraft: undefined });
  return [...draftClass, ...mine.map(w => { const p = buildProspect(w, year), trueSeason = withUniquePlayerId(p.trueSeason, taken); taken.add(trueSeason.playerId); return { ...p, playerId: trueSeason.playerId, trueSeason }; })];
}
/** Nothing in `god` that is past or empty. */
export function tidyGodDraft(god: GodDraft | undefined): GodDraft | undefined {
  if (!god) return undefined;
  const next: GodDraft = { ...(god.waiting?.length ? { waiting: god.waiting } : {}), ...(god.order ? { order: god.order } : {}), ...(god.kept ? { kept: god.kept } : {}) };
  return Object.keys(next).length ? next : undefined;
}
/** After `year`'s class is made: those who joined it are off the list. With `opened`, its order is used up too. */
export const withoutYear = (god: GodDraft | undefined, year: string, opened = false): GodDraft | undefined => tidyGodDraft(god && {
  ...god, waiting: god.waiting?.filter(w => at(w.year) > at(year)),
  ...(opened ? { order: god.order && at(god.order.year) > at(year) ? god.order : undefined, kept: undefined } : {}),
});
/** The order you set for this draft, or null when there is none or the league's teams have changed since. */
export function setOrderFor(league: League, extras: GMLeagueExtras, year: string): TeamId[] | null {
  const order = extras.godDraft?.order, n = league.teams.length;
  if (!order || order.year !== year || order.teams.length !== n * 2) return null;
  const ids = league.teams.map(t => t.teamId), whole = (list: TeamId[]) => new Set(list).size === n && ids.every(id => list.includes(id));
  return whole(order.teams.slice(0, n)) && whole(order.teams.slice(n)) ? order.teams : null;
}
