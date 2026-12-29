import { Tip } from '../page/Tip';
import { displayRating } from '../../simulation/engine/overall';
import { Fold, FoldList, RowArt } from '../page/Fold';
import { MenuHeading } from '../menu/MenuScreen';
import { useConfirmation } from '../useConfirmation';
import '../modeRooms.css';
import { BestComparison } from '../qol/BestComparison';
import { ResultCount, ResultCrest, MvpSpotlight } from '../presentation/ResultPresentation';
import { LineupBoard } from '../presentation/LineupBoard';
import { noteHolidayFinish } from '../../retention/holiday';
import { playerFinish, matchesRunName } from '../presentation/cardFinish';
import { RevealSparks } from '../presentation/PlayerFinish';
import { ModeIcon } from '../ModeIcon';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { NbaHistory } from '../../history/nbaHistoryData';
import { cardPool, seasonLabel, RARITY_LABEL, type HuntCard } from '../../hunt/cards';
import { huntTeams, teamLabel } from '../../hunt/teams';
import { COACH_STYLE, coachRarity } from '../../hunt/coaches';
import { eraOf } from '../../hunt/eras';
import {
  makeTrade, tradePending, tradeFits, TRADE_UP,
  newPerfectRun, weeklyRule, ERA_RULES, type EraRule, pickPlayer, quickSpinCard, reelFiller, rerollTeam, rerollEra, applyPrime, rerollSpin, luckySpin, spinsLeft, luckyLeft, rollRerollsLeft, lineupOf, swapLineup, setLineup, ROTATION_MINUTES, rerollCoach, pickCoach, playNext, rollPool, franchiseName, franchiseAbbr, franchiseIndex, eraShort, ROLL_ERAS, eraById, teamBonds,
  perfectRating, teamRating, summary, starCount, starCapReached, MAX_STARS, coachMatchup, coachMatchupText, streakPressure, STREAK_STEP, STREAK_MAX, OPP_EDGE, verdict, BOSS_TEAMS, QUICK_SLOTS, QUICK_SLOT_LABEL, SQUAD, SEASON_GAMES, ROUND_NAMES, WINS_NEEDED, SCORE, COACH_BY_ID,
  newWhatIfRun, isFreeMode, type WhatIf, type WhatIfKind,
  isCategoryMode, categoryPool, rerollCategory, categoryMultiplier, picksFromCategory, STARTERS, optionMultiplier, OPTION_MULTIPLIER, SHOT_CLOCK, autoPick, categoryLocked, bestFive, type CategoryOptions,
  type PerfectRun, type PerfectMode, type PerfectGame,
} from '../../perfect/run';
import { categories, categoryById, weeklyCategory, scoutTag, comboSize, TIER_LABEL, TIER_MULTIPLIER, MIN_CATEGORY, type CategoryInfo } from '../../perfect/categories';
import { CourtAudio } from '../../audio/courtAudio';
import { loadPerfectRun, savePerfectRun, loadPerfectRecords, recordPerfect, dailyPerfect, legacyPerfectWins, perfectCategoryBest, perfectDailyBest, perfectWeeks, type PerfectRecords } from '../../perfect/storage';
import { perfectDayWeek, perfectHardWeek, perfectRunCountsForWeek, perfectWeeklyBoard } from '../../perfect/rules';
import { webVersionBehind } from '../../lib/updateCheck';
import { IS_DESKTOP_BUILD } from '../../appMode';
import { weekKey } from '../../retention/week';
import { ClaimRankCard } from '../cloud/ClaimRankCard';
import { DuelPanel, DuelBanner } from '../hunt/DuelPanel';
import { takePendingDuel, encodeDuel } from '../../retention/duel';
import { challengePrefs, saveChallengePrefs, challengeMultiplier, isLevel, LEVEL_NAME, STANDARD_VIEW, type Level, type RunView } from '../../retention/challenge';
import { LevelPicker, ViewToggles } from '../ChallengeOptions';
import { noteRunHighs, noteFinalsMvp } from '../../retention/recordBook';
import { noteWeekRun, noteWeekRecords } from '../../retention/weekLog';
import { runMvp, perGame } from '../../hunt/statLines';
import { RunStatsTable, RecordBookPanel, RunHighs } from '../hunt/RunStats';
import { todayUtc } from '../../hunt/storage';
import { teamColors } from '../../simulation/teamColors';
import { FEATS_EVENT } from '../../profile/feats';
import { track, trackOnce } from '../../analytics/track';
import { PlayerAvatar } from '../PlayerAvatar';
import { relicRunOpts } from '../../relics/apply';
import { rewardRun, perfectSpins, perfectSecret, perfectRewardKey } from '../../relics/rewards';
import { RelicReward, LuckChip } from '../relics/RelicReward';
import { PostGameRewardPopup, type PostGameRewardData } from '../PostGameRewardPopup';
import { PixelIcon } from '../PixelIcon';
import { SlotReels, type Reel } from '../SlotReels';
import { shake } from '../../fx/effects';
import { CourtLineup, type LineupPlayer } from '../CourtLineup';
import { assignToSpots, FIVE_SPOTS } from '../lineupSpots';
import { WhatIfRows, WhatIfSetup } from './WhatIfModes';
import { whatIfTitle } from '../../perfect/whatIfInfo';
import { ShareCardButton } from '../ShareCardButton';
import { FramedAvatar } from '../AvatarFrame';
import { useAvatar } from '../UserAvatar';
import '../hunt/hunt.css';
import { noteFeaturedXp } from '../../retention/modeOfWeek';
import { perfectRunXp, totalXp } from '../../profile/profile';
import './perfect.css';
import { DraftBattle, BattleSetup } from './DraftBattle';
import { NextStep, type NextRun } from './NextStep';
import type { SquadStar } from '../../career/squadStar';
import { loadBattle, saveBattle, newBattle, recordBattle, loadBattleRecords, battleWinner, type Battle } from '../../perfect/battle';

const MODE_INFO: Record<PerfectMode, { name: string; blurb: string; icon: string }> = {
  quick: { name: 'Quick Spin', icon: 'play', blurb: 'Ten spins and a coach spin. Five starters by position, five off the bench. Three rerolls and two lucky spins (a sure Great or Star).' },
  franchise: { name: 'Franchise Spin', icon: 'team', blurb: 'Each spin rolls a franchise and an era. Pick ONE player from everyone who played there. Three team-or-era rerolls, two lucky rolls and one Absolute Prime boost.' },
  category: { name: 'Category Roll', icon: 'trophy', blurb: 'Roll a category (MVPs, 90s players, Duke, No. 1 picks, 7-footers, the Lakers... 150 of them) and take ANY five as your starters. A second roll is your bench. Weaker categories score more.' },
  whatif: { name: 'What If', icon: 'clock', blurb: 'Rewrite history: unranked, normal difficulty.' },
  fun: { name: 'Fun', icon: 'flame', blurb: 'Do whatever you want: unranked, normal difficulty.' },
  slots: { name: 'Slot Spin', icon: 'shuffle', blurb: 'Every one of your ten spots spins its own category. Take one player from each. Three category rerolls and two lucky rolls (an S or A tier category).' },
};

