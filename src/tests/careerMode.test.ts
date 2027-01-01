import { describe, expect, it } from 'vitest';
import { loadHistoryForTests } from './helpers/nbaHistoryFixture';
import { cardPool } from '../hunt/cards';
import { top100, top100Rank, legacyScore, emptyResume } from '../career/legacy';
import { careerRarity, newWheel, spin, respin, move, take, landed, neighbour, mustTake, canSpin, isComplete, donor, RESPINS, eliteRanks, takenValues, eliteBonus, eliteTarget, wheelPool, ELITE_MAX, luckyLeft, sliceWeight, LUCKY_SPINS, STAR_BONUS, primeBoost, boostLeft, PRIME_BOOST_POINTS, type WheelState } from '../career/wheel';
import { legendRank } from '../draft/allTimeDraft';
import { resolveEffectivePlayer } from '../simulation/engine/effective';
import { CATEGORIES, categoryValues, categoryScore, type CategoryId } from '../career/categories';
import { buildPlayer, startProgress, primeOverall, primeFromBuild, capFor, suggestPosition, rollPotential, type Prime } from '../career/create';
import { newCareerMeta, joinDraft, draftResult, landSeason, autopilotOffseason, findPlayer, uniqueName, freeAgentOffers, requestTrade, growth, careerMoments, retiredJerseys, hallOfFame, careerShelf, type CareerYear } from '../career/career';
import { buildHistoricalLeague, topUpHistoricalClasses } from '../history/historicalLeague';
import { initializeCoaching } from '../simulation/staffManagement';
import { emptySeasonStatTotals, emptySeasonMilestones } from '../simulation/types';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { autoPlayToDraft, autoPlayFromDraft, autoPlayOneSeason } from '../simulation/autoPlay';
import { DEFAULT_AWARD_SETTINGS } from '../simulation/awards';
import { calculateOverall } from '../simulation/engine/overall';
import { RNG } from '../simulation/engine/rng';
import { shortSeason } from './helpers/shortSeason';

type H = Awaited<ReturnType<typeof loadHistoryForTests>>;
const best = (h: H, name: string) => cardPool(h).cards.filter(c => c.name === name).sort((a, b) => b.ovr - a.ovr)[0];
const primeOf = (h: H, name: string) => Object.fromEntries(CATEGORIES.map(c => [c.id, categoryValues(donor(h, best(h, name).id), c.id)])) as Prime;

