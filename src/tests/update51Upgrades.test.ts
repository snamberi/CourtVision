import { describe, expect, it } from 'vitest';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { simulateGame } from '../simulation/engine/game';
import { clutchPossessions, playOutRest, runClutchPossession } from '../simulation/takeTheCourt';
import { addSharedClip, makeClipCode, parseFilmTags, readClipCode, saveFilmMoment, setFilmNotes } from '../simulation/filmRoom';
import { gradeTrade } from '../simulation/tradeGrade';
import { rankedTrend, trendChange } from '../cloud/rankedTrend';
import { missedGoals, rerunMissedConfig, type HuntState } from '../milestone/hunt';
import { suggestPlayoffPlan } from '../simulation/playoffPlans';
import { addReviewCall } from '../retention/clutchReview';
import { DEFAULT_GAME_SETTINGS } from '../simulation/types';
import type { RankedSeasonRecap } from '../cloud/rankedLedger';

const start = () => generateFullLeague(2026, 4, 10, 8, '2026');

describe('Update 51 feature upgrades', () => {
  it('plays out the rest of the period after a new call without touching the saved game', () => {
    const { league } = start();
    const [home, away] = league.teams;
    const game = simulateGame({ home, away, settings: { ...DEFAULT_GAME_SETTINGS, seed: 433, injuriesEnabled: false } });
    const last = game.possessionLog.length - 1;
    game.possessionLog[last - 1] = { ...game.possessionLog[last - 1], homeScoreAfter: 100, awayScoreAfter: 99 };
    game.possessionLog[last] = { ...game.possessionLog[last], clockSeconds: 40 };
    const moment = clutchPossessions(game, home.seasons, away.seasons).at(-1)!;
    const handler = moment.offense.find(p => p.playerId === moment.entry.ballHandlerId)!;
    const call = runClutchPossession(game, moment, handler.playerId, 'shoot', handler.playerId);
    const before = JSON.stringify(game);
    const rest = playOutRest(game, moment, call);
    expect(JSON.stringify(game)).toBe(before);
    expect(rest.trips.map(trip => trip.clock)).toEqual([26, 12]);
    expect(rest.trips[0].teamId).not.toBe(moment.entry.offenseTeamId);
    const scored = rest.trips.reduce((sum, trip) => sum + trip.points, 0) + call.pointsScored;
    expect(rest.home + rest.away).toBe(100 + 99 + scored);
    expect(playOutRest(game, moment, call)).toEqual(rest);
    expect(rest.originalHome).toBe(game.homeScore);
  });

  it('keeps notes and tags on a clip and shares it as a code a friend can read', () => {
    const { league } = start();
    const [home, away] = league.teams;
    const game = simulateGame({ home, away, settings: { ...DEFAULT_GAME_SETTINGS, seed: 433, injuriesEnabled: false } });
    const played = { ...league, schedule: [{ ...league.schedule[0], played: true, result: game }] };
    const entry = game.possessionLog[10];
    const film = { title: 'Late “dagger” é', index: 10, clock: 'Q4 · 0:06', kind: 'Shot', playerId: entry.ballHandlerId, teamId: entry.offenseTeamId };
    expect(parseFilmTags('Clutch, defense ,clutch,#Game  Winner')).toEqual(['clutch', 'defense', 'game winner']);
    let saved = saveFilmMoment(played, league.schedule[0].id, film);
    saved = setFilmNotes(saved, saved.filmRoom![0].id, '  great read ', ['clutch']);
    saved = saveFilmMoment(saved, league.schedule[0].id, { ...film, title: 'Renamed “dagger” é' });
    expect(saved.filmRoom![0]).toMatchObject({ title: 'Renamed “dagger” é', note: 'great read', tags: ['clutch'] });
    const clip = readClipCode(makeClipCode(saved, saved.filmRoom![0]));
    expect(clip).toMatchObject({ title: 'Renamed “dagger” é', note: 'great read', tags: ['clutch'], events: entry.events });
    expect(clip.score).toBe(`${entry.awayScoreAfter}–${entry.homeScoreAfter}`);
    expect(() => readClipCode('CVF1-abc')).toThrow();
    expect(() => readClipCode('not a code')).toThrow();
    expect(addSharedClip(addSharedClip(saved, clip), clip).sharedFilm).toHaveLength(1);
    const cleared = setFilmNotes(saved, saved.filmRoom![0].id, ' ', []);
    expect(cleared.filmRoom![0].note).toBeUndefined();
    expect(cleared.filmRoom![0].tags).toBeUndefined();
  });

  it('grades a trade from both sides', () => {
    const { league, extras } = start();
    const [home, away] = league.teams;
    const trade = { id: 't1', season: league.season ?? '2026', teamA: home.teamId, teamB: away.teamId,
      fromA: [{ id: home.seasons[0].playerId, kind: 'player' as const, label: home.seasons[0].playerId }],
      fromB: [{ id: away.seasons[5].playerId, kind: 'player' as const, label: away.seasons[5].playerId }] };
    const traded = { ...league, stories50: { trades: [trade], drafts: [], duos: [] } };
    const mine = gradeTrade(traded, extras, trade, home.teamId);
    const theirs = gradeTrade(traded, extras, trade, away.teamId);
    expect([mine.yours, mine.theirs]).toEqual([theirs.theirs, theirs.yours]);
    if (mine.grade === 'won') expect(theirs.grade).toBe('lost');
    if (mine.grade === 'even') expect(theirs.grade).toBe('even');
    const pick = { ...trade, id: 't2', fromB: [{ id: 'pick:2027:1', kind: 'pick' as const, label: '2027 first' }], fromA: [] };
    const early = gradeTrade({ ...league, stories50: { trades: [pick], drafts: [], duos: [] } }, extras, pick, home.teamId);
    expect(early).toMatchObject({ grade: 'early', pendingPicks: 1 });
  });

  it('lines up Ranked seasons oldest first and compares the latest month', () => {
    const row = (season: string, points: number): RankedSeasonRecap =>
      ({ season, points, place: 1, best_place: 1, players: 10, points_by_mode: {}, finalized: false });
    const trend = rankedTrend([row('2026-12', 500), row('2026-10', 100), row('2026-11', 300)]);
    expect(trend.map(point => point.season)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(trendChange(trend)).toEqual({ points: 200, divisionChange: 'up' });
    expect(trendChange(trend.slice(0, 1))).toBeNull();
  });

  it('reruns only the missed goals of a finished hunt', () => {
    const milestones = [{ id: 1, unit: 'game' as const, groups: [] }, { id: 2, unit: 'game' as const, groups: [] }];
    const hunt = { config: { mode: 'independent', milestones }, milestones: { 1: { first: {} }, 2: {} }, jointSuccesses: 0 } as unknown as HuntState;
    expect(missedGoals(hunt)).toEqual([2]);
    expect(rerunMissedConfig(hunt)?.milestones.map(m => m.id)).toEqual([2]);
    const combined = { ...hunt, config: { ...hunt.config, mode: 'combined' as const } };
    expect(rerunMissedConfig({ ...combined, jointSuccesses: 1 })).toBeNull();
    expect(rerunMissedConfig({ ...hunt, milestones: { 1: {}, 2: {} } } as unknown as HuntState)).toBeNull();
  });

  it('suggests a playoff plan with five starters and a closing group', () => {
    const { league } = start();
    const [home, away] = league.teams;
    const { plan, reasons } = suggestPlayoffPlan(league, home, away);
    expect(plan.starters).toHaveLength(5);
    expect(plan.closing).toHaveLength(5);
    expect(new Set(plan.closing).size).toBe(5);
    expect(reasons.length).toBeGreaterThan(0);
    const scorer = away.seasons[0];
    const stats = { gamesPlayed: 10, minutes: 360, points: 320, fgm: 110, fga: 220, tpm: 40, tpa: 120, ftm: 60, fta: 70,
      oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0, ba: 0, blkAtt: 0, clutchPoints: 0 };
    const hot = { ...away, seasons: [{ ...scorer, seasonStats: stats }, ...away.seasons.slice(1)] };
    const doubled = suggestPlayoffPlan(league, home, hot).plan;
    expect(doubled.double).toBe(scorer.playerId);
    expect(doubled.scheme).toBe('switch');
  });

  it('collects one review line per Clutch Calls answer and starts fresh each round', () => {
    const call = { situation: 'Down 2, 8 seconds left', picked: 'Drive', correct: false, answer: 'Corner three', explanation: 'The help collapses.' };
    const one = addReviewCall({ round: '', calls: [] }, 'r1', call);
    const two = addReviewCall(one, 'r1', { ...call, correct: true });
    expect(two.calls).toHaveLength(2);
    expect(addReviewCall(two, 'r2', call).calls).toHaveLength(1);
  });
});
