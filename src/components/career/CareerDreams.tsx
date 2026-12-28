import type { CareerMeta } from '../../career/career';
import { DREAMS, DREAM_MAX, careerDreams, dreamProgress, dreamsOpen, toggleDream } from '../../career/dreams';
import { PixelIcon } from '../PixelIcon';

/** Career dreams: pick up to three before the rookie season, then follow them for the whole career. */
export function CareerDreams({ meta, busy, onDreams }: { meta: CareerMeta; busy?: boolean; onDreams?: (ids: string[]) => void }) {
  const open = !!onDreams && dreamsOpen(meta);
  const picked = careerDreams(meta.dreams).map(dream => dream.id);
  const progress = dreamProgress(meta);
  if (!open && !progress.length) return null;
  const hit = progress.filter(item => item.hit).length;
  const groups = [...new Set(DREAMS.map(dream => dream.group))];
  return <div className="cv-goals career-dreams">
    {/* The career page names them on the row that opens; a finished career lists them under their own title. */}
    {!onDreams && <h3 className="hunt-subhead">Career dreams <small>({hit} of {progress.length} {meta.status === 'retired' ? 'reached' : 'done'})</small></h3>}
    {progress.length > 0 && <ul>{progress.map(item => <li key={item.id} className={item.hit ? 'hit' : meta.status === 'retired' ? 'miss' : ''}>
      <PixelIcon name={item.hit ? 'check' : meta.status === 'retired' ? 'cross' : 'star'} size={12} /> {item.label}<small> · {item.text}</small>
    </li>)}</ul>}
    {open && <>
      <p className="hint-text">{picked.length}/{DREAM_MAX} picked. They lock once your rookie season is played.</p>
      {groups.map(group => <fieldset key={group} className="career-dream-group"><legend>{group}</legend>
        <div className="career-dream-choices">{DREAMS.filter(dream => dream.group === group).map(dream => {
          const on = picked.includes(dream.id);
          return <button type="button" key={dream.id} aria-pressed={on}
            disabled={busy || (!on && picked.length >= DREAM_MAX)} onClick={() => onDreams?.(toggleDream(picked, dream.id))}>{dream.label}</button>;
        })}</div>
      </fieldset>)}
    </>}
  </div>;
}
