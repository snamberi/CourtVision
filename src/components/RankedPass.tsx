import { useEffect, useRef, useState } from 'react';
import { rankedPass, type RankedPassReward, type RankedPassState } from '../cloud/rankedChallenges';
import { seasonLabel } from '../cloud/ranked';
import { openSignIn } from '../cloud/signIn';
import { PASS_FRAMES, PASS_ICONS, PASS_NAME_COLORS } from '../profile/rankedPassCosmetics';
import { MyFramedAvatar } from './AvatarFrame';
import { PixelIcon } from './PixelIcon';
import { NameTag, ProfileIcon, Tinted } from './ProfileIcon';
import { equipped } from '../profile/profile';
import { getAccount } from '../cloud/account';

function describeReward(reward: RankedPassReward) {
  return [
    reward.coins ? `${reward.coins.toLocaleString()} coins` : '',
    reward.gems ? `${reward.gems} gems` : '',
    reward.spins ? `${reward.spins} spin${reward.spins === 1 ? '' : 's'}` : '',
    reward.lucky ? `${reward.lucky} Lucky Spin${reward.lucky === 1 ? '' : 's'}` : '',
  ].filter(Boolean).join(' + ');
}

/** Try a pass cosmetic on your own name and portrait before it's yours. Nothing is equipped or saved. */
function TryOn({ id, onClose }: { id: string; onClose: () => void }) {
  const mine = equipped();
  const name = getAccount().profile?.username ?? 'Your GM name';
  const icon = PASS_ICONS.some(item => item.id === id) ? id : mine.icon;
  const color = PASS_NAME_COLORS.some(item => item.id === id) ? id : mine.color;
  const frame = PASS_FRAMES.some(item => item.id === id) ? id : mine.frame;
  return <div className="ranked-pass-tryon" role="dialog" aria-label="Try on">
    <MyFramedAvatar frame={frame} size={64} title="" />
    <NameTag name={`@${name}`} icon={icon} color={color} title={mine.title} titleColor={mine.titleColor} size={20} />
    <p className="hint-text">A preview on your own name and portrait. Nothing is equipped until you own it.</p>
    <button type="button" className="arena-secondary" onClick={onClose}>Close</button>
  </div>;
}

function CosmeticPreview({ id }: { id: string }) {
  const icon = PASS_ICONS.find(item => item.id === id);
  if (icon) return <><ProfileIcon id={id} size={32} title="" /><span>{icon.name}</span><small>Profile icon</small></>;
  const color = PASS_NAME_COLORS.find(item => item.id === id);
  if (color) return <><Tinted css={color.css} anim={color.anim}>{color.name}</Tinted><small>Name color</small></>;
  const frame = PASS_FRAMES.find(item => item.id === id);
  if (frame) return <><MyFramedAvatar frame={id} size={50} title="" /><span>{frame.name}</span><small>Portrait frame</small></>;
  return <span>Profile cosmetic</span>;
}

/** What the next Ranked Pass tier gives, as one line. */
export function rewardLine(reward: RankedPassReward) {
  if (reward.cosmetic) {
    const item = [...PASS_ICONS, ...PASS_NAME_COLORS, ...PASS_FRAMES].find(entry => entry.id === reward.cosmetic);
    const kind = PASS_ICONS.some(entry => entry.id === reward.cosmetic) ? 'profile icon' : PASS_NAME_COLORS.some(entry => entry.id === reward.cosmetic) ? 'name color' : PASS_FRAMES.some(entry => entry.id === reward.cosmetic) ? 'portrait frame' : 'profile cosmetic';
    return item ? `${item.name} ${kind}` : 'A profile cosmetic';
  }
  return describeReward(reward) || 'A reward';
}

/** The next tier still locked, the XP it needs and how many tiers wait to be claimed. */
export function nextPassStep(pass: RankedPassState) {
  const unlocked = pass.rewards.filter(reward => reward.xp <= pass.xp);
  const next = pass.rewards.filter(reward => reward.xp > pass.xp).sort((a, b) => a.xp - b.xp)[0] ?? null;
  return { next, xpToGo: next ? next.xp - pass.xp : 0, ready: unlocked.filter(reward => !reward.claimed).length };
}

