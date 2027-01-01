import { useState } from 'react';
import { newRun, START_YEAR } from '../../college/season';
import { goalText, newGoals } from '../../college/job';
import { programStars, SCHOOLS } from '../../college/schools';
import type { CollegeRun, Level } from '../../college/types';
import { MAX_RUNS } from '../../college/merge';
import { menuArt } from '../../menu/art';
import { readMenuDesign } from '../../menu/design';
import { runLine } from '../../college/storage';
import { DifficultyCards, type DifficultyOption } from '../DifficultyCards';
import { PageBanner } from '../page/PageBanner';
import { PixelIcon } from '../PixelIcon';
import { SchoolBadge, Stars } from './parts';

export const LEVELS: DifficultyOption<Level>[] = [
  { id: 'rookie', name: 'Rookie', level: 1, blurb: 'Rivals recruit slowly and your director forgives a lot.' },
  { id: 'pro', name: 'Pro', level: 2, blurb: 'Rivals work as hard as you. Two bad years hurt.' },
  { id: 'legend', name: 'Legend', level: 3, blurb: 'Rivals never sleep and your director wants it now.' },
];
const JOB = (prestige: number) => (prestige >= 84 ? 'Must win' : prestige >= 69 ? 'High hopes' : prestige >= 54 ? 'Room to grow' : 'A rebuild');

/** Pick a school, a difficulty and a name: under a minute to the first game. */
export function CollegeStart({ name, runs, onStart, onOpen, onEnd, onExit }: { name: string; runs: CollegeRun[]; onStart: (run: CollegeRun) => void; onOpen: (run: CollegeRun) => void; onEnd: (run: CollegeRun) => void; onExit: () => void }) {
  const [me, setMe] = useState(11), [level, setLevel] = useState<Level>('pro'), [coach, setCoach] = useState(name), [seed] = useState(() => 1 + Math.floor(Math.random() * 999_999_999));
  const full = runs.length >= MAX_RUNS, s = SCHOOLS[me], goals = newGoals({ prestige: SCHOOLS.map(x => x.prestige * 10), me, level, seed, year: START_YEAR });
  return <>
    <PageBanner scene="campus" title="College Coach" note="Recruit, coach and win in March." className="menu-banner"
      corner={<button className="arena-secondary" onClick={onExit}><PixelIcon name="exit" size={16} /> Main Menu</button>} />
    {runs.map(r => <div key={r.id} className="page-next"><SchoolBadge at={r.me} /><span><strong>{runLine(r)}</strong><small>Coach {r.coach}, season {r.season + 1}</small></span>
      <button className="page-main" onClick={() => onOpen(r)}>Continue</button>{full && <button className="page-side" onClick={() => onEnd(r)}>Retire</button>}</div>)}
    {full ? <p className="clg-note">You are coaching two programs. Retire from one to take another job.</p> : <>
      <div className="clg-go"><SchoolBadge at={me} size={48} />
        <span><strong>{s.name}</strong><small>{JOB(s.prestige)}. {goalText(goals[0])}, {goalText(goals[1]).replace(/^./, c => c.toLowerCase())}.</small></span>
        <button className="page-main" disabled={!coach.trim()} onClick={() => onStart(newRun({ seed, me, coach: coach.trim(), level }))}><PixelIcon name="play" size={14} /> Take the job</button></div>
      <h2 className="page-part">Pick a school</h2>
      <div className="clg-schools" role="radiogroup" aria-label="School">{[...SCHOOLS].sort((a, b) => b.prestige - a.prestige).map(x => <button key={x.id} type="button" role="radio" aria-checked={x.id === me} className="clg-school" onClick={() => setMe(x.id)}>
        <SchoolBadge at={x.id} size={38} /><span><strong>{x.short}</strong><Stars n={programStars(x.prestige)} of="star program" /><small>{JOB(x.prestige)}</small></span></button>)}</div>
      <h2 className="page-part">Difficulty</h2>
      <DifficultyCards options={LEVELS} value={level} onChange={setLevel} />
      <label className="clg-name"><span>Your coach</span><input value={coach} maxLength={24} onChange={e => setCoach(e.target.value)} /></label>
    </>}
    {!runs.length && <div className="clg-intro"><img src={menuArt('college', readMenuDesign())} alt="" /><p>Thirty conference games, then a 16-team tournament. All year you recruit next year’s class, and in June your best players are drafted. You can send that class into your own Franchise.</p></div>}
  </>;
}
