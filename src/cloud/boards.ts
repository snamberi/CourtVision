import type { PerfectWeeklyBoard } from '../perfect/rules';
import { supa, getAccount } from './account';
import { AREA_LABEL, formatPlayTime, type PlayArea } from '../retention/playTime';
import { POINT_RULES, pointsKey, readPointMode } from '../retention/weekPoints';
import { requestCache } from './requestCache';
import { follow, followingIds, onFollowsChanged } from './friends';

/*
 * The online boards, read straight from the database's public views (see supabase/schema.sql). Each query returns
 * the top rows and, when signed in, your own rank on that board.
 */

export interface BoardRow { rank: number; userId: string; username: string; title?: string; icon?: string; color?: string; /** Their character's look code. */ avatar?: string; score: number; detail: string; you: boolean }
export interface BoardResult { rows: BoardRow[]; total: number; you: { rank: number; score: number } | null }

export type BoardSpec =
  | { kind: 'gms' }
  | { kind: 'trophies' | 'hunt' | 'perfect' }
  | { kind: 'players'; week?: string | null }
  /** The weekly standings: every mode counts (retention/weekPoints.ts). */
  | { kind: 'week'; week: string }
  | { kind: 'weekly'; board: 'rebuild' | 'career' | 'hunt' | PerfectWeeklyBoard | 'guess' | 'hilo' | 'bracket'; week: string }
  | { kind: 'daily'; day: string }
  | { kind: 'rebuild'; scenario: string }
  | { kind: 'ranked'; season: string }
  | { kind: 'pvp' }
  | { kind: 'playtime' }
  | { kind: 'code'; code: string }
  | { kind: 'friends' };

