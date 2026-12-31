import { useSyncExternalStore } from 'react';
import type { ProgressStore } from '../workers/progressStore';
import type { SeasonSimProgress } from '../workers/useBackgroundJobs';
import { formatDisplayDate } from '../simulation/calendar';

/** One line across the page while games are simulated: how far along, and the day the league has reached. */
export function SeasonSimulationStatus({ store, date }: { store: ProgressStore<SeasonSimProgress>; date?: string }) {
  const progress = useSyncExternalStore(store.subscribe, store.get, store.get);
  return <section className="season-sim-line" aria-label="Simulation progress">
    <progress aria-label="Games simulated" value={progress?.pct ?? 0} max={100} />
    <span><b>{progress?.played ?? 0}</b> of {progress?.total ?? 0} games</span>
    {date && <span>{formatDisplayDate(date)}</span>}
  </section>;
}
