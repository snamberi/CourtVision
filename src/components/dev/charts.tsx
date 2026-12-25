import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { ChartCard, count, type TableView } from './ui';

/*
 * The Dev Panel's graphs, drawn as plain SVG and boxes so the page needs no chart library. Colours are the --cvd-s-* steps in
 * DevDashboard.css (checked for colour-blind readers in the light and dark looks). One axis each, and every graph has its
 * numbers as a table behind the card's button.
 */
export type Hue = 'blue' | 'orange' | 'aqua' | 'yellow' | 'pink' | 'green' | 'violet' | 'red' | 'muted';
export const HUES: Hue[] = ['blue', 'orange', 'aqua', 'yellow', 'pink', 'green', 'violet', 'red'];
export const ink = (hue: Hue) => `var(--cvd-s-${hue})`;
type Format = (value: number | null | undefined) => string;

/** Round tick values from 0 up to at least `max`. */
export function ticksFor(max: number, whole = true, steps = 3): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / steps, size = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 2.5, 5, 10].map(m => m * size).find(s => s >= raw * 0.999)!;
  if (whole) step = Math.max(1, step % 1 ? Math.ceil(step) : step);
  const out = [0];
  while (out.at(-1)! < max * 0.999) out.push(+(out.at(-1)! + step).toFixed(6));
  return out;
}

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(340);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => { if (el.clientWidth) setWidth(Math.max(200, Math.round(el.clientWidth))); };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}

/** A column with a rounded top and a square foot. */
const column = (x: number, y: number, w: number, h: number, round: boolean) => {
  const r = round ? Math.min(4, w / 2, h) : 0;
  return `M${x} ${y + h}V${y + r}${r ? `q0 ${-r} ${r} ${-r}` : ''}h${w - 2 * r}${r ? `q${r} 0 ${r} ${r}` : ''}V${y + h}Z`;
};
const path = (points: ([number, number] | null)[]) => points.map((p, i) => p ? `${i && points[i - 1] ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}` : '').join('');

export interface Series { label: string; hue: Hue; values: (number | null | undefined)[]; kind?: 'column' | 'line' | 'area' | 'dashed'; hidden?: boolean }

export function Legend({ series }: { series: Pick<Series, 'label' | 'hue' | 'kind'>[] }) {
  return <ul className="cvd-legend">{series.map(s => <li key={s.label}><i data-kind={s.kind ?? 'column'} style={{ '--dot': ink(s.hue) } as CSSProperties} />{s.label}</li>)}</ul>;
}

