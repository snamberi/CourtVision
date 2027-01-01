import { prospectsFromSeeds } from '../history/realRollover';
import { consensusBoard } from './draftNight';
import { newDraftClass, projectedOrder, upcomingDraftLabel } from './draftSeason';
import { calculateOverall } from './engine/overall';
import { computeAskingSalary, currentDraftOrder, resolveTradedPicksIntoOrder, type Contract, type DraftProspect, type GMLeagueExtras } from './gm';
import { godModeOn } from './godTools';
import { numberNewcomers } from './jerseys';
import type { League } from './league';
import { appendHistoryEvent } from './playerHistory';
import { collectPlayerIds } from './playerIds';
import { buildPlayer, buildProspect, changedProspect, joinWaiting, setOrderFor, tidyGodDraft, withoutYear, type PlayerPlan, type ProspectChange, type WaitingProspect } from './playerMaker';
import { madeByYou } from './rookieEligibility';
import { nextSeasonLabel } from './seasonTransition';
import type { TeamId } from './types';

/*
 * God mode's draft tools: make a prospect for any draft year, edit the class on the board, set the pick order, and make
 * a player for free agency or any team. Every one of them works only in a league with god mode on. Each throws one
 * plain sentence when something can't be done.
 */

const need = (ok: unknown, why: string): void => { if (!ok) throw new Error(why); };
const allowed = (league: League) => need(godModeOn(league), 'God mode is off in this league.');

/** The draft that comes next: the one that is open, or the one this season ends with. */
export const draftOnNow = (league: League, extras: GMLeagueExtras): string => extras.draftDayOpen ? league.season ?? '' : upcomingDraftLabel(league);
/** This draft and the ones after it. */
export function draftYears(league: League, extras: GMLeagueExtras, count = 12): string[] {
  const years = [draftOnNow(league, extras)];
  while (years.length < count) years.push(nextSeasonLabel(years[years.length - 1]));
  return years;
}

