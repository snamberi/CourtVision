import { Gunzip, gzipSync, strFromU8, strToU8 } from 'fflate';
import { checkMilestone, OPERATORS, UNITS, type HuntConfig } from './model';

/** Hunt share codes carry the setup and seed so another device can replay the same attempts. */
const PREFIX = 'CVH1.';
const MAX_CODE_LENGTH = 512 * 1024;
const MAX_BYTES = 2 * 1024 * 1024;

const toBase64Url = (bytes: Uint8Array) => {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 16384) binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
function inflate(bytes: Uint8Array): Uint8Array {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const unzip = new Gunzip(chunk => {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error('Hunt code is too large.');
    chunks.push(chunk);
  });
  for (let offset = 0; offset < bytes.length; offset += 4096) unzip.push(bytes.subarray(offset, offset + 4096), offset + 4096 >= bytes.length);
  const data = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.length; }
  return data;
}
const fromBase64Url = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));

export function makeHuntCode(config: HuntConfig): string {
  if (!config.player || !Number.isSafeInteger(config.seed)) throw new Error('Choose a player and a whole-number seed before sharing.');
  const code = PREFIX + toBase64Url(gzipSync(strToU8(JSON.stringify({ v: 1, config }))));
  if (code.length > MAX_CODE_LENGTH) throw new Error('This hunt is too large to share as a code.');
  return code;
}

const oneOf = <T,>(value: unknown, options: readonly T[]): value is T => options.includes(value as T);
const finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value);

function validConfig(config: unknown): config is HuntConfig {
  if (!config || typeof config !== 'object') return false;
  const c = config as HuntConfig;
  if (typeof c.player !== 'string' || !c.player || !Number.isSafeInteger(c.seed) || !finite(c.endYear)) return false;
  if (!oneOf(c.mode, ['independent', 'combined'] as const) || !oneOf(c.sample, ['first', 'fixed'] as const)) return false;
  if (!oneOf(c.pace, ['realistic', 'balanced', 'arcade'] as const) || !oneOf(c.difficulty, ['easy', 'normal', 'hard'] as const)) return false;
  if (!finite(c.attempts) || !finite(c.resources) || !finite(c.seasonGames) || typeof c.injuries !== 'boolean' || typeof c.continuous !== 'boolean') return false;
  if (c.minutes !== 'unlimited' && !finite(c.minutes)) return false;
  if (c.playerSource === 'career' && (!c.careerPlayer || typeof c.careerPlayer.name !== 'string' || !c.careerPlayer.build)) return false;
  if (!Array.isArray(c.milestones) || !c.milestones.length || c.milestones.length > 10) return false;
  return c.milestones.every(m => m && Number.isSafeInteger(m.id) && m.unit in UNITS && Array.isArray(m.groups)
    && m.groups.every(group => Array.isArray(group) && group.every(cond => cond && typeof cond.metric === 'string' && oneOf(cond.op, OPERATORS)))
    && !checkMilestone(m, c.seasonGames).error);
}

export function readHuntCode(input: string): HuntConfig {
  const code = input.trim();
  if (!code.startsWith(PREFIX) || code.length > MAX_CODE_LENGTH) throw new Error('Enter a valid CourtVision hunt code.');
  const payload = code.slice(PREFIX.length);
  if (!/^[A-Za-z0-9_-]+$/.test(payload)) throw new Error('The hunt code looks incomplete.');
  try {
    const bytes = inflate(fromBase64Url(payload));
    const parsed = JSON.parse(strFromU8(bytes)) as { v?: number; config?: unknown };
    if (parsed?.v !== 1 || !validConfig(parsed.config)) throw new Error('Invalid hunt');
    return parsed.config;
  } catch {
    throw new Error('Could not open this hunt code. Ask the sender for the full code.');
  }
}
