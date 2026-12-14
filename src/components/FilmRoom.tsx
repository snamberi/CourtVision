import { formatSeasonYear } from '../simulation/calendar';
import { useState } from 'react';
import { canWatchFilm, filmGameKey, type FilmBookmark } from '../simulation/filmRoom';
import type { League } from '../simulation/league';

export function FilmRoom({ league, onWatch, onRemove }: {
  league: League;
  onWatch: (gameId: string, possession: number) => void;
  onRemove: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const terms = query.trim().toLowerCase().split(/\s+/);
  const bookmarks = league.filmRoom ?? [];
  function teamName(film: FilmBookmark) {
    return league.teams.find(t => t.teamId === film.teamId)?.name ?? film.teamId;
  }
  const filtered = bookmarks.filter(film => {
    const text = [film.title, film.playerId, teamName(film), film.teamId, film.kind, formatSeasonYear(film.season)].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });

  return <section className="franchise-gm-career" aria-label="Film Room">
    <h3>Film Room</h3>
    {bookmarks.length ? <>
      <label>Find film <input type="search" placeholder="Title, player, team, season or play" value={query} onChange={e => setQuery(e.target.value)} /></label>
      {filtered.length ? <ul>{filtered.map(film => <li key={film.id}>
        <p><strong>{film.title}</strong> · {film.playerId} · {teamName(film)} · {film.kind}<br />
          <small>{formatSeasonYear(film.season)} · {film.clock}</small></p>
        {canWatchFilm(league, film) ? <button onClick={() => onWatch(league.filmGames?.[filmGameKey(film.season, film.gameId)] ? filmGameKey(film.season, film.gameId) : film.gameId, film.index)}>{film.wholeGame ? 'Open replay' : 'Watch possession'}</button> : <small>Play-by-play unavailable </small>}
        <button aria-label={`Remove bookmark ${film.title}`} onClick={() => onRemove(film.id)}>Remove</button>
      </li>)}</ul> : <p className="hint-text">No bookmarks match this search.</p>}
    </> : <p className="hint-text">Bookmark any saved possession in Watch Game to find it here.</p>}
  </section>;
}
