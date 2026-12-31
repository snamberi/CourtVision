import { dice, groupOf, mix, newSeed, personOf, roll, type Group, type Person } from './people';
import { milesFrom, school, SCHOOLS } from './schools';
import { offenseOf } from './game';
import { starsOf, truth } from './growth';
import type { CollegePlayer, CollegeRun, Level, Offense, Pitch, Want } from './types';

/*
 * Recruiting, the heart of the mode. Sixty high-school players choose between sixteen schools. How much a player likes
 * a school is worked out fresh every time from what he cares about, the program's standing and the work put in, so all
 * that is saved is your own work and who has committed. The other schools work on the players they can really get:
 * strong programs chase stars, small ones look for the ones left over.
 */

export const ROSTER = 13, WEEKS = 15, POINTS = 4;
/** Offers you may have out beyond your open places: somebody always says no. */
export const EXTRA_OFFERS = 2;
export const WANT_NAME: Record<Want, string> = { play: 'Playing time', win: 'Winning', grow: 'Getting better', home: 'Close to home', name: 'A big program', style: 'Style of play' };
const RIVAL: Record<Level, number> = { rookie: 0.78, pro: 1, legend: 1.2 };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** The label of this year's class: its stars and its players' small secrets come from it. */
const classKey = (run: CollegeRun) => `${run.seed}|${run.year}`;
export const weekOf = (run: CollegeRun) => (run.stage === 'season' ? Math.min(WEEKS - 1, Math.floor(run.round / 2)) : WEEKS);
export const boardStars = (run: CollegeRun) => starsOf(classKey(run));

export function newBoard(run: Pick<CollegeRun, 'seed' | 'year'>, taken: Set<string>): number[] {
  const rng = dice(run.seed, run.year, 'board');
  return Array.from({ length: 60 }, () => newSeed(rng, taken));
}

// ---------------------------------------------------------------- places

export const returning = (run: CollegeRun, at: number): CollegePlayer[] => (['season', 'tournament', 'leaving'].includes(run.stage) ? run.rosters[at].filter(p => p.y < 4) : run.rosters[at]);
export const signedBy = (run: CollegeRun, at: number) => (run.signed ?? []).filter(([to]) => to === at).length;
/** Scholarships free for next season: thirteen, less who stays and who has said yes. */
export const places = (run: CollegeRun, at: number) => ROSTER - returning(run, at).length - run.commits.filter(c => c === at).length - signedBy(run, at);
export const offersOut = (run: CollegeRun) => Object.entries(run.pitches).filter(([i, p]) => p.offer && run.commits[Number(i)] < 0).length;
export const offersLeft = (run: CollegeRun) => Math.max(0, Math.max(0, places(run, run.me)) + EXTRA_OFFERS - offersOut(run));

// ---------------------------------------------------------------- what a school offers him

/** What he'd pick for himself: shooters like space, big men like the post. */
const LIKES: Record<string, Offense[]> = {
  sharpshooter: ['space', 'motion'], threeAndD: ['space', 'motion'], stretchBig: ['space', 'pick'], slasher: ['space', 'pick'], floorGeneral: ['pick', 'motion'], pointForward: ['motion', 'pick'],
  rimProtector: ['inside', 'pick'], glassCleaner: ['inside', 'pick'], energyBig: ['inside', 'pick'], threeLevelScorer: ['pick', 'space'], twoWayStar: ['pick', 'motion'], sixthMan: ['space', 'pick'], defensiveSpecialist: ['motion', 'inside'],
};
export const likes = (who: Person): Offense[] => LIKES[who.build] ?? (who.group === 'big' ? ['inside', 'pick'] : ['space', 'motion']);
/** How well a program teaches: its standing, and how many players it sent to the pros lately. */
export const teaching = (run: CollegeRun, at: number) => clamp(34 + run.prestige[at] / 10 * 0.22 + run.made[at] * 1.1 + (at === run.me ? Math.min(12, run.skill) : 5), 20, 98);

interface Desk { depth: Record<Group, number[]>; win: number; teach: number; name: number; style: Offense }
interface Context { desks: Desk[]; base: number[][]; rivals: number[][]; targets: Set<number>[]; stars: number[] }
/** Built from these parts of a run only, so your own calls and visits don't rebuild it. */
const partsOf = (r: CollegeRun) => [r.rosters, r.commits, r.rec, r.last, r.made, r.prestige, r.board, r.signed, r.plan.off, r.skill, r.round, r.stage, r.me, r.level];
let recent: { parts: unknown[]; made: Context }[] = [];

