import { cleanActivityScore, mergeActivityScore } from '../profile/activityScore';
import { readRecordBook, mergeRecordBook } from '../retention/recordBook';
import { readArcade, mergeArcade } from '../arcade/storage';
import { mergeHoliday, loadHoliday } from '../retention/holiday';
import { mergeOne, loadOne } from '../arcade/oneOnOne';
import { readPlayTime, mergePlayTime } from '../retention/playTime';
import { readActivity, mergeActivity } from '../retention/activity';
/*
 * Cloud progress: which stored values travel with an account, and how two copies (this device and the cloud) are
 * merged. Every merge keeps the best of both, so signing in on a second device can never erase progress:
 * achievements and albums are unions, records keep their best numbers, per-day and per-week results keep the better
 * one. GM leagues and careers still in progress stay on the device (they are large); summaries of retired careers travel (career/finished.ts).
 */

import type { GmLegacy } from '../storage/gmLegacy';
import { huntScore, type HuntRecords } from '../hunt/storage';
import type { RebuildRecord } from '../simulation/rebuildChallenge';
import type { WeeklyRecords } from '../retention/weekly';
import { readFeats, mergeFeats } from '../profile/feats';
import { avatarSavedAt } from '../profile/avatar';
import { readStreak, mergeStreak } from '../retention/streak';
import { readVisits, mergeVisits } from '../retention/welcomeBack';
import { readPass, mergePass } from '../retention/pass';
import { loadPerfectRecords, mergePerfectRecords } from '../perfect/storage';
import { readXpPay, mergeXpPay } from '../profile/xpPay';
import { readBonusLog, mergeBonusLog } from '../retention/modeOfWeek';
import { readMissions, mergeMissions } from '../retention/missions';
import { readQuests, mergeQuests } from '../tutorial/quests';
import { loadRelics, mergeRelics } from '../relics/relics';
import { readChallenge, mergeChallenge } from '../retention/dailyChallenge';
import { readStore as readCollege, mergeCollege } from '../college/merge';

/** The stored values that belong to the account (everything else is per device). */
export const SYNC_KEYS = [
  'courtvision:gmLegacy', 'cv-hunt-records', 'cv-hunt-album', 'cv-rebuild-records', 'cv-rebuild-records-done',
  'cv-weekly-records', 'cv-daily-history', 'cv-profile-equip', 'cv-code-results', 'cv-feats',
  'cv-legend-records', 'cv-card-album', 'cv-card-sets', 'cv-avatar', 'cv-streak', 'cv-pass',
  'cv-perfect-records', 'cv-bonus-xp', 'cv-record-book', 'cv-play-time', 'cv-activity', 'cv-profile-public', 'cv-arcade', 'cv-missions', 'cv-quests', 'cv-trophy-case',
  'cv-relics', 'cv-rooms', 'cv-daily-challenge', 'cv-activity-score',
  // More records the achievements read, and the rest of your look (theme, menu style, favourites, phone layout, saved
  // characters, profile name, your player's ratings and your pets).
  'cv-survival-records', 'cv-story-endings', 'cv-owner-records', 'cv-battle-records', 'cv-decade-best', 'cv-street-best', 'cv-ranked-best', 'cv-founding',
  'cv-theme', 'cv-menu-style', 'cv-favorites', 'cv-profile-name', 'cv-phone-order', 'cv-avatar-presets-v1', 'cv-my-ratings', 'cv-pets',
  // World Games records, the weekly recap's log, and the real-player looks you fixed.
  'cv-world-games', 'cv-week-log', 'cv-likeness',
  // Holiday event coins (earned and spent per event), and your 1v1 record.
  'cv-holiday', 'cv-1v1',
  // Pick'em right calls (the XP ledger) and Daily Draft results.
  'cv-pickem', 'cv-daily-draft',
  // Your Career: the player you are playing now, and your best finished careers.
  'cv-your-career', 'cv-your-career-records',
  // Unfinished Your Career runs set aside when two devices were each playing their own.
  'cv-your-career-parked',
  // The last few days you played, on any device (the welcome back after a week away).
  'cv-visits',
  // Career Mode's daily goals, day by day (the Franchise ones are cv-daily-history).
  'cv-career-daily',
  // XP by the hour: what each device was paid (see profile/xpPay.ts).
  'cv-xp-pay',
  // College Coach: your runs, about 10 thousand letters each, and your best coaches.
  'cv-college',
] as const;
export type SyncKey = typeof SYNC_KEYS[number];

