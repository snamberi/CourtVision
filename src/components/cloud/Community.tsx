import { MenuHeading } from '../menu/MenuScreen';
import { SectionLinks } from '../menu/SectionLinks';
import '../extrasRooms.css';
import { PageJumps } from '../PageJumps';
import { hasOwnerAccess } from '../../profile/ownerAccess';
import { useState } from 'react';
import { AccountBar } from './Accounts';
import { cloudEnabled, useAccount, deleteAccount, updateProfile } from '../../cloud/account';
import { syncNow } from '../../cloud/sync';
import type { BoardSpec } from '../../cloud/boards';
import { currentSeason, seasonLabel, tierFor, TIERS } from '../../cloud/ranked';
import { PERFECT_LEGACY_MILESTONE_WINS, perfectHardWeek, perfectLegacyWeeks, perfectWeeklyBoard } from '../../perfect/rules';
import { weekKey } from '../../retention/week';
import { weeklyRebuild, weeklyCareer } from '../../retention/weekly';
import { LeaderHistory } from './LeaderHistory';
import { TITLES, levelFor, totalXp, rankTitles, equip } from '../../profile/profile';
import { usernameProblem } from '../../lib/names';
import { FindGm } from './friends/FindGms';
import { BoardTable } from './BoardTable';
import { PvpArena } from './PvpArena';
import { openSignIn } from '../../cloud/signIn';
import { PixelIcon } from '../PixelIcon';
import { NameTag } from '../ProfileIcon';
import '../hunt/hunt.css';
import '../locker/locker.css';
import { PublicProfile } from './PublicProfile';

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
    <MenuHeading title={user ? 'GM profile' : 'Community'} onBack={user ? back?.go ?? (() => onUser(null)) : onExit} backLabel={user ? back?.label ?? 'Community' : 'Main Menu'} />
    {cloudEnabled && !user && <SectionLinks label="Community sections" options={tabs.map(([id, label]) => ({ id, label }))} current={tab} onSelect={setTab} />}
    <PageJumps />
    {!cloudEnabled ? <><p className="empty-state">Accounts and online leaderboards are not switched on for this site yet.</p></>
      : user ? <PublicProfile username={user} onUser={onUser} />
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
  if (acct.status !== 'signedIn') return <section className="locker-bay"><h2>Sign in</h2><p className="hint-text">A free account keeps your level, trophies, records and career results on every device and puts you on the online leaderboards. Sign in with Discord, Google, or email.</p><button className="primary" onClick={openSignIn}>Sign in</button></section>;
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
    <p className="hint-text">Signed in{acct.email ? ` as ${acct.email}` : ''}{acct.provider ? ` with ${acct.provider[0].toUpperCase()}${acct.provider.slice(1)}` : ''}. Level {p?.level ?? 1} · {(p?.xp ?? 0).toLocaleString()} Court Score online.</p>
    <div className="contest-actions">
      {p?.username && <button className="primary" onClick={() => onUser(p.username!)}>Your public profile</button>}
      {p?.username && <button onClick={() => void navigator.clipboard?.writeText(`${location.origin}/#/u/${p.username}`).then(() => setMsg({ text: 'Profile link copied.', ok: true }))}>Copy profile link</button>}
      <button onClick={() => void syncNow()} disabled={acct.sync.state === 'syncing'}>{acct.sync.state === 'syncing' ? 'Syncing…' : 'Sync now'}</button>
    </div>
    <p className={`hint-text sync-line ${acct.sync.state}`}>{acct.sync.state === 'error' ? `Sync problem: ${acct.sync.message}` : acct.sync.at ? `Synced ${new Date(acct.sync.at).toLocaleTimeString()}.` : 'Not synced yet this visit.'} GM leagues and careers in progress stay on each device; use Backup everything to move them.</p>
    <h3 className="hunt-subhead">Title on the boards</h3>
    <select className="year-input" value={p?.title ?? ''} onChange={e => { equip({ title: e.target.value }); void updateProfile({ title: e.target.value }); }} aria-label="Title">{titles.map(t => <option key={t} value={t}>{t}</option>)}</select>
    <h3 className="hunt-subhead">Change your GM name</h3>
    <p className="hint-text">You can change your GM name once every 30 days. Your first pick in place of a generated name is free.</p>
    <form className="signin-email" onSubmit={e => { e.preventDefault(); void rename(); }}><div><input className="year-input" value={name} maxLength={18} onChange={e => setName(e.target.value)} placeholder={p?.username ?? ''} /><button type="submit" disabled={name.trim().length < 3}>Change</button></div></form>
    {msg && <p className={`backup-msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.text}</p>}
    <div className="contest-actions account-danger">
      {!sure ? <button className="link-button" onClick={() => setSure(true)}>Delete account…</button>
        : <><button className="danger" onClick={() => void deleteAccount().then(e => setMsg(e ? { text: e, ok: false } : { text: 'Account deleted.', ok: true }))}>Delete my account and online data</button><button onClick={() => setSure(false)}>Cancel</button></>}
    </div>
    {sure && <p className="hint-text">Deletes your account, profile, cloud progress and every leaderboard entry. Progress on this device stays.</p>}
  </section></>;
}
