/** Pinned and named hunts in Milestone Hunt History. */
export interface HistoryMarks { pinned?: boolean; label?: string }
type Entry = { id: string } & HistoryMarks;

/** Hunts kept that aren't pinned (the newest ones), and the most hunts that can be pinned. */
export const HISTORY_LIMIT = 12;
export const PIN_LIMIT = 12;
export const LABEL_MAX = 40;

/** Every pinned hunt plus the newest unpinned ones, in their stored order (newest first). */
export function keepHistory<T extends Entry>(history: readonly T[]): T[] {
  let unpinned = 0, pinned = 0;
  return history.filter(hunt => hunt.pinned ? ++pinned <= PIN_LIMIT : ++unpinned <= HISTORY_LIMIT);
}

/** Pinned hunts first, then the rest, each newest first. */
export const pinnedFirst = <T extends Entry>(history: readonly T[]): T[] =>
  [...history.filter(hunt => hunt.pinned), ...history.filter(hunt => !hunt.pinned)];

export const cleanLabel = (label: unknown) => typeof label === 'string' && label.trim() ? label.trim().replace(/\s+/g, ' ').slice(0, LABEL_MAX) : undefined;

/** Pins, unpins or names one hunt. An empty name clears it. Pinning past the limit is refused. */
export function markHunt<T extends Entry>(history: readonly T[], id: string, marks: HistoryMarks): T[] | null {
  if (marks.pinned && !history.find(hunt => hunt.id === id)?.pinned && history.filter(hunt => hunt.pinned).length >= PIN_LIMIT) return null;
  return history.map(hunt => {
    if (hunt.id !== id) return hunt;
    const next = { ...hunt };
    if ('pinned' in marks) { if (marks.pinned) next.pinned = true; else delete next.pinned; }
    if ('label' in marks) { const label = cleanLabel(marks.label); if (label) next.label = label; else delete next.label; }
    return next;
  });
}

/** Keeps the pin and name of an earlier copy of the same hunt when it is saved again. */
export const carryMarks = <T extends Entry>(state: T, earlier: Entry | undefined): T =>
  earlier ? { ...state, ...(earlier.pinned ? { pinned: true } : {}), ...(earlier.label ? { label: earlier.label } : {}) } : state;
