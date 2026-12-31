import { track, trackingAllowed } from './track';

/*
 * How far new players get (Update 51.4): anonymous counts in Umami, guests included, and nothing in the database.
 * A step is a fixed event name, sent once per browser, and only for someone whose very first screen was seen by this
 * version: people who already knew the game never appear in it. No names, ids, teams or accounts go along. Nothing is
 * sent or remembered when the browser asks not to be tracked (see trackingAllowed).
 *
 * The names start with a number so Umami's Events page lists them in order, and its Funnel report takes them as they are.
 */
export const NEW_PLAYER_STEPS = {
  opened: 'new-1-first-screen',
  career: 'new-2-career-picked',
  franchise: 'new-2-franchise-picked',
  named: 'new-3-player-named',
  team: 'new-3-team-picked',
  played: 'new-4-first-game-or-season',
  five: 'new-5-five-games',
  finished: 'new-6-season-or-career-done',
  account: 'new-7-account-made',
} as const;
export type NewPlayerStep = keyof typeof NEW_PLAYER_STEPS;
export type NewPlayerEvent = typeof NEW_PLAYER_STEPS[NewPlayerStep];

const KEY = 'cv-new-steps';
/** The steps already sent from this browser, null when this isn't a new player. */
const sent = (): string[] | null => { try { const v = localStorage.getItem(KEY); return v === null ? null : v.split(',').filter(Boolean); } catch { return null; } };

export function newPlayerStep(step: NewPlayerStep): void {
  if (!trackingAllowed()) return;
  const before = sent();
  if (step !== 'opened' && before === null) return;
  if (before?.includes(step)) return;
  // Blocked storage could not remember it, so it would be counted again on every visit: then it isn't counted at all.
  try { localStorage.setItem(KEY, [...(before ?? []), step].join(',')); } catch { return; }
  track(NEW_PLAYER_STEPS[step]);
}
