import type { SeasonPhase } from '../simulation/league';

export const LEAGUE_SETTINGS_SUBS = ['season', 'cap', 'rules', 'awards'] as const;
export type LeagueSettingsSub = (typeof LEAGUE_SETTINGS_SUBS)[number];
export type HubId = 'home' | 'myTeam' | 'frontOffice' | 'league' | 'more';

export interface NavItem {
  label: string;
  tab: string;
  aliases?: readonly string[];
  leagueSettingsSub?: LeagueSettingsSub;
  requiresControlledTeam?: boolean;
  onlyDuringPhase?: SeasonPhase;
  /** This page is a part of another one: search and links find it, the menus list only the page itself. */
  partOf?: string;
  /** Its name among the parts. */
  partLabel?: string;
  requiresHistorical?: boolean;
  section?: 'History' | 'Settings' | 'Sandbox';
}

export interface NavGroup {
  id: HubId;
  label: string;
  icon: string;
  items: NavItem[];
}

export const FRANCHISE_HUBS: NavGroup[] = [
  { id: 'home', label: 'Home', icon: 'court', items: [
    { label: 'Home', tab: 'dashboard', aliases: ['Dashboard', 'Franchise HQ'] },
    { label: 'Inbox', tab: 'inbox' },
    { label: 'Schedule', tab: 'schedule' },
    { label: 'Daily schedule', tab: 'dailySchedule' },
    { label: 'Preseason', tab: 'preseason', onlyDuringPhase: 'preseason' },
    { label: 'Road trips', tab: 'travel', requiresControlledTeam: true },
    { label: 'News', tab: 'news', aliases: ['News Feed'] },
    { label: 'Storylines', tab: 'storylines' },
    { label: 'CourtChat', tab: 'courtChat' },
    { label: 'Press room', tab: 'press', requiresControlledTeam: true },
    { label: 'Card album', tab: 'cards' },
  ] },
  { id: 'myTeam', label: 'Team', icon: 'team', items: [
    { label: 'Rotation', tab: 'yourTeam', aliases: ['Your Team', 'My Team'], requiresControlledTeam: true },
    { label: 'Roster', tab: 'roster' },
    { label: 'Coaching', tab: 'coaching' },
    { label: 'Development', tab: 'development', partLabel: 'Development' },
    { label: 'G League', tab: 'gLeague', partOf: 'development', partLabel: 'G League', aliases: ['Two-way contracts', 'Call up', 'Send down'], requiresControlledTeam: true },
    { label: 'Lineup Lab', tab: 'lineupLab' },
    { label: 'Summer camp', tab: 'summerCamp', requiresControlledTeam: true },
    { label: 'Injuries', tab: 'injuries' },
    { label: 'Medical room', tab: 'medical', requiresControlledTeam: true },
    { label: 'Staff', tab: 'staff', aliases: ['Staff Market'] },
    { label: 'Finances', tab: 'finances' },
    { label: 'Franchise hall', tab: 'teamHistory', partLabel: 'The hall', aliases: ['Team history', 'Rafters', 'Banners', 'Retired numbers', 'Trophy case'] },
    { label: 'Franchise timeline', tab: 'timeline', partOf: 'teamHistory', partLabel: 'Timeline' },
    { label: 'Jersey numbers', tab: 'jerseyNumbers', partOf: 'teamHistory', partLabel: 'Jersey numbers', aliases: ['Who wore number', 'Jersey lineage'] },
  ] },
  { id: 'frontOffice', label: 'Front Office', icon: 'trade', items: [
    { label: 'Trade Center', tab: 'trade', partLabel: 'Build a deal', aliases: ['Trade', 'Build a trade', 'Force trade'] },
    { label: 'Find me a trade', tab: 'tradeFind', partOf: 'trade', partLabel: 'Find a player', aliases: ['Who can I trade for'], requiresControlledTeam: true },
    { label: 'Trade offers', tab: 'tradeOffers', partOf: 'trade', partLabel: 'Offers' },
    { label: 'Trading block', tab: 'tradeBlock', partOf: 'trade', partLabel: 'Trading block', aliases: ['Bidding war', 'Seek trade'] },
    { label: 'Trade rumors', tab: 'tradeRumors', partOf: 'trade', partLabel: 'Rumors' },
    { label: 'Three and four-team trades', tab: 'threeTeam', partOf: 'trade', requiresControlledTeam: true },
    { label: 'Deadline Day', tab: 'deadline', requiresControlledTeam: true },
    { label: 'Free agents', tab: 'freeAgency' },
    { label: 'Extensions', tab: 'extensions', requiresControlledTeam: true },
    { label: 'Re-sign / waive', tab: 'resignWaive', onlyDuringPhase: 'resign_waive' },
    { label: 'Draft', tab: 'draft' },
    { label: 'Summer League', tab: 'summerLeague' },
    { label: 'Watch list', tab: 'watchList' },
    { label: 'Compare players', tab: 'compare' },
    { label: 'Owner’s Box', tab: 'ownerBox', aliases: ["Owner's Box"] },
    { label: 'GM Office', tab: 'gmOffice' },
    { label: 'GM rivals', tab: 'gmRivals' },
  ] },
  { id: 'league', label: 'League', icon: 'chart', items: [
    { label: 'Standings', tab: 'standings' },
    { label: 'Playoffs', tab: 'playoffs' },
    { label: 'Cup', tab: 'cup', aliases: ['In-Season Cup'] },
    { label: 'All-Star', tab: 'allStarWeekend' },
    { label: 'World Games', tab: 'worldGames' },
    { label: 'Power rankings', tab: 'powerRankings' },
    { label: 'Season preview', tab: 'seasonPreview' },
    { label: 'League leaders', tab: 'analytics', aliases: ['League Stats'] },
    { label: 'Player stats', tab: 'playerStats' },
    { label: 'Player search', tab: 'database', aliases: ['Player Ratings'] },
    { label: 'Team stats', tab: 'teamStats' },
    { label: 'Award races', tab: 'awards' },
    { label: 'Year in review', tab: 'yearInReview', requiresControlledTeam: true },
    { label: 'Transactions', tab: 'transactions' },
  ] },
  { id: 'more', label: 'More', icon: 'menu', items: [
    { label: 'Settings & saves', tab: 'settings', aliases: ['Global Settings', 'Settings & tools'], section: 'Settings' },
    { label: 'League settings', tab: 'leagueSettings', aliases: ['Injuries', 'Trade difficulty', 'Playoff length', 'Season and games'], leagueSettingsSub: 'season', section: 'Settings' },
    { label: 'Salary cap', tab: 'leagueSettings', aliases: ['Luxury tax', 'Hard cap', 'Cap settings'], leagueSettingsSub: 'cap', section: 'Settings' },
    { label: 'League rules', tab: 'leagueSettings', aliases: ['Simulation rules'], leagueSettingsSub: 'rules', section: 'Settings' },
    { label: 'Award formulas', tab: 'leagueSettings', aliases: ['Award Settings'], leagueSettingsSub: 'awards', section: 'Settings' },
    { label: 'Rewind', tab: 'rewind', section: 'Settings' },
    { label: 'Share', tab: 'share', aliases: ['Share a league', 'Share a draft class', 'Share a player', 'Open a code'], section: 'Settings' },
    { label: 'Auto Play', tab: 'autoPlay', section: 'Settings' },
    { label: 'League history', tab: 'history', section: 'History' },
    { label: 'Almanac', tab: 'almanac', section: 'History' },
    { label: 'History Book', tab: 'historyBook', section: 'History' },
    { label: 'Records', tab: 'records', section: 'History' },
    { label: 'Hall of Fame', tab: 'hallOfFame', section: 'History' },
    { label: 'All-Decade teams', tab: 'decades', aliases: ['Player of the decade'], section: 'History' },
    { label: 'Scorigami', tab: 'scorigami', aliases: ['Every final score'], section: 'History' },
    { label: 'NBA History', tab: 'nbaArchive', requiresHistorical: true, section: 'History' },
    { label: 'Real vs Yours', tab: 'realVsYours', requiresHistorical: true, section: 'History' },
    { label: 'Dynasty Rankings', tab: 'dynastyRankings', section: 'History' },
    { label: 'Dream matchup', tab: 'legends', section: 'History' },
    { label: 'God mode (Sandbox)', tab: 'sandbox', aliases: ['Sandbox Mode', 'God Mode', 'Take control of a team', 'Heal a player', 'Win next game'], section: 'Sandbox' },
    { label: 'Bulk Editor', tab: 'bulk', aliases: ['Edit many players'], section: 'Sandbox' },
    { label: 'Fast Edit', tab: 'fastEdit', section: 'Sandbox' },
    { label: 'Code Mode', tab: 'code', section: 'Sandbox' },
    { label: 'Simulation Lab', tab: 'lab', section: 'Sandbox' },
    { label: 'Import/Export', tab: 'imports', section: 'Sandbox' },
  ] },
];

