import { MenuHeading } from '../menu/MenuScreen';
import { SectionLinks } from '../menu/SectionLinks';
import '../extrasRooms.css';
import { SCENARIOS } from '../../simulation/rebuildScenarios';
import { PageJumps } from '../PageJumps';
import { hasOwnerAccess } from '../../profile/ownerAccess';
import { useEffect, useState } from 'react';
import { AccountBar, howTheySignIn } from './Accounts';
import { cloudEnabled, useAccount, deleteAccount, updateProfile } from '../../cloud/account';
import { syncNow } from '../../cloud/sync';
import { loadProfile, loadProfileCareers, report, achievementRarity, type BoardSpec } from '../../cloud/boards';
import { currentSeason, seasonLabel, tierFor, TIERS } from '../../cloud/ranked';
import { PERFECT_LEGACY_MILESTONE_WINS, perfectHardWeek, perfectLegacyWeeks, perfectWeeklyBoard } from '../../perfect/rules';
import { weekKey } from '../../retention/week';
import { weeklyRebuild, weeklyCareer } from '../../retention/weekly';
import { LeaderHistory } from './LeaderHistory';
import { ACHIEVEMENT_BY_ID } from '../../simulation/frontOffice';
import { TITLES, levelFor, totalXp, rankTitles, equip, equipped } from '../../profile/profile';
import { usernameProblem } from '../../lib/names';
import { ERAS, GM_STYLES, FAVORITE_MODES, nameOf } from '../../profile/publicProfile';
import { FindGm } from './friends/FindGms';
import { ProfileFollow } from './friends/ManageGm';
import { relationTo, useFollows } from '../../cloud/friends';
import { BoardTable } from './BoardTable';
import { PvpArena } from './PvpArena';
import { openSignIn } from '../../cloud/signIn';
import { PixelIcon } from '../PixelIcon';
import { PlayerAvatar } from '../PlayerAvatar';
import { ProfileIcon, NameTag } from '../ProfileIcon';
import { DeveloperTitle } from './DeveloperRewards';
import { HONORS } from '../../profile/cosmetics';
import { CodeAvatar } from '../AvatarFrame';
import { FlagArt } from './ClanFlag';
import { decodeFlag } from '../../cloud/clanFlag';
import { FriendlyMatch, PlayerOneOnOne } from './FriendlyMatch';

/** The leaderboard honors on a public profile (server-granted, in its stats). */
const honorTitles = (s: Record<string, unknown>) => (Array.isArray(s.honors) ? s.honors : []).map(h => HONORS.find(x => x.id === h)?.title).filter((t): t is string => !!t);
import '../hunt/hunt.css';
import { RelicArt } from '../relics/RelicArt';
import { RELIC_BY_ID, RELIC_RARITY } from '../../relics/relics';
import '../relics/relics.css';
import '../locker/locker.css';
import { lastSeenLabel } from '../../cloud/lastSeen';
import { loadVisitors, noteProfileView } from '../../cloud/social';
import { myAvatarCode } from '../../profile/avatarCode';
import { AREA_LABEL, formatPlayTime, readPlayTime, topArea, type PlayArea } from '../../retention/playTime';
import { FeaturedTrophy, PlayTimeBar, ProfileBanner, RecentActivity, type Featured } from './ProfileExtras';
import { GmAwardBadges } from './GmAwards';
import { RankedBadge } from './RankedBadge';
import { GmCompare } from './GmCompare';

type Tab = 'boards' | 'ranked' | 'pvp' | 'friends' | 'me';
type BoardId = 'gms' | 'playtime' | 'players' | 'whunt' | 'w820' | 'wcat' | 'wrebuild' | 'wcareer' | 'wguess' | 'whilo' | 'wbracket' | 'daily' | 'trophies' | 'hunt' | 'perfect' | 'friends';
const BOARDS: { id: BoardId; label: string; icon: string; group: 'All time' | 'This week' | 'Today' }[] = [
  { id: 'gms', label: 'GMs', icon: 'trophy', group: 'All time' }, { id: 'playtime', label: 'Time played', icon: 'hourglass', group: 'All time' }, { id: 'players', label: 'Created players', icon: 'jersey', group: 'All time' },
  { id: 'trophies', label: 'Trophies', icon: 'trophy', group: 'All time' }, { id: 'hunt', label: 'League Hunt', icon: 'crown', group: 'All time' }, { id: 'perfect', label: '82-0', icon: 'star', group: 'All time' }, { id: 'friends', label: 'Friends', icon: 'team', group: 'All time' },
  { id: 'whunt', label: 'Weekly Hunt', icon: 'crown', group: 'This week' }, { id: 'w820', label: 'Daily 82-0', icon: 'star', group: 'This week' },
  { id: 'wrebuild', label: 'Rebuild of the Week', icon: 'shuffle', group: 'This week' }, { id: 'wcareer', label: 'Career of the Week', icon: 'up', group: 'This week' },
  { id: 'wguess', label: 'Guess the Player', icon: 'search', group: 'This week' }, { id: 'whilo', label: 'Higher or Lower', icon: 'down', group: 'This week' },
  { id: 'wbracket', label: 'Bracket Challenge', icon: 'list', group: 'This week' },
  { id: 'wcat', label: 'Category Challenge', icon: 'list', group: 'This week' },
  { id: 'daily', label: 'Daily Legend', icon: 'calendar', group: 'Today' },
];
const BOARD_GROUPS = ['All time', 'This week', 'Today'] as const;
const day = (offset: number) => new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);