/** Columns (stacked when there are several) and lines over the same labels, on one axis. */
export function Plot({ name, labels, full, series, format = count, height = 176, whole = true, limit }: {
  name: string; labels: string[]; full?: string[]; series: Series[]; format?: Format; height?: number; whole?: boolean; limit?: { value: number; label: string };
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<number | null>(null);
  const n = labels.length;
  const columns = series.filter(s => (s.kind ?? 'column') === 'column'), lines = series.filter(s => s.kind && s.kind !== 'column');
  const stacks = labels.map((_, i) => columns.reduce((sum, s) => sum + (s.values[i] ?? 0), 0));
  const known = series.some(s => s.values.some(v => v != null));
  const top = Math.max(0, ...stacks, ...lines.flatMap(s => s.values.map(v => v ?? 0)), limit?.value ?? 0);
  const ticks = ticksFor(top, whole);
  const max = ticks.at(-1)!;
  const left = 10 + Math.max(...ticks.map(t => format(t).length)) * 6.6, right = 8, head = 10, foot = 22;
  const plotW = Math.max(60, width - left - right), plotH = height - head - foot, base = head + plotH;
  const band = plotW / Math.max(1, n);
  const x = (i: number) => left + (i + 0.5) * band, y = (v: number) => base - v / max * plotH;
  const bar = Math.max(1.5, Math.min(24, band > 6 ? band - Math.max(2, band * 0.28) : band * 0.72));
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / (labels.some(l => l.length > 4) ? 58 : 34)))));
  const index = picked == null || !n ? null : Math.max(0, Math.min(n - 1, picked));
  const at = (e: PointerEvent<SVGSVGElement>) => { const box = e.currentTarget.getBoundingClientRect(); setPicked(Math.floor(((e.clientX - box.left) * width / Math.max(1, box.width) - left) / band)); };
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { setPicked(null); return; }
    const to = { ArrowLeft: (index ?? n) - 1, ArrowRight: (index ?? -1) + 1, Home: 0, End: n - 1 }[e.key];
    if (to != null) { e.preventDefault(); setPicked(Math.max(0, Math.min(n - 1, to))); }
  };
  if (!known) return <p className="cvd-empty">Nothing recorded for these days yet.</p>;
  return <div className="cvd-plot" ref={ref}>
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} role="img" aria-label={`${name}. Tap, hover or use the arrow keys to read a value.`} tabIndex={0}
      onPointerMove={at} onPointerDown={at} onPointerLeave={e => { if (e.pointerType === 'mouse') setPicked(null); }} onBlur={() => setPicked(null)} onKeyDown={keys}>
      {ticks.map(t => <g key={t}><line x1={left} x2={width - right} y1={y(t)} y2={y(t)} stroke={t ? 'var(--cvd-grid)' : 'var(--cvd-axis)'} strokeWidth="1" />
        <text x={left - 7} y={y(t) + 3.5} textAnchor="end">{format(t)}</text></g>)}
      {index != null && <rect x={left + index * band} y={head} width={band} height={plotH} fill="var(--cvd-hover)" rx="3" />}
      {labels.map((label, i) => (n - 1 - i) % every === 0 && <text key={i} x={Math.min(width - right - label.length * 2.6, Math.max(left + label.length * 2.6, x(i)))} y={height - 6} textAnchor="middle">{label}</text>)}
      {columns.map((s, c) => <g key={s.label} fill={ink(s.hue)}>{s.values.map((v, i) => {
        if (!v) return null;
        const below = columns.slice(0, c).reduce((sum, o) => sum + (o.values[i] ?? 0), 0);
        const last = !columns.slice(c + 1).some(o => o.values[i]);
        const h = Math.max(1, v / max * plotH - (below ? 2 : 0));
        return <path key={i} d={column(x(i) - bar / 2, y(below + v), bar, h, last)} />;
      })}</g>)}
      {limit && <g><line x1={left} x2={width - right} y1={y(limit.value)} y2={y(limit.value)} stroke="var(--cvd-muted)" strokeWidth="1.5" strokeDasharray="6 4" /><text x={left + 4} y={y(limit.value) - 5}>{limit.label}</text></g>}
      {lines.map(s => { const points = s.values.map((v, i): [number, number] | null => v == null ? null : [x(i), y(v)]); const known = points.filter((p): p is [number, number] => !!p);
        return <g key={s.label}>
          {s.kind === 'area' && known.length > 1 && <path d={`${path(points)}L${known.at(-1)![0]} ${base}L${known[0][0]} ${base}Z`} fill={ink(s.hue)} opacity=".12" />}
          <path d={path(points)} fill="none" stroke={ink(s.hue)} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={s.kind === 'dashed' ? '2 5' : undefined} />
          {known.length === 1 && <circle cx={known[0][0]} cy={known[0][1]} r="4" fill={ink(s.hue)} />}
          {index != null && points[index] && <circle cx={points[index]![0]} cy={points[index]![1]} r="5" fill={ink(s.hue)} stroke="var(--cvd-solid)" strokeWidth="2" />}
        </g>; })}
    </svg>
    {index != null && <div className="cvd-tip" role="status" style={{ left: `${Math.max(0, Math.min(100, x(index) / width * 100))}%`, transform: `translateX(${x(index) < width * 0.3 ? '0' : x(index) > width * 0.7 ? '-100%' : '-50%'})` }}>
      <span>{full?.[index] ?? labels[index]}</span>
      {series.filter(s => !s.hidden && !(s.kind === 'dashed' && s.values[index] == null)).map(s => <span key={s.label}><i style={{ background: ink(s.hue) }} /><b>{s.values[index] == null ? 'Not tracked' : format(s.values[index])}</b> {s.label}</span>)}
      {columns.length > 1 && <span><i /><b>{format(stacks[index])}</b> in all</span>}
    </div>}
  </div>;
}

/** A graph over days or weeks, with its legend and table made from the same series. */
export function TimeCard({ title, value, note, labels, full, series, format = count, height, whole, wide, limit, first = 'Day' }: {
  title: string; value?: ReactNode; note?: ReactNode; labels: string[]; full?: string[]; series: Series[]; format?: Format; height?: number; whole?: boolean; wide?: boolean; limit?: { value: number; label: string }; first?: string;
}) {
  const table: TableView = {
    headers: [first, ...series.map(s => s.label)],
    rows: labels.map((l, i) => [full?.[i] ?? l, ...series.map(s => s.values[i] == null ? '—' : format(s.values[i]))]).reverse(),
  };
  return <ChartCard title={title} value={value} note={note} table={table} wide={wide}>
    <Plot name={title} labels={labels} full={full} series={series} format={format} height={height} whole={whole} limit={limit} />
    {series.length > 1 && <Legend series={series} />}
  </ChartCard>;
}

