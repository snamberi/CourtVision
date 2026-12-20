import type { PossessionLogEntry, PossessionPlayback } from './boxscore';
import { playbackForEntry } from './gamePlayback';
import { planCourt, SETS, RELEASE, BLOCK, RIM, BOARD, type CourtPlan, type Pass } from './courtPlaybook';
import { clamp as limit, ease, fraction, mix as courtLerp } from './courtTracks';
export { courtLerp };
import { likenessKey } from '../visuals/likeness';
import { signatureShot } from './signatureMoves';
import type { AnimKind, Gait } from '../visuals/actionSprites';

export interface CourtPoint { x:number; y:number }
export interface CourtBall extends CourtPoint { z:number; spin:number }
export type CourtPose='run'|'guard'|'shoot'|'reach'|'idle'|'dribble'|'celebrate'|'screen'|'rebound'|'pass'|'boxout';
export type CourtAnimKind=AnimKind;
export type CourtGait=Gait;
/** Presentation only: which animation a player is in and how far through it (0-1), and where he is in his run cycle. */
export interface CourtActor extends CourtPoint { id:string; teamId:string; jump:number; momentum?:number; stride:number; pose:CourtPose; facing:number; anim?:{kind:CourtAnimKind;t:number}; cycle?:number;
 /** How he moves (walk, run, sprint, backpedal, defensive slide), from his speed and direction. */ gait?:CourtGait; /** Floor velocity, court px per second (presentation only). */ vx?:number; vy?:number;
 /** A defender guarding the man with the ball: low, a hand up in his face, feet shuffling. */ onBall?:boolean }
export interface CourtCallout { text:string; x:number; y:number; t:number; tone:'make'|'defense'|'neutral' }
export interface CourtFrame {
 players:CourtActor[]; ball:CourtBall; ballCuts?:number[]; phase:string; carrier?:string; hoop:CourtPoint; net:number; attackRight:boolean; shotAttempt?:number;
 /** Only the part of this possession that has reached the basket. */
 pointsRevealed?:number; clockProgress?:number; shotClockStopped?:boolean;
 fieldResolved?:boolean; throwsTaken?:number; throwsMade?:number;
 passing?:{from:string;to:string}; focusId?:string;
 offenseTeamId?:string; callout?:CourtCallout; rim?:number; shotFrom?:CourtPoint;
 flightTrail?:CourtBall[]; impact?:CourtBall; celebration?:'nightNight';
 /** The passer and scorer of an assisted basket (key = the two ids sorted, as in chemistryWeb.ts). */
 duo?:{key:string;passer:string;shooter:string};
}
export interface CourtShot extends CourtPoint { made:boolean; three:boolean; teamId:string; dunk:boolean }

const seed=(id:string)=>[...id].reduce((h,c)=>(Math.imul(h,31)+c.charCodeAt(0))>>>0,17);
const THREES=['corner3','aboveBreak3','pullUp3','catchAndShoot3','stepback'];


/** Ballistic height under constant downward acceleration, with prescribed release/catch heights.
 * Outcomes come from the game log; this never calls the simulation RNG or changes a box score. */
export function ballFlight(a:CourtPoint,b:CourtPoint,t:number,startHeight:number,endHeight:number,seconds:number):CourtBall {
 const u=limit(t),p=courtLerp(a,b,u);
 // Backspin in proportion to the distance travelled (a lob barely turns, a skip pass spins).
 return {...p,z:Math.max(0,startHeight+(endHeight-startHeight)*u+100*seconds*seconds*u*(1-u)),spin:u*Math.min(900,240+Math.hypot(b.x-a.x,b.y-a.y)*2.2)};
}
/** A dead ball bouncing lower each time (each bounce about 45% of the last), then rolling: height for t in 0-1. */
export function bouncing(t:number,height:number,count=3):number {
 const heights=Array.from({length:count},(_,k)=>height*Math.pow(.45,k)),spans=heights.map(h=>Math.sqrt(h)),total=spans.reduce((a,b)=>a+b,0);
 let at=limit(t)*total;
 for(let k=0;k<count;k++){if(at<=spans[k]){const u=at/spans[k];return heights[k]*4*u*(1-u);}at-=spans[k];}
 return 0;
}
export function replayDuration(entry:PossessionLogEntry):number {
 const p=playbackForEntry(entry);
 // A full possession: inbound or outlet, the walk-up, ball movement, the action and the finish.
 // Paced like a real trip (about 12-13 s at 1x) so nobody looks like he's sprinting everywhere.
 const throws = p.freeThrows?.attempted ?? 0;
 // The whistle, lane setup and each trip to the stripe need room even on a putback.
 if (throws && entry.result === 'FOUL') return 12500 + throws * 3200;
 return 12500+(entry.action==='transition'?-2200:0)+(entry.secondChance?-3600:0)+throws*1900;
}
/** Floor and chart share one release spot. Read measured distance where recorded.
 * Keep the near-rim footprint clear of the stanchion and threes beyond the painted arc. */
