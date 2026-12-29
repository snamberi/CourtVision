import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { DiscordLink } from './DiscordLink';
import { SANDBOX_TABS } from '../navigation/permissions';
import { FRANCHISE_HUBS, NAV_ICONS, hubForTab, isTradePart, listedNavItems, type HubId, type LeagueSettingsSub, type NavContext, type NavGroup, type NavItem } from '../navigation/menu';
import type { NavMode } from '../tutorial/tutorialState';
import type { FeatureStatus } from '../tutorial/unlocks';
import { PixelIcon } from './PixelIcon';
import { ScrollRail } from './ScrollRail';

interface Props extends NavContext {
  sandboxMode?: boolean;
  onMainMenu?: () => void;
  tab: string;
  leagueSettingsSub?: LeagueSettingsSub;
  onNavigate: (tab: string) => void;
  onNavigateLeagueSettings: (sub: LeagueSettingsSub) => void;
  collapsed: boolean;
  /** Shown as a badge on the "Trade Offers" nav item. */
  pendingTradeOfferCount?: number;
  /** Your team's games since you last opened CourtChat (a badge on its menu item). */
  courtChatNew?: number;
  /** Unread Inbox messages (a badge on its menu item). */
  inboxUnread?: number;
  /** Simple shows five places to go; Full (the default) is the complete menu. */
  navMode?: NavMode;
  onNavModeChange?: (mode: NavMode) => void;
  /** Simple mode: tools that open as the season goes, with when. */
  lockedFeatures?: FeatureStatus[];
  /** Simple mode: pages unlocked by play and not opened yet. */
  newTabs?: Set<string>;
  onUnlockAll?: () => void;
}

function ModeSwitch({ mode, onChange }: { mode: NavMode; onChange: (mode: NavMode) => void }) {
  return (
    <div className="nav-mode-switch" role="radiogroup" aria-label="Menu size">
      {(['simple', 'full'] as const).map((m) => (
        <button key={m} type="button" role="radio" aria-checked={mode === m} className={mode === m ? 'active' : ''} onClick={() => mode !== m && onChange(m)}>
          {m === 'simple' ? 'Simple' : 'Full'}
        </button>
      ))}
    </div>
  );
}

