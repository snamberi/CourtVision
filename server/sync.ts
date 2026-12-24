import type { RankedEvent } from '../src/cloud/ranked';
import { addReceipts, addServerDeliveries } from './deliveries';
import { keepBackup, readProgress } from './backups';
import { awardHonors, eventReceipts } from './perks';
import { loadRelics } from '../src/relics/relics';
import { derive, sanitizeBlob, publicAvatar } from './derive';
import { mergeStorage, mergeCareers } from '../src/cloud/merge';
import { computeHonors, pvpHonor } from './honors';
import { getUser, rest, upsert, deleteUser, json, bearer, type SupaEnv, type Fetch } from './supabase';

/*
 * /api/sync: POST stores the signed-in player's merged progress and rebuilds their public rows from it;
 * DELETE deletes the account and everything with it.
 */

/** The upload as it travels (gzip-compressed by the game), and the progress once unpacked and merged. */
export const MAX_BYTES = 800_000;
export const MAX_RAW_BYTES = 6_000_000;
export const SYNC_ENCODING_HEADER = 'X-Sync-Encoding';
const tooLarge = (size: number) => json({ error: `Your progress is too large to sync (${(size / 1_000_000).toFixed(1)} MB; the limit is ${MAX_RAW_BYTES / 1_000_000} MB).`, size }, 413);

/** The request body as text: gzip-compressed when the game says so (much smaller on the wire), plain otherwise. */
async function bodyText(req: Request): Promise<{ text: string; wire: number } | { error: Response }> {
  const raw = new Uint8Array(await req.arrayBuffer());
  if (raw.length > MAX_BYTES) return { error: tooLarge(raw.length) };
  if (req.headers.get(SYNC_ENCODING_HEADER) !== 'gzip') return { text: new TextDecoder().decode(raw), wire: raw.length };
  try {
    const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
    const reader = stream.getReader(), chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX_RAW_BYTES) { await reader.cancel(); return { error: tooLarge(total) }; }
      chunks.push(value);
    }
    const all = new Uint8Array(total);
    let at = 0;
    for (const c of chunks) { all.set(c, at); at += c.length; }
    return { text: new TextDecoder().decode(all), wire: raw.length };
  } catch { return { error: json({ error: 'Bad progress data.' }, 400) }; }
}
/** One push every few seconds per account is plenty (the game batches its own). */
export const MIN_GAP_MS = 3_000;

type CareerRow = { id: string; updatedAt: number; status: string };
const careerRows = (list: unknown[]) => list.filter((c): c is CareerRow => typeof (c as CareerRow).id === 'string' && typeof (c as CareerRow).updatedAt === 'number');

