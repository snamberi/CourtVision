import { defaultCoachTendencies, type League, type LeagueTeam, type CoachTendencies } from './league';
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

export function playoffGamePlan(league: League, team: LeagueTeam, opponentId: string, available: PlayerSeason[]) {
  const plan = league.playoffPlans?.[playoffPlanKey(team.teamId, opponentId)];
  if (!plan || plan.season !== (league.season ?? '')) return { coach: team.coach, rotationOrder: team.rotationOrder };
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
