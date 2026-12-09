import { useEffect, useRef, useState } from 'react';
import { supa } from '../cloud/account';
import { DevRewardSchedule } from './DevRewardSchedule';
import { devRewardsCommand, getDeveloperTitle, type BoostKind, type PlayerBoost } from '../cloud/devRewards';

interface Target { id: string; username: string | null }
const message = (error: unknown) => error instanceof Error ? error.message : 'The request failed. Try again.';

export function DeveloperTitleEditor({ player }: { player: Target }) {
  const [saved, setSaved] = useState<string | null>(null);
  const [value, setValue] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void getDeveloperTitle(player.id).then(title => {
      if (!alive) return;
      setSaved(title);
      setValue(title ?? '');
    }).catch(error => { if (alive) setStatus(message(error)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [player.id]);

  async function save(title: string) {
    setBusy(true);
    setStatus('');
    try {
      const result = await devRewardsCommand<{ title: string | null }>('title', { target: player.id, title });
      setSaved(result.title);
      setValue(result.title ?? '');
      setStatus(result.title ? 'Title saved. The player will receive an alert.' : 'Title removed.');
    } catch (error) { setStatus(message(error)); }
    finally { setBusy(false); }
  }

  return <form onSubmit={event => { event.preventDefault(); void save(value.trim()); }}>
    <fieldset disabled={loading || busy}>
      <legend>Custom profile title</legend>
      <label>Title for {player.username ? `@${player.username}` : 'this player'}<input maxLength={120} value={value} onChange={event => setValue(event.target.value)} /></label>
      <div className="cvd-formrow">
        <button className="cvd-primary" disabled={!value.trim() || value.trim() === saved}>Save title</button>
        <button type="button" disabled={!saved} onClick={() => void save('')}>Remove title</button>
      </div>
    </fieldset>
    <p role="status">{loading ? 'Loading title…' : status}</p>
  </form>;
}

const confirmation = 'DELETE PENDING GIFTS';
interface GiftReview { count: number; cutoff: string }

export function PendingGiftCleanup({ changed }: { changed: () => void }) {
  const [review, setReview] = useState<GiftReview | null>(null);
  const [phrase, setPhrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  async function reviewGifts() {
    setBusy(true);
    setStatus('');
    try { setReview(await devRewardsCommand<GiftReview>('pending_gifts')); }
    catch (error) { setStatus(message(error)); }
    finally { setBusy(false); }
  }
  async function removeGifts() {
    if (!review?.count || phrase !== confirmation || busy) return;
    setBusy(true);
    setStatus('');
    try {
      const result = await devRewardsCommand<{ deleted: number }>('delete_pending_gifts', { cutoff: review.cutoff, confirm: phrase });
      setReview(null);
      setPhrase('');
      setStatus(`Deleted ${result.deleted.toLocaleString()} pending gifts.`);
      changed();
    } catch (error) {
      setStatus(message(error));
      setReview(null);
      setPhrase('');
    } finally { setBusy(false); }
  }

  return <section className="cvd-panel">
    <h2>Pending gift cleanup</h2>
    <p>Remove waiting gifts across all accounts, including friend gifts and giveaways. Already collected rewards stay in players’ vaults.</p>
    {review ? <form onSubmit={event => { event.preventDefault(); void removeGifts(); }}>
      <p>{review.count ? `${review.count.toLocaleString()} pending gifts at review time. Gifts sent after this review stay in the queue.` : 'There are no pending gifts.'}</p>
      {review.count > 0 && <label>Type {confirmation} to confirm<input autoComplete="off" value={phrase} onChange={event => setPhrase(event.target.value)} disabled={busy} /></label>}
      <div className="cvd-formrow">
        {review.count > 0 && <button className="cvd-danger" disabled={busy || phrase !== confirmation}>Delete all pending gifts</button>}
        <button type="button" disabled={busy} onClick={() => { setReview(null); setPhrase(''); }}>{review.count ? 'Cancel' : 'Close'}</button>
      </div>
    </form> : <button className="cvd-danger" disabled={busy} onClick={() => void reviewGifts()}>{busy ? 'Checking…' : 'Review pending gifts'}</button>}
    <p role="status">{status}</p>
  </section>;
}

const boostOptions: Record<BoostKind, { name: string; description: string }> = {
  luck: { name: 'Lucky Streak', description: 'Extra luck on eligible solo runs and Career wheel rolls.' },
  ovr: { name: 'Spin Power', description: 'Add OVR to players pulled in solo modes and boost Career wheel rolls.' },
  respin: { name: 'Eternal Spin', description: 'Start a new Career wheel run with an extra respin.' },
  comeback: { name: 'Second Wind', description: 'Start a new solo League Hunt with an extra life.' },
  extra_pick: { name: 'Extra Pick', description: 'Get another draft reroll in solo 82–0.' },
  shield: { name: 'Iron Will', description: 'Start a new solo Survival run with an extra shield.' },
};
const presets: { name: string; kind: BoostKind; amount: number; minutes: string }[] = [
  { name: 'Lucky Hour', kind: 'luck', amount: 500, minutes: '60' },
  { name: 'Overtime Power', kind: 'ovr', amount: 25, minutes: '15' },
  { name: 'Second Chance Weekend', kind: 'comeback', amount: 1, minutes: '2880' },
];
type ActiveBoost = PlayerBoost & { id: string; target: string | null; username: string | null };
function describeBoost(grant: Pick<PlayerBoost, 'kind' | 'amount'>) {
  const name = boostOptions[grant.kind].name;
  if (grant.kind === 'luck') return `${name} +${grant.amount.toLocaleString()}%`;
  if (grant.kind === 'ovr') return `${name} +${grant.amount} OVR`;
  return name;
}

export function DeveloperBoostTools({ changed }: { changed: () => void }) {
  const [community, setCommunity] = useState(false);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<Target[]>([]);
  const [target, setTarget] = useState<Target | null>(null);
  const [kind, setKind] = useState<BoostKind>('luck');
  const [amount, setAmount] = useState('500');
  const [duration, setDuration] = useState('60');
  const [customMinutes, setCustomMinutes] = useState('120');
  const [headline, setHeadline] = useState('');
  const [body, setBody] = useState('');
  const [boosts, setBoosts] = useState<ActiveBoost[]>([]);
  const [status, setStatus] = useState('');
  const [listError, setListError] = useState('');
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const requestIds = useRef(new Map<string, string>());

  async function refresh() {
    try {
      setBoosts(await devRewardsCommand<ActiveBoost[]>('boosts'));
      setListError('');
    } catch (error) { setListError(message(error)); }
  }
  useEffect(() => { void refresh(); }, []);

  async function search() {
    setSearching(true);
    setStatus('');
    setMatches([]);
    setTarget(null);
    try {
      const client = await supa();
      const { data, error } = await client.rpc('cv_dev_players', { q: query.trim(), page_no: 0 });
      if (error) throw new Error(error.message);
      const rows = (data.rows as (Target & { banned: boolean })[]).filter(row => !row.banned && row.username);
      setMatches(rows);
      if (!rows.length) setStatus('No accounts found.');
    } catch (error) { setStatus(message(error)); }
    finally { setSearching(false); }
  }

  async function send(operation: 'boost' | 'announcement' | 'revoke_boost', payload: Record<string, unknown>, success: string) {
    setBusy(true);
    setStatus('');
    const signature = JSON.stringify([operation, payload]);
    const id = requestIds.current.get(signature) ?? crypto.randomUUID();
    requestIds.current.set(signature, id);
    try {
      await devRewardsCommand(operation, { id, ...payload });
      requestIds.current.delete(signature);
      setStatus(success);
      if (operation === 'announcement') { setHeadline(''); setBody(''); }
      else await refresh();
      changed();
    } catch (error) { setStatus(message(error)); }
    finally { setBusy(false); }
  }

  const recipient = community ? 'the whole community' : target?.username ? `@${target.username}` : '';
  const targetId = community ? null : target?.id;
  const numeric = kind === 'luck' || kind === 'ovr';
  const quantity = numeric ? Number(amount) : 1;
  const max = kind === 'luck' ? 100_000_000 : 100;
  const minutes = duration === 'permanent' ? null : Number(duration === 'custom' ? customMinutes : duration);
  const validDuration = minutes === null || (Number.isInteger(minutes) && minutes >= 1 && minutes <= 43_200);

  return <section className="cvd-panel">
    <h2>Player and community boosts</h2>
    <p>Boost new solo runs and send a full-screen alert. When boosts overlap, the strongest grant for each ability applies.</p>
    <fieldset disabled={busy}>
      <legend>Audience</legend>
      <div className="cvd-formrow" role="group" aria-label="Boost and announcement audience">
        <button type="button" aria-pressed={!community} className={!community ? 'cvd-primary' : ''} onClick={() => setCommunity(false)}>One player</button>
        <button type="button" aria-pressed={community} className={community ? 'cvd-primary' : ''} onClick={() => setCommunity(true)}>Whole community</button>
      </div>
      {!community && <form className="cvd-formrow" onSubmit={event => { event.preventDefault(); void search(); }}>
        <input aria-label="Find a player" placeholder="Search player name" value={query} onChange={event => setQuery(event.target.value)} />
        <button disabled={searching || !query.trim()}>{searching ? 'Searching…' : 'Search'}</button>
      </form>}
      {!community && matches.length > 0 && <label>Player<select value={target?.id ?? ''} onChange={event => setTarget(matches.find(row => row.id === event.target.value) ?? null)}>
        <option value="">Choose a player</option>
        {matches.map(row => <option value={row.id} key={row.id}>@{row.username}</option>)}
      </select></label>}
      {!community && target && <p>Selected <strong>@{target.username}</strong> <button type="button" onClick={() => setTarget(null)}>Clear</button></p>}
    </fieldset>
    <DevRewardSchedule target={targetId} recipient={recipient} changed={changed} />
    <form onSubmit={event => {
      event.preventDefault();
      const label = describeBoost({ kind, amount: quantity });
      if (recipient && validDuration && window.confirm(`Grant ${label} to ${recipient}${minutes === null ? ' permanently' : ` for ${minutes.toLocaleString()} minutes`}? Players will receive an alert.`)) {
        void send('boost', { target: targetId, kind, amount: quantity, minutes }, `${label} granted to ${recipient}.`);
      }
    }}>
      <fieldset disabled={busy}>
        <legend>Grant a boost</legend>
        <div className="cvd-chips">{presets.map(preset => <button type="button" key={preset.name} onClick={() => {
          setKind(preset.kind); setAmount(String(preset.amount));
          const custom = preset.minutes === '2880';
          setDuration(custom ? 'custom' : preset.minutes);
          if (custom) setCustomMinutes(preset.minutes);
        }}>{preset.name}</button>)}</div>
        <label>Ability<select value={kind} onChange={event => {
          const next = event.target.value as BoostKind;
          setKind(next); setAmount(next === 'ovr' ? '15' : '500');
        }}>{Object.entries(boostOptions).map(([id, ability]) => <option key={id} value={id}>{ability.name}</option>)}</select></label>
        <p>{boostOptions[kind].description}</p>
        {numeric && <label>{kind === 'luck' ? 'Extra luck (%)' : 'Extra OVR'}<input type="number" min={1} max={max} step={1} required value={amount} onChange={event => setAmount(event.target.value)} /></label>}
        <label>Duration<select value={duration} onChange={event => setDuration(event.target.value)}>
          <option value="15">15 minutes</option><option value="60">1 hour</option>
          <option value="1440">24 hours</option><option value="10080">7 days</option>
          <option value="custom">Custom duration</option><option value="permanent">Permanent</option>
        </select></label>
        {duration === 'custom' && <label>Minutes (up to 30 days)<input type="number" min={1} max={43200} step={1} required value={customMinutes} onChange={event => setCustomMinutes(event.target.value)} /></label>}
        <button className="cvd-primary" disabled={!recipient || !validDuration || !Number.isInteger(quantity) || quantity < 1 || quantity > max}>Review &amp; grant boost</button>
      </fieldset>
    </form>
    <form onSubmit={event => {
      event.preventDefault();
      if (recipient && headline.trim() && body.trim() && window.confirm(`Send “${headline.trim()}” to ${recipient} as a full-screen alert?`)) {
        void send('announcement', { target: targetId, title: headline.trim(), body: body.trim() }, `Announcement sent to ${recipient}.`);
      }
    }}>
      <fieldset disabled={busy}>
        <legend>Developer announcement</legend>
        <label>Headline<input required maxLength={120} value={headline} onChange={event => setHeadline(event.target.value)} /></label>
        <label>Message<textarea required maxLength={600} value={body} onChange={event => setBody(event.target.value)} /></label>
        <button className="cvd-primary" disabled={!recipient || !headline.trim() || !body.trim()}>Review &amp; send announcement</button>
      </fieldset>
    </form>
    <p role="status">{status}</p>
    <h3>Active boosts</h3>
    <button type="button" disabled={busy} onClick={() => void refresh()}>Refresh boosts</button>
    {listError && <p role="alert">{listError}</p>}
    {!boosts.length && !listError && <p>No active boosts.</p>}
    {boosts.length > 0 && <div className="cvd-tablewrap"><table><thead><tr><th>Ability</th><th>Audience</th><th>Expires</th><th>Action</th></tr></thead>
      <tbody>{boosts.map(boost => <tr key={boost.id}>
        <td>{describeBoost(boost)}</td><td>{boost.target ? boost.username ? `@${boost.username}` : 'One account' : 'Whole community'}</td>
        <td>{boost.expires_at ? new Date(boost.expires_at).toLocaleString() : 'Permanent'}</td>
        <td><button type="button" className="cvd-danger" disabled={busy} onClick={() => {
          if (window.confirm(`End ${describeBoost(boost)}?`)) void send('revoke_boost', { id: boost.id }, 'Boost ended.');
        }}>End boost</button></td>
      </tr>)}</tbody></table></div>}
  </section>;
}
