import type { ArcadeTabId } from './modeCatalog';

export const ARCADE_GROUPS = {
  Arcade: ['legends', 'street', 'oneOnOne'],
  Puzzle: ['grid', 'guess', 'categorize', 'guessTeam', 'hilo', 'quiz'],
  Challenge: ['dailyDraft', 'bracket', 'tour'],
} satisfies Record<string, ArcadeTabId[]>;
