import type { RelicState } from '../../relics/relics';
import { PageArt } from '../page/SimplePage';
import type { ReactNode } from 'react';

export interface ShopProps { state: RelicState; commit: (fn: (s: RelicState) => RelicState | null) => void; busy: boolean }

/** A price with its coin or gem. */
export function Price({ amount, gem = false, times, off = 0 }: { amount: number; gem?: boolean; /** "10 ×" in front. */ times?: string; off?: number }) {
  return <>{times && <span>{times}</span>}<PageArt name={gem ? 'gem' : 'coin'} /> <span>{amount.toLocaleString()}</span>{off > 0 && <small>−{off}%</small>}</>;
}

/** One thing in the shop: a picture, a name, a few words and its price button. Add new things to buy with this. */
export function ShopItem({ art, name, note, className = '', children }: { art: string; name: string; note: ReactNode; className?: string; children: ReactNode }) {
  return <div className={`shop-item pg-card ${className}`}>
    <span className="pg-fold-art"><PageArt name={art} /></span>
    <span className="shop-item-copy"><b>{name}</b><small>{note}</small></span>
    <span className="shop-item-buy">{children}</span>
  </div>;
}
