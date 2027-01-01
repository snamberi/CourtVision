import { tableFor } from '../simulation/tiers';
import { OfficeDecor } from './rooms/OfficeDecor';
import { seasonMoment } from '../simulation/seasonMoment';
import { ordinal } from '../lib/humanize';
import type { ReactNode } from 'react';
import { TeamLogo } from './TeamLogo';
import { CupCard } from './CupPage';
import { DeadlineCard } from './DeadlineDayPage';
import { RivalryWeekCard } from './RivalryWeekCard';
import { OwnerOfficeCard } from './FrontOfficePanels';
import { TeamLink, TeamText } from './TeamLink';
import type { League, SeasonPhase } from '../simulation/league';
import { computeStandings, computeConferenceStandings, hasConferenceStructure, gamesRemainingForTeam, totalGamesForTeam } from '../simulation/league';
import type { GMLeagueExtras } from '../simulation/gm';
import { teamPayroll } from '../simulation/gm';
import { computeTeamFinances } from '../simulation/finances';
import { computeTeamStats } from '../simulation/teamStats';
import { generateNewsFeed } from '../simulation/news';
import { perGameAverages } from '../simulation/careerStats';
import { displayOverall } from '../simulation/engine/overall';
import { primaryPosition, effectiveRotation } from '../simulation/teamStatus';
import type { PlayerSeason } from '../simulation/types';
import { PlayerNameTag } from './PlayerAvatar';
import { OfficeRoom } from './OfficeRoom';
import { LeagueTicker } from './LeagueTicker';
import { CoachIdentityCard } from './CoachIdentityCard';
import { DecadeCard } from './DecadeCard';
import { stat1 } from './statFormat';
import { teamColors } from '../simulation/teamColors';
import { PageBanner } from './page/PageBanner';
import { Fold, FoldList, RowArt } from './page/Fold';
import { usePhone } from '../phone/screen';
import { PhoneHome, type HomeActions } from '../phone/PhoneHome';

interface Props {
  league: League;
  extras: GMLeagueExtras;
  controlledTeamId: string | null;
  seasonPhase: SeasonPhase;
  onGoTo: (tab: string) => void;
  onSelectPlayer?: (playerId: string) => void;
  /** The one thing to do now, under the banner. */
  /** `big`: the one thing to press here, as wide as the page. */
  nextStep?: { title: string; note?: string; action: string; onGo: () => void; big?: boolean } | null;
  /** One-off cards for this league (a tour, a challenge's score), under the next step. */
  notices?: ReactNode;
  /** The offseason planner, one of the rows. */
  planner?: ReactNode;
  /** Season road map, in the season plan row. */
  roadMap?: ReactNode;
  /** First-season checklist, shown beside the road map. */
  checklist?: ReactNode;
  /** Extra control beside "Manage roster" (the hidden checklist's chip). */
  headerExtra?: ReactNode;
  /** Simple mode before Staff & finances unlocks. */
  hideFinances?: boolean;
  /** Today's items (daily goals, the locker room, CourtChat), under the team header. */
  today?: ReactNode;
  /** Last on the page (the league code to share). */
  footer?: ReactNode;
  tourActive?: boolean;
  /** What the phone's home page can do beside showing things. */
  phoneActions?: HomeActions;
}

const PHASE_LABEL: Record<SeasonPhase, string> = {
  regular_season: 'Regular Season', all_star: 'All-Star Weekend', playoffs: 'Playoffs', awards_recap: 'Awards Recap',
  draft: 'Draft', resign_waive: 'Re-sign / Waive', free_agency: 'Free Agency', preseason: 'Preseason',
};

function leaderIn(players: PlayerSeason[], key: 'ppg' | 'rpg' | 'apg'): { player: PlayerSeason; value: number } | null {
  let best: { player: PlayerSeason; value: number } | null = null;
  for (const p of players) {
    const avg = perGameAverages(p.seasonStats);
    if (avg.gamesPlayed === 0) continue;
    const value = avg[key];
    if (!best || value > best.value) best = { player: p, value };
  }
  return best;
}