/** Community: the online leaderboards, ranked seasons, League Hunt PvP, friends, your account and public profiles. */
export function Community({ onExit, user, onUser, back, initialTab = 'boards' }: { onExit: () => void; user: string | null; onUser: (username: string | null) => void; /** Where a profile goes back to, when it was opened from another page. */ back?: { label: string; go: () => void }; initialTab?: Tab }) {
  const acct = useAccount();
  const [tab, setTab] = useState<Tab>(initialTab);
  const tabs: [Tab, string][] = [['boards', 'Leaderboards'], ['ranked', 'Ranked'], ['pvp', 'Hunt PvP'], ['friends', 'Friends'], ['me', 'Account']];
  return <div className="hunt extras-room locker community">
    <MenuHeading title={user ? `@${user}` : 'Community'} onBack={user ? back?.go ?? (() => onUser(null)) : onExit} backLabel={user ? back?.label ?? 'Community' : 'Main Menu'} />
    {cloudEnabled && !user && <SectionLinks label="Community sections" options={tabs.map(([id, label]) => ({ id, label }))} current={tab} onSelect={setTab} />}
    <PageJumps />
    {!cloudEnabled ? <><p className="empty-state">Accounts and online leaderboards are not switched on for this site yet.</p></>
      : user ? <ProfileView username={user} onUser={onUser} />
        : <>
          {acct.status !== 'signedIn' && tab !== 'me' && <SignInStrip />}
          {tab === 'boards' && <Boards onUser={onUser} />}
          {tab === 'ranked' && <Ranked onUser={onUser} />}
          {tab === 'pvp' && <PvpArena onUser={onUser} />}
          {tab === 'friends' && <Friends onUser={onUser} />}
          {tab === 'me' && <Me onUser={onUser} />}
        </>}
  </div>;
}

function SignInStrip() {
  return <div className="signin-strip"><span>Sign in for ranked play and to appear on leaderboards.</span><button className="arena-gold" onClick={openSignIn}>Sign in</button></div>;
}

// ---------------------------------------------------------------- leaderboards

