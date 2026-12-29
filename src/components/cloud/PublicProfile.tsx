import { useEffect, useState } from 'react';
import { useAccount } from '../../cloud/account';
import { achievementRarity, loadProfile, loadProfileCareers, report } from '../../cloud/boards';
import { decodeFlag } from '../../cloud/clanFlag';
import { relationTo, useFollows } from '../../cloud/friends';
import { lastSeenLabel } from '../../cloud/lastSeen';
import { currentSeason, tierFor } from '../../cloud/ranked';
import { loadVisitors, noteProfileView } from '../../cloud/social';
import { myAvatarCode } from '../../profile/avatarCode';
import { HONORS } from '../../profile/cosmetics';
import { MODE_ACHIEVEMENT_BY_ID } from '../../profile/modeAchievements';
import { equipped } from '../../profile/profile';
import { RELIC_BY_ID, RELIC_RARITY } from '../../relics/relics';
import { formatPlayTime, readPlayTime, type PlayArea } from '../../retention/playTime';
import { ACHIEVEMENT_BY_ID } from '../../simulation/frontOffice';
import { SCENARIOS } from '../../simulation/rebuildScenarios';
import { CodeAvatar } from '../AvatarFrame';
import { PixelIcon } from '../PixelIcon';
import { PlayerAvatar } from '../PlayerAvatar';
import { NameTag } from '../ProfileIcon';
import { AboutDetails, ProfileRecord, aboutTags, countRow, huntRow, type RecordGroup } from '../ProfileParts';
import type { PublicStatue } from '../../career/statues';
import { PublicStatues } from '../statues/PublicStatues';
import { RelicArt } from '../relics/RelicArt';
import '../relics/relics.css';
import { FlagArt } from './ClanFlag';
import { DeveloperTitle } from './DeveloperRewards';
import { FriendlyMatch, PlayerOneOnOne } from './FriendlyMatch';
import { GmAwardBadges } from './GmAwards';
import { GmCompare } from './GmCompare';
import { ManageGm, ProfileFollow } from './friends/ManageGm';
import { FeaturedTrophy, PlayTimeBar, ProfileBanner, RecentActivity, type Featured } from './ProfileExtras';
import { RankedBadge } from './RankedBadge';

type Loaded = NonNullable<Awaited<ReturnType<typeof loadProfile>>>;
type Stats = Record<string, unknown> & { bestPlayer?: { name: string; legacy: number } | null; ranked?: Record<string, number>; relicShelf?: { ids: string[]; secrets: number }; showcase?: string[]; statues?: PublicStatue[] };

/** The leaderboard honors on a public profile (server-granted, in its stats). */
const honorTitles = (s: Stats) => (Array.isArray(s.honors) ? s.honors : []).map(h => HONORS.find(x => x.id === h)?.title).filter((t): t is string => !!t);

/** An achievement from the board by its stored id: GM Mode's own, or `mode-` and a mode achievement's id. */
export function achievementOf(id: string): { name: string; description?: string } {
  return ACHIEVEMENT_BY_ID.get(id) ?? MODE_ACHIEVEMENT_BY_ID.get(id.replace(/^mode-/, '')) ?? { name: id.replace(/^mode-/, '').replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()) };
}

/** What a GM has done, from their synced stats. Everything here shows only here on the page. */
export function publicRecord(s: Stats, pvp: Loaded['pvp']): RecordGroup[] {
  const n = (key: string) => Number(s[key] ?? 0) || 0;
  const points = (s.ranked ?? {})[currentSeason()] ?? 0, tier = tierFor(points).tier;
  return [
    { title: 'GM Mode', icon: 'team', rows: [countRow('Titles', n('titles')), countRow('Seasons', n('seasons')), countRow('Rebuild stars', n('rebuildStars'))] },
    { title: 'Career Mode', icon: 'jersey', rows: [
      s.bestPlayer ? { label: 'Greatest player', value: `${s.bestPlayer.name} · ${s.bestPlayer.legacy}` } : { label: 'Greatest player', value: '—', none: true },
      countRow('Hall of Famers', n('hallOfFame'))] },
    { title: 'Challenges', icon: 'star', rows: [countRow('82-0 titles', n('perfectTitles')), countRow('Perfect 98-0 runs', n('perfect98')), huntRow(n('huntWins'), n('huntBest'))] },
    { title: 'Online', icon: 'crown', rows: [
      { label: 'Ranked this month', value: tier.name, color: points ? tier.color : undefined, none: !points },
      pvp ? { label: 'Hunt PvP', value: `${pvp.rating} (${pvp.wins}-${pvp.losses})` } : { label: 'Hunt PvP', value: '—', none: true },
      countRow('Trophies', n('trophies'))] },
  ];
}

