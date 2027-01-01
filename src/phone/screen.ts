import { useSyncExternalStore } from 'react';

/**
 * Phones get their own layout: `up` (held upright) and `side` (turned sideways). Everything else is `wide` and keeps the
 * computer and tablet pages. The same components draw both ways round and only the styles differ, so a page keeps its
 * scroll, its picks and its open tab when the phone turns.
 */
export type Screen = 'wide' | 'up' | 'side';

const UP = '(max-width: 640px)';
/** A phone on its side: short and touch. The width floor keeps an upright phone with its keyboard open out of it. */
const SIDE = '(min-width: 560px) and (max-width: 1024px) and (max-height: 500px) and (pointer: coarse)';
const matches = (query: string) => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches;
/** A tablet with its keyboard open is short too: its screen says what it is. */
const smallScreen = () => { const s = window.screen; return !s?.width || Math.min(s.width, s.height) < 560; };

export const readScreen = (): Screen => matches(SIDE) && smallScreen() ? 'side' : matches(UP) ? 'up' : 'wide';

function mark() {
  const screen = readScreen(), root = document.documentElement.classList;
  root.toggle('phone', screen !== 'wide');
  root.toggle('phone-up', screen === 'up');
  root.toggle('phone-side', screen === 'side');
  root.toggle('desk', screen === 'wide');
}

function subscribe(changed: () => void) {
  const update = () => { mark(); changed(); };
  mark();
  const queries = [UP, SIDE].map(query => window.matchMedia?.(query));
  queries.forEach(query => query?.addEventListener?.('change', update));
  return () => queries.forEach(query => query?.removeEventListener?.('change', update));
}

export const useScreen = () => useSyncExternalStore(subscribe, readScreen, () => 'wide' as Screen);
/** True on a phone, either way round. */
export const usePhone = () => useScreen() !== 'wide';
