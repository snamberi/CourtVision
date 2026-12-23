import { describe, expect, it } from 'vitest';
import { describeEstimate, estimateHunt, widestScope } from '../milestone/estimate';
import { applyDailyHunt, dailyHunt, dailyStreak, isDailyHunt } from '../milestone/daily';
import { addBoardResult, challengeKey, makeResultCode, rankResults, readResultCode, type BoardResult } from '../milestone/resultBoard';
import { firstSuccessArrived } from '../milestone/alert';
import { milestoneFromTemplate, MILESTONE_TEMPLATES } from '../milestone/templates';
import type { HuntConfig } from '../milestone/model';

const config = (over: Partial<HuntConfig> = {}) => ({ player: 'p', endYear: 2016, seed: 1, mode: 'independent', sample: 'first', attempts: 1000, minutes: 'unlimited',
  continuous: false, resources: 4, injuries: true, pace: 'realistic', difficulty: 'normal', seasonGames: 0, milestones: [milestoneFromTemplate(MILESTONE_TEMPLATES[0], 1)], ...over }) as HuntConfig;

describe('Update 51 Milestone Hunt picks', () => {
  it('estimates the time from the widest goal and the workers', () => {
    expect(widestScope(config())).toBe('game');
    const season = config({ milestones: [milestoneFromTemplate(MILESTONE_TEMPLATES.find(t => t.unit === 'season')!, 1)] });
    expect(widestScope(season)).toBe('season');
    const e = estimateHunt(season, [], 4);
    expect(e.capped).toBe('attempts');
    expect(Math.round(e.ms / 60_000)).toBe(15);
    expect(describeEstimate(e)).toContain('about 15 minutes');
    expect(estimateHunt({ ...season, minutes: 10 }, [], 4).capped).toBe('runtime');
    expect(estimateHunt({ ...season, continuous: true }, [], 4).ms).toBe(Infinity);
  });
  it('gives everyone the same Hunt of the Day and counts a streak', () => {
    const a = dailyHunt(new Date('2026-12-23T01:00:00Z')), b = dailyHunt(new Date('2026-12-23T23:00:00Z'));
    expect(a).toEqual(b);
    const applied = applyDailyHunt(config(), a);
    expect(isDailyHunt(applied, a)).toBe(true);
    expect(applied.milestones).toHaveLength(1);
    expect(dailyStreak(['2026-12-21', '2026-12-22'], '2026-12-23')).toBe(2);
    expect(dailyStreak(['2026-12-21', '2026-12-22', '2026-12-23'], '2026-12-23')).toBe(3);
    expect(dailyStreak(['2026-12-20'], '2026-12-23')).toBe(0);
  });
  it('swaps result codes for the same challenge and ranks them', () => {
    const key = challengeKey(config());
    expect(challengeKey(config({ resources: 16 }))).toBe(key);
    expect(challengeKey(config({ seed: 2 }))).not.toBe(key);
    const r: BoardResult = { key, name: 'Saba_GM', completed: 1, goals: 1, attempts: 1000, first: 412, day: '2026-12-23' };
    expect(readResultCode(makeResultCode(r))).toEqual(r);
    const ranked = rankResults([{ ...r, name: 'B', first: 900 }, r, { ...r, name: 'C', completed: 0, first: null }]);
    expect(ranked.map(x => x.name)).toEqual(['Saba_GM', 'B', 'C']);
    expect(addBoardResult(r)).toHaveLength(1);
    expect(() => readResultCode('x')).toThrow();
  });
  it('alerts only on the first success', () => {
    expect(firstSuccessArrived(0, 1)).toBe(true);
    expect(firstSuccessArrived(1, 2)).toBe(false);
  });
});
