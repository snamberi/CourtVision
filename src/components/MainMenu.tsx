import { lazy, Suspense, useEffect, useState } from 'react';
import { IS_DESKTOP_BUILD } from '../appMode';
import { useAccount } from '../cloud/account';
import { CookieSettingsLink, ConsentBanner } from '../consent/ConsentBanner';
import { burst } from '../fx/effects';
import { isMenuArtPreview, MENU_DESIGNS, readMenuDesign, saveMenuDesign } from '../menu/design';
import type { MenuSection } from '../menu/sections';
import { modeById, type ModeEntry } from '../menu/modeCatalog';
import { totalXp, levelFor, takeLevelUp, unlocksBetween, PROFILE_EVENT } from '../profile/profile';
import { collectDailyCoins, grantLuckySpins, loadRelics, saveRelics, RELICS_EVENT } from '../relics/relics';
import { claimAchievementSpins, paySeasonRewards } from '../relics/rewards';
import { claimChallenge, today } from '../retention/dailyChallenge';
import { notePass } from '../retention/pass';
import { claimStreakBonus } from '../retention/season';
import { noteWeekPoints } from '../retention/weekLog';
import { DAILY_CHALLENGE_POINTS } from '../retention/weekPoints';
import { noteVisit } from '../retention/streak';
import { noteVisitDay } from '../retention/welcomeBack';
import type { HolidayId } from '../retention/holiday';
import type { TradeDifficulty } from '../simulation/gm';
import type { SaveSummary } from '../storage/saves';
import { RivalAlerts } from './cloud/RivalAlerts';
import { MainMenuRewardBoosts } from './cloud/DeveloperRewards';
import { REWARD_XP_EVENT } from '../profile/rewardMultipliers';
import { SaveSafetyNudge } from './cloud/SaveSafetyNudge';
import { WelcomeSignIn, needsSignInWelcome } from './cloud/WelcomeSignIn';
import { waitingEmailLink } from '../cloud/authCallback';
import { useAccountWindow } from '../cloud/signIn';
import { PlayerVoiceMenu } from './menu/PlayerVoiceMenu';
import { MemberRewards } from './cloud/MemberRewards';
import { CommunityEvents } from './cloud/CommunityEventCard';
import { HolidayMenu } from './holiday/HolidayMenu';
import { DISCORD_URL } from './DiscordLink';
import { TrophyUnlock } from './locker/TrophyUnlock';
import { MenuLearn } from './MenuLearn';
import { MenuMasthead } from './MenuMasthead';
import { MenuNavigation } from './MenuNavigation';
import { MenuPhone } from './MenuPhone';
import { Modal } from './Modal';
import { PrivacyLink } from './PrivacyLink';
import { hasPlayed, isNewcomer, leaveFirstGame } from '../tutorial/firstGame';
import { UpdateBanner } from './UpdateBanner';
import { WhatsNew } from './WhatsNew';
import { useWelcomeBack, WelcomeBack } from './WelcomeBack';
import { PlayHub } from './menu/PlayHub';
import { MinigamesHub } from './menu/MinigamesHub';
import { WeeklyHub } from './menu/WeeklyHub';
import { OthersHub } from './menu/OthersHub';
import { usePhone } from '../phone/screen';
import './menuLearn.css';
import './relics/relics.css';
import './menu/arenaMenu.css';

const SharedEntry = lazy(() => import('./share/SharePage').then(m => ({ default: m.SharedEntry })));
const FirstGame = lazy(() => import('./menu/FirstGame').then(m => ({ default: m.FirstGame })));
const SeasonTierUp = lazy(() => import('./roads/SeasonTierUp').then(m => ({ default: m.SeasonTierUp })));

export type GameMode = 'random' | 'real' | 'legends' | 'perfect' | 'category' | 'career' | 'rebuild' | 'draft' | 'survival' | 'story' | 'timeMachine' | 'yourCareer' | 'college';
export interface RealLeagueOptions { source: 'history' | 'csv'; realDevelopment: boolean; forceRosters?: boolean; userTeamToo?: boolean; allPlayers?: boolean }

