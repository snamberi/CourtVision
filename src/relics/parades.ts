import { spendCoins, type RelicState } from './relics';

/** A parade for a title your team won: paid once for that title, then watched as often as you like on this device. */
export const PARADE_PRICE = 400;
const KEY = 'cv-parades', KEEP = 20;
export const paradeId = (seed: string | number | undefined, teamId: string, season: string) => `${seed ?? ''}|${teamId}|${season}`;
export function paidParades(): string[] {
  try { const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string').slice(0, KEEP) : []; } catch { return []; }
}
export function rememberParade(id: string): void {
  try { localStorage.setItem(KEY, JSON.stringify([id, ...paidParades().filter(x => x !== id)].slice(0, KEEP))); } catch { /* storage blocked */ }
}
export const buyParade = (s: RelicState, team: string) => spendCoins(s, PARADE_PRICE, `Title parade: ${team}`);
