import { useState } from 'react';
import { DevSupport } from './DevSupport';
import { DevCommunityCalendar, DevRoadmap } from './DevCommunityPlans';
import { DevCommunityResults, DevModeration, DevPlayerHistory, DevSpotlights } from './DevCommunityCare';
import { DevCommunityEvents } from './DevCommunityEvents';
import { DeskStatus } from './DeskStatus';
import { useDeskQuery } from './useDesk';
import './communityDesk.css';

const views = ['Support', 'Poll follow-ups', 'Events', 'Calendar', 'Player history', 'Moderation', 'Results', 'Spotlights'] as const;
type DeskView = typeof views[number];
type Counts = { cases: number; reports: number; appeals: number; nominations: number };
export function CommunityDesk({ refresh, openTool }: { refresh: number; openTool: (tool: 'Gifts' | 'Luck override') => void }) {
  const [view, setView] = useState<DeskView>('Support');
  const [revision, setRevision] = useState(0);
  const overview = useDeskQuery<Counts>('overview', {}, refresh + revision);
  const counts = overview.value;
  return <div className="cvd-desk">
    {counts && <div className="cvd-desk-overview" aria-label="Community workload">
      <button onClick={() => setView('Support')}><strong>{counts.cases}</strong> open support cases</button>
      <button onClick={() => setView('Moderation')}><strong>{counts.reports}</strong> reports · <strong>{counts.appeals}</strong> appeals</button>
      <button onClick={() => setView('Spotlights')}><strong>{counts.nominations}</strong> nominations</button>
      <button onClick={() => setRevision(n => n + 1)}>Refresh desk</button>
    </div>}
    {overview.error && <DeskStatus error={overview.error} retry={overview.reload} />}
    <nav className="cvd-desk-tabs" aria-label="Community Desk views">
      {views.map(item => <button key={item} aria-current={item === view ? 'page' : undefined} onClick={() => setView(item)}>{item}</button>)}
    </nav>
    {view === 'Support' && <DevSupport refresh={refresh + revision} changed={overview.reload} />}
    {view === 'Poll follow-ups' && <DevRoadmap refresh={refresh + revision} />}
    {view === 'Events' && <DevCommunityEvents refresh={refresh + revision} />}
    {view === 'Calendar' && <DevCommunityCalendar refresh={refresh + revision} openTool={tool => tool === 'Polls' ? setView('Poll follow-ups') : openTool(tool)} />}
    {view === 'Player history' && <DevPlayerHistory refresh={refresh + revision} />}
    {view === 'Moderation' && <DevModeration refresh={refresh + revision} changed={overview.reload} />}
    {view === 'Results' && <DevCommunityResults refresh={refresh + revision} openGifts={() => openTool('Gifts')} />}
    {view === 'Spotlights' && <DevSpotlights refresh={refresh + revision} changed={overview.reload} />}
  </div>;
}
