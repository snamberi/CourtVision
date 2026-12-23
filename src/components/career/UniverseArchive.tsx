import { useEffect, useState } from 'react';
import { loadChapterSeasons } from '../../career/universeVault';
import type { UniverseChapter } from '../../career/universe';
import { universeChapterList } from '../../career/universe';
import type { League } from '../../simulation/league';
import { formatSeasonYear } from '../../simulation/calendar';
import { UniverseLeague } from './UniverseLeague';
import { UniverseBook } from './UniverseBook';

export function UniverseArchive({ league }: { league: League }) {
  const chapters = universeChapterList(league.universe);
  const [selected, select] = useState('');
  const chapter = chapters.find(item => item.careerId === selected) ?? chapters.at(-1);
  if (!chapter) return null;
  const job = chapter.job;
  const teamName = job && (league.teams.find(team => team.teamId === job.teamId)?.name ?? job.teamId);

  return <section className="franchise-gm-career" aria-label="Universe generations">
    <h3>Universe History</h3><p>Universe Generations</p>
    {chapters.length > 1 && <label>Career <select aria-label="Archived Universe career" value={chapter.careerId} onChange={e => select(e.target.value)}>
      {chapters.map((item, index) => <option value={item.careerId} key={item.careerId}>{index + 1}. {item.playerId}</option>)}
    </select></label>}
    <ol>
      {chapter.draft && <li>{formatSeasonYear(chapter.draft.season)} · {chapter.draft.pick == null ? 'Entered the league undrafted' : `Picked #${chapter.draft.pick} by ${chapter.draft.teamName}`}</li>}
      {chapter.retired && <li>{formatSeasonYear(chapter.retired.season)} · Retired · {chapter.retired.legacy.toFixed(1)} Legacy{chapter.retired.hallOfFame !== 'no' ? ' · Hall of Fame' : ''}</li>}
      {job && <li>Joined {teamName} as {job.role === 'combined' ? 'coach and general manager' : job.role === 'coach' ? 'head coach' : 'general manager'}</li>}
    </ol>
    <UniverseBook league={league} />
    {(chapter.lastSeason || chapter.stashed) && <ChapterGames key={chapter.careerId} league={league} chapter={chapter} />}
  </section>;
}

/** A generation's saved games: in the save for the latest one, loaded from the Universe vault for older ones. */
function ChapterGames({ league, chapter }: { league: League; chapter: UniverseChapter }) {
  const [open, setOpen] = useState(false);
  const [games, setGames] = useState<Pick<UniverseChapter, 'lastSeason' | 'earlierSeasons'> | null | undefined>(chapter.stashed ? undefined : chapter);
  useEffect(() => { if (open && games === undefined) void loadChapterSeasons(chapter.careerId).then(setGames); }, [open, games, chapter.careerId]);
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{chapter.playerId}’s final playing season and career archive</summary>
    {games === undefined ? <p role="status">Loading this generation’s games…</p>
      : !games?.lastSeason ? <p className="hint-text">This generation’s games aren’t on this device.</p>
      : <UniverseLeague league={league} playerId={chapter.playerId} draft={chapter.draft} timeline={chapter.seasons} lastUniverseSeason={games.lastSeason} earlierSeasons={games.earlierSeasons} />}
  </details>;
}
