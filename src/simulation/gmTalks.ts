import type { League } from './league';
import type { GMLeagueExtras, TradeProposal } from './gm';
import { evaluateTradeSides, teamPayroll, tradeTolerance } from './gm';
import { gmNameOf, relationLabel, rivalOf } from './gmRivals';
import { isProtectedCornerstone, isUntouchableProspect, teamDirection, tradeAssetValue, type TeamDirection } from './tradeValue';
import { weakestPositions, type GMPersonality } from './aiGM';
import { primaryPosition } from './teamStatus';

/*
 * The person on the other end of the phone. Every front office has a GM who says what the team wants and who is off
 * limits, and who remembers how you deal: fair offers build trust, lowballs and broken-off talks burn it. Trust bends
 * how much a GM will give up by up to five points either way and buys (or costs) one more round of talks. The three
 * GM rivals keep their own relation (gmRivals.ts); everyone else's is one small number here.
 */
export interface GmTrust { season: string; by: Record<string, number> }

const clamp = (n: number) => Math.max(-100, Math.min(100, Math.round(n)));
export function trustOf(league: League, extras: GMLeagueExtras, teamId: string): number {
  const rival = rivalOf(league, teamId);
  if (rival) return rival.relation;
  const value = extras.gmTrust?.by[teamId] ?? 0;
  // A new season cools everything 30% toward neutral, as it does for the rivals.
  return extras.gmTrust?.season === (league.season ?? '') ? value : Math.round(value * 0.7);
}
export function changeTrust(league: League, extras: GMLeagueExtras, teamId: string, delta: number): { league: League; extras: GMLeagueExtras } {
  if (!delta) return { league, extras };
  if (rivalOf(league, teamId)) return { extras, league: { ...league, gmRivals: { ...league.gmRivals!, rivals: league.gmRivals!.rivals.map(r => r.teamId === teamId ? { ...r, relation: clamp(r.relation + delta) } : r) } } };
  const by: Record<string, number> = {};
  for (const id of Object.keys(extras.gmTrust?.by ?? {})) { const v = trustOf(league, extras, id); if (v) by[id] = v; }
  const next = clamp((by[teamId] ?? 0) + delta);
  if (next) by[teamId] = next; else delete by[teamId];
  return { league, extras: { ...extras, gmTrust: { season: league.season ?? '', by } } };
}
export const trustLabel = (league: League, teamId: string, v: number) => rivalOf(league, teamId) || v > -40 ? relationLabel(v) : 'Barely picks up';
/** How much less than it gives up this GM will take from you, trust included. */
export const toleranceFor = (league: League, extras: GMLeagueExtras, teamId: string) => Math.max(0.01, tradeTolerance(extras) + trustOf(league, extras, teamId) / 100 * 0.05);

/** How the deal looks to the GM across the table: what comes in against what goes out. */
export function theirRatio(league: League, extras: GMLeagueExtras, proposal: TradeProposal, userTeamId: string): number {
  const sides = evaluateTradeSides(league, extras, proposal), view = sides.a.teamId === userTeamId ? sides.b : sides.a;
  return view.give <= 0 ? 2 : view.receive / view.give;
}

const POSITION: Record<string, string> = { PG: 'point guard', SG: 'shooting guard', SF: 'small forward', PF: 'power forward', C: 'center' };
export const positionWord = (position: string) => POSITION[position] ?? 'rotation player';
export interface GmProfile {
  name: string; style: GMPersonality; direction: TeamDirection; trust: number; trustText: string;
  /** What the team is after, plainest first. */
  wants: string[];
  offLimits: string[];
  /** The player of yours this GM would ask about. */
  eyes?: string;
}
export function gmProfile(league: League, extras: GMLeagueExtras, teamId: string, userTeamId?: string | null): GmProfile {
  const team = league.teams.find(t => t.teamId === teamId), direction = teamDirection(league, teamId), trust = trustOf(league, extras, teamId);
  const style = extras.teamPersonalities?.[teamId] ?? 'balanced', need = team ? weakestPositions(team) : [];
  const wants = direction === 'contender' ? [`A ${positionWord(need[0])} who helps now`] : direction === 'rebuilding' ? ['Young players', 'Draft picks'] : [`A ${positionWord(need[0])}`];
  if (team && !extras.capSettings.noCap && teamPayroll(extras.contracts, team) > extras.capSettings.luxuryTaxLine) wants.push('To get under the luxury tax');
  else if (direction !== 'rebuilding') wants.push(style === 'conservative' ? 'Picks over names' : style === 'aggressive' ? 'Names over picks' : 'A fair price');
  const offLimits = (team?.seasons ?? []).filter(p => isProtectedCornerstone(p, league, teamId) || isUntouchableProspect(p, league, teamId)).map(p => p.playerId);
  const mine = league.teams.find(t => t.teamId === userTeamId)?.seasons.filter(p => !p.stick && userTeamId && !isProtectedCornerstone(p, league, userTeamId)) ?? [];
  const fits = direction === 'rebuilding' ? mine.filter(p => p.age <= 24) : mine.filter(p => need.includes(primaryPosition(p)));
  const eyes = [...(fits.length ? fits : mine)].sort((a, b) => tradeAssetValue(b, league, extras, teamId) - tradeAssetValue(a, league, extras, teamId))[0]?.playerId;
  return { name: rivalOf(league, teamId)?.name ?? gmNameOf(teamId), style, direction, trust, trustText: trustLabel(league, teamId, trust), wants, offLimits, eyes };
}