export interface NavContext {
  hasControlledTeam: boolean;
  historical?: boolean;
  seasonPhase?: SeasonPhase;
  hiddenTabs?: readonly string[];
}

export function visibleNavItems(group: NavGroup, context: NavContext) {
  return group.items.filter(item => (
    (!item.requiresControlledTeam || context.hasControlledTeam)
    && (!item.requiresHistorical || context.historical)
    && (!item.onlyDuringPhase || item.onlyDuringPhase === context.seasonPhase)
    && !context.hiddenTabs?.includes(item.tab)
  ));
}

const MANAGEMENT_SECTIONS = [
  { label: 'Team management', hub: 'myTeam', tabs: ['roster', 'yourTeam', 'coaching', 'development', 'staff', 'finances'] },
  { label: 'Franchise history', hub: 'myTeam', tabs: ['teamHistory', 'timeline', 'jerseyNumbers'] },
  { label: 'Trades', hub: 'frontOffice', tabs: ['trade', 'tradeFind', 'tradeOffers', 'tradeBlock', 'tradeRumors', 'deadline'] },
  { label: 'Draft and contracts', hub: 'frontOffice', tabs: ['draft', 'summerLeague', 'freeAgency', 'extensions', 'resignWaive'] },
];

/** What the menus list: pages, without the parts that live inside one of them. */
export const listedNavItems = (group: NavGroup, context: NavContext) => visibleNavItems(group, context).filter(item => !item.partOf);

