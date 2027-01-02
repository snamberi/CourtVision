// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import type { CollegeRun, DraftEntry } from '../college/types';
import { cupOpponent, finishCup, nextGames, newRun, placeOf, playCupRound, playRound, playWeeks, roundsWon, schedule, stillIn, table } from '../college/season';
import { act, assistantWeek, blocked, boardScore, boardStars, chance, classRanking, interest, lead, needs, offersLeft, offersOut, places, POINTS, ROSTER, scouting, signingDay, suitors } from '../college/recruiting';
import { closePortal, closeSigning, contractDone, decideTalks, nextSeason, openTalks, pitchTransfer, review, talkOdds, talksLeft, talkTo } from '../college/offseason';
import { classBlocked, draftNight, franchiseClass, sendClass } from '../college/draft';
import { DEFENSES, OFFENSES, rotation, styleFit } from '../college/game';
import { nameOf, personOf } from '../college/people';
import { endRun, loadRuns, loadStore, openPlayer, openRun, packPlayer, packRun, saveRun } from '../college/storage';
import { mergeCollege, readStore } from '../college/merge';
import { school, SCHOOLS } from '../college/schools';
import { starsOf } from '../college/growth';
import { mergeValue } from '../cloud/merge';
import { calculateOverall } from '../simulation/engine/overall';
import { DEFAULT_CAP_SETTINGS, DEFAULT_GM_FLAGS, DEFAULT_TRADE_SETTINGS, generateDraftClass, type GMLeagueExtras } from '../simulation/gm';
import type { League } from '../simulation/league';
import { schoolText } from '../simulation/collegeSeason';
import { runPoints } from '../retention/weekPoints';

type Bot = 'nothing' | 'staff' | 'careful';
/** A coach who offers, visits when it counts, practices what is short and talks to his best players. */
function careful(run: CollegeRun): CollegeRun {
  let r = run;
  const open = () => r.board.map((_, i) => i).filter(i => r.commits[i] < 0).sort((a, b) => boardScore(r, b) - boardScore(r, a));
  for (const i of open()) if (r.pitches[i]?.offer && r.round > 10 && lead(r, i) < -20) r = act(r, 'drop', i);
  for (const i of open()) if (offersLeft(r) > 0 && needs(r).includes(personOf(r.board[i]).group)) r = act(r, 'offer', i);
  const home = nextGames(r).some(g => g.home);
  for (let k = 0; k < 12 && r.pts > 0; k++) {
    const moves = open().filter(i => r.pitches[i]?.offer).flatMap(i => (['campus', 'home', 'staff', 'call', 'scout'] as const).filter(m => !blocked(r, m, i) && (m !== 'campus' || home)).map(m => { const n = act(r, m, i); return { m, i, gain: (chance(n, i) - chance(r, i)) * (scouting(r, i).top[1] - 40) / Math.max(1, r.pts - n.pts) }; }));
    const best = moves.sort((a, b) => b.gain - a.gain)[0];
    if (!best) break;
    r = act(r, best.m, best.i);
  }
  const m = r.meters;
  return { ...r, plan: { ...r.plan, focus: m.fit < 62 ? 'fitness' : m.def < 58 ? 'defense' : m.chem < 58 ? 'chemistry' : 'skills' } };
}
const week = (r: CollegeRun, bot: Bot) => (bot === 'staff' ? assistantWeek(r) : bot === 'careful' ? careful(r) : r);
function untilCup(run: CollegeRun, bot: Bot): CollegeRun {
  let r = run;
  if (bot === 'careful') {
    const best = <T extends string>(all: T[], fit: (id: T) => number) => [...all].sort((a, b) => fit(b) - fit(a))[0];
    r = { ...r, plan: { ...r.plan, off: best(Object.keys(OFFENSES) as (keyof typeof OFFENSES)[], off => styleFit(r.rosters[r.me], r.me, r.year, { off })), def: best(Object.keys(DEFENSES) as (keyof typeof DEFENSES)[], def => styleFit(r.rosters[r.me], r.me, r.year, { def })) } };
  }
  while (r.stage === 'season') r = playWeeks(week(r, bot), 'week').run;
  return r;
}
function summer(run: CollegeRun, bot: Bot): CollegeRun {
  let r = openTalks(finishCup(run));
  if (bot === 'careful') for (const l of [...r.leaving!].sort((a, b) => (a.pick ?? 99) - (b.pick ?? 99)).slice(0, 3)) r = talkTo(r, l.s, talkOdds(r, l, 'truth') >= talkOdds(r, l, 'title') ? 'truth' : 'title');
  r = closeSigning(week(decideTalks(r), bot));
  if (bot === 'careful') for (const p of r.portal!) r = pitchTransfer(r, p.p.s);
  return review(closePortal(r));
}
const year = (r: CollegeRun, bot: Bot) => summer(untilCup(r, bot), bot);
const onward = (r: CollegeRun) => nextSeason(r, r.review!.fired ? r.review!.offers[0] : r.me);
/** The same school whatever the director says, to measure a way of playing and not a career. */
const stay = (r: CollegeRun) => nextSeason({ ...r, job: { ...r.job, sec: 60 }, review: { ...r.review!, fired: undefined } });
const start = (seed: number, me = 11) => newRun({ seed, me, coach: 'Saba', level: 'pro' });
const avg = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;

