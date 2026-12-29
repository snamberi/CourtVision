import { useState } from 'react';
import { useAccount } from '../../cloud/account';
import { buyCosmetic, toggleWish } from '../../relics/relics';
import { SHOP_COSMETICS } from '../../relics/shopCosmetics';
import { reward, wear } from '../../relics/wearCosmetic';
import { PixelIcon } from '../PixelIcon';
import { UndoPurchase } from '../qol/UndoPurchase';
import { RoadReward } from '../roads/RoadReward';
import { lookOffers } from './relicText';
import { Price, type ShopProps } from './shopParts';

const RARITY_NAME = { rare: 'Rare', epic: 'Epic', legendary: 'Legendary' } as const;

/** Today's three shop cosmetics (only sold here, and priced high), as tiles. */
export function TodaysLooks({ state, commit, busy }: ShopProps) {
  const account = useAccount();
  const [worn, setWorn] = useState<string | null>(null);
  const owned = state.cosmetics ?? [];
  return <>{lookOffers(state).map(c => {
    const mine = owned.includes(c.key), wished = (state.wishlist ?? []).includes(c.key) && !mine;
    return <div key={c.key} className={`relic-tile shop-tile shop-look r-${c.rarity}`}>
      <span className="shop-cosmetic-art"><RoadReward {...reward(c)} /></span>
      <b>{c.name}{wished ? ' ★' : ''}</b><small>{RARITY_NAME[c.rarity]} · {c.label}</small>
      {mine
        ? <button className="arena-secondary" onClick={() => { wear(c); setWorn(c.key); }} disabled={worn === c.key}>{worn === c.key ? 'Wearing it' : 'Equip'}</button>
        : <UndoPurchase short className="arena-secondary" label={`Buy ${c.name} for ${c.price.toLocaleString()} coins`} accountId={account.userId} purchase={() => commit(s => buyCosmetic(s, c.key, c.price, c.name))} disabled={busy || state.coins < c.price}><Price amount={c.price} /></UndoPurchase>}
    </div>;
  })}</>;
}

/** All 30 shop cosmetics, with a star for the ones you want. */
export function AllShopLooks({ state, commit }: Pick<ShopProps, 'state' | 'commit'>) {
  return <>
    <p className="pg-text">Star the ones you want and your phone tells you the day they're on sale. They're yours for good: change them any time in your Closet.</p>
    <div className="relic-tiles">{SHOP_COSMETICS.map(c => {
      const mine = (state.cosmetics ?? []).includes(c.key), wished = (state.wishlist ?? []).includes(c.key);
      return <div key={c.key} className={`relic-tile shop-tile shop-look r-${c.rarity} ${mine ? 'owned' : ''}`}>
        <span className="shop-cosmetic-art"><RoadReward {...reward(c)} /></span>
        <b>{c.name}</b><small>{c.label} · {c.price.toLocaleString()}</small>
        {mine ? <small className="shop-owned">Owned</small>
          : <button aria-pressed={wished} className={wished ? 'arena-gold' : 'arena-secondary'} onClick={() => commit(s => toggleWish(s, c.key))} aria-label={`${wished ? 'Unstar' : 'Star'} ${c.name}`}><PixelIcon name="star" size={14} /> {wished ? 'Starred' : 'Star'}</button>}
      </div>;
    })}</div>
  </>;
}