function desk(run: CollegeRun, at: number): Desk {
  const depth: Desk['depth'] = { guard: [], wing: [], big: [] };
  for (const p of returning(run, at)) depth[personOf(p.s).group].push(p.o / 10 + 2);
  run.commits.forEach((c, i) => { if (c === at) depth[personOf(run.board[i]).group].push(50); });
  const [w, l] = run.rec[at], now = w + l ? w / (w + l) : 0.5, share = Math.min(1, (w + l) / 20) * 0.55;
  return { depth, win: clamp(18 + 86 * ((1 - share) * run.last[at] / 30 + share * now), 5, 100), teach: teaching(run, at), name: run.prestige[at] / 10, style: offenseOf(run, at) };
}
/** One of the things he cares about, at one school, 0 to 100. */
function gradeAt(d: Desk, at: number, who: Person, want: Want, level: number): number {
  switch (want) {
    case 'play': { const ahead = d.depth[who.group].filter(o => o >= level).length, few = who.group === 'wing' ? 1 : 2; return clamp(98 - Math.max(0, ahead - few + 1) * 22 - Math.min(ahead, few) * 7, 10, 98); }
    case 'win': return d.win;
    case 'grow': return d.teach;
    case 'home': { const m = milesFrom(who.place, school(at)); return m < 160 ? 98 : m < 350 ? 86 : m < 700 ? 68 : m < 1300 ? 48 : m < 2200 ? 32 : 20; }
    case 'name': return d.name;
    case 'style': { const l = likes(who); return d.style === l[0] ? 95 : d.style === l[1] ? 78 : d.style === 'balanced' ? 60 : 34; }
  }
}
export const letter = (g: number) => (g >= 88 ? 'A' : g >= 74 ? 'B' : g >= 57 ? 'C' : g >= 40 ? 'D' : 'F');

/** What a player of his stars expects of a program. */
const EXPECTS = [0, 34, 44, 57, 74, 87];
const LEVEL_OF = [0, 37, 41, 45, 51, 57];

function context(run: CollegeRun): Context {
  const parts = partsOf(run), known = recent.find(c => c.parts.every((p, i) => p === parts[i]));
  if (known) return known.made;
  const stars = boardStars(run), desks = SCHOOLS.map(s => desk(run, s.id)), who = run.board.map(personOf);
  const base = SCHOOLS.map((_, at) => who.map((r, i) => {
    const fit = (gradeAt(desks[at], at, r, r.wants[0], LEVEL_OF[stars[i]]) * 3 + gradeAt(desks[at], at, r, r.wants[1], LEVEL_OF[stars[i]]) * 2 + gradeAt(desks[at], at, r, r.wants[2], LEVEL_OF[stars[i]])) / 6;
    const gap = desks[at].name - EXPECTS[stars[i]], standing = clamp(52 + gap * (gap < 0 ? 1.7 : 1), -8, 96);
    return 0.42 * fit + 0.36 * standing + (roll(r.seed, at, 'taste') - 0.5) * 12;
  }));
  const w = weekOf(run), lists = watchLists(run, stars), targets = SCHOOLS.map(() => new Set<number>()), rivals = SCHOOLS.map(() => who.map(() => -1));
  for (const { id: at } of SCHOOLS) {
    if (at === run.me) continue;
    const free = places(run, at) + likelyGone(run, at);
    if (free <= 0) continue;
    const have: Record<Group, number> = { guard: 0, wing: 0, big: 0 };
    for (const p of returning(run, at)) have[personOf(p.s).group]++;
    // The best left on his list, as many as he can chase. Someone he only watched until now gets less of his time.
    const drive = RIVAL[run.level] * (0.86 + 0.28 * roll(run.seed, at, 'staff')), chase = lists[at].map((i, n) => ({ i, n })).filter(({ i }) => run.commits[i] < 0 && have[who[i].group] < 7).slice(0, Math.min(11, free * 2 + 2));
    chase.forEach(({ i, n }, rank) => {
      if (rank < free + 3 || run.stage !== 'season') targets[at].add(i);
      rivals[at][i] = drive * (10 + 31 * Math.min(1, (w + 1) / WEEKS)) * (n < 10 ? 1 - 0.034 * n : Math.max(0.42, 0.62 - 0.014 * (n - 10)));
    });
  }
  const made = { desks, base, rivals, targets, stars };
  recent = [{ parts, made }, ...recent.slice(0, 5)];
  return made;
}
const STAR_VALUE = [0, 14, 26, 44, 72, 100];
const watched = new Map<string, number[][]>();
/**
 * Each school's list for the year, made before the first game from what never changes during it: stars it can hope for,
 * its standing, home and style. Schools choose in turn and avoid a crowd, so every recruit worth having has suitors.
 */
