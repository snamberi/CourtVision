/**
 * God mode's tools for a Franchise: run any team, follow a player from team to team, heal and hurt players, decide the
 * next game, and rewrite a box score. Every one of them works only while god mode (Sandbox) is on, and turning it on
 * has already taken the league off the boards, the achievements and the rewards for good (see frontOffice.ts).
 */
import type { GameResult, PlayerStatLine, TeamBoxScore } from './boxscore';
import type { InjuryRecord, League } from './league';
import type { GMLeagueExtras } from './gm';
import type { PlayerId, PlayerSeason, SeasonMilestones, SeasonStatTotals } from './types';
import { acceptJobOffer, ensureFrontOffice, markSandboxUse } from './frontOffice';
import { recordGame, rookieCheck, type RecordBook, type RecordEntry } from './records';
import { restoreMinutesIfHealthy } from './injuryReport';
import type { NextResult } from './forcedGame';

/** Kept on the league only while there is something to keep. */
export interface GodState {
  /** You run whichever team this player is on. */
  follow?: PlayerId;
  /** Teams whose next game is already decided. */
  next?: Record<string, NextResult>;
}

/** God mode is on here. Online leagues have other people in them, so it never applies there. */
export const godModeOn = (league: League) => !!league.settings.sandboxMode && !league.online;

const withGod = (league: League, patch: Partial<GodState>): League => {
  const god = Object.fromEntries(Object.entries({ ...league.god, ...patch }).filter(([, v]) => v !== undefined && !(typeof v === 'object' && !Object.keys(v).length))) as GodState;
  return { ...league, god: Object.keys(god).length ? god : undefined };
};

export const teamOfPlayer = (league: League, playerId: string | undefined) => playerId ? league.teams.find(t => t.seasons.some(p => p.playerId === playerId)) : undefined;

/* ------------------------------------------------------------ whose GM you are */

/** You become this team's GM today, whoever ran it before. The old team goes back to the AI. */
export function takeTeam(league: League, teamId: string): League {
  if (!godModeOn(league) || !league.teams.some(t => t.teamId === teamId)) return league;
  const ready = markSandboxUse(league.frontOffice ? league : ensureFrontOffice(league, teamId));
  return acceptJobOffer(ready, teamId);
}

/** Follow a player, or stop (null). */
export const setFollow = (league: League, playerId: string | null): League => godModeOn(league) ? withGod(league, { follow: playerId ?? undefined }) : league;

/** The team the followed player is on, when it isn't the one you run. Null while he is a free agent or you follow nobody. */
export function followedMove(league: League, teamId: string | null): string | null {
  const id = godModeOn(league) ? teamOfPlayer(league, league.god?.follow)?.teamId ?? null : null;
  return id && id !== teamId ? id : null;
}

/** For the season player (Auto Play): your job moves with him between seasons too. */
export function followNow(league: League, teamId: string | null): { league: League; teamId: string | null } {
  const to = followedMove(league, teamId);
  return to ? { league: takeTeam(league, to), teamId: to } : { league, teamId };
}

/* ------------------------------------------------------------ the next game */

export const setNextResult = (league: League, teamId: string, result: NextResult | null): League => {
  if (!godModeOn(league)) return league;
  const next = { ...league.god?.next };
  if (result) next[teamId] = result; else delete next[teamId];
  return withGod(league, { next });
};

/* ------------------------------------------------------------ injuries */

export const INJURY_LENGTHS = [
  { games: 1, label: '1 game' }, { games: 7, label: '2 weeks' }, { games: 20, label: '6 weeks' }, { games: 41, label: 'Half the season' }, { games: 82, label: 'Out for the season' },
] as const;

/** Healthy again, with nothing left over from the injury. */
export function healPlayers(league: League, playerIds: string[]): League {
  if (!godModeOn(league)) return league;
  const ids = new Set(playerIds.filter(id => league.injuries?.[id] || league.medical?.fragile[id]));
  if (!ids.size) return league;
  const injuries = Object.fromEntries(Object.entries(league.injuries ?? {}).filter(([id]) => !ids.has(id)));
  const medical = league.medical && { ...league.medical, fragile: Object.fromEntries(Object.entries(league.medical.fragile).filter(([id]) => !ids.has(id))) };
  const hurt = new Set(Object.values(injuries).map(i => i.teamId));
  const teams = league.teams.map(t => t.seasons.some(p => ids.has(p.playerId)) && !hurt.has(t.teamId) ? restoreMinutesIfHealthy(t) : t);
  return { ...league, injuries, teams, ...(medical ? { medical } : {}) };
}

