import { DEFAULT_GAME_SETTINGS, type GameSettings } from '../simulation/types';
import type { PlayerSeason } from '../simulation/types';
import type { GameResult, PlayerStatLine, TeamBoxScore } from '../simulation/boxscore';
import type { TeamInput } from '../simulation/engine/game';
import { simulateGame } from '../simulation/engine/game';
import { simulateBackgroundGame } from '../simulation/engine/backgroundGame';
import { defaultCoachTendencies, type CoachTendencies } from '../simulation/league';
import { defensiveFit, offensiveFit } from '../simulation/coachingSystems';
import { worldEra } from '../simulation/worldLeagues';
import { LEAGUE, school } from './schools';
import { collegePlayer, personOf } from './people';
import { LINE_SIZE, type CollegePlayer, type CollegeRun, type Defense, type Line, type Minutes, type Offense } from './types';

/*
 * Games are the real engine's: yours play every possession, the other schools' use its quick version (the same split
 * Career Mode makes), under the College Conference's own rules.
 */

const SETTINGS: GameSettings = { ...DEFAULT_GAME_SETTINGS, era: worldEra(LEAGUE, DEFAULT_GAME_SETTINGS.era), gamesPerSeason: LEAGUE.games, eraPace: 0.84, eraRules: false, /* Tired legs are the season's business here (Meters), not one game's. */ fatigueEnabled: false } as GameSettings;

export const OFFENSES: Record<Offense, { name: string; blurb: string; system: NonNullable<CoachTendencies['offensiveSystem']>; pace: number; three: number; /** What an ordinary team scores in `styleFit`, against the average of all five. */ usual: number }> = {
  balanced: { name: 'Balanced', blurb: 'A bit of everything.', system: 'balanced', pace: 50, three: 50, usual: 1.7 },
  space: { name: 'Pace and space', blurb: 'Run, spread the floor, shoot threes.', system: 'pace-space', pace: 72, three: 64, usual: -0.2 },
  motion: { name: 'Motion', blurb: 'Five men passing and cutting.', system: 'motion', pace: 46, three: 54, usual: 0 },
  pick: { name: 'Pick and roll', blurb: 'Your guards and a screener.', system: 'pick-roll', pace: 52, three: 52, usual: 0.7 },
  inside: { name: 'Inside first', blurb: 'Feed the post, own the glass.', system: 'post', pace: 38, three: 34, usual: -2 },
};
export const DEFENSES: Record<Defense, { name: string; blurb: string; scheme: NonNullable<CoachTendencies['defensiveScheme']>; usual: number }> = {
  man: { name: 'Man to man', blurb: 'Everyone guards his own.', scheme: 'man', usual: -0.8 },
  switch: { name: 'Switch all', blurb: 'Needs quick, long players.', scheme: 'switch', usual: -1.1 },
  zone: { name: 'Zone', blurb: 'Protects weak defenders.', scheme: 'zone', usual: 1.3 },
  press: { name: 'Press', blurb: 'Hunt steals, give up open shots.', scheme: 'pressure', usual: 1.1 },
  rim: { name: 'Guard the rim', blurb: 'Big men stay home.', scheme: 'drop', usual: -0.6 },
};
/** Minutes for the first ten men, adding up to 200. */
export const MINUTES: Record<Minutes, { name: string; blurb: string; plan: number[]; tired: number }> = {
  starters: { name: 'Ride the starters', blurb: 'Your best play 34 minutes and tire.', plan: [34, 33, 32, 30, 28, 16, 12, 9, 6, 0], tired: 6 },
  balanced: { name: 'Balanced', blurb: 'A normal rotation.', plan: [31, 30, 29, 27, 25, 20, 16, 13, 9, 0], tired: 4 },
  deep: { name: 'Deep bench', blurb: 'Fresh legs, and everyone grows.', plan: [26, 25, 24, 23, 22, 21, 19, 16, 14, 10], tired: 2 },
};

