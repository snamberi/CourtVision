/*
 * How close the simulation comes to the NBA. Plays real leagues (built from the recorded season) and a generated league,
 * then compares team averages, player lines, leaders, standings and scores with what really happened.
 *   npm run bench:accuracy [-- repeats years(comma) engine(both|detailed|fast) balance]
 */
import { readFileSync } from 'node:fs';
import { NBA_HISTORY_URL, parseNbaHistory, type HistSeasonRow } from '../../src/history/nbaHistoryData';
import { buildHistoricalLeague } from '../../src/history/historicalLeague';
import { teamGameInput, type League } from '../../src/simulation/league';
import { generateFullLeague } from '../../src/simulation/leagueGenerator';
import { simulateGame } from '../../src/simulation/engine/game';
import { simulateBackgroundGame } from '../../src/simulation/engine/backgroundGame';
import type { GameSettings, PlayerSeason } from '../../src/simulation/types';

const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const repeats = Number(args[0] ?? 1);
const years = (args[1] ?? '1985,1995,2003,2012,2018,2023').split(',').filter(Boolean).map(Number);
const engines = (args[2] ?? 'both') === 'both' ? ['detailed', 'fast'] as const : [args[2] as 'detailed' | 'fast'];
const balance = args[3] as GameSettings['ratingBalance'];
const json = process.argv.includes('--json');
const history = parseNbaHistory(readFileSync(`public/${NBA_HISTORY_URL}`));

const KEYS = ['pts', 'fga', 'fg', 'x3pa', 'x3p', 'fta', 'ft', 'orb', 'trb', 'ast', 'stl', 'blk', 'tov', 'pf'] as const;
type Line = Record<typeof KEYS[number], number> & { g: number; mp: number };
const empty = (): Line => ({ g: 0, mp: 0, ...Object.fromEntries(KEYS.map(k => [k, 0])) } as Line);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const sd = (xs: number[]) => { const m = mean(xs); return Math.sqrt(mean(xs.map(x => (x - m) ** 2))); };
const f = (n: number, d = 1) => n.toFixed(d);

function realRow(player: PlayerSeason, end: number): HistSeasonRow | undefined {
  const idx = player.real && history.byId.get(player.real.id)?.idx;
  const rows = idx == null ? [] : (history.seasonsByPlayer.get(idx) ?? []).filter(r => r.season === end && r.league === 'NBA');
  return rows.find(r => r.isAggregate) ?? rows.sort((a, b) => (b.stats.mp ?? 0) - (a.stats.mp ?? 0))[0];
}

function play(league: League, engine: 'detailed' | 'fast') {
  const lines = new Map<string, Line>(), team = empty(), wins = new Map<string, number>(), margins: number[] = [], points: number[] = [];
  const signed = new Map<string, number[]>();
  let homeWins = 0, games = 0, close = 0, best = 0, blow = 0;
  const highs: Record<string, number> = { p40: 0, p50: 0, tripleDouble: 0 };
  for (let run = 0; run < repeats; run++) for (const [i, game] of league.schedule.entries()) {
    const options = { home: teamGameInput(league, game.homeTeamId), away: teamGameInput(league, game.awayTeamId), capture: 'box' as const, rules: league.rulesSettings,
      settings: { ...league.settings, seed: 7001 + run * 100003 + i * 997, injuriesEnabled: false, ...(balance ? { ratingBalance: balance } : {}) } };
    const r = engine === 'fast' ? simulateBackgroundGame(options, true).result : simulateGame(options);
    games++;
    const m = r.homeScore - r.awayScore;
    if (m > 0) homeWins++;
    if (Math.abs(m) <= 5) close++; if (Math.abs(m) >= 20) blow++;
    margins.push(m); points.push(r.homeScore, r.awayScore);
    (signed.get(r.homeTeamId) ?? signed.set(r.homeTeamId, []).get(r.homeTeamId)!).push(m); (signed.get(r.awayTeamId) ?? signed.set(r.awayTeamId, []).get(r.awayTeamId)!).push(-m);
    const w = m > 0 ? r.homeTeamId : r.awayTeamId; wins.set(w, (wins.get(w) ?? 0) + 1);
    for (const box of [r.homeBox, r.awayBox]) { team.g++; for (const p of Object.values(box.players)) {
      if (p.minutes <= 0) continue;
      const l = lines.get(p.playerId) ?? lines.set(p.playerId, empty()).get(p.playerId)!;
      const add = { pts: p.points, fga: p.fga, fg: p.fgm, x3pa: p.tpa, x3p: p.tpm, fta: p.fta, ft: p.ftm, orb: p.oreb, trb: p.oreb + p.dreb, ast: p.ast, stl: p.stl, blk: p.blk, tov: p.tov, pf: p.pf };
      l.g++; l.mp += p.minutes;
      for (const k of KEYS) { l[k] += add[k]; team[k] += add[k]; }
      best = Math.max(best, p.points);
      if (p.points >= 40) highs.p40++; if (p.points >= 50) highs.p50++;
      if ([p.points, p.oreb + p.dreb, p.ast, p.stl, p.blk].filter(v => v >= 10).length >= 3) highs.tripleDouble++;
    } }
  }
  return { lines, team, wins, margins, points, signed, homeWins: homeWins / games, games, close: close / games, blow: blow / games, best, highs };
}

