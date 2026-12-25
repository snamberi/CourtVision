import { useEffect, useRef, useState, type ComponentType } from 'react';
import type { DevPage } from '../analytics/devInsights';
import { useDevData, useDevRevision, useDevStore, type DevDetails } from '../cloud/devData';
import { AudiencePage, PlaytimePage, RetentionPage } from './dev/AudiencePages';
import { LuckTools, PlayerTools, SpinBonusTools } from './dev/DevTools';
import { EconomyPage, ModesPage, RecordsPage, SimulationPage, BoardsCard } from './dev/GamePages';
import { OverviewPage } from './dev/OverviewPage';
import { OpenPage, useInsights, useOpenPage, WaitingForFile } from './dev/shared';
import { AuditPage, StoragePage } from './dev/SystemPages';
import { useDevLook } from './dev/look';
import { count, DataTable, Icon, stamp, type IconName } from './dev/ui';
import { DevCommunityEvents } from './devCommunity/DevCommunityEvents';
import { CommunityDesk } from './devCommunity/CommunityDesk';
import { GiveawayDashboard, ReleaseWorkspace } from './DevExpansion';
import { LivePlayers } from './DevLivePlayers';
import { DeveloperBoostTools, PendingGiftCleanup } from './DevRewardsTools';

/*
 * The Dev Panel's frame: five sections in a bar at the bottom of a phone or a rail beside the page on a PC, the pages of a
 * section, and a bar on top. The open page is in the address (/dev#gifts), so Android's Back button walks back through
 * pages instead of leaving, and a reload stays put.
 */

function DirectoryPage() { const store = useDevStore(); return <PlayerTools giftMode={false} changed={() => store.refresh()} />; }
function GiftsPage() {
  const store = useDevStore(), revision = useDevRevision();
  const { data } = useDevData<DevDetails>('details');
  const changed = () => store.refresh();
  return <><PlayerTools giftMode changed={changed} />
    <GiveawayDashboard revision={revision} />
    <PendingGiftCleanup changed={changed} />
    {data && <details className="cvd-panel cvd-fold"><summary>Gift history <small>newest {data.giftHistory.length}</small></summary>
      <DataTable label="Gift history" headers={['From', 'To', 'Coins', 'Gems', 'Spins', 'Lucky', 'Relics', 'Cosmetics', 'Status', 'Sent']} rows={data.giftHistory.map(g => [g.sender, g.recipient, count(g.coins), count(g.gems), count(g.spins), count(g.lucky), g.items?.join(', ') || '—', g.cosmetics?.join(', ') || '—', g.claimed ? 'Opened' : 'Waiting', stamp(g.created_at)])} /></details>}
  </>;
}
function BoostsPage() { const store = useDevStore(); return <><DeveloperBoostTools changed={() => store.refresh()} /><div className="cvd-split"><LuckTools /><SpinBonusTools /></div></>; }
function DeskPage() { const open = useOpenPage(); return <CommunityDesk refresh={useDevRevision()} openTool={tool => open(tool === 'Gifts' ? 'gifts' : 'boosts')} />; }
function EventsPage() {
  const { insights } = useInsights();
  return <><DevCommunityEvents refresh={useDevRevision()} />{insights && <BoardsCard insights={insights} />}<WaitingForFile what="Players on each weekly board, to help pick a goal," /></>;
}
function LivePage() { return <LivePlayers refresh={useDevRevision()} />; }

