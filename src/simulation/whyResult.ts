import type { LeagueTeam } from './league';
import type { GameResult, PlayerStatLine, TeamBoxScore } from './boxscore';

/*
 * Why a game went the way it did, from its box score: each thing that separated the teams, with about how many points
 * it was worth. The biggest ones on the winner's side are the reasons; the best one on the other side is what kept it
 * close. Worked out when it's shown, so nothing is saved.
 */
export interface Reason { id: string; text: string; /** Points it was worth to you: below zero, it cost you. */ points: number; /** Where you can do something about it. */ fix?: { tab: 'coaching' | 'yourTeam' | 'medical' | 'trade'; text: string } }

const sum = (box: TeamBoxScore, k: keyof PlayerStatLine) => Object.values(box.players).reduce((n, l) => n + (Number(l[k]) || 0), 0);
const totals = (box: TeamBoxScore) => ({ fgm: sum(box, 'fgm'), fga: sum(box, 'fga'), tpm: sum(box, 'tpm'), tpa: sum(box, 'tpa'), ftm: sum(box, 'ftm'), oreb: sum(box, 'oreb'), tov: sum(box, 'tov'), ast: sum(box, 'ast'), rim: sum(box, 'rimMakes') });
const pct = (m: number, a: number) => a ? Math.round(m / a * 100) : 0;
/** Points from everyone outside the five who played the most. */
const bench = (box: TeamBoxScore) => Object.values(box.players).sort((a, b) => b.minutes - a.minutes).slice(5).reduce((n, l) => n + l.points, 0);

export function whyItHappened(result: GameResult, team: LeagueTeam, periods: { period: number; home: number; away: number }[] = [], periodName: (n: number) => string = n => `quarter ${n}`): { won: boolean; reasons: Reason[]; but: Reason | null } {
  const home = result.homeTeamId === team.teamId, mine = home ? result.homeBox : result.awayBox, theirs = home ? result.awayBox : result.homeBox;
  const won = home === result.homeScore > result.awayScore, us = totals(mine), them = totals(theirs), out: Reason[] = [];
  const add = (r: Reason) => { if (Math.abs(r.points) >= 3) out.push(r); };
  // Shooting, split into threes and everything inside the line, whichever says more.
  const threes = 3 * (us.tpm - them.tpm), twoU = us.fgm - us.tpm, twoT = them.fgm - them.tpm, aU = us.fga - us.tpa, aT = them.fga - them.tpa;
  const inside = 2 * (twoU / Math.max(1, aU) - twoT / Math.max(1, aT)) * (aU + aT) / 2, outside = 3 * (us.tpm / Math.max(1, us.tpa) - them.tpm / Math.max(1, them.tpa)) * (us.tpa + them.tpa) / 2;
  add({ id: 'threes', points: threes * 0.4 + outside * 0.5, text: threes >= 0 ? `You hit ${us.tpm} threes to their ${them.tpm}` : `They hit ${them.tpm} threes (${pct(them.tpm, them.tpa)}%) to your ${us.tpm} (${pct(us.tpm, us.tpa)}%)`, fix: { tab: 'coaching', text: 'Guard the line tighter' } });
  add({ id: 'inside', points: inside, text: inside >= 0 ? `You made ${pct(twoU, aU)}% inside the line and held them to ${pct(twoT, aT)}%` : `They made ${pct(twoT, aT)}% inside the line, you made ${pct(twoU, aU)}%`, fix: { tab: 'coaching', text: 'Protect the paint' } });
  add({ id: 'turnovers', points: (them.tov - us.tov) * 1.1, text: them.tov >= us.tov ? `You forced ${them.tov} turnovers and gave up ${us.tov}` : `You lost the ball ${us.tov} times, they lost it ${them.tov}`, fix: { tab: 'coaching', text: 'Slow it down' } });
  add({ id: 'boards', points: (us.oreb - them.oreb) * 1.05, text: us.oreb >= them.oreb ? `You got ${us.oreb} of your own misses back, they got ${them.oreb}` : `They got ${them.oreb} of their misses back, you got ${us.oreb}`, fix: { tab: 'yourTeam', text: 'Play more size' } });
  add({ id: 'line', points: us.ftm - them.ftm, text: us.ftm >= them.ftm ? `You scored ${us.ftm} at the free-throw line, they scored ${them.ftm}` : `They scored ${them.ftm} at the free-throw line, you scored ${us.ftm}`, fix: { tab: 'coaching', text: 'Foul less' } });
  const bU = bench(mine), bT = bench(theirs);
  add({ id: 'bench', points: (bU - bT) * 0.35, text: bU >= bT ? `Your bench outscored theirs ${bU}-${bT}` : `Their bench outscored yours ${bT}-${bU}`, fix: { tab: 'yourTeam', text: 'Rethink the bench' } });
  // One player who took it over, theirs or yours.
  const top = Object.values(theirs.players).sort((a, b) => b.points - a.points)[0], best = Object.values(mine.players).sort((a, b) => b.points - a.points)[0];
  if (top && top.points >= 32) add({ id: 'their-star', points: -(top.points - 24) * 0.55, text: `${top.playerId} had ${top.points} on ${pct(top.fgm, top.fga)}% shooting`, fix: { tab: 'coaching', text: 'Send help at him' } });
  if (best && best.points >= 32) add({ id: 'your-star', points: (best.points - 24) * 0.55, text: `${best.playerId} scored ${best.points}` });
  // Someone who carries you had an off night, or didn't play.
  for (const p of team.seasons) {
    const s = p.seasonStats, l = mine.players[p.playerId];
    if (!s || s.gamesPlayed < 8) continue;
    const ppg = s.points / s.gamesPlayed, mpg = s.minutes / s.gamesPlayed;
    if (!l || !(l.minutes > 0)) { if (mpg >= 28) add({ id: `out-${p.playerId}`, points: -Math.min(8, ppg * 0.3), text: `You played without ${p.playerId}`, fix: { tab: 'medical', text: 'See who is hurt' } }); }
    else if (ppg >= 18 && l.points <= ppg - 9 && l.minutes >= 20) add({ id: `off-${p.playerId}`, points: -(ppg - l.points) * 0.45, text: `${p.playerId} had only ${l.points}, ${Math.round(ppg - l.points)} under his average` });
  }
  // The quarter that decided it.
  const swing = periods.map(p => ({ p, d: home ? p.home - p.away : p.away - p.home })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
  if (swing && Math.abs(swing.d) >= 9) { const [a, b] = home ? [swing.p.home, swing.p.away] : [swing.p.away, swing.p.home]; add({ id: 'quarter', points: swing.d * 0.45, text: swing.d > 0 ? `You won ${periodName(swing.p.period)} ${a}-${b}` : `They won ${periodName(swing.p.period)} ${b}-${a}` }); }
  const side = (good: boolean) => out.filter(r => r.points > 0 === good).sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
  const reasons = side(won).slice(0, 3);
  return { won, reasons, but: side(!won)[0] ?? null };
}
