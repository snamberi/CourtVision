import { useEffect, useState } from 'react';
import type { CareerMeta } from '../../career/career';
import type { CareerWorld } from '../../career/storage';
import { continueUniverseAsGm, hasUniverseFranchise, universeGmOffers } from '../../career/universeHandoff';
import { formatSeasonYear } from '../../simulation/calendar';

export function UniverseJobs({ meta, world, onOpen }: { meta: CareerMeta; world: CareerWorld | null; onOpen: (id: string) => Promise<void> }) {
  const [continued, setContinued] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    void hasUniverseFranchise(meta.id).then(found => {
      if (live) setContinued(found);
    }, () => {
      if (live) { setContinued(false); setError('The Franchise save list could not be read. Try opening a job again.'); }
    });
    return () => { live = false; };
  }, [meta.id]);

  const open = async (teamId?: string) => {
    setPending(true);
    setError('');
    try {
      const id = await continueUniverseAsGm(meta.id, teamId);
      setContinued(true);
      await onOpen(id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not open your Universe Franchise.');
    } finally {
      setPending(false);
    }
  };

  return <section className="cv-panel" aria-label="Universe front office">
    <h3 className="hunt-subhead">Take a GM job</h3>
    {continued === null ? <p role="status">Checking your Franchise save…</p>
      : continued ? <button className="arena-gold" disabled={pending} onClick={() => void open()}>Continue Universe Franchise</button>
      : world?.phase === 'atDraft' ? <>
        <p>Take over at the {formatSeasonYear(world.league.season)} draft. Your league history, rosters, and draft class carry into Franchise.</p>
        <div className="hunt-roads">
          {universeGmOffers(meta, world.league).map(({ team, reason }) =>
            <button type="button" key={team.teamId} className="hunt-road" disabled={pending} onClick={() => void open(team.teamId)}>
              <b>Manage {team.name}</b><span>{reason}</span>
            </button>)}
        </div>
      </> : <p>The league checkpoint for this career is unavailable.</p>}
    {pending && <p role="status">Opening your Franchise…</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
