import type { ReactNode } from 'react';
import { PageBanner } from './PageBanner';

/**
 * The banner over a franchise page: scene, name and one line. App draws it for these pages, and page.css hides the
 * page's own old heading under it. To dress another page, add it here and check that its heading is one page.css hides.
 */
const TABS: Record<string, [scene: string, title: string, line: string]> = {
  yourTeam: ['lockers', 'Rotation', 'The top five start. Move players with the arrows.'],
  roster: ['lockers', 'Roster', 'Everyone on the team. Tap a player for more.'],
  coaching: ['tunnel', 'Coaching', 'How your team plays.'],
  development: ['lockers', 'Development', 'What each player works on.'],
  trade: ['office', 'Trade Center', 'Tick who goes and who comes, then propose.'],
  tradeFind: ['office', 'Find me a trade', 'Pick a player. The other team names the price.'],
  tradeRumors: ['tunnel', 'Trade rumors', 'Who is shopping, who is buying, who wants out.'],
  tradeOffers: ['office', 'Trade offers', 'What other teams want to do.'],
  tradeBlock: ['office', 'Trading block', 'Put players up and see who calls.'],
  freeAgency: ['tunnel', 'Free agents', 'Players looking for a team.'],
  extensions: ['office', 'Extensions', 'Keep your players before they can leave.'],
  resignWaive: ['office', 'Re-sign', 'Decide who stays this summer.'],
  draft: ['draft', 'Draft', 'Pick your next star.'],
  schedule: ['arena', 'Schedule', 'Who you play, and when.'],
  standings: ['arena', 'Standings', 'Where every team is right now.'],
  news: ['tunnel', 'News', 'Every headline comes from your league.'],
  inbox: ['office', 'Inbox', 'What needs you comes first.'],
  leagueSettings: ['office', 'League settings', 'The rules of your league.'],
  settings: ['office', 'Settings', 'Saves, looks and how it plays.'],
  imports: ['office', 'Settings', 'Bring in your own players and leagues.'],
  threeTeam: ['office', 'Three and four-team trades', 'Bring in one or two more teams.'],
  finances: ['office', 'Finances', 'Money in and money out.'],
  staff: ['office', 'Staff', 'Coaches, scouts and their contracts.'],
  gmOffice: ['office', 'Front Office', 'Your job, the owner and the big calls.'],
  ownerBox: ['office', "Owner's Box", 'Run the building, not only the team.'],
  deadline: ['office', 'Deadline Day', 'The last day to trade.'],
  transactions: ['office', 'Transactions', 'Every move in the league.'],
  medical: ['lockers', 'Medical Room', 'Who is hurt, and when they return.'],
  injuries: ['lockers', 'Injuries', 'Who is out around the league.'],
  lineupLab: ['lockers', 'Lineup Lab', 'Try fives before you play them.'],
  summerCamp: ['lockers', 'Summer camp', 'A few weeks to get better.'],
  compare: ['lockers', 'Compare', 'Two players side by side.'],
  database: ['lockers', 'Players', 'Find anyone in the league.'],
  watchList: ['lockers', 'Watch list', 'Players you keep an eye on.'],
  playerStats: ['arena', 'Player stats', 'Who leads the league.'],
  teamStats: ['arena', 'Team stats', 'How the teams measure up.'],
  analytics: ['arena', 'Analytics', 'The numbers behind the wins.'],
  powerRankings: ['arena', 'Power rankings', 'Who looks strongest today.'],
  dailySchedule: ['arena', 'Games today', 'Everything being played.'],
  playoffs: ['arena', 'Playoffs', 'The road to the title.'],
  cup: ['arena', 'In-Season Cup', 'A trophy before the playoffs.'],
  allStarWeekend: ['arena', 'All-Star Weekend', 'The best on one floor.'],
  worldGames: ['arena', 'World Games', 'Countries play for medals.'],
  summerLeague: ['tunnel', 'Summer League', 'Rookies get their first games.'],
  preseason: ['tunnel', 'Preseason', 'Warm-up games before it counts.'],
  seasonPreview: ['tunnel', 'Season preview', 'What to expect this year.'],
  travel: ['tunnel', 'Road trips', 'Long trips and tired legs.'],
  press: ['tunnel', 'Press room', 'What you say has an effect.'],
  storylines: ['tunnel', 'Storylines', 'What the league talks about.'],
  courtChat: ['tunnel', 'CourtChat', 'Players and fans online.'],
  autoPlay: ['tunnel', 'Simulate seasons', 'Let the years go by.'],
  legends: ['tunnel', 'Dream matchup', 'Any two teams from any year.'],
  awards: ['hall', 'Awards', 'Who wins what this season.'],
  history: ['hall', 'League history', 'Champions and award winners.'],
  records: ['hall', 'Records', 'The best marks ever set.'],
  historyBook: ['hall', 'History Book', 'Your league, season by season.'],
  hallOfFame: ['hall', 'Hall of Fame', 'The greatest of your league.'],
  share: ['office', 'Share', 'Send a league, a draft class or a player to a friend.'],
  gLeague: ['office', 'G League', 'Real games for your young players.'],
  decades: ['hall', 'All-Decade teams', 'The best of every ten years.'],
  scorigami: ['arena', 'Scorigami', 'Every final score your league has seen.'],
  jerseyNumbers: ['lockers', 'Jersey numbers', 'Everyone who wore each number.'],
  almanac: ['hall', 'Almanac', 'Look up any season.'],
  realVsYours: ['hall', 'Real vs yours', 'How your league went another way.'],
  dynastyRankings: ['hall', 'Dynasties', 'The best runs of all time.'],
  nbaArchive: ['hall', 'NBA history', 'Real seasons since 1946.'],
  cards: ['hall', 'Card album', 'The cards you have pulled.'],
  gmRivals: ['hall', 'GM rivals', 'The people you compete with.'],
  rewind: ['hall', 'Rewind', 'Go back to an earlier day.'],
};

// eslint-disable-next-line react-refresh/only-export-components
export const hasTabBanner = (tab: string) => tab in TABS;

export function TabBanner({ tab, team, children }: { tab: string; team?: ReactNode; children?: ReactNode }) {
  const page = TABS[tab];
  if (!page) return null;
  // The coach's tour points at the top of these pages.
  return <div className="tab-banner" data-tour={tab === 'development' ? tab : undefined}>
    <PageBanner scene={page[0]} title={page[1]} kicker={team} note={page[2]}>{children}</PageBanner>
  </div>;
}