function watchLists(run: CollegeRun, stars: number[]): number[][] {
  const key = `${run.seed}|${run.year}|${run.me}|${run.board[0]}|${run.prestige.join()}`, known = watched.get(key);
  if (known) return known;
  const who = run.board.map(personOf), order = SCHOOLS.map(s => s.id).filter(at => at !== run.me).sort((a, b) => run.prestige[b] - run.prestige[a]), crowd = who.map(() => 0);
  const hope = SCHOOLS.map(({ id: at }) => who.map((r, i) => {
    const miles = milesFrom(r.place, school(at)), like = (r.wants.includes('home') ? clamp(6 - miles / 160, -5, 6) : 0) + (likes(r).includes(school(at).style) ? 2 : -1);
    return STAR_VALUE[stars[i]] / (1 + Math.exp(-(run.prestige[at] / 10 - EXPECTS[stars[i]] + 9 + like + (roll(r.seed, at, 'taste') - 0.5) * 12) / 5));
  }));
  const lists: number[][] = SCHOOLS.map(() => []), left = SCHOOLS.map(() => new Set(who.map((_, i) => i)));
  for (let round = 0; round < 30; round++) for (const at of order) {
    let best = -1, top = -1;
    for (const i of left[at]) { const v = hope[at][i] / (1 + 0.34 * crowd[i]); if (v > top) { top = v; best = i; } }
    lists[at].push(best); left[at].delete(best);
    if (round < 9) crowd[best]++;
  }
  if (watched.size > 8) watched.clear();
  watched.set(key, lists);
  return lists;
}
/** Underclassmen of a school the pros will surely ask about (they aren't told in advance who leaves). */
const likelyGone = (run: CollegeRun, at: number) => (['season', 'tournament', 'leaving'].includes(run.stage) ? run.rosters[at].filter(p => p.y < 4 && p.p * 0.6 + p.o * 0.04 >= 73).length : 0);

// ---------------------------------------------------------------- interest

/** What your work is worth: the first visits count most. */
export const effect = (run: CollegeRun, pitch: Pitch | undefined) => 56 * (1 - Math.exp(-(pitch?.e ?? 0) / 80)) * (0.72 + 0.28 * run.trust / 100);
export function interest(run: CollegeRun, i: number, at: number): number {
  const c = context(run);
  return clamp(c.base[at][i] + (at === run.me ? effect(run, run.pitches[i]) : Math.max(0, c.rivals[at][i])), 1, 99);
}
/** Does this school have an offer out to him? */
export const offers = (run: CollegeRun, i: number, at: number) => (at === run.me ? !!run.pitches[i]?.offer : context(run).targets[at].has(i)) && (places(run, at) > 0);

export interface Suitor { at: number; interest: number; offer: boolean }
/** The schools he likes best. Yours is always in the list. */
export function suitors(run: CollegeRun, i: number, n = 4): Suitor[] {
  const all = SCHOOLS.filter(s => s.id === run.me || places(run, s.id) > 0).map(s => ({ at: s.id, interest: interest(run, i, s.id), offer: offers(run, i, s.id) })).sort((a, b) => b.interest - a.interest);
  const top = all.slice(0, n);
  return top.some(s => s.at === run.me) ? top : [...top.slice(0, n - 1), all.find(s => s.at === run.me)!];
}
export const wantsOf = (run: CollegeRun, i: number) => {
  const who = personOf(run.board[i]), c = context(run);
  return who.wants.map((want, n) => ({ want, known: n === 0 || (run.pitches[i]?.k ?? 0) >= n, grade: letter(gradeAt(c.desks[run.me], run.me, who, want, LEVEL_OF[c.stars[i]])) }));
};
/** Your lead over the best rival, in points of interest. */
export function lead(run: CollegeRun, i: number): number {
  const list = suitors(run, i, 16), mine = list.find(s => s.at === run.me)!.interest;
  return mine - Math.max(0, ...list.filter(s => s.at !== run.me).map(s => s.interest));
}
/** How likely he is to end up with you if nothing changes, 0 to 1. */
export const chance = (run: CollegeRun, i: number) => (run.commits[i] >= 0 ? (run.commits[i] === run.me ? 1 : 0) : 1 / (1 + Math.exp(-(lead(run, i) - 1) / 5)));
export const standing = (l: number): string => (l >= 9 ? 'You lead' : l >= 1 ? 'Just ahead' : l >= -8 ? 'Close' : l >= -20 ? 'Chasing' : 'Long shot');
/** The week he likes to decide in: 5 to 15, or signing day (16). */
export const decides = (run: CollegeRun, i: number) => { const slow = personOf(run.board[i]).slow + (boardStars(run)[i] === 5 ? 0.12 : 0); return slow > 0.64 ? 16 : 5 + Math.floor(slow / 0.64 * 10.99); };
export const decidesText = (run: CollegeRun, i: number) => { const w = decides(run, i); return w >= 16 ? 'Signing day' : w >= 12 ? 'Late in the season' : w >= 8 ? 'Mid-season' : 'Early'; };

