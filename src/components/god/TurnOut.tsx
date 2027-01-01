import { useEffect, useMemo, useState } from 'react';
import { displayOverall, displayPotential } from '../../simulation/engine/overall';
import type { LeagueRulesSettings } from '../../simulation/leagueRules';
import { outlookOf, type Outlook } from '../../simulation/outlook';
import { LEVEL, TURNS, roadOf, turnOf, withTurn, type Path, type Turn } from '../../simulation/playerMaker';
import type { PlayerSeason } from '../../simulation/types';
import { Level } from './Level';
import '../godTools.css';
import './god.css';

/*
 * How a player turns out: a few ways to choose from, every detail for those who want it, and what is likely to become of
 * him, his summers played forty times over.
 */

/** `turn` null: nothing chosen yet, so whatever he has stays. */
export interface TurnChoice { turn: Turn | 'luck' | null; path?: Partial<Path> }
export const WAYS: Record<Turn | 'luck', [name: string, what: string]> = {
  luck: ['Left to luck', 'He grows like everybody else. Minutes, hard work and luck decide.'],
  expected: ['As expected', 'He gets to about his potential. A year on the bench or an injury slows him.'],
  sure: ['Sure thing', 'He becomes exactly what people expect, whatever happens, and stays there for years.'],
  steal: ['Steal', 'He gets much better than anyone expects.'],
  late: ['Late bloomer', 'He shows little for years. Then he takes off.'],
  early: ['Early star', 'He is great almost at once, and for a long time.'],
  flash: ['Burns out', 'He is great early, and it’s over fast.'],
  bust: ['Bust', 'He never gets near what people expect.'],
};
const ORDER = ['luck', ...TURNS] as const;
/** The player with this choice written into him. Another `seed` is another roll of how far off his peak is. */
export const turned = (p: PlayerSeason, { turn, path }: TurnChoice, seed: number): PlayerSeason =>
  turn === null ? p : withTurn(p, turn === 'luck' ? undefined : turn, path && Object.keys(path).length ? path : undefined, seed);