/** A small trend with no axis, for the number tiles. */
export function Spark({ values, hue }: { values: (number | null | undefined)[]; hue: Hue }) {
  const known = values.filter((v): v is number => v != null);
  if (known.length < 2) return null;
  const max = Math.max(1e-9, ...known), step = 100 / Math.max(1, values.length - 1);
  const points = values.map((v, i): [number, number] | null => v == null ? null : [i * step, 26 - v / max * 22]);
  const first = points.find(Boolean)!, last = points.findLast(Boolean)!;
  return <svg className="cvd-spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
    <path d={`${path(points)}L${last[0]} 28L${first[0]} 28Z`} fill={ink(hue)} opacity=".14" />
    <path d={path(points)} fill="none" stroke={ink(hue)} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
  </svg>;
}

export interface Bar { label: string; value: number | null; note?: ReactNode; hue?: Hue; text?: string }
/** Sideways bars, one a row, with the value at the end. */
export function Bars({ rows, hue = 'blue', format = count, max }: { rows: Bar[]; hue?: Hue; format?: Format; max?: number }) {
  const top = max ?? Math.max(0, ...rows.map(r => r.value ?? 0));
  return <ul className="cvd-bars">{rows.map(r => <li key={r.label}>
    <span>{r.label}{r.note != null && <small>{r.note}</small>}</span><b>{r.text ?? format(r.value)}</b>
    <div aria-hidden="true"><i style={{ width: `${top > 0 ? Math.max(r.value ? 1 : 0, Math.min(100, (r.value ?? 0) / top * 100)) : 0}%`, background: ink(r.hue ?? hue) }} /></div>
  </li>)}</ul>;
}
export function BarCard({ title, value, note, rows, hue, format = count, max, wide, first = 'Name', second = 'Count' }: { title: string; value?: ReactNode; note?: ReactNode; rows: Bar[]; hue?: Hue; format?: Format; max?: number; wide?: boolean; first?: string; second?: string }) {
  return <ChartCard title={title} value={value} note={note} wide={wide} table={{ headers: [first, second], rows: rows.map(r => [r.label, r.text ?? format(r.value)]) }}>
    {rows.some(r => r.value) ? <Bars rows={rows} hue={hue} format={format} max={max} /> : <p className="cvd-empty">Nothing recorded yet.</p>}
  </ChartCard>;
}

export interface Part { label: string; value: number; hue: Hue; note?: string }
/** One whole split into parts, with each part named underneath. */
export function Split({ parts, format = count }: { parts: Part[]; format?: Format }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  if (!total) return <p className="cvd-empty">Nothing recorded yet.</p>;
  const pct = (v: number) => `${Math.round(v / total * 100)}%`;
  return <>
    <div className="cvd-split-bar" role="img" aria-label={parts.map(p => `${p.label} ${pct(p.value)}`).join(', ')}>
      {parts.filter(p => p.value > 0).map(p => <i key={p.label} title={`${p.label}: ${format(p.value)} (${pct(p.value)})`} style={{ flexGrow: p.value, background: ink(p.hue) }} />)}
    </div>
    <ul className="cvd-parts">{parts.map(p => <li key={p.label}><i style={{ background: ink(p.hue) }} /><span>{p.label}{p.note && <small>{p.note}</small>}</span><b>{format(p.value)}</b><small>{pct(p.value)}</small></li>)}</ul>
  </>;
}

/** Seven days by 24 hours. Deeper colour means more players. */
export function WeekHeat({ hours, days, unit }: { hours: number[]; days: string[]; unit: [one: string, many: string] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const top = Math.max(1, ...hours);
  const says = (slot: number) => `${days[Math.floor(slot / 24)]} ${String(slot % 24).padStart(2, '0')}:00 · ${hours[slot]} ${hours[slot] === 1 ? unit[0] : unit[1]}`;
  const find = (e: PointerEvent<HTMLDivElement>) => { const slot = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.dataset?.slot; if (slot != null) setPicked(Number(slot)); };
  return <div className="cvd-heat">
    <p className="cvd-heat-read" role="status">{picked == null ? 'Tap an hour to read it.' : says(picked)}</p>
    <div className="cvd-heat-grid" role="img" tabIndex={0} aria-label="Players by weekday and hour. Use the arrow keys to read an hour." onPointerDown={find} onPointerMove={find}
      onKeyDown={e => { const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -24, ArrowDown: 24 }[e.key]; if (by) { e.preventDefault(); setPicked(p => p == null ? 0 : Math.max(0, Math.min(167, p + by))); } }}>
      {days.map((day, d) => <div key={day} className="cvd-heat-row"><span>{day}</span>{hours.slice(d * 24, d * 24 + 24).map((n, h) =>
        <i key={h} data-slot={d * 24 + h} data-on={picked === d * 24 + h || undefined}><b style={{ opacity: n ? 0.16 + 0.84 * n / top : 0 }} /></i>)}</div>)}
      <div className="cvd-heat-row cvd-heat-hours"><span />{Array.from({ length: 24 }, (_, h) => <em key={h}>{h % 6 === 0 ? String(h).padStart(2, '0') : ''}</em>)}</div>
    </div>
  </div>;
}

