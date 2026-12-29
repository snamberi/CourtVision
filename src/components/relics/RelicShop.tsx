import {
  EXTRA_SLOTS, LUCKY_ODDS, LUCKY_SPIN_PRICE, MAX_SLOTS, RELIC_BY_ID, RELIC_PRICE, RELIC_RARITY, SLOT_PRICES, SPIN_PRICE, STACK_LUCK, STACK_MAX,
  buyGemCosmetic, buyRelic, buySlot, buySpin, canGain, discounted, relicCoinBoost, relicPower, slotCount,
} from '../../relics/relics';
import { useAccount } from '../../cloud/account';
import { GEM_COSMETICS } from '../../relics/gemShop';
import { SHOP_COSMETICS } from '../../relics/shopCosmetics';
import { Fold, Folds, Section } from '../page/SimplePage';
import { UndoPurchase } from '../qol/UndoPurchase';
import { RelicArt } from './RelicArt';
import { RewardedSpin } from './RewardedSpin';
import { AllShopLooks, TodaysLooks } from './ShopCosmetics';
import { WEEKLY_LOOKS } from '../../relics/weeklyLooks';
import { FanFund } from './FanFund';
import { AllWeeklyLooks, WeeklyLooks } from './WeeklyLooks';
import { Price, ShopItem, type ShopProps } from './shopParts';
import { lookOffers, pct, shopChangesAt, shownLuck } from './relicText';