// One career of ten seasons with the staff recruiting, looked at from many sides.
const career = (() => {
  const seasons: CollegeRun[] = [], opens: CollegeRun[] = [], sizes: number[] = [];
  let r = start(4021);
  for (let y = 0; y < 10; y++) {
    opens.push(r);
    r = year(r, 'staff');
    seasons.push(r); sizes.push(JSON.stringify({ v: 1, runs: [packRun(r)], gone: [], best: [] }).length);
    r = onward(r);
  }
  return { seasons, opens, sizes, end: r };
})();
beforeEach(() => localStorage.clear());

describe('a college season', () => {
  it('has thirty rounds: everyone twice, home and away', () => {
    const rounds = schedule({ seed: 5, year: 2026 }), seen = new Map<string, number>();
    expect(rounds).toHaveLength(30);
    for (const pairs of rounds) { expect(new Set(pairs.flat()).size).toBe(16); for (const [h, a] of pairs) seen.set(`${h}-${a}`, (seen.get(`${h}-${a}`) ?? 0) + 1); }
    expect(seen.size).toBe(16 * 15);
    expect([...seen.values()].every(n => n === 1)).toBe(true);
    const mine = rounds.map(p => p.find(x => x.includes(3))!);
    expect(mine.filter(([h]) => h === 3)).toHaveLength(15);
  });
  it('plays the same games again from the same seed', () => {
    const a = playWeeks(start(9), 'week').run, b = playWeeks(start(9), 'week').run;
    expect(a).toEqual(b);
    expect(playRound(a).run.rec).toEqual(playRound(b).run.rec);
    expect(a.games).toHaveLength(2);
    expect(a.pts).toBe(POINTS);
  });
  it('shows your game with a star of the night, and keeps only the score', () => {
    const { run, game } = playRound(start(10)), [at, us, them] = run.games[0];
    expect(game).toBeTruthy();
    expect([game!.homeScore, game!.awayScore].sort()).toEqual([us, them].sort());
    const box = game!.homeTeamId === school(11).teamId ? game!.homeBox : game!.awayBox;
    expect(box.players[game!.star!]).toBeTruthy();
    expect(at).not.toBe(11);
    expect(JSON.stringify(packRun(run))).not.toContain('homeBox');
  });
  it('sends all sixteen to a tournament, one game a round', () => {
    const run = { ...untilCup(start(12), 'nothing') };
    expect(run.stage).toBe('tournament');
    expect(run.rec.every(([w, l]) => w + l === 30)).toBe(true);
    expect(run.cup!.seeds).toEqual(table(run).map(r => r.at));
    let r = run, rounds = 0;
    while (stillIn(r) && r.cup!.champion == null) { const foe = cupOpponent(r); r = playCupRound(r).run; rounds++; expect(r.games.at(-1)![0]).toBe(foe); expect(r.games.at(-1)![3]).toBe(2); }
    r = finishCup(r);
    expect(r.cup!.rounds.map(x => x.length)).toEqual([8, 4, 2, 1]);
    expect(roundsWon(r.cup, r.cup!.champion!)).toBe(4);
    expect(roundsWon(r.cup, r.me)).toBeGreaterThanOrEqual(rounds - 1);
  });
  it('lets you pick the five who start', () => {
    const run = start(13), bench = rotation(run.rosters[11]).slice(5, 6)[0].s, five = [bench, ...rotation(run.rosters[11]).slice(1, 5).map(p => p.s)];
    expect(rotation(run.rosters[11], five).slice(0, 5).map(p => p.s).sort()).toEqual([...five].sort());
    const next = playRound({ ...run, plan: { ...run.plan, start: five } }).run;
    expect(next.rosters[11].find(p => p.s === bench)!.l![1]).toBe(1);
  });
});

