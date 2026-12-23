import { useMemo, useState } from 'react';
import { universeRecords, universeTimeline } from '../../career/universeBook';
import { formatSeasonYear } from '../../simulation/calendar';
import type { League } from '../../simulation/league';

/** The Universe's whole story: a season-by-season timeline and a record book across every generation. */
export function UniverseBook({ league }: { league: League }) {
  const timeline = useMemo(() => universeTimeline(league), [league]);
  const records = useMemo(() => universeRecords(league), [league]);
  const [all, setAll] = useState(false);
  if (!timeline.length && !records.length) return null;
  const shown = all ? timeline : timeline.slice(0, 8);
  return <div className="universe-book">
    {timeline.length > 0 && <details open>
      <summary>Universe timeline</summary>
      <ol className="universe-timeline">{shown.map(r => <li key={r.season}>
        <b>{formatSeasonYear(r.season)}</b>
        <span>{r.champion ? `Champion: ${r.champion}` : 'Season in progress'}{r.mvp ? ` · MVP: ${r.mvp}` : ''}{r.finalsMvp ? ` · Finals MVP: ${r.finalsMvp}` : ''}</span>
        {r.mine.map((m, i) => <span key={i} className="universe-mine">★ {m.playerId}: {m.text}</span>)}
      </li>)}</ol>
      {timeline.length > shown.length && <button type="button" onClick={() => setAll(true)}>Show all {timeline.length} seasons</button>}
    </details>}
    {records.length > 0 && <details>
      <summary>Universe record book</summary>
      <table className="universe-records"><thead><tr><th>Record</th><th>Player</th><th>Mark</th></tr></thead>
        <tbody>{records.map(r => <tr key={r.id} className={r.mine ? 'universe-mine' : ''}>
          <td>{r.label}</td><td>{r.mine ? '★ ' : ''}{r.playerId}</td><td>{r.value}{r.season ? ` (${formatSeasonYear(r.season)})` : ''}</td>
        </tr>)}</tbody></table>
      <p className="hint-text">★ marks your Universe players. Single-season records need 40 games.</p>
    </details>}
  </div>;
}
