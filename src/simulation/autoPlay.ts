import { finishDevelopment } from './developmentCheckpoint';
import { withSeasonPreview } from './seasonPreview';
import { assignHoldouts } from './holdouts';
import { applyHistoricalRosters } from '../history/realRollover';
import { runWorldGamesIfDue, resolvePending } from '../worldGames/league';
import { signingDecision } from './freeAgentDecision';
import { ensureUpcomingDraftClass } from './draftSeason';
import { manageCoachRosters } from './coachRosters';
import { lockAllStarVoting, currentAllStarWeekend } from './allStarVoting';
import type { League } from './league';
import { simulateRemainingSeason, simulateRemainingSeasonHeadless, simulateFullRound, isAllStarBreakPending, teamGamesPlayed } from './league';
import { simulateFullPlayoffs, autoGeneratePlayoffBracket, simulatePlayoffGameDay, currentMatchup, type PlayoffBracket } from './playoffs';
import { awardOptions as optionsFrom, computeSeasonAwards, finalsMVPLine, type AwardSettings, type SeasonAwards } from './awards';
import {
  beginNewSeasonRoster, finalizeNewSeasonSchedule, type ChampionshipInfo,
} from './seasonTransition';
import {
  simulateAllStarGame, simulateRisingStars, withoutLog, computeAllStarGameMVP, simulateThreePointContest, simulateDunkContest, pickContestEntrants,
} from './allStarGame';
import { RNG } from './engine/rng';
import {
  type GMLeagueExtras, signingRoom, signFreeAgent, computeTradeValue, hasRosterRoom,
} from './gm';
import { runFreeAgencyAI, runLeagueAIPass, simEntireDraft, weakestPositions } from './aiGM';
import { primaryPosition } from './teamStatus';
import { followNow } from './godTools';

export interface AutoPlaySeasonSummary {
  season: string;
  championTeamName: string | null;
  mvpPlayerId: string | null;
  allStarGameMVPPlayerId: string | null;
  threePointChampionId: string | null;
  dunkChampionId: string | null;
  controlledTeamDraftPicks: string[];
  controlledTeamSignings: string[];
}

/** Auto-completes the forced All-Star Weekend (3pt contest, dunk contest, the game itself) using the same simulation the manual page uses, so Auto Play doesn't get permanently stuck at the break. */
export function autoRunAllStarWeekend(league: League, awardSettings: AwardSettings, seed: number, headless = false): {
  league: League;
  mvpPlayerId: string | null;
  threePointChampionId: string | null;
  dunkChampionId: string | null;
} {
  league = lockAllStarVoting(league, optionsFrom(awardSettings).allStarCount);
  const existing = currentAllStarWeekend(league);
  const awards = computeSeasonAwards(league, optionsFrom(awardSettings));

  const threeEntrants = pickContestEntrants(league, 8, (s) => s.attributes.offense.threePoint);
  const threeRng = new RNG(seed + 1);
  const threePoint = existing.threePoint ?? simulateThreePointContest(
    threeEntrants.map((s) => ({ playerId: s.playerId, threePoint: s.attributes.offense.threePoint })),
    () => threeRng.next(),
  );

  const dunkEntrants = pickContestEntrants(league, 8, (s) => s.attributes.physical.vertical * 0.4 + s.attributes.physical.agility * 0.3 + s.attributes.offense.finishing * 0.3);
  const dunkRng = new RNG(seed + 2);
  const dunk = existing.dunk ?? simulateDunkContest(
    dunkEntrants.map((s) => ({ playerId: s.playerId, vertical: s.attributes.physical.vertical, agility: s.attributes.physical.agility, finishing: s.attributes.offense.finishing })),
    () => dunkRng.next(),
  );

  const risingStars = existing.risingStars ?? withoutLog(simulateRisingStars(league, seed + 4, headless));
  const risingStarsMvp = existing.risingStarsMvp ?? (risingStars ? computeAllStarGameMVP(risingStars) : null);
  const gameResult = existing.gameResult ?? simulateAllStarGame(league, awards, seed + 3, headless);
  const mvp = gameResult ? computeAllStarGameMVP(gameResult) : null;

  return {
    league: {
      ...league,
      seasonPhase: 'regular_season',
      allStarWeekend: {
        ...existing, threePoint, dunk, gameSkipped: !gameResult,
        season: league.season ?? '',
        completed: true,
        gameResult: gameResult ?? undefined,
        mvp: mvp ?? undefined,
        threePointChampionId: threePoint.winner,
        dunkChampionId: dunk.winner,
        ...(risingStars ? { risingStars } : {}),
        ...(risingStarsMvp ? { risingStarsMvp } : {}),
      },
    },
    mvpPlayerId: mvp?.playerId ?? null,
    threePointChampionId: threePoint.winner,
    dunkChampionId: dunk.winner,
  };
}

