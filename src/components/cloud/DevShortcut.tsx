import { useSyncExternalStore } from 'react';
import { useAccount } from '../../cloud/account';
import { hasOwnerAccess } from '../../profile/ownerAccess';
import { PixelIcon } from '../PixelIcon';

const watchConnection = (changed: () => void) => {
  window.addEventListener('online', changed); window.addEventListener('offline', changed);
  return () => { window.removeEventListener('online', changed); window.removeEventListener('offline', changed); };
};

/**
 * The menu's way straight to the Dev Panel, for the game's owner only. It goes by the account in use: its role came from
 * the server at its last sign-in here and is put away with it. This only decides who sees the link; the database checks
 * the owner list and the role again before it answers the panel.
 */
export function DevShortcut() {
  const { status, waiting } = useAccount();
  const online = useSyncExternalStore(watchConnection, () => navigator.onLine !== false, () => true);
  // Offline the sign-in waits for a connection: still the same account.
  const here = status === 'signedIn' || status === 'loading' || (status === 'signedOut' && !!waiting);
  if (!here || !hasOwnerAccess()) return null;
  const label = online ? 'Dev Panel' : 'Dev Panel (needs a connection)';
  return <a className="arena-dev" href="/dev" aria-label={label} title={label} aria-disabled={!online || undefined} onClick={e => { if (!online) e.preventDefault(); }}>
    <PixelIcon name="chart" size={18} /><span>Dev</span></a>;
}
