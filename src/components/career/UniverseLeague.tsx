import { useState } from 'react';
import { universeSeasonList, type UniverseChapter, type UniverseSeason } from '../../career/universe';
import type { League } from '../../simulation/league';
import { stories50, tradeAssetLabel50 } from '../../simulation/leagueStories50';
import { formatDraftYear, formatSeason, formatSeasonYear } from '../../simulation/calendar';
import { BoxScoreTable } from '../BoxScoreTable';
import { StandingsPage } from '../StandingsPage';
import './universeLeague.css';

export function UniverseLeague({ league, lastUniverseSeason, earlierSeasons, playerId, draft, timeline }:  {
  draft?: UniverseChapter['draft'];
  timeline?: UniverseChapter['seasons'];
  league: League; lastUniverseSeason?: UniverseSeason; earlierSeasons?: UniverseSeason[]; playerId: string;
}) {
  const [search, setSearch] = useState('');
  const [gameId, setGameId] = useState('');
  const seasons = universeSeasonList(lastUniverseSeason, earlierSeasons);
  const [seasonChoice, setSeasonChoice] = useState('');
  const selected = seasons.find(entry => entry.season === seasonChoice) ?? seasons[0];
  const season = selected?.season;
  const record = season ? league.franchiseHistory?.findLast(entry => entry.season === season && !entry.imported) : undefined;
  const standings = [...(record?.teamSeasons ?? [])].sort((a, b) =>
    b.wins / (b.wins + b.losses || 1) - a.wins / (a.wins + a.losses || 1) || a.teamName.localeCompare(b.teamName));
  const names = new Map((record?.teamSeasons ?? league.teams).map(team =>
    [team.teamId, 'teamName' in team ? team.teamName : team.name]));
  const teamName = (id: string) => names.get(id) ?? league.teams.find(t => t.teamId === id)?.name ?? id;
  const query = search.trim().toLowerCase();
  const matches = (...terms: (string | undefined)[]) => !query || terms.join(' ').toLowerCase().includes(query);
  const years = timeline?.filter(year => matches(formatSeason(year.season), formatSeasonYear(year.season), year.teamName, year.finish, ...year.awards.map(award => award.label))) ?? [];
  const trades = stories50(league).trades.filter(trade =>
    [...trade.fromA, ...trade.fromB].some(asset => asset.kind === 'player' && asset.id === playerId)
    && matches(formatSeason(trade.season), formatSeasonYear(trade.season), teamName(trade.teamA), teamName(trade.teamB), ...trade.fromA.map(tradeAssetLabel50), ...trade.fromB.map(tradeAssetLabel50)));
  const games = (selected?.games ?? []).filter(entry => matches(formatSeason(selected?.season), formatSeasonYear(selected?.season), teamName(entry.away.teamId), teamName(entry.home.teamId), entry.stage ?? 'Regular season'));
  const game = games.find(entry => entry.id === gameId) ?? games.at(-1);

  return <section className="cv-panel universe-league" aria-label="Universe league">
    <label>Search career history <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Season, team, award, or trade" /></label>
    {(draft || timeline?.length) && <details className="franchise-disclosure">
      <summary>Career timeline</summary>
      {draft && matches(formatDraftYear(draft.season), draft.teamName, 'draft') && <p>{formatDraftYear(draft.season)} draft · {draft.pick == null ? 'Undrafted' : `Drafted #${draft.pick} by ${draft.teamName}`}</p>}
      <ol>{years.map(year => <li key={year.season}>
        <b>{formatSeason(year.season)} · {year.teamName}</b>
        {year.finish && ` · ${year.finish}`}{year.awards.length > 0 && ` · ${year.awards.map(award => award.label).join(', ')}`}
        {seasons.some(row => row.season === year.season && row.games.length > 0) &&
          <button className="link-button" onClick={() => { setSeasonChoice(year.season); setGameId(''); }}>Show box scores</button>}
      </li>)}</ol>
    </details>}
    {seasons.length > 1 && <label>Playing season <select value={season ?? ''} onChange={e => { setSeasonChoice(e.target.value); setGameId(''); }}>
      {seasons.map(entry => <option key={entry.season} value={entry.season}>{entry.season ? formatSeason(entry.season) : 'Playing season'}</option>)}
    </select></label>}
    {season && <h3 className="hunt-subhead">{formatSeason(season)} league results</h3>}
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
    <h3 className="hunt-subhead">Playing career trades</h3>
    {trades.length ? <ul>{trades.map(trade => <li key={trade.id}>
      <strong>{formatSeason(trade.season)} · {teamName(trade.teamA)} and {teamName(trade.teamB)}</strong>
      <div>{teamName(trade.teamA)} sent {trade.fromA.map(tradeAssetLabel50).join(', ') || 'no players or picks'}.</div>
      <div>{teamName(trade.teamB)} sent {trade.fromB.map(tradeAssetLabel50).join(', ') || 'no players or picks'}.</div>
    </li>)}</ul> : <p>{query ? 'No matching trades.' : `No trades involving ${playerId} have been recorded.`}</p>}
    <h3 className="hunt-subhead">Playing career box scores</h3>
    {game ? <>
      <label>Game <select value={game.id} onChange={event => setGameId(event.target.value)}>
        {games.map(entry => <option key={entry.id} value={entry.id}>
          {teamName(entry.away.teamId)} {entry.away.points} at {teamName(entry.home.teamId)} {entry.home.points} · {entry.stage ? `${entry.stage} · Game ${entry.round}` : `Regular season · Round ${entry.round}`}
        </option>)}
      </select></label>
      <div className="universe-table"><BoxScoreTable box={game.away} title={teamName(game.away.teamId)} /></div>
      <div className="universe-table"><BoxScoreTable box={game.home} title={teamName(game.home.teamId)} /></div>
    </> : <p>{query ? 'No matching box scores for this season.' : selected ? `${playerId} did not appear in a saved box score this season.` : 'Play your first season to see your game-by-game results.'}</p>}
  </section>;
}