function geometry(entry: PossessionLogEntry, play: PossessionPlayback, homeId: string, regulation: number) {
  const right = (entry.offenseTeamId === homeId) !== (entry.quarter > Math.ceil(regulation / 2));
  const salt = seed((play.shooterId ?? entry.ballHandlerId) + entry.clockSeconds + entry.action);
  const type = play.shotType ?? '', three = THREES.includes(type), dunk = type === 'dunk', sign = salt % 2 ? 1 : -1;
  const feet = typeof entry.debug?.shotFeet === 'number' && Number.isFinite(entry.debug.shotFeet) ? entry.debug.shotFeet : undefined;
  const range = three ? limit((feet ?? 27)*9.32,228,350) : limit((feet ?? (type === 'longMidrange'?20:14))*9.32,29,207);
  const angle = (salt%73-36) / 36 * Math.asin(Math.min(.81,188/range));
  let shot = {x:900 - range*Math.cos(angle),y:310 + range*Math.sin(angle)};
  if (dunk) shot = {x:880,y:310+sign*6};
  if (type === 'rim' || type === 'layup') shot = {x:874,y:310+sign*15};
  if (type === 'close' || type === 'hook' || type === 'postShot') {
    const r = limit((feet ?? 7.5)*9.32,39,113);
    shot = {x:900-.78*r,y:310+sign*.625*r};
  }
  if (type === 'corner3') shot = {x:844 + salt%36,y:310+sign*206};
  return {right,salt,shot,three,dunk};
}

export function courtShot(entry: PossessionLogEntry, homeId: string, regulationPeriods = 4): CourtShot | null {
  const play = playbackForEntry(entry);
  if (!play.shooterId || entry.result === 'TURNOVER' || entry.result === 'FOUL') return null;
  const {right,shot,three,dunk} = geometry(entry,play,homeId,regulationPeriods);
  return {x:right ? shot.x : 1000-shot.x,y:shot.y,made:!!play.shotMade,three,teamId:entry.offenseTeamId,dunk};
}

function shotAnimation(plan: CourtPlan, play: PossessionPlayback, salt: number): AnimKind {
  const type = play.shotType, sig = signatureShot(plan.shooter,type);
  if (sig && (sig.anim !== 'dunk' || type === 'dunk')) return sig.anim;
  if (type === 'dunk') return plan.creator !== plan.shooter && salt%2 === 0 ? 'alleyOop' : 'dunk';
  if (type === 'stepback' || type === 'fadeaway') return type;
  if (type === 'close' || type === 'hook' || type === 'postShot') return 'floater';
  return plan.drive ? 'layup' : 'jumper';
}

const rim = {x:900,y:310};
const FLOOR = 3, CHEST = 11, RELEASE_HEIGHT = 21, RIM_HEIGHT = 34;
const BOARD_JUMP = 15;
const riseTime = (seconds:number) => limit(.4/seconds,.03,.045);
type Scene = ReturnType<typeof prepare>;

function prepare(entry: PossessionLogEntry, homeId: string, awayId: string, regulation: number,
  previous?: PossessionLogEntry, prior?: CourtFrame) {
  const play = playbackForEntry(entry);
  const {right,salt,shot,three,dunk} = geometry(entry,play,homeId,regulation);
  const count = play.freeThrows?.attempted ?? 0, foul = entry.result === 'FOUL', lost = entry.result === 'TURNOVER';
  const share = !count ? 1 : foul ? 1/(1+.8*count) : .72;
  const duration = replayDuration(entry) / 1000, seconds = duration*share;
  const plan = planCourt(entry,play,prior,homeId,awayId,right,salt,shot,seconds);
  const kind = shotAnimation(plan,play,salt);
  const charge = lost && entry.events.some(e => e.includes('Turnover: CHARGE'));
  const move = !foul && !lost && !plan.fast && !entry.secondChance && plan.creator === plan.shooter
    ? (['crossover','behindBack',plan.drive?'spin':'crossover','jab','pumpFake'] as const)[(salt>>>2)%5] : undefined;
  const made = play.freeThrows?.made ?? 0;
  const recorded = play.freeThrows?.outcomes;
  const outcomes = recorded?.length === count && recorded.filter(Boolean).length === made
    ? recorded : Array.from({length:count},(_,i) => i < made);
  const scored = (entry.homeScoreAfter + entry.awayScoreAfter) - (previous ? previous.homeScoreAfter+previous.awayScoreAfter : 0);
  // Special scoring rules and old games can differ from today's point values.
  const fieldPoints = previous || entry.clockSeconds > 0 && scored <= 5 ? Math.max(0,scored-made)
    : play.shotMade ? entry.debug?.deep ? 4 : three ? 3 : 2 : 0;
  const cuts = [plan.pickup,.5,RELEASE,BLOCK,RIM,.814,BOARD,.925,
    ...plan.passes.flatMap(p => [p.start,p.end])].map(t => t*share);
  for (let n = 0; n < count; n++) for (const t of [0,.25,.75]) cuts.push(share+(n+t)/count*(1-share));
  return {entry,play,right,salt,shot,three,dunk,count,foul,lost,share,duration,seconds,plan,prior,kind,charge,move,
    fieldPoints,outcomes,cuts};
}

