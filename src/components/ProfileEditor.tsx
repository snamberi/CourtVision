import { useEffect, useMemo, useState } from 'react';
import { displayRating } from '../simulation/engine/overall';
import { readFavorites, setFavorites, favoritePlayers, withPlayers, REAL_FRANCHISES, FAVORITES_EVENT, FAV_BOOST, FAV_PLAYERS_MAX, type FavPlayer } from '../profile/favorites';
import { readPublicProfile, setPublicProfile, bioProblem, BIO_MAX, PUBLIC_PROFILE_EVENT, ERAS, GM_STYLES, FAVORITE_MODES, nameOf } from '../profile/publicProfile';
import { localName, setLocalName, rankTitles, TITLES } from '../profile/profile';
import { earnedExtraTitles, type UnlockContext } from '../profile/cosmetics';
import { readLegacy } from '../storage/gmLegacy';
import { ACHIEVEMENT_BY_ID } from '../simulation/frontOffice';
import { earnedModeAchievements, MODE_ACHIEVEMENT_BY_ID } from '../profile/modeAchievements';
import { usernameProblem } from '../lib/names';
import { nameChangeLine, nextNameChange, type NameChangeStatus } from '../profile/nameRule';
import { fetchNameChange } from '../cloud/nameChange';
import { updateProfile } from '../cloud/account';
import { syncNow } from '../cloud/sync';
import { PixelIcon } from './PixelIcon';
import { TeamLogo } from './TeamLogo';
import { PlayerAvatar } from './PlayerAvatar';
import './profileEditor.css';

/*
 * The About part of your card (the Profile tab): your bio, favourite team and players, era, GM style, favourite mode
 * and featured trophy, with an Edit profile button. Edit mode changes all of it at once, plus your name: the GM name
 * on the boards when signed in (once every 30 days, enforced by the database) or this device's name when not.
 */

interface Candidate { id: string; name: string; ovr: number; rarity: string; team: string; end: number }
const RARITY: Record<string, string> = { legendary: 'Star', epic: 'Great', rare: 'Good', common: 'Role' };

function useStored() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick(t => t + 1);
    for (const e of [FAVORITES_EVENT, PUBLIC_PROFILE_EVENT, 'storage']) window.addEventListener(e, bump);
    return () => { for (const e of [FAVORITES_EVENT, PUBLIC_PROFILE_EVENT, 'storage']) window.removeEventListener(e, bump); };
  }, []);
  return { fav: readFavorites(), pp: readPublicProfile() };
}

/** What you can feature: earned titles and achievements, as `title:`, `ach:` and `mode:` picks. */
function featuredOptions(ctx: UnlockContext, level: number) {
  const titles = [...new Set([...TITLES.filter(t => t.level <= level).map(t => t.name), ...rankTitles(), ...earnedExtraTitles(ctx)])];
  const gm = Object.keys(readLegacy().achievements).filter(id => ACHIEVEMENT_BY_ID.has(id));
  const modes = earnedModeAchievements().filter(id => MODE_ACHIEVEMENT_BY_ID.has(id));
  return { titles, gm, modes };
}
function featuredName(featured: string | undefined) {
  if (!featured) return null;
  const i = featured.indexOf(':'), kind = featured.slice(0, i), id = featured.slice(i + 1);
  if (kind === 'ach') return ACHIEVEMENT_BY_ID.get(id)?.name ?? null;
  if (kind === 'mode') return MODE_ACHIEVEMENT_BY_ID.get(id)?.name ?? null;
  return id || null;
}

