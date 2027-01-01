import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NBA_HISTORY_URL, parseNbaHistory } from '../history/nbaHistoryData';
import { CURRENT_HISTORICAL_ATTRIBUTES } from '../history/datasetInfo';
import { acceptAttempt, attemptLimit, HARD_ATTEMPTS, newHunt, nextTasks, rarity, runtimeLimit } from '../milestone/hunt';
import { checkMilestone, planHunt, type HuntConfig, type Milestone } from '../milestone/model';
import { cannotRecover, evaluate, type Observation } from '../milestone/evaluate';
import { playerPreview, prepareHunt, type HuntWorld } from '../milestone/player';
import { simulateHuntAttempt } from '../milestone/simulate';
import { autoPlayFromDraft, autoPlayToDraft } from '../simulation/autoPlay';
import { DEFAULT_AWARD_SETTINGS } from '../simulation/awards';
import { simulateGame } from '../simulation/engine/game';
import { createMilestonePerformance, historicEndgame, recordMilestoneShot, updateHistoricForm } from '../simulation/engine/milestonePerformance';
import { emptyStatLine } from '../simulation/boxscore';
import { RNG } from '../simulation/engine/rng';
import { teamGameInput } from '../simulation/league';
import type { PlayerSeason } from '../simulation/types';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { gameFeatsRecord } from '../simulation/gameFeats';
import { gameEvidence } from '../simulation/playerDevelopment';
import { findPlayer, newCareerMeta, removeFromLeague, retire, startOnTeam } from '../career/career';
import { primeFromSandbox, sandboxBuild, startProgress } from '../career/create';
import { careerPlayerForHunt } from '../milestone/careerPlayer';
import { emptySeasonStatTotals } from '../simulation/types';
import { decodeHuntChallenge, encodeHuntChallenge, RECORD_CHALLENGES } from '../milestone/challenges';

const goal = (id: number, unit: Milestone['unit'], metric: string, value: number): Milestone =>
  ({ id, unit, groups: [[{ metric, op: '>=', value, minimum: 1 }]] });
let nbaHistory: ReturnType<typeof parseNbaHistory> | undefined;
const historicalFixture = () => nbaHistory ??= parseNbaHistory(readFileSync(`public/${NBA_HISTORY_URL}`));
const options: HuntConfig = {
  player: 'curryst01', endYear: 2016, mode: 'independent', sample: 'first', attempts: 100, minutes: 1,
  continuous: false, resources: 2, injuries: true, pace: 'realistic', difficulty: 'normal', seasonGames: 10,
  seed: 789, milestones: [goal(1, 'game', 'points', 40)],
};
const observation: Observation = { unit: 'season', key: '2026:season', season: '2026', detail: '', team: 'Team',
  stats: { 'avg.points': 40.5, 'avg.ast': 10, tpPct: 50, tpa: 19, games: 60 } };

