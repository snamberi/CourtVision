import { MenuHeading } from '../menu/MenuScreen';
import { SectionLinks } from '../menu/SectionLinks';
import '../extrasRooms.css';
import { PageJumps } from '../PageJumps';
import { useEffect, useState } from 'react';
import { listCareers } from '../../career/storage';
import { careerShelf, careerResume, type CareerMeta } from '../../career/career';
import { countsForCareerRewards } from '../../career/modes';
import { loadRecords, loadAlbum, type HuntRecords } from '../../hunt/storage';
import { readLegacy, legacyTotals, LEGACY_EVENT, type GmLegacy } from '../../storage/gmLegacy';
import { ACHIEVEMENTS } from '../../simulation/frontOffice';
import { SCENARIOS, loadRebuildRecords } from '../../simulation/rebuildChallenge';
import { formatSeasonYear } from '../../simulation/calendar';
import { StatueGarden } from '../statues/StatuePanel';
import { TrophyShelf } from '../TrophyShelf';
import { PixelTrophy } from '../PixelTrophy';
import { PixelIcon } from '../PixelIcon';
import { PlayerAvatar } from '../PlayerAvatar';
import { HallOfFame } from '../career/CareerMode';
import { LegacyPanel } from '../FrontOfficePanels';
import { ProfilePanel, ProgressPanel } from '../ProfilePanel';
import { ProfileRecord, countRow, huntRow, type RecordGroup } from '../ProfileParts';
import { TrophyCase } from '../TrophyCase';
import { RelicShelf } from '../relics/RelicShelf';
import { cloudEnabled, useAccount } from '../../cloud/account';
import { currentSeason, tierFor } from '../../cloud/ranked';
import { loadPerfectRecords } from '../../perfect/storage';
import { totalTrophies } from '../../profile/trophyRoad';
import { AccountBar } from '../cloud/Accounts';
import { noteCareers } from '../../profile/profile';
import { modeStats } from '../../profile/modeAchievements';
import { FEATS_EVENT } from '../../profile/feats';
import { DAILY_EVENT } from '../../profile/dailyGoals';
import { ModeAchievements } from './ModeAchievements';
import '../hunt/hunt.css';
import '../career/career.css';
import './locker.css';

export type ProfileTab = 'profile' | 'progress' | 'trophies' | 'achievements';
const TABS: { id: ProfileTab; label: string }[] = [
  { id: 'profile', label: 'Profile' }, { id: 'progress', label: 'Progress' }, { id: 'achievements', label: 'Achievements' }, { id: 'trophies', label: 'Trophy room' },
];

/**
 * Your player profile in four tabs: Profile (your card, About, your record and showcase), Progress (level, XP, award
 * race, time played, account), Achievements (every one in the game) and Trophy room (what the GM Locker used to be).
 */
