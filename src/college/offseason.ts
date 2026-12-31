import { dice, nameOf, personOf, roll } from './people';
import { school, SCHOOLS } from './schools';
import { addLines, MINUTES, rotation } from './game';
import { boardStars, classRank, interest, newBoard, places, POINTS, ROSTER, signingDay, teaching, type Hat } from './recruiting';
import { shareOf, summer, truth, walkOn } from './growth';
import { draftNight, draftValue, projections } from './draft';
import { CONTRACT, expectedPlace, metGoal, newGoals, offersFrom, patience, type Result } from './job';
import { honors, placeOf, roundsWon } from './season';
import type { ClassYear, CollegePlayer, CollegeRun, HallPlayer, Leaver, PortalPlayer, SeasonRow, Talk } from './types';

/*
 * April to October: who leaves, signing day, the transfer portal, draft night, the athletic director's review, and a
 * summer of growing. Each step takes the finished run of the one before and returns the next.
 */
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const TALKS = 3, PITCHES = 3;

// ---------------------------------------------------------------- how your players feel

/** What a player of his rank on the roster expects to play. */
const EXPECT = [29, 28, 27, 25, 22, 16, 12, 8, 4, 0, 0, 0, 0];
/** 0 to 100: below about 45 he thinks about leaving. */
export function happiness(run: CollegeRun, p: CollegePlayer, at = run.me): number {
  const rank = [...run.rosters[at]].sort((a, b) => b.o - a.o || a.s - b.s).findIndex(x => x.s === p.s), games = run.rec[at][0] + run.rec[at][1];
  const min = p.l?.[0] ? p.l[2] / Math.max(1, games) : 0, wins = games ? run.rec[at][0] / games : 0.5;
  const early = Math.min(1, games / 8), short = p.pr && p.l?.[0] ? clamp((0.5 - p.l[1] / Math.max(1, games)) * 80, 0, 40) : 0;
  return Math.round(clamp(66 + early * ((min - EXPECT[Math.min(12, rank)] + (p.y === 1 ? 3 : 0)) * 1.7 + (wins - 0.5) * 30 - short), 2, 99));
}
export const moodWord = (h: number) => (h >= 75 ? 'Happy' : h >= 50 ? 'Fine' : h >= 35 ? 'Wants to play more' : 'Unhappy');
/** Chance he looks for another school, 0 to 1. */
const portalOdds = (run: CollegeRun, p: CollegePlayer, at: number) => clamp((48 - happiness(run, p, at)) / 48, 0, 0.85) * (1.25 - personOf(p.s).loyal * 0.5);

// ---------------------------------------------------------------- one more year?

/** After the last game: the pros and other schools come for your players. */
export function openTalks(run: CollegeRun): CollegeRun {
  if (run.stage !== 'tournament' || run.cup?.champion == null) return run;
  const pro = projections(run), leaving: Leaver[] = [];
  for (const p of run.rosters[run.me]) {
    if (p.y === 4) continue;
    const go = pro.get(p.s), out = portalOdds(run, p, run.me);
    if (go && go.go >= 0.08) leaving.push({ s: p.s, to: 'draft', pick: go.pick, stay: Math.round((1 - go.go) * 100) });
    else if (out >= 0.12) leaving.push({ s: p.s, to: 'portal', stay: Math.round((1 - out) * 100) });
  }
  return { ...run, n: run.n + 1, stage: 'leaving', leaving: leaving.sort((a, b) => a.stay - b.stay), news: [] };
}
export const TALK: Record<Talk, { name: string; blurb: string }> = {
  truth: { name: 'Tell him where he stands', blurb: 'Works on players the pros aren’t sure about.' },
  role: { name: 'Promise him a starting job', blurb: 'The strongest pitch. Break it and recruits hear about it.' },
  title: { name: 'Let’s go win it', blurb: 'Works after a good March.' },
};
/** His chance of staying after a talk: what you see is what you get. */
export function talkOdds(run: CollegeRun, l: Leaver, talk: Talk): number {
  const deep = roundsWon(run.cup, run.me), late = l.to === 'portal' ? 1 : (l.pick ?? 60) > 30 ? 1 : (l.pick ?? 60) > 14 ? 0.55 : 0.2;
  const add = talk === 'truth' ? (l.to === 'draft' ? 34 * late : 10) : talk === 'role' ? (l.to === 'draft' ? 12 + 14 * late : 38) : deep === 4 ? 6 : 6 + deep * 8;
  return Math.round(clamp(l.stay + add, 1, 94));
}
export const talksLeft = (run: CollegeRun) => TALKS - (run.leaving ?? []).filter(l => l.talk).length;
export function talkTo(run: CollegeRun, s: number, talk: Talk): CollegeRun {
  if (run.stage !== 'leaving' || talksLeft(run) <= 0) return run;
  return { ...run, n: run.n + 1, leaving: run.leaving!.map(l => (l.s === s && !l.talk ? { ...l, talk, stay: talkOdds(run, l, talk) } : l)) };
}

