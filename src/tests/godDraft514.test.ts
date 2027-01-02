import { readFileSync } from 'node:fs';
import { buildHistoricalLeague } from '../history/historicalLeague';
import { applyHistoricalRosters } from '../history/realRollover';
import { parseNbaHistory } from '../history/nbaHistoryData';
import { describe, expect, it } from 'vitest';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { futureAssetValue, type GMLeagueExtras } from '../simulation/gm';
import type { League } from '../simulation/league';
import { displayOverall, displayPotential } from '../simulation/engine/overall';
import { primaryPosition } from '../simulation/teamStatus';
import { ensureUpcomingDraftClass, projectedOrder } from '../simulation/draftSeason';
import { beginNewSeasonRoster } from '../simulation/seasonTransition';
import { POSITIONS, TURNS, buildPlayer, planAt, settled, withTurn, type PlayerPlan, type Turn } from '../simulation/playerMaker';
import { outlookOf } from '../simulation/outlook';
import { autoPlayOneSeason } from '../simulation/autoPlay';
import { DEFAULT_AWARD_SETTINGS } from '../simulation/awards';
import { addProspect, canOpenClass, changeProspect, changeWaiting, clearOrder, createPlayer, draftOrderNow, draftYears, givePick, movePick, openClass, otherClass, planProblem, removeProspects, removeWaiting, waitingFor } from '../simulation/godDraft';
import { isRookieEligible } from '../simulation/rookieEligibility';
import { simEntireDraft } from '../simulation/aiGM';
import { simulateGame } from '../simulation/engine/game';

const plan = (over: Partial<PlayerPlan> = {}): PlayerPlan => ({ name: 'Saba Star', pos: 'SG', age: 19, overall: 55, potential: 78, seed: 77, ...over });
function start(god = true, teams = 6) {
  const g = generateFullLeague(11, teams, 13, 20, '2026', { priorSeasons: false });
  const league: League = { ...g.league, seasonPhase: 'regular_season', settings: { ...g.league.settings, sandboxMode: god } as League['settings'] };
  return { league, extras: ensureUpcomingDraftClass(league, { ...(g.extras as GMLeagueExtras), draftClass: [] }) };
}
const toSummer = (league: League, extras: GMLeagueExtras, seed = 3) => beginNewSeasonRoster(league, extras, seed);

describe('what you set by hand', () => {
  const his = settled(plan({ overall: 50, potential: 70, set: { 'offense.threePoint': 97, 'defense.block': 4, 'shot.rim': 1, 'physical.weightLbs': 260, ballDominance: 88 }, badges: [] }));
  const set = (q: PlayerPlan) => { const p = buildPlayer(q, '2026', null); return [p.attributes.offense.threePoint, p.attributes.defense.block, p.tendencies.shot.rim, p.attributes.physical.weightLbs, p.tendencies.ballDominance, p.badges.length]; };
  it('counts in his overall, and stays when the overall moves afterwards', () => {
    expect(his.overall).toBe(displayOverall(buildPlayer(his, '2026', null)));
    expect(his.overall).not.toBe(50);
    for (const overall of [40, 58, 66, 74]) {
      const moved = planAt(his, overall);
      expect(Math.abs(moved.overall - overall)).toBeLessThanOrEqual(1);
      expect(moved.overall).toBe(displayOverall(buildPlayer(moved, '2026', null)));
      expect(set(moved)).toEqual([97, 4, 1, 260, 88, 0]);
    }
    // Everything else keeps what it was, and letting go brings back the player from before.
    const { threePoint: _a, ...rest } = buildPlayer(his, '2026', null).attributes.offense, { threePoint: _b, ...plain } = buildPlayer(plan({ overall: 50, potential: 70 }), '2026', null).attributes.offense;
    expect(rest).toEqual(plain);
    const back = settled({ ...his, set: {} });
    expect([back.overall, 'set' in back, 'base' in back]).toEqual([50, false, false]);
  });
  it('can take a rating past 99', () => {
    const p = buildPlayer(settled(plan({ set: { 'offense.threePoint': 140 } })), '2026', null);
    expect(p.attributes.offense.threePoint).toBe(140);
  });
  it('waits with him for a later draft, in few letters', () => {
    const { league, extras } = start(), year = draftYears(league, extras)[1];
    const next = addProspect(league, extras, { ...his, turn: 'late', path: { peak: 75 } }, year), [waits] = waitingFor(next);
    expect(JSON.stringify(waits).length).toBeLessThan(330);
    const drafted = toSummer(league, next), second = toSummer(drafted.league, { ...drafted.extras, draftDayOpen: false }).extras.draftClass.find(d => d.playerId === 'Saba Star')!.trueSeason;
    expect(second.attributes).toEqual(buildPlayer(his, year, null).attributes);
    expect(second.development.course).toMatchObject({ shape: 'late' });
  });
});