it('replays an imported Career build with its own attributes and fresh stats', { tags: 'long' }, async () => {
  const data = historicalFixture();
  const base = prepareHunt(data, options);
  const identity = { name: 'Stephen Curry', pos: 'PG' as const, jersey: 7 };
  const meta = newCareerMeta('career-1', 3, 'sandbox', identity, primeFromSandbox(sandboxBuild(88)), 'exact',
    identity.name, '2040', startProgress());
  meta.extendedRatings = true;
  meta.locks = { 'offense.threePoint': 250 };
  const source = removeFromLeague(base.league, base.extras, base.playerId);
  const custom = startOnTeam(source.league, source.extras, meta, 'BOS');
  const player = findPlayer(custom.league, custom.extras, meta.playerId)!.player;
  player.season = '2040';
  player.seasonStats = { ...emptySeasonStatTotals(), points: 999, gamesPlayed: 10 };
  const snapshot = careerPlayerForHunt(meta, { ...custom, id: meta.id, phase: 'inSeason' });
  const careerConfig: HuntConfig = {
    ...options, player: meta.id, playerSource: 'career', endYear: 0, careerPlayer: snapshot,
    careerStart: { teamId: 'LAL', age: 24, progression: 'fixed' }, playerTuning: { rotation: 'starter' },
  };
  const hunt = prepareHunt(data, careerConfig);
  const imported = findPlayer(hunt.league, hunt.extras, hunt.playerId)!.player;
  const original = hunt.league.teams.flatMap(team => team.seasons).find(p => p.real?.id === options.player);
  expect(hunt.start).toBe(data.manifest.coverage.supportedStartYears[1]);
  expect(imported.playerId).not.toBe(original?.playerId);
  expect(original).toBeDefined();
  expect(imported).toMatchObject({ teamId: 'LAL', age: 24, attributes: player.attributes, tendencies: player.tendencies,
    extendedCareerRatings: true, development: { progressionMultiplier: 0 } });
  expect(imported.attributes.offense.threePoint).toBe(250);
  expect(imported.careerPlayer).toBeUndefined();
  expect(imported.seasonStats).toBeUndefined();
  expect(imported.careerHistory).toBeUndefined();
  expect(player.seasonStats.points).toBe(999);
  const goals = [goal(1, 'game', 'minutes', 1)];
  const attempt = await simulateHuntAttempt(hunt, 'game', 76, goals);
  const record = attempt.matches[1]!;
  expect(record.success).toBe(true);
  const reloaded = prepareHunt(data, JSON.parse(JSON.stringify(careerConfig)) as HuntConfig);
  expect(decodeHuntChallenge(encodeHuntChallenge(careerConfig)).careerPlayer?.build.attributes).toEqual(player.attributes);
  const replay = await simulateHuntAttempt(reloaded, 'game', 76, goals, { inspect: record.observation.key });
  expect(replay.matches).toEqual(attempt.matches);
  expect(replay.box?.homeBox.players[hunt.playerId] ?? replay.box?.awayBox.players[hunt.playerId]).toBeDefined();
  const retired = retire(meta, data, player.season, player.age, player);
  expect(careerPlayerForHunt(retired).build).toEqual(snapshot.build);
  expect(careerPlayerForHunt({ ...retired, retiredBuild: undefined }).reconstructed).toBe(true);
});

it('round-trips record challenges and tallies paired attempts and sole misses', () => {
  const preset = RECORD_CHALLENGES[2];
  const milestone = { id: 1, unit: preset.unit, groups: [preset.conditions] };
  const config: HuntConfig = { ...options, seed: 52, milestones: [milestone], comparison: { player: 'jordami01', endYear: 1988 } };
  expect(decodeHuntChallenge(encodeHuntChallenge(config))).toEqual(config);
  expect(() => decodeHuntChallenge('CVH1.bad!')).toThrow(/valid/);
  const scenario = newHunt(config, 'pair');
  const task = nextTasks(scenario, 1)[0];
  const a = evaluate(milestone, { ...observation, stats: { mvp: 1, dpoy: 0 } })!;
  const b = evaluate(milestone, { ...observation, stats: { mvp: 1, dpoy: 1 } })!;
  const counts = { games: 100, seasons: 1, careers: 0 };
  const result = acceptAttempt(scenario, task, {
    matches: { 1: a }, counts,
    comparison: { matches: { 1: b }, counts },
  }, 30);
  expect(result.config.sample).toBe('fixed');
  expect(result.counts.games).toBe(200);
  expect(result.milestones[1].paired).toEqual({ attempts: 1, both: 0, primary: 0, comparison: 1 });
  expect(result.milestones[1].conditions?.[0]).toEqual([
    { checked: 1, failed: 0, onlyMiss: 0 }, { checked: 1, failed: 1, onlyMiss: 1 },
  ]);
});

it('evaluates consecutive appearances inside a season and keeps unrelated game records', async () => {
  const milestone = { ...goal(1, 'game', 'minutes', 0.1), streak: 2 };
  const { league, extras } = generateFullLeague(354, 4, 10, 8, '2025', { priorSeasons: false });
  const team = league.teams[0];
  const playerId = team.seasons[0].playerId;
  const world: HuntWorld = { league: { ...league, settings: { ...league.settings, injuriesEnabled: false } }, extras,
    playerId, teamId: team.teamId, start: 2025, simulationDetail: 'fast' };
  expect(planHunt({ ...options, milestones: [milestone] })).toEqual([{ scope: 'season', ids: [1] }]);
  const result = await simulateHuntAttempt(world, 'season', 43, [milestone], { records: true });
  expect(result.matches[1]).toMatchObject({ success: true, streak: 2 });
  expect(result.records?.points?.value).toBeGreaterThan(0);
  const awayGoal = { ...goal(2, 'playoffGame', 'points', 20), opponent: { player: 'Opponent', away: true, homeCourtAdvantage: true } };
  const game = { ...observation, unit: 'playoffGame' as const, stats: { points: 25 },
    opponent: { players: ['Opponent'], away: true, topFiveDefense: false, homeCourtAdvantage: true } };
  expect(evaluate(awayGoal, game)?.success).toBe(true);
  expect(evaluate(awayGoal, { ...game, opponent: { ...game.opponent, players: [] } })).toBeUndefined();
  expect(evaluate(awayGoal, { ...game, opponent: { ...game.opponent, homeCourtAdvantage: false } })).toBeUndefined();
}, 30_000);

