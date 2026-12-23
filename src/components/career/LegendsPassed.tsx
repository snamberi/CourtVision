import { useMemo, useState } from 'react';
import type { NbaHistory } from '../../history/nbaHistoryData';
import type { CareerMeta } from '../../career/career';
import { legendsPassed } from '../../career/insights';

const KEY = 'cv-career-legends-seen';
const readSeen = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };

/** After a season, a card naming the legends you passed on the all-time lists. Shown once per season. */
export function LegendsPassed({ h, meta }: { h: NbaHistory; meta: CareerMeta }) {
  const seasons = meta.years.length;
  const [seen, setSeen] = useState(() => readSeen()[meta.id] ?? (seasons - 1));
  const passed = useMemo(() => seasons > seen && seasons > 0 ? legendsPassed(h, meta.years.slice(0, -1), meta.years) : [], [h, meta.years, seasons, seen]);
  const close = () => { const all = readSeen(); all[meta.id] = seasons; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* storage blocked */ } setSeen(seasons); };
  if (!passed.length) return null;
  return <aside className="career-legends-passed" role="status">
    <strong>You climbed the all-time lists</strong>
    <ul>{passed.map(p => <li key={p.stat}><b>{p.stat}:</b> passed {p.names.join(', ')}</li>)}</ul>
    <button type="button" className="arena-secondary" onClick={close}>Nice</button>
  </aside>;
}