/** The Ranked home's line about the pass: the next reward, the XP it still needs and anything ready to claim. */
export function NextPassReward({ accountId, enabled, season, syncAt, onOpen }: {
  accountId: string | null; enabled: boolean; season: string; syncAt: number | null; onOpen: () => void;
}) {
  const [pass, setPass] = useState<{ key: string; value: RankedPassState | null } | null>(null);
  const key = `${accountId}:${season}:${syncAt ?? ''}`;
  useEffect(() => {
    if (!enabled || !accountId) return;
    let active = true;
    void Promise.resolve().then(() => (active ? rankedPass(season) : null)).then(value => { if (active) setPass({ key, value: value ?? null }); }, () => { if (active) setPass({ key, value: null }); });
    return () => { active = false; };
  }, [accountId, enabled, season, key]);
  if (!enabled || !accountId || !pass?.value) return null;
  const { next, xpToGo, ready } = nextPassStep(pass.value);
  return <button className="arena-row ranked-next-pass" type="button" onClick={onOpen}>
    <PixelIcon name="trophy" size={18} />
    <span className="arena-row-copy">
      <strong>{next ? `Next Pass reward · Tier ${next.tier}: ${rewardLine(next)}` : 'Ranked Pass complete'}</strong>
      <small>{next ? `${xpToGo.toLocaleString()} XP to go` : `All 45 tiers unlocked for ${seasonLabel(season)}`}{ready > 0 ? ` · ${ready} ready to claim` : ''}</small>
    </span>
  </button>;
}

const errorText = (failure: unknown) => failure instanceof Error ? failure.message : 'Could not connect to Ranked. Try again.';
const REWARD_TIERS = 30;

