import { LEAGUE_SETTINGS_SUBS, type LeagueSettingsSub } from './menu';
export const TABS = ["share", "worldGames", "staff", "development", "playerDevelopment", "sandbox", "imports", "teamProfile", "database", "editor", "yourTeam", "roster", "code", "bulk", "fastEdit", "compare", "coaching", "standings", "schedule", "playoffs", "finances", "trade", "tradeFind", "tradeRumors", "tradeBlock", "tradeOffers", "freeAgency", "draft", "allStarWeekend", "legends", "awards", "lab", "settings", "leagueSettings", "injuries", "analytics", "resignWaive", "preseason", "history", "boxscore", "dashboard", "powerRankings", "transactions", "news", "watchList", "playerStats", "teamStats", "autoPlay", "dailySchedule", "hallOfFame", "teamHistory", "records", "almanac", "nbaArchive", "gmOffice", "summerLeague", "cup", "deadline", "yearInReview", "press", "medical", "extensions", "threeTeam", "summerCamp", "storylines", "courtChat", "travel", "cards", "gmRivals", "timeline", "ownerBox", "historyBook", "realVsYours", "lineupLab", "seasonPreview", "inbox", "rewind", "dynastyRankings", "decades", "gLeague", "scorigami", "jerseyNumbers"] as const;
export type Tab = typeof TABS[number];
export interface GameRoute { saveId: string; tab: Tab; player?: string; team?: string; game?: string; sub?: LeagueSettingsSub; source?: 'league' | 'exhibition' }
export function parseRoute(hash: string): GameRoute | null {
  try {
    const [path, query] = hash.split('?');
    const parts = path.split('/');
    if (parts.length !== 4 || parts[0] !== '#' || parts[1] !== 'league' || !parts[2]) return null;
    const tab = parts[3] as Tab;
    if (!TABS.includes(tab)) return null;
    const params = new URLSearchParams(query);
    return { saveId: decodeURIComponent(parts[2]), tab,
      ...(tab === 'teamProfile' && params.get('team') ? { team: params.get('team')! } : {}),
      ...((tab === 'editor' || tab === 'playerDevelopment') && params.get('player') ? { player: params.get('player')! } : {}),
      ...(tab === 'boxscore' ? { game: params.get('game') ?? undefined, source: params.get('source') === 'exhibition' ? 'exhibition' : 'league' } : {}),
      ...(tab === 'leagueSettings' ? { sub: LEAGUE_SETTINGS_SUBS.find(s => s === params.get('sub')) ?? 'season' } : {}) };
  } catch { return null; }
}
export function routeHash(route: GameRoute): string {
  const params = new URLSearchParams();
  if (route.tab === 'teamProfile' && route.team) params.set('team', route.team);
  if ((route.tab === 'editor' || route.tab === 'playerDevelopment') && route.player) params.set('player', route.player);
  if (route.tab === 'boxscore') {
    if (route.game) params.set('game', route.game);
    if (route.source === 'exhibition') params.set('source', 'exhibition');
  }
  if (route.tab === 'leagueSettings') params.set('sub', route.sub ?? 'season');
  return `#/league/${encodeURIComponent(route.saveId)}/${route.tab}${params.size ? '?' + params : ''}`;
}
/** Modes with a page category of their own, so a start can be told from a look at the menu. */
const MODE_PAGES: Record<string, string> = {
  '#/new-league': '/new-franchise', '#/career': '/career', '#/82-0': '/82-0', '#/hunt': '/legends-hunt', '#/hunt/daily': '/legends-hunt', '#/survival': '/survival',
  '#/story': '/story', '#/your-career': '/your-career', '#/college': '/college-coach', '#/milestone-hunt': '/milestone-hunt', '#/ranked': '/ranked', '#/ranked/hunt': '/ranked',
};
/** Analytics receives page categories, never local save IDs or player/game details. */
export function analyticsPath(hash: string): string {
  if (hash.startsWith('#/privacy')) return '/privacy';
  if (hash === '#/choose-team') return '/choose-team';
  if (hash === '#/community') return '/community';
  if (hash.startsWith('#/awards')) return hash.startsWith('#/awards/history') || hash.startsWith('#/awards/gm/') ? '/award-history' : '/award-races'; // never a GM's name
  if (hash === '#/friends' || hash.startsWith('#/friends/')) return '/friends'; // never an invite's code
  if (hash === '#/friend-list') return '/friend-list';
  if (hash === '#/closet') return '/closet';
  if (hash.startsWith('#/u/')) return '/profile'; // never the username
  if (hash === '#/profile') return '/my-profile';
  if (hash === '#/settings') return '/settings';
  const mode = MODE_PAGES[hash];
  if (mode) return mode;
  const route = parseRoute(hash);
  return route ? `/game/${route.tab}` : '/menu';
}
