/*
 * Several seasons in a row, as Career and Franchise play them: league averages, leaders, standings, ratings and awards for each year.
 *   npm run bench:seasons [-- startYear|generated seasons engine(fast|detailed) seed]
 */
import { readFileSync } from 'node:fs';
import { DEFAULT_AWARD_SETTINGS, computeSeasonAwards, finalsMVPLine } from '../../src/simulation/awards';
import { autoPlayFromDraft, autoPlayToDraftAsync } from '../../src/simulation/autoPlay';
import { NBA_HISTORY_URL, parseNbaHistory } from '../../src/history/nbaHistoryData';
import { buildHistoricalLeague } from '../../src/history/historicalLeague';
import { generateFullLeague } from '../../src/simulation/leagueGenerator';
import { computeStandings, simulateRoundPhased, type League } from '../../src/simulation/league';
import { perGameAverages } from '../../src/simulation/careerStats';
import { calculateOverall, displayRating } from '../../src/simulation/engine/overall';
import { simulateCareerRound } from '../../src/workers/careerRound';
import { runEngineJob } from '../../src/workers/engineJob';

const start = process.argv[2] ?? '2018', seasons = Number(process.argv[3] ?? 4), engine = process.argv[4] ?? 'fast', seed0 = Number(process.argv[5] ?? 11);
const realDevelopment = process.argv.includes('--real');
const brief = process.argv.includes('--brief');
const made = start === 'generated' ? generateFullLeague(seed0, 30, 14, 82, '2026', { balanced: true })
  : buildHistoricalLeague(parseNbaHistory(readFileSync(`public/${NBA_HISTORY_URL}`)), Number(start), { realDevelopment, difficulty: 'normal', seed: seed0 });
let league: League = made.league, extras = made.extras;
const f = (n: number, d = 1) => n.toFixed(d);

function report(l: League) {
  const table = computeStandings(l), wp = table.map(r => r.winPct), m = wp.reduce((a, b) => a + b, 0) / wp.length;
  const players = l.teams.flatMap(t => t.seasons.map(p => ({ p, team: t, a: perGameAverages(p.seasonStats) }))).filter(x => (x.p.seasonStats?.gamesPlayed ?? 0) >= 50);
  const games = l.schedule.filter(g => g.result);
  const team = { pts: 0, orb: 0, trb: 0, ast: 0, tpa: 0, tov: 0, blk: 0, stl: 0 };
  for (const g of games) for (const b of [g.result!.homeBox, g.result!.awayBox]) for (const x of Object.values(b.players)) { team.pts += x.points; team.orb += x.oreb; team.trb += x.oreb + x.dreb; team.ast += x.ast; team.tpa += x.tpa; team.tov += x.tov; team.blk += x.blk; team.stl += x.stl; }
  const n = Math.max(1, games.length * 2);
  const lead = (k: 'ppg' | 'rpg' | 'apg' | 'spg' | 'bpg') => { const s = [...players].sort((a, b) => b.a[k] - a.a[k]); return `${k} ${s.slice(0, 3).map(x => `${x.p.playerId.split(' ').at(-1)} ${f(x.a[k])}`).join(', ')} [10th ${f(s[9].a[k])}]`; };
  const mov = games.reduce((s, g) => s + Math.abs(g.result!.homeScore - g.result!.awayScore), 0) / Math.max(1, games.length);
  const ovr = l.teams.flatMap(t => t.seasons.map(p => ({ n: p.playerId, o: displayRating(calculateOverall(p)) }))).sort((a, b) => b.o - a.o);
  console.log(`\n[${l.season}] per team: ${Object.entries(team).map(([k, v]) => `${k} ${f(v / n)}`).join(' ')} · win% sd ${f(Math.sqrt(wp.reduce((s, x) => s + (x - m) ** 2, 0) / wp.length), 3)} best ${table[0].wins}-${table[0].losses} worst ${table.at(-1)!.wins}-${table.at(-1)!.losses} · avg margin ${f(mov)}`);
  console.log(`  ${(['ppg', 'rpg', 'apg', 'spg', 'bpg'] as const).map(lead).join(' | ')}`);
  console.log(`  top OVR ${ovr.slice(0, 6).map(x => `${x.n} ${x.o}`).join(', ')} · 70+ ${ovr.filter(x => x.o >= 70).length} · 60+ ${ovr.filter(x => x.o >= 60).length} · median ${ovr[ovr.length >> 1].o}`);
  if (brief) return;
  const aw = computeSeasonAwards(l), rank = new Map([...table].map((r, i) => [r.teamId, i + 1]));
  const line = (id: string) => { const x = players.find(y => y.p.playerId === id); if (!x) return id; const r = table.find(t => t.teamId === x.team.teamId)!; return `${id} (${f(x.a.ppg)}/${f(x.a.rpg)}/${f(x.a.apg)}, ${r.wins}-${r.losses} #${rank.get(x.team.teamId)})`; };
  const v = aw.votes?.mvp;
  console.log(`  MVP ${v?.lines.slice(0, 5).map(x => `${line(x.id)} ${x.points}pts/${x.firstVotes} 1st`).join(' · ')}`);
  console.log(`  DPOY ${aw.dpoy ? line(aw.dpoy.playerId) : '-'} · ROY ${aw.roy ? line(aw.roy.playerId) : '-'} · MIP ${aw.mip ? line(aw.mip.playerId) : '-'} · 6MOY ${aw.smoy ? line(aw.smoy.playerId) : '-'} · COY ${aw.coy?.teamName}`);
  console.log(`       ${v?.notes?.join(' · ')}`);
  console.log(`  All-League 1st: ${aw.allNBA[0]?.map(x => x.playerId).join(', ')} · All-Defense 1st: ${aw.allDefense[0]?.map(x => x.playerId).join(', ')}`);
  const fin = l.playoffBracket?.rounds.at(-1)?.[0], fm = finalsMVPLine(fin, l);
  if (fin && fm) console.log(`  Finals ${fin.winnerTeamId} beat ${fin.teamAId === fin.winnerTeamId ? fin.teamBId : fin.teamAId} in ${fin.games.length} · Finals MVP ${fm.winner.playerId} (${fm.winner.teamId}) ${f(fm.ppg)}/${f(fm.rpg)}/${f(fm.apg)} ${fm.vote?.notes?.[0]}${fm.exception ? ' EXCEPTION ' + fm.exception : ''}`);
}

for (let i = 0; i < seasons; i++) {
  const seed = 698 + seed0 * 17 + i * 381;
  const half = await autoPlayToDraftAsync(league, extras, null, DEFAULT_AWARD_SETTINGS, seed,
    (l, sd) => engine === 'fast' ? simulateCareerRound(l, sd, null, true) : simulateRoundPhased(l, sd, async inputs => inputs.map(input => runEngineJob({ ...input, capture: 'development' }, false))), false, report, true);
  if (i + 1 < seasons) ({ league, extras } = autoPlayFromDraft(half.league, half.extras, null, seed, half.partial));
}
