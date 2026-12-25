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

export interface SuggestedPlan {
  plan: PlayoffMatchupPlan;
  /** Who the plan is built around and why, in plain words. */
  topScorer?: { playerId: string; pointsPerGame: number };
  threeShare: number;
  reasons: string[];
}

const perGame = (p: PlayerSeason) => p.seasonStats?.gamesPlayed ? p.seasonStats.points / p.seasonStats.gamesPlayed : 0;

/** A starting plan built from the opponent's season: double their top scorer when one player carries the offense, pick a
 *  defense from how many of their shots are threes, start your five best and close with the five best defenders for
 *  that shot mix. You can change any of it before saving. */
export function suggestPlayoffPlan(league: League, team: LeagueTeam, opponent: LeagueTeam): SuggestedPlan {
  const theirs = opponent.seasons.filter(p => !p.twoWay);
  const totals = theirs.reduce((sum, p) => ({ fga: sum.fga + (p.seasonStats?.fga ?? 0), tpa: sum.tpa + (p.seasonStats?.tpa ?? 0) }), { fga: 0, tpa: 0 });
  const threeShare = totals.fga ? totals.tpa / totals.fga : 0;
  const scorers = [...theirs].sort((a, b) => perGame(b) - perGame(a) || calculateOverall(b) - calculateOverall(a));
  const [first, second] = scorers;
  const reasons: string[] = [];
  const firstPpg = first ? perGame(first) : 0, secondPpg = second ? perGame(second) : 0;
  const double = first && firstPpg >= 24 && firstPpg >= secondPpg * 1.35 ? first.playerId : undefined;
  if (double) reasons.push(`${first.playerId} scores ${firstPpg.toFixed(1)} a game, well ahead of anyone else, so the plan sends a double-team.`);
  else if (first && firstPpg > 0) reasons.push(`Their scoring is spread out (top scorer ${first.playerId} at ${firstPpg.toFixed(1)}), so nobody is doubled.`);
  const scheme: PlayoffMatchupPlan['scheme'] = !totals.fga ? (team.coach?.defensiveScheme ?? 'man')
    : threeShare >= 0.42 ? 'switch' : threeShare <= 0.3 ? 'drop' : 'man';
  if (!totals.fga) reasons.push("Their season stats aren't in yet, so the plan keeps your current defense.");
  if (totals.fga) reasons.push(`${Math.round(threeShare * 100)}% of their shots are threes, so the plan plays ${
    scheme === 'switch' ? 'Switch to stay with shooters' : scheme === 'drop' ? 'Drop to protect the paint' : 'Man'}.`);
  const mine = team.seasons.filter(p => !p.twoWay);
  const byOverall = [...mine].sort((a, b) => calculateOverall(b) - calculateOverall(a));
  const defense = (p: PlayerSeason) => scheme === 'drop' ? p.attributes.defense.interiorDefense
    : scheme === 'switch' ? p.attributes.defense.perimeterDefense
    : (p.attributes.defense.perimeterDefense + p.attributes.defense.interiorDefense) / 2;
  const closing = [...byOverall.slice(0, 8)].sort((a, b) => (0.7 * calculateOverall(b) + 0.3 * defense(b)) - (0.7 * calculateOverall(a) + 0.3 * defense(a)))
    .slice(0, 5).map(p => p.playerId);
  reasons.push('Your five highest-rated players start; the closing group leans toward the defenders that defense needs most.');
  return {
    plan: { teamId: team.teamId, opponentId: opponent.teamId, season: league.season ?? '', starters: byOverall.slice(0, 5).map(p => p.playerId), closing, scheme, double },
    topScorer: first && firstPpg > 0 ? { playerId: first.playerId, pointsPerGame: firstPpg } : undefined,
    threeShare,
    reasons,
  };
}