describe('Career Mode', () => {
  it('the all-time Top 100: the anchors, and where a legacy lands', async () => {
    const h = await loadHistoryForTests();
    const list = top100(h);
    expect(list).toHaveLength(100);
    expect(list.every(e => e.idx != null)).toBe(true);
    expect(list[0].name).toBe('LeBron James');
    expect(list[3].name).toBe('Tim Duncan');
    expect(list[6].name).toBe('Stephen Curry');
    expect(list[11].name).toBe('Kobe Bryant');
    // LeBron's resume is the best on the list.
    expect(Math.max(...list.map(e => e.score))).toBe(list[0].score);
    expect(top100Rank(list, 10_000)).toBe(1);
    expect(top100Rank(list, 0)).toBeNull();
    expect(legacyScore(emptyResume())).toBe(0);
  }, 120_000);

  it('the wheel: take exact ratings, move left/right once each, two respins, one triple spin', async () => {
    const h = await loadHistoryForTests();
    let s = spin(h, newWheel(42));
    expect(mustTake(s)).toBe(true);
    expect(canSpin(s)).toBe(false);
    // Move right lands on the neighbour, once.
    const right = neighbour(s.current![0], 'right');
    s = move(s, 'right');
    expect(landed(s.current![0])).toBe(right);
    expect(move(s, 'right')).toBe(s);
    // Respins: two, and only before taking.
    for (let i = 0; i < RESPINS; i++) s = respin(h, s);
    expect(s.respins).toBe(0);
    expect(respin(h, s)).toBe(s);
    const id = landed(s.current![0]);
    s = take(h, s, 0, 'threePoint');
    const exact = categoryValues(donor(h, id), 'threePoint');
    const star = cardPool(h).byId.get(id)!.rarity === 'legendary';
    expect(s.picks.threePoint!.values).toEqual(takenValues(h, id, 'threePoint'));
    if (!star && !eliteRanks(h).get(id)?.threePoint) expect(s.picks.threePoint!.values).toEqual(exact);
    expect(take(h, s, 0, 'size')).toBe(s); // one category per wheel
    // Triple spin: take from all three, then it is gone.
    s = spin(h, s, true);
    expect(s.current).toHaveLength(3);
    expect(s.triple).toBe(false);
    s = take(h, s, 0, 'size'); s = take(h, s, 2, 'body');
    expect(s.picks.size && s.picks.body).toBeTruthy();
    expect(canSpin(s)).toBe(true);
    expect(spin(h, s, true)).toBe(s);
    while (!isComplete(s)) { s = spin(h, s); s = take(h, s, 0, CATEGORIES.find(c => !s.picks[c.id])!.id); }
    expect(s.current).toBeNull();
    // Curry's three is Curry's three.
    const curry = donor(h, best(h, 'Stephen Curry').id);
    expect(curry.attributes.offense.threePoint).toBeGreaterThanOrEqual(95);
  }, 120_000);

  it('the best ever at a skill go past 99 (up to 120); the wheel leans a little toward good players', async () => {
    const h = await loadHistoryForTests();
    const pool = cardPool(h), ranks = eliteRanks(h);
    const first = (cat: 'threePoint' | 'playmaking') => pool.byId.get([...ranks].find(([, r]) => r[cat] === 1)![0])!.name;
    expect(first('threePoint')).toBe('Stephen Curry');
    // The best ever averages 115 in that category, the 4th best about 107, the 100th still 90.
    expect(eliteTarget(1)).toBe(ELITE_MAX - 5);
    expect(eliteTarget(4)).toBeGreaterThanOrEqual(105);
    expect(eliteTarget(100)).toBe(90);
    expect(eliteBonus(1)).toBe(ELITE_MAX - 5 - 99);
    const curry = [...ranks].find(([, r]) => r.threePoint === 1)![0];
    const three = takenValues(h, curry, 'threePoint');
    expect(Math.max(...Object.values(three))).toBeGreaterThanOrEqual(ELITE_MAX - 5);
    expect(categoryScore(three)).toBeGreaterThanOrEqual(eliteTarget(1) - 1);
    // Nobody outside the top 100 of a skill (and not a Star) goes past 99.
    const plain = wheelPool(h).find(c => !ranks.has(c.id) && c.rarity !== 'legendary' && c.rarity !== 'epic')!;
    expect(Math.max(...CATEGORIES.filter(c => c.id !== 'size' && c.id !== 'body').flatMap(c => Object.values(takenValues(h, plain.id, c.id))))).toBeLessThanOrEqual(99);
    // Odds: Stars about 7%, Greats about 18%.
    const count: Record<string, number> = {}; let n = 0, s = newWheel(3);
    for (let i = 0; i < 300; i++) { s = spin(h, { ...s, current: null, takenFrom: [] }); for (const id of s.current![0].reel) { const r = pool.byId.get(id)!.rarity; count[r] = (count[r] ?? 0) + 1; n++; } }
    expect(count.legendary / n).toBeGreaterThan(0.055);
    expect(count.legendary / n).toBeLessThan(0.09);
    expect(count.epic / n).toBeGreaterThan(0.15);
    // On the court, past 99 counts half, and only for Career Mode's player.
    const p = structuredClone(donor(h, curry));
    p.attributes.offense.threePoint = 120;
    expect(resolveEffectivePlayer(p).attributes.offense.threePoint).toBe(99);
    expect(resolveEffectivePlayer({ ...p, careerPlayer: true }).attributes.offense.threePoint).toBe(109.5);
  }, 120_000);

  it('lucky spins, famous Stars and the Star bonus', async () => {
    const h = await loadHistoryForTests();
    // Two lucky spins, then no more.
    let s = newWheel(9);
    expect(luckyLeft(s)).toBe(LUCKY_SPINS);
    s = spin(h, s, false, true);
    expect(s.current![0].lucky).toBe(true);
    s = take(h, s, 0, 'size');
    s = spin(h, s, false, true); s = take(h, s, 0, 'body');
    expect(luckyLeft(s)).toBe(0);
    expect(spin(h, s, false, true)).toBe(s);
    // Builds started before lucky spins existed get the full count.
    const { lucky: _gone, ...old } = newWheel(9);
    expect(luckyLeft(old)).toBe(LUCKY_SPINS);
    // Every visible Lucky slice uses Career tiers, with a 70/30 landing split.
    let mythics = 0;
    for (let i = 0; i < 500; i++) {
      const w = spin(h, { ...newWheel(100 + i), lucky: 1 }, false, true).current![0];
      for (const id of w.reel) expect(['legendary', 'mythic']).toContain(careerRarity(h, id));
      if (careerRarity(h, w.reel[w.stop]) === 'mythic') mythics++;
    }
    expect(mythics / 500).toBeGreaterThan(0.23);
    expect(mythics / 500).toBeLessThan(0.37);
    // Among Stars, the all-time greats come up most: Curry weighs more than an unranked Star.
    const stars = wheelPool(h).filter(c => c.rarity === 'legendary');
    const curry = stars.find(c => c.name === 'Stephen Curry')!;
    const unranked = stars.find(c => !legendRank(h, c.playerId))!;
    expect(sliceWeight(h, curry)).toBeGreaterThan(sliceWeight(h, unranked) * 2);
    // A Star's ratings come in 3 higher (measurements unchanged).
    const plainStar = stars.find(c => !eliteRanks(h).get(c.id)?.playmaking && categoryScore(takenValues(h, c.id, 'playmaking')) < 100)!;
    const raw = categoryValues(donor(h, plainStar.id), 'playmaking'), taken = takenValues(h, plainStar.id, 'playmaking');
    for (const [k, v] of Object.entries(raw)) expect(taken[k]).toBe(Math.min(ELITE_MAX, v + STAR_BONUS));
    expect(takenValues(h, plainStar.id, 'size')['physical.heightInches']).toBe(categoryValues(donor(h, plainStar.id), 'size')['physical.heightInches']);
  }, 120_000);

  it('Career Mythics have a 110 rating and Legendaries have a 100 rating', async () => {
    const h = await loadHistoryForTests();
    const measures = new Set(['physical.heightInches', 'physical.wingspanInches', 'physical.standingReachInches', 'physical.weightLbs']);
    for (const card of wheelPool(h)) {
      const tier = careerRarity(h, card.id);
      if (tier !== 'mythic' && tier !== 'legendary') continue;
      const ratings = CATEGORIES.flatMap(c => Object.entries(takenValues(h, card.id, c.id)).filter(([key])=>!measures.has(key)).map(([,value])=>value));
      expect(Math.max(...ratings), card.name).toBeGreaterThanOrEqual(tier === 'mythic' ? 110 : 100);
    }
  }, 120_000);

  it('Prime Boost: +7 to every rating; one, free; never height, never past 120', async () => {
    const h = await loadHistoryForTests();
    const at = (id: string, lucky = LUCKY_SPINS): WheelState => ({ ...newWheel(3), spinCount: 1, lucky, current: [{ reel: Array(24).fill(id), stop: 0 }] });
    for (const c of wheelPool(h).filter(x => x.rarity === 'legendary' || x.rarity === 'epic').slice(0, 40)) {
      const s = at(c.id), b = primeBoost(h, s, 0), boost = b.current![0].boost!;
      expect(boost.mode).toBe('prime');
      expect(luckyLeft(b)).toBe(LUCKY_SPINS); // free: no Lucky Spin spent
      expect(boostLeft(b)).toBe(0);
      expect(boost.values.size).toBeUndefined(); // height and length never change
      for (const cat of CATEGORIES.filter(x => x.id !== 'size')) {
        const base = takenValues(h, c.id, cat.id);
        for (const [k, v] of Object.entries(boost.values[cat.id]!)) {
          if (k === 'physical.weightLbs') { expect(v).toBe(base[k]); continue; }
          expect(v).toBe(Math.min(ELITE_MAX, Math.max(base[k], base[k] + PRIME_BOOST_POINTS)));
          if (v > base[k]) expect(boost.raised).toContain(k);
        }
      }
      // Once per player; the boosted wheel can't be moved or respun; taking gets the boosted ratings.
      expect(primeBoost(h, b, 0)).toBe(b);
      expect(move(b, 'left')).toBe(b);
      expect(respin(h, b)).toBe(b);
      expect(take(h, b, 0, 'iq').picks.iq!.values).toEqual(boost.values.iq);
      expect(take(h, b, 0, 'size').picks.size!.values).toEqual(takenValues(h, c.id, 'size'));
    }
    // It works without a Lucky Spin left, and needs a wheel waiting for a pick.
    const id = wheelPool(h)[0].id;
    expect(primeBoost(h, at(id, 0), 0).current![0].boost).toBeTruthy();
    const taken = take(h, at(id), 0, 'iq');
    expect(primeBoost(h, taken, 0)).toBe(taken);
  }, 120_000);

  it('MyPlayer draft stock is rolled: most are starters, a few are generational', () => {
    const tiers: Record<string, number> = {};
    for (let seed = 1; seed <= 2000; seed++) { const r = rollPotential(seed, 0); tiers[r.tier.id] = (tiers[r.tier.id] ?? 0) + 1; expect(Math.abs(r.budget - r.tier.budget)).toBeLessThanOrEqual(10); }
    expect(tiers.generational / 2000).toBeGreaterThan(0.03);
    expect(tiers.generational / 2000).toBeLessThan(0.1);
    expect(tiers.starter).toBeGreaterThan(tiers.superstar);
    expect(rollPotential(5, 1)).toEqual(rollPotential(5, 1)); // the same roll every time for the same player
    // A generational budget builds a far better prime than the old fixed 640 ever could.
    const even = (pts: number) => ({ heightIn: 78, weightLbs: 210, wingspanIn: 82, ratings: Object.fromEntries(['body', 'athleticism', 'finishing', 'midRange', 'threePoint', 'playmaking', 'perimeterD', 'interiorD', 'iq'].map(k => [k, Math.round(pts / 9)])) as never });
    expect(primeOverall(primeFromBuild(even(790), 1), 'balanced', 'SG')).toBeGreaterThan(primeOverall(primeFromBuild(even(640), 1), 'balanced', 'SG') + 10);
  });

  it('the player: his picks are his prime; rookies start below it; MyPlayer respects height', async () => {
    const h = await loadHistoryForTests();
    const prime = primeOf(h, 'Tim Duncan');
    expect(suggestPosition(prime)).toMatch(/PF|C/);
    const rookie = buildPlayer({ name: 'Rook', pos: 'PF', jersey: 21 }, prime, startProgress(), 'balanced', '2026', 19, 1);
    expect(rookie.attributes.physical.heightInches).toBe(prime.size['physical.heightInches']);
    expect(calculateOverall(rookie)).toBeLessThan(primeOverall(prime, 'balanced', 'PF'));
    expect(rookie.development.potential).toBeGreaterThanOrEqual(primeOverall(prime, 'balanced', 'PF') - 1);
    expect(capFor('playmaking', 86)).toBeLessThan(capFor('playmaking', 74));
    expect(capFor('interiorD', 86)).toBeGreaterThan(capFor('interiorD', 74));
    const built = primeFromBuild({ heightIn: 86, weightLbs: 260, wingspanIn: 90, ratings: { body: 70, athleticism: 70, finishing: 70, midRange: 70, threePoint: 70, playmaking: 99, perimeterD: 60, interiorD: 80, iq: 70 } }, 3);
    expect(Math.max(...Object.values(built.playmaking))).toBeLessThanOrEqual(capFor('playmaking', 86) + 3);
    // Young players grow, old ones decline; training helps both.
    const rng = () => new RNG(1);
    expect(growth('finishing', 20, false, rng())).toBeGreaterThan(0.1);
    expect(growth('athleticism', 34, false, rng())).toBeLessThan(0);
    expect(growth('finishing', 20, true, rng())).toBeGreaterThan(growth('finishing', 20, false, rng()));
  }, 120_000);

  it('a whole career on autopilot: drafted, seasons recorded, never retired by the league, retires by 40', { tags: 'long' }, async () => {
    const h = await loadHistoryForTests();
    const prime = primeOf(h, 'Kobe Bryant');
    let { league, extras } = generateFullLeague(21, 6, 10, 12, '2026');
    let half = autoPlayToDraft(league, extras, null, DEFAULT_AWARD_SETTINGS, 1);
    league = half.league; extras = half.extras;
    const name = uniqueName(league, extras, 'Career Test');
    let meta = newCareerMeta('t', 5, 'wheel', { name, pos: 'SG', jersey: 8 }, prime, 'balanced', name, league.season!, startProgress());
    ({ league, extras } = joinDraft(league, extras, meta));
    expect(extras.draftClass[0].playerId).toBe(name);
    let full = autoPlayFromDraft(league, extras, null, 2, half.partial);
    league = full.league; extras = full.extras;
    meta = { ...meta, draft: draftResult(league, meta, full.draftPicks) };
    expect(meta.draft!.pick).not.toBeNull();
    expect(meta.draft!.pick!).toBeLessThanOrEqual(3);
    expect(findPlayer(league, extras, name)!.player.careerPlayer).toBe(true);
    for (let y = 0; y < 25 && meta.status === 'active'; y++) {
      half = autoPlayToDraft(league, extras, null, DEFAULT_AWARD_SETTINGS, 100 + y);
      const landed = landSeason(meta, half.league, half.extras, half.partial.season);
      expect(landed.year).not.toBeNull();
      if (y === 0) {
        const record = half.league.franchiseHistory!.findLast(row => row.season === half.partial.season)!;
        expect(landed.meta.years[0].competition?.races?.mvp?.map(row => row.playerId))
          .toEqual(record.fullAwards!.ballots?.mvp?.map(row => row.playerId));
        expect(landed.meta.years[0].competition?.rosters?.flatMap(team => team.players).length).toBeGreaterThan(0);
      }
      const auto = autopilotOffseason(landed.meta, landed.league, landed.extras, h);
      meta = auto.meta;
      if (meta.status !== 'active') break;
      expect(findPlayer(auto.league, auto.extras, name)).not.toBeNull(); // the league never retires him
      full = autoPlayFromDraft(auto.league, auto.extras, null, 200 + y, half.partial);
      league = full.league; extras = full.extras;
    }
    expect(meta.status).toBe('retired');
    expect(meta.years.length).toBeGreaterThanOrEqual(10);
    expect(meta.retired!.age).toBeLessThanOrEqual(40);
    expect(meta.years[0].age).toBe(19);
    // A Kobe-built player peaks well above his rookie level.
    expect(Math.max(...meta.years.map(y => y.overall))).toBeGreaterThan(meta.years[0].overall + 5);
    expect(meta.retired!.legacy).toBeGreaterThan(0);
    expect(meta.years.reduce((n, y) => n + y.stats.gamesPlayed, 0)).toBeGreaterThan(50);
  });

  it('free agency offers and a trade request move him', async () => {
    const h = await loadHistoryForTests();
    const prime = primeOf(h, 'Paul Pierce');
    let { league, extras } = generateFullLeague(33, 6, 10, 12, '2026');
    const r = autoPlayOneSeason(league, extras, null, DEFAULT_AWARD_SETTINGS, 3);
    league = r.league; extras = r.extras;
    const name = uniqueName(league, extras, 'Trade Test');
    const meta = newCareerMeta('x', 9, 'myplayer', { name, pos: 'SF', jersey: 34 }, prime, 'ready', name, league.season!, startProgress());
    const p = { ...buildPlayer({ name, pos: 'SF', jersey: 34 }, prime, startProgress(), 'ready', league.season!, 24, 9), careerPlayer: true };
    // As a free agent he gets offers from different teams.
    const fa = { ...extras, freeAgents: [...extras.freeAgents, p] };
    const offers = freeAgentOffers(league, fa, meta);
    expect(new Set(offers.map(o => o.teamId)).size).toBe(offers.length);
    // On a team, a trade request sends him somewhere else.
    const team = league.teams[0];
    const onTeam = { ...league, teams: league.teams.map(t => (t.teamId === team.teamId ? { ...t, seasons: [...t.seasons, { ...p, teamId: team.teamId }] } : t)) };
    const traded = requestTrade(onTeam, extras, meta, 'anywhere');
    expect(findPlayer(traded.league, traded.extras, name)!.teamId).not.toBe(team.teamId);
  }, 300_000);

  it('plays past retirement age with Auto-retire off and retires once turned back on', async () => {
    const h = await loadHistoryForTests();
    const { league, extras } = generateFullLeague(21, 4, 10, 12, '2026', { priorSeasons: false });
    const [team, ...others] = league.teams;
    const [player, ...teammates] = team.seasons;
    const elder = { ...player, age: 47, careerPlayer: true };
    const world = { ...league, teams: [{ ...team, seasons: [elder, ...teammates] }, ...others] };
    const meta = { ...newCareerMeta('elder', 1, 'sandbox', { name: elder.playerId, pos: 'SF', jersey: 7 }, primeOf(h, 'Kobe Bryant'), 'exact', elder.playerId, '2026', startProgress()), autopilot: true };
    const continues = autopilotOffseason({ ...meta, autoRetire: false }, world, extras, h);
    expect(continues.meta.status).toBe('active');
    expect(continues.meta.autopilot).toBe(true);
    expect(findPlayer(continues.league, continues.extras, elder.playerId)?.player.age).toBe(47);
    const next = autoPlayToDraft(continues.league, continues.extras, null, DEFAULT_AWARD_SETTINGS, 125);
    const landed = landSeason(continues.meta, next.league, next.extras, next.partial.season);
    expect(landed.year?.stats.gamesPlayed).toBeGreaterThan(0);
    expect(findPlayer(landed.league, landed.extras, elder.playerId)?.player.age).toBe(48);
    const retired = autopilotOffseason({ ...landed.meta, autoRetire: true }, landed.league, landed.extras, h);
    expect(retired.meta.retired?.age).toBe(48);
    expect(findPlayer(retired.league, retired.extras, elder.playerId)).toBeNull();
    expect(autopilotOffseason(meta, world, extras, h).meta.status).toBe('retired');
  });

  it('moments, jersey retirement and the Hall of Fame line', async () => {
    const h = await loadHistoryForTests();
    const meta0 = newCareerMeta('m', 1, 'wheel', { name: 'Moment Man', pos: 'SG', jersey: 24 }, primeOf(h, 'Kobe Bryant'), 'balanced', 'Moment Man', '2026', startProgress());
    const year = (i: number, pts: number, high: number, awards: CareerYear['awards'], team = 'Los Angeles'): CareerYear => ({
      season: String(2026 + i), age: 19 + i, teamId: team, teamName: team, overall: 70 + i, awards, training: [],
      stats: { ...emptySeasonStatTotals(), gamesPlayed: 80, points: pts }, highs: { ...emptySeasonMilestones(), gameHighPoints: high, tripleDoubles: i === 2 ? 1 : 0 },
    });
    const allStar = { key: 'allStar' as const, label: 'All-Star' }, ring = { key: 'champion' as const, label: 'NBA Champion' };
    const years = [year(0, 1200, 28, []), year(1, 1900, 34, [allStar]), year(2, 2400, 52, [allStar, ring]), year(3, 2300, 44, [allStar]), year(4, 2600, 61, [allStar, { key: 'mvp', label: 'MVP' }])];
    const meta = { ...meta0, years };
    const text = careerMoments(meta).map(m => m.text);
    expect(text).toContain('First 30-point game (34)');
    expect(text).toContain('52-point game!');
    expect(text).toContain('61-point game!');
    expect(text).toContain('First triple-double');
    expect(text).toContain('First All-Star');
    expect(text).toContain('4th All-Star');
    expect(text).toContain('First NBA champion');
    expect(text).toContain('10,000 career points');
    expect(retiredJerseys(meta)).toEqual(['Los Angeles']);
    expect(retiredJerseys({ ...meta, years: years.slice(0, 4) })).toEqual([]); // four seasons are not enough
    expect(careerShelf(meta).filter(e => e.key === 'allStar')).toHaveLength(4);
    expect(hallOfFame(30)).toBe('no');
    expect(hallOfFame(60)).toBe('yes');
    expect(hallOfFame(120)).toBe('first-ballot');
  }, 120_000);

  it('a past draft: the 1984 class is real, and he is in it', { tags: 'long' }, async () => {
    const h = await loadHistoryForTests();
    const built = buildHistoricalLeague(h, 1983, { realDevelopment: true, difficulty: 'normal', seed: 3 });
    let league = shortSeason(initializeCoaching(built.league, null));
    const classes = topUpHistoricalClasses(h, league, built.extras, 2009);
    if (classes) league = { ...league, historical: classes };
    const half = autoPlayToDraft(league, built.extras, null, DEFAULT_AWARD_SETTINGS, 1);
    expect(half.league.season).toBe('1984');
    expect(half.extras.draftClass.some(d => d.playerId === 'Michael Jordan')).toBe(true);
    const name = uniqueName(half.league, half.extras, 'Time Traveler');
    const meta = { ...newCareerMeta('y', 1, 'wheel', { name, pos: 'SF', jersey: 33 }, primeOf(h, 'Larry Bird'), 'balanced', name, half.league.season!, startProgress()), draftYear: 1984 };
    const joined = joinDraft(half.league, half.extras, meta);
    const full = autoPlayFromDraft(joined.league, joined.extras, null, 2, half.partial);
    const d = draftResult(full.league, meta, full.draftPicks)!;
    expect(d.pick).not.toBeNull();
    expect(d.season).toBe('1984');
    expect(full.draftPicks.slice(0, 5).map(p => p.playerId)).toContain('Michael Jordan');
  });

  it('a career player can be brought into a GM league (free agency, or a team), ratings past 99 intact', async () => {
    const h = await loadHistoryForTests();
    const { importCareerPlayer, careerPlayerAt } = await import('../career/importCareer');
    const curry = [...eliteRanks(h)].find(([, r]) => r.threePoint === 1)![0];
    const prime = { ...primeOf(h, 'Stephen Curry'), threePoint: takenValues(h, curry, 'threePoint') };
    const meta = { ...newCareerMeta('i', 4, 'wheel', { name: 'Splash Import', pos: 'PG' as const, jersey: 30 }, prime, 'balanced' as const, 'Splash Import', '2026', startProgress()), years: [] as CareerYear[] };
    const atPrime = careerPlayerAt(meta, 'prime', '2030');
    expect(atPrime.age).toBe(27);
    expect(atPrime.attributes.offense.threePoint).toBeGreaterThan(99);
    expect(careerPlayerAt(meta, 'rookie', '2030').age).toBe(19);
    const { league, extras } = generateFullLeague(9, 4, 10, 8, '2030');
    const fa = importCareerPlayer(meta, 'prime', league, extras, null);
    const signed = fa.extras.freeAgents.find(p => p.playerId === fa.playerId)!;
    expect(signed.highRatings).toBe(true);
    expect(signed.careerPlayer).toBeFalsy(); // he retires on the league's own rules
    expect(resolveEffectivePlayer(signed).attributes.offense.threePoint).toBeGreaterThan(99);
    const onTeam = importCareerPlayer(meta, 'last', league, extras, league.teams[0].teamId);
    expect(onTeam.league.teams[0].seasons.some(p => p.playerId === onTeam.playerId)).toBe(true);
    expect(onTeam.extras.contracts[onTeam.playerId].teamId).toBe(league.teams[0].teamId);
  }, 120_000);
});

