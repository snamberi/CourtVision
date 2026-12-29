import { useEffect, useState } from 'react';
import { GOALS, ALL_DONE_BONUS, loadDaily, DAILY_EVENT } from '../profile/dailyGoals';
import { careerGoal, loadCareerDaily } from '../career/dailyGoals';
import { TROPHIES } from '../profile/trophyRoad';
import { PixelIcon } from './PixelIcon';

export interface GoalLine { id: string; text: string; progress: number; target: number; done: boolean; pays: string }
export interface GoalsToday { franchise: GoalLine[]; career: GoalLine[]; /** Hours until the next three. */ hours: number }
const CAREER_PAYS = `+${TROPHIES.dailyGoal} trophies`;
function readGoals(): GoalsToday {
  const franchise = loadDaily(), career = loadCareerDaily(franchise.date);
  return {
    franchise: franchise.goals.flatMap(p => { const d = GOALS.find(g => g.id === p.id); return d ? [{ id: p.id, text: d.text, target: d.target, progress: Math.min(p.progress, d.target), done: p.done, pays: `+${d.xp} XP` }] : []; }),
    career: career.goals.flatMap(p => { const d = careerGoal(p.id); return d ? [{ id: p.id, text: d.text, target: d.target, progress: Math.min(p.progress, d.target), done: p.done, pays: CAREER_PAYS }] : []; }),
    hours: Math.max(0, Math.ceil((Date.parse(`${franchise.date}T00:00:00Z`) + 86_400_000 - Date.now()) / 3_600_000)),
  };
}
/** Today's goals in both modes, kept up to date while the page is open. */
export function useGoalsToday(): GoalsToday {
  const [goals, setGoals] = useState(readGoals);
  useEffect(() => {
    const sync = () => setGoals(readGoals());
    window.addEventListener(DAILY_EVENT, sync);
    const t = setInterval(sync, 60_000);
    return () => { window.removeEventListener(DAILY_EVENT, sync); clearInterval(t); };
  }, []);
  return goals;
}

export function GoalRows({ goals }: { goals: GoalLine[] }) {
  return <ul>{goals.map(g => <li key={g.id} className={g.done ? 'done' : ''}>
    <span className="dg-check" aria-hidden="true">{g.done ? '✓' : ''}</span>
    <span className="dg-text">{g.text}</span>
    {g.target > 1 && <span className="dg-bar" aria-label={`${g.progress} of ${g.target}`}><i style={{ width: `${g.progress / g.target * 100}%` }} /></span>}
    <b>{g.done ? 'Done' : g.target > 1 ? `${g.progress}/${g.target}` : ''}</b><small>{g.pays}</small>
  </li>)}</ul>;
}

/** Franchise's three goals of the day, on the dashboard. */
export function DailyGoalsCard({ official }: { official: boolean }) {
  const { franchise: goals, hours } = useGoalsToday(), done = goals.filter(g => g.done).length;
  return <section className="daily-goals" aria-label="Daily goals">
    <header><span className="pixel-eyebrow"><PixelIcon name="star" size={12} /> DAILY GOALS</span><small>{done}/3 done · new goals in {hours}h{done === 3 ? ` · +${ALL_DONE_BONUS} XP bonus earned` : ` · all three: +${ALL_DONE_BONUS} XP bonus`}</small></header>
    <GoalRows goals={goals} />
    {!official && <p className="hint-text">Sandbox or God Mode was used in this league: goals only count in other leagues.</p>}
  </section>;
}

/** Career Mode's three goals of the day, in the Career Office. */
export function CareerGoalsCard({ counts }: { counts: boolean }) {
  const { career: goals, hours } = useGoalsToday(), done = goals.filter(g => g.done).length;
  return <section className="daily-goals" aria-label="Daily goals">
    <header><span className="pixel-eyebrow"><PixelIcon name="star" size={12} /> DAILY GOALS</span><small>{done}/3 done · new goals in {hours}h</small></header>
    <GoalRows goals={goals} />
    <p className="hint-text">{counts ? 'Any season you play today counts, in any of your careers.' : 'Create Anything and Universe careers don’t count toward daily goals.'}</p>
  </section>;
}
