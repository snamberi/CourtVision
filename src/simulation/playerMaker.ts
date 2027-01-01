import { rescaleToOverall } from '../history/realPlayers';
import { ARCHETYPES, archetypeByKey } from './archetypes';
import { OVERALL_OFFSET, calculateOverall, displayOverall } from './engine/overall';
import { RNG } from './engine/rng';
import type { DraftProspect, GMLeagueExtras } from './gm';
import type { League } from './league';
import { generatePlayer } from './leagueGenerator';
import { appendHistoryEvent } from './playerHistory';
import { collectPlayerIds, withUniquePlayerId } from './playerIds';
import type { PlayerSeason, TeamId } from './types';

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
}
/** A prospect who waits for his own draft. `year` is the season label his class carries. */
export type WaitingProspect = PlayerPlan & { year: string };
/** What god mode keeps about drafts to come. Only there while there is something to keep. */
export interface GodDraft {
  waiting?: WaitingProspect[];
  /** Whose pick lands where, both rounds: the original teams, before trades. */ order?: { year: string; teams: TeamId[] };
  /** A historical league rebuilds each real class on draft day, unless you changed this one. */ kept?: string;
}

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
const withPotential = (p: PlayerSeason, potential: number): PlayerSeason => ({ ...p, development: { ...p.development, potential: Math.max(calculateOverall(p), levelOf(potential) + OVERALL_OFFSET) } });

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
  const p = atLevel(reach(Math.min(levelOf(plan.overall), LEVEL.normalTop), 12, 170, 9, body), plan.overall);
  return withPotential({ ...p, source: 'user', firstName: words[0], lastName: words.slice(1).join(' '), ...(plan.number != null ? { jerseyNumber: plan.number } : {}) }, plan.potential);
}

/** A made prospect, with what the scouts think of him. */
export const buildProspect = (plan: PlayerPlan, year: string): DraftProspect => scouted(appendHistoryEvent(buildPlayer(plan, year, null), 'created', 'Made in god mode', null), plan.scouts);
const MISS = 14;
export function scouted(p: PlayerSeason, scouts?: PlayerPlan['scouts']): DraftProspect {
  return { playerId: p.playerId, trueSeason: p, scoutedPotential: Math.max(40, Math.min(119, p.development.potential + (scouts === 'less' ? -MISS : scouts === 'more' ? MISS : 0))), scoutingAccuracy: scouts ? 0.5 : 0.95 };
}
/** What scouts think of him, read back: a miss of eight or more counts. */
export const scoutsSee = (p: DraftProspect): PlayerPlan['scouts'] => p.scoutedPotential <= p.trueSeason.development.potential - 8 ? 'less' : p.scoutedPotential >= p.trueSeason.development.potential + 8 ? 'more' : undefined;
export interface ProspectChange { overall?: number; potential?: number; age?: number; /** null: they see him right. */ scouts?: PlayerPlan['scouts'] | null }
/** Another level, age or reputation for a prospect. The rest of him stays. */
export function changedProspect(d: DraftProspect, to: ProspectChange): DraftProspect {
  const was = d.trueSeason, old = was.development.potential;
  const sized = to.overall != null ? atLevel(was, to.overall) : was, aged = to.age != null ? { ...sized, age: Math.max(AGE.min, Math.min(AGE.max, Math.round(to.age))) } : sized;
  const next = withPotential(aged, to.potential ?? old - OVERALL_OFFSET);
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
