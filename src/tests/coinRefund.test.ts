// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { buyCosmetic, buySlot, buySpin, COIN_DEVICE_KEY, collectDailyCoins, earn, loadRelics, mergeRelics, spendCoins, type RelicState } from '../relics/relics';

/** Each device keeps its own counters; the test names them by hand, since one test runs in one browser. */
const rename = (s: RelicState, id: string): RelicState => ({ ...s, coinFlow: Object.fromEntries(Object.entries(s.coinFlow ?? {}).map(([k, f]) => [k === 'aaaaa' || k === 'bbbbb' ? k : id, f])) });
const line = (n: number) => Array.from({ length: n }, (_, i) => ({ at: i, amount: 21, why: 'Daily visit' }));
const start = (over: Partial<RelicState> = {}): RelicState => ({ ...loadRelics(() => null), coins: 5000, ledger: line(10), cosmeticShop: { day: 'x', offers: ['shop-toxic'] }, ...over });
const both = (a: RelicState, b: RelicState) => [mergeRelics(a, b), mergeRelics(b, a)];

describe('coins on two devices', () => {
  beforeEach(() => localStorage.removeItem(COIN_DEVICE_KEY));

  it('a look bought on the phone stays paid for when the PC syncs an older save', () => {
    const phone = rename(buyCosmetic(start(), 'shop-toxic', 4000, 'Toxic')!, 'aaaaa');
    const pc = rename(collectDailyCoins(start(), '2027-01-02'), 'bbbbb');
    for (const m of both(pc, phone)) { expect(m.cosmetics).toContain('shop-toxic'); expect(m.coins).toBeLessThanOrEqual(1021); expect(m.coins).toBeGreaterThanOrEqual(1000); }
  });

  it('also when the coin history is full, so neither copy looks busier', () => {
    const phone = rename(buyCosmetic(start({ ledger: line(40) }), 'shop-toxic', 4000, 'Toxic')!, 'aaaaa');
    for (const m of both(start({ ledger: line(40) }), phone)) expect(m.coins).toBe(1000);
  });

  it('is charged once, however often the devices sync', () => {
    const phone = rename(buyCosmetic(start(), 'shop-toxic', 4000, 'Toxic')!, 'aaaaa');
    let pc = mergeRelics(start(), phone);
    for (let i = 0; i < 4; i++) pc = mergeRelics(pc, phone);
    expect(pc.coins).toBe(1000);
    expect(mergeRelics(pc, pc)).toEqual(pc);
  });

  it('purchases on both devices are both paid for', () => {
    const phone = rename(spendCoins(start(), 1500, 'Statue')!, 'aaaaa'), pc = rename(spendCoins(start(), 900, 'Floor')!, 'bbbbb');
    for (const m of both(pc, phone)) expect(m.coins).toBe(5000 - 1500 - 900);
  });

  it('coins the other device earned cover what it spent, and never add more', () => {
    const busy = start({ opens: 50 });
    const phone = rename(spendCoins(earn(start({ coins: 100 }), 2000, 'Runs', 1), 1500, 'Statue')!, 'aaaaa');
    expect(mergeRelics(busy, phone).coins).toBe(5000);
    expect(mergeRelics(busy, rename(earn(start(), 2000, 'Runs', 1), 'aaaaa')).coins).toBe(5000);
  });

  it('never goes below zero', () => {
    const phone = rename(spendCoins(start(), 4900, 'Statue')!, 'aaaaa');
    expect(mergeRelics(start({ coins: 300, opens: 9 }), phone).coins).toBe(0);
  });

  it('keeps a slot bought on the other device, and does not bill a spin a sync can lose', () => {
    const slot = rename(buySlot(start())!, 'aaaaa'), busy = start({ opens: 20 });
    expect(mergeRelics(busy, slot)).toMatchObject({ slotsBought: 1, coins: 4000 });
    expect(mergeRelics(busy, rename(buySpin(start())!, 'aaaaa')).coins).toBe(5000);
  });

  it('reads damaged counters as nothing', () => {
    const s = loadRelics(() => JSON.stringify({ ...start(), coinFlow: { aaaaa: { out: -4, in: 'x' }, 'BAD KEY!': { out: 1, in: 1 }, bbbbb: null } }));
    expect(s.coinFlow).toEqual({ aaaaa: { out: 0, in: 0 } });
  });
});
