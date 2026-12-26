import { useEffect, useState } from 'react';
import { cloudEnabled, useAccount } from '../../../cloud/account';
import { ACTIVITY_SEEN_KEY, newFollowerCount, useFollows } from '../../../cloud/friends';
import { PixelIcon } from '../../PixelIcon';

const plural = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : '');

/**
 * The way into Friends, in the menu's header and in the menu phone: a number for gifts waiting and new followers, and
 * a dot when the GMs you follow have new results.
 */
export function FriendsApp({ onOpen }: { onOpen: () => void }) {
  const { status } = useAccount();
  const signedIn = cloudEnabled && status === 'signedIn';
  const follows = useFollows();
  const [gifts, setGifts] = useState(0);
  const [news, setNews] = useState(false);
  useEffect(() => {
    if (!signedIn) { setGifts(0); setNews(false); return; }
    let live = true;
    void import('../../../cloud/social').then(m => m.loadGifts()).then(g => { if (live) setGifts(g.waiting.length); }, () => {});
    void import('../../../cloud/boards').then(m => m.friendActivity(20)).then(items => {
      let seen = ''; try { seen = localStorage.getItem(ACTIVITY_SEEN_KEY) ?? ''; } catch { /* storage blocked */ }
      if (live) setNews(items.some(i => i.at > seen));
    }, () => {});
    return () => { live = false; };
  }, [signedIn]);
  const followers = signedIn ? newFollowerCount(follows) : 0, badge = gifts + followers;
  const label = ['Friends', plural(gifts, 'gift waiting', 'gifts waiting'), plural(followers, 'new follower', 'new followers'), news && 'new results'].filter(Boolean).join(', ');
  return <button type="button" className="menu-phone-app" onClick={onOpen} aria-label={label} title="Friends">
    <span className="app-tile friends"><PixelIcon name="menuFriends" size={20} />{badge > 0 ? <em className="app-badge">{badge > 9 ? '9+' : badge}</em> : news && <i className="app-dot" aria-hidden="true" />}</span><small>Friends</small>
  </button>;
}