/** Cache only a small working set. A film seek, thumbnail and live game can coexist.
 * The endpoint uses the same formation regardless of how the previous play started. */
interface Cached {entry: PossessionLogEntry; previous?: PossessionLogEntry; homeId:string; awayId:string; regulation:number; scene:Scene}
const cache: Cached[] = [];
function sceneFor(entry: PossessionLogEntry, homeId: string, awayId: string, regulation: number, previous?: PossessionLogEntry) {
  const matches = (r: Cached) => r.homeId === homeId && r.awayId === awayId && r.regulation === regulation;
  const hit = cache.find(r => r.entry === entry && r.previous === previous && matches(r));
  if (hit) return hit.scene;
  let prior: CourtFrame | undefined;
  if (previous && previous.quarter === entry.quarter) {
    const prev = cache.find(r => r.entry === previous && matches(r))?.scene ?? prepare(previous,homeId,awayId,regulation);
    prior = sample(prev,1);
  }
  const scene = prepare(entry,homeId,awayId,regulation,previous,prior);
  cache.unshift({entry,previous,homeId,awayId,regulation,scene});
  if (cache.length > 5) cache.pop();
  return scene;
}

function hand(plan: CourtPlan, id: string, t: number, offset = 10): CourtPoint {
  const p = plan.at(id,t);
  return {x:p.x+offset,y:p.y};
}

function transfer(a: CourtBall, b: CourtBall, t: number): CourtBall {
  const u = ease(t);
  return {...courtLerp(a,b,u),z:a.z + (b.z-a.z)*u,spin:a.spin + (b.spin-a.spin)*u};
}

function passPoints(plan: CourtPlan, p: Pass, release = p.start, catchAt = p.end) {
  const from = plan.at(p.from,p.start), to = plan.at(p.to,p.end);
  const dir = from.x > to.x ? -1 : 1;
  const start = {...hand(plan,p.from,release,dir*10),z:p.kind === 'overheadPass'?RELEASE_HEIGHT:CHEST,spin:0};
  const end = {...hand(plan,p.to,catchAt,-dir*10),z:CHEST,spin:0};
  return {start,end};
}

/** Integrating distance as well as time keeps the bounce in phase when a
 * standing dribble accelerates into a drive. The hand pushes it slightly out. */
function dribble(plan: CourtPlan, id: string, q: number, seconds: number, direction = 1): CourtBall {
  const p = plan.at(id,q);
  const phase = q*seconds*1.62 + p.travel*.00385;
  const t = phase + .5 - Math.floor(phase+.5);
  const height = 4*t*(1-t);
  return {x:p.x+direction*(13-2*height),y:p.y,z:FLOOR+5.5*height,spin:phase*160};
}

interface Action {
  ball: CourtBall; phase: string; carrier?: string;
  net?: number; rim?: number; callout?: CourtCallout; flightTrail?: CourtBall[]; impact?: CourtBall;
}

function flight(from: CourtPoint, to: CourtPoint, t: number, z0: number, z1: number, seconds: number) {
  const at = (u:number) => ballFlight(from,to,u,z0,z1,seconds);
  return {ball:at(t),flightTrail:[.035,.07,.105].filter(d => t >= d).map(d => at(t-d))};
}

