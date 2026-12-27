import type { NbaHistory } from '../history/nbaHistoryData';
import { cardPool, type HuntCard } from '../hunt/cards';
import { runMvp } from '../hunt/statLines';
import type { PerfectRun } from '../perfect/run';
import { CATEGORIES, categoryValues } from './categories';
import type { Prime } from './create';
import { donor } from './wheel';

/*
 * From an 82-0 team into Career Mode: one of the ten players of a finished run starts a career of his own. The season
 * you drafted is his prime, exactly as it was on the card; he enters the league at 19 and grows into it. These careers
 * stay off the Legacy leaderboard (modes.ts), because nothing about the player was spun or built.
 */

/** The player and the run he came from. Kept with the career. */
export interface SquadStar { cardId: string; record: string; champion?: boolean }

/** The run's players, its MVP first and the rest by rating. Made-up players (Fun mode) have no card, so they stay out. */
export function squadStars(h: NbaHistory, run: Pick<PerfectRun, 'squad' | 'lines'>): HuntCard[] {
  const pool = cardPool(h).byId, mvp = runMvp(run.lines, 20)?.name;
  const isMvp = (c: HuntCard) => !!mvp && (c.name === mvp || `${c.name} '${String(c.end).slice(2)}` === mvp);
  return [...new Set(run.squad)].map(id => pool.get(id)).filter((c): c is HuntCard => !!c)
    .sort((a, b) => Number(isMvp(b)) - Number(isMvp(a)) || b.ovr - a.ovr);
}

/** That season's ratings as the prime he grows into; null for a card this version of the game doesn't have. */
export function starPrime(h: NbaHistory, cardId: string): Prime | null {
  if (!cardPool(h).byId.has(cardId)) return null;
  const player = donor(h, cardId);
  return Object.fromEntries(CATEGORIES.map(c => [c.id, categoryValues(player, c.id)])) as Prime;
}

/** "From your 78–4 team: 1996 Michael Jordan", for the career's own page. */
export function squadStarLine(h: NbaHistory, star: SquadStar | undefined): string | null {
  const card = star && cardPool(h).byId.get(star.cardId);
  return card ? `From your ${star.record} 82–0 team${star.champion ? ', the champions' : ''}: ${card.end} ${card.name}` : null;
}
