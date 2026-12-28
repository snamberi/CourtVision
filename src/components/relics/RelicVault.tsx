import { useEffect, useRef, useState } from 'react';
import {
  premiumSpinMany, loadRelics, saveRelics, ultraLuckySpin, spinRelic, spinMany, luckySpin, freeLuckySpin, relicOfWeek, weeklyLuck, totalLuck, WEEKLY_BOOST, refreshShop,
  collectionProgress, collectDailyCoins, slotCount, RELIC_BY_ID, RELIC_RARITY, RARITY_ORDER, SECRET_CHANCE, PITY, LUCKY_PITY, BASE_SLOTS, EXTRA_SLOTS,
  DAILY_COINS, RELICS_EVENT, RELICS_FOCUS_KEY, SHOP_SEEN_KEY, SPIN_PRICE, LUCKY_SPIN_PRICE, STACK_MAX, STACK_LUCK, MAX_SLOTS, relicPower, discounted,
  type RelicState, type SpinResult, refreshCosmeticShop } from '../../relics/relics';
import { claimAchievementSpins, runCoins } from '../../relics/rewards';
import { SECRET_COSMETIC_CHANCE } from '../../relics/secretCosmetics';
import { SHOP_COSMETIC_WEIGHTS } from '../../relics/shopCosmetics';
import { weeklyEvent } from '../../retention/weeklyEvent';
import { petDiscount, PETS_EVENT } from '../../profile/pets';
import { totalXp, levelFor } from '../../profile/profile';
import { SectionLinks } from '../menu/SectionLinks';
import { Fold, Folds, PageArt, PageBanner, Wallet } from '../page/SimplePage';
import { PagePins } from '../qol/PagePins';
import { RelicArt } from './RelicArt';
import { RelicCollection, RelicSheet, type Commit } from './RelicCollection';
import { RelicShop } from './RelicShop';
import { SecretCosmeticFound } from './SecretCosmetics';
import { BigReveal, SpinStage } from './SpinStage';
import { fmtLuck, isBig, pct, plural, rank, reduceMotion, shopChangesAt, shownLuck } from './relicText';
import '../extrasRooms.css';
import './relics.css';
import './vault.css';

type Tab = 'spin' | 'mine' | 'shop';
const TABS = [{ id: 'spin', label: 'Spin' }, { id: 'mine', label: 'My relics' }, { id: 'shop', label: 'Shop' }] as const;
/** Coming from the shop straight to My relics: the vault is opened fresh, so it's told where to land. */
const landing = (): Tab => { try { return sessionStorage.getItem(RELICS_FOCUS_KEY) === 'mine' ? 'mine' : 'spin'; } catch { return 'spin'; } };

/**
 * The relics pages. Spin: open spins and see what you got. My relics: your slots and what you own. Shop (its own
 * address, #/shop): spend coins and gems. Each opens with one thing to press; the rest is folded away.
 */