/**
 * Values with no "best of both": what you made or picked for your account. When this device hasn't touched one since
 * its last sync, the cloud's copy is the newer one and is taken; otherwise this device's stands. (Theme, menu style and
 * phone layout are left out on purpose: each device keeps its own.) No clock is involved, so a wrong one can't matter.
 */
export const CHOICE_KEYS = ['cv-your-career', 'cv-your-career-parked', 'cv-avatar-presets-v1', 'cv-my-ratings', 'cv-favorites', 'cv-profile-name', 'cv-profile-public', 'cv-trophy-case', 'cv-profile-equip', 'cv-rooms'] as const satisfies readonly SyncKey[];

const parse = <T>(raw: string | null | undefined, fallback: T): T => { if (!raw) return fallback; try { return JSON.parse(raw) as T ?? fallback; } catch { return fallback; } };
const max = (a?: number | null, b?: number | null) => Math.max(a ?? 0, b ?? 0);

function mergeLegacy(a: GmLegacy, b: GmLegacy): GmLegacy {
  const out: GmLegacy = { version: 1, achievements: { ...b.achievements }, leagues: { ...b.leagues } };
  for (const [id, x] of Object.entries(a.achievements ?? {})) {
    const y = out.achievements[id];
    out.achievements[id] = y ? { ...(x.at <= y.at ? x : y), saveIds: [...new Set([...x.saveIds, ...y.saveIds])] } : x;
  }
  for (const [id, l] of Object.entries(a.leagues ?? {})) { const y = out.leagues[id]; if (!y || l.updatedAt >= y.updatedAt) out.leagues[id] = l; }
  return out;
}

function mergeHunt(a: HuntRecords, b: HuntRecords): HuntRecords {
  const daily = { ...(b.daily ?? {}) };
  for (const [d, r] of Object.entries(a.daily ?? {})) { const o = daily[d]; if (!o || (r.won && !o.won) || (r.won === o.won && r.stop > o.stop)) daily[d] = r; }
  const weekly = { ...(b.weekly ?? {}) };
  for (const [w, r] of Object.entries(a.weekly ?? {})) { const o = weekly[w]; weekly[w] = !o ? r : { ...(huntScore(r) > huntScore(o) ? r : o), tries: max(r.tries, o.tries) }; }
  const ranked = { ...(a.ranked ?? {}), ...(b.ranked ?? {}) };
  return { ...(Object.keys(ranked).length ? { ranked } : {}), runs: max(a.runs, b.runs), wins: max(a.wins, b.wins), bestStop: max(a.bestStop, b.bestStop), ...(a.lastSeed != null ? { lastSeed: a.lastSeed } : b.lastSeed != null ? { lastSeed: b.lastSeed } : {}), daily, ...(Object.keys(weekly).length ? { weekly } : {}) };
}

function mergeRebuild(a: Record<string, RebuildRecord>, b: Record<string, RebuildRecord>): Record<string, RebuildRecord> {
  // One fixed shape, so merging an already-merged copy gives the very same text (no endless "changes").
  const norm = (r: RebuildRecord, o: RebuildRecord = r): RebuildRecord => {
    const done = max(r.completedAt, o.completedAt);
    return { best: max(r.best, o.best), stars: max(r.stars, o.stars), titleIn: r.titleIn != null && o.titleIn != null ? Math.min(r.titleIn, o.titleIn) : r.titleIn ?? o.titleIn ?? null, attempts: max(r.attempts, o.attempts), ...(done ? { completedAt: done } : {}) };
  };
  const out: Record<string, RebuildRecord> = {};
  for (const id of [...new Set([...Object.keys(b), ...Object.keys(a)])].sort()) out[id] = a[id] && b[id] ? norm(a[id], b[id]) : norm(a[id] ?? b[id]);
  return out;
}

function mergeWeekly(a: WeeklyRecords, b: WeeklyRecords): WeeklyRecords {
  const out: WeeklyRecords = JSON.parse(JSON.stringify(b)) as WeeklyRecords;
  for (const [w, x] of Object.entries(a)) {
    const y = out[w] ?? {};
    out[w] = { ...y };
    for (const k of ['rebuild', 'career'] as const) { const r = x[k], o = y[k]; if (r && (!o || r.best > o.best)) out[w][k] = r; }
  }
  return out;
}

