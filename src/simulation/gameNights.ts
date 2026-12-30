import { divisionTables, movers, tableFor, titleField } from './tiers';
import type { GameResult, PlayerStatLine } from './boxscore';
import { roundName } from './bigGames';
import { computeConferenceStandings, hasConferenceStructure, type League } from './league';
import { gameLog } from './logPacking';
import { gameScore } from './playerOfGame';
import { pickPlayoffBracketSize, type PlayoffBracket, type PlayoffSeries } from './playoffs';
import { recordTargets50 } from './replayStories50';
import { worldDefOf } from './worldLeagues';

/*
 * What your last game (or stretch of games) meant: the score, the star, a game-winner to see again, the run you're on,
 * and the big moments: a playoff spot, a 50-point game, a broken record, a series won. All of it is worked out from
 * the league before and after. Nothing is saved.
 */

export interface SeriesState { round: string; roundIndex: number; game: number; toWin: number; us: number; them: number; decider: boolean; finals: boolean; over: 'won' | 'lost' | null }
export interface Night {
  key: string; gameId?: string; result: GameResult; home: boolean; us: number; them: number; opponentId: string; won: boolean; overtime: boolean;
  series?: SeriesState; playIn?: boolean;
}
export interface NightStar { playerId: string; line: PlayerStatLine; summary: string }
export interface Winner { playerId: string; text: string; possession: number }
export type MomentKind = 'title' | 'series' | 'clinch' | 'record' | 'fifty' | 'streak' | 'comeback';
export interface Moment { kind: MomentKind; title: string; detail: string; playerId?: string; /** 1 to 4: how hot a streak is. */ heat?: number }
export interface Span { nights: Night[]; moments: Moment[]; run: number; wins: number; losses: number }

const place = (r: GameResult, teamId: string) => {
  const home = r.homeTeamId === teamId;
  return { home, us: home ? r.homeScore : r.awayScore, them: home ? r.awayScore : r.homeScore, opponentId: home ? r.awayTeamId : r.homeTeamId, won: home === (r.homeScore > r.awayScore) };
};
/** Points by period for the home and away side, from the play by play. Empty when the game kept none. */
export function periodScores(r: GameResult): { period: number; home: number; away: number }[] {
  const out: { period: number; home: number; away: number }[] = [];
  let home = 0, away = 0;
  for (const e of gameLog(r)) {
    let row = out.at(-1);
    if (!row || row.period !== e.quarter) { row = { period: e.quarter, home: 0, away: 0 }; out.push(row); }
    row.home += e.homeScoreAfter - home; row.away += e.awayScoreAfter - away;
    home = e.homeScoreAfter; away = e.awayScoreAfter;
  }
  return home === r.homeScore && away === r.awayScore ? out : [];
}
function wentToOvertime(r: GameResult): boolean {
  const last = (r.topPlays ?? []).reduce((n, p) => Math.max(n, p.quarter), 0), regulation = r.regulationPeriods ?? 4;
  return last > regulation || (gameLog(r).at(-1)?.quarter ?? 0) > regulation;
}

/** Where the series stood once game `index` (0-based) was over. */
export function seriesAfter(bracket: PlayoffBracket, s: PlayoffSeries, index: number, teamId: string): SeriesState {
  let us = 0, them = 0;
  for (const g of s.games.slice(0, index + 1)) if (place(g, teamId).won) us++; else them++;
  return { round: roundName(bracket, s.round), roundIndex: s.round, game: index + 1, toWin: s.gamesToWin, us, them, decider: index + 1 === s.gamesToWin * 2 - 1 && s.gamesToWin > 1,
    finals: s.round === bracket.rounds.length - 1, over: us >= s.gamesToWin ? 'won' : them >= s.gamesToWin ? 'lost' : null };
}

/** Every game your team has played this season, oldest first, regular season and postseason. */
export function teamNights(league: League, bracket: PlayoffBracket | null | undefined, teamId: string, skip?: ReadonlySet<string>): Night[] {
  const mine = (r: GameResult | undefined) => !!r && (r.homeTeamId === teamId || r.awayTeamId === teamId);
  const night = (key: string, r: GameResult, more: Partial<Night> = {}): Night => ({ key, result: r, ...place(r, teamId), overtime: wentToOvertime(r), ...more });
  const out: Night[] = league.schedule.filter(g => g.played && mine(g.result) && !skip?.has(g.id)).sort((a, b) => a.round - b.round).map(g => night(g.id, g.result!, { gameId: g.id }));
  for (const g of bracket?.playIn ?? []) if (mine(g.result) && !skip?.has(g.id)) out.push(night(g.id, g.result!, { playIn: true }));
  for (const s of bracket?.rounds.flat() ?? []) s.games.forEach((r, i) => { const key = `${s.id}:${i}`; if (mine(r) && !skip?.has(key)) out.push(night(key, r, { series: seriesAfter(bracket!, s, i, teamId) })); });
  return out;
}
/** The keys of those games alone: cheap enough for every change of the league. */
export function playedKeys(league: League, bracket: PlayoffBracket | null | undefined, teamId: string): Set<string> {
  const keys = new Set<string>();
  for (const g of league.schedule) if (g.played && g.result && (g.homeTeamId === teamId || g.awayTeamId === teamId)) keys.add(g.id);
  for (const g of bracket?.playIn ?? []) if (g.result && (g.teamAId === teamId || g.teamBId === teamId)) keys.add(g.id);
  for (const s of bracket?.rounds.flat() ?? []) if (s.teamAId === teamId || s.teamBId === teamId) s.games.forEach((_, i) => keys.add(`${s.id}:${i}`));
  return keys;
}