export interface Scouted { now: [number, number]; top: [number, number]; sure: number }
/** What your scouts say: a range that closes on the truth as you look more. */
export function scouting(run: CollegeRun, i: number): Scouted {
  const seed = run.board[i], stars = boardStars(run)[i], real = truth(seed, stars), sure = Math.min(3, run.pitches[i]?.k ?? 0);
  const wide = [7, 4.5, 2.5, 1][sure], off = (1 - sure / 3) * wide * 0.8;
  const now = real.o / 10 + (roll(seed, 'eye') * 2 - 1) * off * 0.7, top = real.p + (roll(seed, 'eye2') * 2 - 1) * off;
  const around = (v: number, w: number): [number, number] => [Math.round(v - w), Math.round(v + w)];
  return { now: around(now, wide * 0.7), top: around(top, wide), sure };
}
/** How good a catch he looks: stars, and what your scouts saw. */
export const worth = (run: CollegeRun, i: number) => { const s = scouting(run, i), seen = (s.top[0] + s.top[1]) / 2 * 0.55 + (s.now[0] + s.now[1]) / 2 * 0.45, guess = STAR_VALUE[boardStars(run)[i]]; return s.sure ? guess * (0.6 - 0.1 * s.sure) + clamp((seen - 38) * 3, 0, 110) * (0.4 + 0.1 * s.sure) : guess; };
/** The order of the board: players worth having whom you can win come first. */
export const boardScore = (run: CollegeRun, i: number) => worth(run, i) * (0.12 + chance(run, i)) + (run.pitches[i]?.offer ? 30 : run.pitches[i] ? 12 : 0);

// ---------------------------------------------------------------- your moves