export type TradePart = 'trade' | 'tradeFind' | 'tradeOffers' | 'tradeBlock' | 'tradeRumors' | 'threeTeam';
const TRADE_PARTS: readonly string[] = ['trade', 'tradeFind', 'tradeOffers', 'tradeBlock', 'tradeRumors', 'threeTeam'];
export const isTradePart = (tab: string): tab is TradePart => TRADE_PARTS.includes(tab);

export function managementMenuFor(tab: string, context: NavContext, blockedTabs: ReadonlySet<string>) {
  const current = tab === 'threeTeam' ? 'trade' : tab, section = MANAGEMENT_SECTIONS.find(group => group.tabs.includes(current));
  if (!section) return null;
  const hub = FRANCHISE_HUBS.find(group => group.id === section.hub);
  if (!hub) return null;
  const available = visibleNavItems(hub, context);
  const options = section.tabs.flatMap(id => {
    const item = available.find(candidate => candidate.tab === id && !blockedTabs.has(id));
    return item ? [{ id, label: item.partLabel ?? item.label }] : [];
  });
  return options.length > 1 ? { label: section.label, options, current } : null;
}

export function hubForTab(tab: string): HubId | null {
  return FRANCHISE_HUBS.find(group => group.items.some(item => item.tab === tab))?.id ?? null;
}


export const NAV_ICONS: Record<string, string> = {
  travel: 'calendar', cards: 'star', gmRivals: 'trade', timeline: 'trophy', ownerBox: 'star',
  cup: 'trophy', deadline: 'clock', yearInReview: 'star', press: 'list', medical: 'warning', extensions: 'list', threeTeam: 'trade', summerCamp: 'star', storylines: 'list', courtChat: 'phone', gmOffice: 'star', summerLeague: 'play', coaching: 'list', allStarWeekend: 'trophy', dashboard: 'court', standings: 'chart', playoffs: 'trophy', schedule: 'calendar',
  dailySchedule: 'calendar', finances: 'chart', history: 'list', powerRankings: 'chart',
  transactions: 'trade', news: 'list', yourTeam: 'team', roster: 'team', freeAgency: 'team',
  tradeFind: 'search', tradeRumors: 'phone', trade: 'trade', tradeBlock: 'trade', tradeOffers: 'trade', draft: 'team', compare: 'chart',
  share: 'chat', watchList: 'search', hallOfFame: 'trophy', decades: 'star', scorigami: 'chart', gLeague: 'team', jerseyNumbers: 'team', teamHistory: 'trophy', records: 'trophy', almanac: 'trophy', historyBook: 'list', nbaArchive: 'search', realVsYours: 'chart', dynastyRankings: 'trophy', lineupLab: 'chart', seasonPreview: 'star', inbox: 'list', rewind: 'clock', legends: 'trophy', analytics: 'chart',
  playerStats: 'chart', database: 'search', teamStats: 'chart', injuries: 'list', awards: 'trophy',
  bulk: 'settings', settings: 'settings', autoPlay: 'play', fastEdit: 'settings', code: 'list',
  staff: 'team', development: 'chart', sandbox: 'settings', imports: 'list', lab: 'chart', leagueSettings: 'settings', mainMenu: 'court',
};