/** The run a team is on in the regular season: 5 is five wins in a row, -3 three losses. */
export function currentRun(league: League, teamId: string, dropLast = 0): number {
  const games = league.schedule.filter(g => g.played && g.result && (g.homeTeamId === teamId || g.awayTeamId === teamId)).sort((a, b) => a.round - b.round);
  if (dropLast) games.splice(-dropLast);
  let run = 0;
  for (let i = games.length - 1; i >= 0; i--) {
    const won = place(games[i].result!, teamId).won;
    if (run && won !== run > 0) break;
    run += won ? 1 : -1;
  }
  return run;
}
/** How hot a winning run is: 0 below three wins, then a step at 3, 5, 8 and 12. */
export const heatOf = (run: number) => run >= 12 ? 4 : run >= 8 ? 3 : run >= 5 ? 2 : run >= 3 ? 1 : 0;

export type Clinched = 'top' | 'playoffs' | 'playin' | 'promotion';
/** What nobody can take away any more, with every other team winning out. A tie counts as a threat. */
export function clinched(league: League, teamId: string): Clinched | null {
  const left = new Map<string, number>();
  for (const g of league.schedule) if (!g.played) for (const id of [g.homeTeamId, g.awayTeamId]) left.set(id, (left.get(id) ?? 0) + 1);
  const world = worldDefOf(league), conference = !world && hasConferenceStructure(league) ? league.teams.find(t => t.teamId === teamId)?.conferenceId : undefined;
  const both = conference ? computeConferenceStandings(league) : null, seeded = !!both && both.east.length >= 8 && both.west.length >= 8;
  const rows = seeded ? both![conference!] : tableFor(league, teamId), me = rows.find(r => r.teamId === teamId);
  if (!me || !me.wins) return null;
  const threats = rows.filter(r => r.teamId !== teamId && r.wins + (left.get(r.teamId) ?? 0) >= me.wins).length;
  const playIn = seeded && league.rulesSettings?.playInEnabled !== false && both!.east.length >= 10 && both!.west.length >= 10;
  if (league.tiers) {
    const tables = divisionTables(league), at = tables.findIndex(t => t.some(r => r.teamId === teamId));
    if (at > 0) return threats < movers(tables[at - 1].length, rows.length) ? 'promotion' : null;
    return threats < 1 ? 'top' : threats < titleField(league).size ? 'playoffs' : null;
  }
  const spots = seeded ? playIn ? 6 : 8 : Math.min(world?.playoffs.teams ?? 16, pickPlayoffBracketSize(league.teams.length));
  return threats < 1 ? 'top' : threats < spots ? 'playoffs' : playIn && threats < 10 ? 'playin' : null;
}

export function starOf(nights: Night[]): (NightStar & { night: Night }) | null {
  let best: (NightStar & { night: Night }) | null = null, top = -Infinity;
  for (const night of nights) for (const line of Object.values((night.home ? night.result.homeBox : night.result.awayBox).players)) {
    const score = line.minutes > 0 ? gameScore(line) : -Infinity;
    if (score <= top) continue;
    top = score;
    const extra = [line.stl >= 3 ? `${line.stl} STL` : '', line.blk >= 3 ? `${line.blk} BLK` : '', line.tpm >= 5 ? `${line.tpm} threes` : ''].filter(Boolean);
    best = { playerId: line.playerId, line, night, summary: [`${line.points} PTS`, `${line.oreb + line.dreb} REB`, `${line.ast} AST`, ...extra].join(' · ') };
  }
  return best;
}
/** The shot that won it, when there was one late: yours or theirs. */
export function winnerOf(night: Night): Winner | null {
  const p = night.result.topPlays?.find(x => x.kind === 'gameWinner');
  return p ? { playerId: p.playerId, text: p.text, possession: p.possession } : null;
}

/** Marks high enough to be worth a moment. A new league's young record book (an old mark far below these) doesn't count yet. */
const FLOOR = { pts: 45, tpm: 9, ast: 17, reb: 22, stl: 7, blk: 8 } as const;
const WORD = { pts: 'points', tpm: 'threes', ast: 'assists', reb: 'rebounds', stl: 'steals', blk: 'blocks' } as const;
const amount = (l: PlayerStatLine, stat: keyof typeof FLOOR) => stat === 'reb' ? l.oreb + l.dreb : stat === 'pts' ? l.points : l[stat];

