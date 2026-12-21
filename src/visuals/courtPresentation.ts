import type { CourtActor, CourtBall, CourtPoint, GuardRead } from '../simulation/courtMotion';
import { hashPlayerId } from './playerSprite';
import { likenessKey } from './likeness';
import { smoothFrame, mirrorPose, upperHand, unprojectRigPoint, rigOffset, type CourtView, type P, type Pose } from './actionSprites';
import { PLAYER_CENTER_X, PLAYER_FEET_Y } from './pixelPlayer';
import { chibiUpperHand, CHIBI_RATIO, type CourtView as ChibiView } from './chibiSprite';
import { armSocket, fitArm } from './courtArms';
import { stridePose } from './courtStride';
import { floorAction, finishPose } from './courtActions';

const clamp = (v:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const ease = (v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
const joint = (x:number,y:number):P => [Math.round(x),Math.round(y)];
const between = (a:P,b:P,u:number):P => joint(a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u);
/** One linear vertical scale preserves parabolic flight and a uniform drop
 * through the net. A rim is 34 height units above the floor in courtMotion. */
export const ballHeight = (z:number) => z * 1.65;
export const RIM_HEIGHT = ballHeight(34);
// The ring has a ten-unit radius. Grab the near lip instead of reaching
// through the center, leaving the shooter's face clear of the net.
export const RIM_GRIP = 8;
export { CHIBI_RATIO };
export const chibiView = (view: CourtView): ChibiView => {
  if (view === 'left' || view === 'right') return 'side';
  if (view.startsWith('back')) return 'back';
  return view === 'front' ? 'front' : 'angled';
};
const ATHLETE_SCALE = 41 / PLAYER_FEET_Y;

const directions:CourtView[]=['right','frontRight','front','frontLeft','left','backLeft','back','backRight'];
export function courtView(dx:number,dy:number):CourtView {
  if(Math.hypot(dx,dy)<4)return 'front';
  return directions[(Math.round(Math.atan2(dy,dx)/(Math.PI/4))+8)%8];
}

/** Aim at the leather. The ball is about twelve native cells in radius.
 * Follow the upper half on a dribble, cradle the sides on a catch, and
 * extend underneath the ball on release. A bounce can leave the palm. */
export function reachBall(input:Pose,target:P,facing:number,twoHands=false,view?:CourtView,held=false):Pose {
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
    const distance=Math.hypot(x-shoulder[0],y-shoulder[1]);
    if(distance>=43)continue;
    const gather = ease((shoulder[1]+4-y)/21);
    const arc = Math.PI*gather;
    const palm:P = twoHands ? [x+side*9,y+4]
      : [x+side*(5*gather-3-7*Math.sin(arc)),y-9*Math.cos(arc)];
    const hint:P = [shoulder[0]+side*(5+6*gather),shoulder[1]+10-16*gather];
    const arm=fitArm(side,shoulder,hint,palm);
    // The far hand lets the ball go first. Fade back to the follow-through
    // across the last cells of reach, so passing wrists don't snap back.
    const weight=held&&side===nearest?1:ease((43-distance)/8);
    const elbow=side<0?'lE':'rE', hand=side<0?'lH':'rH';
    p[elbow]=between(p[elbow],toRig(arm.elbow),weight);
    p[hand]=between(p[hand],toRig(arm.hand),weight);
  }
  return facing<0?mirrorPose(p):p;
}

/** The pass leaves at .018 of a .043 action, the catch arrives at .022
 * of a .039 action. Follow through past the pass, cushion into the catch. */
function passPose(pose:Pose, kind:string, t:number) {
  const bounce=kind==='bouncePass', overhead=kind==='overheadPass';
  const push=ease((t-.18)/.29)*(1-ease((t-.62)/.38));
  const turn=(overhead?ease((t-.32)/.24):ease((t-.03)/.39))*(1-ease((t-.56)/.44));
  const reachY=overhead?13:bounce?38:28;
  const rise=overhead?ease((t-.12)/.23)*(1-ease((t-.55)/.35)):0;
  pose.body=joint(1.5*turn,1+(bounce?2:1)*turn-3*rise);
  pose.lean=Math.round(2*turn-(overhead?2*(1-ease((t-.31)/.15)):0));
  pose.lH=between([17,32],[26,overhead?23:reachY+1],push);
  pose.rH=between([29,32],[39,reachY],push);
  pose.lE=between([10,32],[17,overhead?25:reachY+1],push);
  pose.rE=between([31,32],[34,overhead?21:reachY+1],push);
}

/** Load the legs before contact, reach with the lead hand, then absorb
 * the landing. The vertical motion comes from the same clock as the ball. */
function contestPose(pose:Pose, block:boolean, t:number, jump:number, pressure=.76) {
  const reach=ease((t-.1)/.33)*(1-ease((t-.56)/.34));
  const swipe=block?ease((t-.45)/.22)*(1-ease((t-.67)/.27)):0;
  const spring=ease(jump/(block?19:11));
  // A late hand trails the shooter. A tight defender gets both arms
  // vertical. Keep the swiping hand exclusive to a recorded block.
  const tight=block?1:ease((pressure-.25)/.75);
  const wall=block?0:ease((pressure-.78)/.22)*reach;
  // Carry the high hand from the last braking step into the contest.
  const ready=block?0:(1-reach)*(1-ease((t-.38)/.18))*(.4+.3*pressure);
  const bend=2+(1+tight)*Math.sin(t*Math.PI*3)*(1-spring)-3*spring;
  pose.body=joint((block?.5:1.5)*reach-wall,bend);
  pose.lean=Math.round((block?1:2)*reach-2*wall);
  pose.lH=joint(3+4*reach-3*wall,29+6*reach-25*wall);
  pose.lE=joint(8,29+reach-11*wall);
  pose.rE=joint(32+3*reach,28-(6+3*tight)*reach+4*swipe-7*ready);
  pose.rH=joint(38-2*reach+4*swipe,26-(block?19:9+8*tight)*reach+7*swipe-11*ready);
  pose.lF=joint(11+3*spring,49-3*spring);
  pose.rF=joint(29-3*spring,49-spring);
  pose.lK=joint(12+4*spring,44+bend*.5-spring);
  pose.rK=joint(28-spring,44+bend*.5-spring);
  pose.air=jump>0;
}

/** Work above the planted feet: the lead hand guards the dribble while
 * the other takes away a lane. The shooter can draw a higher hand by
 * picking the ball up, without making the defender jump on every fake. */
function guardPose(p:Pose, actor:CourtActor, {role,pressure}:GuardRead, ball:CourtBall, facing:number) {
  if(role==='recover'&&p.plant!==undefined)return; // keep pumping the arms on the recovery run
  const beat=Math.sin((actor.cycle??0)*Math.PI*2);
  const box=role==='boxout', close=role==='closeout', contain=role==='contain';
  const reach=clamp(pressure);
  if(p.plant===undefined) {
    // Keep the soles still when the player rocks his weight between feet.
    const width=box?11:contain||close?9:7;
    p.lF=[20-width,49]; p.rF=[20+width,49];
    p.lK=joint(21-width+beat,45+Number(box));
    p.rK=joint(19+width+beat,45+Number(box));
    p.body=joint(beat*.8,box?4:contain?3:2);
  }
  if(box) {
    p.lean=-2; p.lE=[7,28]; p.rE=[33,28];
    p.lH=joint(2,30+beat); p.rH=joint(38,30-beat);
  } else if(contain||close) {
    const pickup=ease((ball.z-8)/10);
    const high=close ? .46+.24*reach : reach*(.29+.46*pickup);
    p.lean=Math.round(1+reach);
    p.lE=[8,30]; p.lH=joint(2+high*4,29+high*5+beat);
    p.rE=joint(33,30-10*high);
    p.rH=joint(39-high*3,31-19*high-beat);
  } else {
    // A help defender opens out to see both threats. Signal the passing
    // lane with the arm nearest the ball, keep the other hand on the cut.
    const lead=clamp((ball.x-actor.x)*facing/55,-1,1);
    const up=role==='help'?8:role==='recover'?3:5;
    const spread=role==='help'?18:role==='recover'?13:16;
    p.lE=joint(8,30+2*lead); p.rE=joint(32,30-2*lead);
    p.lH=joint(20-spread,31+beat+lead*up);
    p.rH=joint(20+spread,31-beat-lead*up);
  }
}

/** Flash a target outside the jersey on the approach. Leave the hands
 * free to cushion the incoming ball as soon as the catch starts. */
function receiverPose(p:Pose, speed:number) {
  const high=ease((speed-24)/78);
  p.lE=[10,32]; p.lH=joint(17-5*high,29+high*6);
  p.rE=joint(33,30-6*high); p.rH=joint(37,25-10*high);
  if(p.plant===undefined) {
    p.lF=[13,49];p.rF=[27,49];p.lK=[14,45];p.rK=[27,45];
    p.body=[1,2];
  }
}

/** A render pose has no effect on saved games, stats or simulation RNG. */
export function presentAthlete(actor:CourtActor,ball:CourtBall,hoop:CourtPoint,carrier:boolean,height=79,weight?:number){
  const scale=ATHLETE_SCALE*clamp(height/79,.91,1.09),speed=Math.hypot(actor.vx??0,actor.vy??0);
  // Grade build independently of height. A naturally tall player does
  // not get the extra width twice. Old logs keep the original proportions.
  const stock=weight && Number.isFinite(weight)?clamp((weight-215-4*(height-79))/55,-1,1):0;
  const scaleX=scale*(1+.02*Math.round(3*stock));
  const moving=speed>14||actor.stride!==0;
  const f=smoothFrame({pose:actor.pose,anim:actor.anim,cycle:actor.cycle,carrier,moving,ballZ:ball.z,gait:actor.gait,onBall:actor.onBall});
  let pose:Pose={...f.pose};
  const t=actor.anim?.t??0,kind=actor.anim?.kind;
  const passing=kind==='chestPass'||kind==='bouncePass'||kind==='overheadPass'||kind==='pass';
  const contesting=kind==='contest'||kind==='block';
  const slam=kind==='dunk'||kind==='alleyOop';
  const jumpShot=kind==='jumper'||kind==='stepback'||kind==='fadeaway'||kind==='ft';
  const runner=kind==='layup'||kind==='floater';
  const shooting=jumpShot||runner||slam;
  // The dribble crosses the body without turning the head. Players tracking
  // a loose ball turn with it, while shooters keep their eyes on the rim.
  const running=moving&&!actor.anim&&actor.gait!=='slide'&&actor.gait!=='backpedal'&&actor.pose!=='guard';
  // Keep the passer's shoulders committed to the receiver and avoid a
  // midair 180° turn when the shot crosses the defender on a closeout.
  const committed=carrier||passing||kind==='catch'||contesting;
  let dx=shooting?hoop.x-actor.x:running?actor.vx??actor.facing*30:committed?actor.facing*30:ball.x-actor.x;
  let dy=shooting?hoop.y-actor.y:running?actor.vy??0:committed?0:ball.y-actor.y;
  // Sprint to recover, then square up to the assigned player. A block
  // keeps its recorded contact direction through the ball's deflection.
  const read=!carrier&&(kind==='contest'||(!kind&&actor.gait!=='sprint')) ? actor.guard : undefined;
  const targetReady=actor.showTarget&&!carrier&&!kind&&actor.pose!=='screen';
  if(actor.passAim && (passing||kind==='catch')){
    dx=actor.passAim.dx; dy=actor.passAim.dy;
  } else if(actor.reverseFinish && runner){
    dx=actor.facing*40; dy=hoop.y-actor.y;
  } else if(actor.pose==='screen'){
    dx=actor.facing*24; dy=25;
  } else if(actor.postUp!==undefined && !kind){
    // Seal with the back toward the rim, open the hips around the
    // planted foot and look over the high shoulder to finish the turn.
    const angle=Math.PI*(1-ease((actor.postUp-.57)/.43));
    dx=Math.sign(hoop.x-actor.x)*Math.cos(angle)*30;
    dy=Math.sin(angle)*30;
  } else if(read){
    dx=read.dx;dy=read.dy;
  } else if((targetReady||actor.rolling&&!carrier&&!kind)&&actor.gait!=='sprint'){
    dx=ball.x-actor.x;dy=ball.y-actor.y;
  } else if(carrier&&!kind&&moving){
    // Keep the body open on a retreat dribble, but let the hips turn on
    // a baseline burst rather than running sideways the entire length.
    dx=actor.facing*(24+Math.abs(actor.vx??0)*.45);
    dy=(actor.vy??0)*.75;
  }
  if(kind==='spin'){
    // Choose eight real drawings in sequence. A mirrored spin circles
    // through the same views in reverse, ending on the original shoulder.
    const angle=Math.PI*(.25-2*t);
    dx=actor.facing*30*Math.cos(angle);
    dy=30*Math.sin(angle);
  }
  const facing=Math.abs(dx)>4?Math.sign(dx):actor.facing<0?-1:1;
  const direction = courtView(dx,dy);
  // Ballhandlers and defenders open up their chest to the floor. Save the
  // full profile for a sprint, a strong turn, or a finish at the basket.
  const open = slam||passing||kind==='catch'||contesting||!!read||targetReady
    || (actor.gait!=='sprint' && !shooting && (carrier || actor.pose==='guard' || running || actor.pose==='rebound'));
  const view:CourtView=kind==='spin'?direction:open&&direction==='right'?'frontRight':open&&direction==='left'?'frontLeft':direction;
  const style=hashPlayerId(actor.id)%3;
  const release=kind==='stepback'?.71:kind==='ft'?.25:kind==='fadeaway'||kind==='floater'?.54:.43;
  if(jumpShot){
    // The guide hand peels away as the wrist rolls forward. The shot
    // follows through past touchdown, even on a late step-back release.
    const rise=ease((t-release+.22)/.22), after=clamp((t-release)/(1-release));
    const extend=rise*(1-ease((after-.51)/.45));
    const snap=ease(after/.15)*extend;
    const key=likenessKey(actor.id);
    const high=key==='kevin durant'? -3:key==='stephen curry'?2:style-1;
    const guide=rise*(1-ease(after/.31));
    pose.lE=joint(9,31-guide*5);
    pose.lH=joint(13+guide*6,34-guide*10);
    pose.rE=joint(30+extend*3,32-extend*13);
    pose.rH=joint(29+extend*(5+style)+4*snap,35-extend*(27-high)+4*snap);
    if(kind==='ft'){
      pose.lF=[14,49];pose.rF=[26,49];pose.air=false;
      pose.body=joint(0,2*(1-rise)+ease((after-.51)/.45));
    }
  }
  if(passing)passPose(pose,kind,t);
  if(kind==='catch'){
    const receive=ease((t-.04)/.43)*(1-ease((t-.56)/.29));
    const cushion=ease((t-.46)/.25)*(1-ease((t-.76)/.24));
    pose.lean=Math.round(2*receive-cushion);
    pose.body=joint(receive,1+2*cushion);
    pose.lH=joint(16+10*receive,33-4*receive);
    pose.rH=joint(29+10*receive,34-4*receive);
  }
  if(contesting)contestPose(pose,kind==='block',t,actor.jump,actor.guard?.pressure);
  if(kind==='rebound'){
    const load=ease(t/.1)*(1-ease((t-.1)/.16));
    const spring=ease(actor.jump/15);
    const pull=ease((t-.4)/.28), land=ease((t-.5)/.17)*(1-ease((t-.72)/.28));
    pose.body=joint(0,2+2*load-4*spring+2*land);
    pose.lF=joint(11+4*spring,49-2*spring);
    pose.rF=joint(29-3*spring,49-3*spring);
    pose.lK=joint(12+3*spring,45-3*spring+land);
    pose.rK=joint(28-spring,45-4*spring+land);
    pose.air=actor.jump>0;
    // Protect the rebound with the free elbow as it comes down.
    pose.lH=between(pose.lH,[18,30],pull);
    pose.lE=between(pose.lE,[6,32],pull);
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
  if(runner){
    // A scooping layup leads with the knee. A floater stays more
    // upright and sends the hand higher before the fingers roll over.
    const height=clamp(actor.jump/13), layup=kind==='layup';
    const reach=ease((t-release+.26)/.26)*(1-ease((t-release-.04)/.25));
    const roll=reach*ease((t-release)/.09);
    pose.rE=joint(32+reach,32-13*reach);
    pose.rH=joint(29+(layup?10:6)*reach+2*roll,33-(layup?19:25)*reach+3*roll);
    pose.lH=joint(15-11*height,32-5*height);
    pose.lE=joint(8,31-3*height);
    pose.rK=joint(25+(layup?7:4)*height,44-(layup?6:4)*height);
    pose.rF=joint(26+4*height,49-6*height);
    pose.lF=joint(14-5*height,49-2*height);
    pose.air=actor.jump>0;
  }
  if(kind==='crossover'||kind==='behindBack'){
    // Both moves return to the dominant hand. Mirror the reach during
    // the second bounce, keeping the off hand clear of the ball.
    const cross=1-Math.abs(2*t-1);
    const dip=Math.sin(Math.PI*cross);
    pose.body=joint(-2*cross,2+2*dip);
    pose.lean=Math.round(2-4*cross);
    pose.lH=joint(5+6*dip,30+6*cross+7*dip);
    pose.rH=joint(35-6*dip,36-6*cross+7*dip);
    if(kind==='behindBack'){
      pose.lean=Math.round(1+3*dip);
      pose.lE=joint(8,30+4*dip); pose.rE=joint(32,30+4*dip);
      pose.lH=joint(6+10*dip,31+5*cross+3*dip);
      pose.rH=joint(34-10*dip,36-5*cross+3*dip);
    }
    if((actor.dribbleSide===-1 && cross<.5) || (actor.dribbleSide===1 && cross>.5))pose=mirrorPose(pose);
  }
  if(carrier&&!actor.anim){
    // A low protective dribble, an upright rhythm, or a forward attacking stance.
    if(style===0)pose={...pose,body:[pose.body[0],pose.body[1]+1],lE:[7,30],lH:[3,31]};
    if(style===2)pose={...pose,lean:(pose.lean??0)+1,lE:[8,29],lH:[6,26]};
  }
  if(actor.pose==='guard'&&!actor.anim&&!carrier&&!actor.guard){
    // Hands in the two passing lanes. Raise only the lead arm on a closeout.
    const step=Math.round(Math.sin((actor.cycle??0)*Math.PI*2));
    pose.lE=[8,29]; pose.lH=[2,29+step];
    const close=actor.onBall?ease((72-Math.hypot(actor.x-ball.x,actor.y-ball.y))/34):0;
    pose.rE=joint(32,29-4*close);
    pose.rH=joint(38-close,29-step+close*(2*step-11));
  }
  if(shooting)finishPose(pose,actor,release);
  pose=stridePose(pose,actor,facing,scale,carrier,scaleX);
  floorAction(pose,actor,ball,speed,carrier);
  if(read&&!kind)guardPose(pose,actor,read,ball,facing);
  else if(targetReady)receiverPose(pose,speed);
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
  const grip=soaring?5+(RIM_GRIP-5)*ease((t-.62)/.14):RIM_GRIP;
  const anchorX=(soaring?ball.x:hoop.x)-facing*grip;
  const offsetX=clamp(anchorX-actor.x-hand[0]*scaleX,-35,35)*reach;
  const targetLift=actor.y-(soaring?ball.y-ballHeight(ball.z):hoop.y-RIM_HEIGHT)+hand[1]*scale;
  // The blocker needs to meet the underside of a deflection at z=36.
  // Lift the whole player through the jump, never stretch the forearm.
  const blockRise=kind==='block' ? actor.jump/19*clamp(6+(ATHLETE_SCALE-scale)*70,0,6) : 0;
  const jump=actor.jump+blockRise+Math.max(0,(ATHLETE_SCALE-scale)*PLAYER_FEET_Y)*ease(actor.jump/12);
  const lift=jump+(clamp(targetLift,0,42)-jump)*reach;
  const target:P=[(ball.x-actor.x-offsetX)/scaleX,(ball.y-ballHeight(ball.z)-actor.y+lift)/scale];
  if(shooting&&kind!=='ft'&&lift<3&&t>release){
    // Flight ends a quarter of the way through the follow-through. A
    // step-back lands later in its pose sheet than a standard jumper.
    const landing=slam?.95:release+(1-release)*.25;
    const recovery=clamp((t-landing)/(1-landing));
    const bend=ease((3-lift)/3)*(1-ease(recovery/.63));
    pose={...pose,air:lift>0,plant:undefined,body:joint(pose.body[0]*(1-recovery),1+2*bend),
      lean:Math.round((pose.lean??0)*(1-recovery)),
      lK:joint(14,44+bend),rK:joint(26+bend,44+bend),lF:[14,49],rF:[26,49]};
  }
  if(kind==='land'){
    const recover=ease(t/.67);
    pose={...pose,air:false,body:joint(0,1-recover),lE:[8,31],lH:joint(13-4*recover,34+2*recover),
      rE:[31,31],rH:joint(29+3*recover,35),
      lK:[14,44],rK:[26,44],lF:[14,49],rF:[26,49]};
  }
  const receiving=kind==='catch'||kind==='rebound';
  const touching=carrier||receiving||passing||kind==='steal'||kind==='block';
  const inReach=touching&&ball.z>5&&Math.abs(ball.y-actor.y)<22&&Math.abs(ball.x-actor.x-offsetX)<21;
  const twoHands=receiving||passing||kind==='pumpFake';
  // Shorter players straighten the knees to reach a high set point on
  // the stripe or a fake. Both ankles stay on the floor.
  if(carrier && (kind==='pumpFake' || kind==='ft')) {
    const stretch=clamp((-target[1]-75)/4,0,3);
    pose.body=joint(pose.body[0],pose.body[1]-stretch);
  }
  if(inReach&&reach<.95){
    pose=reachBall(pose,target,facing,twoHands,view,carrier);
  }
  return {pose,view,facing,scale,scaleX,lift,offsetX,contact:reach,frameId:poseKey(pose),speed,
    target:inReach&&reach<.95 ? target : undefined, twoHands};
}

// Cache the drawn joints, not the keyframe they came from. Quantized
// neighbours that yield the same picture reuse one set of SVG paths.
function poseKey(p:Pose) {
  const {body,lE,lH,rE,rH,lK,lF,rK,rF}=p;
  return String.fromCharCode(
    body[0]+65,body[1]+65,lE[0]+65,lE[1]+65,lH[0]+65,lH[1]+65,
    rE[0]+65,rE[1]+65,rH[0]+65,rH[1]+65,lK[0]+65,lK[1]+65,
    lF[0]+65,lF[1]+65,rK[0]+65,rK[1]+65,rF[0]+65,rF[1]+65,
    (p.lean??0)+65,(p.plant??2)+65,(p.lie??0)+65,p.air?66:65);
}

/** Match the palm positions on both grids during the rim hang. Keep the
 * contact shadow and sprite on the same adjusted horizontal axis. */
export function fitRimContact(v:ReturnType<typeof presentAthlete>, sprites:'native'|'v2') {
  if(sprites!=='v2'||!v.contact)return v;
  const [x,y]=upperHand(v.pose,v.facing,v.view);
  const [cx,cy]=chibiUpperHand(v.pose,chibiView(v.view),v.facing);
  const correction=v.scale*v.contact;
  return {...v,offsetX:v.offsetX+(x-cx*CHIBI_RATIO)*v.scaleX*v.contact,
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