export const range = ([low, high]: [number, number]) => low === high ? String(low) : `${low} to ${high}`;
/** What is likely to become of him, worked out once the sliders rest. */
export function useOutlook(player: PlayerSeason, choice: TurnChoice, rules?: LeagueRulesSettings): Outlook | null {
  const key = JSON.stringify([choice, player.age, player.development, displayOverall(player), player.highRatings]), [seen, setSeen] = useState<{ key: string; out: Outlook } | null>(null);
  useEffect(() => {
    if (seen?.key === key) return;
    const wait = setTimeout(() => setSeen({ key, out: outlookOf(run => turned(player, choice, run + 1), rules) }), 220);
    return () => clearTimeout(wait);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return seen?.out ?? null;
}

function Chart({ out }: { out: Outlook }) {
  const W = 320, H = 96, top = Math.min(LEVEL.max, Math.max(...out.ages.map(a => a.high)) + 6), low = Math.max(0, Math.min(...out.ages.map(a => a.low)) - 4), n = out.ages.length - 1;
  const x = (i: number) => 8 + i / n * (W - 16), y = (v: number) => 14 + (1 - (v - low) / Math.max(1, top - low)) * (H - 32), line = (f: (a: Outlook['ages'][number]) => number) => out.ages.map((a, i) => `${x(i).toFixed(1)},${y(f(a)).toFixed(1)}`);
  const best = out.ages.reduce((b, a, i) => a.mid > out.ages[b].mid ? i : b, 0), marks = out.ages.map((a, i) => [a.age, i] as const).filter(([age, i]) => i === 0 || i === n || age % 4 === 0 && i > 1 && i < n - 1);
  return <svg className="god-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`From ${out.ages[0].mid} at ${out.ages[0].age} to ${out.ages[best].mid} at ${out.ages[best].age}, and ${out.ages[n].mid} at ${out.ages[n].age}`}>
    <polygon points={[...line(a => a.high), ...line(a => a.low).reverse()].join(' ')} />
    <polyline points={line(a => a.mid).join(' ')} />
    <circle cx={x(best)} cy={y(out.ages[best].mid)} r="3.5" /><text x={Math.max(14, Math.min(W - 14, x(best)))} y={y(out.ages[best].mid) - 7}>{out.ages[best].mid}</text>
    {[0, n].filter(i => Math.abs(i - best) > 2).map(i => <text key={`v${i}`} x={i ? W - 14 : 14} y={y(out.ages[i].mid) - 7}>{out.ages[i].mid}</text>)}
    {marks.map(([age, i]) => <text key={age} x={Math.max(12, Math.min(W - 12, x(i)))} y={H - 3} className="god-chart-age">{age}</text>)}
  </svg>;
}

export function TurnOut({ player, choice, out, onChange }: { /** As he is without the choice. */ player: PlayerSeason; choice: TurnChoice; out: Outlook | null; onChange: (next: TurnChoice) => void }) {
  const had = useMemo(() => turnOf(player), [player]), on = choice.turn ?? (had ? null : 'luck'), overall = displayOverall(player), potential = displayPotential(player), set = choice.turn === null && had;
  const dev = player.development, road: Path = set ? had : on === 'luck' || on === null
    ? { ...roadOf(undefined, overall, potential, player.age), prime: dev.peakAge, lasts: dev.primeLengthYears ?? 4, ethic: dev.workEthic, injury: dev.injuryRisk, ...choice.path } : { ...roadOf(on, overall, potential, player.age), ...choice.path };
  // Changing a detail of what he had keeps the rest of it.
  const put = (patch: Partial<Path>) => onChange(set ? { turn: 'expected', path: { ...had, ...patch } } : { turn: on ?? 'luck', path: { ...choice.path, ...patch } }), free = on === 'luck';
  return <div className="god-turn">
    <div className="god-ways" role="radiogroup" aria-label="How he turns out">{ORDER.map(w => <button key={w} type="button" role="radio" aria-checked={on === w} onClick={() => onChange({ turn: w })}>{WAYS[w][0]}</button>)}</div>
    <p className="god-what">{on ? WAYS[on][1] : `You decided this before: he peaks at ${had!.peak}.`}{free && potential > LEVEL.normalTop ? ` Left to luck nobody gets past ${LEVEL.normalTop}, so choose another way to take him there.` : ''}</p>
    {out && <figure className="god-out"><Chart out={out} /><figcaption>Likely best: <b>{range(out.peak)}</b>, around age {out.at}. His overall by age, if he stays fit and plays.</figcaption></figure>}
    <details className="god-more"><summary>Every detail{choice.path && Object.keys(choice.path).length ? <small>Changed by you</small> : null}</summary>
      <div className="god-levels">
        {!free && <Level label="The best he gets" value={Math.max(overall, road.peak)} min={overall} onChange={peak => put({ peak })} />}
        <Level label="Prime starts at" value={road.prime} min={20} max={38} onChange={prime => put({ prime })} />
        <Level label="Prime lasts, in years" value={road.lasts} min={free ? 2 : 1} max={free ? 6 : 12} onChange={lasts => put({ lasts })} />
        {!free && <Level label="Loses a year after that" value={road.fall} min={0} max={10} onChange={fall => put({ fall })} />}
        <Level label="Work ethic" value={road.ethic} min={0} max={100} onChange={ethic => put({ ethic })} />
        <Level label="Injury risk" value={road.injury} min={0} max={100} onChange={injury => put({ injury })} />
      </div>
      {!free && <div className="god-row"><label>He grows <select value={road.shape} onChange={e => put({ shape: e.target.value as Path['shape'] })}><option value="even">A little every year</option><option value="late">Mostly late</option><option value="early">Mostly early</option></select></label>
        <label>Certainty <select value={road.give <= 0 ? 0 : road.give <= 4 ? 3 : 8} onChange={e => put({ give: Number(e.target.value) })}><option value={0}>Exactly that</option><option value={3}>Give or take 3</option><option value={8}>Give or take 8</option></select></label></div>}
      {!set && choice.path && Object.keys(choice.path).length > 0 && <button type="button" onClick={() => onChange({ turn: on ?? 'luck' })}>Undo these changes</button>}
    </details>
  </div>;
}

/** The same choice for a player who is in the league already, on his own page. It counts at once. */
export function TurnOutNow({ player, rules, onChange }: { player: PlayerSeason; rules?: LeagueRulesSettings; onChange: (next: PlayerSeason) => void }) {
  const [choice, setChoice] = useState<TurnChoice>({ turn: null }), [seed] = useState(() => 1 + Math.floor(Math.random() * 1e9)), out = useOutlook(player, choice, rules);
  return <div className="god-panel god-turn-now"><h4 className="god-sub">How he turns out</h4><TurnOut player={player} choice={choice} out={out} onChange={next => {
    setChoice(next);
    // A real player follows his real career, unless you decide something else for him.
    onChange({ ...turned(player, next, seed), ...(next.turn !== 'luck' && player.real ? { ownDevelopment: true } : {}) });
  }} /></div>;
}
