import { useCallback, useEffect, useRef, useState } from 'react';
import { track, trackOnce } from '../../analytics/track';
import { assistantWeek } from '../../college/recruiting';
import { closePortal, closeSigning, contractDone, decideTalks, nextSeason, openTalks, resultOf, review } from '../../college/offseason';
import { cupOpponent, cupRound, CUP_ROUND, finishCup, nextGames, placeOf, playCupRound, playRound, playWeeks, seasonLabel, stillIn, weekNumber, type Played } from '../../college/season';
import { school } from '../../college/schools';
import { endRun, loadRuns, saveRun } from '../../college/storage';
import type { CollegeRun } from '../../college/types';
import { getAccount } from '../../cloud/account';
import { localName } from '../../profile/profile';
import { payXp } from '../../profile/xpPay';
import { careerSpins, rewardRun } from '../../relics/rewards';
import { noteHolidayFinish } from '../../retention/holiday';
import { noteWeekPoints, noteWeekRun } from '../../retention/weekLog';
import { CAREER_SEASON_POINTS } from '../../retention/weekPoints';
import { SectionLinks } from '../menu/SectionLinks';
import { MenuScreen } from '../menu/MenuScreen';
import { PageBanner } from '../page/PageBanner';
import { PixelIcon } from '../PixelIcon';
import { useConfirmation } from '../useConfirmation';
import { CollegeStart } from './CollegeStart';
import { DraftNight } from './DraftNight';
import { HallTab } from './HallTab';
import { Portal, Review, rewardKey, SigningDay, Talks } from './Offseason';
import { RecruitBoard } from './RecruitBoard';
import { SeasonTab, type LastGame } from './SeasonTab';
import { TeamTab } from './TeamTab';
import { ordinal } from './parts';
import './college.css';

type Tab = 'season' | 'recruits' | 'team' | 'hall';
const SCENE: Record<CollegeRun['stage'], string> = { season: 'campus', tournament: 'march', leaving: 'office', signing: 'signing', portal: 'lockers', draft: 'draft', review: 'office' };

/** Your profile's name, until you type another. */
const myName = () => { const name = getAccount().profile?.username ?? localName(); return name === 'You' ? 'Coach' : name; };

