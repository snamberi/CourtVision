import type { CareerMeta, CareerYear } from './career';
import { topRivals, type CareerMatchup } from './headToHead';
import { isUniverseCareer } from './modes';

/*
 * What is kept of a career once it is over.
 *
 * The account (public.progress) gets a summary: what the leaderboards, XP, Hall of Fame and career achievements are
 * worked out from, and nothing else. The full career stays on the device where it was played. A summary has the shape of
 * a career, so everything that counts careers (server/derive.ts, profile.ts) reads both the same way, and so does an
 * older version of the game.
 */

const COUNTED = ['gamesPlayed', 'points', 'oreb', 'dreb', 'ast', 'stl', 'blk'] as const;

/** A finished career as the account keeps it; anything else (a career still being played, a summary) as it is. */
export function careerSummary<T>(career: T): T {
  const c = career as unknown as CareerMeta;
  if (c?.status !== 'retired' || c.summary || !Array.isArray(c.years)) return career;
  const optional = Object.fromEntries((['mode', 'weekly', 'draftYear', 'difficulty', 'setup', 'cloudOwner', 'paid'] as const).flatMap(k => (c[k] === undefined ? [] : [[k, c[k]]])));
  return {
    version: 1, id: c.id, createdAt: c.createdAt, updatedAt: c.updatedAt, status: c.status, playerId: c.playerId, identity: c.identity, retired: c.retired, ...optional,
    // Empty, so that an older version of the game can still open it.
    prime: {}, progress: {}, training: [], notes: [],
    years: c.years.map(y => ({ season: y?.season, stats: Object.fromEntries(COUNTED.map(k => [k, y?.stats?.[k] ?? 0])), awards: (y?.awards ?? []).map(a => ({ key: a.key })) })),
    summary: { peak: Math.max(0, ...c.years.map(y => y?.overall || 0)) },
  } as unknown as T;
}

/** Opponents a finished career keeps its records against: the ones faced most, and the ones who scored the most on him. */
export const RIVALS_KEPT = 12;

function keptRivals(years: readonly CareerYear[]): Set<string> {
  const seasons = years.map(y => y.headToHead), kept = new Set(topRivals(seasons, RIVALS_KEPT / 2).map(r => r.opponentId));
  const points = new Map<string, number>(), scored = (row: CareerMatchup) => (row.regular?.opponent.pts ?? 0) + (row.postseason?.opponent.pts ?? 0);
  for (const row of seasons.flatMap(rows => rows ?? [])) points.set(row.opponentId, (points.get(row.opponentId) ?? 0) + scored(row));
  for (const [name] of [...points].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) if (kept.size < RIVALS_KEPT) kept.add(name);
  return kept;
}

/**
 * A finished career as its own device keeps it: everything but the records against some 950 opponents, which alone
 * came to 1.6 MB a career and were read every time the careers were listed. (A Universe keeps its box scores anyway.)
 */
export function finishedCareer<T extends CareerMeta>(meta: T): T {
  if (meta?.status !== 'retired' || isUniverseCareer(meta) || !meta.years?.some(y => (y?.headToHead?.length ?? 0) > RIVALS_KEPT)) return meta;
  const kept = keptRivals(meta.years);
  return { ...meta, years: meta.years.map(y => (y.headToHead ? { ...y, headToHead: y.headToHead.filter(row => kept.has(row.opponentId)) } : y)) };
}

/** Whether `here` has to stay when `incoming` arrives from the account or a backup: a summary never replaces the full career. */
export const keepsFull = (here: CareerMeta | undefined, incoming: CareerMeta): boolean => !!incoming.summary && here?.status === 'retired' && !here.summary;