export function Sidebar(props: Props) {
  const {
    tab, leagueSettingsSub = 'rules', onNavigate, onNavigateLeagueSettings, sandboxMode = false, onMainMenu, collapsed,
    pendingTradeOfferCount = 0, courtChatNew = 0, inboxUnread = 0, navMode = 'full', onNavModeChange,
  } = props;
  const [lastHub, setLastHub] = useState<HubId>('home');
  const scrollRef = useRef<HTMLDivElement>(null);
  // The menu scrolls on its own; whenever the page changes, bring its menu entry into view.
  useEffect(() => {
    const current = scrollRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!current || !scrollRef.current) return;
    const box = scrollRef.current.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.top < box.top || item.bottom > box.bottom) current.scrollIntoView({ block: 'nearest' });
  }, [tab, leagueSettingsSub, navMode]);

  const handleClick = (item: NavItem) => {
    if (item.leagueSettingsSub) onNavigateLeagueSettings(item.leagueSettingsSub);
    else onNavigate(item.tab);
  };
  const isCurrent = (item: NavItem) => (item.tab === tab || (item.tab === 'trade' && isTradePart(tab))) && (!item.leagueSettingsSub || item.leagueSettingsSub === leagueSettingsSub);
  const badgeFor = (item: NavItem) => item.tab === 'trade' ? pendingTradeOfferCount : item.tab === 'courtChat' ? courtChatNew : item.tab === 'inbox' ? inboxUnread : 0;
  const sectionHeading = (item: NavItem, previous?: NavItem) => !collapsed && item.section && item.section !== previous?.section
    ? <div className="sidebar-section-title">{item.section}</div> : null;
  const modeSwitch = !collapsed && onNavModeChange ? <ModeSwitch mode={navMode} onChange={onNavModeChange} /> : null;
  const exit = <div className="sidebar-group sidebar-exit"><DiscordLink className="sidebar-item sidebar-discord" compact={collapsed} label="Discord" /><button className="sidebar-item" onClick={onMainMenu} aria-label="Main Menu" title="Main Menu"><PixelIcon name="exit" size={18} />{!collapsed && <span className="sidebar-item-label">Main Menu</span>}</button></div>;
  const frame = (className: string, body: ReactNode) => (
    <nav id="game-navigation" className={`sidebar ${className} ${collapsed ? 'collapsed' : ''}`} aria-label="Game navigation">
      {modeSwitch && <div className="sidebar-head">{modeSwitch}</div>}
      <div className="sidebar-scroll-wrap"><div className="sidebar-scroll" ref={scrollRef}>{body}</div><ScrollRail target={scrollRef} /></div>
      <div className="sidebar-foot">{exit}</div>
    </nav>
  );

  if (navMode === 'simple') {
    const lockedTabs = new Set((props.lockedFeatures ?? []).flatMap((s) => s.feature.tabs));
    const fresh = props.newTabs ?? new Set<string>();
    const activeHub = hubForTab(tab);
    const openHub = activeHub ?? lastHub;
    const renderHub = (hub: NavGroup) => {
      const items = listedNavItems(hub, props).filter(item => !lockedTabs.has(item.tab) && (sandboxMode || !SANDBOX_TABS.has(item.tab)));
      if (items.length === 0) return null;
      // The hub button opens its first page; a page named like the hub (Home) isn't listed again under it.
      const subItems = items.filter((i) => i.label !== hub.label);
      const hubIsPage = items[0].label === hub.label;
      const expanded = openHub === hub.id && subItems.length > 0;
      const featured = hub.id === 'more' ? subItems : subItems.slice(0, 4);
      const moreItems = subItems.slice(featured.length);
      const hasNew = items.some((i) => fresh.has(i.tab));
      const renderItems = (list: NavItem[]) => list.map((item, index) => {
        const current = isCurrent(item);
        const badge = badgeFor(item);
        return (
          <Fragment key={item.label}>
            {sectionHeading(item, list[index - 1])}
            <button
              className={`sidebar-item simple-sub-item ${current ? 'active' : ''}`}
              onClick={() => handleClick(item)}
              aria-label={item.label}
              aria-current={current ? 'page' : undefined}
              title={item.label}
            >
              {collapsed ? <PixelIcon name={NAV_ICONS[item.tab] ?? 'list'} size={16} /> : <span className="sidebar-item-label">{item.label}</span>}
              {fresh.has(item.tab) && !collapsed && <span className="sidebar-item-new">NEW</span>}
              {badge > 0 && <span className="sidebar-item-badge">{badge}</span>}
            </button>
          </Fragment>
        );
      });
      return (
        <div className="simple-hub" key={hub.id} data-tour={`hub-${hub.id}`}>
          <button
            className={`sidebar-item simple-hub-button ${activeHub === hub.id ? 'active' : ''}`}
            onClick={() => { setLastHub(hub.id); handleClick(items[0]); }}
            aria-expanded={subItems.length > 0 ? expanded : undefined}
            aria-current={hubIsPage && tab === items[0].tab ? 'page' : undefined}
            aria-label={hasNew ? `${hub.label} (new tools)` : hub.label}
            title={hub.label}
          >
            <PixelIcon name={hub.icon} size={18} />
            {!collapsed && <span className="sidebar-item-label">{hub.label}</span>}
            {hasNew && <span className="sidebar-item-new-dot" aria-hidden="true" />}
          </button>
          {expanded && (
            <div className="simple-hub-items">
              {renderItems(featured)}
              {moreItems.length > 0 && <details className="simple-hub-overflow" open={moreItems.some(isCurrent) || undefined}>
                <summary aria-label={`More in ${hub.label}`}>{collapsed ? <PixelIcon name="menu" size={14} /> : `More in ${hub.label}`}</summary>
                {renderItems(moreItems)}
              </details>}
            </div>
          )}
        </div>
      );
    };
    const locked = props.lockedFeatures ?? [];
    return frame('sidebar-simple', (
      <>
        <div className="sidebar-group simple-hubs">
          {FRANCHISE_HUBS.map(renderHub)}
        </div>
        {!collapsed && locked.length > 0 && (
          <details className="simple-unlocks" data-tour="unlocks">
            <summary className="simple-unlocks-title">Unlocks as you play <span>{locked.length}</span></summary>
            <ul>
              {locked.map((s) => (
                <li key={s.feature.id}>
                  <PixelIcon name="lock" size={14} />
                  <span><b>{s.feature.label}</b><span>{s.progress ?? s.when}</span></span>
                </li>
              ))}
            </ul>
            {props.onUnlockAll && <button type="button" className="simple-unlock-all" onClick={props.onUnlockAll}>I know the game: unlock everything</button>}
          </details>
        )}
        {!collapsed && onNavModeChange && <button type="button" className="simple-show-all" onClick={() => onNavModeChange('full')}>Show all tools</button>}
      </>
    ));
  }

  return frame('sidebar-full', (
    <>
      {FRANCHISE_HUBS.map((group) => {
        const visibleItems = listedNavItems(group, props);
        if (visibleItems.length === 0) return null;
        return (
          <div className="sidebar-group" key={group.id} data-tour={`hub-${group.id}`}>
            {!collapsed && <div className="sidebar-group-title">{group.label}</div>}
            {visibleItems.map((item, index) => {
              const badge = badgeFor(item);
              const disabled = !sandboxMode && SANDBOX_TABS.has(item.tab);
              const current = isCurrent(item);
              return (
                <Fragment key={item.label}>
                  {sectionHeading(item, visibleItems[index - 1])}
                  <button
                    className={`sidebar-item ${current ? 'active' : ''}`}
                    disabled={disabled}
                    onClick={() => handleClick(item)}
                    title={disabled ? `${item.label} — enable Sandbox Mode` : item.label}
                    aria-label={item.label}
                    aria-current={current ? 'page' : undefined}
                  >
                    <PixelIcon name={disabled ? 'lock' : NAV_ICONS[item.tab] ?? 'list'} size={18} />
                    {!collapsed && <span className="sidebar-item-label">{item.label}</span>}
                    {badge > 0 && <span className="sidebar-item-badge">{badge}</span>}
                  </button>
                </Fragment>
              );
            })}
          </div>
        );
      })}
    </>
  ));
}