/** Signs free agents for the CONTROLLED team specifically (runFreeAgencyAI deliberately skips it, since normally a human manages it) - same best-fit-by-need heuristic as the AI, so Auto Play doesn't leave your own roster half-empty. */
export function autoSignForControlledTeam(
  league: League, extras: GMLeagueExtras, controlledTeamId: string, targetRosterSize: number, seed: number,
): { league: League; extras: GMLeagueExtras; signings: string[] } {
  const rng = new RNG(seed);
  // Auto Play runs your team too, so your coach keeps it inside the limits as well (games play either way).
  const ready = manageCoachRosters(league, extras);
  let currentLeague = ready.league;
  let currentExtras = ready.extras;
  const signings: string[] = [];

  for (let i = 0; i < 15; i++) {
    const team = currentLeague.teams.find((t) => t.teamId === controlledTeamId);
    if (!team || team.seasons.length >= targetRosterSize || !hasRosterRoom(team, currentExtras.capSettings)) break;
    if (currentExtras.freeAgents.length === 0) break;
    const space = signingRoom(currentExtras.contracts, team, currentExtras.capSettings);
    if (currentExtras.capSettings.enforceCapOnTrades && space <= 0) break;

    const need = weakestPositions(team);
    const ranked = [...currentExtras.freeAgents].sort((a, b) => {
      const scoreA = computeTradeValue(a) + (need.includes(primaryPosition(a)) ? 8 : 0);
      const scoreB = computeTradeValue(b) + (need.includes(primaryPosition(b)) ? 8 : 0);
      return scoreB - scoreA;
    });
    // Your team plays by the same rules as everyone else: the player has to accept and the deal has to fit.
    const years = 1 + rng.nextInt(3);
    let best: (typeof ranked)[number] | undefined, annualSalary = 0;
    for (const candidate of ranked) {
      const quote = signingDecision(currentLeague, currentExtras, candidate, controlledTeamId);
      if (quote.refuses) continue;
      const salary = Math.max(quote.required, Math.max(1_500_000, Math.min(Math.round(computeTradeValue(candidate) * 250_000), Math.max(2_000_000, space))));
      if (signingDecision(currentLeague, currentExtras, candidate, controlledTeamId, { annualSalary: salary, yearsRemaining: years }).accepted) { best = candidate; annualSalary = salary; break; }
    }
    if (!best) break;
    const { league: nextLeague, extras: nextExtras } = signFreeAgent(currentLeague, currentExtras, best.playerId, controlledTeamId, {
      annualSalary, yearsRemaining: years, playerOption: false, teamOption: false,
    });
    if (nextLeague === currentLeague && nextExtras === currentExtras) break; // signing didn't go through, stop rather than loop
    currentLeague = nextLeague;
    currentExtras = nextExtras;
    signings.push(best.playerId);
  }

  return { league: currentLeague, extras: currentExtras, signings };
}