export type Move = 'scout' | 'call' | 'staff' | 'home' | 'campus' | 'offer' | 'promise' | 'drop';
export const MOVES: Record<Move, { name: string; cost: number; blurb: string }> = {
  scout: { name: 'Scout', cost: 1, blurb: 'See how good he is and what he cares about.' },
  call: { name: 'Call', cost: 1, blurb: 'Once a week.' },
  staff: { name: 'Send an assistant', cost: 1, blurb: 'Once a week.' },
  home: { name: 'Home visit', cost: 2, blurb: 'Once. Works best where your program fits him.' },
  campus: { name: 'Campus visit', cost: 3, blurb: 'Once. Much better if you win at home that week.' },
  offer: { name: 'Offer a scholarship', cost: 0, blurb: 'Nobody comes without one.' },
  promise: { name: 'Promise a starting job', cost: 0, blurb: 'Break it and recruits stop believing you.' },
  drop: { name: 'Take the offer back', cost: 0, blurb: 'Frees the offer. He won’t like it.' },
};
/** Why a move can't be made now, or null when it can. */
export function blocked(run: CollegeRun, move: Move, i: number): string | null {
  const p = run.pitches[i], w = weekOf(run) + 1;
  if (run.commits[i] >= 0) return run.commits[i] === run.me ? 'He is yours.' : `He chose ${school(run.commits[i]).short}.`;
  if (run.stage !== 'season' && run.stage !== 'signing' && run.stage !== 'tournament') return 'Recruiting is over for this year.';
  if (MOVES[move].cost > run.pts) return 'Not enough actions left this week.';
  switch (move) {
    case 'scout': return (p?.k ?? 0) >= 3 ? 'You know him inside out.' : null;
    case 'call': return p?.c === w ? 'You called him this week.' : null;
    case 'staff': return p?.a === w ? 'Your assistant was there this week.' : null;
    case 'home': return p?.home ? 'You have been to his home.' : null;
    case 'campus': return p?.campus ? 'He has seen the campus.' : run.stage !== 'season' ? 'The season is over.' : null;
    case 'offer': return p?.offer ? 'He has your offer.' : places(run, run.me) <= 0 ? 'No scholarships left.' : offersLeft(run) <= 0 ? 'All your offers are out.' : null;
    case 'promise': return p?.promise ? 'You promised him a job.' : !p?.offer ? 'Offer him a scholarship first.' : promises(run) >= 2 ? 'Two promises a year is all anyone believes.' : null;
    case 'drop': return p?.offer ? null : 'He has no offer.';
  }
}
export const promises = (run: CollegeRun) => Object.values(run.pitches).filter(p => p.promise).length;
/** What a move adds, before the curve in `effect`. */
function gain(run: CollegeRun, move: Move, i: number): number {
  const c = context(run), who = personOf(run.board[i]), fit = c.base[run.me][i];
  return move === 'scout' ? 2 : move === 'call' ? 6 : move === 'staff' ? 7 : move === 'home' ? 13 + clamp((fit - 30) / 4, 0, 8) : move === 'campus' ? 15 : move === 'offer' ? 15 : move === 'promise' ? (who.wants.includes('play') ? 18 : 9) : -16;
}
export function act(run: CollegeRun, move: Move, i: number): CollegeRun {
  if (blocked(run, move, i)) return run;
  const was = run.pitches[i] ?? { e: 0 }, w = weekOf(run) + 1, p: Pitch = { ...was, e: Math.max(0, Math.round(was.e + gain(run, move, i))) };
  if (move === 'scout') p.k = Math.min(3, (was.k ?? 0) + 1);
  if (move === 'call') { p.c = w; p.k = Math.max(1, was.k ?? 0); }
  if (move === 'staff') p.a = w;
  if (move === 'home') { p.home = 1; p.k = Math.max(2, was.k ?? 0); }
  if (move === 'campus') p.campus = (run.round + 1) as 1;
  if (move === 'offer') p.offer = 1;
  if (move === 'promise') p.promise = 1;
  if (move === 'drop') { delete p.offer; delete p.promise; }
  return { ...run, n: run.n + 1, pts: run.pts - MOVES[move].cost, pitches: { ...run.pitches, [i]: p } };
}

/** The staff spends what is left of the week: sensible work on players you can get, no promises and no big visits planned around games. */
export function assistantWeek(run: CollegeRun): CollegeRun {
  let r = run;
  const open = () => r.board.map((_, i) => i).filter(i => r.commits[i] < 0);
  const score = (i: number) => worth(r, i) * (0.02 + chance(r, i));
  for (let guard = 0; guard < 12 && offersLeft(r) > 0; guard++) {
    const next = open().filter(i => !r.pitches[i]?.offer).sort((a, b) => score(b) - score(a))[0];
    if (next == null) break;
    const after = act(r, 'offer', next);
    if (after === r) break;
    r = after;
  }
  // An offer to someone who is gone in all but name goes to somebody else.
  const lost = open().filter(i => r.pitches[i]?.offer && lead(r, i) < -30 && weekOf(r) > 6)[0];
  if (lost != null) r = act(r, 'drop', lost);
  for (let guard = 0; guard < 24 && r.pts > 0; guard++) {
    const mine = open().filter(i => r.pitches[i]?.offer).sort((a, b) => score(b) - score(a));
    const tries: [Move, number][] = [...mine.flatMap(i => [['home', i], ['staff', i], ['call', i]] as [Move, number][]), ...open().sort((a, b) => score(b) - score(a)).slice(0, 12).map(i => ['scout', i] as [Move, number])];
    const next = tries.find(([m, i]) => !blocked(r, m, i) && !(m === 'home' && weekOf(r) < 3));
    if (!next) break;
    r = act(r, next[0], next[1]);
  }
  return r;
}

// ---------------------------------------------------------------- who says yes