describe('recruiting', () => {
  it('has sixty made-up recruits a year, four to six of them with five stars', () => {
    for (let y = 0; y < 200; y++) { const stars = starsOf(`x${y}`), n = stars.filter(s => s === 5).length; expect(stars).toHaveLength(60); expect(n).toBeGreaterThanOrEqual(4); expect(n).toBeLessThanOrEqual(6); }
    const run = start(20);
    expect(new Set(run.board.map(nameOf)).size).toBe(60);
  });
  it('sends most five-stars to strong programs', () => {
    const to = career.seasons.flatMap(r => { const st = boardStars(r); return r.commits.flatMap((c, i) => (st[i] === 5 && c >= 0 ? [r.prestige[c]] : [])); });
    expect(to.length).toBeGreaterThan(30);
    expect(to.filter(p => p >= 690).length / to.length).toBeGreaterThan(0.75);
  });
  it('narrows what you know, and shows what he cares about', () => {
    const run = start(21), before = scouting(run, 5), after = scouting(act(run, 'scout', 5), 5);
    expect(after.top[1] - after.top[0]).toBeLessThan(before.top[1] - before.top[0]);
    expect(after.top[0]).toBeGreaterThanOrEqual(before.top[0]); expect(after.top[1]).toBeLessThanOrEqual(before.top[1]);
  });
  it('spends actions, moves interest, and holds you to your scholarships', () => {
    let r = start(22);
    const i = r.board.findIndex((_, k) => boardStars(r)[k] === 3), first = interest(r, i, r.me);
    r = act(r, 'offer', i);
    const offered = interest(r, i, r.me);
    r = act(r, 'call', i);
    expect(r.pts).toBe(POINTS - 1);
    expect(offered).toBeGreaterThan(first); expect(interest(r, i, r.me)).toBeGreaterThan(offered);
    expect(blocked(r, 'call', i)).toBeTruthy();
    expect(act(r, 'call', i)).toBe(r);
    for (let k = 0; k < 60; k++) if (k !== i) r = act(r, 'offer', k);
    expect(offersLeft(r)).toBe(0);
    expect(offersOut(r)).toBe(places(r, r.me) + 2);
    expect(suitors(r, i, 16).every((s, k, all) => !k || all[k - 1].interest >= s.interest)).toBe(true);
  });
  it('never signs more players than a school has room for', () => {
    for (const r of [...career.opens, career.end]) for (const roster of r.rosters) { expect(roster.length).toBeLessThanOrEqual(ROSTER); expect(roster.length).toBeGreaterThanOrEqual(11); expect(new Set(roster.map(p => p.s)).size).toBe(roster.length); }
    expect(career.seasons.every(r => r.commits.every(c => c >= 0))).toBe(true);
  });
  it('shows signing day the same way every time, and nobody comes without an offer', () => {
    const r = decideTalks(openTalks(finishCup(untilCup(start(23), 'nothing')))), day = signingDay(r);
    expect(day).toEqual(signingDay(r));
    expect(day.length).toBeGreaterThan(5);
    expect(day.every(h => h.hats.includes(h.pick) && h.pick !== r.me)).toBe(true);
    const c = closeSigning(r);
    for (const h of day) expect(c.commits[h.i]).toBe(h.pick);
    expect(classRanking(c).at(-1)!.at).toBe(r.me);
  });
  it('remembers a starting job you promised and did not give', () => {
    let r = start(24);
    const last = rotation(r.rosters[r.me]).at(-1)!.s;
    r = { ...r, rosters: r.rosters.map((x, at) => (at === r.me ? x.map(p => (p.s === last ? { ...p, y: 1 as const, pr: 1 as const } : p)) : x)), trust: 90 };
    const after = decideTalks(openTalks(finishCup(untilCup(r, 'nothing'))));
    expect(after.trust).toBeLessThan(80);
    expect(after.news.join(' ')).toContain(nameOf(last));
  });
});

