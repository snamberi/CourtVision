import type { RankedEvent } from '../src/cloud/ranked';
import { addReceipts, addServerDeliveries } from './deliveries';
import { awardHonors, eventReceipts } from './perks';
import { loadRelics } from '../src/relics/relics';
import { derive, sanitizeBlob, publicAvatar } from './derive';
import { mergeStorage, mergeCareers } from '../src/cloud/merge';
import { computeHonors, pvpHonor } from './honors';
import { getUser, rest, upsert, deleteUser, json, bearer, type SupaEnv, type Fetch } from './supabase';
import { dropCached, edgeCache, notePublished, peekSave, readSave, writeSave, type EdgeCache } from './saves';
import { hashText } from '../src/cloud/saveParts';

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

/** Board honors are looked up again after this long, or as soon as this player's own results change. */
const HONORS_SECONDS = 600;

interface Mine {
  username?: string | null; title?: string; frame?: string; icon?: string; color?: string; role?: string | null;
  stats?: { honors?: unknown; xpParts?: Record<string, number>; ranked?: Record<string, number>; rankedBest?: string };
}

export async function handleSync(req: Request, env: SupaEnv | null, now = new Date(), f: Fetch = fetch, cache: EdgeCache | null = edgeCache(req)): Promise<Response> {
  if (!env) return json({ error: 'Accounts are not set up on this site yet.' }, 503);
  const token = bearer(req);
  const user = token ? await getUser(env, token, f).catch(() => null) : null;
  if (!user) return json({ error: 'Please sign in again.' }, 401);
  const id = user.id, eq = `user_id=eq.${id}`;
  try {
    if (req.method === 'DELETE') {
      const row = cache ? await peekSave(env, id, now, f).catch(() => null) : null;
      await deleteUser(env, id, f);
      await dropCached(id, row, cache);
      return json({ ok: true });
    }
    if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
    const body = await bodyText(req);
    if ('error' in body) return body.error;
    const { text } = body;
    if (text.length > MAX_RAW_BYTES) return tooLarge(text.length);
    let blob;
    try { blob = sanitizeBlob(JSON.parse(text)); } catch { blob = null; }
    if (!blob) return json({ error: 'Bad progress data.' }, 400);
    // Two devices can push around the same time: merge with what is stored (best of both) instead of overwriting it.
    const peeked = await peekSave(env, id, now, f);
    if (peeked?.updated_at && now.getTime() - Date.parse(peeked.updated_at) < MIN_GAP_MS) return json({ error: 'Syncing too often.', retry: true }, 429);
    const stored = peeked?.updated_at ? await readSave(env, id, peeked, now, f, cache) : null;
    const prev = stored?.blob ?? null;
    if (prev) blob = { ...blob, storage: mergeStorage(blob.storage, prev.storage), careers: mergeCareers(careerRows(blob.careers), careerRows(prev.careers)) };
    blob = { ...blob, storage: await addServerDeliveries(blob.storage, id, env, f, user.created_at, now) };
    const whole = JSON.stringify(blob);
    if (whole.length > MAX_RAW_BYTES) return tooLarge(whole.length);
    const base = derive(blob, now, 0, { accountId: id });
    // Community events this player took part in (their weekly results are worked out by now).
    const events = await eventReceipts(env, id, base.weekly, loadRelics(k => blob!.storage[k] ?? null).deliveries ?? {}, now, f);
    if (events.length) blob = { ...blob, storage: addReceipts(blob.storage, events) };
    const own = <T extends object>(rows: T[]) => rows.map(r => ({ ...r, user_id: id }));
    const written = await writeSave(env, id, blob, events.length ? JSON.stringify(blob) : whole, stored, now, f, cache);
    // Another device's sync landed while this one was being worked out: nothing was written, and the game tries again.
    if (written === 'conflict') return json({ error: 'Another sync just landed.', retry: true }, 429);
    // Leaderboard honors: compared with everyone else now; once earned they stay. A failure keeps what was there.
    // A database without the role column yet reads without it.
    const readProfile = (columns: string) => rest(env, 'GET', `profiles?id=eq.${id}&select=${columns}`, undefined, undefined, f) as Promise<Mine[] | null>;
    const current = (await readProfile('username,title,frame,icon,color,stats,role').catch(() => readProfile('stats,role')).catch(() => readProfile('stats')))?.[0];
    const previousParts = current?.stats?.xpParts;
    const previousBonus = Math.max(0, Number(previousParts?.developerBoost) || 0);
    const previousBase = previousParts && Object.values(previousParts).every(Number.isSafeInteger)
      ? Object.entries(previousParts).reduce((sum, [key, value]) => sum + (key === 'developerBoost' ? 0 : value), 0)
      : null;
    const bonusResult = await rest(env, 'POST', 'rpc/cv_sync_reward_xp',
      { player_id: id, base_xp: base.profile.xp, previous_base: previousBase }, undefined, f).catch(() => null);
    const bonus = typeof bonusResult === 'number' && Number.isSafeInteger(bonusResult) ? bonusResult : previousBonus;
    const owner = current?.role === 'owner';
    // Rows that are already on the boards aren't written again: each table's rows are compared, by fingerprint, with
    // the ones last written. The date is part of it, so every table is still written afresh once a day.
    const known = written.marks.p ?? {}, published: Record<string, string> = {};
    const markOf = (rows: readonly object[]) => hashText(`${now.toISOString().slice(0, 10)}${JSON.stringify(rows)}`).slice(0, 6);
    const hunt = base.ranked.filter(row => row.event.startsWith('rh:'));
    let rankedHuntFailed = false;
    let confirmedRanked: RankedEvent[] = [];
    if (!owner) {
      try {
        const mark = markOf(hunt);
        if (hunt.length && known.h !== mark) await rest(env, 'POST', 'ranked_events?on_conflict=user_id,event', own(hunt), 'resolution=ignore-duplicates,return=minimal', f);
        if (hunt.length) published.h = mark;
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
    const results = hashText(JSON.stringify([d.weekly.map(w => [w.board, w.week, w.score]), d.daily.map(x => [x.day, x.score]), d.ranked.length, d.profile.stats.weekPts]));
    const checked = await cache?.get(`${id}/honors`) === results;
    if (!checked) try {
      // The owner is on no board, so it earns no board honors either.
      if (!owner && !rankedHuntFailed) honors = await computeHonors(env, id, d, now, previous, f);
      if (!owner) honors = [...new Set([...honors, ...await awardHonors(env, id, f)])].sort();
      const ghost = ((await rest(env, 'GET', `hunt_ghosts?${eq}&select=rating`, undefined, undefined, f)) as { rating: number }[] | null)?.[0];
      if (ghost && !owner && !honors.includes('pvp-10') && await pvpHonor(env, id, ghost.rating, f)) honors = [...honors, 'pvp-10'].sort();
      await cache?.put(`${id}/honors`, results, HONORS_SECONDS);
    } catch { /* keep the honors already earned */ }
    // Your character on the boards (a database without the avatar column yet just skips it).
    const avatar = publicAvatar(blob, d.profile.level, honors, owner);
    // Each public table on its own: one a database rejects (an older schema without a newer weekly board, say) is
    // skipped and logged, and never fails the sync: the progress itself is already saved above.
    const stamp = now.toISOString();
    const stats = {
      ...d.profile.stats,
      ...(rankedHuntFailed ? { ranked: current?.stats?.ranked ?? {}, rankedBest: current?.stats?.rankedBest ?? 'bronze' } : {}),
      honors, lastSeen: stamp,
    };
    const profileRow = { level: d.profile.level, xp: d.profile.xp, stats, updated_at: stamp };
    const patchProfile = (row: object) => rest(env, 'PATCH', `profiles?id=eq.${id}`, row, 'return=minimal', f);
    const writes: [string, Promise<unknown>][] = [
      ['profile', avatar ? patchProfile({ ...profileRow, avatar }).catch(() => patchProfile(profileRow)) : patchProfile(profileRow)],
    ];
    // `key` is the table's short name in the save's marks.
    const publish = (name: string, key: string, rows: readonly object[], write: () => Promise<unknown>) => {
      if (!rows.length && key !== 'a') return;
      const mark = markOf(rows);
      if (known[key] === mark) { published[key] = mark; return; }
      writes.push([name, write().then(() => { published[key] = mark; })]);
    };
    if (!rankedHuntFailed) publish('achievements', 'a', d.achievements.map(achievement_id => ({ achievement_id })), () => writeAchievements(env, id, d.achievements, f));
    publish('created_players', 'c', d.players, () => upsert(env, 'created_players', own(d.players), 'user_id,career_id', f));
    // One write per weekly board, so a board the database does not allow yet (82-0, the quick games) skips alone.
    for (const board of new Set(d.weekly.map(w => w.board))) {
      const rows = d.weekly.filter(w => w.board === board);
      publish(`weekly:${board}`, `w-${board}`, rows, () => upsert(env, 'weekly_scores', own(rows.map(w => ({ ...w, updated_at: stamp }))), 'board,week,user_id', f));
    }
    publish('daily_legend', 'd', d.daily, () => upsert(env, 'daily_legend', own(d.daily), 'day,user_id', f));
    publish('rebuild_records', 'r', d.rebuild, () => upsert(env, 'rebuild_records', own(d.rebuild), 'scenario,user_id', f));
    publish('code_results', 'l', d.codes, () => upsert(env, 'code_results', own(d.codes.map(c => ({ ...c, updated_at: stamp }))), 'code,user_id', f));
    const rankedRows = d.ranked.filter(row => !row.event.startsWith('rh:') && !row.event.startsWith('cc:'));
    publish('ranked_events', 'e', rankedRows, () => upsert(env, 'ranked_events', own(rankedRows), 'user_id,event', f));
    const settled = await Promise.allSettled(writes.map(([, w]) => w));
    const skipped = writes.map(([name], i) => (settled[i].status === 'rejected' ? name : null)).filter((n): n is string => !!n);
    if (JSON.stringify(known) !== JSON.stringify(published)) await notePublished(env, id, written, published, now, f);
    if (skipped.length) console.error('sync: skipped', skipped.join(', '), settled.filter(r => r.status === 'rejected').map(r => String((r as PromiseRejectedResult).reason)).join(' | '));
    if (rankedHuntFailed) skipped.push('ranked_hunt');
    return json({ ok: true, vault: blob.storage['cv-relics'], level: d.profile.level, xp: d.profile.xp, rewardXp: bonus, honors, avatar, owner, achievements: d.achievements.length,
      // What the save holds now, and the player's own profile row: the game needn't ask the database for either.
      save: { at: written.marks.at, s: written.marks.s, c: written.marks.c, k: written.marks.k },
      ...(current && 'username' in current && !skipped.includes('profile') ? { profile: { id, username: current.username ?? null, title: current.title, frame: current.frame, icon: current.icon, color: current.color, level: d.profile.level, xp: d.profile.xp, stats } } : {}),
      ...(skipped.length ? { skipped } : {}) });
  } catch (e) {
    console.error('sync: failed', e instanceof Error ? e.message : String(e));
    return json({ error: 'Cloud sync is having trouble. Your progress is safe on this device; it will sync later.' }, 502);
  }
}

/** Adds the achievements that are new and takes away ones no longer earned, leaving the rest of the rows alone. */
async function writeAchievements(env: SupaEnv, id: string, ids: readonly string[], f: Fetch): Promise<void> {
  const mine = `user_achievements?user_id=eq.${id}`, others = `&achievement_id=not.in.(${ids.join(',')})`;
  const rows = [...new Set(ids)].map(achievement_id => ({ achievement_id, user_id: id }));
  // Longer than an address may be: start the list over, as before.
  const long = others.length > 6_000;
  if (long || !rows.length) await rest(env, 'DELETE', mine, undefined, 'return=minimal', f);
  if (rows.length) await rest(env, 'POST', 'user_achievements?on_conflict=user_id,achievement_id', rows, 'resolution=ignore-duplicates,return=minimal', f);
  if (!long && rows.length) await rest(env, 'DELETE', `${mine}${others}`, undefined, 'return=minimal', f);
}
