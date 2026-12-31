import type { CoachIdentity, CoachTraits } from '../simulation/coaching';
import { BENCH, BENCH_NOW, COACHES, FRANCHISE_ABBR } from './coachData';

/*
 * The real head coaches, by team and season (END years, like the rest of the NBA history data: 2016 = 2015-16).
 *
 * One rule for seasons with more than one coach: the head coach is whoever coached the most of that regular season;
 * if two coached the same number of games, whoever finished it (2016 Cleveland: Tyronn Lue).
 */

export interface BenchStint { name: string; w: number; l: number; title: boolean; coy: boolean }
interface Person { born: number | null; tilt: number; spacing: boolean }

let people: Map<string, Person> | null = null;
function persons(): Map<string, Person> {
  if (people) return people;
  people = new Map();
  for (const entry of COACHES.split(';')) {
    const m = /^(.+) (\d{4}|\?)([+-]\d)(s?)$/.exec(entry)!;
    people.set(m[1], { born: m[2] === '?' ? null : Number(m[2]), tilt: Number(m[3]), spacing: m[4] === 's' });
  }
  return people;
}

const FRANCHISE = new Map(FRANCHISE_ABBR.split(';').flatMap(row => { const [now, ...before] = row.split(' '); return before.map(a => [a, now] as const); }));
/** Today's abbreviation for a team, whatever it was called then (SEA → OKC). */
export const franchiseOf = (abbr: string) => FRANCHISE.get(abbr) ?? abbr;

const parsed = new Map<string, Map<number, BenchStint[]>>();
const STINT = /^(.+?) (\d+)-(\d+)(\*?)(\+?)$/;
function bench(franchise: string): Map<number, BenchStint[]> {
  const known = parsed.get(franchise);
  if (known) return known;
  const seasons = new Map<number, BenchStint[]>();
  for (const entry of (BENCH[franchise] ?? '').split(';')) {
    const from = Number(entry.slice(0, 4)), rest = entry.slice(5);
    if (!rest) continue;
    if (rest.includes(', ')) {
      seasons.set(from, rest.split(', ').map(s => { const m = STINT.exec(s)!; return { name: m[1], w: Number(m[2]), l: Number(m[3]), title: !!m[4], coy: !!m[5] }; }));
      continue;
    }
    // One coach for a run of seasons: "George Senesky 45-27* 37-35 37-35".
    const at = rest.search(/ \d+-\d+/), name = rest.slice(0, at);
    rest.slice(at + 1).split(' ').forEach((r, i) => { const m = /^(\d+)-(\d+)(\*?)(\+?)$/.exec(r)!; seasons.set(from + i, [{ name, w: Number(m[1]), l: Number(m[2]), title: !!m[3], coy: !!m[4] }]); });
  }
  parsed.set(franchise, seasons);
  return seasons;
}

/** Everyone who coached a team in a season, in order. Empty when it had no team or the season isn't covered. */
export const benchOf = (abbr: string, end: number): BenchStint[] => bench(franchiseOf(abbr)).get(end) ?? [];

let now: Map<string, string> | null = null;
/** The last finished season in the table; the one after it is known by name only (it is still being played). */
export const LAST_BENCH_SEASON = 2026;
/** The head coach of a team that season, by the rule above. Null when there is no team, or no coach on record. */
export function headCoachOf(abbr: string, end: number): string | null {
  if (end === LAST_BENCH_SEASON + 1) {
    now ??= new Map(BENCH_NOW.split(';').map(e => [e.slice(0, 3), e.slice(4)]));
    return now.get(franchiseOf(abbr)) ?? null;
  }
  let best: BenchStint | null = null;
  for (const s of benchOf(abbr, end)) if (!best || s.w + s.l >= best.w + best.l) best = s;
  return best?.name ?? null;
}

export interface CoachStint { franchise: string; from: number; to: number; w: number; l: number; titles: number; coy: number }
let careers: Map<string, CoachStint[]> | null = null;
/** Every head job a coach held, in order (a break or a move starts a new one). */
export function coachCareer(name: string): CoachStint[] {
  if (!careers) {
    careers = new Map();
    const rows: (BenchStint & { franchise: string; end: number; order: number })[] = [];
    for (const f of Object.keys(BENCH)) for (const [end, list] of bench(f)) list.forEach((s, order) => rows.push({ ...s, franchise: f, end, order }));
    rows.sort((a, b) => a.end - b.end || a.order - b.order);
    for (const r of rows) {
      const list = careers.get(r.name) ?? [];
      const last = list[list.length - 1];
      if (last && last.franchise === r.franchise && r.end - last.to <= 1) { last.to = r.end; last.w += r.w; last.l += r.l; last.titles += r.title ? 1 : 0; last.coy += r.coy ? 1 : 0; }
      else list.push({ franchise: r.franchise, from: r.end, to: r.end, w: r.w, l: r.l, titles: r.title ? 1 : 0, coy: r.coy ? 1 : 0 });
      careers.set(r.name, list);
    }
  }
  return careers.get(name) ?? [];
}
/** Every name in the table. */
export const allCoaches = (): string[] => [...persons().keys()];
export const isRealCoach = (name: string) => persons().has(name);
export const realCoachBorn = (name: string): number | null => persons().get(name)?.born ?? null;

