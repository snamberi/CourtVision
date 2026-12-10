import { cloudEnabled, useAccount } from '../cloud/account';
import { rankedHuntPoints } from '../cloud/ranked';
import { openSignIn } from '../cloud/signIn';
import { loadRecords, loadRun, weeklyHunt } from '../hunt/storage';
import { DECKS, DIFFICULTIES } from '../hunt/run';
import { weekEndsAt } from '../retention/weekly';
import { Ranked } from './cloud/Community';
import { MenuHeading } from './menu/MenuScreen';
import { PixelIcon } from './PixelIcon';

export function RankedMode({ week, onBack, onHunt, onDaily, onRebuild, onCareer, onUser }: {
  week: string; onBack: () => void; onHunt: () => void; onDaily: () => void; onRebuild: () => void;
  onCareer: () => void; onUser: (username: string) => void;
}) {
  const account = useAccount();
  const result = loadRecords().ranked?.[week];
  const resumed = loadRun(true)?.weekly === week;
  const { deck, difficulty } = weeklyHunt(week);
  return <div className="mode-suite ranked-mode">
    <MenuHeading title="Ranked" onBack={onBack} />
    <section className="arena-panel">
      <h2><PixelIcon name="podium" size={20} /> Ranked Hunt</h2>
      <p>{DECKS[deck].name} · {DIFFICULTIES[difficulty].name} · Closes {new Date(weekEndsAt()).toLocaleString()}</p>
      <p>One scored attempt per week. The same draft, schedule, and rules apply to everyone. Developer boosts and relic bonuses are disabled in this event.</p>
      <p>Earn 12 rank points per series reached beyond the opener, or 120 for beating the final boss.</p>
      {!cloudEnabled ? <p>Ranked is available in the web edition.</p>
        : account.status !== 'signedIn' ? <button className="primary" onClick={openSignIn}>Sign in to compete</button>
        : result ? <strong>Attempt complete · {rankedHuntPoints(result.won, result.stop)} rank points</strong>
        : <button className="primary" onClick={onHunt}>{resumed ? 'Resume ranked attempt' : 'Enter Ranked Hunt'}</button>}
    </section>
    <section className="arena-panel">
      <h2>More ways to earn rank points</h2>
      <div className="arena-mode-grid">
        <button className="arena-row" onClick={onDaily}><b>Daily Legend</b><span>One shared hunt per day · up to 40 points</span></button>
        <button className="arena-row" onClick={onRebuild}><b>Weekly Rebuild</b><span>Up to 100 points for your best rebuild</span></button>
        <button className="arena-row" onClick={onCareer}><b>Career of the Week</b><span>Up to 100 points from your Legacy Score</span></button>
      </div>
    </section>
    {cloudEnabled && <Ranked onUser={onUser} />}
  </div>;
}
