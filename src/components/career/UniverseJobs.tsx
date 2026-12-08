import { useEffect, useState } from 'react';
import type { CareerMeta } from '../../career/career';
import type { CareerWorld } from '../../career/storage';
import { continueUniverseAfterRetirement, hasUniverseFranchise, universeGmOffers, type UniverseJob } from '../../career/universeHandoff';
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

  const open = async (job?: UniverseJob) => {
    setPending(true);
    setError('');
    try {
      const id = await continueUniverseAfterRetirement(meta.id, job);
      setContinued(true);
      await onOpen(id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not open your Universe Franchise.');
    } finally {
      setPending(false);
    }
  };

  return <section className="cv-panel" aria-label="Universe front office">
    <h3 className="hunt-subhead">Choose your next job</h3>
    {continued === null ? <p role="status">Checking your Franchise save…</p>
      : continued ? <button className="arena-gold" disabled={pending} onClick={() => void open()}>Continue Universe Franchise</button>
      : world?.phase === 'atDraft' ? <>
        <p>Start at the {formatSeasonYear(world.league.season)} draft. As coach, you set rotations and game plans while the AI handles the front office.</p>
        <div className="hunt-roads">
          {universeGmOffers(meta, world.league).map(({ team, reason }) =>
            <div key={team.teamId} className="career-actions">
              <button type="button" className="hunt-road" disabled={pending} onClick={() => void open({ teamId: team.teamId, role: 'gm' })}>
                <b>Manage {team.name}</b><span>{reason}</span>
              </button>
              <button type="button" className="hunt-road" disabled={pending} onClick={() => void open({ teamId: team.teamId, role: 'coach' })}>
                <b>Coach {team.name}</b><span>{reason}</span>
              </button>
            </div>)}
        </div>
      </> : <p>The league checkpoint for this career is unavailable.</p>}
    {pending && <p role="status">Opening your Franchise…</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
