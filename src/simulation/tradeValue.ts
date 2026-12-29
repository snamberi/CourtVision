import type { League } from './league';
import { computeStandings } from './league';
import type { GMLeagueExtras } from './gm';
import { computeAskingSalary, computeTradeValue } from './gm';
import type { PlayerSeason } from './types';
import { calculateOverall } from './engine/overall';
import { currentSeasonAdvanced, type PlayerAdvanced } from './advancedStats';
import { strengthRanking } from './freeAgentDecision';
import { expectedGrowth } from './growth';
import { primaryPosition } from './teamStatus';

/* How front offices value trade assets. Separate from computeTradeValue (which still drives salaries) so that:
 *  - production matters, not just ratings (PER and win shares per 48 blend into a player's worth),
 *  - contracts matter (a cheap productive deal is an asset, an overpaid one a burden),
 *  - teams see deals through their own situation (contenders pay for now, rebuilders for youth and picks),
 *  - one star is worth more than several role players (value grows steeply with quality). */

export type TeamDirection = 'contender' | 'rebuilding' | 'middle';

const directionCache = new WeakMap<League, Map<string, TeamDirection>>();
export function teamDirection(league: League, teamId: string): TeamDirection {
  let map = directionCache.get(league);
  if (!map) {
    map = new Map();
    const ranking = strengthRanking(league), n = Math.max(1, ranking.length);
    const standings = new Map(computeStandings(league).map(r => [r.teamId, r]));
    for (const [i, id] of ranking.entries()) {
      const row = standings.get(id), games = row ? row.wins + row.losses : 0;
      const pct = games >= 10 ? row!.winPct : null;
      // Contending and rebuilding only mean something in a real league; tiny sandboxes stay neutral.
      if (n < 6) { map.set(id, 'middle'); continue; }
      const byStrength = i < Math.round(n * 0.27) ? 'contender' : i >= n - Math.round(n * 0.3) ? 'rebuilding' : 'middle';
      map.set(id, pct == null ? byStrength : pct >= 0.6 ? 'contender' : pct <= 0.38 ? 'rebuilding' : byStrength);
    }
    directionCache.set(league, map);
  }
  return map.get(teamId) ?? 'middle';
}

const advancedCache = new WeakMap<League, Map<string, PlayerAdvanced>>();
function recentProduction(p: PlayerSeason, league: League): PlayerAdvanced | null {
  let current = advancedCache.get(league);
  if (!current) { current = currentSeasonAdvanced(league); advancedCache.set(league, current); }
  const now = current.get(p.playerId);
  if (now && (p.seasonStats?.minutes ?? 0) >= 400) return now;
  // Imported early-era seasons can lack PER/WS48 (NaN): only a season that recorded them counts.
  const last = [...(p.careerHistory ?? [])].reverse().find(h => h.advanced && h.stats.minutes >= 800 && Number.isFinite(h.advanced.per) && Number.isFinite(h.advanced.ws48));
  return last?.advanced ?? null;
}

/**
 * The rating you see on every page, on the scale the value curves were tuned on. Trades used to go by an older rating
 * that games and pages no longer use, so a starter could cost less than a bench player.
 */
const RATING_STEP = 0.8;
export const curveOverall = (p: PlayerSeason) => 48 + (calculateOverall(p) - 42) * RATING_STEP;

/** A player's worth in Overall-like units, before team-specific adjustments. */
export function playerTradeScore(p: PlayerSeason, league: League): number {
  const overall = curveOverall(p);
  const adv = recentProduction(p, league);
  // Production on an Overall scale: PER 15 / .100 WS48 ≈ 66, PER 25 / .200 ≈ 85.
  const production = adv ? Math.max(40, Math.min(99, 40 + adv.per * 1.5 + adv.ws48 * 40)) : overall;
  return overall * 0.8 + production * 0.2;
}

/** Steep curve: a 90 is worth several 70s. Scores are in Overall-like units. */
/**
 * A team's leader: its best player. His own team holds on to him (and prices him CORNERSTONE_PREMIUM higher) unless
 * it is tanking (rebuilding) and he is past CORNERSTONE_YOUNG, or he asked out.
 */
export const CORNERSTONE_PREMIUM = 1.35, CORNERSTONE_YOUNG = 27;
export function isProtectedCornerstone(p: PlayerSeason, league: League, teamId: string): boolean {
  const team = league.teams.find(t => t.teamId === teamId);
  if (!team || !team.seasons.some(s => s.playerId === p.playerId)) return false;
  if (p.morale?.tradeRequest) return false;
  const overall = calculateOverall(p);
  if (team.seasons.some(s => s.playerId !== p.playerId && calculateOverall(s) > overall)) return false;
  return teamDirection(league, teamId) !== 'rebuilding' || p.age <= CORNERSTONE_YOUNG;
}
/** A player from elsewhere who would become this team's leader: it prizes him as it would its own (so a star-for-star
 *  swap of equals still balances). */