export interface CoachRecord { w: number; l: number; titles: number; coy: number }
/** A coach's record before a season (END year); the whole career when no season is given. */
export function coachRecord(name: string, before = Infinity): CoachRecord {
  const out = { w: 0, l: 0, titles: 0, coy: 0 };
  for (const job of coachCareer(name)) {
    if (job.to < before) { out.w += job.w; out.l += job.l; out.titles += job.titles; out.coy += job.coy; continue; }
    for (let end = job.from; end < Math.min(before, job.to + 1); end++) for (const s of benchOf(job.franchise, end)) if (s.name === name) { out.w += s.w; out.l += s.l; out.titles += s.title ? 1 : 0; out.coy += s.coy ? 1 : 0; }
  }
  return out;
}

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const clamp = (v: number, lo: number, hi: number) => Math.round(Math.max(lo, Math.min(hi, v)));

/**
 * What a real coach is good at, on the game's own scale. It comes from his whole career in the table: how often his
 * teams won and how many titles they took, pulled toward the middle when he coached little. Whether they were better
 * on offence or on defence tilts the two schemes. The rest is a small personal spread, always the same for the same
 * coach. The league's average coach stays where it always was, so nobody's bench decides games by itself.
 */
export function coachTraits(name: string): CoachTraits {
  const r = coachRecord(name), games = r.w + r.l, h = hash(name);
  const pct = (r.w + 82) / (games + 164);
  const level = 57 + (pct - 0.5) * 70 + Math.min(10, r.titles * 2);
  const tilt = persons().get(name)?.tilt ?? 0;
  const own = (salt: number) => ((h >>> salt) % 15) - 7;
  const t = (v: number) => clamp(v, 35, 92);
  return { offense: t(level + tilt), defense: t(level - tilt), development: t(level + own(1)), motivation: t(level + own(6)), rotationMgmt: t(level + own(11)), discipline: t(level + own(16)) };
}

/** A real coach as he stood when a season opened: his age, his record and titles so far, and since when he had this job. */
export function realCoachIdentity(name: string, end: number, team?: string): CoachIdentity {
  const traits = coachTraits(name), rating = Math.round(Object.values(traits).reduce((a, b) => a + b, 0) / 6);
  const before = coachRecord(name, end), person = persons().get(name), h = hash(name);
  const level = Math.max(0, Math.min(1, (rating - 40) / 55));
  const job = team ? coachCareer(name).find(j => j.franchise === franchiseOf(team) && j.from <= end && j.to >= end) : undefined;
  return {
    coachId: name, real: true,
    age: person?.born ? end - 1 - person.born : 45, rating, hiredSeason: String((job?.from ?? end) - 1),
    careerWins: before.w, careerLosses: before.l, championships: before.titles,
    contract: { annualSalary: Math.round(1_500_000 + level * 9_000_000 + (h % 500_000)), yearsRemaining: 2 + (h >>> 20) % 3 },
    traits, relationships: {}, ...(before.coy ? { coyBefore: before.coy } : {}), ...(person?.spacing ? { playingStyle: { threePointFrequency: 70 } } : {}),
  };
}

/**
 * Real coaches between head jobs when a season opens: they coached in the last three seasons or get their first job
 * within two. Best first.
 */
export function coachesBetweenJobs(end: number, busy: ReadonlySet<string>, limit = 10): string[] {
  const out: string[] = [];
  for (const [name, p] of persons()) {
    if (busy.has(name) || (p.born && end - 1 - p.born > 70)) continue;
    const jobs = coachCareer(name);
    if (jobs.some(j => j.from <= end && j.to >= end)) continue;
    if (jobs.some(j => (j.to < end && j.to >= end - 3) || (j.from > end && j.from <= end + 2))) out.push(name);
  }
  const level = (n: string) => Object.values(coachTraits(n)).reduce((a, b) => a + b, 0);
  return out.sort((a, b) => level(b) - level(a) || a.localeCompare(b)).slice(0, limit);
}
/** Coaches whose first real head job came in this season. */
export const firstTimeHeadCoaches = (end: number): string[] => [...persons().keys()].filter(n => coachCareer(n)[0]?.from === end);
