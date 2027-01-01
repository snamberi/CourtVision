import type { Shared } from './share/shareCode';
import { nightKeys } from './arena/arenaNight';
import './components/extrasRooms.css';
import './components/rosterWorkspace.css';
import { LeagueAwardProvider } from './components/AwardStudio';
import { audioCue } from './audio/gameAudio';
import { PagePins } from './components/qol/PagePins';
import { finishDevelopment } from './simulation/developmentCheckpoint';
import { noteCurryHigh } from './profile/curryAchievement';
import { useEventPlaytime } from './retention/useEventPlaytime';
import { PickemCard } from './components/PickemCard';
import { COACH_ONLY_HIDDEN, franchiseRoleOf, GM_ONLY_HIDDEN } from './simulation/coachOnly';
import { FranchiseOffice } from './components/FranchiseOffice';
import { CoachOnlyCard, CoachOnlyNotice } from './components/CoachOnlyCard';
import { HistoryTour, historyTourDone } from './components/HistoryTour';
import { RewindPage } from './components/RewindPage';
import { prepareRewind } from './storage/saves';
import { DynastyDesk } from './components/DynastyDesk';
import { TeamLink } from './components/TeamLink';
import { TabBanner, hasTabBanner } from './components/page/TabBanner';
import { questXp } from './tutorial/quests';
import { canStartUniverseDraft, prepareUniverseDraft } from './career/universeHandoff';
import type { ClassStrength } from './career/classStrength';
import { ClassStrengthStart } from './components/career/ClassStrengthStart';
import type { CareerWorld } from './career/storage';
import type { SquadStar } from './career/squadStar';
import { appendInbox, loadInbox, unreadCount } from './inbox';
import { nextFranchiseDecision } from './navigation/franchiseDecision';
import { InboxPage } from './components/InboxPage';
import { SeasonPreviewPage } from './components/SeasonPreviewPage';
import { withSeasonPreview } from './simulation/seasonPreview';
import { LineupLabPage } from './components/LineupLabPage';
import { TwoWayCard } from './components/TwoWayCard';
import { assignHoldouts } from './simulation/holdouts';
import { RosterResetPreview } from './components/RosterResetPreview';
import { RealVsYoursPage } from './components/RealVsYoursPage';
import { DynastyRankingsPage } from './components/DynastyRankingsPage';
import { momentById } from './history/moments';
import { plural } from './lib/humanize';
import { initializeCoaching } from './simulation/staffManagement';
import { HOLIDAYS, noteHolidayFinish, type HolidayId } from './retention/holiday';
import { setupCup } from './simulation/cup';
import { advanceDeadlineHour, deadlineClock, describeDeadlineTrade, isBlockbuster, isDeadlineDayDue, isDeadlineDayOpen, openDeadlineDay, runToDeadline, scheduleDeadlineDay, tradeDeadlineEnabled, type DeadlineHourResult } from './simulation/deadlineDay';
import { TeamLinksProvider } from './components/TeamLink';
import { ConfirmationDialog } from './components/ConfirmationDialog';
import { SANDBOX_TABS, canEditTeam } from './navigation/permissions';
import { TeamIdentityProvider } from './visuals/TeamIdentityContext';
import { SeasonSimulationStatus } from './components/SeasonSimulationStatus';
import { SaveRecoveryPanel } from './components/SaveRecoveryPanel';
import { parseRoute, routeHash, type Tab } from './navigation/routes';
import { CLAN_JOIN_KEY } from './cloud/clubs';
import { INVITE_LINK, holdInvite } from './cloud/friendInvite';
import type { ArcadeTab } from './components/arcade/Arcade';
import type { Challenge, CreateChoice } from './components/FranchiseCreate';
import type { GamesId } from './worldGames/mode';
import { applyCreateSettings, type CreateSettings } from './menu/createSettings';
import { runWorldGamesIfDue, resolvePending } from './worldGames/league';
import { awardHash, awardViewOf, type AwardView } from './navigation/awardRoute';
import { useGameHistory } from './navigation/useGameHistory';
import { manageCoachRosters, normalizeRosterRules, ROSTER_LIMITS } from './simulation/coachRosters';
import { currentDraftOrder } from './simulation/gm';
import { marketPrice } from './simulation/pricing';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import './pixel.css';
import './tutorial.css';
import './polish.css';
import './awards.css';
import './contrast.css';
import './frontOffice.css';
import './design.css';
import './features.css';
import './theme/themes.css';
import './theme/looks.css';
import './theme/cosmetics.css';
import './theme/glitch.css';
import './theme/frozen.css';
import './theme/holiday.css';
import './theme/inferno.css';
import { CoachGuide } from './components/tutorial/CoachGuide';
import { SeasonRoadMap } from './components/tutorial/SeasonRoadMap';
import { FirstSeasonChecklist } from './components/tutorial/FirstSeasonChecklist';
import { UnlockNotice } from './components/tutorial/UnlockNotice';
import { LessonsSettingsCard } from './components/tutorial/LessonsSettingsCard';
import { FIRST_GAME_YEAR, FIRST_LEAGUE_NAME, leaveFirstGame, nextGameOf } from './tutorial/firstGame';
import { createTutorial, markVisited, navModeOf, readPreferredNavMode, readTourSeen, rememberNavMode, rememberTourSeen, tutorialOf, updateTutorial, type NavMode, type TutorialState } from './tutorial/tutorialState';
import { featureForTab, featureStatuses, lockedFeatures, newTabs as newFeatureTabs, pendingUnlockNotices, type Feature } from './tutorial/unlocks';
import { lessonStatuses, LESSONS, type HintId, type Lesson } from './tutorial/lessons';
import { hintStep, tourSteps, QUICK_STOPS } from './tutorial/guide';
import { PHASE_NAMES, seasonRoadMap } from './tutorial/roadmap';
import { FranchiseContext } from './components/FranchiseContext';
import { nextPostseasonGame, playToTeamGame } from './simulation/bigGames';
import { GamesStrip } from './components/GamesStrip';
import { CapOptions, DisplayOptions, SeasonOptions } from './components/LeagueOptions';
import { BoxScoreEditor, GodPlayerActions, GodTeamActions } from './components/GodTools';
import { followedMove, godModeOn, setFollow, takeTeam, teamOfPlayer } from './simulation/godTools';
import { forcedWinner } from './simulation/forcedGame';
import { seasonMoment } from './simulation/seasonMoment';
import { PixelIcon } from './components/PixelIcon';
import { menuArt } from './menu/art';
import { readMenuDesign } from './menu/design';
import { buildDemoTeam } from './simulation/presets/samplePlayers';
import { simulateGame, type LiveCoachingCommand } from './simulation/engine/game';
import { compactLeagueLogs } from './simulation/logPacking';
import { DEFAULT_GAME_SETTINGS } from './simulation/types';
import { needsHistoricalStyles } from './simulation/engine/teamMatchup';
import type { GameResult } from './simulation/boxscore';
import type { League, LeagueTeam } from './simulation/league';
import { generateRoundRobinSchedule, simulateFullRound, simulateToRound, roundTargetForTeamGames, roundTargetForDays, sortUnplayedByRound, gamesRemainingForTeam, computeStandings, isAllStarBreakPending } from './simulation/league';
import { generateFullLeague } from './simulation/leagueGenerator';
import { developOffseasonLeague } from './simulation/engine/development';
import { followsRealDevelopment } from './simulation/realDevelopmentGate';
import { applyHistoricalRosters } from './history/realRollover';
import { enforceSticky } from './simulation/sticky';
import { collectPress } from './simulation/press';
import { pendingDecisions, chooseTreatment } from './simulation/medical';
import { InjuryDecisionDialog } from './components/InjuryDecisionDialog';
import { QuickJump, ShortcutHelp } from './components/QuickJump';
import { typingIn, type JumpItem } from './navigation/quickJump';
import { type LeagueSettingsSub, FRANCHISE_HUBS, isTradePart, managementMenuFor, visibleNavItems } from './navigation/menu';
import { crowdFill, arenaLevels } from './simulation/business';
import { useBackgroundJobs } from './workers/useBackgroundJobs';
import { ToastStack, type ToastData } from './components/ToastStack';
import { PrivacyLink } from './components/PrivacyLink';
import { ConsentBanner, CookieSettingsLink } from './consent/ConsentBanner';
import { AD_CONFIG } from './ads/adConfig';
import { loadGoogleConsentTool } from './ads/adsense';
import { IS_DESKTOP_BUILD } from './appMode';
import { MenuNavigation } from './components/MenuNavigation';
import { SectionLinks } from './components/menu/SectionLinks';
import { MenuScreen } from './components/menu/MenuScreen';
import { SettingsNavigation } from './components/SettingsNavigation';
import type { ModeEntry } from './menu/modeCatalog';
import { menuHash, menuSectionOf, type MenuSection } from './menu/sections';
import { MainMenu, type GameMode, type RealLeagueOptions } from './components/MainMenu';
import './components/franchiseWorkspace.css';
const SettingsPage = lazy(() => import('./components/SettingsPage').then(m => ({ default: m.SettingsPage })));
import { ChooseTeamScreen } from './components/ChooseTeamScreen';
import { retireJerseyNumber, unretireJerseyNumber } from './simulation/league';
import { woreTheJersey } from './simulation/jerseys';
import { collectPlayerIds, withUniquePlayerId } from './simulation/playerIds';
import { repairDuplicatePlayerIds } from './simulation/playerIntegrity';
import { syncLeaguePotentials } from './simulation/potentialMigration';
import { backfillRecordBook } from './simulation/records';
import type { AwardSettings } from './components/LeagueSettingsPage';
const LeagueSettingsPage = lazy(() => import('./components/LeagueSettingsPage').then(m => ({ default: m.LeagueSettingsPage })));
import { DEFAULT_LEAGUE_RULES } from './simulation/leagueRules';
import { rivalryBadge } from './simulation/rivalry';
import { rivalryWeekGame, rivalryHype } from './simulation/rivalryWeek';
import { duoKeys } from './simulation/chemistryWeb';
import { coachLook } from './visuals/coachLook';
import { ownerBest, OWNER_REWARD } from './profile/cosmetics';
import { startOwnership, recordOwnerLegacy } from './simulation/ownerBox';
import { ensureGmRivals } from './simulation/gmRivals';
import type { Speech } from './simulation/halftime';
import type { NbaHistory } from './history/nbaHistoryData';
import { HistoricalSettingsCard } from './components/HistoricalSettingsCard';
import { GameLengthCard } from './components/GameLengthPicker';
import { migrateHistoricalLeague } from './history/migrateHistorical';
import { CURRENT_HISTORICAL_ATTRIBUTES } from './history/datasetInfo';
import { stripNameYears } from './history/nameYears';
import { DEFAULT_CAP_SETTINGS, DEFAULT_TRADE_SETTINGS, DEFAULT_GM_FLAGS, generateDraftClass, pickDraftClassSize, buildTwoRoundDraftOrder, generateFutureDraftPicks, isTradeDeadlinePassed, simulateUntilTradeDeadline, waiveToFreeAgency, toggleTradeBlock, type GMLeagueExtras, type Contract, type TradeDifficulty, type TradeProposal } from './simulation/gm';
import { RNG } from './simulation/engine/rng';
import { beginNewSeasonRoster, finalizeNewSeasonSchedule, type SeasonTransitionSummary } from './simulation/seasonTransition';
import { acceptJobOffer, becomeSpectator, ensureFrontOffice, markSandboxUse, isOfficialLeague, ACHIEVEMENT_BY_ID, type OwnerReview } from './simulation/frontOffice';
const JobOffersDialog = lazy(() => import('./components/FrontOfficePanels').then(m => ({ default: m.JobOffersDialog })));
const OwnerReviewDialog = lazy(() => import('./components/FrontOfficePanels').then(m => ({ default: m.OwnerReviewDialog })));
import { recordLeagueLegacy } from './storage/gmLegacy';
import { usePlayClock } from './retention/usePlayClock';
import { noteWeekRun } from './retention/weekLog';
import { duelFromHash, savePendingDuel } from './retention/duel';
import { challengeProgress, recordRebuild, scenarioById } from './simulation/rebuildChallenge';
import { weeklyRebuild, recordWeekly, TWISTS, type WeeklyRebuild } from './retention/weekly';
import { decodeLeagueCode, encodeLeagueCode, type LeagueOrigin } from './retention/leagueCode';
import { recordCodeResult } from './retention/codeResults';
import { syncIfStale } from './cloud/sync';
import { getAccount } from './cloud/account';
import { pageIsCurrent } from './cloud/accountSlots';
import { LEAVING_EVENT } from './cloud/accountSwitch';
import { canAdvance, type OnlineLeague } from './cloud/onlineLeague';
import { OnlineBar, progressMark, type OnlineSession } from './components/cloud/OnlineBar';
import { track, trackOnce } from './analytics/track';
import { newPlayerStep } from './analytics/newPlayer';
const ChallengeBanner = lazy(() => import('./components/ChallengeBanner').then(m => ({ default: m.ChallengeBanner })));
import { ScenarioChallengeProgress, ScenarioCodeCreator } from './components/ScenarioChallenge';
import { readScenarioCode } from './retention/scenarioCode';
import { saveFilmMoment } from './simulation/filmRoom';
import { rebuildSnapshot } from './simulation/rebuildSnapshot';
import { DailyGoalsCard } from './components/DailyGoalsCard';
import { LeagueCodeBox } from './components/LeagueCodeBox';
import { updateDailyGoals, todayUtc } from './profile/dailyGoals';
import { FEATS_EVENT } from './profile/feats';
import { LEGACY_EVENT } from './storage/gmLegacy';
import { DAILY_EVENT } from './profile/dailyGoals';
import { BackupPanel } from './components/BackupPanel';
import { canPlaySummerLeague, ensureUpcomingDraftClass, simulateSummerLeague } from './simulation/draftSeason';
import { runLeagueAIPass, autoDraftAIPicksUntilUserTurn, simEntireDraft, runFreeAgencyAI } from './simulation/aiGM';
import { autoRunAllStarWeekend, autoFinishSeason } from './simulation/autoPlay';
import { autoHandleDesk, hasDeskWork } from './simulation/handsOff';
import { tickOwnerDemand, demandProgress } from './simulation/ownerDemand';
import { hasSecret } from './relics/relics';
import { catchUpGLeague } from './simulation/gLeague';
import { payXp, unpaidSeconds, type PayMode } from './profile/xpPay';
import { rewardRun, FRANCHISE_TITLE_SPINS } from './relics/rewards';
import { teamGamesPlayed as chatTeamGames } from './social/gmPosts';
import { readChatSeen, markChatSeen } from './social/prefs';
import { startDynasty } from './simulation/dynasty';
import { startDecade } from './simulation/decadeChallenge';
import { collectLockerEvents } from './simulation/lockerRoom';
import { claimQuests, questsXp } from './tutorial/quests';
import { startGmCareer, joinTeam, aiUserTeam, ROLE_LOCKED, gmRole, takeGmOffer } from './simulation/gmCareer';
import { GmCareerCard } from './components/GmCareerCard';
import { LockerRoomCard } from './components/LockerRoomCard';
import { autoGeneratePlayoffBracket, simulateFullPlayoffs, simulatePlayoffGameDay, type PlayoffBracket } from './simulation/playoffs';
import { rosterComplianceIssues } from './simulation/rosterRequirements';
import { PlayButton } from './components/PlayButton';
import { addDays, formatDisplayDate, formatSeason } from './simulation/calendar';
import { awardOptions, finalsMVPLine, normalizeAwardSettings, seasonGamesPerTeam } from './simulation/awards';
import { ChampionshipCelebration, type CelebrationInfo } from './components/ChampionshipCelebration';
import { Sidebar } from './components/Sidebar';
import { PhoneTabs } from './components/PhoneTabs';
import { PhoneShell } from './phone/PhoneShell';
import { usePhone } from './phone/screen';
import { startTidy } from './phone/tidy';
import { AdBanner } from './components/AdBanner';
import { adsAllowedOnTab } from './ads/adPolicy';
import { DownloadButton } from './components/DownloadButton';
import { SETTINGS_PRESETS, type PresetName } from './simulation/settingsPresets';
import { downloadUniverse, readUniverseFromFile } from './storage/universeIO';
import {
  listSaves, createSave, updateSave, deleteSave, renameSave, getSave,
  migrateLegacyAutosaveIfNeeded, createDebouncedSave, type SaveSummary,
} from './storage/saves';

// Pages load on demand (code-split): the first paint only needs the shell, sidebar and Play button.
import { needsRetireeData } from './history/retirees';
import { pendingOffers } from './simulation/staffPoaching';
import { setScoringOption } from './simulation/scoringOptions';
// Last, so the shared type, control and motion rules win over page styles.
import './craft.css';
import './phone/phone.css';
import './phone/tidy.css';
import './phone/first.css';
import './phone/dialogs.css';
import './phone/modes.css';
const PrivacyPolicyPage = lazy(() => import('./components/PrivacyPolicyPage').then(m => ({ default: m.PrivacyPolicyPage })));
const WorldGamesPage = lazy(() => import('./components/worldGames/WorldGamesPage').then(m => ({ default: m.WorldGamesPage })));
const StaffPage = lazy(() => import('./components/StaffPage').then(m => ({ default: m.StaffPage })));
const TeamProfilePage = lazy(() => import('./components/TeamProfilePage').then(m => ({ default: m.TeamProfilePage })));
const SandboxPage = lazy(() => import('./components/SandboxPage').then(m => ({ default: m.SandboxPage })));
const CoachingPage = lazy(() => import('./components/CoachingPage').then(m => ({ default: m.CoachingPage })));
const PlayerProfile = lazy(() => import('./components/PlayerProfile').then(m => ({ default: m.PlayerProfile })));
const SimulationLab = lazy(() => import('./components/SimulationLab').then(m => ({ default: m.SimulationLab })));
const PlayerDatabase = lazy(() => import('./components/PlayerDatabase').then(m => ({ default: m.PlayerDatabase })));
const StandingsPage = lazy(() => import('./components/StandingsPage').then(m => ({ default: m.StandingsPage })));
const ExtensionsPage = lazy(() => import('./components/ExtensionsPage').then(m => ({ default: m.ExtensionsPage })));
const Arcade = lazy(() => import('./components/arcade/Arcade').then(m => ({ default: m.Arcade })));
const WorldGamesMode = lazy(() => import('./components/worldGames/WorldGamesMode').then(m => ({ default: m.WorldGamesMode })));
const ContinueFranchise = lazy(() => import('./components/ContinueFranchise').then(m => ({ default: m.ContinueFranchise })));
const FranchiseCreate = lazy(() => import('./components/FranchiseCreate').then(m => ({ default: m.FranchiseCreate })));
const Survival = lazy(() => import('./components/survival/Survival').then(m => ({ default: m.Survival })));
const RoadPage = lazy(() => import('./components/roads/RoadPage').then(m => ({ default: m.RoadPage })));
const SeasonPassPage = lazy(() => import('./components/roads/SeasonPassPage').then(m => ({ default: m.SeasonPassPage })));
const RelicVault = lazy(() => import('./components/relics/RelicVault').then(m => ({ default: m.RelicVault })));
const CollegeCoach = lazy(() => import('./components/college/CollegeCoach').then(m => ({ default: m.CollegeCoach })));
const YourCareer = lazy(() => import('./components/yourCareer/YourCareer').then(m => ({ default: m.YourCareer })));
const StoryMode = lazy(() => import('./components/story/StoryMode').then(m => ({ default: m.StoryMode })));
const PerfectChallenge = lazy(() => import('./components/perfect/PerfectChallenge').then(m => ({ default: m.PerfectChallenge })));
const LeagueHunt = lazy(() => import('./components/hunt/LeagueHunt').then(m => ({ default: m.LeagueHunt })));
const CareerImportPanel = lazy(() => import('./components/career/CareerImportPanel').then(m => ({ default: m.CareerImportPanel })));
const ClosetPage = lazy(() => import('./components/locker/ClosetPage').then(m => ({ default: m.ClosetPage })));
const UpdatesHub = lazy(() => import('./components/UpdatesHub').then(m => ({ default: m.UpdatesHub })));
const HolidayEventPage = lazy(() => import('./components/holiday/HolidayEventPage').then(m => ({ default: m.HolidayEventPage })));
const ProfileHub = lazy(() => import('./components/locker/ProfileHub').then(m => ({ default: m.ProfileHub })));
const AllTimeDraft = lazy(() => import('./components/draft/AllTimeDraft').then(m => ({ default: m.AllTimeDraft })));
const GmAwardsPage = lazy(() => import('./components/cloud/GmAwardsPage').then(m => ({ default: m.GmAwardsPage })));
const Community = lazy(() => import('./components/cloud/Community').then(m => ({ default: m.Community })));
const OnlineLeaguesPage = lazy(() => import('./components/cloud/OnlineLeaguesPage').then(m => ({ default: m.OnlineLeaguesPage })));
const ClubsPage = lazy(() => import('./components/cloud/ClubsPage').then(m => ({ default: m.ClubsPage })));
const FriendsPage = lazy(() => import('./components/cloud/FriendsPage').then(m => ({ default: m.FriendsPage })));
const RankedMode = lazy(() => import('./components/RankedMode').then(m => ({ default: m.RankedMode })));
const MilestoneHunt = lazy(() => import('./components/milestone/MilestoneHunt').then(m => ({ default: m.MilestoneHunt })));
const CareerMode = lazy(() => import('./components/career/CareerMode').then(m => ({ default: m.CareerMode })));
const SummerCampPage = lazy(() => import('./components/SummerCampPage').then(m => ({ default: m.SummerCampPage })));
const MedicalRoomPage = lazy(() => import('./components/MedicalRoomPage').then(m => ({ default: m.MedicalRoomPage })));
const HistoryBookPage = lazy(() => import('./components/HistoryBookPage').then(m => ({ default: m.HistoryBookPage })));
const FranchiseTimelinePage = lazy(() => import('./components/FranchiseTimelinePage').then(m => ({ default: m.FranchiseTimelinePage })));
const OwnerBoxPage = lazy(() => import('./components/OwnerBoxPage').then(m => ({ default: m.OwnerBoxPage })));
const GmRivalsPage = lazy(() => import('./components/GmRivalsPage').then(m => ({ default: m.GmRivalsPage })));
const CardAlbumPage = lazy(() => import('./components/CardAlbumPage').then(m => ({ default: m.CardAlbumPage })));
const RoadTripsPage = lazy(() => import('./components/RoadTripsPage').then(m => ({ default: m.RoadTripsPage })));
const PressRoomPage = lazy(() => import('./components/PressRoomPage').then(m => ({ default: m.PressRoomPage })));
const SchedulePage = lazy(() => import('./components/SchedulePage').then(m => ({ default: m.SchedulePage })));
const BulkEditor = lazy(() => import('./components/BulkEditor').then(m => ({ default: m.BulkEditor })));
const FinancesPage = lazy(() => import('./components/FinancesPage').then(m => ({ default: m.FinancesPage })));
const TradeCenter = lazy(() => import('./components/trade/TradeCenter').then(m => ({ default: m.TradeCenter })));
const FreeAgencyPage = lazy(() => import('./components/FreeAgencyPage').then(m => ({ default: m.FreeAgencyPage })));
const DraftPage = lazy(() => import('./components/DraftPage').then(m => ({ default: m.DraftPage })));
const AllStarWeekendPage = lazy(() => import('./components/AllStarWeekendPage').then(m => ({ default: m.AllStarWeekendPage })));
/** NBA history: the dataset loader (with its decompressor) and the league builder load only when a historical league needs them. */
const historyTools = () => Promise.all([import('./history/nbaHistoryData'), import('./history/historicalLeague')])
  .then(([data, builder]) => data.loadNbaHistory().then((h: NbaHistory) => ({ h, ...builder })));
const AutoPlayPage = lazy(() => import('./components/AutoPlayPage').then(m => ({ default: m.AutoPlayPage })));
const LegendsPage = lazy(() => import('./components/LegendsPage').then(m => ({ default: m.LegendsPage })));
const CodeMode = lazy(() => import('./components/CodeMode').then(m => ({ default: m.CodeMode })));
const ImportPage = lazy(() => import('./components/ImportPage').then(m => ({ default: m.ImportPage })));
const TeamRosterPage = lazy(() => import('./components/TeamRosterPage').then(m => ({ default: m.TeamRosterPage })));
const GameNights = lazy(() => import('./components/nights/GameNights').then(m => ({ default: m.GameNights })));
const SharePage = lazy(() => import('./components/share/SharePage').then(m => ({ default: m.SharePage })));
const GLeaguePage = lazy(() => import('./components/gleague/GLeaguePage').then(m => ({ default: m.GLeaguePage })));
const Farewells = lazy(() => import('./components/farewell/Farewells').then(m => ({ default: m.Farewells })));
const PlayoffsPage = lazy(() => import('./components/PlayoffsPage').then(m => ({ default: m.PlayoffsPage })));
const YourTeamPage = lazy(() => import('./components/YourTeamPage').then(m => ({ default: m.YourTeamPage })));
const FastEditPage = lazy(() => import('./components/FastEditPage').then(m => ({ default: m.FastEditPage })));
const ComparePage = lazy(() => import('./components/ComparePage').then(m => ({ default: m.ComparePage })));
const AwardsPage = lazy(() => import('./components/AwardsPage').then(m => ({ default: m.AwardsPage })));
const InjuryReportPage = lazy(() => import('./components/InjuryReportPage').then(m => ({ default: m.InjuryReportPage })));
const JerseyNumbersPage = lazy(() => import('./components/annals/AnnalsPages').then(m => ({ default: m.JerseyNumbersPage })));
const DecadesPage = lazy(() => import('./components/annals/AnnalsPages').then(m => ({ default: m.DecadesPage })));
const ScorigamiPage = lazy(() => import('./components/annals/AnnalsPages').then(m => ({ default: m.ScorigamiPage })));
const LeagueRulesPage = lazy(() => import('./components/LeagueRulesPage').then(m => ({ default: m.LeagueRulesPage })));
const AnalyticsPage = lazy(() => import('./components/AnalyticsPage').then(m => ({ default: m.AnalyticsPage })));
const FranchiseHistoryPage = lazy(() => import('./components/FranchiseHistoryPage').then(m => ({ default: m.FranchiseHistoryPage })));
const TeamHistoryPage = lazy(() => import('./components/TeamHistoryPage').then(m => ({ default: m.TeamHistoryPage })));
const NbaArchivePage = lazy(() => import('./components/NbaArchivePage').then(m => ({ default: m.NbaArchivePage })));
const RecordsPage = lazy(() => import('./components/RecordsPage').then(m => ({ default: m.RecordsPage })));
const AlmanacPage = lazy(() => import('./components/AlmanacPage').then(m => ({ default: m.AlmanacPage })));
const ResignWaivePage = lazy(() => import('./components/ResignWaivePage').then(m => ({ default: m.ResignWaivePage })));
const PreseasonPage = lazy(() => import('./components/PreseasonPage').then(m => ({ default: m.PreseasonPage })));
const CupPage = lazy(() => import('./components/CupPage').then(m => ({ default: m.CupPage })));
const YearInReviewPage = lazy(() => import('./components/YearInReviewPage').then(m => ({ default: m.YearInReviewPage })));
const DeadlineDayPage = lazy(() => import('./components/DeadlineDayPage').then(m => ({ default: m.DeadlineDayPage })));
const SummerLeaguePage = lazy(() => import('./components/SummerLeaguePage').then(m => ({ default: m.SummerLeaguePage })));
const GmOfficePage = lazy(() => import('./components/FrontOfficePanels').then(m => ({ default: m.GmOfficePage })));
const DashboardPage = lazy(() => import('./components/DashboardPage').then(m => ({ default: m.DashboardPage })));
const PlayerStatsPage = lazy(() => import('./components/PlayerStatsPage').then(m => ({ default: m.PlayerStatsPage })));
const PowerRankingsPage = lazy(() => import('./components/PowerRankingsPage').then(m => ({ default: m.PowerRankingsPage })));
const TransactionsPage = lazy(() => import('./components/TransactionsPage').then(m => ({ default: m.TransactionsPage })));
const WatchListPage = lazy(() => import('./components/WatchListPage').then(m => ({ default: m.WatchListPage })));
const TeamStatsPage = lazy(() => import('./components/TeamStatsPage').then(m => ({ default: m.TeamStatsPage })));
const DailySchedulePage = lazy(() => import('./components/DailySchedulePage').then(m => ({ default: m.DailySchedulePage })));
const StorylinesPage = lazy(() => import('./components/StorylinesPage').then(m => ({ default: m.StorylinesPage })));
const CourtChatPage = lazy(() => import('./components/social/CourtChatPage').then(m => ({ default: m.CourtChatPage })));
const CourtChatCard = lazy(() => import('./components/social/CourtChatCard').then(m => ({ default: m.CourtChatCard })));
const NewsFeedPage = lazy(() => import('./components/NewsFeedPage').then(m => ({ default: m.NewsFeedPage })));
const HallOfFamePage = lazy(() => import('./components/HallOfFamePage').then(m => ({ default: m.HallOfFamePage })));
const GameBoxScorePage = lazy(() => import('./components/GameBoxScorePage').then(m => ({ default: m.GameBoxScorePage })));
const DevelopmentCenterPage = lazy(() => import('./components/DevelopmentCenterPage').then(m => ({ default: m.DevelopmentCenterPage })));
const CoachingSettingsPanel = lazy(() => import('./components/DevelopmentCenterPage').then(m => ({ default: m.CoachingSettingsPanel })));

