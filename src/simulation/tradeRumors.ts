import type { League } from './league';
import { computeStandings } from './league';
import type { GMLeagueExtras } from './gm';
import { isTradeDeadlinePassed, teamPayroll } from './gm';
import { gmProfile, positionWord } from './gmTalks';
import { isUntouchableProspect, isProtectedCornerstone, leagueStanding, teamDirection, tradeAssetValue } from './tradeValue';
import { weakestPositions } from './aiGM';
import { displayOverall } from './engine/overall';
import { RNG } from './engine/rng';
import type { DeadlineRumor } from './deadlineDay';
import type { PlayerSeason } from './types';

/*
 * The rumor mill, all season long. Nothing is stored: a week's rumors come from where every team stands and the week's
 * number, so the same week always reads the same and every rumor is true: the player really is easier to get, the team
 * really is looking. A new week (seven game days) brings a new set.
 */
export type RumorKind = DeadlineRumor['kind'] | 'salary' | 'watching';
export interface Rumor extends Omit<DeadlineRumor, 'kind'> { kind: RumorKind }
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const rumorWeek = (league: League) => Math.floor((league.schedule.find(g => !g.played)?.round ?? 999) / 7);

export function seasonRumors(league: League, extras: GMLeagueExtras, userTeamId: string | null, max = 9): Rumor[] {
  if (league.teams.length < 6) return [];
  const rng = new RNG(hash(`${league.season}|${league.seasonPhase ?? ''}|${rumorWeek(league)}`)), closed = isTradeDeadlinePassed(league);
  const say = (options: string[]) => options[rng.nextInt(options.length)], row = new Map(computeStandings(league).map(r => [r.teamId, r]));
  const others = league.teams.filter(t => t.teamId !== userTeamId).map(t => ({ t, r: rng.next() })).sort((a, b) => a.r - b.r).map(x => x.t);
  const heat = (p: PlayerSeason): 1 | 2 | 3 => leagueStanding(p, league) >= 0.96 ? 3 : leagueStanding(p, league) >= 0.86 ? 2 : 1, seen = new Set<string>(), out: Rumor[] = [];
  const add = (r: Rumor) => { if (r.playerId) { if (seen.has(r.playerId)) return; seen.add(r.playerId); } out.push(r); };

  for (const team of others) for (const p of team.seasons) if (p.morale?.tradeRequest === league.season)
    add({ id: `out:${p.playerId}`, kind: 'wants_out', teamId: team.teamId, playerId: p.playerId, heat: 3, text: closed ? `${p.playerId} still wants out of ${team.name}. It has to wait for the summer.` : say([`${p.playerId} wants out of ${team.name}, and everyone knows it.`, `${p.playerId}'s agent keeps calling around the league about a way out of ${team.name}.`]) });
  if (closed) return out.slice(0, max);

  for (const id of extras.tradeBlock) {
    const team = others.find(t => t.seasons.some(p => p.playerId === id)), p = team?.seasons.find(s => s.playerId === id);
    if (team && p) add({ id: `block:${id}`, kind: 'on_block', teamId: team.teamId, playerId: id, heat: heat(p), text: `${team.name} have put ${id} on the block.` });
  }
  let shopping = 0, buying = 0, salary = 0;
  for (const team of others) {
    const dir = teamDirection(league, team.teamId), record = row.get(team.teamId), shown = record && record.wins + record.losses > 0 ? ` (${record.wins}-${record.losses})` : '';
    if (dir === 'rebuilding' && shopping < 3) {
      const vet = team.seasons.filter(p => p.age >= 28 && !isProtectedCornerstone(p, league, team.teamId)).sort((a, b) => displayOverall(b) - displayOverall(a))[0];
      if (vet && leagueStanding(vet, league) >= 0.6) { shopping++; const last = extras.contracts[vet.playerId]?.yearsRemaining === 1;
        add({ id: `shop:${vet.playerId}`, kind: 'shopping', teamId: team.teamId, playerId: vet.playerId, heat: heat(vet), text: say([`${team.name}${shown} are taking calls on ${vet.playerId}${last ? ', whose deal is up this summer' : ''}.`, `${team.name} would move ${vet.playerId} for young players and picks.`, `Scouts from several teams were in the building to watch ${vet.playerId} of ${team.name}.`]) }); }
    } else if (dir === 'contender' && buying < 3) {
      buying++; const need = positionWord(weakestPositions(team)[0]);
      add({ id: `buy:${team.teamId}`, kind: 'buying', teamId: team.teamId, heat: record && record.winPct >= 0.65 ? 2 : 1, text: say([`${team.name}${shown} want a ${need} for a title run.`, `${team.name} are calling around for a ${need}, and picks are on the table.`]) });
    }
    if (salary < 1 && !extras.capSettings.noCap && teamPayroll(extras.contracts, team) > extras.capSettings.luxuryTaxLine) {
      const deal = team.seasons.filter(p => !isProtectedCornerstone(p, league, team.teamId) && (extras.contracts[p.playerId]?.annualSalary ?? 0) > extras.capSettings.salaryCap * 0.1)
        .sort((a, b) => tradeAssetValue(a, league, extras, team.teamId) / (extras.contracts[a.playerId]!.annualSalary) - tradeAssetValue(b, league, extras, team.teamId) / (extras.contracts[b.playerId]!.annualSalary))[0];
      if (deal) { salary++; add({ id: `tax:${deal.playerId}`, kind: 'salary', teamId: team.teamId, playerId: deal.playerId, heat: 1, text: `${team.name} are over the luxury tax and would love to move ${deal.playerId}'s contract.` }); }
    }
  }
  const mine = league.teams.find(t => t.teamId === userTeamId);
  if (mine) {
    const caller = others.find(t => teamDirection(league, t.teamId) !== 'middle') ?? others[0], eyes = caller && gmProfile(league, extras, caller.teamId, userTeamId).eyes;
    if (eyes) add({ id: `eyes:${eyes}`, kind: 'watching', teamId: caller.teamId, playerId: eyes, heat: 2, text: say([`${caller.name} like your ${eyes}. A call may be coming.`, `Word is that ${caller.name} would pay up for ${eyes}.`]) });
    const kid = mine.seasons.find(p => isUntouchableProspect(p, league, mine.teamId));
    if (kid) add({ id: `kid:${kid.playerId}`, kind: 'your_team', teamId: mine.teamId, playerId: kid.playerId, heat: 1, text: `Half the league has asked about ${kid.playerId}. Everyone expects ${mine.name} to say no.` });
  }
  return out.sort((a, b) => b.heat - a.heat).slice(0, max);
}
