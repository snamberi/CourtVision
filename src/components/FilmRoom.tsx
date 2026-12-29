import { Tip } from './page/Tip';
import { formatSeason, formatSeasonYear } from '../simulation/calendar';
import { useState } from 'react';
import {
  addSharedClip, canWatchFilm, FILM_SORT_LABEL, filmGameKey, makeClipCode, parseFilmTags, readClipCode, removeSharedClip, setFilmNotes, sortFilm,
  type FilmBookmark, type FilmSort, type SharedClip,
} from '../simulation/filmRoom';
import type { League } from '../simulation/league';
import { CourtChallengeBox } from './TakeTheCourt';

export function FilmRoom({ league, onWatch, onRemove, onChange }: {
  league: League;
  onWatch: (gameId: string, possession: number) => void;
  onRemove: (id: string) => void;
  /** Saves notes, tags and shared clips. Without it the Film Room is read-only apart from Remove. */
  onChange?: (league: League) => void;
}) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [pasted, setPasted] = useState('');
  const [sort, setSort] = useState<FilmSort>('newest');
  const terms = query.trim().toLowerCase().split(/\s+/);
  const bookmarks = league.filmRoom ?? [];
  const shared = league.sharedFilm ?? [];
  function teamName(film: FilmBookmark) {
    return league.teams.find(t => t.teamId === film.teamId)?.name ?? film.teamId;
  }
  const filtered = sortFilm(bookmarks, sort).filter(film => {
    const text = [film.title, film.playerId, teamName(film), film.teamId, film.kind, formatSeason(film.season), formatSeasonYear(film.season), film.note ?? '', ...(film.tags ?? [])]
      .join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
  const share = async (film: FilmBookmark) => {
    try {
      const code = makeClipCode(league, film);
      try { await navigator.clipboard.writeText(code); setStatus(`Clip code for “${film.title}” copied.`); }
      catch { setStatus(code); }
    } catch (failure) { setStatus(failure instanceof Error ? failure.message : 'This clip could not be shared.'); }
  };
  const addPasted = () => {
    if (!onChange) return;
    try {
      const clip = readClipCode(pasted);
      onChange(addSharedClip(league, clip));
      setPasted('');
      setStatus(`Added “${clip.title}” to shared clips.`);
    } catch (failure) { setStatus(failure instanceof Error ? failure.message : 'Enter a valid CourtVision clip code.'); }
  };

  return <section className="franchise-gm-career" aria-label="Film Room">
    <h3>Film Room</h3>
    {bookmarks.length ? <>
      <label>Find film <input type="search" placeholder="Title, player, team, season, play, note or tag" value={query} onChange={e => setQuery(e.target.value)} /></label>
      {bookmarks.length > 1 && <label>Sort film <select value={sort} onChange={e => setSort(e.target.value as FilmSort)}>
        {(Object.keys(FILM_SORT_LABEL) as FilmSort[]).map(key => <option key={key} value={key}>{FILM_SORT_LABEL[key]}</option>)}
      </select></label>}
      {filtered.length ? <ul>{filtered.map(film => <li key={film.id}>
        <p><strong>{film.title}</strong> · {film.playerId} · {teamName(film)} · {film.kind}<br />
          <small>{formatSeason(film.season)} · {film.clock}</small></p>
        {film.tags?.length ? <p className="film-tags">{film.tags.map(tag => <button type="button" key={tag} className="film-tag" onClick={() => setQuery(tag)}>#{tag}</button>)}</p> : null}
        {film.note && <p className="hint-text">{film.note}</p>}
        {canWatchFilm(league, film) ? <button onClick={() => onWatch(league.filmGames?.[filmGameKey(film.season, film.gameId)] ? filmGameKey(film.season, film.gameId) : film.gameId, film.index)}>{film.wholeGame ? 'Open replay' : 'Watch possession'}</button> : <small>Play-by-play unavailable </small>}
        <button type="button" onClick={() => void share(film)}>Copy clip code</button>
        <button aria-label={`Remove bookmark ${film.title}`} onClick={() => onRemove(film.id)}>Remove</button>
        {onChange && <FilmNotes key={`${film.id}:${film.note ?? ''}:${(film.tags ?? []).join(',')}`} film={film}
          onSave={(note, tags) => { onChange(setFilmNotes(league, film.id, note, tags)); setStatus(`Notes saved for “${film.title}”.`); }} />}
      </li>)}</ul> : <p className="hint-text">No bookmarks match this search.</p>}
    </> : <p className="hint-text">Bookmark any saved possession in Watch Game to find it here.</p>}
    {onChange && <details className="film-shared">
      <summary>Shared clips{shared.length ? ` · ${shared.length}` : ''}</summary>
      <label>Paste a clip code <input value={pasted} placeholder="CVF1-…" onChange={e => setPasted(e.target.value)} /></label>
      <button type="button" disabled={!pasted.trim()} onClick={addPasted}>Add clip</button>
      {shared.length ? <ul>{shared.map(clip => <SharedClipRow key={clip.id} clip={clip}
        onRemove={() => onChange(removeSharedClip(league, clip.id))} />)}</ul>
        : <Tip>Clips friends share with you appear here. A shared clip shows the play-by-play, not a full replay.</Tip>}
    </details>}
    <CourtChallengeBox />
    {status && <p className="hint-text film-status" role="status">{status}</p>}
  </section>;
}

function FilmNotes({ film, onSave }: { film: FilmBookmark; onSave: (note: string, tags: string[]) => void }) {
  const [note, setNote] = useState(film.note ?? '');
  const [tags, setTags] = useState((film.tags ?? []).join(', '));
  return <details className="film-notes">
    <summary>{film.note || film.tags?.length ? 'Edit notes and tags' : 'Add notes and tags'}</summary>
    <label>Note <textarea maxLength={280} rows={2} value={note} onChange={e => setNote(e.target.value)} /></label>
    <label>Tags <input placeholder="clutch, defense, game winner" value={tags} onChange={e => setTags(e.target.value)} /></label>
    <button type="button" onClick={() => onSave(note, parseFilmTags(tags))}>Save notes</button>
  </details>;
}

function SharedClipRow({ clip, onRemove }: { clip: SharedClip; onRemove: () => void }) {
  return <li>
    <p><strong>{clip.title}</strong> · {clip.playerId} · {clip.offense}{clip.defense ? ` vs ${clip.defense}` : ''} · {clip.kind}<br />
      <small>{clip.season ? formatSeason(clip.season) + ' · ' : ''}{clip.clock}{clip.score ? ` · ${clip.score}` : ''}</small></p>
    {clip.tags?.length ? <p className="film-tags">{clip.tags.map(tag => <span key={tag} className="film-tag">#{tag}</span>)}</p> : null}
    {clip.note && <p className="hint-text">{clip.note}</p>}
    {clip.events.length > 0 && <p>{clip.events.join(' · ')}</p>}
    <button type="button" aria-label={`Remove shared clip ${clip.title}`} onClick={onRemove}>Remove</button>
  </li>;
}