export function DashboardPage({ league, extras, controlledTeamId, seasonPhase, onGoTo, onSelectPlayer, nextStep, notices, planner, roadMap, checklist, headerExtra, hideFinances = false, today, footer, tourActive = false, phoneActions }: Props) {
  const phone = usePhone();
  const standings = computeStandings(league);
  const team = controlledTeamId ? league.teams.find((t) => t.teamId === controlledTeamId) : league.teams[0];
  const record = team ? standings.find((r) => r.teamId === team.teamId) : null;
  const unplayed = gamesRemainingForTeam(league, team?.teamId ?? null);
  const total = totalGamesForTeam(league, team?.teamId ?? null);

  const conferenceRows = hasConferenceStructure(league) && team?.conferenceId
    ? computeConferenceStandings(league)[team.conferenceId]
    : tableFor(league, team?.teamId, standings);
  const confRank = conferenceRows.findIndex((r) => r.teamId === team?.teamId) + 1;

  const allPlayers = league.teams.flatMap((t) => t.seasons);
  const teamStatRows = computeTeamStats(league);
  const myStats = teamStatRows.find((r) => r.teamId === team?.teamId);
  const rankOf = (key: 'ppg' | 'oppPpg' | 'rpg' | 'apg') => {
    if (!myStats) return null;
    const sorted = [...teamStatRows].sort((a, b) => (key === 'oppPpg' ? a[key] - b[key] : b[key] - a[key]));
    return sorted.findIndex((r) => r.teamId === myStats.teamId) + 1;
  };

  const finances = team ? computeTeamFinances(team, extras.contracts, extras.capSettings, league.rulesSettings, record?.winPct ?? 0.5) : null;
  const payroll = team ? teamPayroll(extras.contracts, team) : 0;
  const news = generateNewsFeed(league, extras, 6);

  const rotation = team ? effectiveRotation(team) : {};
  const starters = team
    ? [...team.seasons].sort((a, b) => displayOverall(b) - displayOverall(a)).filter((s) => rotation[s.playerId] === 'starter').slice(0, 5)
    : [];

  const nextGame = team
    ? league.schedule.find((g) => !g.played && (g.homeTeamId === team.teamId || g.awayTeamId === team.teamId))
    : null;
  const opponentId = nextGame ? (nextGame.homeTeamId === team?.teamId ? nextGame.awayTeamId : nextGame.homeTeamId) : null;
  const opponent = opponentId ? league.teams.find((t) => t.teamId === opponentId) : null;

  const folds = (
      <FoldList label="More about your franchise">
      {(roadMap || checklist) && <Fold title={checklist ? 'Season plan and quests' : 'Season plan'} icon="calendar" note="Where the season stands and what comes next" open={tourActive || undefined}>
        <div className={`home-top ${checklist ? 'with-checklist' : ''}`}>{roadMap}{checklist}</div>
      </Fold>}
      {today && !phone && <Fold title="Daily goals" icon="dream" note="With the locker room and CourtChat">
        <div className="dashboard-today">{today}</div>
      </Fold>}
      <Fold title="Starting lineup" icon="ball" note={starters.length ? starters.map(player => player.playerId.split(' ').at(-1)).join(', ') : 'No lineup set'}>
        {starters.length === 0 ? (
          <p className="hint-text">No lineup set.</p>
        ) : (
          <div className="franchise-table-scroll" tabIndex={0} role="region" aria-label="Starting lineup stats"><table className="db-table stat-line-table">
            <thead>
              <tr><th className="col-name">Name</th><th>Pos</th><th>Age</th><th>Ovr</th><th>Pot</th><th>Contract</th><th>MP</th><th>PTS</th><th>TRB</th><th>AST</th></tr>
            </thead>
            <tbody>
              {starters.map((s) => {
                const avg = perGameAverages(s.seasonStats);
                const contract = extras.contracts[s.playerId];
                return (
                  <tr key={s.playerId}>
                    <td className="col-name"><button className="player-name-button" onClick={() => onSelectPlayer?.(s.playerId)}><PlayerNameTag playerId={s.playerId} teamId={s.teamId} jerseyNumber={s.jerseyNumber} size={24} /></button></td>
                    <td>{primaryPosition(s)}</td>
                    <td>{s.age}</td>
                    <td>{displayOverall(s)}</td>
                    <td>{s.development.potential.toFixed(0)}</td>
                    <td>{contract ? `$${(contract.annualSalary / 1_000_000).toFixed(1)}M · ${contract.yearsRemaining}y` : '—'}</td>
                    <td>{stat1(avg.mpg)}</td>
                    <td>{stat1(avg.ppg)}</td>
                    <td>{stat1(avg.rpg)}</td>
                    <td>{stat1(avg.apg)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        )}
        <button className="dashboard-link" onClick={() => onGoTo('roster')}>» Full Roster</button>
      </Fold>
      <Fold title="Office and events" icon="owner" note="The owner, the Cup, Deadline Day and rivals">
        <div className="franchise-dashboard-stack">
          <LeagueTicker league={league} extras={extras} />
          {controlledTeamId && <CoachIdentityCard league={league} teamId={controlledTeamId} onCoaching={() => onGoTo('coaching')} />}
          {controlledTeamId && <OfficeDecor league={league} teamId={controlledTeamId} />}
          {controlledTeamId && <OfficeRoom league={league} extras={extras} teamId={controlledTeamId} onGoTo={onGoTo} />}
          <DecadeCard league={league} teamId={controlledTeamId} />
          <div className="dashboard-duo">
            <OwnerOfficeCard league={league} extras={extras} onOpen={() => onGoTo('gmOffice')} />
            <CupCard league={league} controlledTeamId={controlledTeamId} onOpen={() => onGoTo('cup')} />
            <DeadlineCard league={league} controlledTeamId={controlledTeamId} onOpen={() => onGoTo('deadline')} />
            <RivalryWeekCard league={league} controlledTeamId={controlledTeamId} onPress={() => onGoTo('press')} />
          </div>
        </div>
      </Fold>
      <Fold title="Stats and headlines" icon="shelf" note={news[0]?.headline ?? 'Leaders, team stats, finances and news'}>
      <div className="dashboard-columns">
        <section className="dashboard-panel">
          <h5>Conference</h5>
          <table className="db-table stat-line-table">
            <tbody>
              {conferenceRows.slice(0, 15).map((r, i) => (
                <tr key={r.teamId} className={r.teamId === team?.teamId ? 'current-season-row' : undefined}>
                  <td>{i + 1}</td>
                  <td className="col-name"><TeamLink name={league.teams.find((t) => t.teamId === r.teamId)?.name ?? r.teamId} /></td>
                  <td>{r.wins}-{r.losses}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <button className="dashboard-link" onClick={() => onGoTo('standings')}>» League Standings</button>
        </section>

        <section className="dashboard-panel">
          <h5>Team Leaders</h5>
          {team && (['ppg', 'rpg', 'apg'] as const).map((key) => {
            const lead = leaderIn(team.seasons, key);
            return (
              <p key={key} className="dashboard-leader">
                {lead ? (
                  <>
                    <span className="award-team-player" onClick={() => onSelectPlayer?.(lead.player.playerId)}>{lead.player.playerId}</span>
                    {' '}{stat1(lead.value)} {key.replace('pg', '').toUpperCase()}
                  </>
                ) : <span className="hint-text">No games played yet.</span>}
              </p>
            );
          })}

          <h5>League Leaders</h5>
          {(['ppg', 'rpg', 'apg'] as const).map((key) => {
            const lead = leaderIn(allPlayers, key);
            return (
              <p key={key} className="dashboard-leader">
                {lead ? (
                  <>
                    <span className="award-team-player" onClick={() => onSelectPlayer?.(lead.player.playerId)}>{lead.player.playerId}</span>
                    {' '}{stat1(lead.value)} {key.replace('pg', '').toUpperCase()}
                  </>
                ) : <span className="hint-text">No games played yet.</span>}
              </p>
            );
          })}
          <button className="dashboard-link" onClick={() => onGoTo('playerStats')}>» Player Stats</button>
        </section>

        <section className="dashboard-panel">
          <h5>Team Stats</h5>
          {myStats ? (
            <>
              <p className="dashboard-stat-line">Points: {myStats.ppg.toFixed(1)} ({ordinal(rankOf('ppg')!)})</p>
              <p className="dashboard-stat-line">Allowed: {myStats.oppPpg.toFixed(1)} ({ordinal(rankOf('oppPpg')!)})</p>
              <p className="dashboard-stat-line">Rebounds: {myStats.rpg.toFixed(1)} ({ordinal(rankOf('rpg')!)})</p>
              <p className="dashboard-stat-line">Assists: {myStats.apg.toFixed(1)} ({ordinal(rankOf('apg')!)})</p>
            </>
          ) : <p className="hint-text">No stats yet.</p>}
          <button className="dashboard-link" onClick={() => onGoTo('teamStats')}>» Team Stats</button>

          {!hideFinances && <><h5>Finances</h5>
          {finances && (
            <>
              <p className="dashboard-stat-line">Revenue: ${(finances.annualRevenue / 1_000_000).toFixed(1)}M</p>
              <p className="dashboard-stat-line">Profit: {finances.operatingIncome >= 0 ? '+' : ''}${(finances.operatingIncome / 1_000_000).toFixed(1)}M</p>
              <p className="dashboard-stat-line">Payroll: ${(payroll / 1_000_000).toFixed(1)}M</p>
              <p className="dashboard-stat-line">Salary Cap: ${(extras.capSettings.salaryCap / 1_000_000).toFixed(1)}M</p>
              <p className="dashboard-stat-line">Health: <span className={`fin-health-${finances.financialHealth.toLowerCase()}`}>{finances.financialHealth}</span></p>
            </>
          )}
          <button className="dashboard-link" onClick={() => onGoTo('finances')}>» Team Finances</button></>}
        </section>

        <section className="dashboard-panel">
          <h5>League Headlines</h5>
          {news.length === 0 ? (
            <p className="hint-text">Welcome to your new league!</p>
          ) : news.map((n) => (
            <div key={n.id} className="dashboard-news-item">
              <span className="news-card-team"><TeamLink name={n.teamName ?? 'League'} /></span>
              <p className="dashboard-news-body"><TeamText text={n.headline} /></p>
            </div>
          ))}
          <button className="dashboard-link" onClick={() => onGoTo('news')}>» News Feed</button>
        </section>
      </div></Fold>
      {planner}

      {footer && <Fold title="Share league" icon="link" note="Send a friend the same start">{footer}</Fold>}
      </FoldList>
  );
  if (phone && phoneActions) return <PhoneHome league={league} extras={extras} teamId={controlledTeamId} phase={seasonPhase} actions={phoneActions} onGoTo={onGoTo} onSelectPlayer={onSelectPlayer}
    nextStep={nextStep} today={today} more={<>{headerExtra}{notices && <Fold title="New in this league" icon="target" note="A short tour of what makes it different">{notices}</Fold>}{folds}</>} />;

  return (
    <div className="dashboard-page office-page">
      <PageBanner scene="arena" tint={team ? teamColors(team.teamId).primary : undefined} kicker={`${seasonMoment(league).season} · ${PHASE_LABEL[seasonPhase]}`}
        title={team?.name ?? 'CourtVision'} figure={team && <TeamLogo team={team} size={132} />}
        note={nextGame && opponent ? <>Next: {nextGame.homeTeamId === team?.teamId ? 'vs' : 'at'} <TeamLink name={opponent.name} /></> : 'No games scheduled'}>
        <dl className="page-facts">
          <div><dt>Record</dt><dd aria-label={record ? `${record.wins} wins, ${record.losses} losses` : '0 wins, 0 losses'}>{record ? `${record.wins}–${record.losses}` : '0–0'}</dd></div>
          {confRank > 0 && record && record.wins + record.losses > 0 && <div><dt>{hasConferenceStructure(league) ? 'In conference' : 'In league'}</dt><dd>{ordinal(confRank)}</dd></div>}
          {total > 0 && <div><dt>of {total} played</dt><dd>{total - unplayed}</dd></div>}
        </dl>
      </PageBanner>
      {headerExtra}
      {nextStep && <section className={`page-next${nextStep.big ? ' big' : ''}`} aria-label="Next step"><RowArt name="target" /><span><strong>{nextStep.title}</strong>{nextStep.note && <small>{nextStep.note}</small>}</span>
        <button type="button" className={nextStep.big ? 'page-main' : 'page-side'} onClick={nextStep.onGo}>{nextStep.action}</button></section>}
      {notices}
      <nav className="page-tiles" aria-label="Franchise shortcuts">
        {([['Roster', 'roster', 'jersey'], ...(controlledTeamId ? [['Rotation', 'yourTeam', 'lineup']] : []), ['Schedule', 'schedule', 'calendar'], ['Standings', 'standings', 'chart'], ['Inbox', 'inbox', 'mail'], ['News', 'news', 'news']] as [string, string, string][]).slice(0, 6)
          .map(([label, tab, art]) => <button type="button" key={tab} className="page-tile" onClick={() => onGoTo(tab)}><RowArt name={art} /><span>{label}</span></button>)}
      </nav>
      {folds}
    </div>
  );
}