/** Another GM's profile, or yours as others see it: who they are, About, the record, the showcase, then the rest. */
export function PublicProfile({ username, onUser }: { username: string; onUser: (u: string) => void }) {
  const acct = useAccount();
  const [data, setData] = useState<{ key: string; p: Loaded | null } | null>(null);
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
  const isMe = !!d && acct.userId === d.profile.id;
  useEffect(() => { if (!isMe) return; let live = true; loadVisitors().then(v => { if (live) setVisitors(v); }, () => {}); return () => { live = false; }; }, [isMe]);
  if (d === undefined) return <p className="hint-text" role="status">Loading the profile…</p>;
  if (!d) return <p className="empty-state">No GM called @{username}.</p>;

  const s = d.profile.stats as Stats, name = d.profile.username;
  // Your own profile shows your character as it is on this device (the online copy updates when you sync).
  const avatar = (isMe ? myAvatarCode(equipped().avatarFrame) : null) ?? d.profile.avatar;
  // The count was read with the profile: a follow or unfollow since then moves it by one.
  const iFollow = myFollows.loaded ? ['friends', 'following'].includes(relationTo(myFollows, d.profile.id)) : d.following;
  const followers = d.followers + Number(iFollow) - Number(d.following);
  const seen = isMe ? 'Online now' : lastSeenLabel(s.lastSeen), online = seen === 'Online now';
  const honors = honorTitles(s);

  const tags = aboutTags(s.era, s.gmStyle, s.favoriteMode);
  const city = typeof s.favoriteTeam === 'string' && s.favoriteTeam ? s.favoriteTeam : undefined;
  const listed = (Array.isArray(s.favoritePlayers) ? s.favoritePlayers as unknown[] : []).filter((n): n is string => typeof n === 'string').slice(0, 5);
  const players = listed.length ? listed : typeof s.favoritePlayer === 'string' && s.favoritePlayer ? [s.favoritePlayer] : [];

  const featured = s.featured as Featured | null | undefined;
  const picks = (s.showcase ?? []).slice(0, 3).filter(t => t !== featured?.name);
  const relics = (s.relicShelf?.ids ?? []).filter(id => RELIC_BY_ID.has(id)), secrets = s.relicShelf?.secrets ?? 0;

  // Your own time played counts this device too (the online copy catches up when you sync).
  const clock = isMe ? readPlayTime() : null;
  const seconds = Math.max(Number(s.playSeconds ?? 0) || 0, clock?.total ?? 0);
  const areas = clock?.areas ?? (s.playAreas ?? {}) as Partial<Record<PlayArea, number>>;
  const canPlay = !isMe && (d.pvp?.squad != null || s.myPlayer != null || acct.status === 'signedIn');

  return <>
    <section className="locker-bay profile-showcase public-top" aria-label={`@${name}`}>
      <div className="showcase-stage">
        {avatar ? <><CodeAvatar code={avatar} size={132} title={`${name}'s portrait`} /><CodeAvatar code={avatar} full size={150} title={`${name}'s character`} /></>
          : <p className="hint-text">No character online yet.</p>}
      </div>
      <div className="showcase-facts">
        <ProfileBanner banner={typeof s.banner === 'string' ? s.banner : undefined} flag={d.clan?.flag ? <FlagArt flag={decodeFlag(d.clan.flag)} width={150} /> : undefined}>
          <h2 data-jump={`@${name}`}><NameTag name={`@${name}`} icon={d.profile.icon} color={d.profile.color} title={d.profile.title} /></h2>
          <DeveloperTitle title={d.developerTitle} />
          {typeof s.bio === 'string' && s.bio && <p className="profile-bio">{s.bio}</p>}
        </ProfileBanner>
        <dl className="public-keys">
          <div><dt>Level</dt><dd>{d.profile.level}</dd></div>
          <div><dt>Court Score</dt><dd>{d.profile.xp.toLocaleString()}</dd></div>
          <div><dt>Follower{followers === 1 ? '' : 's'}</dt><dd>{followers.toLocaleString()}</dd></div>
        </dl>
        {seen && <p className={`last-seen ${online ? 'online' : ''}`}><i aria-hidden="true" /> {online ? 'Online now' : `Last seen ${seen}`}
          {isMe && visitors && <span className="hint-text"> · {visitors.today} visitor{visitors.today === 1 ? '' : 's'} today, {visitors.week} this week</span>}</p>}
        {d.clan && <p className="profile-clan">{d.clan.flag ? <FlagArt flag={decodeFlag(d.clan.flag)} width={42} title={`${d.clan.name} flag`} /> : <PixelIcon name="team" size={16} />}<span><small>CLAN</small><b>{d.clan.name}</b> [{d.clan.tag}]</span></p>}
        <GmAwardBadges userId={d.profile.id} /><RankedBadge userId={d.profile.id} />
        {honors.length > 0 && <span className="profile-honors">{honors.map(t => <em key={t}>{t}</em>)}</span>}
        <div className="contest-actions">
          {isMe && <button className="primary" onClick={() => { location.hash = '#/profile'; }}>Edit your profile</button>}
          {!isMe && acct.status === 'signedIn' && <ProfileFollow key={d.profile.id} id={d.profile.id} username={name} />}
          <button className="link-button" onClick={() => void navigator.clipboard?.writeText(`${location.origin}/#/u/${name}`).then(() => setMsg('Profile link copied.'))}>Copy profile link</button>
        </div>
        {!isMe && acct.status === 'signedIn' && <details className="public-more"><summary>Block or report</summary><div className="contest-actions">
          <ManageGm key={d.profile.id} id={d.profile.id} username={name} />
          <button className="link-button" onClick={() => void report(d.profile.id, 'Name or profile').then(() => setMsg('Reported. Thanks: we will take a look.'), e => setMsg(String(e.message ?? e)))}>Report name</button>
        </div></details>}
        {msg && <p className="hint-text" role="status">{msg}</p>}
      </div>
    </section>

    {(tags.length > 0 || city || players.length > 0) && <section className="locker-bay">
      <h2><PixelIcon name="user" size={18} /> About</h2>
      <AboutDetails tags={tags} city={city} players={players.map(name => ({ name }))} />
    </section>}

    <ProfileRecord groups={publicRecord(s, d.pvp)} />

    {canPlay && <section className="locker-bay">
      <h2><PixelIcon name="trade" size={18} /> Play and compare</h2>
      {(d.pvp?.squad != null || s.myPlayer != null) && <div className="profile-play">
        {d.pvp?.squad != null && <FriendlyMatch theirs={d.pvp.squad} username={name} />}
        {s.myPlayer != null && <PlayerOneOnOne theirs={s.myPlayer} username={name} level={d.profile.level} />}
      </div>}
      <GmCompare them={d.profile} />
    </section>}

    <PublicStatues statues={s.statues} />

    {(featured?.name || picks.length > 0 || relics.length > 0) && <section className="locker-bay">
      <h2><PixelIcon name="trophy" size={18} /> Showcase</h2>
      {featured?.name && <div className="profile-block"><FeaturedTrophy featured={featured} /></div>}
      {picks.length > 0 && <div className="profile-block"><h3>Picked for the shelf</h3><ul className="achievement-chips">{picks.map(t => <li key={t}><b>{t}</b></li>)}</ul></div>}
      {relics.length > 0 && <div className="profile-block"><h3>Relic museum{secrets ? ` · ${secrets} secret${secrets === 1 ? '' : 's'}` : ''}</h3>
        <ul className="relic-museum">{relics.map(id => { const r = RELIC_BY_ID.get(id)!; return <li key={id} className={`r-${r.rarity}`} title={`${r.name} (${RELIC_RARITY[r.rarity].name})`}><RelicArt id={id} size={44} /><small>{r.name}</small></li>; })}</ul></div>}
    </section>}

    <div className="profile-pair">
      <RecentActivity userId={d.profile.id} activity={Array.isArray(s.activity) ? s.activity as { at: number; kind: string; line: string }[] : undefined} />
      {seconds >= 60 && <section className="locker-bay">
        <h2><PixelIcon name="hourglass" size={18} /> Time played <small className="locker-count">{formatPlayTime(seconds)}</small></h2>
        <PlayTimeBar areas={areas} />
      </section>}
    </div>

    <ProfileAchievements key={`a-${d.profile.id}`} ids={d.achievements} rarity={rarity} />
    {d.rebuild.length > 0 && <section className="locker-bay"><h2><PixelIcon name="chart" size={18} /> Rebuilds</h2>
      <ul className="profile-rebuilds">{d.rebuild.map(r => { const sc = SCENARIOS.find(x => x.id === r.scenario); return <li key={r.scenario}><b>{sc?.title ?? r.scenario}</b><span className="rb-stars">{'★'.repeat(r.stars)}{'☆'.repeat(3 - r.stars)}</span><small>best {r.best.toLocaleString()}{r.title_in ? ` · title in year ${r.title_in}` : ''}</small></li>; })}</ul></section>}
    <ProfileCareers key={d.profile.id} id={d.profile.id} />
    {!isMe && <p className="hint-text"><button className="link-button" onClick={() => onUser('')}>All boards</button></p>}
  </>;
}

