import { useState } from 'react';
import { CLASS_STRENGTHS, type ClassStrength } from '../../career/classStrength';

/** Pick how strong the draft class is, then start the Universe prospect. */
export function ClassStrengthStart({ label, onStart }: { label: string; onStart: (strength: ClassStrength) => void }) {
  const [strength, setStrength] = useState<ClassStrength>('normal');
  return <div className="class-strength">
    <fieldset><legend>Draft class strength</legend>
      {CLASS_STRENGTHS.map(c => <label key={c.id}><input type="radio" name="class-strength" checked={strength === c.id} onChange={() => setStrength(c.id)} /> <b>{c.label}</b> <small>{c.blurb}</small></label>)}
    </fieldset>
    <button type="button" onClick={() => onStart(strength)}>{label}</button>
  </div>;
}
