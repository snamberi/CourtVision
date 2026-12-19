import type { CourtPoint } from './courtMotion';

/** A floor route in attacking coordinates (the active basket is always on the right).
 * Time is a fraction of the possession before any free throws. */
export interface Waypoint extends CourtPoint { t: number }
export interface Route {
  id: string;
  keys: Waypoint[];
  /** Hold important spots (screen, shot, pickup) while other players make room. */
  anchors: [number, number][];
}

export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const fraction = (t: number, start: number, end: number) => clamp((t - start) / (end - start));
export const ease = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };
export const mix = (a: CourtPoint, b: CourtPoint, t: number): CourtPoint => ({
  x: a.x + (b.x - a.x) * clamp(t), y: a.y + (b.y - a.y) * clamp(t),
});
export const distance = (a: CourtPoint, b: CourtPoint) => Math.hypot(a.x - b.x, a.y - b.y);

/** Time-aware monotone Hermite interpolation brakes at a stop without overshoot. */
export function follow(keys: Waypoint[], t: number): CourtPoint {
  if (t <= keys[0].t) return keys[0];
  const last = keys[keys.length - 1];
  if (t >= last.t) return last;
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1], dt = b.t - a.t, u = (t - a.t) / dt;
  const axis = (axis: 'x' | 'y') => {
    const slope = (j: number) => (keys[j + 1][axis] - keys[j][axis]) / (keys[j + 1].t - keys[j].t);
    const tangent = (j: number) => {
      if (j === 0 || j === keys.length - 1) return 0;
      const l = slope(j - 1), r = slope(j);
      return l * r <= 0 ? 0 : 2 * l * r / (l + r);
    };
    return (2*u*u*u - 3*u*u + 1)*a[axis] + (u*u*u - 2*u*u + u)*dt*tangent(i)
      + (-2*u*u*u + 3*u*u)*b[axis] + (u*u*u - u*u)*dt*tangent(i+1);
  };
  return { x: axis('x'), y: axis('y') };
}

const DEPTH = .75;
const SPACE = 35;
const STEP_RATE = 12;
interface Sample extends CourtPoint { freedom: number; travel: number }

/**
 * Solve the whole possession once, not ten independent repulsion forces every animation
 * frame. An elliptical personal space accounts for the taller-than-wide player art.
 * At a crossing, the previous sample steers the next contact around the other body.
 * Endpoints are solved independently so seeking to a new possession is lossless.
 */
function separate(row: Sample[], before?: Sample[]) {
  for (let i = 0; i < row.length; i++) {
    const a = row[i];
    for (let j = 0; j < i; j++) {
      const b = row[j];
      let dx = b.x - a.x, dy = (b.y - a.y) * DEPTH;
      if (Math.abs(dx) >= SPACE || Math.abs(dy) >= SPACE) continue;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d >= SPACE) continue;
      if (before && d < SPACE * .7) {
        const ox = before[j].x - before[i].x, oy = (before[j].y - before[i].y) * DEPTH;
        const bias = (.7 - d / SPACE) * .85;
        dx += ox * bias;
        dy += oy * bias;
      }
      if (!dx && !dy) dx = 1;
      const shift = (SPACE - d) / (Math.sqrt(dx * dx + dy * dy) * (a.freedom + b.freedom));
      dx *= shift;
      dy *= shift / DEPTH;
      a.x -= dx * a.freedom;
      a.y -= dy * a.freedom;
      b.x += dx * b.freedom;
      b.y += dy * b.freedom;
    }
  }
  for (const p of row) {
    p.x = clamp(p.x, 78, 922);
    p.y = clamp(p.y, 100, 520);
  }
}

export function solveRoutes(routes: Route[], seconds: number) {
  const steps = Math.ceil(seconds * STEP_RATE);
  const rows = Array.from({length: steps + 1}, (_, k) => routes.map(r => {
    const t = k / steps, p = follow(r.keys, t);
    const planted = r.anchors.some(([start, end]) => t >= start && t <= end);
    return {x: p.x, y: p.y, freedom: planted ? .015 : 1, travel: 0};
  }));

  // Use the same boundary solution for starts and finishes, including seek without history.
  for (let pass = 0; pass < 8; pass++) separate(rows[steps]);
  // Distribute the available running time across neighbouring segments. A player
  // taking the ball out cannot reach a deep corner as early as a teammate upcourt.
  const maxStep = 222 * seconds / steps;
  const pace = (k: number, near: number) => {
    for (let i = 0; i < routes.length; i++) {
      const a = rows[near][i], b = rows[k][i];
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx*dx + dy*dy;
      if (d2 > maxStep*maxStep) {
        const correction = (1 - maxStep/Math.sqrt(d2)) * (.4 + .6*b.freedom);
        b.x -= dx * correction;
        b.y -= dy * correction;
      }
    }
  };
  // A passing lane opens a few frames *before* a collision. Temporal relaxation also
  // absorbs the turn at a screen and keeps feet from snapping straight through a defender.
  for (let pass = 0; pass < 8; pass++) {
    for (let k = steps-1; k > 0; k--) pace(k,k+1);
    for (let k = 1; k < steps; k++) {
      const row = rows[k];
      for (let i = 0; i < row.length; i++) {
        const a = rows[k - 1][i], b = rows[k + 1][i], p = row[i];
        const w = p.freedom * (pass === 7 ? .23 : .40);
        p.x += (a.x + b.x - 2*p.x) * w;
        p.y += (a.y + b.y - 2*p.y) * w;
      }
      pace(k,k-1);
      separate(row, rows[k - 1]);
    }
  }

  const paths = new Map<string, Sample[]>();
  for (const [i, r] of routes.entries()) {
    const path = rows.map(row => row[i]);
    for (let k = 1; k <= steps; k++) path[k].travel = path[k-1].travel + distance(path[k], path[k-1]);
    paths.set(r.id, path);
  }
  return (id: string, t: number) => {
    const path = paths.get(id);
    if (!path) return { x: 500, y: 310, travel: 0 };
    const cursor = clamp(t) * steps, k = Math.min(steps - 1, Math.floor(cursor)), u = cursor - k;
    const a = path[k], b = path[k+1];
    return {x: a.x + (b.x - a.x)*u, y: a.y + (b.y - a.y)*u, travel: a.travel + (b.travel - a.travel)*u};
  };
}
