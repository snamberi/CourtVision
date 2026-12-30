import type { League, LeagueTeam } from './league';
import type { Contract, SalaryCapSettings } from './gm';
import type { PlayerSeason } from './types';
import { calculateOverall } from './engine/overall';

/*
 * Money that isn't salary: cash put into a trade, and what a waived player still costs.
 *
 * Cash travels like a pick, under an id of its own ("cash:3:DAL" is $3M from Dallas), so every trade page, value and
 * counter-offer reads it the same way. Each team may send $8M a season and take in $8M.
 *
 * Buyouts: in leagues that count waived salary, a player you let go stays on your books for the rest of his contract.
 * You can stretch it: the same money over twice the years plus one. In a buyout he gives part of it back to be free,
 * more when he is older, unhappy or sure of another job; a young player on a long deal says no.
 */
export const CASH = 'cash:', CASH_LIMIT = 8;
export const cashId = (teamId: string, millions: number) => `${CASH}${millions}:${teamId}`;
export const isCash = (id: string) => id.startsWith(CASH);
export const cashOf = (id: string): { m: number; from: string } | null => { const x = /^cash:(\d+):(.+)$/.exec(id); return x ? { m: Number(x[1]), from: x[2] } : null; };
/** In trade value: the most a team may send is worth a middling second-round pick. */
export const cashPrice = (id: string) => (cashOf(id)?.m ?? 0) * 0.28;
export const cashText = (id: string) => `$${cashOf(id)?.m ?? 0}M in cash`;
const ledger = (league: League, t?: LeagueTeam) => (t?.cash && t.cash.season === league.season ? t.cash : { season: league.season ?? '', sent: 0, got: 0 });
export const cashLeft = (league: League, teamId: string, side: 'sent' | 'got' = 'sent') => Math.max(0, CASH_LIMIT - ledger(league, league.teams.find(t => t.teamId === teamId))[side]);
/** Why this cash can't move, or null. */
export function cashProblem(league: League, id: string, from: string, to: string): string | null {
  const c = cashOf(id), name = (t: string) => league.teams.find(x => x.teamId === t)?.name ?? t;
  if (!c || c.from !== from || c.m < 1) return 'That cash offer isn’t valid.';
  if (c.m > cashLeft(league, from)) return `${name(from)} can send only $${cashLeft(league, from)}M more in cash this season.`;
  return c.m > cashLeft(league, to, 'got') ? `${name(to)} can take only $${cashLeft(league, to, 'got')}M more in cash this season.` : null;
}
export function moveCash(league: League, teams: LeagueTeam[], moves: { id: string; to: string }[]): LeagueTeam[] {
  const cash = moves.flatMap(m => { const c = cashOf(m.id); return c ? [{ ...c, to: m.to }] : []; });
  if (!cash.length) return teams;
  return teams.map(t => { const sent = cash.reduce((n, c) => n + (c.from === t.teamId ? c.m : 0), 0), got = cash.reduce((n, c) => n + (c.to === t.teamId ? c.m : 0), 0);
    if (!sent && !got) return t;
    const was = ledger(league, t); return { ...t, cash: { season: was.season, sent: was.sent + sent, got: was.got + got } }; });
}

/** Waived, stretched or bought out. */
export type WayOut = 'waive' | 'stretch' | 'buyout';
export interface DeadMoney { id: string; salary: number; years: number }
export const deadPayroll = (team: { deadMoney?: DeadMoney[] }) => (team.deadMoney ?? []).reduce((n, d) => n + d.salary, 0);
/** What stays on your books if you let him go: nothing in leagues that don't count it, for two-way players and for the smallest deals. */
export function owed(cap: SalaryCapSettings, p: PlayerSeason, contract: Contract | undefined): DeadMoney | null {
  if (!cap.deadMoney || !contract || p.twoWay || contract.yearsRemaining < 1 || contract.annualSalary <= cap.minSalary * 1.25) return null;
  return { id: p.playerId, salary: contract.annualSalary, years: contract.yearsRemaining };
}
/** The share of his money he gives back to be free, up to 50%. */
export function giveback(p: PlayerSeason, contract: Contract): number {
  const good = calculateOverall(p);
  return Math.max(0, Math.min(0.5, 0.1 + (p.age >= 33 ? 0.12 : p.age >= 30 ? 0.06 : 0) + (p.morale?.tradeRequest ? 0.18 : 0) + (good >= 78 ? 0.18 : good >= 72 ? 0.1 : 0) - (contract.yearsRemaining - 1) * 0.04));
}
export function buyoutOf(cap: SalaryCapSettings, p: PlayerSeason, contract: Contract | undefined): DeadMoney | null {
  const full = owed(cap, p, contract);
  return full && giveback(p, contract!) >= 0.08 ? { ...full, salary: Math.round(full.salary * (1 - giveback(p, contract!)) / 10_000) * 10_000 } : null;
}
export const stretchOf = (d: DeadMoney): DeadMoney => { const years = d.years * 2 + 1; return { ...d, years, salary: Math.round(d.salary * d.years / years / 10_000) * 10_000 }; };
/** What this way out leaves on the books; a buyout he turns down is a plain waive. */
export function leftOwing(cap: SalaryCapSettings, p: PlayerSeason, contract: Contract | undefined, way: WayOut): DeadMoney | null {
  const full = owed(cap, p, contract);
  return full && (way === 'stretch' ? stretchOf(full) : way === 'buyout' ? buyoutOf(cap, p, contract) ?? full : full);
}
export const withDead = <T extends { deadMoney?: DeadMoney[] }>(team: T, dead: DeadMoney | null): T => (dead ? { ...team, deadMoney: [...(team.deadMoney ?? []).filter(d => d.id !== dead.id), dead] } : team);
/** A summer passes: a year comes off everything still owed, and the cash limits start again. */
export function yearOff<T extends { deadMoney?: DeadMoney[]; cash?: LeagueTeam['cash'] }>(team: T): T {
  if (!team.deadMoney && !team.cash) return team;
  const left = (team.deadMoney ?? []).map(d => ({ ...d, years: d.years - 1 })).filter(d => d.years > 0), { deadMoney: _old, cash: _spent, ...rest } = team;
  return (left.length ? { ...rest, deadMoney: left } : rest) as T;
}
/** The same money as contracts, for the cap planner. */
export const deadDeals = (team: { teamId: string; deadMoney?: DeadMoney[] }): Contract[] => (team.deadMoney ?? []).map(d => ({ playerId: d.id, teamId: team.teamId, annualSalary: d.salary, yearsRemaining: d.years, playerOption: false, teamOption: false }));
