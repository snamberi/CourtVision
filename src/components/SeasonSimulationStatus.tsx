import { useSyncExternalStore } from 'react';
import type { ProgressStore } from '../workers/progressStore';
import type { SeasonSimProgress } from '../workers/useBackgroundJobs';

export function SeasonSimulationStatus({ store, date }: { store: ProgressStore<SeasonSimProgress>; date?: string }) {
  const progress = useSyncExternalStore(store.subscribe, store.get, store.get);
  return <section className="franchise-save-status" aria-label="Simulation progress">
    <progress aria-label="Games simulated" value={progress?.pct ?? 0} max={100} />
    <span>{progress?.played ?? 0} of {progress?.total ?? 0} games</span>
    <span>Last checkpoint {date ?? 'preseason'}</span>
  </section>;
}
