/* Runs every study of the Simulation Lab (public/lab/*.html). Work is split over processes:
 *   npm run lab            four at once, then writes src/content/labResults.json
 * The seeds are fixed, so the same engine gives the same numbers. After an engine change the numbers move: run it again,
 * read the articles in src/content/labPages.json against the new tables, and update both together. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { eraOf, ERAS, type HuntEra } from '../../src/hunt/eras';
import { dreamGame } from '../../src/hunt/matchup';
import { games, history, seedOf, series, team, teams } from './common';

const era = (id: string) => ERAS.find(e => e.id === id) as HuntEra;
const pct = (n: number, d: number) => Math.round(n / d * 1000) / 10;
/** Every full-season team that won at least 65 games. */
const GREAT = teams.filter(t => t.w >= 65).map(t => t.id);
/** Every team that lost at least 80% of a full season of 80 games or more. */
const AWFUL = teams.filter(t => t.w + t.l >= 80 && t.w <= 13).map(t => t.id);

type Job = { key: string; cost: number; run: () => unknown };
const jobs: Job[] = [];
const add = (key: string, cost: number, run: () => unknown) => jobs.push({ key, cost, run });

for (const [a, b] of [['CHI@1996', 'GSW@2017'], ['CHI@1996', 'GSW@2016']])
  for (const e of ['70s', '80s', '90s', '00s', '10s', '20s']) add(`match/${a}/${b}/${e}`, 2300, () => {
    const s = series(a, b, era(e), 400), g = games(a, b, era(e), 100, 'margin');
    return { a: s.a, b: s.b, lengths: s.lengths, gamesA: s.gamesA, gamesB: s.gamesB, avgA: Math.round(g.ptsA / 20) / 10, avgB: Math.round(g.ptsB / 20) / 10 };
  });
for (let i = 0; i < GREAT.length; i++) for (let j = i + 1; j < GREAT.length; j++)
  add(`great/${GREAT[i]}/${GREAT[j]}`, 7 * 24, () => Object.fromEntries(ERAS.map(e => { const g = games(GREAT[i], GREAT[j], e, 12); return [e.id, [g.a, g.b]]; })));
for (const f of history.champions.filter(x => x.season >= 1980)) {
  const c = team(`${f.champion}@${f.season}`), r = team(`${f.runnerUp}@${f.season}`);
  add(`finals/${f.season}`, 1700, () => {
    const home = c.w >= r.w ? c : r, away = home === c ? r : c, s = series(home.id, away.id, eraOf(f.season), 300);
    return { champion: c.id, runnerUp: r.id, result: f.result, cw: `${c.w}-${c.l}`, rw: `${r.w}-${r.l}`, championPct: pct(home === c ? s.a : s.b, 300), seven: pct(s.lengths[3], 300) };
  });
}
const league = (id: string) => { const t = team(id); return teams.filter(x => x.end === t.end && x.id !== id); };
for (const id of AWFUL) add(`awful/season/${id}`, 29 * 20, () => {
  let w = 0, n = 0; for (const o of league(id)) { const g = games(id, o.id, eraOf(o.end), 10); w += g.a; n += 20; }
  return { real: `${team(id).w}-${team(id).l}`, winPct: pct(w, n), games: n };
});
for (let i = 0; i < AWFUL.length; i++) for (let j = i + 1; j < AWFUL.length; j++)
  add(`awful/pair/${AWFUL[i]}/${AWFUL[j]}`, 100, () => { const g = games(AWFUL[i], AWFUL[j], era('10s'), 50); return [g.a, g.b]; });
