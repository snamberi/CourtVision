import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import type { League, SeasonPhase } from '../simulation/league';
import type { GMLeagueExtras } from '../simulation/gm';
import type { PlayoffBracket } from '../simulation/playoffs';
import { nextGameFor, seasonGames, seasonRecord } from '../simulation/pregame';
import { computeConferenceStandings, computeStandings, hasConferenceStructure } from '../simulation/league';
import { tableFor } from '../simulation/tiers';
import { forcedWinner } from '../simulation/forcedGame';
import { generateNewsFeed } from '../simulation/news';
import { perGameAverages } from '../simulation/careerStats';
import { addDays, DAYS_PER_ROUND, seasonStartDate } from '../simulation/calendar';
import { teamColors } from '../simulation/teamColors';
import { useFranchiseOptions } from '../lib/franchiseOptions';
import { menuArt } from '../menu/art';
import { readMenuDesign } from '../menu/design';
import { abbreviation, useHomeChance } from '../components/GamesStrip';
import { PixelIcon } from '../components/PixelIcon';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { TeamLogo } from '../components/TeamLogo';
import { TeamText } from '../components/TeamLink';
import { stat1 } from '../components/statFormat';
import { SegmentView } from './Segments';
import { openPlay } from './play';

export interface HomeActions {
  bracket: PlayoffBracket | null;
  /** Something is being played in the background. */
  busy: boolean;
  /** Play your next game now, without watching it. */
  onPlayNext?: () => void;
  onWatchNext?: () => void;
  onOpenGame: (gameId: string) => void;
  /** A tool that just opened, told here instead of in a window over the page. */
  unlocked?: { title: string; note: string; onShow: () => void; onLater: () => void } | null;
}