describe('how he turns out', () => {
  const look = (turn: Turn | undefined, over: Partial<PlayerPlan> = {}) => outlookOf(run => withTurn(buildPlayer(plan({ overall: 46, potential: 72, ...over }), '2026', null), turn, undefined, run));
  const at = (o: ReturnType<typeof look>, age: number) => o.ages.find(a => a.age === age)!.mid;
  it('leads where each choice says', () => {
    const o = Object.fromEntries(TURNS.map(t => [t, look(t)])) as Record<Turn, ReturnType<typeof look>>;
    expect(o.sure.peak).toEqual([72, 72]);
    expect(o.expected.peak[0]).toBeGreaterThanOrEqual(68); expect(o.expected.peak[1]).toBeLessThanOrEqual(76);
    expect(o.steal.peak[0]).toBeGreaterThan(74);
    expect(o.bust.peak[1]).toBeLessThan(58);
    // Late: nothing much at 24, his best at 29. Early: nearly there at 21.
    expect(at(o.late, 24)).toBeLessThan(50); expect(at(o.late, 29)).toBeGreaterThan(69);
    expect(at(o.early, 21)).toBeGreaterThan(60); expect(at(o.early, 29)).toBeGreaterThan(69);
    expect(at(o.flash, 23)).toBeGreaterThan(68); expect(at(o.flash, 29)).toBeLessThan(50);
    expect(at(o.sure, 35)).toBeGreaterThan(at(o.expected, 35));
  });
  it('can take him past the normal top, where luck never does', () => {
    expect(look('sure', { overall: 60, potential: 90 }).peak).toEqual([90, 90]);
    expect(look(undefined, { overall: 60, potential: 90 }).peak[1]).toBeLessThan(80);
  });
  it('changes nothing about today, and can be taken back', () => {
    const p = buildPlayer(plan(), '2026', null), bust = withTurn(p, 'bust', undefined, 5);
    expect([bust.attributes, displayOverall(bust), displayPotential(bust)]).toEqual([p.attributes, 55, 78]);
    expect(withTurn(bust, undefined, undefined, 5).development.course).toBeUndefined();
    const mine = withTurn(p, 'sure', { peak: 64, prime: 30, lasts: 9, fall: 0, ethic: 12, injury: 90 }, 5).development;
    expect(mine).toMatchObject({ course: { peak: 84, fall: 0, sure: true }, peakAge: 30, primeLengthYears: 9, workEthic: 12, injuryRisk: 90 });
  });
  it('holds over real seasons, with games, practice and summers', { tags: 'long' }, () => {
    const g = generateFullLeague(5, 4, 12, 8, '2026', { priorSeasons: false });
    let league: League = { ...g.league, settings: { ...g.league.settings, sandboxMode: true } as League['settings'] }, extras = ensureUpcomingDraftClass(league, { ...(g.extras as GMLeagueExtras), draftClass: [] });
    const who = { 'Sure One': 'sure', 'Late One': 'late', 'Bust One': 'bust', 'Flash One': 'flash', 'Steal One': 'steal' } as const, best: Record<string, number[]> = {};
    for (const [name, turn] of Object.entries(who)) extras = addProspect(league, extras, plan({ name, overall: 48, potential: 70, seed: name.length, turn }), draftYears(league, extras)[0]);
    for (let y = 0; y < 11; y++) {
      const r = autoPlayOneSeason(league, extras, null, DEFAULT_AWARD_SETTINGS, 60 + y);
      ({ league, extras } = r);
      for (const p of [...league.teams.flatMap(t => t.seasons), ...extras.freeAgents]) if (p.playerId in who) (best[p.playerId] ??= []).push(displayOverall(p));
    }
    const peak = (name: string) => Math.max(...best[name]);
    expect(Math.abs(peak('Sure One') - 70)).toBeLessThanOrEqual(1);
    expect(peak('Bust One')).toBeLessThan(60);
    expect(peak('Steal One')).toBeGreaterThan(72);
    expect(best['Late One'][5]).toBeLessThan(53); expect(peak('Late One')).toBeGreaterThan(64);
    expect(best['Flash One'].indexOf(peak('Flash One'))).toBeLessThan(6); expect(best['Flash One'].at(-1)).toBeLessThan(55);
  });
});

