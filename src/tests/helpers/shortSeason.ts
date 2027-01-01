import type { League } from '../../simulation/league';

/**
 * The same league with only its first `games` game days or so left on the calendar, now and in the seasons to come.
 * For tests that need a season to be over (playoffs, awards, draft, summer) and not 82 games of it: most of the time
 * of a played season goes to its regular season.
 */
export function shortSeason(league: League, games = 12): League {
  const count = new Map<string, number>(league.teams.map(t => [t.teamId, 0]));
  const days = [...new Set(league.schedule.map(g => g.round))].sort((a, b) => a - b);
  let last = days[0];
  for (const day of days) {
    if ([...count.values()].every(n => n >= games)) break;
    for (const g of league.schedule) if (g.round === day) for (const id of [g.homeTeamId, g.awayTeamId]) count.set(id, (count.get(id) ?? 0) + 1);
    last = day;
  }
  return { ...league, schedule: league.schedule.filter(g => g.round <= last), settings: { ...league.settings, gamesPerSeason: games, yearAccurate: false } };
}
