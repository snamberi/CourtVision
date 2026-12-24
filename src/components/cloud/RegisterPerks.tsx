import { useState } from 'react';
import { PixelIcon } from '../PixelIcon';
import { NameTag } from '../ProfileIcon';
import { deviceProgress } from '../../profile/deviceProgress';
import { WELCOME_PACK } from '../../profile/memberPerks';
import { localName } from '../../profile/profile';
import { RewardTiles, looksIn } from './RewardTiles';
import './registerPerks.css';

/*
 * What a free account gives, shown wherever the game asks someone to register. Each line is something a player really
 * gets; the note says what an account doesn't do. Keep it in step with memberPerks.ts and SYNC_KEYS (cloud/merge.ts).
 */
export const REGISTER_PERKS: { icon: string; title: string; text: string }[] = [
  { icon: 'lock', title: 'Automatic cloud saves', text: 'Your records, collection, level and finished careers save to your account by themselves, so clearing your browser or losing your phone doesn\'t lose them.' },
  { icon: 'menuPhone', title: 'Play on any device', text: 'Sign in on your phone or computer and all of that is there, along with the player you are playing in Your Career.' },
  { icon: 'gift', title: 'A welcome pack, once', text: 'Coins, spins, gems and two looks for your profile, as soon as you register.' },
  { icon: 'jersey', title: 'Looks only members have', text: 'The Founding GM title and frame, the Signed Ink name colour and the Members\' Ball icon.' },
  { icon: 'crown', title: 'Leaderboards and GM awards', text: 'Your results go on the boards, and you can win GM of the Week, Month and Year, with a title to wear.' },
  { icon: 'calendar', title: 'Account anniversaries', text: 'Rewards after 1 month, 6 months and every year.' },
  { icon: 'team', title: 'Community events', text: 'When one is on, play it with everyone. Reach the goal together and each player who took part gets the reward.' },
];

const Full = () => <ul className="register-perks" aria-label="What you get with a free account">{REGISTER_PERKS.map(p => <li key={p.title}>
  <PixelIcon name={p.icon} size={18} /><span><b>{p.title}</b><small>{p.text}</small></span></li>)}</ul>;

/** Your name the way the welcome pack lets you wear it. */
const MemberName = () => { const looks = looksIn(WELCOME_PACK.cosmetics); return <NameTag name={localName()} icon={looks.icon} color={looks.color} title="Founding GM" size={20} className="member-name" />; };

function WelcomePack({ small }: { small?: boolean }) {
  return <section className={`welcome-pack${small ? ' welcome-pack-small' : ''}`} aria-label="Your welcome pack">
    <div><span><b>Your welcome pack</b><small>Yours once, as soon as you register</small></span>{!small && <MemberName />}</div>
    <RewardTiles reward={WELCOME_PACK} size={small ? 'mini' : 'full'} />
  </section>;
}

/** What is on this device now and would be kept. Nothing for someone who has only just arrived. */
function OnThisDevice() {
  const [list] = useState(deviceProgress);
  return list.length ? <p className="on-this-device"><PixelIcon name="shield" size={16} /><span>On this device now: <b>{list.join(', ')}</b>. An account keeps all of it.</span></p> : null;
}

/** `compact` lists the names, with the details a tap away, so the sign-in buttons stay on a phone's screen. */
export function RegisterPerks({ compact = false }: { compact?: boolean }) {
  if (compact) return <div className="register-perks-compact">
    <WelcomePack small /><OnThisDevice />
    <ul className="register-names" aria-label="What you get with a free account">{REGISTER_PERKS.map(p => <li key={p.title}><PixelIcon name={p.icon} size={14} /><span>{p.title}</span></li>)}</ul>
    <details><summary>What each one gives you</summary><Full /></details>
  </div>;
  return <><WelcomePack /><OnThisDevice /><Full /><p className="hint-text register-perks-note">Franchise leagues and unfinished Career Mode players stay on this device. An account is free, and you can keep playing without one.</p></>;
}
