import { FRANCHISE_HUBS, hubForTab, visibleNavItems, type NavContext } from '../navigation/menu';
import { PixelIcon } from './PixelIcon';

interface Props {
  tab: string;
  context: NavContext;
  blockedTabs: ReadonlySet<string>;
  onNavigate: (tab: string) => void;
  onMore: () => void;
  menuOpen: boolean;
  offers?: number;
}

export function PhoneTabs({ tab, context, blockedTabs, onNavigate, onMore, menuOpen, offers = 0 }: Props) {
  const currentHub = hubForTab(tab);
  return <nav className="phone-tabs" aria-label="Quick navigation">
    {FRANCHISE_HUBS.map(hub => {
      const current = !menuOpen && currentHub === hub.id;
      if (hub.id === 'more') return <button key={hub.id} className={menuOpen || current ? 'active' : ''}
        aria-current={current ? 'page' : undefined} aria-expanded={menuOpen} aria-controls="game-navigation" onClick={onMore}>
        <PixelIcon name={hub.icon} size={18} /><span>{hub.label}</span>
      </button>;

      const pages = visibleNavItems(hub, context).filter(item => !blockedTabs.has(item.tab));
      const offersPage = offers > 0 && pages.find(item => item.tab === 'tradeOffers');
      const target = offersPage || pages[0];
      return <button key={hub.id} className={current ? 'active' : ''} disabled={!target}
        aria-current={current ? 'page' : undefined} onClick={() => { if (target) onNavigate(target.tab); }}>
        <PixelIcon name={hub.icon} size={18} /><span>{hub.label}</span>
        {offersPage && <b className="phone-tab-badge" aria-label={`${offers} trade offer${offers === 1 ? '' : 's'} waiting`}>{offers}</b>}
      </button>;
    })}
  </nav>;
}