describe('a made player', () => {
  it('has the level, ceiling, position and body you asked for, and is the same every time', () => {
    for (const pos of POSITIONS) for (const overall of [12, 30, 45, 62, 75, 78]) for (const seed of [overall, 9_000, 1_999_999_999]) {
      const p = buildPlayer(plan({ pos, overall, potential: 80, seed }), '2026', null);
      expect([pos, overall, displayOverall(p), displayPotential(p), primaryPosition(p)]).toEqual([pos, overall, overall, 80, pos]);
      expect(Math.max(...Object.values(p.attributes.offense))).toBeLessThanOrEqual(99);
      expect(p.highRatings).toBeUndefined();
    }
    const tall = plan({ pos: 'PG', height: 86, number: 7, from: 'Greece' }), p = buildPlayer(tall, '2026', null);
    expect(p.attributes.physical.heightInches).toBe(86);
    expect([p.jerseyNumber, p.nationality, p.firstName, p.lastName]).toEqual([7, 'Greece', 'Saba', 'Star']);
    expect(buildPlayer(tall, '2026', null)).toEqual(p);
  });
  it('goes past the normal top when you ask for it', () => {
    for (const overall of [82, 90, 99]) {
      const p = buildPlayer(plan({ overall, potential: 99 }), '2026', null);
      expect(Math.abs(displayOverall(p) - overall)).toBeLessThanOrEqual(1);
      expect(p.highRatings).toBe(true);
    }
  });
});

