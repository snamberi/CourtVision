import { cloudEnabled, supa } from './account';
import { nextNameChange, type NameChangeStatus } from '../profile/nameRule';

export type { NameChangeStatus } from '../profile/nameRule';

/** Your own name-change status from the database, or null when it can't be read (signed out, or not set up yet). */
export async function fetchNameChange(): Promise<NameChangeStatus | null> {
  if (!cloudEnabled) return null;
  try {
    const c = await supa();
    const { data, error } = await c.rpc('my_name_change');
    if (error || !data || typeof data !== 'object') return null;
    const d = data as { changed_at?: string | null; next_at?: string | null; first_free?: boolean };
    const changedAt = d.changed_at ? Date.parse(d.changed_at) : null;
    return { changedAt: Number.isFinite(changedAt) ? changedAt : null, nextAt: nextNameChange(changedAt), firstFree: !!d.first_free };
  } catch { return null; }
}