function buildInitialLeague(): League {
  const teams: LeagueTeam[] = [
    { ...buildDemoTeam('WOLVES', 'Timber Wolves') },
    { ...buildDemoTeam('COMETS', 'City Comets') },
    { ...buildDemoTeam('GRANITE', 'Granite Kings') },
    { ...buildDemoTeam('EMBERS', 'River Embers') },
  ].map((t) => ({ teamId: t.teamId, name: t.label, seasons: t.seasons }));
  const schedule = generateRoundRobinSchedule(teams.map((t) => t.teamId), 1);
  return { teams, schedule, settings: { ...DEFAULT_GAME_SETTINGS }, season: '2025' };
}

function buildInitialExtras(league: League): GMLeagueExtras {
  const contracts: Record<string, Contract> = {};
  for (const t of league.teams) {
    for (const s of t.seasons) {
      contracts[s.playerId] = {
        playerId: s.playerId, teamId: t.teamId,
        annualSalary: 5_000_000 + Math.round(s.attributes.offense.threePoint * 100_000),
        yearsRemaining: 3, playerOption: false, teamOption: false,
      };
    }
  }
  const startYear = parseInt((league.season ?? '2026').slice(0, 4), 10) + 1;
  return {
    contracts,
    freeAgents: [],
    capSettings: { ...DEFAULT_CAP_SETTINGS },
    draftClass: generateDraftClass(pickDraftClassSize(league.teams.length, new RNG(startYear)), startYear, String(startYear), collectPlayerIds(league)),
    draftOrder: buildTwoRoundDraftOrder(league, startYear),
    tradeSettings: { ...DEFAULT_TRADE_SETTINGS },
    futurePicks: generateFutureDraftPicks(league.teams.map((t) => t.teamId), startYear),
    ...DEFAULT_GM_FLAGS,
  };
}

const extrasTabs = new Set(['history', 'historyBook', 'almanac', 'records', 'hallOfFame', 'nbaArchive', 'dynastyRankings', 'decades', 'scorigami', 'jerseyNumbers', 'teamHistory', 'timeline', 'legends', 'sandbox', 'fastEdit', 'bulk', 'imports', 'code', 'settings', 'leagueSettings', 'cards', 'courtChat', 'rewind']);
const FRANCHISE_SETTINGS_SECTIONS = [
  { id: 'saves', label: 'Saves' },
  { id: 'display', label: 'Header & flow' },
  { id: 'menu', label: 'Menu & lessons' },
  { id: 'exhibition', label: 'Exhibition' },
  { id: 'imports', label: 'CSV import' },
  { id: 'sandbox', label: 'Sandbox tools' },
] as const;
const LEAGUE_SETTINGS_SECTIONS = [
  { id: 'season', label: 'Season & games' },
  { id: 'cap', label: 'Salary cap' },
  { id: 'rules', label: 'League rules' },
  { id: 'awards', label: 'Award formulas' },
] as const;
type FranchiseSettingsSection = (typeof FRANCHISE_SETTINGS_SECTIONS)[number]['id'];
const rosterTabs = new Set(['roster', 'yourTeam', 'database', 'editor', 'playerDevelopment', 'compare', 'lineupLab', 'development', 'gLeague', 'coaching', 'watchList', 'medical', 'injuries', 'draft', 'trade', 'tradeFind', 'tradeRumors', 'tradeOffers', 'tradeBlock', 'threeTeam', 'deadline', 'freeAgency', 'extensions', 'resignWaive', 'summerCamp', 'summerLeague']);
type Screen = 'continue' | 'menu' | 'chooseTeam' | 'app' | 'hunt' | 'perfect' | 'survival' | 'story' | 'relics' | 'shop' | 'levelRoad' | 'trophyRoad' | 'seasonPass' | 'career' | 'locker' | 'profile' | 'community' | 'draft' | 'settings' | 'arcade' | 'create' | 'worldGamesMode' | 'friends' | 'clubs' | 'online' | 'closet' | 'holiday' | 'updates' | 'yourCareer' | 'college' | 'ranked' | 'milestoneHunt' | 'gmAwards';
const ARCADE_HASH: Record<ArcadeTab, string> = { grid: '#/grid', guess: '#/guess', categorize: '#/categorize', guessTeam: '#/guess-the-team', hilo: '#/higher-lower', bracket: '#/bracket', quiz: '#/quiz', legends: '#/legends', street: '#/street', oneOnOne: '#/1v1', tour: '#/tournament', dailyDraft: '#/daily-draft' };
const arcadeTabOf = (hash: string) => (Object.entries(ARCADE_HASH).find(([, h]) => h === hash)?.[0] as ArcadeTab | undefined);

const debouncedSave = createDebouncedSave();
// Before another account is opened on this device, the league in memory is written to this one's saves.
window.addEventListener(LEAVING_EVENT, e => {
  (e as CustomEvent<Promise<unknown>[]>).detail.push(debouncedSave.flush().then(() => { if (debouncedSave.isDirty()) throw new Error('your league could not be saved. Export it or free some space first.'); }));
});