/**
 * Plays out exactly one full season end-to-end: finishes the regular season (auto-completing the
 * forced All-Star Weekend along the way), simulates the playoffs to a champion, ages/retires
 * players and archives awards into franchise history, runs the entire draft (every team,
 * including yours, drafts best-player-available), then free agency (AI teams via the existing
 * logic, your team via a matching best-fit-by-need heuristic), and finally opens the next regular
 * season's schedule. This is the one building block Auto Play repeats N times.
 */
export function autoPlayOneSeason(
  league: League, extras: GMLeagueExtras, controlledTeamId: string | null, awardSettings: AwardSettings, seed: number,
): { league: League; extras: GMLeagueExtras; summary: AutoPlaySeasonSummary } {
  const weekend: AllStarOutcome = { allStarGameMVPPlayerId: null, threePointChampionId: null, dunkChampionId: null };
  let currentLeague = withoutDeadlineStop(league);
  let currentExtras = extras;
  // 1. Regular season, auto-completing the forced All-Star break as many times as it's hit (once, in practice), with
  // the league's front offices at work between stretches of games.
  for (let guard = 0; guard < 5; guard++) {
    for (;;) {
      // Up to AI_PASS_EVERY_ROUNDS game days, stopping at the All-Star break or the end of the schedule.
      let played = 0;
      while (played < AI_PASS_EVERY_ROUNDS && currentLeague.schedule.some((g) => !g.played)) {
        const next = simulateFullRound(currentLeague, seed);
        if (next === currentLeague) break; // blocked (All-Star break pending)
        currentLeague = next; played++;
      }
      if (!played) break;
      ({ league: currentLeague, extras: currentExtras } = seasonAIPass(currentLeague, currentExtras, controlledTeamId, seed));
    }
    if (!isAllStarBreakPending(currentLeague)) break;
    currentLeague = playAllStarBreak(currentLeague, awardSettings, seed, guard, weekend);
  }
  return finishAutoSeason(currentLeague, currentExtras, controlledTeamId, awardSettings, seed, weekend);
}

/**
 * The same season as `autoPlayOneSeason`, with each game day run by `simulateRound` (engine workers in parallel,
 * see simulateRoundPhased). Results are identical.
 */
export async function autoPlayOneSeasonAsync(
  league: League, extras: GMLeagueExtras, controlledTeamId: string | null, awardSettings: AwardSettings, seed: number,
  simulateRound: (league: League, seedBase: number) => Promise<League>,
): Promise<{ league: League; extras: GMLeagueExtras; summary: AutoPlaySeasonSummary }> {
  const weekend: AllStarOutcome = { allStarGameMVPPlayerId: null, threePointChampionId: null, dunkChampionId: null };
  let currentLeague = withoutDeadlineStop(league);
  let currentExtras = extras;
  for (let guard = 0; guard < 5; guard++) {
    for (;;) {
      // The same stretches as autoPlayOneSeason, so both end the season in exactly the same state.
      let played = 0;
      while (played < AI_PASS_EVERY_ROUNDS && currentLeague.schedule.some((g) => !g.played)) {
        const next = await simulateRound(currentLeague, seed);
        if (next === currentLeague) break; // blocked (All-Star break pending)
        currentLeague = next; played++;
      }
      if (!played) break;
      ({ league: currentLeague, extras: currentExtras } = seasonAIPass(currentLeague, currentExtras, controlledTeamId, seed));
    }
    if (!isAllStarBreakPending(currentLeague)) break;
    currentLeague = playAllStarBreak(currentLeague, awardSettings, seed, guard, weekend);
  }
  return finishAutoSeason(currentLeague, currentExtras, controlledTeamId, awardSettings, seed, weekend);
}

/** How often (in game days) Auto Play lets the front offices work, as playing the season week by week does. */
const AI_PASS_EVERY_ROUNDS = 10;
/**
 * The in-season AI pass during Auto Play (trades, the coaching carousel, morale, real deadline moves in historical
 * leagues). Nobody is at the desk to answer a trade offer, so your inbox is left as it was.
 */
