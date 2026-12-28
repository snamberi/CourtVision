// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { cleanStatues, mergeStatues, readStatue, statueCode } from '../relics/statueCode';
import { loadRelics, mergeRelics, type RelicState } from '../relics/relics';
import { buyStatue, poseStatue, statueOf, statuePrice } from '../career/statues';
import { statuePaths } from '../visuals/statueArt';

const him = { id: 'c1', name: 'Tyrese Reed', showsPlayer: true };
const rich = (): RelicState => ({ ...loadRelics(), coins: 5000 });
beforeEach(() => localStorage.clear());

describe('statues', () => {
  it('reads and writes the short code, and drops anything else', () => {
    expect(readStatue(statueCode({ metal: 'g', pose: '2' }))).toEqual({ metal: 'g', pose: '2' });
    expect(cleanStatues({ a: 'g2', b: 'x9', c: 4 })).toEqual({ a: 'g2' });
  });
  it('charges the full price once, then only the difference for a better metal', () => {
    const bronze = buyStatue(rich(), him, 'b', '1')!;
    expect([bronze.coins, statueOf(bronze, 'c1')]).toEqual([4750, { metal: 'b', pose: '1' }]);
    expect(statuePrice(bronze, 'c1', 'g')).toBe(2750);
    const gold = buyStatue(bronze, him, 'g', '2')!;
    expect(gold.coins).toBe(2000);
    expect(buyStatue(gold, him, 's', '2')).toBeNull();
    expect(buyStatue(gold, him, 'g', '0')).toBeNull();
  });
  it('sells nothing without enough coins', () => expect(buyStatue({ ...rich(), coins: 249 }, him, 'b', '0')).toBeNull());
  it('turns a statue for free, and never turns a trophy', () => {
    const s = buyStatue(rich(), him, 's', '0')!;
    const turned = poseStatue(s, 'c1', '3')!;
    expect([turned.coins, statueOf(turned, 'c1')?.pose]).toEqual([s.coins, '3']);
    const star = buyStatue(rich(), { ...him, showsPlayer: false }, 's', '2')!;
    expect(statueOf(star, 'c1')?.pose).toBe('t');
    expect(poseStatue(star, 'c1', '1')).toBeNull();
  });
  it('keeps the better metal and every career when two devices meet', () => {
    expect(mergeStatues({ a: 'b1', b: 's0' }, { a: 'g2', c: 'b3' })).toEqual({ a: 'g2', b: 's0', c: 'b3' });
    const base = rich(), one = buyStatue(base, him, 'g', '0')!;
    const met = mergeRelics(one, base);
    expect([met.coins, met.statues?.c1]).toEqual([2000, 'g0']);
  });
  it('casts every pose in one metal only', () => {
    for (const pose of ['0', '1', '2', '3', 't'] as const) for (const metal of ['b', 's', 'g'] as const) {
      const paths = statuePaths({ playerId: 'Tyrese Reed', number: 7 }, metal, pose);
      expect(paths.length).toBeGreaterThan(4);
      expect(paths.length).toBeLessThanOrEqual(8);
    }
  });
});
