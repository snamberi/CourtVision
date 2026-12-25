import { useEffect, useState } from 'react';

/* The Dev Panel's own light and dark looks. It follows the phone or PC unless the owner picks one; the game's themes don't apply here. */
export type DevLook = 'auto' | 'light' | 'dark';
const KEY = 'cv-dev-look';
const LABELS: Record<DevLook, string> = { auto: 'same as this device', light: 'light', dark: 'dark' };
const read = (): DevLook => { try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'auto'; } catch { return 'auto'; } };
const darkDevice = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
export function applyDevLook(mode: DevLook = read()) { document.documentElement.dataset.devLook = mode === 'auto' ? darkDevice() ? 'dark' : 'light' : mode; }

export function useDevLook() {
  const [mode, setMode] = useState(read);
  useEffect(() => {
    applyDevLook(mode);
    if (mode !== 'auto' || typeof matchMedia !== 'function') return;
    const device = matchMedia('(prefers-color-scheme: dark)'), follow = () => applyDevLook('auto');
    device.addEventListener('change', follow);
    return () => device.removeEventListener('change', follow);
  }, [mode]);
  const next = () => {
    const to: DevLook = mode === 'auto' ? 'light' : mode === 'light' ? 'dark' : 'auto';
    try { localStorage.setItem(KEY, to); } catch { /* it lasts until the page closes */ }
    setMode(to);
  };
  return { mode, label: LABELS[mode], next };
}
