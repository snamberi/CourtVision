import { useEffect, useState } from 'react';
import { IS_DESKTOP_BUILD } from '../../appMode';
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

/** The first screen on a new device: tap a team and its opening game starts. */
export function FirstGame({ design = 'fieldhouse', busy, onPick, onSkip }: {
  design?: MenuDesign; busy: string | null; onPick: (teamId: string) => void; onSkip: () => void;
}) {
  const [all, setAll] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [stars, setStars] = useState<Map<string, string[]> | null>(null);
  // The NBA data downloads while they choose, so the game starts sooner.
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
  const pick = (id: string) => { if (starting) return; setPicked(id); onPick(id); };
  const shown = all ? teams : teams.slice(0, FIRST_TEAMS.length);
  const city = teams.find(t => t.id === picked)?.city;
  return <main className="first-game" aria-busy={starting}>
    <img className="first-game-art" src={menuArt('franchise', design)} alt="" />
    <header className="first-game-top">
      <span className="arena-brand"><img src={menuArt('hoop', design)} alt="" />CourtVision</span>
      {cloudEnabled && !IS_DESKTOP_BUILD && <button type="button" className="arena-secondary" onClick={() => openSignIn({ login: true })}>I have an account</button>}
    </header>
    <div className="first-game-body">
      <h1>Pick your team</h1>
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
        <button type="button" className="arena-text-link" disabled={starting} onClick={onSkip}>See every mode first</button>
      </div>
    </div>
  </main>;
}