interface Props {
  section: MenuSection;
  onSection: (section: MenuSection) => void;
  onStart: (mode: GameMode, difficulty: TradeDifficulty, year: string, leagueName: string, real?: RealLeagueOptions, scenarioId?: string) => void;
  /** A newcomer picked a team: build its league and tip off. */
  onFirstGame: (teamId: string) => void;
  /** A newcomer picked Career: straight to building the player. */
  onFirstCareer: () => void;
  busy: string | null;
  saves: SaveSummary[];
  onOpenContinue: () => void;
  onResume: (id: string) => void;
  onOpenMode: (entry: ModeEntry) => void;
  onOpenHoliday: (id: HolidayId) => void;
  onCode: (code: string) => string | null;
  onShared?: (shared: import('../share/shareCode').Shared, teamId: string) => void;
  onCommunity: (tab?: 'boards' | 'friends') => void;
  onProfile: () => void;
  onProfileTab: (tab: 'achievements') => void;
  onLocker: () => void;
  onFriends: () => void;
  onFriendList: () => void;
  onCloset: () => void;
  onSettings: () => void;
  onRelics: () => void;
  onShop: () => void;
  onRoad: (road: 'level' | 'trophy' | 'season') => void;
}

export function MainMenu({ section, onSection, onStart, onFirstGame, onFirstCareer, saves, onOpenContinue, onResume, busy, onLocker, onCode, onShared, onCommunity, onProfile, onFriends, onFriendList, onCloset, onSettings, onRelics, onShop, onRoad, onProfileTab, onOpenMode, onOpenHoliday }: Props) {
  const phoneLayout = usePhone();
  // On a phone the long text about the game waits behind its own row at the foot of the page.
  const learn = phoneLayout ? <details className="page-fold ph-about"><summary><span><strong>About Court Vision</strong><small>Every mode, guides and the Simulation Lab</small></span></summary><MenuLearn /></details> : <MenuLearn />;
  const [design, setDesign] = useState(readMenuDesign);
  const [newcomer, setNewcomer] = useState(isNewcomer);
  const [visit] = useState<Visit>(() => { noteVisitDay(); return { v: noteVisit(), p: notePass(totalXp()) }; });
  const [seasonPay, setSeasonPay] = useState(() => {
    claimStreakBonus(visit.v.streak.current, totalXp());
    return paySeasonRewards(totalXp());
  });
  const [wallet, setWallet] = useState(loadRelics);
  const [xp, setXp] = useState(totalXp);
  const [phone, setPhone] = useState(false);
  const [askSignIn, setAskSignIn] = useState(true);
  const account = useAccount();
  // A sign-in link from an email comes first: a new device's welcome windows wait until it is dealt with.
  const signInOpen = !!useAccountWindow() || !!waitingEmailLink();
  // A free account is worth asking about once there is something to keep.
  const showSignIn = askSignIn && (saves.length > 0 || hasPlayed()) && needsSignInWelcome(account.status, account.waiting);
  const back = useWelcomeBack();
  useEffect(() => {
    const refresh = () => setWallet(loadRelics());
    const refreshXp = () => setXp(totalXp());
    window.addEventListener(RELICS_EVENT, refresh);
    window.addEventListener(PROFILE_EVENT, refreshXp);
    window.addEventListener(REWARD_XP_EVENT, refreshXp);
    window.addEventListener('courtvision:progress', refreshXp);
    // All four landing pages pay the existing daily rewards on arrival.
    if (claimChallenge(today())) { saveRelics(grantLuckySpins(loadRelics(), 1)); noteWeekPoints('daily', DAILY_CHALLENGE_POINTS); }
    const before = loadRelics(), after = collectDailyCoins(before);
    if (after !== before) saveRelics(after);
    void claimAchievementSpins().catch(() => {});
    return () => {
      window.removeEventListener(RELICS_EVENT, refresh);
      window.removeEventListener(PROFILE_EVENT, refreshXp);
      window.removeEventListener(REWARD_XP_EVENT, refreshXp);
      window.removeEventListener('courtvision:progress', refreshXp);
    };
  }, []);
  useEffect(() => { if (window.scrollY) window.scrollTo(0, 0); }, [section]);
  const boards = () => onCommunity('boards');
  const achievements = () => onProfileTab('achievements');
  const openPhone = () => setPhone(true);
  const openMode = (entry: ModeEntry) => { if (!busy) onOpenMode(entry); };
  const events = <CommunityEvents onPlay={board => { const quick = board === 'guess' || board === 'hilo' || board === 'bracket' ? modeById(board) : undefined; if (quick) openMode(quick); else onSection('weekly'); }} />;
  if (newcomer && !saves.length && account.status !== 'signedIn' && !account.waiting) return <div className="cv-arena" data-menu-design={design}>
    <Suspense fallback={<main role="status" className="navigation-loading">Loading…</main>}>
      <FirstGame design={design} busy={busy} onCareer={onFirstCareer} onPick={onFirstGame} onSkip={() => { leaveFirstGame('skipped'); setNewcomer(false); }} /></Suspense>
    {!IS_DESKTOP_BUILD && <footer className="arena-footer">{learn}<nav aria-label="Cookies"><CookieSettingsLink /></nav></footer>}
    <ConsentBanner />
  </div>;
  return <>
    {isMenuArtPreview() && <div className="cv-art-preview" role="group" aria-label="Preview artwork">
      <span>Preview artwork</span>
      {MENU_DESIGNS.map(d => <button key={d.id} type="button" aria-pressed={design === d.id}
        onClick={() => { setDesign(d.id); saveMenuDesign(d.id); }}>{d.name}</button>)}
    </div>}
    <div className="cv-arena" data-menu-design={design}>
    <MenuMasthead design={design} xp={xp} wallet={wallet} onProfile={onProfile} onBoards={boards} onShop={onShop} onSettings={onSettings} onFriendList={onFriendList} onFriends={onFriends} />
    <MenuNavigation section={section} onSection={onSection} />
    {IS_DESKTOP_BUILD && <UpdateBanner />}
    <SaveSafetyNudge /><MemberRewards onOpen={onRelics} /><RivalAlerts />
      <main className={`arena-content arena-view-${section}`}>
        <MainMenuRewardBoosts />
        {(section === 'weekly' || section === 'play' && !phoneLayout) && events}
        {section === 'play' && <PlayHub design={design} onOpen={openMode} onContinue={onOpenContinue} onResume={onResume} saves={saves} busy={busy} onWeek={() => onSection('weekly')} onSpins={onRelics}
          playerTools={<>{phoneLayout && events}<HolidayMenu onOpen={onOpenHoliday} /><PlayerVoiceMenu /></>} />}
        {section === 'minigames' && <MinigamesHub onOpen={openMode} busy={busy} />}
        {section === 'weekly' && <WeeklyHub design={design} onOpen={openMode} onRebuild={() => onStart('rebuild', 'normal', '', '', undefined, 'weekly')}
          onRewards={() => onRoad('season')} onBoards={boards} busy={busy} xp={xp} />}
        {section === 'others' && <><OthersHub saves={saves} wallet={wallet} onOpen={openMode} onProfile={onProfile} onBoards={boards} onRelics={onRelics} onShop={onShop}
          onCloset={onCloset} onLocker={onLocker} onFriendList={onFriendList} onRoad={onRoad} onAchievements={achievements} onSettings={onSettings} onPhone={openPhone} />
          <details className="arena-code"><summary>Enter a league code</summary><CodeEntry busy={busy} onCode={onCode} />{onShared && <Suspense fallback={null}><SharedEntry onStart={onShared} /></Suspense>}</details></>}
      </main>
    <footer className="arena-footer">
      <nav aria-label="Help and community">{!IS_DESKTOP_BUILD && <><a href="/how-to-play.html">How to play</a><a href="/guides/">Guides</a><a href="/lab/">Simulation Lab</a><a href="/faq.html">FAQ</a><a href="/about.html">About</a><a href="/contact.html">Contact</a><a href="/terms.html">Terms</a><a href="/changelog.html">Changelog</a></>}
        <PrivacyLink /><CookieSettingsLink /><a href={DISCORD_URL} target="_blank" rel="noopener noreferrer">Discord</a></nav>
      <small>NineFoldVision</small>
      {!IS_DESKTOP_BUILD && learn}
    </footer>
    {phone && <Modal label="Menu phone" onClose={() => setPhone(false)} className="arena-dialog arena-phone-dialog">
      <div className="arena-dialog-head"><h2>Menu phone</h2><button onClick={() => setPhone(false)}>Close</button></div>
      <MenuPhone onClans={() => openMode(modeById('clubs')!)} onCloset={onCloset} onBoards={boards} onFriends={onFriends} onProfile={onProfile}
        onRelics={onRelics} onShop={onShop} onRoad={onRoad} onSettings={onSettings} onWhatsNew={() => { location.hash = '#/updates'; }} onAchievements={achievements} streak={visit.v.streak} />
    </Modal>}
    {seasonPay.cosmetics.length > 0 && <Suspense fallback={null}><SeasonTierUp cosmetics={seasonPay.cosmetics} spins={seasonPay.spins} onClose={() => setSeasonPay({ spins: 0, cosmetics: [] })} onOpenPass={() => onRoad('season')} /></Suspense>}
    <LevelUpNote onProfile={onProfile} /><StreakNote visit={visit} onProfile={onProfile} /><TrophyUnlock onProfile={onProfile} /><ConsentBanner />
    {signInOpen ? null : showSignIn ? <WelcomeSignIn onDone={() => setAskSignIn(false)} />
      : back.due === 'wait' ? null : back.due ? <WelcomeBack absence={back.due} saves={saves} onDone={back.done} onResume={onResume} onOpenMode={openMode} /> : <WhatsNew />}
  </div></>;
}
type Visit = { v: ReturnType<typeof noteVisit>; p: ReturnType<typeof notePass> };
/** A note when today's visit reaches a streak reward or a Season Pass tier. */
function StreakNote({ visit, onProfile }: { visit: Visit; onProfile?: () => void }) {
  const [open, setOpen] = useState(true);
  const { v, p } = visit;
  const got = [...v.reached.map(r => r.title ? `the "${r.title}" title` : `${r.trophies.toLocaleString()} trophies`), ...(p.newTiers.length ? [`Season Pass tier ${p.tier}`] : [])];
  if (!open || !got.length) return null;
  return <div className="level-up level-up-corner streak-note" role="status"><b>{v.reached.length ? `${v.streak.best}-DAY STREAK` : 'SEASON PASS'}</b><span>You reached {got.join(' and ')}.</span>
    {onProfile && <button onClick={onProfile}>See your rewards</button>}<button className="link-button" onClick={() => setOpen(false)}>Close</button></div>;
}

