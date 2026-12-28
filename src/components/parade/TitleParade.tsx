import { useEffect, useId, useRef, useState } from 'react';
import { useAccount } from '../../cloud/account';
import { paradePet } from './paradePet';
import { RELICS_EVENT, loadRelics, saveRelics } from '../../relics/relics';
import { PARADE_PRICE, buyParade, paidParades, rememberParade } from '../../relics/parades';
import { Modal } from '../Modal';
import { UndoPurchase } from '../qol/UndoPurchase';
import { useAvatar } from '../UserAvatar';
import { ParadeScene } from './ParadeScene';
import { paradePicture } from './paradePicture';
import './parade.css';

export interface ParadeTitle { id: string; team: string; year: string; primary: string; secondary: string }

/** Under your own title: hold a parade for coins, or watch the one you already held. */
export function TitleParade({ title }: { title: ParadeTitle }) {
  const account = useAccount();
  const [coins, setCoins] = useState(() => loadRelics().coins), [paid, setPaid] = useState(() => paidParades().includes(title.id)), [open, setOpen] = useState(false);
  useEffect(() => { const bump = () => setCoins(loadRelics().coins); window.addEventListener(RELICS_EVENT, bump); return () => window.removeEventListener(RELICS_EVENT, bump); }, []);
  const hold = () => {
    const next = buyParade(loadRelics(), title.team);
    if (!next) return;
    saveRelics(next); rememberParade(title.id); setPaid(true); setOpen(true);
  };
  return <span className="title-parade">
    {paid ? <button type="button" onClick={() => setOpen(true)}>Watch the parade</button>
      : <UndoPurchase accountId={account.userId} disabled={coins < PARADE_PRICE} purchase={hold}>Hold a parade · {PARADE_PRICE} coins</UndoPurchase>}
    {!paid && coins < PARADE_PRICE && <small>You have {coins.toLocaleString()} coins.</small>}
    {open && <ParadeWindow title={title} onClose={() => setOpen(false)} />}
  </span>;
}

function ParadeWindow({ title, onClose }: { title: ParadeTitle; onClose: () => void }) {
  const account = useAccount(), { look, team } = useAvatar(), id = useId().replace(/\W/g, ''), scene = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<string | null>(null), [pet] = useState(paradePet);
  const save = async (how: 'share' | 'copy' | 'download') => {
    const svg = scene.current?.querySelector('svg');
    if (!svg) return;
    try {
      const { shareImage } = await import('../../share/shareCard');
      const r = await shareImage(await paradePicture(svg), `${title.team.replace(/\W+/g, '-')}-parade-${title.year}.png`, `The ${title.year} title parade: ${title.team}`, how);
      setStatus(r === 'shared' ? 'Shared!' : r === 'copied' ? 'Picture copied: paste it anywhere.' : 'Picture saved.');
    } catch { setStatus('The picture could not be saved here.'); }
  };
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  return <Modal label={`${title.team} title parade`} onClose={onClose} className="parade-modal">
    <h2>The {title.year} title parade</h2>
    <div className="parade-frame" ref={scene}><ParadeScene id={`parade${id}`} team={title.team} year={title.year} primary={title.primary} secondary={title.secondary} gm={account.profile?.username ?? ''} look={look} favorite={team} pet={pet} /></div>
    <div className="contest-actions dialog-actions">
      {canShare && <button className="primary" onClick={() => void save('share')}>Share</button>}
      <button className={canShare ? '' : 'primary'} onClick={() => void save('download')}>Save the picture</button>
      <button onClick={() => void save('copy')}>Copy</button>
      <button className="link-button" onClick={onClose}>Close</button>
    </div>
    {status && <p className="hint-text" role="status">{status}</p>}
  </Modal>;
}
