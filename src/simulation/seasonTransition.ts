import { settleTiers, tierSchedule } from './tiers';
import { yearOff } from './tradeMoney';
import { foldScores } from './scorigami';
import { generateNewsFeed } from './news';
import { archiveDuos50 } from './leagueStories50';
import { syncAwardRecord } from './awardStudio';
import { deferDevelopment, finishDevelopment } from './developmentCheckpoint';
import { gLeagueGrowth, offTwoWay } from './twoWay';
import { catchUpGLeague, gLeagueBonus, gLeagueOf, gLeagueSummer, gLineText } from './gLeague';
import { withRingNight } from './ringNight';
import { seasonEraSettings } from './eraRules';
import { ownerSeasonEnd } from './ownerBox';
import { rollBusinessSeason } from './business';
import { withLegacySons } from './family';
import { dynastySeasonEnd } from './dynasty';
import { gmCareerSeasonEnd } from './gmCareer';
import { retiredData } from './playerDevelopment';
import { enforceSticky, isStuck } from './sticky';
import { lotteryResult, consensusBoard } from './draftNight';
import { extensionTakesOver, markContractYears } from './extensions';
import { archiveRivalries } from './rivalry';
import { setupCup, cupArchive } from './cup';
import { reviewSeason, ensureSeasonGoals, strengthRank, type OwnerReview } from './frontOffice';
import { compactBracket, conferenceSeeds } from './almanac';
import { primaryPosition } from './teamStatus';
import { seasonAdvancedWithStints, regularSeasonContext, type PlayerAdvanced, type SeasonContext } from './advancedStats';
import { seasonStintsFor } from './stints';
import { numberNote } from './jerseys';
import type { PlayoffFinish, TeamSeasonRosterLine, TeamSeasonSummary } from './league';
import { initializeCoaching, teachingQuality, advanceStaffSeason } from './staffManagement';
import { recordOffseasonDevelopment, offseasonTrainingCamp } from './playerDevelopment';
import { applySummerCamp, reportRow, type CampReportRow } from './summerCamp';
import { calculateOverall as staffOverall } from './engine/overall';
import { coachPerformanceModifiers } from './coaching';
import { expenseEffects } from './league';
import type { CareerSeasonRecord, PlayerSeason, SeasonStatTotals, SeasonStint } from './types';
import { emptySeasonStatTotals, emptySeasonMilestones } from './types';
import { newCapYear } from './capConfig';
import type { League, LeagueTeam, RetiredPlayerRecord, FranchiseHistoryRecord } from './league';
import { totalGamesForTeam } from './league';
import { seasonStartDate } from './calendar';
import { driftChemistryForRosterContinuity } from './engine/chemistryEvolution';
import { RNG } from './engine/rng';
import { calculateOverall, calculateFullAttributeOverall } from './engine/overall';
import { developOffseasonPlayer } from './engine/development';
import { breaksLimits } from './engine/limits';
import { keepLockedRatings } from './ratingLocks';
import { gameMinutes } from './gameLength';
import { worldDefOf } from './worldLeagues';
import {
  generateDraftClass, buildTwoRoundDraftOrder, pickDraftClassSize, resolveTradedPicksIntoOrder,
  rollFutureDraftPicksForward, rollOverProtectedPicks, computeAskingSalary, FUTURE_PICK_WINDOW_YEARS, priorTeamId, type GMLeagueExtras, type Contract,
} from './gm';
import { appendHistoryEvent } from './playerHistory';
import { resignVerdict } from './freeAgentDecision';
import { retireLegendJerseys } from './jerseyRetirement';
import { offseasonCarousel } from './coachingCarousel';
import { settleStaffOffers } from './staffPoaching';
import { collectPlayerIds } from './playerIds';
import { computeSeasonAwards, type SeasonAwards, type SeasonAwardsOptions, type AwardVote, type AwardWinner } from './awards';
import type { LeagueRulesSettings } from './leagueRules';
import { followsRealDevelopment, ratingsHeld, LOCKED_KEEPS_PLAYING } from './realDevelopmentGate';
import { applyRealDevelopment, markRealFallback, realCareerContinues, realDevelopmentNote } from '../history/realDevelopment';
import { historicalDraftClass, historicalDebuts } from '../history/realRollover';
import { joinWaiting, setOrderFor, withoutYear } from './playerMaker';

export interface ChampionshipInfo {
  teamId: string | null;
  teamName: string | null;
  fmvp: AwardWinner | null;
  /** The Finals MVP vote, archived with the season. */
  fmvpVote?: AwardVote;
}

/**
 * Advances a season label forward one year. Handles the common "YYYY-YY"
 * format (e.g. "2026-27" -> "2027-28") used throughout this project, a plain
 * 4-digit year ("2026" -> "2027"), and falls back to appending "-next" for
 * anything unrecognized so the pipeline never throws on odd/legacy labels.
 */
export function nextSeasonLabel(label: string | undefined): string {
  if (!label) return '2025';
  const rangeMatch = label.match(/^(\d{4})-(\d{2})$/);
  if (rangeMatch) {
    const startYear = parseInt(rangeMatch[1], 10) + 1;
    const endSuffix = (startYear + 1) % 100;
    return `${startYear}-${endSuffix.toString().padStart(2, '0')}`;
  }
  const yearMatch = label.match(/^(\d{4})$/);
  if (yearMatch) return `${parseInt(yearMatch[1], 10) + 1}`;
  return `${label}-next`;
}