function Boards({ onUser }: { onUser: (u: string) => void }) {
  const [board, setBoard] = useState<BoardId>('gms');
  const [lastWeek, setLastWeek] = useState(false);
  const [legacyWeek, setLegacyWeek] = useState('');
  const [weeklyPlayers, setWeeklyPlayers] = useState(false);
  const [yesterday, setYesterday] = useState(false);
  const [weeks] = useState(() => ({ now: weekKey(), last: weekKey(new Date(Date.now() - 7 * 86_400_000)) }));
  const perfectWeekly = board === 'w820' || board === 'wcat';
  const showLegacyOption = perfectWeekly && perfectHardWeek(weeks.now);
  const week = showLegacyOption && legacyWeek ? legacyWeek : lastWeek ? weeks.last : weeks.now;
  let spec: BoardSpec, label: string, blurb: string;
  switch (board) {
    case 'trophies': spec = { kind: 'trophies' }; label = 'Trophies'; blurb = 'Total Trophy Road trophies from synced progress. Top-three finishes earn permanent titles.'; break;
    case 'hunt': spec = { kind: 'hunt' }; label = 'Hunts won'; blurb = 'Completed League Hunt victories across your synced runs.'; break;
    case 'perfect': spec = { kind: 'perfect' }; label = 'Titles'; blurb = '82-0 Challenge championships across your synced runs; perfect 98-0 finishes are shown alongside.'; break;
    case 'gms': spec = { kind: 'gms' }; label = 'Court Score'; blurb = 'Every GM by Court Score: seasons, titles, careers, hunts, rebuilds, weekly challenges and daily goals, in every mode.'; break;
    case 'playtime': spec = { kind: 'playtime' }; label = 'Hours'; blurb = 'Every GM by time played: hours in the game with the tab open, on every device you sync.'; break;
    case 'players': spec = { kind: 'players', week: weeklyPlayers ? weeks.now : null }; label = 'Legacy'; blurb = weeklyPlayers ? `Career of the Week (${weeklyCareer().draftYear ?? 2026} draft): the best careers this week.` : 'The greatest created players from every GM, by Legacy Score (the same scale as the all-time Top 100).'; break;
    case 'whunt': spec = { kind: 'weekly', board: 'hunt', week }; label = 'Score'; blurb = 'The same hunt for everyone this week, as many tries as you like: your best counts. The top 10% when the week ends win the Weekly Hunter title and aura.'; break;
    case 'w820': spec = { kind: 'weekly', board: perfectWeeklyBoard('perfect', week), week }; label = 'Score'; blurb = 'Everyone gets the same 82-0 spins each day. Your best day of the week counts: wins, margins, bosses beaten and the playoffs.'; break;
    case 'wrebuild': spec = { kind: 'weekly', board: 'rebuild', week }; label = 'Score'; blurb = `${weeklyRebuild(week).scenario.title} · ${weeklyRebuild(week).twist.label}. Scored from your season records.`; break;
    case 'wcareer': spec = { kind: 'weekly', board: 'career', week }; label = 'Legacy'; blurb = 'The same wheel and draft class for everyone this week.'; break;
    case 'wguess': spec = { kind: 'weekly', board: 'guess', week }; label = 'Points'; blurb = 'The daily Guess the Player, added up over the week: 600 for a first-guess solve, 100 less for each extra guess.'; break;
    case 'whilo': spec = { kind: 'weekly', board: 'hilo', week }; label = 'Streak'; blurb = 'Your best Higher or Lower streak this week.'; break;
    case 'wcat': spec = { kind: 'weekly', board: perfectWeeklyBoard('category', week), week }; label = 'Score'; blurb = 'The same starting category for everyone this week (Category Roll). Your best try counts.'; break;
    case 'wbracket': spec = { kind: 'weekly', board: 'bracket', week }; label = 'Points'; blurb = 'The same sixteen all-time teams for everyone this week. 10, 20, 40 and 80 points a right pick by round; 320 is perfect.'; break;
    case 'daily': spec = { kind: 'daily', day: yesterday ? day(1) : day(0) }; label = 'Score'; blurb = 'Everyone plays the same hunt each day. Winning it beats everything; then how far you got.'; break;
    case 'friends': spec = { kind: 'friends' }; label = 'Court Score'; blurb = 'You and the GMs you follow.'; break;
  }
  const current = BOARDS.find(b => b.id === board)!;
  return <section className="locker-bay boards-layout">
    <label className="menu-picker">Leaderboard
      <select value={board} onChange={e => { setBoard(e.target.value as BoardId); setLegacyWeek(''); }}>
        {BOARD_GROUPS.map(group => <optgroup key={group} label={group}>
          {BOARDS.filter(board => board.group === group).map(board => <option key={board.id} value={board.id}>{board.label}</option>)}
        </optgroup>)}
      </select>
    </label>
    <div className="board-main">
    <header className="board-head"><span className="board-head-icon"><PixelIcon name={current.icon} size={18} /></span><div><h2>{current.label}</h2><small>{current.group} · Ranked by {label}</small></div>
    <div className="board-options">
      {(board === 'wrebuild' || board === 'wcareer' || board === 'whunt' || board === 'w820' || board === 'wcat' || board === 'wguess' || board === 'whilo' || board === 'wbracket') && <button aria-pressed={lastWeek} onClick={() => { setLegacyWeek(''); setLastWeek(v => !v); }}>{lastWeek ? `Last week (${weeks.last})` : `This week (${weeks.now})`}</button>}
      {showLegacyOption && <label>Legacy board <select value={legacyWeek} onChange={e => setLegacyWeek(e.target.value)}>
        <option value="">Pick an original-rules week</option>
        {perfectLegacyWeeks().map(w => <option key={w} value={w}>{w}</option>)}
      </select></label>}
      {board === 'players' && <button aria-pressed={weeklyPlayers} onClick={() => setWeeklyPlayers(v => !v)}>{weeklyPlayers ? 'This week' : 'All time'}</button>}
      {board === 'daily' && <button aria-pressed={yesterday} onClick={() => setYesterday(v => !v)}>{yesterday ? 'Yesterday' : 'Today'}</button>}
    </div></header>
    <p className="board-blurb">{blurb} {perfectWeekly && (perfectHardWeek(week) ? 'Tougher opponent rules.' : 'Original opponent rules.')}</p>
    {(board === 'w820' || board === 'perfect') && <p className="board-blurb"><b>Legacy milestone: {PERFECT_LEGACY_MILESTONE_WINS} wins</b> under the original opponent rules.</p>}
    {current.group === 'All time' && board !== 'friends' && !(board === 'players' && weeklyPlayers) && <LeaderHistory key={board} board={board} onUser={onUser} />}
    <BoardTable spec={spec} scoreLabel={label} onUser={onUser} empty={board === 'friends' ? 'Follow GMs from their profile or the Friends tab to fill this board.' : 'No one on this board yet. Be the first.'} />
    </div>
  </section>;
}

