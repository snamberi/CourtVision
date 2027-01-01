import type { GameResult } from '../simulation/boxscore';
import { dice, mix, nameOf, personOf, roll } from './people';
import { school, SCHOOLS } from './schools';
import { addBox, MINUTES, play, startersOf, starOf } from './game';
import { firstRoster, week as grow } from './growth';
import { afterWeek, assistantWeek, newBoard, POINTS, WEEKS } from './recruiting';
import { newGoals } from './job';
import type { CollegePlayer, CollegeRun, Focus, Level, Meters, MyGame, Plan, Tournament } from './types';

/*
 * A season, one step at a time: conference rounds (two a week), then the tournament. Every step returns a new run.
 */
export const ROUNDS = 30, START_YEAR = 2026;
export const seasonLabel = (year: number) => `${year}-${String((year + 1) % 100).padStart(2, '0')}`;

export const DEFAULT_PLAN: Plan = { mins: 'balanced', off: 'balanced', def: 'man', focus: 'skills' };
export const FOCUS: Record<Focus, { name: string; blurb: string }> = {
  skills: { name: 'Skills', blurb: 'Everyone improves faster, now and next summer.' },
  defense: { name: 'Defense', blurb: 'Drills. Opponents shoot worse.' },
  fitness: { name: 'Conditioning', blurb: 'Fresh legs for the next games.' },
  chemistry: { name: 'Chemistry', blurb: 'Five starters who know each other.' },
};
const FRESH: Meters = { chem: 58, fit: 82, def: 52 };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function newRun(o: { seed: number; me: number; coach: string; level: Level; year?: number }): CollegeRun {
  const taken = new Set<string>(), year = o.year ?? START_YEAR;
  const rosters = SCHOOLS.map(s => firstRoster(o, s.id, s.prestige, taken)), prestige = SCHOOLS.map(s => s.prestige * 10);
  // Last season's table, as strong as the programs are.
  const last = SCHOOLS.map(s => Math.round(clamp(3 + s.prestige * 0.21 + (roll(o.seed, 'last', s.id) - 0.5) * 7, 3, 27)));
  const run: CollegeRun = {
    v: 1, id: `cc-${o.seed.toString(36)}-${o.me}`, seed: o.seed, n: 0, coach: o.coach, level: o.level, me: o.me, year, season: 0, stage: 'season', round: 0, pts: POINTS,
    rosters, prestige, last, made: SCHOOLS.map(s => Math.round(s.prestige / 9)), rec: SCHOOLS.map(() => [0, 0, 0]), games: [],
    plan: { ...DEFAULT_PLAN, off: school(o.me).style }, meters: { ...FRESH }, skill: 0, trust: 100, job: { sec: 60, yr: 1, no: 0, goals: [], won: 0 },
    board: newBoard({ seed: o.seed, year }, taken), commits: Array.from({ length: 60 }, () => -1), pitches: {}, history: [], pros: [], hall: [], news: [],
  };
  return { ...run, job: { ...run.job, goals: newGoals(run) } };
}

// ---------------------------------------------------------------- the schedule

