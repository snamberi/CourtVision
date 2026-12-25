import type { GameResult, PlayerStatLine } from './boxscore';
import type { PlayoffSeries } from './playoffs';
import { seededRandom, type AwardVote, type VoteLine } from './awardVoting';

/* The Finals MVP vote: eleven media voters, one name each, right after the last buzzer.
 *
 * The champions have the best player in almost every series, but voters look at both teams. In 1969 Jerry West won it from
 * the losing side: 37.9 points a game and 42-13-12 in a Game 7 the Lakers lost by two. In 2015 LeBron James got 4 of the 11
 * votes in a six-game loss. Nothing here forces that to happen. A man on the losing team has to be far better than anyone on
 * the winning one, and less so the closer the series was: a sweep all but rules it out, a Game 7 lost by a basket does not.
 * Three of the eleven never vote for a loser. */

export const FINALS_VOTERS = 11;
/** Voters who only consider champions. */
const CHAMPIONS_ONLY = 3;

export interface FinalsCase {
  playerId: string; teamId: string; champion: boolean; games: number;
  ppg: number; rpg: number; apg: number; spg: number; bpg: number;
  /** What voters saw: points, rebounds, assists, stops and efficiency, with the last game counting a little extra. */
  index: number;
  /** The formula before Update 51. */
  classic?: number;
}
export interface FinalsMvpVote {
  vote: AwardVote;
  winner: FinalsCase;
  /** Set when the winner's team lost the series. */
  exception?: string;
}

interface Totals { games: number; points: number; reb: number; ast: number; stl: number; blk: number; tov: number; attempts: number; last: number }
const production = (points: number, reb: number, ast: number, stl: number, blk: number, tov: number, attempts: number, usual: number) =>
  points + 1.2 * reb + 1.5 * ast + 1.5 * (stl + blk) - .5 * tov + Math.max(-4, Math.min(4, .35 * (points - usual * attempts)));
const shots = (l: PlayerStatLine) => l.fga + .44 * l.fta;
const lineOf = (l: PlayerStatLine, usual: number) => production(l.points, l.oreb + l.dreb, l.ast, l.stl, l.blk, l.tov, shots(l), usual);
const r1 = (v: number) => Math.round(v * 10) / 10;

/** How much better than the best champion a player on the losing side has to be, in index points a game. */
export function losingSidePenalty(games: number, aggregatePerGame: number, lastMargin: number, bigFinish: boolean): number {
  const base = games <= 5 ? 25 : games === 6 ? 22 : 18;
  // Aggregate score from the losing side: within a basket a game, or even ahead, over the whole series.
  const close = Math.max(0, Math.min(6, 4 + aggregatePerGame * 1.6));
  const lastGame = games >= 6 && lastMargin <= 5 ? (games >= 7 ? 5 : 2.5) : 0;
  return base - close - lastGame - (bigFinish && lastGame > 0 ? 3 : 0);
}

