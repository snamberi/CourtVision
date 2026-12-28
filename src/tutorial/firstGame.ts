import { WHATS_NEW_KEY, LATEST_RELEASE } from '../content/whatsNewLatest';
import type { NbaHistory } from '../history/nbaHistoryData';
import { readPlayTime } from '../retention/playTime';
import { readWeekLog } from '../retention/weekLog';
import type { League } from '../simulation/league';
import { readTheme } from '../theme/themes';

/*
 * The first game (Update 51.4): someone new to this device picks a team and is watching its opening game a tap later.
 * The look and the free account, which used to come first, wait on the menu until there is something to keep.
 */

export const FIRST_GAME_KEY = 'cv-first-game';
/** Today's league: the season that starts in this year. */
export const FIRST_GAME_YEAR = 2025;
export const FIRST_LEAGUE_NAME = 'My League';
/** The teams on the first page; the other 22 are one tap away. */
export const FIRST_TEAMS = ['LAL', 'GSW', 'BOS', 'NYK', 'OKC', 'SAS', 'CHI', 'MIA'];

/** Time spent in a mode (menus aside), or a finished run. */
export const hasPlayed = (): boolean => Object.entries(readPlayTime().areas).some(([area, seconds]) => area !== 'menu' && (seconds ?? 0) > 0)
  || Object.values(readWeekLog()).some(week => Object.keys(week.runs ?? {}).length > 0);

/** Nobody has played, picked a look or been asked about an account on this device. False when storage is blocked: nothing
 *  could be remembered, so the menu opens as usual. */
export function isNewcomer(): boolean {
  try {
    if (localStorage.getItem(FIRST_GAME_KEY) || localStorage.getItem('cv-signin-asked') || readTheme() !== null || hasPlayed()) return false;
    localStorage.setItem('cv-storage-test', '1');
    localStorage.removeItem('cv-storage-test');
    // Release notes are for people who knew the version before.
    if (localStorage.getItem(WHATS_NEW_KEY) === null) localStorage.setItem(WHATS_NEW_KEY, LATEST_RELEASE);
    return true;
  } catch { return false; }
}
export function leaveFirstGame(how: 'played' | 'skipped'): void {
  try { localStorage.setItem(FIRST_GAME_KEY, how); } catch { /* offered again next time */ }
}

/** Each team's two best players of the newest season, best first. */
export function teamStars(h: NbaHistory): Map<string, string[]> {
  const season = Math.max(...h.teams.map(t => t.season)), best = new Map<string, { name: string; ovr: number }[]>();
  for (const row of h.seasons) {
    if (row.season !== season || row.isAggregate) continue;
    const player = h.players[row.player], ovr = h.ratingsByPlayer.get(row.player)?.get(season)?.ovr;
    // Traded mid-season: he counts for the team he finished with.
    const last = h.seasonsByPlayer.get(row.player)?.filter(r => r.season === season && !r.isAggregate).sort((a, b) => b.stintIndex - a.stintIndex)[0];
    if (!player || ovr == null || (last && last.team !== row.team)) continue;
    best.set(row.team, [...(best.get(row.team) ?? []), { name: player.displayName, ovr }].sort((a, b) => b.ovr - a.ovr).slice(0, 2));
  }
  return new Map([...best].map(([team, list]) => [team, list.map(p => p.name)]));
}

/** The team's next game and the day it is on, or null when none is left. */
export function nextGameOf(league: League, teamId: string): { id: string; round: number } | null {
  const game = league.schedule.find(g => !g.played && (g.homeTeamId === teamId || g.awayTeamId === teamId));
  return game ? { id: game.id, round: game.round } : null;
}