// ---------------------------------------------------------------- ranked

export function Ranked({ onUser, refreshKey, currentPlace }: { onUser: (u: string) => void; refreshKey?: string; currentPlace?: number }) {
  const acct = useAccount();
  const [season] = useState(() => currentSeason());
  const [prev] = useState(() => currentSeason(new Date(Date.parse(`${currentSeason()}-01T00:00:00Z`) - 86_400_000)));
  const [selected, setSelected] = useState(season);
  const [nearby, setNearby] = useState(false);
  const aroundMe = nearby && !!currentPlace && selected === season;
  const bySeason = (acct.profile?.stats?.ranked ?? {}) as Record<string, number>;
  const mine = bySeason[season] ?? 0;
  const t = tierFor(mine);
  const [now] = useState(() => Date.now());
  const end = Date.UTC(Number(season.slice(0, 4)), Number(season.slice(5)), 1);
  const days = Math.max(1, Math.ceil((end - now) / 86_400_000));
  return <section className="locker-bay">
    <h2><PixelIcon name="trophy" size={18} /> Ranked · {seasonLabel(season)}</h2>
    {acct.status === 'signedIn' && <div className="ranked-me">
      <div className="ranked-tier" style={{ borderColor: t.tier.color, color: t.tier.color }}><small>YOUR TIER</small><b>{t.tier.name}</b></div>
      <div className="profile-progress"><strong>{mine.toLocaleString()} rank points</strong>
        <div className="hunt-cap-bar"><i style={{ width: `${t.next ? t.into / (t.next.min - t.tier.min) * 100 : 100}%`, background: t.tier.color }} /></div>
        <small>{t.next ? `${(t.next.min - mine).toLocaleString()} to ${t.next.name}` : 'Top tier'} · season ends in {days} day{days === 1 ? '' : 's'}</small></div>
    </div>}
    <ol className="tier-ladder">{TIERS.map(x => <li key={x.id} style={{ borderColor: x.color }} className={acct.status === 'signedIn' && x.id === t.tier.id ? 'current' : ''}><b style={{ color: x.color }}>{x.name}</b><small>{x.min.toLocaleString()}+</small></li>)}</ol>
    <p className="hint-text">Earn rank points all month in Ranked Hunt (up to 120 per week), Daily Legend (a win is 40), Rebuild of the Week (25 per star, 25 more for a title), Career of the Week (half the Legacy Score), and daily goals (5 each). Each Clutch Calls win adds 5 points, with unlimited rounds. Reach Gold, Platinum, Diamond or Legend to unlock that GM title for good. A new season starts on the 1st.</p>
<div className="board-options"><label>Standings season <select value={selected} onChange={event => { setSelected(event.target.value); setNearby(false); }}>
      {[...new Set([season, prev, ...Object.keys(bySeason).sort().reverse()])].map(value => <option key={value} value={value}>{seasonLabel(value)}{value === season ? ' (current)' : ''}</option>)}
    </select></label>
      {currentPlace && selected === season && <div role="group" aria-label="Ranked standings range">
        <button type="button" aria-pressed={!aroundMe} onClick={() => setNearby(false)}>Top players</button>
        <button type="button" aria-pressed={aroundMe} onClick={() => setNearby(true)}>Near me</button>
      </div>}
    </div>
    <BoardTable spec={{ kind: 'ranked', season: selected }} scoreLabel="Points" onUser={onUser} empty="No ranked results yet this season." refreshKey={refreshKey}
      limit={aroundMe ? 11 : 100} offset={aroundMe ? Math.max(0, currentPlace - 6) : 0} showPodium={!aroundMe} />
    {Object.keys(bySeason).length > 0 && <><h3 className="hunt-subhead">Your seasons</h3>
      <ul className="ranked-history">{Object.entries(bySeason).sort((a, b) => b[0].localeCompare(a[0])).map(([s, p]) => { const tt = tierFor(p).tier; return <li key={s}><span>{seasonLabel(s)}</span><b style={{ color: tt.color }}>{tt.name}</b><small>{p.toLocaleString()} pts</small></li>; })}</ul></>}
  </section>;
}

// ---------------------------------------------------------------- friends

function Friends({ onUser }: { onUser: (u: string) => void }) {
  const acct = useAccount();
  return <><FindGm onUser={onUser} /><section className="locker-bay">
    <h2><PixelIcon name="team" size={18} /> Friends</h2>
    <h3 className="hunt-subhead">You and the GMs you follow</h3>
    {acct.status === 'signedIn' ? <BoardTable spec={{ kind: 'friends' }} scoreLabel="Court Score" onUser={onUser} empty="Follow GMs from their profile to see them here." /> : <p className="hint-text">Sign in to follow GMs.</p>}
    {acct.status === 'signedIn' && <button className="primary" onClick={() => { location.hash = '#/friends'; }}>Open your Friends page</button>}
    <p className="hint-text">Challenge a friend: every league shows a league code on its dashboard. Send it; when you both finish the first season, the result shows on the code's board, side by side.</p>
  </section></>;
}

