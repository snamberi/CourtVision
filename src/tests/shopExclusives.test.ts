import { expect, it } from 'vitest';
import { SHOP_COSMETICS } from '../relics/shopCosmetics';

// The server only recognises a Ranked Pass cosmetic that the pass itself paid out, so one sold for coins would never
// show on the player's public profile or their other devices.
it('never sells a Ranked Pass cosmetic in the Relic Shop', () => {
  expect(SHOP_COSMETICS).toHaveLength(30);
  expect(SHOP_COSMETICS.filter(c => c.key.startsWith('ranked-pass-'))).toEqual([]);
});