describe('Milestone Hunt conditions', () => {
  it('keeps AND conditions in one observation and applies the denominator for each OR branch', () => {
    const item: Milestone = { id: 1, unit: 'season', groups: [
      [{ metric: 'avg.points', value: 40, op: '>', minimum: 65 }, { metric: 'avg.ast', value: 10, op: '=', minimum: 50 }],
      [{ metric: 'tpPct', value: 50, op: '>=', minimum: 20 }],
    ] };
    expect(evaluate(item, observation)).toBeUndefined();
    expect(evaluate(item, { ...observation, stats: { ...observation.stats, tpa: 20 } })?.success).toBe(true);
    expect(evaluate(item, { ...observation, stats: { ...observation.stats, games: 65 } })?.success).toBe(true);
  });

  it('detects impossible ranges, fractional integer counts and sample sizes', () => {
    const impossible = goal(1, 'game', 'fgPct', 101);
    const conflict = goal(2, 'game', 'points', 40);
    conflict.groups[0].push({ metric: 'points', value: 40, op: '<', minimum: 1 });
    const fractional = goal(3, 'game', 'points', 0.5);
    fractional.groups[0][0].op = '=';
    const tooFew = goal(4, 'season', 'avg.points', 40);
    tooFew.groups[0][0].minimum = 12;
    for (const item of [impossible, conflict, fractional, tooFew]) expect(checkMilestone(item, 10).impossible).toBe(true);
    expect(checkMilestone(goal(5, 'game', 'points', 100), 10).impossible).toBe(false);
    expect(checkMilestone(goal(6, 'game', 'alien', 100), 10).error).toBeTruthy();
  });

  it('only ends a career early when every OR branch is irreversibly lost', () => {
    const first = goal(1, 'career', 'points', 100);
    first.groups[0][0].op = '<';
    const career = { ...first, groups: [...first.groups, [{ metric: 'rebounds', value: 100, minimum: 1, op: '<=' as const }]] };
    expect(cannotRecover(career, { points: 100, rebounds: 100 })).toBe(false);
    expect(cannotRecover(career, { points: 100, rebounds: 101 })).toBe(true);
    expect(cannotRecover(goal(2, 'career', 'avg.points', 25), { 'avg.points': 10 })).toBe(false);
  });

  it('groups compatible simulations and keeps combined successes in the same attempt', () => {
    const milestones = [goal(1, 'season', 'points', 10), goal(2, 'playoffs', 'wins', 1), goal(3, 'career', 'age', 38), ...options.milestones.map(m => ({ ...m, id: 4 }))];
    expect(planHunt({ ...options, milestones })).toEqual([
      { scope: 'game', ids: [4] }, { scope: 'playoffs', ids: [1, 2] }, { scope: 'career', ids: [3] },
    ]);
    expect(planHunt({ ...options, mode: 'combined', milestones })).toEqual([{ scope: 'career', ids: [1, 2, 3, 4] }]);
    let state = newHunt({ ...options, milestones: milestones.slice(0, 2), mode: 'combined' }, 'one');
    const hit = { observation, success: true, distance: 0 };
    for (const matches of [{ 1: hit }, { 2: hit }, { 1: hit, 2: hit }]) {
      const task = nextTasks(state, 1)[0];
      state = acceptAttempt(state, task, { matches, counts: { games: 20, seasons: 1, careers: 0 } }, 100);
    }
    expect(state.jointFirst?.[1].attempt).toBe(3);
    expect(state.milestones[1].first?.attempt).toBe(1);
    expect(state.milestones[2].first?.attempt).toBe(2);
    expect(state.reason).toBe('achieved');
  });

  it('does not resample completed independent milestones and reports fixed-sample uncertainty', () => {
    const state = newHunt({ ...options, milestones: [goal(1, 'season', 'points', 10), goal(2, 'career', 'age', 38)] }, 'one');
    const first = nextTasks(state, 2)[0];
    const next = acceptAttempt(state, first, { counts: { games: 50, seasons: 1, careers: 0 },
      matches: { 1: { observation, success: true, distance: 0 } } }, 100);
    expect(nextTasks(next, 2).every(task => task.scope === 'career')).toBe(true);
    expect(rarity(1, 1)).toBeUndefined();
    expect(rarity(0, 100)?.high).toBeGreaterThan(0.03);
    expect(rarity(50, 100)?.rate).toBe(0.5);
  });

  it('continues reserving deterministic seeds while other workers finish out of order', () => {
    const hunt = newHunt({ ...options, milestones: [goal(1, 'game', 'points', 60), goal(2, 'career', 'age', 45)] }, 'workers');
    const original = nextTasks(hunt, 5);
    const first = nextTasks(hunt, 2);
    expect(nextTasks(hunt, 3, first)).toEqual(original.slice(2));
    const committed = acceptAttempt(hunt, first[0], { counts: { games: 1, seasons: 0, careers: 0 }, matches: {} }, 10);
    expect(nextTasks(committed, 3, first.slice(1))).toEqual(original.slice(2));
  });

  it('keeps the latest eligible result and next closest attempt separately', () => {
    const target: Milestone = { id: 1, unit: 'game', groups: [[{ metric: 'points', op: '=', value: 40, minimum: 1 }]] };
    let state = newHunt({ ...options, sample: 'fixed', milestones: [target] }, 'comparison');
    const counts = { games: 1, seasons: 0, careers: 0 };
    const score = (points: number) => evaluate(target, {
      unit: 'game', key: String(points), season: '2025', team: 'Test', detail: '', stats: { points },
    });
    for (const [closest, last] of [[34, 34], [42, 30], [37, 37], [56, 56]] as const) {
      state = acceptAttempt(state, nextTasks(state, 1)[0], { matches: { 1: score(closest) }, latestMatches: { 1: score(last) }, counts }, 100);
      if (closest === 42) expect(state.milestones[1].latest?.observation.stats.points).toBe(30);
    }
    state = acceptAttempt(state, nextTasks(state, 1)[0], { matches: {}, counts }, 100);
    expect(state.milestones[1]).toMatchObject({
      best: { attempt: 2, observation: { stats: { points: 42 } } },
      nextClosest: { attempt: 3, observation: { stats: { points: 37 } } },
      latest: { attempt: 4, observation: { stats: { points: 56 } } },
      eligible: 4,
      evaluated: 5,
    });
  });
});