function control(s: Scene, q: number): Action {
  const {plan,prior,move,seconds,entry} = s;
  const {first,pickup,inbound,mirror,passes} = plan;
  const origin = prior && {...prior.ball,...mirror(prior.ball)};
  const opening = inbound ? 'Inbound' : plan.loose ? 'Loose ball' : 'Outlet';
  if (origin && q < pickup) return {phase:opening,ball:origin};
  let holder = first, last: Pass | undefined, next: Pass | undefined;
  for (const p of passes) {
    if (q < p.start) { next = p; break; }
    if (q < p.end) {
      const {start,end} = passPoints(plan,p), t = fraction(q,p.start,p.end);
      if (p.kind === 'bouncePass') {
        const floor = courtLerp(start,end,.52);
        return {phase:p.phase,...(t < .52 ? flight(start,floor,t/.52,start.z,FLOOR,.29) : flight(floor,end,(t-.52)/.48,FLOOR,end.z,.29))};
      }
      return {phase:p.phase,...flight(start,end,t,start.z,end.z,p.kind === 'overheadPass'?.58:.32)};
    }
    holder = p.to;
    last = p;
  }
  const phase = !last && origin && (q < pickup+.04 || next?.phase === 'Inbound') ? opening
    : q >= .501 && !s.lost ? plan.drive ? 'Drive & gather' : 'Set for the shot'
    : q >= .35 ? SETS[plan.set] : q >= .28 ? 'Work the ball'
    : entry.secondChance ? 'Second chance' : plan.fast ? 'Push it' : 'Bring it up';
  // A quick return pass, inbound or catch-and-shoot goes directly into
  // the next motion. Keep the catch attached to the moving receiver.
  const cradle = next?.phase === 'Inbound' || (last && (next ? next.start-last.end < .04 : last.end >= .49));
  let ball = cradle ? {...hand(plan,holder,q),z:CHEST,spin:0} : dribble(plan,holder,q,seconds);
  if (move && holder === plan.creator && q >= .39 && q <= .475) {
    const t = fraction(q,.39,.475);
    const flip = move === 'spin' || move === 'crossover' || move === 'behindBack';
    if (flip) {
      // Two distinct bounces on the way across and back. The ball meets the
      // other hand at the midpoint, rather than sliding along the floor.
      const cross = 1-Math.abs(2*t-1);
      const bounce = Math.abs(2*cross-1);
      const target = { ...hand(plan,holder,q,11-22*ease(cross)), z:FLOOR+5.5*bounce*(2-bounce), spin:ball.spin };
      ball = transfer(ball,target,cross*4);
    } else {
      const target = {...hand(plan,holder,q,9), z:move === 'pumpFake' ? RELEASE_HEIGHT : CHEST, spin:ball.spin};
      ball = transfer(ball,target, Math.sin(Math.PI*t));
    }
  }
  if (last) ball = transfer(passPoints(plan,last,last.start,q).end,ball,fraction(q,last.end,last.end+.016));
  else if (origin && q < pickup+.022) {
    const progress = fraction(q,pickup,pickup+.022);
    const gathered = transfer(origin,ball,progress);
    // Scoop a loose ball in towards the hip before bringing it up. Otherwise
    // the inbounder leaves it suspended behind him on a fast change of pace.
    ball = plan.loose ? {...gathered,...courtLerp(origin,ball,ease(progress*1.7))} : gathered;
  }
  if (next) {
    const target = passPoints(plan,next,q).start;
    ball = transfer(ball,target,fraction(q,Math.max(last?.end ?? pickup,next.start-.017),next.start));
  }
  if (q >= .511 && !s.lost) {
    const jump = s.dunk ? 0 : s.three ? 15 : 13;
    const height = s.foul || s.dunk ? CHEST : RELEASE_HEIGHT + jump/1.65;
    ball = transfer(ball,{...hand(plan,holder,q),z:height,spin:0},fraction(q,.511,RELEASE));
  }
  if ((s.lost || s.foul) && q > .47) ball = transfer(ball,{...hand(plan,holder,q),z:CHEST,spin:0},fraction(q,.47,.5));
  return {phase,carrier:holder,ball};
}

function turnover(s: Scene,q: number): Action {
  const {plan,play,charge,seconds} = s;
  const thief = play.stealerId;
  const from = hand(plan,plan.handler,.5);
  const to = thief ? hand(plan,thief,.62,-12) : plan.deadBall;
  let ball = ballFlight(from,to,fraction(q,.5,.62),CHEST,thief?8:FLOOR,.3);
  if (q > .62 && thief) ball = transfer({...ball,...hand(plan,thief,q,-12)},dribble(plan,thief,q,seconds,-1),fraction(q,.62,.64));
  const callout: CourtCallout = {text:thief?'STEAL!':charge?'CHARGE!':'TURNOVER',x:to.x,y:to.y-48,t:fraction(q,.5,.85),tone:thief||charge?'defense':'neutral'};
  return {ball,carrier:q >= .62 ? thief : undefined,phase:thief?q >= .62?'Breakaway':'Steal':'Turnover',callout};
}

