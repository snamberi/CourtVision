import { useState } from 'react';
import type { UniverseSeason } from '../../career/universe';
import type { League } from '../../simulation/league';
import { formatSeasonYear } from '../../simulation/calendar';
import { BoxScoreTable } from '../BoxScoreTable';
import { StandingsPage } from '../StandingsPage';
import './universeLeague.css';

export function UniverseLeague({ league, lastUniverseSeason, playerId }: { league: League; lastUniverseSeason?: UniverseSeason; playerId: string }) {
  const [gameId, setGameId] = useState('');
  const season = lastUniverseSeason?.season;
  const record = season ? league.franchiseHistory?.findLast(entry => entry.season === season && !entry.imported) : undefined;
  const standings = [...(record?.teamSeasons ?? [])].sort((a, b) =>
    b.wins / (b.wins + b.losses || 1) - a.wins / (a.wins + a.losses || 1) || a.teamName.localeCompare(b.teamName));
  const games = lastUniverseSeason?.games ?? [];
  const game = games.find(entry => entry.id === gameId) ?? games.at(-1);
  const names = new Map((record?.teamSeasons ?? league.teams).map(team =>
    [team.teamId, 'teamName' in team ? team.teamName : team.name]));
  const teamName = (id: string) => names.get(id) ?? id;

  return <section className="cv-panel universe-league" aria-label="Universe league">
    {season && <h3 className="hunt-subhead">{formatSeasonYear(season)} league results</h3>}
    {record?.championTeamName && <p>Champions · <b>{record.championTeamName}</b></p>}
    {standings.length > 0 ? <div className="universe-table">
      <table className="standings-table">
        <caption className="sr-only">Completed season standings</caption>
        <thead><tr><th scope="col">Team</th><th scope="col">W</th><th scope="col">L</th><th scope="col">Playoff finish</th></tr></thead>
        <tbody>{standings.map(team => <tr key={team.teamId}>
          <th scope="row">{team.teamName}</th><td>{team.wins}</td><td>{team.losses}</td><td>{team.playoffFinish}</td>
        </tr>)}</tbody>
      </table>
    </div> : <div className="universe-table"><StandingsPage league={league} /></div>}
    <h3 className="hunt-subhead">Regular-season box scores</h3>
    {game ? <>
      <label>Game <select value={game.id} onChange={event => setGameId(event.target.value)}>
        {games.map(entry => <option key={entry.id} value={entry.id}>
          {teamName(entry.away.teamId)} {entry.away.points} at {teamName(entry.home.teamId)} {entry.home.points} · Round {entry.round}
        </option>)}
      </select></label>
      <div className="universe-table"><BoxScoreTable box={game.away} title={teamName(game.away.teamId)} /></div>
      <div className="universe-table"><BoxScoreTable box={game.home} title={teamName(game.home.teamId)} /></div>
    </> : <p>{lastUniverseSeason ? `${playerId} did not appear in a regular-season box score this season.` : 'Play your first season to see your game-by-game results.'}</p>}
  </section>;
}
