import { replaceXp } from '../profile/xpPay';
import { weeklySeed } from '../retention/week';
import { localRead, type Read } from '../lib/kv';
import { noteFeat } from '../profile/feats';
import { DECKS, DIFFICULTIES, draftGrade, migrateDraft, type HuntRun, type DeckId, type Difficulty, type DraftGrade } from './run';

/* League Hunt keeps its run, records and album in this browser (they are small: card ids and progress). Storage can
 * be blocked in a private window; everything then lasts as long as the page is open. */

const RUN_KEY = 'cv-hunt-run';
const RANKED_RUN_KEY = 'cv-ranked-hunt-run';
const RECORDS_KEY = 'cv-hunt-records';
const ALBUM_KEY = 'cv-hunt-album';

export interface DailyResult { won: boolean; stop: number; wins: number; losses: number }
export interface RankedHuntResult extends DailyResult { accountId?: string }
export interface HuntRecords { runs: number; wins: number; bestStop: number; lastSeed?: number; daily?: Record<string, DailyResult>; /** The Weekly Hunt: your best attempt each week. */ weekly?: Record<string, DailyResult & { tries?: number }>; ranked?: Record<string, RankedHuntResult>; bestGrade?: DraftGrade }
const GRADE_ORDER: DraftGrade[] = ['A+', 'A', 'B', 'C', 'D', 'F'];
const EMPTY: HuntRecords = { runs: 0, wins: 0, bestStop: 0 };

export function loadRun(): HuntRun | null {
  try {
    // Hunts from before the series rework (versions 1 and 2) can't continue under the new rules; they are dropped.
    const r = JSON.parse(localStorage.getItem(RUN_KEY) ?? 'null') as { version?: number } | null;
    return r && r.version === 3 ? migrateDraft(r as HuntRun) : null;
  } catch { return null; }
}
export function saveRun(run: HuntRun): void {
  try { localStorage.setItem(RUN_KEY, JSON.stringify(run)); } catch { /* storage blocked */ }
  addToAlbum(run.squad.filter(Boolean));
}
export function clearRun(): void { try { localStorage.removeItem(RUN_KEY); } catch { /* storage blocked */ } }

export function loadRankedRun(accountId: string, week: string): HuntRun | null {
  try {
    const key = `${RANKED_RUN_KEY}:${accountId}`;
    const owned = localStorage.getItem(key);
    const legacy = localStorage.getItem('cv-cloud-owner') === accountId ? localStorage.getItem(RANKED_RUN_KEY) : null;
    const run = JSON.parse(owned ?? legacy ?? 'null') as HuntRun | null;
    return run?.version === 3 && run.ranked && run.weekly === week ? migrateDraft(run) : null;
  } catch { return null; }
}

export function saveRankedRun(accountId: string, run: HuntRun): void {
  if (!run.ranked || !run.weekly) return;
  try { localStorage.setItem(`${RANKED_RUN_KEY}:${accountId}`, JSON.stringify(run)); } catch { /* storage blocked */ }
}

const rankedResultKey = (accountId: string, week: string) => `cv-ranked-hunt-result:${accountId}:${week}`;

export function localRankedResult(accountId: string, week: string, records = loadRecords()): RankedHuntResult | undefined {
  try {
    const local = JSON.parse(localStorage.getItem(rankedResultKey(accountId, week)) ?? 'null') as RankedHuntResult | null;
    if (local?.accountId === accountId) return local;
    const result = records.ranked?.[week];
    if (result?.accountId === accountId) return result;
    return result && !result.accountId && localStorage.getItem('cv-cloud-owner') === accountId ? result : undefined;
  }
  catch { return undefined; }
}

export function loadRecords(read: Read = localRead): HuntRecords {
  try { return { ...EMPTY, ...(JSON.parse(read(RECORDS_KEY) ?? '{}') as Partial<HuntRecords>) }; } catch { return { ...EMPTY }; }
}

/** Counts a finished run once (by its seed); a Daily Legend also records the day's result. */
export function recordRun(run: HuntRun, accountId?: string): HuntRecords {
  const r = loadRecords();
  if (run.ranked && run.weekly) {
    if (!accountId || localRankedResult(accountId, run.weekly, r)) return r;
    const result = { accountId, won: run.stage === 'won', stop: run.stage === 'won' ? run.series.length - 1 : run.seriesIndex,
      wins: run.results.filter(x => x.won).length, losses: run.results.filter(x => !x.won).length };
    const next = { ...r, ranked: { ...r.ranked, [run.weekly]: result } };
    try {
      localStorage.setItem(rankedResultKey(accountId, run.weekly), JSON.stringify(result));
      localStorage.setItem(RECORDS_KEY, JSON.stringify(next));
    } catch { /* storage blocked */ }
    return next;
  }
  if (r.lastSeed === run.seed) return r;
  const wins = run.results.filter(x => x.won).length;
  const g = draftGrade(run)?.grade;
  const bestGrade = g && (!r.bestGrade || GRADE_ORDER.indexOf(g) < GRADE_ORDER.indexOf(r.bestGrade)) ? g : r.bestGrade;
  const next: HuntRecords = { ...r, ...(bestGrade ? { bestGrade } : {}), runs: r.runs + 1, wins: r.wins + (run.stage === 'won' ? 1 : 0), bestStop: Math.max(r.bestStop, run.stage === 'won' ? run.series.length - 1 : run.seriesIndex), lastSeed: run.seed,
    ...(run.daily ? { daily: { ...(r.daily ?? {}), [run.daily]: { won: run.stage === 'won', stop: run.seriesIndex, wins, losses: run.results.length - wins } } } : {}) };
  if (run.weekly) {
    const old = r.weekly?.[run.weekly], res: DailyResult = { won: run.stage === 'won', stop: run.stage === 'won' ? run.series.length - 1 : run.seriesIndex, wins, losses: run.results.length - wins };
    const better = !old || huntScore(res) > huntScore(old);
    next.weekly = { ...(r.weekly ?? {}), [run.weekly]: { ...(better ? res : old), tries: (old?.tries ?? 0) + 1 } };
  }
  replaceXp('hunt', 40 + (run.stage === 'won' ? 300 : 0)); // the clock pays for the run (xpPay.ts)
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  if (run.stage === 'won' && run.difficulty === 'legend') noteFeat('huntLegendWins', 1);
  return next;
}

