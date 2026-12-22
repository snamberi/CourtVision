import { useCallback, useState } from 'react';

/*
 * Remember the last tab picked on a screen (Ranked, Career, Milestone Hunt) on this device, so coming back opens
 * where you left off. Only ids in `allowed` are restored; anything else falls back to the screen's own first tab.
 */
const PREFIX = 'cv-last-tab:';

export function readRememberedTab<T extends string>(key: string, allowed: readonly T[], fallback: T, store: Pick<Storage, 'getItem'> | null = safeStore()): T {
  try {
    const v = store?.getItem(PREFIX + key);
    return v && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
  } catch { return fallback; }
}

export function writeRememberedTab(key: string, tab: string, store: Pick<Storage, 'setItem'> | null = safeStore()) {
  try { store?.setItem(PREFIX + key, tab); } catch { /* storage blocked */ }
}

function safeStore(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

/** useState for a tab that is saved on each change. */
export function useRememberedTab<T extends string>(key: string, allowed: readonly T[], fallback: T): [T, (tab: T) => void] {
  const [tab, setTabState] = useState<T>(() => readRememberedTab(key, allowed, fallback));
  const setTab = useCallback((next: T) => { setTabState(next); writeRememberedTab(key, next); }, [key]);
  return [tab, setTab];
}
