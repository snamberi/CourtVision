import type { FranchiseHistoryRecord, League } from '../simulation/league';
import { universeChapterList } from './universe';

/*
 * Universe timeline and record book (Update 51): one line per season of the league since its first Universe draft,
 * and league records across every generation, with your Universe players marked.
 */

export interface TimelineSeason {
  season: string;
  champion: string | null;
  mvp: string | null;
  finalsMvp: string | null;
  /** Your Universe players' moments that season: awards and playoff finishes, plus drafts and retirements. */
  mine: { playerId: string; text: string }[];
}

const played = (league: League): FranchiseHistoryRecord[] => (league.franchiseHistory ?? []).filter(r => !r.imported);

export function universeTimeline(league: League): TimelineSeason[] {
  const chapters = universeChapterList(league.universe);
  if (!chapters.length) return [];
  const first = chapters.map(c => c.draft?.season ?? c.seasons?.[0]?.season).filter((s): s is string => !!s).sort()[0];
  const rows = new Map<string, TimelineSeason>();
  const row = (season: string) => {
    let r = rows.get(season);
    if (!r) rows.set(season, r = { season, champion: null, mvp: null, finalsMvp: null, mine: [] });
    return r;
  };
  for (const h of played(league)) {
    if (first && h.season < first) continue;
    Object.assign(row(h.season), { champion: h.championTeamName, mvp: h.mvpPlayerId, finalsMvp: h.fmvpPlayerId });
  }
  for (const c of chapters) {
    if (c.draft) row(c.draft.season).mine.push({ playerId: c.playerId, text: c.draft.pick == null ? 'Entered the league' : `Drafted #${c.draft.pick} by ${c.draft.teamName}` });
    for (const y of c.seasons ?? []) {
      const bits = [...(y.awards ?? []).map(a => a.label)];
      if (y.finish === 'Champion') bits.unshift(`Won the title with ${y.teamName}`);
      if (bits.length) row(y.season).mine.push({ playerId: c.playerId, text: bits.join(' · ') });
    }
    if (c.retired) row(c.retired.season).mine.push({ playerId: c.playerId, text: `Retired${c.retired.hallOfFame !== 'no' ? ', Hall of Fame' : ''}` });
    if (c.job && c.retired) row(c.retired.season).mine.push({ playerId: c.playerId, text: c.job.role === 'coach' ? 'Became a head coach' : c.job.role === 'gm' ? 'Became a general manager' : 'Became coach and general manager' });
  }
  return [...rows.values()].sort((a, b) => b.season.localeCompare(a.season));
}

export interface UniverseRecord { id: string; label: string; playerId: string; value: string; season?: string; mine: boolean }

const STATS = [['pts', 'Points per game'], ['reb', 'Rebounds per game'], ['ast', 'Assists per game'], ['stl', 'Steals per game'], ['blk', 'Blocks per game']] as const;

/** Best single seasons (40+ games) and most titles and MVPs across every generation of this league. */
export function universeRecords(league: League): UniverseRecord[] {
  const mineIds = new Set(universeChapterList(league.universe).map(c => c.playerId));
  const history = played(league);
  const out: UniverseRecord[] = [];
  for (const [key, label] of STATS) {
    let best: { playerId: string; v: number; season: string } | null = null;
    for (const h of history) for (const t of h.teamSeasons ?? []) for (const p of t.roster) {
      if (p.gp < 40) continue;
      if (!best || p[key] > best.v) best = { playerId: p.playerId, v: p[key], season: h.season };
    }
    if (best) out.push({ id: key, label, playerId: best.playerId, value: best.v.toFixed(1), season: best.season, mine: mineIds.has(best.playerId) });
  }
  const most = (id: string, label: string, ids: (h: FranchiseHistoryRecord) => (string | null | undefined)[]) => {
    const count = new Map<string, number>();
    for (const h of history) for (const p of ids(h)) if (p) count.set(p, (count.get(p) ?? 0) + 1);
    const top = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    if (top) out.push({ id, label, playerId: top[0], value: String(top[1]), mine: mineIds.has(top[0]) });
  };
  most('titles', 'Most titles', h => h.championPlayerIds ?? []);
  most('mvps', 'Most MVPs', h => [h.mvpPlayerId]);
  most('fmvps', 'Most Finals MVPs', h => [h.fmvpPlayerId]);
  return out;
}
