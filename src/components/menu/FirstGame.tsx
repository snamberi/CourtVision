import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { IS_DESKTOP_BUILD } from '../../appMode';
import { newPlayerStep } from '../../analytics/newPlayer';
import { cloudEnabled } from '../../cloud/account';
import { openSignIn } from '../../cloud/signIn';
import { menuArt } from '../../menu/art';
import type { MenuDesign } from '../../menu/design';
import { REAL_FRANCHISES } from '../../profile/favorites';
import { FIRST_TEAMS, teamStars } from '../../tutorial/firstGame';
import { TeamLogo } from '../TeamLogo';
import './firstGame.css';

const teams = [...REAL_FRANCHISES].sort((a, b) => {
  const at = (id: string) => (FIRST_TEAMS.includes(id) ? FIRST_TEAMS.indexOf(id) : FIRST_TEAMS.length);
  return at(a.id) - at(b.id) || a.city.localeCompare(b.city);
});

const MODES = [
  { id: 'career', name: 'Career', pitch: 'Be one player. Get drafted, chase titles and retire a legend.', tag: 'Fastest to finish', action: 'Build your player' },
  { id: 'franchise', name: 'Franchise', pitch: 'Run an NBA team. Make the trades, draft players and win it all.', tag: 'Season after season', action: 'Pick your team' },
] as const;

/** The first screen on a new device: Career or Franchise. Career opens on building the player; Franchise asks for a team,
 *  and its opening game starts. */
export function FirstGame({ design = 'fieldhouse', busy, onCareer, onPick, onSkip }: {
  design?: MenuDesign; busy: string | null; onCareer: () => void; onPick: (teamId: string) => void; onSkip: () => void;
}) {
  const [step, setStep] = useState<'mode' | 'team'>('mode');
  const [all, setAll] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [stars, setStars] = useState<Map<string, string[]> | null>(null);
  useEffect(() => { newPlayerStep('opened'); }, []);
  // The NBA data downloads while they choose, so either mode starts sooner.
  useEffect(() => {
    let live = true;
    void Promise.all([import('../../history/nbaHistoryData').then(m => m.loadNbaHistory()), import('../../history/historicalLeague')])
      .then(([h]) => { if (live) setStars(teamStars(h)); }, () => {});
    return () => { live = false; };
  }, []);
  // A league that could not be built leaves the choice open again.
  const [wasBusy, setWasBusy] = useState(busy);
  if (wasBusy !== busy) { setWasBusy(busy); if (!busy) setPicked(null); }
  const starting = !!busy || picked !== null;
  const pick = (id: string) => { if (starting) return; setPicked(id); newPlayerStep('team'); onPick(id); };
  const shown = all ? teams : teams.slice(0, FIRST_TEAMS.length);
  const city = teams.find(t => t.id === picked)?.city;
  const title = useRef<HTMLHeadingElement>(null);
  const go = (next: 'mode' | 'team') => { flushSync(() => setStep(next)); window.scrollTo(0, 0); title.current?.focus(); };
  return <main className="first-game" aria-busy={starting}>
    <img className="first-game-art" src={menuArt('franchise', design)} alt="" />
    <header className="first-game-top">
      <span className="arena-brand"><img src={menuArt('hoop', design)} alt="" />CourtVision</span>
      {cloudEnabled && !IS_DESKTOP_BUILD && <button type="button" className="arena-secondary" onClick={() => openSignIn({ login: true })}>I have an account</button>}
    </header>
    {step === 'mode' ? <div className="first-game-body">
      <h1 ref={title} tabIndex={-1}>Choose how you play</h1>
      <p>You can play the other one any time.</p>
      <div className="first-game-modes" role="group" aria-label="Modes">{MODES.map(m =>
        <button key={m.id} type="button" className="first-game-mode" onClick={() => { newPlayerStep('opened'); newPlayerStep(m.id); if (m.id === 'career') onCareer(); else go('team'); }}>
          <img src={menuArt(m.id, design)} alt="" />
          <span className="first-game-mode-copy"><em>{m.tag}</em><strong>{m.name}</strong><small>{m.pitch}</small></span>
          <span className="arena-primary-action">{m.action} <span aria-hidden="true">→</span></span>
        </button>)}</div>
      <div className="first-game-more"><button type="button" className="arena-text-link" onClick={onSkip}>See every mode first</button></div>
    </div> : <div className="first-game-body">
      <h1 ref={title} tabIndex={-1}>Pick your team</h1>
      <p>You run it from here. Your first game tips off right away.</p>
      <div className="first-game-teams" role="group" aria-label="Teams">{shown.map(t =>
        <button key={t.id} type="button" className="first-game-team" disabled={starting} aria-pressed={picked === t.id} onClick={() => pick(t.id)}>
          <TeamLogo team={{ teamId: t.id, name: t.city }} size={56} />
          <strong>{t.city}</strong>
          <small>{stars?.get(t.id)?.join(', ') ?? '\u00a0'}</small>
        </button>)}</div>
      <p className="first-game-status" role="status">{starting ? `${city ? `${city}: ` : ''}${busy ?? 'Getting your game ready…'}` : ''}</p>
      <div className="first-game-more">
        {!all && <button type="button" className="arena-secondary" disabled={starting} onClick={() => setAll(true)}>All 30 teams</button>}
        <button type="button" className="arena-text-link" disabled={starting} onClick={() => go('mode')}>Back</button>
      </div>
    </div>}
  </main>;
}
