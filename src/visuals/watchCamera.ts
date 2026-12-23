import { useLayoutEffect, useRef, useState } from 'react';
import type { CourtFrame } from '../simulation/courtMotion';
import { FLOOR_DEPTH } from '../simulation/courtTracks';
import { ballHeight } from './courtPresentation';
import { qualityScale, type WatchQuality } from './watchQuality';

export type CourtCamera = 'broadcast' | 'follow' | 'full';
export const DEPTH = FLOOR_DEPTH;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));
export const MAX_ZOOM = 2;
export const limitZoom = (n: number) => Number.isFinite(n) ? clamp(n, .9, MAX_ZOOM) : 1;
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
  y?: number;
  vx?: number;
  vy?: number;
  width: number;
  elapsed: number;
  mode: CourtCamera;
}
const horizonAt = (width:number) => clamp(235 - (width - 780) * .12, 200, 222);

// Closed-form critically damped pan. Reset velocity on a cut, not on
// every pass. The camera settles without an overshoot at any replay speed.
function pan(current:number,velocity:number,target:number,dt:number,rate:number,zone:number) {
  const delta=current-target;
  const offset=Math.sign(delta)*Math.max(0,Math.abs(delta)-zone);
  const c=velocity+rate*offset, decay=Math.exp(-rate*dt);
  return {position:current-offset+(offset+c*dt)*decay,velocity:(velocity-rate*c*dt)*decay};
}

/** Hold a stable horizon, leading the ball into the attacking half. A loose rebound
 * near the baseline should never pan all the way to the opposite rim on a turnover. */
export function trackCamera(frame: CourtFrame, mode: CourtCamera, zoom: number, elapsed: number, previous?: CameraPosition): CameraPosition {
  const width = cameraWidth(mode, zoom);
  if (mode === 'full') return { x: 500, width, elapsed, mode };
  const follow = mode === 'follow';
  const ball = frame.ball.x;
  let center=0, handler, receiver;
  for(const player of frame.players){
    center+=player.x;
    if(player.id===frame.carrier)handler=player;
    if(frame.passing?.to===player.id)receiver=player;
  }
  center=frame.players.length ? center/frame.players.length : ball;
  const direction = frame.attackRight ? 1 : -1;
  const shooting=frame.shotPhase && frame.shotFrom && !frame.shotAttempt;
  const inFront = shooting || frame.shotAttempt ? 1 : clamp((direction * (ball - 500) + 210) / 320, 0, 1);
  // Lead the runner and the pass destination, not the instantaneous ball
  // velocity (a crossover or a bounce should not move the whole court).
  const aim = receiver ? ball+.36*(receiver.x-ball) : ball+clamp((handler?.vx??0)*.21,-38,38);
  const focus = center + (aim - center) * (follow ? .56 : .26);
  const lead = direction * (1-inFront)*48;
  const setPoint=frame.shotAttempt ? frame.hoop.x-direction*138
    : shooting ? frame.hoop.x*.54+frame.shotFrom!.x*.46-direction*(follow?34:64)
    : focus+lead+(frame.hoop.x-focus)*inFront*.12;
  // Keep both the active basket and the ball inside a safe region without following every pass.
  const margin = width / 2 - 66;
  const basket = ball + (frame.hoop.x - ball) * inFront;
  const shooter=shooting?frame.shotFrom!.x:ball;
  const low = Math.max(-140+width/2,Math.max(ball,basket,shooter)-margin);
  const high = Math.min(1140-width/2,Math.min(ball,basket,shooter)+margin);
  // If the full action cannot fit at a manual 200% zoom, protect the ball.
  const frameX=(x:number)=>low<=high ? clamp(x,low,high) : clamp(x,ball-margin,ball+margin);
  const goal = frameX(setPoint);
  // Close-ups have less room on the sidelines. Track the floor under the
  // ball, leaving its whole flight visible without bobbing on each dribble.
  const horizon = horizonAt(width);
  const half = width*9/32;
  const floor = frame.ball.y*DEPTH;
  const rim = frame.hoop.y*DEPTH-ballHeight(34);
  const launch=shooting?frame.shotFrom!.y*DEPTH:floor;
  const top = Math.min(floor-Math.max(64,ballHeight(frame.ball.z)+14),rim-27,launch-68);
  const bottom = Math.max(floor+24,rim+16,launch+18);
  const lowY = bottom-half, highY = top+half;
  const close = clamp((756-width)/270,0,1);
  const desiredY = horizon+(launch-26-horizon)*close*.55;
  const frameY = (y:number) => close===0 ? horizon : lowY<=highY ? clamp(y,lowY,highY) : clamp(y,floor+12-half,floor-ballHeight(frame.ball.z)-12+half);
  const goalY = frameY(desiredY);
  const dt = previous ? elapsed - previous.elapsed : 0;
  if (!previous || dt < 0 || dt > 900 || previous.mode !== mode || previous.width !== width) {
    return { x: goal, y:goalY, width, elapsed, mode };
  }
  // Use replay milliseconds, including slow motion and speed changes, not a per-frame easing constant.
  const px=pan(previous.x,previous.vx??0,goal,dt/1000,follow?10:7.8,shooting?13:8);
  const py=pan(previous.y??horizon,previous.vy??0,goalY,dt/1000,8,6);
  const x=frameX(px.position),y=frameY(py.position);
  return { x,y, vx:x===px.position?px.velocity:0,vy:y===py.position?py.velocity:0, width, elapsed, mode };
}

