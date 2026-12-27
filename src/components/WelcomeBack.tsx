import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useAccount } from '../cloud/account';
import type { ModeEntry } from '../menu/modeCatalog';
import { currentAbsence, type Absence } from '../retention/welcomeBack';
import type { SaveSummary } from '../storage/saves';

const WelcomeBackDialog = lazy(() => import('./WelcomeBackDialog').then(m => ({ default: m.WelcomeBackDialog })));

/** How long the menu waits for a signed-in player's first sync before it moves on without the welcome. */
const WAIT_MS = 8_000;

/**
 * Whether a returning player's welcome is due: `null` once it's clear that it isn't, 'wait' while an account is still
 * syncing (another device may have been played on yesterday).
 */
export function useWelcomeBack(): { due: Absence | 'wait' | null; done: () => void } {
  const a = useAccount();
  const [closed, setClosed] = useState(false);
  const [late, setLate] = useState(false);
  const synced = a.status === 'signedIn' && a.sync.at != null;
  const settled = a.status === 'off' || (a.status === 'signedOut' && !a.waiting) || synced;
  useEffect(() => {
    if (settled) return;
    const timer = window.setTimeout(() => setLate(true), WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [settled]);
  const syncedAt = a.sync.at;
  const absence = useMemo(() => currentAbsence(), [settled, syncedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const due = closed || !absence ? null : settled ? absence : late ? null : 'wait';
  return { due, done: () => setClosed(true) };
}

export function WelcomeBack(props: { absence: Absence; saves: SaveSummary[]; onDone: () => void; onResume: (id: string) => void; onOpenMode: (entry: ModeEntry) => void }) {
  return <Suspense fallback={null}><WelcomeBackDialog {...props} /></Suspense>;
}