it('rewards an actual hot streak with usage and cools it again without editing ratings', () => {
  const { league } = generateFullLeague(32, 4, 10, 8, '2026', { priorSeasons: false });
  const [player] = league.teams[0].seasons;
  const original = structuredClone(player.attributes);
  const state = createMilestonePerformance([player], 42, true).get(player.playerId)!;
  const usage = state.usage;
  for (let make = 0; make < 3; make++) recordMilestoneShot(state, true);
  expect(state.usage).toBeGreaterThan(usage);
  recordMilestoneShot(state, false);
  expect(state.usage).toBe(usage);
  expect(player.attributes).toEqual(original);
});

it('builds and cools historic shot form, and weighs a legitimately close scoring mark', () => {
  const { league } = generateFullLeague(32, 4, 10, 8, '2026', { priorSeasons: false });
  const [player] = league.teams[0].seasons;
  const form = createMilestonePerformance([player], 42, true, true).get(player.playerId)!;
  const line = { ...emptyStatLine(player.playerId), points: 48, fga: 28, fgm: 19, ftm: 6 };
  for (let shot = 0; shot < 6; shot++) recordMilestoneShot(form, true);
  updateHistoricForm(form, line, .84);
  expect(form.historic!.accuracy).toBeGreaterThan(.015);
  expect(form.historic!.accuracy).toBeLessThanOrEqual(.027);
  expect(form.historic!.pursuit).toBeGreaterThan(.8);
  expect(form.historic!.extraMinutes).toBeGreaterThan(6);
  const hot = form.historic!.accuracy;
  for (let miss = 0; miss < 4; miss++) recordMilestoneShot(form, false);
  updateHistoricForm(form, { ...line, fga: 32 }, .95);
  expect(form.historic!.accuracy).toBeLessThan(hot);
  updateHistoricForm(form, { ...line, points: 50 }, .95);
  expect(form.historic!.pursuit).toBe(0);
});

