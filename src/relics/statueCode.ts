/*
 * Statues of your finished careers, bought with coins (see career/statues.ts). A statue is two letters in the relic save,
 * by career id: its metal (b, s, g) and its pose (0 to 3, or t: a trophy on a stand, for a career that began as a real
 * player from an 82-0 run). No imports, so the vault can merge them and the server can read them.
 */
export type StatueMetal = 'b' | 's' | 'g';
export type StatuePose = '0' | '1' | '2' | '3' | 't';
export interface StatueRecord { metal: StatueMetal; pose: StatuePose }
const ORDER = 'bsg';
export const metalRank = (m: StatueMetal) => ORDER.indexOf(m);
export function readStatue(code: unknown): StatueRecord | null {
  return typeof code === 'string' && /^[bsg][0-3t]$/.test(code) ? { metal: code[0] as StatueMetal, pose: code[1] as StatuePose } : null;
}
export const statueCode = (s: StatueRecord) => `${s.metal}${s.pose}`;

/** Every statue in a stored list that reads right. */
export const cleanStatues = (raw: unknown): Record<string, string> => Object.fromEntries(Object.entries(raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {})
  .filter(([id, code]) => /^[\w:.-]{1,60}$/.test(id) && readStatue(code)));
/** Two devices: every statue on either, in the better metal; `a` decides the pose of a tie. */
export function mergeStatues(a: Record<string, string> = {}, b: Record<string, string> = {}): Record<string, string> {
  const out = { ...b };
  for (const [id, code] of Object.entries(a)) { const mine = readStatue(code), theirs = readStatue(out[id]); if (mine && (!theirs || metalRank(mine.metal) >= metalRank(theirs.metal))) out[id] = code; }
  return out;
}
