import type { CourtView, P } from './actionSprites';
import { PLAYER_INK } from './arcadeFace';
import { PLAYER_CENTER_X, PLAYER_SHOULDER_Y } from './pixelPlayer';
import type { WardrobeRect } from './wardrobeFit';

export type ArmSide = -1 | 1;
/** Skin or sleeve from its lit edge to its shaded one. */
export interface LimbTones { light:string; base:string; shade:string }
type Stroke = (a:P,b:P,width:number,color:string) => void;
const point = (x:number,y:number):P => [Math.round(x),Math.round(y)];
const between = (a:P,b:P,f:number):P => point(a[0]+(b[0]-a[0])*f, a[1]+(b[1]-a[1])*f);

/** Use the seam on each turned jersey. Poses are mirrored before they reach this point. */
export function armSocket(side:ArmSide, view?:CourtView):P {
  const shift = view==='front' || view?.startsWith('back') ? 0 : view?.endsWith('Left') || view==='left' ? -2 : 2;
  return [PLAYER_CENTER_X+shift+side*11,PLAYER_SHOULDER_Y];
}

/** A projected forearm may be foreshortened towards the viewer. Never scale the
 * arm to the length of the old pose. Keep the elbow on the authored side of
 * the shoulder-to-palm line, including when the wrist passes the shoulder. */
export function fitArm(side:ArmSide, shoulder:P, hint:P, target:P, prone=false) {
  const high = !prone && target[1] < shoulder[1]-10;
  const dy = target[1]-shoulder[1];
  const dx = high ? side*Math.max(14,-dy*.64,side*(target[0]-shoulder[0])) : target[0]-shoulder[0];
  const distance = Math.hypot(dx,dy) || 1;
  const ux = dx/distance, uy = dy/distance;
  const length = Math.min(distance,high ? 27 : 22);
  const hand = point(shoulder[0]+ux*length,shoulder[1]+uy*length);
  const mid = between(shoulder,hand,.5);
  const hintBend = (hint[1]-mid[1])*ux-(hint[0]-mid[0])*uy;
  const limit = Math.sqrt(Math.max(0,(high ? 14 : 11.5)**2-length*length*.25));
  const bend = (high ? side : Math.sign(hintBend) || -side) * Math.min(limit, Math.max(high ? 3 : 2, Math.abs(hintBend)));
  const elbow = point(mid[0]-uy*bend,mid[1]+ux*bend);
  return { shoulder, elbow, hand, high };
}

/** Taper the wrist before the knuckles. Bands follow the forearm and leave
 * the hand exposed when a player raises a sleeved arm. */
export function paintArm(rect:WardrobeRect, line:Stroke, side:ArmSide, arm:ReturnType<typeof fitArm>,
  tones:LimbTones, sleeve:LimbTones | null, band:string | null) {
  const {shoulder,elbow,hand,high} = arm;
  const wrist = between(elbow,hand,.7);
  const {base:skin,shade:shadow} = tones;
  const {base:upper,shade:edge,light} = sleeve ?? tones;
  const [x,y] = hand;
  const down = y>elbow[1]+3;
  const outward = Math.abs(x-elbow[0]) > 4 ? Math.sign(x-elbow[0]) : side;
  const under = (p:P):P => [p[0],p[1]+1];
  line(shoulder,elbow,7,edge);
  line(under(elbow),under(wrist),5,edge);
  line(shoulder,elbow,6,upper);
  line(elbow,wrist,5,upper);
  // The lit edge runs along whichever side of the limb faces the top left.
  const lit = (a:P,b:P) => {
    const steep = Math.abs(b[1]-a[1]) >= Math.abs(b[0]-a[0]);
    const shift = (p:P):P => steep ? [p[0]-2,p[1]] : [p[0],p[1]-2];
    line(shift(between(a,b,.15)),shift(between(a,b,.85)),1,light);
  };
  lit(shoulder,elbow); lit(elbow,wrist);
  if (band) line(between(elbow,hand,.51),between(elbow,hand,.59),5,band);
  // The dark inside edge separates a closed hand from a bare wrist. A
  // raised hand has a thumb on the inside, clear of the player's face.
  rect(x-3,y-2,7,6,PLAYER_INK);
  rect(x-2,y-3,5,7,PLAYER_INK);
  rect(x-2,y-2,5,5,skin);
  if (high) {
    rect(x-2,y-4,5,3,skin);
    rect(x-1,y-4,1,2,shadow);
    rect(x-side*3-1,y,3,2,skin);
  } else {
    rect(x+outward*2-1,y-1,3,3,skin);
    rect(x-outward*2-1,y+(down ? -2 : 1),3,2,skin);
    rect(x-1,y+2,3,1,shadow); rect(x-1,y-1,2,1,tones.light);
  }
}