/** Everyone decides, here and everywhere else. Then the high-school seniors who waited have one more week with you. */
export function decideTalks(run: CollegeRun): CollegeRun {
  if (run.stage !== 'leaving') return run;
  const pro = projections(run), gone = new Set<number>(), portal: { p: CollegePlayer; from: number }[] = [], drafted: { p: CollegePlayer; from: number }[] = [];
  const leaving = (run.leaving ?? []).map(l => ({ ...l, left: roll(run.seed, run.year, 'leave', l.s) * 100 >= l.stay }));
  run.rosters.forEach((roster, at) => {
    for (const p of roster) {
      const mine = at === run.me ? leaving.find(l => l.s === p.s) : undefined, go = pro.get(p.s);
      if (p.y === 4 || (at === run.me ? mine?.left && mine.to === 'draft' : go && roll(run.seed, run.year, 'leave', p.s) < go.go && go.go >= 0.08)) drafted.push({ p, from: at });
      else if (at === run.me ? mine?.left : roll(run.seed, run.year, 'portal', p.s) < 0.045 + portalOdds(run, p, at) * 0.4) portal.push({ p, from: at });
      else continue;
      gone.add(p.s);
    }
  });
  const kept = new Set(leaving.filter(l => !l.left && l.talk === 'role').map(l => l.s)), best = honors(run);
  // Your leavers go into the hall; their season line stays with the draft class.
  const hall = drafted.filter(d => d.from === run.me).reduce((h, d) => intoHall(run, h, d.p, best), run.hall);
  const rosters = run.rosters.map((r, at) => r.filter(p => !gone.has(p.s)).map(p => (at === run.me && kept.has(p.s) ? { ...p, pr: 1 as const } : p)));
  const after: CollegeRun = { ...run, n: run.n + 1, stage: 'signing', pts: POINTS, leaving, rosters, hall, draft: draftNight(run, drafted), draftYear: run.year + 1, signed: [], news: [] };
  // The portal opens for the good ones; the rest find a smaller school on their own.
  return { ...after, portal: openPortal(after, portal), trust: settlePromises(run, after) };
}
/** Promised starting jobs, checked against who really started. */
function settlePromises(run: CollegeRun, after: CollegeRun): number {
  const games = run.games.length;
  let trust = Math.min(100, run.trust + 5);
  for (const p of run.rosters[run.me]) {
    if (!p.pr) continue;
    if ((p.l?.[1] ?? 0) >= games * 0.5) trust = Math.min(100, trust + 4);
    else { trust = Math.max(0, trust - 24); after.news.push(`You promised ${personOf(p.s).name} a starting job and he didn’t get it. Recruits have heard.`); }
  }
  return trust;
}
export const hallScore = (h: Pick<HallPlayer, 't' | 'o' | 'mvp' | 'all' | 'pick'>) => h.t[3] / 14 + h.t[4] / 24 + h.t[5] / 16 + h.o * 0.9 + (h.mvp ?? 0) * 40 + (h.all ?? 0) * 16 + (h.pick ? Math.max(0, 34 - h.pick) * 0.9 : 0);
function intoHall(run: CollegeRun, hall: HallPlayer[], p: CollegePlayer, best: { mvp: number; all: number[] }): HallPlayer[] {
  const t = addLines(p.t, p.l), pick = run.draft?.find(d => d.s === p.s)?.pick;
  if (!t) return hall;
  const now: HallPlayer = { s: p.s, at: run.me, y: run.year, n: p.y, o: Math.round(p.o / 10), t, ...(best.mvp === p.s ? { mvp: 1 } : {}), ...(best.all.includes(p.s) ? { all: 1 } : {}), ...(pick ? { pick } : {}) };
  return [...hall, now].sort((a, b) => hallScore(b) - hallScore(a)).slice(0, 10);
}

// ---------------------------------------------------------------- signing day

/** The players still choosing and what they pick: the same every time you look. */
export const hats = (run: CollegeRun): Hat[] => (run.stage === 'signing' ? signingDay(run) : []);
export function closeSigning(run: CollegeRun): CollegeRun {
  if (run.stage !== 'signing') return run;
  const commits = [...run.commits];
  for (const h of signingDay(run)) commits[h.i] = h.pick;
  return { ...run, n: run.n + 1, stage: 'portal', commits, pts: 0, news: [] };
}

// ---------------------------------------------------------------- the portal