/** Your About card, with the edit mode behind Edit profile. */
export function ProfileAbout({ ctx, level, signedIn, username }: { ctx: UnlockContext; level: number; signedIn: boolean; username: string | null }) {
  const [editing, setEditing] = useState(false);
  const { fav, pp } = useStored();
  if (editing) return <ProfileEditMode ctx={ctx} level={level} signedIn={signedIn} username={username} onDone={() => setEditing(false)} />;
  const players = favoritePlayers(fav);
  const team = REAL_FRANCHISES.find(t => t.id === fav.team);
  const tags = [nameOf(ERAS, pp.era) && `${nameOf(ERAS, pp.era)} fan`, nameOf(GM_STYLES, pp.style), nameOf(FAVORITE_MODES, pp.mode) && `Plays ${nameOf(FAVORITE_MODES, pp.mode)} most`].filter(Boolean) as string[];
  const featured = featuredName(pp.featured);
  const empty = !pp.bio && !players.length && !team && !tags.length && !featured;
  return <section className="locker-bay profile-about" aria-label="About you">
    <div className="profile-about-head">
      <h3 className="hunt-subhead">About</h3>
      <button className="primary" onClick={() => setEditing(true)}><PixelIcon name="star" size={14} /> Edit profile</button>
    </div>
    {empty ? <p className="hint-text">Add a bio, your favourite team and players, and a few picks about how you play. They show on your public profile{signedIn ? '' : ' once you sign in'}.</p> : <>
      {pp.bio ? <p className="profile-about-bio">{pp.bio}</p> : <p className="hint-text">No bio yet.</p>}
      {tags.length > 0 && <ul className="profile-about-tags">{tags.map(t => <li key={t}>{t}</li>)}</ul>}
      <div className="profile-about-grid">
        {team && <div className="profile-about-fact"><small>FAVOURITE TEAM</small><span><TeamLogo team={{ teamId: team.id, name: team.city }} size={22} /><b>{team.city}</b></span></div>}
        {featured && <div className="profile-about-fact"><small>FEATURED TROPHY</small><span><PixelIcon name="trophy" size={16} /><b>{featured}</b></span></div>}
      </div>
      {players.length > 0 && <div className="profile-about-players"><small>FAVOURITE PLAYERS</small>
        <ol>{players.map((p, i) => <li key={p.id} className={i === 0 ? 'top' : undefined}><PlayerAvatar playerId={p.name} teamId={p.team} mode="portrait" size={34} title={p.name} /><b>{p.name}</b>{i === 0 && <em>Top pick</em>}</li>)}</ol></div>}
    </>}
  </section>;
}