const perGame = (l: Line, k: typeof KEYS[number]) => l[k] / Math.max(1, l.g);
function teamText(t: Line) {
  const p = (k: typeof KEYS[number]) => t[k] / t.g;
  const poss = p('fga') + .44 * p('fta') - p('orb') + p('tov');
  return `PTS ${f(p('pts'))} poss ${f(poss)} ORtg ${f(100 * p('pts') / poss)} FG% ${f(100 * t.fg / t.fga)} FGA ${f(p('fga'))} 2P% ${f(100 * (t.fg - t.x3p) / (t.fga - t.x3pa))} 3PA ${f(p('x3pa'))} 3P% ${f(100 * t.x3p / Math.max(1, t.x3pa))} FTA ${f(p('fta'))} FT% ${f(100 * t.ft / t.fta)} ORB ${f(p('orb'))} TRB ${f(p('trb'))} AST ${f(p('ast'))} STL ${f(p('stl'))} BLK ${f(p('blk'))} TOV ${f(p('tov'))} PF ${f(p('pf'))}`;
}
function leaders(rows: { l: Line; name: string }[], minG: number) {
  const ok = rows.filter(r => r.l.g >= minG);
  return (['pts', 'trb', 'ast', 'stl', 'blk', 'x3p'] as const).map(k => { const s = [...ok].sort((a, b) => perGame(b.l, k) - perGame(a.l, k));
    return `${k} ${s.slice(0, 3).map(r => `${r.name} ${f(perGame(r.l, k))}`).join(', ')} [10th ${f(perGame(s[9].l, k))}]`; }).join(' | ');
}

