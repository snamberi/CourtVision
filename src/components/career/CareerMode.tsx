import { Tip } from '../page/Tip';
import { LockerDecor } from '../rooms/LockerDecor';
import { branchCareer50 } from '../../career/storage';
import { CareerDetailedStats } from '../qol/CareerDetailedStats';
import { ResultCount, ResultCrest } from '../presentation/ResultPresentation';
import { noteHolidayFinish } from '../../retention/holiday';
import type { BigMoment } from '../../career/bigMoments';
import { plural } from '../../lib/humanize';
import { CATEGORY_BY_ID } from '../../career/categories';
import { payXp, dropUnpaid } from '../../profile/xpPay';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { readFavorites } from '../../profile/favorites';
import type { NbaHistory } from '../../history/nbaHistoryData';
import { topUpHistoricalClasses } from '../../history/historicalLeague';
import { saveCompetitionHistory } from '../../career/competition';
import { CURRENT_HISTORICAL_ATTRIBUTES } from '../../history/datasetInfo';
import type { SeasonStatTotals } from '../../simulation/types';
import { calculateOverall, displayOverall, displayRating, playerCaliber } from '../../simulation/engine/overall';
import { needsHistoricalStyles } from '../../simulation/engine/teamMatchup';
import { teamColors } from '../../simulation/teamColors';
import { godModeLabel } from '../../simulation/engine/godMode';
import { addDays, formatDraftYear, formatSeason as fy, formatSeasonYear, seasonStartDate } from '../../simulation/calendar';
import { chooseTreatment, treatmentOptions, type Treatment } from '../../simulation/medical';
import { setDevelopmentPlan } from '../../simulation/playerDevelopment';
import { initializeCoaching } from '../../simulation/staffManagement';
import { DEFAULT_AWARD_SETTINGS } from '../../simulation/awards';
import { CATEGORIES, CATEGORY_ICON, categoryScore, type CategoryId } from '../../career/categories';
import { preDraftWorkout, startProgress, valuesAt, primeOverall, primeFromRatings, primeShape, type Prime } from '../../career/create';
import { loadMyRatings } from '../../profile/myRatings';
import { totalXp, levelFor } from '../../profile/profile';
import { PrototypeCard } from '../locker/PrototypeCard';
import {
  newCareerMeta, isSandboxCareer, joinDraft, draftResult, landSeason, chooseMoment, careerMoments, careerShelf, type Moment, autopilotOffseason, findPlayer, freeAgentOffers, signOffer, negotiateCareerOffer, quoteCareerOffer, requestTrade, retire, uniqueName, careerResume,
  OFFER_LABEL, careerStopReason, startOnTeam, replacePlayer, type CareerMeta, type CareerMode as Mode, type CareerYear, type CareerContractTerms, type TradeWish,
} from '../../career/career';
import { legacyScore, top100, top100Rank } from '../../career/legacy';
import { HallOfFameMeter, hallOfFameProgress } from './HallOfFameMeter';
import { bestSeason, seasonChange } from '../../career/seasonMarks';
import { superstarTraits, seasonGoals, gradeGoals, leagueRanks, draftRival, careerRecordTotal, type DraftRival } from '../../career/insights';
import { finishedCareer } from '../../career/finished';
import { listCareers, loadWorld, saveCareer, setCareerAutoRetire, dropWorld, deleteCareer, type CareerWorld } from '../../career/storage';
import { runCareerStep } from '../../career/runner';
import { dreamProgress, dreamsOpen } from '../../career/dreams';
import { careerRankReason, countsForCareerRewards, isUniverseCareer } from '../../career/modes';
import { UniverseLeague } from './UniverseLeague';
import { CAREER_ROLE_GOALS, careerDecisionCheckpoint, careerRole, discussCareerRole, type CareerRoleGoal } from '../../career/careerOffice';
import { UniverseArchive } from './UniverseArchive';
import { GenerationChase } from './GenerationChase';
import { StatuePanel } from '../statues/StatuePanel';
import { CareerDreams } from './CareerDreams';
import { noteCareerSeason } from '../../career/dailyGoals';
import { todayUtc } from '../../profile/dailyGoals';
import { CareerGoalsCard } from '../DailyGoalsCard';
import { squadStarLine, starPrime, type SquadStar } from '../../career/squadStar';
import { cardPool } from '../../hunt/cards';
import { UniverseJobs } from './UniverseJobs';
import { recordUniverseRetirement } from '../../career/universeHandoff';
import { PixelIcon } from '../PixelIcon';
import { PlayerAvatar } from '../PlayerAvatar';
import { OverallChart } from './CareerChart';
import { CareerCard } from './CareerCard';
import { CareerCompetition } from './CareerCompetition';
import { CareerHeadToHead } from './CareerHeadToHead';
import { CareerDuoStart, CareerFitReport, CareerInvitation, CareerLegacyChoices, CareerMenteeChoice, CareerPlaystyleChoice, CareerRecordChase, type CareerChoice } from './CareerSeasonChoices';
import { CAREER_OFFENSE } from '../../career/playstyle';
import { usePhone, useScreen } from '../../phone/screen';
import { Segments } from '../../phone/Segments';
import { PageBanner } from '../page/PageBanner';
import { Fold, FoldList, RowArt } from '../page/Fold';
import { answerCareerInvitation, careerInternationalResults, chooseCareerMentee, createCareerDuo, currentMentee } from '../../career/seasonChoices';
import { withCareerPlaystyle } from '../../career/playstyle';
import { CareerRecords } from './CareerRecords';
import { TrophyShelf } from '../TrophyShelf';
import { ShareCardButton } from '../ShareCardButton';
import { weeklyCareer, loadWeeklyRecords, recordWeekly, weekEndsAt, type WeeklyCareer } from '../../retention/weekly';
import { track, trackOnce, trackOperation } from '../../analytics/track';
import { newPlayerStep } from '../../analytics/newPlayer';
import { noteCareers } from '../../profile/profile';
import { PostScore } from '../WeeklyBoard';
import { ClaimRankCard } from '../cloud/ClaimRankCard';
import { noteWeekRun } from '../../retention/weekLog';
import { challengePrefs, saveChallengePrefs, LEVELS, LEVEL_NAME, type Level } from '../../retention/challenge';
import { WheelBuilder, MyPlayerBuilder, SandboxBuilder, IdentityView, type IdentityChoice, type SandboxDraft } from './CareerCreate';
import '../hunt/hunt.css';
import { relicRunOpts } from '../../relics/apply';
import { rewardRun, careerSpins, careerSecret, careerRewardKey } from '../../relics/rewards';
import { RelicReward, RelicCase } from '../relics/RelicReward';
import { PostGameRewardPopup, type PostGameRewardData } from '../PostGameRewardPopup';
import './career.css';
import './careerWorkspace.css';
import { Modal } from '../Modal';
import { useConfirmation } from '../useConfirmation';
import { useRememberedTab } from '../../qol/rememberTab';
import { universeParents } from '../../career/familyLegacy';
import { LegendsPassed } from './LegendsPassed';

type View =
  | { k: 'hub' | 'career' }
  | { k: 'wheel' | 'myplayer' | 'universe'; seed: number }
  | { k: 'sandbox'; seed: number; draft?: SandboxDraft }
  | { k: 'identity'; seed: number; prime: Prime; mode: Mode; locks?: Record<string, number>; sandboxDraft?: SandboxDraft; star?: SquadStar };
interface Active { meta: CareerMeta; world: CareerWorld | null }
const newSeed = () => Math.floor(Math.random() * 1_000_000_000);
const careerDetail = (meta: CareerMeta) => meta.weekly ? 'full'
  : meta.simulationDetail ?? (isUniverseCareer(meta) ? 'full' : 'fast');

function careerLeagueForSim(history: NbaHistory | null, { league, extras, phase }: CareerWorld, meta: CareerMeta) {
  if (!history || meta.weekly || phase !== 'atDraft' || !league.historical?.realDevelopment) return league;
  const year = Number.parseInt(league.season ?? '', 10);
  if (!Number.isFinite(year)) return league;
  const historical = topUpHistoricalClasses(history, league, extras, year + 5);
  return historical ? { ...league, historical } : league;
}

