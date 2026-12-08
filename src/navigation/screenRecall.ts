import { useLayoutEffect, useState } from 'react';

const visits = new Map<string, { state: unknown; scroll: number }>();

export function useScreenRecall<T>(key?: string) {
  const [previous] = useState(() => key ? visits.get(key) as { state: T; scroll: number } | undefined : undefined);
  useLayoutEffect(() => {
    if (!previous || !key || typeof window === 'undefined') return;
    const frame = window.requestAnimationFrame(() => {
      window.scrollTo(0, previous.scroll);
      visits.delete(key);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [key, previous]);
  return {
    previous: previous?.state,
    remember(state: T) {
      if (key && typeof window !== 'undefined') visits.set(key, { state, scroll: window.scrollY });
    },
  };
}
