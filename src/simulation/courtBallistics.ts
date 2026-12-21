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
  const flight = type==='dunk' ? 720 : type==='rim'||type==='layup' ? 560
    : type==='close'||type==='hook'||type==='postShot' ? 702+Math.min(feet,12)*8
    : (deep?658:585)+feet*16;
  const release=main*RELEASE;
  const arc=Math.min(main*(RIM-RELEASE),flight,1370);
  const carom=main*(BOARD-RIM);
  const rebound=Math.min(carom,play.shotMade ? 960 : play.blockerId ? 515 : deep ? 765 : 680);
  return {nominal,main,release,arc,rebound};
}

/** The authored body and ball use one unit of motion per play, then one
 * per free throw. Map those cues to real milliseconds independently so
 * a long offensive set can't stretch a foul shot or a dead-ball sequence. */
export function replayTiming(entry:PossessionLogEntry, nominal:number) {
  const play=playbackForEntry(entry), count=play.freeThrows?.attempted??0;
  const share=mainPlayShare(count,entry.result==='FOUL'), main=nominal*share;
  const flight=flightTiming(entry,nominal);
  const legs:{end:number; until:number; msPerUnit:number}[]=[];
  let duration=0, start=0;
  const add=(end:number, ms:number)=>{
    duration+=ms;
    legs.push({end,until:duration,msPerUnit:ms/(end-start)});
    start=end;
  };
  if(flight){
    add(RELEASE,flight.release);
    add(RIM,flight.arc);
    add(BOARD,flight.rebound);
    // Keep a short landing or outlet, and enough time for both teams
    // to turn around. The next scene still begins at the same coordinates.
    add(1,Math.min(main*(1-BOARD),play.shotMade ? 840 : 780));
  } else if(entry.result==='TURNOVER' && !play.stealerId){
    add(.5,main*.5);
    add(.62,Math.min(main*.12,910));
    add(1,Math.min(main*.38,1880));
  } else if(entry.result==='FOUL'){
    add(.5,main*.5);
    add(1,Math.min(main*.5,2350));
  } else add(1,main);
  for(let i=1;i<=count;i++){
    add(i+.25,690); // settle and lift
    add(i+.75,920); // flight
    add(i+1,i<count?970:550); // return to shooter or drop for the inbound
  }
  return {flight,share,count,duration,legs};
}
export type ReplayTiming=ReturnType<typeof replayTiming>;

export function motionProgress(pace:ReplayTiming, ms:number) {
  for(const leg of pace.legs) if(ms<=leg.until){
    const q=leg.end-(leg.until-ms)/leg.msPerUnit;
    return q<=1 || !pace.count ? q*pace.share : pace.share+(q-1)*(1-pace.share)/pace.count;
  }
  return 1;
}

/** Derivatives use the outgoing phase at each exact contact. */
export function segmentSeconds(pace:ReplayTiming, q:number, attempt=-1, ft=0) {
  const time=attempt<0?q:1+attempt+ft;
  for(const leg of pace.legs)if(time<leg.end)return leg.msPerUnit/1000;
  return pace.legs[pace.legs.length-1].msPerUnit/1000;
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