/** Out for this many of his team's games, starting with the next one. */
export function injurePlayer(league: League, playerId: string, games: number): League {
  const team = teamOfPlayer(league, playerId);
  if (!godModeOn(league) || !team) return league;
  const out = Math.min(200, Math.max(1, Math.round(games)));
  // The doctors' choice is made for you: this many games is what was asked for.
  const record: InjuryRecord = { playerId, teamId: team.teamId, severity: out >= 20 ? 'severe' : out >= 7 ? 'moderate' : 'minor', gamesRemaining: out, totalGames: out, treatment: 'standard' };
  return { ...league, injuries: { ...league.injuries, [playerId]: record } };
}

/* ------------------------------------------------------------ box scores */

export type EditableStat = 'minutes' | 'points' | 'fgm' | 'fga' | 'tpm' | 'tpa' | 'ftm' | 'fta' | 'oreb' | 'dreb' | 'ast' | 'stl' | 'blk' | 'tov' | 'pf';
export type LineEdits = Record<PlayerId, Partial<Record<EditableStat, number>>>;

const whole = (n: number | undefined, fallback: number) => Number.isFinite(n) ? Math.min(999, Math.max(0, Math.round(n!))) : fallback;

/** A line that scores exactly this many: threes and free throws keep their share, misses stay misses. */
export function lineScoring(line: PlayerStatLine, points: number): PlayerStatLine {
  const target = whole(points, line.points);
  const share = line.points > 0 ? target / line.points : 0;
  const missedTwos = Math.max(0, line.fga - line.tpa - (line.fgm - line.tpm)), missedThrees = Math.max(0, line.tpa - line.tpm), missedFree = Math.max(0, line.fta - line.ftm);
  let tpm = Math.min(Math.floor(target / 3), line.points > 0 ? Math.round(line.tpm * share) : 0);
  let ftm = Math.min(target - tpm * 3, line.points > 0 ? Math.round(line.ftm * share) : 0);
  // What's left has to be twos, so an odd point goes to the line.
  if ((target - tpm * 3 - ftm) % 2) { if (target - tpm * 3 - ftm > 0) ftm++; else { tpm--; ftm += 3; } }
  const twos = (target - tpm * 3 - ftm) / 2;
  return withShots(line, { fgm: twos + tpm, fga: twos + missedTwos + tpm + missedThrees, tpm, tpa: tpm + missedThrees, ftm, fta: ftm + missedFree });
}

/** Shots that add up: no more makes than attempts, no more threes than field goals, and the points they are worth. */
function withShots(line: PlayerStatLine, shots: Pick<PlayerStatLine, 'fgm' | 'fga' | 'tpm' | 'tpa' | 'ftm' | 'fta'>): PlayerStatLine {
  const fgm = shots.fgm, tpm = Math.min(shots.tpm, fgm), ftm = shots.ftm;
  const tpa = Math.max(shots.tpa, tpm), fga = Math.max(shots.fga, fgm, tpa + (fgm - tpm)), fta = Math.max(shots.fta, ftm);
  const twos = fgm - tpm, twoTries = fga - tpa;
  const midrangeMakes = Math.min(line.midrangeMakes, twos), midrangeAttempts = Math.min(Math.max(line.midrangeAttempts, midrangeMakes), twoTries - (twos - midrangeMakes));
  return { ...line, fgm, fga, tpm, tpa, ftm, fta, points: 2 * twos + 3 * tpm + ftm, midrangeMakes, midrangeAttempts, rimMakes: twos - midrangeMakes, rimAttempts: twoTries - midrangeAttempts,
    clutchPoints: Math.min(line.clutchPoints, 2 * twos + 3 * tpm + ftm) };
}

/** One player's line after an edit. Typed points win over typed shots. */
export function editLine(line: PlayerStatLine, edit: Partial<Record<EditableStat, number>>): PlayerStatLine {
  const shots = (['fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta'] as const).some(k => edit[k] !== undefined && edit[k] !== line[k]);
  let out = shots ? withShots(line, { fgm: whole(edit.fgm, line.fgm), fga: whole(edit.fga, line.fga), tpm: whole(edit.tpm, line.tpm), tpa: whole(edit.tpa, line.tpa), ftm: whole(edit.ftm, line.ftm), fta: whole(edit.fta, line.fta) }) : line;
  if (edit.points !== undefined && edit.points !== line.points && whole(edit.points, out.points) !== out.points) out = lineScoring(out, edit.points);
  const blk = whole(edit.blk, line.blk);
  return { ...out, oreb: whole(edit.oreb, line.oreb), dreb: whole(edit.dreb, line.dreb), ast: whole(edit.ast, line.ast), stl: whole(edit.stl, line.stl), blk, blkAtt: Math.max(line.blkAtt, blk),
    tov: whole(edit.tov, line.tov), pf: whole(edit.pf, line.pf), minutes: Number.isFinite(edit.minutes) ? Math.min(400, Math.max(0, edit.minutes!)) : line.minutes };
}