/** College Coach (src/college): pick a school, recruit, win in March, send your best to the pros. No ads here. */
export function CollegeCoach({ onExit, flush }: { onExit: () => void; /** Writes an open Franchise to its save before a class is sent to it. */ flush?: () => Promise<unknown> }) {
  const [runs, setRuns] = useState(loadRuns), [run, setRun] = useState<CollegeRun | null>(null), [tab, setTab] = useState<Tab>('season'), [last, setLast] = useState<LastGame | null>(null);
  const [busy, setBusy] = useState<string | null>(null), [full, setFull] = useState(false), [signing, setSigning] = useState(false), { ask, confirmation } = useConfirmation(), live = useRef(true), top = useRef<HTMLDivElement>(null);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  // A sync can bring the same run from your other device, further on.
  useEffect(() => {
    const on = () => { const all = loadRuns(); setRuns(all); setRun(now => { const other = now && all.find(r => r.id === now.id); return other && other.n > now.n ? other : now; }); };
    window.addEventListener('courtvision:progress', on);
    return () => window.removeEventListener('courtvision:progress', on);
  }, []);

  const keep = useCallback((next: CollegeRun) => { setRun(next); setFull(!saveRun(next)); }, []);
  const go = (next: CollegeRun, to?: Tab) => { keep(next); if (to) setTab(to); if (next.stage !== run?.stage) { setTab(to ?? 'season'); setLast(null); top.current?.scrollIntoView?.({ block: 'start' }); } };
  const played = (r: Played, label: string) => {
    const g = r.run.games.at(-1);
    keep(r.run);
    setLast(r.game && g ? { result: r.game, at: g[0], us: g[1], them: g[2], label } : null);
    payXp('college', r.run.level);
    setTab('season'); top.current?.scrollIntoView?.({ block: 'start' });
  };
  const start = (next: CollegeRun) => { track('mode_start', { mode: 'college', level: next.level }); setLast(null); setTab('season'); keep(next); };
  const leave = () => { setRun(null); setRuns(loadRuns()); setLast(null); };
  const retire = (r: CollegeRun) => ask({ title: 'Retire from coaching?', description: `Coach ${r.coach} stops for good. ${r.history.length ? 'The record stays in your hall of coaches.' : 'This run is deleted.'}`, confirmLabel: 'Retire', destructive: true, onConfirm: () => { endRun(r); leave(); } });

  /** The rest of the regular season, a week at a time so the page keeps moving. */
  const toCup = (r: CollegeRun) => {
    if (!live.current) return;
    if (r.stage !== 'season') { setBusy(null); played({ run: r }, ''); return; }
    setBusy(`Week ${weekNumber(r)} of 15`);
    window.setTimeout(() => { const next = playWeeks(assistantWeek(r), 'week').run; saveRun(next); toCup({ ...next, news: [...r.news, ...next.news].slice(-10) }); }, 0);
  };
  /** The season is judged: weekly points, and a finished contract pays like any finished career. */
  const judge = (r: CollegeRun) => {
    const next = review(r), done = contractDone(next), result = resultOf(next), won = result.round === 4;
    noteWeekPoints('college', won ? CAREER_SEASON_POINTS * 2 : CAREER_SEASON_POINTS);
    if (done) {
      const w = done.rows.reduce((n, x) => n + x.w, 0), l = done.rows.reduce((n, x) => n + x.l, 0), key = rewardKey(next, done.no);
      noteWeekRun('college', { score: w + (done.won ? 100 : 0), line: `${w}-${l} at ${school(next.me).short}${done.won ? ', champions' : ''}`, won: done.won }, key);
      rewardRun(key, next.review?.fired ? 0 : careerSpins(done.won ? 'yes' : 'no'), { why: 'College Coach' });
      noteHolidayFinish(done.won, key);
      trackOnce(key, 'mode_finish', { mode: 'college', level: next.level, wins: w, fired: !!next.review?.fired });
    }
    payXp('college', next.level); go(next);
  };

  if (!run) return <MenuScreen><main className="arena-content mode-suite clg">
    <CollegeStart name={myName()} runs={runs} onStart={start} onOpen={r => { setTab('season'); setRun(r); }} onEnd={retire} onExit={onExit} />{confirmation}</main></MenuScreen>;

  const s = school(run.me), [w, l] = run.rec[run.me], next = nextGames(run, 1)[0], foe = cupOpponent(run), summer = !['season', 'tournament'].includes(run.stage);
  const title: Record<CollegeRun['stage'], [string, string]> = {
    season: [s.short, `${w}-${l}${w + l ? `, ${ordinal(placeOf(run))}` : ''}. ${next ? `Next: ${school(next.at).short} ${next.home ? 'at home' : 'away'}` : ''}`],
    tournament: [run.cup?.champion != null ? (run.cup.champion === run.me ? 'Champions!' : 'The tournament is over') : stillIn(run) ? CUP_ROUND[cupRound(run.cup!)] : 'Out of the tournament', run.cup?.champion != null ? `${school(run.cup.champion).name} cut down the nets.` : foe != null ? `${s.short} against ${school(foe).short}. Win or go home.` : 'You can watch who wins it all.'],
    leaving: ['One more year?', 'The pros are calling your best players.'], signing: ['Signing day', 'The last recruits choose their schools.'], portal: ['Transfer portal', 'A few players look for a new school.'],
    draft: ['Draft night', 'Who hears his name tonight?'], review: [run.review?.fired ? 'Your time is up' : 'Season review', run.review?.fired ? 'The director lets you go.' : `Year ${run.job.yr} of your contract is done.`],
  };
  const tabs = [{ id: 'season', label: summer ? 'Summer' : run.stage === 'tournament' ? 'Tournament' : 'Season' }, { id: 'recruits', label: 'Recruiting' }, { id: 'team', label: 'Team' }, { id: 'hall', label: 'Hall' }] as const;
  const main: Record<CollegeRun['stage'], [string, () => void]> = {
    season: [run.round % 2 ? 'Finish the week' : 'Play the week', () => { const r = playWeeks(run, 'week'), g = r.run.games.length; played(r, r.run.stage === 'tournament' ? 'Last conference game' : `Game ${g} of 30`); }],
    tournament: run.cup?.champion != null ? ['On to the summer', () => go(openTalks(run))] : stillIn(run) ? [`Play the ${CUP_ROUND[cupRound(run.cup!)].toLowerCase()}`, () => { const name = CUP_ROUND[cupRound(run.cup!)]; played(playCupRound(run), name); }] : ['See who wins it all', () => { go(finishCup(run)); payXp('college', run.level); }],
    leaving: ['See who stays', () => go(decideTalks(run))], signing: ['Start signing day', () => setSigning(true)], portal: ['On to draft night', () => go(closePortal(run))],
    draft: ['See the director', () => judge(run)], review: [run.review?.fired ? 'Pick your next job below' : `Start ${seasonLabel(run.year + 1)}`, () => go(nextSeason(run))],
  };
  const [label, act] = main[run.stage];
  if (signing && run.stage === 'signing') return <MenuScreen><main className="arena-content mode-suite clg"><SigningDay run={run} onDone={() => { setSigning(false); payXp('college', run.level); go(closeSigning(run)); }} /></main></MenuScreen>;
  return <MenuScreen><main className="arena-content mode-suite clg">
    <div ref={top} />
    <PageBanner scene={SCENE[run.stage]} slim tint={s.primary} className="menu-banner clg-top" title={title[run.stage][0]} note={title[run.stage][1]} kicker={run.stage === 'season' ? `${seasonLabel(run.year)}, week ${weekNumber(run)} of 15` : `${s.short}, ${seasonLabel(run.year)}`}
      corner={<><button className="arena-secondary" onClick={leave}>My programs</button><button className="arena-secondary" onClick={onExit}><PixelIcon name="exit" size={16} /> Menu</button></>} />
    <div className="clg-play">
      <button type="button" className="page-main" disabled={!!busy || !!run.review?.fired} onClick={act}>{busy ?? <><PixelIcon name="play" size={14} /> {label}</>}</button>
      {run.stage === 'season' && <><button type="button" className="page-side" disabled={!!busy} onClick={() => { const r = playRound(run); played(r, `Game ${r.run.games.length} of 30`); }}>Next game</button>
        <button type="button" className="page-side" disabled={!!busy} title="Your staff recruits in the weeks you skip." onClick={() => toCup(run)}>To the tournament</button></>}
    </div>
    <SectionLinks label="College Coach" options={tabs} current={tab} onSelect={setTab} />
    {full && <p className="clg-note bad" role="alert">This browser’s storage is full or blocked, so this run isn’t being saved.</p>}
    <div className="clg-page" aria-busy={!!busy}>
      {tab === 'season' && (run.stage === 'leaving' ? <Talks run={run} onChange={keep} /> : run.stage === 'signing' ? <RecruitBoard run={run} onChange={keep} onStaff={() => keep(assistantWeek(run))} /> : run.stage === 'portal' ? <Portal run={run} onChange={keep} />
        : run.stage === 'draft' ? <DraftNight run={run} flush={flush} /> : run.stage === 'review' ? <Review run={run} onNext={to => go(nextSeason(run, to))} onRetire={() => retire(run)} />
          : <SeasonTab run={run} last={last} onChange={keep} onRecruit={() => setTab('recruits')} />)}
      {tab === 'recruits' && <RecruitBoard run={run} onChange={keep} onStaff={() => keep(assistantWeek(run))} />}
      {tab === 'team' && <TeamTab run={run} onChange={keep} />}
      {tab === 'hall' && <HallTab run={run} flush={flush} />}
    </div>
    {confirmation}
  </main></MenuScreen>;
}
