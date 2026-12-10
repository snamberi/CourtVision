import { defaultCoachTendencies, type League, type LeagueTeam, type CoachTendencies } from './league';
import { calculateOverall } from './engine/overall';
import type { PlayerSeason } from './types';

export interface PlayoffMatchupPlan {
  season: string;
  opponentId: string;
  teamId: string;
  closing: string[];
  starters: string[];
  scheme: NonNullable<CoachTendencies['defensiveScheme']>;
  double?: string;
}

export const playoffPlanKey = (teamId: string, opponentId: string) => JSON.stringify([teamId, opponentId]);

export function playoffGamePlan(league: League, team: LeagueTeam, opponentId: string, available: PlayerSeason[], delegated = false) {
  const plan = delegated ? undefined : league.playoffPlans?.[playoffPlanKey(team.teamId, opponentId)];
  if (!plan || plan.season !== (league.season ?? '')) {
    const userCoaches = !delegated && (!league.coachingUserTeamId || team.teamId === league.coachingUserTeamId);
    if (userCoaches || league.settings.sandboxMode) return { coach: team.coach, rotationOrder: team.rotationOrder };
    const coach = (delegated ? undefined : team.coach) ?? defaultCoachTendencies();
    const ratings = available.map(calculateOverall).sort((a, b) => b - a);
    const usefulBench = ratings.slice(5).filter(rating => rating >= (ratings[4] ?? 0) - 8).length;
    // Keep more usable reserves in the rotation; the game can still substitute for foul trouble and fatigue.
    return { coach: { ...coach, rotationDepth: Math.min(10, Math.max(7, 5 + usefulBench)) }, rotationOrder: delegated ? undefined : team.rotationOrder };
  }
  const ids = new Set(available.map(p => p.playerId));
  const starters = plan.starters.filter(id => ids.has(id));
  const closing = plan.closing.filter(id => ids.has(id));
  const coach = team.coach ?? defaultCoachTendencies();
  return { rotationOrder: starters.length ? [...starters, ...(team.rotationOrder ?? []).filter(id => !starters.includes(id))] : team.rotationOrder,
    coach: { ...coach, defensiveScheme: plan.scheme, rotationPolicy: {
      mode: 'matchup' as const, starters, closing, smallBall: [], defensive: [], allowStarterChanges: true, allowOverrides: true,
      ...coach.rotationPolicy, ...(starters.length ? { starters } : {}), ...(closing.length ? { closing } : {}),
    } }, doubleTargetId: plan.double };
}
