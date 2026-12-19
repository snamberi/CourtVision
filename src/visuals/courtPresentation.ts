import type { CourtActor, CourtBall, CourtPoint } from '../simulation/courtMotion';
import { hashPlayerId } from './playerSprite';
import { likenessKey } from './likeness';
import { smoothFrame, mirrorPose, upperHand, unprojectRigPoint, rigOffset, type CourtView, type P, type Pose } from './actionSprites';
import { PLAYER_CENTER_X, PLAYER_FEET_Y, PLAYER_SHOULDER_Y } from './pixelPlayer';

const clamp = (v:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const ease = (v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
/** One linear vertical scale preserves parabolic flight and a uniform drop
 * through the net. A rim is 34 height units above the floor in courtMotion. */
export const ballHeight = (z:number) => z * 1.65;
export const RIM_HEIGHT = ballHeight(34);
const ATHLETE_SCALE = 41 / PLAYER_FEET_Y;
const shoulders = {
  l: unprojectRigPoint([38, PLAYER_SHOULDER_Y]),
  r: unprojectRigPoint([60, PLAYER_SHOULDER_Y]),
};

export function courtView(dx:number,dy:number):CourtView {
  if(Math.hypot(dx,dy)<4)return 'front';
  const directions:CourtView[]=['right','frontRight','front','frontLeft','left','backLeft','back','backRight'];
  return directions[(Math.round(Math.atan2(dy,dx)/(Math.PI/4))+8)%8];
}

/** Bounded two-bone reach, in the same pixel coordinate system as the rasterizer. */
export function reachBall(input:Pose,target:P,facing:number,twoHands=false):Pose {
  const p=facing<0?mirrorPose(input):{...input};
  if(p.lie)return input;
  const offset=rigOffset(p);
  const local=unprojectRigPoint([target[0]-offset[0]+PLAYER_CENTER_X,target[1]-offset[1]+PLAYER_FEET_Y]);
  const nearest=local[0] < 20?'l':'r';
  for(const side of twoHands?['l','r'] as const:[nearest] as const){
    const shoulder=shoulders[side],dx=local[0]-shoulder[0],dy=local[1]-shoulder[1],distance=Math.hypot(dx,dy);
    if(distance>33)continue; // Never stretch an arm to a ball that's already been released.
    const d=clamp(distance,4,25.5),nx=dx/(distance||1),ny=dy/(distance||1);
    const h:P=[Math.round(shoulder[0]+nx*d),Math.round(shoulder[1]+ny*d)];
    const bend=Math.sqrt(Math.max(0,12*12-d*d/4))*(side==='l'?-1:1);
    const e:P=[Math.round((shoulder[0]+h[0])/2-ny*bend),Math.round((shoulder[1]+h[1])/2+nx*bend)];
    if(side==='l'){p.lE=e;p.lH=h;}else{p.rE=e;p.rH=h;}
  }
  return facing<0?mirrorPose(p):p;
}

/** A render pose has no effect on saved games, stats or simulation RNG. */
export function presentAthlete(actor:CourtActor,ball:CourtBall,hoop:CourtPoint,carrier:boolean,height=79){
  const scale=ATHLETE_SCALE*clamp(height/79,.91,1.09),speed=Math.hypot(actor.vx??0,actor.vy??0);
  const moving=speed>14||actor.stride!==0;
  const f=smoothFrame({pose:actor.pose,anim:actor.anim,cycle:actor.cycle,carrier,moving,ballZ:ball.z,gait:actor.gait,onBall:actor.onBall});
  let pose:Pose={...f.pose};
  const t=actor.anim?.t??0;
  const shooting=actor.anim && ['jumper','stepback','fadeaway','floater','layup','dunk','alleyOop','ft'].includes(actor.anim.kind);
  // The dribble crosses the body without turning the head. Players tracking
  // a loose ball turn with it, while shooters keep their eyes on the rim.
  const running=moving&&!actor.anim&&actor.gait!=='slide'&&actor.gait!=='backpedal';
  const dx=shooting?hoop.x-actor.x:running?actor.vx??actor.facing*30:carrier?actor.facing*30:ball.x-actor.x;
  const dy=shooting?hoop.y-actor.y:running?actor.vy??0:carrier?0:ball.y-actor.y;
  const facing=(Math.abs(dx)>4?Math.sign(dx):actor.facing<0?-1:1)*(f.flip?-1:1);
  const view=f.flip?'back':courtView(dx,dy);
  const style=hashPlayerId(actor.id)%3,key=likenessKey(actor.id);
  // Individual release forms, rather than changing the player's face or proportions.
  if(actor.anim&&['jumper','stepback','fadeaway','ft'].includes(actor.anim.kind)&&t>.15&&t<.85){
    const high=key==='kevin durant'? -3:key==='stephen curry'?2:style-1;
    pose.rH=[pose.rH[0]+(style-1)*2,pose.rH[1]+high];
    pose.rE=[pose.rE[0],pose.rE[1]+Math.round(high/2)];
  }
  if(carrier&&!actor.anim){
    // A low protective dribble, an upright rhythm, or a forward attacking stance.
    if(style===0)pose={...pose,body:[pose.body[0],pose.body[1]+1],lE:[7,30],lH:[3,31]};
    if(style===2)pose={...pose,lean:(pose.lean??0)+1,lE:[8,29],lH:[6,26]};
  }
  if(!actor.anim&&moving){
    const drive=Math.round(clamp((actor.momentum??0)/100,-2,2));
    pose.lean=(pose.lean??0)+drive;
    // Knees absorb braking while at least one shoe stays on the floor.
    if(drive<0)pose.body=[pose.body[0],pose.body[1]+1];
  }
  if(moving&&!actor.anim&&Math.abs(actor.vy??0)>Math.abs(actor.vx??0)*.65){
    const narrow=Math.abs(actor.vy??0)>Math.abs(actor.vx??0)*1.6?.55:.8;
    for(const point of ['lK','lF','rK','rF'] as const)pose[point]=[Math.round(20+(pose[point][0]-20)*narrow),pose[point][1]];
  }
  if(moving&&!pose.air&&!actor.anim){
    const plant=49-Math.max(pose.lF[1],pose.rF[1]);
    pose.lF=[pose.lF[0],pose.lF[1]+plant];pose.rF=[pose.rF[0],pose.rF[1]+plant];
  }
  if(actor.anim?.kind==='celebrate'){
    if(style===1)pose={...pose,lE:[10,30],lH:[18,29]}; // fist to chest
    if(style===2)pose={...pose,rE:[33,20],rH:[37,8]}; // point to the crowd
  }
  const slam=actor.anim?.kind==='dunk'||actor.anim?.kind==='alleyOop';
  const contact=slam?ease((t-.26)/.16)*(1-ease((t-.76)/.18)):0;
  // Contact correction only near the basket: never pull a player across the court.
  const reach=contact*(1-ease((Math.abs(hoop.x-actor.x)-45)/50));
  const hand=slam?upperHand(pose,facing):[0,0];
  // Carry the ball up above the rim, then hang from the rim itself once the
  // release is recorded. A shorter shooter rises a few pixels higher to meet
  // the same launch point. Neither adjustment touches the court coordinates.
  const soaring=carrier&&slam&&Math.abs(hoop.x-ball.x)<20;
  const anchorX=soaring?ball.x:hoop.x;
  const offsetX=clamp(anchorX-actor.x-hand[0]*scale,-35,35)*reach;
  const targetLift=actor.y-(soaring?ball.y-ballHeight(ball.z):hoop.y-RIM_HEIGHT)+hand[1]*scale;
  const jump=actor.jump+Math.max(0,(ATHLETE_SCALE-scale)*PLAYER_FEET_Y)*ease(actor.jump/12);
  const lift=jump+(clamp(targetLift,0,42)-jump)*reach;
  const target:P=[(ball.x-actor.x-offsetX)/scale,(ball.y-ballHeight(ball.z)-actor.y+lift)/scale];
  if(actor.anim&&['jumper','layup','dunk','floater','alleyOop','fadeaway','stepback','land'].includes(actor.anim.kind)&&t>.82&&lift<5){
    pose={...pose,air:false,body:[pose.body[0],Math.max(3,pose.body[1])],lK:[pose.lK[0]-1,46],rK:[pose.rK[0]+1,46],lF:[pose.lF[0],49],rF:[pose.rF[0],49]};
  }
  const receiving=actor.anim?.kind==='catch'||actor.anim?.kind==='rebound';
  const touching=carrier||receiving||shooting||(actor.anim&&['chestPass','bouncePass','overheadPass','steal','block'].includes(actor.anim.kind));
  const inReach=touching&&ball.z>5.5&&Math.abs(ball.y-actor.y)<22&&Math.abs(ball.x-actor.x-offsetX)<21;
  if(inReach&&reach<.95){
    pose=reachBall(pose,target,facing,receiving);
  }
  const poseKey=[pose.body,pose.lE,pose.lH,pose.rE,pose.rH,pose.lK,pose.lF,pose.rK,pose.rF].join(',');
  return {pose,view,facing,scale,lift,offsetX,contact:reach,frameId:`${f.id}:${pose.lean??0}:${poseKey}`,speed,
    target:inReach ? target : undefined, twoHands:receiving};
}

/** Labels occupy separate lanes; the carrier gets first choice. */
export function labelOffsets(players:readonly CourtActor[],carrier?:string):Map<string,number>{
  const placed:{x:number;y:number}[]=[],out=new Map<string,number>();
  const ordered=[...players].sort((a,b)=>Number(b.id===carrier)-Number(a.id===carrier)||a.y-b.y||a.id.localeCompare(b.id));
  for(const p of ordered){
    let offset=19;
    for(let lane=0;lane<4;lane++){
      offset=19+lane*13;
      if(!placed.some(q=>Math.abs(q.x-p.x)<90&&Math.abs(q.y-(p.y+offset))<12))break;
    }
    placed.push({x:p.x,y:p.y+offset});out.set(p.id,offset);
  }
  return out;
}
