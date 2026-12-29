import type { League } from './league';
import type { GMLeagueExtras, TradeSideView } from './gm';
import { computeAskingSalary } from './gm';
import type { PlayerSeason } from './types';
import { OVERALL_OFFSET, displayOverall } from './engine/overall';
import { STAR_DEAL, marketPrice, outlook, playerPrice } from './pricing';
import { isProtectedCornerstone, isUntouchableProspect, rosterFit } from './tradeValue';

/*
 * The reasons behind a price, in a few plain words each: why someone costs what they cost, and why a team says no.
 */
export interface PriceNote { text: string; /** Lifts the price, or holds it down. */ up: boolean }

const millions = (n: number) => `$${(n / 1e6).toFixed(n < 9.95e6 ? 1 : 0)}M`;
/** What makes a player cost what he costs, the biggest things first. */
export function priceNotes(p: PlayerSeason, league: League, extras: GMLeagueExtras): PriceNote[] {
  const notes: PriceNote[] = [], rating = displayOverall(p), n = league.teams.length, better = league.teams.reduce((sum, t) => sum + t.seasons.filter(s => displayOverall(s) > rating).length, 0);
  const top = Math.max(3, Math.round(n / 3));
  notes.push(better < top ? { text: better === 0 ? `${rating} rated, the best in the league` : `${rating} rated, one of the league's ${better < 5 ? 5 : top} best`, up: true }
    : better < n * 1.5 ? { text: `${rating} rated, a star on most teams`, up: true } : better < n * 5 ? { text: `${rating} rated, a starter on most teams`, up: true }
      : better < n * 8 ? { text: `${rating} rated, a rotation player`, up: false } : { text: `${rating} rated, and every team has players like that`, up: false });
  const years = outlook(p), grows = Math.round(Math.max(...years.map(y => y.rating)) - rating), two = years[2];
  if (grows >= 4) notes.push({ text: `${p.age} years old, with growing still to do`, up: true });
  else if (two.here < 0.6) notes.push({ text: `${p.age} years old, and close to the end`, up: false });
  else if (two.rating <= rating - 3) notes.push({ text: `${p.age} years old, so the rating starts to slip`, up: false });
  const contract = extras.contracts[p.playerId], cap = extras.capSettings;
  if (contract && !cap.noCap) {
    const over = contract.annualSalary - computeAskingSalary(rating + OVERALL_OFFSET, cap), big = cap.salaryCap * 0.035;
    if (Math.abs(over) > big) notes.push(over > 0 ? { text: `Paid ${millions(over)} a year too much${contract.yearsRemaining > 1 ? `, for ${contract.yearsRemaining} years` : ''}`, up: false } : { text: `Paid ${millions(-over)} a year less than players this good ask for`, up: true });
  }
  if (contract?.yearsRemaining === 1 && rating >= 40) notes.push({ text: 'Free to leave this summer', up: false });
  const out = league.injuries?.[p.playerId]?.gamesRemaining ?? 0;
  if (out > 3) notes.push({ text: `Hurt, out for ${out} more games`, up: false });
  if (p.morale?.tradeRequest) notes.push({ text: 'Asked for a trade, so everyone knows a deal has to happen', up: false });
  else if (isProtectedCornerstone(p, league, p.teamId ?? '')) notes.push({ text: 'The team is built around this player and asks for extra', up: true });
  else if (isUntouchableProspect(p, league, p.teamId ?? '')) notes.push({ text: "The team's best young player, so they ask for extra", up: true });
  return notes;
}

/** Why a front office turns a deal down, in one sentence. */
export function whyNot(league: League, extras: GMLeagueExtras, side: TradeSideView, sent: PlayerSeason[], got: PlayerSeason[], picksIn: number, wary = 0): string {
  const heavy = got.map(p => ({ p, price: playerPrice(p, league, extras, side.teamId) })).filter(x => x.price < 0).sort((a, b) => a.price - b.price)[0], short = side.give - side.receive;
  const star = [...sent].sort((a, b) => marketPrice(b, league, extras) - marketPrice(a, league, extras))[0], ask = star && playerPrice(star, league, extras, side.teamId);
  const biggest = Math.max(0, ...got.map(p => marketPrice(p, league, extras)));
  if (star && ask && (side.pile || (ask >= STAR_DEAL && got.length > 1 && biggest < ask * 0.4))) return `Role players don't add up to ${star.playerId}. The deal needs one piece close to that level`;
  if (heavy && -heavy.price >= short * 0.4) return `${heavy.p.playerId}'s contract would weigh on them more than it helps`;
  if (star && ask && ask > marketPrice(star, league, extras) * 1.21 && side.receive > side.give * 0.7) return `They build around ${star.playerId} and want more than a fair price`;
  if (side.cut && side.receive + side.cut > side.give * 0.85) return "They'd have to cut players to make room";
  if (wary >= 6 && side.receive > side.give * 0.85) return "You've come out ahead in your trades lately, so GMs want a better deal than even";
  const old = got.filter(p => p.age >= 30), extra = got.find(p => rosterFit(p, league, side.teamId) < 0.8);
  if (side.direction === 'rebuilding' && side.receive > side.give * 0.4 && old.length && old.length >= got.length - old.length) return "They're rebuilding, so older players don't do much for them. They want youth and picks";
  if (side.direction === 'contender' && picksIn && !got.some(p => displayOverall(p) >= 50)) return "They're chasing a title and want help now, not later";
  if (extra && side.receive > side.give * 0.6) return `They already have better players at ${extra.playerId}'s position`;
  return side.receive < side.give * 0.5 ? "They'd get less than half of what they give up" : `They'd get about ${Math.floor(side.receive / Math.max(1, side.give) * 20) * 5}% of what they give up`;
}
