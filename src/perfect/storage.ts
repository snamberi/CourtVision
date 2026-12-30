import { replaceXp } from '../profile/xpPay';
import { localRead, type Read } from '../lib/kv';
import { perfectDayWeek, perfectHardWeek } from './rules';
import { summary, isFreeMode, type PerfectMode, type PerfectRun, type WhatIf } from './run';

/*
 * The 82-0 Challenge keeps its run and records in this browser (records follow the account through cloud sync).
 * The Daily 82-0 is one seed for everyone each day; the mode alternates by day so everyone plays the same thing.
 */

export const PERFECT_RUN_KEY = 'cv-perfect-run';
export const PERFECT_RECORDS_KEY = 'cv-perfect-records';

/** The Category Book: your best season with each starting category (Category Roll). */
export interface CategoryBest { w: number; l: number; champion: boolean; /** The category's tier (for the Brutal achievement). */ tier?: string }
export interface PerfectResult { score: number; w: number; l: number; pw: number; pl: number; champion: boolean; mode: PerfectMode }
type ScoreEntry = PerfectResult & { tries: number };
type ScoreMap = Record<string, ScoreEntry>;
export interface PerfectRecords {
  runs: number;
  titles: number;
  /** Seasons that went 82-0, and 82-0 plus 16-0. */
  perfectSeasons: number;
  perfect98: number;
  bestWins: number;
  legacyBestWins?: number;
  harderBestWins?: number;
  best?: PerfectResult;
  /** The Daily 82-0: your best result each day. */
  daily?: ScoreMap;
  harderDaily?: ScoreMap;
  /** The best season by a League Hunt squad brought over after its hunt. */
  huntSquadBest?: PerfectResult;
  /** Category Book: the best season with each starting category, by category id. */
  categories?: Record<string, CategoryBest>;
  /** The Weekly Category Challenge: your best try each week. */
  weekCat?: ScoreMap;
  harderWeekCat?: ScoreMap;
  /** What If runs (unranked, kept apart): your best season with each choice (see whatIfKey). */
  whatIf?: Record<string, CategoryBest>;
  lastSeed?: number;
}
const EMPTY: PerfectRecords = { runs: 0, titles: 0, perfectSeasons: 0, perfect98: 0, bestWins: 0 };

export function loadPerfectRun(): PerfectRun | null {
  try { const r = JSON.parse(localStorage.getItem(PERFECT_RUN_KEY) ?? 'null') as PerfectRun | null; return r && r.v === 1 ? r : null; } catch { return null; }
}
export function savePerfectRun(run: PerfectRun | null): void {
  try { if (run) localStorage.setItem(PERFECT_RUN_KEY, JSON.stringify(run)); else localStorage.removeItem(PERFECT_RUN_KEY); } catch { /* storage blocked */ }
}

export function loadPerfectRecords(read: Read = localRead): PerfectRecords {
  try { return { ...EMPTY, ...(JSON.parse(read(PERFECT_RECORDS_KEY) ?? '{}') as Partial<PerfectRecords>) }; } catch { return { ...EMPTY }; }
}

/** Keeps the finished-run check apart per draft style (Quick and Franchise keep their old keys). */
const MODE_KEY: Record<PerfectMode, number> = { quick: 0, franchise: 1, category: 0.25, slots: 0.75, whatif: 0.5, fun: 0.6 };

/** A title beats no title; then more wins. */
const bestCategory = (a: CategoryBest | undefined, b: CategoryBest): CategoryBest => !a ? b : (b.champion && !a.champion) || (b.champion === a.champion && b.w > a.w) ? b : a;

const better = (a: PerfectResult | undefined, b: PerfectResult) => !a || b.score > a.score;

/** The What If book's key: the kind, the team or franchise, the league year. Null for one-offs (Fun runs). */
export function whatIfKey(w: WhatIf): string | null {
  if (w.kind === 'create' || w.kind === 'super' || w.kind === 'chaos') return null;
  return `${w.kind}|${w.team ?? w.franchise ?? ''}|${w.kind === 'star' ? `${w.star}|` : ''}${w.year ?? 'all'}`;
}