export function wouldBeCornerstone(p: PlayerSeason, league: League, teamId: string): boolean {
  const team = league.teams.find(t => t.teamId === teamId);
  if (!team || team.seasons.some(s => s.playerId === p.playerId) || p.morale?.tradeRequest) return false;
  const overall = calculateOverall(p);
  if (team.seasons.some(s => calculateOverall(s) > overall)) return false;
  return teamDirection(league, teamId) !== 'rebuilding' || p.age <= CORNERSTONE_YOUNG;
}

/** The one youngster a team that isn't chasing a title builds around: he costs PROSPECT_PREMIUM more. */
export const PROSPECT_PREMIUM = 1.15;
export function isUntouchableProspect(p: PlayerSeason, league: League, teamId: string): boolean {
  const potential = (x: PlayerSeason) => x.development?.potential ?? 0;
  if (p.age > 22 || potential(p) < 82 || p.morale?.tradeRequest || teamDirection(league, teamId) === 'contender') return false;
  const team = league.teams.find(t => t.teamId === teamId);
  return !!team?.seasons.some(s => s.playerId === p.playerId) && !team.seasons.some(s => s.age <= 22 && s.playerId !== p.playerId && potential(s) > potential(p));
}

/** Everyone's Overall by position on a team, best first. */
const depthCache = new WeakMap<League['teams'][number], Map<string, { id: string; overall: number }[]>>();
function depthAt(team: League['teams'][number], position: string) {
  let chart = depthCache.get(team);
  if (!chart) {
    chart = new Map();
    for (const s of team.seasons) { const at = primaryPosition(s); chart.set(at, [...(chart.get(at) ?? []), { id: s.playerId, overall: calculateOverall(s) }]); }
    for (const list of chart.values()) list.sort((a, b) => b.overall - a.overall);
    depthCache.set(team, chart);
  }
  return chart.get(position) ?? [];
}
/**
 * How a player fits what a team has at his position: a clear upgrade on its best man there is worth a little more, a
 * third or fourth man behind better ones much less. A team lets go of its own extra bodies a little cheaper too.
 */
export function rosterFit(p: PlayerSeason, league: League, teamId: string): number {
  const team = league.teams.find(t => t.teamId === teamId);
  if (!team || team.seasons.length < 8) return 1;
  const overall = calculateOverall(p), mine = team.seasons.some(s => s.playerId === p.playerId);
  const others = depthAt(team, primaryPosition(p)).filter(s => s.id !== p.playerId), better = others.filter(s => s.overall >= overall).length;
  if (mine) return better >= 3 ? 0.88 : better === 2 ? 0.95 : 1;
  if (better === 0) return overall - (others[0]?.overall ?? 0) >= 5 && overall >= 60 ? 1.06 : 1;
  return better >= 3 ? 0.72 : better === 2 ? 0.86 : 1;
}
/**
 * How much of a career is left to buy. From the mid-thirties a player's price falls fast, however well he still plays:
 * a contender pays for this spring, a rebuilding team has no use for a last season. His own team feels half of it.
 */
export function careerLeft(p: PlayerSeason, league: League, teamId: string, dir = teamDirection(league, teamId)): number {
  const late = p.age - (dir === 'contender' ? 32 : dir === 'middle' ? 31 : 30);
  if (late <= 0) return 1;
  const left = Math.max(dir === 'rebuilding' ? 0.15 : 0.25, 1 - 0.035 * late - 0.0065 * late * late);
  return p.teamId === teamId ? (1 + left) / 2 : left;
}
/** An injured player is worth less, most of all to a team that needs him now. His own team, who knows him, marks him down half as much. */
export function injuryValue(p: PlayerSeason, league: League, teamId: string, dir = teamDirection(league, teamId)): number {
  const games = league.injuries?.[p.playerId]?.gamesRemaining ?? 0;
  if (games <= 0) return 1;
  const most = dir === 'contender' ? 0.42 : dir === 'rebuilding' ? 0.18 : 0.3;
  return 1 - Math.min(1, games / 55) * most * (p.teamId === teamId ? 0.5 : 1);
}

/** Where a player stands in his league, 0 (the last man) to 1 (the best): leagues with made-up players have their own stars. */
const standingCache = new WeakMap<League['teams'], number[]>();
export function leagueStanding(p: PlayerSeason, league: League): number {
  let all = standingCache.get(league.teams);
  if (!all) { all = league.teams.flatMap(t => t.seasons.map(calculateOverall)).sort((a, b) => a - b); standingCache.set(league.teams, all); }
  const overall = calculateOverall(p);
  let low = 0, high = all.length;
  while (low < high) { const mid = (low + high) >> 1; if (all[mid] < overall) low = mid + 1; else high = mid; }
  return all.length > 1 ? Math.min(1, low / (all.length - 1)) : 1;
}

