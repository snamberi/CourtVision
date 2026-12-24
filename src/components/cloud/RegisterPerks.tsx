import { PixelIcon } from '../PixelIcon';
import { rewardText, WELCOME_PACK } from '../../profile/memberPerks';
import './registerPerks.css';

/*
 * What a free account gives, shown wherever the game asks someone to register. Each line is something a player really
 * gets; the note says what an account doesn't do. Keep it in step with memberPerks.ts and server/backups.ts.
 */
export const REGISTER_PERKS: { icon: string; title: string; text: string }[] = [
  { icon: 'lock', title: 'Automatic cloud backups', text: 'Your records, collection, level and finished careers save by themselves. Two older copies are kept too, so you can bring something back.' },
  { icon: 'phone', title: 'Play on any device', text: 'Sign in on your phone or computer and that progress is there, along with the player you are playing in Your Career.' },
  { icon: 'gift', title: 'A welcome pack, once', text: `${rewardText({ ...WELCOME_PACK, cosmetics: [] })} for the Relic Vault.` },
  { icon: 'star', title: 'Looks only members have', text: 'The Founding GM title and frame, the Signed Ink name colour and the Members\' Ball icon.' },
  { icon: 'crown', title: 'Leaderboards and GM awards', text: 'Your results go on the boards, and you can win GM of the Week, Month and Year, with a title to wear.' },
  { icon: 'calendar', title: 'Account anniversaries', text: 'Rewards after 1 month, 6 months and every year.' },
  { icon: 'team', title: 'Community events', text: 'When one is on, play it with everyone. Reach the goal together and each player who took part gets the reward.' },
];

const PACK = rewardText({ ...WELCOME_PACK, cosmetics: [] });
const Full = () => <ul className="register-perks" aria-label="What you get with a free account">{REGISTER_PERKS.map(p => <li key={p.title}>
  <PixelIcon name={p.icon} size={18} /><span><b>{p.title}</b><small>{p.text}</small></span></li>)}</ul>;

/** `compact` lists the names, with the details a tap away, so the sign-in buttons stay on a phone's screen. */
export function RegisterPerks({ compact = false }: { compact?: boolean }) {
  if (compact) return <div className="register-perks-compact">
    <ul aria-label="What you get with a free account">{REGISTER_PERKS.map(p => <li key={p.title}><PixelIcon name={p.icon} size={14} /><span>{p.icon === 'gift' ? <>{p.title}: <b>{PACK}</b></> : p.title}</span></li>)}</ul>
    <details><summary>What each one gives you</summary><Full /></details>
  </div>;
  return <><Full /><p className="hint-text register-perks-note">Franchise leagues and unfinished Career Mode players stay on this device. An account is free, and you can keep playing without one.</p></>;
}
