import type { League } from './league';
import type { GameResult, PlayerStatLine } from './boxscore';
import { emptySeasonStatTotals, type SeasonStatTotals } from './types';

/* Everyone's numbers over any stretch of this season's games: the last few, between two dates, at home, in wins, against one team. */
export interface Stretch {
  /** Only each player's last so many games. */ last?: number;
  /** First and last game day, counted from opening night. */ from?: number; to?: number;
  where?: 'home' | 'away'; result?: 'won' | 'lost'; against?: string;
  /** Playoff games instead of the regular season. */ playoffs?: boolean;
}
export const isWholeSeason = (s: Stretch) => !s.last && s.from == null && s.to == null && !s.where && !s.result && !s.against && !s.playoffs;

const FIELDS = ['minutes', 'points', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'oreb', 'dreb', 'ast', 'stl', 'blk', 'tov', 'pf', 'ba', 'blkAtt', 'clutchPoints'] as const satisfies readonly (keyof SeasonStatTotals & keyof PlayerStatLine)[];

export function stretchTotals(league: League, s: Stretch): Map<string, SeasonStatTotals> {
  const out = new Map<string, SeasonStatTotals>();
  const games: { day: number; r: GameResult }[] = s.playoffs
    ? [...(league.playoffBracket?.playIn ?? []).flatMap(g => g.result ? [g.result] : []), ...(league.playoffBracket?.rounds.flat() ?? []).flatMap(x => x.games)].map((r, day) => ({ day, r }))
    : league.schedule.filter(g => g.played && g.result).map(g => ({ day: g.round, r: g.result! })).sort((a, b) => a.day - b.day);
  // Newest first, so "last 10" can stop counting a player once he has his ten.
  for (let i = games.length - 1; i >= 0; i--) {
    const { day, r } = games[i];
    if (!s.playoffs && ((s.from != null && day < s.from) || (s.to != null && day > s.to))) continue;
    for (const home of [true, false]) {
      if (s.where && (s.where === 'home') !== home) continue;
      if (s.result && (s.result === 'won') !== ((r.homeScore > r.awayScore) === home)) continue;
      if (s.against && s.against !== (home ? r.awayTeamId : r.homeTeamId)) continue;
      for (const line of Object.values((home ? r.homeBox : r.awayBox).players)) {
        if (!(line.minutes > 0)) continue;
        const t = out.get(line.playerId) ?? emptySeasonStatTotals();
        if (s.last && t.gamesPlayed >= s.last) continue;
        t.gamesPlayed++;
        for (const f of FIELDS) t[f] += line[f] ?? 0;
        out.set(line.playerId, t);
      }
    }
  }
  return out;
}