describe('the summer', () => {
  it('gives you three talks with honest odds, and seniors always leave', () => {
    let r = openTalks(career.seasons.length ? finishCup(untilCup(career.opens[3], 'staff')) : career.end);
    const seniors = r.rosters[r.me].filter(p => p.y === 4).map(p => p.s);
    for (const l of [...r.leaving!]) { const odds = talkOdds(r, l, 'truth'), had = talksLeft(r); r = talkTo(r, l.s, 'truth'); if (had > 0) expect(r.leaving!.find(x => x.s === l.s)!.stay).toBe(odds); }
    expect(talksLeft(r)).toBeGreaterThanOrEqual(0);
    const after = decideTalks(r);
    expect(after.rosters[r.me].some(p => seniors.includes(p.s))).toBe(false);
  });
  it('drafts sixty: yours are marked, a third come from overseas', () => {
    for (const r of career.seasons) {
      const picks = r.draft!.filter(d => d.pick);
      expect(picks.map(d => d.pick)).toEqual(Array.from({ length: 60 }, (_, i) => i + 1));
      expect(picks.filter(d => d.from < 0).length).toBeLessThanOrEqual(22);
      expect(r.draft!.filter(d => d.me).every(d => d.from === r.me)).toBe(true);
    }
    expect(career.end.pros).toHaveLength(career.seasons.reduce((n, r) => n + r.draft!.filter(d => d.me && d.pick).length, 0));
  });
  it('judges you: goals, patience and a contract of four seasons', () => {
    const [first, , , fourth] = career.seasons;
    expect(first.history).toHaveLength(1);
    expect(first.job.goals.some(g => g.main)).toBe(true);
    expect(contractDone(first)).toBeNull();
    if (!career.seasons.slice(0, 4).some(r => r.review!.fired)) { expect(contractDone(fourth)!.rows).toHaveLength(4); expect(contractDone(fourth)!.no).toBe(1); }
    const bad = review({ ...career.seasons[0], stage: 'draft', review: undefined, history: [], job: { ...career.seasons[0].job, sec: 1 }, rec: career.seasons[0].rec.map((x, at) => (at === career.seasons[0].me ? [0, 30, -600] : x)) });
    expect(bad.review!.fired).toBe(1);
    expect(bad.review!.offers.length).toBeGreaterThan(0);
    expect(nextSeason(bad)).toBe(bad);
    const moved = nextSeason(bad, bad.review!.offers[0]);
    expect(moved.me).toBe(bad.review!.offers[0]);
    expect([moved.job.yr, moved.stage, moved.round]).toEqual([1, 'season', 0]);
  });
  it('counts a finished contract once for the week, more with a title', () => {
    const won = runPoints('college', true)!, lost = runPoints('college', false)!;
    expect([won.mode, lost.mode]).toEqual(['college', 'college']);
    expect(won.points).toBeGreaterThan(lost.points);
  });
});

