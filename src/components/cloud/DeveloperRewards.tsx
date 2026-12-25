import { useEffect, useState, useSyncExternalStore } from 'react';
import { useAccount } from '../../cloud/account';
import { currentDevRewards, DEV_REWARDS_EVENT, loadDevRewards, type DevNotice } from '../../cloud/devRewards';
import { markInboxRead } from '../../cloud/notifications';
import { ABILITY_BOOSTS, abilityBoostIsActive, describeAbilityBoost } from '../../profile/devBoosts';
import { MULTIPLIER_LABELS, multiplierIsActive } from '../../profile/rewardMultipliers';
import { Modal } from '../Modal';
import { AbilityBoostPopupDetails, REWARD_EFFECTS, RewardBoostPopupDetails, RewardBoostStrip } from './RewardBoostDisplay';
import { PixelIcon } from '../PixelIcon';
import './developerRewards.css';

function subscribe(listener: () => void) {
  window.addEventListener(DEV_REWARDS_EVENT, listener);
  return () => window.removeEventListener(DEV_REWARDS_EVENT, listener);
}

export function useOwnDeveloperTitle(userId: string | null) {
  return useSyncExternalStore(subscribe, () => currentDevRewards(userId)?.title ?? null);
}

export function MainMenuRewardBoosts() {
  const account = useAccount();
  const snapshot = useSyncExternalStore(subscribe, () => currentDevRewards(account.userId));
  if (account.status !== 'signedIn' || !snapshot || (!snapshot.multipliers?.length && !snapshot.boosts.length)) return null;
  return <RewardBoostStrip key={account.userId} boosts={snapshot.multipliers ?? []} grants={snapshot.boosts} />;
}

export function ActiveRewardMultipliers({ eventKey }: { eventKey?: string }) {
  const { userId } = useAccount();
  const snapshot = useSyncExternalStore(subscribe, () => currentDevRewards(userId));
  const boosts = snapshot?.multipliers?.filter(boost =>
    (eventKey === undefined || boost.event_key === eventKey) && multiplierIsActive(boost));
  if (!boosts?.length) return null;
  return <ul className="active-reward-multipliers" aria-label={eventKey ? 'Active event multipliers' : 'Your active reward multipliers'}>
    {boosts.map(boost => <li key={boost.id} title={boost.expires_at ? `Ends ${new Date(boost.expires_at).toLocaleString()}` : undefined}>
      {boost.factor}× {MULTIPLIER_LABELS[boost.kind]}
    </li>)}
  </ul>;
}

export function DeveloperTitle({ title }: { title: string | null }) {
  if (!title) return null;
  return <span className="developer-title" aria-label={`Developer title: ${title}`}><PixelIcon name="medal" size={16} />{title}</span>;
}

const alertKey = (userId: string) => `courtvision-dev-alerts:${userId}`;
function readSeen(userId: string): Set<string> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(alertKey(userId)) ?? '[]');
    return new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []);
  } catch { return new Set(); }
}
const labels: Record<DevNotice['kind'], { label: string; icon: string }> = {
  gift: { label: 'Developer gift', icon: 'gift' },
  title: { label: 'Profile update', icon: 'medal' },
  boost: { label: 'Developer boost', icon: 'star' },
  announcement: { label: 'From the developer', icon: 'list' },
};

export function DeveloperRewards() {
  const account = useAccount();
  if (account.status !== 'signedIn' || !account.userId) return null;
  return <SignedInRewards key={account.userId} userId={account.userId} canShow={!!account.profile?.username} />;
}

function SignedInRewards({ userId, canShow }: { userId: string; canShow: boolean }) {
  const snapshot = useSyncExternalStore(subscribe, () => currentDevRewards(userId));
  const [seen, setSeen] = useState(() => readSeen(userId));
  const [clearToShow, setClearToShow] = useState(false);
  const now = Date.now();
  const notice = snapshot?.updates.findLast(item => !seen.has(item.id) && (!item.ability || abilityBoostIsActive(item.ability, now)));

  useEffect(() => {
    // Coming back to the tab fires two events, and the inbox asks for the same thing: one answer does for all of them.
    const refresh = () => { if (!document.hidden) void loadDevRewards(userId, 10_000).catch(() => {}); };
    refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void loadDevRewards(userId, 45_000).catch(() => {}); }, 60_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [userId]);

  useEffect(() => {
    const sync = (event: StorageEvent) => { if (event.key === alertKey(userId)) setSeen(readSeen(userId)); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [userId]);

  const nextStart = snapshot?.multipliers?.reduce((earliest, boost) => {
    const starts = Date.parse(boost.starts_at);
    return starts > now ? Math.min(starts, earliest) : earliest;
  }, Infinity) ?? Infinity;
  useEffect(() => {
    const delay = nextStart - Date.now();
    if (!Number.isFinite(delay) || delay > 2_147_483_647) return;
    const timer = window.setTimeout(() => { if (!document.hidden) void loadDevRewards(userId).catch(() => {}); }, Math.max(0, delay));
    return () => window.clearTimeout(timer);
  }, [nextStart, userId]);

  const noticeId = notice?.id;
  useEffect(() => {
    if (!noticeId || !canShow) return;
    const check = () => setClearToShow(!document.hidden && !document.querySelector('dialog[open]:not(.dev-reward-modal)'));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
    document.addEventListener('visibilitychange', check);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', check);
    };
  }, [noticeId, canShow]);

  function dismiss(item: DevNotice) {
    const ids = new Set([...seen, ...readSeen(userId), item.id]);
    setSeen(ids);
    try { localStorage.setItem(alertKey(userId), JSON.stringify([...ids].slice(-500))); } catch { /* seen for this session */ }
    markInboxRead(userId, [item.id]);
  }

  if (!canShow || !notice || !clearToShow) return null;
  const { label, icon } = labels[notice.kind];
  const title = notice.ability ? describeAbilityBoost(notice.ability) : notice.title;
  const emblem = notice.ability ? ABILITY_BOOSTS[notice.ability.kind].icon : notice.multiplier ? REWARD_EFFECTS[notice.multiplier.kind].icon : icon;
  return <Modal key={notice.id} className="dev-reward-modal" panelClassName={`dev-reward-panel dev-reward-${notice.kind}`}
    label={title} onClose={() => dismiss(notice)} dismissOnBackdrop={false}>
    <div className="dev-reward-emblem"><PixelIcon name={emblem} size={58} /></div>
    <p className="dev-reward-source">{label}</p>
    <h2>{title}</h2>
    {notice.ability ? <AbilityBoostPopupDetails grant={notice.ability} />
      : notice.multiplier ? <RewardBoostPopupDetails boost={notice.multiplier} boosts={snapshot?.multipliers ?? []} />
      : <p className="dev-reward-message">{notice.body}</p>}
    <div className="dialog-actions">
      {notice.kind === 'gift' && <button className="primary" data-dialog-focus onClick={() => {
        dismiss(notice);
        window.location.hash = '#/friend-list';
      }}>Open Gifts</button>}
      <button className={notice.kind === 'gift' ? undefined : 'primary'} data-dialog-focus={notice.kind === 'gift' ? undefined : ''} onClick={() => dismiss(notice)}>
        {notice.kind === 'gift' ? 'Later' : 'Got it'}
      </button>
    </div>
  </Modal>;
}