function rebound(s: Scene, q: number, from: CourtPoint, z: number, start: number): Action {
  const {plan,play} = s;
  if (play.rebounderId) {
    const id = play.rebounderId;
    // Catch to one side of the head. The ball rides the same vertical
    // displacement as the rebounder, then settles at chest height.
    const side = plan.teams.get(id) === s.entry.offenseTeamId ? 10 : -10;
    const peak = RELEASE_HEIGHT+BOARD_JUMP/1.65;
    if (q < BOARD) return {phase:'Off the rim', ...flight(from,hand(plan,id,BOARD,side),fraction(q,start,BOARD),z,peak,.32)};
    const rise = riseTime(s.seconds);
    const tuck = ease(fraction(q,BOARD,BOARD+rise+.012));
    const height = RELEASE_HEIGHT+(CHEST-RELEASE_HEIGHT)*tuck+jumpAt(q,BOARD,rise,BOARD_JUMP)/1.65;
    const ball = {...hand(plan,id,q,side),z:height,spin:0};
    return {phase:'Rebound',carrier:id,ball};
  }
  const to = play.outOfBounds ? plan.deadBall : plan.spot(846,80);
  const u = fraction(q,start,1);
  const ball = u < .46 ? ballFlight(from,courtLerp(from,to,.6),u/.46,z,FLOOR,.32)
    : {...courtLerp(courtLerp(from,to,.6),to,fraction(u,.46,1)),z:FLOOR+bouncing(fraction(u,.46,1),10),spin:540*u};
  const callout: CourtCallout | undefined = play.outOfBounds && u > .55 ?
    {text:'OUT OF BOUNDS',x:to.x,y:to.y-50,t:fraction(u,.55,1),tone:'neutral'} : undefined;
  return {phase:play.outOfBounds?'Out of bounds':'Loose ball',ball,callout};
}

function fieldGoal(s: Scene,q: number): Action {
  const {plan,play,dunk,three,kind,entry} = s;
  const start = hand(plan,plan.shooter,RELEASE);
  const z = dunk ? CHEST : RELEASE_HEIGHT+(three?15:13)/1.65;
  const style = signatureShot(play.shooterId,play.shotType);
  const phase = dunk ? 'At the rim' : three ? 'Three-point attempt' : 'Shot in the air';
  const time = fraction(q,RELEASE,RIM);
  const arc = plan.drive ? .53 : three ? 1.15 : .93;
  if (play.blockerId && q >= BLOCK) {
    // Deflect at the contesting hand. A blocked shot never reaches the rim.
    const blocker = plan.at(play.blockerId,BLOCK);
    const point = {x:blocker.x-10,y:blocker.y};
    const impact = {...point,z:36,spin:80};
    const result = rebound(s,q,point,impact.z,BLOCK);
    return {...result,phase:q < BOARD ? 'Blocked' : result.phase,impact,
      callout:{text:'BLOCKED!',x:point.x,y:point.y-67,t:fraction(q,BLOCK,.93),tone:'defense'}};
  }
  if (play.blockerId) return {phase, ...flight(start,hand(plan,play.blockerId,BLOCK,-10),fraction(q,RELEASE,BLOCK),z,36,.25)};
  if (q < RIM) {
    if (dunk) {
      const lift = ease(fraction(q,RELEASE,.661)), drop = ease(fraction(q,.685,RIM));
      const peak = 42;
      return {phase,carrier:plan.shooter,ball:{...courtLerp(start,rim,lift),z:CHEST+(peak-CHEST)*lift-(peak-RIM_HEIGHT)*drop,spin:time*70}};
    }
    return {phase,...flight(start,rim,time,z,RIM_HEIGHT,arc)};
  }
  if (play.shotMade) {
    const u = fraction(q,RIM,.88), fall = RIM_HEIGHT-(RIM_HEIGHT-FLOOR)*u*u;
    const bounce = fraction(q,.88,1);
    let ball: CourtBall = {...courtLerp(rim,plan.spot(878,10),bounce),z:fall+bouncing(bounce,10),spin:270*u+320*bounce};
    if (s.count && q > .885) {
      // Return a made and-one to the shooter while both sides take their lane positions.
      ball = ballFlight(rim,hand(plan,plan.shooter,1),fraction(q,.885,1),FLOOR,CHEST,.5);
    }
    const andOne = entry.result === 'AND1' || !!s.count;
    const text = style?.call ?? (andOne?'AND-1!':kind === 'dunk' || kind === 'alleyOop'?'SLAM!':s.fieldPoints===4?'+4':three?'+3':'+2');
    return {phase:dunk?'Dunk!':'Basket',ball,net:Math.sin(fraction(q,RIM,.855)*Math.PI),
      callout:{text,x:rim.x,y:rim.y-64,t:fraction(q,RIM,1),tone:'make'}};
  }
  const pop = plan.spot(883,8);
  const carom = q < .814 ? {phase:'Off the rim',ball:ballFlight(rim,pop,fraction(q,RIM,.814),RIM_HEIGHT,38,.32)}
    : rebound(s,q,pop,38,.814);
  return {...carom,rim:Math.sin(fraction(q,RIM,.83)*Math.PI)};
}

