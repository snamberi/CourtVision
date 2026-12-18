import { localRead, type Read } from '../lib/kv';
import { isClean } from '../lib/names';
import { REAL_FRANCHISES } from './favorites';

/*
 * What you choose to show on your public profile: one featured trophy (an achievement or a title), a short bio and
 * a banner behind your name (your clan's flag or a team's colours). Kept on this device, synced with the account;
 * /api/sync checks each piece (server/derive.ts) before it goes on the profile.
 */

export const PUBLIC_PROFILE_KEY = 'cv-profile-public';
export const PUBLIC_PROFILE_EVENT = 'courtvision:public-profile';
export const BIO_MAX = 160;

/** The short picks on the profile's About card: a fixed list each, so nothing typed goes on show but the bio. */
export const ERAS = [
  { id: '60s', name: '1960s' }, { id: '70s', name: '1970s' }, { id: '80s', name: '1980s' }, { id: '90s', name: '1990s' },
  { id: '00s', name: '2000s' }, { id: '10s', name: '2010s' }, { id: '20s', name: '2020s' },
] as const;
export const GM_STYLES = [
  { id: 'rebuilder', name: 'Rebuilder' }, { id: 'win-now', name: 'Win now' }, { id: 'trader', name: 'Trade machine' },
  { id: 'draft', name: 'Draft and develop' }, { id: 'analytics', name: 'Analytics' }, { id: 'old-school', name: 'Old school' },
  { id: 'defense', name: 'Defense first' }, { id: 'pace', name: 'Pace and space' },
] as const;
export const FAVORITE_MODES = [
  { id: 'gm', name: 'GM Mode' }, { id: 'career', name: 'Career' }, { id: 'hunt', name: 'League Hunt' }, { id: 'milestone', name: 'Milestone Hunt' },
  { id: 'ranked', name: 'Ranked' }, { id: 'perfect', name: '82-0 Challenge' }, { id: 'draft', name: 'All-Time Draft' }, { id: 'rebuild', name: 'Rebuild' },
  { id: 'clutch', name: 'Clutch Calls' }, { id: 'arcade', name: 'Quick games' },
] as const;
const pickOf = (list: readonly { id: string }[]) => (raw: unknown) => (typeof raw === 'string' && list.some(x => x.id === raw) ? raw : undefined);
export const cleanEra = pickOf(ERAS), cleanStyle = pickOf(GM_STYLES), cleanMode = pickOf(FAVORITE_MODES);
export const nameOf = (list: readonly { id: string; name: string }[], id: string | undefined) => list.find(x => x.id === id)?.name;

export type Banner = 'none' | 'clan' | `team:${string}`;
export interface PublicProfile {
  /** 'title:<name>', 'ach:<GM achievement id>' or 'mode:<mode achievement id>'. */
  featured?: string;
  bio?: string;
  banner?: Banner;
  /** Favourite era (ERAS), GM style (GM_STYLES) and favourite mode (FAVORITE_MODES). */
  era?: string;
  style?: string;
  mode?: string;
}

/** Why a bio can't be shown, or null when it can (an empty bio is fine). */
export function bioProblem(raw: string): string | null {
  const bio = raw.replace(/\s+/g, ' ').trim();
  if (!bio) return null;
  if (bio.length > BIO_MAX) return `Keep it to ${BIO_MAX} characters.`;
  if (/[\p{Cc}\p{Cf}<>]/u.test(bio)) return 'Use letters, numbers and everyday punctuation.';
  if (/https?:|www\.|\.(com|net|org|gg|io|ru|xyz)\b/i.test(bio)) return 'No links in your bio.';
  if (!isClean(bio)) return 'Pick different words.';
  return null;
}
/** The bio as it goes on the profile, or null for none. */
export function cleanBio(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const bio = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  return bio && !bioProblem(bio) ? bio : null;
}

export const isTeamBanner = (b: string): b is `team:${string}` => b.startsWith('team:') && REAL_FRANCHISES.some(t => t.id === b.slice(5));
export const cleanBanner = (raw: unknown): Banner => (raw === 'clan' ? 'clan' : typeof raw === 'string' && isTeamBanner(raw) ? raw : 'none');
const cleanFeatured = (raw: unknown) => (typeof raw === 'string' && /^(title|ach|mode):.{1,60}$/.test(raw) ? raw : undefined);

export function readPublicProfile(read: Read = localRead): PublicProfile {
  try {
    const r = JSON.parse(read(PUBLIC_PROFILE_KEY) ?? '{}') as Record<string, unknown>;
    const out: PublicProfile = {};
    const featured = cleanFeatured(r.featured), bio = cleanBio(r.bio), banner = cleanBanner(r.banner);
    if (featured) out.featured = featured;
    if (bio) out.bio = bio;
    if (banner !== 'none') out.banner = banner;
    const era = cleanEra(r.era), style = cleanStyle(r.style), mode = cleanMode(r.mode);
    if (era) out.era = era;
    if (style) out.style = style;
    if (mode) out.mode = mode;
    return out;
  } catch { return {}; }
}

export function setPublicProfile(patch: Partial<Record<keyof PublicProfile, string | undefined>>): void {
  const next: Record<string, unknown> = { ...readPublicProfile(), ...patch };
  for (const k of Object.keys(next)) if (next[k] == null || next[k] === '' || next[k] === 'none') delete next[k];
  try { localStorage.setItem(PUBLIC_PROFILE_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(PUBLIC_PROFILE_EVENT));
}