type ByDay = Record<string, { done: number; xp: number }>;
function mergeDays(a: ByDay, b: ByDay): ByDay {
  const out = { ...b };
  for (const [d, x] of Object.entries(a)) { const y = out[d]; if (!y || x.xp > y.xp) out[d] = x; }
  return out;
}

export interface CodeResult { team: string | null; wins: number; losses: number; finish: string; season: string; at: number }
function mergeCodes(a: Record<string, CodeResult>, b: Record<string, CodeResult>): Record<string, CodeResult> {
  const out = { ...b };
  for (const [c, x] of Object.entries(a)) { const y = out[c]; if (!y || x.at > y.at) out[c] = x; }
  return out;
}

const RANK_ORDER = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'legend'];
type Obj = Record<string, unknown>;
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
/** Two sets of counters: the larger of each. */
const maxEach = (a: Obj = {}, b: Obj = {}) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(k => [k, Math.max(num(a[k]), num(b[k]))]));

function mergeSurvival(a: Obj, b: Obj): Obj {
  const best: Obj = { ...((b.best as Obj) ?? {}) };
  for (const [lv, r] of Object.entries((a.best as Obj) ?? {})) { const o = best[lv] as Obj | undefined, x = r as Obj; if (!o || num(x.score) > num(o.score) || (num(x.score) === num(o.score) && num(x.wins) > num(o.wins))) best[lv] = r; }
  return { ...b, ...a, runs: Math.max(num(a.runs), num(b.runs)), bossesBeaten: Math.max(num(a.bossesBeaten), num(b.bossesBeaten)), best, daily: { ...((b.daily as Obj) ?? {}), ...((a.daily as Obj) ?? {}) } };
}
function mergeWorldGames(a: Obj, b: Obj): Obj {
  const pa = (a.best_place as Obj) ?? {}, pb = (b.best_place as Obj) ?? {};
  const best_place = Object.fromEntries([...new Set([...Object.keys(pa), ...Object.keys(pb)])].map(k => [k, Math.min(num(pa[k]) || 99, num(pb[k]) || 99)]));
  return { ...maxEach({ played: a.played, best: a.best, gold: a.gold, silver: a.silver, bronze: a.bronze }, { played: b.played, best: b.best, gold: b.gold, silver: b.silver, bronze: b.bronze }), best_place };
}
/** The week log: each week's bigger counts and better bests, the last eight weeks. */
function mergeWeekLog(a: Record<string, Obj>, b: Record<string, Obj>): Record<string, Obj> {
  const weeks = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort().slice(-8);
  return Object.fromEntries(weeks.map(w => {
    const x = a[w], y = b[w];
    if (!x || !y) return [w, x ?? y];
    const best: Obj = { ...((y.best as Obj) ?? {}) };
    for (const [m, v] of Object.entries((x.best as Obj) ?? {})) if (!best[m] || num((v as Obj).score) > num((best[m] as Obj).score)) best[m] = v;
    const ids = [...new Set([...((y.ids as string[]) ?? []), ...((x.ids as string[]) ?? [])])].slice(-200);
    const pts = maxEach(x.pts as Obj, y.pts as Obj);
    return [w, { seconds: Math.max(num(x.seconds), num(y.seconds)), runs: maxEach(x.runs as Obj, y.runs as Obj), best, records: Math.max(num(x.records), num(y.records)), ...(ids.length ? { ids } : {}), ...(Object.keys(pts).length ? { pts } : {}) }];
  }));
}
function mergeOwners(a: Obj[], b: Obj[]): Obj[] {
  const byKey = new Map(b.map(r => [String(r.key), r]));
  for (const r of a) { const o = byKey.get(String(r.key)); if (!o || num(r.legacy) >= num(o.legacy)) byKey.set(String(r.key), r); }
  return [...byKey.values()];
}

