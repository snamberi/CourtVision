import { mergeHuntRecords, type HuntState } from './hunt';
import type { HuntConfig, HuntRecords, HuntScenario } from './model';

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
  if (state.records && Object.keys(state.records).length) saveHuntRecords(state.config, state.records);
  if (state.config.comparison && state.comparisonRecords && Object.keys(state.comparisonRecords).length)
    saveHuntRecords(state.config.comparison, state.comparisonRecords);
  return writeHunts({ config: state.config, checkpoint: state.reason ? undefined : state,
    history: state.reason ? [state, ...current.history.filter(hunt => hunt.id !== state.id)] : current.history });
}

const RECORDS_KEY = 'cv-milestone-records-v1';
export interface HuntRecordEntry { id: string; name: string; career: boolean; records: HuntRecords }
export function readHuntRecords(): HuntRecordEntry[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(RECORDS_KEY) ?? '[]');
    return Array.isArray(rows) ? rows : [];
  } catch { return []; }
}

function saveHuntRecords(config: HuntScenario, records: HuntRecords) {
  const id = config.careerPlayer ? `career:${config.player}` : `nba:${config.player}`;
  const rows = readHuntRecords();
  const previous = rows.find(row => row.id === id);
  const next = { id, name: config.careerPlayer?.name ?? config.player, career: !!config.careerPlayer,
    records: mergeHuntRecords(previous?.records, records) };
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify([next, ...rows.filter(row => row.id !== id)].slice(0, 100))); }
  catch { /* The hunt checkpoint can still be saved separately. */ }
}
