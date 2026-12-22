import type { PossessionLogEntry } from './boxscore';
import type { CourtPoint } from './courtMotion';
import type { SetName } from './courtPlaybook';
import type { CourtProfiles } from './courtProfiles';
import { distance, mix } from './courtTracks';

type Formation = 'fiveOut' | 'fourOut' | 'threeOut' | 'horns' | 'isolation' | 'post' | 'transition' | 'reset';

const calls=new Set(['pnr','postUp','drive','transition','catchAndShoot','isolation']);
export function replayCall(entry:PossessionLogEntry) {
  const saved=entry.debug?.playCall;
  return calls.has(entry.action) || typeof saved!=='string' ? entry.action : saved;
}

export interface Trip {
  entry: PossessionLogEntry;
  profiles?: CourtProfiles;
  offense: string[];
  shooter: string;
  creator: string;
  drive: boolean;
  fast: boolean;
  call: string;
  type: string;
  salt: number;
  shot: CourtPoint;
  spot: (x:number, y:number)=>CourtPoint;
}

/** Read the recorded action before filling in the parts a box score cannot describe.
 * A roll or pop to the scorer must actually feature that player as the screener. */
function chooseSet(t:Trip, hasSupport:boolean): SetName {
  const {entry, shooter, creator, type, drive, fast, salt,call} = t;
  const paired = shooter !== creator;
  if (entry.secondChance) return 'reset';
  if (fast || entry.result === 'FOUL') return 'transition';
  if (!hasSupport && !paired) return 'iso';
  if (call === 'pnr') {
    // A corner shooter can't physically cover the distance from the
    // screen to a deep corner in the catch window. Let a third teammate
    // roll and force help while the guard skips the pass to the corner.
    if (paired && hasSupport && type==='corner3')return 'pnr';
    if (paired) return drive || type==='hook'||type==='postShot' ? 'roll' : 'pop';
    return !drive && salt%3 === 1 ? 'pop' : 'pnr';
  }
  if (type === 'postShot' || type === 'hook' || call === 'postUp') return 'post';
  if (call === 'drive') {
    if (paired) return drive ? salt%2 ? 'giveGo' : 'backdoor' : 'kick';
    return drive && salt%2 ? 'baseline' : 'iso';
  }
  if (call === 'isolation') return paired ? drive?'backdoor':'kick' : 'iso';
  // A legacy log often stores the shot type in the action field. Infer a
  // plausible lead-in from the shot, the receiver and the handler's skills.
  const variation=(salt>>>4)%6;
  const guard=t.profiles?.get(creator);
  const wing=t.profiles?.get(shooter);
  if (drive && variation===1) return paired?'giveGo':'baseline';
  if (paired && !drive && variation===2 && (guard?.handling??.6)>.46) return 'kick';
  if (paired && type!=='corner3' && !drive && variation===3 && (wing?.size??.6)>.43) return 'pop';
  if (!paired && (type==='stepback'||type==='fadeaway')) return 'iso';
  if (!paired) return drive ? salt%4 === 0 ? 'iso' : 'pnr' : (['iso','pop','handoff'] as const)[salt%3];
  if (drive) return salt%2 ? 'roll' : 'backdoor';
  return salt%2 ? 'horns' : salt%4 === 0 ? 'flare' : 'pindown';
}

/** Use size and shooting to identify the roller, then quickness to choose a cutter.
 * A missing roster keeps the legacy lineup preference. Never sort the log itself. */
