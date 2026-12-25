/// <reference lib="webworker" />
import { autoPlayToDraftAsync, autoPlayToDraft, autoPlayFromDraft, autoPlayStretch, autoPlayPlayoffStep, type AutoPlayHalfSeason, type StretchStop } from '../simulation/autoPlay';
import { simulateRoundPhased, simulateFullRound, type League } from '../simulation/league';
import { EnginePool } from './enginePool';
import { daysBetween } from '../simulation/calendar';
import { compactLeagueLogs } from '../simulation/logPacking';
import type { GMLeagueExtras } from '../simulation/gm';
import type { AwardSettings } from '../components/LeagueSettingsPage';
import { captureUniverseSeason, type UniverseSeason } from '../career/universe';
import { careerMatchups, type CareerMatchup } from '../career/headToHead';
import { simulateCareerRound } from './careerRound';

/*
 * Career Mode's league runs here, half a season at a time: `toDraft` plays the season up to the draft (the career then
 * steps in on the main thread), `fromDraft` runs the draft, free agency and opens the next season, optionally going
 * straight on to the next draft. Story Mode also stops inside the season: `stretch` plays game days up to one of its
 * moments, `playoffs` plays the postseason one matchup at a time.
 */

export type CareerWorkerIn = {
  type: 'toDraft' | 'fromDraft' | 'stretch' | 'playoffs';
  league: League; extras: GMLeagueExtras; seed: number; awardSettings: AwardSettings;
  partial?: AutoPlayHalfSeason; thenToDraft?: boolean; ports?: MessagePort[];
  /** `stretch`: where to stop. */
  stop?: StretchStop;
  /** `playoffs`: the team whose matchup is played (null: to the champion), and whether to stop before a deciding game. */
  teamId?: string | null;
  stopAtDecider?: boolean;
  /** `toDraft`: finish the playoffs already under way instead of starting them over. */
  continueBracket?: boolean;
  /** Aggregate head-to-head stats before the completed season is cleared. */
  careerPlayerId?: string;
  /** Universe also keeps full box scores in its league archive. */
  keepUniverseGames?: boolean;
  /** Use the background regular-season engine for other teams. Null before a player enters the league. */
  backgroundPlayerId?: string | null;
  partnerId?: string;
};
export type CareerWorkerOut =
  | { type: 'progress'; pct: number }
  | { type: 'atDraft'; league: League; extras: GMLeagueExtras; partial: AutoPlayHalfSeason; draftPicks?: { playerId: string; teamId: string }[]; universeSeason?: UniverseSeason; headToHead?: CareerMatchup[] }
  | { type: 'inSeason'; league: League; extras: GMLeagueExtras; draftPicks: { playerId: string; teamId: string }[] }
  | { type: 'stretched'; league: League; extras: GMLeagueExtras }
  | { type: 'error'; message: string };

const post = (m: CareerWorkerOut) => (self as unknown as Worker).postMessage(m);

self.onmessage = async (e: MessageEvent<CareerWorkerIn>) => {
  const msg = e.data;
  const pool = msg.ports?.length ? new EnginePool(msg.ports) : null;
  try {
    let league = msg.league, extras = msg.extras;
    const background = msg.backgroundPlayerId;
    const runRound = (l: League, seed: number) => background !== undefined ? simulateCareerRound(l, seed, background, false, false, msg.partnerId)
      : pool ? simulateRoundPhased(l, seed, inputs => pool.run(inputs, false)) : Promise.resolve(simulateFullRound(l, seed));
    let draftPicks: { playerId: string; teamId: string }[] | undefined;
    if (msg.type === 'stretch' || msg.type === 'playoffs') {
      const games = league.schedule.length, before = league.schedule.filter(g => g.played).length;
      let last = -1;
      const round = async (l: League, seed: number) => {
        const next = await runRound(l, seed);
        const start = msg.league.calendarDate, target = msg.stop?.untilDate, now = next.calendarDate;
        const pct = start && target && now
          ? Math.max(0, Math.min(100, Math.round(daysBetween(start, now) / Math.max(1, daysBetween(start, target)) * 100)))
          : Math.round((next.schedule.filter(g => g.played).length - before) / Math.max(1, games - before) * 100);
        if (pct !== last) { last = pct; post({ type: 'progress', pct }); }
        return next;
      };
      const out = msg.type === 'stretch'
        ? await autoPlayStretch(league, extras, msg.stop!, msg.awardSettings, msg.seed, round)
        : { league: autoPlayPlayoffStep(league, msg.teamId ?? null, msg.seed, !!msg.stopAtDecider), extras };
      post({ type: 'stretched', league: compactLeagueLogs(out.league), extras: out.extras });
      return;
    }
    if (msg.type === 'fromDraft') {
      const done = autoPlayFromDraft(league, extras, null, msg.seed, msg.partial!);
      league = compactLeagueLogs(done.league); extras = done.extras; draftPicks = done.draftPicks;
      if (!msg.thenToDraft) { post({ type: 'inSeason', league, extras, draftPicks }); return; }
    }
    const total = Math.max(1, league.schedule.length);
    let lastPct = -1;
    const round = async (l: League, seed: number) => {
      const next = await runRound(l, seed);
      const pct = Math.round(next.schedule.filter(g => g.played).length / total * 100);
      if (pct !== lastPct) { lastPct = pct; post({ type: 'progress', pct }); }
      return next;
    };
    const seed = msg.seed + 1;
    const playerId = msg.careerPlayerId;
    let universeSeason: UniverseSeason | undefined;
    let headToHead: CareerMatchup[] | undefined;
    const captureSeason = playerId ? (played: League) => {
      const season = captureUniverseSeason(played, playerId);
      headToHead = careerMatchups(season.games, playerId);
      if (msg.keepUniverseGames) universeSeason = season;
    } : undefined;
    const half = pool || background !== undefined || msg.continueBracket
      ? await autoPlayToDraftAsync(league, extras, null, msg.awardSettings, seed, round, msg.continueBracket, captureSeason)
      : autoPlayToDraft(league, extras, null, msg.awardSettings, seed, captureSeason);
    post({ type: 'atDraft', league: compactLeagueLogs(half.league), extras: half.extras, partial: half.partial, draftPicks, universeSeason, headToHead });
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  } finally {
    pool?.close();
  }
};