type Run = { v?: number; seed?: number; name?: string; done?: boolean; seasons?: unknown[] };
const readRun = (raw: string | null | undefined) => { const r = parse<Run | null>(raw, null); return r && r.v === 1 && Array.isArray(r.seasons) ? r : null; };
const sameRun = (a: Run, b: Run) => a.seed === b.seed && a.name === b.name;
/** Two copies of the same Your Career run: the one that has gone further. Two different runs: this device's. */
function furtherRun(local: string, cloud: string): string {
  const a = readRun(local), b = readRun(cloud);
  if (!a) return b ? cloud : local;
  if (!b || !sameRun(a, b)) return local;
  const at = (r: Run) => (r.done ? 1000 : 0) + r.seasons!.length;
  return at(b) > at(a) ? cloud : local;
}
/** One is enough for a phone and a computer, and keeps what is stored small. */
export const PARKED_RUNS = 1;
/**
 * The runs set aside, put in order: each one once, at the point it got furthest, without the one being played (which
 * takes over a copy that got further). `dropped` is a run about to be replaced in the cloud because two devices were
 * each playing their own; an unfinished one joins the list instead of being lost.
 */
function tidyRuns(playing: string | undefined, lists: (string | undefined)[], dropped?: string): { playing: string | undefined; parked: Run[] } {
  const lost = readRun(dropped), list: Run[] = [];
  for (const run of [...(lost && !lost.done && lost.seasons!.length ? [lost] : []), ...lists.flatMap(raw => parse<Run[]>(raw, []))]) {
    if (!run || !Array.isArray(run.seasons)) continue;
    const now = readRun(playing);
    if (now && sameRun(now, run)) { playing = furtherRun(playing!, JSON.stringify(run)); continue; }
    const at = list.findIndex(r => sameRun(r, run));
    if (at < 0) list.push(run); else if (run.seasons.length > list[at].seasons!.length) list[at] = run;
  }
  return { playing, parked: list.slice(0, PARKED_RUNS) };
}

