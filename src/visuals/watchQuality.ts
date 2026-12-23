/*
 * Watch Mode picture quality (Update 51): how many output pixels the court is drawn with. Low draws fewer pixels so
 * slower phones keep a smooth frame rate; High uses the screen's full sharpness. Saved on this device.
 */
export type WatchQuality = 'low' | 'normal' | 'high';
export const WATCH_QUALITY_KEY = 'cv-watch-quality';
export const WATCH_QUALITIES: { id: WatchQuality; label: string }[] = [
  { id: 'low', label: 'Low (smoother on slower phones)' }, { id: 'normal', label: 'Normal' }, { id: 'high', label: 'High (sharpest)' },
];

export function readWatchQuality(): WatchQuality {
  try { const v = localStorage.getItem(WATCH_QUALITY_KEY); return v === 'low' || v === 'high' ? v : 'normal'; } catch { return 'normal'; }
}
export function saveWatchQuality(q: WatchQuality) { try { localStorage.setItem(WATCH_QUALITY_KEY, q); } catch { /* storage blocked */ } }

/** Device pixels per CSS pixel for this quality. */
export function qualityScale(q: WatchQuality, dpr: number): number {
  const ratio = dpr > 0 ? dpr : 1;
  return q === 'low' ? Math.min(ratio, 1) * 0.6 : q === 'high' ? ratio : Math.min(ratio, 1.5);
}
