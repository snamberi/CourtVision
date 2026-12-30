// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { addUnpaid, dropUnpaid, mergeXpPay, modeXp, paidXp, payXp, readXpPay, replaceXp, unpaidSeconds, xpPerHour, XP_DEVICE_KEY, XP_PAY_KEY, type PayMode } from '../profile/xpPay';
import { careerCacheOf, totalXp, xpParts } from '../profile/profile';
import { recordRun } from '../hunt/storage';
import type { HuntRun } from '../hunt/run';
import { mergeStorage, SYNC_KEYS } from '../cloud/merge';
import { careerSummary } from '../career/finished';
import { readBonusLog } from '../retention/modeOfWeek';

beforeEach(() => localStorage.clear());
const play = (mode: PayMode, minutes: number) => { for (let i = 0; i < minutes * 4; i++) addUnpaid(mode, 15); };
// A week whose featured mode is none of these, so nothing is doubled.
const quiet = () => { for (let d = 0; d < 40; d++) { const now = new Date(Date.UTC(2027, 0, 4 + d * 7)); localStorage.clear(); play('hunt', 1); payXp('hunt', 'pro', now); const doubled = Object.keys(readBonusLog()).length; localStorage.clear(); if (!doubled) return now; } return new Date(); };

describe('XP by the hour', () => {
  it('is 4,000 on the easiest setting and 5,000 on the hardest, in every mode', () => {
    expect(['rookie', 'pro', 'legend'].map(xpPerHour)).toEqual([4000, 4500, 5000]);
    expect(['easy', 'normal', 'hard'].map(xpPerHour)).toEqual([4000, 4500, 5000]);
    expect(['Hard', 'Very hard', 'Brutal'].map(xpPerHour)).toEqual([4000, 4500, 5000]);
    const now = quiet();
    for (const mode of ['gm', 'rebuild', 'career', 'hunt', 'perfect', 'survival', 'story', 'quick', 'mycareer', 'world', 'milestone'] as PayMode[]) for (const level of ['rookie', 'pro', 'legend']) {
      localStorage.clear();
      // An hour in twenty pieces of three minutes.
      for (let i = 0; i < 20; i++) { play(mode, 3); payXp(mode, level, now); }
      expect(paidXp(readXpPay(), mode)).toBe(xpPerHour(level));
    }
  });
  it('quick losses, idle pages and one long sitting change nothing about the pace', () => {
    expect(payXp('hunt', 'legend')).toBe(0);
    addUnpaid('hunt', 15);
    expect(payXp('hunt', 'legend')).toBe(20);
    play('gm', 300);
    expect(unpaidSeconds('gm')).toBe(3600);
    dropUnpaid('gm');
    expect(payXp('gm', 'hard')).toBe(0);
  });
  it('old progress keeps its XP, and a new run is paid once', () => {
    localStorage.setItem('cv-hunt-records', JSON.stringify({ runs: 10, wins: 2, bestStop: 9 }));
    const before = xpParts().find(p => p.id === 'hunt')!.xp;
    expect(before).toBe(1000);
    play('hunt', 4);
    recordRun({ seed: 5, stage: 'won', difficulty: 'pro', results: [], series: [1, 2], seriesIndex: 1 } as unknown as HuntRun);
    payXp('hunt', 'pro', quietNow());
    expect(xpParts().find(p => p.id === 'hunt')!.xp).toBe(1000 + 300);
  });
  it('two devices add up, and neither overwrites the other', () => {
    play('gm', 10); payXp('gm', 'easy');
    const pc = { [XP_PAY_KEY]: localStorage.getItem(XP_PAY_KEY)! };
    localStorage.clear(); localStorage.setItem(XP_DEVICE_KEY, 'phone1');
    play('gm', 20); payXp('gm', 'hard'); replaceXp('gm', 100);
    const phone = { [XP_PAY_KEY]: localStorage.getItem(XP_PAY_KEY)! };
    const both = mergeStorage(phone, mergeStorage(pc, phone)), pay = readXpPay(k => both[k] ?? null);
    expect(paidXp(pay, 'gm')).toBe(666 + 1666);
    expect(modeXp(pay, 'gm', 100)).toBe(666 + 1666);
    expect(mergeXpPay(pay, pay)).toEqual(pay);
    expect(both[XP_PAY_KEY].length).toBeLessThan(90);
    expect(SYNC_KEYS).toContain(XP_PAY_KEY);
    expect(readXpPay(() => '{"p":{"x":{"gm":-5,"hunt":"9"},"BAD KEY":{"gm":5}},"o":3}')).toEqual({ p: { x: {} }, o: {} });
  });
  it('a career that began before the update keeps its old seasons at the old value', () => {
    const career = (paid?: { n: number; xp: number }) => ({ mode: 'wheel', status: 'retired', id: 'c', retired: { legacy: 200, hallOfFame: 'yes' }, years: Array.from({ length: 20 }, () => ({ stats: {}, awards: [] })), ...(paid ? { paid } : {}) }) as never;
    expect(careerCacheOf([career()]).old).toBeUndefined();
    expect(careerCacheOf([career({ n: 5, xp: 90 })]).old).toBe(125);
    expect(careerCacheOf([career({ n: 20, xp: 700 })]).old).toBe(500);
    expect((careerSummary(career({ n: 5, xp: 90 })) as { paid?: unknown }).paid).toEqual({ n: 5, xp: 90 });
    localStorage.setItem('cv-profile-careers', JSON.stringify(careerCacheOf([career({ n: 20, xp: 700 }), career()])));
    expect(totalXp()).toBe(500);
  });
});
function quietNow() { const saved = { ...localStorage }, now = quiet(); for (const [k, v] of Object.entries(saved)) localStorage.setItem(k, v as string); return now; }
