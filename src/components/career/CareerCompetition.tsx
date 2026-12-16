import { useMemo, useState } from 'react';
import { CAREER_RACES, seasonCompetition, type CareerTeammate } from '../../career/competition';
import type { CareerMeta } from '../../career/career';
import { awardOptions, awardRaceStandings, RACE_LABELS, type RaceKey } from '../../simulation/awards';
import { formatSeasonYear } from '../../simulation/calendar';
import { calculateOverall, displayRating } from '../../simulation/engine/overall';
import type { League, LeagueTeam } from '../../simulation/league';
import { statsWithTeam } from '../../simulation/stints';
import { primaryPosition } from '../../simulation/teamStatus';
import { PlayerAvatar } from '../PlayerAvatar';

function Roster({ name, players }: { name: string; players: CareerTeammate[] }) {
  return <div className="feature-table-scroll"><table className="db-table career-data-table">
    <caption>{name}</caption>
    <thead><tr><th>Player</th><th>POS</th><th>OVR</th><th>GP</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th></tr></thead>
    <tbody>{players.map(p => <tr key={p.playerId}>
      <th scope="row">{p.playerId}</th><td>{p.position}</td><td>{displayRating(p.overall)}</td><td>{p.gp}</td>
      {[p.min, p.pts, p.reb, p.ast].map((stat, index) => <td key={index}>{p.gp ? stat.toFixed(1) : '—'}</td>)}
    </tr>)}</tbody>
  </table></div>;
}

function currentRoster(team: LeagueTeam, playerId: string): CareerTeammate[] {
  return team.seasons.filter(p => p.playerId !== playerId).map(p => {
    const line = statsWithTeam(p, team.teamId, team.teamId);
    const games = line.gamesPlayed;
    const perGame = (stat: number) => games ? stat / games : 0;
    return { playerId: p.playerId, position: primaryPosition(p), overall: calculateOverall(p), gp: games,
      min: perGame(line.minutes), pts: perGame(line.points),
      reb: perGame(line.oreb + line.dreb), ast: perGame(line.ast) };
  }).sort((a, b) => b.overall - a.overall);
}

export function CareerCompetition({ meta, league, live = false }: {
  meta: Pick<CareerMeta, 'playerId' | 'years'>; league?: League; live?: boolean;
}) {
  const [choice, setChoice] = useState('');
  const [award, setAward] = useState<RaceKey>('mvp');
  const canShowLive = live && !!league?.season;
  const years = [...meta.years].reverse();
  const selection = choice === 'live' && canShowLive || years.some(year => year.season === choice)
    ? choice : canShowLive ? 'live' : years[0]?.season;
  const showingLive = selection === 'live';
  const year = years.find(row => row.season === selection);
  const archived = year?.competition ?? (year && seasonCompetition(league?.franchiseHistory?.findLast(r => r.season === year.season), meta.playerId));
  const race = useMemo(() => showingLive && league
    ? awardRaceStandings(league, awardOptions(league.awardSettings)) : undefined, [showingLive, league]);
  const candidates = (showingLive ? race : archived?.races)?.[award] ?? [];
  const team = showingLive ? league?.teams.find(t => t.seasons.some(p => p.playerId === meta.playerId)) : undefined;
  const nextGame = team && league?.schedule.find(g => !g.played && (g.homeTeamId === team.teamId || g.awayTeamId === team.teamId));
  const opponent = nextGame && league?.teams.find(t => t.teamId === (nextGame.homeTeamId === team?.teamId ? nextGame.awayTeamId : nextGame.homeTeamId));
  const rosters = showingLive ? (team ? [{ teamId: team.teamId, teamName: team.name, players: currentRoster(team, meta.playerId) }] : []) : archived?.rosters ?? [];
  const votePoints = !showingLive && candidates.some(row => row.points != null);
  return <section className="cv-panel career-stat-panel" aria-label="Career competition">
    <header className="career-section-heading career-data-controls">
      <h3>Career competition</h3>
      {selection &&
      <label>Season <select value={selection} onChange={event => setChoice(event.target.value)}>
        {canShowLive && <option value="live">{formatSeasonYear(league?.season)} · Current season</option>}
        {years.map(row => <option key={row.season} value={row.season}>{formatSeasonYear(row.season)} · {row.teamName}</option>)}
      </select></label>}
    </header>
    {selection ? <>
      {opponent && <section>
        <div className="career-section-heading"><h4>Next opponent</h4><p>{opponent.name}</p></div>
        <ul className="career-opponent-list">{currentRoster(opponent, meta.playerId).slice(0, 5).map(p => <li key={p.playerId}>
          <span aria-hidden="true"><PlayerAvatar playerId={p.playerId} teamId={opponent.teamId} size={32} /></span>
          <div><strong>{p.playerId}</strong><small>{p.position} · {displayRating(p.overall)} OVR</small></div>
        </li>)}</ul>
      </section>}
      <div className="career-competition-grid"><section>
        <header className="career-section-heading career-data-controls">
          <h4>{showingLive ? 'Award races' : 'Final award results'}</h4>
          <label>Award <select value={award} onChange={event => setAward(event.target.value as RaceKey)}>
            {CAREER_RACES.map(key => <option key={key} value={key}>{RACE_LABELS[key]}</option>)}
          </select></label>
        </header>
        {candidates.length ? <div className="feature-table-scroll"><table className="db-table career-data-table">
          <thead><tr><th>Rank</th><th>Player</th><th>Team</th>{votePoints && <th>Ballot points</th>}</tr></thead>
          <tbody>{candidates.map((row, index) => <tr key={row.playerId} className={row.playerId === meta.playerId ? 'career-your-row' : undefined}>
            <td>{votePoints && row.points != null ? candidates.findIndex(other => other.points === row.points) + 1 : index + 1}</td>
            <th scope="row">{row.playerId}{row.playerId === meta.playerId && ' (you)'}</th><td>{row.teamName}</td>
            {votePoints && <td>{row.points ?? '—'}</td>}
          </tr>)}</tbody>
        </table></div> : <p>{showingLive ? 'No eligible players yet.' : 'No ballot was saved for this award.'}</p>}
      </section>
      <section>
        <div className="career-section-heading"><h4>Teammates</h4></div>
        {rosters.some(roster => roster.players.length) ? rosters.filter(roster => roster.players.length)
          .map(roster => <Roster key={roster.teamId} name={roster.teamName} players={roster.players} />)
          : <p>{showingLive ? 'No teammates on the current roster.' : 'No teammate stats were saved for this season.'}</p>}
      </section></div>
    </> : <p>Play a season to see award results and teammate stats.</p>}
  </section>;
}
