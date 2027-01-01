import type { HintId } from './lessons';
import type { NavMode } from './tutorialState';

export interface GuideContext {
  teamName: string | null;
  navMode: NavMode;
  /** Some tools are still locked in the Simple menu. */
  hasLocks: boolean;
}

export interface GuideStep {
  id: string;
  title: string;
  body: string;
  /** The same in the words of the phone page, where it works differently. */
  phoneBody?: string;
  /** CSS selectors tried in order; the first visible match is spotlighted. None: the card shows on its own. */
  targets: string[];
  /** Page to open before the step shows. */
  tab?: string;
}

const PLAY = '.play-button-fixed';

/** The coach's tour is this many stops; the rest are one tap further, for anyone who wants them. */
export const QUICK_STOPS = 3;

/** Every stop, the quick ones first. */
export function tourSteps(ctx: GuideContext): GuideStep[] {
  const simple = ctx.navMode === 'simple';
  return [
    {
      id: 'welcome', title: 'Welcome, GM', tab: 'dashboard', targets: [PLAY],
      body: `${ctx.teamName ? `You run ${ctx.teamName} now.` : 'You run the front office now.'} This button is how time moves: play one game, a week or a month, or coach your next game yourself. Between seasons it takes you through the playoffs, the draft and free agency.`,
    },
    {
      id: 'home', title: 'Home', targets: ['[data-tour="hub-home"]'],
      body: 'Home always shows your next step, your record and your next game. Come back here whenever you are not sure what to do.',
    },
    {
      id: 'myTeam', title: 'Team', targets: ['[data-tour="hub-myTeam"]'],
      body: 'Your roster and rotation live here. In Rotation, reorder the depth chart to choose your five starters. Your coach plans the minutes.',
    },
    {
      id: 'frontOffice', title: 'Front Office', targets: ['[data-tour="hub-frontOffice"]'],
      body: `Trades, free agents and the draft.${simple && ctx.hasLocks ? ' Some of these tools unlock as the season goes, so day one stays simple. The list under the menu shows when each one opens.' : ''}`,
    },
    {
      id: 'league', title: 'League', targets: ['[data-tour="hub-league"]'],
      body: 'Find standings, playoffs, stats and award races for every team. For past seasons, open More and choose League history.',
    },
    {
      id: 'roadmap', title: 'The season road map', tab: 'dashboard', targets: ['[data-tour="roadmap"]'],
      body: 'Every season runs the same loop: regular season, All-Star weekend, trade deadline, playoffs, awards, draft, re-signing, free agency and preseason. The road map shows where you are and what matters right now.',
    },
    {
      id: 'checklist', title: 'Your checklist', tab: 'dashboard', targets: ['[data-tour="checklist"]', '[data-tour="checklist-toggle"]'],
      body: 'Eight lessons for your first season. Each one has a Go button that opens the right page. To replay the tour, open More and choose Settings & saves.',
    },
  ];
}

/** One-card pointers opened from a checklist lesson's Go button. */
export function hintStep(id: HintId): GuideStep {
  switch (id) {
    case 'play':
      return { id, title: 'Play your first game', targets: [PLAY],
        body: 'Press Play, then 1 Game to play tonight\'s games. Pick Watch Next Game instead to see your team play it out.' };
    case 'finishSeason':
      return { id, title: 'Finish the regular season', targets: [PLAY],
        body: 'Keep pressing Play. 1 Week and 1 Month move faster, and Rest of Season plays every game left in the background. Then Play offers the playoffs.' };
    case 'rotation':
      return { id, title: 'Your rotation', targets: ['[data-tour="rotation"]'],
        body: 'The top five in this list start. Drag a row onto another, or use the arrows, to change the order. Your coach plans the minutes; the Coaching page sets how many players get them.',
        phoneBody: 'The five on the court start. Tap a player, then tap who to swap with. Your coach plans the minutes; the Coaching page sets how many players get them.' };
    case 'development':
      return { id, title: 'Player development', targets: ['[data-tour="development"]'],
        body: 'Practice plans, reports and settings for your whole roster. Open a player to set their development plan or start a long-term project.' };
    case 'trade':
      return { id, title: 'Build a trade', targets: ['[data-tour="trade"]'],
        body: 'Tick players or picks on your side, choose a team on the right and tick what you want back. The panel below checks salaries and value. Then press Propose Trade.',
        phoneBody: 'Tap your players to send them, then switch to the other team and tap what you want back. Picks are beside the team names. The other GM tells you how the deal looks before you propose it.' };
    case 'draft':
      return { id, title: 'The draft', targets: ['[data-tour="draft"]'],
        body: 'Scout prospects here before the draft. On draft night, press To Your Next Pick to skip ahead to your turn, then choose your player.' };
  }
}
