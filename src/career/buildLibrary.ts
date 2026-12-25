import { SANDBOX_HEIGHT, SANDBOX_MIN, SANDBOX_WEIGHT, sandboxBuild, sandboxRatingCap, type SandboxBuild } from './create';

export interface SavedBuild { name: string; build: SandboxBuild; locks: string[]; favorite?: boolean; savedAt?: number; note?: string }
/** Longest note kept on a saved build. */
export const BUILD_NOTE_MAX = 280;
/** A build note as stored: trimmed, cut to the limit, and left off when empty. */
export const cleanBuildNote = (note: unknown) => typeof note === 'string' && note.trim() ? note.trim().slice(0, BUILD_NOTE_MAX) : undefined;
const KEY = 'cv-create-anything-builds';
const paths = Object.keys(sandboxBuild().values);
const inRange = (input: unknown, fallback: number, low: number, high: number) =>
  typeof input === 'number' && Number.isFinite(input) ? Math.max(low, Math.min(high, Math.round(input))) : fallback;

function readBuild(value: unknown): SavedBuild | null {
  const entry = value as Partial<SavedBuild> | null;
  if (!entry || typeof entry.name !== 'string' || !entry.name.trim() || !entry.build?.values || typeof entry.build.values !== 'object') return null;
  const raw = entry.build;
  const heightIn = inRange(raw.heightIn, 79, SANDBOX_HEIGHT.min, SANDBOX_HEIGHT.max);
  const build = sandboxBuild(75, heightIn);
  build.extendedRatings = raw.extendedRatings === true ? true : undefined;
  if (build.extendedRatings && [true, 'ultra', 'cosmic', 'growth'].includes(raw.godMode ?? '')) build.godMode = raw.godMode;
  build.wingspanIn = inRange(raw.wingspanIn, build.wingspanIn, heightIn - 12, heightIn + 18);
  build.weightLbs = inRange(raw.weightLbs, 220, SANDBOX_WEIGHT.min, SANDBOX_WEIGHT.max);
  for (const path of paths) build.values[path] = inRange(raw.values[path], 75, SANDBOX_MIN, sandboxRatingCap(build));
  return { name: entry.name.trim().slice(0, 60), build, locks: Array.isArray(entry.locks) ? paths.filter(path => entry.locks!.includes(path)) : [],
    ...(entry.favorite === true ? { favorite: true } : {}),
    ...(cleanBuildNote(entry.note) ? { note: cleanBuildNote(entry.note) } : {}),
    ...(typeof entry.savedAt === 'number' && Number.isFinite(entry.savedAt) ? { savedAt: entry.savedAt } : {}) };
}

export type BuildSort = 'newest' | 'overall' | 'name';

/** Favorites first, then the chosen order. Builds saved before dates were kept stay in their stored order. */
export function sortBuilds(entries: readonly SavedBuild[], sort: BuildSort, overallOf: (entry: SavedBuild) => number): SavedBuild[] {
  const order = new Map(entries.map((entry, index) => [entry, index]));
  return [...entries].sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite)
    || (sort === 'overall' ? overallOf(b) - overallOf(a) : sort === 'name' ? a.name.localeCompare(b.name)
      : (b.savedAt ?? 0) - (a.savedAt ?? 0))
    || order.get(a)! - order.get(b)!);
}

/** A copy with the next free "(copy)" name, saved now and not marked as a favorite. */
export function duplicateBuild(entries: readonly SavedBuild[], entry: SavedBuild, now = Date.now()): SavedBuild {
  const names = new Set(entries.map(saved => saved.name));
  const base = `${entry.name.slice(0, 50)} copy`;
  let name = base;
  for (let n = 2; names.has(name); n++) name = `${base} ${n}`;
  return { name, build: structuredClone(entry.build), locks: [...entry.locks], savedAt: now, ...(entry.note ? { note: entry.note } : {}) };
}

export function loadBuildLibrary(): SavedBuild[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(rows) ? rows.slice(0, 50).map(readBuild).filter((row): row is SavedBuild => !!row) : [];
  } catch { return []; }
}

export function saveBuildLibrary(entries: SavedBuild[]): void {
  localStorage.setItem(KEY, JSON.stringify(entries.slice(0, 50)));
}

export function readSharedBuild(text: string): SavedBuild | null {
  if (text.length > 20_000) return null;
  try {
    const entry = JSON.parse(text);
    const build = entry?.version === 1 ? readBuild(entry) : null;
    return build && { name: build.name, build: build.build, locks: build.locks };
  } catch { return null; }
}
