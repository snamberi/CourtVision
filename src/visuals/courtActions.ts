import type { CourtActor, CourtBall } from '../simulation/courtMotion';
import { clamp, ease } from '../simulation/courtTracks';
import type { P, Pose } from './actionSprites';

// The pose passed to these helpers is the per-frame copy of the key drawing.
// Keep balance, shoulder rotation and knee drive in the same rig for both grids.
const cell = (x:number,y:number):P => [Math.round(x),Math.round(y)];
const move = (p:P,x:number,y:number,t:number) => cell(p[0]+(x-p[0])*t,p[1]+(y-p[1])*t);
const pulse = (t:number,start:number,peak:number,end:number) => ease((t-start)/(peak-start))*(1-ease((t-peak)/(end-peak)));

function stance(p:Pose, actor:CourtActor, speed:number) {
  const {cycle=0, pivot=0}=actor;
  const shift=Math.sin(cycle*Math.PI*2);
  // At walking speed the recovery foot settles back beside the support
  // shoe. Never move the pinned foot in a loaded turn.
  const stop=1-ease((speed-6)/22);
  const plant=p.plant;
  if(stop>0 && !actor.guard) {
    if(plant!==-1) {
      p.lF=move(p.lF,13,49,stop); p.lK=move(p.lK,14,44,stop);
    }
    if(plant!==1) {
      p.rF=move(p.rF,27,49,stop); p.rK=move(p.rK,26,44,stop);
    }
    p.body=move(p.body,shift*.6,1+.65*shift,stop);
    p.lH=move(p.lH,10,34+1.4*shift,stop);
    p.rH=move(p.rH,31,34-1.4*shift,stop);
  }
  const load=clamp(Math.abs(pivot))*(1-ease((speed-45)/50));
  if(load<.05)return;
  const inside=plant || (pivot>0?1:-1);
  p.body=move(p.body,inside*2,4,load);
  p.lean=Math.round((p.lean??0)*(1-load)+inside*2*load);
  if(inside===1) {
    p.lK=move(p.lK,12,44,load); p.lF=move(p.lF,9,46,load);
    p.rK=move(p.rK,p.rF[0]-1,46,load);
  } else {
    p.rK=move(p.rK,28,44,load); p.rF=move(p.rF,31,46,load);
    p.lK=move(p.lK,p.lF[0]+1,46,load);
  }
  if(!plant && speed<6)p.plant=inside;
}

/** Draw the non-shooting states after stride selection, before fitting
 * palms to the ball. A catch or contact interrupts a roll immediately. */
export function floorAction(p:Pose,a:CourtActor,b:CourtBall,speed:number,carrier:boolean) {
  if(a.anim || a.jump>0 || p.lie)return;
  if(a.pose==='screen') {
    const t=a.screenProgress??.5;
    const brace=ease(t/.18)*(1-ease((t-.8)/.2));
    p.lF=[10,49]; p.rF=[30,49];
    p.lK=cell(10,44+2*brace); p.rK=cell(30,44+2*brace);
    p.body=cell(0,1+3*brace); p.lean=0;
    p.lE=[10,32]; p.rE=[30,32];
    p.lH=cell(13+10*brace,34-2*brace); p.rH=cell(27-10*brace,36-brace);
    return;
  }
  stance(p,a,speed);
  // Sink the hips and pin the defender with the near forearm, then
  // open the shoulder ready for a drop step or a turn over the block.
  if(a.postUp!==undefined) {
    const seal=ease(a.postUp/.22)*(1-ease((a.postUp-.78)/.22));
    p.body=move(p.body,-2,4,seal);
    p.lean=Math.round(-3*seal);
    p.lE=move(p.lE,7,29,seal); p.lH=move(p.lH,4,24,seal);
    p.rE=move(p.rE,31,31,seal); p.rH=move(p.rH,35,carrier?31:18,seal);
    if(p.plant===undefined) {
      p.lF=move(p.lF,9,49,seal);p.rF=move(p.rF,29,49,seal);
      p.lK=move(p.lK,10,46,seal);p.rK=move(p.rK,29,46,seal);
    }
    return;
  }
  if(a.rolling && !carrier) {
    p.lH=[5,29]; p.lE=[9,31];
    p.rH=[36,19]; p.rE=[32,27];
    p.lean=Math.round(1+2*ease(speed/110));
    return;
  }
  if(!carrier || !a.dribbleSide)return;
  // An extended speed dribble is pushed out in front. On the way up
  // the hand stays high until the ball returns to the palm.
  const drive=ease((speed-43)/86);
  const push=ease((10-b.z)/7)*(b.vz===undefined || b.vz<0?1:.4);
  const elbow=cell(31+drive,30+push*3);
  const hand=cell(34+3*drive,30+push*8);
  const protect=cell(6-2*drive,30-3*drive);
  if(a.dribbleSide===1) {
    p.rE=elbow; p.rH=hand; p.lH=protect; p.lE=[8,31];
  } else {
    p.lE=[40-elbow[0],elbow[1]]; p.lH=[40-hand[0],hand[1]];
    p.rH=[40-protect[0],protect[1]]; p.rE=[32,31];
  }
}

