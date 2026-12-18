/** Device-local Clutch Calls record for each account: rounds played and won, and calls made and called right. */
export interface ClutchRecord { rounds: number; wins: number; calls: number; correct: number; lastRound?: string }

const key = (accountId: string) => `cv-clutch-record-v1:${accountId}`;
const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export function readClutchRecord(accountId: string): ClutchRecord {
  try {
    const value = JSON.parse(localStorage.getItem(key(accountId)) ?? 'null') as ClutchRecord | null;
    if (value && count(value.rounds) && count(value.wins) && count(value.calls) && count(value.correct)
      && value.wins <= value.rounds && value.correct <= value.calls) return value;
  } catch { /* Storage may be unavailable. */ }
  return { rounds: 0, wins: 0, calls: 0, correct: 0 };
}

/** Adds one finished round once: its calls, how many were right, and whether it was won. */
export function recordClutchResult(record: ClutchRecord, roundId: string, calls: number, correct: number, won: boolean): ClutchRecord {
  if (record.lastRound === roundId || calls <= 0) return record;
  const right = Math.max(0, Math.min(calls, correct));
  return { rounds: record.rounds + 1, wins: record.wins + (won ? 1 : 0), calls: record.calls + calls, correct: record.correct + right, lastRound: roundId };
}

/** Share of calls made right, as a whole percent, or null before any call. */
export const clutchAccuracy = (record: ClutchRecord) => record.calls ? Math.round((100 * record.correct) / record.calls) : null;

export function saveClutchRecord(accountId: string, record: ClutchRecord) {
  try { localStorage.setItem(key(accountId), JSON.stringify(record)); } catch { /* Best effort. */ }
}