const boxPoints = (box: TeamBoxScore) => Object.values(box.players).reduce((n, l) => n + l.points, 0);

/** The game with these lines in it, its score added up again. Its replay no longer matches, so it goes. */
export function editedResult(result: GameResult, edits: LineEdits): GameResult {
  const side = (box: TeamBoxScore): TeamBoxScore => {
    const players = Object.fromEntries(Object.entries(box.players).map(([id, line]) => [id, edits[id] ? editLine(line, edits[id]) : line]));
    // Points no player is credited with (a team technical in an older game) stay with the team.
    return { ...box, players, points: boxPoints({ ...box, players }) + (box.points - boxPoints(box)) };
  };
  const homeBox = side(result.homeBox), awayBox = side(result.awayBox);
  const { packedLog: _log, topPlays: _plays, recordTargets50: _targets, ...rest } = result;
  return { ...rest, homeBox, awayBox, homeScore: homeBox.points, awayScore: awayBox.points, possessionLog: [] };
}

const SUMS = ['minutes', 'points', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'oreb', 'dreb', 'ast', 'stl', 'blk', 'tov', 'pf', 'ba', 'blkAtt', 'clutchPoints'] as const satisfies readonly (keyof SeasonStatTotals & keyof PlayerStatLine)[];
const shift = (totals: SeasonStatTotals, from: PlayerStatLine, to: PlayerStatLine): SeasonStatTotals => {
  const out = { ...totals };
  for (const key of SUMS) out[key] = Math.max(0, totals[key] + to[key] - from[key]);
  out.gamesPlayed = Math.max(0, totals.gamesPlayed + (to.minutes > 0 ? 1 : 0) - (from.minutes > 0 ? 1 : 0));
  return out;
};

type Highs = 'gameHighPoints' | 'gameHighRebounds' | 'gameHighAssists' | 'gameHighSteals' | 'gameHighBlocks';
const HIGHS: [Highs, (l: PlayerStatLine) => number][] = [
  ['gameHighPoints', l => l.points], ['gameHighRebounds', l => l.oreb + l.dreb], ['gameHighAssists', l => l.ast], ['gameHighSteals', l => l.stl], ['gameHighBlocks', l => l.blk],
];
function shiftMilestones(m: SeasonMilestones, from: PlayerStatLine, to: PlayerStatLine, others: PlayerStatLine[]): SeasonMilestones {
  const tens = (l: PlayerStatLine) => l.minutes > 0 ? [l.points, l.oreb + l.dreb, l.ast, l.stl, l.blk].filter(v => v >= 10).length : 0;
  const twenties = (l: PlayerStatLine) => [l.points, l.oreb + l.dreb, l.ast].filter(v => v >= 20).length;
  const count = (now: number | undefined, was: boolean, is: boolean) => Math.max(0, (now ?? 0) + (is ? 1 : 0) - (was ? 1 : 0));
  const out: SeasonMilestones = { ...m,
    doubleDoubles: count(m.doubleDoubles, tens(from) >= 2, tens(to) >= 2), tripleDoubles: count(m.tripleDoubles, tens(from) >= 3, tens(to) >= 3),
    quadrupleDoubles: count(m.quadrupleDoubles, tens(from) >= 4, tens(to) >= 4), quintupleDoubles: count(m.quintupleDoubles, tens(from) >= 5, tens(to) >= 5),
    games20: count(m.games20, from.points >= 20, to.points >= 20), fiftyPointGames: count(m.fiftyPointGames, from.points >= 50, to.points >= 50),
    twentyTwenty: count(m.twentyTwenty, twenties(from) >= 2, twenties(to) >= 2), triple20: count(m.triple20, twenties(from) >= 3, twenties(to) >= 3) };
  // A season high that came from this game is looked up again in his other games.
  for (const [key, value] of HIGHS) out[key] = value(to) >= m[key] ? value(to) : value(from) >= m[key] ? Math.max(value(to), ...others.map(value)) : m[key];
  return out;
}

/** Takes this game's old lines out of the single-game records and puts the new ones in. */
function moveRecords(league: League, before: GameResult, after: GameResult): RecordBook | undefined {
  if (!league.recordBook) return undefined;
  const ctx = { season: league.season ?? '', playoffs: false, isRookie: rookieCheck(league) };
  const old = recordGame(undefined, before, ctx).game;
  let date: string | undefined;
  const same = (a: RecordEntry, b: RecordEntry) => a.value === b.value && a.playerId === b.playerId && a.teamId === b.teamId && a.opponentId === b.opponentId && a.season === b.season && a.detail === b.detail;
  const game = Object.fromEntries(Object.entries(league.recordBook.game).map(([key, entries]) => {
    const gone = old[key];
    return [key, gone ? entries.filter(e => { const hit = gone.some(g => same(g, e)); if (hit) date ??= e.date; return !hit; }) : entries];
  }));
  return recordGame({ ...league.recordBook, game }, after, { ...ctx, date });
}

