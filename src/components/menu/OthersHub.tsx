import { PageBanner } from '../page/PageBanner';
import { useState } from 'react';
import { modeById, modesIn, type ModeEntry } from '../../menu/modeCatalog';
import { routeHash } from '../../navigation/routes';
import { formatSeasonYear } from '../../simulation/calendar';
import type { SaveSummary } from '../../storage/saves';
import { IS_DESKTOP_BUILD } from '../../appMode';
import { startInstall, downloadsWindows, useInstallState } from '../../pwa/pwa';
import { collectionProgress, type RelicState } from '../../relics/relics';
import { cloudEnabled } from '../../cloud/account';
import { openAccounts } from '../../cloud/signIn';
import { Modal } from '../Modal';
import { PixelIcon } from '../PixelIcon';

interface Props {
  saves: SaveSummary[];
  wallet: RelicState;
  onOpen: (e: ModeEntry) => void;
  onProfile: () => void;
  onBoards: () => void;
  onRelics: () => void;
  onShop: () => void;
  onCloset: () => void;
  onLocker: () => void;
  onFriendList: () => void;
  onRoad: (road: 'season' | 'level' | 'trophy') => void;
  onAchievements: () => void;
  onSettings: () => void;
  onPhone: () => void;
}

export function OthersHub({ saves, wallet, onOpen, onProfile, onBoards, onRelics, onShop, onCloset, onLocker, onFriendList, onRoad, onAchievements, onSettings, onPhone }: Props) {
  const [panel, setPanel] = useState<'Almanac' | 'Credits' | null>(null);
  const install = useInstallState(), collection = collectionProgress(wallet);
  const groups: { title: string; links: { title: string; icon: string; detail?: string; go: () => void }[] }[] = [
    { title: 'Account', links: [
      { title: 'Profile', icon: 'user', go: onProfile },
      ...(cloudEnabled ? [{ title: 'Your account', icon: 'team', detail: 'Password, email, switch or log out', go: () => openAccounts() }] : []),
      { title: 'Settings', icon: 'gear', go: onSettings },
      { title: 'Closet', icon: 'jersey', go: onCloset },
    ] },
    { title: 'Community', links: [
      { title: 'Leaderboards', icon: 'podium', go: onBoards },
      { title: 'Award Races', icon: 'crown', detail: 'GM of the Week, Month and Year', go: () => { location.hash = '#/awards'; } },
      { title: 'Award History', icon: 'medal', go: () => { location.hash = '#/awards/history'; } },
      { title: 'Friends and gifts', icon: 'menuFriends', go: onFriendList },
      ...modesIn('compete').filter(entry => entry.action.kind === 'screen' && entry.id !== 'ranked').map(entry =>
        ({ title: entry.title, icon: entry.icon, go: () => onOpen(entry) })),
    ] },
    { title: 'Progress and rewards', links: [
      { title: 'Achievements', icon: 'star', go: onAchievements },
      { title: 'Season Pass', icon: 'calendar', go: () => onRoad('season') },
      { title: 'Level Road', icon: 'chart', go: () => onRoad('level') },
      { title: 'Trophy Road', icon: 'trophy', go: () => onRoad('trophy') },
      { title: 'Trophy room', icon: 'crown', go: onLocker },
      { title: 'Relic Vault', icon: 'gift', detail: `${collection.owned} / ${collection.total} collected`, go: onRelics },
      { title: 'Shop', icon: 'coin', go: onShop },
    ] },
    { title: 'Game and info', links: [
      { title: 'League Almanac', icon: 'book', go: () => setPanel('Almanac') },
      { title: 'What’s new', icon: 'list', go: () => { location.hash = '#/updates'; } },
      { title: 'Menu phone', icon: 'menuPhone', go: onPhone },
      { title: 'Credits', icon: 'heart', go: () => setPanel('Credits') },
      ...(!IS_DESKTOP_BUILD && install !== 'installed' ? [{
        title: downloadsWindows(install) ? 'Download CourtVision' : 'Install CourtVision',
        icon: 'down',
        go: () => { void startInstall('menu'); },
      }] : []),
    ] },
  ];
  return <>
    <PageBanner scene="street" title="More" note="Friends, your profile and the rest." className="menu-banner" />
    <div className="arena-utility-grid">{groups.map(group => <section className="arena-panel arena-utility-group" key={group.title}>
      <h2>{group.title}</h2>
      {group.links.map(link => <button className="arena-row" key={link.title} type="button" onClick={link.go}>
        <PixelIcon name={link.icon} size={18} /><span className="arena-row-copy"><strong>{link.title}</strong>{link.detail && <small>{link.detail}</small>}</span><span className="arena-chevron" aria-hidden="true">›</span>
      </button>)}
    </section>)}</div>
    {panel && <Modal label={panel} className="arena-dialog" onClose={() => setPanel(null)}>
      <div className="arena-dialog-head"><h2>{panel}</h2><button onClick={() => setPanel(null)}>Close</button></div>
      {panel === 'Almanac' ? (saves.length ? <><p>Choose a league to open its almanac.</p><div className="arena-option-list">{[...saves].sort((a, b) => b.updatedAt - a.updatedAt).map(s =>
        <a className="arena-row" key={s.id} href={routeHash({ saveId: s.id, tab: 'almanac' })}><PixelIcon name="book" /><span className="arena-row-copy"><strong>{s.name}</strong><small>{[s.controlledTeamName, s.season && formatSeasonYear(s.season)].filter(Boolean).join(' · ')}</small></span><span className="arena-chevron" aria-hidden="true">›</span></a>)}</div></>
        : <><p>Start a franchise to build a league almanac. Each saved league keeps its own history.</p><button className="arena-gold" onClick={() => { setPanel(null); onOpen(modeById('franchise')!); }}>New franchise</button></>)
        : <><p>CourtVision is a basketball management and simulation game by NineFoldVision.</p>
          {!IS_DESKTOP_BUILD && <a href="/about.html">About CourtVision</a>}</>}
    </Modal>}
  </>;
}