describe('the balance over years', () => {
  it('keeps ratings and programs in range for ten seasons', () => {
    const talent = career.opens.map(r => avg(r.rosters.flat().map(p => p.o / 10))), best = career.opens.map(r => Math.max(...r.rosters.flat().map(p => p.o / 10)));
    expect(Math.max(...talent) - Math.min(...talent)).toBeLessThan(5);
    expect(Math.min(...best)).toBeGreaterThan(62); expect(Math.max(...best)).toBeLessThan(80);
    const p = career.end.prestige;
    expect(Math.max(...p)).toBeGreaterThan(780); expect(Math.min(...p)).toBeGreaterThan(300); expect(avg(p)).toBeGreaterThan(600); expect(avg(p)).toBeLessThan(740);
    // The top changes, and the old powers stay good.
    expect(new Set(career.seasons.map(r => r.cup!.champion)).size).toBeGreaterThan(2);
    expect(avg([0, 1, 2, 3].map(k => [...SCHOOLS].sort((a, b) => b.prestige - a.prestige)[k]).map(s => p[s.id]))).toBeGreaterThan(avg(p));
  });
  it('rewards work: a careful coach beats the staff, and the staff beats doing nothing', { tags: 'long' }, () => {
    // Three seasons at the same middle school: the wins of the third, and the best eight men it leaves for the fourth.
    const after = (bot: Bot) => {
      const all = [31, 32].map(seed => { let r = start(seed), wins = 0; for (let y = 0; y < 3; y++) { r = year(r, bot); wins = r.rec[r.me][0]; r = stay(r); } return [wins, avg(r.rosters[r.me].map(p => p.o / 10).sort((a, b) => b - a).slice(0, 8))]; });
      return { wins: avg(all.map(x => x[0])), men: avg(all.map(x => x[1])) };
    };
    const none = after('nothing'), staff = after('staff'), good = after('careful');
    expect(good.wins).toBeGreaterThan(staff.wins); expect(staff.wins).toBeGreaterThan(none.wins);
    expect(good.men).toBeGreaterThan(staff.men); expect(staff.men).toBeGreaterThan(none.men + 3);
  });
});

describe('the save', () => {
  it('comes back as it went in, at every stage', () => {
    const cup = untilCup(career.opens[2], 'staff'), talks = openTalks(finishCup(cup)), sign = decideTalks(talks), portal = closeSigning(sign), draft = closePortal(portal);
    for (const r of [career.opens[0], career.opens[2], cup, talks, sign, portal, draft, review(draft)]) expect(openRun(JSON.parse(JSON.stringify(packRun(r))))).toEqual(JSON.parse(JSON.stringify(r)));
    const p = career.seasons[4].rosters[2][0];
    expect(openPlayer(packPlayer(p))).toEqual(p);
    expect(openRun({ id: 'x', n: 1, rosters: 'junk' })).toBeNull();
  });
  it('stays small: under 20,000 letters after ten seasons', () => {
    expect(career.sizes[0]).toBeLessThan(14_000);
    expect(career.sizes[9]).toBeLessThan(20_000);
  });
  it('joins two devices: the run that got further wins, and an ended run stays ended', () => {
    const a = start(41), b = playRound(a).run, other = start(42, 3), store = (runs: CollegeRun[], gone: string[] = []) => JSON.stringify({ v: 1, runs: runs.map(packRun), gone, best: [] });
    const joined = readStore(mergeValue('cv-college', store([a, other]), store([b])) ?? null);
    expect(joined.runs.map(r => [r.id, r.n])).toEqual([[a.id, 1], [other.id, 0]]);
    expect(mergeCollege(readStore(store([a])), readStore(store([], [a.id]))).runs).toEqual([]);
    expect(mergeCollege(joined, joined)).toEqual(joined);
    saveRun(other); saveRun(b);
    expect(loadRuns().map(r => r.id)).toEqual([b.id, other.id]);
    endRun(career.seasons[3]); endRun(b); saveRun(b);
    expect(loadRuns().map(r => r.id)).toEqual([other.id]);
    expect(loadStore().best).toHaveLength(1);
    expect(loadStore().best[0].seasons).toBe(4);
  });
});

