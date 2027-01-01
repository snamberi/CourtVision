import { describe, expect, it } from 'vitest';
import { sandboxBuild, setSandbox, primeFromSandbox, categoryPaths, buildPlayer, valuesAt, startProgress, primeOverall, SANDBOX_MAX, SANDBOX_MIN, type Progress } from '../career/create';
import { CATEGORIES } from '../career/categories';
import { isSandboxCareer, joinDraft, landSeason, newCareerMeta, freeAgentOffers, signOffer, type CareerMeta } from '../career/career';
import { careerCacheOf } from '../profile/profile';
import { derive } from '../../server/derive';
import { starLift, STAR_FROM, STAR_MAX } from '../simulation/engine/superstar';
import { resolveEffectivePlayer } from '../simulation/engine/effective';
import { simulateGame } from '../simulation/engine/game';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { computeMakeProbability, type ShotContext } from '../simulation/engine/shot';
import { computeBlockProbability } from '../simulation/engine/ballHandler';
import { simulateRemainingSeason } from '../simulation/league';
import { autoPlayFromDraft, autoPlayToDraft } from '../simulation/autoPlay';
import { DEFAULT_AWARD_SETTINGS } from '../simulation/awards';

const full = (v: number) => Object.fromEntries(CATEGORIES.map(c => [c.id, v])) as Progress;

