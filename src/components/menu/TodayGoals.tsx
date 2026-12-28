import { useAccount, cloudEnabled } from '../../cloud/account';
import { modeById, type ModeEntry } from '../../menu/modeCatalog';
import { weekKey } from '../../retention/week';
import { readWeekLog } from '../../retention/weekLog';
import { weekTotal } from '../../retention/weekPoints';
import { GoalRows, useGoalsToday } from '../DailyGoalsCard';

/** The day's goals in the two modes people play most, and this week's points, on the Play page. */
export function TodayGoals({ busy, onOpen, onFranchise, onWeek }: { busy: boolean; onOpen: (entry: ModeEntry) => void; /** Back into the latest league, when there is one. */ onFranchise?: () => void; onWeek: () => void }) {
  const { franchise, career, hours } = useGoalsToday();
  const { status } = useAccount();
  const points = weekTotal(readWeekLog()[weekKey()]).total;
  const cards = [
    { id: 'franchise', name: 'Franchise', goals: franchise, go: onFranchise ?? (() => onOpen(modeById('franchise')!)) },
    { id: 'career', name: 'Career', goals: career, go: () => onOpen(modeById('career')!) },
  ];
  return <section className="arena-section today-goals" aria-labelledby="today-goals">
    <div className="today-goals-head"><h2 id="today-goals">Today’s goals</h2><small>New ones in {hours}h</small></div>
    <div className="today-goals-grid">{cards.map(card => {
      const done = card.goals.filter(g => g.done).length;
      return <article key={card.id} className="arena-panel daily-goals">
        <header><h3>{card.name}</h3><small>{done} of {card.goals.length} done</small></header>
        <GoalRows goals={card.goals} />
        <button type="button" className="arena-text-link" aria-label={`Play ${card.name}`} disabled={busy} onClick={card.go}>{done === card.goals.length ? 'Keep playing' : 'Play'} →</button>
      </article>;
    })}</div>
    <button type="button" className="arena-text-link" onClick={onWeek}>{points ? `${points.toLocaleString()} points this week` : 'Every goal scores in the weekly standings'}{points && cloudEnabled && status === 'signedOut' ? ' · log in to be ranked' : ''} →</button>
  </section>;
}
