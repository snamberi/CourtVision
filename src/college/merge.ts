/*
 * College Coach's save, as stored and as two devices' copies are joined. No game code in here: the server uses it too.
 * One stored value, cv-college, holds your runs (two at most), the ids of runs you ended, and your best finished ones.
 * Each run counts its own steps, so of two copies the one that got further is kept and nothing depends on a clock.
 */
export const COLLEGE_KEY = 'cv-college';
/** Runs you can have going at once. More only ever come from joining two devices, and those are kept. */
export const MAX_RUNS = 2;
/** `n`: how far it got. `line`: what the menu says about it. The rest is packed by storage.ts. */
export interface StoredRun { id: string; n: number; line?: string; [more: string]: unknown }
export interface CoachRecord { id: string; coach: string; at: number; seasons: number; w: number; l: number; titles: number; pros: number; score: number }
export interface CollegeStore { v: 1; runs: StoredRun[]; gone: string[]; best: CoachRecord[] }

const list = <T>(v: unknown, ok: (x: T) => boolean): T[] => (Array.isArray(v) ? (v as T[]).filter(x => !!x && ok(x)) : []);
export function readStore(raw: string | null | undefined): CollegeStore {
  try {
    const s = JSON.parse(raw ?? 'null') as Partial<CollegeStore> | null;
    return {
      v: 1, runs: list<StoredRun>(s?.runs, r => typeof r.id === 'string' && Number.isFinite(r.n)), gone: list<string>(s?.gone, x => typeof x === 'string').slice(-40),
      best: list<CoachRecord>(s?.best, r => typeof r.id === 'string' && Number.isFinite(r.score)),
    };
  } catch { return { v: 1, runs: [], gone: [], best: [] }; }
}
export const bestCoaches = (all: CoachRecord[]) => [...new Map([...all].sort((a, b) => a.score - b.score).map(r => [r.id, r])).values()].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, 8);
export function mergeCollege(a: CollegeStore, b: CollegeStore): CollegeStore {
  const gone = [...new Set([...b.gone, ...a.gone])].slice(-40), runs = new Map<string, StoredRun>();
  for (const r of [...a.runs, ...b.runs]) if (!gone.includes(r.id) && !(runs.get(r.id) && runs.get(r.id)!.n >= r.n)) runs.set(r.id, r);
  // This device's order first, so the run you are playing stays on top.
  const order = [...new Set([...a.runs, ...b.runs].map(r => r.id))];
  return { v: 1, runs: order.flatMap(id => runs.get(id) ?? []), gone, best: bestCoaches([...b.best, ...a.best]) };
}