describe('a prospect', () => {
  it('joins this year’s class at once', () => {
    const { league, extras } = start(), next = addProspect(league, extras, plan(), '2027');
    const him = next.draftClass.at(-1)!;
    expect([next.draftClass.length, him.playerId, him.trueSeason.season, next.godDraft]).toEqual([extras.draftClass.length + 1, 'Saba Star', '2027', undefined]);
    const { extras: summer } = toSummer(league, next);
    expect(summer.draftClass.some(p => p.playerId === 'Saba Star')).toBe(true);
  });
  it('waits for a later class, takes little room, and joins it once', () => {
    let { league, extras } = start();
    expect(draftYears(league, extras, 3)).toEqual(['2027', '2028', '2029']);
    extras = addProspect(league, extras, plan(), '2028');
    extras = addProspect(league, extras, plan({ name: 'Far Away', scouts: 'less' }), '2030');
    expect(JSON.stringify(extras.godDraft).length).toBeLessThan(300);
    expect(() => addProspect(league, extras, plan(), '2029')).toThrow('already in this league');
    const first = toSummer(league, extras), drafted = simEntireDraft(first.league, first.extras, null);
    expect(first.extras.draftClass.some(p => p.playerId === 'Saba Star')).toBe(false);
    // The next season's class is made while the regular season runs, and he is in it.
    league = { ...drafted.league, seasonPhase: 'regular_season' };
    extras = ensureUpcomingDraftClass(league, drafted.extras);
    expect(extras.draftClass.filter(p => p.playerId === 'Saba Star')).toHaveLength(1);
    expect(waitingFor(extras).map(w => w.name)).toEqual(['Far Away']);
    // Auto Play can go from summer to summer without that step: the class made at the draft has him too.
    const jump = toSummer({ ...drafted.league, seasonPhase: 'regular_season' }, drafted.extras, 5);
    expect(jump.extras.draftClass.filter(p => p.playerId === 'Saba Star')).toHaveLength(1);
    expect(waitingFor(jump.extras).map(w => w.name)).toEqual(['Far Away']);
  });
  it('can be changed or taken off the list while he waits', () => {
    const { league, extras } = start();
    let next = addProspect(league, extras, plan(), '2029');
    next = changeWaiting(league, next, 'Saba Star', plan({ potential: 70 }), '2030');
    expect(waitingFor(next)).toEqual([expect.objectContaining({ name: 'Saba Star', potential: 70, year: '2030' })]);
    expect(changeWaiting(league, next, 'Saba Star', plan(), '2027').draftClass.at(-1)!.playerId).toBe('Saba Star');
    expect(removeWaiting(league, next, 'Saba Star').godDraft).toBeUndefined();
  });
  it('needs god mode, an offline league and a name of his own', () => {
    const { league, extras } = start(false);
    expect(() => addProspect(league, extras, plan(), '2027')).toThrow('God mode is off');
    expect(() => createPlayer(league, extras, plan(), null)).toThrow('God mode is off');
    const god = start(), online = { ...god.league, online: { code: 'x' } } as unknown as League;
    expect(() => addProspect(online, god.extras, plan(), '2027')).toThrow();
    expect(planProblem(god.league, god.extras, plan({ name: ' ' }))).toMatch('name');
    expect(planProblem(god.league, god.extras, plan({ name: '<b>hey</b>' }))).toMatch('letters');
    expect(planProblem(god.league, god.extras, plan({ name: god.league.teams[0].seasons[0].playerId }))).toMatch('already');
    expect(planProblem(god.league, god.extras, plan({ name: 'Nikola Šarić-O’Neal Jr.' }))).toBeNull();
  });
});

describe('the class on the board', () => {
  it('lets you take prospects off, change them and draw another class around yours', () => {
    const { league, extras } = start(), [a, b] = extras.draftClass;
    let next = removeProspects(league, extras, [a.playerId]);
    expect(next.draftClass.some(p => p.playerId === a.playerId)).toBe(false);
    next = changeProspect(league, next, b.playerId, { overall: 60, potential: 79, age: 20, scouts: 'less' });
    const changed = next.draftClass.find(p => p.playerId === b.playerId)!;
    expect([displayOverall(changed.trueSeason), displayPotential(changed.trueSeason), changed.trueSeason.age]).toEqual([60, 79, 20]);
    expect(changed.scoutedPotential).toBeLessThan(changed.trueSeason.development.potential - 8);
    next = addProspect(league, next, plan(), '2027');
    const other = otherClass(league, next, 9);
    expect(other.draftClass.filter(p => next.draftClass.some(q => q.playerId === p.playerId)).map(p => p.playerId)).toEqual(['Saba Star']);
    expect(() => removeProspects(league, extras, extras.draftClass.map(p => p.playerId))).toThrow('at least one');
    // What you left is what gets drafted.
    expect(toSummer(league, next).extras.draftClass.map(p => p.playerId).sort()).toEqual(next.draftClass.map(p => p.playerId).sort());
  });
  it('can be opened early, and is the class the season would have made', () => {
    const { league, extras } = start(), early = { ...league, seasonPhase: 'preseason' as const }, none = { ...extras, draftClass: [] };
    expect(canOpenClass(early, none)).toBe(true);
    expect(openClass(early, none).draftClass.map(p => p.playerId)).toEqual(extras.draftClass.map(p => p.playerId));
    expect(canOpenClass({ ...league, seasonPhase: 'free_agency' }, none)).toBe(false);
  });
});

