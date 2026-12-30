import type { League, LeagueTeam } from './league';
import type { PlayerSeason } from './types';
import { calculateOverall } from './engine/overall';
import { getPlayerAwardsHistory } from './leagueAnalytics';
import { hashOf } from './hometown';

/*
 * Brand deals. How famous a player is comes from how good he is, what he scores, his honours and his market, and
 * sponsors pay for that: a shoe line first, then a drink, a car, a whole campaign. Worked out from the league each
 * time, so nothing is saved, and a great year or a trade to a big city changes next year's deals. The brands are made up.
 */
export type BrandKind = 'Shoes' | 'Drinks' | 'Headphones' | 'Burgers' | 'Cars' | 'Phones' | 'Watches' | 'Clothes';
export interface BrandDeal { brand: string; kind: BrandKind; yearly: number }
const BRANDS: Record<BrandKind, string[]> = {
  Shoes: ['Skyhook', 'Baseline Nine', 'Kestro', 'Nightcourt'], Drinks: ['Voltade', 'Tenth Quarter', 'Glacier Pop'], Headphones: ['Loudbox', 'Humm'], Burgers: ['Big Rim Burgers', 'Uncle Stack'],
  Cars: ['Falkner Motors', 'Aurento'], Phones: ['Hexaphone', 'Pocketwire'], Watches: ['Meridian & Sons', 'Tikkety'], Clothes: ['Northpine', 'Dunkwear'],
};
/** How famous a player has to be for each deal, the first one first. */
const STEPS = [26, 42, 56, 68, 80];

/** Fame from his game and his market alone, 0 to 100. */
export function baseFame(p: PlayerSeason, team: LeagueTeam | null | undefined): number {
  const s = p.seasonStats?.gamesPlayed && p.seasonStats.gamesPlayed >= 10 ? p.seasonStats : p.careerHistory?.at(-1)?.stats, ppg = s?.gamesPlayed ? s.points / s.gamesPlayed : 0;
  const rookie = p.draftPick != null && p.draftPick <= 3 && (p.careerHistory?.length ?? 0) === 0 ? 14 : 0;
  return Math.max(0, Math.min(100, (calculateOverall(p) - 66) * 2.3 + Math.max(0, ppg - 12) * 0.9 + ((team?.marketSize ?? 50) - 50) * 0.12 + rookie - Math.max(0, p.age - 36) * 2 + (hashOf(`${p.playerId}|charm`) % 13 - 6)));
}
export function fameOf(p: PlayerSeason, league: League): number {
  const base = baseFame(p, league.teams.find(t => t.teamId === p.teamId));
  if (base < 12) return Math.round(base);
  const won = getPlayerAwardsHistory(league, p.playerId, p), n = (k: string) => won.filter(a => a.key === k).length;
  return Math.round(Math.min(100, base + Math.min(18, n('mvp') * 7) + Math.min(12, n('champion') * 4) + Math.min(12, n('allStar') * 1.5) + Math.min(6, n('fmvp') * 3)));
}
export const fameWord = (fame: number) => fame >= 85 ? 'Known everywhere' : fame >= 68 ? 'A household name' : fame >= 50 ? 'A big name' : fame >= 26 ? 'Known by fans' : 'Known at home';

/** The deals his fame brings him this season, the biggest first. */
export function brandDeals(p: PlayerSeason, fame: number): BrandDeal[] {
  const kinds = (Object.keys(BRANDS) as BrandKind[]).filter(k => k !== 'Shoes').sort((a, b) => hashOf(`${p.playerId}|${a}`) - hashOf(`${p.playerId}|${b}`));
  return STEPS.filter(s => fame >= s).map((from, i) => {
    const kind: BrandKind = i === 0 ? 'Shoes' : kinds[i - 1], names = BRANDS[kind];
    const yearly = 0.45 * Math.exp((fame - (i ? from - 26 : 0)) / 21) * (i ? 0.45 : 1);
    return { brand: names[hashOf(`${p.playerId}|${kind}|name`) % names.length], kind, yearly: Math.max(100_000, Math.round(yearly * 10) * 100_000) };
  }).sort((a, b) => b.yearly - a.yearly);
}
export const brandMoney = (deals: BrandDeal[]) => deals.reduce((n, d) => n + d.yearly, 0);

/** Sponsors pay more in a big market: how much less (or more) of his price a famous player asks there, as a share. */
export function brandPull(p: PlayerSeason, team: LeagueTeam): number {
  const fame = baseFame(p, null);
  return fame < 42 ? 0 : ((team.marketSize ?? 50) - 50) / 50 * 0.05 * Math.min(1, (fame - 30) / 50);
}

/** Famous players bring sponsors to their team too: up to a tenth more sponsor money. */
export const teamPull = (team: LeagueTeam) => Math.min(0.1, team.seasons.reduce((n, p) => n + Math.max(0, baseFame(p, team) - 50), 0) / 1000);

export interface BrandRow { player: PlayerSeason; team: LeagueTeam; fame: number; deals: BrandDeal[]; total: number }
export function brandBoard(league: League): BrandRow[] {
  return league.teams.flatMap(team => team.seasons.map(player => { const fame = fameOf(player, league), deals = brandDeals(player, fame); return { player, team, fame, deals, total: brandMoney(deals) }; }))
    .filter(r => r.deals.length).sort((a, b) => b.total - a.total || b.fame - a.fame);
}