it('uses clock tactics only in closing periods and respects the era’s three-point line', () => {
  expect(historicEndgame(-6, 55, true, true)).toMatchObject({ clutch: true, hurry: true, canFoul: false, threeWeight: 1.8 });
  expect(historicEndgame(-6, 18, false, true)).toMatchObject({ hurry: true, threeWeight: 1 });
  expect(historicEndgame(3, 18, true, true)).toMatchObject({ clutch: true, hurry: false, canFoul: true });
  expect(historicEndgame(4, 12, true, false)).toMatchObject({ clutch: false, hurry: false, canFoul: false });
  expect(historicEndgame(0, 11, true, true).canFoul).toBe(false);
  expect(historicEndgame(18, 11, true, true).canFoul).toBe(false);
});

it('records intentional fouls, short trips and bonus free throws consistently in detailed and lightweight games', () => {
  const { league } = generateFullLeague(139, 4, 12, 6, '2026', { priorSeasons: false });
  const [home, away] = league.teams;
  let bonusFouls = 0;
  for (let seed = 11; seed < 60 && bonusFouls === 0; seed++) {
    const input = { home, away, settings: { ...league.settings, seed, milestonePerformance: 'historic-v2' as const } };
    const full = simulateGame(input);
    for (let index = 0; index < full.possessionLog.length; index++) {
      const play = full.possessionLog[index];
      if (play.debug?.intentionalFoul !== true) continue;
      expect(play.quarter).toBeGreaterThanOrEqual(4);
      expect(play.durationSeconds).toBeLessThanOrEqual(4);
      expect(play.result).toBe('FOUL');
      const preceding = full.possessionLog[index - 1];
      const priorMargin = preceding.homeScoreAfter - preceding.awayScoreAfter;
      expect(play.offenseTeamId === home.teamId ? priorMargin : -priorMargin).toBeGreaterThan(0);
      if (play.debug.retainsBall === true) {
        expect(play.playback?.freeThrows).toBeUndefined();
        if (play.clockSeconds > play.durationSeconds!) expect(full.possessionLog[index + 1]?.offenseTeamId).toBe(play.offenseTeamId);
      } else {
        expect(play.playback?.freeThrows?.attempted).toBe(2);
        bonusFouls++;
      }
    }
    const lightweight = simulateGame({ ...input, capture: 'simulation' });
    expect(lightweight.homeBox).toEqual(full.homeBox);
    expect(lightweight.awayBox).toEqual(full.awayBox);
    expect(lightweight.injuries).toEqual(full.injuries);
    expect(lightweight.endingFatigue50).toEqual(full.endingFatigue50);
  }
  expect(bonusFouls).toBeGreaterThan(0);
});

it('uses the shared rare high-volume rule while preserving archived hunt settings', { tags: 'long' }, () => {
  const history = historicalFixture();
  const tuned = prepareHunt(history, { ...options, seasonGames: 0, performance: 'streaks-v1' });
  const standard = prepareHunt(history, { ...options, seasonGames: 0 });
  expect(standard.league.settings.milestonePerformance).toBe('classic');
  expect(tuned.league.settings.milestonePerformance).toBe('streaks-v1');
  expect(tuned.league.settings.ratingBalance).toBe('classic');
  const current = prepareHunt(history, { ...options, ratingBalance: 'calibrated-v1' });
  expect(current.league.settings.ratingBalance).toBe('calibrated-v1');
  expect(prepareHunt(history, { ...options, ratingBalance: 'impact-v2' }).league.settings.ratingBalance).toBe('impact-v2');
  expect(prepareHunt(history, { ...options, ratingBalance: 'role-v3' }).league.settings.ratingBalance).toBe('role-v3');
  expect(prepareHunt(history, { ...options, ratingBalance: 'role-v4' }).league.settings.ratingBalance).toBe('role-v4');
  const choices = tuned.league.schedule.filter(g => g.homeTeamId === tuned.teamId || g.awayTeamId === tuned.teamId);
  const nearest: number[] = [];
  for (let i = 0; i < 1200 && nearest.length < 12; i++) {
    const seed = new RNG(i * 7919 + 1609).nextInt(2_000_000_000);
    const game = choices[new RNG(seed).nextInt(choices.length)];
    const home = teamGameInput(tuned.league, game.homeTeamId), away = teamGameInput(tuned.league, game.awayTeamId);
    const roster: PlayerSeason[] = [...home.seasons, ...away.seasons];
    if ((createMilestonePerformance(roster, seed, true).get(tuned.playerId)?.baseUsage ?? 0) < 2) continue;
    const result = simulateGame({ home, away, capture: 'box', settings: { ...tuned.league.settings, seed } });
    expect(simulateGame({ home, away, capture: 'box', settings: { ...tuned.league.settings, seed, milestonePerformance: undefined } })).toEqual(result);
    nearest.push((result.homeBox.players[tuned.playerId] ?? result.awayBox.players[tuned.playerId]).tpa);
  }
  expect(nearest).toHaveLength(12);
  expect(nearest.some(attempts => attempts >= 20 && attempts <= 25)).toBe(true);
});

