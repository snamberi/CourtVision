/* The Simulation Lab's workbench: plays real team-seasons against each other with the game's own engine, exactly as
 * Dream Matchup in League Hunt does (src/hunt/matchup.ts), many times over. Used by scripts/lab/run.ts. */
import { readFileSync } from 'node:fs';
import { parseNbaHistory, type NbaHistory } from '../../src/history/nbaHistoryData';
import { huntTeams, type HuntTeam } from '../../src/hunt/teams';
import { dreamGame } from '../../src/hunt/matchup';
import type { HuntEra } from '../../src/hunt/eras';

export const history: NbaHistory = await parseNbaHistory(new Uint8Array(readFileSync('public/data/nba-history.v2.bin')));
export const teams = huntTeams(history);
export const team = (id: string): HuntTeam => {
  const t = teams.find(x => x.id === id);
  if (!t) throw new Error(`No team ${id}`);
  return t;
};
/** Seeds never repeat within a study and are the same on every run, so every table can be made again. */
export const seedOf = (label: string) => { let h = 2166136261; for (const c of label) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) % 1_000_000_000; };

export interface Tally { a: number; b: number; ptsA: number; ptsB: number }
/** One game each way, over and over: home court cancels out. */
export function games(a: string, b: string, era: HuntEra, pairs: number, salt = ''): Tally {
  const t: Tally = { a: 0, b: 0, ptsA: 0, ptsB: 0 };
  const base = seedOf(`${a}|${b}|${era.id}|${salt}`);
  for (let i = 0; i < pairs * 2; i++) {
    const flip = i % 2 === 1;
    const g = dreamGame(history, flip ? b : a, flip ? a : b, era, base + i)!.result;
    const pa = flip ? g.awayScore : g.homeScore, pb = flip ? g.homeScore : g.awayScore;
    t.ptsA += pa; t.ptsB += pb; if (pa > pb) t.a++; else t.b++;
  }
  return t;
}
export interface SeriesTally { a: number; b: number; lengths: number[]; gamesA: number; gamesB: number }
/** Best-of-seven series, 2-2-1-1-1, team A with home court. */
export function series(a: string, b: string, era: HuntEra, n: number, salt = ''): SeriesTally {
  const out: SeriesTally = { a: 0, b: 0, lengths: [0, 0, 0, 0], gamesA: 0, gamesB: 0 };
  const base = seedOf(`series|${a}|${b}|${era.id}|${salt}`);
  const HOME = [true, true, false, false, true, false, true];
  for (let s = 0; s < n; s++) {
    let wa = 0, wb = 0;
    for (let g = 0; wa < 4 && wb < 4; g++) {
      const aHome = HOME[g];
      const r = dreamGame(history, aHome ? a : b, aHome ? b : a, era, base + s * 10 + g)!.result;
      if ((r.homeScore > r.awayScore) === aHome) wa++; else wb++;
    }
    out.gamesA += wa; out.gamesB += wb; out.lengths[wa + wb - 4]++;
    if (wa === 4) out.a++; else out.b++;
  }
  return out;
}
