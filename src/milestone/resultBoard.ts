import type { HuntState } from './hunt';
import type { HuntConfig } from './model';

/*
 * Challenge code board (Update 51): everyone who runs the same challenge code can swap short result codes. Paste a
 * friend's result code to add it to that challenge's board on this device; the board ranks goals completed, then
 * the earliest first success. Result codes carry only the outcome, never the build.
 */
const PREFIX = 'CVR1.';
const KEY = 'cv-hunt-result-board';

function hash(text: string) { let h = 2166136261; for (const ch of text) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
/** Same player, season, seed, goals and attempt rules: the same challenge. */
export function challengeKey(c: HuntConfig): string {
  return hash(JSON.stringify([c.player, c.playerSource ?? '', c.careerPlayer?.name ?? '', c.endYear, c.seed, c.mode, c.sample, c.attempts, c.continuous,
    c.milestones.map(m => [m.unit, m.groups, m.streak ?? 0, m.opponent ?? null])]));
}

export interface BoardResult { key: string; name: string; completed: number; goals: number; attempts: number; first: number | null; day: string }

export function resultOf(hunt: HuntState, name: string): BoardResult {
  const values = Object.values(hunt.config.mode === 'combined' ? hunt.jointFirst ?? {} : hunt.milestones);
  const completed = values.filter(v => 'first' in v ? !!v.first : 'success' in v && !!(v as { success?: unknown }).success).length;
  const firsts = values.map(v => ('first' in v ? (v as { first?: { attempt: number } }).first?.attempt : (v as { attempt?: number }).attempt)).filter((a): a is number => typeof a === 'number');
  return { key: challengeKey(hunt.config), name: name.slice(0, 24) || 'GM', completed, goals: hunt.config.milestones.length, attempts: hunt.attempts,
    first: firsts.length ? Math.min(...firsts) : null, day: new Date(hunt.started).toISOString().slice(0, 10) };
}

const b64 = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

export const makeResultCode = (r: BoardResult) => PREFIX + b64(JSON.stringify([r.key, r.name, r.completed, r.goals, r.attempts, r.first, r.day]));
export function readResultCode(input: string): BoardResult {
  const code = input.trim();
  if (!code.startsWith(PREFIX) || code.length > 400 || !/^[A-Za-z0-9_-]+$/.test(code.slice(PREFIX.length))) throw new Error('Enter a valid hunt result code.');
  let v: unknown[];
  try { v = JSON.parse(unb64(code.slice(PREFIX.length))); } catch { throw new Error('The result code looks incomplete.'); }
  const [key, name, completed, goals, attempts, first, day] = v as [string, string, number, number, number, number | null, string];
  if (typeof key !== 'string' || typeof name !== 'string' || ![completed, goals, attempts].every(n => Number.isInteger(n) && n >= 0)) throw new Error('The result code looks incomplete.');
  return { key, name: name.slice(0, 24), completed, goals, attempts, first: Number.isInteger(first) ? first : null, day: String(day).slice(0, 10) };
}

type Board = Record<string, BoardResult[]>;
export function readBoards(): Board { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
export function addBoardResult(r: BoardResult): BoardResult[] {
  const boards = readBoards();
  const list = (boards[r.key] ?? []).filter(x => !(x.name === r.name && x.day === r.day));
  boards[r.key] = rankResults([...list, r]).slice(0, 50);
  try { localStorage.setItem(KEY, JSON.stringify(boards)); } catch { /* storage blocked */ }
  return boards[r.key];
}
export const rankResults = (list: BoardResult[]) => [...list].sort((a, b) => b.completed - a.completed || (a.first ?? Infinity) - (b.first ?? Infinity) || a.attempts - b.attempts);