interface Page { id: DevPage; label: string; title?: string; view: ComponentType }
const SECTIONS: { id: string; label: string; icon: IconName; pages: Page[] }[] = [
  { id: 'home', label: 'Home', icon: 'home', pages: [{ id: 'overview', label: 'Overview', view: OverviewPage }] },
  { id: 'insights', label: 'Insights', icon: 'insights', pages: [
    { id: 'audience', label: 'Audience', view: AudiencePage }, { id: 'playtime', label: 'Playtime', view: PlaytimePage }, { id: 'retention', label: 'Coming back', view: RetentionPage },
    { id: 'modes', label: 'Game modes', view: ModesPage }, { id: 'simulation', label: 'Simulation', view: SimulationPage }, { id: 'economy', label: 'Gifts & social', view: EconomyPage }, { id: 'records', label: 'Records', view: RecordsPage },
  ] },
  { id: 'players', label: 'Players', icon: 'players', pages: [
    { id: 'live', label: 'Live now', view: LivePage }, { id: 'directory', label: 'Directory', title: 'Player directory', view: DirectoryPage }, { id: 'gifts', label: 'Gifts', view: GiftsPage }, { id: 'boosts', label: 'Boosts & luck', view: BoostsPage },
  ] },
  { id: 'community', label: 'Community', icon: 'community', pages: [{ id: 'desk', label: 'Community Desk', view: DeskPage }, { id: 'events', label: 'Events', view: EventsPage }] },
  { id: 'system', label: 'System', icon: 'system', pages: [
    { id: 'storage', label: 'Storage', view: StoragePage }, { id: 'release', label: 'Release', title: 'Release workspace', view: ReleaseWorkspace }, { id: 'audit', label: 'Change log', view: AuditPage },
  ] },
];
const PAGES = SECTIONS.flatMap(s => s.pages.map(page => ({ page, section: s })));
const pageFromAddress = (): DevPage => { const id = location.hash.replace(/^#\/?/, ''); return PAGES.find(p => p.page.id === id)?.page.id ?? 'overview'; };

export function DevConsole({ initial }: { initial?: DevPage }) {
  const [id, setId] = useState<DevPage>(() => initial ?? pageFromAddress());
  const last = useRef<Record<string, DevPage>>({});
  const store = useDevStore();
  const { busy, error } = useDevData('dashboard');
  const look = useDevLook();
  useEffect(() => {
    const read = () => { setId(pageFromAddress()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  const open = (next: DevPage) => { if (next === id) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; } location.hash = next; setId(next); };
  const { page, section } = PAGES.find(p => p.page.id === id)!;
  // A section opens on the page it was left on.
  useEffect(() => { last.current[section.id] = id; }, [section.id, id]);
  useEffect(() => { document.querySelector('.cvd-pages [aria-current="page"]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' }); }, [id]);
  const View = page.view;
  return <OpenPage.Provider value={open}><div className="cvd-console">
    <nav className="cvd-rail" aria-label="Dev Panel">
      <p className="cvd-brand"><span>CourtVision</span><b>Dev Panel</b></p>
      {SECTIONS.map(s => <div key={s.id} className="cvd-rail-group">
        <button type="button" className="cvd-dest" aria-current={s === section ? 'true' : undefined} onClick={() => open(last.current[s.id] ?? s.pages[0].id)}><span><Icon name={s.icon} /></span>{s.label}</button>
        {s === section && s.pages.length > 1 && <ul>{s.pages.map(p => <li key={p.id}><button type="button" aria-current={p.id === id ? 'page' : undefined} onClick={() => open(p.id)}>{p.label}</button></li>)}</ul>}
      </div>)}
    </nav>
    <div className="cvd-content">
      <header className="cvd-top"><h1>{page.title ?? page.label}</h1>
        <button type="button" className="cvd-icon-btn" aria-label={`Look: ${look.label}. Change it`} title={`Look: ${look.label}`} onClick={look.next}><Icon name={look.mode} /></button>
        <button type="button" className="cvd-icon-btn" aria-label="Refresh this page" title="Refresh" data-busy={busy || undefined} onClick={() => store.refresh()}><Icon name="refresh" /></button>
      </header>
      {section.pages.length > 1 && <nav className="cvd-pages" aria-label={`${section.label} pages`}>{section.pages.map(p => <button type="button" key={p.id} aria-current={p.id === id ? 'page' : undefined} onClick={() => open(p.id)}>{p.label}</button>)}</nav>}
      {error && <p className="cvd-note" role="alert">The last refresh didn’t work, so these are the numbers from before it.</p>}
      <div className="cvd-page" key={id}><View /></div>
    </div>
  </div></OpenPage.Provider>;
}
