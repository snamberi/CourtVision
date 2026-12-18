import { useEffect, useState } from 'react';
import { RANKED_SOURCES, seasonLabel, tierFor } from '../cloud/ranked';
import { loadSeasonRecaps, type RankedSeasonRecap } from '../cloud/rankedLedger';
import { rankedTrend, trendChange, type TrendPoint } from '../cloud/rankedTrend';
import { openSignIn } from '../cloud/signIn';
import { PixelIcon } from './PixelIcon';

export function RankedRecap({ accountId, enabled, season }: { accountId: string | null; enabled: boolean; season: string }) {
  const [recaps, setRecaps] = useState<RankedSeasonRecap[] | null>(null);
  const [selected, setSelected] = useState('');
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!enabled || !accountId) return;
    let live = true;
    void loadSeasonRecaps(accountId).then(
      result => { if (live) setRecaps(result); },
      () => { if (live) setError(true); },
    );
    return () => { live = false; };
  }, [accountId, enabled, revision]);

  const recap = recaps?.find(row => row.season === selected)
    ?? recaps?.find(row => row.season !== season)
    ?? recaps?.[0];
  const sources = recap ? RANKED_SOURCES
    .map(({ prefix, label }) => ({ label, points: recap.points_by_mode[prefix] ?? 0 }))
    .filter(source => source.points > 0)
    .sort((first, second) => second.points - first.points) : [];
  const topModes = sources.filter(source => source.points === sources[0]?.points);
  const division = recap && tierFor(recap.points).tier;

  return <section className="arena-panel ranked-recap" aria-labelledby="ranked-recap-heading">
    <h2 id="ranked-recap-heading"><PixelIcon name="podium" size={20} /> Season Recap</h2>
    {!enabled ? <p>Online standings are unavailable in this build.</p>
      : !accountId ? <button className="arena-gold" type="button" onClick={openSignIn}>Sign in to see your recap</button>
      : error ? <p role="alert">Could not load your season recaps. <button type="button" className="arena-secondary"
          onClick={() => { setError(false); setRevision(value => value + 1); }}>Try again</button></p>
      : !recaps ? <p role="status">Loading season recaps…</p>
      : !recap ? <p>No season recaps yet. Your first Ranked result will appear after the next hourly update.</p>
      : <>
        <div className="ranked-heading">
          <label>Season <select value={recap.season} onChange={event => setSelected(event.target.value)}>
            {recaps.map(row => <option key={row.season} value={row.season}>{seasonLabel(row.season)}</option>)}
          </select></label>
          <small className="arena-clock">{recap.finalized ? 'Season complete' : recap.season === season ? 'In progress' : 'Standings settling'}</small>
        </div>
        <dl className="ranked-totals">
          <div><dt>{recap.finalized ? 'Final place' : 'Latest place'}</dt>
            <dd>#{recap.place.toLocaleString()}</dd><small>of {recap.players.toLocaleString()}</small></div>
          <div><dt>Best place</dt><dd>{recap.best_place == null ? 'Unavailable' : `#${recap.best_place.toLocaleString()}`}</dd>
            {recap.best_place == null && <small>Tracking started after this season</small>}</div>
          <div><dt>Ranked points</dt><dd>{recap.points.toLocaleString()}</dd></div>
          <div><dt>Division</dt><dd style={{ color: division && division.color }}>{division && division.name}</dd></div>
        </dl>
        {topModes.length > 0 && <>
          <p><strong>Top scoring {topModes.length === 1 ? 'mode' : 'modes'}</strong> <span>{topModes.map(mode => mode.label).join(' · ')}</span></p>
          <dl className="ranked-breakdown" aria-label="Recap points by mode">{sources.map(source =>
            <div key={source.label}><dt>{source.label}</dt><dd>{source.points.toLocaleString()}</dd></div>)}</dl>
        </>}
        <RankedTrendLine trend={rankedTrend(recaps)} />
        <p className="ranked-recap-note">Best place comes from hourly snapshots. Final places are recorded after the first week of the next season.</p>
      </>}
  </section>;
}

function RankedTrendLine({ trend }: { trend: TrendPoint[] }) {
  if (trend.length < 2) return null;
  const change = trendChange(trend);
  const width = 300, height = 90, pad = 10;
  const top = Math.max(...trend.map(point => point.points), 1);
  const x = (index: number) => pad + index * (width - 2 * pad) / (trend.length - 1);
  const y = (points: number) => height - pad - points / top * (height - 2 * pad);
  const line = trend.map((point, index) => `${x(index)},${y(point.points)}`).join(' ');
  const short = (season: string) => new Date(`${season}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  return <figure className="ranked-trend" aria-label="Ranked points by month">
    <figcaption><strong>Month by month</strong>{change && <span> · {change.points >= 0 ? '+' : ''}{change.points.toLocaleString()} points vs the month before
      {change.divisionChange === 'up' ? ' · moved up a division' : change.divisionChange === 'down' ? ' · dropped a division' : ''}</span>}</figcaption>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-hidden="true">
      <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2" opacity="0.7" />
      {trend.map((point, index) => <circle key={point.season} cx={x(index)} cy={y(point.points)} r="4" fill={point.color}>
        <title>{short(point.season)}: {point.points.toLocaleString()} points · {point.division} · #{point.place.toLocaleString()}</title></circle>)}
    </svg>
    <ol className="ranked-trend-list">{trend.map(point => <li key={point.season}>
      <span>{short(point.season)}</span> <strong>{point.points.toLocaleString()}</strong> <small style={{ color: point.color }}>{point.division}</small></li>)}</ol>
  </figure>;
}