describe('the pick order', () => {
  it('is yours before draft day, instead of the lottery', () => {
    const { league, extras } = start(), last = projectedOrder(league, extras)[5];
    let next = movePick(league, extras, 5, 0);
    expect(draftOrderNow(league, next).slots[0].owner).toBe(last);
    expect(draftOrderNow(league, next).set).toBe(true);
    expect(projectedOrder(league, next)[0]).toBe(last);
    const second = draftOrderNow(league, next).slots[7].owner;
    next = givePick(league, next, 6, second);
    const want = draftOrderNow(league, next).slots.map(s => s.owner), summer = toSummer(league, next);
    expect(want[6]).toBe(second);
    expect([...new Set(want.slice(0, 6))]).toHaveLength(6);
    expect(summer.extras.draftOrder).toEqual(want);
    expect([summer.extras.lottery, summer.extras.godDraft]).toEqual([undefined, undefined]);
    expect(clearOrder(league, next).godDraft).toBeUndefined();
  });
  it('still hands a traded pick to its new owner', () => {
    const { league, extras } = start(), [a, b] = league.teams.map(t => t.teamId);
    const traded = { ...extras, futurePicks: [{ id: 'x', year: 2027, round: 1 as const, originalTeamId: a, currentOwnerTeamId: b, protection: null }] };
    const next = givePick(league, traded, 0, a);
    expect(draftOrderNow(league, next).slots[0]).toMatchObject({ owner: b, via: a });
    expect(toSummer(league, next).extras.draftOrder![0]).toBe(b);
  });
  it('is what teams go by when they price a coming pick', () => {
    const { league, extras } = start(), ids = league.teams.map(t => t.teamId);
    const held = { ...extras, futurePicks: ids.map(id => ({ id: `2027-R1-${id}`, year: 2027, round: 1 as const, originalTeamId: id, currentOwnerTeamId: id, protection: null })) };
    const price = (e: GMLeagueExtras) => futureAssetValue(league, e, `2027-R1-${ids[0]}`, '');
    expect(price(givePick(league, held, 0, ids[0]))).toBeGreaterThan(price(held));
    expect(price(givePick(league, held, 5, ids[0]))).toBeLessThan(price(held));
  });
  it('can be changed during the draft, but only for picks still to come', () => {
    const { league, extras } = start(), open = toSummer(league, extras), mid = { ...open.extras, draftPickIndex: 2 };
    const order = open.extras.draftOrder!;
    const next = movePick(open.league, mid, 5, 2);
    expect(next.draftOrder!.slice(0, 6)).toEqual([order[0], order[1], order[5], order[2], order[3], order[4]]);
    expect(next.draftAssetIds![2]).toBe(mid.draftAssetIds![5]);
    expect(movePick(open.league, mid, 5, 1)).toBe(mid);
    expect(movePick(open.league, mid, 5, 7)).toBe(mid);
    const given = givePick(open.league, mid, 3, order[0]);
    expect(given.draftOrder![3]).toBe(order[0]);
    expect(simEntireDraft(open.league, given, null).extras.draftDayOpen).toBe(false);
  });
});