for (const id of GREAT) add(`season/${id}`, 30 * 82, () => {
  const others = league(id), wins: number[] = [], streaks: number[] = [];
  for (let s = 0; s < 30; s++) {
    let w = 0, run = 0, best = 0;
    for (let g = 0; g < 82; g++) {
      const o = others[(g + s) % others.length], home = g % 2 === 0, x = dreamGame(history, home ? id : o.id, home ? o.id : id, eraOf(o.end), seedOf(`82|${id}|${s}`) + g)!.result;
      if ((x.homeScore > x.awayScore) === home) { w++; run++; best = Math.max(best, run); } else run = 0;
    }
    wins.push(w); streaks.push(best);
  }
  return { real: `${team(id).w}-${team(id).l}`, avg: Math.round(wins.reduce((a, b) => a + b) / 3) / 10, best: Math.max(...wins), worst: Math.min(...wins), streak: Math.max(...streaks) };
});
add('check/2016', 30 * 29 * 4, () => {
  const e = era('10s'), yr = teams.filter(t => t.end === 2016), rows = yr.map(t => { let w = 0; for (const o of yr) if (o !== t) w += games(t.id, o.id, e, 2, 'check').a; return [t.w, w / 116 * 82]; });
  const m = (k: number) => rows.reduce((s, r) => s + r[k], 0) / rows.length, mx = m(0), my = m(1), sum = (f: (r: number[]) => number) => rows.reduce((s, r) => s + f(r), 0);
  return { correlation: Math.round(sum(r => (r[0] - mx) * (r[1] - my)) / Math.sqrt(sum(r => (r[0] - mx) ** 2) * sum(r => (r[1] - my) ** 2)) * 100) / 100 };
});

for (const e of ['90s', '10s']) add(`box/CHI@1996/GSW@2017/${e}`, 300, () => {
  const sum = new Map<string, number[]>();
  for (let i = 0; i < 300; i++) {
    const [h, a] = i % 2 ? ['CHI@1996', 'GSW@2017'] : ['GSW@2017', 'CHI@1996'], g = dreamGame(history, h, a, era(e), seedOf(`box|${e}`) + i)!, r = g.result;
    for (const [teamId, box] of [[h, r.homeBox], [a, r.awayBox]] as const) for (const l of Object.values(box.players)) {
      const k = `${teamId}|${l.playerId.replace(/ '\d\d$/, '')}`, x = sum.get(k) ?? [0, 0, 0];
      sum.set(k, [x[0] + l.points, x[1] + l.oreb + l.dreb, x[2] + l.ast]);
    }
  }
  return [...sum].map(([k, v]) => [...k.split('|'), ...v.map(n => Math.round(n / 30) / 10)]).sort((x, y) => (y[2] as number) - (x[2] as number)).slice(0, 10);
});

const [part, of] = (process.argv[2] ?? '1/1').split('/').map(Number);
const dir = 'node_modules/.cache/lab';
mkdirSync(dir, { recursive: true });
if (process.argv[2] === 'join') {
  const all = Object.assign({}, ...[1, 2, 3, 4].map(n => JSON.parse(readFileSync(`${dir}/part-${n}.json`, 'utf8'))));
  const names = Object.fromEntries(teams.filter(t => JSON.stringify(Object.keys(all)).includes(t.id) || JSON.stringify(all).includes(`"${t.id}"`)).map(t => [t.id, { name: t.name, record: `${t.w}-${t.l}`, champion: t.champion }]));
  writeFileSync('src/content/labResults.json', JSON.stringify({ great: GREAT, awful: AWFUL, names, results: Object.fromEntries(Object.keys(all).sort().map(k => [k, all[k]])) }) + '\n');
  console.log('joined', Object.keys(all).length);
} else if (process.argv[2] === 'only') {
  // `node .../run.mjs only finals/1984`: play one study again and put it into the results.
  const file = 'src/content/labResults.json', saved = JSON.parse(readFileSync(file, 'utf8'));
  for (const j of jobs) if (j.key.startsWith(process.argv[3])) { saved.results[j.key] = j.run(); console.log(j.key, JSON.stringify(saved.results[j.key])); }
  writeFileSync(file, JSON.stringify(saved) + '\n');
} else {
  // The heaviest jobs are dealt out first, each to the lightest part, so all parts end together.
  const load = Array<number>(of).fill(0), mine: Job[] = [];
  for (const j of [...jobs].sort((a, b) => b.cost - a.cost)) { const p = load.indexOf(Math.min(...load)); load[p] += j.cost; if (p === part - 1) mine.push(j); }
  const out: Record<string, unknown> = {};
  for (const j of mine) out[j.key] = j.run();
  writeFileSync(`${dir}/part-${part}.json`, JSON.stringify(out));
  console.log(part, mine.length, 'jobs', load[part - 1], 'games', Math.round(performance.now() / 1000), 's');
}
