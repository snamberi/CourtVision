import { useEffect, useState } from 'react';
import { useAccount } from '../../cloud/account';
import { giveToFund, loadFanFund } from '../../cloud/fanFund';
import { equip } from '../../profile/profile';
import { FUND_FIRST_MONTH, FUND_MAX, claimFund, fundAmounts, fundLook, fundMonthName, fundToClaim, type FanFund as Fund } from '../../relics/fanFund';
import { MyFramedAvatar } from '../AvatarFrame';
import { PageArt, Section } from '../page/SimplePage';
import type { ShopProps } from './shopParts';
import './fanFund.css';

/** A glass jar of coins, as full as the pot is. */
export function FundJar({ share }: { share: number }) {
  const rows = Math.round(Math.min(1, Math.max(0, share)) * 11);
  return <svg className="fund-jar" width="96" height="104" viewBox="0 0 48 52" shapeRendering="crispEdges" aria-hidden="true">
    <path d="M8 49h32v2H8z" fill="#05080e" opacity=".5" />
    <path d="M9 9h30v3h3v3h2v31h-3v3H7v-3H4V15h2v-3h3z" fill="#0b1626" /><path d="M10 11h28v2h3v3h1v29h-3v2H9v-2H6V16h1v-3h3z" fill="#1c3550" />
    {Array.from({ length: rows }, (_, r) => Array.from({ length: r > 9 ? 5 : 6 - (r % 2) }, (_, i) => {
      const x = (r > 9 ? 9.5 : 6) + (r % 2 && r <= 9 ? 3 : 0) + i * 6, y = 43 - r * 3;
      return <g key={`${r}-${i}`}><path d={`M${x} ${y}h6v4h-6z`} fill="#8a5a12" /><path d={`M${x} ${y}h6v3h-6z`} fill={(r + i) % 3 ? '#edbd49' : '#ffd166'} /><path d={`M${x + 1} ${y}h3v1h-3z`} fill="#fff3b5" /></g>;
    }))}
    <path d="M9 17h2v22H9zM12 17h1v8h-1z" fill="#d6f4ff" opacity=".45" /><path d="M38 20h1v22h-1z" fill="#d6f4ff" opacity=".2" />
    <path d="M8 3h32v7H8z" fill="#5c3a10" /><path d="M9 4h30v4H9z" fill="#b57a34" /><path d="M9 4h30v1H9z" fill="#dba85d" /><path d="M20 5h8v2h-8z" fill="#1b100b" />
    <path d="M13 26h22v10H13z" fill="#f4f0e6" /><path d="M13 26h22v1H13zM13 35h22v1H13z" fill="#c8102e" />
    <path d="M17.5 28.5h3v1h-3zM21.5 28.5h3v1h-3zM25.5 28.5h1v1h-1zM29.5 28.5h1v1h-1zM17.5 29.5h1v1h-1zM21.5 29.5h1v1h-1zM23.5 29.5h1v1h-1zM25.5 29.5h2v1h-2zM29.5 29.5h1v1h-1zM17.5 30.5h2v1h-2zM21.5 30.5h3v1h-3zM25.5 30.5h1v1h-1zM27.5 30.5h1v1h-1zM29.5 30.5h1v1h-1zM17.5 31.5h1v1h-1zM21.5 31.5h1v1h-1zM23.5 31.5h1v1h-1zM25.5 31.5h1v1h-1zM28.5 31.5h2v1h-2zM17.5 32.5h1v1h-1zM21.5 32.5h1v1h-1zM23.5 32.5h1v1h-1zM25.5 32.5h1v1h-1zM29.5 32.5h1v1h-1z" fill="#13213a" />
  </svg>;
}

