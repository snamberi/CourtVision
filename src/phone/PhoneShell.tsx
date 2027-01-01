import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useScreen } from './screen';
import { FRANCHISE_HUBS, NAV_ICONS, hubForTab, isTradePart, listedNavItems, managementMenuFor, type HubId, type LeagueSettingsSub, type NavContext, type NavItem } from '../navigation/menu';
import { SANDBOX_TABS } from '../navigation/permissions';
import type { FeatureStatus } from '../tutorial/unlocks';
import { DiscordLink } from '../components/DiscordLink';
import { IS_DESKTOP_BUILD } from '../appMode';
import { CookieSettingsLink } from '../consent/ConsentBanner';
import { PrivacyLink } from '../components/PrivacyLink';
import { PixelIcon } from '../components/PixelIcon';
import { TeamLogo } from '../components/TeamLogo';
import { useStanding } from '../components/FranchiseContext';
import type { League, LeagueTeam } from '../simulation/league';
import { seasonMoment } from '../simulation/seasonMoment';
import { PagePins } from '../components/qol/PagePins';
import { DownloadButton } from '../components/DownloadButton';
import { Sheet } from './Sheet';

const SHORT: Partial<Record<HubId, string>> = { frontOffice: 'Office' };
const hubLabel = (id: HubId) => SHORT[id] ?? FRANCHISE_HUBS.find(h => h.id === id)!.label;

interface Props {
  tab: string;
  sub: LeagueSettingsSub;
  context: NavContext;
  blockedTabs: ReadonlySet<string>;
  sandboxMode: boolean;
  league: League;
  team?: LeagueTeam;
  saveName: string;
  badges: Partial<Record<string, number>>;
  locked: FeatureStatus[];
  onNavigate: (tab: string, sub?: LeagueSettingsSub) => void;
  onSearch: () => void;
  onExit: () => void;
  onUnlockAll: () => void;
  /** Saved, saving, or why it could not be saved. */
  saveNote?: ReactNode;
}

/** A phone's frame around every Franchise page: who and where you are on top, the pages beside this one under it, and the
 * places you go to most at your thumb (down the side when the phone is turned). The Play button sits in its middle. */
export function PhoneShell(p: Props) {
  const [open, setOpen] = useState<HubId | null>(null);
  const hub = hubForTab(p.tab), home = p.tab === 'dashboard';
  const allowed = (item: NavItem) => !p.blockedTabs.has(item.tab) && (p.sandboxMode || !SANDBOX_TABS.has(item.tab));
  const strip = useMemo(() => {
    if (home || !hub) return [];
    const group = managementMenuFor(p.tab, p.context, p.blockedTabs);
    if (group) return group.options.map(o => ({ key: o.id, label: o.label, tab: o.id, sub: undefined as LeagueSettingsSub | undefined, on: o.id === group.current }));
    const items = listedNavItems(FRANCHISE_HUBS.find(h => h.id === hub)!, p.context).filter(allowed);
    const here = items.find(i => i.tab === p.tab && (!i.leagueSettingsSub || i.leagueSettingsSub === p.sub));
    return items.filter(i => i.tab !== 'dashboard' && i.section === here?.section).map(i => ({ key: i.label, label: i.label, tab: i.tab, sub: i.leagueSettingsSub, on: i === here }));
  }, [home, hub, p.tab, p.sub, p.context, p.blockedTabs, p.sandboxMode]); // eslint-disable-line react-hooks/exhaustive-deps
  const standing = useStanding(p.league, p.team), now = seasonMoment(p.league);
  // The record already counts the game being watched, so it stays out of the bar there.
  const line = p.team && p.tab === 'boxscore' ? p.team.name : p.team && standing ? [`${standing.wins}-${standing.losses}`, home ? standing.place : p.team.name, home ? now.date.replace(/, \d{4}$/, '') : ''].filter(Boolean).join(' · ') : `${p.saveName} · ${now.season}`;
  const title = home ? p.team?.name ?? 'Home' : titleOf(p.tab, p.sub);
  const row = useRef<HTMLDivElement>(null), turned = useScreen();
  useEffect(() => { const el = row.current, on = el?.querySelector<HTMLElement>('[aria-current="page"]'); if (el && on) el.scrollLeft = on.offsetLeft - el.clientWidth / 2 + on.clientWidth / 2; }, [p.tab, p.sub, turned]);
  const go = (tab: string, sub?: LeagueSettingsSub) => { setOpen(null); p.onNavigate(tab, sub); };
  const total = (id: HubId) => FRANCHISE_HUBS.find(h => h.id === id)!.items.reduce((sum, i) => sum + (i.partOf ? 0 : p.badges[i.tab] ?? 0), 0);

  return <>
    <header className={`ph-top ${home ? 'is-home' : ''}`}>
      <button type="button" className="ph-crest" onClick={() => go('dashboard')} aria-label="Franchise home">{p.team ? <TeamLogo team={p.team} size={32} /> : <PixelIcon name="court" size={24} />}</button>
      <div className="ph-title"><h1>{title}</h1><small>{line}</small></div>
      {strip.length > 1 && <div className="ph-strip" ref={row} role="navigation" aria-label={`${hubLabel(hub!)} pages`}>
        <button type="button" className="ph-strip-all" onClick={() => setOpen(hub)} aria-haspopup="dialog">{hubLabel(hub!)}<i aria-hidden="true" /></button>
        {strip.map(item => <button type="button" key={item.key} aria-current={item.on ? 'page' : undefined} onClick={() => go(item.tab, item.sub)}>{item.label}{!!p.badges[item.tab] && item.tab !== 'trade' && <em>{p.badges[item.tab]}</em>}</button>)}
      </div>}
      <div className="ph-tools">
        <button type="button" onClick={p.onSearch} aria-label="Find a page"><PixelIcon name="search" size={20} /></button>
        <button type="button" onClick={() => go('inbox')} aria-label={p.badges.inbox ? `Inbox, ${p.badges.inbox} unread` : 'Inbox'}><PixelIcon name="list" size={20} />{!!p.badges.inbox && <em>{p.badges.inbox}</em>}</button>
        <button type="button" onClick={() => setOpen('more')} aria-label="All pages" aria-haspopup="dialog"><PixelIcon name="grid" size={20} /></button>
      </div>
    </header>
    <nav className="ph-bar" aria-label="Quick navigation">
      {(['home', 'myTeam', null, 'frontOffice', 'league'] as const).map(id => {
        if (!id) return <span className="ph-bar-play" key="play" />;
        const data = FRANCHISE_HUBS.find(h => h.id === id)!, current = hub === id, badge = id === 'frontOffice' ? p.badges.trade ?? 0 : 0;
        const first = listedNavItems(data, p.context).find(allowed);
        // The place you are already in opens its list of pages.
        return <button type="button" key={id} data-tour={`hub-${id}`} aria-current={current ? 'page' : undefined} disabled={!first} onClick={() => current && !(id === 'home' && !home) ? setOpen(id) : first && go(badge ? 'tradeOffers' : first.tab)}>
          <PixelIcon name={data.icon} size={22} /><span>{hubLabel(id)}</span>{badge > 0 && <em aria-label={`${badge} trade offers waiting`}>{badge}</em>}
        </button>;
      })}
    </nav>
    {open && <AllPages {...p} hub={open} onHub={setOpen} onClose={() => setOpen(null)} go={go} allowed={allowed} total={total} />}
  </>;
}