export const assetCurve = (score: number) => 100 * Math.pow(Math.max(0, score - 35) / 55, 3.4);

/** How much of the open market's price a team asks for its own player, however little it needs him itself. */
const MARKET_FLOOR = 0.85;
export function tradeAssetValue(p: PlayerSeason, league: League, extras: GMLeagueExtras, perspectiveTeamId: string): number {
  const own = assetValueFor(p, league, extras, perspectiveTeamId, teamDirection(league, perspectiveTeamId));
  // A rebuilding team may have no use for a veteran star, but it knows what a contender would pay for one.
  if (p.teamId !== perspectiveTeamId || p.morale?.tradeRequest) return own;
  return Math.max(own, assetValueFor(p, league, extras, '', 'contender') * MARKET_FLOOR);
}

/** `perspectiveTeamId` '' asks what a contender with a fair need for him would pay. */
function assetValueFor(p: PlayerSeason, league: League, extras: GMLeagueExtras, perspectiveTeamId: string, dir: TeamDirection): number {
  const base = playerTradeScore(p, league);
  let adj = 0;
  // Youth: the growth he can really be expected to add (growth.ts), which rebuilding teams prize and contenders discount.
  adj += expectedGrowth(p) * RATING_STEP * (dir === 'rebuilding' ? 1.3 : dir === 'contender' ? 0.5 : 0.9);
  if (p.age > 30) adj -= (p.age - 30) * (dir === 'contender' ? 0.8 : 1.6);
  if (dir === 'rebuilding' && p.age >= 28) adj -= Math.min(10, (p.age - 27) * 2);
  // Contract: salary below a player's fair price is surplus value, above it is a burden.
  const contract = extras.contracts[p.playerId];
  if (contract) {
    const fair = computeAskingSalary(Math.round(computeTradeValue(p)), extras.capSettings);
    const years = Math.min(3, Math.max(1, contract.yearsRemaining));
    adj += Math.max(-6, Math.min(5, (fair - contract.annualSalary) / 1e6 * 0.2 * years));
  }
  // Age and contract shade a player's worth but never turn an 80 into a bench player (they could take off 20+).
  let value = assetCurve(base + Math.max(-12, adj));
  // True stars are rare: every point past 84 adds 3%, so a 91 is worth well over two good starters.
  if (base > 84) value *= 1 + (base - 84) * 0.03;
  if (league.deadlineDay?.status === 'open') {
    const fromElsewhere = p.teamId !== perspectiveTeamId;
    if (fromElsewhere && dir === 'contender' && base >= 72) value *= 1.12;
    if (!fromElsewhere && dir === 'rebuilding' && p.age >= 29) value *= 0.9;
  }
  value *= careerLeft(p, league, perspectiveTeamId, dir) * rosterFit(p, league, perspectiveTeamId) * injuryValue(p, league, perspectiveTeamId, dir);
  if (isUntouchableProspect(p, league, perspectiveTeamId)) value *= PROSPECT_PREMIUM;
  // A player who asked out is worth less to the team stuck with him: everyone knows they have to move him.
  if (p.morale?.tradeRequest && p.morale.teamId === perspectiveTeamId) return value * 0.85;
  // A team's leader is worth more to it than to anyone else (and so is the star who would take his place).
  if (isProtectedCornerstone(p, league, perspectiveTeamId) || wouldBeCornerstone(p, league, perspectiveTeamId)) return value * CORNERSTONE_PREMIUM;
  return value;
}

/**
 * Draft picks on the same curve. Pick "scores" come from the existing pick valuations (0-125, where the first
 * overall pick is 125), so they are first mapped onto the Overall scale: the top pick is worth roughly a 77
 * Overall young player, a mid first-rounder a mid-60s player, a second-rounder about a fringe prospect.
 */
export const pickScoreToOverall = (pickScore: number) => 47 + 27 * Math.pow(Math.max(0, Math.min(125, pickScore)) / 100, 0.75);
export function pickAssetValue(pickScore: number, league: League, perspectiveTeamId: string): number {
  const dir = teamDirection(league, perspectiveTeamId);
  const deadline = league.deadlineDay?.status === 'open';
  return assetCurve(pickScoreToOverall(pickScore)) * (dir === 'rebuilding' ? (deadline ? 1.4 : 1.25) : dir === 'contender' ? (deadline ? 0.76 : 0.84) : 1);
}

/**
 * What a package of incoming players is worth to the team receiving them. Only as many players as the team sends
 * back count fully; each extra body is worth much less, because it takes a roster spot and minutes from someone already
 * there. Three bench players don't add up to a starter.
 */
const EXTRA_BODY = [1, 0.38, 0.2, 0.1];
export function packageValue(values: number[], outgoingCount: number): number {
  return [...values].sort((a, b) => b - a).reduce((sum, v, i) => sum + v * (EXTRA_BODY[Math.max(0, i - Math.max(1, outgoingCount) + 1)] ?? 0.1), 0);
}
