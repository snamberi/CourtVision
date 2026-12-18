import type { GMLeagueExtras } from './gm';
import type { League } from './league';
import { displayOverall } from './engine/overall';
import { getPlayerAwardsHistory } from './leagueAnalytics';
import { allStoryPlayers, tradeTree50, type TradeReceipt50, type TradeTree50 } from './leagueStories50';

export type TradeGrade = 'won' | 'lost' | 'even' | 'early';

export interface TradeGradeResult {
  grade: TradeGrade;
  /** Value each side ended up with: your side first. */
  yours: number;
  theirs: number;
  /** Picks on either side that haven't turned into a player yet. */
  pendingPicks: number;
}

/** Overall a team could find for free (a two-way or minimum signing); only value above it counts. */
const REPLACEMENT_OVERALL = 25;
/** Within this many points the trade is called even. */
const EVEN_MARGIN = 6;
/** Each award won after the trade counts like this many Overall points. */
const AWARD_VALUE = 4;

function sideValue(league: League, extras: GMLeagueExtras | undefined, nodes: TradeTree50[], since: string) {
  const players = new Map(allStoryPlayers(league, extras).map(p => [p.playerId, p]));
  let value = 0, pending = 0;
  const walk = (node: TradeTree50) => {
    // An asset traded on again is worth what it brought back.
    if (node.exchanged && node.children.length) { node.children.forEach(walk); return; }
    const playerId = node.drafted?.playerId ?? (node.asset.kind === 'player' ? node.asset.id : null);
    if (!playerId) { pending++; return; }
    const player = players.get(playerId);
    if (!player) return;
    const awards = getPlayerAwardsHistory(league, playerId, player).filter(award => award.season >= since).length;
    value += Math.max(0, displayOverall(player) - REPLACEMENT_OVERALL) + awards * AWARD_VALUE;
  };
  nodes.forEach(walk);
  return { value, pending };
}

/** Grade a past trade for one team from how the players and picks turned out: each player's Overall now
 *  (above a 25 OVR replacement level) plus awards won since the trade. Picks are followed to the player drafted with them,
 *  and assets traded on again count what they brought back. A trade with unused picks and a close score is 'early'. */
export function gradeTrade(league: League, extras: GMLeagueExtras | undefined, trade: TradeReceipt50, teamId: string): TradeGradeResult {
  const other = trade.teamA === teamId ? trade.teamB : trade.teamA;
  const mine = sideValue(league, extras, tradeTree50(league, trade, teamId), trade.season);
  const theirs = sideValue(league, extras, tradeTree50(league, trade, other), trade.season);
  const pendingPicks = mine.pending + theirs.pending;
  const gap = mine.value - theirs.value;
  const grade: TradeGrade = Math.abs(gap) <= EVEN_MARGIN ? (pendingPicks ? 'early' : 'even') : gap > 0 ? 'won' : 'lost';
  return { grade, yours: Math.round(mine.value), theirs: Math.round(theirs.value), pendingPicks };
}

export const TRADE_GRADE_LABEL: Record<TradeGrade, string> = { won: 'Won', lost: 'Lost', even: 'Even', early: 'Too early to call' };

export type TradeRecord = Record<TradeGrade, number>;

/** How every trade a team made has graded so far: won, lost, even and too early to call. */
export function tradeRecord(league: League, extras: GMLeagueExtras | undefined, trades: readonly TradeReceipt50[], teamId: string): TradeRecord {
  const record: TradeRecord = { won: 0, lost: 0, even: 0, early: 0 };
  for (const trade of trades) if (trade.teamA === teamId || trade.teamB === teamId) record[gradeTrade(league, extras, trade, teamId).grade]++;
  return record;
}
