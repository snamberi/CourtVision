import { useEffect, useState } from 'react';
import { combinedRewardMultiplier, MULTIPLIER_LABELS, multiplierIsActive, type MultiplierKind, type RewardMultiplier } from '../../profile/rewardMultipliers';
import { eventNameForKey } from '../../retention/holiday';
import { PixelIcon } from '../PixelIcon';

export const REWARD_EFFECTS: Record<MultiplierKind, { icon: string; effect: string }> = {
  luck: { icon: 'wheel', effect: 'Better odds on eligible solo runs and Career wheel rolls.' },
  xp: { icon: 'lightning', effect: 'More XP on new progress synced while the boost is active.' },
  gems: { icon: 'gem', effect: 'More gems from daily chests.' },
  coins: { icon: 'coin', effect: 'More vault coins from gameplay and vault rewards.' },
};

const kinds = Object.keys(MULTIPLIER_LABELS) as MultiplierKind[];
const formatFactor = new Intl.NumberFormat(undefined, { maximumFractionDigits: 8 });
const padTime = (n: number) => String(n).padStart(2, '0');

export function formatBoostTime(expiresAt: string | null, now: number): string {
  if (!expiresAt) return 'Permanent';
  const seconds = Math.ceil((Date.parse(expiresAt) - now) / 1000);
  if (!Number.isFinite(seconds) || seconds <= 0) return 'Expired';
  const days = Math.floor(seconds / 86_400);
  const clock = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60].map(padTime).join(':');
  return days ? `${days}d ${clock}` : clock;
}

function useBoostTime() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => { if (!document.hidden) setNow(Date.now()); };
    const timer = window.setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', update); };
  }, []);
  return now;
}

function BoostTimer({ boost, now }: { boost: RewardMultiplier; now: number }) {
  const time = formatBoostTime(boost.expires_at, now);
  if (!boost.expires_at || time === 'Expired') return <span className="reward-boost-timer">{time}</span>;
  return <span className="reward-boost-timer" role="timer" aria-label="Boost time remaining">
    <PixelIcon name="clock" size={13} /> <time dateTime={boost.expires_at} title={new Date(boost.expires_at).toLocaleString()}>{time}</time>
  </span>;
}

export function RewardBoostStrip({ boosts }: { boosts: readonly RewardMultiplier[] }) {
  const now = useBoostTime();
  const active = boosts.filter(boost => multiplierIsActive(boost, now));
  if (!active.length) return null;
  return <section className="arena-boosts" aria-labelledby="arena-boosts-heading">
    <h2 id="arena-boosts-heading"><PixelIcon name="lightning" size={18} /> Active boosts</h2>
    <ul className="arena-boost-grid">
      {kinds.map(kind => {
        const group = active.filter(boost => boost.kind === kind);
        if (!group.length) return null;
        const effect = REWARD_EFFECTS[kind];
        return <li key={kind} className="arena-boost-card">
          <div className="arena-boost-name"><PixelIcon name={effect.icon} size={22} /><strong>{formatFactor.format(combinedRewardMultiplier(group, kind, now))}× {MULTIPLIER_LABELS[kind]}</strong></div>
          <p>{effect.effect}</p>
          <ul className="arena-boost-timers" aria-label={`${MULTIPLIER_LABELS[kind]} boost timers`}>
            {group.map(boost => <li key={boost.id}>
              {(group.length > 1 || boost.event_key) && <span>{group.length > 1 && `${boost.factor}×`}{group.length > 1 && boost.event_key && ' · '}{boost.event_key && eventNameForKey(boost.event_key)}</span>}
              <BoostTimer boost={boost} now={now} />
            </li>)}
          </ul>
        </li>;
      })}
    </ul>
  </section>;
}

export function RewardBoostPopupDetails({ boost, boosts }: { boost: RewardMultiplier; boosts: readonly RewardMultiplier[] }) {
  const now = useBoostTime();
  const combined = combinedRewardMultiplier(boosts, boost.kind, now);
  const stacked = multiplierIsActive(boost, now) && combined > boost.factor;
  return <div className="dev-boost-details">
    {boost.event_key && <p className="dev-boost-event">{eventNameForKey(boost.event_key)}</p>}
    <p>{REWARD_EFFECTS[boost.kind].effect}</p>
    <BoostTimer boost={boost} now={now} />
    {stacked && <p className="dev-boost-stack">{formatFactor.format(combined)}× total {MULTIPLIER_LABELS[boost.kind]} with your other boosts</p>}
  </div>;
}
