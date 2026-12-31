import { dice, mix, nameOf, newSeed, OVERSEAS_FROM, personOf, playerAt, roll } from './people';
import { school } from './schools';
import type { CollegePlayer, CollegeRun, DraftEntry } from './types';
import { YEAR_NAME } from './types';
import { perGame } from './game';
import type { League } from '../simulation/league';
import type { DraftProspect, GMLeagueExtras } from '../simulation/gm';
import { generateDraftClass, pickDraftClassSize } from '../simulation/gm';
import { calculateOverall } from '../simulation/engine/overall';
import { collectPlayerIds } from '../simulation/playerIds';
import { upcomingDraftLabel } from '../simulation/draftSeason';
import { RNG } from '../simulation/engine/rng';

/*
 * Draft night, and sending the class to one of your Franchise leagues.
 */

/** What a scout pays for: mostly what he can become. */
export const draftValue = (o: number, p: number) => p * 0.65 + o / 10 * 0.35;
/** Players from clubs overseas, a third of every draft. */
export function overseas(run: Pick<CollegeRun, 'seed' | 'year'>): { s: number; o: number; p: number; y: 1 | 2 | 3 | 4 }[] {
  const rng = dice(run.seed, run.year, 'overseas'), taken = new Set<string>();
  return Array.from({ length: 22 }, (_, i) => {
    const p = Math.round(83 - i * 1.15 + (rng.next() * 2 - 1) * 5);
    return { s: newSeed(rng, taken, OVERSEAS_FROM), p, o: Math.round((p - 12 - rng.next() * 12) * 10), y: (1 + rng.nextInt(4)) as 1 | 2 | 3 | 4 };
  });
}
/** Chance he leaves early, by where he would go. */
const goOdds = (pick: number) => (pick <= 5 ? 0.92 : pick <= 14 ? 0.8 : pick <= 30 ? 0.56 : pick <= 45 ? 0.26 : pick <= 60 ? 0.1 : 0.02);

export interface Projection { s: number; pick: number; go: number }
/** Where every underclassman would be picked if he left now, and how likely he is to go. */
export function projections(run: CollegeRun): Map<number, Projection> {
  const everyone = [...run.rosters.flatMap(r => r.map(p => ({ s: p.s, v: draftValue(p.o, p.p), y: p.y, sure: p.y === 4 }))), ...overseas(run).map(p => ({ s: p.s, v: draftValue(p.o, p.p), y: 4 as const, sure: true }))].sort((a, b) => b.v - a.v);
  const out = new Map<number, Projection>();
  let ahead = 0;
  for (const p of everyone) {
    if (ahead > 80) break;
    const pick = Math.round(ahead) + 1, go = p.sure ? 1 : Math.max(0.01, Math.min(0.97, goOdds(pick) + (p.y === 3 ? 0.06 : p.y === 1 ? -0.05 : 0) - (personOf(p.s).loyal - 0.5) * 0.24));
    if (!p.sure) out.set(p.s, { s: p.s, pick, go });
    ahead += go;
  }
  return out;
}

/** Sixty picks. Teams don't all see it the same way, so the order wobbles a little. */
export function draftNight(run: CollegeRun, gone: { p: CollegePlayer; from: number }[]): DraftEntry[] {
  const pool: DraftEntry[] = [
    ...gone.map(({ p, from }) => ({ s: p.s, o: p.o, p: p.p, y: p.y, from, pick: 0, ...(p.l ? { l: p.l } : {}), ...(from === run.me ? { me: 1 as const } : {}) })),
    ...overseas(run).map(p => ({ s: p.s, o: p.o, p: p.p, y: p.y, from: -1, pick: 0 })),
  ];
  const look = (e: DraftEntry) => draftValue(e.o, e.p) + (roll(e.s, 'draft') - 0.5) * 5;
  pool.sort((a, b) => look(b) - look(a) || a.s - b.s);
  return pool.map((e, i) => ({ ...e, pick: i < 60 ? i + 1 : 0 })).filter(e => e.pick || e.me);
}
export const roundText = (pick: number) => (pick === 0 ? 'Not picked' : pick <= 30 ? `Round 1, pick ${pick}` : `Round 2, pick ${pick}`);
export const fromText = (e: DraftEntry) => (e.from < 0 ? personOf(e.s).nation : `${school(e.from).short}, ${YEAR_NAME[e.y].toLowerCase()}`);

