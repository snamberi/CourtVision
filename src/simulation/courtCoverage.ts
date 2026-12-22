import type { CourtPoint } from './courtMotion';
import type { Pass } from './courtPlaybook';
import type { CourtProfiles } from './courtProfiles';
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

export type ScreenCoverage='chase'|'under'|'drop'|'switch';

/** A show-and-switch is temporary. The guard rotates back when the big
 * releases to roll or pop, so the recorded matchup can finish the play. */
export function screenDefense(byDefender:Map<string,string>,profiles:CourtProfiles|undefined,
  handler:string, screener:string|undefined, offBall:boolean, drive:boolean, salt:number, screenEnd:number) {
  const size=(id:string)=>profiles?.get(id)?.size??.5;
  const shooting=profiles?.get(handler)?.shooting??.5;
  const canSwitch=screener && Math.abs(size(screener)-size(handler))<.39;
  const exchange=canSwitch && (salt>>>3)%4===1;
  const coverage:ScreenCoverage|undefined=!screener?undefined:exchange?'switch':offBall?'chase':
    shooting<.42 || (drive && shooting<.58 && salt%3===0)?'under':
    drive || size(screener)>.73?'drop':'chase';
  const assignment=(id:string,t:number)=>{
    const primary=byDefender.get(id);
    if(coverage!=='switch'||t<.367||t>screenEnd+.04)return primary;
    return primary===handler?screener:primary===screener?handler:primary;
  };
  return {coverage,assignment};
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
  profiles?:CourtProfiles;
  coverage?:ScreenCoverage;
  assignment:(id:string,t:number)=>string|undefined;
  postPlayer?:string;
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
  const {sign,pressure,shot}=c;
  const shotGap=pressure===0?93:pressure<.5?56:pressure<1?40:32;
  const close=()=>{
    // Contest a drive from the side of the restricted area. On a jumper
    // step into the shooting lane, leaving an open look visibly unguarded.
    if(c.drive||distance(shot,rim)<50){
      if(!pressure)return offset(shot,-67,-sign*62);
      // On a reverse the rim shields the finish. Challenge from the front
      // of the basket instead of pinning both bodies to the same baseline.
      if(shot.x>900)return offset(shot,-shotGap,-sign*14);
      return offset(shot,Math.min(915-shot.x,shotGap*.7),-sign*shotGap*.81);
    }
    return towards(shot,rim,shotGap);
  };
  const stop=floor(close());
  // Several defenders read the same ball at the same time. Reuse the
  // pass interpolation for equal reaction buckets on each planning tick.
  const reads=new Map<number,ReturnType<typeof ballAt>>();
  return (id:string,mark:string|undefined,t:number):CourtPoint=>{
    const guard=c.assignment(id,t)??mark??c.handler;
    const profile=c.profiles?.get(id);
    const skill=profile ? .72*profile.defense+.28*profile.agility : .5;
    const delay=(.205-.14*skill)/c.seconds;
    const readTime=t-(.21-.035*Math.round(skill*4))/c.seconds;
    let ball=reads.get(readTime);
    if(!ball){ball=ballAt(readTime);reads.set(readTime,ball);}
    const man=at(guard,t-delay);
    const holding=ball.owner===guard;
    const strong=(ball.p.y-310)*(man.y-310)>0;
    const gap=(holding?38:strong?44:52)+(1-2*skill)*9;
    let p=towards(man,rim,Math.min(gap,Math.max(15,distance(man,rim)*.68)));
    // A retreating guard protects the middle first. Once the ball crosses
    // half court, weak-side help slides toward the nail on penetration.
    if(t<.25){
      const back=clamp((540-man.x)/240)*(holding?.22:.37);
      p=mix(p,{x:Math.max(576,p.x),y:310},back);
    }
    if(!holding){
      const help=clamp((ball.p.x-568)/202)*(strong?.09:.23)*(.76+.48*skill);
      p=mix(p,{x:784,y:310+(ball.p.y-310)*.18},help);
      const deny=towards(man,ball.p,34);
      p=mix(p,deny,strong?.27:.12);
    }
    if(c.postPlayer===guard && t>.3 && t<.5) {
      // Chest up to the post while shading away from the middle.
      const leverage=ease(fraction(t,.3,.365))*(1-ease(fraction(t,.445,.5)));
      p=mix(p,offset(man,34,-sign*17),leverage);
    }
    if(c.screener){
      const read=t-delay;
      const meet=ease(fraction(read,.312,.36))*(1-ease(fraction(read,c.screenEnd,c.screenEnd+.044)));
      const usage=fraction(read,.345,c.screenEnd);
      const handler=c.pindown?c.shooter:c.creator;
      if(c.coverage==='switch'){
        // A seam opens beside the pick. The big steps up onto the ball
        // while the trailing guard peels off to take the cutter.
        if((mark===handler||mark===c.screener)&&read>.338&&read<c.screenEnd+.075){
          const change=ease(fraction(read,.338,.38))*(1-ease(fraction(read,c.screenEnd+.022,c.screenEnd+.075)));
          const take=at(mark===handler?c.screener:handler,read);
          const unshifted=towards(at(mark,read),rim,39);
          const exchange=mix(unshifted,towards(take,rim,38),change);
          p=mix(p,exchange,ease(fraction(read,.338,.361))*(1-ease(fraction(read,c.screenEnd+.043,c.screenEnd+.075))));
        }
      }else if(guard===handler){
        const path=c.coverage==='under'?offset(c.screen,50,-sign*(64*usage-23)):
          c.pindown?offset(c.screen,54-93*usage,sign*48):offset(c.screen,81*usage-45,-sign*41);
        p=mix(p,path,meet);
      }else if(guard===c.screener){
        const shade=c.coverage==='drop'?.43+.15*usage:c.coverage==='under'?.36:.21;
        p=mix(p,mix(c.screen,rim,shade),meet);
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
      const begin=(helpBlock?.416:c.drive?.465:.439)+(.5-skill)*.042;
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