/** Level up since the last visit to the menu: what it unlocked. */
function LevelUpNote({ onProfile }: { onProfile?: () => void }) {
  const [up] = useState(() => takeLevelUp(levelFor(totalXp()).level));
  const [open, setOpen] = useState(true);
  useEffect(() => { if (up) { const t = window.setTimeout(() => burst(document.querySelector('.level-up-corner'), { count: 40, power: 6 }), 300); return () => window.clearTimeout(t); } }, [up]);
  if (!up || !open) return null;
  const unlocks = unlocksBetween(up.from, up.to);
  return <div className="level-up level-up-corner fx-pop" role="status"><b>LEVEL UP · LV {up.to}</b><span>{unlocks.length ? `Unlocked ${unlocks.slice(0, 3).join(', ')}${unlocks.length > 3 ? ` and ${unlocks.length - 3} more` : ''}.` : 'Keep going: new unlocks are on the way.'}</span>
    {onProfile && unlocks.length > 0 && <button onClick={onProfile}>Equip in your profile</button>}<button className="link-button" onClick={() => setOpen(false)}>Close</button></div>;
}

/** "Have a league code?": a friend's league, same rosters, draft classes and schedule. */
function CodeEntry({ busy, onCode }: { busy: string | null; onCode: (code: string) => string | null }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  return <form className="code-entry" onSubmit={e => { e.preventDefault(); if (code.trim()) setError(onCode(code)); }}>
    <label htmlFor="league-code"><b>Have a league code?</b> <span>Play the exact league a friend started: same rosters, draft classes and schedule.</span></label>
    <div><input id="league-code" className="year-input" value={code} onChange={e => { setCode(e.target.value); setError(null); }} placeholder="e.g. H2016-A-4K2J9Z-LAL-7" autoComplete="off" spellCheck={false} />
      <button className="primary" type="submit" disabled={!!busy || !code.trim()}>{busy ?? 'Start'}</button></div>
    {error && <p className="backup-msg err" role="alert">{error}</p>}
  </form>;
}
