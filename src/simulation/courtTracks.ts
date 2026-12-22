import type { CourtPoint } from './courtMotion';
import type { CourtProfiles } from './courtProfiles';

/** A floor route in attacking coordinates (the active basket is always on the right).
 * Time is a fraction of the possession before any free throws. */
export interface Waypoint extends CourtPoint { t: number }
export interface Route {
  id: string;
  keys: Waypoint[];
  defense: boolean;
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

export const FLOOR_DEPTH = .78;
const DEPTH = .75;
const SPACE = 35;
const STEP_RATE = 12;
interface Sample extends CourtPoint {
  freedom: number; travel: number; cycle: number;
  tx: number; ty: number;
}

// A stride is a full left-right cycle. Integrate the *change* in steps along
// the path so a player switching from a sprint to a shuffle never swaps feet.
function strideLength(dx: number, dy: number, speed: number, defense: boolean, scale: number) {
  // At sprint speed allow a longer airborne interval instead of cycling
  // through eight tiny steps per second.
  const run = (26 + 16*ease(fraction(speed,20,80)) + 23*ease(fraction(speed,80,185)))*scale;
  if (!defense || speed >= 130) return run;
  const lateral = Math.abs(dy) / Math.max(1, Math.abs(dx) + Math.abs(dy));
  return run + (30-run)*ease(fraction(lateral,.36,.62))*(1-ease(fraction(speed,88,130)));
}

// Smooth the 12 Hz planning grid into a continuous path. Monotone tangents
// keep a shoe inside the boundary and stop a planted player on the exact mark.
const tangent = (l: number, r: number) => l*r > 0 ? 2*l*r/(l+r) : 0;

/**
 * Solve the whole possession once, not ten independent repulsion forces every animation
 * frame. An elliptical personal space accounts for the taller-than-wide player art.
 * At a crossing, the previous sample steers the next contact around the other body.
 * Endpoints are solved independently so seeking to a new possession is lossless.
 */
function separate(row: Sample[], before?: Sample[], space = SPACE) {
  for (let i = 0; i < row.length; i++) {
    const a = row[i];
    for (let j = 0; j < i; j++) {
      const b = row[j];
      let dx = b.x - a.x, dy = (b.y - a.y) * DEPTH;
      if (Math.abs(dx) >= space || Math.abs(dy) >= space) continue;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d >= space) continue;
      if (before && d < space * .7) {
        const ox = before[j].x - before[i].x, oy = (before[j].y - before[i].y) * DEPTH;
        const bias = (.7 - d / space) * .85;
        dx += ox * bias;
        dy += oy * bias;
      }
      if (!dx && !dy) dx = 1;
      const shift = (space - d) / (Math.sqrt(dx * dx + dy * dy) * (a.freedom + b.freedom));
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

/** Steer around the same side of an approaching body through a crossing.
 * Project closest approach over a quarter second. A planted screen or a
 * box-out takes precedence over a runner's line. Never move an endpoint. */
function anticipate(rows:Sample[][], routes:Route[], radii:number[]) {
  const look=3;
  for(let k=1;k<rows.length-look;k++) {
    const row=rows[k], future=rows[k+look];
    for(let i=1;i<row.length;i++) for(let j=0;j<i;j++){
      const a=row[i], b=row[j], x=b.x-a.x, y=(b.y-a.y)*DEPTH;
      if(Math.abs(x)>145 || Math.abs(y)>138)continue;
      const vx=future[j].x-future[i].x-x, vy=(future[j].y-future[i].y)*DEPTH-y;
      const length2=vx*vx+vy*vy;
      // Matched strides and slow deliberate contact are left to separation.
      if(length2<196 || x*vx+y*vy>=0)continue;
      const t=Math.min(1,-(x*vx+y*vy)/length2);
      const dx=x+vx*t, dy=y+vy*t;
      const space=radii[i]+radii[j]+(routes[i].defense===routes[j].defense?9:1);
      if(dx*dx+dy*dy>=space*space)continue;
      const length=Math.sqrt(length2), cross=vx*y-vy*x;
      const side=Math.abs(cross)<length ? (i+j)%2 ? 1:-1 : Math.sign(cross);
      const push=(space-Math.sqrt(dx*dx+dy*dy))*(.64-.32*t)*side/length;
      const w=push/Math.max(1,a.freedom+b.freedom);
      a.x+=vy*w*a.freedom;
      a.y-=vx*w*a.freedom/DEPTH;
      b.x-=vy*w*b.freedom;
      b.y+=vx*w*b.freedom/DEPTH;
    }
  }
}

// The final lineup is shared with the following possession. If two players
// approach those marks in reverse order, pushing them sideways at the last
// tick makes them snap right back. Turn the pair around their moving centre
// over the approach, preserving both endpoints and any planted player.
function turnIntoFinish(rows:Sample[][], i:number, j:number) {
  const last=rows.length-1, first=Math.max(0,last-Math.min(10,Math.floor(last*.12)));
  if(first>=last-2)return false;
  const a=rows[first][i],b=rows[first][j],c=rows[last][i],d=rows[last][j];
  const x=a.x-b.x,y=(a.y-b.y)*DEPTH,ex=c.x-d.x,ey=(c.y-d.y)*DEPTH;
  if(x*ex+y*ey>=0)return false;
  const start=Math.atan2(y,x), turn=Math.atan2(x*ey-y*ex,x*ex+y*ey);
  const span=Math.hypot(x,y),delta=Math.hypot(ex,ey)-span;
  for(let n=first+1;n<last;n++){
    const p=rows[n][i],q=rows[n][j];
    const u=ease((n-first)/(last-first)),angle=start+turn*u;
    const distance=span+delta*u;
    const dx=(Math.cos(angle)*distance-p.x+q.x)/(p.freedom+q.freedom);
    const dy=(Math.sin(angle)*distance/DEPTH-p.y+q.y)/(p.freedom+q.freedom);
    p.x+=dx*p.freedom; p.y+=dy*p.freedom;
    q.x-=dx*q.freedom; q.y-=dy*q.freedom;
    separate(rows[n],undefined,SPACE-4);
  }
  return true;
}

// Two perfectly separated samples can still cross between ticks, especially
// at a hard endpoint. Test closest approach along each short relative segment
// and steer the free player to the side. Keep both possession boundaries fixed.
function clearCrossings(rows:Sample[][]) {
  const last=rows.length-1;
  for(let k=0;k<last;k++){
    const row=rows[k], next=rows[k+1];
    for(let i=1;i<row.length;i++)for(let j=0;j<i;j++){
      const x=row[i].x-row[j].x,y=(row[i].y-row[j].y)*DEPTH;
      if(Math.abs(x)>82 || Math.abs(y)>82)continue;
      const dx=next[i].x-next[j].x-x,dy=(next[i].y-next[j].y)*DEPTH-y;
      const len2=dx*dx+dy*dy;
      if(len2<1)continue;
      const t=clamp(-(x*dx+y*dy)/len2);
      const cx=x+t*dx,cy=y+t*dy,d2=cx*cx+cy*cy;
      if(d2>=29*29)continue;
      if(k+1===last && x*(x+dx)+y*(y+dy)<0 && turnIntoFinish(rows,i,j))continue;
      const d=Math.sqrt(d2),len=Math.sqrt(len2);
      const nx=d>.5?cx/d:-dy/len,ny=d>.5?cy/d:dx/len;
      const push=(32-d)/Math.max(.54,k===0?t:k+1===last?1-t:1);
      for(let n=Math.max(1,k-2);n<=Math.min(last-1,k+3);n++){
        const a=rows[n][i],b=rows[n][j];
        const scale=push*(n===k||n===k+1?1: n===k-1||n===k+2?.64:.25)/(a.freedom+b.freedom);
        a.x+=nx*scale*a.freedom; a.y+=ny*scale*a.freedom/DEPTH;
        b.x-=nx*scale*b.freedom; b.y-=ny*scale*b.freedom/DEPTH;
        separate(rows[n],undefined,SPACE-4);
      }
    }
  }
}

export function solveRoutes(routes: Route[], seconds: number, profiles?: CourtProfiles) {
  const steps = Math.ceil(seconds * STEP_RATE);
  const motion=routes.map(r=>{
    const p=profiles?.get(r.id);
    const size=p?.size??.5, agility=p?.agility??.5;
    return {
      stride:.91+size*.18,
      // A long stride isn't the same thing as quick feet on a change of direction.
      maxStep:(p ? 179+58*p.speed+10*agility-12*size : 222)*seconds/steps,
      braking:(480+agility*390-size*90)*(seconds/steps)**2,
      radius:16+size*3,
    };
  });
  const rows = Array.from({length: steps + 1}, (_, k) => routes.map(r => {
    const t = k / steps, p = follow(r.keys, t);
    const planted = r.anchors.some(([start, end]) => t >= start && t <= end);
    return {x: p.x, y: p.y, freedom: planted ? .015 : 1, travel: 0, cycle: 0, tx: 0, ty: 0};
  }));

  // Use the same boundary solution for starts and finishes, including seek without history.
  for (let pass = 0; pass < 8; pass++) separate(rows[steps]);
  anticipate(rows,routes,motion.map(m=>m.radius));
  // Distribute the available running time across neighbouring segments. A player
  // taking the ball out cannot reach a deep corner as early as a teammate upcourt.
  const pace = (k: number, near: number) => {
    for (let i = 0; i < routes.length; i++) {
      const maxStep = motion[i].maxStep;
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
        // Brake into turns before pushing off in the new direction. Penalize
        // excess acceleration across the bend, including diagonal reversals.
        const ax=a.x+b.x-2*p.x, ay=a.y+b.y-2*p.y, brake=motion[i].braking;
        const w = p.freedom * (ax*ax+ay*ay>brake*brake ? .46 : pass===7 ? .20 : .36);
        p.x += (a.x + b.x - 2*p.x) * w;
        p.y += (a.y + b.y - 2*p.y) * w;
      }
      pace(k,k-1);
      separate(row, rows[k - 1]);
    }
  }

  // A hard separation or an anchor can concentrate a turn into a single
  // planning step. Spread that change over the approach and exit steps.
  // Protect both endpoints so scrubbing and crossing possessions agree.
  for (let pass = 0; pass < 3; pass++) {
    for (let n = 1; n < steps; n++) {
      const k = pass%2 ? steps-n : n;
      for (let i = 0; i < routes.length; i++) {
        const a = rows[k-1][i], b = rows[k][i], c = rows[k+1][i];
        const dx = a.x + c.x - 2*b.x, dy = a.y + c.y - 2*b.y;
        const w = .31*clamp((dx*dx + dy*dy)/13);
        b.x += dx*w;
        b.y += dy*w;
      }
      // Preserve enough silhouette clearance when smoothing inside a bend.
      separate(rows[k], undefined, SPACE-4);
    }
  }

  clearCrossings(rows);
  const paths = new Map<string, Sample[]>();
  for (const [i, r] of routes.entries()) {
    const path = rows.map(row => row[i]);
    for (let k = 1; k <= steps; k++) {
      const a = path[k-1], b = path[k], c = path[k+1];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx*dx + dy*dy);
      b.travel = a.travel + d;
      b.cycle = a.cycle + d / strideLength(dx,dy,d * steps / seconds,r.defense,motion[i].stride);
      // Keep fast boundary segments at running speed, rather than braking
      // and surging again on the first or final sample of a possession.
      b.tx = c ? tangent(dx, c.x-b.x) : dx;
      b.ty = c ? tangent(dy, c.y-b.y) : dy;
      if (k === 1) { a.tx = dx; a.ty = dy; }
    }
    paths.set(r.id, path);
  }
  const at = (id: string, t: number) => {
    const path = paths.get(id);
    if (!path) return { x: 500, y: 310, travel: 0, cycle: 0 };
    const cursor = clamp(t) * steps, k = Math.min(steps - 1, Math.floor(cursor)), u = cursor - k;
    const a = path[k], b = path[k+1];
    const blend = u*u*(3-2*u), left = u*(1-u)*(1-u), right = -u*u*(1-u);
    const x = a.x + (b.x-a.x)*blend + left*a.tx + right*b.tx;
    const y = a.y + (b.y-a.y)*blend + left*a.ty + right*b.ty;
    // Interpolate the gait by distance along this curve, including the
    // acceleration at the beginning and end of the segment.
    const d = b.travel-a.travel;
    const along = d > 1e-6 ? clamp(Math.hypot(x-a.x,y-a.y)/d) : u;
    return { x, y, travel: a.travel+d*along, cycle: a.cycle+(b.cycle-a.cycle)*along };
  };
  // Invert the distance clock at the centre of a footfall. The same
  // location is used throughout stance, even on a turn or after a seek.
  at.footfall = (id: string, cycle: number) => {
    const path = paths.get(id)!;
    let left = 0, right = steps;
    while (right-left>1) {
      const mid = (left+right) >>> 1;
      if(path[mid].cycle<cycle) left=mid;
      else right=mid;
    }
    const a=path[left], b=path[right], span=b.cycle-a.cycle;
    const u=span>0?clamp((cycle-a.cycle)/span):0;
    return {x:a.x+(b.x-a.x)*u, y:a.y+(b.y-a.y)*u,
      length:span>0?(b.travel-a.travel)/span:26};
  };
  return at;
}
