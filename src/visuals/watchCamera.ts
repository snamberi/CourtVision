import { useLayoutEffect, useRef, useState } from 'react';
import type { CourtFrame } from '../simulation/courtMotion';

export type CourtCamera = 'broadcast' | 'follow' | 'full';
export const DEPTH = .78;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));
export const limitZoom = (n: number) => Number.isFinite(n) ? clamp(n, .9, 1.25) : 1;
function cameraWidth(mode: CourtCamera, zoom: number) {
  if (mode === 'full') return 1184;
  return mode === 'follow' ? 846 - (limitZoom(zoom) - 1) * 360 : 984 / limitZoom(zoom);
}

// The ground plane is foreshortened. Upright sprites and ball height stay on their own pixel grid.
export function projectFloor<T extends { y: number }>(p: T): T {
  return { ...p, y: p.y * DEPTH };
}

export interface CameraPosition {
  x: number;
  width: number;
  elapsed: number;
  mode: CourtCamera;
}

/** Hold a stable horizon, leading the ball into the attacking half. A loose rebound
 * near the baseline should never pan all the way to the opposite rim on a turnover. */
export function trackCamera(frame: CourtFrame, mode: CourtCamera, zoom: number, elapsed: number, previous?: CameraPosition): CameraPosition {
  const width = cameraWidth(mode, zoom);
  if (mode === 'full') return { x: 500, width, elapsed, mode };
  const follow = mode === 'follow';
  const ball = frame.ball.x;
  const center = frame.players.length ? frame.players.reduce((s, a) => s + a.x, 0) / frame.players.length : ball;
  const direction = frame.attackRight ? 1 : -1;
  const inFront = clamp((direction * (ball - 500) + 210) / 320, 0, 1);
  const focus = center + (ball - center) * (follow ? .6 : .29);
  const lead = direction * (1 - inFront) * 52;
  const target = focus + lead + (frame.hoop.x - focus) * inFront * .11;
  // Keep both the active basket and the ball inside a safe region without following every pass.
  const margin = width / 2 - 66;
  const basket = ball + (frame.hoop.x - ball) * inFront;
  const low = Math.max(-140 + width / 2, Math.max(ball, basket) - margin);
  const high = Math.min(1140 - width / 2, Math.min(ball, basket) + margin);
  const goal = clamp(target, low, high);
  const dt = previous ? elapsed - previous.elapsed : 0;
  if (!previous || dt < 0 || dt > 900 || previous.mode !== mode || previous.width !== width) {
    return { x: goal, width, elapsed, mode };
  }
  // Use replay milliseconds, including slow motion and speed changes, not a per-frame easing constant.
  const diff = goal - previous.x;
  const travel = Math.sign(diff) * Math.max(0, Math.abs(diff) - 7) * (1 - Math.exp(-dt / (follow ? 210 : 330)));
  const x = previous.x + clamp(travel, -dt * .24, dt * .24);
  return { x: clamp(x, low, high), width, elapsed, mode };
}

export function cameraView(position: CameraPosition) {
  const { width, x } = position;
  const height = width * 9 / 16;
  const horizon = clamp(235 - (width - 780) * .12, 200, 222);
  return [x - width / 2, horizon - height / 2, width, height].map(v => Math.round(v * 100) / 100).join(' ');
}

export function useWatchCamera(frame: CourtFrame, mode: CourtCamera, zoom: number, time?: number) {
  const svg = useRef<SVGSVGElement>(null);
  const last = useRef<CameraPosition | undefined>(undefined);
  // Static renders need an initial view. After mount move the camera only for committed
  // frames, before paint, without a second React render per animation frame.
  const [viewBox] = useState(() => cameraView(trackCamera(frame, mode, zoom, time ?? 0)));
  useLayoutEffect(() => {
    const position = trackCamera(frame, mode, zoom, time ?? 0, time == null ? undefined : last.current);
    last.current = position;
    const next = cameraView(position);
    if (svg.current && svg.current.getAttribute('viewBox') !== next) svg.current.setAttribute('viewBox', next);
  }, [frame, mode, zoom, time]);
  return { svg, viewBox, tight: cameraWidth(mode, zoom) < 902 };
}