export function finalsMvpVote(series: PlayoffSeries | undefined, season: string, teamNames: ReadonlyMap<string, string>, championsOnly = false): FinalsMvpVote | null {
  if (!series?.winnerTeamId || !series.games.length) return null;
  const champion = series.winnerTeamId, loser = champion === series.teamAId ? series.teamBId : series.teamAId;
  const totals = new Map<string, Totals & { teamId: string }>();
  let points = 0, attempts = 0, aggregate = 0;
  const boxes = (g: GameResult) => [g.homeBox, g.awayBox];
  for (const g of series.games) for (const box of boxes(g)) for (const l of Object.values(box.players)) { points += l.points; attempts += shots(l); }
  const usual = attempts > 0 ? points / attempts : 1.1;
  series.games.forEach((g, i) => {
    aggregate += (g.homeTeamId === loser ? 1 : -1) * (g.homeScore - g.awayScore);
    for (const box of boxes(g)) for (const l of Object.values(box.players)) {
      if (l.minutes <= 0 && !championsOnly) continue;
      const t = totals.get(l.playerId) ?? { teamId: box.teamId, games: 0, points: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, attempts: 0, last: 0 };
      t.games++; t.points += l.points; t.reb += l.oreb + l.dreb; t.ast += l.ast; t.stl += l.stl; t.blk += l.blk; t.tov += l.tov; t.attempts += shots(l);
      if (i === series.games.length - 1) t.last = lineOf(l, usual);
      totals.set(l.playerId, t);
    }
  });
  const n = series.games.length, last = series.games[n - 1], lastMargin = Math.abs(last.homeScore - last.awayScore);
  const cases: (FinalsCase & { last: number })[] = [...totals].filter(([, t]) => championsOnly || t.games >= Math.min(2, n)).map(([playerId, t]) => {
    // Missed games count against him: the series is short.
    const per = (v: number) => v / t.games, average = production(per(t.points), per(t.reb), per(t.ast), per(t.stl), per(t.blk), per(t.tov), per(t.attempts), usual);
    return { playerId, teamId: t.teamId, champion: t.teamId === champion, games: t.games, ppg: r1(per(t.points)), rpg: r1(per(t.reb)), apg: r1(per(t.ast)), spg: r1(per(t.stl)), bpg: r1(per(t.blk)),
      index: (.86 * average + .14 * t.last) * (.55 + .45 * t.games / n), last: t.last,
      ...(championsOnly ? { classic: (t.points + t.ast * 1.5 + t.reb * 1.2 + t.stl * 1.5 + t.blk * 1.5 - t.tov * .5) / t.games } : {}) };
  });
  const byIndex = (a: FinalsCase, b: FinalsCase) => b.index - a.index || a.playerId.localeCompare(b.playerId);
  if (championsOnly) return classicWinner(cases, teamNames);
  const field = [...cases.filter(c => c.champion).sort(byIndex).slice(0, 5), ...cases.filter(c => !c.champion).sort(byIndex).slice(0, 2)];
  if (!field.some(c => c.champion)) return null;
  const penalty = (c: typeof field[number]) => c.champion ? 0 : losingSidePenalty(n, aggregate / n, lastMargin, c.last >= 58 && c.last >= c.index);
  const votes = new Map<string, number>();
  for (let v = 0; v < FINALS_VOTERS; v++) {
    const rng = seededRandom(`${season}|fmvp|${champion}|voter${v}`);
    const strict = v < CHAMPIONS_ONLY, weight = .8 + .4 * rng();
    let pick = field[0], best = -Infinity;
    for (const c of field) {
      const noise = (rng() + rng() + rng() - 1.5) * 4.4;
      const seen = c.index - (c.champion ? 0 : strict ? Infinity : penalty(c) * weight) + noise;
      if (seen > best) { best = seen; pick = c; }
    }
    votes.set(pick.playerId, (votes.get(pick.playerId) ?? 0) + 1);
  }
  // A split vote goes to the champion with the better series.
  const ranked = field.filter(c => votes.has(c.playerId)).sort((a, b) => votes.get(b.playerId)! - votes.get(a.playerId)! || Number(b.champion) - Number(a.champion) || byIndex(a, b));
  const lines: VoteLine[] = ranked.map(c => ({ id: c.playerId, teamId: c.teamId, teamName: teamNames.get(c.teamId) ?? c.teamId, points: votes.get(c.playerId)!, firstVotes: votes.get(c.playerId)!,
    places: [votes.get(c.playerId)!], share: Math.round(votes.get(c.playerId)! / FINALS_VOTERS * 1000) / 1000, score: r1(c.index),
    stats: { gp: c.games, pts: c.ppg, reb: c.rpg, ast: c.apg, stl: c.spg, blk: c.bpg, ...record(series, c.teamId) } }));
  const { last: _last, ...winner } = ranked[0];
  winner.index = r1(winner.index);
  const line = `${winner.ppg.toFixed(1)} points, ${winner.rpg.toFixed(1)} rebounds and ${winner.apg.toFixed(1)} assists`;
  const best = field.find(c => c.champion)!;
  const exception = winner.champion ? undefined
    : `${line} a game, and his team lost ${n === 7 ? `Game 7 by ${lastMargin}` : `in ${n}`}. The first Finals MVP from a losing team was Jerry West in 1969.`;
  const got = votes.get(winner.playerId)!;
  const vote: AwardVote = { voters: FINALS_VOTERS, pointsByPlace: [1], lines, winners: [winner.playerId], notes: [
    got === FINALS_VOTERS ? `Unanimous: all ${FINALS_VOTERS} votes` : `${got} of ${FINALS_VOTERS} votes${ranked[1] ? `, ${votes.get(ranked[1].playerId)} for ${ranked[1].playerId}` : ''}`,
    exception ? `The Jerry West exception: ${line} a game on the team that lost` : `${line} a game in the series`,
    ...(exception ? [`Best champion: ${best.playerId} with ${best.ppg.toFixed(1)} points, ${best.rpg.toFixed(1)} rebounds and ${best.apg.toFixed(1)} assists`,
      n === 7 && lastMargin <= 5 ? `The title was decided by ${lastMargin} in Game 7` : aggregate >= 0 ? 'His team outscored the champions over the series' : `The series went ${n} games`]
      : ranked.some(c => !c.champion) ? [`${ranked.find(c => !c.champion)!.playerId} got ${votes.get(ranked.find(c => !c.champion)!.playerId)} of them from the losing side`] : []),
  ] };
  return { vote, winner, ...(exception ? { exception } : {}) };
}

/** Milestone Hunts saved before Update 51: the champion with the best numbers, no vote. */
function classicWinner(cases: FinalsCase[], teamNames: ReadonlyMap<string, string>): FinalsMvpVote | null {
  let best: FinalsCase | null = null;
  for (const c of cases) if (c.champion && (!best || c.classic! > best.classic!)) best = c;
  return best && { winner: best, vote: { voters: 1, pointsByPlace: [1], winners: [best.playerId], lines: [{ id: best.playerId, teamId: best.teamId, teamName: teamNames.get(best.teamId) ?? best.teamId,
    points: 1, firstVotes: 1, places: [1], share: 1, score: r1(best.classic!) }] } };
}

function record(series: PlayoffSeries, teamId: string): { w: number; l: number } {
  const w = series.games.filter(g => (g.homeScore > g.awayScore ? g.homeTeamId : g.awayTeamId) === teamId).length;
  return { w, l: series.games.length - w };
}
