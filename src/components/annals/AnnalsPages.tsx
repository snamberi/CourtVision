import { useMemo, useState } from 'react';
import type { League } from '../../simulation/league';
import type { GMLeagueExtras } from '../../simulation/gm';
import { numberLineage } from '../../simulation/jerseys';
import { allDecadeTeams, type DecadeStar } from '../../simulation/decades';
import { scorigami } from '../../simulation/scorigami';
import { formatSeason } from '../../simulation/calendar';
import { resolveTeamIdentity } from '../../simulation/teamIdentity';
import { PixelJersey } from '../jerseys/JerseyShelf';
import { PlayerAvatar } from '../PlayerAvatar';
import { Tip } from '../page/Tip';
import './annals.css';

type Props = { league: League; extras: GMLeagueExtras; onSelectPlayer: (id: string) => void };
const span = (seasons: string[]) => { const s = [...seasons].sort(); return s.length < 2 ? formatSeason(s[0]) : `${formatSeason(s[0])} to ${formatSeason(s.at(-1)!)}`; };

/** Everyone who ever wore a number, for any team: pick one from the wall. */
export function JerseyNumbersPage({ league, extras, controlledTeamId, onSelectPlayer }: Props & { controlledTeamId: string | null }) {
  const [number, setNumber] = useState(23), [only, setOnly] = useState(''), [all, setAll] = useState(false);
  const rows = useMemo(() => numberLineage(league, extras.freeAgents, number).filter(r => !only || r.jerseys.some(j => j.teamId === only)), [league, extras.freeAgents, number, only]);
  const team = (id: string) => league.teams.find(t => t.teamId === id), pick = (n: number) => { setNumber(n); setAll(false); };
  return <div className="annals-page">
    <div className="number-wall" role="group" aria-label="Pick a number">{Array.from({ length: 100 }, (_, n) => <button key={n} type="button" aria-pressed={n === number} onClick={() => pick(n)}>{n}</button>)}</div>
    <div className="number-head"><h3>Number {number}</h3><label>Team <select value={only} onChange={e => setOnly(e.target.value)}><option value="">Every team</option>{league.teams.map(t => <option key={t.teamId} value={t.teamId}>{t.name}{t.teamId === controlledTeamId ? ' (yours)' : ''}</option>)}</select></label></div>
    {rows.length === 0 ? <p className="empty-state">Nobody the league knows wore number {number}{only ? ' here' : ''}.</p> : <ol className="number-line">{rows.slice(0, all ? undefined : 24).map((r, i) => <li key={r.player.playerId} className={i === 0 ? 'greatest' : ''}>
      <button type="button" onClick={() => onSelectPlayer(r.player.playerId)}><span className="number-shirts">{r.jerseys.slice(0, 3).map(j => <PixelJersey key={`${j.teamId}${j.label ?? ''}`} team={team(j.teamId)} teamId={j.teamId} number={number} retired={r.hangs.includes(j.teamId)} size={i === 0 ? 72 : 46} />)}</span>
        <span><b>{r.player.playerId}</b><small>{span(r.jerseys.flatMap(j => j.seasons))}{r.status === 'active' ? ' · playing\u00a0now' : ''}</small><small>{r.points.toLocaleString('en-US')} points in {r.games.toLocaleString('en-US')} games{r.hangs.length ? ` · retired by ${r.hangs.map(h => team(h)?.name ?? h).join(' and ')}` : ''}</small></span></button></li>)}</ol>}
    {rows.length > 24 && !all && <button type="button" onClick={() => setAll(true)}>Show all {rows.length}</button>}
    {!!league.historical && <Tip>Real players are listed only for numbers on record, which is mostly the best-known ones. Everyone in your own seasons is here.</Tip>}
  </div>;
}

