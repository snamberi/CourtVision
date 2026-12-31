import { useState } from 'react';
import { bestFive, DEFENSES, MINUTES, OFFENSES, rotation, styleFit } from '../../college/game';
import { personOf } from '../../college/people';
import type { CollegeRun, Defense, Minutes, Offense } from '../../college/types';
import { places } from '../../college/recruiting';
import { Fold } from '../page/Fold';
import { Choices, Chips, Face, PlayerRow, rating } from './parts';

const fitWord = (n: number, all: number[]) => (n === Math.max(...all) ? 'Suits your team best' : n >= Math.max(...all) - 5 ? 'Suits your team' : 'Not your players');

/** Your thirteen: who starts, how long they play and how you play. */
export function TeamTab({ run, onChange }: { run: CollegeRun; onChange: (run: CollegeRun) => void }) {
  const roster = run.rosters[run.me], men = rotation(roster, run.plan.start), five = men.slice(0, 5).map(p => p.s), [pick, setPick] = useState<number | null>(null);
  const plan = (p: Partial<CollegeRun['plan']>) => onChange({ ...run, n: run.n + 1, plan: { ...run.plan, ...p } });
  const swap = (s: number) => {
    if (pick == null) { setPick(s); return; }
    setPick(null);
    if (pick === s || five.includes(pick) === five.includes(s)) { if (pick !== s) setPick(s); return; }
    const [out, into] = five.includes(pick) ? [pick, s] : [s, pick];
    plan({ start: five.map(x => (x === out ? into : x)) });
  };
  const off = (Object.keys(OFFENSES) as Offense[]).map(id => ({ id, fit: styleFit(roster, run.me, run.year, { off: id }) })), def = (Object.keys(DEFENSES) as Defense[]).map(id => ({ id, fit: styleFit(roster, run.me, run.year, { def: id }) }));
  const best = bestFive(roster), isBest = best.every(s => five.includes(s));
  return <>
    <Chips label="Your team" items={[[roster.length, 'Players'], [roster.filter(p => p.y === 4).length, 'Seniors'], [Math.max(0, places(run, run.me)), 'Free next season']]} />
    <section className="clg-five" aria-label="Starting five">{men.slice(0, 5).map(p => <button key={p.s} type="button" aria-pressed={pick === p.s} onClick={() => swap(p.s)}><Face s={p.s} at={run.me} size={58} /><strong>{personOf(p.s).last}</strong><small>{personOf(p.s).pos}</small><b>{rating(p.o)}</b></button>)}</section>
    <p className="clg-note">{pick != null ? `${personOf(pick).name}: now press the man to swap him with.` : 'Press a starter, then a man on the bench, to swap them.'} {!isBest && <button type="button" className="link-button" onClick={() => plan({ start: undefined })}>Start the best five</button>}</p>
    <h2 className="page-part">Bench</h2>
    <div className="clg-rows">{men.slice(5).map(p => <PlayerRow key={p.s} run={run} p={p} on={pick === p.s} onClick={() => swap(p.s)} />)}</div>
    <h2 className="page-part">Minutes</h2>
    <Choices<Minutes> label="Minutes" value={run.plan.mins} onPick={mins => plan({ mins })} options={(Object.keys(MINUTES) as Minutes[]).map(id => ({ id, name: MINUTES[id].name, note: MINUTES[id].blurb }))} />
    <h2 className="page-part">Offense</h2>
    <Choices<Offense> label="Offense" value={run.plan.off} onPick={o => plan({ off: o })} options={off.map(({ id, fit }) => ({ id, name: OFFENSES[id].name, note: OFFENSES[id].blurb, extra: <em>{fitWord(fit, off.map(x => x.fit))}</em> }))} />
    <h2 className="page-part">Defense</h2>
    <Choices<Defense> label="Defense" value={run.plan.def} onPick={d => plan({ def: d })} options={def.map(({ id, fit }) => ({ id, name: DEFENSES[id].name, note: DEFENSES[id].blurb, extra: <em>{fitWord(fit, def.map(x => x.fit))}</em> }))} />
    <div className="page-folds"><Fold title="Your starters’ season" icon="chart" note="Points, rebounds, assists and mood"><div className="clg-rows">{men.slice(0, 5).map(p => <PlayerRow key={p.s} run={run} p={p} />)}</div></Fold></div>
  </>;
}