function seasonAIPass(league: League, extras: GMLeagueExtras, controlledTeamId: string | null, seed: number): { league: League; extras: GMLeagueExtras } {
  const played = league.schedule.filter((g) => g.played).length;
  const pass = runLeagueAIPass(league, extras, controlledTeamId, seed + 500 + played);
  return { league: pass.league, extras: { ...pass.extras, pendingTradeOffers: extras.pendingTradeOffers } };
}

/** Auto Play doesn't stop for Trade Deadline Day: a day that hasn't finished is dropped and the deadline passes on the calendar. */
function withoutDeadlineStop(league: League): League {
  if (!league.deadlineDay || league.deadlineDay.status === 'closed') return league;
  const { deadlineDay: _skipped, ...rest } = league;
  return rest;
}

interface AllStarOutcome { allStarGameMVPPlayerId: string | null; threePointChampionId: string | null; dunkChampionId: string | null }
function playAllStarBreak(league: League, awardSettings: AwardSettings, seed: number, guard: number, into: AllStarOutcome, headless = false): League {
  const asg = autoRunAllStarWeekend(league, awardSettings, seed + 90_000 + guard, headless);
  into.allStarGameMVPPlayerId = asg.mvpPlayerId;
  into.threePointChampionId = asg.threePointChampionId;
  into.dunkChampionId = asg.dunkChampionId;
  return asg.league;
}

/** Everything after the regular season: playoffs, awards, rollover, draft, free agency and the new schedule. */
function finishAutoSeason(
  league: League, extras: GMLeagueExtras, controlledTeamId: string | null, awardSettings: AwardSettings, seed: number, weekend: AllStarOutcome,
): { league: League; extras: GMLeagueExtras; summary: AutoPlaySeasonSummary } {
  const half = seasonToDraft(league, extras, controlledTeamId, awardSettings, seed, weekend);
  return seasonFromDraft(half.league, half.extras, half.controlledTeamId, seed, half.partial);
}

/** What the first half of an Auto Play season found out, for the summary the second half returns. */
export interface AutoPlayHalfSeason {
  season: string; championTeamName: string | null; mvpPlayerId: string | null;
  allStarGameMVPPlayerId: string | null; threePointChampionId: string | null; dunkChampionId: string | null;
}

/**
 * The first half of an Auto Play season, stopping just before the draft: the regular season (All-Star break included),
 * the playoffs, awards and the rollover into the new season. Career Mode steps in here (its player joins the draft
 * class, trains, picks his next team) and then calls `autoPlayFromDraft`.
 */
export function autoPlayToDraft(league: League, extras: GMLeagueExtras, controlledTeamId: string | null, awardSettings: AwardSettings, seed: number,
  onCompletedSeason?: (league: League) => void, headless = false, compact = false) {
  const regular = playAutoRegularSeason(league, awardSettings, seed, headless, compact);
  return finishAutoRegularToDraft(regular, extras, controlledTeamId, awardSettings, seed, onCompletedSeason, headless, compact);
}

/** The regular-season portion of Career Auto Play, also used by standalone season hunts. */
export function playAutoRegularSeason(league: League, awardSettings: AwardSettings, seed: number, headless = false,
  compact = false, stop?: (league: League) => boolean) {
  const weekend: AllStarOutcome = { allStarGameMVPPlayerId: null, threePointChampionId: null, dunkChampionId: null };
  let currentLeague = withoutDeadlineStop(league);
  for (let guard = 0; guard < 5; guard++) {
    currentLeague = headless ? simulateRemainingSeasonHeadless(currentLeague, seed, compact, stop) : simulateRemainingSeason(currentLeague, seed);
    if (stop?.(currentLeague)) break;
    if (!isAllStarBreakPending(currentLeague)) break;
    currentLeague = playAllStarBreak(currentLeague, awardSettings, seed, guard, weekend, compact);
  }
  return { league: currentLeague, weekend };
}