/** Merges one stored value. `local` wins ties for per-device choices (the frame and floor you just equipped). */
export function mergeValue(key: SyncKey, local: string | null | undefined, cloud: string | null | undefined): string | null {
  if (key === 'cv-activity-score') return JSON.stringify(mergeActivityScore(cleanActivityScore(parse(local, {})), cleanActivityScore(parse(cloud, {}))));
  if (local == null || local === '') return cloud ?? null;
  if (cloud == null || cloud === '') return local;
  switch (key) {
    case 'courtvision:gmLegacy': return JSON.stringify(mergeLegacy(parse(local, { version: 1, achievements: {}, leagues: {} } as GmLegacy), parse(cloud, { version: 1, achievements: {}, leagues: {} } as GmLegacy)));
    case 'cv-hunt-records': return JSON.stringify(mergeHunt(parse(local, { runs: 0, wins: 0, bestStop: 0 }), parse(cloud, { runs: 0, wins: 0, bestStop: 0 })));
    case 'cv-hunt-album': case 'cv-rebuild-records-done': case 'cv-pickem': return JSON.stringify([...new Set([...parse<string[]>(cloud, []), ...parse<string[]>(local, [])])]);
    case 'cv-rebuild-records': return JSON.stringify(mergeRebuild(parse(local, {}), parse(cloud, {})));
    case 'cv-weekly-records': return JSON.stringify(mergeWeekly(parse(local, {}), parse(cloud, {})));
    case 'cv-career-daily': return JSON.stringify(maxEach(parse(local, {}), parse(cloud, {})));
    case 'cv-daily-history': return JSON.stringify(mergeDays(parse(local, {}), parse(cloud, {})));
    case 'cv-code-results': return JSON.stringify(mergeCodes(parse(local, {}), parse(cloud, {})));
    case 'cv-feats': return JSON.stringify(mergeFeats(readFeats(() => local), readFeats(() => cloud)));
    case 'cv-profile-equip': return local;
    // How your rooms look: this device's, or the other one's when nothing was placed here since the last sync.
    case 'cv-rooms': return local;
    // Your character: the one changed most recently (a random first character never beats a chosen one).
    case 'cv-avatar': return avatarSavedAt(cloud) > avatarSavedAt(local) ? cloud : local;
    case 'cv-streak': return JSON.stringify(mergeStreak(readStreak(() => local), readStreak(() => cloud)));
    case 'cv-visits': return JSON.stringify(mergeVisits(readVisits(() => local), readVisits(() => cloud)));
    case 'cv-trophy-case': return local; // what you arranged on this device
    case 'cv-quests': return JSON.stringify(mergeQuests(readQuests(() => local), readQuests(() => cloud)));
    case 'cv-missions': return JSON.stringify(mergeMissions(readMissions(() => local), readMissions(() => cloud)));
    case 'cv-bonus-xp': return JSON.stringify(mergeBonusLog(readBonusLog(() => local), readBonusLog(() => cloud)));
    case 'cv-xp-pay': return JSON.stringify(mergeXpPay(readXpPay(() => local), readXpPay(() => cloud)));
    case 'cv-perfect-records': return JSON.stringify(mergePerfectRecords(loadPerfectRecords(() => local), loadPerfectRecords(() => cloud)));
    case 'cv-record-book': return JSON.stringify(mergeRecordBook(readRecordBook(() => local), readRecordBook(() => cloud)));
    case 'cv-your-career': return furtherRun(local, cloud);
    case 'cv-your-career-parked': return local;
    case 'cv-your-career-records': { type R = { name: string; at: number; legacy: number }; const all = [...parse<R[]>(local, []), ...parse<R[]>(cloud, [])]; return JSON.stringify([...new Map(all.map(r => [`${r.name}-${r.at}`, r])).values()].sort((a, b) => b.legacy - a.legacy).slice(0, 10)); }
    case 'cv-college': return JSON.stringify(mergeCollege(readCollege(local), readCollege(cloud)));
    case 'cv-activity': return JSON.stringify(mergeActivity(readActivity(() => local), readActivity(() => cloud)));
    // What you show on your public profile: this device's choice.
    case 'cv-profile-public': return local;
    case 'cv-play-time': return JSON.stringify(mergePlayTime(readPlayTime(() => local), readPlayTime(() => cloud)));
    case 'cv-arcade': return JSON.stringify(mergeArcade(readArcade(() => local), readArcade(() => cloud)));
    case 'cv-pass': return JSON.stringify(mergePass(readPass(() => local), readPass(() => cloud)));
    case 'cv-relics': return JSON.stringify(mergeRelics(loadRelics(() => local), loadRelics(() => cloud)));
    case 'cv-daily-challenge': return JSON.stringify(mergeChallenge(readChallenge(() => local), readChallenge(() => cloud)));
    case 'cv-legend-records': {
      // Best score and stars per Legend Challenge; attempts from whichever device played more.
      type Rec = { best: number; stars: number; attempts: number };
      const out: Record<string, Rec> = { ...parse<Record<string, Rec>>(cloud, {}) };
      for (const [id, x] of Object.entries(parse<Record<string, Rec>>(local, {}))) { const y = out[id]; out[id] = y ? { best: max(x.best, y.best), stars: max(x.stars, y.stars), attempts: max(x.attempts, y.attempts) } : x; }
      return JSON.stringify(out);
    }
    case 'cv-card-sets':
    case 'cv-card-album': return JSON.stringify({ ...parse<Record<string, unknown>>(cloud, {}), ...parse<Record<string, unknown>>(local, {}) });
    case 'cv-survival-records': return JSON.stringify(mergeSurvival(parse(local, {}), parse(cloud, {})));
    case 'cv-story-endings': { const a = parse<Obj>(local, {}), b = parse<Obj>(cloud, {}); return JSON.stringify({ finished: Math.max(num(a.finished), num(b.finished)), tiers: maxEach(a.tiers as Obj, b.tiers as Obj) }); }
    case 'cv-owner-records': return JSON.stringify(mergeOwners(parse<Obj[]>(local, []), parse<Obj[]>(cloud, [])));
    case 'cv-battle-records': {
      const a = parse<Obj>(local, {}), b = parse<Obj>(cloud, {}), ra = (a.byRival as Record<string, Obj>) ?? {}, rb = (b.byRival as Record<string, Obj>) ?? {};
      const byRival = Object.fromEntries([...new Set([...Object.keys(ra), ...Object.keys(rb)])].map(k => [k, maxEach(ra[k], rb[k])]));
      return JSON.stringify({ played: Math.max(num(a.played), num(b.played)), won: Math.max(num(a.won), num(b.won)), byRival });
    }
    case 'cv-decade-best': return num(parse<Obj>(cloud, {}).score) > num(parse<Obj>(local, {}).score) ? cloud : local;
    case 'cv-street-best': return String(Math.max(num(local), num(cloud)));
    case 'cv-ranked-best': return RANK_ORDER.indexOf(cloud) > RANK_ORDER.indexOf(local) ? cloud : local;
    case 'cv-founding': return local === '1' || cloud === '1' ? '1' : local;
    case 'cv-world-games': return JSON.stringify(mergeWorldGames(parse(local, {}), parse(cloud, {})));
    case 'cv-holiday': return JSON.stringify(mergeHoliday(loadHoliday(() => local), loadHoliday(() => cloud)));
    case 'cv-1v1': return JSON.stringify(mergeOne(loadOne(() => local), loadOne(() => cloud)));
    case 'cv-week-log': return JSON.stringify(mergeWeekLog(parse(local, {}), parse(cloud, {})));
    // Daily Draft: each day's draft from whichever device scored more.
    case 'cv-daily-draft': {
      const out = { ...parse<Record<string, Obj>>(cloud, {}) };
      for (const [day, x] of Object.entries(parse<Record<string, Obj>>(local, {}))) if (!out[day] || num(x.score) >= num(out[day].score)) out[day] = x;
      return JSON.stringify(out);
    }
    // Real-player looks: every fix from both devices, this device's when both changed the same player.
    case 'cv-likeness': return JSON.stringify({ ...parse<Obj>(cloud, {}), ...parse<Obj>(local, {}) });
    case 'cv-pets': {
      const a = parse<Obj>(local, {}), b = parse<Obj>(cloud, {}), list = (x: Obj) => (Array.isArray(x.second) ? x.second as string[] : []);
      const second = [...new Set([...list(b), ...list(a)])];
      return JSON.stringify({ ...b, ...a, looks: { ...((b.looks as Obj) ?? {}), ...((a.looks as Obj) ?? {}) }, ...(second.length ? { second } : {}) });
    }
    // Your look on this device: theme, menu style, favourites, phone layout, saved characters, name, ratings.
    case 'cv-theme': case 'cv-menu-style': case 'cv-favorites': case 'cv-profile-name': case 'cv-phone-order': case 'cv-avatar-presets-v1': case 'cv-my-ratings': return local;
  }
}

