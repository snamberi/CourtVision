import { SANDBOX_HEIGHT, SANDBOX_MIN, SANDBOX_WEIGHT, sandboxBuild, sandboxRatingCap, type SandboxBuild } from './create';

export interface SavedBuild { name: string; build: SandboxBuild; locks: string[] }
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
  return { name: entry.name.trim().slice(0, 60), build, locks: Array.isArray(entry.locks) ? paths.filter(path => entry.locks!.includes(path)) : [] };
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
    return entry?.version === 1 ? readBuild(entry) : null;
  } catch { return null; }
}
