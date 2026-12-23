import { attemptLimit, runtimeLimit, type HuntState } from './hunt';
import { UNITS, type HuntConfig, type Scope } from './model';

/*
 * How long a hunt will take at your settings (Update 51). Each attempt simulates the widest scope among the goals
 * (a game, a season, a playoff run or a whole career). Finished hunts on this device give the real speed; until
 * there are some, typical desktop speeds stand in. Workers share the load, up to the device's cores.
 */
const ORDER: Scope[] = ['game', 'playoffs', 'season', 'career'];
const TYPICAL_MS: Record<Scope, number> = { game: 40, playoffs: 2500, season: 3500, career: 70_000 };

export function widestScope(config: Pick<HuntConfig, 'milestones'>): Scope {
  return config.milestones.reduce<Scope>((wide, m) => {
    const s = UNITS[m.unit]?.scope ?? 'game';
    return ORDER.indexOf(s) > ORDER.indexOf(wide) ? s : wide;
  }, 'game');
}

/** Milliseconds one worker spends on one attempt, from this device's finished hunts with the same widest scope. */
export function measuredMsPerAttempt(scope: Scope, history: HuntState[]): number | null {
  const same = history.filter(h => h.attempts >= 5 && h.elapsed > 0 && widestScope(h.config) === scope);
  if (same.length < 1) return null;
  const total = same.reduce((sum, h) => sum + h.elapsed * Math.max(1, h.config.resources) / h.attempts, 0);
  return total / same.length;
}

export interface HuntEstimate { ms: number; attempts: number; capped: 'runtime' | 'attempts' | 'none'; measured: boolean }

export function estimateHunt(config: HuntConfig, history: HuntState[], cores = 4): HuntEstimate {
  const scope = widestScope(config);
  const measured = measuredMsPerAttempt(scope, history);
  const per = (measured ?? TYPICAL_MS[scope]) * (config.lightweight === false ? 1.3 : 1);
  const workers = Math.max(1, Math.min(config.resources, cores));
  const attempts = attemptLimit(config), runtime = runtimeLimit(config);
  const byAttempts = attempts * per / workers;
  if (!Number.isFinite(byAttempts) && !Number.isFinite(runtime)) return { ms: Infinity, attempts: Infinity, capped: 'none', measured: measured != null };
  if (byAttempts <= runtime) return { ms: byAttempts, attempts, capped: 'attempts', measured: measured != null };
  return { ms: runtime, attempts: Math.floor(runtime * workers / per), capped: 'runtime', measured: measured != null };
}

export function describeEstimate(e: HuntEstimate): string {
  if (!Number.isFinite(e.ms)) return 'Runs until you stop it or every goal is met.';
  const mins = e.ms / 60_000;
  const time = mins < 1 ? 'under a minute' : mins < 90 ? `about ${Math.round(mins)} minute${Math.round(mins) === 1 ? '' : 's'}` : `about ${Math.round(mins / 60)} hours`;
  const base = e.capped === 'runtime' ? `Stops at your runtime limit after ${time}, around ${e.attempts.toLocaleString()} attempts` : `All ${e.attempts.toLocaleString()} attempts take ${time}`;
  return `${base}${e.measured ? ', based on your earlier hunts on this device' : ', at a typical computer\'s speed'}. Stopping early when a goal is met can make it shorter.`;
}
