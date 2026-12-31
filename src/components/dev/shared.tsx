import { createContext, useContext, useState, type ReactNode } from 'react';
import type { DevInsights, DevPage } from '../../analytics/devInsights';
import { EVENT_BOARDS } from '../../cloud/communityEvents';
import { notInstalled, useDevData, type DevMetricRow } from '../../cloud/devData';
import type { Hue } from './charts';
import { Icon } from './ui';

export const OpenPage = createContext<(page: DevPage) => void>(() => {});
export const useOpenPage = () => useContext(OpenPage);

export const INSIGHTS_FILE = '20261226100000_dev_insights.sql';
export function useInsights() {
  const { data, error, loading } = useDevData<DevInsights>('insights');
  const missing = !data && notInstalled(error);
  return { insights: data, missing, failed: !data && !!error && !missing, loading };
}

/** A colour stays with its mode or board on every graph. What isn't listed is drawn as "Other". */
export const MODES: Record<string, { label: string; hue: Hue }> = {
  perfect: { label: '82–0', hue: 'blue' }, career: { label: 'Career', hue: 'orange' }, franchise: { label: 'Franchise', hue: 'aqua' }, hunt: { label: 'League Hunt', hue: 'yellow' },
  yourCareer: { label: 'Your Career', hue: 'pink' }, college: { label: 'College Coach', hue: 'green' }, ranked: { label: 'Ranked', hue: 'green' }, draft: { label: 'All-Time Draft', hue: 'violet' },
  survival: { label: 'Survival', hue: 'muted' }, story: { label: 'Story', hue: 'muted' }, worldgames: { label: 'World Games', hue: 'muted' }, rebuild: { label: 'Rebuild', hue: 'muted' }, category: { label: 'Category', hue: 'muted' },
};
export const modeName = (mode: string) => Object.hasOwn(MODES, mode) ? MODES[mode].label : mode;
export const BOARDS: Record<string, { label: string; hue: Hue }> = {
  perfect: { label: '82–0', hue: 'blue' }, career: { label: EVENT_BOARDS.career, hue: 'orange' }, bracket: { label: EVENT_BOARDS.bracket, hue: 'aqua' }, hunt: { label: EVENT_BOARDS.hunt, hue: 'yellow' },
  guess: { label: EVENT_BOARDS.guess, hue: 'pink' }, hilo: { label: EVENT_BOARDS.hilo, hue: 'green' }, rebuild: { label: EVENT_BOARDS.rebuild, hue: 'violet' }, category: { label: 'Category', hue: 'red' },
};

/** Says once, at the end of a page, that more graphs are waiting for the database file. */
export function WaitingForFile({ what }: { what: string }) {
  const { missing, failed } = useInsights();
  const open = useOpenPage();
  if (failed) return <p className="cvd-note" role="alert">{what} didn’t load. Use the refresh button to try again.</p>;
  if (!missing) return null;
  return <button type="button" className="cvd-hint" onClick={() => open('storage')}><Icon name="info" /><span><b>{what}</b> show up here once one database file has been run.</span><Icon name="arrow" size={18} /></button>;
}

const number = (v: number | string | null, suffix = '') => v == null || v === '' || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 }) + suffix;
/** Every raw number of a topic, folded away, with a search box. Pairs like "Wins · total" and "Wins · average" share a line. */
export function AllNumbers({ metrics, note, open = false }: { metrics: DevMetricRow[]; note?: ReactNode; open?: boolean }) {
  const [filter, setFilter] = useState('');
  const rows = new Map<string, { value: string; average?: string; detail: string }>();
  for (const m of metrics) {
    const [name, kind] = m.label.split(' · ');
    const key = kind === 'total' || kind === 'average' ? name : m.label;
    const old = rows.get(key);
    if (kind === 'average') rows.set(key, { value: old?.value ?? '—', detail: old?.detail ?? '', average: number(m.value, m.suffix) });
    else rows.set(key, { value: number(m.value, m.suffix), detail: m.detail, average: old?.average });
  }
  const shown = [...rows].filter(([label]) => label.toLowerCase().includes(filter.trim().toLowerCase()));
  return <details className="cvd-panel cvd-fold" open={open}><summary>All numbers <small>{rows.size}</small></summary>
    <input className="cvd-search" type="search" aria-label="Filter statistics" placeholder="Search these numbers" value={filter} onChange={e => setFilter(e.target.value)} />
    {shown.length ? <dl className="cvd-numbers">{shown.map(([label, r]) => <div key={label}><dt>{label}{r.detail && <small>{r.detail}</small>}</dt><dd>{r.value}{r.average && <small>{r.average} each on average</small>}</dd></div>)}</dl> : <p role="status">No statistics match the search.</p>}
    <p className="cvd-note">{note ?? 'A dash means the game doesn’t record it. Profile totals and career records leave out owner and banned accounts, and only cover games that synced.'}</p>
  </details>;
}
