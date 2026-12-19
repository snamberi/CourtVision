import type { CourtActor, CourtBall, CourtPoint } from '../simulation/courtMotion';
import { hashPlayerId } from './playerSprite';
import { likenessKey } from './likeness';
import { smoothFrame, mirrorPose, upperHand, unprojectRigPoint, rigOffset, type CourtView, type P, type Pose } from './actionSprites';
import { PLAYER_CENTER_X, PLAYER_FEET_Y, PLAYER_PIXEL_SCALE } from './pixelPlayer';
import { chibiUpperHand, type CourtView as ChibiView } from './chibiSprite';
import { armSocket, fitArm } from './courtArms';

const clamp = (v:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const ease = (v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
/** One linear vertical scale preserves parabolic flight and a uniform drop
 * through the net. A rim is 34 height units above the floor in courtMotion. */
export const ballHeight = (z:number) => z * 1.65;
export const RIM_HEIGHT = ballHeight(34);
// The ring has a ten-unit radius. Grab the near lip instead of reaching
// through the center, leaving the shooter's face clear of the net.
export const RIM_GRIP = 8;
export const CHIBI_RATIO = PLAYER_PIXEL_SCALE * 1.38;
export const chibiView = (view: CourtView): ChibiView => {
  if (view === 'left' || view === 'right') return 'side';
  if (view.startsWith('back')) return 'back';
  return view === 'front' ? 'front' : 'angled';
};
const ATHLETE_SCALE = 41 / PLAYER_FEET_Y;

export function courtView(dx:number,dy:number):CourtView {
  if(Math.hypot(dx,dy)<4)return 'front';
  const directions:CourtView[]=['right','frontRight','front','frontLeft','left','backLeft','back','backRight'];
  return directions[(Math.round(Math.atan2(dy,dx)/(Math.PI/4))+8)%8];
}

/** Aim at the leather. The ball is about twelve native cells in radius.
 * Follow the upper half on a dribble, cradle the sides on a catch, and
 * extend underneath the ball on release. A bounce can leave the palm. */
export function reachBall(input:Pose,target:P,facing:number,twoHands=false,view?:CourtView):Pose {
  const p=facing<0?mirrorPose(input):{...input};
  if(p.lie)return input;
  const [ox,oy]=rigOffset(p);
  const x=target[0]-ox+PLAYER_CENTER_X, y=target[1]-oy+PLAYER_FEET_Y;
  const nearest = x < PLAYER_CENTER_X ? -1 : 1;
  const toRig = (point:P):P => {
    const [rx,ry] = unprojectRigPoint(point);
    return [Math.round(rx),Math.round(ry)];
  };
  for (const side of [-1,1] as const) {
    if (!twoHands && side!==nearest) continue;
    const shoulder=armSocket(side,view);
    if(Math.hypot(x-shoulder[0],y-shoulder[1])>43)continue;
    const gather = ease((shoulder[1]+4-y)/21);
    const arc = Math.PI*gather;
    const palm:P = twoHands ? [x+side*9,y+4]
      : [x+side*(5*gather-3-7*Math.sin(arc)),y-9*Math.cos(arc)];
    const hint:P = [shoulder[0]+side*(5+6*gather),shoulder[1]+10-16*gather];
    const arm=fitArm(side,shoulder,hint,palm);
    if(side<0){p.lE=toRig(arm.elbow);p.lH=toRig(arm.hand);}
    else{p.rE=toRig(arm.elbow);p.rH=toRig(arm.hand);}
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
  const running=moving&&!actor.anim&&actor.gait!=='slide'&&actor.gait!=='backpedal'&&actor.pose!=='guard';
  const dx=shooting?hoop.x-actor.x:running?actor.vx??actor.facing*30:carrier?actor.facing*30:ball.x-actor.x;
  const dy=shooting?hoop.y-actor.y:running?actor.vy??0:carrier?0:ball.y-actor.y;
  const facing=(Math.abs(dx)>4?Math.sign(dx):actor.facing<0?-1:1)*(f.flip?-1:1);
  const direction = courtView(dx,dy);
  // Ballhandlers and defenders open up their chest to the floor. Save the
  // full profile for a sprint, a strong turn, or a finish at the basket.
  const open = actor.anim?.kind==='dunk'||actor.anim?.kind==='alleyOop'
    || (actor.gait!=='sprint' && !shooting && (carrier || actor.pose==='guard' || running || actor.pose==='rebound'));
  const view=f.flip?'back':open&&direction==='right'?'frontRight':open&&direction==='left'?'frontLeft':direction;
  const style=hashPlayerId(actor.id)%3,key=likenessKey(actor.id);
  // Individual release forms, rather than changing the player's face or proportions.
  const kind = actor.anim?.kind;
  const slam = kind==='dunk'||kind==='alleyOop';
  const jumpShot=kind==='jumper'||kind==='stepback'||kind==='fadeaway'||kind==='ft';
  if(jumpShot){
    // The guide hand peels away at release. Keep the shooting wrist up
    // through the landing instead of holding both hands against the ears.
    const release=kind==='stepback'?.71:kind==='ft'?.25:kind==='fadeaway'?.54:.43;
    const rise=ease((t-release+.21)/.2);
    const hold=1-ease((t-Math.max(.69,release+.07))/.21);
    const extend=rise*hold;
    const high=key==='kevin durant'? -3:key==='stephen curry'?2:style-1;
    const guide=rise*(1-ease((t-release+.04)/.23));
    pose.lE=[9,Math.round(31-guide*4)];
    pose.lH=[Math.round(15+guide*4),Math.round(34-guide*10)];
    pose.rE=[Math.round(30+extend*4),Math.round(32-extend*10)];
    pose.rH=[Math.round(29+extend*(8+style)),Math.round(35-extend*(24-high))];
  }
  if(slam){
    const extension=ease((t-.12)/.3)*(1-ease((t-.76)/.19));
    pose.lE=[8,30];pose.lH=[Math.round(14-10*extension),Math.round(34-6*extension)];
    pose.rE=[Math.round(30+5*extension),Math.round(33-13*extension)];
    pose.rH=[Math.round(27+10*extension),Math.round(34-24*extension)];
    if(actor.jump>1){
      const kick=Math.sin(Math.PI*clamp((t-.12)/.75));
      pose.lK=[13,43];pose.lF=[Math.round(14-7*kick),Math.round(49-2*kick)];
      pose.rK=[Math.round(26+7*kick),Math.round(44-7*kick)];
      pose.rF=[Math.round(26+6*kick),Math.round(49-7*kick)];
    }
  }
  if(kind==='layup'||kind==='floater'){
    const step=Math.sin(Math.PI*clamp(t/.83));
    pose.rK=[Math.round(25+6*step),Math.round(44-6*step)];
    pose.rF=[Math.round(26+4*step),Math.round(49-6*step)];
    pose.lF=[Math.round(14-5*step),48];
  }
  if(carrier&&!actor.anim){
    // A low protective dribble, an upright rhythm, or a forward attacking stance.
    if(style===0)pose={...pose,body:[pose.body[0],pose.body[1]+1],lE:[7,30],lH:[3,31]};
    if(style===2)pose={...pose,lean:(pose.lean??0)+1,lE:[8,29],lH:[6,26]};
  }
  if(actor.pose==='guard'&&!actor.anim){
    // Hands in the two passing lanes. Raise only the lead arm on a closeout.
    const step=Math.round(Math.sin((actor.cycle??0)*Math.PI*2));
    pose.lE=[8,29]; pose.lH=[2,29+step];
    pose.rE=actor.onBall?[32,25]:[32,29];
    pose.rH=actor.onBall?[37,18+step]:[38,29-step];
  }
  if(!actor.anim&&moving){
    const drive=Math.round(clamp((actor.momentum??0)/100,-2,2));
    pose.lean=(pose.lean??0)+drive;
    // Knees absorb braking while at least one shoe stays on the floor.
    if(drive<0)pose.body=[pose.body[0],pose.body[1]+1];
  }
  if(running&&Math.abs(actor.vy??0)>Math.abs(actor.vx??0)*.6){
    // Foreshorten the stride, keeping the feet in separate lanes when
    // coming towards the camera. The airborne shoe lifts behind the knee.
    const depth=clamp((Math.abs(actor.vy??0)/speed-.5)*2);
    for(const point of ['lK','lF','rK','rF'] as const){
      const x=pose[point][0], y=pose[point][1], side=point[0]==='l'?-1:1;
      pose[point]=[Math.round(x+(20+side*5-x)*depth),y];
    }
    pose.lean=Math.round((pose.lean??0)*(1-depth));
  }
  if(actor.gait==='slide'&&!actor.anim){
    const lateral=Math.abs(actor.vx??0)>Math.abs(actor.vy??0)?actor.vx:actor.vy;
    if((lateral??0)*facing<0){
      const mirrored=mirrorPose(pose);
      pose={...pose,body:mirrored.body,lK:mirrored.lK,rK:mirrored.rK,lF:mirrored.lF,rF:mirrored.rF};
    }
  }
  if(moving&&!pose.air&&!actor.anim){
    const plant=49-Math.max(pose.lF[1],pose.rF[1]);
    pose.lF=[pose.lF[0],pose.lF[1]+plant];pose.rF=[pose.rF[0],pose.rF[1]+plant];
  }
  if(actor.anim?.kind==='celebrate'){
    if(style===1)pose={...pose,lE:[10,30],lH:[18,29]}; // fist to chest
    if(style===2)pose={...pose,rE:[33,20],rH:[37,8]}; // point to the crowd
  }
  const contact=slam?ease((t-.22)/.2)*(1-ease((t-.76)/.18)):0;
  // Contact correction only near the basket: never pull a player across the court.
  const reach=contact*(1-ease((Math.abs(hoop.x-actor.x)-45)/50));
  const hand=slam?upperHand(pose,facing,view):[0,0];
  // Carry the ball up above the rim, then hang from the rim itself once the
  // release is recorded. A shorter shooter rises a few pixels higher to meet
  // the same launch point. Neither adjustment touches the court coordinates.
  const soaring=carrier&&slam;
  const anchorX=soaring?ball.x-facing*5:hoop.x-facing*RIM_GRIP;
  const offsetX=clamp(anchorX-actor.x-hand[0]*scale,-35,35)*reach;
  const targetLift=actor.y-(soaring?ball.y-ballHeight(ball.z):hoop.y-RIM_HEIGHT)+hand[1]*scale;
  const jump=actor.jump+Math.max(0,(ATHLETE_SCALE-scale)*PLAYER_FEET_Y)*ease(actor.jump/12);
  const lift=jump+(clamp(targetLift,0,42)-jump)*reach;
  const target:P=[(ball.x-actor.x-offsetX)/scale,(ball.y-ballHeight(ball.z)-actor.y+lift)/scale];
  const airborneShot=(jumpShot&&kind!=='ft')||slam||kind==='layup'||kind==='floater';
  if(airborneShot&&lift<3&&t>.38){
    // Absorb the impact once. The follow-through outlasts the vertical jump.
    const landing=slam?.86:.6;
    pose={...pose,air:false,body:[pose.body[0],Math.round(1+2*(1-ease((t-landing)/.26)))],
      lK:[14,45],rK:[27,45],lF:[14,49],rF:[26,49]};
  }
  if(kind==='land'){
    pose={...pose,air:false,body:[0,1],lE:[8,30],lH:[8,34],rE:[31,30],rH:[34,33],
      lK:[14,44],rK:[26,44],lF:[14,49],rF:[26,49]};
  }
  const receiving=actor.anim?.kind==='catch'||actor.anim?.kind==='rebound';
  const passing=actor.anim&&['chestPass','bouncePass','overheadPass'].includes(actor.anim.kind);
  const touching=carrier||receiving||passing||actor.anim?.kind==='steal'||actor.anim?.kind==='block';
  const inReach=touching&&ball.z>5&&Math.abs(ball.y-actor.y)<22&&Math.abs(ball.x-actor.x-offsetX)<21;
  const twoHands=receiving||!!passing;
  if(inReach&&reach<.95){
    pose=reachBall(pose,target,facing,twoHands,view);
  }
  const poseKey=[pose.body,pose.lE,pose.lH,pose.rE,pose.rH,pose.lK,pose.lF,pose.rK,pose.rF].join(',');
  return {pose,view,facing,scale,lift,offsetX,contact:reach,frameId:`${f.id}:${pose.lean??0}:${poseKey}`,speed,
    target:inReach&&reach<.95 ? target : undefined, twoHands};
}

/** Match the palm positions on both grids during the rim hang. Keep the
 * contact shadow and sprite on the same adjusted horizontal axis. */
export function fitRimContact(v:ReturnType<typeof presentAthlete>, sprites:'native'|'v2') {
  if(sprites!=='v2'||!v.contact)return v;
  const [x,y]=upperHand(v.pose,v.facing,v.view);
  const [cx,cy]=chibiUpperHand(v.pose,chibiView(v.view),v.facing);
  const correction=v.scale*v.contact;
  return {...v,offsetX:v.offsetX+(x-cx*CHIBI_RATIO)*correction,
    lift:Math.max(0,v.lift+(cy*CHIBI_RATIO-y)*correction)};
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