/** Dots for two measures, read by the nearest dot. */
export function Scatter({ name, points, xLabel, yLabel, hue = 'violet', height = 220 }: { name: string; points: { x: number; y: number; label: string }[]; xLabel: string; yLabel: string; hue?: Hue; height?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<number | null>(null);
  const id = useId();
  if (!points.length) return <p className="cvd-empty">Nothing recorded yet.</p>;
  const xt = ticksFor(Math.max(...points.map(p => p.x)), true, 4), yt = ticksFor(Math.max(...points.map(p => p.y)));
  const left = 10 + Math.max(...yt.map(t => count(t).length)) * 6.6, right = 12, head = 10, foot = 36;
  const plotW = width - left - right, plotH = height - head - foot;
  const x = (v: number) => left + v / xt.at(-1)! * plotW, y = (v: number) => head + plotH - v / yt.at(-1)! * plotH;
  const nearest = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), px = (e.clientX - box.left) * width / Math.max(1, box.width), py = e.clientY - box.top;
    const gaps = points.map(p => Math.hypot(x(p.x) - px, y(p.y) - py)), low = Math.min(...gaps);
    setPicked(low < 36 ? gaps.indexOf(low) : null);
  };
  const hit = picked == null ? null : points[picked];
  return <div className="cvd-plot" ref={ref}>
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} role="img" aria-labelledby={id} tabIndex={0} onPointerMove={nearest} onPointerDown={nearest} onPointerLeave={e => { if (e.pointerType === 'mouse') setPicked(null); }} onBlur={() => setPicked(null)}
      onKeyDown={e => { const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (by) { e.preventDefault(); setPicked(p => ((p ?? -1) + by + points.length) % points.length); } }}>
      <title id={id}>{name}</title>
      {yt.map(t => <g key={t}><line x1={left} x2={width - right} y1={y(t)} y2={y(t)} stroke={t ? 'var(--cvd-grid)' : 'var(--cvd-axis)'} /><text x={left - 7} y={y(t) + 3.5} textAnchor="end">{count(t)}</text></g>)}
      {xt.map(t => <text key={t} x={x(t)} y={height - 20} textAnchor="middle">{count(t)}</text>)}
      <text x={left + plotW / 2} y={height - 5} textAnchor="middle">{xLabel}</text>
      {points.map((p, i) => <circle key={i} cx={x(p.x)} cy={y(p.y)} r={i === picked ? 6 : 4.5} fill={ink(hue)} fillOpacity={i === picked ? 1 : 0.62} stroke="var(--cvd-solid)" strokeWidth="1.5" />)}
    </svg>
    {hit && <div className="cvd-tip" role="status" style={{ left: `${x(hit.x) / width * 100}%`, transform: `translateX(${x(hit.x) < width * 0.3 ? '0' : x(hit.x) > width * 0.7 ? '-100%' : '-50%'})` }}><span>{hit.label}</span><span><b>{count(hit.y)}</b> {yLabel}</span><span><b>{count(hit.x)}</b> {xLabel.toLowerCase()}</span></div>}
  </div>;
}

/** Progress toward a limit. The fill changes colour, and the words say so too. */
export function Meter({ label, value, limit, format = count, warnAt = 0.6, badAt = 0.85 }: { label: string; value: number; limit: number; format?: Format; warnAt?: number; badAt?: number }) {
  const part = Math.max(0, Math.min(1, value / limit)), state = part >= badAt ? 'bad' : part >= warnAt ? 'warn' : 'good';
  return <div className="cvd-meter" data-state={state} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part * 100)}>
    <div><i style={{ width: `${Math.max(1, part * 100)}%` }} /></div>
    <p><b>{format(value)}</b> of {format(limit)} · {state === 'bad' ? 'nearly full' : state === 'warn' ? 'filling up' : 'plenty of room'}</p>
  </div>;
}