export function RelicVault({ onExit, view = 'vault', onSwitch }: { onExit: () => void; view?: 'vault' | 'shop'; onSwitch?: () => void }) {
  const [tab, setTab] = useState<Tab>(() => (view === 'shop' ? 'shop' : landing()));
  const shop = view === 'shop';
  const [compact, setCompact] = useState(() => { try { return localStorage.getItem('cv-compact-inventory') === '1'; } catch { return false; } });
  // Today's shop is rolled, and the daily coins paid, on the first visit of the day.
  const [state, setState] = useState<RelicState>(() => { const s = loadRelics(), r = refreshCosmeticShop(collectDailyCoins(refreshShop(s)), SHOP_COSMETIC_WEIGHTS); if (r !== s) saveRelics(r); return r; });
  const [result, setResult] = useState<SpinResult | null>(null);
  const [batch, setBatch] = useState<SpinResult[] | null>(null);
  const [big, setBig] = useState<SpinResult | null>(null);
  const [rolling, setRolling] = useState(false);
  const [secretLook, setSecretLook] = useState<string | null>(null);
  const [claimed, setClaimed] = useState(0);
  // The pet with you can cut relic prices (its second ability).
  const [discount, setDiscount] = useState(() => petDiscount(levelFor(totalXp()).level));
  useEffect(() => { const on = () => setDiscount(petDiscount(levelFor(totalXp()).level)); window.addEventListener(PETS_EVENT, on); return () => window.removeEventListener(PETS_EVENT, on); }, []);
  const timer = useRef<number | undefined>(undefined), top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    claimAchievementSpins().then(n => { if (live && n) { setClaimed(n); setState(loadRelics()); } }, () => {});
    const on = () => setState(loadRelics());
    window.addEventListener(RELICS_EVENT, on);
    if (shop) try { localStorage.setItem(SHOP_SEEN_KEY, new Date().toISOString().slice(0, 10)); } catch { /* storage blocked */ }
    try { sessionStorage.removeItem(RELICS_FOCUS_KEY); } catch { /* storage blocked */ }
    return () => { live = false; window.removeEventListener(RELICS_EVENT, on); window.clearTimeout(timer.current); };
  }, [shop]);

  /** Saves a purchase or upgrade made on the latest stored state. */
  const commit: Commit = fn => { const next = fn(loadRelics()); if (next) { saveRelics(next); setState(next); } };
  const show = (all: SpinResult[]) => {
    const best = [...all].sort((a, b) => rank(b) - rank(a))[0];
    if (!compact && best && isBig(best)) setBig(best);
    const look = all.find(r => r.cosmetic)?.cosmetic;
    if (look) setSecretLook(look);
  };
  const roll = (next: RelicState, wait: number, land: () => void) => {
    saveRelics(next);
    setResult(null); setBatch(null);
    setRolling(true);
    // In the shop the stage opens above the shelves: bring it into view.
    if (shop) top.current?.scrollIntoView?.({ block: 'start', behavior: reduceMotion() ? 'auto' : 'smooth' });
    timer.current = window.setTimeout(() => { setState(next); setRolling(false); land(); }, (compact || reduceMotion()) ? 0 : wait);
  };
  const spin = (lucky: boolean | 'free' = false) => {
    if (rolling) return;
    const out = lucky === 'free' ? freeLuckySpin(loadRelics()) : lucky ? luckySpin(loadRelics(), Math.random, discount) : spinRelic(loadRelics());
    if (!out) return;
    // The Double Relics event opens two relics a spin: both show, the better one gets the big moment.
    const all = out.bonus ? [out.result, out.bonus] : [out.result];
    roll(out.state, 900, () => { if (out.bonus) setBatch(all); else setResult(out.result); show(all); });
  };
  /** Opens up to ten spins at once. */
  const spinAll = (kind?: 'lucky' | 'ultra' | 'free') => {
    if (rolling) return;
    const out = kind ? premiumSpinMany(loadRelics(), kind, discount) : spinMany(loadRelics(), 10);
    if (!out?.results.length) return;
    roll(out.state, 1100, () => { setBatch(out.results); show(out.results); });
  };
  const ultra = () => {
    if (rolling) return;
    const out = ultraLuckySpin(loadRelics());
    if (!out) return;
    roll(out.state, 900, () => { setResult(out.result); show([out.result]); });
  };
  const go = (next: Tab) => {
    if (next === tab) return;
    if (next === 'shop' || tab === 'shop') { if (next === 'mine') try { sessionStorage.setItem(RELICS_FOCUS_KEY, 'mine'); } catch { /* storage blocked */ } onSwitch?.(); }
    else setTab(next);
  };

  const luck = totalLuck(state), prog = collectionProgress(state), gems = state.gems ?? 0;
  const coins = { art: 'coin', name: 'coins', value: state.coins.toLocaleString() }, gem = { art: 'gem', name: 'gems', value: gems.toLocaleString() };
  return <div ref={top} className={`extras-room relic-vault ${compact ? 'compact-inventory' : ''}`}>
    {tab === 'spin' ? <PageBanner art="page-vault" title="Relic Vault" line="Spin for relics. They add luck to your games." onBack={onExit} />
      : tab === 'mine' ? <PageBanner art="page-shelf" title="My relics" line={`${prog.owned} of ${prog.total} found. Press one to use or upgrade it.`} onBack={onExit} />
      : <PageBanner art="page-shop" title="Relic Shop" line={`New deals every day at ${shopChangesAt()}.`} onBack={onExit} />}
    <SectionLinks label="Relic sections" options={onSwitch ? TABS : TABS.filter(t => (shop ? t.id === 'shop' : t.id !== 'shop'))} current={tab} onSelect={go} />
    {tab !== 'mine' && <Wallet label="What you have" items={[...(tab === 'shop' ? [{ art: 'icon-ticket', name: state.spins === 1 ? 'spin' : 'spins', value: state.spins.toLocaleString() }] : []), coins, gem,
      ...(tab === 'spin' ? [{ art: 'collection', name: 'relics', value: `${prog.owned}/${prog.total}` }] : [])]} />}
    {claimed > 0 && <p className="vault-note" role="status">Your achievements earned {plural(claimed, 'Relic Spin')}.</p>}

    {tab === 'spin' && <SpinTab state={state} commit={commit} luck={luck} discount={discount} rolling={rolling} result={result} batch={batch} onSpin={spin} onSpinAll={spinAll} onMine={() => go('mine')} onShop={onSwitch && (() => go('shop'))}
      compact={compact} onCompact={on => { setCompact(on); try { localStorage.setItem('cv-compact-inventory', on ? '1' : '0'); } catch { /* session only */ } }} />}
    {tab === 'mine' && <RelicCollection state={state} commit={commit} discount={discount} luck={luck} busy={rolling} onShop={onSwitch && (() => go('shop'))}
      onFused={r => { setState(loadRelics()); setBatch(null); setResult(r); if (!compact && isBig(r)) setBig(r); }} />}
    {tab === 'shop' && <>
      {(rolling || result || batch) && <SpinStage rolling={rolling} result={result} batch={batch} idle={null} />}
      <RelicShop state={state} commit={commit} busy={rolling} discount={discount} onSpin={kind => (kind === 'lucky' ? spin(true) : kind === 'ultra' ? ultra() : spinAll(kind === 'lucky10' ? 'lucky' : 'ultra'))} />
    </>}

    {big ? <BigReveal result={big} onClose={() => setBig(null)} /> : secretLook && <SecretCosmeticFound keyId={secretLook} onClose={() => setSecretLook(null)} />}
    <div className="pg-foot"><PagePins /></div>
  </div>;
}