export function ProfileHub({ onExit, onCloset, initialTab = 'profile' }: { onExit: () => void; onCloset?: () => void; initialTab?: ProfileTab }) {
  const [tab, setTab] = useState<ProfileTab>(initialTab);
  const [careers, setCareers] = useState<CareerMeta[] | null>(null);
  const [hunt] = useState<HuntRecords>(() => loadRecords());
  const [album] = useState(() => loadAlbum().size);
  const [legacy, setLegacy] = useState<GmLegacy>(() => readLegacy());
  const [rebuild] = useState(() => loadRebuildRecords());
  const [rarity, setRarity] = useState<Record<string, number>>({});
  const [modes, setModes] = useState(() => modeStats());
  const [perfect] = useState(() => loadPerfectRecords());
  const acct = useAccount();
  useEffect(() => {
    let live = true;
    listCareers().then(c => { noteCareers(c); if (live) { setCareers(c); setModes(modeStats()); } });
    if (cloudEnabled) void import('../../cloud/boards').then(m => m.achievementRarity()).then(r => { if (live) setRarity(r); }, () => {});
    const onLegacy = () => { setLegacy(readLegacy()); setModes(modeStats()); };
    const events = [LEGACY_EVENT, FEATS_EVENT, DAILY_EVENT];
    for (const e of events) window.addEventListener(e, onLegacy);
    return () => { live = false; for (const e of events) window.removeEventListener(e, onLegacy); };
  }, []);

  // Create Anything careers are just for fun: not on your shelf or in your Hall of Fame.
  const all = (careers ?? []).filter(countsForCareerRewards);
  const shelf = all.flatMap(careerShelf);
  const count = (k: string) => shelf.filter(e => e.key === k).length;
  const best = [...all].filter(m => m.retired).sort((a, b) => b.retired!.legacy - a.retired!.legacy)[0];
  const inducted = all.filter(m => m.retired && m.retired.hallOfFame !== 'no').length;
  const gm = legacyTotals(legacy);
  const daily = Object.values(hunt.daily ?? {});
  const earned = ACHIEVEMENTS.filter(a => legacy.achievements[a.id]);
  const rebuildStars = Object.values(rebuild).reduce((n, r) => n + r.stars, 0);
  const rebuildTitles = Object.values(rebuild).filter(r => r.titleIn != null).length;
  const trophies = shelf.length + hunt.wins + gm.titles + earned.length + rebuildTitles;
  const points = (acct.profile?.stats?.ranked as Record<string, number> | undefined)?.[currentSeason()] ?? 0, tier = tierFor(points).tier;
  // The same four lists as on the public profile, from this device.
  const record: RecordGroup[] = [
    { title: 'GM Mode', icon: 'team', rows: [countRow('Titles', gm.titles), { label: 'Record', value: gm.seasons ? `${gm.wins}-${gm.losses}` : '—', none: !gm.seasons }, countRow('Seasons', gm.seasons), countRow('Rebuild stars', rebuildStars)] },
    { title: 'Career Mode', icon: 'jersey', rows: [
      best ? { label: 'Greatest player', value: `${best.playerId} · ${best.retired!.legacy}` } : { label: 'Greatest player', value: careers ? '—' : '…', none: true },
      // The careers are read a moment after the page opens: no zeros in the meantime.
      ...(careers ? [countRow('Hall of Famers', inducted), countRow('Careers', all.length)] : ['Hall of Famers', 'Careers'].map(label => ({ label, value: '…', none: true })))] },
    { title: 'Challenges', icon: 'star', rows: [countRow('82-0 titles', perfect.titles), countRow('Perfect 98-0 runs', perfect.perfect98), huntRow(hunt.wins, hunt.runs ? hunt.bestStop : 0)] },
    { title: 'Online', icon: 'crown', rows: [
      ...(acct.status === 'signedIn' ? [{ label: 'Ranked this month', value: tier.name, color: points ? tier.color : undefined, none: !points }] : []),
      countRow('Trophies', Math.floor(totalTrophies()))] },
  ];

  return <div className="hunt extras-room locker">
    <MenuHeading art="lockers" line="You, your looks and your trophies." title="Player Profile" onBack={onExit} />
    <AccountBar />
    <SectionLinks label="Profile sections" options={TABS} current={tab} onSelect={setTab} />
    <PageJumps />

    {tab === 'profile' && <ProfilePanel onCloset={onCloset} record={<ProfileRecord title="Your record" groups={record} />} showcase={<><TrophyCase /><RelicShelf /></>} />}
    {tab === 'progress' && <ProgressPanel />}
    {tab === 'achievements' && <>
      <GmAchievements legacy={legacy} rarity={rarity} />
      <ModeAchievements stats={modes} rarity={rarity} />
    </>}

    {tab === 'trophies' && <>
    <p className="hint-text locker-shelf-count"><b>{trophies.toLocaleString()}</b> {trophies === 1 ? 'thing' : 'things'} won across every mode.</p>

    <section className="locker-bay">
      <h2><PixelIcon name="star" size={18} /> Career Mode</h2>
      {careers == null ? <p className="hint-text">Opening the locker…</p> : !all.length ? <p className="empty-state">No careers yet. Create a player in Career Mode and his trophies land here.</p> : <>
        <div className="locker-row">
          <Stat label="Careers" v={all.length} /><Stat label="MVPs" v={count('mvp')} /><Stat label="Titles" v={count('champion')} /><Stat label="Finals MVPs" v={count('fmvp')} />
          <Stat label="All-Star games" v={count('allStar')} /><Stat label="All-NBA 1st" v={count('allLeague1')} /><Stat label="DPOYs" v={count('dpoy')} />
        </div>
        <TrophyShelf entries={shelf} empty="No trophies yet." />
        {best && <div className="locker-best"><PlayerAvatar playerId={best.playerId} primaryColor="#f47b20" secondaryColor="#f4f0e6" size={48} />
          <div><span className="pixel-eyebrow">YOUR GREATEST</span><strong>{best.playerId}</strong>
            <small>Legacy {best.retired!.legacy} · {best.retired!.rank ? `#${best.retired!.rank} all time` : 'outside the Top 100'} · {careerResume(best).pts.toLocaleString()} points</small></div></div>}
        <StatueGarden careers={careers} />
        <h3 className="hunt-subhead">Hall of Fame</h3>
        <HallOfFame careers={all} />
      </>}
    </section>

    <section className="locker-bay">
      <h2><PixelIcon name="trophy" size={18} /> League Hunt</h2>
      <div className="locker-row">
        <Stat label="Hunts played" v={hunt.runs} /><Stat label="Hunts won" v={hunt.wins} gold={hunt.wins > 0} /><Stat label="Furthest series" v={hunt.runs ? `${hunt.bestStop + 1} of 10` : '—'} />
        <Stat label="Daily Legends" v={daily.length} /><Stat label="Daily wins" v={daily.filter(d => d.won).length} /><Stat label="Album cards" v={album} />
      </div>
      {hunt.wins > 0 ? <div className="locker-hunt-cups">{Array.from({ length: Math.min(hunt.wins, 20) }, (_, i) => <PixelTrophy key={i} award="champion" size={34} title="League Hunt won" />)}{hunt.wins > 20 && <span>+{hunt.wins - 20}</span>}</div>
        : <p className="hint-text">Beat the boss in League Hunt to put a cup here.</p>}
    </section>

    <section className="locker-bay">
      <h2><PixelIcon name="chart" size={18} /> Rebuild Challenge</h2>
      <ul className="locker-achievements">{SCENARIOS.map(sc => { const r = rebuild[sc.id]; return <li key={sc.id} className={r?.titleIn ? 'got' : ''}>
        <PixelTrophy award="champion" size={30} dim={!r?.titleIn} />
        <div><b>{sc.title}</b><small>{sc.team} {formatSeasonYear(sc.startYear)} · {r ? `${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)} · best ${r.best.toLocaleString()}${r.titleIn ? ` · title in year ${r.titleIn}` : ''}` : 'Not played yet'}</small></div>
      </li>; })}</ul>
    </section>

    <section className="locker-bay">
      <h2><PixelIcon name="team" size={18} /> Front office</h2>
      <div className="locker-row">
        <Stat label="Leagues" v={gm.leagues} /><Stat label="Seasons" v={gm.seasons} /><Stat label="Record" v={gm.seasons ? `${gm.wins}-${gm.losses}` : '—'} /><Stat label="Titles" v={gm.titles} gold={gm.titles > 0} />
      </div>
      <LegacyPanel legacy={legacy} table />
    </section>
    </>}
  </div>;
}

