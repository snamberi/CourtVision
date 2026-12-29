import type { League, LeagueTeam } from './league';
import type { GMLeagueExtras } from './gm';
import { teamPayroll } from './gm';
import type { PlayerSeason } from './types';
import { displayOverall } from './engine/overall';
import { lockerRoom, teamRoles } from './personality';
import { pressState } from './press';
import { leagueStanding } from './tradeValue';

/*
 * What a trade of yours stirs up: the fans, the locker room and the owner each say one line, and the big ones move
 * things a little (fan mood, player morale for a while, your job security). Only the latest reaction is kept.
 */
/** `delta` is how they feel; only the first few big trades of a season also move fan mood, morale and job security. */
export interface Reaction { text: string; delta: number }
export interface TradeReaction { season: string; /** Whom it was with. */ with: string; got: string[]; gave: string[]; fans: Reaction; room: Reaction; owner: Reaction; /** Notable trades so far this season: only the first few move anything. */ n: number }
export const REACTIONS_COUNT = 5;

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(n)));
const best = (list: PlayerSeason[]) => [...list].sort((a, b) => displayOverall(b) - displayOverall(a))[0];
const top8 = (team: LeagueTeam) => team.seasons.map(displayOverall).sort((a, b) => b - a).slice(0, 8).reduce((n, v) => n + v, 0);

/** Reads your team before and after the deal (both already played out) and files the reaction. */
export function reactToTrade(before: League, league: League, extras: GMLeagueExtras, userTeamId: string, withTeams: string, picksIn = 0, picksOut = 0): { league: League; extras: GMLeagueExtras } {
  const old = before.teams.find(t => t.teamId === userTeamId), now = league.teams.find(t => t.teamId === userTeamId);
  if (!old || !now) return { league, extras };
  const had = new Set(old.seasons.map(p => p.playerId)), has = new Set(now.seasons.map(p => p.playerId));
  const gave = old.seasons.filter(p => !has.has(p.playerId)), got = now.seasons.filter(p => !had.has(p.playerId));
  if (!gave.length && !got.length && !picksIn && !picksOut) return { league, extras };
  const appeal = (p: PlayerSeason) => 40 * Math.pow(Math.max(0, (leagueStanding(p, before) - 0.6) / 0.4), 2);
  const sum = (list: PlayerSeason[]) => list.reduce((n, p) => n + appeal(p), 0), starOut = best(gave), starIn = best(got);
  const lostFace = !!starOut && best(old.seasons).playerId === starOut.playerId && (!starIn || displayOverall(starIn) < displayOverall(starOut));
  const fansDelta = clamp((sum(got) - sum(gave)) / 9 - (lostFace ? 3 : 0), -6, 6);
  const fans: Reaction = { delta: fansDelta, text: lostFace ? `"You traded ${starOut.playerId}?" The phone lines are full.`
    : fansDelta >= 3 ? `Fans are already buying ${starIn!.playerId} jerseys.` : fansDelta <= -3 ? `Fans will miss ${starOut?.playerId ?? 'the old group'}.`
    : fansDelta > 0 ? 'Fans like it.' : fansDelta < 0 ? 'Fans grumble a little.' : 'Fans shrug and wait for the next game.' };

  const roles = teamRoles(old), leader = gave.find(p => p.playerId === roles.leader), sour = gave.find(p => p.playerId === roles.badApple);
  const chemistry = lockerRoom(now).chemistryDelta - lockerRoom(old).chemistryDelta;
  const roomDelta = clamp(chemistry * 0.8 - (leader ? 3 : 0) + (sour ? 2 : 0), -5, 5);
  const room: Reaction = { delta: roomDelta, text: leader ? `${leader.playerId} led that room, and the players feel it.` : sour ? `The mood is lighter without ${sour.playerId}.`
    : roomDelta >= 2 ? 'The new group clicks right away.' : roomDelta <= -2 ? 'Some friends were split up, and it is quiet in there.' : roomDelta < 0 ? 'A few friends are gone, and it shows.' : roomDelta > 0 ? 'The room seems fine with it.' : 'The players get back to work.' };

  const office = league.frontOffice?.teamId === userTeamId ? league.frontOffice : undefined, style = office?.owners[userTeamId]?.style ?? 'patient';
  const better = top8(now) - top8(old), paid = (teamPayroll(extras.contracts, now) - teamPayroll(extras.contracts, old)) / 1e6;
  const age = (list: PlayerSeason[]) => list.length ? list.reduce((n, p) => n + p.age, 0) / list.length : 27;
  const younger = age(gave) - age(got) + (picksIn - picksOut) * 1.5;
  const ownerDelta = clamp(style === 'win_now' ? better / 5 : style === 'money' ? -paid / 7 + better / 12 : younger / 3 + better / 9, -3, 3);
  const cares = style === 'win_now' ? 'winning now' : style === 'money' ? 'the payroll' : 'the future';
  const owner: Reaction = { delta: ownerDelta, text: ownerDelta >= 2 ? `The owner loves it: this is about ${cares}.` : ownerDelta <= -2 ? `The owner isn't happy. It hurts ${cares}.` : ownerDelta > 0 ? 'The owner nods.' : ownerDelta < 0 ? 'The owner has questions.' : 'The owner leaves it to you.' };

  const season = league.season ?? '', earlier = extras.lastReaction?.season === season ? extras.lastReaction.n : 0;
  const notable = Math.max(starOut ? leagueStanding(starOut, before) : 0, starIn ? leagueStanding(starIn, before) : 0) >= 0.8;
  const counts = notable && earlier < REACTIONS_COUNT;
  const names = (list: PlayerSeason[], picks: number) => [...[...list].sort((a, b) => displayOverall(b) - displayOverall(a)).map(p => p.playerId), ...(picks ? [`${picks} pick${picks === 1 ? '' : 's'}`] : [])].slice(0, 4);
  const lastReaction: TradeReaction = { season, with: withTeams, got: names(got, picksIn), gave: names(gave, picksOut), n: earlier + (notable ? 1 : 0),
    fans, room, owner };
  if (!counts || (!fansDelta && !roomDelta && !ownerDelta)) return { league, extras: { ...extras, lastReaction } };
  const press = pressState(league), mood = { ...press.playerMood };
  if (roomDelta) for (const p of now.seasons) mood[p.playerId] = clamp((mood[p.playerId] ?? 0) + roomDelta, -12, 12);
  return {
    league: { ...league, press: { ...press, fans: clamp(press.fans + fansDelta, 0, 100), playerMood: mood }, ...(office && ownerDelta ? { frontOffice: { ...office, security: clamp(office.security + ownerDelta, 0, 100) } } : {}) },
    extras: { ...extras, lastReaction },
  };
}
