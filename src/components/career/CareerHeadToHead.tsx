import { useMemo, useState } from 'react';
import type { CareerMeta } from '../../career/career';
import { careerMatchups, matchupTotals, topRivals, type CareerMatchup, type MatchupStage, type MatchupTotals } from '../../career/headToHead';
import { captureUniverseSeason, type UniverseSeason } from '../../career/universe';
import { formatSeasonYear } from '../../simulation/calendar';
import type { League } from '../../simulation/league';
import { PlayerAvatar } from '../PlayerAvatar';

function StatLine({ line, games }: { line: MatchupTotals['player']; games: number }) {
  const stats = [['PTS', line.pts], ['REB', line.reb], ['AST', line.ast], ['STL', line.stl], ['BLK', line.blk]] as const;
  return <dl className="career-matchup-line">
    {stats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{(value / games).toFixed(1)}</dd></div>)}
    <div><dt>FG%</dt><dd>{line.fga ? (100 * line.fgm / line.fga).toFixed(1) : '—'}</dd></div>
  </dl>;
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
  const rivals = useMemo(() => topRivals(seasons.map(year => year.matchups)), [seasons]);
  const matches = opponents.filter(name => name.toLowerCase().includes(search.trim().toLowerCase()));
  const selected = matches.includes(opponent) ? opponent : matches.length === 1 ? matches[0] : '';
  const results = seasons.map(year => {
    const matchup = year.matchups?.find(entry => entry.opponentId === selected);
    return { season: year.season, available: year.matchups != null, stats: matchup && matchupTotals(matchup, stage), matchup };
  });
  const played = results.filter(row => row.stats != null);
  const missing = results.filter(row => row.stats == null);

  return <section className="cv-panel career-stat-panel" aria-label="Career head-to-head">
    <div className="career-section-heading"><h3>Head-to-head</h3></div>
    {opponents.length ? <>
      {rivals.length > 0 && <div className="career-rivals" role="group" aria-label="Most-faced opponents">
        <h4>Rivals</h4>
        <div className="career-rival-row">{rivals.map(rival => <button type="button" key={rival.opponentId}
          className="arena-secondary career-rival" aria-pressed={selected === rival.opponentId}
          onClick={() => { setSearch(''); setOpponent(rival.opponentId); }}>
          <span aria-hidden="true"><PlayerAvatar playerId={rival.opponentId} size={24} /></span>
          <span><strong>{rival.opponentId}</strong><small>{rival.games} {rival.games === 1 ? 'game' : 'games'} · {rival.wins}–{rival.games - rival.wins}</small></span>
        </button>)}</div>
      </div>}
      <div className="career-data-controls career-matchup-controls">
        <label>Find an opponent <input type="search" placeholder="Search by name" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <label>Opponent <select value={selected} onChange={event => setOpponent(event.target.value)}>
          <option value="">{matches.length ? 'Choose a player' : 'No matching players'}</option>
          {matches.map(name => <option key={name} value={name}>{name}</option>)}
        </select></label>
        <label>Games <select value={stage} onChange={event => setStage(event.target.value as typeof stage)}>
          <option value="all">All games</option><option value="regular">Regular season</option><option value="postseason">Play-in and playoffs</option>
        </select></label>
      </div>
      {selected && (played.length ? <div className="feature-table-scroll"><table role="table" className="db-table career-data-table career-matchup-table">
        <caption>Per-game stats from shared games on opposing teams</caption>
        <thead><tr><th scope="col">Season</th><th scope="col">GP</th><th scope="col">Your W–L</th>
          {[playerId, selected].map(name => <th scope="col" key={name}>
            <span className="career-matchup-player"><span aria-hidden="true"><PlayerAvatar playerId={name} size={28} /></span>{name}</span>
          </th>)}
        </tr></thead>
        <tbody role="rowgroup">{played.map(year => {
          const stats = year.stats!;
          return <tr role="row" className="career-matchup-entry" key={year.season}><th scope="row">{formatSeasonYear(year.season)}</th>
              <td className="career-matchup-games">{stats.games}<span className="career-matchup-mobile-label" aria-hidden="true"> GP</span></td>
              <td className="career-matchup-record"><span className="career-matchup-mobile-label" aria-hidden="true">Your W–L </span>{stats.wins}–{stats.games - stats.wins}</td>
              <td className="career-matchup-box"><strong className="career-matchup-mobile-label" aria-hidden="true">{playerId}</strong>
                <StatLine line={stats.player} games={stats.games} /></td>
              <td className="career-matchup-box"><strong className="career-matchup-mobile-label" aria-hidden="true">{selected}</strong>
                <StatLine line={stats.opponent} games={stats.games} /></td>
          </tr>;
        })}</tbody>
      </table></div> : <p className="hint-text">No recorded meetings for this game filter.</p>)}
      {selected && results.some(row => row.matchup?.best) && <details className="career-options">
        <summary>Rivalry history vs. {selected}</summary>
        <ul className="career-matchup-missing">{results.filter(row => row.matchup?.best).map(({ season, matchup }) => {
          const best = matchup!.best!;
          return <li key={season}><strong>{formatSeasonYear(season)}</strong> · Best scoring game {best.player} PTS vs. {best.opponent} PTS · {best.score}
            {best.stage && ` · ${best.stage}`}{matchup?.series && ` · Eliminated them ${matchup.series.won} time(s) · Eliminated by them ${matchup.series.lost} time(s)`}</li>;
        })}</ul>
      </details>}
      {selected && missing.length > 0 && <details className="career-options">
        <summary>Seasons without results <small>{missing.length}</small></summary>
        <ul className="career-matchup-missing">{missing.map(year => <li key={year.season}>
          <strong>{formatSeasonYear(year.season)}</strong> {year.available ? 'No meetings' : 'Box scores unavailable'}
        </li>)}</ul>
      </details>}
    </> : <p>{seasons.some(year => !year.matchups)
      ? 'Head-to-head stats require box scores. Older seasons in this save have no matchup archive.'
      : 'Your head-to-head stats appear after you play against an opponent.'}</p>}
  </section>;
}
