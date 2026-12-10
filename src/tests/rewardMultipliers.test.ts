import { afterEach, expect, it } from 'vitest';
import { clearRewardSchedule, rewardMultiplier, setRewardSchedule, type MultiplierKind, type RewardMultiplier } from '../profile/rewardMultipliers';
import { xpParts } from '../profile/profile';
import { claimDailyChest, gemBalance, grantReward, loadRelics } from '../relics/relics';
import { relicRunOpts } from '../relics/apply';
import { applyDeliveries } from '../relics/deliveries';

const day = new Date();
const starts = new Date(+day - 1000).toISOString(), ends = new Date(+day + 60_000).toISOString();
const grant = (kind: MultiplierKind, factor: number, until = ends): RewardMultiplier => ({
  kind, factor, id: `${kind}-${factor}`, starts_at: starts, expires_at: until, event_key: null,
});
afterEach(clearRewardSchedule);

it('stacks overlapping grants by reward kind and uses inclusive starts and exclusive expiry', () => {
  setRewardSchedule([grant('coins', 2), grant('coins', 3), grant('luck', 4)], 0);
  expect(rewardMultiplier('coins', Date.parse(starts) - 1)).toBe(1);
  expect(rewardMultiplier('coins', Date.parse(starts))).toBe(6);
  expect(rewardMultiplier('luck', Date.parse(starts))).toBe(4);
  expect(rewardMultiplier('gems', Date.parse(starts))).toBe(1);
  expect(rewardMultiplier('coins', Date.parse(ends))).toBe(1);
  setRewardSchedule([grant('coins', 100), grant('coins', 50)], 0);
  expect(rewardMultiplier('coins', Date.parse(starts))).toBe(1000);
});

it('pays boosted gameplay coins and chest gems without multiplying gifts or repeat claims', () => {
  setRewardSchedule([grant('coins', 2), grant('gems', 3), grant('luck', 4)], 90);
  const state = loadRelics(() => null);
  const run = grantReward(state, 'test-run', { coins: 40, spins: 0 });
  expect(run.coins).toBe(80);
  expect(grantReward(run, 'test-run', { coins: 40, spins: 0 })).toBe(run);
  const chest = claimDailyChest(run, day, () => 0)!;
  expect(chest.gems).toBe(36);
  expect(gemBalance(chest.state)).toBe(36);
  expect(claimDailyChest(chest.state, day, () => 0)).toBeNull();
  const gift = applyDeliveries(chest.state, [{ id: 'gift:1', spins: 0, lucky: 0, coins: 11, gems: 7, items: [], cosmetics: [], label: 'Gift' }]);
  expect(gift.coins).toBe(chest.state.coins + 11);
  expect(gemBalance(gift)).toBe(43);
  expect(relicRunOpts(() => null)).toMatchObject({ luck: 3, ownerLuck: true });
  expect(xpParts(() => null, 90).find(part => part.id === 'developerBoost')?.xp).toBe(90);
  expect(xpParts(() => null).some(part => part.id === 'developerBoost')).toBe(false);
});