export function RankedPass({ accountId, enabled, season, previous, syncAt }: {
  accountId: string | null; enabled: boolean; season: string; previous: string; syncAt: number | null;
}) {
  const [selected, setSelected] = useState(season);
  const [cosmeticTrack, setCosmeticTrack] = useState(false);
  const [tryOn, setTryOn] = useState<string | null>(null);
  const [result, setResult] = useState<{ season: string; value: RankedPassState } | null>(null);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const request = useRef(0);
  const claiming = useRef(false);
  useEffect(() => {
    if (!enabled || !accountId || claiming.current) return;
    let active = true;
    const version = ++request.current;
    void rankedPass(selected).then(value => {
      if (active && request.current === version) {
        setError('');
        setResult({ season: selected, value });
      }
    }, failure => {
      if (active && request.current === version) setError(errorText(failure));
    });
    return () => { active = false; };
  }, [accountId, enabled, selected, revision, syncAt]);

  const pass = result?.season === selected ? result.value : null;
  const unlocked = pass?.rewards.filter(reward => reward.xp <= pass.xp) ?? [];
  const ready = unlocked.filter(reward => !reward.claimed);
  const current = unlocked.at(-1);
  const next = pass?.rewards.find(reward => reward.xp > pass.xp);
  const track = pass?.rewards.filter(reward => (reward.tier > REWARD_TIERS) === cosmeticTrack);
  const claim = async () => {
    if (claiming.current || !ready.length) return;
    claiming.current = true;
    request.current++;
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const value = await rankedPass(selected, true);
      setResult({ season: selected, value });
      setMessage('Rewards collected in your vault.');
      void import('../cloud/sync').then(module => module.syncSoon(1_000));
    } catch (failure) { setError(errorText(failure)); }
    finally { claiming.current = false; setBusy(false); }
  };

  return <section className="arena-panel ranked-pass" aria-labelledby="ranked-pass-heading">
    <h2 id="ranked-pass-heading"><PixelIcon name="trophy" size={20} /> Ranked Pass</h2>
    <p>Win ranked games to earn XP for your free monthly pass. Finish all 30 reward tiers to open the cosmetic track.</p>
    <details>
      <summary>How to earn Ranked Pass XP</summary>
      <ul>
        <li>Clutch Calls win · 25 XP</li>
        <li>Ranked Hunt series win · 15 XP, plus 100 XP for winning the Hunt</li>
        <li>Daily Legend win · 75 XP</li>
        <li>Weekly Rebuild championship · 150 XP</li>
      </ul>
      <p>Pass XP is private and doesn’t affect the standings. You can still claim last month’s rewards.</p>
    </details>
    {!enabled ? <p>Online play is unavailable in this build.</p> : !accountId
      ? <button className="arena-gold" type="button" onClick={openSignIn}>Sign in to see your pass</button>
      : <>
        <label className="ranked-pass-season">Pass season <select value={selected} disabled={busy} onChange={event => {
          setSelected(event.target.value);
          setMessage('');
          setError('');
        }}>
          <option value={season}>{seasonLabel(season)}</option><option value={previous}>{seasonLabel(previous)}</option>
        </select></label>
        {error && <p role="alert">{error} <button className="arena-secondary" type="button" disabled={busy} onClick={() => {
          setError(''); setRevision(value => value + 1);
        }}>Try again</button></p>}
        {pass ? <>
          <div className="ranked-pass-progress">
            <p><strong>{pass.xp.toLocaleString()} Ranked Pass XP</strong> · Tier {current?.tier ?? 0} of 45</p>
            {next ? <>
              <progress aria-label={`XP toward tier ${next.tier}`} max={next.xp - (current?.xp ?? 0)} value={pass.xp - (current?.xp ?? 0)} />
              <small>{(next.xp - pass.xp).toLocaleString()} XP to tier {next.tier}</small>
            </> : <small>All tiers unlocked</small>}
          </div>
          <div className="ranked-season-actions ranked-pass-actions">
            <button className="arena-gold" type="button" disabled={busy || !ready.length} onClick={() => void claim()}>
              {busy ? 'Claiming…' : 'Claim available rewards'}
            </button>
            {ready.length > 0 && <small>{ready.length} ready to claim</small>}
          </div>
          {message && <p role="status">{message}</p>}
          <div className="ranked-tabs" role="group" aria-label="Pass tracks">
            <button className="arena-secondary" type="button" aria-pressed={!cosmeticTrack} onClick={() => setCosmeticTrack(false)}>Rewards · 1–30</button>
            <button className="arena-secondary" type="button" aria-pressed={cosmeticTrack} onClick={() => setCosmeticTrack(true)}>Cosmetics · 31–45</button>
          </div>
          {cosmeticTrack && <p>{(current?.tier ?? 0) >= REWARD_TIERS
            ? 'Equip your claimed cosmetics in the profile locker.'
            : 'Preview the After Hours collection. Reach tier 30 to start unlocking it.'}</p>}
          <ol className="ranked-pass-track" aria-label={cosmeticTrack ? 'Cosmetic tiers' : 'Reward tiers'} start={cosmeticTrack ? 31 : 1}>
            {track?.map(reward => <li key={reward.tier} className={pass.xp >= reward.xp ? 'is-unlocked' : ''}>
              <div className="ranked-pass-tier"><strong>Tier {reward.tier}</strong><small>{reward.xp.toLocaleString()} XP</small></div>
              {reward.cosmetic ? <CosmeticPreview id={reward.cosmetic} /> : <span>{describeReward(reward)}</span>}
              {reward.cosmetic && !reward.claimed && <button type="button" className="arena-secondary" aria-pressed={tryOn === reward.cosmetic} onClick={() => setTryOn(tryOn === reward.cosmetic ? null : reward.cosmetic)}>Try on</button>}
              {reward.cosmetic && tryOn === reward.cosmetic && <TryOn id={reward.cosmetic} onClose={() => setTryOn(null)} />}
              <small>{reward.claimed ? (reward.cosmetic ? 'Owned' : 'Claimed') : pass.xp >= reward.xp ? 'Ready to claim' : 'Locked'}</small>
            </li>)}
          </ol>
        </> : !error && <p role="status">Loading Ranked Pass…</p>}
      </>}
  </section>;
}
