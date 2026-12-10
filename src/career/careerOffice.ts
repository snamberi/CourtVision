import type { CareerMeta } from './career';
import { findPlayer } from './career';
import type { CareerWorld } from './storage';
import { calculateOverall } from '../simulation/engine/overall';
import { defaultCoachTendencies } from '../simulation/league';
import { primaryPosition } from '../simulation/teamStatus';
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
  const player = current.player;
  const competition = current.team.seasons.filter(p => p.playerId !== player.playerId
    && primaryPosition(p) === primaryPosition(player) && calculateOverall(p) > current.overall + 2).length;
  const stats = player.seasonStats;
  const production = stats && stats.gamesPlayed >= 5 ? (stats.points + stats.ast * 1.5 + (stats.oreb + stats.dreb) * 0.6) / stats.gamesPlayed : 0;
  const trustNeeded = Math.max(30, ask.trust + (goal === 'starter' || goal === 'shots' ? Math.min(12, competition * 4) : 0) - Math.min(8, Math.floor(production / 4)));
  const ready = current.workload < (goal === 'closing' ? 75 : 90) && !(world.league.injuries?.[player.playerId]?.gamesRemaining);
  const accepted = current.overall >= ask.overall && current.trust >= trustNeeded && ready;
  const text = accepted ? `Coach agreed to ${ask.label.toLowerCase()} after reviewing your performance and the rotation.`
    : !ready ? 'Coach wants you healthy and rested before adding responsibility.'
    : `Coach wants at least ${ask.overall} overall and ${trustNeeded} trust. You have ${current.overall} overall and ${current.trust} trust.${competition ? ` ${competition} higher-rated player(s) compete at your position.` : ''}`;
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

export function careerDecisionCheckpoint(world: CareerWorld, meta: CareerMeta): string {
  return `${world.phase}:${world.league.season}:${world.league.calendarDate}:${meta.years.length}:${world.league.schedule.filter(game => game.played).length}`;
}
