import { useState, useSyncExternalStore, useEffect } from 'react';
import { useAccount } from '../cloud/account';
import { DevStore, DevStoreContext } from '../cloud/devData';
import './DevDashboard.css';
import { DevConsole } from './DevConsole';
import { applyDevLook } from './dev/look';

applyDevLook();

export default function DevDashboard() {
  const account = useAccount();
  if (account.status === 'idle' || account.status === 'loading') return <main className="cvd-shell cvd-plain"><p>Loading…</p></main>;
  if (account.status !== 'signedIn' || !account.userId) return <main className="cvd-shell cvd-plain"><h1>404</h1><p>Not found.</p></main>;
  // Each owner session has a separate dashboard instance, so no snapshot survives account changes.
  return <OwnerDashboard key={account.userId} />;
}

function OwnerDashboard() {
  const [store] = useState(() => new DevStore());
  const { data, error } = useSyncExternalStore(store.subscribe, () => store.get('dashboard'));
  // The database checks the owner allowlist and the current role before it answers. Nothing of the panel shows until it has.
  useEffect(() => { void store.load('dashboard'); }, [store]);
  if (!data) {
    if (!error) return <main className="cvd-shell cvd-plain"><p>Loading…</p></main>;
    if (error.code === '42501') return <main className="cvd-shell cvd-plain"><h1>404</h1><p>Not found.</p></main>;
    return <main className="cvd-shell cvd-plain"><h1>Unavailable</h1><p>Dashboard unavailable.</p><button type="button" onClick={() => void store.load('dashboard', 0)}>Try again</button></main>;
  }
  return <DevStoreContext.Provider value={store}><main className="cvd-shell"><DevConsole /></main></DevStoreContext.Provider>;
}