/** The best five that cover the floor: the best man left for each spot, in the order that leaves the best team. */
export function bestFive(roster: CollegePlayer[]): number[] {
  const left = [...roster].sort((a, b) => b.o - a.o || a.s - b.s), five: number[] = [];
  const order: Record<string, number> = { PG: 0, SG: 1, SF: 2, PF: 3, C: 4 }, at = new Map<number, number>();
  while (five.length < 5 && left.length) {
    // At most three guards and two big men start.
    const groups = five.map(s => personOf(s).group), i = left.findIndex(p => { const g = personOf(p.s).group; return groups.filter(x => x === g).length < (g === 'guard' ? 3 : 2) || five.length + left.length <= 5; });
    const [p] = left.splice(Math.max(0, i), 1);
    five.push(p.s); at.set(p.s, order[personOf(p.s).pos]);
  }
  return five.sort((a, b) => at.get(a)! - at.get(b)! || personOf(a).height - personOf(b).height);
}
/** Who plays, starters first: your own five when it still stands. */
export function rotation(roster: CollegePlayer[], start?: number[]): CollegePlayer[] {
  const own = start?.length === 5 && start.every(s => roster.some(p => p.s === s)) ? start : bestFive(roster);
  const five = own.map(s => roster.find(p => p.s === s)!);
  return [...five, ...roster.filter(p => !own.includes(p.s)).sort((a, b) => b.o - a.o || a.s - b.s)];
}

const plainCoach = (off: Offense, def: Defense): CoachTendencies => ({ ...defaultCoachTendencies(), rotationDepth: 10, paceTendency: OFFENSES[off].pace, threePointFrequency: OFFENSES[off].three, offensiveSystem: OFFENSES[off].system, defensiveScheme: DEFENSES[def].scheme });
/** The other schools' defenses: their own habit, always the same. */
const HABIT: Defense[] = ['man', 'man', 'switch', 'man', 'zone', 'rim', 'rim', 'man', 'press', 'man', 'press', 'rim', 'man', 'man', 'zone', 'switch'];
export const defenseOf = (run: CollegeRun, at: number): Defense => (at === run.me ? run.plan.def : HABIT[at]);
export const offenseOf = (run: CollegeRun, at: number): Offense => (at === run.me ? run.plan.off : school(at).style);

/** Tonight's level of a skill group, a few points either way. */
const lift = <T extends object>(group: T, by: number): T => (by ? Object.fromEntries(Object.entries(group).map(([k, v]) => [k, typeof v === 'number' ? Math.max(15, Math.min(99, v + by)) : v])) as T : group);
/**
 * What your week shows on the floor, in rating points for everyone: chemistry and an offense that suits your players on
 * one end, drilled defense on the other, fresh legs on both. An ordinary team (60 on every meter) is at zero, as the
 * other schools always are.
 */
