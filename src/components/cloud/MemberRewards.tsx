import { useEffect, useState } from 'react';
import { cloudEnabled, useAccount } from '../../cloud/account';
import { loadRelics, RELICS_EVENT } from '../../relics/relics';
import { isMemberReceipt, markRewardsSeen, readSeenRewards, rewardText, WELCOME_ID } from '../../profile/memberPerks';
import type { Delivery } from '../../relics/deliveries';
import { PixelIcon } from '../PixelIcon';
import './registerPerks.css';

const unseen = (): Delivery[] => { const seen = new Set(readSeenRewards()); return Object.values(loadRelics().deliveries ?? {}).filter(d => isMemberReceipt(d.id) && !seen.has(d.id)); };

/** On the main menu, once each: the welcome pack, an anniversary or a community event reward that has just arrived. */
export function MemberRewards({ onOpen }: { onOpen?: () => void }) {
  const a = useAccount();
  const [list, setList] = useState(unseen);
  useEffect(() => { const refresh = () => setList(unseen()); window.addEventListener(RELICS_EVENT, refresh); return () => window.removeEventListener(RELICS_EVENT, refresh); }, []);
  if (!cloudEnabled || a.status !== 'signedIn' || !list.length) return null;
  const done = () => { markRewardsSeen(list.map(d => d.id)); setList([]); };
  const welcome = list.some(d => d.id === WELCOME_ID);
  return <div className="save-nudge member-reward" role="status">
    <PixelIcon name="gift" size={20} />
    <span><b>{welcome ? 'Your welcome pack is here' : 'You have a new reward'}</b>{list.map(d => <span key={d.id}>{d.label}: {rewardText(d)}</span>)}<small>Already in your account. Coins and spins are in your Relic Vault, looks are in your Closet.</small></span>
    {onOpen && <button className="primary" onClick={() => { done(); onOpen(); }}>Open the Vault</button>}
    <button className="link-button" onClick={done}>Close</button>
  </div>;
}