for (const year of years) {
  const end = year + 1;
  const { league } = buildHistoricalLeague(history, year, { realDevelopment: false, difficulty: 'normal' });
  const rows = history.seasons.filter(r => r.season === end && r.league === 'NBA' && !r.isAggregate);
  const teams = history.teams.filter(t => t.season === end && t.league === 'NBA');
  const real = empty();
  for (const r of rows) for (const k of KEYS) real[k] += (r.stats as Record<string, number | null>)[k] ?? 0;
  real.g = teams.reduce((n, t) => n + (t.w ?? 0) + (t.l ?? 0), 0);
  const roster = league.teams.flatMap(t => t.seasons);
  const byPlayer = new Map(roster.map(p => [p.playerId, realRow(p, end)]));
  const toLine = (r: HistSeasonRow): Line => ({ ...empty(), g: r.stats.g ?? 0, mp: r.stats.mp ?? 0, ...Object.fromEntries(KEYS.map(k => [k, (r.stats as Record<string, number | null>)[k] ?? 0])) } as Line);
  console.log(`\n===== ${year}-${String(end).slice(2)} (${teams.length} teams, ${real.g / teams.length} games)`);
  console.log(`REAL      ${teamText(real)}`);
  console.log(`          leaders ${leaders([...byPlayer].filter(([, r]) => r).map(([name, r]) => ({ name, l: toLine(r!) })), .7 * real.g / teams.length)}`);
  const rw = teams.map(t => (t.w ?? 0) / Math.max(1, (t.w ?? 0) + (t.l ?? 0)));
  console.log(`          win% sd ${f(sd(rw), 3)} best ${f(82 * Math.max(...rw), 0)} worst ${f(82 * Math.min(...rw), 0)} SRS sd ${f(sd(teams.map(t => t.srs ?? 0)))}`);
  for (const engine of engines) {
    const s = play(league, engine);
    const cmp = roster.flatMap(p => { const r = byPlayer.get(p.playerId), l = s.lines.get(p.playerId); return r && l && (r.stats.mp ?? 0) >= 500 ? [{ name: p.playerId, r: toLine(r), l }] : []; });
    const err = (k: typeof KEYS[number]) => f(mean(cmp.map(c => Math.abs(perGame(c.l, k) - perGame(c.r, k)))), 2);
    const starErr = (k: typeof KEYS[number]) => { const top = [...cmp].sort((a, b) => perGame(b.r, k) - perGame(a.r, k)).slice(0, 15); return f(mean(top.map(c => perGame(c.l, k) - perGame(c.r, k))), 2); };
    const wins = teams.map(t => ({ t: t.abbr, real: 82 * (t.w ?? 0) / Math.max(1, (t.w ?? 0) + (t.l ?? 0)), sim: 82 * (s.wins.get(t.abbr) ?? 0) / Math.max(1, s.signed.get(t.abbr)?.length ?? 0) })).filter(x => s.signed.has(x.t));
    console.log(`${engine.padEnd(9)} ${teamText(s.team)}`);
    console.log(`          leaders ${leaders([...s.lines].map(([name, l]) => ({ name, l })), .7 * s.team.g / league.teams.length)}`);
    console.log(`          win% sd ${f(sd(wins.map(w => w.sim / 82)), 3)} best ${f(Math.max(...wins.map(w => w.sim)), 0)} worst ${f(Math.min(...wins.map(w => w.sim)), 0)} · win error ${f(mean(wins.map(w => Math.abs(w.sim - w.real))))} · team margin sd ${f(sd([...s.signed.values()].map(mean)))} · avg margin ${f(mean(s.margins.map(Math.abs)))} · home ${f(100 * s.homeWins)}% · within 5 ${f(100 * s.close)}% · 20+ ${f(100 * s.blow)}% · best game ${s.best} · 40-pt ${f(s.highs.p40 / repeats, 0)} 50-pt ${f(s.highs.p50 / repeats, 0)} triple-doubles ${f(s.highs.tripleDouble / repeats, 0)}`);
    console.log(`          avg error (${cmp.length} players): MIN ${f(mean(cmp.map(c => Math.abs(c.l.mp / c.l.g - c.r.mp / c.r.g))))} PTS ${err('pts')} REB ${err('trb')} AST ${err('ast')} 3PA ${err('x3pa')} FTA ${err('fta')} STL ${err('stl')} BLK ${err('blk')} TOV ${err('tov')} · top-15 bias PTS ${starErr('pts')} (their minutes ${f(mean([...cmp].sort((a, b) => perGame(b.r, 'pts') - perGame(a.r, 'pts')).slice(0, 15).map(c => c.l.mp / c.l.g - c.r.mp / c.r.g)))}, shots ${f(mean([...cmp].sort((a, b) => perGame(b.r, 'pts') - perGame(a.r, 'pts')).slice(0, 15).map(c => perGame(c.l, 'fga') - perGame(c.r, 'fga'))))}) REB ${starErr('trb')} AST ${starErr('ast')} STL ${starErr('stl')} BLK ${starErr('blk')} TOV ${starErr('tov')}`);
    if (json) console.log(JSON.stringify(wins));
  }
}
if (!process.argv.includes('--no-generated')) for (const seed of [384, 77]) {
  const { league } = generateFullLeague(seed, 30, 14, 82, '2026', { balanced: true });
  for (const engine of engines) {
    const s = play(league, engine);
    const w = [...s.signed.keys()].map(id => (s.wins.get(id) ?? 0) / s.signed.get(id)!.length);
    if (engine === engines[0]) console.log(`\n===== generated league ${seed}`);
    console.log(`${engine.padEnd(9)} ${teamText(s.team)}`);
    console.log(`          leaders ${leaders([...s.lines].map(([name, l]) => ({ name: name.split(' ').at(-1)!, l })), 58 * repeats)}`);
    console.log(`          win% sd ${f(sd(w), 3)} best ${f(82 * Math.max(...w), 0)} worst ${f(82 * Math.min(...w), 0)} · avg margin ${f(mean(s.margins.map(Math.abs)))} · home ${f(100 * s.homeWins)}% · within 5 ${f(100 * s.close)}% · 20+ ${f(100 * s.blow)}% · best game ${s.best} · 40-pt ${f(s.highs.p40 / repeats, 0)} 50-pt ${f(s.highs.p50 / repeats, 0)} triple-doubles ${f(s.highs.tripleDouble / repeats, 0)}`);
  }
}