/** All preparatory and follow-through motions are relative to the true
 * release, with contact correction left to the final stage of the rig. */
export function finishPose(p:Pose,a:CourtActor,release:number) {
  const {anim,shotType}=a;
  if(!anim || anim.kind==='ft')return;
  const t=anim.t;
  const air=ease(a.jump/13);
  const load=1-ease(t/release);
  const extend=pulse(t,0,release,.9);
  if(a.putback) {
    // Collect high and spring off two feet without dipping the ball to
    // the waist. A dunk's rim grip still owns the final wrist position.
    p.lH=move(p.lH,8,16,load); p.rH=move(p.rH,32,16,load);
    p.lE=move(p.lE,9,23,load); p.rE=move(p.rE,31,23,load);
    p.body=move(p.body,0,3,load);
    p.lK=cell(12+air,45-3*air); p.rK=cell(28-air,45-3*air);
    p.lF=cell(12+air,49-4*air); p.rF=cell(28-air,49-4*air);
  } else if(a.reverseFinish) {
    // Carry momentum past the near side and lean away from the basket
    // while bringing the inside knee and ball back up under the rim.
    p.lean=Math.round(-4*extend);
    p.lH=cell(12-10*extend,32-7*extend);
    p.lE=[8,30]; p.rH=cell(33+6*extend,34-22*extend);
    p.rE=cell(32+3*extend,33-11*extend);
    p.lK=cell(14-3*air,44-6*air); p.lF=cell(13-6*air,49-7*air);
    p.rK=cell(26+air,44-air); p.rF=cell(26+5*air,49-2*air);
  } else if(shotType==='hook' || shotType==='postShot' && anim.kind==='floater') {
    const sweep=ease((t-.08)/(release-.08));
    const flick=ease((t-release)/.17);
    const turn=1-ease((t-release-.08)/.26);
    p.lean=Math.round(2*load-2*extend);
    p.rH=move(p.rH,39-5*sweep+4*flick,32-26*sweep+4*flick,turn);
    p.rE=move(p.rE,33,34-17*sweep,turn);
    p.lH=cell(6,31-8*extend); p.lE=cell(10,32-4*extend);
    p.rK=cell(26+4*air,44-7*air); p.rF=cell(26-air,49-6*air);
    p.lF=cell(14+2*air,49-air);
  } else if(anim.kind==='jumper') {
    const catchShot=a.catchShoot || shotType==='catchAndShoot3' || shotType==='corner3';
    if(catchShot) {
      // Hop into a square, narrow base as the pass arrives.
      p.body=move(p.body,0,2,load); p.lH=move(p.lH,18,28,load);
      p.rH=move(p.rH,27,28,load);
      p.lF=cell(14+air,49-air); p.rF=cell(26-air,49-air);
    } else if(shotType==='pullUp3' || shotType==='midrange' || shotType==='longMidrange') {
      // Stagger both shoes when gathering off the dribble. The front
      // toe comes through as the shoulders straighten on the release.
      p.lean=Math.round(3*load-extend);
      p.body=move(p.body,1,4,load);
      p.lF=cell(10+5*air,49-3*air); p.rF=cell(28+3*air,49-air);
      p.lK=cell(13+3*air,45-2*air); p.rK=cell(29+air,46-4*air);
    }
  }
}