/** Your chance with a transfer: a job for him, the program and the way it teaches, against the best other offer. */
function transferOdds(run: CollegeRun, p: CollegePlayer, from: number): number {
  const who = personOf(p.s), room = run.rosters[run.me].filter(x => personOf(x.s).group === who.group && x.o > p.o).length;
  const mine = run.prestige[run.me] / 10 * 0.5 + teaching(run, run.me) * 0.2 + Math.max(0, 34 - room * 12) + (roll(p.s, run.me, 'port') - 0.5) * 16 - (100 - run.trust) * 0.15, asks = 30 + (p.o / 10 - 42) * 1.35 + (p.p - 58) * 0.35;
  return from === run.me ? 0 : Math.round(clamp(100 / (1 + Math.exp(-(mine - asks) / 9)), 6, 90));
}
function openPortal(run: CollegeRun, list: { p: CollegePlayer; from: number }[]): PortalPlayer[] {
  return list.sort((a, b) => b.p.o - a.p.o).slice(0, 16).map(({ p, from }) => { const { pr: _, ...plain } = p; return { p: plain, from, odds: transferOdds(run, p, from) }; });
}
export const pitchesLeft = (run: CollegeRun) => PITCHES - (run.portal ?? []).filter(p => p.tried).length;
export function pitchTransfer(run: CollegeRun, s: number): CollegeRun {
  const target = run.portal?.find(p => p.p.s === s);
  if (run.stage !== 'portal' || !target || target.tried || target.from === run.me || pitchesLeft(run) <= 0 || places(run, run.me) <= 0) return run;
  const got = roll(run.seed, run.year, 'transfer', s) * 100 < target.odds;
  return { ...run, n: run.n + 1, portal: run.portal!.map(p => (p === target ? { ...p, tried: 1 as const, ...(got ? { got: 1 as const } : {}) } : p)), signed: got ? [...(run.signed ?? []), [run.me, target.p]] : run.signed };
}
/** The rest of the portal goes to whoever has a place and suits them. */
export function closePortal(run: CollegeRun): CollegeRun {
  if (run.stage !== 'portal') return run;
  let r = run;
  for (const { p, from, got } of run.portal ?? []) {
    if (got) continue;
    const to = SCHOOLS.map(s => s.id).filter(at => at !== r.me && at !== from && places(r, at) > 0).sort((a, b) => fits(r, b, p) - fits(r, a, p))[0];
    if (to != null) r = { ...r, signed: [...(r.signed ?? []), [to, p]] };
  }
  const picks = (at: number) => (r.draft ?? []).filter(d => d.from === at && d.pick).length;
  const mine = (r.draft ?? []).filter(d => d.me && d.pick);
  return {
    ...r, n: r.n + 1, stage: 'draft', made: r.made.map((m, at) => Math.round((m * 0.68 + picks(at)) * 10) / 10), news: [],
    pros: [...r.pros, ...mine.map((d): [number, number, number, number] => [d.s, d.pick, r.year + 1, r.me])].slice(-60),
    hall: r.hall.map(h => { const pick = h.y === r.year ? mine.find(d => d.s === h.s)?.pick : undefined; return pick ? { ...h, pick } : h; }).sort((a, b) => hallScore(b) - hallScore(a)),
  };
}
const fits = (run: CollegeRun, at: number, p: CollegePlayer) => -Math.abs(run.prestige[at] / 10 - (30 + (p.o / 10 - 42) * 2.2)) + places(run, at) * 4 + roll(p.s, at, 'to') * 14;

// ---------------------------------------------------------------- the review

export function resultOf(run: CollegeRun): Result {
  return { place: placeOf(run), wins: run.rec[run.me][0], round: roundsWon(run.cup, run.me), cls: classRank(run), picks: (run.draft ?? []).filter(d => d.me && d.pick).length };
}
/** Where a season leaves each program: results, March and the draft pull it one way, its history the other. */
export function nextPrestige(run: CollegeRun): number[] {
  return run.prestige.map((now, at) => {
    const picks = (run.draft ?? []).filter(d => d.from === at && d.pick), first = picks.filter(d => d.pick <= 30).length;
    const earned = 31 + run.rec[at][0] / 30 * 46 + [0, 4, 10, 16, 27][roundsWon(run.cup, at)] + Math.min(16, first * 4 + picks.length * 1.4);
    return Math.round(clamp(now / 10 + 0.2 * (earned - now / 10) + 0.05 * (school(at).prestige - now / 10), 12, 99) * 10);
  });
}
export function review(run: CollegeRun): CollegeRun {
  if (run.stage !== 'draft') return run;
  const r = resultOf(run), sec = patience(run, r), over = run.job.yr >= CONTRACT, fired = sec <= 0 || (over && sec < 30);
  const row: SeasonRow = { y: run.year, at: run.me, w: run.rec[run.me][0], l: run.rec[run.me][1], place: r.place, round: r.round, champ: run.cup?.champion ?? -1, cls: r.cls, picks: r.picks, ...(fired ? { fired: 1 as const } : {}) };
  return {
    ...run, n: run.n + 1, stage: 'review', history: [...run.history, row].slice(-60), news: [],
    job: { ...run.job, sec, won: run.job.won + (r.round === 4 ? 1 : 0), goals: run.job.goals.map(g => ({ ...g, done: metGoal(g, r) })) },
    review: { was: run.prestige[run.me], cls: r.cls, place: r.place, ...(fired ? { fired: 1 as const } : {}), offers: offersFrom(run, r, fired, sec), ...(over || fired ? { kept: run.job.no + 1 } : {}) },
    prestige: nextPrestige(run),
  };
}
/** A contract that ended, for the weekly standings: four seasons, or fewer when you were fired. */
export const contractDone = (run: CollegeRun) => (run.stage === 'review' && run.review?.kept ? { no: run.review.kept, won: run.job.won > 0, rows: run.history.slice(-run.job.yr) } : null);

