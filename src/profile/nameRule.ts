/*
 * GM name changes (supabase/migrations/20261218180000_profile_name_changes.sql): a player can change their own GM name
 * once every NAME_CHANGE_DAYS days, and the database enforces it. Swapping the generated playerNNNNNNN name for your
 * first real one is free and doesn't start the wait. The owner's player tools are not limited.
 */

export const NAME_CHANGE_DAYS = 30;
const DAY = 86_400_000;

export interface NameChangeStatus {
  /** When the name last changed (null: never, or before the limit existed). */
  changedAt: number | null;
  /** When the next change opens (null: open now). */
  nextAt: number | null;
  /** The next change is the free first pick in place of a generated name. */
  firstFree: boolean;
}

/** When the next change opens after a change at `changedAt`, or null once it's open. */
export function nextNameChange(changedAt: number | null, now = Date.now()): number | null {
  if (changedAt == null || !Number.isFinite(changedAt)) return null;
  const next = changedAt + NAME_CHANGE_DAYS * DAY;
  return next > now ? next : null;
}

/** "Next change on 17 January" style line for the edit mode. */
export function nameChangeLine(s: NameChangeStatus | null, now = Date.now()): string {
  if (s?.firstFree) return 'Pick your GM name. This first pick is free; after that you can change it once every 30 days.';
  const next = s ? nextNameChange(s.changedAt, now) : null;
  if (next) return `You changed your GM name recently. Next change opens ${new Date(next).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}.`;
  return `You can change your GM name once every ${NAME_CHANGE_DAYS} days.`;
}

/** The database's answer to a blocked rename, as a line for the player, or null when it's another error. */
export function nameChangeError(message: string | undefined): string | null {
  if (!message) return null;
  const wait = /name_change_wait:(\S+)/.exec(message);
  if (wait) {
    const at = Date.parse(wait[1]);
    return `You can change your GM name once every ${NAME_CHANGE_DAYS} days.${Number.isFinite(at) ? ` Next change opens ${new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}.` : ''}`;
  }
  if (/name_blocked/.test(message)) return 'Pick a different name.';
  return null;
}
