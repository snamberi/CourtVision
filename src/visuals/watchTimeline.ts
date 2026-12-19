import type { GameResult, PossessionLogEntry } from '../simulation/boxscore';
import { replayDuration, type CourtFrame } from '../simulation/courtMotion';
import { playbackClock, playbackScore } from '../simulation/gamePlayback';

export interface BreakInPlay {
  timeout?: string;
  entering: string[];
  leaving: string[];
}

export interface ReplaySegment {
  start: number;
  duration: number;
  stoppage: number;
  change?: BreakInPlay;
}

/** Only recorded timeouts and actual changes in personnel get a cutaway.
 * Keep cursor values in possession units for bookmarks, coaching and older clips. */
export function watchTimeline(log: PossessionLogEntry[]): ReplaySegment[] {
  let elapsed = 0;
  return log.map((e, i) => {
    const prev = log[i - 1];
    const timeout = e.events.find(ev => ev.endsWith(' timeout'))?.slice(0, -8);
    const old = prev ? [...prev.onCourtHome, ...prev.onCourtAway] : [];
    const current = [...e.onCourtHome, ...e.onCourtAway];
    const entering = prev ? current.filter(id => !old.includes(id)) : [];
    const leaving = old.filter(id => !current.includes(id));
    const stoppage = timeout ? 2400 : entering.length ? 1450 : 0;
    const duration = replayDuration(e) + stoppage;
    const start = elapsed;
    elapsed += duration;
    return { start, duration, stoppage, change: stoppage ? { timeout, entering, leaving } : undefined };
  });
}

export function sampleSegment(segment: ReplaySegment | undefined, fraction: number) {
  if (!segment) return { elapsed: 0, progress: 1, cutaway: undefined };
  const { start, duration, stoppage, change } = segment;
  const time = fraction * duration;
  return {
    elapsed: start + time,
    progress: Math.max(0, Math.min(1, (time - stoppage) / (duration - stoppage))),
    cutaway: change && time < stoppage ? { ...change, t: time / stoppage } : undefined,
  };
}

export type Cutaway = NonNullable<ReturnType<typeof sampleSegment>['cutaway']>;

/** Carry remaining wall time through possession boundaries, including accelerated playback. */
export function advanceCursor(segments: ReplaySegment[], cursor: number, milliseconds: number) {
  let next = cursor;
  while (milliseconds > 0 && next < segments.length) {
    const index = Math.floor(next);
    const { duration } = segments[index];
    const left = (index + 1 - next) * duration;
    if (milliseconds < left) return next + milliseconds / duration;
    next = index + 1;
    milliseconds -= left;
  }
  return next;
}

/** The revealed points can only move towards the recorded score for this entry.
 * A made field goal and each subsequent free throw appear separately. */
export function broadcastScore(game: GameResult, index: number, frame: CourtFrame | null, finished: boolean) {
  const entry = game.possessionLog[index];
  if (finished || !entry) return playbackScore(game, game.possessionLog.length);
  const before = playbackScore(game, index);
  const points = Math.max(0, frame?.pointsRevealed ?? 0);
  if (entry.offenseTeamId === game.homeTeamId) {
    return { home: Math.min(before.home + points, entry.homeScoreAfter), away: before.away };
  }
  return { home: before.home, away: Math.min(before.away + points, entry.awayScoreAfter) };
}

export function broadcastClocks(game: GameResult, index: number, frame: CourtFrame | null, progress: number, stopped: boolean) {
  const e = game.possessionLog[index];
  const next = game.possessionLog[index + 1];
  const fraction = frame?.clockProgress ?? progress;
  const clock = playbackClock(game, index, fraction);
  const limit = Math.min(game.shotClockSeconds ?? 24, e?.secondChance ? 14 : Infinity);
  if (!e || stopped || limit === 0 || frame?.shotClockStopped || e.clockSeconds < limit) return { clock, shotClock: undefined };
  const duration = e.durationSeconds ?? (next?.quarter === e.quarter ? Math.max(0, e.clockSeconds - next.clockSeconds) : e.clockSeconds);
  return { clock, shotClock: Math.max(0, Math.ceil(limit - duration * fraction)) };
}