/** Advance the same regular-season calendar with a supplied game-day engine. */
export async function playAutoRegularSeasonAsync(league: League, awardSettings: AwardSettings, seed: number,
  simulateRound: (league: League, seedBase: number) => Promise<League>, stop?: (league: League) => boolean, compact = false) {
  const weekend: AllStarOutcome = { allStarGameMVPPlayerId: null, threePointChampionId: null, dunkChampionId: null };
  let currentLeague = withoutDeadlineStop(league);
  for (let guard = 0; guard < 5; guard++) {
    while (currentLeague.schedule.some((g) => !g.played)) {
      const next = await simulateRound(currentLeague, seed);
      if (next === currentLeague) break;
      currentLeague = next;
      if (stop?.(currentLeague)) return { league: currentLeague, weekend };
    }
    if (!isAllStarBreakPending(currentLeague)) break;
    currentLeague = playAllStarBreak(currentLeague, awardSettings, seed, guard, weekend, compact);
  }
  return { league: currentLeague, weekend };
}

export function finishAutoRegularToDraft(regular: { league: League; weekend: AllStarOutcome }, extras: GMLeagueExtras,
  controlledTeamId: string | null, awardSettings: AwardSettings, seed: number,
  onCompletedSeason?: (league: League) => void, headless = false, compact = false) {
  return seasonToDraft(regular.league, extras, controlledTeamId, awardSettings, seed, regular.weekend, undefined, onCompletedSeason, headless, compact);
}

/** `autoPlayToDraft` with each game day run by `simulateRound` (engine workers in parallel). */
export async function autoPlayToDraftAsync(league: League, extras: GMLeagueExtras, controlledTeamId: string | null, awardSettings: AwardSettings, seed: number,
  simulateRound: (league: League, seedBase: number) => Promise<League>,
  /** Story Mode: the playoffs already under way on `league.playoffBracket` are finished instead of started over. */
  continueBracket = false, onCompletedSeason?: (league: League) => void, headlessPlayoffs = false) {
  if (continueBracket && league.playoffBracket && !league.schedule.some((g) => !g.played)) {
    const none: AllStarOutcome = { allStarGameMVPPlayerId: null, threePointChampionId: null, dunkChampionId: null };
    return seasonToDraft({ ...league, playoffBracket: undefined }, extras, controlledTeamId, awardSettings, seed, none, league.playoffBracket, onCompletedSeason);
  }
  const regular = await playAutoRegularSeasonAsync(league, awardSettings, seed, simulateRound);
  return finishAutoRegularToDraft(regular, extras, controlledTeamId, awardSettings, seed, onCompletedSeason, headlessPlayoffs);
}

/** Where a stretch of the regular season stops (Story Mode's moments): a team's game count, the All-Star break, or the end. */
export interface StretchStop {
  /** The team whose games are counted. */
  teamId: string;
  /** Stop once the team has played this many games (Infinity: play to the All-Star break or the end of the season). */
  games: number;
  untilDate?: string;
  /** At the All-Star break: play the weekend, then stop. */
  allStar?: boolean;
}

/**
 * Plays the regular season game day by game day until `stop`: the team has played `stop.games` games, or the schedule
 * is done, or the All-Star break is reached (a weekend already due is played first; with `stop.allStar` the weekend at
 * the break is played and the stretch stops there). The front offices work every ten game days, as Auto Play does.
 */
