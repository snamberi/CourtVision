export type CareerMode = 'wheel' | 'myplayer' | 'sandbox' | 'yourplayer' | 'universe' | 'squad';

export const isUniverseCareer = (career: { mode?: string }) => career.mode === 'universe';
export const isSandboxCareer = (career: { mode?: string }) => career.mode === 'sandbox';
export const countsForCareerRewards = (career: { mode?: string }) => !isSandboxCareer(career) && !isUniverseCareer(career);

export function careerRankReason(career: { mode?: string; difficulty?: string; setup?: unknown }): string | null {
  if (isUniverseCareer(career)) return 'Universe careers stay off the Legacy leaderboard.';
  if (isSandboxCareer(career)) return 'Create Anything stays off the Legacy leaderboard and earns no Career XP or rewards.';
  if (career.mode === 'yourplayer') return 'Your Player careers earn XP and rewards and stay off the Legacy leaderboard.';
  if (career.mode === 'squad') return 'Careers with a player from your 82–0 team earn XP and rewards and stay off the Legacy leaderboard.';
  if (career.setup) return 'Custom career starts stay off the Legacy leaderboard.';
  if (career.difficulty === 'rookie') return 'Rookie careers earn XP and rewards and stay off the Legacy leaderboard.';
  return null;
}
