import { calculateOverall } from '../simulation/engine/overall';
import { RNG } from '../simulation/engine/rng';
import { generatePlayer } from '../simulation/leagueGenerator';
import { LEAGUE, school as schoolOf } from './schools';
import { WORLD_LEAGUES, worldOrigin, type WorldLeagueDef } from '../simulation/worldLeagues';
import { rescaleToOverall } from '../history/realPlayers';
import { homeOf } from '../simulation/hometown';
import { primaryPosition } from '../simulation/teamStatus';
import type { PlayerSeason } from '../simulation/types';
import type { CollegePlayer, Want } from './types';

/*
 * A player from his seed: always the same name, home town, position, body, look and kind of game. His level (overall
 * and potential) is all that is saved, and the skills are the seed's own skills brought to that level.
 */

/** A 32-bit hash: every dice roll of a run comes from one of these, so nothing random is ever saved. */
export function mix(...parts: (string | number)[]): number {
  let h = 2166136261;
  const key = parts.join('|');
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ (h >>> 15)) >>> 0;
}
export const dice = (...parts: (string | number)[]) => new RNG(mix(...parts));
/** One roll from 0 to 1. */
export const roll = (...parts: (string | number)[]) => mix(...parts) / 4294967296;
/** Seeds fit six letters of a save. */
export const MAX_SEED = 2_000_000_000;
/** Seeds from here up belong to players from clubs overseas, who only turn up on draft night. */
export const OVERSEAS_FROM = MAX_SEED, OVERSEAS_SEEDS = 170_000_000;
const ABROAD: WorldLeagueDef = { ...WORLD_LEAGUES.euro, mix: WORLD_LEAGUES.euro.mix.filter(([c]) => c !== 'USA') };

export type Pos = 'PG' | 'SG' | 'SF' | 'PF' | 'C';
export type Group = 'guard' | 'wing' | 'big';
export const groupOf = (pos: Pos): Group => (pos === 'PG' || pos === 'SG' ? 'guard' : pos === 'SF' ? 'wing' : 'big');
export const GROUP_NAME: Record<Group, string> = { guard: 'Guard', wing: 'Wing', big: 'Big man' };

export interface Person {
  seed: number; name: string; last: string; pos: Pos; group: Group; build: string; buildName: string;
  place: string; nation: string; height: number; number: number;
  /** What he cares about, most important first. */ wants: [Want, Want, Want];
  /** How soon he likes to decide: 0 early, 1 waits for signing day. */ slow: number;
  /** How much he likes to stay where he is, 0 to 1. */ loyal: number;
}
/** Point guards are rare among the builds and small forwards common: this evens it out. */
const SPOT: Record<Pos, number> = { PG: 2.6, SG: 0.95, SF: 0.58, PF: 1.05, C: 1.1 };
const WANT_ODDS: [Want, number][] = [['play', 24], ['win', 18], ['grow', 18], ['home', 16], ['name', 12], ['style', 12]];

const people = new Map<number, { person: Person; body: PlayerSeason }>();
function find(seed: number): { person: Person; body: PlayerSeason } {
  let known = people.get(seed);
  if (known) return known;
  const rng = new RNG(seed), origin = worldOrigin(seed >= OVERSEAS_FROM ? ABROAD : LEAGUE, rng, new Set());
  const body = generatePlayer(origin.name, '2026', null, 19, rng.nextInt(1000), rng, { origin, caliber: 50 });
  // Most builds can play two spots: one of them is his.
  const own = dice(seed, 'mind'), spots = (Object.entries(body.positions) as [Pos, number][]).filter(([, v]) => v >= 40);
  const pos = spots.length ? spots[own.weightedPick(spots.map(([at, v]) => v * v * SPOT[at]))][0] : primaryPosition(body) as Pos;
  body.positions = { ...body.positions, [pos]: Math.max(...Object.values(body.positions)) + 1 };
  const pool = [...WANT_ODDS], wants: Want[] = [];
  while (wants.length < 3) wants.push(...pool.splice(own.weightedPick(pool.map(w => w[1])), 1).map(w => w[0]));
  const words = origin.name.split(' ');
  known = { body, person: {
    seed, name: origin.name, last: words.slice(1).join(' ') || origin.name, pos, group: groupOf(pos), build: body.archetype ?? '', buildName: body.archetypeLabel ?? pos,
    place: homeOf(body)?.place ?? origin.nationality, nation: origin.nationality, height: body.attributes.physical.heightInches, number: body.jerseyNumber ?? 0,
    wants: wants as [Want, Want, Want], slow: own.next(), loyal: own.next(),
  } };
  if (people.size > 4000) people.clear();
  people.set(seed, known);
  return known;
}
export const personOf = (seed: number): Person => find(seed).person;
export const nameOf = (seed: number) => personOf(seed).name;

/** A new seed whose name nobody in `taken` has. */
export function newSeed(rng: RNG, taken: Set<string>, from = 0): number {
  for (let i = 0; ; i++) {
    const seed = from ? from + rng.nextInt(OVERSEAS_SEEDS) : 1 + rng.nextInt(MAX_SEED - 1), { name } = personOf(seed);
    if (!taken.has(name) || i > 60) { taken.add(name); return seed; }
  }
}

const built = new Map<string, { p: PlayerSeason; o: number }>();
/** The full player the game engine plays with, at a given level. */
export function playerAt(seed: number, overall: number, potential: number, season: string, teamId: string | null, age: number, college?: string): PlayerSeason {
  const target = Math.max(27, Math.min(97, Math.round(overall))), key = `${seed}|${target}`;
  let known = built.get(key);
  if (!known) {
    let p = rescaleToOverall(find(seed).body, target);
    // One raise adds little size to a big man, so the best of them take a few.
    for (let i = 0; i < 8 && calculateOverall(p) < target; i++) p = rescaleToOverall(p, target);
    known = { p, o: calculateOverall(p) };
    if (built.size > 4000) built.clear();
    built.set(key, known);
  }
  return { ...known.p, season, teamId, age, ...(college ? { college } : {}), development: { ...known.p.development, potential: Math.max(known.o, Math.min(99, Math.round(potential))) } };
}
export const engineOverall = (seed: number, overall: number) => calculateOverall(playerAt(seed, overall, 99, '2026', null, 20));
export const collegePlayer = (p: CollegePlayer, at: number, year: number): PlayerSeason =>
  playerAt(p.s, p.o / 10, p.p, String(year), schoolOf(at).teamId, 17 + p.y, schoolOf(at).short);