/**
 * Rewrites a finished regular-season game and everything counted from it: the score and both records, each player's
 * season totals, double-doubles and highs, the coaches' records and the single-game record book.
 */
export function editBoxScore(league: League, extras: GMLeagueExtras, gameId: string, edits: LineEdits): { league: League; extras: GMLeagueExtras } {
  if (!godModeOn(league)) throw new Error('Turn on god mode to change a box score.');
  const index = league.schedule.findIndex(g => g.id === gameId), game = league.schedule[index];
  if (!game?.result) throw new Error('That game has no box score to change.');
  const before = game.result, after = editedResult(before, edits);
  if (after.homeScore === after.awayScore) throw new Error('A game can’t end level. Give one team another point.');
  const lines = (r: GameResult) => ({ ...r.homeBox.players, ...r.awayBox.players });
  const from = lines(before), to = lines(after);
  const homeIds = new Set(Object.keys(before.homeBox.players));
  const schedule = league.schedule.map((g, i) => i === index ? { ...g, result: after } : g);
  const patch = (p: PlayerSeason): PlayerSeason => {
    const was = from[p.playerId], is = to[p.playerId];
    if (!was || was === is) return p;
    const others = schedule.flatMap((g, i) => i !== index && g.result ? [g.result.homeBox.players[p.playerId] ?? g.result.awayBox.players[p.playerId]].filter(l => !!l) : []);
    const teamId = homeIds.has(p.playerId) ? before.homeTeamId : before.awayTeamId;
    return { ...p, ...(p.seasonStats ? { seasonStats: shift(p.seasonStats, was, is) } : {}), ...(p.seasonMilestones ? { seasonMilestones: shiftMilestones(p.seasonMilestones, was, is, others) } : {}),
      // Traded since: the game belongs to his time with that team.
      ...(p.seasonStints && p.teamId !== teamId ? { seasonStints: p.seasonStints.map(s => s.teamId === teamId ? { ...s, stats: shift(s.stats, was, is) } : s) } : {}) };
  };
  const flipped = (before.homeScore > before.awayScore) !== (after.homeScore > after.awayScore);
  const teams = league.teams.map(t => {
    const seasons = t.seasons.some(p => from[p.playerId] && from[p.playerId] !== to[p.playerId]) ? t.seasons.map(patch) : t.seasons;
    const played = t.teamId === before.homeTeamId || t.teamId === before.awayTeamId;
    if (!flipped || !played || !t.coachIdentity) return seasons === t.seasons ? t : { ...t, seasons };
    const won = (t.teamId === after.homeTeamId) === (after.homeScore > after.awayScore), by = won ? 1 : -1;
    return { ...t, seasons, coachIdentity: { ...t.coachIdentity, careerWins: Math.max(0, t.coachIdentity.careerWins + by), careerLosses: Math.max(0, t.coachIdentity.careerLosses - by) } };
  });
  const recordBook = moveRecords(league, before, after);
  return { league: { ...league, schedule, teams, ...(recordBook ? { recordBook } : {}) }, extras: { ...extras, freeAgents: extras.freeAgents.map(patch) } };
}

/** The lines that give a game this final score: each team's points are shared out the way they were scored. */
export function editsForScore(result: GameResult, home: number, away: number): LineEdits {
  const edits: LineEdits = {};
  for (const [box, target] of [[result.homeBox, whole(home, result.homeScore)], [result.awayBox, whole(away, result.awayScore)]] as const) {
    const lines = Object.values(box.players).filter(l => l.minutes > 0).sort((a, b) => b.points - a.points);
    const loose = box.points - boxPoints(box), sum = Math.max(1, boxPoints(box));
    let left = Math.max(0, target - loose);
    if (!lines.length || target === box.points) continue;
    lines.forEach((l, i) => { const points = i === lines.length - 1 ? left : Math.min(left, Math.round(l.points / sum * (target - loose))); left -= points; edits[l.playerId] = { points }; });
    // Rounding leaves a point or two: they go to the top scorer, not the last man.
    const last = lines[lines.length - 1], extra = (edits[last.playerId].points ?? 0) - Math.round(last.points / sum * (target - loose));
    if (extra && lines.length > 1) { edits[last.playerId].points! -= extra; edits[lines[0].playerId].points! += extra; }
  }
  return edits;
}