describe('Career: Create Anything', () => {
  it('takes any rating from 1 to 120 and any size', () => {
    let b = sandboxBuild(75, 100);
    b = setSandbox(b, categoryPaths('threePoint'), 500);
    b = setSandbox(b, categoryPaths('perimeterD'), -3);
    b = setSandbox(b, ['offense.freeThrow'], 42);
    const prime = primeFromSandbox({ ...b, weightLbs: 999 });
    expect(Object.values(prime.threePoint).every(v => v === SANDBOX_MAX)).toBe(true);
    expect(Object.values(prime.perimeterD).every(v => v === SANDBOX_MIN)).toBe(true);
    expect(prime.midRange['offense.freeThrow']).toBe(42);
    expect(prime.size['physical.heightInches']).toBe(100);
    expect(prime.body['physical.weightLbs']).toBe(400);
  });

  it('"Exactly as built" plays at those ratings from day one and keeps them', () => {
    const b = setSandbox(setSandbox(sandboxBuild(120), categoryPaths('threePoint'), 1), ['mental.clutch'], 7);
    const prime = primeFromSandbox(b);
    for (const p of [startProgress(), full(1), full(-1)]) {
      const v = valuesAt(prime, p, 'exact');
      expect(v.threePoint['offense.threePoint']).toBe(1);
      expect(v.athleticism['physical.speed']).toBe(120);
      expect(v.iq['mental.clutch']).toBe(7);
      expect(v.body['physical.weightLbs']).toBe(prime.body['physical.weightLbs']);
    }
    const p = { ...buildPlayer({ name: 'Max Out', pos: 'SF', jersey: 0 }, prime, startProgress(), 'exact', '2025-26', 19, 1), careerPlayer: true };
    expect(p.attributes.physical.speed).toBe(120);
    expect(p.attributes.offense.threePoint).toBe(1);
    expect(primeOverall(prime, 'exact', 'SF')).toBeGreaterThan(99);
    // A normal readiness still grows him toward what you built.
    expect(valuesAt(prime, startProgress(), 'balanced').athleticism['physical.speed']).toBeLessThan(120);
  });

  it('carries an unlocked 500-rated build through the draft and onto the court', () => {
    const build = { ...sandboxBuild(), extendedRatings: true } as const;
    const paths = CATEGORIES.flatMap(c => categoryPaths(c.id));
    const prime = primeFromSandbox(setSandbox(build, paths, 600));
    expect(prime.body['physical.weightLbs']).toBe(build.weightLbs);
    const { league, extras } = generateFullLeague(21, 4, 10, 12, '2026', { priorSeasons: false });
    const meta = newCareerMeta('max', 7, 'sandbox', { name: 'Max Out', pos: 'SF', jersey: 7 }, prime, 'exact', 'Max Out', '2026', startProgress());
    const { trueSeason: player } = joinDraft(league, extras, { ...meta, extendedRatings: true }).extras.draftClass[0];
    for (const path of paths) {
      const [group, key] = path.split('.');
      expect(player.attributes[group as keyof typeof player.attributes]).toHaveProperty(key, 500);
    }
    const effective = resolveEffectivePlayer(player);
    expect(effective.attributes.offense.threePoint).toBe(299.5);
    expect(effective.attributes.physical.speed).toBe(299.5);
    const { trueSeason: wheelPlayer } = joinDraft(league, extras, { ...meta, mode: 'wheel', extendedRatings: true }).extras.draftClass[0];
    expect(resolveEffectivePlayer(wheelPlayer).attributes.offense.threePoint).toBe(112);
    const [home, away] = league.teams;
    const game = simulateGame({
      home: { ...home, seasons: [...home.seasons, { ...player, teamId: home.teamId }] },
      away,
      settings: { ...league.settings, seed: 7, sandboxMode: false, teamChemistryEnabled: true, injuriesEnabled: false },
    });
    expect(game.homeBox.players[player.playerId]?.minutes).toBeGreaterThan(0);
  });

  it('makes extreme shooting ratings take over their own shot types', () => {
    const defense: ShotContext = { type: 'corner3', contest: 'heavy', fatigueLevel: 0, isClutch: false, isPlayoffs: false, shootingVariance: 0 };
    const effective = (rating: number) => {
      const build = setSandbox({ ...sandboxBuild(), extendedRatings: true }, ['offense.threePoint'], rating);
      const player = buildPlayer({ name: 'Specialist', pos: 'SF', jersey: 2 }, primeFromSandbox(build), startProgress(), 'exact', '2026', 19, 7);
      return resolveEffectivePlayer({ ...player, careerPlayer: true, extendedCareerRatings: true });
    };
    const baseline = effective(120);
    const dominant = effective(250);
    const extreme = effective(500);
    const shot = (p: typeof baseline, ctx = defense) => computeMakeProbability(p.attributes, ctx, p.flags, 0.5);
    expect(shot(dominant)).toBeGreaterThan(shot(baseline) + 0.25);
    expect(shot(extreme)).toBe(1);
    expect(shot(extreme, { ...defense, type: 'layup' })).toBe(shot(baseline, { ...defense, type: 'layup' }));
    expect(computeBlockProbability(extreme.attributes, 'layup', 70, extreme.flags))
      .toBe(computeBlockProbability(baseline.attributes, 'layup', 70, baseline.flags));
  });

  it('makes 250 dominate actual possessions, with 500 reaching another tier', () => {
    const { league, extras } = generateFullLeague(21, 4, 10, 12, '2026', { priorSeasons: false });
    const paths = CATEGORIES.flatMap(c => categoryPaths(c.id));
    const [home, away] = league.teams;
    const play = (rating: number, unlocked: boolean) => {
      const build = setSandbox({ ...sandboxBuild(), ...(unlocked ? { extendedRatings: true } : {}) }, paths, rating);
      const meta = newCareerMeta('power', 7, 'sandbox', { name: 'Power Test', pos: 'SF', jersey: 7 }, primeFromSandbox(build), 'exact', 'Power Test', '2026', startProgress());
      const { trueSeason } = joinDraft(league, extras, { ...meta, extendedRatings: build.extendedRatings }).extras.draftClass[0];
      return [7, 14, 33, 51].map(seed => simulateGame({
        home: { ...home, seasons: [...home.seasons, { ...trueSeason, teamId: home.teamId }] },
        away,
        settings: { ...league.settings, seed, sandboxMode: false, injuriesEnabled: false },
      }).homeBox.players[trueSeason.playerId]);
    };
    const baseline = play(120, false);
    expect(play(120, true)).toEqual(baseline);
    const dominant = play(250, true);
    const extreme = play(500, true);
    const mean = (rows: typeof baseline, key: 'points' | 'stl' | 'blk') => rows.reduce((sum, row) => sum + row[key], 0) / rows.length;
    expect(mean(dominant, 'points')).toBeGreaterThan(mean(baseline, 'points') + 35);
    expect(mean(extreme, 'points')).toBeGreaterThan(mean(dominant, 'points') + 25);
    for (const key of ['stl', 'blk'] as const) {
      expect(mean(dominant, key)).toBeGreaterThan(mean(baseline, key) + 5);
      expect(mean(extreme, key)).toBeGreaterThan(mean(dominant, key) + 5);
    }
  });

  it.each([
    { mode: true, action: 'God Mode', points: 5_000, other: 1_100 },
    { mode: 'ultra', action: 'Ultra God Mode', points: 1_000_000, other: 20_000 },
    { mode: 'cosmic', action: 'Ultra Super Duper Ultra Mega Cooper Really Really Duper and Also Cool God Mode', points: 100_000_000_000, other: 100_000_000_000 },
  ] as const)('records $action bursts in both box scores, replays, and season averages', ({ mode, action, points, other }) => {
    const { league, extras } = generateFullLeague(21, 4, 10, 12, '2026', { priorSeasons: false });
    const [team] = league.teams;
    const prime = primeFromSandbox(sandboxBuild());
    const career = newCareerMeta('god', 7, 'sandbox', { name: 'God Mode Test', pos: 'SF', jersey: 7 }, prime, 'exact', 'God Mode Test', '2026', startProgress());
    const meta = { ...career, godMode: mode, extendedRatings: true } as const;
    const { trueSeason } = joinDraft(league, extras, meta).extras.draftClass[0];
    expect(trueSeason.careerGodMode).toBe(mode);
    expect(joinDraft(league, extras, { ...meta, mode: 'wheel' }).extras.draftClass[0].trueSeason.careerGodMode).toBeUndefined();
    const withGod = { ...team, seasons: [...team.seasons, { ...trueSeason, teamId: team.teamId }] };
    const result = simulateRemainingSeason({
      ...league,
      teams: [withGod, ...league.teams.slice(1)],
      settings: { ...league.settings, injuriesEnabled: false },
    }, 77);
    const player = result.teams[0].seasons.find(p => p.playerId === meta.playerId)!;
    const stats = player.seasonStats!;
    expect(stats.gamesPlayed).toBeGreaterThan(5);
    expect(Number.isSafeInteger(stats.points)).toBe(true);
    expect(stats.points / stats.gamesPlayed).toBeGreaterThan(points * 0.95);
    expect(stats.points / stats.gamesPlayed).toBeLessThan(points * 1.05);
    for (const stat of [stats.dreb, stats.ast, stats.stl, stats.blk]) {
      expect(stat / stats.gamesPlayed).toBeGreaterThan(other * 0.9);
      expect(stat / stats.gamesPlayed).toBeLessThan(other * 1.15);
    }
    const game = simulateGame({ home: withGod, away: league.teams[1], settings: { ...league.settings, seed: 77 } });
    expect(game.possessionLog.filter(event => event.action === action)).toHaveLength(game.regulationPeriods!);
    expect(game.possessionLog.at(-1)?.homeScoreAfter).toBe(game.homeBox.points);
    const godLine = game.homeBox.players[meta.playerId];
    expect(2 * godLine.fgm + godLine.tpm + godLine.ftm).toBe(godLine.points);
    expect(Object.values(game.homeBox.players).reduce((total, line) => total + line.points, 0)).toBe(game.homeScore);
    expect(Object.values(game.awayBox.players).reduce((total, line) => total + line.ba, 0)).toBeGreaterThanOrEqual(godLine.blk);
    expect(Object.values(game.awayBox.players).reduce((total, line) => total + line.tov, 0)).toBeGreaterThanOrEqual(godLine.stl);
  });

  it('multiplies the exact five-stat line by five after each completed career season', { tags: 'long' }, () => {
    const initial = generateFullLeague(21, 4, 10, 6, '2026', { priorSeasons: false });
    const draft = autoPlayToDraft(initial.league, initial.extras, null, DEFAULT_AWARD_SETTINGS, 1);
    const prime = primeFromSandbox(sandboxBuild(120));
    let meta: CareerMeta = {
      ...newCareerMeta('growth', 7, 'sandbox', { name: 'Growth Test', pos: 'SF', jersey: 7 }, prime, 'exact', 'Growth Test', '2026', startProgress()),
      autopilot: true, godMode: 'growth', extendedRatings: true,
    };
    const joined = joinDraft(draft.league, draft.extras, meta);
    let world = autoPlayFromDraft(joined.league, joined.extras, null, 2, draft.partial);
    for (const expected of [1, 5, 25, 125]) {
      const finished = autoPlayToDraft(world.league, world.extras, null, DEFAULT_AWARD_SETTINGS, 100 + expected);
      const landed = landSeason(meta, finished.league, finished.extras, finished.partial.season);
      const stats = landed.year!.stats;
      expect(stats.gamesPlayed).toBeGreaterThan(0);
      for (const total of [stats.points, stats.oreb + stats.dreb, stats.ast, stats.stl, stats.blk]) {
        expect(total).toBe(expected * stats.gamesPlayed);
      }
      meta = landed.meta;
      if (expected === 125) break;
      const [offer] = freeAgentOffers(landed.league, landed.extras, meta);
      const next = offer ? signOffer(landed.league, landed.extras, meta, offer) : landed;
      world = autoPlayFromDraft(next.league, next.extras, null, 200 + expected, finished.partial);
    }
  });

  it('never counts for XP, achievements or the online boards', () => {
    const retired = (mode: CareerMeta['mode'], id: string) => ({ version: 1, id, mode, playerId: 'Max Out', status: 'retired', updatedAt: 1, years: [{ season: '2026-27', age: 19, awards: [{ key: 'mvp' }], stats: { gamesPlayed: 82, points: 3000 } }],
      retired: { age: 35, season: '2042-43', legacy: 150, rank: 1, hallOfFame: 'first-ballot' } }) as unknown as CareerMeta;
    expect(isSandboxCareer(retired('sandbox', 'a'))).toBe(true);
    const cache = careerCacheOf([retired('sandbox', 'a')]);
    expect(cache.retired).toBe(0);
    expect(cache.legacy).toBe(0);
    expect(careerCacheOf([retired('wheel', 'b')]).retired).toBe(1);
    const d = derive({ version: 1, updatedAt: 1, storage: {}, careers: [retired('sandbox', 'a')] });
    expect(d.players).toHaveLength(0);
  });
});

describe('Franchise stars lift their team', () => {
  it('starts at a true superstar and caps', () => {
    expect(starLift(STAR_FROM)).toBe(0);
    expect(starLift(80)).toBe(0);
    expect(starLift(95)).toBeGreaterThan(0.04);
    expect(starLift(100)).toBeGreaterThan(starLift(95));
    expect(starLift(120)).toBe(STAR_MAX);
  });
});
