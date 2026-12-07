export type CareerMode = 'wheel' | 'myplayer' | 'sandbox' | 'yourplayer' | 'universe';

export const isUniverseCareer = (career: { mode?: string }) => career.mode === 'universe';
export const isSandboxCareer = (career: { mode?: string }) => career.mode === 'sandbox';
export const countsForCareerRewards = (career: { mode?: string }) => !isSandboxCareer(career) && !isUniverseCareer(career);