const EXTRA: Record<string, string> = { boxscore: 'Game', editor: 'Player', playerDevelopment: 'Player', teamProfile: 'Team' };
function titleOf(tab: string, sub: LeagueSettingsSub): string {
  for (const hub of FRANCHISE_HUBS) for (const item of hub.items) if (item.tab === tab && (!item.leagueSettingsSub || item.leagueSettingsSub === sub)) return isTradePart(tab) ? 'Trade Center' : item.label;
  return EXTRA[tab] ?? 'Court Vision';
}

function AllPages({ hub, onHub, onClose, go, allowed, total, context, badges, tab, sub, locked, onSearch, onExit, onUnlockAll, saveNote }: Props & {
  hub: HubId; onHub: (hub: HubId) => void; onClose: () => void; go: (tab: string, sub?: LeagueSettingsSub) => void; allowed: (item: NavItem) => boolean; total: (hub: HubId) => number;
}) {
  const items = listedNavItems(FRANCHISE_HUBS.find(h => h.id === hub)!, context).filter(allowed);
  const sections = [...new Set(items.map(i => i.section))];
  return <Sheet title="All pages" onClose={onClose} className="ph-pages">
    <div className="ph-segments" role="tablist" aria-label="Parts of the game">{FRANCHISE_HUBS.map(h => <button type="button" role="tab" key={h.id} aria-selected={h.id === hub} onClick={() => onHub(h.id)}>{hubLabel(h.id)}{h.id !== 'more' && total(h.id) > 0 && <i className="ph-dot" />}</button>)}</div>
    {sections.map(section => <div key={section ?? 'all'}>{section && <h3>{section}</h3>}
      <div className="ph-tiles">{items.filter(i => i.section === section).map(i => <button type="button" key={i.label} aria-current={i.tab === tab && (!i.leagueSettingsSub || i.leagueSettingsSub === sub) ? 'page' : undefined} onClick={() => go(i.tab, i.leagueSettingsSub)}>
        <PixelIcon name={NAV_ICONS[i.tab] ?? 'list'} size={22} /><span>{i.label}</span>{!!badges[i.tab] && <em>{badges[i.tab]}</em>}</button>)}</div></div>)}
    {locked.length > 0 && <p className="ph-locked">Opens as you play: {locked.map(l => l.feature.label).join(', ')}. <button type="button" onClick={onUnlockAll}>Open everything now</button></p>}
    <div className="ph-kit"><PagePins name={tab} /><DownloadButton />{saveNote && <small>{saveNote}</small>}</div>
    <footer><button type="button" onClick={() => { onClose(); onSearch(); }}><PixelIcon name="search" size={18} />Search</button><DiscordLink className="ph-discord" label="Discord" /><button type="button" onClick={() => { onClose(); onExit(); }}><PixelIcon name="exit" size={18} />Main menu</button></footer>
    <p className="ph-legal"><PrivacyLink />{!IS_DESKTOP_BUILD && <a href="/terms.html">Terms</a>}<CookieSettingsLink /></p>
  </Sheet>;
}
