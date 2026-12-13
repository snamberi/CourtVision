import type { GameSettings } from '../types';
import type { League } from '../league';
import type { TeamInput } from './game';
import { historicalImpactFor, usesMatchupBalance } from './playerImpact';

export interface HistoricalTeamStyle {
  season: string;
  offense: number;
  defense: number;
  pace: number;
  minutes: Record<string, number>;
}

export function needsHistoricalStyles(league: League): boolean {
  return !!league.historical && league.season === String(league.historical.startYear) && !league.teams.some(team => team.historicalStyle);
}

/** Quick neutral possession forecast for the detailed engine's historical lineup. */
function rotationStrength(team: TeamInput) {
  let shotPoints = 0, shots = 0, defense = 0, minutes = 0;
  for (const player of team.seasons) {
    const role = historicalImpactFor(player)?.role;
    const time = Math.max(0, player.minutes.target);
    if (!role || !time) continue;
    const threeShare = role.threeShare ?? 0;
    const points = 2 * (1 - threeShare) * (role.twoAccuracy ?? .49) + 3 * threeShare * (role.threeAccuracy ?? .35);
    const volume = time * role.shotRate;
    shotPoints += volume * points;
    shots += volume;
    const d = player.attributes.defense;
    defense += time * (d.defensiveIQ + d.helpDefense + d.contest) / 3;
    minutes += time;
  }
  return shots > 0 && minutes > 0 ? 84 * shotPoints / shots + .26 * defense / minutes : undefined;
}

export function historicalRotationMargin(home: TeamInput, away: TeamInput, settings: GameSettings): number | undefined {
  if (!usesMatchupBalance(settings.ratingBalance) || settings.sandboxMode || !home.historicalStyle || !away.historicalStyle) return;
  const h = rotationStrength(home), a = rotationStrength(away);
  return h == null || a == null ? undefined : h - a;
}

function activeStyle(team: TeamInput) {
  const style = team.historicalStyle;
  if (!style) return;
  let available = 0;
  for (const player of team.seasons) {
    if (player.season === style.season && player.real) available += style.minutes[player.real.id] ?? 0;
  }
  return { style, continuity: Math.min(1, Math.max(0, available)) };
}

/** Recorded efficiencies modify shot quality. Lineup changes reduce the weight of the archived team context. */
export function teamMatchup(home: TeamInput, away: TeamInput, settings: GameSettings, projectedMargin?: number) {
  if (!usesMatchupBalance(settings.ratingBalance) || settings.sandboxMode || settings.eraRules === false) {
    return { home: 0, away: 0, pace: 1 };
  }
  const h = activeStyle(home), a = activeStyle(away);
  const quality = (offense: typeof h, defense: typeof a) => Math.max(-.045, Math.min(.045,
    (offense ? offense.style.offense * offense.continuity * .0018 : 0)
    + (defense ? defense.style.defense * defense.continuity * .0034 : 0)));
  const pace = settings.yearAccurate === false ? 1
    : 1 + .20 * ((h ? h.style.pace * h.continuity : 0) + (a ? a.style.pace * a.continuity : 0));
  if (projectedMargin != null && h && a && h.continuity > 0 && a.continuity > 0) {
    const recordedMargin = h.style.offense - h.style.defense - a.style.offense + a.style.defense;
    const continuity = Math.min(h.continuity, a.continuity);
    const adjustment = Math.max(-.04, Math.min(.04, .74 * continuity * (recordedMargin - projectedMargin) / 340));
    const shared = (quality(h, a) + quality(a, h)) / 2;
    return { home: shared + adjustment, away: shared - adjustment, pace };
  }
  return { home: quality(h, a), away: quality(a, h), pace };
}
