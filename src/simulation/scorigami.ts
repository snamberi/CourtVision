import type { League } from './league';
import type { GameResult } from './boxscore';

/*
 * Every final score the league has seen. The current season is read from its games; when a season ends, its scores are
 * folded into one short text: five letters for each different score (winner, loser, how often), so forty seasons take
 * about as much room as one box score.
 */
export interface ScoreLog { /** The first season counted. */ from: string; s: string }
export interface SeenScore { win: number; lose: number; times: number; /** First seen this season. */ fresh: boolean }

const two = (n: number) => Math.min(1295, Math.max(0, n)).toString(36).padStart(2, '0');
const key = (win: number, lose: number) => two(win) + two(lose);
function unpack(log: ScoreLog | undefined): Map<string, number> {
  const out = new Map<string, number>(), s = log?.s ?? '';
  for (let i = 0; i + 5 <= s.length; i += 5) out.set(s.slice(i, i + 4), parseInt(s[i + 4], 36));
  return out;
}
/** This season's finished games, playoffs included. Between seasons the old schedule is still there but already counted. */
const COUNTED = new Set(['draft', 'resign_waive', 'free_agency']);
function* finals(league: League, after = false): Generator<GameResult> {
  if (!after && COUNTED.has(league.seasonPhase ?? '')) return;
  for (const g of league.schedule) if (g.played && g.result) yield g.result;
  for (const g of league.playoffBracket?.playIn ?? []) if (g.result) yield g.result;
  for (const s of league.playoffBracket?.rounds.flat() ?? []) yield* s.games;
}
const scoreOf = (r: GameResult): [number, number] => r.homeScore > r.awayScore ? [r.homeScore, r.awayScore] : [r.awayScore, r.homeScore];

/** Folds the season that just ended into the log. */
export function foldScores(league: League): ScoreLog | undefined {
  const seen = unpack(league.scorigami);
  let any = false;
  for (const r of finals(league, true)) { any = true; const k = key(...scoreOf(r)); seen.set(k, Math.min(35, (seen.get(k) ?? 0) + 1)); }
  return any || league.scorigami ? { from: league.scorigami?.from ?? league.season ?? '', s: [...seen].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([k, n]) => k + n.toString(36)).join('') } : undefined;
}

export interface Scorigami { scores: SeenScore[]; games: number; from: string; /** This season's scores nobody had seen before, latest last. */ fresh: { win: number; lose: number; result: GameResult }[] }
const cache = new WeakMap<League['schedule'], { log: ScoreLog | undefined; bracket: League['playoffBracket']; value: Scorigami }>();
export function scorigami(league: League): Scorigami {
  const hit = cache.get(league.schedule);
  if (hit && hit.log === league.scorigami && hit.bracket === league.playoffBracket) return hit.value;
  const old = unpack(league.scorigami), now = new Map(old), fresh: Scorigami['fresh'] = [];
  for (const result of finals(league)) { const [win, lose] = scoreOf(result), k = key(win, lose); if (!now.has(k)) fresh.push({ win, lose, result }); now.set(k, (now.get(k) ?? 0) + 1); }
  const scores = [...now].map(([k, times]) => ({ win: parseInt(k.slice(0, 2), 36), lose: parseInt(k.slice(2), 36), times, fresh: !old.has(k) }));
  const value = { scores, games: scores.reduce((n, s) => n + s.times, 0), from: league.scorigami?.from ?? league.season ?? '', fresh };
  cache.set(league.schedule, { log: league.scorigami, bracket: league.playoffBracket, value });
  return value;
}
/** Is this the first time the league has seen this score? Only said once a full season is behind it, or every score is new. */
export function isNewScore(league: League, result: GameResult): boolean {
  if (!league.scorigami?.s) return false;
  const [win, lose] = scoreOf(result);
  if (unpack(league.scorigami).has(key(win, lose))) return false;
  for (const r of finals(league)) { if (r === result) return true; const [w, l] = scoreOf(r); if (w === win && l === lose) return false; }
  return true;
}