function SpinTab({ state, commit, luck, discount, rolling, result, batch, onSpin, onSpinAll, onMine, onShop, compact, onCompact }: {
  state: RelicState; commit: Commit; luck: number; discount: number; rolling: boolean; result: SpinResult | null; batch: SpinResult[] | null;
  onSpin: (lucky?: 'free') => void; onSpinAll: (kind?: 'free') => void; onMine: () => void; onShop?: () => void; compact: boolean; onCompact: (on: boolean) => void;
}) {
  const [earn, setEarn] = useState(false), [sheet, setSheet] = useState(false);
  const spins = state.spins, free = state.luckySpins ?? 0, ten = Math.min(10, spins);
  const star = relicOfWeek(), hasStar = (state.owned[star.id] ?? 0) > 0, weekly = weeklyLuck(state), event = weeklyEvent();
  const toEpic = PITY.epic - state.pity.epic, toLegendary = PITY.legendary - state.pity.legendary, toMythic = PITY.mythic - state.pity.mythic, toLucky = LUCKY_PITY - (state.pity.lucky % LUCKY_PITY);
  const off = Math.round(discount * 100), power = relicPower(state), slots = slotCount(state);
  return <>
    <div className="vault-spin">
      <SpinStage rolling={rolling} result={result} batch={batch}
        idle={spins || free ? <><b>{spins ? (spins === 1 ? 'A spin is waiting' : `${spins} spins are waiting`) : `${plural(free, 'free Lucky Spin')} waiting`}</b><small>One relic in every crate.</small></>
          : <><b>No spins left</b><small>Win runs and unlock achievements to earn more.</small></>}>
        <div className="vault-actions">
          {spins > 0 ? <button className="primary vault-main" onClick={() => onSpin()} disabled={rolling}>Spin <small>{spins} left</small></button>
            : free > 0 ? <button className="primary vault-main" onClick={() => onSpin('free')} disabled={rolling}>Free Lucky Spin <small>{free} left</small></button>
            : <button className="primary vault-main" onClick={onShop ?? (() => setEarn(true))} disabled={rolling}>Get more spins</button>}
          <div className="vault-more">
            {spins > 1 && <button className="arena-secondary" onClick={() => onSpinAll()} disabled={rolling}>Spin {ten} at once</button>}
            {spins > 0 && free > 0 && <button className="arena-secondary vault-lucky" onClick={() => onSpin('free')} disabled={rolling}><PageArt name="icon-dice" /> Free Lucky Spin ({free})</button>}
            {free >= 10 && <button className="arena-secondary vault-lucky" onClick={() => onSpinAll('free')} disabled={rolling}><PageArt name="icon-dice" /> 10 Lucky Spins at once</button>}
          </div>
          <p className="vault-promise">{toEpic === 1 ? 'Your next spin is Epic or better.' : `Epic or better within ${toEpic} spins, guaranteed.`}</p>
        </div>
      </SpinStage>

      <div className="vault-side">
        <div className="pg-card vault-slots">
          <div className="pg-section-head"><h2>In your slots</h2><button className="arena-text-link" type="button" onClick={onMine}>Change</button></div>
          <div className="vault-mini">{state.equipped.map(id => <span key={id} className={`r-${RELIC_BY_ID.get(id)?.rarity}`} title={RELIC_BY_ID.get(id)?.name}><RelicArt id={id} size={38} /></span>)}
            {Array.from({ length: Math.max(0, slots - state.equipped.length) }, (_, i) => <i key={i} aria-hidden="true" />)}</div>
          <p><b>{fmtLuck(luck)} luck</b> from {plural(state.equipped.length, 'relic')}, {slots - state.equipped.length ? `${plural(slots - state.equipped.length, 'slot')} free` : 'all slots full'}</p>
        </div>
        <button type="button" className={`pg-card vault-star r-${star.rarity}`} onClick={() => setSheet(true)} disabled={!hasStar}>
          <RelicArt id={star.id} size={56} locked={!hasStar} />
          <span><small>Relic of the week</small><b>{star.name}</b><small>{weekly ? `Giving you ${fmtLuck(weekly)} extra luck` : hasStar ? `Put it in a slot for +${WEEKLY_BOOST * 100}% on its luck` : `Not found yet. +${WEEKLY_BOOST * 100}% on its luck this week`}</small></span>
        </button>
        <div className="pg-card vault-star"><span className="pg-fold-art"><PageArt name="gifts" /></span><span><small>This week's event</small><b>{event.name}</b><small>{event.blurb}</small></span></div>
      </div>
    </div>

    <Folds label="Help with spins">
      <Fold art="icon-ticket" title="How to earn spins" note="Win runs, unlock achievements, visit daily" open={earn} onOpen={setEarn}>
        <ul className="relic-earn">
          <li><b>League Hunt</b>: win a hunt (2 on Legend, +1 without losing a life).</li>
          <li><b>82-0 Challenge</b>: win the title, +1 for a perfect season, +1 for 98-0.</li>
          <li><b>Survival</b>: reach 5, 10 and 15 wins.</li>
          <li><b>Story Mode</b>: finish a story (+1 for the legend ending).</li>
          <li><b>Career Mode</b>: retire (+1 for the Hall of Fame).</li>
          <li><b>Franchise</b>: win a title with your team (not in Sandbox).</li>
          <li><b>Achievements</b>: one spin for every mode achievement.</li>
          <li><b>Season Pass</b>: a free Lucky Spin for every tier you reach.</li>
          <li><b>The shop</b>: {discounted(SPIN_PRICE, discount)} coins a spin, {discounted(LUCKY_SPIN_PRICE, discount)} for a Lucky Spin{off ? ` (your pet takes ${off}% off)` : ''}.</li>
          <li><b>Coins</b>: every finished run pays {runCoins(0)} coins at minimum. Runs that earn spins pay more, with an extra bonus from the second spin onward. {DAILY_COINS} coins a day for visiting. Duplicates pay by rarity.</li>
        </ul>
      </Fold>
      <Fold art="icon-dice" title="Odds and luck" note="Every chance, and what luck does">
        <table className="relic-odds"><thead><tr><th>Rarity</th><th>Chance</th><th>Luck</th><th>Duplicate</th></tr></thead>
          <tbody>{RARITY_ORDER.map(r => <tr key={r} className={`r-${r}`}><th>{RELIC_RARITY[r].name}</th><td>{pct(RELIC_RARITY[r].odds)}</td><td>+{shownLuck(RELIC_RARITY[r].luck, power)}%</td><td>{RELIC_RARITY[r].coins.toLocaleString()} coins</td></tr>)}</tbody></table>
        <p className="pg-text"><b>Guaranteed:</b> Epic within {plural(toEpic, 'spin')}, Legendary within {toLegendary}, Mythic within {toMythic}. With Lucky Spins, Legendary within {toLucky}.</p>
        <p className="pg-text"><b>Secrets:</b> a normal spin has a {pct(SECRET_CHANCE)} chance at a secret relic, and {(SECRET_COSMETIC_CHANCE * 100).toFixed(1)}% at a secret cosmetic (double on a Lucky Spin).</p>
        <p className="pg-text"><b>Luck</b> makes the best results likelier in League Hunt, the 82-0 Challenge, the Career wheel and the Survival deal, with no cap. Dailies, Weeklies and duels ignore it, so boards stay fair.</p>
        <p className="pg-text"><b>Slots:</b> only relics in a slot add luck, once each. You start with {BASE_SLOTS} and can buy {EXTRA_SLOTS} more; slot {MAX_SLOTS} doubles the relic in it. A new relic goes into a free slot by itself.</p>
        <p className="pg-text"><b>Stacking</b> relics add +{shownLuck(STACK_LUCK, power)}% a copy, up to {STACK_MAX} copies. <b>Upgrading</b> any other relic adds half its luck again{off ? ` (${off}% off with your pet)` : ''}. A new relic of the week comes every Monday.</p>
        <label className="vault-compact"><input type="checkbox" checked={compact} onChange={e => onCompact(e.target.checked)} /> Skip the opening animations and use smaller tiles</label>
      </Fold>
    </Folds>
    {sheet && hasStar && <RelicSheet relic={star} state={state} commit={commit} discount={discount} onClose={() => setSheet(false)} />}
  </>;
}