describe('Career Mode: all-time ranks set the ratings', () => {
  it('top-100 players at a skill are rated 90s and up; current stars get 100+', async () => {
    const h = await loadHistoryForTests();
    const ranks = eliteRanks(h);
    // Everyone ranked in a category averages at least his rank's target there.
    let checked = 0;
    for (const [id, r] of [...ranks].slice(0, 300)) for (const [cat, rank] of Object.entries(r) as [CategoryId, number][]) {
      expect(categoryScore(takenValues(h, id, cat))).toBeGreaterThanOrEqual(eliteTarget(rank) - 1);
      checked++;
    }
    expect(checked).toBeGreaterThan(50);
    // Today's stars each have at least one category at 100 or more.
    for (const name of ['Ja Morant', 'Luka Doncic', 'Giannis Antetokounmpo', 'Stephen Curry', 'Nikola Jokic']) {
      const card = wheelPool(h).filter(c => c.name.normalize('NFD').replace(/[̀-ͯ]/g, '') === name).sort((a, b) => b.ovr - a.ovr)[0];
      if (!card) continue;
      const best = Math.max(...CATEGORIES.filter(c => c.id !== 'size' && c.id !== 'body').map(c => categoryScore(takenValues(h, card.id, c.id))));
      expect(best, name).toBeGreaterThanOrEqual(100);
    }
  }, 180_000);
});

