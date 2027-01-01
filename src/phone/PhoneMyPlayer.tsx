import { useState, type ReactNode } from 'react';
import { CATEGORIES, CATEGORY_BY_ID, feetInches, type CategoryId } from '../career/categories';
import { BUILD_MIN, capFor, type Build, type RATING_CATEGORIES } from '../career/create';
import { Sheet } from './Sheet';

type RatingId = (typeof RATING_CATEGORIES)[number];

/** Building your own player on one phone screen: pick a skill, move its slider, watch the points run out. */
export function PhoneMyPlayer({ b, set, setRating, setHeight, left, stock, rerolls, onReroll, overall, pos, help, onDone, onBack }: {
  b: Build; set: (next: Build) => void; setRating: (id: RatingId, v: number) => void; setHeight: (v: number) => void; left: number; stock: string; rerolls: number; onReroll: () => void;
  overall: number | string; pos: string; help: ReactNode; onDone: () => void; onBack: () => void;
}) {
  const [picked, setPicked] = useState<CategoryId>('threePoint'), [helping, setHelping] = useState(false);
  const rating = picked === 'size' ? null : picked as RatingId, cap = rating && capFor(rating, b.heightIn), name = CATEGORY_BY_ID.get(picked)!.name;
  const slider = (label: string, shown: string, value: number, min: number, max: number, change: (v: number) => void, step = false) => <label key={label} className="ph-slide"><span>{label}<b>{shown}</b></span>
    <span>{step && <button type="button" className="ph-side" aria-label={`Lower ${label}`} onClick={() => change(value - 1)}>−</button>}
      <input type="range" min={min} max={max} value={value} aria-label={label} onChange={e => change(Number(e.target.value))} />
      {step && <button type="button" className="ph-side" aria-label={`Raise ${label}`} onClick={() => change(value + 1)}>+</button>}</span></label>;
  return <section className="ph-build ph-mine" data-ph-own>
    <header className="ph-build-top">
      <button type="button" className="ph-back" onClick={onBack} aria-label="Back to careers">‹</button>
      <h1>MyPlayer<small>Prime {overall} · {pos}</small></h1>
      <p aria-live="polite"><b className={left < 0 ? 'is-over' : undefined}>{left}</b><small>{left === 1 ? 'point' : 'points'} left</small></p>
      <button type="button" className="ph-back" onClick={() => setHelping(true)} aria-label="How building works">?</button>
    </header>
    <div className="ph-build-stage">
      <div className="ph-stock"><span><small>Draft stock</small><strong>{stock}</strong></span><button type="button" className="ph-side" disabled={rerolls <= 0} onClick={onReroll}>Reroll {rerolls}</button></div>
      <div className="ph-slides">{rating ? <>
        {slider(name, `${b.ratings[rating]} / ${cap}`, b.ratings[rating], BUILD_MIN, cap!, v => setRating(rating, v), true)}
        {picked === 'body' && slider('Weight', `${b.weightLbs} lb`, b.weightLbs, 165, 300, v => set({ ...b, weightLbs: v }))}
      </> : <>
        {slider('Height', feetInches(b.heightIn), b.heightIn, 69, 89, setHeight)}
        {slider('Wingspan', feetInches(b.wingspanIn), b.wingspanIn, b.heightIn - 2, b.heightIn + 10, v => set({ ...b, wingspanIn: v }))}
      </>}</div>
    </div>
    <ul className="ph-skills">{CATEGORIES.map(c => <li key={c.id}><button type="button" aria-pressed={c.id === picked} onClick={() => setPicked(c.id)}>
      <span>{c.name}<small>{c.id === 'size' ? `${feetInches(b.wingspanIn)} arms` : `max ${capFor(c.id as RatingId, b.heightIn)}`}</small></span><b>{c.id === 'size' ? feetInches(b.heightIn) : b.ratings[c.id as RatingId]}</b></button></li>)}</ul>
    <footer className="ph-build-go"><button type="button" className="ph-main" disabled={left < 0} onClick={onDone}>Next: name him</button></footer>
    {helping && <Sheet title="Building your player" onClose={() => setHelping(false)}>{help}</Sheet>}
  </section>;
}