describe('sending a class to a Franchise league', () => {
  const league = (season = '2026-27', more: Partial<League> = {}): League => ({ season, seasonPhase: 'regular_season', teams: Array.from({ length: 30 }, (_, i) => ({ teamId: `T${i}`, name: `Team ${i}`, seasons: [] })), schedule: [], settings: {}, ...more }) as unknown as League;
  const extras = (seed: number): GMLeagueExtras => ({ contracts: {}, freeAgents: [], draftClass: generateDraftClass(60, seed, '2027-28'), capSettings: { ...DEFAULT_CAP_SETTINGS }, tradeSettings: { ...DEFAULT_TRADE_SETTINGS }, ...DEFAULT_GM_FLAGS }) as unknown as GMLeagueExtras;
  const entries: DraftEntry[] = career.seasons[5].draft!;
  it('has the same talent as an ordinary class: average, best and tenth best over twenty classes', () => {
    for (let k = 0; k < 20; k++) {
      const x = extras(900 + k), sent = franchiseClass(career.seasons[k % 10].draft!, league(), x);
      for (const of of [(d: (typeof sent)[number]) => calculateOverall(d.trueSeason), (d: (typeof sent)[number]) => d.trueSeason.development.potential, (d: (typeof sent)[number]) => d.scoutedPotential]) {
        const a = sent.map(of).sort((p, q) => q - p), b = x.draftClass.map(of).sort((p, q) => q - p);
        expect(a).toHaveLength(b.length);
        expect(Math.abs(avg(a) - avg(b))).toBeLessThan(0.35); expect(Math.abs(a[0] - b[0])).toBeLessThan(1); expect(Math.abs(a[9] - b[9])).toBeLessThan(1);
      }
    }
  });
  it('puts your players in it, with their school and their season', () => {
    const x = extras(7), sent = sendClass(entries, league(), x), mine = entries.filter(d => d.me && d.pick);
    expect(sent.league.collegeClass).toBe('2026-27');
    expect(new Set(sent.extras.draftClass.map(d => d.playerId)).size).toBe(sent.extras.draftClass.length);
    expect(mine.length).toBeGreaterThan(0);
    for (const m of mine) { const d = sent.extras.draftClass.find(p => p.playerId === nameOf(m.s))!; expect(d.trueSeason.schoolRun!.me).toBe(1); expect(schoolText(d.trueSeason)).toBe(`${school(m.from).short}, coached by you`); }
  });
  it('goes to one ordinary league once a season, before the playoffs, never online or into real history', () => {
    const x = extras(8), ok = league();
    expect(classBlocked(ok, x)).toBeNull();
    const once = sendClass(entries, ok, x);
    expect(classBlocked(once.league, once.extras)).toBeTruthy();
    expect(sendClass(entries, once.league, once.extras).extras).toBe(once.extras);
    expect(classBlocked({ ...once.league, season: '2027-28' }, x)).toBeNull();
    expect(classBlocked(league('2026-27', { online: {} as never }), x)).toBeTruthy();
    expect(classBlocked(league('1996-97', { historical: true as never }), x)).toBeTruthy();
    expect(classBlocked(league('2026-27', { worldLeague: 'spain' as never }), x)).toBeTruthy();
    expect(classBlocked(league('2026-27', { seasonPhase: 'playoffs' as never }), x)).toBeTruthy();
    expect(classBlocked(ok, { ...x, draftDayOpen: true })).toBeTruthy();
  });
  it('picks the same sixty again', () => { expect(draftNight(career.seasons[0], [])).toEqual(draftNight(career.seasons[0], [])); expect(placeOf(career.seasons[0])).toBe(career.seasons[0].history[0].place); });
});