export function tactics(t:Trip) {
  const {entry, shooter, creator, offense, profiles, shot, spot, drive, salt}=t;
  const others=offense.filter(id => id !== creator && id !== shooter);
  const set=chooseSet(t,others.length>0);
  const best=(pool:string[],rank:(id:string)=>number) =>
    pool.reduce<string|undefined>((a,b) => !a || rank(b)>rank(a)?b:a,undefined);
  const size=(id:string)=>{
    const p=profiles?.get(id);
    return p ? p.size + (/PF|C/.test(p.position)?.15:0) : .5;
  };
  const shotSkill=(id:string)=>profiles?.get(id)?.shooting??.5;
  const big=best([...others].reverse(),id=>size(id)+(set==='pop'?.62*shotSkill(id):0));
  const wings=others.filter(id=>id!==big);
  const cutter=best(wings,id=>{
    const p=profiles?.get(id);
    return p ? p.speed+.6*p.agility : .8;
  });
  const other=wings.filter(id=>id!==cutter);
  const paired=shooter!==creator;
  const postPlayer=set==='post' ? paired && !['hook','postShot'].includes(t.type) ? creator : shooter : undefined;
  const screener=set==='roll'||(set==='pop'&&paired) ? shooter
    : ['pnr','pop','pindown','horns','flare'].includes(set)?big:undefined;
  const spotUp=offense.filter(id=>shotSkill(id)>=.55).length;
  const inside=offense.filter(id=>size(id)>.67 && shotSkill(id)<.55).length;
  const formation:Formation=set==='post'?'post': set==='iso'||set==='baseline'?'isolation':
    set==='transition'||set==='horns'||set==='reset'?set:
    set==='pop'||set==='kick'?'fiveOut':
    !drive && (inside>=2 || (!profiles && salt%5===1))?'threeOut':
    spotUp>=4 && set!=='pnr' && set!=='roll'?'fiveOut':'fourOut';

  // The passer fills behind the ball. Keep a cutter's exit open and replace
  // a corner already occupied by the shooter with an extra slot above the arc.
  const cornerTaken=shot.x>757 && Math.abs(shot.y-310)>105;
  const corner=spot(868,194),weakCorner=spot(866,-191);
  const dunker=spot(drive?795:826,-76),strongWing=spot(658,145),weakWing=spot(666,-169);
  const top=spot(612,-12),slot=spot(623,-112);
  const elbows=[spot(748,84),spot(748,-84)];
  const placements=new Map<string,CourtPoint>([[shooter,shot]]);
  const place=(id:string|undefined,options:CourtPoint[])=>{
    if (!id || placements.has(id)) return;
    let widest=-1,selected=options[0];
    for(const point of [...options,corner,weakCorner,strongWing,weakWing,top,dunker,...elbows]){
      let gap=Infinity;
      for(const used of placements.values())gap=Math.min(gap,distance(point,used));
      if(gap>widest){widest=gap;selected=point;}
      if(gap>=102)break;
    }
    placements.set(id,selected);
  };
  place(creator,[slot,top,weakWing]);
  place(cutter,cornerTaken?[strongWing,top]:[corner,strongWing]);
  place(other[0],formation==='threeOut' && paired ? [elbows[0],elbows[1]]:[weakCorner,weakWing]);
  const stretch=formation==='fiveOut'||formation==='isolation';
  const insideTarget=set==='pnr' ? spot(819,-62) : dunker;
  place(big,stretch?[weakWing,top,strongWing]:[insideTarget,elbows[1]]);
  place(other[1],formation==='threeOut'?[elbows[0],elbows[1]]:[weakWing,top,strongWing]);
  for(const id of offense)place(id,[weakWing,strongWing,top]);
  const goal=(id:string)=>placements.get(id)??top;
  const screen=set==='pindown'?spot(786,118):set==='flare'?spot(691,121):
    set==='horns'?elbows[1]:spot(657+salt%19,16+salt%17);
  const roll=screener && set!=='pop' && !stretch ? screener : undefined;
  const reset=entry.secondChance && drive && entry.durationSeconds!=null && entry.durationSeconds<5;
  return {others,big,cutter,other,postPlayer,screener,screen,roll,set,formation,goal,cornerTaken,reset};
}

/** The miss is read at release. Pick two crashers and a safety from the actual
 * floor positions. A block can carom farther from the basket than a normal miss. */
export function reboundPlan(t:Trip,big:string|undefined,board:CourtPoint) {
  const {offense,shot,spot,profiles}=t;
  const rim=spot(900,0);
  const others=offense.filter(id=>id!==big);
  const crasher=others.reduce<string|undefined>((best,id)=>{
    const reach=(p:string)=>(profiles?.get(p)?.size??.5)+(p===t.shooter?(distance(shot,rim)<113?.45:-.8):0);
    return !best||reach(id)>reach(best)?id:best;
  },undefined);
  // Place two bodies between the crashers and the rim, leaving a pocket for
  // the logged rebounder. Both sides react before the ball touches the rim.
  const side=board.y>310?-1:1;
  const first={x:844,y:310+side*72};
  const second={x:793,y:310-side*6};
  return (mark:string,attacking:boolean,origin:CourtPoint)=>{
    const slot=mark===big?first:mark===crasher?second:undefined;
    if(!slot)return;
    const seal=mix(origin,slot,.74);
    const body=(p:CourtPoint)=>mix(p,rim,Math.min(.73,42/Math.max(1,distance(p,rim))));
    return attacking?{start:seal,end:slot}:{start:body(seal),end:body(slot)};
  };
}