// ---------------------------------------------------------------- unlocks

const DECK_RULE: Record<DeckId, (r: HuntRecords) => boolean> = {
  classic: () => true, bigMen: r => r.bestStop >= 2, oldSchool: r => r.runs >= 3, paceSpace: r => r.bestStop >= 4, dynasty: r => r.wins >= 1, category: () => true,
};
const DIFF_RULE: Record<Difficulty, (r: HuntRecords) => boolean> = { rookie: () => true, pro: () => true, legend: r => r.wins >= 1 };
export const deckUnlocked = (r: HuntRecords, d: DeckId) => DECK_RULE[d](r);
export const difficultyUnlocked = (r: HuntRecords, d: Difficulty) => DIFF_RULE[d](r);
export const DECK_IDS = Object.keys(DECKS) as DeckId[];
export const DIFFICULTY_IDS = Object.keys(DIFFICULTIES) as Difficulty[];

// ---------------------------------------------------------------- album

export function loadAlbum(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(ALBUM_KEY) ?? '[]') as string[]); } catch { return new Set(); }
}
export function addToAlbum(ids: string[]): void {
  if (!ids.length) return;
  const album = loadAlbum();
  const before = album.size;
  for (const id of ids) album.add(id);
  if (album.size === before) return;
  try { localStorage.setItem(ALBUM_KEY, JSON.stringify([...album])); } catch { /* storage blocked */ }
}

/** How a Daily Legend or Weekly Hunt result ranks: winning beats everything, then how far you got. */
export const huntScore = (d: DailyResult) => (d.won ? 1000 + (d.wins - d.losses) * 10 : d.stop * 100 + d.wins * 2);

// ---------------------------------------------------------------- the Weekly Hunt

/** The week's hunt: one seed, and a deck and difficulty that rotate week by week. */
export function weeklyHunt(week: string): { seed: number; deck: DeckId; difficulty: Difficulty } {
  let hsh = 2166136261;
  for (const ch of `league-hunt-weekly|${week}`) { hsh ^= ch.charCodeAt(0); hsh = Math.imul(hsh, 16777619); }
  const n = hsh >>> 0;
  const decks: DeckId[] = ['classic', 'bigMen', 'oldSchool', 'paceSpace', 'dynasty'];
  return { seed: n % 1_000_000_000, deck: decks[n % decks.length], difficulty: (n >>> 8) % 3 === 0 ? 'legend' : 'pro' };
}

/** The scored event has a separate schedule from the regular Weekly Hunt. */
export function rankedHunt(week: string): ReturnType<typeof weeklyHunt> {
  return { ...weeklyHunt(week), seed: weeklySeed('ranked-hunt', week) };
}

// ---------------------------------------------------------------- the Daily Legend

/** Today's date in UTC (the Daily Legend changes at midnight UTC, the same moment for everyone). */
export const todayUtc = (now = new Date()) => now.toISOString().slice(0, 10);
/** The day's seed: the same hunt for everyone on that date. */
export function dailySeed(date: string): number {
  let hsh = 2166136261;
  for (const ch of `league-hunt-daily|${date}`) { hsh ^= ch.charCodeAt(0); hsh = Math.imul(hsh, 16777619); }
  return (hsh >>> 0) % 1_000_000_000;
}

/** Include this account's pending receipts even if another account signed in on this browser meanwhile. */
export function includeLocalRankedResults(accountId: string, storage: Record<string, string>): void {
  const key = 'cv-hunt-records';
  const records = loadRecords(name => storage[name] ?? null);
  const entries = Object.entries(records.ranked ?? {}).filter(([, row]) => row && (!row.accountId || row.accountId === accountId));
  const ranked = Object.fromEntries(entries);
  try {
    const prefix = rankedResultKey(accountId, '');
    Object.keys(localStorage).filter(name => name.startsWith(prefix)).slice(-60).forEach(name => {
      const week = name.slice(prefix.length);
      const result = JSON.parse(localStorage.getItem(name) ?? 'null') as RankedHuntResult | null;
      if (!ranked[week] && result?.accountId === accountId) ranked[week] = result;
    });
  } catch { /* storage blocked */ }
  if (storage[key] || Object.keys(ranked).length) storage[key] = JSON.stringify({ ...records, ranked });
}
