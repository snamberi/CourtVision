import type { PossessionLogEntry } from './boxscore';
import type { CourtPoint } from './courtMotion';
import { BLOCK, BOARD, RELEASE, RIM } from './courtPlaybook';
import { playbackForEntry } from './gamePlayback';
import { clamp, mix } from './courtTracks';

/** Raw trajectory points (ghosts, chart previews, older clips) need only
 * position and spin. A live sample also carries real-time velocity, state
 * and possession, even if the scene was sampled by seeking backwards. */
export type BallState = 'held'|'dribbling'|'passing'|'shooting'|'deflected'|'loose'|'rebounding'|'throughNet'|'outOfBounds'|'dead';
export type BallContact = 'backboard'|'rim'|'net'|'floor'|'block'|'catch';
export interface CourtBall extends CourtPoint {
  z:number; spin:number;
  state?:BallState; owner?:string;
  contact?:BallContact;
  vx?:number; vy?:number; vz?:number;
}

export const mainPlayShare = (count:number,foul:boolean) => !count ? 1 : foul ? 1/(1+.8*count) : .72;

/** Normalized route time is stretched separately before, during and after
 * a shot. A walk-up doesn't add hang time. The log determines the finish. */
export function flightTiming(entry:PossessionLogEntry, nominal:number) {
  const play=playbackForEntry(entry);
  if (!play.shooterId || entry.result==='FOUL' || entry.result==='TURNOVER') return;
  const main=nominal*mainPlayShare(play.freeThrows?.attempted??0,false);
  const type=play.shotType;
  const deep=type?.endsWith('3') || type==='stepback';
  const measured=entry.debug?.shotFeet;
  const feet=typeof measured==='number' && Number.isFinite(measured) ? clamp(measured,0,38) : deep ? 25 : 15;
  const flight = type==='dunk' ? 795 : type==='rim'||type==='layup' ? 695
    : type==='close'||type==='hook'||type==='postShot' ? 865+Math.min(feet,12)*8
    : (deep?819:730)+feet*17;
  const release=main*RELEASE;
  const arc=Math.min(main*(RIM-RELEASE),flight,1370);
  const carom=main*(BOARD-RIM);
  const rebound=play.shotMade ? carom : Math.min(carom,play.blockerId ? 615 : deep ? 905 : 805);
  return {nominal,main,release,arc,rebound,removed:main*BOARD-release-arc-rebound};
}

/** Slope of the same piecewise clock used by watchTimeline.playProgress.
 * Returned values are replay seconds per unit of normalized main play. */
export function segmentSeconds(f:ReturnType<typeof flightTiming>, seconds:number, q:number) {
  if(!f || q<RELEASE || q>=BOARD)return seconds;
  return q<RIM ? .001*f.arc/(RIM-RELEASE) : .001*f.rebound/(BOARD-RIM);
}

/** Map the clock across rim contact. Blocks leave the hand before the
 * nominal rim time, so their second flight spans two different speeds. */
export function deflectionTime(f:ReturnType<typeof flightTiming>, q:number) {
  if(!f)return clamp((q-BLOCK)/(BOARD-BLOCK));
  const toRim=f.arc*(RIM-BLOCK)/(RIM-RELEASE);
  const elapsed=q<RIM ? (q-BLOCK)*f.arc/(RIM-RELEASE) : toRim+(q-RIM)*f.rebound/(BOARD-RIM);
  return clamp(elapsed/(toRim+f.rebound));
}

/** Constant downward acceleration, with prescribed release and catch
 * heights. The seams repeat each half turn so contacts join cleanly. */
export function ballFlight(a:CourtPoint,b:CourtPoint,t:number,startHeight:number,endHeight:number,seconds:number):CourtBall {
  const u=clamp(t),p=mix(a,b,u);
  const turns=clamp(Math.round(Math.hypot(a.x-b.x,a.y-b.y)/74),1,5);
  const spin=(b.x<a.x ? 1 : -1)*180*turns*u;
  return {...p,z:Math.max(0,startHeight+(endHeight-startHeight)*u+100*seconds*seconds*u*(1-u)),spin};
}

/** Inelastic floor rebounds. Time in the air varies with sqrt(height). */
export function bouncing(t:number,height:number,count=3):number {
  if (t<=0 || t>=1 || height<=0 || count<=0) return 0;
  const ratio=Math.sqrt(.45);
  let at=t*(1-ratio**count)/(1-ratio);
  for(let k=0;k<count;k++){
    if(at<=1) return height*4*at*(1-at);
    at=(at-1)/ratio;
    height*=.45;
  }
  return 0;
}
