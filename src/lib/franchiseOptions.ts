import { useSyncExternalStore } from 'react';

/** How Franchise looks on this device: kept in the browser, never in a save. */
export interface FranchiseOptions {
  /** The games list under the header. */
  gamesStrip: boolean;
  /** Both teams' chance on the next game in that list. */
  winChance: boolean;
  /** How many of this season's games the list goes back. */
  stripGames: number;
  /** The result and its big moments after your games. */
  gameNights: boolean;
}
const DEFAULTS: FranchiseOptions = { gamesStrip: true, winChance: true, stripGames: 20, gameNights: true };
const KEY = 'cv-franchise-options';
const listeners = new Set<() => void>();

function read(): FranchiseOptions {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<FranchiseOptions>;
    return { gamesStrip: saved.gamesStrip !== false, winChance: saved.winChance !== false, gameNights: saved.gameNights !== false, stripGames: [10, 20, 82].includes(saved.stripGames ?? 0) ? saved.stripGames! : DEFAULTS.stripGames };
  } catch { return DEFAULTS; }
}
let current: FranchiseOptions | null = null;
const snapshot = () => current ??= read();

export function setFranchiseOptions(patch: Partial<FranchiseOptions>) {
  current = { ...snapshot(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* storage blocked: keeps for this visit */ }
  listeners.forEach(tell => tell());
}
export function useFranchiseOptions(): FranchiseOptions {
  return useSyncExternalStore(tell => { listeners.add(tell); return () => listeners.delete(tell); }, snapshot, () => DEFAULTS);
}
/** Tests and a second tab: read the browser's copy again. */
export const resetFranchiseOptions = () => { current = null; listeners.forEach(tell => tell()); };
