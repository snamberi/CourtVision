import type { CareerMeta } from './career';
import { careerResume, retiredJerseys } from './career';
import { legacyScore } from './legacy';

/*
 * Career dreams: up to three career-long goals the player picks before the rookie season. They are tracked on the
 * dashboard and graded on the legacy page. Unlike season goals they never change once the first season is played.
 */

export const DREAM_MAX = 3;
type DreamMeta = Pick<CareerMeta, 'years' | 'bigMoments' | 'retired'>;

export interface Dream { id: string; label: string; group: string; need: number; have: (meta: DreamMeta) => number; unit?: string }

const awards = (meta: DreamMeta, key: string) => meta.years.filter(year => year.awards.some(award => award.key === key)).length;
const legacy = (meta: DreamMeta) => meta.retired?.legacy ?? legacyScore(careerResume(meta));
const points = (meta: DreamMeta) => meta.years.reduce((sum, year) => sum + year.stats.points, 0);
/** Seasons in a row with the team he started with, while he has never left it. */
const oneTeamSeasons = (meta: DreamMeta) => {
  const first = meta.years.find(year => year.teamId)?.teamId;
  if (!first) return 0;
  return meta.years.every(year => !year.teamId || year.teamId === first) ? meta.years.filter(year => year.teamId === first).length : 0;
};

export const DREAMS: readonly Dream[] = [
  { id: 'titles:1', group: 'Titles', label: 'Win a championship', need: 1, have: m => awards(m, 'champion') },
  { id: 'titles:3', group: 'Titles', label: 'Win 3 championships', need: 3, have: m => awards(m, 'champion') },
  { id: 'titles:5', group: 'Titles', label: 'Win 5 championships', need: 5, have: m => awards(m, 'champion') },
  { id: 'fmvp:1', group: 'Titles', label: 'Win Finals MVP', need: 1, have: m => awards(m, 'fmvp') },
  { id: 'mvp:1', group: 'Awards', label: 'Win MVP', need: 1, have: m => awards(m, 'mvp') },
  { id: 'mvp:3', group: 'Awards', label: 'Win 3 MVPs', need: 3, have: m => awards(m, 'mvp') },
  { id: 'dpoy:1', group: 'Awards', label: 'Win Defensive Player of the Year', need: 1, have: m => awards(m, 'dpoy') },
  { id: 'allStar:5', group: 'Awards', label: 'Make 5 All-Star teams', need: 5, have: m => awards(m, 'allStar') },
  { id: 'allStar:10', group: 'Awards', label: 'Make 10 All-Star teams', need: 10, have: m => awards(m, 'allStar') },
  { id: 'pts:10000', group: 'Scoring', label: 'Score 10,000 points', need: 10_000, have: points, unit: 'points' },
  { id: 'pts:20000', group: 'Scoring', label: 'Score 20,000 points', need: 20_000, have: points, unit: 'points' },
  { id: 'pts:25000', group: 'Scoring', label: 'Score 25,000 points', need: 25_000, have: points, unit: 'points' },
  { id: 'pts:30000', group: 'Scoring', label: 'Score 30,000 points', need: 30_000, have: points, unit: 'points' },
  { id: 'hof', group: 'Legacy', label: 'Make the Hall of Fame', need: 45, have: legacy, unit: 'Legacy' },
  { id: 'hof:first', group: 'Legacy', label: 'Make the Hall of Fame on the first ballot', need: 90, have: legacy, unit: 'Legacy' },
  { id: 'jersey', group: 'Legacy', label: 'Have your number retired', need: 1, have: m => retiredJerseys(m).length },
  { id: 'oneTeam', group: 'Legacy', label: 'Play 10 seasons for one team, and only that team', need: 10, have: oneTeamSeasons, unit: 'seasons' },
];
export const DREAM_BY_ID = new Map(DREAMS.map(dream => [dream.id, dream]));

/** The dreams a career picked, in order, without unknown or repeated ids, at most three. */
export const careerDreams = (ids: readonly string[] | undefined): Dream[] =>
  [...new Set(ids ?? [])].map(id => DREAM_BY_ID.get(id)).filter((dream): dream is Dream => !!dream).slice(0, DREAM_MAX);

/** Dreams can be picked or changed until the first season is played. */
export const dreamsOpen = (meta: Pick<CareerMeta, 'years' | 'status'>) => meta.status === 'active' && meta.years.length === 0;

export function toggleDream(ids: readonly string[] | undefined, id: string): string[] {
  const current = careerDreams(ids).map(dream => dream.id);
  if (current.includes(id)) return current.filter(value => value !== id);
  if (!DREAM_BY_ID.has(id) || current.length >= DREAM_MAX) return current;
  return [...current, id];
}

export interface DreamProgress { id: string; label: string; have: number; need: number; hit: boolean; text: string }

export function dreamProgress(meta: DreamMeta & { dreams?: string[] }): DreamProgress[] {
  return careerDreams(meta.dreams).map(dream => {
    const raw = dream.have(meta);
    const have = dream.unit === 'Legacy' ? Math.round(raw * 10) / 10 : raw;
    const hit = have >= dream.need;
    const text = hit ? 'Done' : `${Math.min(have, dream.need).toLocaleString()} of ${dream.need.toLocaleString()}${dream.unit ? ` ${dream.unit}` : ''}`;
    return { id: dream.id, label: dream.label, have, need: dream.need, hit, text };
  });
}
