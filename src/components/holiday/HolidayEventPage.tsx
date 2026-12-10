import '../extrasRooms.css';
import { HolidayScene, holidayColors, useHolidaySchedule } from './HolidayScene';
import { EventCalendar } from '../qol/EventCalendar';
import { ActiveRewardMultipliers } from '../cloud/DeveloperRewards';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { PixelIcon } from '../PixelIcon';
import { UserAvatar, useAvatar } from '../UserAvatar';
import { FramedAvatar } from '../AvatarFrame';
import { ProfileIcon } from '../ProfileIcon';
import { daysLeft, eventCoins, loadHoliday, HOLIDAY_EVENT, FINISH_COINS, WIN_COINS, type HolidayId, type HolidayRun } from '../../retention/holiday';
import { piecesFor, type EventPiece } from '../../retention/holidayShop';
import { buyEventPiece, buyEventKey, EVENT_KEY_COST } from '../../retention/holidayBuy';
import { loadRelics, saveRelics, spinEventRelic, eventKeysLeft, SECRET_BY_ID, RELIC_BY_ID, RELIC_RARITY, RELICS_EVENT, type SpinResult } from '../../relics/relics';
import { RelicArt } from '../relics/RelicArt';
import { THEME_BY_ID } from '../../theme/themes';
import { burst } from '../../fx/effects';
import '../hunt/hunt.css';

function Preview({ piece }: { piece: EventPiece }) {
  const { look, team } = useAvatar();
  switch (piece.kind) {
    case 'avatar': return <UserAvatar look={{ ...look, [piece.category!]: piece.id }} team={team} size={72} title={piece.name} />;
    case 'frame': return <FramedAvatar look={look} team={team} frame={piece.id} size={72} title={piece.name} />;
    case 'icon': return <ProfileIcon id={piece.id} size={48} title={piece.name} />;
    case 'color': case 'titleColor': return <span className="holiday-swatch anim-flow" style={{ background: piece.css, backgroundSize: '200% 100%' }} />;
    case 'title': return <b className="holiday-title">“{piece.name}”</b>;
    case 'theme': { const p = THEME_BY_ID.get(piece.id as never)?.preview; return p ? <span className="holiday-theme" style={{ background: p.bg, border: `2px solid ${p.line}` }}><i style={{ background: p.panel }} /><i style={{ background: p.accent }} /><i style={{ background: p.hi }} /></span> : null; }
  }
}

export function HolidayEventPage({ selected, onSelect, onExit, onCloset }: {
  selected: HolidayId | null;
  onSelect: (id: HolidayId) => void;
  onExit: () => void;
  onCloset: () => void;
}) {
  const { events, now } = useHolidaySchedule();
  const run = selected ? events.find(entry => entry.holiday.id === selected) : events[0];
  return <main className="hunt extras-room holiday">
    <header className="holiday-toolbar">
      <button className="hunt-exit" onClick={onExit}><PixelIcon name="exit" size={16} /> Main Menu</button>
      <button className="relic-switch" onClick={onCloset}><PixelIcon name="team" size={16} /> Closet</button>
    </header>
    {events.length > 1 || (!run && events.length === 1) ? <nav aria-label="Live events" className="holiday-event-tabs">
      {events.map(entry => <button type="button" key={entry.key} aria-pressed={entry.key === run?.key}
        onClick={() => onSelect(entry.holiday.id)}>{entry.holiday.name}</button>)}
    </nav> : null}
    {run ? <LiveHoliday key={run.key} run={run} left={daysLeft(run, now)} onCloset={onCloset} />
      : <section className="holiday-empty"><h1>{selected ? 'This event is closed' : 'No live events'}</h1><EventCalendar /></section>}
    {run && <details className="holiday-calendar"><summary>Event calendar</summary><EventCalendar /></details>}
  </main>;
}

