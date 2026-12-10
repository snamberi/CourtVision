import { useEffect, useState } from 'react';
import type { CareerMeta } from '../../career/career';
import type { CareerWorld } from '../../career/storage';
import { continueUniverseAfterRetirement, hasUniverseFranchise, universeGmOffers, type UniverseJob } from '../../career/universeHandoff';
import { FRANCHISE_ROLES } from '../../simulation/coachOnly';
import { formatSeasonYear } from '../../simulation/calendar';

export function UniverseJobs({ meta, world, onOpen }: { meta: CareerMeta; world: CareerWorld | null; onOpen: (id: string) => Promise<void> }) {
  const [continued, setContinued] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);
  const [interview, setInterview] = useState('');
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
        <p>Interview for your next job before the {formatSeasonYear(world.league.season)} draft.</p>
        <div className="hunt-roads">
          {universeGmOffers(meta, world.league).map(({ team, reason }) =>
            <section key={team.teamId}>
              <button type="button" className="hunt-road" disabled={pending} aria-expanded={interview === team.teamId} onClick={() => setInterview(interview === team.teamId ? '' : team.teamId)}>
                <b>Interview with {team.name}</b><span>{reason} · {team.seasons.length} players on the roster</span>
              </button>
              {interview === team.teamId && <div className="career-actions">{FRANCHISE_ROLES.map(role =>
                <button type="button" key={role.id} className="hunt-road" disabled={pending} onClick={() => void open({ teamId: team.teamId, role: role.id })}>
                  <b>Accept {role.title}</b><span>{role.detail}</span>
                </button>)}</div>}
            </section>)}
        </div>
      </> : <p>The league checkpoint for this career is unavailable.</p>}
    {pending && <p role="status">Opening your Franchise…</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