export async function handleSync(req: Request, env: SupaEnv | null, now = new Date(), f: Fetch = fetch): Promise<Response> {
  if (!env) return json({ error: 'Accounts are not set up on this site yet.' }, 503);
  const token = bearer(req);
  const user = token ? await getUser(env, token, f).catch(() => null) : null;
  if (!user) return json({ error: 'Please sign in again.' }, 401);
  const id = user.id, eq = `user_id=eq.${id}`;
  try {
    if (req.method === 'DELETE') { await deleteUser(env, id, f); return json({ ok: true }); }
    if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
    const body = await bodyText(req);
    if ('error' in body) return body.error;
    const { text } = body;
    if (text.length > MAX_RAW_BYTES) return tooLarge(text.length);
    let blob;
    try { blob = sanitizeBlob(JSON.parse(text)); } catch { blob = null; }
    if (!blob) return json({ error: 'Bad progress data.' }, 400);
    // Two devices can push around the same time: merge with what is stored (best of both) instead of overwriting it.
    const { row: stored, backups } = await readProgress(env, id, now, f);
    if (stored && now.getTime() - Date.parse(stored.updated_at) < MIN_GAP_MS) return json({ error: 'Syncing too often.', retry: true }, 429);
    const prev = stored ? sanitizeBlob(stored.data) : null;
    if (prev) blob = { ...blob, storage: mergeStorage(blob.storage, prev.storage), careers: mergeCareers(careerRows(blob.careers), careerRows(prev.careers)) };
    blob = { ...blob, storage: await addServerDeliveries(blob.storage, id, env, f, user.created_at, now) };
    const size = JSON.stringify(blob).length;
    if (size > MAX_RAW_BYTES) return tooLarge(size);
    const base = derive(blob, now, 0, { accountId: id });
    // Community events this player took part in (their weekly results are worked out by now).
    const events = await eventReceipts(env, id, base.weekly, loadRelics(k => blob!.storage[k] ?? null).deliveries ?? {}, now, f);
    if (events.length) blob = { ...blob, storage: addReceipts(blob.storage, events) };
    // The copy about to be written over, kept once a day.
    if (stored && prev && backups) await keepBackup(env, id, prev.storage, stored, now, f);
    const own = <T extends object>(rows: T[]) => rows.map(r => ({ ...r, user_id: id }));
    await upsert(env, 'progress', [{ user_id: id, data: blob, size, updated_at: now.toISOString() }], 'user_id', f);
    // Leaderboard honors: compared with everyone else now; once earned they stay. A failure keeps what was there.
    // A database without the role column yet reads without it.
    const current = ((await rest(env, 'GET', `profiles?id=eq.${id}&select=stats,role`, undefined, undefined, f).catch(() => rest(env, 'GET', `profiles?id=eq.${id}&select=stats`, undefined, undefined, f))) as { stats?: { honors?: unknown; xpParts?: Record<string, number>; ranked?: Record<string, number>; rankedBest?: string }; role?: string | null }[] | null)?.[0];
    const previousParts = current?.stats?.xpParts;
    const previousBonus = Math.max(0, Number(previousParts?.developerBoost) || 0);
    const previousBase = previousParts && Object.values(previousParts).every(Number.isSafeInteger)
      ? Object.entries(previousParts).reduce((sum, [key, value]) => sum + (key === 'developerBoost' ? 0 : value), 0)
      : null;
    const bonusResult = await rest(env, 'POST', 'rpc/cv_sync_reward_xp',
      { player_id: id, base_xp: base.profile.xp, previous_base: previousBase }, undefined, f).catch(() => null);
    const bonus = typeof bonusResult === 'number' && Number.isSafeInteger(bonusResult) ? bonusResult : previousBonus;
    const owner = current?.role === 'owner';
    const hunt = base.ranked.filter(row => row.event.startsWith('rh:'));
    let rankedHuntFailed = false;
    let confirmedRanked: RankedEvent[] = [];
    if (!owner) {
      try {
        if (hunt.length) await rest(env, 'POST', 'ranked_events?on_conflict=user_id,event', own(hunt), 'resolution=ignore-duplicates,return=minimal', f);
        const rows = await rest(env, 'GET', `ranked_events?${eq}&select=event,season,points&or=(event.like.rh:*,event.like.cc:*)`, undefined, undefined, f);
        if (!Array.isArray(rows)) throw new Error('Ranked receipts were unavailable.');
        confirmedRanked = rows as RankedEvent[];
      } catch (error) {
        console.error('sync: ranked receipts unavailable', error);
        rankedHuntFailed = true;
      }
    }
    const d = bonus > 0 || hunt.length || confirmedRanked.length ? derive(blob, now, bonus, { accountId: id, confirmedRanked }) : base;
    const previous = Array.isArray(current?.stats?.honors) ? (current!.stats!.honors as unknown[]).filter((h): h is string => typeof h === 'string') : [];
    let honors = previous;
    try {
      // The owner is on no board, so it earns no board honors either.
      if (!owner && !rankedHuntFailed) honors = await computeHonors(env, id, d, now, previous, f);
      if (!owner) honors = [...new Set([...honors, ...await awardHonors(env, id, f)])].sort();
      const ghost = ((await rest(env, 'GET', `hunt_ghosts?${eq}&select=rating`, undefined, undefined, f)) as { rating: number }[] | null)?.[0];
      if (ghost && !owner && !honors.includes('pvp-10') && await pvpHonor(env, id, ghost.rating, f)) honors = [...honors, 'pvp-10'].sort();
    } catch { /* keep the honors already earned */ }
    // Your character on the boards (a database without the avatar column yet just skips it).
    const avatar = publicAvatar(blob, d.profile.level, honors, owner);
    if (avatar) await rest(env, 'PATCH', `profiles?id=eq.${id}`, { avatar }, 'return=minimal', f).catch(() => null);
    // Each public table on its own: one a database rejects (an older schema without a newer weekly board, say) is
    // skipped and logged, and never fails the sync: the progress itself is already saved above.
    const stamp = now.toISOString();
    const stats = {
      ...d.profile.stats,
      ...(rankedHuntFailed ? { ranked: current?.stats?.ranked ?? {}, rankedBest: current?.stats?.rankedBest ?? 'bronze' } : {}),
      honors, lastSeen: stamp,
    };
    const weeklyRow = (w: (typeof d.weekly)[number]) => ({ ...w, updated_at: stamp });
    const writes: [string, Promise<unknown>][] = [
      ['profile', rest(env, 'PATCH', `profiles?id=eq.${id}`, { level: d.profile.level, xp: d.profile.xp, stats, updated_at: stamp }, 'return=minimal', f)],
      ['achievements', rankedHuntFailed ? Promise.resolve(null) : rest(env, 'DELETE', `user_achievements?${eq}`, undefined, 'return=minimal', f).then(() => upsert(env, 'user_achievements', own(d.achievements.map(a => ({ achievement_id: a }))), 'user_id,achievement_id', f))],
      ['created_players', upsert(env, 'created_players', own(d.players), 'user_id,career_id', f)],
      // One write per weekly board, so a board the database does not allow yet (82-0, the quick games) skips alone.
      ...[...new Set(d.weekly.map(w => w.board))].map((board): [string, Promise<unknown>] => [`weekly:${board}`, upsert(env, 'weekly_scores', own(d.weekly.filter(w => w.board === board).map(weeklyRow)), 'board,week,user_id', f)]),
      ['daily_legend', upsert(env, 'daily_legend', own(d.daily), 'day,user_id', f)],
      ['rebuild_records', upsert(env, 'rebuild_records', own(d.rebuild), 'scenario,user_id', f)],
      ['code_results', upsert(env, 'code_results', own(d.codes.map(c => ({ ...c, updated_at: stamp }))), 'code,user_id', f)],
      ['ranked_events', upsert(env, 'ranked_events', own(d.ranked.filter(row => !row.event.startsWith('rh:') && !row.event.startsWith('cc:'))), 'user_id,event', f)],
    ];
    const settled = await Promise.allSettled(writes.map(([, w]) => w));
    const skipped = writes.map(([name], i) => (settled[i].status === 'rejected' ? name : null)).filter((n): n is string => !!n);
    if (skipped.length) console.error('sync: skipped', skipped.join(', '), settled.filter(r => r.status === 'rejected').map(r => String((r as PromiseRejectedResult).reason)).join(' | '));
    if (rankedHuntFailed) skipped.push('ranked_hunt');
    return json({ ok: true, vault: blob.storage['cv-relics'], level: d.profile.level, xp: d.profile.xp, rewardXp: bonus, honors, avatar, owner, ...(skipped.length ? { skipped } : {}) });
  } catch (e) {
    console.error('sync: failed', e instanceof Error ? e.message : String(e));
    return json({ error: 'Cloud sync is having trouble. Your progress is safe on this device; it will sync later.' }, 502);
  }
}
