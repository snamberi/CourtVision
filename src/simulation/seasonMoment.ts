import type { League } from './league';
import { formatDisplayDate, formatDraftYear, formatSeason } from './calendar';

/**
 * Where the league is in time, in words that can't disagree with each other. The season is named by both its years.
 * From draft night to the end of free agency the league already carries next season's label, so that stretch is
 * called by its summer instead: "Summer 2026", between 2025-26 and 2026-27.
 */
export function seasonMoment(league: Pick<League, 'season' | 'seasonPhase' | 'calendarDate' | 'schedule'>): { season: string; stage: string; date: string } {
  const phase = league.seasonPhase ?? 'regular_season';
  const summer = phase === 'draft' || phase === 'resign_waive' || phase === 'free_agency';
  const started = league.schedule.some(g => g.played);
  const stage = { regular_season: started ? 'Regular season' : 'Opening night', all_star: 'All-Star break', playoffs: 'Playoffs', awards_recap: 'Awards',
    draft: 'Draft', resign_waive: 'Re-sign players', free_agency: 'Free agency', preseason: 'Preseason' }[phase];
  return { season: summer ? `Summer ${formatDraftYear(league.season)}` : `${formatSeason(league.season)} season`, stage, date: league.calendarDate ? formatDisplayDate(league.calendarDate) : '' };
}