/** Retirement odds increase sharply past a player's peak age, moderated by how good they still are. Tunable via League Settings' retirementAgeShiftYears/earlyRetirementChance/forcedRetirementChance. */
/**
 * Carries unsigned free agents into the new season exactly like rostered players: whatever they played is archived to
 * their career, current totals reset, they age and develop (no team, so no facilities or coaching boost), and they can
 * retire. Fringe players who can't find a team for a while leave the league so the pool doesn't grow forever.
 * Idempotent: a player already labelled with the new season is left alone. Uses its own random stream so the rest of
 * the rollover stays seeded exactly as before.
 */
export function rollFreeAgentsForward(league: League, freeAgents: PlayerSeason[], previousSeason: string, newSeason: string, seed: number,
  advanced: Map<string, PlayerAdvanced> = new Map(), stintSplits: Map<string, SeasonStint[]> = new Map()): { freeAgents: PlayerSeason[]; retired: RetiredPlayerRecord[] } {
  const rng = new RNG(seed + 7_331);
  const out: PlayerSeason[] = [], retired: RetiredPlayerRecord[] = [];
  const teamName = (id: string | null) => (id && league.teams.find(t => t.teamId === id)?.name) || 'Free agent';
  for (const fa of freeAgents) {
    if (fa.season === newSeason) { out.push(fa); continue; }
    const lastTeam = fa.seasonStints?.at(-1)?.teamId ?? priorTeamId(fa);
    const stats = fa.seasonStats;
    const played = (stats?.gamesPlayed ?? 0) > 0 || (fa.playoffStats?.gamesPlayed ?? 0) > 0;
    // The Career timeline records seasons spent entirely unsigned as zero-game years.
    const archived: CareerSeasonRecord | null = played || fa.careerPlayer ? {
      season: fa.season, teamId: played ? lastTeam : null, age: fa.age, overall: calculateOverall(fa), // his own season label (older saves could be a year behind)
      stats: stats ?? emptySeasonStatTotals(), milestones: fa.seasonMilestones ?? emptySeasonMilestones(),
      ...(fa.playoffStats ? { playoffStats: fa.playoffStats } : {}),
      ...(advanced.get(fa.playerId) ? { advanced: advanced.get(fa.playerId) } : {}),
      ...(stintSplits.get(fa.playerId) ? { stints: stintSplits.get(fa.playerId) } : {}),
      ...numberNote(fa),
    } : null;
    // Real Player Development: a real player follows his reference trajectory; everyone else (and real players past
    // their trajectory) develops through Court Vision.
    const realStep = followsRealDevelopment(fa, league) ? applyRealDevelopment(fa, newSeason) : null;
    let developed = realStep ?? developOffseasonPlayer(fa, rng, league.rulesSettings, 0.9, 'balanced', league.settings.sandboxMode && breaksLimits(fa) ? 200 : 100, gameMinutes(league.settings.era));
    if (!realStep && followsRealDevelopment(fa, league)) developed = markRealFallback(developed, newSeason);
    const next: PlayerSeason = { ...deferDevelopment(fa, developed), season: newSeason, seasonStats: undefined, seasonMilestones: undefined, playoffStats: undefined, seasonStints: undefined,
      careerHistory: archived ? [...(fa.careerHistory ?? []), archived] : fa.careerHistory };
    const overall = calculateOverall(next);
    // A real player who really played this season stays in the league while his real career continues, whatever the
    // development setting: real players never vanish early.
    if (realCareerContinues(fa, newSeason)) { out.push(next); continue; }
    const leavesLeague = next.age >= 24 && (overall < 45 ? rng.chance(0.5) : overall < 52 ? rng.chance(0.2) : false);
    if (!isStuck(next) && !next.careerPlayer && (shouldRetire(next, rng, league.rulesSettings, worldDefOf(league)?.leaveAfterAge) || leavesLeague)) {
      retired.push({ playerId: next.playerId, finalTeamId: lastTeam ?? '', finalTeamName: teamName(lastTeam), finalSeason: previousSeason,
        finalAge: next.age, finalOverall: overall, finalSeasonData: retiredData(next) });
      continue;
    }
    out.push(next);
  }
  return { freeAgents: out, retired };
}

export function shouldRetire(next: PlayerSeason, rng: RNG, rules?: LeagueRulesSettings, leaveAfterAge?: number): boolean {
  // Locked ratings (Edit Player): while he is still good, age never retires him.
  if (next.lockRatings && calculateOverall(next) >= LOCKED_KEEPS_PLAYING) return false;
  // College: past the last college age he moves on (graduates or turns pro).
  if (leaveAfterAge != null && next.age > leaveAfterAge) return true;
  const forcedAge = 41 + (rules?.retirementAgeShiftYears ?? 0);
  if (next.age >= forcedAge) return true;
  const rampStartAge = 34 + (rules?.retirementAgeShiftYears ?? 0);
  if (next.age < rampStartAge) return false;
  const overall = calculateOverall(next);
  const yearsPastRampStart = next.age - rampStartAge;
  const baseChance = 0.06 * yearsPastRampStart * yearsPastRampStart;
  const abilityRelief = Math.max(0, overall - 55) * 0.01;
  const earlyRetirementBonus = (rules?.earlyRetirementChance ?? 0) / 100;
  const forcedRetirementBonus = (rules?.forcedRetirementChance ?? 0) / 100;
  const chance = Math.max(0, Math.min(0.97, baseChance - abilityRelief + earlyRetirementBonus + forcedRetirementBonus));
  return rng.chance(chance);
}

/**
 * An AI team re-signs an expiring player it builds around: one of its best five, or anyone 70+, while he is still
 * worth a long look (not old and fading). Rotation players (sixth to eighth best, under 31) stay some of the time too. The player has to be willing (unhappy players and grudges refuse, see
 * resignVerdict) and gets his asking price; the hard cap still applies. Stars stay far more often than role players.
 */