/** Edit mode: every About field and your name, saved together. */
function ProfileEditMode({ ctx, level, signedIn, username, onDone }: { ctx: UnlockContext; level: number; signedIn: boolean; username: string | null; onDone: () => void }) {
  const start = useMemo(() => ({ fav: readFavorites(), pp: readPublicProfile() }), []);
  const startName = signedIn ? username ?? '' : localName() === 'You' ? '' : localName();
  const [name, setName] = useState(startName);
  const [bio, setBio] = useState(start.pp.bio ?? '');
  const [team, setTeam] = useState(start.fav.team ?? '');
  const [players, setPlayers] = useState<FavPlayer[]>(() => favoritePlayers(start.fav));
  const [era, setEra] = useState(start.pp.era ?? '');
  const [style, setStyle] = useState(start.pp.style ?? '');
  const [mode, setMode] = useState(start.pp.mode ?? '');
  const [featured, setFeatured] = useState(start.pp.featured ?? '');
  const [banner, setBanner] = useState<string>(start.pp.banner ?? 'none');
  const [status, setStatus] = useState<NameChangeStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (signedIn) void fetchNameChange().then(setStatus); }, [signedIn]);

  const nameChanged = name.trim() !== startName;
  const nameLocked = signedIn && !status?.firstFree && !!nextNameChange(status?.changedAt ?? null);
  const nameIssue = !nameChanged ? null : signedIn ? usernameProblem(name) : name.trim().length > 18 ? 'Keep it to 18 characters.' : null;
  const bioIssue = bioProblem(bio);
  const { titles, gm, modes } = featuredOptions(ctx, level);

  const save = async () => {
    if (busy || bioIssue || nameIssue) return;
    setBusy(true); setMsg(null);
    try {
      // The name goes first: if the database refuses it, nothing else changes and you can fix it.
      if (nameChanged) {
        if (signedIn) {
          const problem = await updateProfile({ username: name.trim() });
          if (problem) { setMsg(problem); return; }
        } else setLocalName(name.trim());
      }
      setFavorites(withPlayers({ ...readFavorites(), team: team || undefined }, players));
      setPublicProfile({ bio: bio.replace(/\s+/g, ' ').trim() || undefined, era: era || undefined, style: style || undefined, mode: mode || undefined, featured: featured || undefined, banner });
      if (signedIn) void syncNow();
      onDone();
    } finally { setBusy(false); }
  };

  return <section className="locker-bay profile-about profile-edit" aria-label="Edit your profile">
    <div className="profile-about-head"><h3 className="hunt-subhead">Edit profile</h3></div>
    <form onSubmit={e => { e.preventDefault(); void save(); }}>
      <label className="profile-edit-name"><span>{signedIn ? 'GM name' : 'Profile name'} <small>{name.trim().length}/18</small></span>
        <input className="year-input" value={name} maxLength={18} placeholder={signedIn ? username ?? '' : 'You'} disabled={nameLocked} onChange={e => setName(e.target.value)} />
        <small className={nameLocked ? 'profile-edit-wait' : undefined}>{signedIn ? nameChangeLine(status) : 'Only on this device. Sign in to claim a GM name on the boards.'}</small>
        {nameIssue && <small className="profile-edit-problem" role="alert">{nameIssue}</small>}
      </label>

      <label className="profile-edit-bio"><span>Bio <small>{bio.replace(/\s+/g, ' ').trim().length}/{BIO_MAX}</small></span>
        <textarea className="year-input" rows={3} value={bio} maxLength={BIO_MAX + 20} placeholder="A few lines about you as a GM" onChange={e => setBio(e.target.value)} />
        {bioIssue ? <small className="profile-edit-problem" role="alert">{bioIssue}</small> : <small>No links. Shows on your public profile.</small>}
      </label>

      <label><span>Favourite team</span>
        <span className="profile-edit-team">{team && <TeamLogo team={{ teamId: team, name: REAL_FRANCHISES.find(t => t.id === team)?.city ?? team }} size={24} />}
          <select className="year-input" value={team} onChange={e => setTeam(e.target.value)}>
            <option value="">None</option>
            {REAL_FRANCHISES.map(t => <option key={t.id} value={t.id}>{t.city} ({t.id})</option>)}
          </select></span>
        <small>Picked for you when you choose a team. You can still pick any other.</small>
      </label>

      <FavoritePlayersEditor players={players} onChange={setPlayers} />

      <label><span>Favourite era</span>
        <select className="year-input" value={era} onChange={e => setEra(e.target.value)}><option value="">None</option>{ERAS.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label><span>GM style</span>
        <select className="year-input" value={style} onChange={e => setStyle(e.target.value)}><option value="">None</option>{GM_STYLES.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label><span>Favourite mode</span>
        <select className="year-input" value={mode} onChange={e => setMode(e.target.value)}><option value="">None</option>{FAVORITE_MODES.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label><span>Featured trophy</span>
        <select className="year-input" value={featured} onChange={e => setFeatured(e.target.value)}>
          <option value="">None</option>
          {gm.length + modes.length > 0 && <optgroup label="Achievements">
            {gm.map(id => <option key={id} value={`ach:${id}`}>{ACHIEVEMENT_BY_ID.get(id)!.name}</option>)}
            {modes.map(id => <option key={id} value={`mode:${id}`}>{MODE_ACHIEVEMENT_BY_ID.get(id)!.name}</option>)}
          </optgroup>}
          <optgroup label="Titles">{titles.map(t => <option key={t} value={`title:${t}`}>{t}</option>)}</optgroup>
        </select></label>
      <label><span>Banner behind your name</span>
        <select className="year-input" value={banner} onChange={e => setBanner(e.target.value)}>
          <option value="none">None</option>
          <option value="clan">My clan's flag</option>
          <optgroup label="Team colours">{REAL_FRANCHISES.map(t => <option key={t.id} value={`team:${t.id}`}>{t.city} ({t.id})</option>)}</optgroup>
        </select></label>

      {msg && <p className="backup-msg err profile-edit-msg" role="alert">{msg}</p>}
      <div className="contest-actions profile-edit-actions">
        <button type="submit" className="primary" disabled={busy || !!bioIssue || !!nameIssue}>{busy ? 'Saving…' : 'Save profile'}</button>
        <button type="button" onClick={onDone} disabled={busy}>Cancel</button>
      </div>
      <small className="hint-text profile-edit-note">{signedIn ? 'Shows on your public profile once it syncs.' : 'Sign in to show these on your public profile.'}</small>
    </form>
  </section>;
}

/** Up to FAV_PLAYERS_MAX favourite players: search any player in NBA history, reorder, remove. */
function FavoritePlayersEditor({ players, onChange }: { players: FavPlayer[]; onChange: (next: FavPlayer[]) => void }) {
  const [query, setQuery] = useState('');
  const [pool, setPool] = useState<Candidate[] | null>(null);
  const [loading, setLoading] = useState(false);
  // Every real player at his best season (the Career wheel's list), loaded the first time you search.
  const load = () => {
    if (pool || loading) return;
    setLoading(true);
    Promise.all([import('../history/nbaHistoryData').then(m => m.loadNbaHistory()), import('../career/wheel')])
      .then(([h, w]) => setPool(w.wheelPool(h).map(c => ({ id: c.playerId, name: c.name, ovr: c.ovr, rarity: c.rarity, team: c.team, end: c.end })).sort((a, b) => b.ovr - a.ovr)))
      .catch(() => setPool([])).finally(() => setLoading(false));
  };
  const hits = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q.length < 2 || !pool ? [] : pool.filter(p => p.name.toLowerCase().includes(q) && !players.some(f => f.id === p.id)).slice(0, 8);
  }, [query, pool, players]);
  const full = players.length >= FAV_PLAYERS_MAX;
  const move = (i: number, by: number) => { const next = [...players]; const [p] = next.splice(i, 1); next.splice(i + by, 0, p); onChange(next); };
  return <div className="profile-edit-players"><span>Favourite players <small>{players.length}/{FAV_PLAYERS_MAX}</small></span>
    {players.length > 0 && <ol>{players.map((p, i) => <li key={p.id}>
      <PlayerAvatar playerId={p.name} teamId={p.team} mode="portrait" size={28} title={p.name} /><b>{p.name}</b>{i === 0 && <em>Top pick</em>}
      <span className="profile-edit-player-actions">
        <button type="button" className="link-button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${p.name} up`}>Up</button>
        <button type="button" className="link-button" onClick={() => move(i, 1)} disabled={i === players.length - 1} aria-label={`Move ${p.name} down`}>Down</button>
        <button type="button" className="link-button" onClick={() => onChange(players.filter(x => x.id !== p.id))} aria-label={`Remove ${p.name}`}>Remove</button>
      </span></li>)}</ol>}
    {!full && <input className="year-input" value={query} placeholder={loading ? 'Loading every player…' : 'Search any player in NBA history'} onFocus={load} onChange={e => { setQuery(e.target.value); load(); }} aria-label="Search for a favourite player" />}
    {!full && hits.length > 0 && <ul className="fav-hits" role="listbox" aria-label="Players">{hits.map(p => <li key={p.id}><button type="button" role="option" aria-selected={false} onClick={() => { onChange([...players, { id: p.id, name: p.name, team: p.team }]); setQuery(''); }}>
      <PlayerAvatar playerId={p.name} teamId={p.team} mode="portrait" size={26} /><b>{p.name}</b><small>{RARITY[p.rarity]} · {displayRating(p.ovr)}</small></button></li>)}</ul>}
    <small>Your top pick comes up {Math.round(FAV_BOOST * 100)}% more often when a Career Mode wheel or a League Hunt reel lands on his rarity, until you get him once in that run. The weekly career and the Daily Legend keep the same odds for everyone.</small>
  </div>;
}