const orders = new Map<number, [number, number][][]>();
/** Thirty rounds: everyone twice, once at home and once away, in an order of its own each year. [home, away] */
export function schedule(run: Pick<CollegeRun, 'seed' | 'year'>): [number, number][][] {
  const key = mix(run.seed, run.year, 'schedule');
  let rounds = orders.get(key);
  if (rounds) return rounds;
  const rng = dice(key), ids = SCHOOLS.map(s => s.id);
  for (let i = ids.length - 1; i > 0; i--) { const j = rng.nextInt(i + 1); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const half: [number, number][][] = [];
  let circle = ids;
  for (let r = 0; r < 15; r++) {
    const pairs: [number, number][] = [];
    for (let i = 0; i < 8; i++) { const a = circle[i], b = circle[15 - i]; pairs.push((i ? i % 2 : r % 2) ? [b, a] : [a, b]); }
    half.push(pairs);
    circle = [circle[0], circle[15], ...circle.slice(1, 15)];
  }
  rounds = [...half, ...half.map(ps => ps.map(([h, a]): [number, number] => [a, h]))];
  if (orders.size > 40) orders.clear();
  orders.set(key, rounds);
  return rounds;
}
export interface Next { round: number; at: number; home: boolean }
/** Your next games. */
export function nextGames(run: CollegeRun, n = 2): Next[] {
  if (run.stage !== 'season') return [];
  return schedule(run).slice(run.round, run.round + n).map((pairs, i) => { const [h, a] = pairs.find(p => p.includes(run.me))!; return { round: run.round + i, at: h === run.me ? a : h, home: h === run.me }; });
}
export interface Row { at: number; w: number; l: number; diff: number; place: number }
export function table(run: CollegeRun): Row[] {
  return run.rec.map(([w, l, diff], at) => ({ at, w, l, diff })).sort((a, b) => b.w - a.w || a.l - b.l || b.diff - a.diff || run.prestige[b.at] - run.prestige[a.at]).map((r, i) => ({ ...r, place: i + 1 }));
}
export const placeOf = (run: CollegeRun, at = run.me) => table(run).find(r => r.at === at)!.place;

// ---------------------------------------------------------------- playing

export interface Played { run: CollegeRun; /** Your game, with its box score (kept on screen, never saved). */ game?: GameResult & { star?: string } }
const drift = (m: Meters, run: CollegeRun, won: number, games: number): Meters => ({
  chem: clamp(Math.round(m.chem + (run.plan.focus === 'chemistry' ? 9 : 0) - (m.chem - 52) * 0.06 + won * 1.4 - (games - won) * 1.1), 5, 100),
  fit: clamp(Math.round(m.fit + (run.plan.focus === 'fitness' ? 13 : 0) - MINUTES[run.plan.mins].tired + (m.fit < 60 ? 1 : 0)), 5, 100),
  def: clamp(Math.round(m.def + (run.plan.focus === 'defense' ? 10 : 0) - (m.def - 46) * 0.07), 5, 100),
});

function record(run: CollegeRun, home: number, away: number, r: GameResult, league: boolean): void {
  // (Called on copies made by the step below.)
  const won = r.homeScore > r.awayScore, diff = r.homeScore - r.awayScore;
  if (league) {
    const [hw, hl, hd] = run.rec[home], [aw, al, ad] = run.rec[away];
    run.rec[home] = [hw + (won ? 1 : 0), hl + (won ? 0 : 1), hd + diff]; run.rec[away] = [aw + (won ? 0 : 1), al + (won ? 1 : 0), ad - diff];
  }
  const h = startersOf(run, home), a = startersOf(run, away);
  run.rosters[home] = addBox(run.rosters[home], r.homeBox, h); run.rosters[away] = addBox(run.rosters[away], r.awayBox, a);
  if (home === run.me || away === run.me) {
    const mine = home === run.me;
    run.games.push([mine ? away : home, mine ? r.homeScore : r.awayScore, mine ? r.awayScore : r.homeScore, league ? (mine ? 1 : 0) : 2] as MyGame);
  }
}
const copy = (run: CollegeRun): CollegeRun => ({ ...run, n: run.n + 1, rosters: [...run.rosters], rec: [...run.rec], games: [...run.games], news: [] });

/** One conference round. After the second of a week: practice, a little growth, and recruits make up their minds. */
export function playRound(run: CollegeRun): Played {
  if (run.stage !== 'season' || run.round >= ROUNDS) return { run };
  const next = copy(run), round = run.round;
  let mine: Played['game'];
  for (const [h, a] of schedule(run)[round]) {
    const r = play(run, h, a, mix(run.seed, run.year, round, h));
    record(next, h, a, r, true);
    if (h === run.me || a === run.me) { const box = h === run.me ? r.homeBox : r.awayBox; mine = { ...r, star: starOf(box)?.playerId }; }
  }
  next.round++;
  if (next.round % 2 === 0) return { run: closeWeek(next), game: mine };
  return { run: next, game: mine };
}

function closeWeek(run: CollegeRun): CollegeRun {
  const games = run.games.slice(-2), won = games.filter(g => g[1] > g[2]).length, top = new Set(table(run).slice(0, 4).map(r => r.at));
  const home = games.flatMap((g, i) => (g[3] === 1 ? [{ round: run.round - 2 + i, won: g[1] > g[2], big: top.has(g[0]) || run.prestige[g[0]] >= 840 }] : []));
  let r: CollegeRun = {
    ...run, meters: drift(run.meters, run, won, games.length), skill: run.skill + (run.plan.focus === 'skills' ? 1 : 0),
    rosters: run.rosters.map((roster, at) => roster.map((p): CollegePlayer => ({ ...p, o: grow(p, at === run.me ? (run.plan.focus === 'skills' ? 1.75 : 0.7) : 1) }))),
  };
  r = { ...afterWeek(r, home), pts: POINTS };
  return r.round >= ROUNDS ? startCup(r) : r;
}
/** Several rounds at once. Weeks you skip are left to your staff. */
export function playWeeks(run: CollegeRun, until: 'week' | 'end'): Played {
  let r = run, game: Played['game'];
  const news: string[] = [];
  const stop = until === 'end' ? ROUNDS : Math.min(ROUNDS, (Math.floor(run.round / 2) + 1) * 2);
  while (r.stage === 'season' && r.round < stop) {
    if (until === 'end' && r.pts > 0) r = assistantWeek(r);
    const step = playRound(r);
    r = step.run; game = step.game ?? game; news.push(...r.news);
  }
  return { run: { ...r, news: news.slice(-12) }, game };
}

// ---------------------------------------------------------------- the tournament

export const CUP_ROUND = ['Round of 16', 'Quarterfinal', 'Semifinal', 'Final'] as const;
const BRACKET = [0, 15, 7, 8, 3, 12, 4, 11, 1, 14, 6, 9, 2, 13, 5, 10];
function startCup(run: CollegeRun): CollegeRun {
  const seeds = table(run).map(r => r.at);
  return { ...run, stage: 'tournament', pts: POINTS, cup: { seeds, alive: BRACKET.map(i => seeds[i]), rounds: [] } };
}
export const cupRound = (cup: Tournament) => cup.rounds.length;
export const stillIn = (run: CollegeRun, at = run.me) => !!run.cup?.alive.includes(at);
export function cupOpponent(run: CollegeRun): number | null {
  const alive = run.cup?.alive ?? [], i = alive.indexOf(run.me);
  return i < 0 || alive.length < 2 ? null : alive[i % 2 ? i - 1 : i + 1];
}
/** Rounds a school won: 4 for the champion, 0 for a first-round exit. */
export const roundsWon = (cup: Tournament | undefined, at: number) => (cup ? cup.rounds.filter(r => r.some(([a, pa, b, pb]) => (a === at && pa > pb) || (b === at && pb > pa))).length : 0);

/** One round of the tournament, your game included. */
export function playCupRound(run: CollegeRun): Played {
  if (run.stage !== 'tournament' || !run.cup || run.cup.champion != null) return { run };
  const next = copy(run), cup = run.cup, round: [number, number, number, number][] = [], through: number[] = [];
  let mine: Played['game'];
  for (let i = 0; i < cup.alive.length; i += 2) {
    const [a, b] = [cup.alive[i], cup.alive[i + 1]].sort((x, y) => cup.seeds.indexOf(x) - cup.seeds.indexOf(y));
    const r = play(run, a, b, mix(run.seed, run.year, 'cup', cup.rounds.length, a), true);
    record(next, a, b, r, false);
    round.push([a, r.homeScore, b, r.awayScore]);
    through.push(r.homeScore > r.awayScore ? a : b);
    if (a === run.me || b === run.me) { const box = a === run.me ? r.homeBox : r.awayBox; mine = { ...r, star: starOf(box)?.playerId }; }
  }
  const done = through.length === 1;
  return { run: { ...next, cup: { ...cup, alive: through, rounds: [...cup.rounds, round], ...(done ? { champion: through[0] } : {}) } }, game: mine };
}
export function finishCup(run: CollegeRun): CollegeRun {
  let r = run;
  while (r.stage === 'tournament' && r.cup?.champion == null) r = playCupRound(r).run;
  return r;
}

// ---------------------------------------------------------------- the season's honors

/** Best players of the conference: value per season from their lines and their teams' records. */
export function honors(run: CollegeRun): { mvp: number; all: number[]; fresh: number } {
  const list = run.rosters.flatMap((roster, at) => roster.flatMap(p => {
    if (!p.l || p.l[0] < 15) return [];
    const [gp, , , pts, reb, ast, stl, blk, fgm, fga] = p.l;
    return [{ p, v: (pts + reb * 0.75 + ast * 1.15 + (stl + blk) * 1.5 - (fga - fgm) * 0.5) / gp + run.rec[at][0] * 0.22 }];
  })).sort((a, b) => b.v - a.v);
  return { mvp: list[0]?.p.s ?? 0, all: list.slice(0, 5).map(x => x.p.s), fresh: list.find(x => x.p.y === 1)?.p.s ?? 0 };
}
export const isWeekStart = (run: CollegeRun) => run.round % 2 === 0;
export const weekNumber = (run: CollegeRun) => Math.min(WEEKS, Math.floor(run.round / 2) + 1);
export { nameOf, personOf };