/** How many achievements show before "Show all". */
const ACHIEVEMENTS_SHOWN = 12;

/** Their achievements, the rarest first. */
function ProfileAchievements({ ids, rarity }: { ids: string[]; rarity: Record<string, number> }) {
  const [all, setAll] = useState(false);
  const sorted = [...ids].sort((a, b) => (rarity[a] ?? 101) - (rarity[b] ?? 101));
  const shown = all ? sorted : sorted.slice(0, ACHIEVEMENTS_SHOWN);
  return <section className="locker-bay">
    <h2><PixelIcon name="trophy" size={18} /> Achievements <small className="locker-count">{ids.length}</small></h2>
    {ids.length ? <ul className="achievement-chips">{shown.map((id, i) => { const a = achievementOf(id); return <li key={id} title={a.description} className={i < 3 && rarity[id] != null ? 'rarest' : undefined}><b>{a.name}</b>{rarity[id] != null && <small>{rarity[id]}% of GMs</small>}</li>; })}</ul> : <p className="empty-state">None yet.</p>}
    {ids.length > ACHIEVEMENTS_SHOWN && <button className="link-button achievement-more" aria-expanded={all} onClick={() => setAll(v => !v)}>{all ? 'Show the rarest' : `Show all ${ids.length}`}</button>}
  </section>;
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
