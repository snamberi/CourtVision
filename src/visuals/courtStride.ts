import type { CourtActor } from '../simulation/courtMotion';
import { clamp, ease, FLOOR_DEPTH } from '../simulation/courtTracks';
import { RIG_X_SCALE, RIG_Y_SCALE } from './pixelPlayer';
import type { P, Pose } from './actionSprites';

const pair = (x:number, y:number):P => [Math.round(x), Math.round(y)];
const tau = Math.PI*2;

/** Keep the stance ankle over its mark. After toe-off the trailing heel
 * folds up, passes the hip and reaches forward for the next landing.
 * Convert floor distances to whole joints before drawing either kit. */
export function stridePose(pose:Pose, actor:CourtActor, facing:number, scale:number, carrier:boolean,scaleX=scale):Pose {
  const {gait,cycle=0,footfall,vx=0,vy=0,momentum=0,anim}=actor;
  const speed=Math.hypot(vx,vy);
  if (!gait || speed<6 || actor.jump>0 || pose.air || pose.lie || actor.pose==='screen') return pose;
  if (anim && ['dive','fall','charge','ft','land','nightNight','jab','pumpFake'].includes(anim.kind)) return pose;
  // Run through the recovery, then brake into a wide split step before
  // challenging the shot. Keep each foot on its side of the hips.
  const guard=!carrier&&gait!=='sprint'&&(!anim||anim.kind==='contest') ? actor.guard : undefined;
  const square=guard&&guard.role!=='recover';
  const shuffle=square||gait==='slide'||actor.pose==='guard'||actor.pose==='boxout';
  const reverse=gait==='backpedal';
  // Relax the elbows and lower the heel through the jogging band.
  // Use continuous speeds so the arm swing doesn't pop on a gait change.
  const jog=ease((speed-24)/44);
  const run=ease((speed-61)/70);
  const drive=shuffle?.1:reverse?.32:.34*jog+.66*run;
  const length=footfall?.length??(26+16*ease((speed-20)/60)+23*ease((speed-80)/105));
  const xDir=vx/speed*facing, yDir=vy/speed*FLOOR_DEPTH;
  const lateral=Math.abs(xDir), depth=Math.abs(vy)/speed;
  // The depth axis is foreshortened. Use a briefer stance when running
  // towards the lens so a lead foot never stretches the shin.
  const reach=(shuffle?4.25:6.4+.65*drive)*(1-.47*depth*depth);
  const stance=Math.min(.25,reach/length);
  const halfStep=Math.round(cycle*2);
  const phase=cycle-halfStep*.5;
  const plant=Math.abs(phase)<=stance ? (halfStep%2===0?1:-1) : 0;
  const xCell=scaleX*RIG_X_SCALE, yCell=scale*RIG_Y_SCALE;
  const hipWidth=shuffle?7:2+4*depth;
  const lane=shuffle ? (guard?.role==='boxout'?11:9) : 1+5*depth;
  const compression=Math.cos(phase*2*tau);
  const stanceDepth=guard?.role==='boxout'?3.5:guard?.role==='contain'?2.8:2;
  const dip=shuffle ? stanceDepth+compression*.7 : 1+compression*(.65+drive*1.05);
  const brake=clamp(-momentum/150);
  const lean=Math.round((reverse?2:shuffle?0:1+drive*3)*xDir+clamp(momentum/95,-2,2)*xDir);
  const result:Pose={...pose,plant};
  if(!anim){
    result.body=pair(-brake*xDir,dip+brake*1.5);
    result.lean=lean;
  }

  for(const side of [-1,1] as const) {
    // Cycle zero is mid-stance on the right shoe, .5 on the left shoe.
    const c=cycle+(side===1?0:.5);
    const u=c-Math.round(c);
    let x:number, y:number, kneeDrive=0;
    if (plant===side) {
      x=footfall?footfall.dx*facing:-u*length*xDir;
      y=footfall?footfall.dy*FLOOR_DEPTH:-u*length*yDir;
    } else {
      const swing=clamp(((u<0?u+1:u)-stance)/(1-2*stance));
      const rise=Math.sin(Math.PI*swing);
      const forward=2*ease((swing-(shuffle?.06:.21))/(shuffle?.85:.69))-1;
      const travel=forward*(stance*length+rise*(shuffle?.1:1+drive*2.4));
      // The knee comes through first. The shoe stays back until the shin
      // unfolds, keeping the legs distinct when running upcourt.
      kneeDrive=rise*ease(swing/.52);
      x=travel*xDir;
      y=travel*yDir*(1-.38*depth)-rise*(shuffle?2.8:reverse?3.4:2.6+1.6*jog+4.7*run)*(1.11-.36*swing);
    }
    const lateralStep=shuffle ? side*clamp(lane+side*x/xCell,3,17)
      : side*lane+clamp(x/xCell,-15,15);
    const foot=pair(20+lateralStep,49+clamp(y/yCell,-13,7));
    const hip=20+side*hipWidth;
    const knee=pair(
      hip+(foot[0]-hip)*.48+(shuffle?side:2.2)+kneeDrive*(2+drive*6)*lateral+lean*.5,
      43.5+(foot[1]-49)*.45+result.body[1]*.45-kneeDrive*(1+drive*3.4),
    );
    if(side===-1){result.lK=knee; result.lF=foot;}
    else{result.rK=knee; result.rF=foot;}
    if(anim||shuffle||carrier&&side===(actor.dribbleSide??1))continue;
    // Opposite arm and knee lead. A ballhandler keeps the free forearm
    // between the defender and the dribble.
    const swing=Math.sin(u*tau+.16)*(reverse?-1:1);
    const pump=swing*(carrier?.42:1)*(.62+.38*jog);
    const elbow=pair(20+side*(10+depth*2)+lateral*pump*(3+4*drive),32-2*drive-2*Math.abs(pump));
    // Keep a sliver of the far fist beyond the jersey. On the forward
    // swing the near fist comes level with the chest, clear of the chin.
    const hx=20+side*(10-depth*(1+4*pump))+lateral*(pump*(5+5*drive)+drive*3);
    const hand=pair(side===1?Math.max(29,hx):Math.min(19,hx),Math.max(26,36-3*jog-3*run-pump*(3+4*drive)));
    if(side===-1){result.lE=elbow;result.lH=hand;}
    else{result.rE=elbow;result.rH=hand;}
  }
  return result;
}