it('can reach extreme shot volume and minutes on a seeded Curry night with fatigue still active', async () => {
  const history = historicalFixture();
  const seed = 40_899_403;
  const milestones = [goal(1, 'game', 'fga', 40), goal(2, 'game', 'minutes', 40)];
  const config = { ...options, seasonGames: 0, milestones };
  const current = prepareHunt(history, { ...config, performance: 'historic-v2' });
  const archive = prepareHunt(history, { ...config, performance: 'streaks-v1' });
  const result = await simulateHuntAttempt(current, 'game', seed, milestones);
  expect(result.matches[1]?.success).toBe(true);
  expect(result.matches[2]?.success).toBe(true);
  const inspect = result.matches[1]!.observation.key;
  const detailed = await simulateHuntAttempt(current, 'game', seed, milestones, { inspect });
  expect(detailed.matches).toEqual(result.matches);
  expect(detailed.box?.endingFatigue50?.[current.playerId]).toBeGreaterThan(0);
  const prior = await simulateHuntAttempt(archive, 'game', seed, milestones);
  expect(prior.matches[1]?.success).toBe(false);
}, 25_000);

describe('Seeded detailed versus rapid parity', () => {
  const base = generateFullLeague(32, 6, 11, 8, '2026', { priorSeasons: false });
  const playerId = base.league.teams[0].seasons[0].playerId;
  const world = { ...base, playerId, teamId: base.league.teams[0].teamId, start: 2026 } satisfies HuntWorld;

  it('matches every full box score, injury roll and final fatigue over 256 paired games', { tags: 'long' }, () => {
    for (let i = 0; i < 256; i++) {
      const settings = { ...base.league.settings, seed: i + 500, injuryFrequencyMultiplier: i % 2 ? 1 : 4 };
      const input = { home: base.league.teams[0], away: base.league.teams[1 + (i % 5)], settings };
      const full = simulateGame(input);
      const rapid = simulateGame({ ...input, capture: 'box' });
      expect(rapid).toEqual({ ...full, topPlays: undefined, possessionLog: [] });
    }
  });

  it('preserves records, training, awards, playoff boxes and rollover for seeded seasons and careers', { tags: 'long' }, () => {
    const condensed = (snapshot: typeof base.league) => ({
      teams: snapshot.teams,
      awards: snapshot.franchiseHistory?.at(-1)?.fullAwards,
      seasons: snapshot.franchiseHistory?.at(-1)?.teamSeasons,
      scores: snapshot.schedule.map(g => [g.result?.homeScore, g.result?.awayScore]),
      injuries: snapshot.injuries,
      recordBook: snapshot.recordBook,
      retired: snapshot.retiredPlayers,
    });
    const quick = generateFullLeague(31, 4, 10, 6, '2026', { priorSeasons: false });
    quick.league.settings.gamesPerSeason = 6;
    quick.league.teams[0].seasons[0].age = 35;
    for (const seed of [79, 282, 1067]) {
      let detailed = quick;
      let rapid = quick;
      for (let year = 0; year < 3; year++) {
        const sd = seed + year * 101_111;
        const a = autoPlayToDraft(detailed.league, detailed.extras, null, DEFAULT_AWARD_SETTINGS, sd);
        const b = autoPlayToDraft(rapid.league, rapid.extras, null, DEFAULT_AWARD_SETTINGS, sd, undefined, true);
        expect(condensed(b.league)).toEqual(condensed(a.league));
        expect(b.extras.contracts).toEqual(a.extras.contracts);
        detailed = autoPlayFromDraft(a.league, a.extras, null, sd, a.partial);
        rapid = autoPlayFromDraft(b.league, b.extras, null, sd, b.partial);
        expect(condensed(rapid.league)).toEqual(condensed(detailed.league));
      }
    }
  });

  it('loads a historical version, evaluates actual games and reconstructs the same result', async () => {
    const data = historicalFixture();
    const preview = playerPreview(data, options.player, options.endYear)!;
    expect(preview.player.displayName).toBe('Stephen Curry');
    const historical = prepareHunt(data, options);
    const scoring = [goal(1, 'game', 'minutes', 1)];
    const result = await Promise.all(Array.from({ length: 5 }, async (_, i) => {
      const seed = 80 + i;
      const attempt = await simulateHuntAttempt(historical, 'game', seed, scoring);
      const found = attempt.matches[1];
      if (!found?.success) return false;
      const replay = await simulateHuntAttempt(historical, 'game', seed, scoring, { inspect: found.observation.key });
      expect(replay.matches).toEqual(attempt.matches);
      expect(replay.box?.possessionLog.length).toBeGreaterThan(0);
      return true;
    }));
    expect(result).toContain(true);
    expect(historical.league.schedule.every(g => !g.played)).toBe(true);
    expect((await simulateHuntAttempt(world, 'game', 1, scoring)).counts.games).toBe(1);
  }, 35_000);

  it('uses real qualification and retirement to evaluate playoff and career milestones', async () => {
    const generated = generateFullLeague(19, 4, 10, 6, '2026', { priorSeasons: false });
    const team = generated.league.teams[0];
    const player = team.seasons[0];
    team.seasons[0] = { ...player, age: 45 };
    generated.league.settings.gamesPerSeason = 6;
    const fixture = { ...generated, playerId: player.playerId, teamId: team.teamId, start: 2026 };
    const milestones = [goal(1, 'game', 'minutes', 0.1), goal(2, 'season', 'games', 1),
      goal(3, 'series', 'wins', 0), goal(4, 'playoffs', 'wins', 0), goal(5, 'career', 'age', 45)];
    const result = await simulateHuntAttempt(fixture, 'career', 100, milestones);
    expect(result.counts.careers).toBe(1);
    expect(result.matches[1]?.success).toBe(true);
    expect(result.matches[2]?.success).toBe(true);
    expect(result.matches[3]?.success).toBe(true);
    expect(result.matches[4]?.success).toBe(true);
    expect(result.matches[5]?.success).toBe(true);
    const fast = await simulateHuntAttempt({ ...fixture, simulationDetail: 'fast' }, 'career', 100, milestones);
    expect(fast.counts.careers).toBe(1);
    expect(fast.matches[1]?.success).toBe(true);
    expect(fast.matches[2]?.success).toBe(true);
    expect(fast.matches[5]?.success).toBe(true);
  }, 25_000);
});

