import { describe, expect, it } from 'vitest';
import { duplicateBuild, sortBuilds, type SavedBuild } from '../career/buildLibrary';
import { sandboxBuild } from '../career/create';
import { topRivals, type CareerMatchup } from '../career/headToHead';
import { hallOfFameProgress } from '../components/career/HallOfFameMeter';
import { checkMilestone, metricFor, newMilestone, type HuntConfig, type Milestone } from '../milestone/model';
import { makeHuntCode, readHuntCode } from '../milestone/shareCode';
import { addTemplate, MILESTONE_TEMPLATES } from '../milestone/templates';
import { recordClutchRound } from '../retention/clutchStreak';

const untouched = (m: Milestone) => JSON.stringify(m) === JSON.stringify(newMilestone(m.id));

describe('Update 51 Milestone Hunt quick goals and codes', () => {
  it('turns every quick goal into a valid, possible milestone', () => {
    for (const template of MILESTONE_TEMPLATES) {
      const [milestone] = addTemplate([newMilestone(1)], template, untouched);
      expect(milestone.id).toBe(1);
      for (const condition of milestone.groups.flat()) expect(metricFor(milestone.unit, condition.metric)).toBeTruthy();
      expect(checkMilestone(milestone, 0)).toEqual({ impossible: false });
    }
  });

  it('replaces only the untouched starter milestone and stops at ten', () => {
    const two = addTemplate(addTemplate([newMilestone(1)], MILESTONE_TEMPLATES[0], untouched), MILESTONE_TEMPLATES[1], untouched);
    expect(two.map(m => m.id)).toEqual([1, 2]);
    const ten = Array.from({ length: 10 }, (_, i): Milestone => ({ id: i + 1, unit: 'game', groups: [[{ metric: 'points', op: '>=', value: 30 + i, minimum: 1 }]] }));
    expect(addTemplate(ten, MILESTONE_TEMPLATES[0], untouched)).toHaveLength(10);
  });

  it('round-trips a hunt code and rejects broken codes', () => {
    const config: HuntConfig = { player: 'jordami01', endYear: 1996, seed: 42, mode: 'independent', sample: 'first', attempts: 1000, minutes: 15,
      continuous: false, resources: 2, injuries: true, pace: 'realistic', difficulty: 'normal', seasonGames: 0, simulationDetail: 'fast',
      milestones: [newMilestone(1)] };
    const code = makeHuntCode(config);
    expect(code.startsWith('CVH1.')).toBe(true);
    expect(readHuntCode(` ${code}\n`)).toEqual(config);
    expect(() => readHuntCode('CVH1.abc')).toThrow(/Could not open/);
    expect(() => readHuntCode('hello')).toThrow(/valid CourtVision hunt code/);
    expect(() => makeHuntCode({ ...config, player: '' })).toThrow(/Choose a player/);
  });
});

describe('Update 51 Ranked and Career small changes', () => {
  it('extends the Clutch Calls streak once per round and resets on a loss', () => {
    let streak = recordClutchRound({ current: 0, best: 0 }, 'a', true);
    streak = recordClutchRound(streak, 'a', true);
    streak = recordClutchRound(streak, 'b', true);
    expect(streak).toMatchObject({ current: 2, best: 2 });
    expect(recordClutchRound(streak, 'c', false)).toMatchObject({ current: 0, best: 2 });
  });

  it('lists the three most-faced opponents across seasons', () => {
    const totals = (games: number, wins: number) => ({ games, wins, player: { pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, fgm: 0, fga: 0 }, opponent: { pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, fgm: 0, fga: 0 } });
    const row = (opponentId: string, games: number, wins: number, playoffGames = 0): CareerMatchup =>
      ({ opponentId, regular: totals(games, wins), ...(playoffGames ? { postseason: totals(playoffGames, 0) } : {}) });
    expect(topRivals([[row('B', 3, 1), row('A', 3, 2), row('D', 1, 0)], [row('C', 1, 1, 4)], undefined]))
      .toEqual([{ opponentId: 'C', games: 5, wins: 1 }, { opponentId: 'A', games: 3, wins: 2 }, { opponentId: 'B', games: 3, wins: 1 }]);
  });

  it('places Legacy against the Hall of Fame and first-ballot lines', () => {
    expect(hallOfFameProgress(20)).toMatchObject({ status: 'no', target: 45, remaining: 25 });
    expect(hallOfFameProgress(60)).toMatchObject({ status: 'yes', target: 90, remaining: 30 });
    expect(hallOfFameProgress(120)).toMatchObject({ status: 'first-ballot', remaining: 0, percent: 100 });
  });

  it('sorts favorites first and duplicates builds under a free name', () => {
    const entry = (name: string, extra: Partial<SavedBuild> = {}): SavedBuild => ({ name, build: sandboxBuild(), locks: [], ...extra });
    const overall: Record<string, number> = { Zed: 70, Amy: 90, Old: 80, Fav: 60 };
    const list = [entry('Zed', { savedAt: 1 }), entry('Amy', { savedAt: 3 }), entry('Old'), entry('Fav', { favorite: true, savedAt: 2 })];
    expect(sortBuilds(list, 'newest', e => overall[e.name]).map(e => e.name)).toEqual(['Fav', 'Amy', 'Zed', 'Old']);
    expect(sortBuilds(list, 'overall', e => overall[e.name]).map(e => e.name)).toEqual(['Fav', 'Amy', 'Old', 'Zed']);
    const copy = duplicateBuild(list, list[1], 5);
    expect(copy).toMatchObject({ name: 'Amy copy', savedAt: 5 });
    expect(copy.favorite).toBeUndefined();
    expect(duplicateBuild([...list, copy], list[1]).name).toBe('Amy copy 2');
  });
});