function aiResign(team: LeagueTeam, player: PlayerSeason, rank: number, extras: GMLeagueExtras, contracts: Record<string, Contract>, rng: RNG, league?: League): Contract | null {
  const overall = calculateOverall(player);
  const core = rank < 5 || overall >= 70;
  const rotation = !core && rank < 8 && player.age <= 30;
  if ((!core && !rotation) || (player.age >= 34 && overall < 72) || player.age >= 37) return null;
  const verdict = resignVerdict(extras, player, team.teamId, league);
  if (verdict.refuses) return null;
  const chance = (rotation ? 0.45 : rank < 2 || overall >= 75 ? 0.9 : rank < 5 ? 0.7 : 0.6) * (0.55 + verdict.interest / 160);
  if (rng.next() >= chance) return null;
  const payroll = team.seasons.reduce((n, s) => n + (s.playerId === player.playerId ? 0 : contracts[s.playerId]?.annualSalary ?? 0), 0);
  if (extras.capSettings.hardCapEnabled && payroll + verdict.required > extras.capSettings.salaryCap) return null;
  const years = Math.max(1, Math.min(5, (player.age <= 26 ? 4 : player.age <= 29 ? 3 : player.age <= 32 ? 2 : 1) + (rng.next() < 0.3 ? 1 : 0)));
  return { playerId: player.playerId, teamId: team.teamId, annualSalary: verdict.required, yearsRemaining: years, playerOption: false, teamOption: false };
}

/**
 * Decides what happens to a contract that just hit 0 years remaining:
 *  - a team option is exercised (1-year extension at the same salary) unless the
 *    player has become poor value (low overall, or old and mediocre) - in which
 *    case the team declines and the player hits free agency.
 *  - a player option is declined (player opts out to test free agency) if
 *    they're still good and young enough to expect a better deal elsewhere;
 *    otherwise they opt in and stay for one more year.
 *  - a plain expiring contract (no options) always tests free agency, as before.
 * Options are single-use: once resolved, the resulting 1-year extension carries no option.
 */
export function resolveExpiringContract(contract: Contract, overall: number, age: number, marketSalary = 0): { retained: boolean; extended?: Contract } {
  if (contract.teamOption) {
    const teamDeclines = overall < 50 || (age >= 33 && overall < 65);
    if (teamDeclines) return { retained: false };
    return { retained: true, extended: { ...contract, yearsRemaining: 1, teamOption: false } };
  }
  if (contract.playerOption) {
    // He opts out when he can do clearly better on the open market (or is a young star), and opts in otherwise.
    const playerOptsOut = (overall >= 70 && age <= 29) || (age <= 31 && marketSalary >= contract.annualSalary * 1.15);
    if (playerOptsOut) return { retained: false };
    return { retained: true, extended: { ...contract, yearsRemaining: 1, playerOption: false } };
  }
  return { retained: false };
}

export interface SeasonTransitionSummary {
  previousSeason: string;
  newSeason: string;
  retiredPlayerIds: string[];
  expiredToFreeAgencyIds: string[];
  retainedViaOptionIds: string[];
  newDraftClassSize: number;
  seasonAwards: SeasonAwards;
  totalPlayersAged: number;
  pickProtectionsTriggered: { originalTeamId: string; round: 1 | 2 }[];
  /** The owner's end-of-season review of your front office, and achievements it unlocked. */
  ownerReview?: OwnerReview | null;
  newAchievements?: string[];
}

export interface SeasonTransitionResult {
  league: League;
  extras: GMLeagueExtras;
  summary: SeasonTransitionSummary;
}

/**
 * The roster-side half of the offseason: archives every player's finished
 * seasonStats into `careerHistory` (never overwritten), ages/develops every
 * player one year, retires players who roll badly against age-scaled odds,
 * and resolves every expiring contract's options. Leaves the schedule alone
 * and does NOT reopen free agency - this is the step used right after the
 * season/playoffs recap, before the draft, in the guided season-flow UI.
 * Sets `seasonPhase: 'draft'` and opens the draft window.
 */
