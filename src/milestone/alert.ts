/*
 * First-success alert (Update 51): when a long hunt finds its first success while you're in another tab, play a short
 * chime and, if you allowed it, show a browser notification. Nothing happens while the hunt's tab is in view.
 */
const KEY = 'cv-hunt-alerts';
export const readHuntAlerts = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
export const saveHuntAlerts = (on: boolean) => { try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* storage blocked */ } };

/** True when a goal went from no successes to at least one. */
export const firstSuccessArrived = (before: number, after: number) => before === 0 && after > 0;

export function chime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx(), now = ctx.currentTime;
    for (const [i, f] of [660, 880, 1320].entries()) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; g.gain.setValueAtTime(0.0001, now + i * 0.12); g.gain.exponentialRampToValueAtTime(0.2, now + i * 0.12 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 0.3);
      o.connect(g).connect(ctx.destination); o.start(now + i * 0.12); o.stop(now + i * 0.12 + 0.32);
    }
    setTimeout(() => void ctx.close(), 1000);
  } catch { /* audio unavailable */ }
}

export function alertFirstSuccess(player: string) {
  if (typeof document === 'undefined' || !document.hidden || !readHuntAlerts()) return;
  chime();
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification('Milestone Hunt: first success', { body: `${player || 'Your player'} hit a goal. Open CourtVision to see it.`, tag: 'cv-hunt-first' });
  } catch { /* notifications unavailable */ }
}

export async function askNotificationPermission(): Promise<boolean> {
  try { return typeof Notification !== 'undefined' && (Notification.permission === 'granted' || await Notification.requestPermission() === 'granted'); } catch { return false; }
}