/** Career Mode: play one player's career through a real NBA era. */
export function CareerMode({ onExit, onOpenUniverse, initialDraft, requestedCareerId, squadStar, weeklyFirst = false, firstCareer = false }: { weeklyFirst?: boolean; /** Someone new to the game: opens on building the player. */ firstCareer?: boolean; /** A player from a finished 82-0 run: opens on naming him. */ squadStar?: SquadStar | null; requestedCareerId?: string | null; onExit: () => void; onOpenUniverse: (id: string) => Promise<void>; initialDraft?: CareerWorld | null }) {
  useEffect(() => { newPlayerStep('career'); }, []);
  const [h, setH] = useState<NbaHistory | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [linkedSeed] = useState(() => newSeed());
  const [view, setView] = useState<View>(() => initialDraft ? { k: 'universe', seed: linkedSeed } : firstCareer ? { k: 'myplayer', seed: linkedSeed } : { k: 'hub' });
  const [careers, setCareers] = useState<CareerMeta[]>([]);
  const [active, setActive] = useState<Active | null>(null);
  const [busy, setBusy] = useState<{ label: string; pct: number | null } | null>(null);
  /** The season before his draft, played in the background while he is being created. */
  const pre = useRef<{ done: Promise<CareerWorld>; cancel: () => void; seed: number; draftYear: number | null } | null>(
    initialDraft ? { done: Promise.resolve(initialDraft), cancel: () => {}, seed: linkedSeed, draftYear: null } : null,
  );
  const [prePct, setPrePct] = useState<number | null>(null);
  const [preReady, setPreReady] = useState(!!initialDraft);
  const preVersion = useRef(0);
  const operation = useRef(0);
  const autopilotEnabled = useRef(false);
  const autoRetireEnabled = useRef(true);
  const [pace, setPace] = useState(600);
  const cancelRef = useRef<() => void>(() => {});
  const [tradeAsked, setTradeAsked] = useState<string | null>(null);
  const [draftYear, setDraftYear] = useState<number | null>(null);
  const [weekly, setWeekly] = useState<string | null>(null);
  const [pendingReward, setPendingReward] = useState<PostGameRewardData | null>(null);
  const { ask, confirmation } = useConfirmation();
  const phone = usePhone();

  useEffect(() => {
    let live = true;
    import('../../history/nbaHistoryData').then(m => m.loadNbaHistory()).then(d => { if (live) setH(d); }, e => { if (live) setError(e instanceof Error ? e.message : String(e)); });
    listCareers().then(c => { noteCareers(c); if (live) setCareers(c); });
    return () => { live = false; operation.current++; preVersion.current++; pre.current?.cancel(); cancelRef.current(); };
  }, []);

  const refresh = () => listCareers().then(c => { noteCareers(c); setCareers(c); });
  const persist = useCallback((meta: CareerMeta, world: CareerWorld | null): Promise<boolean> | undefined => {
    meta = { ...meta, updatedAt: Date.now() };
    if (world) meta = { ...meta, mentee: currentMentee(world, meta), international: careerInternationalResults(world, meta) };
    meta = finishedCareer(meta);
    if (meta.status === 'retired') newPlayerStep('finished');
    if (isUniverseCareer(meta)) {
      return saveCareer(meta, world ?? undefined).then(saved => {
        if (!saved) return false;
        if (meta.status === 'retired' && meta.retired) trackOnce(`career-${meta.id}`, 'mode_finish', { mode: 'career', variant: 'universe', seasons: meta.years.length });
        setActive({ meta, world });
        void refresh();
        return true;
      });
    }
    setActive({ meta, world });
    if (meta.status === 'retired' && isSandboxCareer(meta)) {
      noteHolidayFinish(false, `career-${meta.id}`);
      trackOnce(`career-${meta.id}`, 'mode_finish', { mode: 'career', variant: 'sandbox', seasons: meta.years.length, legacy: meta.retired?.legacy ?? 0 });
      saveCareer(meta).then(() => dropWorld(meta.id)).then(refresh); return;
    }
    if (meta.status === 'retired') {
      // The end screen counts everything the career earned.
      const xpBefore = totalXp() - (meta.paid?.xp ?? 0);
      payXp('career', meta.difficulty);
      if (meta.weekly && meta.retired && !careerRankReason(meta)) recordWeekly('career', meta.weekly, { best: meta.retired.legacy, label: meta.playerId });
      if (meta.retired) rewardRun(careerRewardKey(meta), careerSpins(meta.retired.hallOfFame), { secret: careerSecret(meta.retired.hallOfFame), why: 'Career Mode' });
      if (meta.retired) noteWeekRun('career', { score: meta.retired.legacy, line: `${meta.playerId}, Legacy ${meta.retired.legacy.toFixed(1)}`, won: meta.retired.hallOfFame !== 'no' }, `career-${meta.id}`);
      if (meta.retired) setPendingReward({ rewardKey: careerRewardKey(meta), xpBefore, mode: 'Career', result: 'retired' });
      noteHolidayFinish(!!meta.retired && meta.retired.hallOfFame !== 'no', `career-${meta.id}`);
      trackOnce(`career-${meta.id}`, 'mode_finish', { mode: 'career', variant: meta.weekly ? 'weekly' : meta.mode, seasons: meta.years.length, legacy: meta.retired?.legacy ?? 0, hall: meta.retired?.hallOfFame ?? 'no', past_draft: !!meta.draftYear });
      saveCareer(meta).then(() => dropWorld(meta.id)).then(refresh); return;
    }
    return saveCareer(meta, world ?? undefined).then(saved => {
      if (saved) void refresh();
      else setError('Could not save this Career checkpoint. Check browser storage before leaving.');
      return saved;
    });
  }, []);

  /** Starts a new career: builds today's league and plays the season before his draft in the background. */
  /** `draftYear`: null for today's league, or a past draft (the league starts the season before it, real players on real careers). */
  /** Builds the league and plays the season before the draft in the background. */
  const launchPre = useCallback(async (seed: number, draftYear: number | null, fast = true) => {
    if (!h) return;
    const version = ++preVersion.current;
    pre.current?.cancel();
    pre.current = null;
    setPreReady(false); setPrePct(0);
    const { buildHistoricalLeague } = await import('../../history/historicalLeague');
    if (version !== preVersion.current) return;
    const start = draftYear ? draftYear - 1 : h.manifest.coverage.seasons[1] - 1;
    const built = buildHistoricalLeague(h, start, { realDevelopment: !!draftYear, difficulty: 'normal', seed });
    let league = initializeCoaching(built.league, null);
    // A past draft: the real classes of the next 25 years join the league as their years come.
    const classes = draftYear ? topUpHistoricalClasses(h, league, built.extras, draftYear + 25) : null;
    if (classes) league = { ...league, historical: classes };
    const step = runCareerStep({ type: 'toDraft', league, extras: built.extras, seed, awardSettings: DEFAULT_AWARD_SETTINGS, ...(fast ? { backgroundPlayerId: null } : {}) }, setPrePct, false);
    const done = step.done.then(r => { if (version === preVersion.current) setPreReady(true); return { id: '', league: r.league, extras: r.extras, phase: 'atDraft' as const, ...(r.type === 'atDraft' ? { partial: r.partial } : {}) }; });
    done.catch(() => {});
    pre.current = { done, cancel: step.cancel, seed, draftYear };
    return pre.current;
  }, [h]);

  // A head start: today's league starts playing its pre-draft season as soon as the hub is open (most careers start
  // there), so it is well on its way by the time the player is built. Another era or the weekly career replaces it.
  useEffect(() => {
    if (!h || requestedCareerId || squadStar || view.k !== 'hub' || pre.current) return;
    void launchPre(newSeed(), null);
  }, [h, view.k, launchPre, requestedCareerId, squadStar]);

  // A first career skips the hub, so its head start is here.
  useEffect(() => { if (h && firstCareer) void launchPre(linkedSeed, null); }, [h, firstCareer, linkedSeed, launchPre]);

  // Straight from a finished 82-0 run: his season is the prime, so the first screen is his name. Once per visit.
  const starOpened = useRef(false);
  useEffect(() => {
    if (!h || !squadStar || starOpened.current) return;
    starOpened.current = true;
    const prime = starPrime(h, squadStar.cardId);
    if (!prime) { setError('That player is not in this version of the game.'); return; }
    const seed = newSeed();
    setView({ k: 'identity', seed, prime, mode: 'squad', star: squadStar });
    void launchPre(seed, null);
  }, [h, squadStar, launchPre]);

  const startNew = async (mode: Exclude<Mode, 'squad'>, draftYear: number | null = null, weekly: WeeklyCareer | null = null) => {
    if (!h) return;
    autopilotEnabled.current = false;
    autoRetireEnabled.current = true;
    const warm = pre.current && !weekly && draftYear == null && pre.current.draftYear == null ? pre.current : null;
    const seed = weekly ? weekly.seed : warm ? warm.seed : newSeed();
    setWeekly(weekly?.week ?? null);
    if (mode === 'yourplayer') { const r = loadMyRatings(levelFor(totalXp()).level); setView({ k: 'identity', seed, prime: primeFromRatings(r.skills, r.height), mode }); }
    else if (mode === 'sandbox') setView({ k: 'sandbox', seed });
    else setView({ k: mode, seed });
    setDraftYear(draftYear);
    if (!warm) await launchPre(seed, draftYear, !weekly && mode !== 'universe');
  };

  /** Name chosen: into the draft he goes. */
  const enterDraft = async (v: Extract<View, { k: 'identity' }>, c: IdentityChoice) => {
    if (!h) return;
    const ticket = ++operation.current;
    const startingTeam = c.setup?.teamId;
    const chosenDraft = c.setup ? (startingTeam ? null : c.setup.seasonYear) : draftYear;
    setBusy({ label: startingTeam ? 'Building your starting league…' : 'The season before your draft is being played…', pct: startingTeam ? null : prePct });
    try {
      let w: CareerWorld;
      if (startingTeam && c.setup) {
        preVersion.current++;
        pre.current?.cancel();
        pre.current = null;
        const { buildHistoricalLeague } = await import('../../history/historicalLeague');
        if (ticket !== operation.current) return;
        const built = buildHistoricalLeague(h, c.setup.seasonYear, { realDevelopment: true, difficulty: 'normal', seed: v.seed });
        w = { id: '', phase: 'inSeason', league: initializeCoaching(built.league, null), extras: built.extras };
      } else {
        const pending = pre.current?.seed === v.seed && pre.current.draftYear === chosenDraft ? pre.current
          : await launchPre(v.seed, chosenDraft, !weekly && !isUniverseCareer(v));
        if (!pending) return;
        cancelRef.current = pending.cancel;
        w = await pending.done;
      }
      if (ticket !== operation.current) return;
      const id = isUniverseCareer(v) ? `universe-${crypto.randomUUID()}` : `career-${Date.now()}`;
      const playerId = uniqueName(w.league, w.extras, c.name);
      // Career of the Week is always Pro (everyone plays the same game).
      const level = weekly ? 'pro' : challengePrefs('career').level;
      let meta: CareerMeta = { ...newCareerMeta(id, v.seed, v.mode, { name: c.name, pos: c.pos, jersey: c.jersey, nationality: c.nationality }, (c.inheritedPrime ?? v.prime), c.readiness, playerId, w.league.season ?? '', startProgress()), ...(chosenDraft ? { draftYear: chosenDraft } : {}), ...(weekly ? { weekly } : {}), ...(level !== 'pro' ? { difficulty: level } : {}), ...(v.locks ? { locks: v.locks } : {}), ...(c.setup ? { setup: c.setup } : {}), ...(v.star ? { squadStar: v.star } : {}) };
      if (c.workout && c.workout !== 'skip' && !weekly && !isSandboxCareer(meta)) {
        const workout = preDraftWorkout((c.inheritedPrime ?? v.prime), v.seed, c.workout);
        meta.workout = c.workout;
        meta.progress = { ...meta.progress, athleticism: meta.progress.athleticism + workout.development };
        meta.notes = [workout.setback ? 'The pre-draft workout caused a setback in early conditioning.'
          : `The pre-draft workout raised conditioning. Scout interest ${workout.interest >= 0 ? '+' : ''}${workout.interest}.`];
      }
      if (v.sandboxDraft?.build.extendedRatings) meta.extendedRatings = true;
      if (v.sandboxDraft?.build.godMode) meta.godMode = v.sandboxDraft.build.godMode;
      track('mode_start', { mode: 'career', variant: weekly ? 'weekly' : v.mode, past_draft: !!chosenDraft });
      trackOnce(`career-first-decision-${id}`, 'mode_first_decision', { mode: 'career' });
      newPlayerStep('named');
      if (startingTeam) {
        const started = startOnTeam(w.league, w.extras, meta, startingTeam);
        if (await persist(started.meta, { id, league: started.league, extras: started.extras, phase: 'inSeason' }) === false) throw new Error('Could not save your custom career.');
        setView({ k: 'career' });
        return;
      }
      const joined = joinDraft(w.league, w.extras, meta);
      setBusy({ label: 'Draft night…', pct: null });
      const step = runCareerStep({ type: 'fromDraft', league: joined.league, extras: joined.extras, seed: v.seed + 7, partial: w.partial, awardSettings: w.league.awardSettings ?? DEFAULT_AWARD_SETTINGS }, () => {}, !meta.godMode && !isUniverseCareer(meta));
      cancelRef.current = step.cancel;
      const r = await step.done;
      if (ticket !== operation.current) return;
      meta = { ...meta, draft: draftResult(r.league, meta, r.type === 'inSeason' ? r.draftPicks : []) };
      if (meta.draft?.pick == null) meta = { ...meta, notes: [...meta.notes, 'Undrafted: he signs wherever there is a spot.'] };
      if (await persist(meta, { id, league: r.league, extras: r.extras, phase: 'inSeason' }) === false) {
        throw new Error('Could not save your Universe. Check browser storage and try again.');
      }
      setView({ k: 'career' });
    } catch (e) {
      if (ticket === operation.current && (e as Error).message !== 'cancelled') setError((e as Error).message);
    } finally { if (ticket === operation.current) { setBusy(null); pre.current = null; } }
  };

  /** Plays the next season (from wherever the league stands) and lands at the next draft. */
  const playSeason = useCallback(async (a: Active) => {
    if (!h || !a.world || a.meta.status !== 'active') return;
    const ticket = ++operation.current;
    const { meta, world } = a;
    const seed = meta.seed + (meta.years.length + 1) * 1000;
    const started = performance.now();
    setBusy({ label: `Playing the ${fy(world.league.season)} season…`, pct: 0 });
    try {
      const base = { league: { ...careerLeagueForSim(h, world, meta), soloPlayerId: meta.playerId }, extras: world.extras, seed, awardSettings: world.league.awardSettings ?? DEFAULT_AWARD_SETTINGS,
        careerPlayerId: meta.playerId,
        keepUniverseGames: isUniverseCareer(meta),
        partnerId: meta.duo?.playerId, backgroundPlayerId: careerDetail(meta) === 'fast' ? meta.playerId : undefined };
      const step = runCareerStep(world.phase === 'atDraft'
        ? { ...base, type: 'fromDraft', partial: world.partial, thenToDraft: true }
        : { ...base, type: 'toDraft' }, pct => { if (ticket === operation.current) setBusy(b => (b ? { ...b, pct: Math.max(b.pct ?? 0, Math.min(100, pct)) } : b)); }, !meta.godMode && !isUniverseCareer(meta));
      cancelRef.current = step.cancel;
      const r = await step.done;
      if (ticket !== operation.current) return;
      if (r.type !== 'atDraft') return;
      trackOperation('career', 'completed', world.league.teams.length, performance.now() - started);
      let landed = landSeason(meta, r.league, r.extras, r.partial.season, r.headToHead);
      // XP for the time this season took you (xpPay.ts). Careers that earn nothing give the time up.
      if (!countsForCareerRewards(meta)) dropUnpaid('career');
      else if (landed.year) landed = { ...landed, meta: { ...landed.meta, paid: { n: (meta.paid?.n ?? 0) + 1, xp: (meta.paid?.xp ?? 0) + payXp('career', meta.difficulty) } } };
      const pause = autopilotEnabled.current ? careerStopReason(landed.meta, landed.league, landed.extras) : undefined;
      if (pause) autopilotEnabled.current = false;
      setTradeAsked(null);
      if (await persist({ ...landed.meta, autopilot: autopilotEnabled.current, autoRetire: autoRetireEnabled.current,
        ...(pause ? { autopilotStop: undefined, autopilotPause: pause } : {}) }, {
        ...world, league: landed.league, extras: landed.extras, phase: 'atDraft', partial: r.partial,
        ...(r.universeSeason ? {
          lastUniverseSeason: r.universeSeason,
          earlierUniverseSeasons: world.lastUniverseSeason && world.lastUniverseSeason.season !== r.universeSeason.season
            ? [...(world.earlierUniverseSeasons ?? []), world.lastUniverseSeason] : world.earlierUniverseSeasons,
        } : {}),
      }) === false) {
        throw new Error('Could not save the season. Your last Universe checkpoint is available.');
      }
      if (landed.year) {
        trackOnce(`career-first-${meta.id}`, 'mode_first_result', { mode: 'career' });
        newPlayerStep('played');
        const goals = noteCareerSeason(landed.meta, landed.year);
        if (goals.length) trackOnce(`career-daily-${todayUtc()}-${goals.map(g => g.id).join('-')}`, 'daily_goal', { count: goals.length });
      }
    } catch (e) {
      if (ticket === operation.current && (e as Error).message !== 'cancelled') setError((e as Error).message);
    } finally { if (ticket === operation.current) setBusy(null); }
  }, [h, persist]);

  // Autopilot handles each offseason and starts the next season until stopped or automatically retired.
  useEffect(() => {
    if (!h || !active?.world || !active.meta.autopilot || active.meta.status !== 'active' || busy || active.meta.pendingMoment) return;
    const t = setTimeout(() => {
      if (!autopilotEnabled.current) return;
      const { meta, world } = active;
      if (world!.phase === 'atDraft') {
        const pause = careerStopReason(meta, world!.league, world!.extras);
        if (pause) {
          autopilotEnabled.current = false;
          void persist({ ...meta, autopilot: false, autopilotStop: undefined, autopilotPause: pause }, world);
          return;
        }
        const years = saveCompetitionHistory(meta.years, world!.league.franchiseHistory, meta.playerId);
        const next = autopilotOffseason({ ...meta, years, autoRetire: autoRetireEnabled.current }, world!.league, world!.extras, h);
        if (next.meta.status === 'retired') {
          const preserved = isUniverseCareer(meta) && world ? recordUniverseRetirement(world, next.meta) : null;
          persist(next.meta, preserved);
          return;
        }
        const a = { meta: next.meta, world: { ...world!, league: next.league, extras: next.extras } };
        persist(a.meta, a.world);
        playSeason(a);
      } else playSeason(active);
    }, pace);
    return () => clearTimeout(t);
  }, [h, active, busy, persist, playSeason, pace]);

  const open = useCallback(async (m: CareerMeta) => {
    // An existing career needs the CPU for its own seasons: drop the head start.
    preVersion.current++;
    pre.current?.cancel(); pre.current = null;
    let world = m.status === 'active' || isUniverseCareer(m) ? await loadWorld(m.id) : null;
    if (world?.league.historical) {
      const saved = world;
      const upgradeRatings = saved.league.historical?.attributeModel !== CURRENT_HISTORICAL_ATTRIBUTES;
      if (upgradeRatings || needsHistoricalStyles(saved.league)) {
        world = await Promise.all([import('../../history/nbaHistoryData'), import('../../history/historicalLeague'), import('../../history/upgradeHistoricalAttributes')])
          .then(async ([data, history, ratings]) => {
            const archive = await data.loadNbaHistory();
            const league = history.hydrateHistoricalStyles(archive, saved.league);
            if (!upgradeRatings) return { ...saved, league };
            const upgrade = ratings.historicalAttributeUpgrade(archive);
            return { ...saved, league: upgrade.league(league), extras: upgrade.extras(saved.extras) };
          }).catch(() => saved);
      }
    }
    autopilotEnabled.current = false;
    autoRetireEnabled.current = m.autoRetire !== false;
    setActive({ meta: { ...m, autopilot: false }, world: world ?? null });
    setView({ k: 'career' });
  }, []);

  useEffect(() => {
    if (!requestedCareerId) return;
    let live = true;
    void listCareers().then(rows => {
      const match = rows.find(row => row.id === requestedCareerId);
      if (live && match) void open(match);
    });
    return () => { live = false; };
  }, [requestedCareerId, open]);

  const playTrainingWeek = async (plan?: 'skills' | 'film' | 'recovery') => {
    if (!active?.world || busy) return;
    const { world, meta } = active;
    const role = careerRole(world, meta);
    const opening = !plan && world.phase === 'atDraft' && !!world.partial;
    if (!opening && (!plan || !role || world.phase !== 'inSeason')) return;
    const start = world.league.calendarDate ?? seasonStartDate(world.league.season ?? meta.startSeason);
    const until = addDays(start, 7);
    const ticket = ++operation.current;
    const label = opening ? 'Preparing the new season…' : 'Simulating your training week…';
    setBusy({ label, pct: 0 });
    try {
      const base = { league: { ...careerLeagueForSim(h, world, meta), soloPlayerId: meta.playerId }, extras: world.extras, awardSettings: world.league.awardSettings ?? DEFAULT_AWARD_SETTINGS,
        seed: meta.seed + (meta.years.length + 1) * 1000 + (opening ? 0 : 1),
        partnerId: meta.duo?.playerId, backgroundPlayerId: careerDetail(meta) === 'fast' ? meta.playerId : undefined };
      const step = runCareerStep(opening ? { ...base, type: 'fromDraft', partial: world.partial } : {
        ...base, type: 'stretch', league: { ...base.league, careerTraining: { playerId: meta.playerId, plan: plan!, until } },
        stop: { teamId: role!.team.teamId, games: Infinity, untilDate: until },
      }, pct => { if (ticket === operation.current) setBusy({ label, pct }); }, false);
      cancelRef.current = step.cancel;
      const result = await step.done;
      if (ticket !== operation.current || (result.type !== 'stretched' && result.type !== 'inSeason')) return;
      const next: CareerWorld = { ...world, league: result.league, extras: result.extras, phase: 'inSeason' };
      const updated = { ...meta, mentee: currentMentee(next, meta), international: careerInternationalResults(next, meta) };
      if (!(await saveCareer(updated, next))) throw new Error('Your training week could not be saved.');
      if (ticket === operation.current) setActive({ meta: updated, world: next });
    } catch (error) {
      if (ticket === operation.current) setError(error instanceof Error ? error.message : 'Could not finish your training week.');
    } finally {
      if (ticket === operation.current) setBusy(null);
    }
  };

  const changeAutoRetire = (enabled: boolean) => {
    if (!active) return;
    const id = active.meta.id;
    autoRetireEnabled.current = enabled;
    setActive(current => current?.meta.id === id ? { ...current, meta: { ...current.meta, autoRetire: enabled } } : current);
    // Resuming from the same screen reads this list before IndexedDB refreshes.
    setCareers(current => current.map(career => career.id === id ? { ...career, autoRetire: enabled } : career));
    void setCareerAutoRetire(id, enabled).then(refresh);
  };

  const stopRun = () => { autopilotEnabled.current = false; operation.current++; preVersion.current++; cancelRef.current(); pre.current?.cancel(); pre.current = null; setBusy(null); setActive(a => a ? { ...a, meta: { ...a.meta, autopilot: false } } : a); };
  const abandonRun = async () => {
    if (!active) return;
    const id = active.meta.id; stopRun();
    try { await deleteCareer(id); setActive(null); setView({ k: 'hub' }); await refresh(); }
    catch { setError('Could not abandon this career. Your saved run is still available.'); }
  };
  const returnToCareers = () => {
    if (view.k === 'hub') {
      onExit();
      return;
    }
    autopilotEnabled.current = false;
    operation.current++;
    cancelRef.current();
    setBusy(null);
    setError(null);
    setView({ k: 'hub' });
    setActive(null);
  };
  const createWhatIf = async () => {
    if (!active?.world) return;
    setBusy({ label: 'Creating what-if career', pct: null });
    autopilotEnabled.current = false;
    try {
      const branch = await branchCareer50(active.meta, active.world, `After ${active.meta.years.length} seasons`);
      setActive(branch);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const stopAutopilot = () => { autopilotEnabled.current = false; setActive(a => (a ? { ...a, meta: { ...a.meta, autopilot: false } } : a)); };
  const running = !!active?.meta.autopilot && active.meta.status === 'active' && !active.meta.pendingMoment;
  // On a phone the bar takes the place of the Play button, and stays there between two Autopilot seasons.
  const progress = (busy || phone && running && view.k === 'career') && <section className="cv-busy" aria-label="Career simulation">
    <div className="career-progress-copy">
      <span role="status">{busy?.label ?? 'Next season…'}</span>
      {busy?.pct != null && <strong aria-hidden="true">{busy.pct}%</strong>}
    </div>
    <progress aria-label="Simulation progress" max={100} value={busy ? busy.pct ?? undefined : 100} />
    <div className="career-actions">
      <button className="arena-secondary" onClick={() => { stopRun(); if (!active) setView({ k: 'hub' }); }}>{phone ? 'Stop now' : 'Stop simulation'}</button>
      {active?.meta.autopilot && <button className="link-button" onClick={stopAutopilot}>{phone ? 'Stop after season' : 'Stop Autopilot after this season'}</button>}
    </div>
  </section>;

  return <div className="cv-arena career-shell">
    <main className="arena-content hunt cv career-workspace">
      {confirmation}
      {!(phone && (view.k === 'wheel' || view.k === 'myplayer' || view.k === 'universe') && h && !error) && <header className={view.k === 'hub' || view.k === 'career' ? 'career-back' : 'arena-heading'}>
        {view.k !== 'hub' && view.k !== 'career' && <h1>Career Mode</h1>}
        <button className="arena-secondary" onClick={returnToCareers}><PixelIcon name="exit" size={16} /> {view.k === 'hub' ? 'Main Menu' : 'Careers'}</button>
      </header>}
      {pendingReward && <PostGameRewardPopup data={pendingReward} onClose={() => setPendingReward(null)} />}
      {error ? <div className="career-notice">
        <p role="alert">{error}</p>
        <button className="arena-secondary" onClick={() => { setError(null); setView({ k: 'hub' }); }}>Back to careers</button>
      </div> : !h ? <p className="empty-state" role="status">Loading basketball history…</p> : <>
      {progress && !(phone && view.k === 'career' && active) && progress}
      {view.k === 'career' && active?.meta.whatIf50 && <p className="hint-text">What-if career · {active.meta.whatIf50.label} · Sandbox</p>}
      {view.k === 'hub' ? <Hub h={h} weeklyFirst={weeklyFirst} careers={careers} onNew={startNew} onOpen={open} onDelete={id => deleteCareer(id).then(refresh)} />
        : view.k === 'wheel' ? <WheelBuilder h={h} seed={view.seed} fav={weekly ? undefined : readFavorites().player} relics={weekly ? undefined : relicRunOpts()} onBack={() => setView({ k: 'hub' })} onDone={prime => setView({ k: 'identity', seed: view.seed, prime, mode: 'wheel' })} />
        : view.k === 'myplayer' || view.k === 'universe' ? <MyPlayerBuilder seed={view.seed} onBack={() => setView({ k: 'hub' })} onDone={prime => setView({ k: 'identity', seed: view.seed, prime, mode: view.k })} />
        : view.k === 'sandbox' ? <SandboxBuilder draft={view.draft} onBack={() => setView({ k: 'hub' })}
          onDone={(prime, locks, sandboxDraft) => setView({ k: 'identity', seed: view.seed, prime, mode: 'sandbox', sandboxDraft, ...(Object.keys(locks).length ? { locks } : {}) })} />
        : view.k === 'identity' ? (busy ? null : <IdentityView family={initialDraft ? universeParents(initialDraft.league) : undefined} prime={view.prime} seed={view.seed} allowCustomStart={!weekly && !initialDraft} allowWorkout={!weekly && view.mode !== 'sandbox'} ready={preReady} pct={prePct} rankedNotice={careerRankReason({ mode: view.mode, difficulty: weekly ? 'pro' : challengePrefs('career').level }) ?? 'Eligible for the Legacy leaderboard.'} sandbox={view.mode === 'sandbox'} h={h} locks={view.locks} defaultName={view.star && cardPool(h).byId.get(view.star.cardId)?.name}
          onBack={() => {
            if (view.mode === 'yourplayer' || view.mode === 'squad') setView({ k: 'hub' });
            else if (view.mode === 'sandbox') setView({ k: 'sandbox', seed: view.seed, draft: view.sandboxDraft });
            else setView({ k: view.mode, seed: view.seed });
          }} onDone={c => enterDraft(view, c)} />)
        : active ? <CareerView key={active.meta.id} h={h} a={active} busy={!!busy} progress={phone ? progress : null} tradeAsked={tradeAsked} onOpenUniverse={onOpenUniverse}
            simulationControls={<>
              {!active.meta.weekly && <div>
                <label>League simulation <select value={careerDetail(active.meta)} disabled={!!busy || active.meta.autopilot}
                  onChange={event => void persist({ ...active.meta, simulationDetail: event.target.value === 'full' ? 'full' : 'fast' }, active.world)}>
                  <option value="fast">Fast · detailed player games</option><option value="full">Full · detailed league games</option>
                </select></label>
                <Tip>Fast uses a box-score simulation for other teams in the regular season. Your team and the playoffs use the full engine.</Tip>
              </div>}
              <label>Autopilot pause <select value={pace} onChange={e => setPace(Number(e.target.value))}><option value={600}>Fast · 0.6 sec</option><option value={2500}>Balanced · 2.5 sec</option><option value={6000}>Relaxed · 6 sec</option></select></label>
              <label>Stop Autopilot at <select disabled={!!busy || active.meta.autopilot} value={active.meta.autopilotStop ?? ''} onChange={e => {
                const stop = (e.target.value || undefined) as CareerMeta['autopilotStop'];
                void persist({ ...active.meta, autopilotStop: stop, autopilotSeason: active.meta.autopilotSeason ?? active.meta.years.length + 1, autopilotPause: undefined }, active.world);
              }}>
                <option value="">Manual stop</option><option value="season">End of a career season</option><option value="free-agency">Free agency</option>
                <option value="trade">Next offseason trade decision</option><option value="points">10,000 career points</option><option value="title">A championship</option>
              </select></label>
              {active.meta.autopilotStop === 'season' && <label>Career season <input type="number" min={active.meta.years.length + 1}
                disabled={!!busy || active.meta.autopilot} value={active.meta.autopilotSeason ?? active.meta.years.length + 1} onChange={e => {
                  const target = Math.max(active.meta.years.length + 1, Math.floor(e.target.valueAsNumber));
                  if (Number.isFinite(target)) void persist({ ...active.meta, autopilotSeason: target }, active.world);
                }} /></label>}
              <div>
                <label><input type="checkbox" checked={active.meta.autoRetire !== false} aria-describedby="cv-auto-retire-note"
                  onChange={e => changeAutoRetire(e.target.checked)} /> Auto-retire</label>
                <p id="cv-auto-retire-note" className="hint-text">Turn this off to keep Autopilot playing until you stop it.</p>
              </div>
              <div className="career-actions">
                <button className="arena-secondary" disabled={!!busy} onClick={() => void createWhatIf()}>Create separate what-if career</button>
                <button className="link-button" onClick={() => ask({
                  title: 'Abandon this career?', description: 'This deletes the career and its saved seasons. Retirement rewards are forfeited.',
                  confirmLabel: 'Abandon career', destructive: true, onConfirm: abandonRun,
                })}>Abandon career</button>
              </div>
            </>}
            onPlay={() => playSeason(active)}
            onChoice={async choice => {
              const { meta, world } = active;
              if (!world || busy || meta.autopilot || meta.weekly && choice.type !== 'record') return;
              try {
                if (choice.type === 'duo') {
                  setBusy({ label: 'Creating the duo save…', pct: null });
                  const id = `universe-${crypto.randomUUID()}`;
                  const duo = createCareerDuo(meta, world, choice.name, choice.teamId, choice.build, id);
                  if (!await saveCareer(duo.meta, duo.world)) throw new Error('Your duo could not be saved.');
                  setActive(duo);
                  void refresh();
                } else if (choice.type === 'playstyle') {
                  const found = findPlayer(world.league, world.extras, meta.playerId);
                  if (found) void persist({ ...meta, playstyle: choice.style }, { ...world,
                    ...replacePlayer(world.league, world.extras, withCareerPlaystyle(found.player, choice.style)) });
                } else if (choice.type === 'mentor') {
                  const { league, mentee } = chooseCareerMentee(world, meta, choice.playerId);
                  void persist({ ...meta, mentee }, { ...world, league });
                } else if (choice.type === 'record') void persist({ ...meta, recordTarget: choice.target }, world);
                else void persist(meta, answerCareerInvitation(world, meta, choice.year, choice.play));
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Could not save the Career choice.');
              } finally {
                if (choice.type === 'duo') setBusy(null);
              }
            }}
            onWeek={plan => void playTrainingWeek(plan)}
            onOpenSeason={() => void playTrainingWeek()}
            onDiscuss={goal => {
              if (!active.world || busy) return;
              const answer = discussCareerRole(active.world, active.meta, goal);
              if (answer) {
                const entry = { season: active.world.league.season ?? '', date: active.world.league.calendarDate, text: answer.text };
                void persist({ ...active.meta, roleConversation: answer.text, roleHistory: [...(active.meta.roleHistory ?? []), entry].slice(-50) }, answer.world);
              }
            }}
            onTreat={treatment => {
              if (!active.world || busy) return;
              const league = chooseTreatment(active.world.league, active.meta.playerId, treatment);
              void persist(active.meta, { ...active.world, league });
            }}
            onMentor={mentorId => {
              if (!active.world || busy) return;
              const role = careerRole(active.world, active.meta);
              if (!role) return;
              const result = setDevelopmentPlan(active.world.league, active.meta.playerId, { mentorId: mentorId || undefined }, role.team.teamId);
              void persist({ ...active.meta, roleConversation: result.message }, { ...active.world, league: result.league });
            }}
            onDestinations={tradePreferences => void persist({ ...active.meta, tradePreferences }, active.world)}
            onDreams={dreams => { if (!busy && dreamsOpen(active.meta)) void persist({ ...active.meta, dreams }, active.world); }}
            onAutopilot={on => { autopilotEnabled.current = on; setActive({ ...active, meta: { ...active.meta, autopilot: on, autopilotPause: undefined } }); }}
            onTraining={(training, undo) => {
              const world = active.world;
              if (!world || busy) return;
              const checkpoint = careerDecisionCheckpoint(world, active.meta);
              if (undo && checkpoint !== active.meta.trainingUndo?.checkpoint) return;
              void persist({ ...active.meta, training, trainingUndo: undo ? undefined : { checkpoint, categories: active.meta.training } }, world);
            }}
            onSign={(teamId, terms, confirm) => {
              const w = active.world;
              if (!w || busy) return;
              if (!teamId) { void persist({ ...active.meta, agentOffer: undefined }, w); return; }
              const offer = freeAgentOffers(w.league, w.extras, active.meta).find(item => item.teamId === teamId);
              if (!offer) return;
              if (terms && !confirm) {
                const quote = quoteCareerOffer(w.league, w.extras, active.meta, offer, terms);
                if (quote) void persist({ ...active.meta, agentOffer: { teamId, terms, years: quote.years, salary: quote.salary } }, w);
                return;
              }
              const result = terms ? negotiateCareerOffer(w.league, w.extras, active.meta, offer, terms) : signOffer(w.league, w.extras, active.meta, offer);
              void persist({ ...active.meta, agentOffer: undefined, notes: [...active.meta.notes, result.note] }, { ...w, league: result.league, extras: result.extras });
            }}
            onTrade={(wish, destination) => { const w = active.world!; const r = requestTrade(w.league, w.extras, active.meta, wish, destination); setTradeAsked(r.note); persist({ ...active.meta, notes: [...active.meta.notes, r.note] }, { ...w, league: r.league, extras: r.extras }); }}
            onRetire={() => {
              const w = active.world!;
              const f = findPlayer(w.league, w.extras, active.meta.playerId);
              const years = saveCompetitionHistory(active.meta.years, w.league.franchiseHistory, active.meta.playerId);
              const done = retire({ ...active.meta, years }, h, w.league.season ?? '', f?.player.age ?? active.meta.years.at(-1)?.age ?? 0, f?.player);
              persist(done, isUniverseCareer(done) ? recordUniverseRetirement(w, done) : null);
            }}
            onNew={() => setView({ k: 'hub' })} />
        : null}
      {active?.meta.pendingMoment && active.world && !busy && view.k !== 'hub' && <MomentDialog moment={active.meta.pendingMoment} name={active.meta.identity.name}
        onChoose={i => { const w = active.world!; const r = chooseMoment(active.meta, w.league, w.extras, i); return persist(r.meta, { ...w, league: r.league, extras: r.extras }); }} />}
      </>}
    </main>
  </div>;
}

/** The season's big moment: two calls, each worth Legacy or a summer of work. */
function MomentDialog({ moment, name, onChoose }: { moment: BigMoment; name: string; onChoose: (index: number) => Promise<boolean> | undefined }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const c = picked != null ? moment.choices[picked] : null;
  const confirm = async (index: number) => {
    setSaving(true);
    setFailed(false);
    if (await onChoose(index) === false) {
      setFailed(true);
      setSaving(false);
    }
  };
  return <Modal label={moment.title} className="cv-moment" panelClassName="career-moment-panel">
      <p className="career-moment-season">{fy(moment.season)} season</p>
      <h2 id="cv-moment-title">{moment.title}</h2>
      <p>{moment.text}</p>
      {!c ? <div className="cv-moment-choices">{moment.choices.map((ch, i) => <button type="button" key={i} data-dialog-focus={i === 0 ? '' : undefined} onClick={() => setPicked(i)}>
        <b>{ch.label}</b><small>{[ch.legacy ? `+${ch.legacy} Legacy` : '', ch.train ? `Training: ${CATEGORY_BY_ID.get(ch.train.cat)?.name ?? ch.train.cat}` : ''].filter(Boolean).join(' · ')}</small></button>)}</div>
        : <><p className="cv-moment-result"><b>{name}:</b> {c.result}</p>
          {failed && <p role="alert">Could not save your choice. Try again.</p>}
          <button type="button" autoFocus className="arena-gold" disabled={saving} onClick={() => void confirm(picked!)}>{saving ? 'Saving…' : 'Continue'}</button></>}
  </Modal>;
}

// ---------------------------------------------------------------- the hub

const FAMOUS: Record<number, string> = { 1984: 'Jordan, Hakeem, Barkley', 1996: 'Kobe, Iverson, Nash, Allen', 2003: 'LeBron, Wade, Melo, Bosh', 1979: 'Magic', 1978: 'Bird', 1969: 'Kareem', 1992: 'Shaq', 1997: 'Duncan', 2009: 'Curry, Harden', 2007: 'Durant', 2014: 'Jokić, Embiid', 2018: 'Luka, Trae, SGA', 1985: 'Ewing, Karl Malone', 1987: 'Pippen, Robinson', 1998: 'Dirk, Pierce, Carter' };

const CAREER_LEVEL_BLURB: Record<Level, string> = {
  rookie: 'He grows faster and ages slower. Relaxed, but Rookie careers stay off the online Legacy board.',
  pro: 'The standard career (Career of the Week is always Pro).',
  legend: 'He grows slower and age hits harder. Every title is earned.',
};

/** Retired careers shown before "Show more". */
const RETIRED_SHOWN = 3;

function CareerNavigation<Section extends string>({ label, items, current, onSelect }: {
  label: string; items: readonly { id: Section; label: string }[]; current: Section; onSelect: (section: Section) => void;
}) {
  return <nav className="arena-nav-inner career-nav" aria-label={label}>
    {items.map(item => <button type="button" key={item.id} aria-current={item.id === current ? 'page' : undefined} onClick={() => onSelect(item.id)}>{item.label}</button>)}
  </nav>;
}

const CAREER_MODES = [
  { id: 'myplayer', label: 'MyPlayer', icon: 'jersey', description: 'Spend points on your build.' },
  { id: 'wheel', label: 'Random mode', icon: 'wheel', description: 'Spin for real players’ skills.' },
  { id: 'universe', label: 'One Basketball Universe', icon: 'globe', description: 'Play, retire, then run the league.' },
  { id: 'yourplayer', label: 'Your Player', icon: 'profile', description: 'Bring your Closet player.' },
  { id: 'sandbox', label: 'Create Anything', icon: 'settings', description: 'Set every rating yourself.' },
] as const satisfies readonly { id: Mode; label: string; icon: string; description: string }[];

function careerSummary(career: CareerMeta) {
  if (career.retired) {
    const rank = career.retired.rank ? `#${career.retired.rank} all time` : 'Outside the Top 100';
    return `Legacy ${career.retired.legacy} · ${rank}`;
  }
  const last = career.years.at(-1);
  const seasons = plural(career.years.length, 'season');
  if (last) return `${seasons} · ${last.teamName} · ${displayRating(last.overall)} OVR`;
  if (career.draft) return career.draft.pick ? `Drafted #${career.draft.pick} · ${career.draft.teamName}` : 'Undrafted';
  return seasons;
}

function Hub({ h, weeklyFirst, careers, onNew, onOpen, onDelete }: { h: NbaHistory; weeklyFirst: boolean; careers: CareerMeta[]; onNew: (m: Exclude<Mode, 'squad'>, draftYear: number | null, weekly?: WeeklyCareer | null) => void; onOpen: (m: CareerMeta) => void; onDelete: (id: string) => void }) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const [allRetired, setAllRetired] = useState(false);
  const [era, setEra] = useState<number | null>(null);
  const [tab, setTab] = useRememberedTab('career-hub', ['start', 'saved', 'hof'] as const, 'start');
  const [level, setLevel] = useState(() => challengePrefs('career').level);
  const active = careers.filter(m => m.status !== 'retired'), retired = careers.filter(m => m.status === 'retired');
  const latest = active[0];
  const [firstStart, lastStart] = h.manifest.coverage.supportedStartYears;
  const currentDraft = lastStart + 1;
  const pastDrafts = Array.from({ length: lastStart - firstStart }, (_, index) => lastStart - index);
  const latestTeam = latest?.years.at(-1)?.teamId ?? latest?.setup?.teamId ?? latest?.draft?.teamId;
  const row = (m: CareerMeta) => <li key={m.id}>
    <PlayerAvatar playerId={m.playerId} teamId={m.years.at(-1)?.teamId ?? m.setup?.teamId ?? m.draft?.teamId} jerseyNumber={m.identity.jersey} mode="portrait" size={44} />
    <div className="career-save-copy"><b>{m.identity.name}</b><small>{isUniverseCareer(m) ? 'Universe · ' : ''}{careerSummary(m)}</small>
      {m.status === 'active' && <small>Auto-retire {m.autoRetire === false ? 'off' : 'on'}</small>}
      {m.status === 'active' && m.pendingMoment && <small>Decision waiting</small>}
    </div>
    <div className="career-actions career-save-actions">
      <button className={m.status === 'retired' ? 'arena-secondary' : 'arena-gold'} aria-label={`${m.status === 'retired' ? 'View legacy for' : 'Continue'} ${m.identity.name}`} onClick={() => onOpen(m)}>{m.status === 'retired' ? 'Legacy' : 'Continue'}</button>
      {confirm === m.id ? <>
        <button className="danger" aria-label={`Delete ${m.identity.name} for good`} onClick={() => { onDelete(m.id); setConfirm(null); }}>Delete for good</button>
        <button className="arena-secondary" onClick={() => setConfirm(null)}>Cancel</button>
      </> : <button className="link-button" aria-label={`Delete ${m.identity.name}`} onClick={() => setConfirm(m.id)}>Delete</button>}
    </div>
  </li>;
  const weeklyCard = <WeeklyCareerCard careers={careers} onPlay={w => onNew('wheel', w.draftYear, w)} />;

  return <>
    <PageBanner scene={latest ? 'tunnel' : 'draft'} title={latest ? latest.identity.name : 'Career Mode'} kicker={latest ? 'Career Mode' : undefined}
      note={latest ? careerSummary(latest) : 'One player, draft night to the Hall of Fame.'}
      tint={latestTeam ? teamColors(latestTeam).primary : undefined}
      figure={<PlayerAvatar playerId={latest?.playerId ?? 'Career prospect'} teamId={latestTeam} jerseyNumber={latest?.identity.jersey} size={190}
        {...(!latest ? { age: 19, primaryColor: '#14675f', secondaryColor: '#ffe2a7',
          appearance: { hairStyle: 'curlyMedium', hairColor: 1, beardStyle: 'none', hatStyle: 'none' } } as const : {})} />}>
      <div className="page-banner-actions">
        <button className="arena-gold page-main" type="button" onClick={() => latest ? onOpen(latest) : onNew('myplayer', era)}>
          <PixelIcon name="play" size={16} /> {latest ? 'Resume career' : 'Build your player'}
        </button>
      </div>
    </PageBanner>
    <CareerNavigation label="Career sections" items={[
      { id: 'start', label: 'New career' }, { id: 'saved', label: careers.length ? `Saved (${careers.length})` : 'Saved' }, { id: 'hof', label: 'Hall of Fame' },
    ]} current={tab} onSelect={next => { setConfirm(null); setTab(next); }} />
    {tab === 'start' && <>
      <Fold title="Era and difficulty" icon="dial" note={`${era ? `${era} draft` : `Current NBA, ${currentDraft} draft`} · ${LEVEL_NAME[level]}`}>
        <div className="career-options-body career-start-options">
          <label>Opponents <select value={era ?? ''} onChange={e => setEra(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Current NBA · {currentDraft} draft</option>
            {pastDrafts.map(year => <option key={year} value={year}>{year} draft{FAMOUS[year] ? ` · ${FAMOUS[year]}` : ''}</option>)}
          </select></label>
          <label>Difficulty <select value={level} onChange={e => { const next = e.target.value as Level; setLevel(next); saveChallengePrefs('career', { level: next }); }}>
            {LEVELS.map(option => <option key={option} value={option}>{LEVEL_NAME[option]}</option>)}
          </select></label>
          <p className="hint-text">{CAREER_LEVEL_BLURB[level]}</p>
        </div>
      </Fold>
      <section className="career-starts" aria-label="Start a new career">
        {weeklyFirst && weeklyCard}
        {CAREER_MODES.map(mode => {
          const rankReason = careerRankReason({ mode: mode.id, difficulty: level });
          return <button className="career-start-tile" key={mode.id} type="button" onClick={() => onNew(mode.id, era)}>
            <RowArt name={mode.icon} />
            <strong>{mode.label}</strong>
            <small>{mode.description}</small>
            {rankReason && <small className="career-mode-rank" title={rankReason}>Unranked</small>}
          </button>;
        })}
        {!weeklyFirst && weeklyCard}
      </section>
    </>}
    {tab === 'saved' && <>
      {careers.length === 0 && <p className="empty-state">No saved careers yet.</p>}
      {active.length > 0 && <section className="arena-section career-hub-section"><h2>In progress</h2><ul className="cv-saved">{active.map(row)}</ul></section>}
      {retired.length > 0 && <section className="arena-section career-hub-section">
        <h2>Retired careers</h2><ul className="cv-saved">{(allRetired ? retired : retired.slice(0, RETIRED_SHOWN)).map(row)}</ul>
        {retired.length > RETIRED_SHOWN && <button className="cv-show-more arena-secondary" onClick={() => setAllRetired(v => !v)} aria-expanded={allRetired}>{allRetired ? 'Show fewer' : `Show ${retired.length - RETIRED_SHOWN} more`}</button>}
      </section>}
    </>}
    {tab === 'hof' && <section className="arena-section career-hub-section"><h2>Hall of Fame</h2><HallOfFame careers={careers} onOpen={onOpen} /></section>}
  </>;
}

/** Career of the Week: the same wheel and the same league for everyone until Monday. */
function WeeklyCareerCard({ careers, onPlay }: { careers: CareerMeta[]; onPlay: (w: WeeklyCareer) => void }) {
  const w = weeklyCareer();
  const best = loadWeeklyRecords()[w.week]?.career;
  const mine = careers.filter(m => m.weekly === w.week);
  const [now] = useState(() => new Date());
  const days = Math.max(1, Math.ceil((weekEndsAt(now) - now.getTime()) / 86_400_000));
  return <button type="button" className="career-start-tile career-weekly" onClick={() => onPlay(w)}>
    <RowArt name="weekly" />
    <strong>Career of the Week</strong>
    <small>{w.draftYear ?? 2026} draft · {plural(days, 'day')} left</small>
    {best ? <small>Best Legacy {best.best} · {best.label}</small> : mine.length > 0 && <small>{mine.length} in progress</small>}
  </button>;
}

// ---------------------------------------------------------------- the Hall of Fame

/** Your players who made it: one plaque each, best legacy first. */
export function HallOfFame({ careers, onOpen }: { careers: CareerMeta[]; onOpen?: (m: CareerMeta) => void }) {
  const inducted = careers.filter(m => m.retired && m.retired.hallOfFame !== 'no').sort((a, b) => b.retired!.legacy - a.retired!.legacy);
  const retired = careers.filter(m => m.retired).length;
  if (!inducted.length) return <p className="empty-state">No one inducted yet{retired ? ` (${retired} retired career${retired === 1 ? '' : 's'} fell short)` : ''}. It takes a Legacy Score of 45; 90 makes it on the first ballot.</p>;
  return <div className="cv-hof">
    <p className="hint-text">{inducted.length} of your {retired} retired player{retired === 1 ? '' : 's'} made the Hall of Fame.</p>
    <ul>{inducted.map(m => {
      const r = careerResume(m), g = r.games, ret = m.retired!;
      const teams = [...new Set(m.years.map(y => y.teamName).filter(t => t && t !== 'Free agent'))];
      return <li key={m.id} className={ret.hallOfFame === 'first-ballot' ? 'first' : ''}>
        <div className="cv-plaque-top"><PlayerAvatar playerId={m.playerId} primaryColor="#ffd166" secondaryColor="#f4f0e6" size={56} />
          <div><span className="pixel-eyebrow">CLASS OF {Number(formatSeasonYear(ret.season)) + 3}{ret.hallOfFame === 'first-ballot' ? ' · FIRST BALLOT' : ''}</span><strong>{m.playerId}</strong>
            <small>{fy(m.years[0]?.season)} to {fy(m.years.at(-1)?.season)}{teams.length > 0 && ` · ${teams.join(', ')}`}</small></div></div>
        <p>{per(r.pts, g)} PTS · {per(r.reb, g)} REB · {per(r.ast, g)} AST · {r.pts.toLocaleString()} points{ret.rank ? ` · #${ret.rank} all time` : ''}</p>
        <TrophyShelf entries={careerShelf(m)} size={28} />
        {ret.jerseys?.length ? <small>#{m.identity.jersey} retired by {ret.jerseys.join(' and ')}</small> : null}
        {onOpen && <button className="link-button" onClick={() => onOpen(m)}>His legacy</button>}
      </li>;
    })}</ul>
  </div>;
}

// ---------------------------------------------------------------- the career

const per = (v: number, g: number) => (g ? (v / g).toFixed(1) : '0.0');
const pct = (m: number, a: number) => (a ? (m / a * 100).toFixed(1) : '—');

function StatLine({ s }: { s: SeasonStatTotals }) {
  const g = s.gamesPlayed;
  return <div className="hunt-over-stats cv-line">
    <div><small>GP</small><b><ResultCount value={g} /></b></div><div><small>PTS</small><b>{per(s.points, g)}</b></div><div><small>REB</small><b>{per(s.oreb + s.dreb, g)}</b></div>
    <div><small>AST</small><b>{per(s.ast, g)}</b></div><div><small>STL</small><b>{per(s.stl, g)}</b></div><div><small>BLK</small><b>{per(s.blk, g)}</b></div>
    <div><small>FG%</small><b>{pct(s.fgm, s.fga)}</b></div><div><small>3P%</small><b>{pct(s.tpm, s.tpa)}</b></div>
  </div>;
}

/** A per-game change from the season before, such as +2.4, beside the stat. */
function Change({ value }: { value: number | null }) {
  if (value == null || value === 0) return null;
  return <small className={`cv-change ${value > 0 ? 'is-up' : 'is-down'}`} aria-label={`${value > 0 ? 'up' : 'down'} ${Math.abs(value)} from the season before`}>
    {value > 0 ? '+' : '−'}{Math.abs(value).toFixed(1)}</small>;
}

function YearsTable({ years }: { years: CareerYear[] }) {
  if (!years.length) return null;
  const best = bestSeason(years);
  const tot = years.reduce((t, y) => ({ g: t.g + y.stats.gamesPlayed, pts: t.pts + y.stats.points, reb: t.reb + y.stats.oreb + y.stats.dreb, ast: t.ast + y.stats.ast, stl: t.stl + y.stats.stl, blk: t.blk + y.stats.blk }), { g: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0 });
  return <><CareerDetailedStats years={years} /><div className="feature-table-scroll"><table className="db-table cv-years">
    <thead><tr><th className="col-name">Season</th><th>Age</th><th className="col-name">Team</th><th>OVR</th><th>GP</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>FG%</th><th>3P%</th><th className="col-name">Team result</th><th className="col-name">Awards</th></tr></thead>
    <tbody>{years.map((y, i) => { const s = y.stats, g = s.gamesPlayed; return <tr key={y.season} className={y.season === best ? 'cv-best-season' : undefined}>
      <td className="col-name">{fy(y.season)}{y.season === best && <small className="cv-best-badge" title="Highest points, rebounds, assists, steals and blocks per game">Best season</small>}</td><td>{y.age}</td><td className="col-name">{y.teamName}</td><td>{displayRating(y.overall)}</td><td>{g}</td>
      <td>{per(s.points, g)}<Change value={seasonChange(years, i, 'pts')} /></td><td>{per(s.oreb + s.dreb, g)}<Change value={seasonChange(years, i, 'reb')} /></td><td>{per(s.ast, g)}<Change value={seasonChange(years, i, 'ast')} /></td><td>{per(s.stl, g)}</td><td>{per(s.blk, g)}</td><td>{pct(s.fgm, s.fga)}</td><td>{pct(s.tpm, s.tpa)}</td>
      <td className="col-name">{y.record ? `${y.record.w}-${y.record.l}` : ''} {y.finish ?? ''}</td>
      <td className="col-name cv-award-cell">{y.awards.map(a => a.label).join(' · ')}</td>
    </tr>; })}
      <tr className="cv-total"><td className="col-name">Career</td><td /><td className="col-name">{plural(years.length, 'season')}</td><td /><td>{tot.g}</td><td>{per(tot.pts, tot.g)}</td><td>{per(tot.reb, tot.g)}</td><td>{per(tot.ast, tot.g)}</td><td>{per(tot.stl, tot.g)}</td><td>{per(tot.blk, tot.g)}</td><td /><td /><td className="col-name">{tot.pts.toLocaleString()} pts · {tot.reb.toLocaleString()} reb · {tot.ast.toLocaleString()} ast</td><td /></tr>
    </tbody></table></div></>;
}

function Ratings({ meta }: { meta: CareerMeta }) {
  const now = valuesAt(meta.prime, meta.progress, meta.readiness);
  return <ul className="cv-ratings">{CATEGORIES.filter(c => c.id !== 'size').map(c => { const v = categoryScore(now[c.id]), top = categoryScore(meta.prime[c.id]); return <li key={c.id} className={meta.training.includes(c.id) ? 'training' : ''}>
    <span><PixelIcon name={CATEGORY_ICON[c.id]} size={13} />{c.name}</span><div className="hunt-cap-bar"><i className={v > 99 ? 'elite' : ''} style={{ width: `${Math.min(100, v)}%` }} /></div><b className={v > 99 ? 'cv-elite' : ''}>{v}</b><small>/ {top}</small></li>; })}</ul>;
}

function CareerView({ h, a, busy, progress, tradeAsked, simulationControls, onPlay, onWeek, onOpenSeason, onDiscuss, onTreat, onMentor, onDestinations, onDreams, onAutopilot, onTraining, onSign, onTrade, onRetire, onNew, onOpenUniverse, onChoice }: {
  h: NbaHistory; a: Active; busy: boolean; /** The running season, in place of the Play button (phones). */ progress: ReactNode; tradeAsked: string | null; simulationControls: ReactNode;
  onPlay: () => void; onAutopilot: (on: boolean) => void; onTraining: (t: CategoryId[], undo?: boolean) => void; onSign: (teamId: string, terms?: CareerContractTerms, confirm?: boolean) => void; onTrade: (w: TradeWish, destination?: string | string[]) => void; onRetire: () => void; onNew: () => void;
  onOpenSeason: () => void;
  onWeek: (plan: 'skills' | 'film' | 'recovery') => void;
  onDiscuss: (goal: CareerRoleGoal) => void;
  onTreat: (treatment: Treatment) => void;
  onMentor: (playerId: string) => void;
  onDestinations: (ids: string[]) => void;
  onDreams: (ids: string[]) => void;
  onOpenUniverse: (id: string) => Promise<void>;
  onChoice: (choice: CareerChoice) => void;
}) {
  const { meta, world } = a;
  const [sure, setSure] = useState(false);
  const [tab, setTab] = useRememberedTab<CareerTab>('career-player', isUniverseCareer(meta) ? CAREER_TABS : CAREER_TABS.filter(t => t !== 'universe'), 'plan');
  const [copyStatus, setCopyStatus] = useState('');
  const [agentPriority, setAgentPriority] = useState<CareerContractTerms['priority'] | ''>('');
  const [destination, setDestination] = useState('');
  // On a phone the Office is two tabs: the decisions for this season, and everything else.
  const screen = useScreen(), phone = screen !== 'wide', turned = screen === 'side', [officeMore, setOfficeMore] = useState(false);
  const planRef = useRef<HTMLElement>(null);
  if (meta.summary) return <Legacy h={h} meta={meta} onNew={onNew} />;
  if (meta.status === 'retired') return <>
    {isUniverseCareer(meta) && <UniverseJobs key={meta.id} meta={meta} world={world} onOpen={onOpenUniverse} />}
    <Legacy h={h} meta={meta} onNew={onNew} />
    <CareerLegacyChoices meta={meta} world={world} />
    {meta.years.length > 0 && <div className="career-competition-stack">
      <CareerHeadToHead playerId={meta.playerId} years={meta.years} lastSeason={world?.lastUniverseSeason} earlierSeasons={world?.earlierUniverseSeasons} />
      <CareerCompetition meta={meta} league={world?.league} />
    </div>}
    {world && isUniverseCareer(meta) && <UniverseLeague league={world.league} lastUniverseSeason={world.lastUniverseSeason}
      earlierSeasons={world.earlierUniverseSeasons} playerId={meta.playerId} draft={meta.draft} timeline={meta.years} />}
  </>;
  if (!world) return <p className="empty-state">This career's league could not be loaded from this browser.</p>;
  const found = findPlayer(world.league, world.extras, meta.playerId);
  const p = found?.player;
  const team = found?.teamId ? world.league.teams.find(t => t.teamId === found.teamId) : null;
  const last = meta.years.at(-1);
  const offers = world.phase === 'atDraft' ? freeAgentOffers(world.league, world.extras, meta) : [];
  const toggle = (id: CategoryId) => onTraining(meta.training.includes(id) ? meta.training.filter(x => x !== id) : [...meta.training, id].slice(-2));
  const rookieYear = meta.years.length === 0;
  const role = !meta.weekly && !isSandboxCareer(meta) ? careerRole(world, meta) : null;
  const injury = role ? world.league.injuries?.[meta.playerId] : undefined;
  const mentors = role?.team.seasons.filter(player => player.playerId !== meta.playerId && player.age >= Math.max(27, role.player.age + 4)) ?? [];
  const preferences = (meta.tradePreferences ?? []).filter(id => id !== found?.teamId && world.league.teams.some(team => team.teamId === id));
  const pendingOffer = offers.find(offer => offer.teamId === meta.agentOffer?.teamId);
  const offseason = world.phase === 'atDraft';
  const record = meta.recordTarget;
  const recordLeft = record ? record.total + 1 - careerRecordTotal(record.stat, meta.years, offseason ? undefined : p?.seasonStats) : 0;
  const teamId = team?.teamId;
  const overall = p ? displayOverall(p) : null;
  const prime = primeOverall(meta.prime, meta.readiness, meta.identity.pos);
  const seasonLabel = fy(world.league.season);
  const savedAt = new Date(meta.updatedAt);
  const nextDecision = pendingOffer ? 'Review your agent’s counteroffer' : injury && !injury.treatment ? 'Choose an injury return plan'
    : offers.length ? 'Review your free agency offers' : rookieYear ? 'Set your rookie training' : 'Choose your training focus';
  const tabList: { id: CareerTab; label: string }[] = [
    { id: 'plan', label: 'Office' },
    ...(last ? [{ id: 'season' as const, label: 'Recap' }] : []),
    { id: 'ratings', label: 'Ratings' },
    { id: 'competition', label: 'Rivals' },
    { id: 'history', label: 'Stats' },
    ...(isUniverseCareer(meta) ? [{ id: 'universe' as const, label: 'League' }] : []),
  ];
  const legacy = meta.years.length ? legacyScore(careerResume(meta)) : 0;
  const dreams = dreamProgress(meta);
  const dreamNote = dreamsOpen(meta) ? (dreams.length ? `${dreams.length} picked, change them until your first season` : 'Pick up to 3 before your first season')
    : `${dreams.filter(dream => dream.hit).length} of ${dreams.length} done`;
  const current = tabList.some(t => t.id === tab) ? tab : tabList[0].id;
  const more = phone && officeMore && current === 'plan';
  return <section className="career-dashboard">
    <PageBanner scene={offseason ? 'tunnel' : 'arena'} title={meta.playerId} tint={teamId ? teamColors(teamId).primary : undefined}
      kicker={`${team?.name ?? 'Free agent'} · ${seasonLabel} ${offseason ? 'offseason' : rookieYear ? 'rookie season' : 'season'}`}
      note={`#${meta.identity.jersey} · ${meta.identity.pos}${p ? ` · Age ${p.age}` : ''}`}
      figure={<PlayerAvatar playerId={meta.playerId} teamId={teamId} jerseyNumber={p?.jerseyNumber ?? meta.identity.jersey}
        heightInches={p?.attributes.physical.heightInches} age={p?.age} size={190} />}>
      <dl className="page-facts">
        <div><dt>Overall</dt><dd title={overall == null ? undefined : playerCaliber(overall)}>{overall ?? '—'}</dd></div>
        <div><dt>Prime</dt><dd>{displayRating(prime)}</dd></div>
      </dl>
      {progress || <div className="page-banner-actions">
        <button className="arena-gold page-main" disabled={busy} onClick={onPlay}><PixelIcon name="play" size={16} /> {turned ? 'Play season' : offseason ? 'Play next season' : rookieYear ? 'Play rookie season' : 'Play the season'}</button>
        <button className="arena-secondary page-side" aria-pressed={!!meta.autopilot} disabled={busy} onClick={() => onAutopilot(!meta.autopilot)}>{meta.autopilot ? 'Stop Autopilot' : 'Autopilot'}</button>
      </div>}
    </PageBanner>
    {meta.autopilotPause && <p className="career-sim-message" role="status">Autopilot stopped. {meta.autopilotPause}</p>}
    {record && <p className="career-sim-message" role="status">{recordLeft > 0
      ? `${recordLeft.toLocaleString()} ${record.stat.toLowerCase()} to pass ${record.name}`
      : `Passed ${record.name} on the all-time ${record.stat.toLowerCase()} list.`}</p>}
    {phone ? <Segments label="Your career sections" items={[...tabList, { id: 'more' as const, label: 'More' }]} current={more ? 'more' : current} onPick={id => { setOfficeMore(id === 'more'); setTab(id === 'more' ? 'plan' : id); }} />
      : <CareerNavigation label="Your career sections" items={tabList} current={current} onSelect={setTab} />}
    {current !== 'plan' && (pendingOffer || injury && !injury.treatment || offers.length > 0) && <button type="button" className="arena-secondary career-open-decision" onClick={() => {
      setTab('plan'); setOfficeMore(false);
      requestAnimationFrame(() => planRef.current?.focus());
    }}>{nextDecision} <span aria-hidden="true">›</span></button>}
    {current === 'season' && last && <section className="cv-recap career-season-recap" aria-labelledby="career-recap-title">
      <div className="career-recap-header">
        <div><h3 id="career-recap-title">{fy(last.season)} season recap</h3><p>{last.teamName}{last.record ? ` · ${last.record.w}–${last.record.l}` : ''}{last.finish ? ` · ${last.finish}` : ''}</p></div>
        <button type="button" className="arena-secondary" onClick={() => {
          const line = (s: SeasonStatTotals) => `${s.gamesPlayed} GP, ${s.minutes.toFixed(1)} MIN, ${s.points} PTS, ${s.oreb+s.dreb} REB (${s.oreb} ORB), ${s.ast} AST, ${s.stl} STL, ${s.blk} BLK, ${s.tov} TOV, ${s.pf} PF, ${s.fgm}/${s.fga} FG, ${s.tpm}/${s.tpa} 3P, ${s.ftm}/${s.fta} FT`;
          const text = [`${meta.playerId} · ${fy(last.season)} · ${last.teamName}`, line(last.stats), ...(last.playoffs ? [`Playoffs · ${line(last.playoffs)}`] : [])].join('\n');
          void Promise.resolve().then(() => navigator.clipboard.writeText(text)).then(() => setCopyStatus('Season stats copied.'), () => setCopyStatus('Could not copy season stats.'));
        }}>Copy season stats</button>
      </div>
      {copyStatus && <p role="status">{copyStatus}</p>}
      <StatLine s={last.stats} />
      <LegendsPassed h={h} meta={meta} />
      <LeagueRanks ranks={leagueRanks(world.league, world.extras, meta.playerId, last.season)} />
      <GoalList title="Season goals" results={gradeGoals(seasonGoals(meta.years.at(-2)), last)} />
      {last.awards.length > 0 ? <ul className="cv-awards">{last.awards.map(x => <li key={x.label} className={['champion', 'mvp', 'fmvp'].includes(x.key) ? 'gold' : ''}>{x.label}</li>)}</ul> : <p className="hint-text">No awards this season.</p>}
      {last.playoffs && <p className="hint-text">Playoffs: {plural(last.playoffs.gamesPlayed, 'game')}, {per(last.playoffs.points, last.playoffs.gamesPlayed)} PTS · {per(last.playoffs.oreb + last.playoffs.dreb, last.playoffs.gamesPlayed)} REB · {per(last.playoffs.ast, last.playoffs.gamesPlayed)} AST</p>}
      <Moments moments={careerMoments(meta).filter(m => m.season === last.season)} />
    </section>}
    {current === 'plan' && !more && <section className="career-plan" ref={planRef} tabIndex={-1} aria-label="Career Office">
      {last && <button type="button" className="career-last-season career-plan-wide" onClick={() => setTab('season')}>
        <span><strong>{fy(last.season)}: {per(last.stats.points, last.stats.gamesPlayed)} PTS · {per(last.stats.oreb + last.stats.dreb, last.stats.gamesPlayed)} REB · {per(last.stats.ast, last.stats.gamesPlayed)} AST</strong>
          <small>{[last.record && `${last.record.w}–${last.record.l}`, last.finish, last.awards[0]?.label].filter(Boolean).join(' · ') || last.teamName}</small></span>
        <span aria-hidden="true">›</span>
      </button>}
      {injury && <section className="cv-panel career-plan-wide career-decision" aria-label="Injury return plan"><h3 className="hunt-subhead">Injury return plan</h3><p>{plural(injury.gamesRemaining, 'game')} remaining</p>
        {!injury.treatment && <div className="career-actions">{treatmentOptions(injury).map(option => <button type="button" className="arena-secondary" disabled={busy} key={option.id} onClick={() => onTreat(option.id)}>{option.label} · {option.games} games · {option.risk}</button>)}</div>}
      </section>}
      {offers.length > 0 && <section className="cv-panel career-plan-wide career-free-agency career-decision"><h3 className="hunt-subhead">Free agency</h3>
        {p && <CareerFitReport world={world} offers={offers} player={p} />}
        {!meta.weekly && !isSandboxCareer(meta) && <label>Agent priority <select value={agentPriority} onChange={e => setAgentPriority(e.target.value as typeof agentPriority)}>
          <option value="">Original offers</option><option value="salary">Counter for higher salary</option><option value="security">Longer deal and player option</option><option value="minutes">Short deal and more minutes</option>
        </select></label>}
        {pendingOffer && meta.agentOffer && <section aria-label="Agent inbox">
          <h4>Agent inbox</h4><p>{pendingOffer.teamName} · {meta.agentOffer.years} years · ${(meta.agentOffer.salary / 1_000_000).toFixed(2)}M per year · {meta.agentOffer.terms.priority === 'security' ? 'Player option' : meta.agentOffer.terms.priority === 'minutes' ? '22+ minute rotation target' : 'Standard role'}</p>
          <button disabled={busy} onClick={() => onSign(pendingOffer.teamId, meta.agentOffer?.terms, true)}>Accept counteroffer</button>
          <button disabled={busy} onClick={() => onSign('')}>Dismiss</button>
        </section>}
        <div className="hunt-roads">{offers.map(o => <button key={o.teamId} className="hunt-road" disabled={busy} onClick={() => onSign(o.teamId, agentPriority ? { priority: agentPriority } : undefined)}><b>{o.teamName}</b><span>{OFFER_LABEL[o.kind]} · {o.years} years · ${(o.salary / 1_000_000).toFixed(1)}M/yr · No option · {agentPriority ? 'Request counteroffer' : 'Accept offer'}</span></button>)}</div>
        <p className="hint-text">Play on to let the market decide.</p></section>}
      <CareerInvitation meta={meta} world={world} busy={busy} onChoice={onChoice} />
      <section className="cv-panel career-training-panel">
        <h3 className="hunt-subhead">Training <small>Pick two to grow faster</small></h3>
        <div className="hunt-replace career-training-choices">{CATEGORIES.filter(c => c.id !== 'size').map(c => <button key={c.id} aria-pressed={meta.training.includes(c.id)} className={meta.training.includes(c.id) ? 'active' : ''} disabled={busy} onClick={() => toggle(c.id)}><PixelIcon name={CATEGORY_ICON[c.id]} size={18} />{c.name}</button>)}</div>
        {meta.trainingUndo?.checkpoint === careerDecisionCheckpoint(world, meta) &&
          <button type="button" className="link-button career-undo" disabled={busy} onClick={() => onTraining(meta.trainingUndo!.categories, true)}>Undo training change</button>}
      </section>
      <aside className="cv-panel career-season-goals">
        <CareerGoalsCard counts={countsForCareerRewards(meta)} />
        <GoalList title={offseason ? 'Next season’s goals' : 'Season goals'} goals={seasonGoals(last)} />
      </aside>
    </section>}
    {current === 'plan' && (!phone || more) && <FoldList label="More for this career">
      <Fold title="Coach and playstyle" icon="whistle" note={role ? `Coach trust ${role.trust}${role.minutes > 0 ? ` · ${role.minutes.toFixed(1)} minutes a game` : ''}` : CAREER_OFFENSE[meta.playstyle?.offense ?? 'balanced']}>
        <CareerPlaystyleChoice meta={meta} busy={busy} onChoice={onChoice} />
        {role && <section><h4>Coach meeting</h4>
          <p>Trust {role.trust}/100 · Workload {role.workload}/100 · {role.minutes.toFixed(1)} MPG</p>
          {rookieYear && <p className="hint-text">{role.team.name} wants {role.team.seasons.filter(player => player.age >= 28).length >= 6 ? '12 minutes a game from you as a reserve' : '20 minutes a game from you in the rotation'}.</p>}
          <div className="career-actions">{Object.entries(CAREER_ROLE_GOALS).map(([goal, entry]) =>
            <button className="arena-secondary" key={goal} disabled={busy} onClick={() => onDiscuss(goal as CareerRoleGoal)}>{entry.label}</button>)}</div>
          {meta.roleConversation && <p role="status">{meta.roleConversation}</p>}
          {mentors.length > 0 && <label>Veteran mentor <select disabled={busy} value={role.player.training?.plan.mentorId ?? ''} onChange={e => onMentor(e.target.value)}>
            <option value="">No assigned mentor</option>{mentors.map(player => <option key={player.playerId} value={player.playerId}>{player.playerId} · {displayOverall(player)} OVR</option>)}
          </select></label>}
          {!!meta.roleHistory?.length && <details><summary>Role progression history</summary><ol>{[...meta.roleHistory].reverse().map((entry, i) => <li key={i}>{entry.date ?? fy(entry.season)} · {entry.text}</li>)}</ol></details>}
        </section>}
        <CareerMenteeChoice meta={meta} world={world} busy={busy} onChoice={onChoice} />
        {offseason && !meta.weekly && !isSandboxCareer(meta) && <section><h4>Go week by week</h4>
          <p className="hint-text">Open camp instead of playing the whole season at once, then train a week at a time.</p>
          <button className="arena-secondary" disabled={busy} onClick={onOpenSeason}>Begin next season at camp</button>
        </section>}
        {role && !offseason && world.league.schedule.some(g => !g.played) && <section><h4>Sim a training week</h4>
          <div className="career-actions">
            <button className="arena-secondary" disabled={busy} onClick={() => onWeek('skills')}>Hard skill sessions</button>
            <button className="arena-secondary" disabled={busy} onClick={() => onWeek('film')}>Light film sessions</button>
            <button className="arena-secondary" disabled={busy} onClick={() => onWeek('recovery')}>Recovery week</button>
          </div>
          <Tip>Hard sessions build skills with more workload. Film builds familiarity. Recovery clears fatigue.</Tip>
        </section>}
      </Fold>
      <Fold title="Locker room" icon="hanger" note="Make it yours with coins"><LockerDecor meta={meta} teamId={teamId} /></Fold>
      <Fold title="Hall of Fame and records" icon="shelf" note={`Legacy ${legacy.toLocaleString()} · ${hallOfFameProgress(legacy).status === 'no' ? '45 gets you in' : 'on a Hall of Fame pace'}`}>
        {meta.years.length > 0 && <HallOfFameMeter legacy={legacy} />}
        {world.league.universe && <GenerationChase lineage={world.league.universe} meta={meta} />}
        <CareerRecordChase history={h} meta={meta} world={world} busy={busy} onChoice={onChoice} />
        <p className="hint-text">{[overall != null && playerCaliber(overall), meta.godMode && `${godModeLabel(meta.godMode)} active`,
          meta.draft && (meta.draft.pick ? `Drafted #${meta.draft.pick} by ${meta.draft.teamName}` : `Undrafted in ${formatDraftYear(meta.draft.season)}`),
          meta.squadStar && squadStarLine(h, meta.squadStar)].filter(Boolean).join(' · ')}</p>
      </Fold>
      {(dreamsOpen(meta) || dreams.length > 0) && <Fold title="Career dreams" icon="dream" note={dreamNote}><CareerDreams meta={meta} busy={busy} onDreams={onDreams} /></Fold>}
      {offseason && found?.teamId && !tradeAsked && <Fold title="Request a trade" icon="swap" note={`Leave ${team?.name}`}>
        <div className="career-actions"><button className="arena-secondary" disabled={busy} onClick={() => onTrade('contender')}>To a contender</button><button className="arena-secondary" disabled={busy} onClick={() => onTrade('role')}>For a bigger role</button><button className="arena-secondary" disabled={busy} onClick={() => onTrade('anywhere')}>Anywhere but here</button></div>
        {!meta.weekly && !isSandboxCareer(meta) && <div className="career-actions">
          <label>Preferred destinations <select value={destination} onChange={e => setDestination(e.target.value)}>
            <option value="">Select team</option>{world.league.teams.filter(t => t.teamId !== found.teamId && !preferences.includes(t.teamId)).map(t => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}
          </select></label><button className="arena-secondary" disabled={!destination || busy || preferences.length >= 3} onClick={() => { onDestinations([...preferences, destination]); setDestination(''); }}>Add to ranking</button>
          {preferences.length > 0 && <><ol>{preferences.map((id, i) => <li key={id}>{world.league.teams.find(t => t.teamId === id)?.name} {i > 0 && <button className="arena-secondary" type="button" disabled={busy} onClick={() => { const order = [...preferences]; [order[i - 1], order[i]] = [order[i], order[i - 1]]; onDestinations(order); }}>Move up</button>} <button className="arena-secondary" type="button" disabled={busy} onClick={() => onDestinations(preferences.filter(value => value !== id))}>Remove</button></li>)}</ol><button className="arena-secondary" disabled={busy} onClick={() => onTrade('anywhere', preferences)}>Ask your agent</button></>}
        </div>}
      </Fold>}
      {meta.notes.length > 0 && <Fold title="Career updates" icon="news" note={meta.notes.at(-1)}>
        <ul className="career-news">{meta.notes.map((note, index) => <li key={`${index}-${note}`}>{note}</li>)}</ul>
      </Fold>}
      {(meta.duo || meta.mentee || currentMentee(world, meta) || !!meta.international?.length) && <Fold title="Duo, mentee and country" icon="ball" note={meta.duo?.playerId ?? meta.mentee?.playerId ?? 'International career'}>
        <CareerLegacyChoices meta={meta} world={world} />
      </Fold>}
      <Fold title="Career settings" icon="settings" className="career-sim-settings" note={`${careerDetail(meta) === 'fast' ? 'Fast' : 'Full'} simulation · Auto-retire ${meta.autoRetire === false ? 'off' : 'on'}`}>
        <div className="career-options-body">
          {simulationControls}
          <CareerDuoStart meta={meta} world={world} busy={busy} onChoice={onChoice} />
          {offseason && <div className="career-actions">{sure ? <>
            <button className="danger" disabled={busy} onClick={onRetire}>Yes, retire now</button>
            <button className="arena-secondary" onClick={() => setSure(false)}>Cancel</button>
          </> : <button className="arena-secondary" disabled={busy} onClick={() => setSure(true)}>Retire player…</button>}</div>}
          <p className="hint-text">{Number.isFinite(savedAt.valueOf()) && <>Saved <time dateTime={savedAt.toISOString()}>{savedAt.toLocaleString()}</time></>}
            {world.league.calendarDate && <> · League date <time dateTime={world.league.calendarDate}>{world.league.calendarDate}</time></>}</p>
        </div>
      </Fold>
    </FoldList>}
    {current === 'ratings' && <div className="career-ratings-layout">
      <section className="cv-panel"><h3 className="hunt-subhead">Ratings <small>Current / prime</small></h3><Ratings meta={meta} />{p && <Traits p={p} />}</section>
      <aside className="cv-panel"><h3 className="hunt-subhead">Player card</h3>
        <CareerCard meta={meta} overall={p ? calculateOverall(p) : null} age={p?.age} teamName={team?.name ?? 'Free agent'} teamId={teamId ?? null} prime={prime} />
        <PrototypeCard shape={primeShape(meta.prime)} h={h} />
      </aside>
    </div>}
    {current === 'history' && <><OverallChart years={meta.years} />{meta.years.length ? <><YearsTable years={meta.years} /><RivalPanel r={draftRival(world.league, world.extras, meta.playerId)} /><CareerRecords history={h} years={meta.years} /><CareerMilestones meta={meta} world={world} /></> : <p className="empty-state">No seasons played yet.</p>}</>}
    {current === 'competition' && <div className="career-competition-stack" key={meta.id}>
      <CareerHeadToHead playerId={meta.playerId} years={meta.years}
        liveLeague={offseason ? undefined : world.league} lastSeason={world.lastUniverseSeason} earlierSeasons={world.earlierUniverseSeasons} />
      <CareerCompetition meta={meta} league={world.league} live={!offseason} />
    </div>}
    {current === 'universe' && <>
      <UniverseLeague league={world.league} lastUniverseSeason={world.lastUniverseSeason} earlierSeasons={world.earlierUniverseSeasons} playerId={meta.playerId} draft={meta.draft} timeline={meta.years} />
      {world.league.universe && <UniverseArchive league={world.league} active={meta} />}
    </>}
  </section>;
}

type CareerTab = 'plan' | 'season' | 'ratings' | 'history' | 'competition' | 'universe';
const CAREER_TABS: readonly CareerTab[] = ['plan', 'season', 'ratings', 'history', 'competition', 'universe'];

/** What each rating past 99 (and height past 7'0") does for him; locked ones show what to train toward. */
function Traits({ p }: { p: import('../../simulation/types').PlayerSeason }) {
  return <><h3 className="hunt-subhead">Superstar traits <small>(ratings past 99 unlock them; full power at 110)</small></h3>
    <ul className="cv-traits">{superstarTraits(p.attributes).map(t => <li key={t.id} className={t.active ? 'on' : ''}>
      <span className="cv-trait-name"><PixelIcon name={t.active ? 'star' : 'lock'} size={14} /> <b>{t.name}</b> <small>{t.category} {t.id === 'tower' ? `${Math.floor(t.rating / 12)}'${t.rating % 12}"` : t.rating}</small></span>
      <div className="hunt-cap-bar" aria-label={`${Math.round(t.progress * 100)}% of full power`}><i className={t.active ? 'elite' : ''} style={{ width: `${Math.round(t.progress * 100)}%` }} /></div>
      <small>{t.effect}</small>
      <small className={`cv-signature ${t.signed ? 'on' : ''}`}>{t.signed ? `Signature move unlocked: ${t.signature}` : `Full power unlocks the signature move "${t.signature}"`}</small>
    </li>)}</ul></>;
}

function GoalList({ title, goals, results }: { title: string; goals?: { id: string; text: string }[]; results?: { id: string; text: string; hit: boolean; got: string }[] }) {
  const rows = results ?? goals ?? [];
  if (!rows.length) return null;
  const hit = results?.filter(r => r.hit).length;
  return <div className="cv-goals"><h3 className="hunt-subhead">{title}{results && <small> ({hit} of {results.length} hit)</small>}</h3>
    <ul>{rows.map(g => { const r = results?.find(x => x.id === g.id); return <li key={g.id} className={r ? (r.hit ? 'hit' : 'miss') : ''}>
      <PixelIcon name={r ? (r.hit ? 'check' : 'cross') : 'star'} size={12} /> {g.text}{r && <small> · {r.got}</small>}</li>; })}</ul></div>;
}

function LeagueRanks({ ranks }: { ranks: { stat: string; rank: number; value: number }[] }) {
  const top = ranks.filter(r => r.rank <= 15);
  if (!top.length) return null;
  return <ul className="cv-ranks" aria-label="League ranks">{top.map(r => <li key={r.stat} className={r.rank === 1 ? 'gold' : r.rank <= 5 ? 'top' : ''}>
    <b>#{r.rank}</b> in {r.stat} <small>({r.value.toFixed(1)})</small></li>)}</ul>;
}

/** Your draft class's number one (or number two, if you went first), on career totals. */
function RivalPanel({ r }: { r: DraftRival | null }) {
  if (!r || (!r.you.seasons && !r.rival.seasons)) return null;
  const pg = (n: number, g: number) => (g ? (n / g).toFixed(1) : '0.0');
  const row = (x: DraftRival['you'], label: string) => <tr><td className="col-name">{label}</td><td className="col-name">{x.name}</td><td>{x.pick ? `#${x.pick}` : '—'}</td><td>{displayRating(x.ovr)}</td><td>{x.g}</td><td>{pg(x.pts, x.g)}</td><td>{pg(x.reb, x.g)}</td><td>{pg(x.ast, x.g)}</td><td>{x.pts.toLocaleString()}</td></tr>;
  const ahead = r.you.pts >= r.rival.pts;
  return <div className="cv-panel"><h3 className="hunt-subhead">Draft-class rival <small>({r.draftYear} draft · {ahead ? 'you lead on career points' : 'he leads on career points'})</small></h3>
    <div className="feature-table-scroll"><table className="db-table"><thead><tr><th className="col-name" /><th className="col-name">Player</th><th>Pick</th><th>OVR</th><th>GP</th><th>PTS</th><th>REB</th><th>AST</th><th>Total PTS</th></tr></thead>
      <tbody>{row(r.you, 'You')}{row(r.rival, 'Rival')}</tbody></table></div></div>;
}

function Moments({ moments, title = 'Moments' }: { moments: Moment[]; title?: string }) {
  if (!moments.length) return null;
  return <div className="cv-moments"><span className="pixel-eyebrow">{title.toUpperCase()}</span>
    <ul>{moments.map((m, i) => <li key={i} className={m.big ? 'big' : ''}><small>{fy(m.season)} · age {m.age}</small><span>{m.text}</span></li>)}</ul></div>;
}

// ---------------------------------------------------------------- legacy

function Legacy({ h, meta, onNew }: { h: NbaHistory; meta: CareerMeta; onNew: () => void }) {
  const [copied, setCopied] = useState(false);
  const [all, setAll] = useState(false);
  const r = careerResume(meta), score = meta.summary ? meta.retired!.legacy : legacyScore(r), list = top100(h), rank = top100Rank(list, score);
  const ret = meta.retired!;
  const g = r.games;
  const shelf = [['titles', 'Championships'], ['fmvp', 'Finals MVP'], ['mvp', 'MVP'], ['allNba1', 'All-NBA 1st'], ['allNba2', 'All-NBA 2nd'], ['allNba3', 'All-NBA 3rd'], ['allStar', 'All-Star'], ['dpoy', 'DPOY'], ['allDef1', 'All-Defense 1st'], ['allDef2', 'All-Defense 2nd'], ['roy', 'Rookie of the Year']] as const;
  const rows = list.map(e => ({ rank: e.rank, name: e.name, score: e.score, me: false }));
  if (rank) rows.splice(rank - 1, 0, { rank, name: meta.playerId, score, me: true });
  const shown = all ? rows : rank ? rows.slice(Math.max(0, rank - 6), rank + 5) : rows.slice(-5);
  const share = [`${meta.playerId}: ${plural(meta.years.length, 'season')}, ${per(r.pts, g)} PPG / ${per(r.reb, g)} RPG / ${per(r.ast, g)} APG`,
    shelf.filter(([k]) => r[k] > 0).map(([k, l]) => `${r[k]}x ${l}`).join(', '),
    `Hall of Fame: ${ret.hallOfFame === 'first-ballot' ? 'first ballot' : ret.hallOfFame === 'yes' ? 'yes' : 'no'} · ${rank ? `#${rank} all time` : 'outside the all-time Top 100'} (Court Vision Career Mode)`].filter(Boolean).join('\n');
  return <section className="hunt-stage hunt-over cv-page career-retirement">
    <div className="cv-panel career-retirement-hero">
      <div className="cv-legacy-card"><CareerCard meta={meta} overall={meta.summary?.peak ?? meta.years.reduce((m, y) => Math.max(m, y.overall), 0)} teamName={meta.years.at(-1)?.teamName ?? ''} /></div>
      <div className="career-retirement-copy">
        <header className="career-retirement-title">
          <div><span>Retired at {ret.age} · {formatSeasonYear(ret.season)}</span><h2>{meta.playerId}</h2></div>
          {ret.hallOfFame !== 'no' && <div aria-hidden="true"><ResultCrest celebrateWin label="" /></div>}
        </header>
        <dl className="career-record-grid">
          <div className="career-record"><dt>Legacy rank</dt><dd>{rank ? `#${rank}` : '—'}</dd></div>
          <div className="career-record"><dt>Hall of Fame</dt><dd>{ret.hallOfFame === 'first-ballot' ? 'First ballot' : ret.hallOfFame === 'yes' ? 'Inducted' : 'No'}</dd></div>
          <div className="career-record"><dt>Legacy score</dt><dd><ResultCount value={Number(score)} decimals={1} /></dd></div>
          <div className="career-record"><dt>Seasons</dt><dd>{meta.years.length}</dd></div>
        </dl>
      </div>
    </div>
    <StatuePanel meta={meta} />
    <CareerDreams meta={meta} />
    {meta.years.length > 0 && <CareerRecords history={h} years={meta.years} retired />}
    {countsForCareerRewards(meta) && <><RelicReward rewardKey={careerRewardKey(meta)} /><RelicCase /></>}
    {careerRankReason(meta)
      ? <p className="hint-text">{careerRankReason(meta)}</p>
      : <ClaimRankCard id={`career:${meta.id}`} board={{ kind: 'players' }} score={Math.round(ret.legacy)} scored={`Your career scored ${ret.legacy.toFixed(1)}`} where="globally" />}
    <h3 className="hunt-subhead">Career</h3>
    <div className="hunt-over-stats cv-line">
      <div><small>GAMES</small><b><ResultCount value={g} /></b></div><div><small>POINTS</small><b><ResultCount value={r.pts} /></b></div><div><small>REBOUNDS</small><b><ResultCount value={r.reb} /></b></div><div><small>ASSISTS</small><b><ResultCount value={r.ast} /></b></div>
      <div><small>PPG</small><b>{per(r.pts, g)}</b></div><div><small>RPG</small><b>{per(r.reb, g)}</b></div><div><small>APG</small><b>{per(r.ast, g)}</b></div>
      <div><small>STEALS</small><b>{r.stl.toLocaleString()}</b></div><div><small>BLOCKS</small><b>{r.blk.toLocaleString()}</b></div>
    </div>
    {ret.jerseys && ret.jerseys.length > 0 && <div className="hunt-result won cv-jersey"><span className="pixel-eyebrow">JERSEY RETIREMENT</span><h2>#{meta.identity.jersey} hangs in the rafters</h2><p>Retired by {ret.jerseys.join(' and ')}.</p></div>}
    <h3 className="hunt-subhead">Trophy shelf</h3>
    <TrophyShelf entries={careerShelf(meta)} empty="No major awards." />
    <h3 className="hunt-subhead">All-time Top 100 {rank ? '' : <small>(he is outside it: it takes a Legacy Score above {Math.min(...list.map(e => e.score))})</small>}</h3>
    <ol className="cv-top">{shown.map(e => <li key={`${e.rank}-${e.name}`} className={e.me ? 'me' : ''}><span>#{e.me ? e.rank : e.rank + (rank && e.rank >= rank ? 1 : 0)}</span><b>{e.name}</b><small>{e.score}</small></li>)}</ol>
    <button className="link-button" onClick={() => setAll(!all)}>{all ? (rank ? 'Show the players around him' : 'Show the bottom of the list') : 'Show the whole Top 100'}</button>
    {meta.summary ? <Tip>This is the record your account keeps. If you played this career on another device, that one still has every season.</Tip> : <>
      <OverallChart years={meta.years} />
      <Moments moments={careerMoments(meta)} title="Career moments" />
      <YearsTable years={meta.years} />
    </>}
    <div className="contest-actions"><button className="primary" onClick={onNew}>New career</button><ShareCardButton fileName={`${meta.playerId.replace(/\W+/g, '-')}-legacy.png`} text={share} spec={{
      kicker: `${meta.weekly ? `Career of the Week ${meta.weekly}` : 'Career Mode'} · ${meta.years.length} season${meta.years.length === 1 ? '' : 's'}${meta.draftYear ? ` · ${meta.draftYear} draft class` : ''}`, title: meta.playerId,
      subtitle: `${per(r.pts, g)} PTS · ${per(r.reb, g)} REB · ${per(r.ast, g)} AST · ${r.pts.toLocaleString()} career points`,
      badge: ret.hallOfFame === 'first-ballot' ? 'HALL OF FAME · FIRST BALLOT' : ret.hallOfFame === 'yes' ? 'HALL OF FAME' : undefined,
      stats: [{ label: 'All-time', value: rank ? `#${rank}` : '—' }, { label: 'Titles', value: String(r.titles) }, { label: 'MVPs', value: String(r.mvp) }, { label: 'All-Star', value: String(r.allStar) }],
      lines: [...shelf.filter(([k]) => r[k] > 0 && !['titles', 'mvp', 'allStar'].includes(k)).map(([k, l]) => `${r[k]}× ${l}`), ...(ret.jerseys?.length ? [`#${meta.identity.jersey} retired by ${ret.jerseys.join(' and ')}`] : [])],
      avatar: { playerId: meta.playerId, jersey: meta.identity.jersey }, accent: ret.hallOfFame !== 'no' ? 'gold' : 'orange',
    }} /><button onClick={() => navigator.clipboard?.writeText(share).then(() => setCopied(true), () => {})}>{copied ? 'Copied!' : 'Copy as text'}</button></div>
    {meta.weekly && <PostScore board="career" week={meta.weekly} guestPitch={false} />}
  </section>;
}

function CareerMilestones({ meta, world }: { meta: CareerMeta; world: CareerWorld }) {
  const byTeam = new Map<string, { points: number; team: string }>();
  for (const year of meta.years) {
    if (!year.teamId) continue;
    const tally = byTeam.get(year.teamId) ?? { points: 0, team: year.teamName };
    byTeam.set(year.teamId, { ...tally, points: tally.points + year.stats.points });
  }
  const players = [...world.league.teams.flatMap(team => team.seasons), ...(world.league.retiredPlayers ?? []).flatMap(row => row.finalSeasonData ? [row.finalSeasonData] : [])];
  const seasons = new Map(meta.years.map(year => [year.season, year.teamId]));
  const former = players.filter(player => player.playerId !== meta.playerId && player.careerHistory?.some(year => !!year.teamId && seasons.get(year.season) === year.teamId))
    .sort((a, b) => calculateOverall(b) - calculateOverall(a)).slice(0, 10);
  const resume = careerResume(meta);
  const records = [...byTeam].flatMap(([id, tally]) => ['pts', 'reb', 'ast'].flatMap(key => {
    const entries = world.league.recordBook?.game[`franchise:${id}:rs:${key}`];
    const rank = entries?.findIndex(entry => entry.playerId === meta.playerId) ?? -1;
    return rank >= 0 ? [{ team: tally.team, rank: rank + 1, stat: key.toUpperCase(), entry: entries![rank] }] : [];
  }));
  return <details className="career-options"><summary>Milestones and former teammates</summary>
    <p>{resume.pts.toLocaleString()} career points · {resume.pts >= 10_000 ? '10,000-point milestone reached' : `${(10_000 - resume.pts).toLocaleString()} to 10,000`}</p>
    {byTeam.size > 0 && <ul>{[...byTeam.values()].map(tally => <li key={tally.team}>{tally.team} · {tally.points.toLocaleString()} regular-season points</li>)}</ul>}
    {records.length > 0 && <ul aria-label="Franchise single-game records">{records.map(record => <li key={record.team + record.stat}>
      {record.team} · #{record.rank} in single-game {record.stat} · {record.entry.value.toLocaleString()} · {fy(record.entry.season)}
    </li>)}</ul>}
    {former.length > 0 && <p>Former teammates · {former.map(player => player.playerId).join(', ')}</p>}
  </details>;
}