// ---------------------------------------------------------------- your account

function Me({ onUser }: { onUser: (u: string) => void }) {
  const acct = useAccount();
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [sure, setSure] = useState(false);
  if (acct.status !== 'signedIn') return <section className="locker-bay"><h2>Sign in</h2><p className="hint-text">A free account keeps your level, trophies, records and career results on every device and puts you on the online leaderboards. Log in with your password, or come in with Google or email.</p><button className="primary" onClick={openSignIn}>Sign in</button></section>;
  const p = acct.profile;
  const level = levelFor(totalXp()).level;
  const titles = [...TITLES.filter(t => t.level <= level || hasOwnerAccess()).map(t => t.id), ...rankTitles()];
  const rename = async () => {
    const problem = usernameProblem(name);
    if (problem) { setMsg({ text: problem, ok: false }); return; }
    const e = await updateProfile({ username: name.trim() });
    setMsg(e ? { text: e, ok: false } : { text: 'Name changed.', ok: true });
  };
  return <><AccountBar /><section className="locker-bay">
    <h2><PixelIcon name="star" size={18} /> <NameTag name={`@${p?.username ?? ''}`} accountId={p?.id} icon={null} /></h2>
    <p className="hint-text">Signed in{acct.email ? ` as ${acct.email}` : ''}{howTheySignIn(acct) ? ` with ${howTheySignIn(acct)}` : ''}. Level {p?.level ?? 1} · {(p?.xp ?? 0).toLocaleString()} Court Score online.</p>
    <div className="contest-actions">
      {p?.username && <button className="primary" onClick={() => onUser(p.username!)}>Your public profile</button>}
      {p?.username && <button onClick={() => void navigator.clipboard?.writeText(`${location.origin}/#/u/${p.username}`).then(() => setMsg({ text: 'Profile link copied.', ok: true }))}>Copy profile link</button>}
      <button onClick={() => void syncNow()} disabled={acct.sync.state === 'syncing'}>{acct.sync.state === 'syncing' ? 'Syncing…' : 'Sync now'}</button>
    </div>
    <p className={`hint-text sync-line ${acct.sync.state}`}>{acct.sync.state === 'error' ? `Sync problem: ${acct.sync.message}` : acct.sync.at ? `Synced ${new Date(acct.sync.at).toLocaleTimeString()}.` : 'Not synced yet this visit.'} GM leagues and careers in progress stay on each device; use Backup everything to move them.</p>
    <h3 className="hunt-subhead">Title on the boards</h3>
    <select className="year-input" value={p?.title ?? ''} onChange={e => { equip({ title: e.target.value }); void updateProfile({ title: e.target.value }); }} aria-label="Title">{titles.map(t => <option key={t} value={t}>{t}</option>)}</select>
    <h3 className="hunt-subhead">Change your GM name</h3>
    <p className="hint-text">You can change your GM name once every 30 days. Your first pick in place of a generated name is free. If you log in with your name, use the new one from then on.</p>
    <form className="signin-email" onSubmit={e => { e.preventDefault(); void rename(); }}><div><input className="year-input" value={name} maxLength={18} onChange={e => setName(e.target.value)} placeholder={p?.username ?? ''} /><button type="submit" disabled={name.trim().length < 3}>Change</button></div></form>
    {msg && <p className={`backup-msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.text}</p>}
    <div className="contest-actions account-danger">
      {!sure ? <button className="link-button" onClick={() => setSure(true)}>Delete account…</button>
        : <><button className="danger" onClick={() => void deleteAccount().then(e => setMsg(e ? { text: e, ok: false } : { text: 'Account deleted.', ok: true }))}>Delete my account and online data</button><button onClick={() => setSure(false)}>Cancel</button></>}
    </div>
    {sure && <p className="hint-text">Deletes your account, profile, cloud progress and every leaderboard entry. Progress on this device stays.</p>}
  </section></>;
}

// ---------------------------------------------------------------- public profile

type Loaded = Awaited<ReturnType<typeof loadProfile>>;
function ProfileView({ username, onUser }: { username: string; onUser: (u: string) => void }) {
  const acct = useAccount();
  const [data, setData] = useState<{ key: string; p: Loaded } | null>(null);
  const [rarity, setRarity] = useState<Record<string, number>>({});
  const myFollows = useFollows();
  const [msg, setMsg] = useState<string | null>(null);
  const [visitors, setVisitors] = useState<{ today: number; week: number } | null>(null);
  useEffect(() => {
    let live = true;
    loadProfile(username).then(p => { if (live) setData({ key: username, p }); if (p && p.profile.id !== acct.userId) noteProfileView(p.profile.id); }, () => { if (live) setData({ key: username, p: null }); });
    achievementRarity().then(r => { if (live) setRarity(r); }, () => {});
    return () => { live = false; };
  }, [username, acct.userId]);
  const d = data?.key === username ? data.p : undefined;
  const mine = !!d && acct.userId === d.profile.id;
  useEffect(() => { if (!mine) return; let live = true; loadVisitors().then(v => { if (live) setVisitors(v); }, () => {}); return () => { live = false; }; }, [mine]);
  if (d === undefined) return <p className="hint-text" role="status">Loading the profile…</p>;
  if (!d) return <p className="empty-state">No GM called @{username}.</p>;
  const s = d.profile.stats as Record<string, unknown> & { bestPlayer?: { name: string; legacy: number } | null; ranked?: Record<string, number>; relicShelf?: { ids: string[]; secrets: number }; showcase?: string[] };
  const isMe = acct.userId === d.profile.id;
  // Your own profile shows your character as it is on this device (the online copy updates when you sync).
  const avatar = (isMe ? myAvatarCode(equipped().avatarFrame) : null) ?? d.profile.avatar;
  const season = tierFor((s.ranked ?? {})[currentSeason()] ?? 0).tier;
  // The count was read with the profile: a follow or unfollow since then moves it by one.
  const iFollow = myFollows.loaded ? ['friends', 'following'].includes(relationTo(myFollows, d.profile.id)) : d.following;
  const followerCount = d.followers + Number(iFollow) - Number(d.following);
  const rarest = [...d.achievements].filter(id => rarity[id] != null).sort((a, b) => rarity[a] - rarity[b]).slice(0, 3);
  const huntBest = Number(s.huntBest ?? 0);
  // Your own time played counts this device too (the online copy catches up when you sync).
  const playSeconds = Math.max(Number(s.playSeconds ?? 0) || 0, isMe ? readPlayTime().total : 0);
  const playTop = (isMe ? topArea(readPlayTime()) : null) ?? (typeof s.playTop === 'string' && s.playTop in AREA_LABEL ? s.playTop as PlayArea : null);
  return <>
    <section className="locker-bay profile-showcase">
      <div className="showcase-stage">
        {avatar ? <><CodeAvatar code={avatar} size={132} title={`${d.profile.username}'s portrait`} /><CodeAvatar code={avatar} full size={150} title={`${d.profile.username}'s character`} /></>
          : <p className="hint-text">No character online yet.</p>}
      </div>
      <div className="showcase-facts">
        <span className="pixel-eyebrow">SHOWCASE</span>
        <ProfileBanner banner={typeof s.banner === 'string' ? s.banner : undefined} flag={d.clan?.flag ? <FlagArt flag={decodeFlag(d.clan.flag)} width={150} /> : undefined}>
          <h2><NameTag name={`@${d.profile.username}`} icon={d.profile.icon} color={d.profile.color} title={d.profile.title} /></h2>
          <DeveloperTitle title={d.developerTitle} />
          <GmAwardBadges userId={d.profile.id} /><RankedBadge userId={d.profile.id} />
          {typeof s.bio === 'string' && s.bio && <p className="profile-bio">{s.bio}</p>}
        </ProfileBanner>
        <FeaturedTrophy featured={s.featured as Featured | null} />
        {d.clan && <p className="profile-clan">{d.clan.flag ? <FlagArt flag={decodeFlag(d.clan.flag)} width={42} title={`${d.clan.name} flag`} /> : <PixelIcon name="team" size={16} />}<span><small>CLAN</small><b>{d.clan.name}</b> [{d.clan.tag}]</span></p>}
        {isMe && visitors && <p className="last-seen"><i aria-hidden="true" /> {visitors.today} visitor{visitors.today === 1 ? '' : 's'} today · {visitors.week} this week</p>}
        {(() => { const seen = isMe ? 'Online now' : lastSeenLabel(s.lastSeen); return seen && <p className={`last-seen ${seen === 'Online now' ? 'online' : ''}`}><i aria-hidden="true" /> {seen === 'Online now' ? 'Online now' : `Last seen ${seen}`}</p>; })()}
        <ul className="showcase-list">
          {typeof s.favoriteTeam === 'string' && s.favoriteTeam && <li><small>FAVOURITE TEAM</small><b>{s.favoriteTeam}</b></li>}
          {Array.isArray(s.favoritePlayers) && s.favoritePlayers.length > 1 ? <li className="showcase-wide"><small>FAVOURITE PLAYERS</small><b>{(s.favoritePlayers as unknown[]).filter((n): n is string => typeof n === 'string').slice(0, 5).join(' · ')}</b></li>
            : typeof s.favoritePlayer === 'string' && s.favoritePlayer && <li><small>FAVOURITE PLAYER</small><b>{s.favoritePlayer}</b></li>}
          {typeof s.era === 'string' && nameOf(ERAS, s.era) && <li><small>FAVOURITE ERA</small><b>{nameOf(ERAS, s.era)}</b></li>}
          {typeof s.gmStyle === 'string' && nameOf(GM_STYLES, s.gmStyle) && <li><small>GM STYLE</small><b>{nameOf(GM_STYLES, s.gmStyle)}</b></li>}
          {typeof s.favoriteMode === 'string' && nameOf(FAVORITE_MODES, s.favoriteMode) && <li><small>FAVOURITE MODE</small><b>{nameOf(FAVORITE_MODES, s.favoriteMode)}</b></li>}
          <li><small>TROPHIES</small><b>{Number(s.trophies ?? 0).toLocaleString()}</b></li>
          <li><small>82-0 CHAMPIONSHIPS</small><b>{Number(s.perfectTitles ?? 0).toLocaleString()}</b></li>
          <li><small>PERFECT 98-0 RUNS</small><b>{Number(s.perfect98 ?? 0).toLocaleString()}</b></li>
          <li><small>FRANCHISE TITLES</small><b>{Number(s.titles ?? 0).toLocaleString()}</b></li>
          <li><small>BEST LEAGUE HUNT</small><b>{Number(s.huntWins ?? 0) > 0 ? `Won ${Number(s.huntWins)} hunt${Number(s.huntWins) === 1 ? '' : 's'}` : huntBest > 0 ? `Reached series ${huntBest + 1}` : '—'}</b></li>
          <li><small>RANKED THIS MONTH</small><b style={{ color: season.color }}>{season.name}</b></li>
          <li><small>HUNT PVP</small><b>{d.pvp ? `${d.pvp.rating} (${d.pvp.wins}-${d.pvp.losses})` : '—'}</b></li>
          <li><small>GREATEST PLAYER</small><b>{s.bestPlayer ? `${s.bestPlayer.name} · ${s.bestPlayer.legacy}` : '—'}</b></li>
        </ul>
        <RecentActivity userId={d.profile.id} activity={Array.isArray(s.activity) ? s.activity as { at: number; kind: string; line: string }[] : undefined} />
        {(isMe ? readPlayTime().total : playSeconds) >= 60 && <><small className="showcase-sub">TIME PLAYED · {formatPlayTime(playSeconds)}</small><PlayTimeBar areas={isMe ? readPlayTime().areas : (s.playAreas ?? {}) as Partial<Record<PlayArea, number>>} /></>}
        {(s.showcase ?? []).length > 0 && <><small className="showcase-sub">PICKED FOR THE SHOWCASE</small><ul className="achievement-chips showcase-picks">{(s.showcase ?? []).slice(0, 3).map(t => <li key={t}><b>{t}</b></li>)}</ul></>}
        {(s.relicShelf?.ids ?? []).length > 0 && <><small className="showcase-sub">RELIC MUSEUM{s.relicShelf!.secrets ? ` · ${s.relicShelf!.secrets} SECRET${s.relicShelf!.secrets === 1 ? '' : 'S'}` : ''}</small><ul className="relic-museum">{s.relicShelf!.ids.filter(id => RELIC_BY_ID.has(id)).map(id => { const r = RELIC_BY_ID.get(id)!; return <li key={id} className={`r-${r.rarity}`} title={`${r.name} (${RELIC_RARITY[r.rarity].name})`}><RelicArt id={id} size={44} /><small>{r.name}</small></li>; })}</ul></>}
        {rarest.length > 0 && <><small className="showcase-sub">RAREST ACHIEVEMENTS</small><ul className="achievement-chips showcase-rare">{rarest.map(id => <li key={id}><b>{ACHIEVEMENT_BY_ID.get(id)?.name ?? id.replace(/^mode-/, '')}</b><small>{rarity[id]}% of GMs</small></li>)}</ul></>}
        {!isMe && <GmCompare them={d.profile} />}
        {!isMe && d.pvp?.squad != null && <FriendlyMatch theirs={d.pvp.squad} username={d.profile.username} />}
        {!isMe && s.myPlayer != null && <PlayerOneOnOne theirs={s.myPlayer} username={d.profile.username} level={d.profile.level} />}
      </div>
    </section>
    <section className="locker-bay profile-card">
      <div className="profile-head">
        <ProfileIcon id={d.profile.icon} size={56} title={`${d.profile.username}'s icon`} />
        <div className="profile-level"><small>LEVEL</small><b>{d.profile.level}</b></div>
        <div className="profile-progress"><strong><NameTag name={`@${d.profile.username}`} accountId={d.profile.id} icon={null} color={d.profile.color} title={d.profile.title} /></strong>{honorTitles(s).length > 0 && <span className="profile-honors">{honorTitles(s).map(t => <em key={t}>{t}</em>)}</span>}<small>{d.profile.xp.toLocaleString()} Court Score · {followerCount} follower{followerCount === 1 ? '' : 's'} · ranked {season.name} this month</small></div>
      </div>
      <div className="hunt-over-stats locker-totals">
        <div><small>GM TITLES</small><b>{Number(s.titles ?? 0)}</b></div><div><small>SEASONS</small><b>{Number(s.seasons ?? 0)}</b></div><div><small>HALL OF FAMERS</small><b>{Number(s.hallOfFame ?? 0)}</b></div>
        <div><small>HUNTS WON</small><b>{Number(s.huntWins ?? 0)}</b></div><div><small>REBUILD STARS</small><b>{Number(s.rebuildStars ?? 0)}</b></div><div><small>PVP</small><b>{d.pvp ? d.pvp.rating : '—'}</b></div>
        <div title={playTop ? `Most in ${AREA_LABEL[playTop]}` : undefined}><small>TIME PLAYED</small><b>{playSeconds > 0 ? formatPlayTime(playSeconds) : '—'}</b></div>
      </div>
      {!isMe && acct.status === 'signedIn' && <div className="contest-actions">
        <ProfileFollow key={d.profile.id} id={d.profile.id} username={d.profile.username} />
        <button className="link-button" onClick={() => void report(d.profile.id, 'Name or profile').then(() => setMsg('Reported. Thanks: we will take a look.'), e => setMsg(String(e.message ?? e)))}>Report name</button>
      </div>}
      {msg && <p className="hint-text" role="status">{msg}</p>}
    </section>
    <ProfileCareers key={d.profile.id} id={d.profile.id} />
    <section className="locker-bay">
      <h2><PixelIcon name="trophy" size={18} /> Achievements ({d.achievements.length})</h2>
      {d.achievements.length ? <ul className="achievement-chips">{d.achievements.map(id => { const a = ACHIEVEMENT_BY_ID.get(id); return <li key={id} title={a?.description}><b>{a?.name ?? id}</b>{rarity[id] != null && <small>{rarity[id]}% of GMs</small>}</li>; })}</ul> : <p className="empty-state">None yet.</p>}
    </section>
    {d.rebuild.length > 0 && <section className="locker-bay"><h2><PixelIcon name="chart" size={18} /> Rebuilds</h2>
      <ul className="profile-rebuilds">{d.rebuild.map(r => { const sc = SCENARIOS.find(x => x.id === r.scenario); return <li key={r.scenario}><b>{sc?.title ?? r.scenario}</b><span className="rb-stars">{'★'.repeat(r.stars)}{'☆'.repeat(3 - r.stars)}</span><small>best {r.best.toLocaleString()}{r.title_in ? ` · title in year ${r.title_in}` : ''}</small></li>; })}</ul></section>}
    <p className="hint-text"><button className="link-button" onClick={() => void navigator.clipboard?.writeText(`${location.origin}/#/u/${d.profile.username}`).then(() => setMsg('Profile link copied.'))}>Copy profile link</button>{s.bestPlayer ? ` · Greatest player: ${s.bestPlayer.name} (Legacy ${s.bestPlayer.legacy})` : ''} {isMe ? '' : <button className="link-button" onClick={() => onUser('')}>All boards</button>}</p>
  </>;
}

function ProfileCareers({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  return <details className="locker-bay" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Best created players</summary>
    {open && <ProfileCareerRows id={id} />}
  </details>;
}

function ProfileCareerRows({ id }: { id: string }) {
  const [players, setPlayers] = useState<Record<string, unknown>[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void loadProfileCareers(id).then(rows => { if (live) setPlayers(rows); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [id]);
  if (failed) return <p role="alert">Could not load careers. Reopen this section to retry.</p>;
  if (!players) return <p className="hint-text" role="status">Loading career stats…</p>;
  if (!players.length) return <p className="empty-state">No retired careers yet.</p>;
  return <div className="feature-table-scroll"><table className="db-table"><thead><tr><th className="col-name">Player</th><th>Legacy</th><th>Seasons</th><th>PPG</th><th>RPG</th><th>APG</th><th>Titles</th><th>MVPs</th><th className="col-name">Hall of Fame</th></tr></thead>
    <tbody>{players.map(pl => <tr key={String(pl.career_id)}><td className="col-name"><span className="cv-inline-avatar"><PlayerAvatar playerId={String(pl.name)} primaryColor="#f47b20" secondaryColor="#f4f0e6" size={24} /></span>{String(pl.name)}</td><td>{String(pl.legacy)}</td><td>{String(pl.seasons)}</td><td>{String(pl.ppg)}</td><td>{String(pl.rpg)}</td><td>{String(pl.apg)}</td><td>{String(pl.titles)}</td><td>{String(pl.mvps)}</td><td className="col-name">{pl.hall_of_fame === 'first-ballot' ? 'First ballot' : pl.hall_of_fame === 'yes' ? 'Yes' : '—'}</td></tr>)}</tbody>
  </table></div>;
}