interface Q { view: string; score: string; /** Where the score sits when it isn't a column of its own (inside the public stats). */ path?: string; filters: [string, string | number][]; fields?: string; detail: (r: Record<string, unknown>) => string }
const plural = (n: unknown, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const playDetail = (s: { playSeconds?: number; playTop?: string } | null) => {
  const top = s?.playTop && s.playTop in AREA_LABEL ? AREA_LABEL[s.playTop as PlayArea] : null;
  return `${formatPlayTime(Number(s?.playSeconds ?? 0))} played${top ? ` · most in ${top}` : ''}`;
};

function query(spec: BoardSpec): Q {
  switch (spec.kind) {
    case 'trophies': return { view: 'lb_progress', score: 'trophies', filters: [], fields: 'level', detail: r => `${r.trophies} trophies · LV ${r.level}` };
    case 'hunt': return { view: 'lb_progress', score: 'hunt_wins', filters: [], detail: r => `${plural(r.hunt_wins, 'hunt')} won` };
    case 'perfect': return { view: 'lb_progress', score: 'perfect_titles', filters: [], fields: 'perfect98', detail: r => `${plural(r.perfect_titles, 'title')} · ${r.perfect98} perfect 98-0 runs` };
    case 'gms':
    case 'friends': return { view: 'lb_gms', score: 'xp', filters: [], fields: 'level,summary:stats->>summary', detail: r => `LV ${r.level} · ${r.summary ?? ''}` };
    case 'players': return { view: 'lb_players', score: 'legacy', filters: spec.week ? [['weekly', spec.week]] : [], fields: 'name,seasons,ppg,rpg,apg,titles,mvps,hall_of_fame',
      detail: r => `${r.name} · ${plural(r.seasons, 'season')} · ${r.ppg}/${r.rpg}/${r.apg} · ${plural(r.titles, 'title')} · ${plural(r.mvps, 'MVP')}${r.hall_of_fame !== 'no' ? ' · HOF' : ''}` };
    case 'week': {
      const at = `stats->weekPts->${pointsKey(spec.week)}`;
      return { view: 'lb_gms', score: 'points', path: `${at}->p`, filters: [], fields: `modes:${at}->n,top:${at}->>t`,
        detail: r => { const top = readPointMode(r.top); return `${plural(Math.max(1, Number(r.modes) || 1), 'mode')}${top ? ` · most in ${POINT_RULES[top].name}` : ''}`; } };
    }
    case 'weekly': return { view: 'lb_weekly', score: 'score', filters: [['board', spec.board], ['week', spec.week]], fields: 'detail', detail: r => String(r.detail ?? '') };
    case 'daily': return { view: 'lb_daily', score: 'score', filters: [['day', spec.day]], fields: 'won,wins,losses,stop', detail: r => (r.won ? `Won it · ${r.wins}-${r.losses} in games` : `Reached series ${Number(r.stop) + 1}`) };
    case 'rebuild': return { view: 'lb_rebuild', score: 'best', filters: [['scenario', spec.scenario]], fields: 'stars,title_in', detail: r => `${'★'.repeat(Number(r.stars))}${'☆'.repeat(3 - Number(r.stars))}${r.title_in ? ` · title in year ${r.title_in}` : ''}` };
    case 'ranked': return { view: 'lb_ranked', score: 'points', filters: [['season', spec.season]], fields: 'events', detail: r => plural(r.events, 'result') };
    case 'pvp': return { view: 'lb_pvp', score: 'rating', filters: [], fields: 'wins,losses', detail: r => `${r.wins}-${r.losses}` };
    case 'code': return { view: 'lb_codes', score: 'score', filters: [['code', spec.code]], fields: 'wins,losses,finish,team', detail: r => `${r.wins}-${r.losses} · ${r.finish}${r.team ? ` · ${r.team}` : ''}` };
    case 'playtime': return { view: 'lb_gms', score: 'play_hours', filters: [], fields: 'playSeconds:stats->playSeconds,playTop:stats->>playTop',
      detail: r => playDetail({ playSeconds: Number(r.playSeconds ?? 0), playTop: typeof r.playTop === 'string' ? r.playTop : undefined }) };
  }
}
const idColumn = (view: string) => (view === 'lb_users' || view === 'lb_gms' || view === 'lb_progress' ? 'id' : 'user_id');

const boards = requestCache<BoardResult>(90_000);

export function loadBoard(spec: BoardSpec, limit = 100, offset = 0, refresh?: string): Promise<BoardResult> {
  const q = query(spec);
  const me = getAccount().userId;
  if (spec.kind === 'friends' && !me) return Promise.resolve({ rows: [], total: 0, you: null });
  return boards.get(JSON.stringify([me, spec.kind, q.path, q.filters, limit, offset]), () => fetchBoard(q, me, spec.kind === 'friends', limit, offset), refresh);
}

async function fetchBoard(q: Q, me: string | null, friends: boolean, limit: number, offset: number): Promise<BoardResult> {
  const client = await supa();
  const idCol = idColumn(q.view);
  const title = q.view === 'lb_players' ? [] : ['title'];
  const at = q.path ?? q.score, score = q.path ? `${q.score}:${q.path}` : q.score;
  const columns = [idCol, score, 'username,icon,color,avatar', ...title, q.fields].filter(Boolean).join(',');
  const friendIds = friends && me ? [me, ...await followingIds()] : undefined;
  let sel = client.from(q.view).select(columns, { count: 'exact' });
  for (const [col, v] of q.filters) sel = sel.eq(col, v);
  if (q.path) sel = sel.gt(at, 0);
  if (friendIds) sel = sel.in(idCol, friendIds);
  const { data, count, error } = await sel.order(at, { ascending: false }).order(idCol, { ascending: true }).range(offset, offset + limit - 1);
  if (error) throw new Error(error.message);
  const rows = ((data ?? []) as unknown as Record<string, unknown>[]).map((r, i) => ({
    rank: offset + i + 1, userId: String(r[idCol]), username: String(r.username ?? ''), title: r.title as string | undefined, icon: r.icon as string | undefined, color: r.color as string | undefined, avatar: r.avatar as string | undefined, score: Number(r[q.score]), detail: q.detail(r), you: r[idCol] === me,
  }));
  let you: BoardResult['you'] = null;
  if (me) {
    const mine = rows.find(r => r.you);
    if (mine) you = { rank: mine.rank, score: mine.score };
    else {
      let own = client.from(q.view).select(score);
      for (const [col, v] of q.filters) own = own.eq(col, v);
      const { data: m } = await own.eq(idCol, me).order(at, { ascending: false }).limit(1);
      const mineNow = (m?.[0] as unknown as Record<string, number> | undefined)?.[q.score];
      if (mineNow != null) {
        let above = client.from(q.view).select(idCol, { count: 'exact', head: true });
        for (const [col, v] of q.filters) above = above.eq(col, v);
        if (friendIds) above = above.in(idCol, friendIds);
        const { count: c } = await above.or(`${at}.gt.${mineNow},and(${at}.eq.${mineNow},${idCol}.lt.${me})`);
        if (c !== null) you = { rank: c + 1, score: mineNow };
      }
    }
  }
  return { rows, total: count ?? rows.length, you };
}

interface PublicProfile { id: string; username: string; title: string; frame: string; icon?: string; color?: string; avatar?: string; level: number; xp: number; stats: Record<string, unknown> }
const profiles = requestCache<PublicProfile | null>(45_000);
const profileCareers = requestCache<Record<string, unknown>[]>(90_000);
const publicProfileColumns = 'id,username,title,frame,icon,color,avatar,level,xp,stats';

export function loadPublicProfile(username: string) {
  const key = username.trim().toLowerCase();
  return profiles.get(key, async () => {
    const client = await supa();
    const literal = key.replace(/[%_]/g, match => '\\' + match);
    const { data, error } = await client.from('lb_users').select(publicProfileColumns).ilike('username', literal).maybeSingle();
    if (error) throw new Error(error.message);
    return data as PublicProfile | null;
  });
}

export function loadProfileCareers(id: string) {
  return profileCareers.get(id, async () => {
    const client = await supa();
    const { data, error } = await client.from('created_players').select('career_id,name,legacy,seasons,ppg,rpg,apg,titles,mvps,hall_of_fame')
      .eq('user_id', id).order('legacy', { ascending: false }).limit(10);
    if (error) throw new Error(error.message);
    return (data ?? []) as Record<string, unknown>[];
  });
}

/** Public profile and its social context. Career stat lines load when the career section opens. */
export function loadProfile(username: string) {
  const me = getAccount().userId;
  return socialProfiles.get(JSON.stringify([me, username.trim().toLowerCase()]), () => fetchProfile(username, me));
}

const socialProfiles = requestCache<Awaited<ReturnType<typeof fetchProfile>>>(45_000);
async function fetchProfile(username: string, me: string | null) {
  const p = await loadPublicProfile(username);
  if (!p) return null;
  const client = await supa();
  const id = p.id;
  const [ach, rebuild, ghost, followers, following, clan, developerTitle] = await Promise.all([
    client.from('user_achievements').select('achievement_id').eq('user_id', id),
    client.from('rebuild_records').select('scenario,best,stars,title_in').eq('user_id', id),
    client.from('hunt_ghosts').select('rating, wins, losses, squad').eq('user_id', id).maybeSingle(),
    client.from('follows').select('target_id', { count: 'exact', head: true }).eq('target_id', id),
    me ? followingIds().then(ids => ids.includes(id), () => false) : false,
    // Their clan (name, tag and flag), shown on the profile.
    import('./clubs').then(m => m.clanOf(id)).catch(() => null),
    client.rpc('cv_player_dev_title', { player_id: id }).then(result => typeof result.data === 'string' ? result.data : null),
  ]);
  return {
    developerTitle,
    profile: p, achievements: ((ach.data ?? []) as { achievement_id: string }[]).map(a => a.achievement_id),
    rebuild: (rebuild.data ?? []) as { scenario: string; best: number; stars: number; title_in: number | null }[],
    pvp: ghost.data as { rating: number; wins: number; losses: number; squad?: unknown } | null, followers: followers.count ?? 0, following,
    clan: clan ? { name: clan.name, tag: clan.tag, flag: clan.flag, open: clan.open } : null,
  };
}

/** Follow or unfollow a GM (cloud/friends.ts keeps the list; cached boards and profiles start over). */
export const setFollow = (targetId: string, on: boolean): Promise<void> => follow(targetId, on);
onFollowsChanged(() => { boards.clear(); socialProfiles.clear(); activity.clear(); });

export async function report(targetId: string, reason: string): Promise<void> {
  const client = await supa();
  const me = getAccount().userId;
  if (!me) throw new Error('Log in first.');
  const { error } = await client.from('reports').insert({ reporter: me, target: targetId, reason: reason.slice(0, 200) });
  if (error) throw new Error(error.message);
}

export async function searchUsers(prefix: string) {
  const client = await supa();
  const { data, error } = await client.from('lb_users').select('id,username,title,level,icon,color,avatar').ilike('username', `${prefix.replace(/[%_]/g, '')}%`).order('xp', { ascending: false }).limit(10);
  if (error) throw error;
  return (data ?? []) as { id: string; username: string; title: string; level: number; icon?: string; color?: string; avatar?: string }[];
}

const rarity = requestCache<Record<string, number>>(300_000);
export function achievementRarity(): Promise<Record<string, number>> {
  return rarity.get('all', async () => {
    const client = await supa();
    const { data, error } = await client.from('achievement_rarity').select('achievement_id,pct');
    if (error) throw new Error(error.message);
    return Object.fromEntries(((data ?? []) as { achievement_id: string; pct: number }[]).map(r => [r.achievement_id, Number(r.pct)]));
  });
}

export interface ActivityItem { at: string; username: string; icon?: string; color?: string; text: string }
const BOARD_NAME: Record<string, string> = { hunt: 'the Weekly Hunt', perfect: 'the 82-0 Challenge', category: 'the original Weekly Category Challenge', perfect_hard: 'the tougher Daily 82-0', category_hard: 'the tougher Weekly Category Challenge', career: 'Career of the Week', rebuild: 'Rebuild of the Week', guess: 'Guess the Player', hilo: 'Higher or Lower', bracket: 'the Bracket Challenge' };
/** What the GMs you follow have been up to: their latest weekly-board results and Daily Legend runs, newest first. */
export async function friendActivity(limit = 20, refresh?: string): Promise<ActivityItem[]> {
  const me = getAccount().userId;
  // The menu phone, the inbox and the Friends page ask for the same list: one read a minute serves all three.
  return me ? (await activity.get(me, () => fetchActivity(ACTIVITY_ROWS), refresh)).slice(0, limit) : [];
}
const ACTIVITY_ROWS = 30;
const activity = requestCache<ActivityItem[]>(55_000, 4);
async function fetchActivity(limit: number): Promise<ActivityItem[]> {
  const ids = await followingIds();
  if (!ids.length) return [];
  const client = await supa();
  const [weekly, daily] = await Promise.all([
    client.from('lb_weekly').select('updated_at,username,icon,color,score,board,detail').in('user_id', ids).order('updated_at', { ascending: false }).limit(limit),
    client.from('lb_daily').select('day,username,icon,color,won,wins,losses,stop').in('user_id', ids).order('day', { ascending: false }).limit(limit),
  ]);
  if (weekly.error || daily.error) throw new Error('Could not load friend activity.');
  const items: ActivityItem[] = [];
  for (const r of (weekly.data ?? []) as Record<string, unknown>[]) items.push({ at: String(r.updated_at ?? ''), username: String(r.username ?? ''), icon: r.icon as string | undefined, color: r.color as string | undefined,
    text: `scored ${Number(r.score).toLocaleString()} on ${BOARD_NAME[String(r.board)] ?? String(r.board)}${r.detail ? ` (${String(r.detail).slice(0, 60)})` : ''}` });
  for (const r of (daily.data ?? []) as Record<string, unknown>[]) items.push({ at: `${String(r.day)}T12:00:00Z`, username: String(r.username ?? ''), icon: r.icon as string | undefined, color: r.color as string | undefined,
    text: r.won ? `won the Daily Legend (${r.wins}-${r.losses} in games)` : `reached series ${Number(r.stop) + 1} of the Daily Legend` });
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

const WEEKLY_LABEL: Record<string, string> = { hunt: 'Weekly Hunt', perfect: 'Daily 82-0 (original rules)', perfect_hard: 'Daily 82-0 (tougher rules)', category_hard: 'Category Challenge (tougher rules)', rebuild: 'Rebuild of the Week', career: 'Career of the Week', guess: 'Guess the Player', hilo: 'Higher or Lower', bracket: 'Bracket Challenge', category: 'Category Challenge' };

/** A GM's place on each weekly board they are on this week, best first. */
export async function loadWeeklyRanks(userId: string, week: string): Promise<{ board: string; label: string; rank: number; of: number }[]> {
  const client = await supa();
  const { data } = await client.from('lb_weekly').select('board, score').eq('user_id', userId).eq('week', week);
  const rows = (data ?? []) as { board: string; score: number }[];
  const ranked = await Promise.all(rows.map(async r => {
    const [{ count: above }, { count: of }] = await Promise.all([
      client.from('lb_weekly').select('user_id', { count: 'exact', head: true }).eq('board', r.board).eq('week', week).gt('score', r.score),
      client.from('lb_weekly').select('user_id', { count: 'exact', head: true }).eq('board', r.board).eq('week', week),
    ]);
    return { board: r.board, label: WEEKLY_LABEL[r.board] ?? r.board, rank: (above ?? 0) + 1, of: of ?? 0 };
  }));
  return ranked.sort((a, b) => a.rank - b.rank);
}
