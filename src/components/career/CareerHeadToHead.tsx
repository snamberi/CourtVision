import { useMemo, useState } from 'react';
import type { CareerMeta } from '../../career/career';
import { careerMatchups, matchupTotals, type CareerMatchup, type MatchupStage, type MatchupTotals } from '../../career/headToHead';
import { captureUniverseSeason, type UniverseSeason } from '../../career/universe';
import { formatSeasonYear } from '../../simulation/calendar';
import type { League } from '../../simulation/league';

function StatLine({ line, games }: { line: MatchupTotals['player']; games: number }) {
  const avg = (value: number) => (value / games).toFixed(1);
  return <>{avg(line.pts)} / {avg(line.reb)} / {avg(line.ast)} / {avg(line.stl)} / {avg(line.blk)}
    <small> · FG {line.fga ? `${(100 * line.fgm / line.fga).toFixed(1)}%` : '—'}</small></>;
}

export function CareerHeadToHead({ playerId, years, liveLeague, lastSeason, earlierSeasons }: Pick<CareerMeta, 'playerId' | 'years'> & {
  liveLeague?: League; lastSeason?: UniverseSeason; earlierSeasons?: UniverseSeason[];
}) {
  const [search, setSearch] = useState('');
  const [opponent, setOpponent] = useState('');
  const [stage, setStage] = useState<MatchupStage | 'all'>('all');
  const seasons = useMemo(() => {
    const archives = new Map((earlierSeasons ?? []).map(season => [season.season, season]));
    if (lastSeason) archives.set(lastSeason.season, lastSeason);
    const rows: { season: string; matchups?: CareerMatchup[] }[] = [...years].reverse().map(year => {
      const archive = archives.get(year.season);
      return { season: year.season, matchups: year.headToHead ?? (archive && careerMatchups(archive.games, playerId)) };
    });
    if (liveLeague?.season && !rows.some(row => row.season === liveLeague.season)) {
      rows.unshift({ season: liveLeague.season, matchups: careerMatchups(captureUniverseSeason(liveLeague, playerId).games, playerId) });
    }
    return rows;
  }, [playerId, years, liveLeague, lastSeason, earlierSeasons]);
  const opponents = useMemo(() => [...new Set(seasons.flatMap(year => year.matchups?.map(row => row.opponentId) ?? []))]
    .sort((a, b) => a.localeCompare(b)), [seasons]);
  const matches = opponents.filter(name => name.toLowerCase().includes(search.trim().toLowerCase()));
  const selected = matches.includes(opponent) ? opponent : matches.length === 1 ? matches[0] : '';

  return <section aria-label="Career head-to-head">
    <h4>Head-to-head</h4>
    {opponents.length ? <>
      <p className="hint-text">Stats come from games where both players logged minutes on opposing teams.</p>
      <div className="career-actions">
        <label>Find an opponent <input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <label>Opponent <select value={selected} onChange={event => setOpponent(event.target.value)}>
          <option value="">{matches.length ? 'Choose a player' : 'No matching players'}</option>
          {matches.map(name => <option key={name} value={name}>{name}</option>)}
        </select></label>
        <label>Games <select value={stage} onChange={event => setStage(event.target.value as typeof stage)}>
          <option value="all">All games</option><option value="regular">Regular season</option><option value="postseason">Play-in and playoffs</option>
        </select></label>
      </div>
      {selected && <div className="feature-table-scroll"><table className="db-table">
        <caption>Per game · PTS / REB / AST / STL / BLK</caption>
        <thead><tr><th scope="col">Season</th><th scope="col">GP</th><th scope="col">Your W–L</th><th scope="col">{playerId}</th><th scope="col">{selected}</th></tr></thead>
        <tbody>{seasons.map(year => {
          const row = year.matchups?.find(entry => entry.opponentId === selected);
          const stats = row && matchupTotals(row, stage);
          return <tr key={year.season}><th scope="row">{formatSeasonYear(year.season)}</th>
            {stats ? <><td>{stats.games}</td><td>{stats.wins}–{stats.games - stats.wins}</td>
              <td><StatLine line={stats.player} games={stats.games} /></td><td><StatLine line={stats.opponent} games={stats.games} /></td></>
              : <td colSpan={4}>{year.matchups ? 'No meetings' : 'Box scores unavailable'}</td>}
          </tr>;
        })}</tbody>
      </table></div>}
    </> : <p>{seasons.some(year => !year.matchups)
      ? 'Head-to-head stats require box scores. Older seasons in this save have no matchup archive.'
      : 'Your head-to-head stats appear after you play against an opponent.'}</p>}
  </section>;
}