const gameDate = (league: League, round: number) => new Date(`${addDays(seasonStartDate(league.season), round * DAYS_PER_ROUND)}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

type Part = 'team' | 'table' | 'news' | 'today' | 'more';
const PHASES: Partial<Record<SeasonPhase, [string, string]>> = {
  all_star: ['All-Star Weekend', 'The season waits for the big weekend.'], playoffs: ['Playoffs', 'Sixteen wins to the title.'], awards_recap: ['Season over', 'See the awards, then the draft.'], draft: ['Draft night', 'Your next star could be on the board.'],
  resign_waive: ['Re-sign and waive', 'Decide who stays.'], free_agency: ['Free agency', 'The market is open.'], preseason: ['Preseason', 'Opening night is next.'],
};
/** What each part of the year is about: the page beside the Play button. */
const PHASE_PAGE: Partial<Record<SeasonPhase, [string, string]>> = { all_star: ['allStarWeekend', 'All-Star Central'], playoffs: ['playoffs', 'See the bracket'], awards_recap: ['awards', 'Awards'], draft: ['draft', 'Draft board'], resign_waive: ['resignWaive', 'Your contracts'], free_agency: ['freeAgency', 'Free agents'], preseason: ['yourTeam', 'Set your rotation'] };

/** Franchise home on a phone: the next game and the button that plays it, then one part of your team's world at a time. */
export function PhoneHome({ league, extras, teamId, phase, actions, onGoTo, onSelectPlayer, nextStep, today, more, wide, notices }: {
  league: League; extras: GMLeagueExtras; teamId: string | null; phase: SeasonPhase; actions: HomeActions;
  onGoTo: (tab: string) => void; onSelectPlayer?: (id: string) => void;
  nextStep?: { title: string; note?: string; action: string; onGo: () => void; big?: boolean } | null; today?: ReactNode; more: ReactNode;
  /** On a computer everything stands side by side, with no tabs. */ wide?: boolean; /** Cards of this league, over the rest. */ notices?: ReactNode;
}) {
  const [part, setPart] = useState<Part>('team');
  const options = useFranchiseOptions(), { bracket, busy } = actions;
  const team = league.teams.find(t => t.teamId === teamId) ?? league.teams[0];
  const games = useMemo(() => team ? seasonGames(league, team.teamId, bracket, 5).reverse() : [], [league, team, bracket]);
  const next = useMemo(() => busy || !team ? null : nextGameFor(league, team.teamId, bracket), [league, team, bracket, busy]);
  const decided = next ? forcedWinner(league, next.homeTeamId, next.awayTeamId) : null;
  const worked = useHomeChance(league, next, busy || !!decided || !options.winChance);
  if (!team) return null;
  const home = next?.homeTeamId === team.teamId, rival = next && league.teams.find(t => t.teamId === (home ? next.awayTeamId : next.homeTeamId));
  const homeChance = decided ? decided === 'home' ? 1 : 0 : worked, mine = homeChance == null ? null : Math.round((home ? homeChance : 1 - homeChance) * 100);
  const scheduled = next && league.schedule.find(g => g.id === next.key);
  const when = [scheduled && gameDate(league, scheduled.round), next && next.label !== 'Next game' ? next.label : home ? 'Home' : 'Away'].filter(Boolean).join(' · ');
  const record = (id: string) => { const r = seasonRecord(league, id); return `${r.wins}-${r.losses}`; };
  const words = PHASES[phase], page = PHASE_PAGE[phase];
  const art = menuArt('scene-arena', readMenuDesign());

  const match = <section className="ph-match" aria-label={next ? 'Your next game' : words?.[0] ?? 'Your season'} style={{ '--mine': teamColors(team.teamId).primary, '--theirs': rival ? teamColors(rival.teamId).primary : 'transparent' } as CSSProperties}>
        <img src={art} alt="" />
        {next && rival ? <>
          <p className="ph-match-when">{when}</p>
          <div className="ph-match-teams">
            <button type="button" onClick={() => onGoTo('yourTeam')}><TeamLogo team={team} size={76} /><b>{team.name}</b><small>{record(team.teamId)}</small></button>
            <strong>{home ? 'vs' : 'at'}</strong>
            <button type="button" onClick={() => onGoTo('standings')}><TeamLogo team={rival} size={76} /><b>{rival.name}</b><small>{record(rival.teamId)}</small></button>
          </div>
          {options.winChance && <div className="ph-odds" role="img" aria-label={mine == null ? 'Working out your chance' : `Your chance to win: ${mine}%`}>
            <b>{mine == null ? '··' : `${mine}%`}</b><span><i style={{ width: `${mine ?? 50}%` }} /></span><b>{mine == null ? '··' : `${100 - mine}%`}</b></div>}
          <div className="ph-match-actions">
            <button type="button" className="ph-main" disabled={busy || !actions.onPlayNext} onClick={actions.onPlayNext}><PixelIcon name="play" size={18} />Play game</button>
            {actions.onWatchNext && <button type="button" className="ph-side" disabled={busy} onClick={actions.onWatchNext}>Watch</button>}
          </div>
        </> : <>
          <div className="ph-match-phase"><TeamLogo team={team} size={76} /><div><h2>{busy ? 'Playing your season' : words?.[0] ?? 'Season complete'}</h2><p>{busy ? 'You can look around while it runs.' : words?.[1] ?? 'The playoffs are next.'}</p></div></div>
          <div className="ph-match-actions"><button type="button" className="ph-main" onClick={openPlay}><PixelIcon name="play" size={18} />{busy ? 'See progress' : 'Continue'}</button>
            {page && !busy && <button type="button" className="ph-side" onClick={() => onGoTo(page[0])}>{page[1]}</button>}</div>
        </>}
      </section>;
  const step = actions.unlocked && !nextStep?.big ? <section className="ph-next is-new"><span><strong>{actions.unlocked.title}</strong><small>{actions.unlocked.note}</small></span><button type="button" className="ph-side" onClick={actions.unlocked.onShow}>Show me</button><button type="button" className="ph-x" onClick={actions.unlocked.onLater} aria-label="Later">×</button></section>
        : nextStep && <section className={`ph-next ${nextStep.big ? 'is-big' : ''}`} aria-label="Next step"><span><strong>{nextStep.title}</strong>{nextStep.note && <small>{nextStep.note}</small>}</span><button type="button" className={nextStep.big ? 'ph-main' : 'ph-side'} onClick={nextStep.onGo}>{nextStep.action}</button></section>;
  if (wide) return <div className="ph-home ph-panes is-wide">
    <div className="ph-pane">{match}{step}{notices}<Leaders league={league} teamId={team.teamId} onSelectPlayer={onSelectPlayer} onGoTo={onGoTo} /></div>
    <div className="ph-pane"><section><h2 className="ph-h"><span>Standings</span><button type="button" className="ph-more" onClick={() => onGoTo('standings')}>See all</button></h2><Table league={league} teamId={team.teamId} count={7} /></section>
      <section><h2 className="ph-h"><span>News</span><button type="button" className="ph-more" onClick={() => onGoTo('news')}>See all</button></h2><News league={league} extras={extras} count={3} /></section></div>
    <div className="ph-wide-more">{more}</div>
  </div>;

  return <div className="ph-home ph-panes">
    <div className="ph-pane">
      {match}
      {games.length > 0 && <ol className="ph-form" aria-label="Last five games, newest first">{games.map((g, i) => {
        const them = g.homeTeamId === team.teamId ? g.awayTeamId : g.homeTeamId, us = g.homeTeamId === team.teamId ? g.homeScore : g.awayScore, their = us === g.homeScore && g.homeTeamId === team.teamId ? g.awayScore : g.homeScore;
        const other = league.teams.find(t => t.teamId === them);
        return <li key={g.gameId ?? i}><button type="button" className={g.won ? 'won' : 'lost'} onClick={() => g.gameId ? actions.onOpenGame(g.gameId) : onGoTo('playoffs')} aria-label={`${g.won ? 'Won' : 'Lost'} ${us} to ${their} against ${other?.name ?? them}`}>
          <b>{g.won ? 'W' : 'L'}</b><span>{us}-{their}</span><small>{abbreviation(other, them)}</small></button></li>;
      })}</ol>}
      {step}
    </div>
    <div className="ph-pane">
      <SegmentView label="Your franchise" current={part} onPick={setPart} items={[{ id: 'team', label: 'Team' }, { id: 'table', label: 'Table' }, { id: 'news', label: 'News' }, ...(today ? [{ id: 'today' as const, label: 'Goals', tour: 'checklist' }] : []), { id: 'more', label: 'More', tour: 'roadmap' }]}>
        {part === 'team' && <Leaders league={league} teamId={team.teamId} onSelectPlayer={onSelectPlayer} onGoTo={onGoTo} />}
        {part === 'table' && <Table league={league} teamId={team.teamId} onGoTo={onGoTo} />}
        {part === 'news' && <News league={league} extras={extras} onGoTo={onGoTo} />}
        {part === 'today' && today}
        {part === 'more' && more}
      </SegmentView>
    </div>
  </div>;
}

function Leaders({ league, teamId, onSelectPlayer, onGoTo }: { league: League; teamId: string; onSelectPlayer?: (id: string) => void; onGoTo: (tab: string) => void }) {
  const team = league.teams.find(t => t.teamId === teamId)!;
  const lines = team.seasons.map(p => ({ p, a: perGameAverages(p.seasonStats) })).filter(x => x.a.gamesPlayed > 0);
  const hurt = team.seasons.filter(p => (league.injuries?.[p.playerId]?.gamesRemaining ?? 0) > 0);
  if (!lines.length) return <div className="ph-empty"><p>Your leaders show here after the first game.</p><button type="button" className="ph-side" onClick={() => onGoTo('yourTeam')}>Set your rotation</button></div>;
  return <>
    <div className="ph-leaders">{([['ppg', 'Points'], ['rpg', 'Rebounds'], ['apg', 'Assists']] as const).map(([key, label]) => {
      const top = [...lines].sort((a, b) => b.a[key] - a.a[key])[0];
      return <button type="button" key={key} onClick={() => onSelectPlayer?.(top.p.playerId)}><PlayerAvatar playerId={top.p.playerId} teamId={teamId} jerseyNumber={top.p.jerseyNumber} mode="portrait" size={54} />
        <b>{stat1(top.a[key])}</b><span>{label}</span><small>{top.p.playerId.split(' ').at(-1)}</small></button>;
    })}</div>
    <div className="ph-links">
      {([['Rotation', 'yourTeam', 'team'], ['Trades', 'trade', 'trade'], ['Schedule', 'schedule', 'calendar'], hurt.length ? [`${hurt.length} injured`, 'injuries', 'warning'] : ['Coaching', 'coaching', 'list']] as [string, string, string][]).map(([label, tab, icon]) =>
        <button type="button" key={tab} onClick={() => onGoTo(tab)}><PixelIcon name={icon} size={20} /><span>{label}</span></button>)}
    </div>
  </>;
}

/** Five rows with yours in the middle: who you are chasing and who is behind. */
function Table({ league, teamId, onGoTo, count = 5 }: { league: League; teamId: string; /** The way to the whole page, when the heading has none. */ onGoTo?: (tab: string) => void; count?: number }) {
  const team = league.teams.find(t => t.teamId === teamId)!;
  const rows = hasConferenceStructure(league) && team.conferenceId ? computeConferenceStandings(league)[team.conferenceId] : tableFor(league, teamId, computeStandings(league));
  const at = rows.findIndex(r => r.teamId === teamId), from = Math.max(0, Math.min(rows.length - count, at - (count >> 1)));
  return <><ol className="ph-table" start={from + 1}>{rows.slice(from, from + count).map((r, i) => {
    const t = league.teams.find(x => x.teamId === r.teamId);
    return <li key={r.teamId} className={r.teamId === teamId ? 'mine' : undefined}><i>{from + i + 1}</i>{t && <TeamLogo team={t} size={24} />}<span>{t?.name ?? r.teamId}</span><b>{r.wins}-{r.losses}</b></li>;
  })}</ol>{onGoTo && <button type="button" className="ph-more" onClick={() => onGoTo('standings')}>Full standings</button>}</>;
}

function News({ league, extras, onGoTo, count = 4 }: { league: League; extras: GMLeagueExtras; onGoTo?: (tab: string) => void; count?: number }) {
  const news = useMemo(() => generateNewsFeed(league, extras, count), [league, extras, count]);
  return news.length ? <><ul className="ph-news">{news.map(n => <li key={n.id}><small>{n.teamName ?? 'League'}</small><p><TeamText text={n.headline} /></p></li>)}</ul>
    {onGoTo && <button type="button" className="ph-more" onClick={() => onGoTo('news')}>All news</button>}</> : <p className="ph-empty">No news yet. Play a game and the papers wake up.</p>;
}
