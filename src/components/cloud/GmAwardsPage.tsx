import { cloudEnabled } from '../../cloud/account';
import type { AwardView } from '../../navigation/awardRoute';
import { PageJumps } from '../PageJumps';
import { MenuHeading } from '../menu/MenuScreen';
import { SectionLinks } from '../menu/SectionLinks';
import { AwardHistoryPage, GmAwardHistory } from './AwardHistory';
import { AwardRacesPage } from './AwardRaces';
import { useGmAwards } from './GmAwards';
import '../extrasRooms.css';
import '../hunt/hunt.css';
import '../locker/locker.css';
import './gmAwards.css';
import './gmAwardsPage.css';

/** #/awards: the GM award races as they stand, and every award given so far. */
export function GmAwardsPage({ view, onView, onExit }: { view: AwardView; onView: (view: AwardView) => void; onExit: () => void }) {
  const awards = useGmAwards();
  const history = view.page !== 'races';
  const gm = (name: string) => onView({ page: 'gm', name });
  return <div className="hunt extras-room locker community aw-page">
    <MenuHeading art="hall" line={history ? 'Everyone who has won.' : 'Who is ahead right now.'} title={history ? 'Award History' : 'Award Races'} onBack={view.page === 'gm' ? () => onView({ page: 'history', year: null }) : onExit} backLabel={view.page === 'gm' ? 'Award History' : 'Main Menu'} />
    <SectionLinks label="GM awards" options={[{ id: 'races', label: 'Award Races' }, { id: 'history', label: 'Award History' }]} current={history ? 'history' : 'races'}
      onSelect={id => onView(id === 'races' ? { page: 'races', race: 'week' } : { page: 'history', year: null })} />
    <PageJumps />
    {!cloudEnabled ? <p className="empty-state">GM awards need the online version of CourtVision.</p>
      : view.page === 'races' ? <AwardRacesPage view={view.race} onView={race => onView({ page: 'races', race })} awards={awards} />
        : view.page === 'gm' ? <GmAwardHistory key={view.name} awards={awards} name={view.name} onGm={gm} onAll={() => onView({ page: 'history', year: null })} />
          : <AwardHistoryPage awards={awards} year={view.year} onYear={year => onView({ page: 'history', year })} onGm={gm} onRaces={() => onView({ page: 'races', race: 'week' })} />}
  </div>;
}