it('supports ten million fixed attempts and lets each limit be configured independently', () => {
  const config = { ...options, attempts: HARD_ATTEMPTS, sample: 'fixed' as const };
  expect(attemptLimit(config)).toBe(10_000_000);
  const unlimited = { ...config, continuous: true };
  expect(attemptLimit(unlimited)).toBe(Infinity);
  expect(runtimeLimit({ ...unlimited, minutes: 60 })).toBe(60 * 60_000);
  expect(runtimeLimit({ ...unlimited, minutes: 24 * 60 })).toBe(24 * 3_600_000);
  expect(runtimeLimit({ ...unlimited, minutes: Infinity })).toBe(24 * 3_600_000);
  const noRuntimeLimit = { ...config, minutes: 'unlimited' as const };
  expect(runtimeLimit(noRuntimeLimit)).toBe(Infinity);
  expect(attemptLimit(noRuntimeLimit)).toBe(10_000_000);
  const hunt = newHunt(unlimited, 'unlimited');
  const [task] = nextTasks({ ...hunt, attempts: 10_000_000 }, 1);
  expect(task.attempt).toBe(10_000_001);
  expect(acceptAttempt(hunt, task, { matches: {}, counts: { games: 1, seasons: 0, careers: 0 } }, 1).reason).toBeUndefined();
});