function LiveHoliday({ run, left, onCloset }: { run: HolidayRun; left: number; onCloset: () => void }) {
  const [coins, setCoins] = useState(() => eventCoins(loadHoliday(), run.key));
  const [owned, setOwned] = useState(() => loadRelics().cosmetics ?? []);
  const [keys, setKeys] = useState(() => eventKeysLeft(loadRelics(), run.key));
  const [note, setNote] = useState<string | null>(null);
  const [shopFilter, setShopFilter] = useState('all');
  useEffect(() => {
    const sync = () => {
      const relics = loadRelics();
      setKeys(eventKeysLeft(relics, run.key));
      setCoins(eventCoins(loadHoliday(), run.key));
      setOwned(relics.cosmetics ?? []);
    };
    sync();
    window.addEventListener(HOLIDAY_EVENT, sync); window.addEventListener(RELICS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(HOLIDAY_EVENT, sync); window.removeEventListener(RELICS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [run.key]);
  const h = run.holiday, pieces = piecesFor(h.id);
  const shownPieces = pieces.filter(piece => shopFilter === 'all' || owned.includes(piece.key) === (shopFilter === 'owned'));
  const buy = (p: EventPiece, el: HTMLElement) => {
    const r = buyEventPiece(p.key);
    if (r === 'ok') { setNote(`${p.name} is yours. Wear it from the Closet.`); burst(el, { colors: [h.colors.accent, h.colors.glow, '#ffffff'], count: 24, power: 4 }); }
    else setNote(r === 'coins' ? `Not enough ${h.coins} yet.` : r === 'owned' ? 'You already have it.' : 'The event is over.');
  };
  return <div className="holiday-content" data-holiday={h.id} style={holidayColors(h)}>
    <section className="holiday-hero">
      <HolidayScene id={h.id} />
      <div className="holiday-hero-copy">
        <span className="holiday-tag"><i />Live event · {left} {left === 1 ? 'day' : 'days'} left</span>
        <h1>{h.name}</h1>
        <p>Ends <time dateTime={run.end.toISOString()}>{run.end.toLocaleString()}</time></p>
        <p>{h.blurb}</p>
        <ActiveRewardMultipliers eventKey={run.key} />
        <div className="holiday-coins"><b>{coins.toLocaleString()}</b> {h.coins}</div>
      </div>
    </section>
    <div className="holiday-overview">
      <EventSpin run={run} coins={coins} keys={keys} />
      <section className="holiday-panel" aria-labelledby="holiday-earn-heading">
        <h2 id="holiday-earn-heading">Earn {h.coins}</h2>
        <ul className="holiday-earn">
          <li><span>Finish a game</span><b>+{FINISH_COINS}</b></li>
          <li><span>Win a game</span><b>+{WIN_COINS}</b></li>
          <li><span>Every 10 minutes of active play</span><b>+1</b></li>
          <li><span>Each full hour of active play</span><b>+20 bonus</b></li>
        </ul>
        <p>Franchise, Your Career, and Story earn 50% more from active play. The timer runs while you’re playing in a focused tab.</p>
      </section>
    </div>
    {pieces.length > 0 && <section className="holiday-panel" aria-labelledby="holiday-shop-heading">
      <h2 id="holiday-shop-heading">{h.id === 'halloween' ? 'Spooky Shop' : 'Holiday Shop'}</h2>
      <p>Shop while the event is live. Every cosmetic you unlock stays in your Closet.</p>
      {note && <p className="relic-note" role="status">{note}</p>}
      <label>Items <select value={shopFilter} onChange={event => setShopFilter(event.target.value)}>
        <option value="all">All</option><option value="owned">Owned</option><option value="unowned">Unowned</option>
      </select></label>
      {!shownPieces.length && <p>No items match this filter.</p>}
      <div className="holiday-grid">{shownPieces.map(p => { const have = owned.includes(p.key); return <article key={p.key} className={`holiday-item ${have ? 'owned' : ''}`}>
        <div className="holiday-preview"><Preview piece={p} /></div>
        <b>{p.name}</b><small>{p.label}</small>
        {have ? <button onClick={onCloset}><PixelIcon name="check" size={12} /> Owned · wear it</button>
          : <button className="primary" disabled={coins < p.price} onClick={e => buy(p, e.currentTarget)}>{p.price} {h.coins}</button>}
      </article>; })}</div>
    </section>}
  </div>;
}

const spinDuration = 1100;

function EventSpin({ run, coins, keys }: { run: HolidayRun; coins: number; keys: number }) {
  const { holiday: h } = run;
  const [spinning, setSpinning] = useState(false);
  const [reward, setReward] = useState<SpinResult | null>(null);
  const [notice, setNotice] = useState('');
  const timer = useRef<number>(undefined);
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function spin() {
    if (timer.current !== undefined) return;
    const rolled = spinEventRelic(loadRelics(), h.id);
    if (!rolled) { setNotice('No key available, or the event has ended.'); return; }
    saveRelics(rolled.state);
    setReward(null);
    setNotice('');
    const reveal = () => {
      timer.current = undefined;
      setSpinning(false);
      setReward(rolled.result);
      const rare = ['secret', 'mythic', 'legendary'].includes(rolled.result.rarity);
      burst(stage.current, { colors: [h.colors.accent, h.colors.glow, '#ffffff'], count: rare ? 70 : 28, power: rare ? 7 : 4, kind: rare ? 'confetti' : 'sparks' });
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.matches('.reduce-motion, .lite')) {
      reveal();
      return;
    }
    setSpinning(true);
    timer.current = window.setTimeout(reveal, spinDuration);
  }

  const rewardName = reward && (reward.kind === 'secret' ? SECRET_BY_ID.get(reward.id as never)?.name : RELIC_BY_ID.get(reward.id)?.name);
  return <section className="holiday-panel holiday-spin" aria-labelledby="event-spin-heading">
    <div ref={stage} className="holiday-spin-stage" data-phase={spinning ? 'spinning' : reward ? 'revealed' : 'ready'}
      style={{ '--hol-spin-duration': `${spinDuration}ms` } as CSSProperties}>
      <span className="holiday-spin-ring" aria-hidden="true" />
      <RelicArt id={reward?.id} size={84} />
    </div>
    <div className="holiday-spin-copy">
      <h2 id="event-spin-heading">{h.keyName} spin</h2>
      <p><b>{keys} {keys === 1 ? 'key' : 'keys'} available</b> · 2× luck</p>
      <p className="holiday-result" role="status">{spinning ? 'Spinning…' : notice || (reward && rewardName
        ? `${rewardName} · ${reward.rarity === 'secret' ? 'Secret' : RELIC_RARITY[reward.rarity].name}${reward.duplicate ? ` · Duplicate (+${reward.coins} Relic Coins)` : ''}` : '')}</p>
      <div className="holiday-spin-actions">
        <button type="button" className="primary" disabled={spinning || keys === 0} onClick={spin}>Use {h.keyName}</button>
        <button type="button" disabled={spinning || coins < EVENT_KEY_COST} onClick={() => setNotice(buyEventKey(h.id) === 'ok'
          ? `${h.keyName} added.` : 'Unable to buy. Check your currency or the event dates.')}>Buy key · {EVENT_KEY_COST} {h.coins}</button>
        {coins < EVENT_KEY_COST && <small>{EVENT_KEY_COST - coins} more {h.coins} needed for a key.</small>}
      </div>
      <details><summary>Spin odds and carryover</summary>
        <p>Twice the normal chance for each non-common rarity and Secret unlock. Common fills the remaining odds. Mission relics cannot drop. Pity guarantees still apply.</p>
        <p>Unused keys and currency carry over to the next time this event runs.</p>
      </details>
    </div>
  </section>;
}