export function beginNewSeasonRoster(
  league: League,
  extras: GMLeagueExtras,
  seed = Date.now(),
  awardOptions: SeasonAwardsOptions = {},
  championship: ChampionshipInfo | null = null,
): SeasonTransitionResult {
  league = initializeCoaching(league);
  const rng = new RNG(seed);
  const previousSeason = league.season ?? league.teams[0]?.seasons[0]?.season ?? '2025';
  const newSeason = nextSeasonLabel(previousSeason);
  const seasonAwards = computeSeasonAwards(league, awardOptions);
  const archivedStories = archiveDuos50(league);
  // Advanced stats need this season's team context, which is gone once the schedule rolls over — archive them now.
  const seasonContext = regularSeasonContext(league);
  const { combined: seasonAdvanced, stints: seasonStintSplits } = seasonAdvancedWithStints(league, seasonContext, extras.freeAgents);
  const teamSeasons = buildTeamSeasonSummaries(league, seasonContext, seasonAdvanced, championship?.teamId, extras.freeAgents, seasonStintSplits);
  // The owner reviews the season as it ended, before aging and retirements change the roster.
  const foReview = reviewSeason({ league, extras, teamSeasons, awards: seasonAwards, season: previousSeason, nextSeason: newSeason,
    championTeamId: championship?.teamId ?? null, fmvpId: championship?.fmvp?.playerId ?? null });
  // Where the owner's roster ranked going into the offseason (the GM's report card compares it to the record).
  const ownerExpected = league.owner ? strengthRank(league, league.owner.teamId) : undefined;
  league = offseasonTrainingCamp(league);
  // A cap change filed during the season starts with the new league year, then the cap grows if the league has it grow.
  extras = newCapYear(extras, !!league.settings.sandboxMode);

  const retiredPlayerIds: string[] = [];
  const expiredToFreeAgencyIds: string[] = [];
  const retainedViaOptionIds: string[] = [];
  const freeAgentsFromExpiry: PlayerSeason[] = [];
  const newlyRetired: RetiredPlayerRecord[] = [];
  const contracts = { ...extras.contracts };
  // Coach-only leagues: the AI front office re-signs your players like any other team's.
  const userTeamId = league.settings.coachOnly ? null : league.frontOffice?.teamId ?? league.coachingUserTeamId ?? null;
  // The G League season ends with yours: its last games are played, and what your prospects did there decides their growth.
  league = catchUpGLeague(league, userTeamId, true);
  const affiliate = gLeagueOf(league, userTeamId);
  const resignedIds: string[] = [];
  const camp = userTeamId && league.summerCamp?.teamId === userTeamId && league.summerCamp.season === previousSeason ? league.summerCamp : null;
  const campRows: CampReportRow[] = [];

  const teams: LeagueTeam[] = league.teams.map((team) => {
    const keptSeasons: PlayerSeason[] = [];
    const fullOverallsBeforeAging: number[] = [];
    const rank = new Map([...team.seasons].sort((a, b) => calculateOverall(b) - calculateOverall(a)).map((s, i) => [s.playerId, i] as const));

    for (const season of team.seasons) {
      const overallBeforeAging = calculateOverall(season);
      fullOverallsBeforeAging.push(calculateFullAttributeOverall(season));
      const archived: CareerSeasonRecord = {
        season: season.season,
        teamId: season.teamId,
        age: season.age,
        overall: overallBeforeAging,
        stats: season.seasonStats ?? emptySeasonStatTotals(),
        milestones: season.seasonMilestones ?? emptySeasonMilestones(),
        ...(season.playoffStats ? { playoffStats: season.playoffStats } : {}),
        ...(seasonAdvanced.get(season.playerId) ? { advanced: seasonAdvanced.get(season.playerId) } : {}),
        ...(seasonStintSplits.get(season.playerId) ? { stints: seasonStintSplits.get(season.playerId) } : {}),
        ...numberNote(season),
      };

      const coachDevelopment = coachPerformanceModifiers(team.coachIdentity, team.seasons).development;
      const developmentMultiplier = expenseEffects(team.expenseLevels).developmentMultiplier * (1 + (coachDevelopment - 1) * (league.rulesSettings?.coachingImpact ?? 100) / 100)
        * (1 + (team.business?.arena.practice ?? 0) * 0.02); // a better practice facility
      const realStep = followsRealDevelopment(season, league) ? applyRealDevelopment(season, newSeason) : null;
      let developed = realStep ?? developOffseasonPlayer(season, rng, league.rulesSettings, developmentMultiplier * (1 + (teachingQuality(team, season.training?.plan.coachId) - 1) * (league.rulesSettings?.coachingImpact ?? 100) / 100), team.coach?.trainingFocus, league.settings.sandboxMode && breaksLimits(season) ? 200 : 100, gameMinutes(league.settings.era));
      if (!realStep && followsRealDevelopment(season, league)) developed = markRealFallback(developed, newSeason);
      // Two-way players log real minutes in the G League: young ones grow a little faster than bench riders.
      const down = team.teamId === userTeamId ? affiliate?.lines[season.playerId] : undefined;
      if (!realStep && !ratingsHeld(season, league)) developed = down ? gLeagueSummer(season, developed, gLeagueBonus(down, season.age)) : season.twoWay ? gLeagueGrowth(season, developed) : developed;
      if (down) developed = appendHistoryEvent(developed, 'gleague', `Averaged ${gLineText(down)}`, team.teamId);
      if (team.teamId === userTeamId) {
        // Your summer camp, on top of normal development (real players on Real Player Development follow their real careers).
        const plan = camp?.plans[season.playerId];
        const locked = ratingsHeld(season, league);
        const ran = plan && !locked ? applySummerCamp(developed, plan, `${season.playerId}|${newSeason}`, teachingQuality(team)) : null;
        const campGain = ran ? calculateOverall(ran.player) - calculateOverall(developed) : 0;
        if (ran) developed = keepLockedRatings(season, ran.player);
        campRows.push(reportRow(season, developed, campGain, plan, ran?.note ?? (plan ? '' : 'No summer plan.'), plan && locked ? (season.lockRatings ? 'Ratings locked (Edit Player): summer camp skipped.' : 'Real Player Development: his ratings follow his real career.') : undefined));
      }
      const aged = recordOffseasonDevelopment(season, developed, team, league.calendarDate ?? previousSeason, followsRealDevelopment(season, league) ? realDevelopmentNote(developed, !!realStep) : season.lockRatings ? 'Ratings locked (Edit Player).' : undefined);
      const withHistory: PlayerSeason = {
        ...deferDevelopment(season, aged),
        season: newSeason,
        seasonStats: undefined,
        seasonMilestones: undefined,
        playoffStats: undefined,
        seasonStints: undefined,
        careerHistory: [...(season.careerHistory ?? []), archived],
      };

      if (!isStuck(withHistory) && !withHistory.careerPlayer && !realCareerContinues(season, newSeason) && shouldRetire(withHistory, rng, league.rulesSettings, worldDefOf(league)?.leaveAfterAge)) {
        retiredPlayerIds.push(withHistory.playerId);
        delete contracts[withHistory.playerId];
        newlyRetired.push({
          playerId: withHistory.playerId,
          finalTeamId: team.teamId,
          finalTeamName: team.name,
          finalSeason: previousSeason,
          finalAge: withHistory.age,
          finalOverall: calculateOverall(withHistory),
          finalSeasonData: retiredData(withHistory),
        });
        continue;
      }

      const contract = contracts[withHistory.playerId];
      if (contract) {
        const yearsRemaining = contract.yearsRemaining - 1;
        const extended = yearsRemaining <= 0 ? extensionTakesOver(contract) : null;
        if (extended) {
          // An in-season extension starts now.
          contracts[withHistory.playerId] = extended;
          keptSeasons.push(appendHistoryEvent(withHistory, 'resigned', `Extension begins with ${team.name}: ${extended.yearsRemaining} years, $${(extended.annualSalary / 1e6).toFixed(1)}M a year`, team.teamId));
          continue;
        }
        if (yearsRemaining <= 0 && isStuck(withHistory)) {
          // Stuck players (Sandbox) never hit free agency: the deal rolls over.
          contracts[withHistory.playerId] = { ...contract, yearsRemaining: 2 };
          keptSeasons.push(withHistory);
          continue;
        }
        if (yearsRemaining <= 0) {
          const resolution = resolveExpiringContract(contract, calculateOverall(withHistory), withHistory.age, computeAskingSalary(calculateOverall(withHistory), extras.capSettings));
          if (resolution.retained && resolution.extended) {
            contracts[withHistory.playerId] = resolution.extended;
            retainedViaOptionIds.push(withHistory.playerId);
            keptSeasons.push(withHistory);
            continue;
          }
          // AI teams keep the players they build around (your own team decides in the re-sign phase).
          const extension = team.teamId !== userTeamId ? aiResign(team, withHistory, rank.get(season.playerId) ?? 99, extras, contracts, rng, league) : null;
          if (extension) {
            contracts[withHistory.playerId] = extension;
            resignedIds.push(withHistory.playerId);
            keptSeasons.push(appendHistoryEvent(withHistory, 'resigned', `Re-signed with ${team.name}: ${extension.yearsRemaining} year${extension.yearsRemaining === 1 ? '' : 's'}, $${(extension.annualSalary / 1e6).toFixed(1)}M a year`, team.teamId));
            continue;
          }
          expiredToFreeAgencyIds.push(withHistory.playerId);
          delete contracts[withHistory.playerId];
          freeAgentsFromExpiry.push(appendHistoryEvent({ ...offTwoWay(withHistory), teamId: null }, 'waived', contract.playerOption ? `Opted out of his player option with ${team.name} — entered free agency` : `Contract expired with ${team.name} — entered free agency`, team.teamId));
          continue;
        }
        contracts[withHistory.playerId] = { ...contract, yearsRemaining };
      }

      keptSeasons.push(withHistory);
    }

    const previousOverallAverage = fullOverallsBeforeAging.length > 0
      ? fullOverallsBeforeAging.reduce((a, b) => a + b, 0) / fullOverallsBeforeAging.length
      : team.previousOverallAverage;

    const items = keptSeasons.map(p => `${p.playerId}: OVR ${p.previousOverall?.toFixed(1)} → ${staffOverall(p).toFixed(1)}. ${p.training?.plan.targetRole ?? 'balanced'} role recommended; ${p.training?.project?.status ?? 'no project'}.`);
    const control = { ...team.coachingControl!, lastPracticeDate: undefined, reportBaseline: Object.fromEntries(keptSeasons.map(p=>[p.playerId,staffOverall(p)])), reports: [{date:league.calendarDate??previousSeason,season:previousSeason,kind:'offseason' as const,summary:'Permanent offseason changes. Player development histories retain the full attribute breakdown.',items},...(team.coachingControl?.reports??[])].slice(0,104) };
    const coachIdentity = team.coachIdentity?.profile ? {...team.coachIdentity,profile:{...team.coachIdentity.profile,developmentHistory:[...team.coachIdentity.profile.developmentHistory,...keptSeasons.map(p=>({playerId:p.playerId,season:previousSeason,before:p.previousOverall??staffOverall(p),after:staffOverall(p)}))]}} : team.coachIdentity;
    return { ...yearOff(team), coachIdentity, coachingControl:control, seasons: keptSeasons, previousOverallAverage, offseasonStartRosterIds: keptSeasons.map((s) => s.playerId) };
  });

  // Unsigned free agents live through the offseason too (they used to stay frozen in last season's age and stats).
  const faResult = rollFreeAgentsForward(league, extras.freeAgents, previousSeason, newSeason, seed, seasonAdvanced, seasonStintSplits);
  retiredPlayerIds.push(...faResult.retired.map(r => r.playerId));
  newlyRetired.push(...faResult.retired);

  const generateClass = () => { const size = pickDraftClassSize(teams.length, rng), seed = Math.floor(rng.next() * 1_000_000); return withLegacySons(generateDraftClass(size, seed, newSeason, collectPlayerIds(league, extras), worldDefOf(league)), { ...league, retiredPlayers: [...(league.retiredPlayers ?? []), ...newlyRetired] }, seed); };
  // Historical leagues: this offseason's real draft class, and real players whose NBA debut is this season.
  let historical = league.historical;
  let draftClass: ReturnType<typeof generateDraftClass>;
  const debutants: PlayerSeason[] = [];
  if (historical) {
    const drafted = historicalDraftClass(historical, newSeason, generateClass);
    // A class you changed in god mode is drafted as you left it.
    draftClass = extras.godDraft?.kept === newSeason && extras.draftClass.length > 0 && extras.draftClass.every(p => p.trueSeason.season === newSeason) ? extras.draftClass : drafted.draftClass;
    const debuts = historicalDebuts(drafted.meta, newSeason, collectPlayerIds(league, extras));
    debutants.push(...debuts.players);
    historical = debuts.meta;
  } else {
    // The class on the board all season (see draftSeason.ts) is the one that gets drafted; generate only if none.
    const scouted = extras.draftClass.length > 0 && extras.draftClass.every(p => p.trueSeason.season === newSeason);
    draftClass = scouted ? extras.draftClass : generateClass();
  }
  draftClass = joinWaiting(league, extras, draftClass, newSeason);
  const keepWorkouts = !historical && draftClass === extras.draftClass;
  const draftYear = parseInt(newSeason.slice(0, 4), 10);
  const drawnOrder = buildTwoRoundDraftOrder(league, Math.floor(rng.next() * 1_000_000), draftYear), setOrder = setOrderFor(league, extras, newSeason);
  const standingsDraftOrder = setOrder ?? drawnOrder; // god mode can set the order itself
  const { order: draftOrder, protectionsTriggered } = resolveTradedPicksIntoOrder(standingsDraftOrder, draftYear, extras.futurePicks ?? []);
  archivedStories.pickRollovers = [...(archivedStories.pickRollovers ?? []), ...protectionsTriggered.flatMap(trigger => {
    const pick=extras.futurePicks?.find(p=>p.year===draftYear && p.round===trigger.round && p.originalTeamId===trigger.originalTeamId);
    if (!pick) return [];
    const next=extras.futurePicks?.find(p=>p.year===draftYear+1 && p.round===trigger.round && p.originalTeamId===trigger.originalTeamId && p.currentOwnerTeamId===trigger.originalTeamId);
    return [{ from:pick.id, to:next?.id, owner:pick.currentOwnerTeamId, note:next?`Protection triggered; obligation rolls to ${draftYear+1}.`:'Protection triggered; the obligation expired.' }];
  })];
  const lottery = setOrder ? undefined : lotteryResult(league, standingsDraftOrder.slice(0, teams.length), newSeason, draftYear);
  const futurePicks = rollFutureDraftPicksForward(rollOverProtectedPicks(extras.futurePicks ?? [], draftYear, protectionsTriggered), teams.map((t) => t.teamId), draftYear, FUTURE_PICK_WINDOW_YEARS);

  const historyRecord: FranchiseHistoryRecord = syncAwardRecord({
    season: previousSeason,
    championTeamId: championship?.teamId ?? null,
    championTeamName: championship?.teamName ?? null,
    championPlayerIds: league.teams.find(t => t.teamId === championship?.teamId)?.seasons.map(s => s.playerId) ?? [],
    mvpPlayerId: seasonAwards.mvp?.playerId ?? null,
    mvpTeamName: seasonAwards.mvp?.teamName ?? null,
    dpoyPlayerId: seasonAwards.dpoy?.playerId ?? null,
    royPlayerId: seasonAwards.roy?.playerId ?? null,
    fmvpPlayerId: championship?.fmvp?.playerId ?? null,
    ...(championship?.fmvp?.teamId && championship.teamId && championship.fmvp.teamId !== championship.teamId ? { fmvpTeamId: championship.fmvp.teamId, fmvpTeamName: championship.fmvp.teamName } : {}),
    ...(championship?.fmvpVote ? { fmvpVote: championship.fmvpVote } : {}),
    allStarGameMVPPlayerId: league.allStarWeekend?.season === previousSeason ? league.allStarWeekend.mvp?.playerId ?? null : null,
    threePointChampionId: league.allStarWeekend?.season === previousSeason ? league.allStarWeekend.threePointChampionId ?? null : null,
    dunkChampionId: league.allStarWeekend?.season === previousSeason ? league.allStarWeekend.dunkChampionId ?? null : null,
    risingStarsMVPPlayerId: league.allStarWeekend?.season === previousSeason ? league.allStarWeekend.risingStarsMvp?.playerId ?? null : null,
    fullAwards: seasonAwards,
    teamSeasons,
    ...(league.cup?.season === previousSeason ? { cup: cupArchive(league.cup) } : {}),
    ...(league.playoffBracket ? { bracket: compactBracket(league.playoffBracket), seeds: conferenceSeeds(league) } : {}),
  }, seasonAwards);

  const legendLeague = retireLegendJerseys({ ...league, teams, franchiseHistory: [...(league.franchiseHistory ?? []), historyRecord] }, newlyRetired, userTeamId, previousSeason).league;
  const nextLeague: League = {
    ...league,
    stories50: archivedStories,
    teams: legendLeague.teams.map(rollBusinessSeason), // one payment made on every arena upgrade
    season: newSeason,
    seasonPhase: 'draft',
    scorigami: foldScores(league),
    playoffBracket: undefined,
    awardRace: undefined, // its honors are in this season's fullAwards now
    cup: undefined, // archived with the season's history record
    newsArchive: generateNewsFeed(foReview ? { ...league, frontOffice: foReview.state } : league, extras, 200),
    ...(foReview ? { frontOffice: foReview.state, ...(foReview.state.status !== 'employed' ? { coachingUserTeamId: null } : {}) } : {}),
    rivalries: archiveRivalries(league),
    retiredPlayers: [...(league.retiredPlayers ?? []), ...newlyRetired],
    summerCamp: undefined,
    ...(userTeamId && campRows.length ? { campReport: { season: newSeason, teamId: userTeamId, rows: campRows.filter(r => !retiredPlayerIds.includes(r.playerId) && !expiredToFreeAgencyIds.includes(r.playerId)).sort((a, b) => (b.after - b.before) - (a.after - a.before)) } } : {}),
    franchiseHistory: [...(league.franchiseHistory ?? []), historyRecord],
    ...(historical ? { historical } : {}),
  };
  const nextExtras: GMLeagueExtras = {
    ...extras,
    contracts,
    freeAgents: [...faResult.freeAgents, ...freeAgentsFromExpiry, ...debutants],
    draftClass,
    draftWorkouts: keepWorkouts ? extras.draftWorkouts ?? {} : {},
    draftOrder,
    ...(extras.godDraft ? { godDraft: withoutYear(extras.godDraft, newSeason, true) } : {}),
    draftQueue: keepWorkouts && extras.draftQueue ? Object.fromEntries(Object.entries(extras.draftQueue).map(([team, queue]) => [team, { ...queue, season: newSeason }])) : undefined,
    draftAssetIds: Object.fromEntries(standingsDraftOrder.map((originalTeam, slot) => [slot, `${draftYear}-R${slot < teams.length ? 1 : 2}-${originalTeam}`])),
    futurePicks,
    draftDayOpen: true,
    freeAgencyOpen: false,
    tradeBlock: [],
    draftPickIndex: 0,
    draftPicksMade: [],
    draftBoard: consensusBoard(draftClass),
    lottery,
    pendingTradeOffers: [],
    negotiations: {},
    extensionTalks: {},
  };

  // Stuck players (Sandbox) settle where their rule puts them; last-year players are in a contract year.
  const stuck = enforceSticky(nextLeague, nextExtras);
  const settled = { ...stuck, league: markContractYears(stuck.league, stuck.extras.contracts) };
  return {
    // Coaches age and contracts run out, then AI owners review their head coaches (the coaching carousel).
    // The Owner's Box books the season (profit, the GM's report card) and the league office sets its agenda.
    // Dynasty leagues: maybe an AI owner sells.
    league: gmCareerSeasonEnd(dynastySeasonEnd(ownerSeasonEnd(offseasonCarousel(advanceStaffSeason(settled.league, previousSeason, championship?.teamId ?? undefined, seasonAwards.coy?.coachName ?? undefined), previousSeason, userTeamId,
      new Map(settled.league.teams.map(t => [t.teamId, t.coachIdentity?.coachId]))), settled.extras, teamSeasons, previousSeason, ownerExpected), previousSeason, userTeamId), teamSeasons, previousSeason),
    extras: settled.extras,
    summary: {
      previousSeason,
      newSeason,
      retiredPlayerIds,
      expiredToFreeAgencyIds,
      retainedViaOptionIds,
      newDraftClassSize: draftClass.length,
      seasonAwards,
      totalPlayersAged: league.teams.reduce((sum, t) => sum + t.seasons.length, 0),
      pickProtectionsTriggered: protectionsTriggered,
      ownerReview: foReview?.review ?? null,
      newAchievements: foReview?.newAchievements ?? [],
    },
  };
}