// ---------------------------------------------------------------- the next season

/** Into the next season, at the same school or at one that called. */
export function nextSeason(run: CollegeRun, to = run.me): CollegeRun {
  if (run.stage !== 'review' || (run.review?.fired && to === run.me) || (to !== run.me && !run.review?.offers.includes(to))) return run;
  const year = run.year + 1, stars = boardStars(run), moved = to !== run.me;
  const taken = new Set(run.rosters.flat().map(p => nameOf(p.s)));
  run.board.forEach((s, i) => { if (run.commits[i] >= 0) taken.add(nameOf(s)); });
  for (const [, p] of run.signed ?? []) taken.add(nameOf(p.s));
  const rosters = run.rosters.map((roster, at) => {
    const teach = teaching(run, at), rng = dice(run.seed, year, 'bench', at), keep = at === to && at === run.me;
    const older = (list: CollegePlayer[]) => list.map((p): CollegePlayer => {
      const t = keep ? addLines(p.t, p.l) : undefined;
      return { s: p.s, o: summer(p, shareOf(p), teach, roll(p.s, year, 'summer')), p: p.p, y: Math.min(4, p.y + 1) as ClassYear, ...(t ? { t } : {}), ...(p.pr && keep && run.leaving?.some(l => l.s === p.s && l.talk === 'role') ? { pr: 1 as const } : {}) };
    });
    const out = [...older(roster), ...older((run.signed ?? []).filter(([s]) => s === at).map(([, p]) => p)),
      ...run.board.flatMap((s, i): CollegePlayer[] => { if (run.commits[i] !== at) return []; const t = truth(s, stars[i]); return [{ s, o: t.o, p: t.p, y: 1, ...(at === run.me && keep && run.pitches[i]?.promise ? { pr: 1 as const } : {}) }]; })].slice(0, ROSTER);
    while (out.length < 11) out.push(walkOn(rng, taken));
    return out;
  });
  const next: CollegeRun = {
    ...run, n: run.n + 1, me: to, year, season: run.season + 1, stage: 'season', round: 0, pts: POINTS, rosters,
    last: run.rec.map(([w]) => w), rec: SCHOOLS.map(() => [0, 0, 0]), games: [], skill: 0,
    meters: { chem: Math.round(clamp(40 + rosters[to].filter(p => p.y > 1).length * 2.6 + (moved ? -8 : 0), 30, 78)), fit: 82, def: moved ? 46 : Math.round((run.meters.def + 50) / 2) },
    plan: { ...run.plan, start: undefined, ...(moved ? { off: school(to).style } : {}) },
    job: moved || run.review?.fired ? { sec: run.review?.fired ? 55 : 66, yr: 1, no: run.job.no + 1, goals: [], won: 0 }
      : run.job.yr >= CONTRACT ? { sec: Math.max(55, run.job.sec), yr: 1, no: run.job.no + 1, goals: [], won: 0 } : { ...run.job, yr: run.job.yr + 1, goals: [] },
    board: newBoard({ seed: run.seed, year }, taken), commits: Array.from({ length: 60 }, () => -1), pitches: {}, news: [],
  };
  for (const k of ['cup', 'leaving', 'portal', 'signed', 'review'] as const) delete next[k];
  return { ...next, job: { ...next.job, goals: newGoals(next) } };
}
/** Whose minutes your plan can cover: men in the rotation. */
export const rotationSize = (run: CollegeRun) => MINUTES[run.plan.mins].plan.filter(m => m > 0).length;
export { draftValue, expectedPlace, interest, rotation };