/** The Relic Shop: spins first, then today's six deals, and the rest folded away. */
export function RelicShop({ state, commit, busy, discount, onSpin }: ShopProps & { discount: number; onSpin: (kind: 'lucky' | 'lucky10' | 'ultra' | 'ultra10') => void }) {
  const account = useAccount();
  const gems = state.gems ?? 0, owned = state.cosmetics ?? [], power = relicPower(state), next = slotCount(state) + 1;
  const spin = discounted(SPIN_PRICE, discount), lucky = discounted(LUCKY_SPIN_PRICE, discount), off = Math.round(discount * 100);
  const offers = state.shop?.offers ?? [];
  return <>
    <Section title="Spins">
      <div className="shop-items">
        <ShopItem art="icon-ticket" name="Relic Spin" note="A normal spin, saved until you want it.">
          <button className="arena-gold" aria-label={`Buy a Relic Spin for ${spin} coins`} onClick={() => commit(s => buySpin(s, discount))} disabled={busy || state.coins < spin}><Price amount={spin} off={off} /></button>
        </ShopItem>
        <ShopItem art="icon-dice" name="Lucky Spin" note="No Commons. Opens right away." className="r-legendary">
          <button className="arena-gold" aria-label={`Open a Lucky Spin for ${lucky} coins`} onClick={() => onSpin('lucky')} disabled={busy || state.coins < lucky}><Price amount={lucky} off={off} /></button>
          <button className="arena-secondary" aria-label={`Open 10 Lucky Spins for ${lucky * 10} coins`} onClick={() => onSpin('lucky10')} disabled={busy || state.coins < lucky * 10}><Price times="10 for" amount={lucky * 10} /></button>
        </ShopItem>
        <ShopItem art="icon-ultra" name="Ultra Lucky Spin" note="Epic or better. Opens right away." className="r-mythic">
          <button className="arena-gold" aria-label="Open an Ultra Lucky Spin for 20 gems" onClick={() => onSpin('ultra')} disabled={busy || gems < 20}><Price gem amount={20} /></button>
          <button className="arena-secondary" aria-label="Open 10 Ultra Lucky Spins for 200 gems" onClick={() => onSpin('ultra10')} disabled={busy || gems < 200}><Price gem times="10 for" amount={200} /></button>
        </ShopItem>
        {state.slotsBought < EXTRA_SLOTS && <ShopItem art="icon-slot" name={`Relic slot ${next}`} note={next === MAX_SLOTS ? 'Doubles only the relic in it.' : `Room for one more relic. ${EXTRA_SLOTS - state.slotsBought} left to buy.`}>
          <button className="arena-gold" aria-label={`Buy relic slot ${next} for ${SLOT_PRICES[state.slotsBought].toLocaleString()} coins`} onClick={() => commit(buySlot)} disabled={busy || state.coins < SLOT_PRICES[state.slotsBought]}><Price amount={SLOT_PRICES[state.slotsBought]} /></button>
        </ShopItem>}
        <RewardedSpin />
      </div>
    </Section>

    <Section title="This week's looks" note="New ones every Monday"><WeeklyLooks state={state} commit={commit} busy={busy} /></Section>

    <Section title="Today's deals" note={`New ones at ${shopChangesAt()}`}>
      <div className="relic-tiles shop-deals">
        {offers.map(id => {
          const r = RELIC_BY_ID.get(id)!, sold = state.shop!.bought.includes(id), price = RELIC_PRICE[r.rarity], full = !canGain(state, r);
          return <div key={id} className={`relic-tile shop-tile r-${r.rarity}`}>
            <RelicArt id={r.id} size={56} /><b>{r.name}</b><small>{RELIC_RARITY[r.rarity].name} · +{shownLuck(r.stack ? STACK_LUCK : RELIC_RARITY[r.rarity].luck, power)}%{r.stack ? ` a copy, up to ${STACK_MAX}` : ' luck'}</small>
            <button className="arena-secondary" aria-label={sold || full ? undefined : `Buy ${r.name} for ${price.toLocaleString()} coins`} onClick={() => commit(s => buyRelic(s, id))} disabled={busy || sold || full || state.coins < price}>{sold ? 'Bought' : full ? 'Owned' : <Price amount={price} />}</button>
          </div>;
        })}
        <TodaysLooks state={state} commit={commit} busy={busy} />
      </div>
      {!offers.length && !lookOffers(state).length && <p className="pg-text">Nothing left to sell you today. Impressive.</p>}
    </Section>

    <FanFund state={state} commit={commit} busy={busy} />

    <Folds label="More in the shop">
      <Fold art="icon-hanger" title="All weekly looks" note={`${WEEKLY_LOOKS.filter(l => owned.includes(l.key)).length} of ${WEEKLY_LOOKS.length} owned · from 300 coins`}><AllWeeklyLooks state={state} /></Fold>
      <Fold art="icon-hanger" title="All shop cosmetics" note={`${SHOP_COSMETICS.filter(c => owned.includes(c.key)).length} of ${SHOP_COSMETICS.length} owned · star the ones you want`}><AllShopLooks state={state} commit={commit} /></Fold>
      <Fold art="gem" title="Gem name colours" note={`${GEM_COSMETICS.filter(c => owned.includes(c.key)).length} of ${GEM_COSMETICS.length} owned`}>
        <ul className="relic-rows">{GEM_COSMETICS.map(c => <li key={c.key}>
          <span><b className="shop-gem-name" style={{ backgroundImage: c.css.startsWith('linear') ? c.css : `linear-gradient(${c.css},${c.css})` }}>{c.name}</b><small>Name colour</small></span>
          <UndoPurchase short className="arena-secondary" label={owned.includes(c.key) ? undefined : `Buy ${c.name} for ${c.price} gems`} accountId={account.userId} disabled={busy || owned.includes(c.key) || gems < c.price} purchase={() => commit(s => buyGemCosmetic(s, c.key))}>{owned.includes(c.key) ? 'Owned' : <Price gem amount={c.price} />}</UndoPurchase>
        </li>)}</ul>
      </Fold>
      <Fold art="credits" title="Odds and coin income" note={`Your relics add ${relicCoinBoost(state).toFixed(2)}% coins`}>
        <p className="pg-text"><b>Lucky Spin:</b> Rare {pct(LUCKY_ODDS.rare)} · Epic {pct(LUCKY_ODDS.epic)} · Legendary {pct(LUCKY_ODDS.legendary)} · Mythic {pct(LUCKY_ODDS.mythic)}. That's 1.5× luck weighting with no Commons.</p>
        <p className="pg-text"><b>Ultra Lucky Spin:</b> Epic or better, with a 1% chance at a regular Secret. Mission and event Secrets are left out.</p>
        <p className="pg-text"><b>Coins</b> come from finished runs, duplicates and daily rewards. Relics in your slots add {relicCoinBoost(state).toFixed(2)}% to what you earn.</p>
      </Fold>
      <Fold art="icon-receipt" title="Coin history" note="Your last 20 changes">
        {state.ledger.length ? <ul className="relic-ledger">{[...state.ledger].reverse().slice(0, 20).map((e, i) => <li key={i}><span>{e.why}</span><small>{new Date(e.at).toLocaleDateString()}</small><b className={e.amount < 0 ? 'out' : 'in'}>{e.amount > 0 ? '+' : '−'}{Math.abs(e.amount).toLocaleString()}</b></li>)}</ul>
          : <p className="pg-text">No coins in or out yet.</p>}
      </Fold>
    </Folds>
  </>;
}
