import { RARITY_ORDER, RELIC_LUCK_SCALE, RELIC_RARITY, type RelicState, type SpinResult } from '../../relics/relics';
import { SHOP_COSMETIC_BY_KEY, type ShopCosmetic } from '../../relics/shopCosmetics';

export const pct = (odds: number) => `${+(odds * 100).toFixed(2)}%`;
export const fmtLuck = (n: number) => `+${+n.toFixed(1)}%`;
/** A rarity's luck as the vault pays it now (the 20% nerf, and twice as much with the 15th slot). */
export const shownLuck = (luck: number, power = 1) => +(luck * (luck === RELIC_RARITY.mythic.luck ? 0.8 : RELIC_LUCK_SCALE) * power).toFixed(2);
export const reduceMotion = () => typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion'));
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
/** Pulls worth a full-screen moment. */
export const isBig = (r: SpinResult) => r.kind === 'secret' || r.rarity === 'legendary' || r.rarity === 'mythic';
export const rank = (r: SpinResult) => (r.kind === 'secret' ? 9 : RARITY_ORDER.indexOf(r.rarity as never));
/** When today's shop changes (midnight UTC), in the player's own time. */
export const shopChangesAt = (now = new Date()) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** Today's three shop cosmetics. */
export const lookOffers = (state: RelicState) => (state.cosmeticShop?.offers ?? []).map(k => SHOP_COSMETIC_BY_KEY.get(k)).filter((c): c is ShopCosmetic => !!c);
