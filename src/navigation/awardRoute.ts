/* #/awards: Award Races and Award History. The view is the rest of the address:
 *   (nothing), month, year, teams, legacy   a race; the week's is the front page
 *   history, history/2026                   past winners, all of them or one year's
 *   gm/<name>                               one GM's awards */
export const RACE_VIEWS = ['week', 'month', 'year', 'teams', 'legacy'] as const;
export type RaceView = typeof RACE_VIEWS[number];
export type AwardView = { page: 'races'; race: RaceView } | { page: 'history'; year: string | null } | { page: 'gm'; name: string };

export function awardViewOf(hash: string): AwardView | null {
  const m = /^#\/awards(?:\/(.*))?$/.exec(hash);
  if (!m) return null;
  const [first = '', second = ''] = (m[1] ?? '').split('/');
  if (first === 'history') return { page: 'history', year: /^\d{4}$/.test(second) ? second : null };
  if (first === 'gm' && second) { try { return { page: 'gm', name: decodeURIComponent(second).slice(0, 40) }; } catch { return { page: 'history', year: null }; } }
  return { page: 'races', race: (RACE_VIEWS as readonly string[]).includes(first) ? first as RaceView : 'week' };
}

export function awardHash(view: AwardView): string {
  if (view.page === 'history') return view.year ? `#/awards/history/${view.year}` : '#/awards/history';
  if (view.page === 'gm') return `#/awards/gm/${encodeURIComponent(view.name)}`;
  return view.race === 'week' ? '#/awards' : `#/awards/${view.race}`;
}
