import type { HuntState } from './hunt';
import type { HuntConfig } from './model';

const KEY = 'cv-milestone-hunt-v1';
interface SavedHunts { config?: HuntConfig; checkpoint?: HuntState; history: HuntState[] }
export function readHunts(): SavedHunts {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null') as SavedHunts | null;
    if (value && Array.isArray(value.history)) {
      return { ...value, history: value.history.filter(hunt => hunt?.version === 1),
        checkpoint: value.checkpoint?.version === 1 ? value.checkpoint : undefined };
    }
  } catch { /* Storage may be disabled or the save may be corrupted. */ }
  return { history: [] };
}

export function writeHunts(value: SavedHunts): boolean {
  try { localStorage.setItem(KEY, JSON.stringify({ ...value, history: value.history.slice(0, 12) })); return true; }
  catch { return false; }
}

export function saveCheckpoint(state: HuntState): boolean {
  const current = readHunts();
  return writeHunts({ config: state.config, checkpoint: state.reason ? undefined : state,
    history: state.reason ? [state, ...current.history.filter(hunt => hunt.id !== state.id)] : current.history });
}