export async function autoPlayStretch(league: League, extras: GMLeagueExtras, stop: StretchStop, awardSettings: AwardSettings, seed: number,
  simulateRound: (league: League, seedBase: number) => Promise<League>): Promise<{ league: League; extras: GMLeagueExtras }> {
  let currentLeague = withoutDeadlineStop(league);
  let currentExtras = extras;
  const weekend: AllStarOutcome = { allStarGameMVPPlayerId: null, threePointChampionId: null, dunkChampionId: null };
  if (isAllStarBreakPending(currentLeague) && !stop.allStar) currentLeague = playAllStarBreak(currentLeague, awardSettings, seed, 0, weekend);
  let sincePass = 0;
  while (currentLeague.schedule.some((g) => !g.played) && teamGamesPlayed(currentLeague, stop.teamId) < stop.games
      && (!stop.untilDate || !currentLeague.calendarDate || currentLeague.calendarDate < stop.untilDate)) {
    const next = await simulateRound(withoutDeadlineStop(currentLeague), seed);
    if (next === currentLeague || !isProgress(currentLeague, next)) {
      if (!isAllStarBreakPending(currentLeague)) break;
      currentLeague = playAllStarBreak(currentLeague, awardSettings, seed, 0, weekend);
      if (stop.allStar) break;
      continue;
    }
    currentLeague = next;
    if (++sincePass >= AI_PASS_EVERY_ROUNDS) { sincePass = 0; ({ league: currentLeague, extras: currentExtras } = seasonAIPass(currentLeague, currentExtras, null, seed)); }
  }
  if (stop.allStar && isAllStarBreakPending(currentLeague)) currentLeague = playAllStarBreak(currentLeague, awardSettings, seed, 0, weekend);
  return { league: currentLeague, extras: currentExtras };
}
const isProgress = (before: League, after: League) => after.schedule.some((g, i) => g.played && !before.schedule[i]?.played);

/**
 * Story Mode's playoffs: plays postseason game days (drawing the bracket on the first call) until `teamId`'s current
 * matchup (its play-in game or series) is decided, or to the champion when the team is out or `teamId` is null. With
 * `stopAtDecider`, a series that reaches its deciding game (3-3 in a best-of-seven) stops just before it.
 */
export function autoPlayPlayoffStep(league: League, teamId: string | null, seed: number, stopAtDecider = false): League {
  if (league.schedule.some((g) => !g.played)) return league;
  let bracket = league.playoffBracket ?? autoGeneratePlayoffBracket(league);
  let current: League = { ...league, playoffBracket: bracket };
  const before = teamId ? currentMatchup(bracket, teamId) : null;
  const atDecider = (b: PlayoffBracket) => {
    const sr = before ? b.rounds.flat().find((x) => x.id === before) : undefined;
    return !!sr && !sr.winnerTeamId && sr.teamAWins === sr.gamesToWin - 1 && sr.teamBWins === sr.gamesToWin - 1;
  };
  for (let guard = 0; guard < 400 && !bracket.championTeamId; guard++) {
    if (before && currentMatchup(bracket, teamId!) !== before) break;
    if (stopAtDecider && guard > 0 && atDecider(bracket)) break;
    const step = simulatePlayoffGameDay(bracket, current, seed + 1000);
    if (!step.played.length) break;
    bracket = step.bracket; current = step.league;
  }
  return { ...current, playoffBracket: bracket };
}

/** The second half of an Auto Play season: the draft, free agency and the new schedule. */
export function autoPlayFromDraft(league: League, extras: GMLeagueExtras, controlledTeamId: string | null, seed: number, partial: AutoPlayHalfSeason) {
  return seasonFromDraft(league, extras, controlledTeamId, seed, partial);
}