// ---------------------------------------------------------------- into a Franchise league

/** Why a league can't take the class, or null when it can. */
export function classBlocked(league: League, extras: GMLeagueExtras): string | null {
  if (league.online) return 'Online leagues share one draft class.';
  if (league.historical) return 'This league drafts the real classes.';
  if (league.worldLeague) return 'Only NBA style leagues draft from college.';
  if (extras.draftDayOpen || !['preseason', 'regular_season'].includes(league.seasonPhase ?? 'regular_season')) return 'Send it before the playoffs start.';
  if (league.collegeClass === league.season) return 'It took a class this season.';
  return null;
}
/**
 * The class as the league's next draft: exactly the talent an ordinary class would have (same size, same ratings,
 * same scouting reports), with your players' names, looks, positions, schools and stats on it. The best on draft night
 * takes the best-looking place, so nobody gets a better draft by coaching, only a familiar one.
 */
export function franchiseClass(entries: DraftEntry[], league: League, extras: GMLeagueExtras): DraftProspect[] {
  const label = upcomingDraftLabel(league), taken = collectPlayerIds(league, { ...extras, draftClass: [] });
  const usual = extras.draftClass.length ? extras.draftClass : generateDraftClass(pickDraftClassSize(league.teams.length, new RNG(mix('class', label, league.teams.length))), mix('class-seed', label, league.teams.length), label, taken);
  const places = [...usual].sort((a, b) => look(b) - look(a) || a.playerId.localeCompare(b.playerId));
  for (const d of places) taken.add(d.playerId);
  const order = [...entries].sort((a, b) => (a.pick || 99) - (b.pick || 99) || draftValue(b.o, b.p) - draftValue(a.o, a.p)), out: DraftProspect[] = [];
  places.forEach((place, i) => {
    const e = order[i];
    if (!e || taken.has(nameOf(e.s))) { out.push(place); return; }
    const t = place.trueSeason, at = e.from < 0 ? undefined : school(e.from);
    const p = playerAt(e.s, calculateOverall(t), t.development.potential, label, null, e.from < 0 ? t.age : 18 + e.y, at?.short), g = perGame(e.l);
    taken.add(p.playerId);
    out.push({ ...place, playerId: p.playerId, trueSeason: {
      ...p, development: { ...p.development, peakAge: t.development.peakAge, primeLengthYears: t.development.primeLengthYears, declineRate: t.development.declineRate },
      ...(at && g.gp ? { schoolRun: { y: YEAR_NAME[e.y], gp: g.gp, line: [g.min, g.pts, g.reb, g.ast, g.stl, g.blk, g.tpa].map(v => Math.round(v * 10) / 10), pct: [g.fg, g.tp, g.ft].map(v => Math.round(v * 1000) / 1000), ...(e.me ? { me: 1 as const } : {}) } } : {}),
    } });
  });
  return out;
}
/** What every team can see of a prospect: the public scouting report. */
const look = (d: DraftProspect) => d.scoutedPotential * 0.65 + calculateOverall(d.trueSeason) * 0.35;
export function sendClass(entries: DraftEntry[], league: League, extras: GMLeagueExtras): { league: League; extras: GMLeagueExtras } {
  if (classBlocked(league, extras)) return { league, extras };
  return { league: { ...league, collegeClass: league.season }, extras: { ...extras, draftClass: franchiseClass(entries, league, extras), draftWorkouts: {}, draftQueue: undefined } };
}