export const snapPixel = (value:number, unit:number) => Math.round(value/unit)*unit;
export function cameraView(position: CameraPosition, unit=.01, aspect=16/9) {
  const { width, x } = position;
  const height = width / aspect;
  const horizon = position.y??horizonAt(width);
  return [snapPixel(x-width/2,unit),snapPixel(horizon-height/2,unit),width,height].map(v => Math.round(v * 10000) / 10000).join(' ');
}

export function useWatchCamera(frame: CourtFrame, mode: CourtCamera, zoom: number, time?: number, composite=false, quality: WatchQuality='normal') {
  const svg = useRef<SVGSVGElement>(null);
  const last = useRef<CameraPosition | undefined>(undefined);
  // Snap the pan and every moving sprite to the same output pixel grid.
  // Measure once per resize, never force a style/layout read on each tick.
  const [{size,short},setSize] = useState({size:0,short:false});
  const compact=size>0 && size<560;
  const pixels=size>0 ? size*qualityScale(quality,window.devicePixelRatio) : 0;
  const portrait=compact && !short && mode!=='full';
  const effective=portrait ? (mode==='broadcast'?1.42:1.53)+(zoom-1)*(mode==='broadcast'?.58:.47) : zoom;
  const width = cameraWidth(mode,effective);
  const unit = pixels>0 ? width/pixels : .5;
  useLayoutEffect(() => {
    if(!svg.current || typeof ResizeObserver==='undefined')return;
    const landscape=window.matchMedia?.('(orientation:landscape) and (max-height:540px)');
    let width=0;
    const measure=()=>setSize({size:width,short:!!landscape?.matches});
    const observer=new ResizeObserver(([entry])=>{width=entry.contentRect.width;measure();});
    observer.observe(svg.current);
    landscape?.addEventListener?.('change',measure);
    return ()=>{observer.disconnect();landscape?.removeEventListener?.('change',measure);};
  },[]);
  // Static renders need an initial view. After mount move the camera only for committed
  // frames, before paint, without a second React render per animation frame.
  const [viewBox] = useState(() => cameraView(trackCamera(frame, mode, zoom, time ?? 0)));
  const viewport = useRef(viewBox);
  useLayoutEffect(() => {
    const position = trackCamera(frame, mode, effective, time ?? 0, time == null ? undefined : last.current);
    last.current = position;
    const next = cameraView(position,unit,portrait?4/3:16/9);
    viewport.current = next;
    const floor=svg.current;
    if(!floor)return;
    // Keep the arena in one stationary texture as the camera moves. The
    // live layers use the same snapped view, so the ball stays on the rim.
    let floorBox=next;
    if(composite && 'translate' in floor.style) {
      const [x,y,w,h]=next.split(' ').map(Number);
      const left=500-w/2, top=220-h/2;
      floorBox=[left,top,w,h].join(' ');
      floor.style.translate=`${100*(left-x)/w}% ${100*(top-y)/h}%`;
    } else if(floor.style.translate)floor.style.removeProperty('translate');
    if (floor.getAttribute('viewBox') !== floorBox) floor.setAttribute('viewBox',floorBox);
  }, [frame, mode, effective, time, unit, portrait, composite]);
  return { svg, viewBox, viewport, pixels, unit, compact, portrait, tight: width < 902 };
}