function seasonToDraft(
  league: League, extras: GMLeagueExtras, controlledTeamId: string | null, awardSettings: AwardSettings, seed: number, weekend: AllStarOutcome,
  /** Playoffs already under way (or finished): they continue from here instead of starting over. */
  existingBracket?: PlayoffBracket | null,
  onCompletedSeason?: (league: League) => void,
  headless = false,
  compact = false,
): { league: League; extras: GMLeagueExtras; controlledTeamId: string | null; partial: AutoPlayHalfSeason } {
  let currentLeague = league;
  let currentExtras = extras;
  const { allStarGameMVPPlayerId, threePointChampionId, dunkChampionId } = weekend;

  // 2. Playoffs.
  const bracket = existingBracket ?? autoGeneratePlayoffBracket(currentLeague);
  const playoffResult = simulateFullPlayoffs(bracket, currentLeague, seed + 1000, headless, compact);
  currentLeague = playoffResult.league;
  const finals = playoffResult.bracket.rounds[playoffResult.bracket.rounds.length - 1]?.[0];
  const fmvp = finals ? finalsMVPLine(finals, currentLeague) : null;
  const championTeam = playoffResult.bracket.championTeamId
    ? currentLeague.teams.find((t) => t.teamId === playoffResult.bracket.championTeamId)
    : null;
  const championship: ChampionshipInfo = {
    teamId: playoffResult.bracket.championTeamId ?? null,
    teamName: championTeam?.name ?? null,
    fmvp: fmvp?.winner ?? null, ...(fmvp?.vote ? { fmvpVote: fmvp.vote } : {}),
  };

  // 3. Season transition: aging, retirements, awards archived to franchise history, fresh draft class.
  onCompletedSeason?.(currentLeague);
  const roster = beginNewSeasonRoster(currentLeague, currentExtras, seed + 7777, optionsFrom(awardSettings), championship);
  const seasonAwards: SeasonAwards = roster.summary.seasonAwards;
  currentLeague = roster.league;
  currentExtras = roster.extras;
  // A fired GM no longer runs the team's draft and free agency.
  if (currentLeague.frontOffice && currentLeague.frontOffice.status !== 'employed') controlledTeamId = null;
  // God mode: your job goes with the player you follow.
  ({ league: currentLeague, teamId: controlledTeamId } = followNow(currentLeague, controlledTeamId));
  return { league: currentLeague, extras: currentExtras, controlledTeamId, partial: {
    season: roster.summary.previousSeason, championTeamName: championTeam?.name ?? null, mvpPlayerId: seasonAwards.mvp?.playerId ?? null,
    allStarGameMVPPlayerId, threePointChampionId, dunkChampionId,
  } };
}