/**
 * Merges this device's values with the cloud's. `untouched` holds the CHOICE_KEYS this device hasn't changed since its
 * last sync; `changedThere` says the cloud's copy of a key isn't the one this device last saw.
 */
export function mergeStorage(local: Record<string, string>, cloud: Record<string, string>, seen?: { untouched: ReadonlySet<string>; changedThere: (key: string) => boolean }): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of SYNC_KEYS) {
    const v = seen?.untouched.has(k) && cloud[k] ? (k === 'cv-your-career' && local[k] ? newerCopy(local[k], cloud[k]) : cloud[k]) : mergeValue(k, local[k], cloud[k]);
    if (v != null) out[k] = v;
  }
  if (seen) {
    const mine = 'cv-your-career', aside = 'cv-your-career-parked', conflict = (k: string) => !seen.untouched.has(k) && seen.changedThere(k);
    // Both devices set runs aside: keep both lists. Both played their own run: keep playing this one, set the other aside.
    const { playing, parked } = tidyRuns(out[mine], conflict(aside) ? [local[aside], cloud[aside]] : [out[aside]], conflict(mine) ? cloud[mine] : undefined);
    if (playing) out[mine] = playing;
    if (out[aside] || parked.length) out[aside] = JSON.stringify(parked);
  }
  return out;
}
/** The cloud's run, unless it is an earlier point of the very run on this device. */
const newerCopy = (local: string, cloud: string) => { const a = readRun(local), b = readRun(cloud); return a && b && sameRun(a, b) ? furtherRun(cloud, local) : cloud; };

/** Careers: the newer copy of each (a retired one never goes back to active). */
export function mergeCareers<T extends { id: string; updatedAt: number; status: string }>(local: T[], cloud: T[]): T[] {
  const byId = new Map(cloud.map(c => [c.id, c]));
  for (const c of local) {
    const o = byId.get(c.id);
    if (!o || (o.status !== 'retired' && (c.status === 'retired' || c.updatedAt >= o.updatedAt))) byId.set(c.id, c);
  }
  return [...byId.values()];
}

export interface ProgressBlob {
  version: 1; updatedAt: number; storage: Record<string, string>; careers: unknown[];
  /** Set on what is stored in `data` when the big parts of the save are in columns of their own (saveParts.ts). */
  parts?: true;
}