/** Everything between two looks at the league: your new games and what they add up to. Null when you haven't played. */
export function spanBetween(before: { league: League; bracket: PlayoffBracket | null }, after: { league: League; bracket: PlayoffBracket | null }, teamId: string, seen = playedKeys(before.league, before.bracket, teamId)): Span | null {
  const nights = teamNights(after.league, after.bracket, teamId, seen);
  if (!nights.length) return null;
  const name = after.league.teams.find(t => t.teamId === teamId)?.name ?? teamId;
  const wins = nights.filter(n => n.won).length, moments: Moment[] = [];
  const last = nights.at(-1)!;

  // The postseason: a title, a series won, the run's end.
  if (last.series?.over === 'won') {
    const s = last.series, score = `${s.us}-${s.them}`;
    moments.push(s.finals ? { kind: 'title', title: 'Champions', detail: `${name} win the title, ${score}.` } : { kind: 'series', title: `${s.round} won`, detail: s.them === 0 ? `A sweep. On to the next round.` : `${score}. On to the next round.` });
  }
  // A spot nobody can take away.
  const regular = nights.filter(n => n.gameId);
  if (regular.length) {
    const now = clinched(after.league, teamId), was = clinched(before.league, teamId), rank = { playin: 1, promotion: 3, playoffs: 2, top: 3 };
    if (now && rank[now] > (was ? rank[was] : 0)) {
      const conference = after.league.teams.find(t => t.teamId === teamId)?.conferenceId;
      moments.push(now === 'top' ? { kind: 'clinch', title: 'The No. 1 seed is yours', detail: conference ? `Nobody in the ${conference === 'east' ? 'East' : 'West'} can catch ${name}.` : `Nobody can catch ${name}.` }
        : now === 'promotion' ? { kind: 'clinch', title: 'You are going up', detail: `Nobody can keep ${name} from promotion now.` }
        : now === 'playoffs' ? { kind: 'clinch', title: 'Playoffs clinched', detail: `${name} are in, whatever happens from here.` } : { kind: 'clinch', title: 'Play-in clinched', detail: `At worst, ${name} play for a spot.` });
    }
  }
  // Records and 50-point games, the best one of each player.
  const targets = [...recordTargets50(before.league, [teamId]), ...recordTargets50(before.league, [teamId], true).map(t => ({ ...t, playoffs: true }))];
  for (const night of nights) for (const line of Object.values((night.home ? night.result.homeBox : night.result.awayBox).players)) {
    const broken = targets.filter(t => ('playoffs' in t) === !night.gameId && amount(line, t.stat) > t.value && amount(line, t.stat) >= FLOOR[t.stat] && t.value >= FLOOR[t.stat] * .75).sort((a, b) => Number(b.scope === 'league') - Number(a.scope === 'league') || amount(line, b.stat) / FLOOR[b.stat] - amount(line, a.stat) / FLOOR[a.stat])[0];
    if (broken) {
      const n = amount(line, broken.stat), who = broken.scope === 'league' ? 'anyone' : name;
      moments.push({ kind: 'record', playerId: line.playerId, title: `${n} ${WORD[broken.stat]}, a new record`, detail: `The most in a ${night.gameId ? '' : 'playoff '}game by ${who} in this league. ${broken.holder ? `${broken.holder} had ${broken.value}.` : `The old mark was ${broken.value}.`}` });
    } else if (line.points >= 50) moments.push({ kind: 'fifty', playerId: line.playerId, title: `${line.points} points`, detail: `${line.playerId} went for ${line.points} on ${line.fgm} of ${line.fga} shooting.` });
  }
  // The run you're on, or the one that just ended.
  const run = currentRun(after.league, teamId), old = currentRun(after.league, teamId, regular.length);
  if (regular.length && last.gameId) {
    if (heatOf(run) > (nights.length === 1 ? heatOf(run - 1) : 0) || (run >= 5 && nights.length === 1)) moments.push({ kind: 'streak', heat: heatOf(run), title: `${run} wins in a row`, detail: run >= 12 ? 'Nobody wants to play you.' : run >= 8 ? 'The whole league is watching.' : run >= 5 ? 'You can feel it in the building.' : 'Something is building.' });
    else if (old <= -3 && run > 0 && nights.length === 1) moments.push({ kind: 'comeback', title: 'Back in the win column', detail: `The losing stops at ${-old}.` });
    else if (old >= 5 && run < 0 && nights.length === 1) moments.push({ kind: 'comeback', title: `The ${old}-game run is over`, detail: 'Start the next one tomorrow.' });
  }
  const order: MomentKind[] = ['title', 'series', 'clinch', 'record', 'fifty', 'streak', 'comeback'];
  return { nights, moments: moments.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).slice(0, 5), run, wins, losses: nights.length - wins };
}
