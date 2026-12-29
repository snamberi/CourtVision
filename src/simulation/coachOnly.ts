import type { League } from './league';

/* Coach-only leagues: the AI front office makes every roster move for your team (trades, signings, the draft and
 * re-signing, through aiUserTeam and the rollover). You run rotations, play calls and the sideline. */

/** Front-office pages a coach-only league hides. */
export const COACH_ONLY_HIDDEN = ['trade', 'tradeFind', 'tradeRumors', 'threeTeam', 'tradeBlock', 'tradeOffers', 'freeAgency', 'extensions', 'deadline', 'resignWaive'];

export type FranchiseRole = 'combined' | 'coach' | 'gm';
export const FRANCHISE_ROLES: { id: FranchiseRole; title: string; detail: string }[] = [
  { id: 'combined', title: 'Coach + GM', detail: 'Control everything: roster moves, drafts, signings, matchups, and rotations.' },
  { id: 'coach', title: 'Coach', detail: 'Set lineups and tactics. The AI handles roster moves and contracts.' },
  { id: 'gm', title: 'General manager', detail: 'Control roster moves, contracts, and drafts. The AI sets lineups and tactics.' },
];
export const GM_ONLY_HIDDEN = ['yourTeam', 'coaching', 'lineupLab'];
export const franchiseRoleOf = (league: League): FranchiseRole => league.settings.franchiseRole ?? (league.settings.coachOnly ? 'coach' : 'combined');
export const changeFranchiseRole = (league: League, role: FranchiseRole): League => ({
  ...league, settings: { ...league.settings, franchiseRole: role, coachOnly: role === 'coach' },
});
