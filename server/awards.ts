import { json, rest, type Fetch, type SupaEnv } from './supabase';
import { edgeCache, type EdgeCache } from './saves';

/*
 * GET /api/awards: the award races as they stand, and GET /api/awards?view=history: every GM award given so far. Both are
 * the same for everyone, so Cloudflare keeps one copy (five and ten minutes) and the database is asked again only when
 * that runs out, however many players have the pages open.
 */
export const RACE_SECONDS = 300, HISTORY_SECONDS = 600;
/** The database update isn't there yet: asked again after two minutes. */
const SETUP_SECONDS = 120;
const SETUP = JSON.stringify({ error: 'Award Races need the 51.2 database update.', setup: true });
const missing = (e: unknown) => /PGRST202|PGRST205|42883|42P01|does not exist|Could not find the (function|table)/i.test(String(e instanceof Error ? e.message : e));

const answer = (text: string, seconds: number) => (text === SETUP ? new Response(text, { status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
  : new Response(text, { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${seconds}` } }));

export async function handleAwards(req: Request, env: SupaEnv | null, f: Fetch = fetch, cache: EdgeCache | null = edgeCache(req)): Promise<Response> {
  if (!env) return json({ error: 'Accounts are not set up on this site yet.', setup: true }, 503);
  const history = new URL(req.url).searchParams.get('view') === 'history';
  const key = history ? 'awards/history' : 'awards/races';
  const kept = await cache?.get(key);
  if (kept) return answer(kept, 60);
  try {
    const body = history ? await rest(env, 'GET', 'lb_gm_awards?select=*&order=awarded_at.desc,kind,place', undefined, undefined, f)
      : await rest(env, 'POST', 'rpc/cv_award_races', {}, undefined, f);
    const text = JSON.stringify(body);
    await cache?.put(key, text, history ? HISTORY_SECONDS : RACE_SECONDS);
    return answer(text, 60);
  } catch (e) {
    if (missing(e)) { await cache?.put(key, SETUP, SETUP_SECONDS); return answer(SETUP, 0); }
    return json({ error: 'Something went wrong. Try again in a moment.' }, 502);
  }
}