/**
 * Year-accurate historical leagues: a season the data covers takes its real length and pace (72 games in 2020-21,
 * 66 in the 2011-12 lockout, 48 in 1947-48). Once the league passes the last real season it plays today's 82 games
 * at today's pace.
 */
export function withYearAccurateSeason(league: League): League {
  const meta = league.historical;
  if (!league.settings.yearAccurate || !meta?.realSeasonGames) return league;
  const real = meta.realSeasonGames[league.season ?? ''];
  const games = real ?? 82;
  const eraPace = meta.realPace?.[league.season ?? ''] ?? 1;
  return { ...league, settings: seasonEraSettings({ ...league.settings, gamesPerSeason: games, eraPace }, Number(league.season), meta.realThreeVolume, meta.lastDataStartYear) };
}

/**
 * The schedule-side half of the offseason: regenerates a fresh, fully
 * unplayed schedule (same games-per-team as before) and clears any leftover
 * injuries, since nobody carries an injury into a brand new season. This is
 * the very last step of the guided season-flow UI, called when preseason
 * ends - it's what actually starts the new regular season.
 */
export function finalizeNewSeasonSchedule(input: League): League {
  const league = settleTiers(withYearAccurateSeason(input));
  const gamesPerTeam = league.settings.gamesPerSeason
    ?? (league.teams[0] ? totalGamesForTeam(league, league.teams[0].teamId) || 82 : 82);
  const schedule = withRingNight(tierSchedule(league, gamesPerTeam), league.franchiseHistory);
  const teams = league.teams.map((t) => {
    t = { ...t, seasons: t.seasons.map(finishDevelopment) };
    const before = t.offseasonStartRosterIds;
    if (!before) return t;
    const chemistry = driftChemistryForRosterContinuity(t.chemistry, before, t.seasons.map((s) => s.playerId));
    return { ...t, chemistry, offseasonStartRosterIds: undefined };
  });
  // The In-Season Cup draw happens with the new schedule; owners set goals knowing the season ahead.
  const ready = ensureSeasonGoals(setupCup({
    ...settleStaffOffers(league), teams, schedule, seasonPhase: 'regular_season', injuries: {}, playoffBracket: undefined,
    calendarDate: seasonStartDate(league.season), calendarRound: -1,
  }));
  // Your G League team's season opens too, if you have anyone for it.
  return catchUpGLeague(ready, ready.settings.coachOnly ? null : ready.frontOffice?.teamId ?? ready.coachingUserTeamId);
}