function App() {
  const [screen, setScreen] = useState<Screen>('menu');
  const [rankedRun, setRankedRun] = useState(false);
  const [careerWeeklyEntry, setCareerWeeklyEntry] = useState(false);
  const [huntDailyEntry, setHuntDailyEntry] = useState(false);
  const [careerDecisionId, setCareerDecisionId] = useState<string | null>(null);
  /** A player from a finished 82-0 run, on his way into Career Mode. */
  const [careerStar, setCareerStar] = useState<SquadStar | null>(null);
  /** A newcomer's first career opens on building the player. */
  const [firstCareer, setFirstCareer] = useState(false);
  useEffect(() => { if (screen !== 'career') { setCareerStar(null); setFirstCareer(false); } }, [screen]);
  const openCareerDecision = useCallback((id: string) => { setCareerDecisionId(id); setCareerWeeklyEntry(false); setScreen('career'); }, []);
  const [profileReturn, setProfileReturn] = useState<{ saveId: string | null; tab: Tab } | null>(null);
  const [universeDraft, setUniverseDraft] = useState<CareerWorld | null>(null);
  const [updateRelease, setUpdateRelease] = useState<string>();
  const [menuSection, setMenuSection] = useState<MenuSection>('play');
  // The profile tab the menu phone asked for (Achievements, Season Pass); Profile opens on its first tab.
  const [profileTab, setProfileTab] = useState<'profile' | 'achievements'>('profile');
  const [saveStatus, setSaveStatus] = useState<{ saveId: string; state: 'saved' | 'pending' | 'failed'; at?: number } | null>(null);
  useEffect(() => {
    const listen = (event: Event) => setSaveStatus(old => {
      const incoming = (event as CustomEvent<{ saveId: string; state: 'saved' | 'pending' | 'failed'; at?: number }>).detail;
      return { ...incoming, at: incoming.at ?? (old?.saveId === incoming.saveId ? old.at : undefined) };
    });
    window.addEventListener('courtvision:save-status', listen);
    return () => window.removeEventListener('courtvision:save-status', listen);
  }, []);
  const [saveSummaries, setSaveSummaries] = useState<SaveSummary[]>([]);
  const [activeSaveId, setActiveSaveId] = useState<string | null>(null);
  const [inboxUnread, setInboxUnread] = useState(0);
  const [tourClosed, setTourClosed] = useState(false);
  /** The coach's tour is short unless they asked for all of it. */
  const [longTour, setLongTour] = useState(false);
  const [pendingLeagueName, setPendingLeagueName] = useState('My League');
  const [league, setLeague] = useState<League>(buildInitialLeague);
  const [extras, setExtras] = useState<GMLeagueExtras>(() => buildInitialExtras(league));
  const [pendingLeague, setPendingLeague] = useState<League | null>(null);
  const [pendingExtras, setPendingExtras] = useState<GMLeagueExtras | null>(null);
  const [controlledTeamId, setControlledTeamId] = useState<string | null>(null);
  const sandboxMode = league.settings.sandboxMode === true;
  // Turning Sandbox on marks the league for good: its GM record and achievements stop counting.
  const setSandboxMode = (enabled: boolean) => setLeague(l => { const marked = markSandboxUse({ ...l, settings: { ...l.settings, sandboxMode: enabled || l.settings.sandboxMode } }); return { ...marked, settings: { ...marked.settings, sandboxMode: enabled } }; });
  const [confirmation, setConfirmation] = useState<'sandbox' | 'exit' | null>(null);
  /** League keyboard shortcuts (Ctrl+K, ?, N, D, R...): set each render so it sees the current league. */
  const shortcutRef = useRef<((e: KeyboardEvent) => void) | null>(null);
  const [viewedTeamId, setViewedTeamId] = useState<string>('');
  const managerId = sandboxMode ? null : controlledTeamId ?? '__spectator__';
  const [seed, setSeed] = useState(1234);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>(() => league.teams[0]?.seasons[0]?.playerId ?? '');
  const [gameResult, setGameResult] = useState<GameResult | null>(null);
  const [exhibitionHomeId, setExhibitionHomeId] = useState(() => league.teams[0]?.teamId ?? '');
  const [exhibitionAwayId, setExhibitionAwayId] = useState(() => league.teams[1]?.teamId ?? '');
  const resetExhibitionTeams = (teams: League["teams"], teamId: string | null) => {
    const home = teams.find(t => t.teamId === teamId) ?? teams[0];
    setExhibitionHomeId(home?.teamId ?? '');
    setExhibitionAwayId(teams.find(t => t !== home)?.teamId ?? '');
  };
  const [requestedTab, setRequestedTab] = useState<Tab>('database');
  /** Every page change goes through here, so opening a lesson's page ticks it off the checklist. */
  const setTab = useCallback((next: Tab) => {
    setRequestedTab(next);
    setLeague((l) => markVisited(l, next));
  }, []);
  const tab: Tab = !sandboxMode && SANDBOX_TABS.has(requestedTab) ? 'sandbox' : requestedTab;
  const [seasonSummary, setSeasonSummary] = useState<SeasonTransitionSummary | null>(null);
  const [ownerVerdict, setOwnerVerdict] = useState<{ review: OwnerReview; newAchievements: string[] } | null>(null);
  const [toasts, setToasts] = useState<ToastData[]>([]);
  // Where toasts are filed in the league's Inbox (refreshed every render; see inbox.ts).
  const inboxCtx = useRef<{ saveId: string | null; season?: string; date?: string; inLeague: boolean }>({ saveId: null, inLeague: false });
  const pushToast = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    if (tone !== 'info') audioCue(tone === 'success' ? 'reward' : 'error');
    const id = Date.now() + Math.random();
    // Each toast times itself out (see ToastStack) based on its length; one already on screen isn't stacked again.
    setToasts((t) => (t.some((x) => x.message === message) ? t : [...t, { id, message, tone }]));
    const ctx = inboxCtx.current;
    if (ctx.inLeague) appendInbox(ctx.saveId, { text: message, tone, season: ctx.season, date: ctx.date });
  }, []);
  useEffect(() => {
    const failed = () => pushToast('Autosave failed. Your previous save is intact. Export your universe to keep your latest progress.', 'error');
    window.addEventListener('courtvision:save-error', failed);
    return () => window.removeEventListener('courtvision:save-error', failed);
  }, [pushToast]);
  const dismissToast = useCallback((id: number) => setToasts((cur) => cur.filter((x) => x.id !== id)), []);
  // Award settings live in the league, so they're saved with it and travel with Auto Play.
  const awardSettings = useMemo<AwardSettings>(() => normalizeAwardSettings(league.awardSettings), [league.awardSettings]);
  const setAwardSettings = useCallback((next: AwardSettings) => setLeague((l) => ({ ...l, awardSettings: normalizeAwardSettings(next) })), [setLeague]);
  const [leagueSettingsSub, setLeagueSettingsSub] = useState<LeagueSettingsSub>('season');
  const [franchiseSettingsSection, setFranchiseSettingsSection] = useState<FranchiseSettingsSection | null>(null);
  const playoffBracket = league.playoffBracket ?? null;
  const setPlayoffBracket = (bracket: PlayoffBracket | null) => setLeague(l => ({ ...l, playoffBracket: bracket ?? undefined }));
  const [celebration, setCelebration] = useState<CelebrationInfo | null>(null);
  /** The title celebration for the current bracket's champion (the whole roster, the Finals MVP holding his trophy). */
  const celebrationFor = useCallback((bracket: PlayoffBracket, l: League): CelebrationInfo | null => {
    if (!bracket.championTeamId) return null;
    const finals = bracket.rounds[bracket.rounds.length - 1]?.[0];
    const line = finalsMVPLine(finals, l);
    const name = (id: string | null) => l.teams.find(t => t.teamId === id)?.name ?? id ?? '';
    const loser = finals ? (finals.winnerTeamId === finals.teamAId ? finals.teamBId : finals.teamAId) : null;
    const wins = finals ? Math.max(finals.teamAWins, finals.teamBWins) : 0, losses = finals ? Math.min(finals.teamAWins, finals.teamBWins) : 0;
    return { teamId: bracket.championTeamId, season: l.season ?? '', fmvpId: line?.winner.playerId ?? null,
      ...(line && line.winner.teamId !== bracket.championTeamId ? { fmvpOtherTeam: { id: line.winner.teamId, name: line.winner.teamName } } : {}),
      fmvpLine: line ? `${line.ppg.toFixed(1)} PTS · ${line.rpg.toFixed(1)} REB · ${line.apg.toFixed(1)} AST in ${line.games} games` : undefined,
      seriesLine: finals && loser ? `Won the Finals ${wins}–${losses} over the ${name(loser)}` : undefined };
  }, []);
  // The moment a champion is crowned, raise the trophy (once per bracket; replayable from Awards and Playoffs).
  // The last game's result comes first, when it's on screen.
  const nightOpen = useRef(false), quietNight = useRef(false);
  const [nightsClosed, setNightsClosed] = useState(0);
  const [hallSeason, setHallSeason] = useState<{ teamId: string; season: string } | null>(null);
  const [playoffReplay, setPlayoffReplay] = useState<{ n: number; game: GameResult; start?: number } | null>(null);
  useEffect(() => {
    if (nightOpen.current) return;
    if (screen !== 'app' || !playoffBracket?.championTeamId || playoffBracket.celebrated) return;
    const info = celebrationFor(playoffBracket, league);
    setLeague(l => l.playoffBracket ? { ...l, playoffBracket: { ...l.playoffBracket, celebrated: true } } : l);
    if (info) setCelebration(info);
  }, [screen, playoffBracket, league, celebrationFor, nightsClosed]);
  const replayCelebration = playoffBracket?.championTeamId ? () => setCelebration(celebrationFor(playoffBracket, league)) : undefined;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const phone = usePhone();
  useEffect(() => phone ? startTidy() : undefined, [phone]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => window.matchMedia('(max-width: 900px)').matches);
  const [viewedGameId, setViewedGameId] = useState<string | null>(null);
  const [watchNextResult, setWatchNextResult] = useState(false);
  const [watchStart, setWatchStart] = useState<number | undefined>(undefined);
  /** A newcomer's league just opened: its opening game comes up by itself. */
  const [firstTip, setFirstTip] = useState(false);
  const [coachSession, setCoachSession] = useState<{ base: League; baseExtras: GMLeagueExtras; gameId: string; teamId: string; commands: LiveCoachingCommand[]; committed: League; openCoach?: boolean } | null>(null);
  const [communityUser, setCommunityUser] = useState<string | null>(null);
  const [awardView, setAwardView] = useState<AwardView>({ page: 'races', race: 'week' });
  const [holidayEvent, setHolidayEvent] = useState<HolidayId | null>(null);
  const [arcadeTab, setArcadeTab] = useState<ArcadeTab>('guess');
  const [createChallenge, setCreateChallenge] = useState<Challenge>('free');
  const [communityTab, setCommunityTab] = useState<'boards' | 'friends'>('boards');
  /** A profile opened from the Friends page goes back there. */
  const [fromFriends, setFromFriends] = useState(false);
  useEffect(() => { if (screen !== 'community' && screen !== 'friends') setFromFriends(false); }, [screen]);
  /** The online league on screen, if any (see components/cloud/OnlineBar.tsx). */
  const [online, setOnline] = useState<OnlineSession | null>(null);
  const [worldGamesRun, setWorldGamesRun] = useState<{ games: GamesId; country: string } | null>(null);
  const [boxscoreSource, setBoxscoreSource] = useState<'league' | 'exhibition'>('league');

  useEventPlaytime(['app','yourCareer','college','story','career','hunt','perfect','survival','arcade','draft','worldGamesMode'].includes(screen), ['app','yourCareer','college','story'].includes(screen));
  useEffect(() => { if (screen === 'app') noteCurryHigh(league); }, [league, screen]);

  const currentRoute = screen === 'milestoneHunt' ? '#/milestone-hunt' : screen === 'gmAwards' ? awardHash(awardView) : screen === 'ranked' ? (rankedRun ? '#/ranked/hunt' : '#/ranked') : screen === 'continue' ? '#/continue' : screen === 'menu' ? menuHash(menuSection) : screen === 'chooseTeam' ? '#/choose-team' : screen === 'hunt' ? (huntDailyEntry ? '#/hunt/daily' : '#/hunt') : screen === 'perfect' ? '#/82-0' : screen === 'survival' ? '#/survival' : screen === 'story' ? '#/story' : screen === 'yourCareer' ? '#/your-career' : screen === 'college' ? '#/college' : screen === 'relics' ? '#/relics' : screen === 'shop' ? '#/shop' : screen === 'levelRoad' ? '#/level-road' : screen === 'trophyRoad' ? '#/trophy-road' : screen === 'seasonPass' ? '#/season-pass' : screen === 'career' ? '#/career' : screen === 'locker' ? '#/locker' : screen === 'profile' ? '#/profile' : screen === 'settings' ? '#/settings' : screen === 'create' ? '#/new-league' : screen === 'worldGamesMode' ? '#/world-games' : screen === 'friends' ? '#/friends'  : screen === 'closet' ? '#/closet' : screen === 'holiday' ? (holidayEvent ? '#/event/' + holidayEvent : '#/event') : screen === 'updates' ? (updateRelease ? `#/updates/${updateRelease}` : '#/updates') : screen === 'clubs' ? '#/clubs' : screen === 'online' ? '#/online' : screen === 'draft' ? '#/draft' : screen === 'arcade' ? ARCADE_HASH[arcadeTab] : screen === 'community' ? (communityUser ? `#/u/${encodeURIComponent(communityUser)}` : '#/community')
    : activeSaveId ? routeHash({ saveId: activeSaveId, tab, player: selectedPlayerId,
      team: viewedTeamId, game: viewedGameId ?? undefined, source: boxscoreSource, sub: leagueSettingsSub }) : null;
  const { restoring, showPrivacy, closePrivacy } = useGameHistory(currentRoute, async (hash, isCurrent) => {
    await debouncedSave.flush();
    if (!isCurrent()) return;
    if (debouncedSave.isDirty()) {
      pushToast('Your latest decisions could not be saved. Stay here and retry saving before leaving.', 'error');
      return;
    }
    const route = parseRoute(hash);
    if (!route) {
      // A duel link: remember the run to start, then open its mode.
      const duel = duelFromHash(hash);
      if (duel) { savePendingDuel(duel); location.replace(duel.m === 'hunt' ? '#/hunt' : '#/82-0'); return; }
      jobs.resetAll();
      const requestedEvent = HOLIDAYS.find(event => hash === `#/event/${event.id}`);
      if (requestedEvent || hash === '#/event') {
        setHolidayEvent(requestedEvent?.id ?? null);
        setScreen('holiday');
        return;
      }
      if (hash === '#/milestone-hunt') { setScreen('milestoneHunt'); return; }
      const awards = awardViewOf(hash);
      if (awards) { setAwardView(awards); setScreen('gmAwards'); return; }
      if (hash === '#/ranked' || hash === '#/ranked/hunt') {
        setRankedRun(hash === '#/ranked/hunt'); setScreen('ranked'); return;
      }
      setHuntDailyEntry(hash === '#/hunt/daily');
      const updateLink = hash.match(/^#\/updates(?:\/(\d{1,3}(?:\.\d{1,2})?))?$/);
      if (updateLink) { setUpdateRelease(updateLink[1]); setScreen('updates'); return; }
      // A clan invite link: keep the code for the Clans page, then open it.
      const clanJoin = hash.match(/^#\/clans\/join\/([0-9a-f]{12})$/);
      if (clanJoin) { try { sessionStorage.setItem(CLAN_JOIN_KEY, clanJoin[1]); } catch { /* storage blocked */ } location.replace('#/clubs'); return; }
      // A friend's invite link: keep it for the Friends page, which asks before anything happens.
      const invited = hash.match(INVITE_LINK);
      if (invited) holdInvite(invited[1]);
      if (invited || hash === '#/friend-list') { setScreen('friends'); refreshSaves(); return; }
      const onlineJoin = hash.match(/^#\/online\/join\/([a-z0-9]{6})$/i);
      if (onlineJoin) {
        try { sessionStorage.setItem('courtvision:onlineInvite', onlineJoin[1].toUpperCase()); } catch { /* storage blocked */ }
        location.replace('#/online'); return;
      }
      if (hash === '#/clans') { location.replace('#/clubs'); return; }
      const profileMatch = hash.match(/^#\/u\/(.+)$/);
      setCommunityUser(profileMatch ? decodeURIComponent(profileMatch[1]) : null);
      if (hash.startsWith('#/menu')) setMenuSection(menuSectionOf(hash) ?? 'play');
      const arcade = arcadeTabOf(hash);
      if (arcade) setArcadeTab(arcade);
      setScreen(arcade ? 'arcade' : hash === '#/choose-team' && pendingLeague ? 'chooseTeam' : (hash === '#/hunt' || hash === '#/hunt/daily') ? 'hunt' : hash === '#/82-0' ? 'perfect' : hash === '#/survival' ? 'survival' : hash === '#/story' ? 'story' : hash === '#/your-career' ? 'yourCareer' : hash === '#/college' ? 'college' : hash === '#/relics' ? 'relics' : hash === '#/shop' ? 'shop' : hash === '#/level-road' ? 'levelRoad' : hash === '#/trophy-road' ? 'trophyRoad' : hash === '#/season-pass' ? 'seasonPass' : hash === '#/career' ? 'career' : hash === '#/locker' ? 'locker' : hash === '#/profile' ? 'profile' : hash === '#/settings' ? 'settings' : hash === '#/continue' ? 'continue' : hash === '#/new-league' ? 'create' : hash === '#/world-games' && worldGamesRun ? 'worldGamesMode' : hash === '#/friends' ? 'friends'  : hash === '#/closet' ? 'closet' : hash === '#/clubs' ? 'clubs' : hash === '#/online' ? 'online' : hash === '#/community' || profileMatch ? 'community' : hash === '#/draft' ? 'draft' : 'menu');
      refreshSaves();
      return;
    }
    if (activeSaveId !== route.saveId || screen !== 'app') {
      const snapshot = await getSave(route.saveId);
      if (!isCurrent()) return;
      if (!snapshot) {
        setScreen('menu'); setActiveSaveId(null);
        pushToast('This saved league is no longer available on this browser.', 'error');
        return;
      }
      enterApp(snapshot.league, snapshot.extras, snapshot.controlledTeamId ?? null, undefined, route.saveId);
    }
    setTab(route.tab);
    setViewedTeamId(route.team ?? '');
    if (route.player) setSelectedPlayerId(route.player);
    setViewedGameId(route.game ?? null);
    setBoxscoreSource(route.source ?? 'league');
    setLeagueSettingsSub(route.sub ?? 'season');
    setWatchNextResult(false);
  }, () => { setScreen('menu'); setActiveSaveId(null); pushToast('Could not open this saved league. Your saves have not been deleted.', 'error'); });

  const refreshSaves = () => listSaves().then(setSaveSummaries).catch(() => setSaveSummaries([]));

  useEffect(() => {
    migrateLegacyAutosaveIfNeeded().finally(refreshSaves);
  }, []);

  useEffect(() => {
    if (!restoring && screen === 'app' && activeSaveId) debouncedSave(activeSaveId, league, extras, controlledTeamId);
  }, [league, extras, screen, activeSaveId, controlledTeamId, restoring]);

  // Write any not-yet-saved change the moment the tab is hidden or closed, instead of waiting out the debounce.
  useEffect(() => {
    const flush = () => debouncedSave.flush();
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!debouncedSave.isDirty() || !pageIsCurrent()) return;
      event.preventDefault();
      event.returnValue = '';
      void flush();
    };
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const [godFocus, setGodFocus] = useState<import('./components/GodTools').GodFocus | null>(null); // the god mode tool another page sent you to
  useEffect(() => { if (tab !== 'sandbox' && tab !== 'editor') setGodFocus(null); }, [tab]);
  const selectPlayer = (id: string) => {
    if (tab !== 'editor' && tab !== 'playerDevelopment') setProfileReturn({ saveId: activeSaveId, tab });
    setSelectedPlayerId(id);
    setTab('editor');
  };
  const [archiveQuery, setArchiveQuery] = useState('');

  const enterApp = (rawLeague: League, rawExtras: GMLeagueExtras, teamId: string | null, saveName?: string, existingSaveId?: string) => {
    setOnline(null);
    // Heal any universe that has several players sharing one id (older builds could generate them), so no one is lost.
    // Leagues made with the first NBA history data: convert ratings to Court Vision's scale and team names to city names.
    const migrated = migrateHistoricalLeague(rawLeague, rawExtras);
    // Real players who share a name: "Patrick Ewing II" rather than "Patrick Ewing (2011)" (older historical saves).
    const converted = stripNameYears(migrated.league, migrated.extras);
    const repaired = repairDuplicatePlayerIds(converted.league, converted.extras);
    const { repairs } = repaired;
    const rostered = normalizeRosterRules(repaired.league, repaired.extras);
    // Potential is never below Overall, and equals it once a player reaches (or passes) their prime.
    const { league: synced, extras: e } = syncLeaguePotentials(rostered.league, rostered.extras);
    // Saves made while Ring Night left the schedule out of round order (see sortUnplayedByRound).
    const normalizedLeague = { ...synced, schedule: sortUnplayedByRound(synced.schedule) };
    // Older saves: seed the record book from the games still stored this season.
    // Owners, goals and your job security; older leagues gain them here.
    // This season's In-Season Cup draw, when the league is early enough in the season to hold one.
    const l = joinTeam(ensureFrontOffice(setupCup(backfillRecordBook(initializeCoaching(normalizedLeague, teamId))), teamId), teamId);
    if (repairs.length > 0) {
      pushToast(`Fixed ${repairs.length} duplicate player name${repairs.length === 1 ? '' : 's'} so no one gets lost (${repairs.slice(0, 3).map((r) => r.newId).join(', ')}${repairs.length > 3 ? ', ...' : ''}).`, 'info');
    }
    jobs.resetAll(); // a background run belongs to the league it started on
    // Whatever is on screen must only ever auto-save into ITS OWN save slot. Without this reset, starting a new
    // game that has no slot of its own would keep writing over the previously opened save.
    setActiveSaveId(existingSaveId ?? null);
    setFranchiseSettingsSection(null);
    setLeague(l);
    // Next summer's draft class is on the board all season (older saves get theirs here).
    setExtras(ensureUpcomingDraftClass(l, e));
    setControlledTeamId(teamId);
    setSelectedPlayerId(l.teams[0]?.seasons[0]?.playerId ?? '');
    resetExhibitionTeams(l.teams, teamId);
    setTab(navModeOf(l) === 'simple' ? 'dashboard' : 'database');
    setScreen('app');
    setEndedGame(null); setLongTour(false);
    if (saveName && teamId) { newPlayerStep('franchise'); newPlayerStep('team'); }
    if (saveName) {
      createSave(saveName, l, e, teamId).then((id) => {
        setActiveSaveId(id); refreshSaves();
        if (teamId) trackOnce(`franchise-first-decision-${id}`, 'mode_first_decision', { mode: l.rebuildChallenge ? 'rebuild' : 'franchise' });
      }).catch(() => pushToast('Could not create a local save. Export your universe to keep a backup.', 'error'));
    }
  };

  const [menuBusy, setMenuBusy] = useState<string | null>(null);
  /** Builds a league from its origin (a new game, the weekly challenge, or a league code) and opens it. */
  const startFromOrigin = (origin: LeagueOrigin, o: { name: string; teamId?: string | null; intro?: string; weekly?: WeeklyRebuild | null; settings?: CreateSettings; dynasty?: boolean; decade?: boolean; gmCareer?: boolean; firstGame?: boolean }) => {
    const openWithTeam = (built: League, builtExtras: GMLeagueExtras) => {
      // League settings picked on the New Franchise page; Dynasty Mode switches on the living world.
      const set = o.settings ? applyCreateSettings(built, builtExtras, o.settings, origin.kind === 'random' || origin.kind === 'world') : { league: built, extras: builtExtras };
      const extras = set.extras, dyn0 = o.dynasty ? startDynasty(set.league) : set.league, dyn = o.decade ? startDecade(dyn0) : dyn0, league = o.gmCareer ? startGmCareer(dyn) : dyn;
      if (o.firstGame && o.teamId && league.teams.some(t => t.teamId === o.teamId)) {
        // Straight to tip-off. The coach's tour has no step yet, so it waits for the first look at the dashboard.
        leaveFirstGame('played');
        enterApp({ ...league, tutorial: { ...createTutorial(league, { tourSeen: readTourSeen(), navMode: readPreferredNavMode() }), tourStep: undefined } }, extras, o.teamId, o.name);
        setFirstTip(true);
        return;
      }
      if (o.teamId && league.teams.some(t => t.teamId === o.teamId)) { enterApp(league, extras, o.teamId, o.name); setTab('dashboard'); if (o.intro) pushToast(o.intro, 'info'); return; }
      setPendingLeague(league);
      setPendingExtras(extras);
      setPendingLeagueName(o.name);
      setScreen('chooseTeam');
    };
    if (origin.kind === 'random') {
      const generated = generateFullLeague(origin.seed, 30, 18, 82, String(origin.year), { balanced: !!origin.balanced });
      openWithTeam({ ...generated.league, origin }, { ...generated.extras, tradeSettings: { difficulty: origin.difficulty } });
      return;
    }
    if (origin.kind === 'world') {
      // Another league: EuroLeague, CBA, the Georgian Superleague or a college conference (worldLeagues.ts).
      import('./simulation/worldLeagueBuild').then(({ buildWorldLeague }) => {
        const built = buildWorldLeague(origin.world ?? 'euro', origin.seed, origin.year ?? 2025);
        openWithTeam({ ...built.league, origin }, { ...built.extras, tradeSettings: { difficulty: origin.difficulty } });
      }).catch((err: unknown) => pushToast(`Could not build the league: ${err instanceof Error ? err.message : String(err)}`, 'error'));
      return;
    }
    setMenuBusy('Loading NBA history…');
    historyTools().then(({ h, buildHistoricalLeague }) => new Promise<void>(resolve => setTimeout(() => {
      setMenuBusy('Building the league…');
      if (origin.kind === 'history') {
        const built = buildHistoricalLeague(h, origin.year ?? 2016, { realDevelopment: !!origin.realDevelopment, forceRosters: !!origin.forceRosters, userTeamToo: !!origin.userTeamToo, allPlayers: !!origin.allPlayers, difficulty: origin.difficulty, seed: origin.seed });
        openWithTeam({ ...built.league, origin }, built.extras);
        resolve();
        return;
      }
      // A Rebuild Challenge: its scenario, and the weekly twist when there is one.
      const sc = scenarioById(origin.scenario ?? '');
      if (!sc) throw new Error('Unknown scenario.');
      const twist = TWISTS.find(t => t.id === origin.twist);
      const built = buildHistoricalLeague(h, sc.startYear, { realDevelopment: true, difficulty: twist?.hardTrades ? 'hard' : origin.difficulty, seed: origin.seed });
      if (!built.league.teams.some(t => t.teamId === sc.team)) throw new Error(`${sc.team} is not in the ${sc.startYear} league.`);
      const seasons = twist ? Math.max(3, sc.seasons + twist.seasonsDelta) : sc.seasons;
      // The team as it was handed over, for the before-and-after view: last season's real record, payroll and best three.
      const franchise = h.teams.find(t => t.season === sc.startYear + 1 && t.abbr === sc.team)?.franchise;
      const prior = h.teams.find(t => t.season === sc.startYear && (franchise ? t.franchise === franchise : t.abbr === sc.team));
      const start = rebuildSnapshot(built.league.teams.find(t => t.teamId === sc.team)!, built.extras.contracts,
        prior?.w != null && prior.l != null ? { wins: prior.w, losses: prior.l, season: String(sc.startYear - 1) } : undefined);
      const league: League = { ...built.league, origin, rebuildChallenge: { id: sc.id, teamId: sc.team, startSeason: built.league.season ?? String(sc.startYear), seasons, start, ...(o.weekly ? { weekly: { week: o.weekly.week, twist: o.weekly.twist.id } } : {}) } };
      enterApp(league, built.extras, sc.team, o.name);
      setTab('dashboard');
      resolve();
    }, 20))).catch((err: unknown) => pushToast(`Could not build the league: ${err instanceof Error ? err.message : String(err)}`, 'error'))
      .finally(() => setMenuBusy(null));
  };

  /** "Have a league code?": the same starting league a friend played. */
  /** A friend's custom league (share/shareCode.ts): a save of its own. */
  const startShared = (shared: Shared, teamId: string) => {
    void import('./share/shareCode').then(({ openLeague }) => {
      const made = openLeague(shared, teamId, Math.floor(Math.random() * 1e9));
      enterApp(made.league, made.extras, teamId, shared.n);
      setTab('dashboard');
    });
  };
  const startFromCode = (code: string): string | null => {
    try {
      const { origin, teamId } = decodeLeagueCode(code);
      track('league_code', { action: 'use', kind: origin.kind });
      startFromOrigin(origin, { name: `Challenge ${code.trim().toUpperCase()}`, teamId });
      return null;
    } catch (e) { return e instanceof Error ? e.message : String(e); }
  };

  /** The New Franchise page's Start: a league (real, random or your own data), a Rebuild, or the All-Time Draft. */
  // Online leagues: load the shared league, mark every friend's team as run by a person, and show the online bar.
  const openOnlineLeague = async (meta: OnlineLeague) => {
    const { downloadOnlineState, onlineMembers, withHumans } = await import('./cloud/onlineLeague');
    const [snap, members] = await Promise.all([downloadOnlineState(meta), onlineMembers(meta.id)]);
    const me = members.find(m => m.userId === getAccount().userId);
    enterApp(withHumans(snap.league, meta, members), snap.extras, me?.teamId ?? null);
    setOnline({ meta, members, base: progressMark(snap.league) });
    setTab('dashboard');
  };
  const sendOnlineOffer = async (proposal: TradeProposal): Promise<string> => {
    if (!online) throw new Error('Open the online league first.');
    const { proposeOnlineTrade } = await import('./cloud/onlineLeague');
    const other = proposal.teamAId === controlledTeamId ? proposal.teamBId : proposal.teamAId;
    const friend = online.members.find(m => m.teamId === other);
    if (!friend) throw new Error('No friend runs that team.');
    await proposeOnlineTrade(online.meta.id, friend.userId, proposal);
    return `Offer sent to @${friend.username}. It waits for them to accept.`;
  };

  const startFromCreate = (c: CreateChoice) => {
    if (c.kind === 'draft') { track('mode_start', { mode: 'draft', variant: 'create' }); setScreen('draft'); return; }
    if (c.kind === 'rebuild') { startGameMode('rebuild', 'normal', '', '', undefined, c.scenario); return; }
    if (c.kind === 'worldgames') { setWorldGamesRun({ games: c.games, country: c.country }); setScreen('worldGamesMode'); return; }
    if (c.kind === 'timeMachine') {
      // Time Machine: the real league of the season you travel to, with your team-season in place of one franchise.
      const tmSeed = Math.floor(Math.random() * 1_000_000);
      track('mode_start', { mode: 'real', variant: 'timeMachine' });
      setMenuBusy('Loading NBA history…');
      Promise.all([historyTools(), import('./history/timeMachine')]).then(([{ h, buildHistoricalLeague }, tm]) => new Promise<void>(resolve => setTimeout(() => {
        setMenuBusy('Firing up the time machine…');
        const built = buildHistoricalLeague(h, c.year, { realDevelopment: true, difficulty: 'normal', seed: tmSeed, allPlayers: true });
        const moved = tm.applyTimeMachine(h, built.league, built.extras, c.from, c.replace, tmSeed);
        const ready = manageCoachRosters(moved.league, moved.extras, [moved.teamId]);
        enterApp(ready.league, ready.extras, moved.teamId, `Time Machine: ${moved.league.timeMachine?.fromLabel ?? 'Your team'} in ${formatSeason(c.year)}`);
        setTab('dashboard');
        pushToast(`The ${moved.league.timeMachine?.fromLabel} have arrived in the ${formatSeason(c.year)} NBA. Good luck.`, 'success');
        resolve();
      }, 30))).catch((err: unknown) => pushToast(`Time Machine failed: ${err instanceof Error ? err.message : String(err)}`, 'error')).finally(() => setMenuBusy(null));
      return;
    }
    const seed = Math.floor(Math.random() * 1_000_000);
    track('mode_start', { mode: c.source === 'random' ? 'random' : c.source === 'world' ? 'world' : 'real', variant: c.source === 'world' ? c.world ?? 'euro' : c.source });
    if (c.source === 'world') startFromOrigin({ kind: 'world', world: c.world ?? 'euro', year: parseInt(c.year, 10), seed, difficulty: c.difficulty }, { name: c.name, settings: c.settings, dynasty: c.dynasty, decade: c.decade, gmCareer: c.gmCareer });
    else if (c.source === 'random') startFromOrigin({ kind: 'random', year: parseInt(c.year, 10), seed, difficulty: c.difficulty, balanced: true }, { name: c.name, settings: c.settings, dynasty: c.dynasty, decade: c.decade, gmCareer: c.gmCareer });
    else if (c.source === 'history') {
      const m = c.moment ? momentById(c.moment) : undefined;
      startFromOrigin({ kind: 'history', year: parseInt(c.year, 10), seed, difficulty: c.difficulty, ...c.real }, { name: c.name, settings: c.settings, dynasty: c.dynasty, decade: c.decade, gmCareer: c.gmCareer, ...(m ? { teamId: m.team, intro: `${m.title}: ${m.blurb}` } : {}) });
    }
    else startGameMode('real', c.difficulty, c.year, c.name, { source: 'csv', realDevelopment: true });
  };

  /** Someone new picked a team: today's league, with real rosters, and their opening game on screen. */
  const startFirstGame = (teamId: string) => {
    track('mode_start', { mode: 'real', variant: 'first-game' });
    startFromOrigin({ kind: 'history', year: FIRST_GAME_YEAR, seed: Math.floor(Math.random() * 1_000_000), difficulty: 'normal', realDevelopment: true, forceRosters: true, allPlayers: true }, { name: FIRST_LEAGUE_NAME, teamId, firstGame: true });
  };
  const startGameMode = (mode: GameMode, difficulty: TradeDifficulty, year: string, leagueName: string, real?: RealLeagueOptions, scenarioId?: string) => {
    if (mode !== 'rebuild') track('mode_start', { mode, variant: mode === 'real' ? real?.source ?? 'settings' : 'menu' });
    const seed = Math.floor(Math.random() * 1_000_000);
    if (mode === 'rebuild') {
      // The Rebuild of the Week: this week's scenario and twist, from a seed shared by everyone.
      const weekly = scenarioId === 'weekly' ? weeklyRebuild() : null;
      const sc = weekly ? weekly.scenario : scenarioId ? scenarioById(scenarioId) : undefined;
      if (!sc) return;
      track('mode_start', { mode: 'rebuild', variant: weekly ? 'weekly' : sc.id });
      startFromOrigin({ kind: 'rebuild', scenario: sc.id, seed: weekly ? weekly.seed : seed, difficulty: 'normal', ...(weekly ? { twist: weekly.twist.id } : {}) },
        { name: weekly ? `Rebuild of the Week ${weekly.week}: ${sc.title}` : `Rebuild: ${sc.title}`, weekly });
      return;
    }
    if (mode === 'real' && real?.source === 'history') {
      // Built-in NBA history: load the reference data on demand, then pick a team like any new league.
      startFromOrigin({ kind: 'history', year: parseInt(year, 10), seed, difficulty, realDevelopment: real.realDevelopment, forceRosters: !!real.forceRosters, ...(real.forceRosters && real.userTeamToo ? { userTeamToo: true } : {}), allPlayers: !!real.allPlayers },
        { name: leagueName || `NBA ${formatSeason(year)}` });
      return;
    }
    if (mode === 'random') {
      startFromOrigin({ kind: 'random', year: parseInt(year, 10), seed, difficulty, balanced: true }, { name: leagueName || 'My League' });
    } else if (mode === 'real') {
      const emptyLeague: League = { teams: [], schedule: [], settings: { ...DEFAULT_GAME_SETTINGS } };
      enterApp(emptyLeague, { contracts: {}, freeAgents: [], capSettings: { ...DEFAULT_CAP_SETTINGS }, draftClass: [], tradeSettings: { difficulty }, ...DEFAULT_GM_FLAGS }, null, leagueName || 'My League');
      setTab('settings');
    } else if (mode === 'draft') {
      setScreen('draft');
    } else if (mode === 'perfect') {
      setScreen('perfect');
    } else if (mode === 'survival') {
      setScreen('survival');
    } else if (mode === 'story') {
      setScreen('story');
    } else if (mode === 'yourCareer') {
      setScreen('yourCareer');
    } else if (mode === 'college') {
      setScreen('college');
    } else if (mode === 'category') {
      // The Category Draft card opens the 82-0 Challenge straight into a Category Roll (or the run in progress).
      try { localStorage.setItem('cv-p820-start', 'category'); } catch { /* storage blocked */ }
      setScreen('perfect');
    } else if (mode === 'career') {
      setScreen('career');
    } else {
      setScreen('hunt');
    }
  };

  const continueSavedUniverse = async (saveId: string, decision = false) => {
    try {
      const snap = await getSave(saveId);
      if (!snap) throw new Error('Missing saved league');
      enterApp(snap.league, snap.extras, snap.controlledTeamId ?? null, undefined, saveId);
      const next = decision ? nextFranchiseDecision(snap.league, snap.extras, snap.controlledTeamId) : undefined;
      if (next) setTab(next.tab);
      else if (snap.league.universe && snap.league.seasonPhase === 'draft') setTab('draft');
    } catch {
      pushToast('Could not open this league. Use Backups & recovery to restore an earlier point.', 'error');
    }
  };

  const startUniverseFromDraft = async (strength: ClassStrength = 'normal') => {
    try {
      const checkpoint = prepareUniverseDraft(league, extras, strength);
      await debouncedSave.flush();
      if (activeSaveId) await updateSave(activeSaveId, league, extras, controlledTeamId);
      jobs.resetAll();
      setUniverseDraft(checkpoint);
      setScreen('career');
    } catch (e) {
      pushToast(e instanceof Error ? e.message : 'Could not prepare the Universe draft.', 'error');
    }
  };

  const handleDeleteSave = async (saveId: string) => {
    await deleteSave(saveId);
    if (activeSaveId === saveId) setActiveSaveId(null);
    refreshSaves();
  };

  const handleRenameSave = async (saveId: string, name: string) => {
    await renameSave(saveId, name);
    refreshSaves();
  };

  const returnToMenu = async () => {
    jobs.resetAll();
    await debouncedSave.flush();
    if (debouncedSave.isDirty()) { pushToast('Your latest decisions could not be saved. Retry saving before leaving.', 'error'); return; }
    try {
      if (activeSaveId) await updateSave(activeSaveId, league, extras, controlledTeamId);
    } catch { pushToast('Your latest decisions could not be saved. Retry saving before leaving.', 'error'); return; }
    setScreen('menu');
    refreshSaves();
  };

  const applyPreset = (name: PresetName) => {
    setLeague((l) => ({ ...l, settings: { ...l.settings, ...SETTINGS_PRESETS[name], sandboxMode: l.settings.sandboxMode } }));
  };

  const handleExport = () => downloadUniverse(league, extras, `universe-${Date.now()}.json`);
  const handleSaveNow = () => {
    const action = activeSaveId
      ? updateSave(activeSaveId, league, extras, controlledTeamId)
      : createSave(pendingLeagueName || 'My League', league, extras, controlledTeamId).then((id) => setActiveSaveId(id));
    action.then(() => { setImportMessage('Saved locally.'); refreshSaves(); }).catch(() => pushToast('Could not save locally. Export your universe to keep a backup.', 'error'));
  };

  const handleImportFile = async (file: File) => {
    try {
      const snapshot = await readUniverseFromFile(file);
      const migrated = migrateHistoricalLeague(snapshot.league, snapshot.extras);
      const converted = stripNameYears(migrated.league, migrated.extras);
      const fixed = repairDuplicatePlayerIds(converted.league, converted.extras);
      jobs.resetAll();
      const normalized = normalizeRosterRules(fixed.league, fixed.extras);
      setLeague(initializeCoaching(normalized.league, controlledTeamId));
      setExtras(normalized.extras);
      setSelectedPlayerId(fixed.league.teams[0]?.seasons[0]?.playerId ?? selectedPlayerId);
      setImportMessage(fixed.repairs.length > 0
        ? `Universe imported successfully. Fixed ${fixed.repairs.length} duplicate player name${fixed.repairs.length === 1 ? '' : 's'}.`
        : 'Universe imported successfully.');
    } catch (err) {
      setImportMessage(`Import failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleExport();
        return;
      }
      shortcutRef.current?.(e);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [league, extras]);

  const addImportedPlayers = (teamId: string, rows: { season: (typeof league.teams)[number]['seasons'][number] }[]) => {
    // An imported player whose name matches someone already here would silently merge with them; give them a unique id instead.
    const taken = collectPlayerIds(league, extras);
    setLeague((l) => ({
      ...l,
      teams: l.teams.map((t) => (t.teamId === teamId ? { ...t, seasons: [...t.seasons, ...rows.map((r) => withUniquePlayerId({ ...r.season, teamId }, taken))] } : t)),
    }));
  };

  const buildLeagueFromImport = (teamNames: string[], rowsByTeam: Record<string, { season: (typeof league.teams)[number]['seasons'][number] }[]>) => {
    const takenIds = new Set<string>();
    const teams: LeagueTeam[] = teamNames.map((name) => ({
      teamId: name.toUpperCase().replace(/\s+/g, '-'),
      name,
      seasons: rowsByTeam[name].map((r) => withUniquePlayerId({ ...r.season, teamId: name.toUpperCase().replace(/\s+/g, '-') }, takenIds)),
    }));
    const schedule = teams.length >= 2 ? generateRoundRobinSchedule(teams.map((t) => t.teamId), 2) : [];
    setLeague(initializeCoaching({ teams, schedule, settings: { ...DEFAULT_GAME_SETTINGS }, rosterLimits: ROSTER_LIMITS }, controlledTeamId));
    if (teams[0]?.seasons[0]) setSelectedPlayerId(teams[0].seasons[0].playerId);
    resetExhibitionTeams(teams, controlledTeamId);
    setTab('database');
  };

  const runDevelopmentPass = () => {
    setLeague((l) => ({ ...l, teams: developOffseasonLeague(l.teams, seed, l.rulesSettings, (p) => followsRealDevelopment(p, l)) }));
  };

  const [autoAllStar, setAutoAllStar] = useState(() => { try { return localStorage.getItem('cv-auto-allstar') !== 'off'; } catch { return true; } });
  const autoAllStarRef = useRef(autoAllStar);
  autoAllStarRef.current = autoAllStar;
  const [autoDeadline, setAutoDeadline] = useState(() => { try { return localStorage.getItem('cv-auto-deadline') === 'on'; } catch { return false; } });
  const autoDeadlineRef = useRef(autoDeadline);
  autoDeadlineRef.current = autoDeadline;
  // Hands-off: everything that would stop the season (All-Star, Deadline Day, press, injury calls, staff calls,
  // the Year in Review and the owner's verdict) is handled for you.
  const [handsOff, setHandsOff] = useState(() => { try { return localStorage.getItem('cv-hands-off') === 'on'; } catch { return false; } });
  const toggleHandsOff = (on: boolean) => { setHandsOff(on); try { localStorage.setItem('cv-hands-off', on ? 'on' : 'off'); } catch { /* keep the in-memory choice */ } };
  autoAllStarRef.current = autoAllStar || handsOff;
  autoDeadlineRef.current = autoDeadline || handsOff;
  const toggleAutoDeadline = (on: boolean) => { setAutoDeadline(on); try { localStorage.setItem('cv-auto-deadline', on ? 'on' : 'off'); } catch { /* keep the in-memory choice */ } };
  const toggleAutoAllStar = (on: boolean) => { setAutoAllStar(on); try { localStorage.setItem('cv-auto-allstar', on ? 'on' : 'off'); } catch { /* keep the in-memory choice */ } };
  /** What the current multi-day simulation was asked to reach, so it can resume after an automatic All-Star Weekend. */
  const decisionSim = useRef(false);
  const simTargetRef = useRef<{ round: number; seedBase: number } | null>(null);
  const continueSimRef = useRef<((rounds: number, seedBase: number, from: League) => void) | null>(null);
  /**
   * A background simulation started from an earlier copy of the league. Tutorial progress made while it ran (pages
   * opened, notices answered, the menu switched) is kept rather than rolled back; the simulation never changes it.
   */
  const withCurrentTutorial = (next: League) => (prev: League) => (prev.tutorial === next.tutorial ? next : { ...next, tutorial: prev.tutorial });
  /** Commits a simulated league (plus the AI GM pass) and returns exactly what was stored. `silent` skips toasts and navigation. */
  const applyLeagueAIPass = (simulated: League, nextExtras: GMLeagueExtras, silent = false): League => {
    // Older games' replay logs are packed as soon as they're a round old, keeping memory and saves small.
    let nextLeague = compactLeagueLogs(simulated);
    let resume: { rounds: number; seedBase: number } | null = null;
    // Auto All-Star: play the whole weekend at the break and keep the requested simulation going.
    if (!decisionSim.current && autoAllStarRef.current && nextLeague.rulesSettings?.allStarEnabled !== false && isAllStarBreakPending(nextLeague)) {
      const weekend = autoRunAllStarWeekend(nextLeague, awardSettings, seed + 90_000 + nextLeague.schedule.filter(g => g.played).length);
      nextLeague = weekend.league;
      if (!silent) pushToast(`All-Star Weekend played automatically. MVP: ${weekend.mvpPlayerId ?? '—'} · 3PT: ${weekend.threePointChampionId ?? '—'} · Dunk: ${weekend.dunkChampionId ?? '—'}.`, 'success');
      const target = simTargetRef.current;
      const next = nextLeague.schedule.find(g => !g.played)?.round;
      if (target && next != null && next < target.round) resume = { rounds: target.round - next, seedBase: target.seedBase };
    }
    if (isAllStarBreakPending(nextLeague) && nextLeague.seasonPhase !== 'all_star') {
      const paused = { ...nextLeague, seasonPhase: 'all_star' as const };
      setLeague(withCurrentTutorial(paused));
      setExtras(nextExtras);
      if (!silent) {
        setTab('allStarWeekend');
        pushToast("It's All-Star Weekend — the regular season is paused until it's played.", 'info');
      }
      return paused;
    }
    const aiSeed = seed + 500 + nextLeague.schedule.filter((g) => g.played).length;
    // GM Career: as the scout, the GM above you runs your team's trades and signings.
    const aiResult = runLeagueAIPass(nextLeague, nextExtras, aiUserTeam(nextLeague, controlledTeamId), aiSeed);
    // The season stopped on the morning of the trade deadline: Deadline Day opens (see deadlineDay.ts).
    let deadline = !silent && isDeadlineDayDue(aiResult.league) ? openDeadlineDay(aiResult.league, aiResult.extras, controlledTeamId, deadlineSeed(aiResult.league)) : null;
    // Auto Deadline Day: the whole day runs to 3 PM at once (like the automatic All-Star Weekend) and the sim goes on.
    let passedDeadline: League | null = null;
    if (deadline && !decisionSim.current && autoDeadlineRef.current) {
      const closed = runToDeadline(deadline.league, deadline.extras, controlledTeamId, deadlineSeed(deadline.league));
      passedDeadline = closed.league;
      deadline = null;
      aiResult.league = closed.league; aiResult.extras = closed.extras;
      const target = simTargetRef.current, next = closed.league.schedule.find(g => !g.played)?.round;
      if (target && next != null && next < target.round) resume = { rounds: target.round - next, seedBase: target.seedBase };
    }
    const finalLeague = deadline?.league ?? aiResult.league;
    if (activeSaveId && finalLeague.schedule.some(game => game.played && game.result)) {
      trackOnce(`franchise-first-${activeSaveId}`, 'mode_first_result', { mode: 'franchise' });
      if (!finalLeague.schedule.some(game => !game.played)) trackOnce(`franchise-season-${activeSaveId}-${finalLeague.season}`, 'mode_finish', { mode: 'franchise' });
      if (!finalLeague.schedule.some(game => !game.played)) newPlayerStep('finished');
    }
    setLeague(withCurrentTutorial(finalLeague));
    setExtras(deadline?.extras ?? aiResult.extras);
    if (passedDeadline) pushToast(`Deadline Day simmed automatically. ${deadlineRecap(passedDeadline)}`, 'success');
    if (resume && !deadline) { const r = resume; setTimeout(() => continueSimRef.current?.(r.rounds, r.seedBase, aiResult.league), 0); }
    if (deadline) {
      setTab('deadline');
      pushToast("It's Trade Deadline Day. Trading locks at 3 PM; the season resumes after that.", 'info');
      announceDeadline(deadline);
    }
    if (silent) return finalLeague;
    const parts: string[] = [];
    if (aiResult.signings.length > 0) parts.push(`${aiResult.signings.length} free-agent signing${aiResult.signings.length === 1 ? '' : 's'} around the league`);
    if (aiResult.trades.length > 0) parts.push(`${aiResult.trades.length} trade${aiResult.trades.length === 1 ? '' : 's'} completed around the league`);
    if (aiResult.newOfferGenerated) parts.push('a new trade offer is waiting for you in Trade Center › Offers');
    if (aiResult.biddingNews) pushToast(aiResult.biddingNews, 'info');
    if (parts.length > 0) pushToast(`${parts.join('; ')}.`);
    for (const ev of aiResult.moraleEvents.filter(e => e.teamId === controlledTeamId)) pushToast(ev.text, ev.kind === 'trade_request' ? 'error' : 'success');
    return finalLeague;
  };

  // Auto Play and "Simulate Remaining Season" run in background workers owned HERE (not by the pages that
  // start them), so switching tabs mid-run no longer kills them. Handlers read live state via closures that
  // the hook refreshes every render.
  const jobs = useBackgroundJobs({
    onAutoPlayLeague: (l, e) => { setLeague(withCurrentTutorial(l)); setExtras(e); },
    onSeasonSimLeague: (l, paused) => {
      if (paused) {
        simTargetRef.current = null;
        setLeague(withCurrentTutorial(l));
        debouncedSave(activeSaveId, l, extras, controlledTeamId);
        void debouncedSave.flush().then(() => {
          if (!debouncedSave.isDirty()) pushToast('Paused after the last completed game day. Progress saved.', 'success');
        });
      } else {
        applyLeagueAIPass(l, extras);
        if (decisionSim.current && !l.schedule.some(game => !game.played)) setTab('inbox');
      }
      decisionSim.current = false;
    },
    onToast: pushToast,
    // Historical leagues: load the real draft classes the run will reach before handing the league to the worker.
    prepareAutoPlay: async (args) => {
      if (!args.league.historical) return args;
      const { h, topUpHistoricalClasses } = await historyTools();
      const meta = topUpHistoricalClasses(h, args.league, args.extras, Number(args.league.season) + args.years + 1);
      return meta ? { ...args, league: { ...args.league, historical: meta } } : args;
    },
  });

  // Historical leagues keep the next ten real draft classes loaded; top up after each rollover (background, non-blocking).
  // Automatic bookkeeping (press, sticks) changes the league object; a live-coaching session carries over to it.
  const adoptLeague = (next: League) => {
    setCoachSession(cs => cs && cs.committed === league ? { ...cs, committed: next } : cs);
    setLeague(next);
  };
  // The doctors want a decision when one of your players gets hurt.
  const injuryDecisions = pendingDecisions(league, controlledTeamId).length;
  const lastDecisions = useRef(injuryDecisions);
  // New injuries ask straight away (a pop-up with the doctors' options); "Decide later" leaves them in the Medical Room.
  const [injuryLater, setInjuryLater] = useState(false);
  const [overlay, setOverlay] = useState<'jump' | 'keys' | null>(null);
  useEffect(() => {
    if (injuryDecisions > lastDecisions.current) { if (handsOff) pushToast(`Injury: the doctors need your call in the Medical Room (${injuryDecisions} waiting).`, 'error'); else setInjuryLater(false); }
    lastDecisions.current = injuryDecisions;
  }, [injuryDecisions]); // eslint-disable-line react-hooks/exhaustive-deps

  // Owner's Box: each booked season updates your owner legacy record (Owners' Hall of Fame, Trophy Road, rewards).
  const ownerSeasons = league.owner?.seasons.length ?? 0;
  useEffect(() => {
    if (screen !== 'app' || !ownerSeasons || !isOfficialLeague(league)) return;
    recordOwnerLegacy(activeSaveId ?? 'unsaved', league);
  }, [ownerSeasons, activeSaveId, screen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Trading cards: when a season is archived, your roster's cards and the season's packs arrive (once per league).
  const archivedSeasons = league.franchiseHistory?.length ?? 0;
  useEffect(() => {
    if (!activeSaveId || screen !== 'app' || !archivedSeasons || !isOfficialLeague(league)) return;
    void import('./cards/cards').then(m => {
      const got = m.awardSeasonCards(league, activeSaveId, controlledTeamId);
      if (got && (got.added || got.packs)) pushToast(`Card album: ${got.added} new card${got.added === 1 ? '' : 's'} from your roster and ${got.packs} pack${got.packs === 1 ? '' : 's'} to open.`, 'success');
    });
    // A title for your team earns a Relic Spin (not in leagues where Sandbox was used).
    const last = league.franchiseHistory?.at(-1);
    if (last && controlledTeamId && last.championTeamId === controlledTeamId && isOfficialLeague(league) && !sandboxMode) {
      if (rewardRun(`gm-title:${activeSaveId}:${last.season}`, FRANCHISE_TITLE_SPINS)) pushToast('Champions! A Relic Spin is waiting in the Relic Vault (main menu).', 'success');
    }
  }, [archivedSeasons, activeSaveId, screen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Weekly standings: a season your team finished while you were here counts once (a league opened with seasons behind it
  // brings none, and years played by Auto Play count as the last one).
  const knownSeasons = useRef<{ saveId: string; count: number } | null>(null);
  useEffect(() => {
    if (screen !== 'app' || !activeSaveId) return;
    const known = knownSeasons.current;
    knownSeasons.current = { saveId: activeSaveId, count: archivedSeasons };
    if (known?.saveId !== activeSaveId || archivedSeasons <= known.count || !controlledTeamId || !isOfficialLeague(league)) return;
    const last = league.franchiseHistory?.at(-1), mine = last?.teamSeasons?.find(t => t.teamId === controlledTeamId);
    if (!last || !mine) return;
    const won = last.championTeamId === controlledTeamId;
    noteWeekRun('franchise', { score: mine.wins, line: `${mine.teamName} ${mine.wins}-${mine.losses}${won ? ', champions' : ''}`, won }, `gm-${activeSaveId}-${last.season}`);
  }, [archivedSeasons, activeSaveId, screen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reporters line up after big results, streaks, trade requests and playoff series.
  const pressWaiting = league.press?.pending.length ?? 0;
  // CourtChat's menu badge: your team's games since you last opened it (counted from the first visit on).
  const ccPlayed = controlledTeamId ? chatTeamGames(league, controlledTeamId) : 0;
  const ccSeen = activeSaveId ? readChatSeen(activeSaveId) : null;
  const courtChatNew = tab === 'courtChat' || ccSeen == null ? 0 : Math.max(0, ccPlayed - ccSeen);
  useEffect(() => { if (activeSaveId && (tab === 'courtChat' || readChatSeen(activeSaveId) == null)) markChatSeen(activeSaveId, ccPlayed); }, [tab, activeSaveId, ccPlayed]);
  useEffect(() => {
    const next = collectLockerEvents(collectPress(ensureGmRivals(league, controlledTeamId), controlledTeamId), controlledTeamId);
    if (next !== league) adoptLeague(next);
  }, [league.schedule, league.playoffBracket, league.teams, controlledTeamId]); // eslint-disable-line react-hooks/exhaustive-deps
  const deskWork = handsOff && screen === 'app' && hasDeskWork(league, controlledTeamId);
  useEffect(() => {
    if (!deskWork) return;
    const done = autoHandleDesk(league, controlledTeamId);
    if (done.league !== league) { adoptLeague(done.league); if (done.notes.length) pushToast(`Hands-off: ${done.notes.join(', ')}.`, 'info'); }
  }, [deskWork, league]); // eslint-disable-line react-hooks/exhaustive-deps
  // The owner's mid-season demand: issued when you're losing, decided after ten games.
  const teamGamesPlayed = controlledTeamId ? league.schedule.filter(g => g.played && (g.homeTeamId === controlledTeamId || g.awayTeamId === controlledTeamId)).length : 0;
  useEffect(() => {
    if (screen !== 'app' || jobs.busy) return;
    const t = tickOwnerDemand(league, { favorite: hasSecret('ownersFavorite') });
    if (t.league !== league) { adoptLeague(t.league); if (t.news) pushToast(t.news.text, t.news.tone === 'good' ? 'success' : t.news.tone === 'bad' ? 'error' : 'info'); }
  }, [teamGamesPlayed, screen]); // eslint-disable-line react-hooks/exhaustive-deps
  /** The watched game that has just ended, while you are getting started. */
  const [endedGame, setEndedGame] = useState<string | null>(null);
  // New players are counted, without names, as they get past the first game and past the fifth (analytics/newPlayer.ts).
  useEffect(() => {
    if (screen !== 'app' || teamGamesPlayed < 1) return;
    if (teamGamesPlayed > 1 || endedGame || tab !== 'boxscore') newPlayerStep('played');
    if (teamGamesPlayed >= 5) newPlayerStep('five');
  }, [screen, teamGamesPlayed, endedGame, tab]);
  const lastPressCount = useRef(pressWaiting);
  useEffect(() => {
    if (pressWaiting > lastPressCount.current && !handsOff) {
      const skipped = league.press?.lastSkipped ?? 0;
      pushToast(`${pressWaiting} reporter${pressWaiting === 1 ? '' : 's'} want a word in the Press Room.${skipped ? ` ${skipped} earlier question${skipped === 1 ? '' : 's'} went unanswered ("no comment"), which the fans noticed.` : ''}`, 'info');
    }
    lastPressCount.current = pressWaiting;
  }, [pressWaiting]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sandbox sticks: whatever just moved a player, stuck players end up where their rule says (a no-op otherwise).
  useEffect(() => {
    const settled = enforceSticky(league, extras);
    if (settled.moved.length) { adoptLeague(settled.league); setExtras(settled.extras); }
  }, [league, extras]); // eslint-disable-line react-hooks/exhaustive-deps

  const historicalSeason = league.historical ? league.season : null;
  const stylesMissing = needsHistoricalStyles(league);
  useEffect(() => {
    if (!stylesMissing || jobs.busy) return;
    let cancelled = false;
    historyTools().then(({ h, hydrateHistoricalStyles }) => {
      if (!cancelled) setLeague(l => hydrateHistoricalStyles(h, l));
    }).catch(() => { /* the next session can retry loading historical team data */ });
    return () => { cancelled = true; };
  }, [stylesMissing, historicalSeason, jobs.busy]);
  const needsAttributeUpgrade = !!league.historical && league.historical.attributeModel !== CURRENT_HISTORICAL_ATTRIBUTES;
  useEffect(() => {
    if (screen !== 'app' || !needsAttributeUpgrade || online || jobs.busy) return;
    let cancelled = false;
    Promise.all([historyTools(), import('./history/upgradeHistoricalAttributes')]).then(([{ h }, { historicalAttributeUpgrade }]) => {
      if (cancelled) return;
      const upgrade = historicalAttributeUpgrade(h);
      setLeague(upgrade.league);
      setExtras(upgrade.extras);
    }).catch(() => { /* try again when opening the save */ });
    return () => { cancelled = true; };
  }, [activeSaveId, screen, needsAttributeUpgrade, historicalSeason, online, jobs.busy]);
  // Older historical saves: load each real season's length and pace; leagues with Historical rosters on follow them.
  const needsSeasonShape = !!league.historical && (!league.historical.realSeasonGames || !league.historical.realThreeVolume);
  useEffect(() => {
    if (!needsSeasonShape || jobs.busy) return;
    let cancelled = false;
    historyTools().then(({ h, realSeasonShape }) => {
      if (cancelled) return;
      const shape = realSeasonShape(h);
      setLeague(l => !l.historical || (l.historical.realSeasonGames && l.historical.realThreeVolume) ? l : {
        ...l, historical: { ...l.historical, realSeasonGames: shape.games, realPace: shape.pace, realThreeVolume: shape.threes },
        settings: l.historical.forceRosters && l.settings.yearAccurate === undefined ? { ...l.settings, yearAccurate: true } : l.settings,
      });
    }).catch(() => { /* tried again next time the league opens */ });
    return () => { cancelled = true; };
  }, [needsSeasonShape, jobs.busy]);
  useEffect(() => {
    if (!historicalSeason || jobs.busy) return;
    const through = Number(historicalSeason) + 10;
    if ((league.historical?.classesLoadedThrough ?? Infinity) >= Math.min(through, league.historical?.lastDataStartYear ?? 0)) return; // the last real draft is the one after the last season in the data
    let cancelled = false;
    historyTools().then(({ h, topUpHistoricalClasses }) => {
      if (cancelled) return;
      setLeague(l => {
        if (!l.historical || l.season !== historicalSeason) return l;
        const meta = topUpHistoricalClasses(h, l, extras, through);
        return meta ? { ...l, historical: meta } : l;
      });
    }).catch(() => { /* retried on the next rollover; the rollover falls back to a labelled generated class */ });
    return () => { cancelled = true; };
  }, [historicalSeason, jobs.busy, league.historical?.classesLoadedThrough, league.historical?.lastDataStartYear, extras]);

  const poachCalls = pendingOffers(league, controlledTeamId).length;
  useEffect(() => {
    if (poachCalls) pushToast(`Another team wants one of your assistants as their head coach. Answer on the Staff page.`, 'info');
  }, [poachCalls, pushToast]);
  const campReady = league.campReport && !league.campReport.seen && league.campReport.season === league.season && league.campReport.teamId === controlledTeamId ? league.campReport.season : null;
  useEffect(() => {
    if (campReady) pushToast('Training Camp Report is in: see how your players came back from the summer (Summer Camp).', 'info');
  }, [campReady, pushToast]);

  // Real players who retired before the start are saved without their careers; rebuild them from NBA history on load.
  const retireesMissing = needsRetireeData(league);
  useEffect(() => {
    if (!retireesMissing) return;
    let cancelled = false;
    historyTools().then(({ h, hydrateRetirees }) => { if (!cancelled) setLeague(l => hydrateRetirees(h, l)); })
      .catch(() => { /* the archive still has them; retried the next time the league loads */ });
    return () => { cancelled = true; };
  }, [retireesMissing]);

  const loadRetirees = () => historyTools().then(({ h, retiredBeforeStart, realIdsInLeague }) => {
    if (!league.historical) return;
    const added = retiredBeforeStart(h, league.historical.startYear, realIdsInLeague(league, extras));
    setLeague(l => ({ ...l, retiredPlayers: [...added, ...(l.retiredPlayers ?? [])] }));
    pushToast(added.length ? `Loaded ${added.length.toLocaleString()} retired players from NBA history.` : 'Every retired player is already in this league.', 'success');
  }).catch((err: unknown) => pushToast(`Could not load NBA history: ${err instanceof Error ? err.message : String(err)}`, 'error'));

  /**
   * Gets the league ready to play. Trade Deadline Day: playing on during the day runs the clock to the 3 PM deadline;
   * reaching the deadline's morning opens the day instead of playing (`holdDeadline`; Auto Play plays straight through).
   */
  const prepareRegularSeason = (holdDeadline = true) => {
    const coached = manageCoachRosters(league, extras, [aiUserTeam(league, controlledTeamId)]);
    let ready = { league: holdDeadline ? scheduleDeadlineDay(coached.league, controlledTeamId) : coached.league, extras: coached.extras };
    if (isDeadlineDayOpen(ready.league)) {
      const closed = runToDeadline(ready.league, ready.extras, controlledTeamId, deadlineSeed(ready.league));
      ready = { league: closed.league, extras: closed.extras };
      pushToast(deadlineRecap(closed.league), 'success');
    }
    if (holdDeadline && isDeadlineDayDue(ready.league) && autoDeadlineRef.current) {
      const opened = openDeadlineDay(ready.league, ready.extras, controlledTeamId, deadlineSeed(ready.league));
      const closed = runToDeadline(opened.league, opened.extras, controlledTeamId, deadlineSeed(opened.league));
      ready = { league: closed.league, extras: closed.extras };
      pushToast(`Deadline Day simmed automatically. ${deadlineRecap(closed.league)}`, 'success');
    }
    if (holdDeadline && isDeadlineDayDue(ready.league)) {
      const opened = openDeadlineDay(ready.league, ready.extras, controlledTeamId, deadlineSeed(ready.league));
      setLeague(opened.league);
      setExtras(opened.extras);
      setTab('deadline');
      pushToast("It's Trade Deadline Day. Trading locks at 3 PM; the season resumes after that.", 'info');
      announceDeadline(opened);
      return null;
    }
    setLeague(ready.league);
    setExtras(ready.extras);
    if ((ready.league.seasonPhase ?? 'regular_season') === 'regular_season' && rosterComplianceIssues(ready.league, ready.extras.capSettings).length) {
      pushToast('A roster still needs players. Check free agents or hard-cap room before playing a regular-season game.', 'error');
      return null;
    }
    return ready;
  };
  const deadlineSeed = (l: League) => seed + 700_000 + (l.deadlineDay?.round ?? 0);
  const deadlineRecap = (l: League) => {
    const trades = l.deadlineDay?.trades ?? [];
    return `3:00 PM: the trade deadline has passed. ${trades.length} deal${trades.length === 1 ? '' : 's'} on Deadline Day${trades.some(isBlockbuster) ? ', including a blockbuster' : ''}.`;
  };
  /** Toasts for one hour of Deadline Day: blockbusters and calls to your phone (every deal is on the Deadline Day ticker). */
  const announceDeadline = (r: DeadlineHourResult) => {
    const name = (id: string) => r.league.teams.find(t => t.teamId === id)?.name ?? id;
    for (const t of r.trades.filter(isBlockbuster)) pushToast(`BLOCKBUSTER (${deadlineClock(t.hour)}): ${describeDeadlineTrade(t, name)}.`, 'info');
    if (r.call) pushToast(`${name(r.call)} are on the phone with an offer.`, 'info');
  };
  const advanceDeadline = () => {
    const r = advanceDeadlineHour(league, extras, controlledTeamId, deadlineSeed(league));
    setLeague(r.league);
    setExtras(r.extras);
    announceDeadline(r);
    if (!isDeadlineDayOpen(r.league)) pushToast(deadlineRecap(r.league), 'success');
  };
  const skipDeadline = () => {
    const r = runToDeadline(league, extras, controlledTeamId, deadlineSeed(league));
    setLeague(r.league);
    setExtras(r.extras);
    pushToast(deadlineRecap(r.league), 'success');
  };

  /** `mine`: plays the days before your team's next game first, so the game on screen is yours. */
  const playNextGame = (watch = false, coach = false, mine = false) => {
    simTargetRef.current = null;
    const ready = prepareRegularSeason();
    if (!ready || !ready.league.schedule.some(g => !g.played)) return;
    const next = mine && controlledTeamId ? nextGameOf(ready.league, controlledTeamId) : null;
    while (next && ready.league.schedule.find(g => !g.played)!.round < next.round) {
      const day = simulateFullRound(ready.league, seed);
      if (day === ready.league) break;
      ready.league = day;
    }
    const targetRound = ready.league.schedule.find(g => !g.played)!.round;
    const myGame = ready.league.schedule.find(g => !g.played && g.round === targetRound && (g.homeTeamId === controlledTeamId || g.awayTeamId === controlledTeamId));
    const gameId = (myGame ?? ready.league.schedule.find(g => !g.played && g.round === targetRound))!.id;
    const played = simulateFullRound(ready.league, seed);
    if (!played.schedule.find(g => g.id === gameId)?.result) {
      pushToast('Complete All-Star weekend before the next regular-season game.', 'info');
      setTab('allStarWeekend');
      return;
    }
    // A game you're about to watch keeps its score to itself.
    if (watch) quietNight.current = true;
    const committed = applyLeagueAIPass(played, ready.extras);
    // Watching your own team's game always lets you take over coaching; "Coach" just opens on the clipboard.
    // A game god mode has already decided can't be coached: another call would change how it ends.
    if ((coach || watch) && myGame && controlledTeamId && franchiseRoleOf(league) !== 'gm' && !forcedWinner(ready.league, myGame.homeTeamId, myGame.awayTeamId)) {
      setCoachSession({ base: ready.league, baseExtras: ready.extras, gameId, teamId: controlledTeamId, commands: [], committed, openCoach: coach });
    } else {
      setCoachSession(null);
      if (coach) pushToast('Your team is off tonight, so there is no game to coach. Watching the league game instead.', 'info');
    }
    setWatchNextResult(watch);
    setWatchStart(undefined);
    setViewedGameId(gameId);
    setBoxscoreSource('league');
    setTab('boxscore');
  };
  /**
   * A live-coaching decision re-simulates tonight's round from the same starting league and seed with every
   * decision so far. Possessions before the decision are identical, so the replay continues seamlessly; the
   * new result replaces the one committed a moment ago. Refused once anything else has changed the league.
   */
  const coachCommand = (command: LiveCoachingCommand): string | null => {
    const session = coachSession;
    if (!session) return 'There is no live game to coach.';
    if (league !== session.committed) return 'This game is locked in — the league has moved on since tip-off.';
    const commands = [...session.commands, command];
    const simmed = simulateFullRound(session.base, seed, { [session.gameId]: commands });
    if (!simmed.schedule.find(g => g.id === session.gameId)?.result) return 'The game could not be re-simulated.';
    // Halftime speeches are remembered for the season reel (this season and last are kept).
    const speeches = commands.filter((c): c is Extract<LiveCoachingCommand, { kind: 'speech' }> => c.kind === 'speech')
      .map(c => ({ season: simmed.season ?? '', gameId: session.gameId, teamId: c.teamId, speech: c.speech as Speech, halftimeMargin: c.margin ?? 0 }));
    const kept = (simmed.halftimeSpeeches ?? []).filter(s => s.gameId !== session.gameId && Number(s.season.slice(0, 4)) >= Number((simmed.season ?? '0').slice(0, 4)) - 1);
    const played = speeches.length ? { ...simmed, halftimeSpeeches: [...kept, ...speeches].slice(-60) } : simmed;
    const committed = applyLeagueAIPass(played, session.baseExtras, true);
    setCoachSession({ ...session, commands, committed });
    return null;
  };
  const simulateToTradeDeadline = () => {
    simTargetRef.current = null;
    const ready = prepareRegularSeason();
    if (ready) applyLeagueAIPass(simulateUntilTradeDeadline(ready.league, seed), ready.extras);
  };
  continueSimRef.current = (rounds, seedBase, from) => {
    jobs.seasonSim.start(from, seedBase, Number.isFinite(rounds) ? rounds : undefined); // the job hook refuses to double-start
  };
  const playAllStarWeekend = () => {
    const weekend = autoRunAllStarWeekend(league, awardSettings, seed + 90_000 + league.schedule.filter(g => g.played).length);
    setLeague(weekend.league);
    pushToast(`All-Star Weekend complete. MVP: ${weekend.mvpPlayerId ?? '—'} · 3PT: ${weekend.threePointChampionId ?? '—'} · Dunk: ${weekend.dunkChampionId ?? '—'}.`, 'success');
  };
  /** Plays every game day before schedule round `target`: one day runs here, longer stretches in the background worker. */
  const simulateToTarget = (target: (l: League) => number | null) => {
    const ready = prepareRegularSeason();
    if (!ready) return;
    const end = target(ready.league);
    if (end == null) return;
    const first = Math.min(...ready.league.schedule.filter(g => !g.played).map(g => g.round));
    simTargetRef.current = { round: end, seedBase: seed };
    if (end - first <= 1 || jobs.seasonSim.running || jobs.autoPlay.running) applyLeagueAIPass(simulateToRound(ready.league, end, seed), ready.extras);
    else jobs.seasonSim.start(ready.league, seed, end - first);
  };
  /** Your team's next `count` games (the whole league plays the same days); with no team, `count` game days. */
  const simulateGamesCount = (count: number) => simulateToTarget(l => roundTargetForTeamGames(l, controlledTeamId, count));
  /** The next `days` calendar days: 1 Week is ~3 games per team, 1 Month ~15. */
  const simulateDaysCount = (days: number) => simulateToTarget(l => roundTargetForDays(l, days));

  const simulateEntirePlayoffsAndUpdate = () => {
    const bracket = playoffBracket ?? autoGeneratePlayoffBracket(league);
    const result = simulateFullPlayoffs(bracket, league, seed);
    setLeague({ ...result.league, playoffBracket: result.bracket });
  };

  /** Your next postseason game, with every other series playing along. */
  const playMyPlayoffGame = () => {
    if (!controlledTeamId) return;
    const result = playToTeamGame(playoffBracket ?? autoGeneratePlayoffBracket(league), league, controlledTeamId, 1000);
    setLeague({ ...result.league, playoffBracket: result.bracket });
  };
  const myPostseason = controlledTeamId && league.seasonPhase === 'playoffs' && playoffBracket ? nextPostseasonGame(playoffBracket, controlledTeamId) : null;

  // One playoff game day: every series still going plays its next game.
  const playPlayoffGameDayAndUpdate = () => {
    const bracket = playoffBracket ?? autoGeneratePlayoffBracket(league);
    const result = simulatePlayoffGameDay(bracket, league, seed);
    setLeague({ ...result.league, playoffBracket: result.bracket });
  };

  // Auto-drafts every AI pick between here and the controlled team's next turn — leaves the draft
  // open so the person still makes their own pick by hand.
  const simToMyNextDraftPick = () => {
    const result = autoDraftAIPicksUntilUserTurn(league, extras, controlledTeamId);
    setLeague(result.league);
    setExtras(result.extras);
    pushToast(result.picks.length > 0
      ? `AI picks: ${result.picks.map((p) => `${p.teamName} took ${p.playerId}`).join('; ')}.`
      : "It's already your turn to pick.", 'info');
  };

  // Auto-drafts every remaining pick (including the controlled team's) and moves straight on to
  // Resign/Waive — the "I don't want to make picks by hand" fast path.
  const simEntireDraftAndContinue = () => {
    const result = simEntireDraft(league, extras, league.settings.coachOnly ? null : controlledTeamId);
    beginResignWaivePhase({ league: result.league, extras: result.extras });
    pushToast(`Draft complete — ${plural(result.picks.length, 'pick')} made.`, 'success');
  };

  // The Play button's one-click way to leave free agency: runs the AI pass for every remaining day,
  // then immediately continues into Preseason — no separate "free agency is now closed" click needed.
  const skipFreeAgencyAndContinue = () => {
    let current = { league, extras };
    let totalSignings = 0;
    for (let i = 0; i < extras.freeAgencyDaysRemaining; i++) {
      const result = runFreeAgencyAI(current.league, current.extras, aiUserTeam(current.league, controlledTeamId), Date.now() + i);
      totalSignings += result.signings.length;
      current = { league: result.league, extras: result.extras };
    }
    beginPreseasonPhase({ league: { ...current.league, calendarDate: addDays(current.league.calendarDate ?? '', extras.freeAgencyDaysRemaining) }, extras: { ...current.extras, freeAgencyDaysRemaining: 0 } });
    pushToast(`Free agency wrapped up — ${totalSignings} AI signings around the league.`, 'success');
  };

  // --- Guided season-flow: regular_season -> playoffs -> awards_recap -> draft -> resign_waive -> free_agency -> preseason -> regular_season ---
  const beginPlayoffsPhase = () => {
    setPlayoffBracket(autoGeneratePlayoffBracket(league));
    setLeague((l) => ({ ...l, seasonPhase: 'playoffs' }));
    setTab('playoffs');
  };

  const beginAwardsRecap = () => {
    setLeague((l) => ({ ...l, seasonPhase: 'awards_recap' }));
    // The Year in Review show opens first for the team you run; the awards follow it.
    setTab(controlledTeamId && !handsOff ? 'yearInReview' : 'awards');
  };

  const beginDraftPhase = () => {
    const finals = playoffBracket ? playoffBracket.rounds[playoffBracket.rounds.length - 1]?.[0] : undefined;
    const fmvp = finals ? finalsMVPLine(finals, league) : null;
    const championTeam = playoffBracket?.championTeamId ? league.teams.find((t) => t.teamId === playoffBracket.championTeamId) : null;
    const { league: nextLeague, extras: nextExtras, summary } = beginNewSeasonRoster(league, extras, seed + 7777, awardOptions(awardSettings), {
      teamId: playoffBracket?.championTeamId ?? null,
      teamName: championTeam?.name ?? null,
      fmvp: fmvp?.winner ?? null, ...(fmvp?.vote ? { fmvpVote: fmvp.vote } : {}),
    });
    setSeasonSummary(summary);
    setGameResult(null);
    setLeague({ ...nextLeague, calendarDate: addDays(nextLeague.calendarDate ?? '', 21) }); // ~3 weeks from Finals to Draft night
    setExtras(nextExtras);
    setTab('draft');
  };

  const [worldGamesNext, setWorldGamesNext] = useState(false);
  const beginResignWaivePhase = (base?: { league: League; extras: GMLeagueExtras }) => {
    const cur = base && 'league' in base ? base : { league, extras };
    const moved: League = { ...cur.league, seasonPhase: 'resign_waive', calendarDate: addDays(cur.league.calendarDate ?? '', 1) };
    // The World Games, every four summers right after the draft: the AI plays it now, or it waits for your twelve.
    const games = runWorldGamesIfDue(moved, cur.extras.freeAgents, seed + 31_337);
    setExtras({ ...cur.extras, draftDayOpen: false, freeAgents: games.freeAgents });
    setLeague(games.league);
    if (games.record || games.pending) {
      setWorldGamesNext(true);
      setTab('worldGames');
      if (games.record) pushToast(`World Games ${games.record.year}: ${games.record.gold} take gold, ${games.record.silver} silver, ${games.record.bronze} bronze.`, 'success');
    } else setTab('resignWaive');
  };

  const beginFreeAgencyPhase = () => {
    // A World Games you were going to coach but didn't play: the AI plays it out now.
    if (league.worldGames?.pending) {
      const games = resolvePending(league, extras.freeAgents, seed + 31_337);
      setExtras((e) => ({ ...e, freeAgents: games.freeAgents }));
      setLeague({ ...games.league });
    }
    setExtras((e) => ({ ...e, freeAgencyOpen: true, freeAgencyDaysRemaining: league.settings.freeAgencyDurationDays ?? 30 }));
    setLeague((l) => ({ ...l, seasonPhase: 'free_agency' }));
    setTab('freeAgency');
  };

  const beginPreseasonPhase = (base: { league: League; extras: GMLeagueExtras } = { league, extras }) => {
    // Historical rosters: AI teams take the floor with their real rosters for the new season.
    const real = applyHistoricalRosters(base.league, { ...base.extras, freeAgencyOpen: false }, controlledTeamId);
    setExtras(real.extras);
    setLeague({ ...real.league, seasonPhase: 'preseason' });
    if (real.moved) pushToast(`Historical rosters: ${real.moved} players joined their real ${formatSeason(base.league.season)} teams.`, 'info');
    setTab('preseason');
  };

  const startRegularSeason = () => {
    setPlayoffBracket(null);
    const developedExtras = { ...extras, freeAgents: extras.freeAgents.map(finishDevelopment) };
    setExtras(developedExtras);
    const ready = manageCoachRosters(finalizeNewSeasonSchedule(league), developedExtras, [aiUserTeam(league, controlledTeamId)]);
    setLeague(withSeasonPreview(assignHoldouts(ready.league, ready.extras, seed + Number(ready.league.season ?? 0))));
    setExtras(ensureUpcomingDraftClass(ready.league, ready.extras));
    setTab('standings');
  };

  const seasonPhase = league.seasonPhase ?? 'regular_season';
  // --- Front office: a fired or spectating GM controls no team; new achievements get a toast. ---
  const frontOffice = league.frontOffice;
  useEffect(() => {
    if (screen === 'app' && frontOffice && frontOffice.status !== 'employed' && controlledTeamId) setControlledTeamId(null);
  }, [screen, frontOffice, controlledTeamId]);
  // A new owner review (guided offseason or Auto Play) opens the verdict dialog with the achievements it unlocked;
  // achievements earned any other way (taking a new job) get a toast.
  const knownFrontOffice = useRef<{ saveId: string | null; ids: Set<string>; reviews: number } | null>(null);
  useEffect(() => {
    if (screen !== 'app' || !frontOffice) return;
    const ids = new Set(Object.keys(frontOffice.achievements));
    const known = knownFrontOffice.current;
    knownFrontOffice.current = { saveId: activeSaveId, ids, reviews: frontOffice.reviews.length };
    if (!known || known.saveId !== activeSaveId) return; // a league just opened: nothing is new
    const fresh = [...ids].filter(id => !known.ids.has(id));
    const review = frontOffice.reviews.length > known.reviews ? frontOffice.reviews.at(-1) : undefined;
    // Hands-off: the verdict is a toast, unless you were fired (then the job offers need you).
    if (review && (!handsOff || review.outcome === 'fired')) { setOwnerVerdict({ review, newAchievements: fresh }); return; }
    if (review) pushToast(`Owner's review: ${review.note}`, 'info');
    for (const id of fresh) {
      const a = ACHIEVEMENT_BY_ID.get(id);
      if (a) pushToast(`Achievement unlocked: ${a.name}. ${a.description}`, 'success');
    }
  }, [screen, frontOffice, activeSaveId, pushToast]);
  const acceptOffer = (teamId: string) => {
    const next = acceptJobOffer(league, teamId);
    setLeague(next);
    setControlledTeamId(teamId);
    resetExhibitionTeams(next.teams, teamId);
    setViewedTeamId('');
    pushToast(`Welcome to the ${next.teams.find(t => t.teamId === teamId)?.name ?? 'team'}. ${next.frontOffice?.goals.length ? "Your new owner's goals are in the GM Office." : "Your new owner's goals arrive when the season starts."}`, 'success');
    setTab('dashboard');
  };
  /** God mode: you run this team from now on. Picking one yourself ends following a player who isn't on it. */
  const takeControl = (teamId: string, following?: string) => {
    let next = takeTeam(league, teamId);
    if (next === league) return;
    const name = next.teams.find(t => t.teamId === teamId)?.name ?? 'the team', stopped = !following && league.god?.follow && teamOfPlayer(league, league.god.follow)?.teamId !== teamId ? league.god.follow : null;
    if (stopped) next = setFollow(next, null);
    setCoachSession(null);
    setLeague(next);
    setExtras(e => e.pendingTradeOffers.length ? { ...e, pendingTradeOffers: [] } : e);
    setControlledTeamId(teamId);
    resetExhibitionTeams(next.teams, teamId);
    pushToast(following ? `${following} plays for ${name} now, so you're their GM.` : `You run ${name} now.${stopped ? ` You stopped following ${stopped}.` : ''}`, 'success');
  };
  // God mode: when the player you follow changes teams, so do you. A run in the background finishes first.
  const followTo = screen === 'app' && !jobs.seasonSim.running && !jobs.autoPlay.running ? followedMove(league, controlledTeamId) : null;
  const followGone = !!league.god?.follow && godModeOn(league) && !!league.retiredPlayers?.some(r => r.playerId === league.god!.follow) && !teamOfPlayer(league, league.god.follow);
  useEffect(() => {
    if (followTo) takeControl(followTo, league.god!.follow);
    else if (followGone) { pushToast(`${league.god!.follow} retired, so you stay with your team.`, 'info'); setLeague(l => setFollow(l, null)); }
  }, [followTo, followGone]); // eslint-disable-line react-hooks/exhaustive-deps
  const spectate = () => {
    setLeague(becomeSpectator(league));
    setControlledTeamId(null);
    pushToast('You are spectating. Teams will call again next offseason.', 'info');
  };
  // A finished Rebuild Challenge goes on this browser's board (official leagues only, once per save).
  const challengeDone = league.rebuildChallenge ? challengeProgress(league)?.status : undefined;
  useEffect(() => {
    if (screen !== 'app' || !activeSaveId || !challengeDone || challengeDone === 'active') return;
    const p = challengeProgress(league);
    if (p) {
      recordRebuild(p, activeSaveId);
      // Sandbox and God Mode runs stay off the weekly standings too.
      if (p.official) noteWeekRun('rebuild', { score: p.score, line: `${p.scenario.title}, ${'★'.repeat(p.stars)}${'☆'.repeat(3 - p.stars)}`, won: p.status === 'won' }, `rebuild-${activeSaveId}`);
      if (p.config.weekly && p.official) recordWeekly('rebuild', p.config.weekly.week, { best: p.score, stars: p.stars, label: p.scenario.title, results: p.results.map(r => ({ wins: r.wins, losses: r.losses, finish: r.finish })) });
      if (p.official) noteHolidayFinish(p.status === 'won', `rebuild-${activeSaveId}`, new Date(), true);
      trackOnce(`rebuild-${activeSaveId}`, 'mode_finish', { mode: 'rebuild', result: p.status, stars: p.stars, weekly: !!p.config.weekly });
    }
  }, [screen, activeSaveId, challengeDone]); // eslint-disable-line react-hooks/exhaustive-deps
  // Daily goals: games your team plays today count toward the day's three goals (official leagues pay out XP).
  const myPlayed = controlledTeamId ? league.schedule.reduce((n, g) => n + (g.played && (g.homeTeamId === controlledTeamId || g.awayTeamId === controlledTeamId) ? 1 : 0), 0) : 0;
  useEffect(() => {
    if (screen !== 'app' || !activeSaveId || !controlledTeamId) return;
    const done = updateDailyGoals(activeSaveId, league, controlledTeamId, isOfficialLeague(league));
    for (const g of done) pushToast(`Daily goal done: ${g.text} (+${g.xp} XP)`, 'success');
    if (done.length) trackOnce(`daily-${todayUtc()}-${done.map(g => g.id).join('-')}`, 'daily_goal', { count: done.length });
  }, [screen, activeSaveId, controlledTeamId, myPlayed, league.season]); // eslint-disable-line react-hooks/exhaustive-deps
  // Mode achievements: announce each new one once (they are read from the records every mode keeps). Loaded after
  // start so the menu doesn't wait for it.
  useEffect(() => {
    let live = true, check = () => {};
    void Promise.all([import('./profile/modeUnlocks'), import('./career/storage'), import('./profile/profile')]).then(async ([{ takeModeUnlocks }, { listCareers }, { noteCareers }]) => {
      check = () => {
        const { fresh, first } = takeModeUnlocks();
        if (!fresh.length || !live) return;
        if (first || fresh.length > 3) pushToast(`${fresh.length} achievement${fresh.length === 1 ? '' : 's'} unlocked across your modes. See them in your Player Profile.`, 'success');
        else for (const a of fresh) pushToast(`Achievement unlocked: ${a.name} (${a.description.replace(/\.$/, '')})`, 'success');
      };
      // Careers are summarized from their saves once per visit, so older careers count too.
      await listCareers().then(noteCareers, () => {});
      check();
    });
    const onChange = () => check();
    const events = [LEGACY_EVENT, FEATS_EVENT, DAILY_EVENT];
    for (const e of events) window.addEventListener(e, onChange);
    return () => { live = false; for (const e of events) window.removeEventListener(e, onChange); };
  }, [pushToast]);
  // Signed-in players sync when they come back to the menu.
  useEffect(() => { if (screen === 'menu') syncIfStale(); }, [screen]);
  // League codes: your first season in a coded league goes on that code's board (the code without a team, so
  // everyone who played the same league compares, whichever team they ran).
  const playedSeasons = league.origin ? (league.franchiseHistory ?? []).filter(r => !r.imported).length : 0;
  useEffect(() => {
    if (screen !== 'app' || !league.origin || !controlledTeamId || playedSeasons < 1 || !isOfficialLeague(league)) return;
    const first = (league.franchiseHistory ?? []).filter(r => !r.imported)[0];
    const ts = first?.teamSeasons?.find(t => t.teamId === controlledTeamId);
    if (ts) recordCodeResult(encodeLeagueCode(league.origin), { team: league.teams.find(t => t.teamId === controlledTeamId)?.name ?? controlledTeamId, wins: ts.wins, losses: ts.losses, finish: ts.playoffFinish, season: first.season });
  }, [screen, playedSeasons, controlledTeamId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Your all-leagues GM legacy follows this league's front office (clean leagues only; see storage/gmLegacy.ts).
  const saveName = saveSummaries.find(sv => sv.id === activeSaveId)?.name ?? 'League';
  useEffect(() => {
    if (screen === 'app' && activeSaveId && frontOffice) recordLeagueLegacy(activeSaveId, saveName, league);
  }, [screen, activeSaveId, saveName, frontOffice, league.settings.sandboxMode]); // eslint-disable-line react-hooks/exhaustive-deps
  // Summer League: played once, after the draft and before re-signing. Runs a few seconds on the real engine.
  const [summerBusy, setSummerBusy] = useState(false);
  const playSummerLeague = () => {
    if (!canPlaySummerLeague(league, extras) || summerBusy) return;
    setSummerBusy(true);
    window.setTimeout(() => {
      try {
        const sl = simulateSummerLeague(league, extras, controlledTeamId, seed + 4242);
        setLeague(l => ({ ...l, summerLeague: sl }));
        const champ = league.teams.find(t => t.teamId === sl.championTeamId)?.name;
        pushToast(`Summer League is done${champ ? `: ${champ} win the title` : ''}${sl.mvpId ? `, ${sl.mvpId} is MVP` : ''}.`, 'success');
      } finally { setSummerBusy(false); }
    }, 30);
  };
  // Cup knockout night: the whole bracket is played the night the group stage ends.
  const cupDoneFor = league.cup?.knockout ? league.cup.season : null;
  const seenCup = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (screen !== 'app') return;
    if (seenCup.current === undefined || seenCup.current === cupDoneFor || !cupDoneFor) { seenCup.current = cupDoneFor; return; }
    seenCup.current = cupDoneFor;
    const cup = league.cup!;
    const name = (id: string | null) => league.teams.find(t => t.teamId === id)?.name ?? '';
    pushToast(`Cup knockout night: ${name(cup.championTeamId)} win the In-Season Cup${cup.mvpId ? `, ${cup.mvpId} is Cup MVP` : ''}.${controlledTeamId && cup.qualifiers?.includes(controlledTeamId) ? (cup.championTeamId === controlledTeamId ? ' That\'s your team!' : ' Your team made the knockouts.') : ''}`, 'success');
  }, [screen, cupDoneFor]); // eslint-disable-line react-hooks/exhaustive-deps
  const setFiringEnabled = (on: boolean) => setLeague(l => l.frontOffice ? { ...l, frontOffice: { ...l.frontOffice, firingEnabled: on } } : l);
  useEffect(() => {
    if (screen !== 'app' || seasonPhase !== 'regular_season') return;
    const ready = manageCoachRosters(league, extras, [aiUserTeam(league, controlledTeamId)]);
    if (!ready.moves.length) return;
    setLeague(ready.league);
    setExtras(ready.extras);
    const mine = ready.moves.filter(m => m.teamId === controlledTeamId);
    pushToast(mine.length ? `Coach roster moves: ${mine.map(m => `${m.kind} ${m.playerId}`).join('; ')}.` : `Coaches made ${ready.moves.length} roster moves to meet the 10–18 player limit.`, 'info');
  }, [screen, seasonPhase, league, extras, controlledTeamId, pushToast]);

  // Draft Day and Free Agency no longer have manual "Start" buttons — beginDraftPhase/beginFreeAgencyPhase
  // already open them the moment the league enters that phase. This is just a safety net for leagues that
  // reach the app already sitting in one of these phases (an older save, an imported universe) without that
  // flag set, so there's never a dead end with no way to open it.
  useEffect(() => {
    if (seasonPhase === 'draft' && !extras.draftDayOpen && extras.draftClass.length > 0) {
      setExtras((e) => ({ ...e, draftDayOpen: true }));
    }
    if (seasonPhase === 'free_agency' && !extras.freeAgencyOpen) {
      setExtras((e) => ({ ...e, freeAgencyOpen: true }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seasonPhase, extras.draftDayOpen, extras.freeAgencyOpen, extras.draftClass.length]);

  const settings = useMemo(() => ({ ...league.settings, sandboxMode, seed }), [league.settings, sandboxMode, seed]);

  const rosterTeam = league.teams.find((t) => t.seasons.some((s) => s.playerId === selectedPlayerId));
  const rosterSeason = rosterTeam?.seasons.find((s) => s.playerId === selectedPlayerId);
  const freeAgentSeason = !rosterSeason ? extras.freeAgents.find((s) => s.playerId === selectedPlayerId) : undefined;
  const draftProspectEntry = !rosterSeason && !freeAgentSeason ? extras.draftClass.find((p) => p.playerId === selectedPlayerId) : undefined;
  const retiredRecord = !rosterSeason && !freeAgentSeason && !draftProspectEntry
    ? (league.retiredPlayers ?? []).find((r) => r.playerId === selectedPlayerId)
    : undefined;

  // A player can be looked up from anywhere their name is clickable — an active roster, free
  // agency, an undrafted prospect, or a retired Hall of Fame case — not just a current roster spot.
  const selectedSeason = rosterSeason ?? freeAgentSeason ?? draftProspectEntry?.trueSeason ?? retiredRecord?.finalSeasonData;
  const selectedTeamName = rosterTeam?.name
    ?? (freeAgentSeason ? 'Free Agent'
      : draftProspectEntry ? 'Draft Prospect (Undrafted)'
        : retiredRecord ? `${retiredRecord.finalTeamName} (Retired)`
          : 'Unknown');

  /** A player's look (Edit look): cosmetic only, so it works in every league, not just Sandbox, and changes nothing else. */
  const updatePlayerLook = (playerId: string, appearance: import('./visuals/playerSprite').Appearance | undefined) => {
    const apply = <T extends { playerId: string; appearance?: import('./visuals/playerSprite').Appearance }>(s: T): T => {
      if (s.playerId !== playerId) return s;
      const next = { ...s };
      if (appearance) next.appearance = appearance; else delete next.appearance;
      return next;
    };
    setLeague(l => ({ ...l, teams: l.teams.map(t => (t.seasons.some(s => s.playerId === playerId) ? { ...t, seasons: t.seasons.map(apply) } : t)) }));
    setExtras(x => (x.freeAgents.some(s => s.playerId === playerId) ? { ...x, freeAgents: x.freeAgents.map(apply) } : x));
  };
  const updatePlayer = (next: NonNullable<typeof selectedSeason>) => {
    if (!sandboxMode) return;
    if (rosterTeam) {
      setLeague((l) => ({
        ...l,
        teams: l.teams.map((t) => (t.teamId !== rosterTeam.teamId ? t : {
          ...t,
          seasons: t.seasons.map((s) => (s.playerId === next.playerId ? next : s)),
        })),
      }));
    } else if (freeAgentSeason) {
      setExtras((e) => ({ ...e, freeAgents: e.freeAgents.map((s) => (s.playerId === next.playerId ? next : s)) }));
    } else if (draftProspectEntry) {
      // A real class is built again on draft day, unless this says you changed it.
      setExtras((e) => ({ ...e, draftClass: e.draftClass.map((p) => (p.playerId === next.playerId ? { ...p, trueSeason: next } : p)),
        ...(league.historical && !e.draftDayOpen ? { godDraft: { ...e.godDraft, kept: draftProspectEntry.trueSeason.season } } : {}) }));
    } else if (retiredRecord) {
      setLeague((l) => ({
        ...l,
        retiredPlayers: (l.retiredPlayers ?? []).map((r) => (r.playerId === next.playerId ? { ...r, finalSeasonData: next, ...(r.preStart ? { keepData: true } : {}) } : r)),
      }));
    }
  };

  const updatePlayerOnTeam = (teamId: string, next: (typeof league.teams)[number]['seasons'][number]) => {
    if (!sandboxMode) return;
    setLeague((l) => ({
      ...l,
      teams: l.teams.map((t) => (t.teamId !== teamId ? t : { ...t, seasons: t.seasons.map((s) => (s.playerId === next.playerId ? { ...next, badges: sandboxMode ? next.badges : s.badges } : s)) })),
    }));
  };

  const runExhibitionGame = () => {
    const home = league.teams.find((t) => t.teamId === exhibitionHomeId);
    const away = league.teams.find((t) => t.teamId === exhibitionAwayId);
    if (!home || !away) return;
    const result = simulateGame({
      home: { teamId: home.teamId, seasons: home.seasons, coach: home.coach, chemistry: home.chemistry, coachIdentity: home.coachIdentity, rotationOrder: home.rotationOrder, scoringOptions: home.scoringOptions },
      away: { teamId: away.teamId, seasons: away.seasons, coach: away.coach, chemistry: away.chemistry, coachIdentity: away.coachIdentity, rotationOrder: away.rotationOrder, scoringOptions: away.scoringOptions },
      settings,
    });
    setGameResult(result);
    setWatchNextResult(false);
    setBoxscoreSource('exhibition');
    setTab('boxscore');
  };

  const viewScheduledGame = (gameId: string) => {
    const g = league.schedule.find((s) => s.id === gameId);
    if (g?.result) {
      setWatchNextResult(false);
      setViewedGameId(gameId);
      setBoxscoreSource('league');
      setTab('boxscore');
    }
  };

  const exhibitionHomeTeam = league.teams.find((t) => t.teamId === exhibitionHomeId);
  const exhibitionAwayTeam = league.teams.find((t) => t.teamId === exhibitionAwayId);
  const controlledTeam = controlledTeamId ? league.teams.find((t) => t.teamId === controlledTeamId) : null;
  const unplayedCount = gamesRemainingForTeam(league, controlledTeamId);
  const leagueUnplayedCount = league.schedule.filter((g) => !g.played).length;
  const teamUnplayedCount = controlledTeamId ? league.schedule.filter((g) => !g.played && (g.homeTeamId === controlledTeamId || g.awayTeamId === controlledTeamId)).length : null;
  // Which mode owes XP for the time played here (profile/xpPay.ts). A league pays while it is official and yours.
  const leaguePays = screen === 'app' && !!league.frontOffice && !!controlledTeamId && isOfficialLeague(league);
  const xpMode: PayMode | null = screen === 'app' ? (leaguePays ? (league.rebuildChallenge ? 'rebuild' : 'gm') : null)
    : screen === 'draft' ? 'gm' : screen === 'hunt' || screen === 'perfect' || screen === 'career' || screen === 'survival' || screen === 'story' ? screen : screen === 'ranked' && rankedRun ? 'hunt'
    : screen === 'yourCareer' ? 'mycareer' : screen === 'college' ? 'college' : screen === 'arcade' ? 'quick' : screen === 'worldGamesMode' ? 'world' : screen === 'milestoneHunt' ? 'milestone' : null;
  usePlayClock(screen === 'app' ? (league.rebuildChallenge ? 'rebuild' : 'gm') : screen === 'hunt' || screen === 'perfect' || screen === 'career' || screen === 'draft' || screen === 'college' ? screen : screen === 'yourCareer' ? 'career' : screen === 'arcade' ? 'arcade' : 'menu', xpMode);
  // Your G League team plays alongside you (gLeague.ts).
  useEffect(() => { if (screen === 'app' && controlledTeamId && !league.settings.coachOnly && !jobs.seasonSim.running && !jobs.autoPlay.running) setLeague(l => catchUpGLeague(l, controlledTeamId)); }, [screen, controlledTeamId, teamUnplayedCount, jobs.seasonSim.running, jobs.autoPlay.running]); // eslint-disable-line react-hooks/exhaustive-deps
  // A league's XP is paid as it moves on: a game of yours, a playoff game, the next step of the summer.
  const xpStep = useRef<string | null>(null), xpAt = `${activeSaveId}|${league.season}|${league.seasonPhase}|${teamUnplayedCount}|${playoffBracket?.rounds.flat().reduce((n, r) => n + r.games.length, 0) ?? 0}`;
  useEffect(() => {
    const was = xpStep.current;
    xpStep.current = leaguePays ? xpAt : null;
    if (!leaguePays || !was || was === xpAt || !was.startsWith(`${activeSaveId}|`) || !xpMode || (unpaidSeconds(xpMode) < 60 && was.split('|')[1] === league.season)) return;
    payXp(xpMode, league.rebuildChallenge ? scenarioById(league.rebuildChallenge.id)?.difficulty : extras.tradeSettings.difficulty);
  }, [xpAt, leaguePays]); // eslint-disable-line react-hooks/exhaustive-deps
  const tradeDeadlinePassed = isTradeDeadlinePassed(league);
  const seasonComplete = league.schedule.length > 0 && league.schedule.every((g) => g.played);
  // Your roster outside 10-18 is only a note now (games still play); AI teams fix theirs (coachRosters.ts).
  const rosterIssues = seasonPhase === 'regular_season' && !seasonComplete && controlledTeamId ? rosterComplianceIssues(league, extras.capSettings).filter(i => i.teamId === controlledTeamId) : [];
  const draftOrderList = currentDraftOrder(league, extras);
  const draftPicksRemaining = extras.draftDayOpen ? Math.max(0, draftOrderList.length - extras.draftPickIndex) : 0;
  const hasUpcomingDraftPick = !!controlledTeamId && draftOrderList.slice(extras.draftPickIndex).includes(controlledTeamId);

  // --- Tutorial: Simple menu, unlocks, coach's tour, lesson pointers, checklist and road map ---
  const tutorial = tutorialOf(league);
  const navMode: NavMode = tutorial?.navMode ?? 'full';
  const unlockCtx = { league, controlledTeamId, pendingTradeOffers: extras.pendingTradeOffers.length };
  const locked = lockedFeatures(unlockCtx);
  // Coach-only leagues: the front-office pages stay closed even when opened from a link or a button.
  const franchiseRole = franchiseRoleOf(league);
  const franchiseHidden = franchiseRole === 'coach' ? COACH_ONLY_HIDDEN : franchiseRole === 'gm' ? GM_ONLY_HIDDEN : [];
  const coachLocked = franchiseRole === 'coach' && COACH_ONLY_HIDDEN.includes(tab);
  const gmLocked = franchiseRole === 'gm' && GM_ONLY_HIDDEN.includes(tab);
  const lockedTabSet = new Set([...locked.flatMap((s) => s.feature.tabs), ...(league.gmCareer ? ROLE_LOCKED[gmRole(league)] : []), ...franchiseHidden]);
  const freshTabs = newFeatureTabs(unlockCtx);
  const menuContext = {
    hasControlledTeam: !!controlledTeam,
    historical: !!league.historical,
    seasonPhase,
    hiddenTabs: franchiseHidden,
  };
  // Every page you can open right now, for the Ctrl+K quick jump (same rules as the sidebar, locked pages left out).
  const jumpItems: JumpItem[] = [
    ...FRANCHISE_HUBS.flatMap(group => visibleNavItems(group, menuContext)
      .filter(item => !lockedTabSet.has(item.tab) && (sandboxMode || !SANDBOX_TABS.has(item.tab)))
      .map(item => ({ label: item.label, tab: item.tab, group: item.section ?? group.label, sub: item.leagueSettingsSub, aliases: item.aliases }))),
    { label: 'Main Menu', tab: 'mainMenu', group: 'Leave' },
    ...league.teams.map(t => ({ label: t.name, tab: 'teamProfile', group: 'Team', kind: 'team' as const, id: t.teamId })),
    ...league.teams.flatMap(t => t.seasons.map(p => ({ label: p.playerId, tab: 'editor', group: t.name, kind: 'player' as const, id: p.playerId }))),
    ...extras.freeAgents.map(p => ({ label: p.playerId, tab: 'editor', group: 'Free agent', kind: 'player' as const, id: p.playerId })),
  ];
  const jumpTo = (item: JumpItem) => {
    if (item.tab === 'mainMenu') { setConfirmation('exit'); return; }
    if (item.kind === 'player' && item.id) { selectPlayer(item.id); return; }
    if (item.kind === 'team' && item.id) { setViewedTeamId(item.id); setTab('teamProfile'); return; }
    if (item.sub) setLeagueSettingsSub(item.sub);
    navigateFromMenu(item.tab);
  };
  useEffect(() => {
    const refresh = () => setInboxUnread(unreadCount(loadInbox(activeSaveId)));
    refresh();
    window.addEventListener('courtvision:inbox', refresh);
    return () => window.removeEventListener('courtvision:inbox', refresh);
  }, [activeSaveId]);
  inboxCtx.current = { saveId: activeSaveId, season: league.season, date: league.calendarDate ? formatDisplayDate(league.calendarDate) : undefined, inLeague: screen === 'app' && league.teams.length > 0 };
  shortcutRef.current = (e: KeyboardEvent) => {
    if (screen !== 'app' || league.teams.length === 0 || confirmation) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); setOverlay(o => o === 'jump' ? null : 'jump'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || overlay || typingIn(e.target) || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
    const key = e.key.toLowerCase();
    if (e.key === '?') { e.preventDefault(); setOverlay('keys'); return; }
    if (e.key === '/') { e.preventDefault(); setOverlay('jump'); return; }
    const pages: Record<string, string> = { d: 'dashboard', r: 'roster', t: 'trade', s: 'standings', f: 'freeAgency', p: 'playerStats', l: 'lineupLab', i: 'inbox' };
    if (pages[key]) { if (!lockedTabSet.has(pages[key])) { e.preventDefault(); navigateFromMenu(pages[key]); } return; }
    if (key === 'n') {
      e.preventDefault();
      if (seasonPhase !== 'regular_season' || leagueUnplayedCount === 0) pushToast('No regular-season games to sim right now. Use the Play button.', 'info');
      else if (jobs.busy) pushToast('A simulation is already running.', 'info');
      else if (isDeadlineDayOpen(league)) { setTab('deadline'); pushToast('Trade Deadline Day is open: finish it first.', 'info'); }
      else simulateGamesCount(1);
    }
    if (key === 'w') {
      e.preventDefault();
      if (seasonPhase !== 'regular_season' || leagueUnplayedCount === 0 || jobs.busy || isDeadlineDayOpen(league)) pushToast('Nothing to sim right now. Use the Play button.', 'info');
      else simulateDaysCount(7);
    }
  };
  const unlockNotice: Feature | undefined = pendingUnlockNotices(unlockCtx)[0];
  const lessons = tutorial && controlledTeamId ? lessonStatuses(unlockCtx) : [];
  // Tutorial quests: a finished lesson pays its XP once (any league, this device and your account).
  const doneLessons = lessons.filter(s => s.done).map(s => s.lesson.id).join(',');
  useEffect(() => {
    if (!doneLessons) return;
    const fresh = claimQuests(doneLessons.split(','));
    if (fresh.length) { pushToast(`Quest complete: ${fresh.map(id => LESSONS.find(l => l.id === id)?.title ?? id).join(', ')} (+${questsXp(fresh)} XP).`, 'success'); window.dispatchEvent(new Event('courtvision:profile')); }
  }, [doneLessons]); // eslint-disable-line react-hooks/exhaustive-deps
  const lessonsDone = lessons.filter((s) => s.done).length;
  const changeTutorial = (patch: Partial<TutorialState> | ((t: TutorialState) => Partial<TutorialState>)) => setLeague((l) => updateTutorial(l, patch));
  const changeNavMode = (mode: NavMode) => {
    rememberNavMode(mode);
    // Tools that opened while the Full menu was on are simply there: no notices or NEW tags for them.
    changeTutorial((t) => {
      if (mode !== 'simple') return { navMode: mode };
      const open = featureStatuses(unlockCtx, t).filter((s) => s.unlocked).map((s) => s.feature.id);
      return { navMode: mode, seenUnlocks: [...new Set([...t.seenUnlocks, ...open])], opened: [...new Set([...t.opened, ...open])] };
    });
  };
  const acknowledgeUnlock = (feature: Feature, opened: boolean) => changeTutorial((t) => ({
    seenUnlocks: t.seenUnlocks.includes(feature.id) ? t.seenUnlocks : [...t.seenUnlocks, feature.id],
    opened: opened && !t.opened.includes(feature.id) ? [...t.opened, feature.id] : t.opened,
  }));
  const [hint, setHint] = useState<HintId | null>(null);
  const navigateFromMenu = (next: string) => {
    const feature = featureForTab(next);
    if (feature && tutorial && !lockedTabSet.has(next) && !tutorial.opened.includes(feature.id)) acknowledgeUnlock(feature, true);
    setHint(null);
    setHallSeason(null);
    setTab(next as Tab);
    // On a phone the menu slides over the page: close it once a page is picked.
    if (window.matchMedia('(max-width: 720px)').matches) setSidebarCollapsed(true);
  };
  const allStops = tourSteps({ teamName: controlledTeam?.name ?? null, navMode, hasLocks: locked.length > 0 });
  const tourStep = tutorial?.tourStep;
  const steps = longTour || (tourStep ?? 0) >= QUICK_STOPS ? allStops : allStops.slice(0, QUICK_STOPS);
  const tourActive = league.teams.length > 0 && tourStep != null && tourStep < steps.length;
  const goToTourStep = (index: number) => {
    const step = allStops[index];
    if (step?.tab) setTab(step.tab as Tab);
    changeTutorial({ tourStep: index });
  };
  const endTour = (status: 'finished' | 'skipped') => {
    rememberTourSeen(status);
    changeTutorial((t) => ({ tourStep: undefined, tourStatus: status === 'finished' || t.tourStatus === 'finished' ? 'finished' : 'skipped' }));
  };
  const startTour = (all = false) => { setHint(null); setLongTour(all); goToTourStep(0); };
  // A first game puts the tour off: it begins with the first look at the dashboard.
  const tourWaiting = tutorial?.origin === 'new' && tutorial.tourStatus === 'new' && tutorial.tourStep == null && !!controlledTeamId;
  const goToLesson = (lesson: Lesson) => {
    if ('tour' in lesson.go) { startTour(); return; }
    setTab(lesson.go.tab as Tab);
    setHint(lesson.go.hint);
  };
  // Home's one next step: the first quest still open, or what the season asks for now.
  const homeMap = tab === 'dashboard' && league.teams.length > 1
    ? seasonRoadMap(league, { controlledTeamId, autoAllStar, lockedTabs: lockedTabSet, freeAgencyDaysRemaining: extras.freeAgencyDaysRemaining }) : null;
  const openQuest = tutorial?.checklistHidden ? undefined : lessons.find(status => !status.done && !status.lockedUntil)?.lesson;
  const seasonStep = homeMap?.now.actions[0];
  // A new league's trades open after five games. Until then there is one thing to press, wherever the first game ends.
  const firstFive = tutorial?.origin === 'new' && locked.some(s => s.feature.id === 'trades') && teamGamesPlayed >= 1 && seasonPhase === 'regular_season' && (teamUnplayedCount ?? 0) >= 5 && !isDeadlineDayOpen(league)
    ? { label: 'Play the next 5 games and open trades', go: () => {
      setHint(null); setTab('dashboard'); simulateGamesCount(5);
      // The tour stays on the checklist for later: this is the quicker way in. (After the games start, which writes the league.)
      if (tourWaiting) endTour('skipped');
    } } : null;
  const openTrades = !firstFive && tutorial?.origin === 'new' && unlockNotice?.id === 'trades'
    ? { label: 'Open the Trade Center', go: () => { acknowledgeUnlock(unlockNotice, true); setTab('trade'); setHint('trade'); } } : null;
  const homeNextStep = firstFive && !jobs.busy ? { title: `You have played ${teamGamesPlayed === 1 ? 'your first game' : `${teamGamesPlayed} games`}`, note: 'Trades open after your fifth.', action: firstFive.label, onGo: firstFive.go, big: true }
    : openQuest ? { title: openQuest.title, note: `Quest · +${questXp(openQuest.id)} XP`, action: 'Go', onGo: () => goToLesson(openQuest) }
    : homeMap && seasonStep ? { title: homeMap.now.title, note: homeMap.now.points[0], action: seasonStep.label, onGo: () => { setHint(null); setTab(seasonStep.tab as Tab); } } : null;
  const checklistChip = tutorial?.origin === 'new' && controlledTeamId && tutorial.checklistHidden && lessons.length > 0 && lessonsDone < lessons.length
    ? <button type="button" className="checklist-chip" data-tour="checklist-toggle" onClick={() => changeTutorial({ checklistHidden: false })}>First-season checklist {lessonsDone}/{lessons.length}</button>
    : null;

  useEffect(() => {
    if (!firstTip || screen !== 'app') return;
    setFirstTip(false);
    playNextGame(true, false, true);
  }, [firstTip, screen]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (screen === 'app' && tab === 'dashboard' && tourWaiting && !firstTip) startTour(); }, [screen, tab, tourWaiting, firstTip]); // eslint-disable-line react-hooks/exhaustive-deps

  // Google's own certified consent tool (opt-in via AD_CONFIG.googleCmp) needs its script present on every
  // page, not just where ads render, since it decides consent before any ad slot mounts.
  useEffect(() => {
    if (!IS_DESKTOP_BUILD && AD_CONFIG.googleCmp && AD_CONFIG.enabled && AD_CONFIG.adsenseClient) loadGoogleConsentTool(AD_CONFIG.adsenseClient);
  }, []);

  if (restoring) return <main role="status" className="navigation-loading">Opening your league…</main>;
  if (showPrivacy) return <Suspense fallback={<p className="empty-state page-loading" role="status">Loading…</p>}><PrivacyPolicyPage onClose={closePrivacy} /></Suspense>;

  // The menu hubs open game modes through the same route.
  const openMode = (e: ModeEntry) => {
    const a = e.action;
    if (a.kind === 'create') { setCreateChallenge(a.challenge); setScreen('create'); }
    else if (a.kind === 'start') { setHuntDailyEntry(false); startGameMode(a.mode, 'normal', '', ''); }
    else if (a.kind === 'arcade') { setArcadeTab(a.tab); setScreen('arcade'); }
    else if (a.screen === 'ranked') { setRankedRun(false); setScreen('ranked'); }
    else if (a.screen === 'community') { setCommunityUser(null); setCommunityTab('boards'); setScreen('community'); }
    else setScreen(a.screen);
  };
  const hubNavigation = <MenuNavigation onSection={section => { setMenuSection(section); setScreen('menu'); }} />;

  if (screen === 'draft') {
    return <div className="cv-franchise franchise-entry"><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<Suspense fallback={<main role="status" className="navigation-loading">Opening the draft room…</main>}><AllTimeDraft onExit={() => setScreen('menu')} onStart={(l, e, teamId, name) => { noteWeekRun('draft', { score: 0, line: name }, `draft-${Date.now()}`); enterApp(l, e, teamId, name); setTab('dashboard'); }} /></Suspense></div>;
  }
  if (screen === 'milestoneHunt') {
    return <>{hubNavigation}<MenuScreen><Suspense fallback={<main role="status" className="navigation-loading">Opening Milestone Hunt…</main>}>
      <MilestoneHunt onBack={() => { setMenuSection('play'); setScreen('menu'); }} />
    </Suspense></MenuScreen></>;
  }
  if (screen === 'ranked') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<MenuScreen><Suspense fallback={<main role="status" className="navigation-loading">Opening Ranked…</main>}>
      <RankedMode inHunt={rankedRun} onLeaveHunt={() => setRankedRun(false)}
        onBack={() => setScreen('menu')} onHunt={() => setRankedRun(true)}
        onDaily={() => { setRankedRun(false); setHuntDailyEntry(true); setScreen('hunt'); }} onCareer={() => { setCareerWeeklyEntry(true); setRankedRun(false); setScreen('career'); }}
        onRebuild={() => startGameMode('rebuild', 'normal', '', '', undefined, 'weekly')}
        onUser={u => { setCommunityUser(u); setCommunityTab('boards'); setScreen('community'); }} />
    </Suspense></MenuScreen></>;
  }
  if (screen === 'gmAwards') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<MenuScreen><Suspense fallback={<main role="status" className="navigation-loading">Opening the GM awards…</main>}><GmAwardsPage view={awardView} onView={setAwardView} onExit={() => setScreen('menu')} /></Suspense></MenuScreen></>;
  }
  if (screen === 'community') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<MenuScreen><Suspense fallback={<main role="status" className="navigation-loading">Opening Community…</main>}><Community key={communityTab} initialTab={communityTab} onExit={() => { setCommunityUser(null); setScreen('menu'); }} user={communityUser} onUser={u => { if (!u) setFromFriends(false); setCommunityUser(u || null); }}
      back={fromFriends ? { label: 'Friends', go: () => { setCommunityUser(null); setScreen('friends'); } } : undefined} /></Suspense></MenuScreen></>;
  }
  if (screen === 'online') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<MenuScreen><Suspense fallback={<main role="status" className="navigation-loading">Opening Online Leagues…</main>}><OnlineLeaguesPage onExit={() => setScreen('menu')} onOpen={openOnlineLeague} /></Suspense></MenuScreen></>;
  }
  if (screen === 'clubs') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<MenuScreen><Suspense fallback={<main role="status" className="navigation-loading">Opening Clans…</main>}><ClubsPage onExit={() => setScreen('menu')} onUser={u => { setCommunityTab('friends'); setCommunityUser(u); setScreen('community'); }} /></Suspense></MenuScreen></>;
  }
  if (screen === 'updates') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<Suspense fallback={<main role="status" className="navigation-loading">Opening the updates…</main>}><UpdatesHub key={updateRelease ?? 'all'} release={updateRelease} onExit={() => setScreen('menu')} /></Suspense></>;
  }
  if (screen === 'holiday') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<Suspense fallback={<main role="status" className="navigation-loading">Opening the event…</main>}>
      <HolidayEventPage selected={holidayEvent} onSelect={setHolidayEvent} onExit={() => setScreen('menu')} onCloset={() => setScreen('closet')} />
    </Suspense></>;
  }
  if (screen === 'closet') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<MenuScreen><Suspense fallback={<main role="status" className="navigation-loading">Opening your Closet…</main>}><ClosetPage onExit={() => setScreen('menu')} onProfile={() => { setProfileTab('profile'); setScreen('profile'); }} /></Suspense></MenuScreen></>;
  }
  if (screen === 'friends') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<MenuScreen><Suspense fallback={<main role="status" className="navigation-loading">Opening Friends…</main>}><FriendsPage onClubs={() => setScreen('clubs')} onOnline={() => setScreen('online')} onExit={() => setScreen('menu')} onUser={u => { setFromFriends(true); setCommunityTab('friends'); setCommunityUser(u); setScreen('community'); }} onCommunity={() => { setCommunityUser(null); setCommunityTab('boards'); setScreen('community'); }} /></Suspense></MenuScreen></>;
  }
  // The GM Locker lives in the Player Profile now: an old #/locker link opens its Trophy room.
  if (screen === 'profile' || screen === 'locker') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<MenuScreen><Suspense fallback={<main role="status" className="navigation-loading">Opening your profile…</main>}><ProfileHub key={`${screen}-${profileTab}`} initialTab={screen === 'locker' ? 'trophies' : profileTab} onExit={() => setScreen('menu')} onCloset={() => setScreen('closet')} /></Suspense></MenuScreen></>;
  }
  if (screen === 'settings') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<Suspense fallback={<main role="status" className="navigation-loading">Opening Settings…</main>}><SettingsPage onExit={() => setScreen('menu')} backup={<BackupPanel />}
      recovery={<SaveRecoveryPanel beforeAction={async () => { await debouncedSave.flush(); }} onOpen={async id => { jobs.resetAll(); await debouncedSave.flush(); await continueSavedUniverse(id); }} />} /></Suspense></>;
  }
  if (screen === 'worldGamesMode' && worldGamesRun) {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<Suspense fallback={<main role="status" className="navigation-loading">Opening the World Games…</main>}><WorldGamesMode key={`${worldGamesRun.games}-${worldGamesRun.country}`} games={worldGamesRun.games} country={worldGamesRun.country} onExit={() => setScreen('menu')} onNew={() => { setCreateChallenge('worldgames'); setScreen('create'); }} /></Suspense></>;
  }
  if (screen === 'create') {
    return <div className="cv-franchise franchise-entry"><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<Suspense fallback={<main role="status" className="navigation-loading">Opening New Franchise…</main>}><FranchiseCreate key={createChallenge} initial={createChallenge} busy={menuBusy} onBack={() => setScreen('menu')} onStart={startFromCreate} /></Suspense></div>;
  }
  if (screen === 'arcade') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<MenuScreen><Suspense fallback={<main role="status" className="navigation-loading">Opening Minigames…</main>}><Arcade tab={arcadeTab} onTab={setArcadeTab} onExit={() => { setMenuSection('minigames'); setScreen('menu'); }} /></Suspense></MenuScreen></>;
  }
  if (screen === 'career') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<Suspense fallback={<main role="status" className="navigation-loading">Opening Career Mode…</main>}><CareerMode firstCareer={firstCareer} weeklyFirst={careerWeeklyEntry} requestedCareerId={careerDecisionId} squadStar={careerStar} initialDraft={universeDraft} onExit={() => {
      setUniverseDraft(null);
      setCareerDecisionId(null);
      setScreen(universeDraft || careerDecisionId ? 'app' : careerWeeklyEntry ? 'ranked' : 'menu');
      setCareerWeeklyEntry(false);
    }} onOpenUniverse={async id => { setUniverseDraft(null); await continueSavedUniverse(id); }} /></Suspense></>;
  }
  if (screen === 'survival') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<MenuScreen><Suspense fallback={<main role="status" className="navigation-loading">Opening Survival…</main>}><Survival onExit={() => setScreen('menu')} /></Suspense></MenuScreen></>;
  }
  if (screen === 'relics' || screen === 'shop') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<MenuScreen><Suspense fallback={<main role="status" className="navigation-loading">Opening the Relic {screen === 'shop' ? 'Shop' : 'Vault'}…</main>}><RelicVault key={screen} view={screen === 'shop' ? 'shop' : 'vault'} onSwitch={() => setScreen(screen === 'shop' ? 'relics' : 'shop')} onExit={() => setScreen('menu')} /></Suspense></MenuScreen></>;
  }
  if (screen === 'levelRoad' || screen === 'trophyRoad') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<MenuScreen><Suspense fallback={<main role="status" className="navigation-loading">Opening the road…</main>}><RoadPage key={screen} road={screen === 'levelRoad' ? 'level' : 'trophy'} onSwitch={() => setScreen(screen === 'levelRoad' ? 'trophyRoad' : 'levelRoad')} onExit={() => setScreen('menu')} /></Suspense></MenuScreen></>;
  }
  if (screen === 'seasonPass') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<MenuScreen><Suspense fallback={<main role="status" className="navigation-loading">Opening the Season Pass…</main>}><SeasonPassPage onExit={() => setScreen('menu')} onRelics={() => setScreen('relics')} /></Suspense></MenuScreen></>;
  }
  if (screen === 'college') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<Suspense fallback={<main role="status" className="navigation-loading">Opening College Coach…</main>}><CollegeCoach flush={() => debouncedSave.flush()} onExit={() => { setMenuSection('play'); setScreen('menu'); }} /></Suspense></>;
  }
  if (screen === 'yourCareer') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<Suspense fallback={<main role="status" className="navigation-loading">Opening Your Career…</main>}><YourCareer onExit={() => setScreen('menu')} /></Suspense></>;
  }
  if (screen === 'story') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<MenuScreen><Suspense fallback={<main role="status" className="navigation-loading">Opening Story Mode…</main>}><StoryMode onExit={() => setScreen('menu')} /></Suspense></MenuScreen></>;
  }
  if (screen === 'perfect') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<MenuScreen><Suspense fallback={<main role="status" className="navigation-loading">Opening the 82-0 Challenge…</main>}><PerfectChallenge onExit={() => setScreen('menu')} onCareer={star => { setCareerStar(star); setCareerDecisionId(null); setUniverseDraft(null); setCareerWeeklyEntry(false); setScreen('career'); }} /></Suspense></MenuScreen></>;
  }
  if (screen === 'hunt') {
    return <><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<MenuScreen><Suspense fallback={<main role="status" className="navigation-loading">Opening League Hunt…</main>}><LeagueHunt openDaily={huntDailyEntry} onExit={() => { setScreen(huntDailyEntry ? 'ranked' : 'menu'); setHuntDailyEntry(false); }} /></Suspense></MenuScreen></>;
  }

  if (screen === 'continue') {
    return <div className="cv-franchise franchise-entry"><ToastStack toasts={toasts} onDismiss={dismissToast} />{hubNavigation}<Suspense fallback={<main role="status" className="navigation-loading">Opening your leagues…</main>}><ContinueFranchise saves={saveSummaries} onContinue={continueSavedUniverse} onOrganize={refreshSaves}
      recovery={<SaveRecoveryPanel beforeAction={() => debouncedSave.flush()} onOpen={continueSavedUniverse} />} onOpenScenario={code => {
      const scenario = readScenarioCode(code);
      enterApp(scenario.league, scenario.extras, scenario.controlledTeamId, scenario.league.scenarioChallenge.name);
      setTab('dashboard');
    }} onDeleteSave={handleDeleteSave} onRenameSave={handleRenameSave} onBack={() => setScreen('menu')} onCreate={() => { setCreateChallenge('free'); setScreen('create'); }} /></Suspense></div>;
  }

  if (screen === 'menu') {
    return (
      <>
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
        <MainMenu
          section={menuSection} onSection={setMenuSection}
          onStart={startGameMode}
          onFirstGame={startFirstGame}
          onFirstCareer={() => { leaveFirstGame('played'); setFirstCareer(true); setScreen('career'); }}
          onLocker={() => setScreen('locker')}
          onRelics={() => setScreen('relics')}
          onShop={() => setScreen('shop')}
          onRoad={r => setScreen(r === 'level' ? 'levelRoad' : r === 'trophy' ? 'trophyRoad' : 'seasonPass')}
          onProfileTab={t => { setProfileTab(t); setScreen('profile'); }}
          onProfile={() => { setProfileTab('profile'); setScreen('profile'); }}
          onCommunity={t => { setCommunityUser(null); setCommunityTab(t ?? 'boards'); setScreen('community'); }}
          onFriends={() => setScreen('friends')}
          onFriendList={() => setScreen('friends')}
          onCloset={() => setScreen('closet')}
          onCode={startFromCode}
          onShared={startShared}
          busy={menuBusy}
          saves={saveSummaries}
          onOpenContinue={() => setScreen('continue')}
          onResume={continueSavedUniverse}
          onSettings={() => setScreen('settings')}
          onOpenMode={openMode}
          onOpenHoliday={id => { setHolidayEvent(id); setScreen('holiday'); }}
        />

      </>
    );
  }

  if (screen === 'chooseTeam' && pendingLeague && pendingExtras) {
    return (
      <div className="cv-franchise franchise-entry">
        <DownloadButton />
        <ChooseTeamScreen
          league={pendingLeague}
          extras={pendingExtras}
          onBack={() => setScreen('create')}
          onConfirm={(l, e, teamId, asOwner) => {
            const withTour = l.tutorial ? l : { ...l, tutorial: createTutorial(l, { tourSeen: readTourSeen(), navMode: readPreferredNavMode() }) };
            if (!asOwner) { enterApp(withTour, e, teamId, pendingLeagueName); return; }
            // Owner's Box: you own the team and the AI runs every roster (yours with the GM you hire).
            const owned = startOwnership(withTour, e, teamId);
            enterApp(owned.league, owned.extras, null, pendingLeagueName);
            setTab('ownerBox');
          }}
        />
        <ConsentBanner />
      </div>
    );
  }

  // One short note in the header; only a failed save gets a line of its own.
  const saving = saveStatus && saveStatus.saveId === activeSaveId ? saveStatus : undefined, saveFailed = !!activeSaveId && saving?.state === 'failed';
  const savedAt = saving?.at ?? saveSummaries.find(save => save.id === activeSaveId)?.updatedAt;
  const saveText = !activeSaveId || saveFailed ? '' : saving?.state === 'pending' ? 'Saving…' : savedAt ? `Saved ${new Date(savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Local save';

  return (
    <LeagueAwardProvider league={league}><TeamLinksProvider teams={league.teams} saveId={activeSaveId}><TeamIdentityProvider teams={league.teams} freeAgents={extras.freeAgents} history={league.franchiseHistory} currentChampion={league.playoffBracket?.championTeamId} season={league.season}><div className="app-shell cv-franchise">
      {screen === 'app' && !handsOff && !injuryLater && injuryDecisions > 0 && <InjuryDecisionDialog league={league} teamId={controlledTeamId}
        onChoose={(id, t) => { setLeague(l => chooseTreatment(l, id, t)); pushToast(`Treatment set for ${id}.`, 'success'); }} onLater={() => setInjuryLater(true)} />}
      {overlay === 'jump' && <QuickJump items={jumpItems} onPick={jumpTo} onClose={() => setOverlay(null)} />}
      {overlay === 'keys' && <ShortcutHelp onClose={() => setOverlay(null)} />}
      {phone && <PhoneShell tab={tab} sub={leagueSettingsSub} context={menuContext} blockedTabs={lockedTabSet} sandboxMode={sandboxMode} league={league} team={controlledTeam ?? undefined} saveName={saveName} locked={navMode === 'simple' ? locked : []}
        badges={{ inbox: inboxUnread, courtChat: courtChatNew, trade: extras.pendingTradeOffers.length }} onSearch={() => setOverlay('jump')} onExit={() => setConfirmation('exit')} onUnlockAll={() => changeTutorial({ unlockAll: true })} saveNote={saveText}
        onNavigate={(next, sub) => { if (sub) { setLeagueSettingsSub(sub); setTab('leagueSettings'); } else navigateFromMenu(next); }} />}
      {!phone && <header className="topbar">
        <button className="sidebar-toggle" onClick={() => setSidebarCollapsed((v) => !v)} aria-label="Toggle navigation" aria-expanded={!sidebarCollapsed} aria-controls="game-navigation" title="Toggle navigation">
          <PixelIcon name="menu" />
        </button>
        <div className="arena-brand">
          <img src={menuArt('hoop', readMenuDesign())} alt="" />
          <span>CourtVision</span>
        </div>
        <FranchiseContext league={league} team={controlledTeam ?? undefined} saveName={saveName} />
        <div className="franchise-header-actions">
          {saveText && <span className="save-note" role="status">{saveText}</span>}
          {league.teams.length > 0 && <button className="topbar-jump" onClick={() => setOverlay('jump')} title="Find a page (Ctrl+K)" aria-label="Find a page" aria-keyshortcuts="Control+K">
            <PixelIcon name="search" size={16} /><span>Find a page</span><kbd>Ctrl K</kbd>
          </button>}
          <PagePins name={tab} compact />
          <DownloadButton />
        </div>
      </header>}
      {!phone && controlledTeamId && <GamesStrip league={league} teamId={controlledTeamId} bracket={playoffBracket} busy={jobs.seasonSim.running || jobs.autoPlay.running}
        onOpenGame={id => { setViewedGameId(id); setBoxscoreSource('league'); setWatchNextResult(false); setTab('boxscore'); }} onSchedule={() => setTab('schedule')} onPlayoffs={() => setTab('playoffs')} />}
      {online && <OnlineBar session={online} league={league} extras={extras} teamId={controlledTeamId} onSession={setOnline}
        onReload={(snap, s) => { setLeague(snap.league); setExtras(snap.extras); setOnline(s); }}
        onApply={(l, e) => { setLeague(l); setExtras(e); }} />}
      {league.teams.length > 0 && (!online || canAdvance(online.meta, online.members).ok) && <PlayButton
        seasonPhase={seasonPhase}
        rosterIssues={rosterIssues}
        leagueUnplayedCount={leagueUnplayedCount}
        teamUnplayedCount={teamUnplayedCount}
        tradeDeadlinePassed={tradeDeadlinePassed || !tradeDeadlineEnabled(league) || isDeadlineDayOpen(league)}
        onWatchNext={() => playNextGame(true)}
        onCoachNext={controlledTeamId && franchiseRole !== 'gm' ? () => playNextGame(true, true) : undefined}
        onPlayAllStar={playAllStarWeekend}
        onOpenAllStar={() => setTab('allStarWeekend')}
        autoAllStar={autoAllStar}
        onToggleAutoAllStar={toggleAutoAllStar}
        autoDeadline={autoDeadline}
        onToggleAutoDeadline={toggleAutoDeadline}
        handsOff={handsOff}
        onToggleHandsOff={toggleHandsOff}
        onSkipDeadline={skipDeadline}
        onSimulateGames={simulateGamesCount}
        onSimulateDays={simulateDaysCount}
        onSimulateToDecision={() => {
          if (extras.pendingTradeOffers.length) { setTab('tradeOffers'); return; }
          const ready = prepareRegularSeason();
          if (!ready) return;
          simTargetRef.current = null;
          decisionSim.current = true;
          jobs.seasonSim.start(ready.league, seed + 500);
        }}
        onSimulateToDeadline={simulateToTradeDeadline}
        deadlineClockLabel={isDeadlineDayOpen(league) ? deadlineClock(league.deadlineDay!.hour) : null}
        onOpenDeadline={() => setTab('deadline')}
        onOpenYearInReview={controlledTeamId ? () => setTab('yearInReview') : undefined}
        seasonSimJob={{
          running: jobs.seasonSim.running,
          progress: jobs.seasonSim.progress,
          start: () => { const ready = prepareRegularSeason(); if (ready) { simTargetRef.current = { round: Infinity, seedBase: seed + 500 }; jobs.seasonSim.start(ready.league, seed + 500); } },
          cancel: () => { decisionSim.current = false; jobs.seasonSim.cancel(); },
          pause: jobs.seasonSim.pause,
        }}
        autoPlayJob={{
          running: jobs.autoPlay.running,
          progress: jobs.autoPlay.progress,
          start: (years) => {
            // From the playoffs or the offseason: finish this season right here (every step it still needs), then
            // Auto Play the rest from opening night.
            if (seasonPhase !== 'regular_season' && seasonPhase !== 'all_star') {
              try {
                const done = autoFinishSeason(league, extras, controlledTeamId, awardSettings, seed + 554_000, playoffBracket);
                setLeague(withCurrentTutorial(done.league)); setExtras(done.extras); setGameResult(null);
                pushToast(`Season finished automatically${done.summary.championTeamName ? `: ${done.summary.championTeamName} won the title` : ''}. Next season is ready.`, 'success');
                if (years > 1) jobs.autoPlay.start({ league: done.league, extras: done.extras, controlledTeamId, awardSettings, years: years - 1, seedBase: seed + 555_000 });
                else setTab('standings');
              } catch (err) { pushToast(`Auto Play stopped: ${err instanceof Error ? err.message : String(err)}`, 'error'); }
              return;
            }
            const ready = prepareRegularSeason(false); if (ready) jobs.autoPlay.start({ league: ready.league, extras: ready.extras, controlledTeamId, awardSettings, years, seedBase: seed + 555_000 });
          },
          cancel: jobs.autoPlay.cancel,
        }}
        seasonComplete={seasonComplete}
        onBeginPlayoffs={beginPlayoffsPhase}
        playoffBracket={playoffBracket}
        onSimulateEntirePlayoffs={simulateEntirePlayoffsAndUpdate}
        onPlayMyPlayoffGame={myPostseason ? { label: myPostseason, go: playMyPlayoffGame } : undefined}
        onPlayPlayoffGameDay={playPlayoffGameDayAndUpdate}
        onViewSeasonRecap={beginAwardsRecap}
        onContinueToDraft={beginDraftPhase}
        draftPicksRemaining={draftPicksRemaining}
        hasUpcomingDraftPick={hasUpcomingDraftPick && !league.settings.coachOnly}
        onSimToMyNextPick={simToMyNextDraftPick}
        onSimEntireDraftAndContinue={simEntireDraftAndContinue}
        onContinueToResignWaive={() => beginResignWaivePhase()}
        onContinueToFreeAgency={beginFreeAgencyPhase}
        freeAgencyDaysRemaining={extras.freeAgencyDaysRemaining}
        onSkipFreeAgencyAndContinue={skipFreeAgencyAndContinue}
        onStartRegularSeason={startRegularSeason}
      />}
      {jobs.seasonSim.running && <SeasonSimulationStatus store={jobs.seasonSim.progress} date={league.calendarDate} />}
      {saveFailed && <div className="franchise-save-status" role="alert"><span>Autosave failed.</span> <button onClick={() => void debouncedSave.flush()}>Retry save</button></div>}
      {importMessage && <div className="import-toast">{importMessage} <button onClick={() => setImportMessage(null)} aria-label="Dismiss">×</button></div>}
      {seasonSummary && (
        <div className="import-toast">
          {formatSeason(seasonSummary.previousSeason)} → {formatSeason(seasonSummary.newSeason)}: {seasonSummary.retiredPlayerIds.length} retired,{' '}
          {seasonSummary.expiredToFreeAgencyIds.length} hit free agency, {seasonSummary.newDraftClassSize} new draft prospects.
          {seasonSummary.seasonAwards.mvp && <> MVP: {seasonSummary.seasonAwards.mvp.playerId}.</>}
          {seasonSummary.pickProtectionsTriggered.length > 0 && (
            <> {seasonSummary.pickProtectionsTriggered.length} traded pick{seasonSummary.pickProtectionsTriggered.length === 1 ? '' : 's'} stayed home this year (protection triggered) and rolled over to next year's pick with looser protection.</>
          )}
          <button onClick={() => setSeasonSummary(null)} aria-label="Dismiss">×</button>
        </div>
      )}

      {ownerVerdict && <Suspense fallback={null}><OwnerReviewDialog review={ownerVerdict.review} newAchievements={ownerVerdict.newAchievements} onClose={() => setOwnerVerdict(null)} /></Suspense>}
      {!ownerVerdict && frontOffice?.status === 'unemployed' && frontOffice.offers.length > 0 &&
        <Suspense fallback={null}><JobOffersDialog league={league} onAccept={acceptOffer} onSpectate={spectate} /></Suspense>}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      {controlledTeamId && league.teams.some(t => t.teamId === controlledTeamId) && <Suspense fallback={null}><GameNights league={league} bracket={playoffBracket} saveId={activeSaveId} teamId={controlledTeamId}
        busy={jobs.seasonSim.running || jobs.autoPlay.running} quiet={quietNight} open={nightOpen}
        ended={endedGame}
        next={online || jobs.seasonSim.running || jobs.autoPlay.running ? undefined : firstFive ?? openTrades ?? (myPostseason ? { label: myPostseason, go: playMyPlayoffGame }
          : seasonPhase === 'regular_season' && !isDeadlineDayOpen(league) && (teamUnplayedCount ?? 0) > 0 ? { label: 'Next game', go: () => simulateGamesCount(1) } : undefined)}
        onBox={night => { if (night.gameId) { setViewedGameId(night.gameId); setBoxscoreSource('league'); setWatchNextResult(false); setTab('boxscore'); } else { setPlayoffReplay(p => ({ n: (p?.n ?? 0) + 1, game: night.result })); setTab('playoffs'); } }}
        onWatch={(night, start) => { if (night.gameId) { setCoachSession(null); setViewedGameId(night.gameId); setBoxscoreSource('league'); setWatchStart(start); setWatchNextResult(true); setTab('boxscore'); } else { setPlayoffReplay(p => ({ n: (p?.n ?? 0) + 1, game: night.result, start })); setTab('playoffs'); } }}
        onSelectPlayer={selectPlayer} onFix={setTab} onClosed={() => setNightsClosed(n => n + 1)} /></Suspense>}
      {!ownerVerdict && !celebration && <Suspense fallback={null}><Farewells league={league} saveId={activeSaveId} teamId={controlledTeamId} busy={jobs.seasonSim.running || jobs.autoPlay.running} onLeague={setLeague} onSelectPlayer={selectPlayer} /></Suspense>}
      {celebration && <ChampionshipCelebration league={league} info={celebration} yours={celebration.teamId === controlledTeamId} onClose={() => setCelebration(null)} onSelectPlayer={id => { setCelebration(null); selectPlayer(id); }} />}
      {tourActive && tourStep != null && (
        <CoachGuide
          key={`tour-${tourStep}`}
          step={steps[tourStep]}
          index={tourStep}
          total={steps.length}
          onBack={() => goToTourStep(Math.max(0, tourStep - 1))}
          onNext={() => (tourStep + 1 < steps.length ? goToTourStep(tourStep + 1) : endTour('finished'))}
          nextLabel={tourStep + 1 < steps.length ? `Next: ${steps[tourStep + 1].title}` : "Let's play"}
          onSkip={() => endTour('skipped')}
          {...(tourStep === QUICK_STOPS - 1 && steps.length === QUICK_STOPS ? { onMore: () => { setLongTour(true); goToTourStep(QUICK_STOPS); }, moreLabel: 'Show me the rest' } : {})}
        />
      )}
      {!tourActive && hint && <CoachGuide key={`hint-${hint}`} step={hintStep(hint)} onNext={() => setHint(null)} nextLabel="Got it" />}
      {!phone && !tourActive && !hint && unlockNotice && (
        <UnlockNotice
          feature={unlockNotice}
          onShow={() => { acknowledgeUnlock(unlockNotice, true); setHint(null); setTab(unlockNotice.home as Tab); }}
          onLater={() => acknowledgeUnlock(unlockNotice, false)}
        />
      )}

      {!phone && <PhoneTabs tab={tab} offers={extras.pendingTradeOffers.length} context={menuContext} blockedTabs={lockedTabSet} menuOpen={!sidebarCollapsed} onNavigate={navigateFromMenu} onMore={() => setSidebarCollapsed(v => !v)} />}
      <div className="app-body">
        {!phone && <Sidebar
          {...menuContext}
          sandboxMode={sandboxMode} onMainMenu={() => setConfirmation('exit')}
          tab={tab}
          leagueSettingsSub={leagueSettingsSub}
          onNavigate={navigateFromMenu}
          navMode={navMode}
          onNavModeChange={league.teams.length > 0 ? changeNavMode : undefined}
          lockedFeatures={locked}
          newTabs={freshTabs}
          onUnlockAll={() => changeTutorial({ unlockAll: true })}
          collapsed={sidebarCollapsed}
          onNavigateLeagueSettings={(sub) => { setLeagueSettingsSub(sub); setTab('leagueSettings'); }}
          pendingTradeOfferCount={extras.pendingTradeOffers.length}
          inboxUnread={inboxUnread}
          courtChatNew={courtChatNew}
        />}
        <main className={[rosterTabs.has(tab) ? 'roster-workspace' : extrasTabs.has(tab) && 'extras-workspace', league.teams.length > 0 && hasTabBanner(tab) && 'has-tab-banner', phone && `ph-main ph-tab-${tab}`].filter(Boolean).join(' ') || undefined} tabIndex={0} aria-label="Game content">
        {!phone && league.teams.length > 0 && <TabBanner tab={tab} team={controlledTeamId && league.teams.some(t => t.teamId === controlledTeamId) ? <TeamLink teamId={controlledTeamId} /> : undefined} />}
        {!phone && league.teams.length > 0 && (() => {
          const section = managementMenuFor(tab, menuContext, lockedTabSet);
          return section && <SectionLinks label={section.label} options={section.options} current={section.current} onSelect={navigateFromMenu} />;
        })()}
        <Suspense fallback={<p className="empty-state page-loading" role="status">Loading…</p>}>
        {gmLocked && <section className="locker-bay"><h2>AI coaching</h2><p>Your staff handles this screen while you’re the GM.</p><button onClick={() => setTab('gmOffice')}>Open Front Office</button></section>}
        {coachLocked && <CoachOnlyNotice onOpenSettings={() => { setLeagueSettingsSub('rules'); setTab('leagueSettings'); }} />}
        {tab === 'teamProfile' && <GodTeamActions league={league} teamId={viewedTeamId} controlledTeamId={controlledTeamId} onLeague={setLeague} onTakeTeam={takeControl} onToast={pushToast} onMakePlayer={id => { setGodFocus({ tool: 'player', teamId: id }); setTab('sandbox'); }} />}
        {tab === 'injuries' && controlledTeamId && <GodTeamActions league={league} teamId={controlledTeamId} controlledTeamId={controlledTeamId} onLeague={setLeague} onTakeTeam={takeControl} onToast={pushToast} />}
        {tab === 'awards' && godModeOn(league) && <div className="god-bar"><span className="god-tag">God mode</span><button type="button" onClick={() => setTab('sandbox')}>Change an award winner</button></div>}
        {tab === 'teamProfile' && <TeamProfilePage league={league} extras={extras} teamId={viewedTeamId} onSelectPlayer={selectPlayer} />}
        {tab === 'sandbox' && <SandboxPage enabled={sandboxMode} focus={godFocus} onOpenPlayer={selectPlayer} league={league} extras={extras} onChange={(l, e) => { setLeague(l); setExtras(e); }} onToast={pushToast} controlledTeamId={controlledTeamId} onTakeTeam={takeControl} onOpenGame={id => { setViewedGameId(id); setBoxscoreSource('league'); setWatchNextResult(false); setTab('boxscore'); }} onToggle={() => { if (sandboxMode) { setSandboxMode(false); setTab('sandbox'); } else setConfirmation('sandbox'); }} />}
        {confirmation && <ConfirmationDialog title={confirmation === 'sandbox' ? 'Enable Sandbox Mode?' : 'Return to Main Menu?'} confirmLabel={confirmation === 'sandbox' ? 'Enable Sandbox' : 'Save & Exit'} onCancel={() => setConfirmation(null)} onConfirm={async () => {
          if (confirmation === 'sandbox') { setSandboxMode(true); setConfirmation(null); }
          else { await returnToMenu(); setConfirmation(null); }
        }}>
          {confirmation === 'sandbox' ? <><p>This makes the entire league controllable. You can edit players and badges, manage any team, import league data, and unlock the sandbox editing tools.</p><p>Changes are saved to this league. Turning Sandbox off later will not undo them. Create a backup first if you want to keep an untouched version.</p><p><b>Achievements turn off for this league permanently</b>, and its GM career will not count toward your all-leagues record, even if you turn Sandbox off again.</p></> : <p>Your current league will be saved before leaving. Any running Auto Play or season simulation will stop. You can continue this league from the main menu.</p>}
        </ConfirmationDialog>}
        {tab === 'database' && (
          league.teams.length === 0
            ? <p className="empty-state">No teams yet. Go to Settings to import data and build a league from a CSV.</p>
            : <PlayerDatabase teams={league.teams} selectedPlayerId={selectedPlayerId} onSelect={selectPlayer} />
        )}

        {(tab === 'editor' || tab === 'playerDevelopment') && profileReturn && profileReturn.saveId === activeSaveId &&
          <button type="button" onClick={() => { setTab(profileReturn.tab); setProfileReturn(null); }}>Back to {profileReturn.tab === 'draft' ? 'scouting' : profileReturn.tab === 'freeAgency' ? 'free agency' : profileReturn.tab === 'trade' ? 'trade builder' : profileReturn.tab === 'roster' ? 'roster' : 'previous page'}</button>}
        {tab === 'editor' && selectedSeason && <GodPlayerActions key={`god-${selectedPlayerId}`} league={league} playerId={selectedPlayerId} onLeague={setLeague} onToast={pushToast} />}
        {(tab === 'editor' || tab === 'playerDevelopment') && (
          selectedSeason
            ? <PlayerProfile key={selectedPlayerId} onLookChange={updatePlayerLook} controlledTeamId={controlledTeamId} activeTab={tab === 'playerDevelopment' ? 'development' : 'overview'} onTabChange={view => setTab(view === 'development' ? 'playerDevelopment' : 'editor')}
                season={selectedSeason} teamName={selectedTeamName} sandboxMode={sandboxMode} onChange={updatePlayer} league={league}
                extras={extras}
                onLeagueExtrasChange={(nextLeague, nextExtras, newPlayerId) => {
                  setLeague(nextLeague);
                  setExtras(nextExtras);
                  if (newPlayerId) setSelectedPlayerId(newPlayerId);
                }}
              />
            : league.historical && selectedPlayerId
              ? <div className="empty-state"><p>{selectedPlayerId} is not in this league — a real player whose career ended before it started.</p><button onClick={() => { setArchiveQuery(selectedPlayerId); setTab('nbaArchive'); }}>Find him in NBA History</button></div>
              : <p className="empty-state">No player selected. Pick one from the Database tab.</p>
        )}

        {tab === 'yourTeam' && !gmLocked && controlledTeamId && (
          <><YourTeamPage value={p => marketPrice(p, league, extras)} currentChampion={playoffBracket?.championTeamId} league={league} controlledTeamId={controlledTeamId} onSelectPlayer={selectPlayer} onChange={setLeague}
            extra={phone ? <TwoWayCard league={league} teamId={controlledTeamId} onChange={setLeague} onSelectPlayer={selectPlayer} onOpen={() => setTab('gLeague')} /> : undefined} />
          {!phone && <TwoWayCard league={league} teamId={controlledTeamId} onChange={setLeague} onSelectPlayer={selectPlayer} onOpen={() => setTab('gLeague')} />}</>
        )}

        {tab === 'roster' && (
          league.teams.length === 0
            ? <p className="empty-state">No teams yet.</p>
            : <TeamRosterPage key={activeSaveId} recallKey={activeSaveId ? `${activeSaveId}:roster` : undefined} initialTeamId={controlledTeamId} schedule={league.schedule}
              tradeValue={extras.tradeSettings.showValues === true ? p => marketPrice(p, league, extras) : undefined}
                franchiseHistory={league.franchiseHistory} currentChampion={playoffBracket?.championTeamId} currentSeason={league.season}
                canEditIdentity={teamId => sandboxMode || teamId === controlledTeamId}
                gameMinutes={league.settings.era.numberOfQuarters * league.settings.era.quarterLengthMinutes}
                onScoringOption={franchiseRole === 'gm' ? undefined : (teamId, playerId, option) => canEditTeam(sandboxMode, controlledTeamId, teamId) && setLeague(l => ({ ...l, teams: l.teams.map(t => t.teamId === teamId ? { ...t, scoringOptions: setScoringOption(t.scoringOptions, playerId, option) } : t) }))}
                onPlaytime={franchiseRole === 'gm' ? undefined : (teamId, playerId, minutes) => canEditTeam(sandboxMode, controlledTeamId, teamId) && setLeague(l => ({ ...l, teams: l.teams.map(t => t.teamId !== teamId ? t : { ...t, seasons: t.seasons.map(p => p.playerId !== playerId ? p
                  // A set playtime is EXACT minutes every game; Auto hands the player back to the coach's rotation.
                  : { ...p, minutes: minutes == null ? { ...p.minutes, mode: 'AI' as const } : { ...p.minutes, mode: 'EXACT' as const, target: minutes, baselineTarget: undefined } }) }) }))}
                onIdentityChange={(teamId, identity) => canEditTeam(sandboxMode, controlledTeamId, teamId) && setLeague(l => ({ ...l, teams: l.teams.map(t => t.teamId === teamId ? { ...t, identity } : t) }))}
                teams={league.teams} onRunDevelopmentPass={sandboxMode ? runDevelopmentPass : undefined} onSelectPlayer={selectPlayer} injuries={league.injuries}
                contracts={extras.contracts} capSettings={extras.capSettings} standings={computeStandings(league)}
                onRelease={(teamId, playerId, way) => {
                  if (franchiseRole === 'coach' || !canEditTeam(sandboxMode, controlledTeamId, teamId)) return;
                  const result = waiveToFreeAgency(league, extras, playerId, teamId, managerId, way);
                  if (result.league === league && result.extras === extras) {
                    pushToast(`Can't release ${playerId} right now (a player stuck to the team can't be waived).`, 'error');
                    return;
                  }
                  setLeague(result.league);
                  setExtras(result.extras);
                  pushToast(`${way === 'buyout' ? 'Bought out' : 'Released'} ${playerId}. He's a free agent now.`, 'success');
                }}
                onTradeAway={(playerId) => {
                  if (!sandboxMode && !league.teams.find(t => t.teamId === controlledTeamId)?.seasons.some(p => p.playerId === playerId)) return;
                  setExtras((e) => toggleTradeBlock(e, playerId));
                  setTab('tradeBlock');
                }}
                onOpenCoachMarket={() => setTab('staff')}
                jerseyPeople={teamId => woreTheJersey(league, extras.freeAgents, teamId)}
                onRetireJersey={(teamId, number, playerId) => {
                  if (!canEditTeam(sandboxMode, controlledTeamId, teamId)) return;
                  setLeague((l) => ({ ...l, teams: l.teams.map((t) => (t.teamId === teamId ? retireJerseyNumber(t, number, playerId, l.season ?? '2026') : t)) }));
                }}
                onUnretireJersey={(teamId, number, playerId) => {
                  if (!canEditTeam(sandboxMode, controlledTeamId, teamId)) return;
                  setLeague((l) => ({ ...l, teams: l.teams.map((t) => (t.teamId === teamId ? unretireJerseyNumber(t, number, playerId) : t)) }));
                }}
              />
        )}

        {tab === 'code' && (
          selectedSeason
            ? <CodeMode season={selectedSeason} onChange={updatePlayer} />
            : <p className="empty-state">No player selected. Pick one from the Database tab.</p>
        )}

        {tab === 'bulk' && (
          <BulkEditor teams={league.teams} onApply={(teams) => setLeague((l) => ({ ...l, teams }))} />
        )}

        {tab === 'fastEdit' && (
          league.teams.length === 0
            ? <p className="empty-state">No teams yet.</p>
            : <FastEditPage initialTeamId={controlledTeamId} teams={league.teams} sandboxMode={sandboxMode} onUpdatePlayer={updatePlayerOnTeam} onSelectPlayer={selectPlayer} />
        )}

        {tab === 'lineupLab' && !gmLocked && <LineupLabPage league={league} controlledTeamId={controlledTeamId} onSelectPlayer={selectPlayer} />}
        {tab === 'compare' && (
          league.teams.length === 0
            ? <p className="empty-state">No teams yet.</p>
            : <ComparePage teams={league.teams} league={league} extras={extras} onSelectPlayer={selectPlayer} />
        )}

        {tab === 'standings' && (
          league.teams.length < 2
            ? <p className="empty-state">Need at least two teams for standings.</p>
            : <StandingsPage league={league} />
        )}

        {tab === 'schedule' && (
          league.teams.length < 2
            ? <p className="empty-state">Need at least two teams for a league schedule.</p>
            : <SchedulePage league={league} controlledTeamId={controlledTeamId} onViewGame={viewScheduledGame} />
        )}

        {tab === 'playoffs' && (
          league.teams.length < 4
            ? <p className="empty-state">Need at least four teams for a playoff bracket.</p>
            : <><PickemCard league={league} bracket={playoffBracket} saveId={activeSaveId} onChange={setLeague} onToast={m => pushToast(m, 'success')} /><PlayoffsPage key={playoffReplay?.n ?? 0} open={playoffReplay} onWatching={() => { quietNight.current = true; }} league={league} onChange={setLeague} bracket={playoffBracket} onBracketChange={setPlayoffBracket} onCelebrate={replayCelebration} controlledTeamId={controlledTeamId} /></>
        )}

        {tab === 'finances' && (
          league.teams.length === 0
            ? <p className="empty-state">No teams yet.</p>
            : <FinancesPage sandboxMode={sandboxMode}
                league={league} extras={extras} controlledTeamId={controlledTeamId}
                onChange={(l, e) => { setLeague(l); setExtras(e); }}
              />
        )}

        {isTradePart(tab) && !coachLocked && (
          league.teams.length === 0
            ? <p className="empty-state">No teams yet.</p>
            : <TradeCenter key={activeSaveId} part={tab} onPart={setTab} recallKey={activeSaveId ? `${activeSaveId}:trade` : undefined}
                league={league} extras={extras} controlledTeamId={controlledTeamId} sandboxMode={sandboxMode}
                onChange={(l, e) => { setLeague(l); setExtras(e); }} onSelectPlayer={selectPlayer} onToast={pushToast}
                onOnlineOffer={online ? sendOnlineOffer : undefined}
              />
        )}

        {(tab === 'freeAgency' || tab === 'resignWaive' || tab === 'draft') && (
          <RosterResetPreview league={league} extras={extras} teamId={controlledTeamId} onSelectPlayer={selectPlayer}
            onKeepRoster={() => { setLeague(l => (l.historical ? { ...l, historical: { ...l.historical, userTeamToo: false } } : l)); pushToast('Historical rosters will leave your team alone from now on.', 'info'); }} />
        )}
        {tab === 'freeAgency' && !coachLocked && (
          league.teams.length === 0
            ? <p className="empty-state">No teams yet.</p>
            : <><FreeAgencyPage initialTeamId={controlledTeamId} sandboxMode={sandboxMode}
                saveId={activeSaveId}
                league={league} extras={extras} controlledTeamId={managerId}
                onChange={(l, e) => { setLeague(l); setExtras(e); }} onSelectPlayer={selectPlayer}
              />
              {godModeOn(league) && <div className="god-bar"><span className="god-tag">God mode</span><button type="button" onClick={() => { setGodFocus({ tool: 'player' }); setTab('sandbox'); }}>Make a player</button></div>}
              {!league.rebuildChallenge && <Suspense fallback={null}><CareerImportPanel league={league} extras={extras} allowTeams={sandboxMode} onChange={(l, e) => { setLeague(l); setExtras(e); }} onToast={pushToast} /></Suspense>}</>
        )}

        {tab === 'draft' && (
          league.teams.length === 0
            ? <p className="empty-state">No teams yet.</p>
            : <>{canStartUniverseDraft(league, extras) && <details className="career-options">
                <summary>{league.universe ? 'Start the next Universe generation' : 'Enter this draft as a player'}</summary>
                <p>{league.universe
                  ? 'Enter this draft with a new prospect. The same league, transactions, and past careers carry forward. You can still open this front-office chapter from Saved leagues.'
                  : 'Start a solo, unranked Universe timeline from this draft. The original Franchise remains available in Saved leagues.'}</p>
                <ClassStrengthStart label={league.universe ? 'Create the next prospect' : 'Create Universe prospect'} onStart={strength => void startUniverseFromDraft(strength)} />
              </details>}<DraftPage key={activeSaveId} recallKey={activeSaveId ? `${activeSaveId}:scouting` : undefined}
                league={league} extras={extras} controlledTeamId={league.settings.coachOnly && managerId ? '__spectator__' : managerId}
                onChange={(l, e) => { setLeague(l); setExtras(e); }} onSelectPlayer={selectPlayer} onToast={pushToast}
                summerLeagueReady={canPlaySummerLeague(league, extras)} onOpenSummerLeague={() => setTab('summerLeague')}
              /></>
        )}
        {tab === 'summerLeague' && <SummerLeaguePage league={league} controlledTeamId={controlledTeamId} canPlay={canPlaySummerLeague(league, extras)} busy={summerBusy}
          onPlay={playSummerLeague} onSelectPlayer={selectPlayer}
          onContinue={seasonPhase === 'draft' && !extras.draftDayOpen && extras.draftPickIndex > 0 ? () => beginResignWaivePhase() : undefined} />}

        {tab === 'staff' && <StaffPage league={league} controlledTeamId={controlledTeamId} sandboxMode={sandboxMode} onChange={setLeague} />}
        {tab === 'development' && <DevelopmentCenterPage league={league} controlledTeamId={controlledTeamId} sandboxMode={sandboxMode} onChange={setLeague} onSelectPlayer={id => { selectPlayer(id); setTab('playerDevelopment'); }} />}
        {tab === 'coaching' && !gmLocked && <CoachingPage onOpenStaff={() => setTab('staff')} onOpenDevelopment={() => setTab('development')} sandboxMode={sandboxMode} league={league} controlledTeamId={controlledTeamId} onChange={setLeague} onOpenRoster={() => setTab('roster')} />}

        {tab === 'worldGames' && (
          <WorldGamesPage league={league} freeAgents={extras.freeAgents} controlledTeamId={controlledTeamId} seed={seed + 31_337}
            onChange={(l, fa) => { setLeague(l); setExtras(e => ({ ...e, freeAgents: fa })); }}
            onContinue={worldGamesNext && league.seasonPhase === 'resign_waive' && !league.worldGames?.pending ? () => { setWorldGamesNext(false); setTab('resignWaive'); } : undefined}
            onSelectPlayer={selectPlayer} />
        )}

        {tab === 'allStarWeekend' && (
          <AllStarWeekendPage
            league={league} awardSettings={awardSettings} seed={seed} onSelectPlayer={selectPlayer} onChange={setLeague} controlledTeamId={controlledTeamId}
            onComplete={(nextLeague) => { setLeague(nextLeague); setTab('standings'); pushToast('All-Star Weekend complete — the regular season continues.', 'success'); }}
          />
        )}

        {tab === 'injuries' && (
          league.teams.length === 0
            ? <p className="empty-state">No teams yet.</p>
            : <InjuryReportPage sandboxMode={sandboxMode} league={league} controlledTeamId={controlledTeamId} onChange={setLeague} onSelectPlayer={selectPlayer} />
        )}

        {tab === 'extensions' && !coachLocked && <ExtensionsPage league={league} extras={extras} controlledTeamId={controlledTeamId} onChange={(l, e) => { setLeague(l); setExtras(e); }} onSelectPlayer={selectPlayer} />}
        {tab === 'storylines' && <StorylinesPage league={league} extras={extras} controlledTeamId={controlledTeamId} onSelectPlayer={selectPlayer} />}
        {tab === 'courtChat' && <CourtChatPage league={league} extras={extras} controlledTeamId={controlledTeamId} onSelectPlayer={selectPlayer} onChange={setLeague} />}
        {tab === 'summerCamp' && <SummerCampPage league={league} controlledTeamId={controlledTeamId} onChange={setLeague} onSelectPlayer={selectPlayer} />}
        {tab === 'medical' && <MedicalRoomPage league={league} controlledTeamId={controlledTeamId} onChange={setLeague} onSelectPlayer={selectPlayer} />}
        {tab === 'press' && <PressRoomPage league={league} extras={extras} controlledTeamId={controlledTeamId} onChange={setLeague} />}
        {tab === 'cards' && <CardAlbumPage />}
        {tab === 'gmRivals' && <GmRivalsPage league={league} extras={extras} />}
        {tab === 'ownerBox' && <OwnerBoxPage league={league} extras={extras} controlledTeamId={controlledTeamId} onToast={pushToast}
          onChange={(l, e) => { setLeague(l); if (e) setExtras(e); }}
          onExpand={(bid, voted) => { void import('./simulation/ownerBox').then(m => m.expandLeague(voted, extras, bid, seed + 4242)).then(r => { setLeague(r.league); setExtras(r.extras); pushToast(`Expansion draft done: the ${bid.city} ${bid.nickname} join the league.`, 'success'); }).catch(() => pushToast('The expansion draft could not run.', 'error')); }} />}
        {tab === 'timeline' && <FranchiseTimelinePage key={hallSeason ? `${hallSeason.teamId}-${hallSeason.season}` : 'all'} open={hallSeason} league={league} extras={extras} controlledTeamId={controlledTeamId} onSelectPlayer={selectPlayer} />}
        {tab === 'travel' && <RoadTripsPage league={league} controlledTeamId={controlledTeamId} onChange={setLeague} />}
        {tab === 'yearInReview' && <YearInReviewPage league={league} extras={extras} controlledTeamId={controlledTeamId} awardOptions={awardOptions(awardSettings)}
          onOpenAwards={() => setTab('awards')} onSelectPlayer={selectPlayer}
          onOpenGame={(id) => { setViewedGameId(id); setBoxscoreSource('league'); setTab('boxscore'); }} />}

        {tab === 'awards' && (
          league.teams.length === 0
            ? <p className="empty-state">No teams yet.</p>
            : <AwardsPage league={league} onSelectPlayer={selectPlayer} awardSettings={awardSettings} finalsBracket={playoffBracket} onCelebrate={replayCelebration} />
        )}

        {tab === 'analytics' && (
          league.teams.length === 0
            ? <p className="empty-state">No teams yet.</p>
            : <AnalyticsPage league={league} onSelectPlayer={selectPlayer} />
        )}

        {tab === 'history' && (
          <FranchiseHistoryPage league={league} extras={extras} controlledTeamId={controlledTeamId} onChange={setLeague} onSelectPlayer={selectPlayer} onWatchFilm={online ? undefined : (id, possession) => {
            setViewedGameId(id);
            setBoxscoreSource('league');
            setWatchStart(possession);
            setWatchNextResult(true);
            setTab('boxscore');
          }} />
        )}
        {tab === 'teamHistory' && <TeamHistoryPage key={viewedTeamId || controlledTeamId || 'team'} league={league} extras={extras} initialTeamId={viewedTeamId || controlledTeamId} onSelectPlayer={selectPlayer}
          onOpenSeason={(teamId, season) => { setHallSeason({ teamId, season }); setTab('timeline'); }} canRetire={teamId => canEditTeam(sandboxMode, controlledTeamId, teamId)} jerseyPeople={teamId => woreTheJersey(league, extras.freeAgents, teamId)}
          onToggleJersey={(teamId, number, playerId, raise) => { if (canEditTeam(sandboxMode, controlledTeamId, teamId)) setLeague(l => ({ ...l, teams: l.teams.map(t => t.teamId !== teamId ? t : raise ? retireJerseyNumber(t, number, playerId, l.season ?? '2026') : unretireJerseyNumber(t, number, playerId)) })); }} onOpenArchive={league.historical ? () => setTab('nbaArchive') : undefined} />}
        {tab === 'records' && <RecordsPage league={league} extras={extras} onSelectPlayer={selectPlayer} />}
        {tab === 'historyBook' && <HistoryBookPage league={league} onSelectPlayer={selectPlayer} />}
        {tab === 'almanac' && <AlmanacPage league={league} yourTeamId={controlledTeamId} extras={extras} awardSettings={awardSettings} onSelectPlayer={selectPlayer} />}
        {tab === 'realVsYours' && <RealVsYoursPage league={league} extras={extras} onSelectPlayer={selectPlayer} />}
        {tab === 'dynastyRankings' && <DynastyRankingsPage league={league} userTeamId={controlledTeamId} onSelectTeam={id => { setViewedTeamId(id); setTab('teamHistory'); }} />}
        {tab === 'nbaArchive' && <NbaArchivePage key={archiveQuery} league={league} extras={extras} onSelectPlayer={selectPlayer} initialQuery={archiveQuery} onLoadRetirees={loadRetirees} />}

        {tab === 'resignWaive' && !coachLocked && (
          <ResignWaivePage
            league={league} extras={extras} controlledTeamId={controlledTeamId} summary={seasonSummary}
            onChange={(l, e) => { setLeague(l); setExtras(e); }}
            onContinue={beginFreeAgencyPhase}
            onSelectPlayer={selectPlayer}
          />
        )}

        {tab === 'preseason' && (
          <PreseasonPage league={league} controlledTeamId={controlledTeamId} onStartSeason={startRegularSeason} />
        )}

        {tab === 'legends' && (
          <LegendsPage sandboxMode={sandboxMode} seed={seed} />
        )}

        {tab === 'lab' && (
          exhibitionHomeTeam && exhibitionAwayTeam
            ? (
              <SimulationLab
                home={{ teamId: exhibitionHomeTeam.teamId, seasons: exhibitionHomeTeam.seasons, coach: exhibitionHomeTeam.coach }}
                away={{ teamId: exhibitionAwayTeam.teamId, seasons: exhibitionAwayTeam.seasons, coach: exhibitionAwayTeam.coach }}
                settings={settings}
                focusPlayerId={selectedPlayerId}
              />
            )
            : <p className="empty-state">Need at least two teams to run the Simulation Lab.</p>
        )}

        {tab === 'leagueSettings' && (
          <div className="settings-workspace">
            <header className="settings-heading"><h1>League settings</h1></header>
            <SettingsNavigation label="League settings categories" sections={LEAGUE_SETTINGS_SECTIONS} active={leagueSettingsSub} onSelect={setLeagueSettingsSub} />
            {leagueSettingsSub === 'awards' && <Suspense fallback={<p className="empty-state page-loading" role="status">Loading…</p>}><LeagueSettingsPage settings={awardSettings} onChange={setAwardSettings} seasonGames={seasonGamesPerTeam(league)} onSave={() => { handleSaveNow(); pushToast('Award settings saved.', 'success'); }} /></Suspense>}
            {leagueSettingsSub === 'season' && <SeasonOptions league={league} extras={extras} onLeague={setLeague} onExtras={setExtras} />}
            {leagueSettingsSub === 'cap' && <CapOptions key={sandboxMode ? 'god' : 'counts'} league={league} extras={extras} teamId={controlledTeamId} onExtras={setExtras} onToast={pushToast} />}
            {leagueSettingsSub === 'rules' && <div className="settings-panel">
              <div className="settings-panel settings-panel-grid">
                <GameLengthCard league={league} onChange={setLeague} />
                <CoachOnlyCard league={league} onChange={setLeague} />
              </div>
              <details className="settings-disclosure">
                <summary>Coaching, rosters & trades</summary>
                <div className="settings-panel settings-panel-grid">
                  <CoachingSettingsPanel league={league} onChange={setLeague} />
                  <section>
                    <h2>Roster and trade rules</h2>
                    <p className="hint-text">Regular-season rosters have 10–18 players. Draft and offseason moves can temporarily exceed these limits.</p>
                    <label className="trade-value-toggle"><input type="checkbox" checked={extras.tradeSettings.showValues === true} onChange={e => setExtras(prev => ({ ...prev, tradeSettings: { ...prev.tradeSettings, showValues: e.target.checked } }))} /> Show trade values</label>
                  </section>
                </div>
              </details>
              {league.historical && <details className="settings-disclosure">
                <summary>Historical league settings</summary>
                <HistoricalSettingsCard league={league} extras={extras} onChange={setLeague} />
              </details>}
              <LeagueRulesPage
                rules={league.rulesSettings ?? DEFAULT_LEAGUE_RULES}
                onChange={(rules) => setLeague((l) => ({ ...l, rulesSettings: rules, seasonPhase: rules.allStarEnabled === false && l.seasonPhase === 'all_star' ? 'regular_season' : l.seasonPhase }))}
                onSave={() => { handleSaveNow(); pushToast('League rules saved.', 'success'); }}
              />
            </div>}
          </div>
        )}

        {(tab === 'settings' || tab === 'imports') && (() => {
          const hasTeams = league.teams.length > 0;
          const canImportCsv = sandboxMode || !hasTeams || !!league.worldLeague;
          const sections = FRANCHISE_SETTINGS_SECTIONS.filter(({ id }) => {
            if (id === 'imports') return canImportCsv;
            if (id === 'sandbox') return sandboxMode;
            return id === 'saves' || hasTeams;
          });
          const preferred = tab === 'imports' ? 'imports' : franchiseSettingsSection ?? (hasTeams ? 'saves' : 'imports');
          const active = sections.find(section => section.id === preferred)?.id ?? 'saves';
          return <div className="settings-workspace">
            <header className="arena-heading settings-heading">
              <h1>Franchise settings</h1>
              <button type="button" className="franchise-home-action" onClick={() => setConfirmation('exit')}>Main Menu</button>
            </header>
            <SettingsNavigation label="Franchise settings categories" sections={sections} active={active} onSelect={next => {
              setFranchiseSettingsSection(next);
              if (tab === 'imports' && next !== 'imports') setTab('settings');
            }} />

            <div className="settings-panel" hidden={active !== 'saves'}>
              <section>
                <h2>League backups</h2>
                <div className="code-mode-actions">
                  <button onClick={handleSaveNow}>Save league now</button>
                  <button onClick={handleExport} title="Ctrl/Cmd+S">Export league (JSON)</button>
                  {sandboxMode && <button onClick={() => fileInputRef.current?.click()}>Import league (JSON)</button>}
                  <input
                    ref={fileInputRef} type="file" accept="application/json" hidden
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImportFile(f); e.target.value = ''; }}
                  />
                </div>
                {!online && <ScenarioCodeCreator league={league} extras={extras} teamId={controlledTeamId} />}
                <SaveRecoveryPanel saveId={activeSaveId} beforeAction={async () => { await debouncedSave.flush(); }} onOpen={async id => { jobs.resetAll(); await debouncedSave.flush(); await continueSavedUniverse(id); }} />
              </section>
            </div>

            {hasTeams && active === 'display' && <DisplayOptions flow={[
              { id: 'hands', label: 'Hands-off', note: 'Every stop in the season is handled for you.', on: handsOff, set: toggleHandsOff },
              { id: 'allstar', label: 'All-Star Weekend', note: 'Plays by itself, then the season goes on.', on: autoAllStar, set: toggleAutoAllStar },
              { id: 'deadline', label: 'Deadline Day', note: 'Runs by itself instead of stopping for you.', on: autoDeadline, set: toggleAutoDeadline },
            ]} />}
            {hasTeams && <div className="settings-panel" hidden={active !== 'menu'}>
              <LessonsSettingsCard
                navMode={navMode}
                onNavModeChange={changeNavMode}
                onReplayTour={() => startTour(true)}
                checklistHidden={tutorial?.checklistHidden ?? true}
                onToggleChecklist={controlledTeamId ? () => changeTutorial((t) => ({ checklistHidden: !t.checklistHidden })) : undefined}
                lockedCount={locked.length}
                onUnlockAll={() => changeTutorial({ unlockAll: true })}
              />
            </div>}

            {hasTeams && <div className="settings-panel" hidden={active !== 'exhibition'}>
              <section>
                <h2>Exhibition game</h2>
                <div className="exhibition-controls">
                  <select aria-label="Home team" value={exhibitionHomeId} onChange={(e) => setExhibitionHomeId(e.target.value)}>
                    {league.teams.map((t) => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}
                  </select>
                  <span>vs</span>
                  <select aria-label="Away team" value={exhibitionAwayId} onChange={(e) => setExhibitionAwayId(e.target.value)}>
                    {league.teams.map((t) => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}
                  </select>
                  <button className="primary" disabled={league.teams.length < 2} onClick={runExhibitionGame}>Simulate game</button>
                </div>
                {gameResult && boxscoreSource === 'exhibition' && <button onClick={() => setTab('boxscore')}>View exhibition box score</button>}
              </section>
            </div>}

            {canImportCsv && <div className="settings-panel" hidden={active !== 'imports'}>
              <section>
                <h2>Import players from CSV</h2>
                {!hasTeams && <p className="hint-text">Preview the players in your CSV, then build your teams to start the league.</p>}
                {league.worldLeague && <p className="hint-text">Use one row per player with the team name as shown in this league, height in inches, position and per-game stats. You can release players from the roster page after importing their replacements.</p>}
                <ImportPage initialTeamId={controlledTeamId} teams={league.teams} onAddToTeam={addImportedPlayers} onBuildLeague={buildLeagueFromImport} />
              </section>
            </div>}

            {sandboxMode && <div className="settings-panel settings-panel-grid" hidden={active !== 'sandbox'}>
              <section>
                <h2>Editing tools</h2>
                <div className="code-mode-actions">
                  <button onClick={() => setTab('database')}>Database</button>
                  <button onClick={() => setTab('bulk')}>Bulk Editor</button>
                  <button onClick={() => setTab('fastEdit')}>Fast Edit</button>
                  <button onClick={() => setTab('code')}>Code Mode</button>
                  <button onClick={() => setTab('legends')}>Legends</button>
                  <button onClick={() => setTab('lab')}>Simulation Lab</button>
                </div>
              </section>
              <section>
                <h2>Simulation setup</h2>
                <label className="rating-row">
                  <span className="rating-label">Seed</span>
                  <input type="number" className="rating-number" value={seed} onChange={(e) => setSeed(Number(e.target.value))} />
                </label>
                <label className="rating-row">
                  <span className="rating-label">Preset</span>
                  <select defaultValue="" onChange={(e) => e.target.value && applyPreset(e.target.value as PresetName)}>
                    <option value="" disabled>Choose…</option>
                    {Object.keys(SETTINGS_PRESETS).map((name) => <option key={name} value={name}>{name}</option>)}
                  </select>
                </label>
              </section>
            </div>}
          </div>;
        })()}

        {tab === 'boxscore' && tourWaiting && <div className="tm-banner" role="note">
          {endedGame ? <><span><b>Your first game</b> It's in the books.</span>
            {firstFive && <button type="button" className="page-main" onClick={firstFive.go}>{firstFive.label}</button>}
            <button type="button" className="page-side" onClick={() => setTab('dashboard')}>Go to your office</button></>
            : <><span><b>Your first game</b> Watch it play out, or press Take over (Coach) and call the plays yourself.</span>
              <button type="button" className="primary" onClick={() => setTab('dashboard')}>Go to your office</button></>}
        </div>}
        {tab === 'boxscore' && (() => {
          const playedGames = league.schedule.filter((g) => g.played && g.result);
          const viewedIndex = playedGames.findIndex((g) => g.id === viewedGameId);
          const scheduled = boxscoreSource === 'league' && !viewedGameId?.startsWith('film:')
            ? (viewedIndex >= 0 ? playedGames[viewedIndex] : playedGames[playedGames.length - 1])
            : null;
          const archivedFilm = boxscoreSource === 'league' && viewedGameId ? league.filmGames?.[viewedGameId] : undefined;
          const activeResult = boxscoreSource === 'exhibition' ? gameResult : archivedFilm?.result ?? scheduled?.result ?? null;
          if (!activeResult) {
            return <p className="empty-state">No game to show yet. Play a game from the header, or simulate an Exhibition Game in Settings.</p>;
          }
          const homeTeam = league.teams.find((t) => t.teamId === activeResult.homeTeamId);
          const awayTeam = league.teams.find((t) => t.teamId === activeResult.awayTeamId);
          const standings = computeStandings(league);
          const recordFor = (teamId: string) => {
            const r = standings.find((s) => s.teamId === teamId);
            return r ? `${r.wins}-${r.losses}` : undefined;
          };
          const idx = boxscoreSource === 'league' && !archivedFilm ? (viewedIndex >= 0 ? viewedIndex : playedGames.length - 1) : -1;
          return (<>
            {scheduled && !watchNextResult && <BoxScoreEditor key={scheduled.id} league={league} extras={extras} gameId={scheduled.id} result={activeResult} onSave={(l, e) => { setCoachSession(null); setLeague(l); setExtras(e); }} onToast={pushToast} />}
            <GameBoxScorePage
              myTeamId={boxscoreSource === 'league' ? controlledTeamId : null}
              key={`${archivedFilm ? viewedGameId : scheduled?.id ?? activeResult.seed}-${watchNextResult}-${watchStart ?? ''}`}
              crowdFill={homeTeam ? crowdFill(league, homeTeam.teamId) : undefined}
              court={boxscoreSource === 'league' ? (() => {
                const rw = scheduled && controlledTeamId ? rivalryWeekGame(league, scheduled.id) : null;
                // An owner with a big enough legacy dresses his coach in the gold suit (Owner's Box reward).
                const gold = !!league.owner && ownerBest() >= OWNER_REWARD.goldSuit;
                const look = (t?: typeof homeTeam) => t?.coachIdentity ? { ...coachLook(t.coachIdentity.coachId, t.coachIdentity.age), ...(gold && t.teamId === league.owner?.teamId ? { outfit: 'suit' as const, suit: '#c9a227' } : {}) } : undefined;
                return { arena: arenaLevels(homeTeam), night: homeTeam && homeTeam.teamId === controlledTeamId ? nightKeys(league.origin?.seed, homeTeam.teamId, league.season ?? '', scheduled?.id ?? activeResult.seed ?? '') : null, duos: new Set([...duoKeys(homeTeam), ...duoKeys(awayTeam)]), rivalryWeek: rw && controlledTeamId ? { hype: rivalryHype(league, controlledTeamId, rw) } : null,
                  coaches: { home: look(homeTeam), away: look(awayTeam) },
                  ...(league.owner && homeTeam?.teamId === league.owner.teamId ? { building: { name: league.owner.arena.name, suites: league.owner.arena.suites } } : {}) };
              })() : undefined}
              initialWatch={watchNextResult}
              onFinished={firstFive && boxscoreSource === 'league' && watchNextResult && scheduled && [scheduled.homeTeamId, scheduled.awayTeamId].includes(controlledTeamId ?? '') ? () => setEndedGame(scheduled.id) : undefined}
              watchStart={watchNextResult ? watchStart : undefined}
              coaching={boxscoreSource === 'league' && coachSession && scheduled?.id === coachSession.gameId && league === coachSession.committed && homeTeam && awayTeam ? {
                teamId: coachSession.teamId,
                openCoach: coachSession.openCoach,
                teamName: (coachSession.teamId === homeTeam.teamId ? homeTeam : awayTeam).name,
                roster: (coachSession.teamId === homeTeam.teamId ? homeTeam : awayTeam).seasons,
                commands: coachSession.commands,
                onCommand: coachCommand,
              } : undefined}
              settings={league.settings}
              rules={league.rulesSettings}
              onBookmark={scheduled && !online ? moment => setLeague(current => saveFilmMoment(current, scheduled.id, moment)) : undefined}
              game={activeResult}
              home={{ teamId: activeResult.homeTeamId, name: homeTeam?.name ?? activeResult.homeTeamId, record: boxscoreSource === 'league' ? recordFor(activeResult.homeTeamId) : undefined }}
              away={{ teamId: activeResult.awayTeamId, name: awayTeam?.name ?? activeResult.awayTeamId, record: boxscoreSource === 'league' ? recordFor(activeResult.awayTeamId) : undefined }}
              homeRoster={homeTeam?.seasons}
              awayRoster={awayTeam?.seasons}
              rivalry={boxscoreSource === 'league' ? rivalryBadge(league, activeResult.homeTeamId, activeResult.awayTeamId) : null}
              onSelectPlayer={selectPlayer}
              gamesLabel={archivedFilm ? `Film Room · ${formatSeason(archivedFilm.season)}` : boxscoreSource === 'league' && playedGames.length > 0 ? `Game ${idx + 1} of ${playedGames.length} played` : 'Exhibition game'}
              canPrev={boxscoreSource === 'league' && idx > 0}
              onPrev={() => setViewedGameId(playedGames[idx - 1]?.id ?? null)}
              canNext={boxscoreSource === 'league' && idx >= 0 && idx < playedGames.length - 1}
              onNext={() => setViewedGameId(playedGames[idx + 1]?.id ?? null)}
              onSimNext={boxscoreSource === 'league' ? () => playNextGame() : undefined}
              canSimNext={boxscoreSource === 'league' && !archivedFilm && unplayedCount > 0}
            />
          </>);
        })()}

        {tab === 'dashboard' && league.universe && <section className="tm-banner" aria-label="Universe Generations">
          <div><strong>Universe Generations</strong><br /><small>{league.universe.playerId} · {league.universe.job?.role === 'coach' ? 'Head coach chapter' : 'Front office chapter'}</small></div>
          <button onClick={() => setTab('history')}>Open career archive</button>
          <button disabled={!canStartUniverseDraft(league, extras)} onClick={() => setTab('draft')}>Enter the next draft as a prospect</button>
        </section>}
        {tab === 'dashboard' && <ScenarioChallengeProgress league={league} />}
        {tab === 'dashboard' && controlledTeamId && league.frontOffice?.demand?.status === 'active' && league.frontOffice.demand.season === league.season && (() => { const d = league.frontOffice!.demand!, pr = demandProgress(league, d, controlledTeamId); return <div className="tm-banner demand-banner" role="note"><PixelIcon name="warning" size={16} /> <b>Owner's demand</b> Win {d.need} of {d.games}: {pr.won}-{pr.played - pr.won} so far, {d.games - pr.played} to play. <small>{d.text}</small></div>; })()}
        {tab === 'dashboard' && league.timeMachine && <div className="tm-banner" role="note"><PixelIcon name="clock" size={16} /> <b>Time Machine</b> The {league.timeMachine.fromLabel.replace(/^\d{4}[-–]\d{2}(?=\s)/, formatSeason)} in the {formatSeason(league.timeMachine.year)} NBA, in place of the {league.timeMachine.replaced}.</div>}
        {(tab === 'dashboard' || tab === 'database') && league.rebuildChallenge && <Suspense fallback={null}><ChallengeBanner league={league} contracts={extras.contracts} onMenu={() => setConfirmation('exit')} /></Suspense>}
        {tab === 'dashboard' && league.gmCareer && <GmCareerCard league={league} onTakeOffer={() => { const teamId = league.gmCareer?.offer?.teamId; if (teamId) { acceptOffer(teamId); setLeague(l => takeGmOffer(l)); } }} />}
        {tab === 'dashboard' && (
          <DashboardPage
            league={league} extras={extras} controlledTeamId={controlledTeamId} seasonPhase={seasonPhase}
            onGoTo={navigateFromMenu}
            phoneActions={phone ? { bracket: playoffBracket, busy: jobs.seasonSim.running || jobs.autoPlay.running,
              onPlayNext: online && !canAdvance(online.meta, online.members).ok ? undefined : seasonPhase === 'playoffs' ? playMyPlayoffGame : () => simulateGamesCount(1),
              onWatchNext: seasonPhase === 'regular_season' && !(online && !canAdvance(online.meta, online.members).ok) ? () => playNextGame(true) : undefined, onOpenGame: viewScheduledGame,
              unlocked: !tourActive && !hint && unlockNotice ? { title: `Open now: ${unlockNotice.label}`, note: unlockNotice.notice, onShow: () => { acknowledgeUnlock(unlockNotice, true); setHint(null); setTab(unlockNotice.home as Tab); }, onLater: () => acknowledgeUnlock(unlockNotice, false) } : null } : undefined}
            tourActive={tourActive}
            onSelectPlayer={selectPlayer}
            nextStep={homeNextStep}
            planner={controlledTeamId && franchiseRole !== 'coach' ? <DynastyDesk league={league} extras={extras} teamId={controlledTeamId} onExtras={setExtras} onGo={navigateFromMenu} /> : null}
            notices={league.historical && !firstFive && !tourClosed && !tourActive && !historyTourDone() ? <HistoryTour league={league} onClose={() => setTourClosed(true)}
          onNavigate={(t, sub) => { if (sub) setLeagueSettingsSub(sub); navigateFromMenu(t); }} /> : null}
            roadMap={homeMap ? <SeasonRoadMap
              map={homeMap}
              eyebrow={`${seasonMoment(league).season} · ${PHASE_NAMES[seasonPhase]}`}
              onGo={(t) => { setHint(null); setTab(t as Tab); }}
            /> : null}
            checklist={tutorial && controlledTeamId && !tutorial.checklistHidden && lessons.length > 0
              ? <FirstSeasonChecklist statuses={lessons} onGo={goToLesson} onHide={() => changeTutorial({ checklistHidden: true })} />
              : null}
            headerExtra={checklistChip}
            hideFinances={lockedTabSet.has('finances')}
            today={controlledTeamId ? <>
              <DailyGoalsCard official={isOfficialLeague(league)} />
              <LockerRoomCard league={league} teamId={controlledTeamId} onChange={adoptLeague} />
              <CourtChatCard league={league} teamId={controlledTeamId} onOpen={() => setTab('courtChat')} onSelectPlayer={selectPlayer} />
            </> : null}
            footer={league.origin ? <LeagueCodeBox origin={league.origin} teamId={controlledTeamId} teamName={league.teams.find(t => t.teamId === controlledTeamId)?.name} /> : null}
          />
        )}

        {tab === 'autoPlay' && (
          <div className="settings-page">
            {league.teams.length === 0 && <section className="import-setup"><h2>Import your league</h2><p>Build your teams from a CSV before using Auto Play.</p><button onClick={() => { setFranchiseSettingsSection('imports'); setTab('settings'); }}>Go to CSV import</button></section>}
            <section>
              <h4>Auto Play</h4>
              <p className="hint-text">
                Fast-forward multiple seasons without reviewing every single game. For shorter jumps (a week, a
                month, the rest of this season) use the Play button in the corner — it now covers everything from
                one game up to a whole multi-season Auto Play run.
              </p>
            </section>

            <AutoPlayPage
              league={league} extras={extras} controlledTeamId={controlledTeamId} awardSettings={awardSettings} seed={seed}
              job={jobs.autoPlay} otherJobRunning={jobs.seasonSim.running}
              onOpenFranchiseHistory={() => setTab('history')} onOpenHallOfFame={() => setTab('hallOfFame')}
            />
          </div>
        )}

        {tab === 'playerStats' && (
          <PlayerStatsPage teams={league.teams} league={league} onSelect={selectPlayer} />
        )}

        {tab === 'powerRankings' && <PowerRankingsPage league={league} />}
        {tab === 'rewind' && <RewindPage saveId={activeSaveId} onRewind={async (pointId, label) => {
          if (!activeSaveId) return;
          try {
            await debouncedSave.flush();
            const snap = await prepareRewind(activeSaveId, pointId);
            enterApp(snap.league, snap.extras, snap.controlledTeamId ?? null, undefined, activeSaveId);
            setTab('dashboard');
            pushToast(`Rewound to "${label}". Where you were is saved in Rewind as "Before rewind".`, 'success');
          } catch (err) { pushToast(`Could not rewind: ${err instanceof Error ? err.message : String(err)}`, 'error'); }
        }} />}
        {tab === 'inbox' && <InboxPage league={league} extras={extras} saveId={activeSaveId} teamId={controlledTeamId} onNavigate={navigateFromMenu} onSelectPlayer={selectPlayer} onOpenCareer={openCareerDecision} />}
        {tab === 'seasonPreview' && <SeasonPreviewPage league={league} onChange={setLeague} onSelectPlayer={selectPlayer} />}

        {tab === 'cup' && <CupPage league={league} controlledTeamId={controlledTeamId} onSelectPlayer={selectPlayer} />}

        {tab === 'deadline' && !coachLocked && <DeadlineDayPage league={league} extras={extras} controlledTeamId={controlledTeamId}
          onChange={(l, e) => { setLeague(l); setExtras(e); }} onAdvanceHour={advanceDeadline} onSkipToDeadline={skipDeadline} onGoTo={(t) => setTab(t as Tab)} />}

        {tab === 'gmOffice' && <FranchiseOffice league={league} extras={extras} teamId={controlledTeamId} onChange={setLeague} onExtras={setExtras} onGo={navigateFromMenu} onPlayer={selectPlayer}
          onTeam={id => { setViewedTeamId(id); setTab('teamProfile'); }}>
          <GmOfficePage league={league} extras={extras} onAcceptOffer={acceptOffer} onSpectate={spectate} onToggleFiring={setFiringEnabled} />
        </FranchiseOffice>}

        {tab === 'transactions' && <TransactionsPage league={league} extras={extras} onSelectPlayer={selectPlayer} />}

        {tab === 'watchList' && (
          <WatchListPage
            teams={league.teams} extras={extras}
            onExtrasChange={(e) => setExtras(e)}
            onSelectPlayer={selectPlayer}
          />
        )}

        {tab === 'teamStats' && <TeamStatsPage league={league} />}

        {tab === 'dailySchedule' && (
          <DailySchedulePage league={league} onChange={(l) => setLeague(l)} />
        )}

        {tab === 'news' && <NewsFeedPage league={league} extras={extras} onSelectPlayer={selectPlayer} onGame={id => { setViewedGameId(id); setBoxscoreSource('league'); setWatchNextResult(false); setTab('boxscore'); }} onWatchHighlight={(id, possession) => { setViewedGameId(id); setBoxscoreSource('league'); setWatchStart(possession); setWatchNextResult(true); setTab('boxscore'); }} onPlayoffs={() => setTab('playoffs')} />}

        {tab === 'jerseyNumbers' && <JerseyNumbersPage league={league} extras={extras} controlledTeamId={controlledTeamId} onSelectPlayer={selectPlayer} />}
        {tab === 'share' && <SharePage league={league} extras={extras} teamId={controlledTeamId} onChange={(l, e) => { setLeague(l); setExtras(e); }} onStart={startShared} />}
        {tab === 'gLeague' && controlledTeamId && <GLeaguePage league={league} teamId={controlledTeamId} onChange={setLeague} onSelectPlayer={selectPlayer} />}
        {tab === 'decades' && <DecadesPage league={league} extras={extras} onSelectPlayer={selectPlayer} />}
        {tab === 'scorigami' && <ScorigamiPage league={league} />}
        {tab === 'hallOfFame' && <HallOfFamePage league={league} onSelectPlayer={selectPlayer} />}

        {adsAllowedOnTab(tab) && <div className="franchise-content-ad"><AdBanner slot="top" refreshKey={tab} /></div>}
        {!phone && <footer className="legal-footer"><PrivacyLink /> · {!IS_DESKTOP_BUILD && <><a href="/terms.html">Terms</a> · </>}<CookieSettingsLink /><span className="studio-mark">A NinefoldVision™ game</span></footer>}
        </Suspense>
      </main>
      <ConsentBanner />
      </div>
    </div></TeamIdentityProvider></TeamLinksProvider></LeagueAwardProvider>
  );
}

export default App;
