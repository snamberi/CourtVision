import { useMemo } from 'react';
import type { CareerYear } from '../../career/career';
import { allTimeRanks, careerHighs, goalRecord } from '../../career/insights';
import type { NbaHistory } from '../../history/nbaHistoryData';

export function CareerRecords({ history, years, retired = false }: { history: NbaHistory; years: CareerYear[]; retired?: boolean }) {
  const ranks = useMemo(() => allTimeRanks(history, years), [history, years]);
  const highs = careerHighs(years);
  const goals = goalRecord(years);
  const hasHighs = years.some(year => year.highs && year.stats.gamesPlayed > 0);
  const singleGame = [
    ['Points', highs.points], ['Rebounds', highs.rebounds], ['Assists', highs.assists],
    ['Steals', highs.steals], ['Blocks', highs.blocks],
  ] as const;

  return <div className="career-records">
    <section className="cv-panel career-stat-panel" aria-label="Career highs">
      <div className="career-section-heading"><h3>Career highs</h3><p>Single-game regular-season records</p></div>
      {hasHighs ? <dl className="career-record-grid">
        {singleGame.map(([label, value]) => <div className="career-record" key={label}>
          <dt>{label}</dt><dd>{value.toLocaleString()}</dd>
        </div>)}
      </dl> : <p className="hint-text">Single-game highs are unavailable for these seasons.</p>}
      {hasHighs && <ul className="career-record-notes">
        <li><strong>{highs.doubleDoubles.toLocaleString()}</strong> double-doubles</li>
        <li><strong>{highs.tripleDoubles.toLocaleString()}</strong> triple-doubles</li>
        {goals.total > 0 && <li><strong>{goals.hit}/{goals.total}</strong> season goals met</li>}
      </ul>}
    </section>
    <section className="cv-panel career-stat-panel" aria-label="All-time NBA ranks">
      <div className="career-section-heading"><h3>All-time NBA ranks</h3><p>Career regular-season totals against the NBA and BAA archive</p></div>
      <dl className="career-record-grid">
        {ranks.map(row => <div className="career-record career-record-ranked" key={row.stat}>
          <dt>{row.stat}</dt>
          <dd>{row.rank == null ? '—' : `#${row.rank.toLocaleString()}`}</dd>
          <dd className="career-record-total">{row.total.toLocaleString()} total</dd>
          {!retired && row.next && <dd className="career-record-next">{(row.next.total - row.total + 1).toLocaleString()} to pass {row.next.name}</dd>}
        </div>)}
      </dl>
    </section>
  </div>;
}
