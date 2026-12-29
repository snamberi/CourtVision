import { PUBLIC_STATUES, type PublicStatue } from '../../career/statues';
import { readStatue } from '../../relics/statueCode';
import { readLikenessCode } from '../../visuals/likeness';
import { PixelIcon } from '../PixelIcon';
import { Statue } from './Statue';

/** The finest statues of another GM's garden, on the public profile. */
export function PublicStatues({ statues }: { statues?: PublicStatue[] }) {
  const list = (Array.isArray(statues) ? statues : []).flatMap(s => { const st = readStatue(`${s?.m}${s?.p}`); return st && typeof s.n === 'string' ? [{ ...st, name: s.n, line: typeof s.l === 'string' ? s.l : '', number: s.j, look: typeof s.a === 'string' ? readLikenessCode(s.a) ?? undefined : undefined }] : []; }).slice(0, PUBLIC_STATUES);
  if (!list.length) return null;
  return <section className="locker-bay"><h2><PixelIcon name="star" size={18} /> Statue garden</h2>
    <div className="statue-garden" tabIndex={0} role="group" aria-label="Statue garden">{list.map((s, i) => <Statue key={i} {...s} size={148} />)}</div></section>;
}