/** What is wrong with a plan, or null. `own` is the name of the one being changed. */
export function planProblem(league: League, extras: GMLeagueExtras, plan: PlayerPlan, own?: string): string | null {
  const name = plan.name.trim();
  if (name.length < 2) return 'Give him a name first.';
  if (name.length > 40 || !/^[\p{L}\p{M}'’. -]+$/u.test(name)) return 'A name has letters, spaces, dots, dashes and apostrophes, up to 40.';
  if (name !== own && collectPlayerIds(league, extras).has(name)) return `${name} is already in this league. Two players can’t share a name.`;
  return null;
}
const ready = (league: League, extras: GMLeagueExtras, plan: PlayerPlan, own?: string): PlayerPlan => {
  const why = planProblem(league, extras, plan, own);
  need(!why, why ?? '');
  return { ...plan, name: plan.name.trim().replace(/\s+/g, ' ') };
};

/* ------------------------------------------------------------ prospects */

export const waitingFor = (extras: GMLeagueExtras): WaitingProspect[] => extras.godDraft?.waiting ?? [];
const withWaiting = (extras: GMLeagueExtras, waiting: WaitingProspect[]): GMLeagueExtras => ({ ...extras, godDraft: tidyGodDraft({ ...extras.godDraft, waiting }) });
/** The class after an edit: the consensus board follows until the first pick, and a real class is kept as you left it. */
const withClass = (league: League, extras: GMLeagueExtras, draftClass: DraftProspect[]): GMLeagueExtras => ({
  ...extras, draftClass, ...(extras.draftDayOpen && extras.draftPickIndex === 0 ? { draftBoard: consensusBoard(draftClass) } : {}),
  ...(league.historical && !extras.draftDayOpen ? { godDraft: { ...extras.godDraft, kept: draftOnNow(league, extras) } } : {}),
});

/** A prospect for a draft: he joins the class on the board now, or waits for the year his class is made. */
export function addProspect(league: League, extras: GMLeagueExtras, plan: PlayerPlan, year: string): GMLeagueExtras {
  allowed(league);
  need(parseInt(year, 10) >= parseInt(draftOnNow(league, extras), 10), 'That draft has been held already.');
  const him = ready(league, extras, plan);
  // A class with another season's label is an old one: the season change makes a new one, and he waits for that.
  if (year === draftOnNow(league, extras) && extras.draftClass[0]?.trueSeason.season === year) return withClass(league, extras, [...extras.draftClass, buildProspect(him, year)]);
  need(waitingFor(extras).length < 150, '150 prospects are waiting already. Take one off the list first.');
  return withWaiting(extras, [...waitingFor(extras), { ...him, year }]);
}
/** Another plan, or another year, for a prospect who is still waiting. */
export function changeWaiting(league: League, extras: GMLeagueExtras, name: string, plan: PlayerPlan, year: string): GMLeagueExtras {
  allowed(league);
  const him = ready(league, extras, plan, name), without = withWaiting(extras, waitingFor(extras).filter(w => w.name !== name));
  return addProspect(league, without, him, year);
}
export const removeWaiting = (league: League, extras: GMLeagueExtras, name: string): GMLeagueExtras => { allowed(league); return withWaiting(extras, waitingFor(extras).filter(w => w.name !== name)); };

/* ------------------------------------------------------------ the class on the board */

/** The next class can be looked at from the preseason on. */
export const canOpenClass = (league: League, extras: GMLeagueExtras) => godModeOn(league) && !extras.draftDayOpen && !extras.draftClass.length && league.teams.length > 0 && !['draft', 'resign_waive', 'free_agency'].includes(league.seasonPhase ?? 'regular_season');
/** Puts the next class on the board early, so it can be edited. Historical leagues get the real one. */
export function openClass(league: League, extras: GMLeagueExtras): GMLeagueExtras {
  need(canOpenClass(league, extras), 'The next class comes with the new season.');
  const year = draftOnNow(league, extras), real = league.historical?.futureClasses[year];
  const board = real?.length ? prospectsFromSeeds(real, year, parseInt(year, 10)) : newDraftClass(league, extras);
  const next = withClass(league, extras, joinWaiting(league, extras, board, year));
  return { ...next, draftWorkouts: {}, godDraft: withoutYear(next.godDraft, year) };
}
const onBoard = (league: League, extras: GMLeagueExtras) => { allowed(league); need(extras.draftClass.length, 'There is no class on the board right now.'); };
export function removeProspects(league: League, extras: GMLeagueExtras, ids: string[]): GMLeagueExtras {
  onBoard(league, extras);
  const gone = new Set(ids), left = extras.draftClass.filter(p => !gone.has(p.playerId));
  need(left.length, 'A class needs at least one prospect. Make the one you want first.');
  return withClass(league, extras, left);
}
export function changeProspect(league: League, extras: GMLeagueExtras, id: string, to: ProspectChange): GMLeagueExtras {
  onBoard(league, extras);
  return withClass(league, extras, extras.draftClass.map(p => p.playerId === id ? changedProspect(p, to) : p));
}
/** Everyone you didn't make is replaced: the same kind of class, other people. */
export function otherClass(league: League, extras: GMLeagueExtras, seed: number): GMLeagueExtras {
  onBoard(league, extras);
  need(!extras.draftDayOpen || extras.draftPickIndex === 0, 'The draft is under way. Change single prospects instead.');
  const mine = extras.draftClass.filter(p => madeByYou(p.trueSeason));
  const fresh = newDraftClass(league, { ...extras, draftClass: mine }, `|${seed}`, draftOnNow(league, extras));
  return { ...withClass(league, extras, [...fresh, ...mine]), draftWorkouts: {}, draftQueue: undefined };
}

/* ------------------------------------------------------------ the pick order */

export interface DraftSlot {
  slot: number; round: 1 | 2; pick: number;
  /** The team that picks. */ owner: TeamId; /** Whose pick it was, when it was traded. */ via?: TeamId; done: boolean;
}
export interface DraftOrderNow { year: string; open: boolean; /** You set it. */ set: boolean; slots: DraftSlot[] }
const plannedOrder = (league: League, extras: GMLeagueExtras) => setOrderFor(league, extras, draftOnNow(league, extras)) ?? projectedOrder(league, extras);
export function draftOrderNow(league: League, extras: GMLeagueExtras): DraftOrderNow {
  const n = league.teams.length, open = extras.draftDayOpen, year = draftOnNow(league, extras);
  const from = open ? currentDraftOrder(league, extras).map((owner, i) => extras.draftAssetIds?.[i]?.match(/^\d+-R[12]-(.+)$/)?.[1] ?? owner) : plannedOrder(league, extras);
  const owners = open ? currentDraftOrder(league, extras) : resolveTradedPicksIntoOrder(from, parseInt(year, 10), extras.futurePicks ?? []).order;
  return { year, open, set: !open && !!setOrderFor(league, extras, year), slots: owners.map((owner, slot) => ({
    slot, round: slot < n ? 1 : 2, pick: slot % Math.max(1, n) + 1, owner, ...(from[slot] !== owner ? { via: from[slot] } : {}), done: open && slot < extras.draftPickIndex,
  })) };
}
/** Both lists change together while the draft is on: who picks, and whose pick it was. */
const withSlots = (league: League, extras: GMLeagueExtras, change: <T>(list: T[]) => T[]): GMLeagueExtras => {
  const assets = currentDraftOrder(league, extras).map((_, i) => extras.draftAssetIds?.[i]);
  return liveOrder(extras, change(currentDraftOrder(league, extras)), Object.fromEntries(change(assets).flatMap((a, i) => a ? [[i, a]] : [])));
};
/** The lottery show would tell another story now, and offers for picks named other slots. */
const liveOrder = (extras: GMLeagueExtras, draftOrder: TeamId[], draftAssetIds = extras.draftAssetIds): GMLeagueExtras => ({
  ...extras, draftOrder, draftAssetIds, lottery: undefined, pendingTradeOffers: extras.pendingTradeOffers.filter(o => !o.currentPicksFromA?.length && !o.currentPicksFromB?.length),
});
const sameRound = (league: League, a: number, b: number) => (a < league.teams.length) === (b < league.teams.length);
/** Moves a pick to another place in its round. The ones between step aside. */
export function movePick(league: League, extras: GMLeagueExtras, from: number, to: number): GMLeagueExtras {
  allowed(league);
  const first = extras.draftDayOpen ? extras.draftPickIndex : 0, total = league.teams.length * 2;
  if (from === to || ![from, to].every(i => Number.isInteger(i) && i >= first && i < total) || !sameRound(league, from, to)) return extras;
  const moved = <T>(list: T[]) => { const next = [...list]; next.splice(to, 0, ...next.splice(from, 1)); return next; };
  if (extras.draftDayOpen) return withSlots(league, extras, moved);
  return { ...extras, godDraft: { ...extras.godDraft, order: { year: draftOnNow(league, extras), teams: moved(plannedOrder(league, extras)) } } };
}
/** Before draft day this team's own pick and the one in the slot change places. During the draft the slot is simply theirs. */
export function givePick(league: League, extras: GMLeagueExtras, slot: number, teamId: TeamId): GMLeagueExtras {
  allowed(league);
  if (!league.teams.some(t => t.teamId === teamId)) return extras;
  if (extras.draftDayOpen) {
    if (slot < extras.draftPickIndex || slot >= league.teams.length * 2) return extras;
    return liveOrder(extras, currentDraftOrder(league, extras).map((t, i) => i === slot ? teamId : t));
  }
  const teams = [...plannedOrder(league, extras)], n = league.teams.length, other = slot < n ? teams.indexOf(teamId) : teams.indexOf(teamId, n);
  if (other < 0 || slot < 0 || slot >= teams.length) return extras;
  [teams[slot], teams[other]] = [teams[other], teams[slot]];
  return { ...extras, godDraft: { ...extras.godDraft, order: { year: draftOnNow(league, extras), teams } } };
}
/** Back to the standings and the lottery. */
export const clearOrder = (league: League, extras: GMLeagueExtras): GMLeagueExtras => { allowed(league); return { ...extras, godDraft: tidyGodDraft({ ...extras.godDraft, order: undefined }) }; };

/* ------------------------------------------------------------ a player for today */

export interface PlayerDeal { /** Dollars a year; left out, what he would ask for. */ pay?: number; years: number }
/** What a player of this level asks for a year. */
export const askingPay = (extras: GMLeagueExtras, plan: PlayerPlan) => computeAskingSalary(calculateOverall(buildPlayer(plan, '2026', null)), extras.capSettings);
/** A new player for a team, with a contract, or for free agency (no team). */
export function createPlayer(league: League, extras: GMLeagueExtras, plan: PlayerPlan, teamId: TeamId | null, deal: PlayerDeal = { years: 3 }): { league: League; extras: GMLeagueExtras; name: string } {
  allowed(league);
  const him = ready(league, extras, plan), team = league.teams.find(t => t.teamId === teamId), name = him.name;
  need(team || teamId === null, 'Choose a team first.');
  const p = appendHistoryEvent(buildPlayer(him, league.season ?? '2026', team?.teamId ?? null), 'created', team ? `Made in god mode, for ${team.name}` : 'Made in god mode, as a free agent', team?.teamId ?? null);
  if (!team) return { league, extras: { ...extras, freeAgents: [...extras.freeAgents, p] }, name };
  const pay = deal.pay != null && Number.isFinite(deal.pay) ? Math.max(0, Math.min(200_000_000, Math.round(deal.pay))) : computeAskingSalary(calculateOverall(p), extras.capSettings);
  const contract: Contract = { playerId: name, teamId: team.teamId, annualSalary: pay, yearsRemaining: Math.max(1, Math.min(6, Math.round(deal.years))), playerOption: false, teamOption: false };
  const teams = league.teams.map(t => t === team ? { ...t, seasons: [...t.seasons, p] } : t);
  return { league: numberNewcomers(league, { ...league, teams }), extras: { ...extras, contracts: { ...extras.contracts, [name]: contract } }, name };
}
