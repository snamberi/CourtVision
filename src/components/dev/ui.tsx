import { useId, useState, type ReactNode } from 'react';

/* The Dev Panel's building blocks: icons, cards, number tiles and tables. Styles are in ../DevDashboard.css. */

const PATHS = {
  home: 'M4 11 12 4l8 7M6 9.5V20h4.5v-5h3v5H18V9.5',
  insights: 'M4 20h16M6.5 16v-4M11 16V7M15.5 16v-6M20 16V4',
  players: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16 4.5a3.5 3.5 0 0 1 0 6.2M17.5 14.8c2.1.7 3.5 2.5 3.5 5.2',
  community: 'M4 5h16v11H10l-4.5 4v-4H4ZM8 9h8M8 12.5h5',
  system: 'M12 4c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3ZM4 7v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  refresh: 'M19.5 9A8 8 0 1 0 20 13.5M20 4v5h-5',
  light: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4',
  dark: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z',
  auto: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 3.5v17M12 7h5.5M12 11h8.3M12 15h7.5',
  table: 'M4 5h16v14H4ZM4 10h16M4 14.5h16M10 5v14',
  chart: 'M4 4v16h16M8 16v-4M12 16V8M16 16v-6',
  gift: 'M4 9h16v4H4ZM5.5 13v7h13v-7M12 9v11M12 9C9 9 7.5 7.8 7.5 6.3 7.5 5 8.4 4.2 9.5 4.2 11 4.2 12 6 12 9ZM12 9c3 0 4.5-1.2 4.5-2.7 0-1.3-.9-2.1-2-2.1C13 4.2 12 6 12 9Z',
  event: 'M4 6h16v14H4ZM4 10.5h16M8 3.5V8M16 3.5V8M12 13l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2L8.8 15.3 11 15Z',
  boost: 'M13 3 5.5 13.5H12L11 21l7.5-10.5H12Z',
  release: 'M12 3.5c3.5 2 5 5.3 5 9.5l2 3.5h-14l2-3.5c0-4.2 1.5-7.5 5-9.5ZM12 9.5v.1M9.5 19.5h5',
  good: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM8 12.2l2.8 2.8L16 9.5',
  info: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 11v5.5M12 7.7v.1',
  warn: 'M12 4 2.8 19.5h18.4ZM12 10v4.5M12 17v.1',
  bad: 'M8 3.5h8l4.5 4.5v8L16 20.5H8L3.5 16V8ZM12 8v5M12 16v.1',
  arrow: 'M9 5.5 15.5 12 9 18.5',
} as const;
export type IconName = keyof typeof PATHS;
export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return <svg className="cvd-icon" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
/** 1,284 stays whole; from a hundred thousand it reads 129K, 4.2M. */
export const count = (v: number | string | null | undefined) => {
  if (v == null || v === '' || !Number.isFinite(Number(v))) return '—';
  const n = Number(v);
  return Math.abs(n) >= 100_000 ? compact.format(n) : n.toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) < 100 ? 1 : 0 });
};
export const share = (v: number | null | undefined) => v == null ? '—' : `${(v * 100).toFixed(v > 0 && v < 0.1 ? 1 : 0)}%`;
export const duration = (seconds: number | null | undefined) => seconds == null ? '—' : seconds < 60 ? `${Math.round(seconds)} s` : seconds < 3600 ? `${count(seconds / 60)} min` : `${count(seconds / 3600)} h`;
const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const longDay = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const shortDay = (day: string | null | undefined) => day ? dayFormat.format(new Date(day + 'T12:00:00Z')) : '';
export const fullDay = (day: string) => longDay.format(new Date(day + 'T12:00:00Z'));
export const stamp = (at: string | number | null) => at ? new Date(at).toLocaleString('en-GB', { timeZone: 'Asia/Tbilisi', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

export function DataTable({ headers, rows, label }: { headers: ReactNode[]; rows: ReactNode[][]; label?: string }) {
  return <div className="cvd-tablewrap" role="region" aria-label={label} tabIndex={label ? 0 : undefined}><table>
    <thead><tr>{headers.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
    <tbody>{rows.length ? rows.map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j}>{v}</td>)}</tr>) : <tr><td colSpan={headers.length}>Nothing recorded yet.</td></tr>}</tbody>
  </table></div>;
}

export interface TableView { headers: string[]; rows: ReactNode[][] }
/** A card around a graph. Its button swaps the graph for the same numbers as a table. */
export function ChartCard({ title, value, note, table, wide, children }: { title: string; value?: ReactNode; note?: ReactNode; table?: TableView; wide?: boolean; children: ReactNode }) {
  const [asTable, setAsTable] = useState(false);
  const id = useId();
  return <section className="cvd-panel cvd-card" data-wide={wide || undefined} aria-labelledby={id}>
    <header className="cvd-card-head">
      <div><h3 id={id}>{title}</h3>{value != null && <p className="cvd-card-value">{value}</p>}{note && <p className="cvd-note">{note}</p>}</div>
      {table && <button type="button" className="cvd-icon-btn" aria-pressed={asTable} aria-label={`Show ${title} as a table`} onClick={() => setAsTable(v => !v)}><Icon name={asTable ? 'chart' : 'table'} size={20} /></button>}
    </header>
    {asTable && table ? <DataTable headers={table.headers} rows={table.rows} label={title} /> : children}
  </section>;
}

export function Stat({ label, value, detail, spark, accent, onOpen }: { label: string; value: ReactNode; detail?: ReactNode; spark?: ReactNode; accent?: 'blue' | 'aqua' | 'violet' | 'orange'; onOpen?: () => void }) {
  const body = <><span>{label}</span><strong>{value}</strong>{detail && <small>{detail}</small>}{spark}</>;
  return onOpen ? <button type="button" className="cvd-tile cvd-tile-open" data-accent={accent} onClick={onOpen}>{body}</button> : <div className="cvd-tile" data-accent={accent}>{body}</div>;
}

export function Range({ value, onChange, options = [7, 30, 90], label = 'Date range' }: { value: number; onChange: (days: number) => void; options?: number[]; label?: string }) {
  return <div className="cvd-range" role="group" aria-label={label}>{options.map(n => <button type="button" key={n} aria-pressed={value === n} onClick={() => onChange(n)}>{n} days</button>)}</div>;
}

export function Block({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const id = useId();
  return <section className="cvd-block" aria-labelledby={id}><div className="cvd-sectionhead"><h2 id={id}>{title}</h2>{action}</div>{children}</section>;
}

/** Stands in for a card whose numbers are on their way, or didn't come. */
export function Waiting({ title, error, onRetry }: { title: string; error?: boolean; onRetry?: () => void }) {
  return <section className="cvd-panel cvd-card cvd-waiting"><h3>{title}</h3>
    {error ? <p role="alert">These numbers didn’t load.{onRetry && <> <button type="button" onClick={onRetry}>Try again</button></>}</p> : <p role="status">Loading…</p>}
  </section>;
}