/** Untagged pre-update saves had only the original rules. */
export const legacyPerfectWins = (r: PerfectRecords) => r.legacyBestWins ?? r.bestWins;
export const perfectDailyDays = (r: PerfectRecords) => new Set([...Object.keys(r.daily ?? {}), ...Object.keys(r.harderDaily ?? {})]).size;
export const perfectDailyDone = (r: PerfectRecords, day: string) => !!(r.daily?.[day] || r.harderDaily?.[day]);
export const perfectDailyBest = (r: PerfectRecords, day: string) => {
  const week = perfectDayWeek(day);
  return (week && perfectHardWeek(week) ? r.harderDaily : r.daily)?.[day];
};
export const perfectCategoryBest = (r: PerfectRecords, week: string) =>
  (perfectHardWeek(week) ? r.harderWeekCat : r.weekCat)?.[week];

/** Deduplicates private runs by seed and mode. Shared competitions reuse seeds and keep their best try. */
export function recordPerfect(run: PerfectRun): PerfectRecords {
  const r = loadPerfectRecords();
  const key = run.seed * 2 + MODE_KEY[run.mode];
  if (run.stage !== 'done' || (r.lastSeed === key && !run.daily && !run.weekly)) return r;
  const s = summary(run);
  // What If and Fun runs never count: only their own little book of best seasons (for the choices that repeat).
  if (isFreeMode(run.mode)) {
    const k = run.whatIf ? whatIfKey(run.whatIf) : null;
    const next: PerfectRecords = { ...r, lastSeed: key, ...(k ? { whatIf: { ...(r.whatIf ?? {}), [k]: bestCategory(r.whatIf?.[k], { w: s.w, l: s.l, champion: s.champion }) } } : {}) };
    try { localStorage.setItem(PERFECT_RECORDS_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
    return next;
  }
  const result: PerfectResult = { score: s.score, w: s.w, l: s.l, pw: s.pw, pl: s.pl, champion: s.champion, mode: run.mode };
  const next: PerfectRecords = {
    ...r, lastSeed: key, runs: r.runs + 1, titles: r.titles + (s.champion ? 1 : 0),
    perfectSeasons: r.perfectSeasons + (s.perfectSeason ? 1 : 0), perfect98: r.perfect98 + (s.perfectSeason && s.perfectPlayoffs ? 1 : 0),
    bestWins: Math.max(r.bestWins, s.w),
    legacyBestWins: Math.max(legacyPerfectWins(r), run.harderOpponents === true ? 0 : s.w),
    harderBestWins: Math.max(r.harderBestWins ?? 0, run.harderOpponents === true ? s.w : 0),
    best: better(r.best, result) ? result : r.best,
    ...(run.from === 'hunt' ? { huntSquadBest: better(r.huntSquadBest, result) ? result : r.huntSquadBest } : {}),
    ...(run.mode === 'category' && run.cats?.[0] ? { categories: { ...(r.categories ?? {}), [run.cats[0]]: bestCategory(r.categories?.[run.cats[0]], { w: s.w, l: s.l, champion: s.champion, ...(run.tiers?.[0] ? { tier: run.tiers[0] } : {}) }) } } : {}),
  };
  const storeBest = (key: 'daily' | 'harderDaily' | 'weekCat' | 'harderWeekCat', date: string) => {
    const d = r[key]?.[date];
    next[key] = { ...r[key], [date]: { ...(better(d, result) ? result : d!), tries: (d?.tries ?? 0) + 1 } };
  };
  if (run.weekly) storeBest(run.harderOpponents === true ? 'harderWeekCat' : 'weekCat', run.weekly);
  if (run.daily) storeBest(run.harderOpponents === true ? 'harderDaily' : 'daily', run.daily);
  replaceXp('perfect', 40 + (s.champion ? 250 : 0)); // the clock pays for the run (xpPay.ts)
  try { localStorage.setItem(PERFECT_RECORDS_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  return next;
}

function mergeScores(a: ScoreMap | undefined, b: ScoreMap | undefined): ScoreMap | undefined {
  if (!a && !b) return;
  const out = { ...b };
  for (const [date, x] of Object.entries(a ?? {})) {
    const y = out[date];
    out[date] = !y ? x : { ...(x.score >= y.score ? x : y), tries: Math.max(x.tries, y.tries) };
  }
  return out;
}

/** Best of both devices, without letting one ruleset overwrite the other. */
export function mergePerfectRecords(a: PerfectRecords, b: PerfectRecords): PerfectRecords {
  const best = !a.best ? b.best : !b.best ? a.best : a.best.score >= b.best.score ? a.best : b.best;
  const huntSquadBest = !a.huntSquadBest ? b.huntSquadBest : !b.huntSquadBest ? a.huntSquadBest : a.huntSquadBest.score >= b.huntSquadBest.score ? a.huntSquadBest : b.huntSquadBest;
  const categories: Record<string, CategoryBest> = { ...(b.categories ?? {}) };
  for (const [id, x] of Object.entries(a.categories ?? {})) categories[id] = bestCategory(categories[id], x);
  const whatIf: Record<string, CategoryBest> = { ...(b.whatIf ?? {}) };
  for (const [id, x] of Object.entries(a.whatIf ?? {})) whatIf[id] = bestCategory(whatIf[id], x);
  return {
    ...(Object.keys(categories).length ? { categories } : {}),
    weekCat: mergeScores(a.weekCat, b.weekCat), harderWeekCat: mergeScores(a.harderWeekCat, b.harderWeekCat),
    daily: mergeScores(a.daily, b.daily), harderDaily: mergeScores(a.harderDaily, b.harderDaily),
    legacyBestWins: Math.max(legacyPerfectWins(a), legacyPerfectWins(b)),
    harderBestWins: Math.max(a.harderBestWins ?? 0, b.harderBestWins ?? 0),
    ...(Object.keys(whatIf).length ? { whatIf } : {}),
    runs: Math.max(a.runs, b.runs), titles: Math.max(a.titles, b.titles), perfectSeasons: Math.max(a.perfectSeasons, b.perfectSeasons),
    perfect98: Math.max(a.perfect98, b.perfect98), bestWins: Math.max(a.bestWins, b.bestWins), ...(best ? { best } : {}), ...(huntSquadBest ? { huntSquadBest } : {}),
  };
}

/** The Daily 82-0: today's seed and draft style, rotating Quick Spin, Franchise Spin, Category Roll and Slot Spin. */
export function dailyPerfect(day: string): { seed: number; mode: PerfectMode } {
  let h = 2166136261;
  for (const ch of `courtvision-82-0|${day}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const n = Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  return { seed: (h >>> 0) % 1_000_000_000, mode: (['quick', 'franchise', 'category', 'slots'] as const)[((n % 4) + 4) % 4] };
}

/** Your best Daily 82-0 score in each week (the online weekly board). */
export function perfectWeeks(r: PerfectRecords): Record<string, PerfectResult> {
  const out: Record<string, PerfectResult> = {};
  for (const [hard, scores] of [[false, r.daily], [true, r.harderDaily]] as const) {
    for (const [day, d] of Object.entries(scores ?? {})) {
      const wk = perfectDayWeek(day);
      if (!wk || perfectHardWeek(wk) !== hard || !d) continue;
      if (!out[wk] || d.score > out[wk].score) out[wk] = { score: d.score, w: d.w, l: d.l, pw: d.pw, pl: d.pl, champion: d.champion, mode: d.mode };
    }
  }
  return out;
}

/** Eligible Weekly Category results, kept separate by the week's rules. */
export function perfectCategoryWeeks(r: PerfectRecords): ScoreMap {
  return Object.fromEntries([
    ...Object.entries(r.weekCat ?? {}).filter(([week]) => !perfectHardWeek(week)),
    ...Object.entries(r.harderWeekCat ?? {}).filter(([week]) => perfectHardWeek(week)),
  ]);
}

/** Trophy Road points: your best season, your titles and the perfect seasons. */
export const perfectTrophies = (r: PerfectRecords) => r.bestWins * 10 + Math.min(r.titles, 50) * 60 + r.perfectSeasons * 1500 + r.perfect98 * 3000 + categoryTitles(r) * 100;

/** Categories you have won the title with (Category Roll starters). */
export const categoryTitles = (r: Pick<PerfectRecords, 'categories'>) => Object.values(r.categories ?? {}).filter(x => x.champion).length;
/** Team categories won (out of 30), a D-tier title, an 82-0 with a category. */
export const categoryTeamTitles = (r: Pick<PerfectRecords, 'categories'>) => Object.entries(r.categories ?? {}).filter(([id, x]) => id.startsWith('team-') && x.champion).length;
export const categoryBrutal = (r: Pick<PerfectRecords, 'categories'>) => Object.values(r.categories ?? {}).filter(x => x.champion && x.tier === 'D').length;
export const categoryPerfect = (r: Pick<PerfectRecords, 'categories'>) => Object.values(r.categories ?? {}).filter(x => x.l === 0 && x.w >= 82).length;
