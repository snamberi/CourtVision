import { count, type SupaEnv, type Fetch } from './supabase';
import type { Derived } from './derive';
import { weekKey } from '../src/retention/week';
import { lastWeekKey } from '../src/retention/weekLog';
import { pointsKey, type PublicWeek } from '../src/retention/weekPoints';
import { seasonOf } from '../src/cloud/ranked';

/*
 * Leaderboard honors, worked out at sync by comparing the player with everyone else on the boards. Once earned they
 * stay (a #1 finish is a #1 finish). They unlock titles, the medal icon and the prism name colour in the game
 * (src/profile/cosmetics.ts). A board needs a real field before it hands out honors, so an empty league can't. Every
 * count reads the public board views, which leave out banned accounts and the owner.
 */

const MIN_FIELD = { gm: 10, weekly: 3, daily: 3, pvp: 20, ranked: 20, podium: 5, weeklyHunt: 5 };
const enc = encodeURIComponent;

export async function computeHonors(env: SupaEnv, userId: string, d: Derived, now: Date, previous: string[], f: Fetch = fetch): Promise<string[]> {
  const honors = new Set(previous);
  const others = `user_id=neq.${userId}`;
  // The GM board, by XP.
  const gms = await count(env, `lb_gms?select=id`, f);
  if (gms >= MIN_FIELD.gm) {
    const rank = (await count(env, `lb_gms?select=id&or=(xp.gt.${d.profile.xp},and(xp.eq.${d.profile.xp},id.lt.${userId}))&id=neq.${userId}`, f)) + 1;
    if (rank <= 3) honors.add(`gm-${rank}`);
    if (rank <= 10) honors.add('gm-10');
    if (rank <= 100) honors.add('gm-100');
  }
  const trophies = Number(d.profile.stats.trophies ?? 0);
  if (Number.isFinite(trophies) && trophies > 0 && gms >= MIN_FIELD.gm) {
    const rank = (await count(env, `lb_progress?select=id&or=(trophies.gt.${trophies},and(trophies.eq.${trophies},id.lt.${userId}))&id=neq.${userId}`, f)) + 1;
    if (rank <= 3) honors.add(`trophy-${rank}`);
  }
  // Weekly boards and Daily Legends that are over: #1 of a real field.
  const today = now.toISOString().slice(0, 10), thisWeek = weekKey(now);
  for (const w of d.weekly.filter(x => x.week < thisWeek).slice(-6)) {
    const q = `lb_weekly?select=user_id&board=eq.${enc(w.board)}&week=eq.${enc(w.week)}&${others}`;
    if ((await count(env, q, f)) + 1 >= MIN_FIELD.weekly && (await count(env, `${q}&score=gt.${w.score}`, f)) === 0) honors.add('weekly-1');
  }
  // Last week's standings, where every mode counts.
  const lastWeek = pointsKey(lastWeekKey(now)), points = (d.profile.stats.weekPts as Record<string, PublicWeek> | undefined)?.[lastWeek]?.p ?? 0;
  if (points > 0) {
    const at = `stats->weekPts->${lastWeek}->p`, field = (more: number) => `lb_gms?select=id&${at}=gt.${more}&id=neq.${userId}`;
    if ((await count(env, field(0), f)) + 1 >= MIN_FIELD.weekly && (await count(env, field(points), f)) === 0) honors.add('weekly-1');
  }
  for (const day of d.daily.filter(x => x.day < today).slice(-7)) {
    const q = `lb_daily?select=user_id&day=eq.${enc(day.day)}&${others}`;
    if ((await count(env, q, f)) + 1 >= MIN_FIELD.daily && (await count(env, `${q}&score=gt.${day.score}`, f)) === 0) honors.add('daily-1');
  }
  // Ranked this month (the points board).
  const season = seasonOf(today);
  const mine = d.ranked.filter(r => r.season === season).reduce((n, r) => n + r.points, 0);
  if (mine > 0) {
    const q = `lb_ranked?select=user_id&season=eq.${enc(season)}&${others}`;
    if ((await count(env, q, f)) + 1 >= MIN_FIELD.ranked && (await count(env, `${q}&points=gt.${mine}`, f)) < 10) honors.add('ranked-10');
  }
  // The ranked season that just ended: #1, #2 or #3 of a real field.
  const lastSeason = seasonOf(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)).toISOString().slice(0, 10));
  const last = d.ranked.filter(r => r.season === lastSeason).reduce((n, r) => n + r.points, 0);
  if (last > 0) {
    const q = `lb_ranked?select=user_id&season=eq.${enc(lastSeason)}&${others}`;
    if ((await count(env, q, f)) + 1 >= MIN_FIELD.podium) {
      const place = (await count(env, `${q}&points=gt.${last}`, f)) + 1;
      if (place <= 3) honors.add(`ranked-${place}`);
    }
  }
  // Weekly Hunts that are over: the top 10% of a real field.
  for (const w of d.weekly.filter(x => x.board === 'hunt' && x.week < thisWeek).slice(-4)) {
    const q = `lb_weekly?select=user_id&board=eq.hunt&week=eq.${enc(w.week)}&${others}`;
    const field = (await count(env, q, f)) + 1;
    if (field >= MIN_FIELD.weeklyHunt && (await count(env, `${q}&score=gt.${w.score}`, f)) + 1 <= Math.max(1, Math.ceil(field * 0.1))) honors.add('hunt-week-10');
  }
  return [...honors].sort();
}

/** PvP is rated on the server (hunt_ghosts), so its honor is checked there after each result. */
export async function pvpHonor(env: SupaEnv, userId: string, rating: number, f: Fetch = fetch): Promise<boolean> {
  const q = `lb_pvp?select=user_id&user_id=neq.${userId}`;
  return (await count(env, q, f)) + 1 >= MIN_FIELD.pvp && (await count(env, `${q}&rating=gt.${rating}`, f)) < 10;
}
