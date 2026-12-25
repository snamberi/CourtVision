/** Days a single schedule "round" advances the calendar by (roughly matches an NBA team's ~2-day game cadence). */
export const DAYS_PER_ROUND = 2;

export function formatDateISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return formatDateISO(d);
}

export function daysBetween(fromStr: string, toStr: string): number {
  const from = new Date(fromStr + 'T00:00:00Z').getTime();
  const to = new Date(toStr + 'T00:00:00Z').getTime();
  return Math.round((to - from) / (1000 * 60 * 60 * 24));
}

/** Turns a "YYYY-YY" (or plain "YYYY") season label into a realistic season-opening date: Oct 21 of the label's first year, matching the real NBA calendar. */
export function seasonStartDate(seasonLabel: string | undefined): string {
  const match = (seasonLabel ?? '').match(/^(\d{4})/);
  const year = match ? parseInt(match[1], 10) : 2025;
  return `${year}-10-21`;
}

/**
 * Displays the ending year of a simulation season. Saves store the starting year or a season range.
 * The historical NBA dataset already stores ending years.
 */
export function formatSeasonYear(seasonLabel: string | number | null | undefined): string {
  const label = String(seasonLabel ?? '').trim();
  const match = /^(\d{4})(?:\s*[-–—/]\s*(\d{2}|\d{4}))?$/.exec(label);
  if (!match) return label || '—';
  const start = Number(match[1]);
  const end = match[2];
  if (!end) return String(start + 1);
  if (end.length === 4) return end;
  const offset = (Number(end) - start % 100 + 100) % 100;
  return String(start + offset);
}

/** The real NBA's first season (as the Basketball Association of America) through the current calendar year — the full valid range for a "Starting Season" picker. */
export function nbaHistoryYearRange(): number[] {
  const NBA_ORIGIN_YEAR = 1946;
  const currentYear = new Date().getFullYear();
  const years: number[] = [];
  for (let y = currentYear; y >= NBA_ORIGIN_YEAR; y--) years.push(y);
  return years;
}

export function formatDisplayDate(dateStr: string | undefined): string {
  if (!dateStr) return 'Unknown date';
  const d = new Date(dateStr + 'T00:00:00Z');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}
