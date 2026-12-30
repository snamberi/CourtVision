import type { League, LeagueTeam } from './league';
import type { GMLeagueExtras, TradeProposal } from './gm';
import { futureAssetValue, moneyProblem, teamPayroll, tradeableFuturePicks, validateTrade } from './gm';
import { playerPrice, playersTooMany, weigh } from './pricing';
import { isStuck } from './sticky';
import { isUntouchable } from './untouchables';

/*
 * Every package one team could put together for one player: up to three players and three picks. Find me a trade
 * builds them from your side, a bidding war from theirs.
 */
export interface Piece { kind: 'player' | 'pick'; id: string; giver: number; taker: number; salary: number }
export interface Package { players: string[]; picks: string[]; /** The piece it is built around: its biggest contract, or its best pick. */ head: string; /** Its worth to the team giving it up, and to the one receiving it. */ giver: number; taker: number }

export function piecesOf(league: League, extras: GMLeagueExtras, team: LeagueTeam, takerId: string, limit = 13): Piece[] {
  const players = team.seasons.filter(p => !isStuck(p) && !isUntouchable(extras, p.playerId)).map((p): Piece => ({ kind: 'player', id: p.playerId, salary: extras.contracts[p.playerId]?.annualSalary ?? 0,
    giver: playerPrice(p, league, extras, team.teamId), taker: playerPrice(p, league, extras, takerId) })).sort((a, b) => b.taker - a.taker).slice(0, limit);
  const picks = tradeableFuturePicks(extras, team.teamId).map((p): Piece => ({ kind: 'pick', id: p.id, salary: 0,
    giver: futureAssetValue(league, extras, p.id, team.teamId), taker: futureAssetValue(league, extras, p.id, takerId) })).sort((a, b) => b.taker - a.taker).slice(0, 6);
  return [...players, ...picks];
}

function subsets<T>(items: T[], max: number): T[][] {
  const out: T[][] = [[]];
  const add = (from: number, set: T[]) => { for (let i = from; i < items.length; i++) { const next = [...set, items[i]]; out.push(next); if (next.length < max) add(i + 1, next); } };
  if (max > 0) add(0, []);
  return out;
}

/** Packages for one player that the money rules allow, unsorted. Prices add up the way every deal does (pricing.ts). */
export function packagesFor(extras: GMLeagueExtras, pieces: Piece[], from: LeagueTeam, to: LeagueTeam, salaryBack: number, most = { players: 3, picks: 3 }): Package[] {
  const cap = extras.capSettings, payFrom = teamPayroll(extras.contracts, from), payTo = teamPayroll(extras.contracts, to);
  const picks = subsets(pieces.filter(p => p.kind === 'pick'), most.picks).map(set => ({ ids: set.map(p => p.id), giver: set.map(p => p.giver), taker: set.map(p => p.taker) }));
  const out: Package[] = [];
  for (const set of subsets(pieces.filter(p => p.kind === 'player'), most.players)) {
    const salary = set.reduce((n, p) => n + p.salary, 0);
    if (moneyProblem(cap, '', payFrom, salary, salaryBack) || moneyProblem(cap, '', payTo, salaryBack, salary)) continue;
    const ids = set.map(p => p.id), giver = set.map(p => p.giver), taker = set.map(p => p.taker), main = [...set].sort((a, b) => b.salary - a.salary)[0]?.id;
    for (const pk of picks) if (ids.length || pk.ids.length) {
      const mine = weigh([...giver, ...pk.giver], [1]), theirs = weigh([1], [...taker, ...pk.taker], playersTooMany(extras, to.seasons.length, 1, ids.length));
      // A contract nobody wants makes the package worth less to them, and costs you nothing to lose.
      out.push({ players: ids, picks: pk.ids, head: main ?? pk.ids[0], giver: mine.give - mine.receive + 1, taker: theirs.receive - theirs.give + 1 });
    }
  }
  return out;
}

/** The first `max` packages that really go through, no two built around the same main player or pick. */
export function firstValid(league: League, extras: GMLeagueExtras, userTeamId: string, options: Package[], toProposal: (p: Package) => TradeProposal, max: number, tries = 60): { pack: Package; proposal: TradeProposal }[] {
  const found: { pack: Package; proposal: TradeProposal }[] = [], heads = new Set<string>();
  for (const pack of options) {
    if (found.length >= max || tries <= 0) break;
    if (heads.has(pack.head)) continue;
    tries--;
    const proposal = toProposal(pack);
    if (!validateTrade(league, extras, proposal, userTeamId).valid) continue;
    heads.add(pack.head);
    found.push({ pack, proposal });
  }
  return found;
}
