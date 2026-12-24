import type { Delivery } from '../relics/deliveries';
import { weekStart } from '../retention/week';

/*
 * Community events: play one weekly board during one week, and once enough registered players have, everyone who took
 * part is paid.
 *
 * An event is one row (public.community_events). Taking part writes nothing new: it is the player's own row on the
 * weekly board, which exists anyway, and the count is the number of players on that board. The reward is a receipt in
 * the player's vault, worked out by the server at sync, so it adds no rows either.
 */

/** The boards an event can use, by the name a player knows. */
export const EVENT_BOARDS = {
  hunt: 'Weekly Hunt', rebuild: 'Rebuild of the Week', career: 'Career of the Week',
  guess: 'Guess the Player', hilo: 'Higher or Lower', bracket: 'Bracket Challenge',
} as const;
export type EventBoard = keyof typeof EVENT_BOARDS;

export interface CommunityEvent { id: number; title: string; board: EventBoard; week: string; goal: number; coins: number; spins: number; lucky: number; gems: number }

/** How long after its week an event still pays players who took part but hadn't come back yet. */
export const EVENT_CLAIM_DAYS = 14;
const DAY = 86_400_000;
/** Monday 00:00 UTC to the next Monday. */
export function eventWindow(week: string): { from: Date; to: Date; claimBy: Date } | null {
  const from = weekStart(week);
  if (!from) return null;
  const to = new Date(from.getTime() + 7 * DAY);
  return { from, to, claimBy: new Date(to.getTime() + EVENT_CLAIM_DAYS * DAY) };
}

const amount = (v: unknown, max: number) => { const n = Number(v); return Number.isSafeInteger(n) && n >= 0 && n <= max ? n : 0; };
/** One row of community_events, or null when it doesn't look right. */
export function readEvent(row: unknown): CommunityEvent | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const id = Number(r.id), goal = Number(r.goal);
  if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(goal) || goal < 1 || typeof r.title !== 'string' || typeof r.week !== 'string') return null;
  if (typeof r.board !== 'string' || !Object.hasOwn(EVENT_BOARDS, r.board) || !eventWindow(r.week)) return null;
  return { id, title: r.title.slice(0, 60), board: r.board as EventBoard, week: r.week, goal, coins: amount(r.coins, 100_000), spins: amount(r.spins, 100), lucky: amount(r.lucky, 100), gems: amount(r.gems, 1000) };
}

export const eventReceiptId = (e: Pick<CommunityEvent, 'id'>) => `event:${e.id}`;
export const eventReceipt = (e: CommunityEvent): Delivery =>
  ({ id: eventReceiptId(e), coins: e.coins, spins: e.spins, lucky: e.lucky, gems: e.gems, items: [], cosmetics: [], label: `Community event · ${e.title}` });
/** The event has begun and still pays. */
export function eventPays(e: CommunityEvent, now: Date): boolean {
  const w = eventWindow(e.week);
  return !!w && now >= w.from && now < w.claimBy;
}