/** GM Mode's achievements. A secret one stays off the list until you have it. */
function GmAchievements({ legacy, rarity }: { legacy: GmLegacy; rarity: Record<string, number> }) {
  return <section className="locker-bay">
    <h2><PixelIcon name="team" size={18} /> GM Mode achievements <small className="locker-count">{ACHIEVEMENTS.filter(a => legacy.achievements[a.id]).length}/{ACHIEVEMENTS.length}</small></h2>
    <p className="hint-text">These count in official leagues (Sandbox and God Mode leagues don't).</p>
    <ul className="locker-achievements">{ACHIEVEMENTS.filter(a => !a.secret || legacy.achievements[a.id]).map(a => { const got = legacy.achievements[a.id]; return <li key={a.id} className={got ? 'got' : ''}>
      <PixelTrophy award={a.icon} size={30} dim={!got} />
      <div><b>{a.name}</b><small>{a.description}</small>{got && <small className="locker-when">{formatSeasonYear(got.season)} · {got.leagueName}</small>}{rarity[a.id] != null && <small className="locker-rarity">{rarity[a.id]}% of GMs have this</small>}</div>
    </li>; })}</ul>
  </section>;
}

function Stat({ label, v, gold }: { label: string; v: number | string; gold?: boolean }) {
  return <div className={gold ? 'gold' : ''}><small>{label.toUpperCase()}</small><b>{v}</b></div>;
}