describe('Career abilities: Ultra Cheat and Pure Scorer', () => {
  it('Ultra Cheat trades two Lucky Spins for a chosen category rated 125, between spins only', async () => {
    const { ultraCheat, ultraOptions, ULTRA_RATING, ULTRA_COST, ULTRA_CARD } = await import('../career/wheel');
    const plain = newWheel(5);
    expect(ultraOptions(plain)).toEqual([]);
    const s = newWheel(5, undefined, { ultraCheat: true });
    expect(ultraOptions(s)).not.toContain('size');
    expect(ultraOptions(s)).toHaveLength(CATEGORIES.length - 1);
    const done = ultraCheat(s, 'threePoint');
    expect(luckyLeft(done)).toBe(LUCKY_SPINS - ULTRA_COST);
    expect(done.picks.threePoint!.cardId).toBe(ULTRA_CARD);
    expect(Object.values(done.picks.threePoint!.values).every(v => v === ULTRA_RATING)).toBe(true);
    // Out of Lucky Spins, or a wheel waiting for a pick: nothing happens.
    expect(ultraCheat(done, 'iq')).toBe(done);
    const waiting = { ...newWheel(5, undefined, { ultraCheat: true }), spinCount: 1, current: [{ reel: Array(24).fill('x'), stop: 0 }] };
    expect(ultraCheat(waiting, 'iq')).toBe(waiting);
    // The Lucky Charm adds a Lucky Spin.
    expect(luckyLeft(newWheel(5, undefined, { luckyCharm: true }))).toBe(LUCKY_SPINS + 1);
  });
  it('Pure Scorer: Finishing 105+ gives a 10% share, 15% at 120', async () => {
    const { pureScorerShare } = await import('../simulation/engine/superstar');
    const { generateFullLeague } = await import('../simulation/leagueGenerator');
    const p = generateFullLeague(1, 2, 8, 4, '2026').league.teams[0].seasons[0];
    const fin = (v: number) => ({ ...p.attributes, offense: { ...p.attributes.offense, closeShot: v, drivingLayup: v, drivingDunk: v, standingDunk: v, postHook: v, postFade: v, postControl: v, finishing: v, touch: v } });
    expect(pureScorerShare(fin(104))).toBe(0);
    expect(pureScorerShare(fin(105))).toBeCloseTo(0.1);
    expect(pureScorerShare(fin(120))).toBeCloseTo(0.15);
    expect(pureScorerShare(fin(125))).toBeCloseTo(0.15);
  });
});