function freeThrow(s: Scene, attempt: number, t: number): Action {
  const {plan,outcomes,count} = s;
  const start = hand(plan,plan.shooter,1);
  const phase = `Free throw ${attempt+1} of ${count}`;
  if (t < .25) {
    const dribble = CHEST-(CHEST-FLOOR)*Math.sin(Math.PI*fraction(t,0,.14));
    const z = dribble+(RELEASE_HEIGHT-CHEST)*ease(fraction(t,.14,.25));
    return {phase,carrier:plan.shooter,ball:{...start,z,spin:0}};
  }
  if (t < .75) return {phase,...flight(start,rim,fraction(t,.25,.75),RELEASE_HEIGHT,RIM_HEIGHT,.92)};
  const u = fraction(t,.75,1), returning = attempt < count-1;
  const v = returning ? limit(u/.52) : u;
  const made = outcomes[attempt], end = made ? rim : plan.spot(838,54);
  let ball: CourtBall = made ? {...rim,z:RIM_HEIGHT-(RIM_HEIGHT-FLOOR)*v*v,spin:240*v}
    : ballFlight(rim,end,v,RIM_HEIGHT,FLOOR,.55);
  if (returning && u > .52) ball = ballFlight(end,start,fraction(u,.52,1),FLOOR,CHEST,.52);
  return {phase,ball,net:made?Math.sin(v*Math.PI):0,rim:made?0:Math.sin(v*Math.PI)*.7,
    callout:made?{text:'+1',x:rim.x,y:rim.y-64,t:u,tone:'make'}:undefined};
}

function action(s: Scene, q: number, attempt: number, ft: number): Action {
  if (attempt >= 0) return freeThrow(s,attempt,ft);
  if (s.lost && q >= .5) return turnover(s,q);
  if (s.foul && q >= .5) {
    const point = hand(s.plan,s.plan.shooter,q);
    // A player knocked down on the whistle cannot keep dribbling in midair.
    const down = s.salt%3===0 && q>.51 && q<.70;
    const u = fraction(q,.51,.70);
    const z = !down ? CHEST : u<.26 ? CHEST-(CHEST-FLOOR)*(u/.26)**2
      : u<.71 ? FLOOR+bouncing((u-.26)/.45,4,2) : FLOOR+(CHEST-FLOOR)*ease((u-.71)/.29);
    return {phase:'Whistle',ball:{...point,z,spin:0},carrier:down?undefined:s.plan.shooter,
      callout:{text:'FOUL',x:point.x,y:point.y-52,t:fraction(q,.5,1),tone:'neutral'}};
  }
  if (s.play.shooterId && q >= RELEASE) return fieldGoal(s,q);
  return control(s,q);
}

function gaitFor(vx:number, vy:number, facing:number, defense:boolean): CourtGait | undefined {
  const speed = Math.hypot(vx,vy);
  if (speed < 12) return undefined;
  // Use the direction of travel relative to the basket. A skip pass across
  // a moving defender shouldn't turn a retreating stride into a forward run.
  if (defense && speed < 108) {
    if (Math.abs(vy) > Math.abs(vx)*.8) return 'slide';
    if (vx > 0) return 'backpedal';
  }
  if (!defense && speed < 64 && facing > 0 && vx < -speed*.78) return 'backpedal';
  return speed < 49 ? 'walk' : speed < 118 ? 'run' : 'sprint';
}

/** Align the apex with the recorded contact. Use replay seconds for the
 * duration so a long possession doesn't leave a defender hanging in the air. */
function jumpAt(time:number, peak:number, rise:number, height:number) {
  const u = (time-peak)/rise;
  return Math.max(0, 1-u*u)*height;
}

