import type { CareerMeta } from './career';
import { findPlayer } from './career';
import type { CareerWorld } from './storage';
import { calculateOverall } from '../simulation/engine/overall';
import { defaultCoachTendencies } from '../simulation/league';
import { setScoringOption } from '../simulation/scoringOptions';

export type CareerRoleGoal = 'minutes' | 'starter' | 'closing' | 'shots';

const GOALS: Record<CareerRoleGoal, { label: string; overall: number; trust: number }> = {
  minutes: { label: 'More rotation minutes', overall: 50, trust: 40 },
  starter: { label: 'Starting spot', overall: 65, trust: 58 },
  closing: { label: 'Closing minutes', overall: 67, trust: 62 },
  shots: { label: 'More shot opportunities', overall: 63, trust: 52 },
};
export const CAREER_ROLE_GOALS = GOALS;

export function careerRole(world: CareerWorld, meta: CareerMeta) {
  const player = findPlayer(world.league, world.extras, meta.playerId);
  if (!player?.teamId) return null;
  const team = world.league.teams.find(row => row.teamId === player.teamId)!;
  const p = player.player;
  return { team, player: p, overall: Math.round(calculateOverall(p)),
    trust: Math.round(p.training?.morale.trust ?? 50), workload: Math.round(p.training?.workload ?? 0),
    minutes: p.seasonStats?.gamesPlayed ? p.seasonStats.minutes / p.seasonStats.gamesPlayed : 0,
  };
}

export function discussCareerRole(world: CareerWorld, meta: CareerMeta, goal: CareerRoleGoal) {
  const current = careerRole(world, meta);
  if (!current) return null;
  const ask = GOALS[goal];
  const accepted = current.overall >= ask.overall && current.trust >= ask.trust;
  const text = accepted ? `Coach agreed to ${ask.label.toLowerCase()}.`
    : `Coach wants at least ${ask.overall} overall and ${ask.trust} trust for ${ask.label.toLowerCase()}. You have ${current.overall} overall and ${current.trust} trust.`;
  if (!accepted) return { world, text };
  const id = meta.playerId;
  const team = current.team;
  const order = [...(team.rotationOrder ?? team.seasons.map(p => p.playerId))].filter(playerId => playerId !== id);
  if (goal === 'starter') order.splice(Math.min(4, order.length), 0, id);
  const coach = team.coach ?? defaultCoachTendencies();
  const policy = coach.rotationPolicy ?? { mode: 'performance' as const, starters: [], closing: [], defensive: [], smallBall: [], allowStarterChanges: true, allowOverrides: true };
  const updated = goal === 'closing' ? { ...team, coach: { ...coach, rotationPolicy: { ...policy, closing: [id, ...policy.closing.filter(p => p !== id)].slice(0, 5) } } }
    : goal === 'shots' ? { ...team, scoringOptions: setScoringOption(team.scoringOptions, id, 2) }
    : goal === 'starter' ? { ...team, rotationOrder: order }
    : { ...team, seasons: team.seasons.map(p => p.playerId !== id ? p :
      { ...p, minutes: { ...p.minutes, mode: 'TARGET' as const, target: Math.max(p.minutes.target, 22) } }) };
  return { world: { ...world, league: { ...world.league, teams: world.league.teams.map(t => t === team ? updated : t) } }, text };
}
