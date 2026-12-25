import type { League } from '../simulation/league';
import { isDeadlineDayOpen } from '../simulation/deadlineDay';
import { currentDraftOrder, type GMLeagueExtras } from '../simulation/gm';
import type { Tab } from './routes';

export function nextFranchiseDecision(league: League, extras: GMLeagueExtras, teamId?: string | null): { tab: Tab; label: string } | undefined {
  const gm = !!teamId && !league.settings.coachOnly;
  if (isDeadlineDayOpen(league) && gm) return { tab: 'deadline', label: 'Trade deadline' };
  if (league.seasonPhase === 'all_star') return { tab: 'allStarWeekend', label: 'All-Star Weekend' };
  if (league.seasonPhase === 'regular_season' && league.schedule.length && league.schedule.every(game => game.played)) return { tab: 'playoffs', label: 'Start playoffs' };
  if (extras.draftDayOpen && gm && currentDraftOrder(league, extras)[extras.draftPickIndex] === teamId) return { tab: 'draft', label: `Draft pick #${extras.draftPickIndex + 1}` };
  if (league.seasonPhase === 'resign_waive' && gm) return { tab: 'resignWaive', label: 'Contract decisions' };
  if (league.seasonPhase === 'free_agency' && extras.freeAgencyOpen && gm) return { tab: 'freeAgency', label: 'Free agency' };
  if (gm && extras.pendingTradeOffers?.length) return { tab: 'tradeOffers', label: 'Trade offers' };
}