/** Feet use distance travelled; sampled poses are independent of display frame rate. */
function cast(s: Scene, q: number, progress: number, action: Action, ft: number): CourtActor[] {
  const {plan,seconds,entry,play,foul,lost,move,dunk,kind} = s;
  const tick = Math.floor(progress*s.duration*16)/16;
  const time = limit(tick/seconds), halfStep = .13, dt = halfStep/seconds;
  const players: CourtActor[] = [];
  const line = ft >= 0;
  const offense = entry.offenseTeamId;
  const contestPeak = play.blockerId ? BLOCK : dunk ? .65 : RELEASE;
  const rise = riseTime(seconds);
  for (const [id,teamId] of plan.teams) {
    const defense = teamId !== offense, scorer = id === plan.shooter;
    const {x,y} = plan.at(id,q), sampled = plan.at(id,time), before = plan.at(id,time-dt), after = plan.at(id,time+dt);
    const vx = line ? 0 : (after.x-before.x)/(2*halfStep), vy = line ? 0 : (after.y-before.y)/(2*halfStep);
    const momentum = line ? 0 : limit((after.travel-2*sampled.travel+before.travel)/(halfStep*halfStep),-200,200);
    let facing = defense ? -1 : 1;
    if (Math.abs(action.ball.x-x)>6 && action.carrier!==id) facing = Math.sign(action.ball.x-x);
    const gait = gaitFor(vx,vy,facing,defense && (!lost || time<.5));
    if ((gait==='run' || gait==='sprint') && Math.abs(vx)>26) facing = Math.sign(vx);
    let pose: CourtPose = defense && (!gait || gait==='slide') ? 'guard' : gait ? 'run' : 'idle';
    let anim: CourtActor['anim'], jump = 0;
    const passing = plan.passes.find(p => p.from === id && time >= p.start-.018 && time < p.start+.025);
    const receiving = plan.passes.find(p => p.to === id && time >= p.end-.022 && time < p.end+.017);
    if (line) {
      if (scorer) {
        facing = 1;
        pose = ft < .15 ? 'dribble' : ft < .75 ? 'shoot' : 'idle';
        anim = {kind:'ft',t:ft};
      } else pose = 'idle';
    } else if (play.rebounderId === id && plan.miss && time >= BOARD-rise-.015 && time < .978) {
      pose = 'rebound';
      const phase = time < BOARD ? .4*fraction(time,BOARD-rise-.015,BOARD) : .4+.6*fraction(time,BOARD,.978);
      anim = {kind:'rebound',t:phase};
      jump = jumpAt(q,BOARD,rise,BOARD_JUMP);
    } else if (lost && id === play.stealerId && time >= .425 && time < .59) {
      anim = {kind:'steal',t:fraction(time,.425,.59)};
    } else if (s.charge && id === plan.screenGuard && time >= .493 && time < .79) {
      anim = {kind:'charge',t:fraction(time,.493,.79)};
    } else if (lost && !play.stealerId && !s.charge && id === plan.handler && time >= .53 && time < .79) {
      anim = {kind:'dive',t:fraction(time,.53,.79)};
    } else if (scorer && foul && time >= .51 && time < .70 && s.salt%3 === 0) {
      anim = {kind:'fall',t:fraction(time,.51,.70)};
    } else if (scorer && play.shotMade && time >= .84 && !s.count) {
      const night = s.three && likenessKey(id) === 'stephen curry';
      pose = 'celebrate';
      anim = {kind:night?'nightNight':'celebrate',t:fraction(time,.84,1)};
      if (!night) jump = Math.abs(Math.sin(anim.t*Math.PI*2))*6;
    } else if (scorer && !lost && !foul && play.shooterId && time >= .51 && time < (dunk?.84:.74)) {
      facing = 1;
      pose = 'shoot';
      // Reach the release frame as the ball leaves the hand. A dunk stays
      // attached until contact, a jumper holds the follow-through on descent.
      const release = dunk ? .649 : RELEASE;
      const poseAtRelease = kind === 'stepback' ? .71 : kind === 'fadeaway' || kind === 'floater' ? .54 : .43;
      const t = time <= release ? fraction(time,.51,release)*poseAtRelease
        : poseAtRelease + (1-poseAtRelease)*fraction(time,release,dunk?.84:.74);
      anim = {kind,t};
      jump = dunk ? 19*ease(fraction(q,.56,.65))*(1-ease(fraction(q,.753,.84)))
        : (s.three ? 15 : 13)*Math.sin(Math.PI*fraction(q,.515,.605));
    } else if (scorer && plan.miss && time >= .74 && time < .82) {
      anim = {kind:'land',t:fraction(time,.74,.82)};
    } else if (!defense && play.shotMade && !s.count && time >= .86 && (!gait || gait === 'walk')) {
      anim = {kind:'clap',t:fraction(time,.86,1)};
    } else if (id === plan.contest && play.shooterId && !lost && !foul && Math.abs(time-contestPeak)<rise*1.6 && (play.blockerId || entry.debug?.contest !== 'open')) {
      const block = play.blockerId === id;
      anim = {kind:block?'block':'contest',t:fraction(time,contestPeak-rise*1.6,contestPeak+rise*1.6)};
      jump = jumpAt(q,contestPeak,rise,block ? 19 : 11);
      pose = 'reach'; facing = -1;
    } else if (plan.miss && defense && time >= .727 && time < .889 && x > 808) {
      pose = 'boxout';
    } else if (passing) {
      pose = 'pass';
      facing = plan.at(passing.to,passing.end).x < x ? -1 : 1;
      anim = {kind:passing.kind,t:fraction(time,passing.start-.018,passing.start+.025)};
    } else if (receiving) {
      facing = plan.at(receiving.from,receiving.start).x < x ? -1 : 1;
      anim = {kind:'catch',t:fraction(time,receiving.end-.022,receiving.end+.017)};
    } else if (plan.screener === id && time >= plan.screenStart && time < plan.screenEnd && Math.hypot(vx,vy) < 24) {
      pose = 'screen';
    } else if (id === action.carrier) {
      facing = teamId === offense ? 1 : -1;
      pose = action.ball.z < CHEST ? 'dribble' : pose;
      if (move && id === plan.creator && time >= .39 && time < .475) anim = {kind:move,t:fraction(time,.39,.475)};
    }
    const onBall = defense && !!action.carrier && !line && time < .52 && Math.hypot(x-action.ball.x,y-action.ball.y)<72;
    const cycle = gait ? sampled.cycle : tick * .67;
    players.push({id,teamId,...plan.mirror({x,y}),pose,anim,gait,jump,cycle,momentum,
      stride:gait?Math.sin(cycle*2*Math.PI):0, onBall,vx:s.right?vx:-vx,vy,facing:s.right?facing:-facing});
  }
  return players;
}