describe('a player for today', () => {
  it('goes straight onto a team with a contract, or into free agency', () => {
    const { league, extras } = start(), team = league.teams[2], taken = team.seasons[0].jerseyNumber!;
    const r = createPlayer(league, extras, plan({ name: 'New Guy', age: 27, overall: 70, potential: 72, number: taken }), team.teamId, { years: 4, pay: 30_000_000 });
    const him = r.league.teams[2].seasons.at(-1)!;
    expect([him.playerId, him.teamId, displayOverall(him)]).toEqual(['New Guy', team.teamId, 70]);
    expect(him.jerseyNumber).not.toBe(taken);
    expect(r.extras.contracts['New Guy']).toMatchObject({ teamId: team.teamId, annualSalary: 30_000_000, yearsRemaining: 4 });
    expect(isRookieEligible(him)).toBe(false);
    const free = createPlayer(r.league, r.extras, plan({ name: 'Free Guy', age: 20 }), null);
    expect(free.extras.freeAgents.at(-1)!.playerId).toBe('Free Guy');
    expect(isRookieEligible(free.extras.freeAgents.at(-1)!)).toBe(true);
    // He plays like anyone else.
    const [home, away] = [r.league.teams[2], r.league.teams[0]];
    const g = simulateGame({ home, away, settings: r.league.settings, rules: r.league.rulesSettings } as Parameters<typeof simulateGame>[0]);
    expect(g.homeBox.players['New Guy'].minutes).toBeGreaterThan(10);
  });
});

describe('in a league with real history', () => {
  const h = parseNbaHistory(readFileSync('public/data/nba-history.v2.bin'));
  const real = () => {
    const made = buildHistoricalLeague(h, 2015, { realDevelopment: true, difficulty: 'normal', forceRosters: true });
    return { league: { ...made.league, seasonPhase: 'regular_season', settings: { ...made.league.settings, sandboxMode: true } } as League, extras: made.extras };
  };
  it('drafts the real class the way you left it, with your prospects in it', { tags: 'long' }, () => {
    const { league, extras } = real(), star = extras.draftClass[0].playerId;
    let next = removeProspects(league, extras, [star]);
    next = addProspect(league, next, plan({ overall: 62, potential: 79 }), '2016');
    next = addProspect(league, next, plan({ name: 'Later Guy' }), '2017');
    const summer = toSummer(league, next), ids = summer.extras.draftClass.map(p => p.playerId);
    expect(ids).toHaveLength(extras.draftClass.length);
    expect(ids).not.toContain(star);
    expect(ids).toContain('Saba Star');
    // Teams take their real picks, but not ahead of someone better.
    const drafted = simEntireDraft(summer.league, summer.extras, null);
    expect(drafted.extras.draftPicksMade!.find(p => p.playerId === 'Saba Star')!.pickNumber).toBeLessThan(5);
    // The year after, the class is the real one again and the one who waited is in it.
    const after = toSummer({ ...drafted.league, seasonPhase: 'regular_season' }, drafted.extras).extras;
    expect(after.draftClass.map(p => p.playerId)).toContain('Later Guy');
    expect(after.draftClass.filter(p => p.trueSeason.real).length).toBeGreaterThan(40);
    expect(after.godDraft).toBeUndefined();
  });
  it('shows a later real class early, and keeps it only when asked', () => {
    const { league, extras } = real(), none = { ...extras, draftClass: [] };
    const early = openClass(league, none);
    expect(early.draftClass.map(p => p.playerId).sort()).toEqual(extras.draftClass.map(p => p.playerId).sort());
    expect(early.godDraft).toEqual({ kept: '2016' });
  });
  it('leaves a player you made on his team when the real rosters come back', () => {
    const { league, extras } = real(), team = league.teams.find(t => t.teamId === 'SAC')!;
    const r = createPlayer(league, extras, plan({ name: 'New King', age: 24, overall: 66, potential: 70 }), team.teamId);
    const back = applyHistoricalRosters(r.league, r.extras, null);
    expect(back.league.teams.find(t => t.teamId === 'SAC')!.seasons.map(p => p.playerId)).toContain('New King');
  });
});