it('ends a lightweight career after a permanent total while retirement goals still use completed careers', async () => {
  const { league, extras } = generateFullLeague(72, 4, 10, 6, '2026', { priorSeasons: false });
  const team = league.teams[0];
  const player = team.seasons[0];
  team.seasons[0] = { ...player, age: 45 };
  const world: HuntWorld = { league, extras, teamId: team.teamId, playerId: player.playerId, start: 2026, simulationDetail: 'fast' };
  const points = goal(1, 'career', 'points', 1);
  const early = await simulateHuntAttempt(world, 'career', 100, [points]);
  expect(early.matches[1]?.success).toBe(true);
  expect(early.matches[1]?.observation.detail).toBe('Milestones reached during the career');
  expect(early.counts.careers).toBe(0);
  const complete = await simulateHuntAttempt(world, 'career', 100, [points, goal(2, 'career', 'age', 45)]);
  const reference = await simulateHuntAttempt({ ...world, lightweight: false }, 'career', 100, [points, goal(2, 'career', 'age', 45)]);
  expect(complete.matches[2]?.success).toBe(true);
  expect(complete.matches[1]?.observation.stats.points).toBe(reference.matches[1]?.observation.stats.points);
  expect(complete.counts).toEqual(reference.counts);
  expect(early.counts.games).toBeLessThan(complete.counts.games);
}, 20_000);

it('collects identical development and award-relevant feats without replay commentary', () => {
  const { league } = generateFullLeague(122, 4, 11, 6, '2026', { priorSeasons: false });
  const home = teamGameInput(league, league.teams[0].teamId);
  const away = teamGameInput(league, league.teams[1].teamId);
  for (let seed = 1; seed <= 32; seed++) {
    const settings = { ...league.settings, seed, injuriesEnabled: true };
    const detailed = simulateGame({ home, away, settings });
    const lightweight = simulateGame({ home, away, settings, capture: 'simulation' });
    expect(lightweight.homeBox).toEqual(detailed.homeBox);
    expect(lightweight.awayBox).toEqual(detailed.awayBox);
    expect(lightweight.injuries).toEqual(detailed.injuries);
    expect(lightweight.endingFatigue50).toEqual(detailed.endingFatigue50);
    expect(gameEvidence(lightweight)).toEqual(gameEvidence(detailed));
    expect(gameFeatsRecord(lightweight)).toEqual(gameFeatsRecord(detailed));
  }
});

it('starts the selected version in a different era with custom minutes, usage and growth', async () => {
  const data = historicalFixture();
  const custom = prepareHunt(data, { ...options, injuries: false, attributeModel: CURRENT_HISTORICAL_ATTRIBUTES,
    careerStart: { seasonYear: 2005, teamId: 'LAL', age: 22, progression: 'fast' },
    playerTuning: { rotation: 'custom', customMinutes: 38, usage: 10, threePointVolume: 4, ignoreFatigue: true },
  });
  expect(custom.start).toBe(2005);
  expect(custom.teamId).toBe('LAL');
  const p = custom.league.teams.find(team => team.teamId === 'LAL')!.seasons.find(player => player.playerId === custom.playerId)!;
  expect(p).toMatchObject({ season: '2005', age: 22, development: { progressionMultiplier: 1.5 } });
  expect(p.attributes).toEqual(playerPreview(data, options.player, options.endYear)!.ratings.attributes);
  expect(p.careerHistory?.every(year => Number.parseInt(year.season, 10) < 2005)).toBe(true);
  expect(custom.league.settings.playerGameOverride).toMatchObject({
    playerId: p.playerId, regulationMinutes: [38, 38], usageMultiplier: 10, threePointMultiplier: 4, ignoreFatigue: true,
  });
  const goals = [goal(1, 'game', 'minutes', 0.1)];
  const attempt = await simulateHuntAttempt(custom, 'game', 76, goals);
  const rec = attempt.matches[1]!;
  expect(rec.observation.stats.minutes).toBeGreaterThan(0);
  expect(rec.observation.stats.minutes).toBeLessThanOrEqual(43);
  const inspected = await simulateHuntAttempt(custom, 'game', 76, goals, { inspect: rec.observation.key });
  expect(inspected.matches).toEqual(attempt.matches);
  expect(inspected.box?.endingFatigue50?.[p.playerId]).toBe(0);
}, 60_000);
