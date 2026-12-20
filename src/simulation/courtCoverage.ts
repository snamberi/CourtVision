import type { CourtPoint } from './courtMotion';
import type { Pass } from './courtPlaybook';
import { clamp, distance, ease, follow, fraction, mix, type Route } from './courtTracks';

/** Slot indices survive trades, substitutions, and players with spaces in
 * their names. Never assign the same defender twice on a short lineup. */
export function assignGuards(offense:string[], defense:string[], saved?:number[]) {
  const byPlayer=new Map<string,string>(), byDefender=new Map<string,string>();
  const assign=(id:string,slot:number)=>{
    const defender=defense[slot];
    if(!defender||byDefender.has(defender)||byPlayer.has(id))return;
    byDefender.set(defender,id);
    byPlayer.set(id,defender);
  };
  if(saved)offense.forEach((id,i)=>assign(id,saved[i]));
  // Legacy logs carry only lineup order. Keep that pairing where possible.
  offense.forEach((id,i)=>assign(id,i));
  for(const id of offense)if(!byPlayer.has(id))assign(id,defense.findIndex(d=>!byDefender.has(d)));
  return {byPlayer,byDefender};
}

export function shotPressure(contest:unknown,block:boolean) {
  if(block||contest==='heavy')return 1;
  if(contest==='open')return 0;
  return contest==='light'?.37:.76;
}

interface Coverage {
  offense:Route[];
  passes:Pass[];
  first:string;
  shooter:string;
  creator:string;
  handler:string;
  screen:CourtPoint;
  screener?:string;
  screenEnd:number;
  pindown:boolean;
  contest?:string;
  helper?:string;
  double?:string;
  drive:boolean;
  blocker?:string;
  stealer?:string;
  turnover:boolean;
  shot:CourtPoint;
  pressure:number;
  sign:number;
  seconds:number;
}

const rim={x:900,y:310};
const offset=(p:CourtPoint,x:number,y:number)=>({x:p.x+x,y:p.y+y});
const floor=(p:CourtPoint)=>({x:clamp(p.x,85,915),y:clamp(p.y,105,515)});
const towards=(p:CourtPoint,target:CourtPoint,gap:number)=>{
  const r=gap/Math.max(1,distance(p,target));
  return offset(p,(target.x-p.x)*r,(target.y-p.y)*r);
};

/** Build both sides of the screen from the actual pass schedule. Only the
 * ball-side defender presses up. The next defender shows help, then recovers
 * when his own man cuts or receives. The route solver handles contact. */
export function coveragePlanner(c:Coverage) {
  const routes=new Map(c.offense.map(r=>[r.id,r.keys]));
  const at=(id:string,t:number)=>{const keys=routes.get(id);return keys?follow(keys,t):rim;};
  const ballAt=(t:number)=>{
    let owner=c.first;
    for(const pass of c.passes){
      if(t<pass.start)break;
      if(t<pass.end)return {owner:pass.to,p:mix(at(pass.from,pass.start),at(pass.to,pass.end),fraction(t,pass.start,pass.end))};
      owner=pass.to;
    }
    return {owner,p:at(owner,t)};
  };
  const delay=.112/c.seconds;
  const {sign,pressure,shot}=c;
  const shotGap=pressure===0?93:pressure<.5?56:pressure<1?40:32;
  const close=()=>{
    // Contest a drive from the side of the restricted area. On a jumper
    // step into the shooting lane, leaving an open look visibly unguarded.
    if(c.drive||distance(shot,rim)<50){
      if(!pressure)return offset(shot,-67,-sign*62);
      return offset(shot,Math.min(915-shot.x,shotGap*.7),-sign*shotGap*.81);
    }
    return towards(shot,rim,shotGap);
  };
  const stop=floor(close());
  return (id:string,mark:string|undefined,t:number):CourtPoint=>{
    const guard=mark??c.handler;
    const ball=ballAt(t), man=at(guard,t-delay);
    const holding=ball.owner===guard;
    const strong=(ball.p.y-310)*(man.y-310)>0;
    const gap=holding?37:strong?42:51;
    let p=towards(man,rim,Math.min(gap,Math.max(15,distance(man,rim)*.68)));
    // A retreating guard protects the middle first. Once the ball crosses
    // half court, weak-side help slides toward the nail on penetration.
    if(t<.25){
      const back=clamp((540-man.x)/240)*(holding?.22:.37);
      p=mix(p,{x:Math.max(576,p.x),y:310},back);
    }
    if(!holding){
      const help=clamp((ball.p.x-568)/202)*(strong?.09:.23);
      p=mix(p,{x:784,y:310+(ball.p.y-310)*.18},help);
      const deny=towards(man,ball.p,34);
      p=mix(p,deny,strong?.27:.12);
    }
    // The big drops into the driving lane, the guard goes around the
    // shoulder of the pick. Both keep their own assignment on recovery.
    if(c.screener){
      const meet=ease(fraction(t,.306,.36))*(1-ease(fraction(t,c.screenEnd,c.screenEnd+.058)));
      if(guard===(c.pindown?c.shooter:c.creator)){
        const over=offset(c.screen,85*fraction(t,.346,c.screenEnd)-16,-sign*(c.pindown?39:43));
        p=mix(p,over,meet);
      }else if(guard===c.screener){
        p=mix(p,mix(c.screen,rim,.28+.17*fraction(t,.366,c.screenEnd)),meet);
      }
    }
    if(id===c.double){
      const trap=ease(fraction(t,.19,.28))*(1-ease(fraction(t,.348,.429)));
      p=mix(p,offset(at(c.handler,t),12,-sign*43),trap);
    }
    if(c.turnover) {
      if(id===c.stealer) p=mix(p,offset(at(c.handler,.5),33,sign*14),ease(fraction(t,.43,.51)));
      return floor(p);
    }
    if(id===c.helper && c.drive && pressure>0 && id!==c.contest) {
      const tag=ease(fraction(t,.402,.498))*(1-ease(fraction(t,.532,.634)));
      p=mix(p,{x:806,y:310-sign*18},tag*.73);
    }
    if(id===c.contest){
      const helpBlock=c.blocker&&guard!==c.shooter;
      const begin=helpBlock?.416:c.drive?.465:.439;
      // Drive alongside the cutter until he gathers. The blocker must
      // arrive at the logged impact even if coming from the weak side.
      const arrive=helpBlock?.605:pressure===0?.544:pressure<.5?.561:c.drive?.55:.532;
      p=mix(p,stop,ease(fraction(t,begin,arrive)));
    }else if(t>.445){
      // Stay out of the closeout path and leave room for the rebounder.
      const clearance=pressure===0?79:56;
      const d=distance(p,shot);
      if(d<clearance){
        const away=d>4?towards(shot,p,clearance):offset(shot,-clearance,0);
        p=mix(p,away,ease(fraction(t,.445,.532)));
      }
    }
    return floor(p);
  };
}