function seasonFromDraft(
  league: League, extras: GMLeagueExtras, controlledTeamId: string | null, seed: number, partial: AutoPlayHalfSeason,
  /** Free-agency days still to run (the full window when omitted; 0 once it is over). */
  faDays?: number,
): { league: League; extras: GMLeagueExtras; summary: AutoPlaySeasonSummary; draftPicks: { playerId: string; teamId: string }[] } {
  let currentLeague = league;
  let currentExtras = extras;

  // 4. Draft - every team, including yours, drafts best-player-available.
  const draftResult = simEntireDraft(currentLeague, currentExtras, currentLeague.settings.coachOnly ? null : controlledTeamId);
  currentLeague = draftResult.league;
  currentExtras = draftResult.extras;
  const controlledTeamDraftPicks = controlledTeamId
    ? draftResult.picks.filter((p) => p.teamId === controlledTeamId).map((p) => p.playerId)
    : [];

  // The World Games, every four summers (the AI plays every country here).
  const games = runWorldGamesIfDue(currentLeague, currentExtras.freeAgents, seed + 31_337, { forceAi: true });
  currentLeague = games.league;
  currentExtras = { ...currentExtras, freeAgents: games.freeAgents };
  // A World Games you were going to coach yourself: nobody is at the desk, so the AI plays it.
  if (currentLeague.worldGames?.pending) {
    const done = resolvePending(currentLeague, currentExtras.freeAgents, seed + 31_337);
    currentLeague = done.league;
    currentExtras = { ...currentExtras, freeAgents: done.freeAgents };
  }

  // 5. Free agency - AI teams via the existing logic, your team via a matching heuristic, for the full window.
  const days = faDays ?? currentLeague.settings.freeAgencyDurationDays ?? 30;
  currentExtras = { ...currentExtras, freeAgencyOpen: true, freeAgencyDaysRemaining: days };
  const controlledTeamSignings: string[] = [];
  for (let day = 0; day < days; day++) {
    const aiResult = runFreeAgencyAI(currentLeague, currentExtras, currentLeague.settings.coachOnly ? null : controlledTeamId, seed + 20_000 + day);
    currentLeague = aiResult.league;
    currentExtras = aiResult.extras;
    if (controlledTeamId && !currentLeague.settings.coachOnly) {
      const mine = autoSignForControlledTeam(currentLeague, currentExtras, controlledTeamId, 13, seed + 30_000 + day);
      currentLeague = mine.league;
      currentExtras = mine.extras;
      controlledTeamSignings.push(...mine.signings);
    }
  }
  currentExtras = { ...currentExtras, freeAgencyOpen: false, freeAgencyDaysRemaining: 0 };
  // Historical rosters: AI teams take the floor with their real rosters for the new season.
  const real = applyHistoricalRosters(currentLeague, currentExtras, controlledTeamId);
  currentLeague = real.league; currentExtras = real.extras;

  // 6. Preseason -> open the fresh regular-season schedule.
  currentLeague = finalizeNewSeasonSchedule({ ...currentLeague, seasonPhase: 'regular_season' });
  currentExtras = { ...currentExtras, freeAgents: currentExtras.freeAgents.map(finishDevelopment) };
  const prepared = manageCoachRosters(currentLeague, currentExtras);
  currentLeague = withSeasonPreview(assignHoldouts(prepared.league, prepared.extras, seed + 41_000));
  currentExtras = prepared.extras;
  // Next summer's class goes on the board for the new season.
  currentExtras = ensureUpcomingDraftClass(currentLeague, currentExtras);

  return {
    league: currentLeague,
    extras: currentExtras,
    summary: { ...partial, controlledTeamDraftPicks, controlledTeamSignings },
    draftPicks: draftResult.picks.map((p) => ({ playerId: p.playerId, teamId: p.teamId })),
  };
}

/**
 * Finishes the season you're in, from wherever it stands, and opens the next one: the rest of the regular season,
 * the playoffs (continuing a bracket already under way), the rollover, the draft, the World Games, free agency and
 * the new schedule. Each step that has already happened is skipped. This is how Auto Play starts from the
 * playoffs or the offseason, where the guided flow would otherwise stop for you at every phase.
 */
export function autoFinishSeason(
  league: League, extras: GMLeagueExtras, controlledTeamId: string | null, awardSettings: AwardSettings, seed: number,
  bracket: PlayoffBracket | null,
): { league: League; extras: GMLeagueExtras; summary: AutoPlaySeasonSummary } {
  const phase = league.seasonPhase ?? 'regular_season';
  if (phase === 'regular_season' || phase === 'all_star') return autoPlayOneSeason(league, extras, controlledTeamId, awardSettings, seed);
  const weekend: AllStarOutcome = { allStarGameMVPPlayerId: null, threePointChampionId: null, dunkChampionId: null };
  if (phase === 'playoffs' || phase === 'awards_recap') {
    const half = seasonToDraft({ ...league, playoffBracket: undefined }, extras, controlledTeamId, awardSettings, seed, weekend, bracket ?? league.playoffBracket ?? null);
    return seasonFromDraft(half.league, half.extras, half.controlledTeamId, seed, half.partial);
  }
  const partial: AutoPlayHalfSeason = { season: league.franchiseHistory?.at(-1)?.season ?? league.season ?? '', championTeamName: null, mvpPlayerId: null, allStarGameMVPPlayerId: null, threePointChampionId: null, dunkChampionId: null };
  const faDays = phase === 'free_agency' ? extras.freeAgencyDaysRemaining ?? 0 : phase === 'preseason' ? 0 : undefined;
  return seasonFromDraft({ ...league, playoffBracket: undefined }, extras, controlledTeamId, seed, partial, faDays);
}
