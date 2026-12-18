import { describe, expect, it } from 'vitest';
import { nextPassStep, rewardLine } from '../components/RankedPass';
import type { RankedPassReward } from '../cloud/rankedChallenges';

const tier = (n: number, xp: number, extra: Partial<RankedPassReward> = {}): RankedPassReward =>
  ({ tier: n, xp, coins: 0, spins: 0, lucky: 0, gems: 0, cosmetic: null, claimed: false, ...extra });

describe('Next Pass reward', () => {
  it('finds the next locked tier, the XP to go and the rewards ready to claim', () => {
    const pass = { xp: 120, receipts: [], rewards: [tier(1, 50, { coins: 500, claimed: true }), tier(2, 100, { gems: 5 }), tier(3, 200, { spins: 1 }), tier(4, 300)] };
    const step = nextPassStep(pass);
    expect(step.next?.tier).toBe(3);
    expect(step.xpToGo).toBe(80);
    expect(step.ready).toBe(1);
  });

  it('reports a finished pass', () => {
    const step = nextPassStep({ xp: 999, receipts: [], rewards: [tier(1, 50, { claimed: true })] });
    expect(step.next).toBeNull();
    expect(step.ready).toBe(0);
  });

  it('describes a reward in one line', () => {
    expect(rewardLine(tier(1, 0, { coins: 1500, spins: 2 }))).toBe('1,500 coins + 2 spins');
    expect(rewardLine(tier(32, 0, { cosmetic: 'ranked-pass-mint' }))).toBe('Backboard Mint name color');
    expect(rewardLine(tier(33, 0, { cosmetic: 'ranked-pass-press' }))).toBe('Full-Court Press portrait frame');
    expect(rewardLine(tier(40, 0, { cosmetic: 'unknown' }))).toBe('A profile cosmetic');
  });
});