/** The 82-0 Challenge: build a team, play all 82, then the playoffs. The goal: 82-0 and 16-0. */
export function PerfectChallenge({ onExit, onCareer }: { onExit: () => void; /** Takes a player from a finished run into Career Mode. */ onCareer?: (star: SquadStar) => void }) {
  const { ask, confirmation } = useConfirmation();
  const [h, setH] = useState<NbaHistory | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [run, setRunState] = useState<PerfectRun | null>(() => loadPerfectRun());
  const [records, setRecords] = useState<PerfectRecords>(() => loadPerfectRecords());
  const [pendingReward, setPendingReward] = useState<PostGameRewardData | null>(null);
  useEffect(() => {
    let live = true;
    import('../../history/nbaHistoryData').then(m => m.loadNbaHistory()).then(d => { if (live) setH(d); }, e => { if (live) setError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, []);
  const current = useRef(run);
  const setRun = (r: PerfectRun | null) => {
    const prev = current.current;
    current.current = r;
    setRunState(r);
    savePerfectRun(r);
    if (r && r.stage === 'done' && prev?.stage !== 'done' && isFreeMode(r.mode)) {
      // What If and Fun: just for fun. Their own best-season book, nothing else.
      setRecords(recordPerfect(r));
      const s = summary(r);
      noteHolidayFinish(s.champion, `p820-${r.seed}-${r.mode}`);
      trackOnce(`p820-${r.seed}-${r.mode}`, 'mode_finish', { mode: 'perfect', variant: r.whatIf?.kind ?? r.mode, wins: s.w, champion: s.champion });
    } else if (r && r.stage === 'done' && prev?.stage !== 'done') {
      const xpBefore = totalXp();
      setRecords(recordPerfect(r));
      const s = summary(r);
      rewardRun(perfectRewardKey(r), perfectSpins(s), { secret: perfectSecret(s), why: '82-0 Challenge' });
      noteWeekRecords(noteRunHighs('perfect', r.highs).length);
      noteWeekRun('perfect', { score: s.score, line: `${s.w}-${s.l}${s.champion ? ', champions' : ''}`, won: s.champion }, `p820-${r.seed}-${r.mode}`);
      const fmvp = s.champion ? runMvp(r.finalsLines) : null;
      if (fmvp) noteFinalsMvp({ name: fmvp.name, record: `${s.w}-${s.l}`, pts: fmvp.pts, g: fmvp.g });
      noteFeaturedXp('perfect', `p820-${r.seed}-${r.mode}`, perfectRunXp({ champion: s.champion, perfectSeason: s.perfectSeason, perfect98: s.perfectSeason && s.perfectPlayoffs, daily: !!r.daily }));
      window.dispatchEvent(new Event(FEATS_EVENT));
      noteHolidayFinish(s.champion, `p820-${r.seed}-${r.mode}`);
      trackOnce(`p820-${r.seed}-${r.mode}`, 'mode_finish', { mode: 'perfect', variant: r.mode, daily: !!r.daily, wins: s.w, champion: s.champion });
      setPendingReward({ rewardKey: perfectRewardKey(r), xpBefore, mode: '82-0 Challenge', result: 'done' });
    }
  };
  // Draft Battle: its own save, counted once when the series ends.
  const [battle, setBattleState] = useState<Battle | null>(loadBattle);
  const [battleSetup, setBattleSetup] = useState(false);
  const setBattle = (b: Battle | null) => {
    if (b && b.stage === 'done' && battle?.stage !== 'done') { recordBattle(b); noteHolidayFinish(battleWinner(b) === 0, `battle-${b.seed}`); track('mode_finish', { mode: 'perfect', variant: 'battle', rival: b.rival }); }
    setBattleState(b); saveBattle(b);
  };
  // A duel link: start the challenger's exact run (asking first if a run is going).
  useEffect(() => {
    if (!h) return;
    const d = takePendingDuel('perfect');
    if (!d || !d.pm) return;
    if (run && run.stage !== 'done' && !window.confirm(`${d.n} challenged you to an 82-0 duel. Start it? Your run in progress will be replaced.`)) return;
    setRun({ ...newPerfectRun(h, d.pm, d.s, undefined, { level: isLevel(d.diff) ? d.diff : 'pro', view: d.vw ?? STANDARD_VIEW, catOpts: d.co, custom: d.cc, harderOpponents: d.harderOpponents === true }), duel: encodeDuel(d) });
  }, [h]); // eslint-disable-line react-hooks/exhaustive-deps
  // From the menu's Category Draft card: start a Category Roll unless a run is going.
  useEffect(() => {
    if (!h) return;
    let want: string | null = null;
    try { want = localStorage.getItem('cv-p820-start'); localStorage.removeItem('cv-p820-start'); } catch { /* storage blocked */ }
    if (want === 'category' && (!run || run.stage === 'done')) start('category', Math.floor(Math.random() * 1_000_000_000), undefined, { ...challengePrefs('perfect'), catOpts: readCatOpts() });
  }, [h]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = (mode: PerfectMode, seed: number, daily?: string, opts?: StartOpts) => {
    if (!h) return;
    track('mode_start', { mode: 'perfect', variant: opts?.weekly ? 'weekly-category' : daily ? 'daily' : mode, level: daily ? 'pro' : opts?.level ?? 'pro' });
    const relic = relicRunOpts();
    setRun(newPerfectRun(h, mode, seed, daily, { ...opts, balancedRerolls: true, luck: relic.luck, ownerOvr: relic.ownerOvr, extraPick: relic.extraPick, pet: relic.pet, catOpts: isCategoryMode(mode) ? opts?.catOpts ?? readCatOpts() : undefined }));
  };
  /** The day's or the week's shared run, straight from a finished one. */
  const playShared = (kind: NextRun) => {
    const today = todayUtc(), daily = dailyPerfect(today), week = weekKey();
    if (kind === 'daily') start(daily.mode, daily.seed, today);
    else start('category', weekSeed(week), undefined, { weekly: week, catOpts: readCatOpts() });
  };
  const startWhatIf = (w: WhatIf, opts?: StartOpts) => {
    if (!h) return;
    const r = newWhatIfRun(h, Math.floor(Math.random() * 1_000_000_000), w, { level: opts?.level, view: opts?.view });
    if (!r) return;
    track('mode_start', { mode: 'perfect', variant: w.kind, level: opts?.level ?? 'pro' });
    setRun(r);
  };

  const header = <MenuHeading art="arena" line={run ? undefined : 'Draft a team that never loses.'} slim={!!run} title="82-0 Challenge" onBack={onExit}
    status={run ? run.from === 'hunt' ? 'Hunt squad · Bonus run' : `${MODE_INFO[run.mode].name}${run.daily ? ' · Daily' : ''}` : undefined}
    actions={run && run.stage !== 'done' && <button className="arena-secondary" onClick={() => ask({
      title: 'Give up this run?', description: 'Your current run will end without posting a result.', confirmLabel: 'Give up', destructive: true, onConfirm: () => setRun(null),
    })}>Give up</button>} />;
  if (error) return <div className="hunt mode-suite p820">{header}<p className="empty-state">Could not load the NBA history data: {error}</p></div>;
  if (!h) return <div className="hunt mode-suite p820">{header}<p className="empty-state">Loading 80 years of basketball…</p></div>;
  // Category Draft shows no rarity colours until the run is over (you pick on the name alone).
  return <div className={`hunt mode-suite p820 ${run && run.stage !== 'done' && ((run.view && !run.view.colors) || isCategoryMode(run.mode)) ? 'no-rarity' : ''}`}>
    {confirmation}
    {pendingReward && <PostGameRewardPopup data={pendingReward} onClose={() => setPendingReward(null)} />}
    {header}
    {run && run.stage !== 'done' && <DuelBanner duel={run.duel} />}
    {run && run.weekly && <p className="p820-challenge-line">Weekly Category Challenge · {run.weekly}</p>}
    {run && run.whatIf && <p className="p820-challenge-line">{whatIfTitle(h, run.whatIf, id => { const t = huntTeams(h).find(x => x.id === id); return t ? teamLabel(t) : id; })} · {run.whatIf.year != null ? `only ${seasonLabel(run.whatIf.year)} teams on the schedule` : 'teams from all of history'} · unranked</p>}
    {run && run.custom && <p className="p820-challenge-line">Custom category · {categoryById(h, run.custom)?.name}</p>}
    {run && run.catOpts && run.stage !== 'done' && <p className="p820-challenge-line">{[run.catOpts.tips && 'Scouting tips', run.catOpts.clock && 'Shot clock', run.catOpts.mixed && 'Mixed rolls'].filter(Boolean).join(' · ')} · score ×{optionMultiplier(run)}</p>}
    {run && (run.level || run.view) && <p className="p820-challenge-line">{LEVEL_NAME[run.level ?? 'pro']}{run.view?.numbers ? ' · ratings shown' : ''}{run.view && !run.view.colors ? ' · colours hidden' : ''} · score ×{challengeMultiplier(run.level, run.view)}</p>}
    {!run && battle ? <DraftBattle h={h} battle={battle} setBattle={setBattle} onDone={() => setBattleSetup(true)} />
      : !run && battleSetup ? <BattleSetup onCancel={() => setBattleSetup(false)} onStart={(rival, names) => { setBattleSetup(false); track('mode_start', { mode: 'perfect', variant: 'battle', rival }); setBattle(newBattle(h, Math.floor(Math.random() * 1_000_000_000), rival, names)); }} />
      : !run ? <Hub h={h} records={records} onStart={start} onWhatIf={startWhatIf} onBattle={() => setBattleSetup(true)} />
      : run.stage === 'draft' ? (run.mode === 'quick' ? <QuickDraft h={h} run={run} setRun={setRun} /> : isCategoryMode(run.mode) ? <CategoryDraft h={h} run={run} setRun={setRun} /> : <FranchiseDraft h={h} run={run} setRun={setRun} />)
      : run.stage === 'coach' ? <CoachPick h={h} run={run} setRun={setRun} />
      : run.stage === 'done' ? <Finished h={h} run={run} records={records} onAgain={() => setRun(null)} onCareer={onCareer} onShared={playShared} />
      : <Season h={h} run={run} setRun={setRun} />}
  </div>;
}

// ---------------------------------------------------------------- the hub

const LEVEL_BLURB: Record<Level, string> = {
  rookie: 'Every opponent plays 4 points worse. A relaxed run: scores ×0.8.',
  pro: 'The standard 82-0 Challenge (the Daily is always Pro).',
  legend: 'Every opponent plays 4 points better. For the brave: scores ×1.25.',
};

type StartOpts = { level?: Level; view?: RunView; catOpts?: CategoryOptions; weekly?: string; custom?: string; rule?: EraRule };
const CAT_OPTS_KEY = 'cv-p820-catopts';
const readCatOpts = (): CategoryOptions => { try { return JSON.parse(localStorage.getItem(CAT_OPTS_KEY) ?? '{}') as CategoryOptions; } catch { return {}; } };
/** The Weekly Category Challenge's seed: the same bench rolls for everyone that week. */
const weekSeed = (week: string) => { let x = 2166136261; for (const ch of `cat-week|${week}`) { x ^= ch.charCodeAt(0); x = Math.imul(x, 16777619); } return (x >>> 0) % 1_000_000_000; };

/** A tab opened before an update keeps the old rules: ask for a reload before its scores can place on the boards. */
export function BoardUpdateNotice() {
  const [behind, setBehind] = useState(false);
  useEffect(() => {
    if (IS_DESKTOP_BUILD) return;
    let live = true;
    void webVersionBehind().then(id => { if (live) setBehind(!!id); });
    return () => { live = false; };
  }, []);
  if (!behind) return null;
  return <div className="p820-update-notice" role="alert">
    <b>A new version of CourtVision is out.</b> Reload to play by this week's board rules, or your scores won't place on the 82–0 boards.
    <button type="button" className="primary" onClick={() => location.reload()}>Reload</button>
  </div>;
}

function Hub({ h, records, onStart, onWhatIf, onBattle }: { h: NbaHistory; records: PerfectRecords; onStart: (mode: PerfectMode, seed: number, daily?: string, opts?: StartOpts) => void; onWhatIf: (w: WhatIf, opts?: StartOpts) => void; onBattle: () => void }) {
  const battles = loadBattleRecords();
  const [building, setBuilding] = useState(false);
  const [whatIf, setWhatIf] = useState<WhatIfKind | null>(null);
  const [catOpts, setCatOptsState] = useState<CategoryOptions>(readCatOpts);
  const setCatOpts = (o: CategoryOptions) => { setCatOptsState(o); try { localStorage.setItem(CAT_OPTS_KEY, JSON.stringify(o)); } catch { /* storage blocked */ } };
  const week = weekKey(), weekCat = weeklyCategory(h, week), weekBest = perfectCategoryBest(records, week), weekRule = weeklyRule(week);
  const today = todayUtc(), daily = dailyPerfect(today), todayBest = perfectDailyBest(records, today);
  const [prefs, setPrefs] = useState(() => challengePrefs('perfect'));
  const set = (p: Partial<typeof prefs>) => { const next = { ...prefs, ...p }; setPrefs(next); saveChallengePrefs('perfect', next); };
  const mult = challengeMultiplier(prefs.level, prefs.view);
  return <section className="p820-hub">
    <BoardUpdateNotice />
    <section className="p820-quickstart page-next"><RowArt name="ball" /><span><strong>Quick start</strong><small>Ten players, ratings shown, no timer.</small></span><button className="page-main" onClick={() => onStart('quick', Math.floor(Math.random() * 1_000_000_000), undefined, { level: 'rookie', view: { numbers: true, colors: true }, catOpts: { tips: true, clock: false, mixed: false } })}><PixelIcon name="play" size={16} /> {records.runs ? 'Start a quick run' : 'Start my first run'}</button></section>
    <h2 className="page-part">Today and this week</h2>
    <div className="p820-modes">
      <button className="p820-mode p820-daily" onClick={() => onStart(daily.mode, daily.seed, today)}>
        <span className="hunt-mode-icon"><ModeIcon mode="perfect-daily" size={64} /></span><b>Daily 82-0</b>
        <small>Today: {MODE_INFO[daily.mode].name}. Same spins for everyone, best try counts. {perfectHardWeek(week) ? 'Tougher opponents.' : 'Original opponent rules.'}</small>
        <em>{todayBest ? `Best today: ${todayBest.w}-${todayBest.l} · ${todayBest.score.toLocaleString()}` : 'Play today'}</em></button>
      <button className="p820-mode p820-weekly" onClick={() => onStart('category', weekSeed(week), undefined, { weekly: week, catOpts })}>
        <span className="p820-new-tag">THIS WEEK</span>
        <span className="hunt-mode-icon"><ModeIcon mode="perfect-weekly" size={64} /></span><b>Weekly Category Challenge</b>
        <small>Starters from <strong>{weekCat.name}</strong> (tier {weekCat.tier}, ×{TIER_MULTIPLIER[weekCat.tier]}). Your best try counts. {perfectHardWeek(week) ? 'Tougher opponents.' : 'Original opponent rules.'}</small>
        <em>{weekBest ? `Best this week: ${weekBest.w}-${weekBest.l} · ${weekBest.score.toLocaleString()}` : 'Play this week'}</em></button>
      <button className="p820-mode p820-weekly" onClick={() => onStart('quick', Math.floor(Math.random() * 1_000_000_000), undefined, { ...prefs, rule: weekRule })}>
        <span className="p820-new-tag">WEEKLY RULE</span>
        <span className="hunt-mode-icon"><ModeIcon mode="perfect-rule" size={64} /></span><b>Quick Spin: {ERA_RULES[weekRule].name}</b>
        <small>This week, {ERA_RULES[weekRule].blurb}. A new rule every Monday.</small><em>Start</em></button>
    </div>
    <FoldList label="More of 82-0">
      <Fold title="More drafts" icon="wheel" note="Category Roll, Slot Spin, Franchise Spin, battles and what-ifs" open={building || !!whatIf || undefined}>
    <div className="p820-modes">
      {(['category', 'slots', 'quick', 'franchise'] as PerfectMode[]).map(m => <button key={m} className={`p820-mode ${isCategoryMode(m) ? 'p820-mode-new' : ''}`} onClick={() => onStart(m, Math.floor(Math.random() * 1_000_000_000), undefined, { ...prefs, catOpts })}>
        {isCategoryMode(m) && <span className="p820-new-tag">NEW</span>}
        <span className="hunt-mode-icon"><ModeIcon mode={`perfect-${m}`} size={64} /></span><b>{MODE_INFO[m].name}</b><small>{MODE_INFO[m].blurb}</small><em>Start</em></button>)}
      <button className={`p820-mode p820-mode-new ${building ? 'on' : ''}`} onClick={() => setBuilding(b => !b)} aria-expanded={building}>
        <span className="p820-new-tag">NEW</span>
        <span className="hunt-mode-icon"><ModeIcon mode="perfect-custom" size={64} /></span><b>Custom Category</b>
        <small>Build your own: up to three categories at once ("Lakers × 90s players × All-Stars"), then draft from it and send the code to a friend.</small>
        <em>{building ? 'Close the builder' : 'Build one'}</em></button>
      <button className="p820-mode p820-mode-new" onClick={onBattle}>
        <span className="p820-new-tag">NEW</span>
        <span className="hunt-mode-icon"><ModeIcon mode="perfect-battle" size={64} /></span><b>Draft Battle</b>
        <small>One category, two GMs, a snake draft. Then your eight against theirs in a best-of-seven. Play an AI rival GM or a friend on this device.</small>
        <em>{battles.played ? `${battles.won}-${battles.played - battles.won} in battles` : 'Start'}</em></button>
    </div>
    {building && <CustomBuilder h={h} onPlay={custom => onStart('category', Math.floor(Math.random() * 1_000_000_000), undefined, { ...prefs, catOpts, custom })} />}
    <WhatIfRows open={whatIf} onOpen={setWhatIf} />
    {whatIf && <WhatIfSetup key={whatIf} h={h} kind={whatIf} records={records} numbers={!!prefs.view?.numbers} onPlay={w => onWhatIf(w, prefs)} />}
      </Fold>
      <Fold title="Difficulty and draft rules" icon="dial" note={`Score ×${mult} with your picks`}>
    <div className="p820-options">
      <div><h3 className="hunt-subhead">Difficulty</h3><LevelPicker value={prefs.level} onChange={level => set({ level })} blurbs={LEVEL_BLURB} /></div>
      <div><h3 className="hunt-subhead">Challenge yourself</h3><ViewToggles value={prefs.view} onChange={view => set({ view })} note={`Ratings shown: scores ×0.9. Colours hidden: scores ×1.1. This run: score ×${mult}. The Daily always uses the standard view.`} /></div>
    </div>
    <div className="p820-catopts">
      <h3 className="hunt-subhead">Category Draft options</h3>
      <label><input type="checkbox" checked={!!catOpts.tips} onChange={e => setCatOpts({ ...catOpts, tips: e.target.checked })} /> <b>Scouting tips</b> <small>a scout's word on each player ("Floor general", "Rim protector"), no numbers · score ×{OPTION_MULTIPLIER.tips}</small></label>
      <label><input type="checkbox" checked={!!catOpts.clock} onChange={e => setCatOpts({ ...catOpts, clock: e.target.checked })} /> <b>Shot clock</b> <small>{SHOT_CLOCK} seconds a pick, or a random player · score ×{OPTION_MULTIPLIER.clock}</small></label>
      <label><input type="checkbox" checked={!!catOpts.mixed} onChange={e => setCatOpts({ ...catOpts, mixed: e.target.checked })} /> <b>Mixed rolls</b> <small>half the rolls are two categories at once ("Lakers × 90s players") · score ×{OPTION_MULTIPLIER.mixed}</small></label>
    </div>
      </Fold>
      <Fold title="Your records" icon="shelf" note={records.best ? `Best ${records.best.w}-${records.best.l} · ${records.runs} runs` : 'No run yet'}>
    <div className="p820-records">
      <span><b>{records.best ? `${records.best.w}-${records.best.l}` : '—'}</b><small>Best record (all rules)</small></span>
      {legacyPerfectWins(records) > 0 && <span><b>{legacyPerfectWins(records)} wins</b><small>Your legacy record</small></span>}
      {!!records.harderBestWins && <span><b>{records.harderBestWins} wins</b><small>Your tougher-rules best</small></span>}
      <span><b>{records.best?.score.toLocaleString() ?? '—'}</b><small>Best score</small></span>
      <span><b>{records.titles}</b><small>Titles</small></span>
      <span><b>{records.perfectSeasons}</b><small>82-0 seasons</small></span>
      <span><b>{records.runs}</b><small>Runs</small></span>
      {records.huntSquadBest && <span><b>{records.huntSquadBest.w}-{records.huntSquadBest.l}</b><small>Best Hunt squad</small></span>}
    </div>
    <CategoryBook records={records} />
    <RecordBookPanel />
      </Fold>
      <Fold title="Scoring and rewards" icon="chart" note="What a win, a sweep and 82-0 are worth">
        <div className="hunt-how">
      <ul>
        <li>Every win: {SCORE.win} points plus the margin (up to {SCORE.marginCap}). Beating a boss team: +{SCORE.boss}.</li>
        <li>Playoff win: +{SCORE.playoffWin}; a sweep: +{SCORE.sweep}; the title: +{SCORE.title.toLocaleString()}.</li>
        <li>82-0: +{SCORE.perfectSeason.toLocaleString()}. 16-0 in the playoffs too: another +{SCORE.perfectPlayoffs.toLocaleString()}.</li>
        <li>Lineups matter: start a guard and a big, and don't stack three at one position. Real teammates, franchise-mates and famous rivals add chemistry.</li>
        <li>Your rotation: during the season, tap two players to swap them and pick your own five starters and bench order, or leave it on auto (the coach starts his best five).</li>
        <li>Spin helpers: three rerolls (send a card back, or reroll the team or era) and two lucky spins (a sure Great or Star, or a roll with one waiting).</li>
        <li>Ratings are hidden until the season is over: pick on the name, the season and the numbers he put up. Your team rating, your coach's and the opponents' come out at the end.</li>
        <li>At most {MAX_STARS} Stars on a team in Quick and Franchise Spin: once you have {MAX_STARS}, the spins stop offering more.</li>
        <li>Category Roll and Slot Spin: every category has a tier, S (stacked) to D (brutal). Weaker categories pay more: S ×{TIER_MULTIPLIER.S}, A ×{TIER_MULTIPLIER.A}, B ×{TIER_MULTIPLIER.B}, C ×{TIER_MULTIPLIER.C}, D ×{TIER_MULTIPLIER.D} (starters count double). With any player in a category to choose from, their opponents are the toughest (+{OPP_EDGE.category} and +{OPP_EDGE.slots}).</li>
        <li>Streak pressure: every {STREAK_STEP} straight wins, everyone plays you harder (+1, up to +{STREAK_MAX}). A loss resets it. Franchise Spin opponents are +{OPP_EDGE.franchise} tougher, since you choose.</li>
        <li>Coaches have eras: a run-and-gun coach beats the slow 1990s, the triangle wins grinders, a five-out coach is lost without a three-point line. ±2 to your team that game.</li>
        <li>Every game is played under the rules of the opponent's era, and ratings are ranked within each season, so a 1965 star and a 2016 star stand on the same scale.</li>
        <li>Rewards: the <b>Undefeated</b> title and profile frame for 82-0; the gold <b>Perfection</b> title and frame for 98-0. Trophy Road points for your best season, titles and perfect seasons.</li>
      </ul></div>
      </Fold>
    </FoldList>
  </section>;
}

// ---------------------------------------------------------------- custom categories

const CUSTOM_PREFIX = 'CV-CAT:';
const customGroups = (all: CategoryInfo[]) => [...new Set(all.map(c => c.group))].map(g => ({ g, list: all.filter(c => c.group === g) }));

/** Build a category from up to three (each from a different group), see how many players fit, play it or copy its code. */
function CustomBuilder({ h, onPlay }: { h: NbaHistory; onPlay: (id: string) => void }) {
  const all = useMemo(() => categories(h), [h]);
  const groups = useMemo(() => customGroups(all), [all]);
  const [parts, setParts] = useState<string[]>(['', '', '']);
  const [code, setCode] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const ids = parts.filter(Boolean);
  const dupGroup = new Set(ids.map(id => all.find(c => c.id === id)?.group)).size !== ids.length;
  const size = useMemo(() => (ids.length && !dupGroup ? comboSize(h, ids) : 0), [h, ids.join('+'), dupGroup]); // eslint-disable-line react-hooks/exhaustive-deps
  const cat = ids.length && size >= MIN_CATEGORY ? categoryById(h, ids.join('+')) : undefined;
  const load = () => {
    const raw = code.trim().replace(CUSTOM_PREFIX, '').trim();
    const found = raw && categoryById(h, raw);
    if (!found) { setNote('That code is not a category this game knows.'); return; }
    const next = raw.split('+'); setParts([next[0] ?? '', next[1] ?? '', next[2] ?? '']); setNote(`Loaded: ${found.name}.`); setCode('');
  };
  return <section className="p820-custom" aria-label="Custom category builder">
    <h3 className="hunt-subhead">Build a category</h3>
    <div className="p820-custom-parts">{parts.map((v, i) => <label key={i}><span>{i === 0 ? 'Category' : `and (optional)`}</span>
      <select value={v} onChange={e => setParts(p => p.map((x, j) => (j === i ? e.target.value : x)))}>
        <option value="">{i === 0 ? 'Choose…' : 'Nothing'}</option>
        {groups.map(({ g, list }) => <optgroup key={g} label={g}>{list.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}
      </select></label>)}</div>
    <p className="p820-custom-status" role="status">{!ids.length ? 'Pick at least one category.'
      : dupGroup ? 'Use each group once (two teams or two decades have almost nobody in common).'
      : size < MIN_CATEGORY ? `Only ${size} player${size === 1 ? '' : 's'} fit. You need ${MIN_CATEGORY} or more.`
      : cat ? <><b>{cat.name}</b> · {cat.size} players · tier {cat.tier} ({TIER_LABEL[cat.tier]}, score ×{TIER_MULTIPLIER[cat.tier]})</> : ''}</p>
    <div className="contest-actions">
      <button className="primary" disabled={!cat} onClick={() => cat && onPlay(cat.id)}><PixelIcon name="play" size={14} /> Draft your starters from it</button>
      <button disabled={!cat} onClick={async () => { if (!cat) return; try { await navigator.clipboard.writeText(`${CUSTOM_PREFIX}${cat.id}`); setNote('Code copied. A friend pastes it here to play the same category.'); } catch { setNote(`Your code: ${CUSTOM_PREFIX}${cat.id}`); } }}><PixelIcon name="star" size={14} /> Copy code</button>
    </div>
    <div className="p820-custom-load"><input className="year-input" value={code} onChange={e => setCode(e.target.value)} placeholder={`Paste a code (${CUSTOM_PREFIX}…)`} aria-label="Paste a category code" onKeyDown={e => { if (e.key === 'Enter') load(); }} /><button onClick={load}>Load</button></div>
    {note && <p className="hint-text" role="status">{note}</p>}
    <Tip>Your starters come from your category; the bench rolls as usual. Finish the run to send a duel with the same category.</Tip>
  </section>;
}

// ---------------------------------------------------------------- cards and the squad

/** Ratings stay hidden until the run is over: you pick on the name, the season and the numbers he put up. */
const ratingsShown = (run: Pick<PerfectRun, 'stage' | 'view'>) => run.stage === 'done' || !!run.view?.numbers;
const HIDDEN = '?';
/** A card's name on your team (your created player goes by his own name). */
const nameIn = (run: PerfectRun, c: HuntCard) => (run.whatIf?.hybrid?.base === c.id ? run.whatIf.hybrid.name : c.name);

function CardTile({ c, onPick, prime, hide, bare, tip }: { c: HuntCard; onPick?: () => void; prime?: boolean; hide?: boolean; bare?: boolean; tip?: string }) {
  // Category Draft: the name, the face and the position. No season, numbers, rating or rarity to go on.
  if (bare) {
    const inner = <><PlayerAvatar playerId={c.name} primaryColor="#475569" secondaryColor="#cbd5e1" size={44} mode="portrait" />
      <span className="p820-card-text"><b>{c.name}</b><small>{c.pos}{tip ? <> · <em className="p820-tip">{tip}</em></> : null}</small></span></>;
    return onPick ? <button className="p820-card p820-card-bare player-finish" style={playerFinish(null)} onClick={onPick}>{inner}</button> : <div className="p820-card p820-card-bare player-finish" style={playerFinish(null)}>{inner}</div>;
  }
  const body = <>
    <PlayerAvatar playerId={c.name} primaryColor={teamColors(c.team).primary} secondaryColor={teamColors(c.team).secondary} size={44} mode="portrait" />
    <span className="p820-card-text"><b>{c.name}</b><small>{seasonLabel(c.end)} · {c.team} · {c.pos}</small><i>{c.ppg} pts · {c.rpg} reb · {c.apg} ast</i></span>
    <span className={`p820-ovr rarity-${c.rarity}`} title={hide ? `${RARITY_LABEL[c.rarity]} · rating hidden until the season is over` : RARITY_LABEL[c.rarity]}>{hide ? HIDDEN : displayRating(c.ovr)}</span>
    {prime && <em className="p820-prime-tag">PRIME</em>}
  </>;
  return onPick ? <button className={`p820-card player-finish rarity-${c.rarity}`} style={playerFinish(c.team)} onClick={onPick}>{body}</button> : <div className={`p820-card player-finish rarity-${c.rarity}`} style={playerFinish(c.team)}>{body}</div>;
}

function SquadPanel({ h, run }: { h: NbaHistory; run: PerfectRun }) {
  const pool = cardPool(h);
  const bonds = teamBonds(h, run);
  // Once you set a lineup, the team list follows it: your five starters first, then the bench.
  const lineup = lineupOf(run);
  const ids = lineup ?? run.squad;
  return <aside className="p820-squad">
    <h3>Your team <small>{run.squad.length}/{SQUAD}</small></h3>
    <ol>{Array.from({ length: SQUAD }, (_, i) => { const c = ids[i] ? pool.byId.get(ids[i]) : undefined; return <li key={i} className={c ? `rarity-${c.rarity}` : 'empty'}>
      <span className="p820-slot">{lineup ? i < 5 ? 'START' : 'BENCH' : run.mode === 'quick' && run.from !== 'hunt' ? QUICK_SLOTS[i] : run.from === 'hunt' && i < 6 ? 'HUNT' : i < 5 ? 'START' : 'BENCH'}</span>
      {c ? <><b>{nameIn(run, c)}</b><small>{isCategoryMode(run.mode) && run.stage !== 'done' ? c.pos : `${run.whatIf?.hybrid?.base === c.id ? 'Created player' : `${seasonLabel(c.end)} ${c.team}`} · ${c.pos}`}{!lineup && run.cats?.[i] ? ` · ${categoryById(h, run.cats[i])?.name ?? ''}` : ''}</small><span className="p820-ovr-mini">{ratingsShown(run) ? c.ovr : HIDDEN}</span></> : <small>—</small>}</li>; })}</ol>
    {ratingsShown(run) && run.coach && COACH_BY_ID.get(run.coach) && <p className="p820-rating">Coach <b>{COACH_BY_ID.get(run.coach)!.name}</b> <small>({COACH_BY_ID.get(run.coach)!.bonus >= 0 ? '+' : ''}{COACH_BY_ID.get(run.coach)!.bonus})</small></p>}
    {run.squad.length >= 5 && <p className="p820-rating">Team rating <b>{ratingsShown(run) ? perfectRating(h, run) : '??'}</b> <small>{ratingsShown(run) ? '(100 = a 68-win team)' : '(revealed when the season is over)'}</small></p>}
    {run.stage === 'draft' && !isCategoryMode(run.mode) && <p className={`p820-stars ${starCapReached(h, run) ? 'full' : ''}`}><PixelIcon name="star" size={12} /> Stars {starCount(h, run)}/{MAX_STARS}{starCapReached(h, run) ? ': no more Stars on the reels' : ''}</p>}
    {bonds.length > 0 && <ul className="p820-bonds">{bonds.map((b, i) => <li key={i} className={b.bonus < 0 ? 'bad' : 'good'}>{b.bonus > 0 ? '+' : ''}{b.bonus} · {b.label}</li>)}</ul>}
  </aside>;
}

// ---------------------------------------------------------------- Quick Spin

function QuickDraft({ h, run, setRun }: { h: NbaHistory; run: PerfectRun; setRun: (r: PerfectRun) => void }) {
  const slot = QUICK_SLOTS[run.squad.length];
  const [spinning, setSpinning] = useState(false);
  const [landed, setLanded] = useState<HuntCard | null>(null);
  const reelBox = useRef<HTMLDivElement>(null);
  const spinTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(spinTimer.current), []);
  const target = useMemo(() => quickSpinCard(h, run), [h, run]);
  const strip = useMemo(() => [...reelFiller(h, 14, run.seed + run.squad.length), target], [h, run.seed, run.squad.length, target]);
  const spin = () => {
    if (spinning) return;
    setSpinning(true);
    const reduce = (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion')) || document.documentElement.classList.contains('lite');
    spinTimer.current = window.setTimeout(() => {
      setSpinning(false); setLanded(target);
      // A Star landing gets the big treatment: gold sparks and a shake.
      const star = target.rarity === 'legendary' && run.view?.colors !== false;

      if (star) shake(reelBox.current, 'big');
    }, reduce ? 50 : 1300);
  };
  const keep = () => { setLanded(null); setRun(pickPlayer(h, run)); };
  // A reroll sends the card back and spins this spot again (once the new card is ready).
  const respin = useRef(false);
  useEffect(() => { if (respin.current) { respin.current = false; spin(); } }, [run.spinSalt]); // eslint-disable-line react-hooks/exhaustive-deps
  const reroll = () => { respin.current = true; setLanded(null); setRun(rerollSpin(run)); };
  return <section className="p820-draft">
    <div className="p820-stage">
      <span className="pixel-eyebrow">{run.from === 'hunt' ? `YOUR HUNT SQUAD + BENCH SPIN ${run.squad.length - 5} OF ${SQUAD - 6}` : `SPIN ${run.squad.length + 1} OF ${SQUAD}`}</span>
      <h2>{QUICK_SLOT_LABEL[slot]} <LuckChip luck={run.luck} /></h2>
      <div ref={reelBox} className={`p820-reel ${spinning ? 'spinning' : ''} ${landed ? 'landed' : ''} ${landed?.rarity === 'legendary' && run.view?.colors !== false ? 'legendary-reveal' : ''}`} aria-live="polite">
        {landed ? <><CardTile c={landed} hide={!ratingsShown(run)} /><RevealSparks rarity={landed.rarity} active={run.view?.colors !== false} /></>
          : <div className="p820-reel-strip" style={{ transform: spinning ? `translateY(-${(strip.length - 1) * 64}px)` : 'translateY(0)' }}>{strip.map((c, i) => <div key={i} className="p820-reel-row"><b>{c.name}</b><small>{seasonLabel(c.end)} {c.team}</small><span>{ratingsShown(run) ? c.ovr : HIDDEN}</span></div>)}</div>}
      </div>
      {landed?.rarity === 'legendary' && run.view?.colors !== false && <span className="legendary-pull" role="status">★ LEGENDARY PULL ★</span>}
      {run.lucky && !landed && <p className="p820-lucky-on"><PixelIcon name="star" size={12} /> Lucky spin: this reel lands on a Great or a Star{starCapReached(h, run) ? ' (a Great: you have your three Stars)' : ''}.</p>}
      {landed ? <div className="p820-spin-actions">
          <button className="primary p820-big" onClick={keep}>{run.squad.length + 1 >= SQUAD ? (run.coach ? 'Keep and start the season' : 'Keep and spin the coach') : 'Keep and spin again'}</button>
          <button onClick={reroll} disabled={spinsLeft(run) < 1} title="Send this card back and spin this spot again"><PixelIcon name="shuffle" size={14} /> Reroll ({spinsLeft(run)} left)</button>
        </div>
        : <div className="p820-spin-actions">
          <button className="primary p820-big" onClick={spin} disabled={spinning}>{spinning ? 'Spinning…' : run.lucky ? 'LUCKY SPIN' : 'SPIN'}</button>
          {!run.lucky && <button onClick={() => setRun(luckySpin(h, run))} disabled={spinning || luckyLeft(run) < 1} title="The next spin lands on a Great or a Star"><PixelIcon name="star" size={14} /> Use a lucky spin ({luckyLeft(run)} left)</button>}
        </div>}
      <StarterCourt h={h} run={run} fixedSlots={run.from !== 'hunt'} />
    </div>
    <SquadPanel h={h} run={run} />
  </section>;
}

// ---------------------------------------------------------------- Franchise Spin

function FranchiseDraft({ h, run, setRun }: { h: NbaHistory; run: PerfectRun; setRun: (r: PerfectRun) => void }) {
  const roll = run.roll!;
  const era = eraById(roll.eraId);
  const name = franchiseName(h, roll.franchise);
  const col = teamColors(roll.franchise);
  const rollKey = `${roll.franchise}|${roll.eraId}|${run.rolls}`;
  // The reels land, then the players show: revealed once the reels for this roll have stopped.
  const [landedKey, setLandedKey] = useState('');
  const revealed = landedKey === rollKey;
  const audio = useRef<CourtAudio | null>(null);
  const reels = useMemo<Reel[]>(() => {
    const abbrsAll = [...franchiseIndex(h).names.keys()].map(f => franchiseAbbr(h, f));
    return [
      { label: 'Franchise', values: abbrsAll, landing: franchiseAbbr(h, roll.franchise), color: brightest(col.primary, col.secondary), sub: name },
      { label: 'Era', values: ROLL_ERAS.map(e => eraShort(e.id)), landing: eraShort(roll.eraId), color: '#b983ff', sub: `${era.from}-${era.to}` },
    ];
  }, [h, roll.franchise, roll.eraId, col.primary, col.secondary, name, era.from, era.to]);
  const tick = () => { if (!readSound()) return; try { audio.current ??= new CourtAudio(); audio.current.dribble(); } catch { /* no audio */ } };
  // Listed by name, not by rating, so the order gives nothing away.
  const players = [...rollPool(h, run, roll)].sort((a, b) => a.name.localeCompare(b.name));
  return <section className="p820-draft">
    <div className="p820-stage">
      <span className="pixel-eyebrow">PICK {run.squad.length + 1} OF {SQUAD} · {run.squad.length < STARTERS ? `STARTER ${run.squad.length + 1} OF ${STARTERS}` : 'BENCH'} · ONE PLAYER PER SPIN</span>
      <SlotReels reels={reels} rollKey={rollKey} onTick={tick} onLanded={() => { setLandedKey(rollKey); if (readSound()) { try { audio.current?.swish(); } catch { /* no audio */ } } }} />
      <StarterCourt h={h} run={run} />
      <div className="p820-tools">
        <button onClick={() => setRun(rerollTeam(h, run))} disabled={!revealed || rollRerollsLeft(run, 'team') < 1}><PixelIcon name="trade" size={14} /> Team reroll ({rollRerollsLeft(run, 'team')}{run.rerolls.roll != null ? ' left' : ''})</button>
        <button onClick={() => setRun(rerollEra(h, run))} disabled={!revealed || rollRerollsLeft(run, 'era') < 1}><PixelIcon name="calendar" size={14} /> Era reroll ({rollRerollsLeft(run, 'era')}{run.rerolls.roll != null ? ' left' : ''})</button>
        <button onClick={() => setRun(luckySpin(h, run))} disabled={!revealed || luckyLeft(run) < 1} title="A new franchise and era with a Great or a Star waiting"><PixelIcon name="shuffle" size={14} /> Lucky roll ({luckyLeft(run)})</button>
        <button className={run.prime ? 'on' : ''} onClick={() => setRun(applyPrime(run))} disabled={!revealed || run.rerolls.prime < 1} title="This spin's players at the best season of their whole career"><PixelIcon name="star" size={14} /> {run.prime ? 'Absolute Prime ON' : `Absolute Prime (${run.rerolls.prime})`}</button>
      </div>
      {run.rerolls.roll != null && <p className="hint-text p820-tools-note">Team and era rerolls share {run.rerolls.roll} left.</p>}
      {revealed && <>
        <p className="hint-text">{run.prime ? 'Absolute Prime: everyone at the best season of his career.' : `Each player at his best season with the ${name} in ${era.label.toLowerCase()}.`} {run.squad.length < STARTERS ? 'Pick your next starter.' : 'Pick a bench player.'}</p>
        <div className="p820-pool fx-pop">{players.map(c => <CardTile key={c.id} c={c} prime={run.prime} hide={!ratingsShown(run)} onPick={() => setRun(pickPlayer(h, run, c.id))} />)}</div>
      </>}
    </div>
    <SquadPanel h={h} run={run} />
  </section>;
}

/** The brighter of a team's two colours (dark ones vanish on the reel frame); orange when both are dark. */
function brightest(...cs: string[]): string {
  const lum = (c: string) => { const m = /^#?([0-9a-f]{6})$/i.exec(c); if (!m) return 0; const n = parseInt(m[1], 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  const best = [...cs].sort((a, b) => lum(b) - lum(a))[0];
  return best && lum(best) >= 0.35 ? best : '#f47b20';
}

/** Your starting five on the court: each starter at the spot that fits him, the next open spot pulsing. */
function StarterCourt({ h, run, fixedSlots }: { h: NbaHistory; run: PerfectRun; fixedSlots?: boolean }) {
  const pool = cardPool(h);
  const starters = run.squad.slice(0, STARTERS).map(id => pool.byId.get(id)).filter((c): c is HuntCard => !!c)
    .map((c): LineupPlayer => { const tc = teamColors(c.team); return { id: c.id, name: nameIn(run, c), pos: c.pos, colors: [tc.primary, tc.secondary], sub: `${seasonLabel(c.end)} ${c.team}`, hot: c.rarity === 'legendary' && run.view?.colors !== false }; });
  // Quick Spin fills PG, SG, SF, PF, C in order; the other drafts place each starter where he fits.
  const placed = fixedSlots ? FIVE_SPOTS.map((_, i) => starters[i]) : assignToSpots(starters, FIVE_SPOTS);
  const next = run.squad.length < STARTERS ? (fixedSlots ? run.squad.length : placed.findIndex(p => !p)) : undefined;
  return <div className="p820-court">
    <h3 className="hunt-subhead">Starting five <small>{Math.min(STARTERS, run.squad.length)}/{STARTERS}{run.squad.length >= STARTERS ? ` · bench ${run.squad.length - STARTERS}/${SQUAD - STARTERS}` : ''}</small></h3>
    <CourtLineup players={placed} active={next} />
  </div>;
}

// ---------------------------------------------------------------- Category Roll and Slot Spin

const TIER_CLASS: Record<string, string> = { S: 'tier-s', A: 'tier-a', B: 'tier-b', C: 'tier-c', D: 'tier-d' };
const PAGE = 48;

function TierBadge({ c }: { c: CategoryInfo }) {
  return <span className={`p820-tier ${TIER_CLASS[c.tier]}`} title={`${TIER_LABEL[c.tier]} category: score ×${TIER_MULTIPLIER[c.tier]}`}><b>{c.tier}</b><small>{TIER_LABEL[c.tier]} · ×{TIER_MULTIPLIER[c.tier]}</small></span>;
}

const SOUND_KEY = 'cv-p820-sound';
const readSound = () => { try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch { return true; } };

/** The roll: category cards scroll past, slow down and land (with a tick each card, a swish, and a roar for S tier). */
function useCategoryReel(all: CategoryInfo[], landing: CategoryInfo, rollKey: string, sound: boolean) {
  const [face, setFace] = useState<CategoryInfo[]>([landing]);
  const [landed, setLanded] = useState(false);
  const audio = useRef<CourtAudio | null>(null);
  useEffect(() => {
    setLanded(false);
    const reduce = (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion'));
    if (reduce) { setFace([landing]); setLanded(true); return; }
    if (sound) { try { audio.current ??= new CourtAudio(); } catch { audio.current = null; } }
    let n = 0, delay = 45, t = 0;
    const steps = 16;
    const tick = () => {
      n++;
      const pick = (k: number) => all[(n * 7 + k * 31 + landing.name.length) % all.length];
      setFace(n >= steps ? [landing] : [pick(0), pick(1), pick(2)]);
      if (sound) audio.current?.dribble();
      if (n >= steps) {
        setLanded(true);
        if (sound) { audio.current?.swish(); if (landing.tier === 'S') audio.current?.cheer(true); }
        return;
      }
      delay *= 1.17;
      t = window.setTimeout(tick, delay);
    };
    t = window.setTimeout(tick, delay);
    return () => window.clearTimeout(t);
  }, [rollKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return { face, landed };
}

/** The shot clock: seconds left on this pick (resets every pick), calling `onExpire` at zero. */
function useShotClock(on: boolean, key: string, onExpire: () => void) {
  const [left, setLeft] = useState(SHOT_CLOCK);
  const expire = useRef(onExpire);
  useEffect(() => { expire.current = onExpire; });
  useEffect(() => {
    if (!on) return;
    setLeft(SHOT_CLOCK);
    const started = Date.now();
    const t = window.setInterval(() => {
      const l = Math.max(0, SHOT_CLOCK - (Date.now() - started) / 1000);
      setLeft(l);
      if (l <= 0) { window.clearInterval(t); expire.current(); }
    }, 100);
    return () => window.clearInterval(t);
  }, [on, key]);
  return left;
}

function CategoryDraft({ h, run, setRun }: { h: NbaHistory; run: PerfectRun; setRun: (r: PerfectRun) => void }) {
  const cat = run.cat ? categoryById(h, run.cat) : undefined;
  const all = useMemo(() => categories(h), [h]);
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [sound, setSound] = useState(readSound);
  const rollKey = `${run.cat}|${run.rolls}`;
  const { face, landed: revealed } = useCategoryReel(all, cat ?? all[0], rollKey, sound);
  useEffect(() => { setQ(''); setShown(PAGE); }, [rollKey]);
  const clock = !!run.catOpts?.clock && revealed;
  const left = useShotClock(clock, `${rollKey}|${run.squad.length}`, () => setRun(autoPick(h, run)));
  if (!cat) return null;
  const starters = run.squad.length < STARTERS;
  const picksLeft = picksFromCategory(run);
  const needle = q.trim().toLowerCase();
  // A to Z by last name, so the order gives nothing away.
  const surname = (n: string) => n.split(' ').slice(1).join(' ') || n;
  const pool = categoryPool(h, run).filter(c => !needle || c.name.toLowerCase().includes(needle)).sort((a, b) => surname(a.name).localeCompare(surname(b.name)) || a.name.localeCompare(b.name));
  const startPos = run.squad.slice(0, STARTERS).map(id => cardPool(h).byId.get(id)!.pos);
  const hasGuard = startPos.some(p => ['PG', 'SG', 'G'].includes(p)), hasBig = startPos.some(p => ['PF', 'C'].includes(p));
  const locked = categoryLocked(run);
  const label = run.mode === 'slots' ? `SPOT ${run.squad.length + 1} OF ${SQUAD} · ${starters ? 'STARTER' : 'BENCH'} · ONE PLAYER`
    : starters ? `YOUR STARTING FIVE · PICK ${run.squad.length + 1} OF ${STARTERS}` : `YOUR BENCH · PICK ${run.squad.length - STARTERS + 1} OF ${SQUAD - STARTERS}`;
  const toggleSound = () => { const v = !sound; setSound(v); try { localStorage.setItem(SOUND_KEY, v ? 'on' : 'off'); } catch { /* storage blocked */ } };
  return <section className="p820-draft">
    <div className="p820-stage">
      <span className="pixel-eyebrow">{label}</span>
      <div className={`p820-catreel ${revealed ? 'landed' : 'rolling'}`} aria-live="polite">
        {revealed ? <div className={`p820-catroll revealed ${TIER_CLASS[cat.tier]} ${cat.tier === 'S' ? 'p820-flash' : ''}`}>
          <span className="p820-cat-group">{cat.group === 'Mixed' ? 'MIXED · TWO AT ONCE' : cat.group.toUpperCase()}</span>
          <span className="p820-cat-name">{cat.name}</span>
          <span className="p820-cat-blurb">{cat.blurb} · {cat.size} players</span>
          <span className="p820-cat-when">{cat.prime ? 'Every player at his prime' : 'Each player at his best season that fits'}</span>
          <TierBadge c={cat} />
        </div> : <div className="p820-catreel-strip">{face.map((c, i) => <div key={i} className={`p820-catroll mini ${TIER_CLASS[c.tier]} ${i === 1 || face.length === 1 ? 'mid' : ''}`}><span className="p820-cat-group">{c.group.toUpperCase()}</span><span className="p820-cat-name">{c.name}</span></div>)}</div>}
      </div>
      <div className="p820-tools">
        <button onClick={() => setRun(rerollCategory(h, run))} disabled={!revealed || locked || (run.rerolls.roll ?? 0) < 1} title="Send this category back and roll another"><PixelIcon name="shuffle" size={14} /> Reroll category ({run.rerolls.roll ?? 0} left)</button>
        <button onClick={() => setRun(luckySpin(h, run))} disabled={!revealed || locked || luckyLeft(run) < 1} title="A new category from the S or A tier"><PixelIcon name="star" size={14} /> Lucky roll ({luckyLeft(run)})</button>
        <button onClick={toggleSound} aria-pressed={sound} title="Roll sounds">{sound ? 'Sound on' : 'Sound off'}</button>
      </div>
      {locked && <Tip>This week's category is the same for everyone: your five starters come from it. Rerolls open up for the bench.</Tip>}
      {revealed && <>
        {clock && <div className={`p820-clock ${left < 3 ? 'low' : ''}`} role="timer" aria-label={`${Math.ceil(left)} seconds to pick`}><span style={{ width: `${(left / SHOT_CLOCK) * 100}%` }} /><b>{Math.ceil(left)}</b></div>}
        <p className="hint-text">{run.mode === 'slots' ? 'Take one player from this category.' : `Take any ${picksLeft} more from this category${starters ? ' for your starting five' : ' for your bench'}.`} No numbers here: pick on what you know.{run.catOpts?.tips ? ' Your scout adds a word on each player.' : ''}{starters && run.squad.length >= 3 && (!hasGuard || !hasBig) ? ` Your starters have no ${!hasGuard ? 'guard' : 'big man'} yet.` : ''}</p>
        <input className="year-input p820-search" value={q} onChange={e => { setQ(e.target.value); setShown(PAGE); }} placeholder={`Search ${cat.size} players`} aria-label="Search this category" />
        <div className="p820-pool">{pool.slice(0, shown).map(c => <CardTile key={c.id} c={c} bare tip={run.catOpts?.tips ? scoutTag(h, c) : undefined} onPick={() => setRun(pickPlayer(h, run, c.id))} />)}</div>
        {pool.length > shown && <button className="link-button" onClick={() => setShown(n => n + PAGE * 2)}>Show more ({pool.length - shown} left)</button>}
        {!pool.length && <p className="empty-state">Nobody by that name in this category.</p>}
      </>}
      <StarterCourt h={h} run={run} />
    </div>
    <SquadPanel h={h} run={run} />
  </section>;
}

/** Collections in the Category Book: the groups you can complete (a title with every one). */
const BOOK_GROUPS: { label: string; test: (id: string, c: CategoryInfo) => boolean }[] = [
  { label: 'Teams', test: (_, c) => c.group === 'Teams' },
  { label: 'Colleges', test: (_, c) => c.group === 'College' },
  { label: 'Eras', test: (_, c) => c.group === 'Eras' },
  { label: 'Awards', test: (_, c) => c.group === 'Awards' },
  { label: 'World', test: (_, c) => c.group === 'World' },
  { label: 'Teammates', test: (_, c) => c.group === 'Teammates' },
];

/** Your best season with each starting category, and how far along each collection is. */
function CategoryBook({ records }: { records: PerfectRecords }) {
  const done = Object.entries(records.categories ?? {});
  if (!done.length) return null;
  const titles = done.filter(([, x]) => x.champion).length, perfect = done.filter(([, x]) => x.l === 0).length;
  return <details className="hunt-how p820-catbook"><summary>Category Book · {done.length} played · {titles} won · {perfect} at 82-0</summary>
    <CategoryBookList entries={done} />
  </details>;
}
function CategoryBookList({ entries }: { entries: [string, { w: number; l: number; champion: boolean }][] }) {
  const [h, setH] = useState<NbaHistory | null>(null);
  useEffect(() => { let live = true; import('../../history/nbaHistoryData').then(m => m.loadNbaHistory()).then(d => { if (live) setH(d); }); return () => { live = false; }; }, []);
  if (!h) return <p className="hint-text">Loading…</p>;
  const won = new Set(entries.filter(([, x]) => x.champion).map(([id]) => id));
  const rows = entries.map(([id, x]) => ({ c: categoryById(h, id), x })).filter(r => r.c).sort((a, b) => Number(b.x.champion) - Number(a.x.champion) || b.x.w - a.x.w);
  return <>
    <ul className="p820-collections">{BOOK_GROUPS.map(g => { const list = categories(h).filter(c => g.test(c.id, c)); const n = list.filter(c => won.has(c.id)).length;
      return <li key={g.label} className={n === list.length ? 'done' : ''}><b>{g.label}</b><span className="p820-coll-bar"><i style={{ width: `${(n / Math.max(1, list.length)) * 100}%` }} /></span><small>{n}/{list.length} won</small></li>; })}</ul>
    <ul className="p820-catbook-list">{rows.map(({ c, x }) => <li key={c!.id} className={x.champion ? 'won' : ''}><span className={`p820-tier mini ${TIER_CLASS[c!.tier]}`}><b>{c!.tier}</b></span><b>{c!.name}</b><small>{x.w}-{x.l}{x.champion ? ' · champions' : ''}{x.l === 0 ? ' · 82-0' : ''}</small></li>)}</ul>
  </>;
}

/** The end of a Category Draft: how your picks measured up against the best the categories had. */
/** The report card's numbers: each pick ranked in its category, and the grade against the best five. */
function reportOf(h: NbaHistory, run: PerfectRun) {
  if (!isCategoryMode(run.mode) || !run.cats?.length) return null;
  const pool = cardPool(h);
  const rows = run.squad.map((id, i) => {
    const c = pool.byId.get(id)!, cat = categoryById(h, run.cats![i]);
    const ranked = [...(cat?.pool ?? [])].sort((a, b) => b.ovr - a.ovr);
    const rank = ranked.findIndex(x => x.playerId === c.playerId) + 1;
    return { c, cat, rank, of: ranked.length };
  });
  const starters = rows.slice(0, STARTERS);
  const best = run.mode === 'category' && run.cats[0] ? bestFive(h, run.cats[0]) : [];
  const mine = starters.reduce((n, r) => n + r.c.ovr, 0) / STARTERS;
  const top = best.length ? best.reduce((n, c) => n + c.ovr, 0) / best.length : null;
  const ratio = top ? mine / top : starters.reduce((n, r) => n + (r.rank <= 5 || r.rank / r.of <= 0.02 ? 1 : r.rank <= 15 || r.rank / r.of <= 0.1 ? 0.8 : 0.6), 0) / STARTERS;
  const grade = ratio >= 0.98 ? 'A+' : ratio >= 0.95 ? 'A' : ratio >= 0.9 ? 'B' : ratio >= 0.85 ? 'C' : ratio >= 0.8 ? 'D' : 'F';
  // By rank, or by share of the category for the big ones (#79 of 2,430 is no reach).
  const verdictOf = (rank: number, of: number) => { const q = rank / Math.max(1, of); return rank <= 3 || q <= 0.01 ? 'STEAL' : rank <= 10 || q <= 0.05 ? 'GREAT PICK' : rank <= 30 || q <= 0.2 ? 'SOLID' : 'REACH'; };
  return { rows, best, mine, top, grade, verdictOf };
}

function ReportCard({ h, run }: { h: NbaHistory; run: PerfectRun }) {
  const rep = reportOf(h, run);
  if (!rep || !run.cats) return null;
  const { rows, best, mine, top, grade, verdictOf } = rep;
  return <section className="p820-report">
    <div className="p820-report-head"><span className="p820-grade">{grade}</span><div><span className="pixel-eyebrow">DRAFT REPORT CARD</span>
      <p>{top ? `Your starting five averaged ${mine.toFixed(1)}. The best five ${run.cats[0] ? categoryById(h, run.cats[0])?.name ?? 'the category' : ''} had to offer averaged ${top.toFixed(1)}.` : 'Each pick ranked against everyone in his category.'}</p></div></div>
    <ol>{rows.map(({ c, cat, rank, of }, i) => <li key={c.id} className={`verdict-${verdictOf(rank, of).toLowerCase().replace(' ', '-')}`}>
      <span className="p820-slot">{i < STARTERS ? 'START' : 'BENCH'}</span><b>{c.name}</b><small>{seasonLabel(c.end)} · {displayRating(c.ovr)} · #{rank} of {of} in {cat?.name ?? 'the category'}</small><em>{verdictOf(rank, of)}</em></li>)}</ol>
    {best.length > 0 && <p className="hint-text">The best five: {best.map(c => `${c.name} (${displayRating(c.ovr)})`).join(', ')}.</p>}
  </section>;
}

// ---------------------------------------------------------------- the coach

function CoachPick({ h, run, setRun }: { h: NbaHistory; run: PerfectRun; setRun: (r: PerfectRun) => void }) {
  const offer = (run.coachOffer ?? []).map(id => COACH_BY_ID.get(id)!).filter(Boolean);
  const [shown, setShown] = useState(run.mode !== 'quick');
  return <section className="p820-draft">
    <div className="p820-stage">
      <span className="pixel-eyebrow">LAST SPIN</span><h2>{run.mode === 'quick' ? 'Spin your coach' : 'Pick your coach'}</h2>
      {shown && (run.coachRerolls ?? 0) > 0 && <button onClick={() => setRun(rerollCoach(h, run))}>Free coach reroll ({run.coachRerolls})</button>}
      {!shown ? <button className="primary p820-big" onClick={() => setShown(true)}>SPIN THE COACH</button>
        : <div className="p820-coaches">{offer.map(x => <button key={x.id} className={`p820-coach rarity-${coachRarity(x)}`} onClick={() => setRun(pickCoach(h, run, x.id))}>
          <b>{x.name}</b><span className="p820-ovr-mini" title={ratingsShown(run) ? 'Coach bonus' : 'Coach rating hidden until the season is over'}>{ratingsShown(run) ? `${x.bonus >= 0 ? '+' : ''}${x.bonus}` : HIDDEN}</span><small>{COACH_STYLE[x.style]}</small><small className="p820-coach-eras">{coachMatchupText(x.style)}</small><i>{x.blurb}</i><em>{run.mode === 'quick' ? 'Start the season' : 'Choose'}</em></button>)}</div>}
    </div>
    <SquadPanel h={h} run={run} />
  </section>;
}

// ---------------------------------------------------------------- the season and the playoffs

/** The All-Star break: trade one of your ten for one of three players on the market (or keep the team). */
function TradePanel({ h, run, onTrade }: { h: NbaHistory; run: PerfectRun; onTrade: (outId: string | null, inId: string | null) => void }) {
  const pool = cardPool(h);
  const [inId, setIn] = useState<string | null>(null);
  const [outId, setOut] = useState<string | null>(null);
  const showOvr = run.view?.numbers ?? STANDARD_VIEW.numbers;
  const fits = inId && outId ? tradeFits(h, outId, inId) : false;
  return <div className="p820-trade" role="region" aria-label="All-Star break trade">
    <span className="pixel-eyebrow">ALL-STAR BREAK · TRADE WINDOW</span>
    <h3>One trade, then the second half</h3>
    <p className="hint-text">Pick a player on the market and one of yours to send. The new man can be at most {TRADE_UP} better than the one you give up.</p>
    <div className="p820-trade-cols">
      <div><small>ON THE MARKET</small>{run.trade!.offers.map(id => { const c = pool.byId.get(id)!; return <button key={id} className={inId === id ? 'selected' : ''} aria-pressed={inId === id} onClick={() => setIn(id)}><b>{c.name}</b> <small>{seasonLabel(c.end)} · {c.pos}{showOvr ? ` · ${displayRating(c.ovr)}` : ''}</small></button>; })}</div>
      <div><small>YOU SEND</small>{run.squad.map(id => { const c = pool.byId.get(id)!; const ok = !inId || tradeFits(h, id, inId); return <button key={id} disabled={!ok} className={outId === id ? 'selected' : ''} aria-pressed={outId === id} onClick={() => setOut(id)}><b>{c.name}</b> <small>{c.pos}{showOvr ? ` · ${displayRating(c.ovr)}` : ''}</small></button>; })}</div>
    </div>
    <div className="p820-actions"><button className="primary" disabled={!fits} onClick={() => onTrade(outId, inId)}>Make the trade</button><button onClick={() => onTrade(null, null)}>Keep the team</button></div>
  </div>;
}

function GameDot({ g, n, boss }: { g?: PerfectGame; n: number; boss: boolean }) {
  return <li className={`${g ? (g.won ? 'w' : 'l') : ''} ${boss ? 'boss' : ''}`} title={g ? `Game ${n}: ${g.won ? 'W' : 'L'} ${g.us}-${g.them}` : `Game ${n}${boss ? ' (boss)' : ''}`}>{boss && !g ? '★' : ''}</li>;
}

function Season({ h, run, setRun }: { h: NbaHistory; run: PerfectRun; setRun: (r: PerfectRun) => void }) {
  const [auto, setAuto] = useState<null | 'game' | 'season' | 'series' | 'playoffs'>(null);
  const runRef = useRef(run);
  useEffect(() => { runRef.current = run; }, [run]);
  const teams = useMemo(() => new Map(huntTeams(h).map(t => [t.id, t])), [h]);
  const s = summary(run);
  // Simulates one game per tick so the record ticks up live.
  useEffect(() => {
    if (!auto) return;
    const startSeries = run.playoffs.length;
    const t = window.setInterval(() => {
      const r = runRef.current;
      const next = playNext(h, r);
      runRef.current = next;
      setRun(next);
      const stop = auto === 'game' || next.stage === 'done' || (auto === 'season' && next.stage !== 'season') || (auto === 'series' && (next.playoffs.length !== startSeries || next.stage !== 'playoffs')) || next === r;
      if (stop) { window.clearInterval(t); setAuto(null); }
    }, auto === 'game' ? 0 : 45);
    return () => window.clearInterval(t);
  }, [auto]); // eslint-disable-line react-hooks/exhaustive-deps
  const last = run.stage === 'playoffs' ? run.playoffs.flatMap(x => x.games).at(-1) : run.games.at(-1);
  const nextOpp = run.stage === 'season' ? teams.get(run.schedule[run.games.length]) : teams.get(run.playoffs.at(-1)?.opp ?? '');
  const nextBoss = run.stage === 'season' && run.bosses.includes(run.games.length) ? (run.whatIf?.year != null ? { tag: `Best of ${seasonLabel(nextOpp?.end ?? 0)}` } : BOSS_TEAMS.find(b => b.id === run.schedule[run.games.length])) : undefined;
  const alive = s.l === 0 && run.games.length > 0;
  return <section className="p820-season">
    <div className="p820-scoreboard">
      <div className={`p820-record ${alive ? 'alive' : s.l ? 'broken' : ''}`}><span>{s.w}-{s.l}</span><small>{run.stage === 'season' ? `${run.games.length}/${SEASON_GAMES} games` : `Regular season · playoffs ${s.pw}-${s.pl}`}</small></div>
      <div className="p820-status">{alive ? <b className="p820-alive">82-0 STILL ALIVE · {s.w} STRAIGHT</b> : s.firstLoss != null ? <b className="p820-broken">Perfect run ended in game {s.firstLoss + 1}{(() => { const g = run.games[s.firstLoss!]; const t = teams.get(g.opp); return t ? ` (${g.us}-${g.them} vs ${teamLabel(t)})` : ''; })()}</b> : <b>Tip-off</b>}
        <small>Score {s.score.toLocaleString()} · bosses {s.bossWins}/{s.bosses}</small></div>
    </div>
    <ol className="p820-dots" aria-label="Season results">{Array.from({ length: SEASON_GAMES }, (_, i) => <GameDot key={i} n={i + 1} g={run.games[i]} boss={run.bosses.includes(i)} />)}</ol>
    {run.stage === 'playoffs' && <div className="p820-bracket">{ROUND_NAMES.map((name, i) => { const ser = run.playoffs[i]; const t = ser ? teams.get(ser.opp) : undefined; const w = ser?.games.filter(g => g.won).length ?? 0, l = (ser?.games.length ?? 0) - w;
      return <div key={i} className={`p820-series ${ser ? (w >= WINS_NEEDED ? 'won' : l >= WINS_NEEDED ? 'lost' : 'on') : 'later'}`}><small>{name}</small><b>{t ? teamLabel(t) : 'TBD'}</b>{t && <span>{w}-{l} · {t.w}-{t.l} in {seasonLabel(t.end)}</span>}</div>; })}</div>}
    <div className="p820-next">
      {nextOpp && <p>Next: <b>{teamLabel(nextOpp)}</b> ({nextOpp.w}-{nextOpp.l}{nextOpp.champion ? ', champions' : ''}){nextBoss && <em className="p820-boss-tag">BOSS · {nextBoss.tag}</em>}
        {(() => { const m = coachMatchup(run.coach ? COACH_BY_ID.get(run.coach)?.style : undefined, eraOf(nextOpp.end).id); return m ? <em className={`p820-matchup ${m > 0 ? 'good' : 'bad'}`}>Coach vs {eraOf(nextOpp.end).label.replace(/^The /, '')}: {m > 0 ? '+' : ''}{m}</em> : null; })()}
        {streakPressure(run) > 0 && <em className="p820-pressure">Streak pressure +{streakPressure(run)}</em>}</p>}
      {last && <p className="hint-text">Last game: {last.won ? 'W' : 'L'} {last.us}-{last.them} vs {teams.get(last.opp) ? teamLabel(teams.get(last.opp)!) : last.opp} · top scorer {last.top}</p>}
      <div className="p820-actions">
        <button onClick={() => setAuto('game')} disabled={!!auto}>Play next game</button>
        {run.stage === 'season' ? <button className="primary" onClick={() => setAuto('season')} disabled={!!auto}>{auto === 'season' ? 'Simming…' : 'Sim the season'}</button>
          : <><button onClick={() => setAuto('series')} disabled={!!auto}>Sim this series</button><button className="primary" onClick={() => setAuto('playoffs')} disabled={!!auto}>{auto === 'playoffs' ? 'Simming…' : 'Sim the playoffs'}</button></>}
        {auto && <button onClick={() => setAuto(null)}>Pause</button>}
      </div>
    </div>
    {tradePending(run) && <TradePanel h={h} run={run} onTrade={(o, i) => setRun(makeTrade(h, run, o, i))} />}
    {run.trade?.made && <p className="hint-text">All-Star break trade: {cardPool(h).byId.get(run.trade.made.out)?.name} for {cardPool(h).byId.get(run.trade.made.in)?.name}.</p>}
    {Object.keys(run.injured ?? {}).length > 0 && <p className="p820-injuries"><PixelIcon name="warning" size={14} /> Out: {Object.entries(run.injured!).map(([id, g]) => `${cardPool(h).byId.get(id)?.name ?? id} (${g} game${g === 1 ? '' : 's'})`).join(' · ')}</p>}
    <LineupPanel h={h} run={run} setRun={setRun} locked={!!auto} />
    {run.stage === 'playoffs' && run.playoffLines ? <RunStatsTable lines={run.playoffLines} title="Playoff stats" /> : <RunStatsTable lines={run.lines} title="Season stats" note={`${run.games.length} game${run.games.length === 1 ? '' : 's'}`} />}
  </section>;
}

// ---------------------------------------------------------------- your lineup

/** Your rotation: tap a player, then another, to swap them. The first five start; the bench plays in order. */
function LineupPanel({ h, run, setRun, locked }: { h: NbaHistory; run: PerfectRun; setRun: (r: PerfectRun) => void; locked: boolean }) {
  const pool = cardPool(h);
  const custom = lineupOf(run);
  const order = custom ?? run.squad;
  const preview = (custom ?? [...run.squad].sort((a, b) => (pool.byId.get(b)?.ovr ?? 0) - (pool.byId.get(a)?.ovr ?? 0))).flatMap(id => {
    const c = pool.byId.get(id); if (!c) return [];
    const kit = teamColors(c.team);
    return [{ id, name: nameIn(run, c), pos: c.pos, colors: [kit.primary, kit.secondary] as [string, string], sub: `${ratingsShown(run) ? `${displayRating(c.ovr)} OVR · ` : ''}${seasonLabel(c.end)}`, hot: c.rarity === 'legendary' && run.view?.colors !== false }];
  });
  const [picked, setPicked] = useState<string | null>(null);
  const bonds = teamBonds(h, run);
  const tap = (id: string) => {
    if (locked) return;
    if (!picked) { setPicked(id); return; }
    if (picked !== id) setRun(swapLineup(run, picked, id));
    setPicked(null);
  };
  return <aside className="p820-squad p820-lineup">
    <h3>Your rotation <small>{custom ? 'your lineup' : 'auto'}</small></h3>
    <LineupBoard title={custom ? 'Your starting five' : 'Projected starting five'} players={preview.slice(0, 5)} bench={preview.slice(5)} bonds={bonds} />
    <p className="hint-text">{custom ? 'The first five start; the bench comes in in order.' : 'Auto: your coach starts his best five every game.'} Tap a player, then another, to swap them{locked ? ' (pause the sim first)' : ''}.</p>
    <ol>{order.map((id, i) => { const c = pool.byId.get(id); if (!c) return null; return <li key={id} className={`rarity-${c.rarity} ${picked === id ? 'picked' : ''} ${custom && i === 5 ? 'p820-bench-start' : ''}`}>
      <button type="button" onClick={() => tap(id)} disabled={locked} aria-pressed={picked === id}>
        <span className="p820-slot">{custom ? (i < 5 ? 'START' : i === 5 ? '6TH' : 'BENCH') : '—'}</span>
        <b>{nameIn(run, c)}</b><small>{run.whatIf?.hybrid?.base === c.id ? 'Created player' : `${seasonLabel(c.end)} ${c.team}`} · {c.pos}{custom ? ` · ${ROTATION_MINUTES[i]} min` : ''}</small>
        <span className="p820-ovr-mini">{ratingsShown(run) ? c.ovr : HIDDEN}</span>
      </button></li>; })}</ol>
    {custom && <button className="link-button" disabled={locked} onClick={() => { setPicked(null); setRun(setLineup(run, null)); }}>Back to auto</button>}
    {ratingsShown(run) && run.coach && COACH_BY_ID.get(run.coach) && <p className="p820-rating">Coach <b>{COACH_BY_ID.get(run.coach)!.name}</b> <small>({COACH_BY_ID.get(run.coach)!.bonus >= 0 ? '+' : ''}{COACH_BY_ID.get(run.coach)!.bonus})</small></p>}
    <p className="p820-rating">Team rating <b>{ratingsShown(run) ? perfectRating(h, run) : '??'}</b> <small>{ratingsShown(run) ? '(100 = a 68-win team)' : '(revealed when the season is over)'}</small></p>
    {bonds.length > 0 && <ul className="p820-bonds">{bonds.map((b, i) => <li key={i} className={b.bonus < 0 ? 'bad' : 'good'}>{b.bonus > 0 ? '+' : ''}{b.bonus} · {b.label}</li>)}</ul>}
  </aside>;
}

// ---------------------------------------------------------------- the end

/** The run's MVP (regular season) and, with a title, the Finals MVP. */
function RunMvps({ run, h }: { run: PerfectRun; h: NbaHistory }) {
  const mvp = runMvp(run.lines, 20), s = summary(run), fmvp = s.champion ? runMvp(run.finalsLines) : null;
  if (!mvp && !fmvp) return null;
  const card = (label: string, m: NonNullable<typeof mvp>) => <MvpSpotlight name={m.name} label={label} team={run.squad.map(id => cardPool(h).byId.get(id)).find(c => matchesRunName(c, m.name))?.team}
    detail={`${perGame(m.pts, m.g)} PTS · ${perGame(m.reb, m.g)} REB · ${perGame(m.ast, m.g)} AST · ${perGame(m.min, m.g)} MIN in ${m.g} games`} />;
  return <div className="p820-mvps">{mvp && card('RUN MVP', mvp)}{fmvp && card('FINALS MVP', fmvp)}</div>;
}

/** The guest pitch: a Daily 82-0 counts for the week's board (your best day of the week); other runs get the plain pitch. */
function PerfectClaim({ run, records, score }: { run: PerfectRun; records: PerfectRecords; score: number }) {
  const id = `perfect:${run.seed}:${run.daily ?? run.mode}`;
  const week = run.daily ? perfectDayWeek(run.daily) : undefined;
  if (week && perfectRunCountsForWeek(run, week)) {
    const best = perfectWeeks(records)[week]?.score ?? score;
    return <ClaimRankCard id={id} board={{ kind: 'weekly', board: perfectWeeklyBoard('perfect', week), week }} score={best} scored={`Your Daily 82-0 scored ${best.toLocaleString()}`} where={perfectHardWeek(week) ? 'on the tougher-rules 82-0 board' : 'on the original-rules 82-0 board'} />;
  }
  return <ClaimRankCard id={id} board={{ kind: 'players' }} score={0} scored={`Your 82-0 run scored ${score.toLocaleString()}`} where="" pitchOnly />;
}

function Finished({ h, run, records, onAgain, onCareer, onShared }: { h: NbaHistory; run: PerfectRun; records: PerfectRecords; onAgain: () => void; onCareer?: (star: SquadStar) => void; onShared: (kind: NextRun) => void }) {
  const s = summary(run);
  const { look, team } = useAvatar();
  const teams = useMemo(() => new Map(huntTeams(h).map(t => [t.id, t])), [h]);
  const lastSeries = run.playoffs.at(-1);
  const report = reportOf(h, run);
  const free = isFreeMode(run.mode);
  const competitionWeek = run.daily ? perfectDayWeek(run.daily) : run.weekly;
  const boardNote = !competitionWeek ? '' : !perfectRunCountsForWeek(run, competitionWeek) ? ' · Saved to your records; these rules do not count for this week’s board.'
    : perfectHardWeek(competitionWeek) ? ' · Counts on the tougher-rules board.' : ' · Counts on the original-rules board.';
  const frame = free ? null : s.perfectSeason && s.perfectPlayoffs ? 'perfectGold' : s.perfectSeason ? 'undefeated' : null;
  return <section className="p820-done">
    <div className={`p820-final result-hero fx-pop ${s.champion ? 'champ fx-shine' : ''}`}>
      <ResultCrest celebrateWin={s.champion} label="COURT VISION · 82-0 CHALLENGE" />
      <span className="pixel-eyebrow">{s.champion ? 'CHAMPIONS' : `OUT IN THE ${ROUND_NAMES[lastSeries?.round ?? 0].toUpperCase()}`}</span>
      <div className="p820-final-record"><span className="result-record-line"><ResultCount value={s.w} />–<ResultCount value={s.l} /></span><small>playoffs <ResultCount value={s.pw} />–<ResultCount value={s.pl} /></small></div>
      <p>{verdict(s)}</p>
      {frame && <div className="p820-reward"><FramedAvatar look={look} team={team} frame={frame} size={96} /><span><b>{frame === 'perfectGold' ? 'Perfection' : 'Undefeated'}</b> title and profile frame unlocked. Equip them in your Player Profile.</span></div>}
      {!s.champion && lastSeries && teams.get(lastSeries.opp) && <p className="hint-text">Knocked out by the {teamLabel(teams.get(lastSeries.opp)!)} (their rating {teamRating(h, teams.get(lastSeries.opp)!)}).</p>}
    </div>
    <RunMvps run={run} h={h} />
    {!run.weekly && !isFreeMode(run.mode) && <DuelPanel setup={{ m: 'perfect', s: run.seed, pm: run.mode, diff: run.level, vw: run.view, co: run.catOpts, cc: run.custom, harderOpponents: run.harderOpponents }} duel={run.duel}
      mine={{ score: s.score, won: s.champion, line: `${s.w}-${s.l} · playoffs ${s.pw}-${s.pl}${s.champion ? ' · champions' : ''}` }} />}
    {free ? <p className="hint-text p820-unranked">{run.mode === 'fun' ? 'A Fun run' : 'A What If run'}: just for fun, so it doesn't count for records, leaderboards or rewards.</p>
      : <><RelicReward rewardKey={perfectRewardKey(run)} />
        <PerfectClaim run={run} records={records} score={s.score} /></>}
    <NextStep h={h} run={run} records={records} onCareer={onCareer} onShared={onShared} />
    <ReportCard h={h} run={run} />
    <table className="p820-score"><tbody>
      <tr><td>Wins ({s.w} × {SCORE.win} + margins)</td><td>{run.games.filter(g => g.won).reduce((n, g) => n + SCORE.win + Math.min(SCORE.marginCap, g.us - g.them), 0).toLocaleString()}</td></tr>
      <tr><td>Bosses beaten ({s.bossWins}/{s.bosses})</td><td>{(s.bossWins * SCORE.boss).toLocaleString()}</td></tr>
      <tr><td>Playoff wins and sweeps</td><td>{(s.pw * SCORE.playoffWin + run.playoffs.filter(x => x.games.length === WINS_NEEDED && x.games.every(g => g.won)).length * SCORE.sweep).toLocaleString()}</td></tr>
      {s.champion && <tr><td>Title</td><td>{SCORE.title.toLocaleString()}</td></tr>}
      {s.perfectSeason && <tr><td>82-0</td><td>{SCORE.perfectSeason.toLocaleString()}</td></tr>}
      {s.perfectPlayoffs && <tr><td>16-0</td><td>{SCORE.perfectPlayoffs.toLocaleString()}</td></tr>}
      {isCategoryMode(run.mode) && <tr><td>Categories ({[...new Set(run.cats ?? [])].map(id => categoryById(h, id)?.name).filter(Boolean).slice(0, 3).join(', ')}{(new Set(run.cats ?? [])).size > 3 ? '…' : ''})</td><td>×{categoryMultiplier(run)}</td></tr>}
      {s.multiplier !== 1 && <tr><td>{isCategoryMode(run.mode) ? 'Total multiplier' : 'Challenge'} ({LEVEL_NAME[run.level ?? 'pro']}{run.view?.numbers ? ', ratings shown' : ''}{run.view && !run.view.colors ? ', colours hidden' : ''})</td><td>×{s.multiplier}</td></tr>}
      <tr className="total"><td>Score</td><td><ResultCount value={s.score} /></td></tr>
    </tbody></table>
    <BestComparison current={s.score} best={records.best?.score} />
    <p className="hint-text">Best ever: {records.best ? `${records.best.w}-${records.best.l}, ${records.best.score.toLocaleString()} points` : '—'} · {records.titles} title{records.titles === 1 ? '' : 's'} · {records.perfectSeasons} perfect season{records.perfectSeasons === 1 ? '' : 's'}{boardNote}</p>
    <SquadPanel h={h} run={run} />
    <RunStatsTable lines={run.lines} title="Regular season stats" />
    <RunStatsTable lines={run.playoffLines} title="Playoff stats" />
    <RunHighs highs={run.highs} mode="perfect" />
    <div className="p820-actions p820-end-actions"><button className="primary p820-big" onClick={onAgain}>Play again</button>
      <ShareCardButton tall fileName="82-0-challenge.png" label="Share card" text={`I went ${s.w}-${s.l}${s.champion ? ' and won the title' : ''} in the 82-0 Challenge${run.mode === 'category' && run.cats?.[0] ? ` with a starting five of ${categoryById(h, run.cats[0])?.name ?? 'one category'}` : ''}${run.whatIf ? ` (${whatIfTitle(h, run.whatIf, id => (teams.get(id) ? teamLabel(teams.get(id)!) : id))})` : ''} (score ${s.score.toLocaleString()}). Can you go 82-0?`} spec={{
        kicker: `82-0 Challenge · ${run.mode === 'category' && run.cats?.[0] ? categoryById(h, run.cats[0])?.name ?? MODE_INFO[run.mode].name : MODE_INFO[run.mode].name}${run.daily ? ` · Daily ${run.daily}` : run.from === 'hunt' ? ' · Hunt squad' : ''}`,
        title: `${s.w}-${s.l}`,
        subtitle: `${s.champion ? 'Champions' : `Out in the ${ROUND_NAMES[lastSeries?.round ?? 0].toLowerCase()}`} · playoffs ${s.pw}-${s.pl} · score ${s.score.toLocaleString()}`,
        badge: s.perfectSeason && s.perfectPlayoffs ? 'PERFECTION · 98-0' : s.perfectSeason ? 'UNDEFEATED · 82-0' : report ? `DRAFT GRADE ${report.grade}${run.tiers?.[0] ? ` · TIER ${run.tiers[0]} CATEGORY` : ''}` : s.bossWins === s.bosses && s.bosses > 0 ? 'EVERY BOSS BEATEN' : undefined,
        stats: [{ label: 'Record', value: `${s.w}-${s.l}` }, { label: 'Playoffs', value: `${s.pw}-${s.pl}` }, { label: 'Bosses', value: `${s.bossWins}/${s.bosses}` }, { label: 'Score', value: s.score.toLocaleString() }],
        results: run.games.map(g => ({ won: g.won, boss: g.boss })),
        lines: report ? [...(() => { const m = runMvp(run.lines, 20); return m ? [`Run MVP: ${m.name} ${perGame(m.pts, m.g)} PPG`] : []; })(), ...report.rows.slice(0, STARTERS).map(r => `${r.c.name} · #${r.rank} of ${r.of} · ${report.verdictOf(r.rank, r.of)}`)] : [...(() => { const m = runMvp(run.lines, 20); return m ? [`Run MVP: ${m.name} ${perGame(m.pts, m.g)} PPG`] : []; })(), ...[...run.squad].map(id => cardPool(h).byId.get(id)!).sort((a, b) => b.ovr - a.ovr).map(c => `${c.name} ${seasonLabel(c.end)} · ${displayRating(c.ovr)}`)],
        spotlight: (() => { const m = runMvp(run.lines, 20); return m ? { label: 'RUN MVP', name: m.name } : undefined; })(),
        avatar: (() => { const m = runMvp(run.lines, 20), cards = run.squad.map(id => cardPool(h).byId.get(id)!); const top = (m ? cards.find(c => matchesRunName(c, m.name)) : undefined) ?? [...cards].sort((a, b) => b.ovr - a.ovr)[0]; return top ? { playerId: top.name, primary: teamColors(top.team).primary, secondary: teamColors(top.team).secondary } : undefined; })(),
        accent: s.perfectSeason ? 'gold' : s.champion ? 'green' : 'orange',
      }} /></div>
  </section>;
}