export const starWord = (n: number) => `${n}-star`;
/** What happens in the living rooms after a week of games: visits are remembered, and the ones ready to decide decide. */
export function afterWeek(run: CollegeRun, homeGames: { round: number; won: boolean; big: boolean }[]): CollegeRun {
  let r = run;
  const news = [...run.news], w = weekOf({ ...run, round: run.round - 1 }) + 1, from = run.round - 2;
  for (const [key, p] of Object.entries(run.pitches)) {
    if (!p.campus || p.campus <= from) continue;
    const seen = homeGames.filter(g => g.round + 1 >= p.campus!), i = Number(key), name = personOf(run.board[i]).name;
    if (!seen.length) continue;
    const add = seen.some(g => g.won && g.big) ? 20 : seen.some(g => g.won) ? 11 : -3;
    r = { ...r, pitches: { ...r.pitches, [i]: { ...r.pitches[i], e: Math.max(0, r.pitches[i].e + add) } } };
    if (r.commits[i] < 0) news.push(add >= 20 ? `${name} was in the building for the big win. He loved it.` : add > 0 ? `${name} saw you win at home.` : `${name} came to campus and saw you lose.`);
  }
  r = { ...r, news };
  for (let i = 0; i < r.board.length; i++) {
    if (r.commits[i] >= 0 || decides(r, i) > w) continue;
    const list = suitors(r, i, 16).filter(s => s.offer), [best, next] = list, who = personOf(r.board[i]), stars = boardStars(r)[i];
    if (!best || best.interest < 56 || best.interest - (next?.interest ?? 0) < 2.5) continue;
    r = { ...r, commits: r.commits.map((c, n) => (n === i ? best.at : c)) };
    if (best.at === r.me) r.news.unshift(`${who.name}, ${starWord(stars)} ${who.pos}, is coming to ${school(r.me).short}!`);
    else if (r.pitches[i]?.offer || stars === 5) r.news.push(`${who.name}, ${starWord(stars)} ${who.pos}, picks ${school(best.at).short}.`);
  }
  return r;
}

export interface Hat { i: number; hats: number[]; pick: number }
/** Signing day: everyone who waited chooses. The favorite usually wins, not always. Best players first, while places last. */
export function signingDay(run: CollegeRun): Hat[] {
  let r = run;
  const out: Hat[] = [];
  for (let i = 0; i < r.board.length; i++) {
    if (r.commits[i] >= 0) continue;
    let list = suitors(r, i, 16).filter(s => s.offer);
    // Late offers: a program with places to fill takes who is left.
    if (!list.length) list = SCHOOLS.filter(s => s.id !== r.me && places(r, s.id) > 0).map(s => ({ at: s.id, interest: interest(r, i, s.id), offer: true })).sort((a, b) => b.interest - a.interest);
    const top = list.slice(0, 3);
    if (!top.length) continue;
    const rng = dice(r.seed, r.year, 'hat', i), pick = top[rng.weightedPick(top.map(s => Math.exp((s.interest - top[0].interest) / 3.2)))].at;
    out.push({ i, hats: top.map(s => s.at).sort((a, b) => mix(i, a) - mix(i, b)), pick });
    r = { ...r, commits: r.commits.map((c, n) => (n === i ? pick : c)) };
  }
  return out;
}

/** How this year's classes rank, best first: each school's five best, by stars. */
const CLASS_POINTS = [0, 6, 14, 30, 58, 100];
export function classRanking(run: CollegeRun): { at: number; points: number; stars: number[] }[] {
  const stars = boardStars(run);
  return SCHOOLS.map(s => {
    const got = run.commits.flatMap((c, i) => (c === s.id ? [stars[i]] : [])).sort((a, b) => b - a);
    return { at: s.id, stars: got, points: got.slice(0, 5).reduce((n, x) => n + CLASS_POINTS[x], 0) };
  }).sort((a, b) => b.points - a.points || run.prestige[b.at] - run.prestige[a.at]);
}
export const classRank = (run: CollegeRun, at = run.me) => classRanking(run).findIndex(c => c.at === at) + 1;
/** The spots your roster will be short of next season. */
export function needs(run: CollegeRun): Group[] {
  const have = returning(run, run.me).map(p => personOf(p.s).group).concat(run.commits.flatMap((c, i) => (c === run.me ? [groupOf(personOf(run.board[i]).pos)] : [])));
  const short = { guard: 5, wing: 3, big: 4 } as const;
  return (Object.keys(short) as Group[]).map(g => ({ g, miss: short[g] - have.filter(x => x === g).length })).filter(x => x.miss > 0).sort((a, b) => b.miss - a.miss).map(x => x.g);
}