const SPOT = { G: 'Guard', F: 'Forward', C: 'Center' } as const;
const line = (s: DecadeStar) => `${s.ppg.toFixed(1)}\u00a0PTS · ${s.rpg.toFixed(1)}\u00a0REB · ${s.apg.toFixed(1)}\u00a0AST`;
/** The best players of every ten years. */
export function DecadesPage({ league, extras, onSelectPlayer }: Props) {
  const decades = useMemo(() => allDecadeTeams(league, extras.freeAgents), [league, extras.freeAgents]), [at, setAt] = useState(0), d = decades[Math.min(at, decades.length - 1)];
  if (!d) return <p className="empty-state">All-Decade teams show up after three seasons.</p>;
  const teamOf = (s: DecadeStar) => s.teams.at(-1), colors = (id?: string) => { const t = league.teams.find(x => x.teamId === id); return t ? resolveTeamIdentity(t) : undefined; };
  const best = d.best!, kit = colors(teamOf(best));
  return <div className="annals-page">
    {decades.length > 1 && <div className="decade-tabs" role="group" aria-label="Decades">{decades.map((x, i) => <button key={x.start} type="button" aria-pressed={x === d} onClick={() => setAt(i)}>{x.start}s</button>)}</div>}
    <button type="button" className="decade-best" onClick={() => onSelectPlayer(best.player.playerId)}><PlayerAvatar playerId={best.player.playerId} teamId={teamOf(best)} primaryColor={kit?.primary} secondaryColor={kit?.secondary} size={104} pose="raise" />
      <span><small>{d.done ? `Player of the ${d.start}s` : `Leading the ${d.start}s after ${d.played} seasons`}</small><b>{best.player.playerId}</b><span>{line(best)}</span>{best.honors.length > 0 && <span>{best.honors.join(' · ')}</span>}</span></button>
    {d.teams.map((team, i) => <section key={i} aria-label={['First team', 'Second team', 'Third team'][i]}><h3>{['First team', 'Second team', 'Third team'][i]}</h3>
      <ol className="decade-five">{team.map(s => { const k = colors(teamOf(s)); return <li key={s.player.playerId}><button type="button" onClick={() => onSelectPlayer(s.player.playerId)}><PlayerAvatar playerId={s.player.playerId} teamId={teamOf(s)} primaryColor={k?.primary} secondaryColor={k?.secondary} size={62} />
        <span className="decade-who"><small>{SPOT[s.spot]}</small><b>{s.player.playerId}</b><span>{line(s)}</span><small>{s.honors[0] ?? `${s.seasons} seasons`}</small></span></button></li>; })}</ol></section>)}
  </div>;
}

/** Every final score the league has seen, one small square each: winners across, losers down. */
export function ScorigamiPage({ league }: { league: League }) {
  const s = useMemo(() => scorigami(league), [league]), [open, setOpen] = useState<string | null>(null);
  if (!s.scores.length) return <p className="empty-state">Play some games first. Every new final score fills a square.</p>;
  const winners = s.scores.map(x => x.win), losers = s.scores.map(x => x.lose), x0 = Math.min(...winners), y0 = Math.min(...losers), w = Math.max(...winners) - x0 + 1, h = Math.max(...losers) - y0 + 1;
  const most = [...s.scores].sort((a, b) => b.times - a.times || b.win - a.win)[0], name = (id: string) => league.teams.find(t => t.teamId === id)?.name ?? id, pad = 9;
  const ticks = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i).filter(v => v % 10 === 0);
  const now = open ? s.scores.find(x => `${x.win}-${x.lose}` === open) : null;
  return <div className="annals-page">
    <div className="score-facts"><div><small>Different final scores</small><b>{s.scores.length.toLocaleString('en-US')}</b></div><div><small>Games since {formatSeason(s.from)}</small><b>{s.games.toLocaleString('en-US')}</b></div><div><small>Seen most</small><b>{most.win}-{most.lose}</b><small>{most.times} times</small></div><div><small>New this season</small><b>{s.fresh.length.toLocaleString('en-US')}</b></div></div>
    <div className="score-map"><svg viewBox={`${-pad} ${-pad} ${w + pad} ${h + pad}`} role="img" aria-label={`${s.scores.length} different final scores, the winner's points across and the loser's down`} shapeRendering="crispEdges">
      <rect x={0} y={0} width={w} height={h} className="score-floor" />
      {ticks(x0, w).map(v => <g key={v}><rect x={v - x0} y={0} width={0.15} height={h} className="score-grid" /><text x={v - x0 + 0.5} y={-2}>{v}</text></g>)}
      {ticks(y0, h).map(v => <g key={v}><rect x={0} y={v - y0} width={w} height={0.15} className="score-grid" /><text x={-2} y={v - y0 + 1.6} className="end">{v}</text></g>)}
      {s.scores.map(c => <rect key={`${c.win}-${c.lose}`} x={c.win - x0} y={c.lose - y0} width={0.92} height={0.92} className={`score-dot ${c.fresh && league.scorigami?.s ? 'fresh' : c.times >= 6 ? 'often' : c.times >= 3 ? 'some' : 'once'}`} onClick={() => setOpen(`${c.win}-${c.lose}`)}><title>{`${c.win}-${c.lose}: ${c.times} time${c.times === 1 ? '' : 's'}`}</title></rect>)}
    </svg></div>
    <p className="score-key">{now ? <b>{now.win}-{now.lose}: seen {now.times === 35 ? '35 times or more' : now.times === 1 ? 'once' : `${now.times} times`}</b> : 'Winner across, loser down. Tap a square for its score.'}{league.scorigami?.s && <span><i className="fresh" /> New this season</span>}</p>
    {league.scorigami?.s && s.fresh.length > 0 && <section aria-label="Newest scores"><h3>Never seen before this season</h3><ul className="score-new">{s.fresh.slice(-8).reverse().map(f => { const homeWon = f.result.homeScore > f.result.awayScore; return <li key={`${f.win}-${f.lose}`}><b>{f.win}-{f.lose}</b><span>{name(homeWon ? f.result.homeTeamId : f.result.awayTeamId)} over {name(homeWon ? f.result.awayTeamId : f.result.homeTeamId)}</span></li>; })}</ul></section>}
  </div>;
}