/**
 * Convenience one-shot version of the full offseason pipeline - runs
 * beginNewSeasonRoster immediately followed by finalizeNewSeasonSchedule and
 * reopens free agency, landing straight back in 'regular_season'. Used by
 * quick-advance flows (Simulation Lab, "just get me to next season") that
 * don't want to walk through the guided draft/resign/free-agency steps.
 */
export function advanceToNextSeason(league: League, extras: GMLeagueExtras, seed = Date.now(), awardOptions: SeasonAwardsOptions = {}): SeasonTransitionResult {
  const rosterResult = beginNewSeasonRoster(league, extras, seed, awardOptions);
  const finalizedLeague = finalizeNewSeasonSchedule(rosterResult.league);
  return {
    league: finalizedLeague,
    extras: { ...rosterResult.extras, freeAgents: rosterResult.extras.freeAgents.map(finishDevelopment), draftDayOpen: false, freeAgencyOpen: true },
    summary: rosterResult.summary,
  };
}

/** Every team's season in one line: record, team ratings, how far it went in the playoffs and its roster. */
export function buildTeamSeasonSummaries(league: League, ctx: SeasonContext, advanced: Map<string, PlayerAdvanced>, championTeamId?: string | null,
  extraPlayers: PlayerSeason[] = [], stintAdvanced: Map<string, SeasonStint[]> = new Map()): TeamSeasonSummary[] {
  // Everyone who suited up for a team this season, with only the games he played there (traded and waived players included).
  const rosterLines = new Map<string, TeamSeasonRosterLine[]>();
  const push = (teamId: string, p: PlayerSeason, s: SeasonStatTotals, adv?: PlayerAdvanced) => {
    if (!teamId || s.gamesPlayed <= 0) return;
    const gp = Math.max(1, s.gamesPlayed);
    const list = rosterLines.get(teamId) ?? [];
    list.push({ playerId: p.playerId, jerseyNumber: p.jerseyNumber, position: primaryPosition(p), age: p.age, overall: calculateOverall(p), gp: s.gamesPlayed,
      min: s.minutes / gp, pts: s.points / gp, reb: (s.oreb + s.dreb) / gp, ast: s.ast / gp, stl: s.stl / gp, blk: s.blk / gp, per: adv?.per ?? 0, ws: adv?.ws ?? 0 });
    rosterLines.set(teamId, list);
  };
  const everyone = [...league.teams.flatMap(t => t.seasons.map(p => ({ p, teamId: t.teamId as string | null }))), ...extraPlayers.map(p => ({ p, teamId: null }))];
  for (const { p, teamId } of everyone) {
    const split = stintAdvanced.get(p.playerId);
    if (split?.length) { for (const r of split) push(r.teamId, p, r.stats, r.advanced); continue; }
    const rows = seasonStintsFor(p, teamId);
    const fallback = teamId ?? priorTeamId(p);
    if (!rows.length && fallback && p.seasonStats) push(fallback, p, p.seasonStats, advanced.get(p.playerId));
    else if (rows.length === 1) push(rows[0].teamId, p, rows[0].stats, advanced.get(p.playerId));
    else for (const r of rows) push(r.teamId, p, r.stats);
  }
  const bracket = league.playoffBracket;
  const rounds = bracket?.rounds ?? [];
  const finishFor = (teamId: string): { finish: PlayoffFinish; wins: number; losses: number } => {
    let reached = -1, wins = 0, losses = 0;
    rounds.forEach((round, ri) => round.forEach(series => {
      if (series.teamAId !== teamId && series.teamBId !== teamId) return;
      reached = Math.max(reached, ri);
      wins += series.teamAId === teamId ? series.teamAWins : series.teamBWins;
      losses += series.teamAId === teamId ? series.teamBWins : series.teamAWins;
    }));
    if (championTeamId === teamId || bracket?.championTeamId === teamId) return { finish: 'Champion', wins, losses };
    if (reached < 0) {
      const playIn = bracket?.playIn?.filter(g => g.teamAId === teamId || g.teamBId === teamId) ?? [];
      return { finish: playIn.length ? 'Play-In' : 'Missed Playoffs', wins: playIn.filter(g => g.winnerTeamId === teamId).length, losses: playIn.filter(g => g.loserTeamId === teamId).length };
    }
    const last = rounds.length - 1;
    if (bracket?.championTeamId === teamId) return { finish: 'Champion', wins, losses };
    const fromEnd = last - reached;
    const finish: PlayoffFinish = fromEnd === 0 ? 'Finals' : fromEnd === 1 ? 'Conference Finals' : fromEnd === 2 && rounds.length >= 4 ? 'Second Round' : 'First Round';
    return { finish, wins, losses };
  };
  return league.teams.map(team => {
    const t = ctx.teams.get(team.teamId);
    const g = Math.max(1, t?.games ?? 0);
    const f = finishFor(team.teamId);
    const roster: TeamSeasonRosterLine[] = [...(rosterLines.get(team.teamId) ?? [])].sort((a, b) => b.ws - a.ws || b.pts - a.pts);
    return { teamId: team.teamId, teamName: team.name, wins: t?.wins ?? 0, losses: t?.losses ?? 0,
      ppg: t ? t.pts / g : 0, oppPpg: t ? t.opp.pts / g : 0, ortg: t?.ortg ?? 0, drtg: t?.drtg ?? 0, pace: t?.pace ?? 0,
      tpmPg: t ? t.tpm / g : 0, apg: t ? t.ast / g : 0, rpg: t ? (t.oreb + t.dreb) / g : 0, spg: t ? t.stl / g : 0, bpg: t ? t.blk / g : 0,
      playoffFinish: f.finish, playoffWins: f.wins, playoffLosses: f.losses, roster };
  });
}