/** The shared monthly pot. Shows nothing until the site's database has it. */
export function FanFund({ state, commit, busy }: ShopProps) {
  const account = useAccount();
  const [fund, setFund] = useState<Fund | null>(null), [amount, setAmount] = useState(100), [named, setNamed] = useState(false);
  const [sending, setSending] = useState(false), [error, setError] = useState(''), [thanks, setThanks] = useState(0), [worn, setWorn] = useState('');
  useEffect(() => {
    let live = true;
    void loadFanFund().then(f => { if (live) { setFund(f); if (f?.mine) setNamed(f.named); } }, () => { /* The rest of the shop still works. */ });
    return () => { live = false; };
  }, [account.userId]);
  if (!fund) return null;
  const look = fundLook(fund.month), open = fund.month >= FUND_FIRST_MONTH, full = fund.reached.includes(fund.month), month = fundMonthName(fund.month);
  if (!open) return <Section title="Fan fund" note="Opens January 1">
    <div className="fund pg-card"><FundJar share={0} /><div className="fund-copy"><b>One pot for every GM</b><p>Give coins together. When the pot is full, everyone gets the month's picture frame.</p></div><span className="fund-prize"><MyFramedAvatar frame={fundLook(FUND_FIRST_MONTH).id} size={64} /><small>January's frame</small></span></div>
  </Section>;
  const claim = fundToClaim(fund, state), amounts = fundAmounts(fund, state.coins), pick = amounts.includes(amount) ? amount : amounts[0];
  const give = async () => {
    if (!pick || sending) return;
    setSending(true); setError('');
    try { setFund(await giveToFund(pick, named)); setThanks(pick); }
    catch (e) { setError(e instanceof Error ? e.message : 'That didn\'t work. Try again.'); }
    finally { setSending(false); }
  };
  return <Section title="Fan fund" note={`Every GM, one pot · ${month}`}>
    <div className="fund pg-card">
      <FundJar share={fund.total / fund.goal} />
      <div className="fund-copy">
        <b>{full ? 'The pot is full!' : `${fund.total.toLocaleString()} of ${fund.goal.toLocaleString()} coins`}</b>
        <span className="fund-bar" role="progressbar" aria-label="How full the pot is" aria-valuemin={0} aria-valuemax={fund.goal} aria-valuenow={Math.min(fund.goal, fund.total)}><i style={{ width: `${Math.min(100, 100 * fund.total / fund.goal)}%` }} /></span>
        <p>{full ? `${fund.givers} GMs filled it with ${fund.total.toLocaleString()} coins. Everyone gets the ${look.name} frame.` : `When it's full, everyone gets the ${look.name} frame.${fund.givers ? ` ${fund.givers} ${fund.givers === 1 ? 'GM has' : 'GMs have'} given.` : ' Be the first to give.'}`}</p>
      </div>
      <span className="fund-prize"><MyFramedAvatar frame={look.id} size={64} /><small>{look.name}</small></span>
    </div>
    {claim.map(l => <div key={l.key} className="fund-claim pg-card"><MyFramedAvatar frame={l.id} size={48} /><span><b>{l.name}</b><small>The fans filled the pot, so it's yours.</small></span>
      <button className="arena-gold" disabled={busy} onClick={() => commit(s => claimFund(s, fund, l.key))}>Get it</button></div>)}
    {!claim.length && full && (state.cosmetics ?? []).includes(look.key) && <button className="arena-secondary" disabled={worn === look.id} onClick={() => { equip({ avatarFrame: look.id }); setWorn(look.id); }}>{worn === look.id ? 'Wearing it' : `Wear the ${look.name} frame`}</button>}
    {account.status !== 'signedIn' ? <p className="fund-note">Sign in to give coins to the pot.</p>
      : fund.mine >= FUND_MAX ? <p className="fund-note">You gave {FUND_MAX.toLocaleString()} coins, the most for one month. Thank you!</p>
      : !amounts.length ? <p className="fund-note">You need 100 coins to give.</p>
      : <div className="fund-give">
        <div className="fund-amounts" role="group" aria-label="How many coins to give">{amounts.map(n => <button key={n} className="arena-secondary" aria-pressed={n === pick} disabled={sending} onClick={() => { setAmount(n); setThanks(0); }}>{n.toLocaleString()}</button>)}</div>
        <label className="fund-name"><input type="checkbox" checked={named} disabled={sending} onChange={e => setNamed(e.target.checked)} /> Put my name on the plaque</label>
        <button className="arena-gold" disabled={busy || sending} onClick={() => void give()}><PageArt name="coin" /> {sending ? 'Giving…' : `Give ${pick.toLocaleString()} coins`}</button>
      </div>}
    <p className="fund-note" role="status">{error || (thanks ? `Thank you! You've given ${fund.mine.toLocaleString()} this month.` : fund.mine && fund.mine < FUND_MAX ? `You've given ${fund.mine.toLocaleString()} this month, up to ${FUND_MAX.toLocaleString()}. Gifts can't be taken back.` : fund.mine ? '' : 'Gifts can\'t be taken back.')}</p>
    {fund.plaque.length > 0 && <div className="fund-plaque"><b>{month}'s givers</b><p>{fund.plaque.map(n => `@${n}`).join(' · ')}</p></div>}
  </Section>;
}
