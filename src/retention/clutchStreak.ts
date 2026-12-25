/** Device-local Clutch Calls streak: rounds won in a row, and the best run. */
export interface ClutchStreak { current: number; best: number; lastRound?: string }

const key = (accountId: string) => `cv-clutch-streak-v1:${accountId}`;

export function readClutchStreak(accountId: string): ClutchStreak {
  try {
    const value = JSON.parse(localStorage.getItem(key(accountId)) ?? 'null') as ClutchStreak | null;
    if (value && Number.isSafeInteger(value.current) && Number.isSafeInteger(value.best) && value.current >= 0 && value.best >= value.current) return value;
  } catch { /* Storage may be unavailable. */ }
  return { current: 0, best: 0 };
}

/** Records a finished round once. A win extends the streak, a loss resets it. */
export function recordClutchRound(streak: ClutchStreak, roundId: string, won: boolean): ClutchStreak {
  if (streak.lastRound === roundId) return streak;
  const current = won ? streak.current + 1 : 0;
  return { current, best: Math.max(streak.best, current), lastRound: roundId };
}

export function saveClutchStreak(accountId: string, streak: ClutchStreak) {
  try { localStorage.setItem(key(accountId), JSON.stringify(streak)); } catch { /* Best effort. */ }
}
