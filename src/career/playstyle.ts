import type { PlayerSeason } from '../simulation/types';
import { tendenciesFor } from './create';

export const CAREER_OFFENSE = {
  balanced: 'Natural playstyle',
  creator: 'Lead creator',
  shooter: 'Off-ball shooter',
  slasher: 'Downhill slasher',
} as const;
export const CAREER_DEFENSE = {
  position: 'Guard by position',
  creator: 'Guard the lead ball handler',
  scorer: 'Guard the top shot creator',
} as const;
export interface CareerPlaystyle { offense: keyof typeof CAREER_OFFENSE; defense: keyof typeof CAREER_DEFENSE }

export function withCareerPlaystyle(player: PlayerSeason, style?: CareerPlaystyle): PlayerSeason {
  const base = tendenciesFor(player);
  const careerDefense = style?.defense === 'position' ? undefined : style?.defense;
  if (!style || style.offense === 'balanced') return { ...player, tendencies: base, careerDefense };
  const clamp = (n: number) => Math.min(100, Math.max(0, n));
  const shot = { ...base.shot }, role = { ...base.role }, passing = { ...base.passing };
  let ballDominance = base.ballDominance;
  if (style?.offense === 'creator') {
    ballDominance += 18; role.primaryBallHandler += 20; role.pnrBallHandler += 15; passing.passFrequency += 12;
  } else if (style?.offense === 'shooter') {
    ballDominance -= 14; role.primaryBallHandler -= 14; role.spotUpShooter += 20; role.catchAndShoot += 24;
    shot.corner3 += 25; shot.aboveBreak3 += 18; shot.catchAndShoot3 += 25; shot.rim -= 12;
  } else if (style?.offense === 'slasher') {
    role.cutter += 20; role.transitionFinisher += 15; shot.rim += 24; shot.layup += 20; shot.dunk += 15;
    shot.aboveBreak3 -= 14; shot.pullUp3 -= 20; passing.driveAndKick += 10;
  }
  const bound = <T extends Record<keyof T, number>>(stats: T) =>
    Object.fromEntries(Object.entries(stats).map(([key, value]) => [key, clamp(Number(value))])) as T;
  return { ...player, tendencies: { ...base, ballDominance: clamp(ballDominance), shot: bound(shot), role: bound(role), passing: bound(passing) },
    careerDefense };
}
