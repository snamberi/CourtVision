import { useEffect, useState } from 'react';
import { cloudEnabled, useAccount } from '../../cloud/account';
import { loadRelics, RELICS_EVENT } from '../../relics/relics';
import { isMemberReceipt, markRewardsSeen, readSeenRewards, WELCOME_ID } from '../../profile/memberPerks';
import { equip } from '../../profile/profile';
import type { Delivery } from '../../relics/deliveries';
import { PixelIcon } from '../PixelIcon';
import { NameTag } from '../ProfileIcon';
import { localName } from '../../profile/profile';
import { RewardTiles, looksIn } from './RewardTiles';
import './registerPerks.css';

const unseen = (): Delivery[] => { const seen = new Set(readSeenRewards()); return Object.values(loadRelics().deliveries ?? {}).filter(d => isMemberReceipt(d.id) && !seen.has(d.id)); };

/** On the main menu, once each: the welcome pack, an anniversary or a community event reward that has just arrived. */
export function MemberRewards({ onOpen }: { onOpen?: () => void }) {
  const a = useAccount();
  const [list, setList] = useState(unseen);
  const [worn, setWorn] = useState(false);
  useEffect(() => { const refresh = () => setList(unseen()); window.addEventListener(RELICS_EVENT, refresh); return () => window.removeEventListener(RELICS_EVENT, refresh); }, []);
  if (!cloudEnabled || a.status !== 'signedIn' || !list.length) return null;
  const done = () => { markRewardsSeen(list.map(d => d.id)); setList([]); };
  const welcome = list.some(d => d.id === WELCOME_ID);
  // The newest look of each kind among the rewards on the card.
  const looks = looksIn([...list].reverse().flatMap(d => d.cosmetics ?? []));
  const wearable = !!(looks.icon || looks.color);
  return <section className="save-nudge member-reward" role="status" aria-label="New rewards">
    <header><PixelIcon name="gift" size={24} /><span><b>{welcome ? 'Your welcome pack is here' : list.length > 1 ? 'You have new rewards' : 'You have a new reward'}</b><small>Already in your account. Coins and spins are in your Relic Vault, looks are in your Closet.</small></span>
      {wearable && <NameTag name={a.profile?.username ?? localName()} icon={looks.icon ?? null} color={looks.color} title={a.profile?.title} size={20} className="member-name" />}</header>
    {list.map(d => <div key={d.id} className="member-reward-row">{list.length > 1 && <b>{d.label}</b>}<RewardTiles reward={d} /></div>)}
    <div className="member-reward-actions">
      {onOpen && <button className="primary" onClick={() => { done(); onOpen(); }}>Open the Vault</button>}
      {wearable && <button disabled={worn} onClick={() => { equip(looks); setWorn(true); }}>{worn ? 'You’re wearing it' : 'Wear the new look'}</button>}
      <button className="link-button" onClick={done}>Close</button>
    </div>
  </section>;
}