function sample(s: Scene, progress: number): CourtFrame {
  const {plan,entry,play,count,share,right,fieldPoints,three} = s;
  const q = limit(progress/share);
  const cycle = count && progress >= share ? fraction(progress,share,1)*count : -1;
  const attempt = Math.min(count-1,Math.floor(cycle)), ft = cycle < 0 ? -1 : cycle-attempt;
  const a = action(s,q,attempt,ft);
  const players = cast(s,q,progress,a,ft);
  const mirrorBall = (b: CourtBall) => ({...b,...plan.mirror(b),spin:right?b.spin:-b.spin});
  const passer = play.assistId ?? (plan.creator !== plan.shooter ? plan.creator : undefined);
  const shooter = plan.shooter;
  const duo = play.shotMade && passer && passer !== shooter ? {key:[passer,shooter].sort().join('|'),passer,shooter} : undefined;
  const fieldResolved = !!play.shooterId && !s.foul && !s.lost && q >= (play.blockerId ? BLOCK : RIM);
  const throwsTaken = Math.min(count, Math.max(0, Math.floor(cycle + .25)));
  let throwsMade = 0;
  for (let i=0; i<throwsTaken; i++) if (s.outcomes[i]) throwsMade++;
  const pointsRevealed = (q >= RIM ? fieldPoints : 0) + throwsMade;
  const passing = plan.passes.find(p => q >= p.start && q < p.end);
  const focusId = a.carrier ?? passing?.from ?? (q >= .5 && !s.lost ? shooter : plan.handler);
  const start = plan.inbound ? plan.passes[0]?.end ?? 0 : 0;
  const stop = s.lost ? .62 : s.foul ? .50 : s.plan.miss ? BOARD : RIM;
  return {
    players,ball:mirrorBall(a.ball),phase:a.phase,carrier:a.carrier,hoop:plan.mirror(rim),net:a.net??0,rim:a.rim??0,
    callout:a.callout && {...a.callout,...plan.mirror(a.callout)},impact:a.impact && mirrorBall(a.impact),
    attackRight:right,offenseTeamId:entry.offenseTeamId,shotAttempt:attempt >= 0 ? attempt+1 : undefined,
    shotFrom:play.shooterId && !s.foul ? plan.mirror(s.shot) : undefined,duo,ballCuts:s.cuts,
    celebration:play.shotMade && three && q>.84 && attempt<0 && likenessKey(shooter)==='stephen curry'?'nightNight':undefined,
    flightTrail:a.flightTrail?.map(mirrorBall),pointsRevealed,clockProgress:fraction(q,start,stop),
    focusId,passing,fieldResolved,throwsTaken,throwsMade,
    shotClockStopped:q >= (s.lost || s.foul ? .50 : RELEASE) || q < start,
  };
}

/** All inputs come from the recorded log. Playback speed, pause, seek and replays
 * only choose a time on the same trajectory and never advance the game engine. */
export function courtFrame(entry: PossessionLogEntry, progress: number, homeId: string, awayId: string,
  regulationPeriods = 4, previous?: PossessionLogEntry): CourtFrame {
  return sample(sceneFor(entry,homeId,awayId,regulationPeriods,previous),limit(progress));
}