export function edges(run: CollegeRun): { off: number; def: number } {
  const m = run.meters, legs = (m.fit - 60) * 0.05, roster = run.rosters[run.me];
  return { off: (m.chem - 60) * 0.07 + legs + suits(roster, run.me, run.year, 'off', run.plan.off) * 0.5, def: (m.def - 60) * 0.12 + legs + suits(roster, run.me, run.year, 'def', run.plan.def) * 0.8 };
}
/** How much better a way of playing suits this roster than an ordinary one does: about -3 to 3. */
export function suits(roster: CollegePlayer[], at: number, year: number, key: 'off' | 'def', way: Offense | Defense): number {
  const ways = Object.entries(key === 'off' ? OFFENSES : DEFENSES).map(([id, w]) => ({ id, fit: styleFit(roster, at, year, { [key]: id } as { off: Offense }) - w.usual })), mean = ways.reduce((n, w) => n + w.fit, 0) / ways.length;
  return clamp(ways.find(w => w.id === way)!.fit - mean, -3, 3);
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** A school's team for tonight. */
export function teamInput(run: CollegeRun, at: number): TeamInput {
  const mine = at === run.me, edge = mine ? edges(run) : { off: 0, def: 0 }, men = rotation(run.rosters[at], mine ? run.plan.start : undefined).slice(0, 10);
  const plan = MINUTES[mine ? run.plan.mins : 'balanced'].plan, byLevel = men.slice(0, 5).map(p => p.o).sort((a, b) => b - a);
  const seasons = men.map((p, i): PlayerSeason => { const body = collegePlayer(p, at, run.year); return { ...body, attributes: { ...body.attributes, offense: lift(body.attributes.offense, edge.off), defense: lift(body.attributes.defense, edge.def) }, rotationRole: i < 5 ? 'starter' : 'bench', minutes: { mode: 'TARGET', target: i < 5 ? plan[byLevel.indexOf(p.o)] : plan[i] } }; });
  return { teamId: school(at).teamId, seasons, chemistry: 60, coach: plainCoach(offenseOf(run, at), defenseOf(run, at)) };
}

/** One game. `where`: 'home' for the first school's gym, 'neutral' in the tournament. */
export function play(run: CollegeRun, home: number, away: number, seed: number, neutral = false): GameResult {
  const input = { capture: 'box' as const, home: teamInput(run, home), away: teamInput(run, away), settings: { ...SETTINGS, seed, ...(neutral ? { homeCourtAdvantage: 0 } : {}) }, ...(neutral ? { isPlayoffs: true } : {}) };
  return home === run.me || away === run.me ? simulateGame(input) : simulateBackgroundGame({ ...input, capture: 'simulation' }, true).result;
}

const whole = Math.round;
const lineOf = (s: PlayerStatLine, started: boolean): Line => [1, started ? 1 : 0, whole(s.minutes), s.points, s.oreb + s.dreb, s.ast, s.stl, s.blk, s.fgm, s.fga, s.tpm, s.tpa, s.ftm, s.fta];
export const addLines = (a: Line | undefined, b: Line | undefined): Line | undefined => (!a ? b : !b ? a : a.map((v, i) => v + (b[i] ?? 0)));
export const emptyLine = (): Line => Array.from({ length: LINE_SIZE }, () => 0);

/** A roster with tonight's numbers added to its season lines. */
export function addBox(roster: CollegePlayer[], box: TeamBoxScore, starters: Set<string>): CollegePlayer[] {
  return roster.map(p => {
    const s = box.players[personOf(p.s).name];
    return s && s.minutes >= 0.5 ? { ...p, l: addLines(p.l, lineOf(s, starters.has(s.playerId))) } : p;
  });
}
export const startersOf = (run: CollegeRun, at: number) => new Set(rotation(run.rosters[at], at === run.me ? run.plan.start : undefined).slice(0, 5).map(p => personOf(p.s).name));

/** The best line of a game: points, then everything else. */
export function starOf(box: TeamBoxScore): PlayerStatLine | null {
  const score = (s: PlayerStatLine) => s.points + 0.7 * (s.oreb + s.dreb) + s.ast + 1.4 * (s.stl + s.blk) - 0.5 * (s.fga - s.fgm) - s.tov;
  return Object.values(box.players).sort((a, b) => score(b) - score(a))[0] ?? null;
}
export const perGame = (l: Line | undefined) => {
  const [gp, gs, min, pts, reb, ast, stl, blk, fgm, fga, tpm, tpa, ftm, fta] = l ?? emptyLine(), g = Math.max(1, gp);
  return { gp, gs, min: min / g, pts: pts / g, reb: reb / g, ast: ast / g, stl: stl / g, blk: blk / g, tpa: tpa / g, fg: fga ? fgm / fga : 0, tp: tpa ? tpm / tpa : 0, ft: fta ? ftm / fta : 0 };
};

const fits = new WeakMap<CollegePlayer[], Record<string, number>>();
/** How well your first eight suit a way of playing, 0 to 100, from the engine's own fit. */
export function styleFit(roster: CollegePlayer[], at: number, year: number, style: { off: Offense } | { def: Defense }): number {
  const key = 'off' in style ? style.off : style.def, known = fits.get(roster) ?? {};
  if (key in known) return known[key];
  fits.set(roster, known);
  const men = rotation(roster).slice(0, 8).map(p => collegePlayer(p, at, year)), all = roster.length ? men : [];
  const fit = (p: PlayerSeason) => ('off' in style ? offensiveFit(p, OFFENSES[style.off].system) : defensiveFit(p, DEFENSES[style.def].scheme));
  return known[key] = Math.round(all.reduce((n, p) => n + fit(p), 0) / Math.max(1, all.length));
}
