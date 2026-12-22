import type { PossessionLogEntry, PossessionPlayback } from './boxscore';
import type { CourtFrame, CourtPoint } from './courtMotion';
import { clamp, distance, mix, solveRoutes, type Route, type Waypoint } from './courtTracks';
import { assignGuards, coveragePlanner, screenDefense, shotPressure } from './courtCoverage';
import type { CourtProfiles } from './courtProfiles';
import { tactics, reboundPlan, replayCall } from './courtTactics';
import { attackRoutes } from './courtOffense';

/** Times are fractions of the main play, excluding free throws. */
export const RELEASE = .56, BLOCK = .62, RIM = .76, BOARD = .89;
export const SETS = {
  pnr: 'Pick and roll', pop: 'Pick and pop', handoff: 'Dribble handoff', iso: 'Isolation',
  pindown: 'Pin-down screen', backdoor: 'Backdoor cut', roll: 'Screen and roll',
  post: 'Post-up', horns: 'Horns', transition: 'Push it', reset: 'Second chance',
  flare: 'Flare screen', giveGo: 'Give and go', kick: 'Drive and kick', baseline: 'Baseline drive',
};
export type SetName = keyof typeof SETS;
export type Pass = { from: string; to: string; start: number; end: number; kind: 'chestPass' | 'overheadPass' | 'bouncePass'; phase: string };
const pick = (pool: string[], salt: number) => pool[salt % pool.length];
const rim = {x: 900, y: 310};
const offLine = [[839,-89],[839,89],[689,-127],[689,127]];
const defLine = [[880,-89],[880,89],[798,-89],[798,89],[666,0]];

/** Convert a recorded possession to deterministic routes. No simulation RNG or stats writes.
 * Work in a right-facing half-court. Mirroring happens only at the edge of the presentation. */
export function planCourt(entry: PossessionLogEntry, play: PossessionPlayback, prior: CourtFrame | undefined,
  homeId: string, awayId: string, right: boolean, salt: number, shot: CourtPoint, seconds: number,
  profiles?: CourtProfiles) {
  const home = entry.offenseTeamId === homeId;
  const offense = home ? entry.onCourtHome : entry.onCourtAway;
  const defense = home ? entry.onCourtAway : entry.onCourtHome;
  const handler = offense.includes(entry.ballHandlerId) ? entry.ballHandlerId : offense[0];
  const shooter = play.shooterId && offense.includes(play.shooterId) ? play.shooterId : handler;
  const creator = [play.assistId, play.passerId].find(id => id && offense.includes(id)) ?? handler;
  const paired = shooter !== creator;
  const type = play.shotType ?? '', drive = ['rim','layup','dunk','close'].includes(type);
  const foul = entry.result === 'FOUL', lost = entry.result === 'TURNOVER', freeThrows = !!play.freeThrows?.attempted;
  const miss = !lost && !foul && !!play.shooterId && !play.shotMade;
  const call=replayCall(entry);
  const fast = call === 'transition' || (entry.durationSeconds != null && entry.durationSeconds < 6);
  const sign = shot.y < 310 ? -1 : shot.y > 310 ? 1 : salt%2 ? 1 : -1;
  const spot = (x: number, y: number): CourtPoint => ({x, y: 310 + y*sign});
  const mirror = (p: CourtPoint): CourtPoint => ({x: right ? p.x : 1000-p.x, y: p.y});
  const trip={entry,profiles,offense,shooter,creator,drive,fast,call,type,salt,shot,spot};
  const scheme=tactics(trip);
  const {set,formation,big,others,postPlayer,screener,screen,roll,goal}=scheme;
  const board=spot((play.blockerId?762:distance(shot,rim)>222?795:823)+salt%29, (32+salt%37)*(salt%3===0?-1:1));
  const boxout=reboundPlan(trip,big,board);
  const deadBall = lost ? spot(940,155) : salt%3 ? spot(940,144) : spot(780,227);
  const offScreen=set==='pindown'||set==='flare';
  // Reach the spot and brake *before* switching to the planted screen sprite.
  const screenStart=.354, screenEnd=offScreen?.426:.412;
  const positions = new Map(prior?.players.map(a => [a.id, mirror(a)]));
  const start = (id: string, i: number, off: boolean) => {
    const prev = positions.get(id);
    if (prev) return prev;
    if (prior) return mirror({x: off === home ? 514+i*34 : 476-i*34, y: 100});
    const x = [470,420,420,366,366][i%5];
    return spot(off ? x : 1000-x, [0,-102,102,-43,43][i%5]);
  };

  // Return the ball to its actual rebounder or stealer. On a change of lineup,
  // the nearest remaining teammate picks it up instead of a pass from an empty spot.
  const loose = prior && (!prior.carrier || !offense.includes(prior.carrier)) ? mirror(prior.ball) : undefined;
  const afterMake=!!loose && prior?.offenseTeamId !== entry.offenseTeamId && (prior?.pointsRevealed ?? 0) > 0 && loose.x < 145;
  const out=loose && (loose.x<78||loose.x>922||loose.y<100||loose.y>520);
  const inbound = afterMake||!!out;
  const nearest = (p: CourtPoint) => {
    const cost=(id:string)=>{
      const gap=distance(start(id,offense.indexOf(id),true),p);
      // A trailer can take the ball out without stranding the finisher
      // under the wrong basket, particularly on a short transition.
      return gap+(inbound && id===shooter ? 92 : 0);
    };
    return offense.filter(id=>!inbound||id!==handler).sort((a,b)=>cost(a)-cost(b))[0];
  };
  const first = loose ? nearest(loose) ?? handler : prior?.carrier ?? handler;
  const pickupGap = loose ? distance(start(first,offense.indexOf(first),true),loose) : 0;
  let pickup = !loose ? 0 : !inbound && pickupGap<=23 ? .002
    : clamp(pickupGap / (seconds * 155),.045,inbound ? .149 : .167);

  // Schedule real receivers. A recorded assist takes precedence over a different
  // ball handler who initiated the trip. Swing the ball only when there is time.
  const passes: Pass[] = [];
  const pass = (from: string, to: string, start: number, end: number, phase: string, kind: Pass['kind'] = 'chestPass') => {
    if (from && to && from !== to) passes.push({from,to,start,end,phase,kind});
  };
  const outlet = pickup + (inbound ? clamp(.395/seconds,.043,.061) : .025);
  const caught = Math.min(outlet+.062,foul?.249:.257);
  if (first !== handler) pass(first,handler,outlet,caught,inbound?'Inbound':'Outlet pass','overheadPass');
  if (handler !== creator) pass(handler,creator,foul?.26:.29,foul?.298:.355,'Swing pass');
  else if (!foul && !fast && !entry.secondChance) {
    const swing=others.filter(id=>id!==screener);
    const wing=set==='handoff'?big:set==='giveGo'?shooter:swing.length?pick(swing,salt):undefined;
    if(wing){
      const handoff=set==='handoff';
      // Catch, sweep through, and give the ball back at arm's length.
      pass(handler,wing,.268,.318,'Swing pass',salt%4 === 0 ? 'bouncePass' : 'chestPass');
      pass(wing,creator,handoff?.368:.346,handoff?.388:.383,handoff?'Dribble handoff':'Swing pass');
    }
  }
  if (paired) {
    const bounce = drive && type !== 'dunk' && salt%2 === 1;
    pass(creator,shooter,foul?.30:.427,foul?.39:.497,bounce?'Bounce pass':'Pass',bounce?'bouncePass':'chestPass');
  }

  const routes: Route[] = [];
  const guards=assignGuards(offense,defense,play.matchups);
  const usesScreen=offScreen?shooter:creator;
  const screenGuard=guards.byPlayer.get(usesScreen);
  const {coverage,assignment}=screenDefense(guards.byDefender,profiles,usesScreen,screener,offScreen,drive,salt,screenEnd);
  const shooterGuard=guards.byPlayer.get(shooter);
  const helper=drive && big ? guards.byPlayer.get(big) : undefined;
  const contest=play.blockerId || (foul && play.foulerId) || shooterGuard;
  const pressure=shotPressure(entry.debug?.contest,!!play.blockerId);
  const double=entry.events.includes('Double team')?guards.byPlayer.get(offense.find(id=>id!==handler&&id!==shooter)??''):undefined;
  let cover:ReturnType<typeof coveragePlanner>;
  const off = offense.filter(id => id !== shooter);
  const returnPass = passes.find(p=>p.phase==='Swing pass' && p.to===creator && p.from!==handler);
  const attack=attackRoutes(trip,scheme,{sign,screenEnd,release:RELEASE,handler,freeThrows,returnPass});
  // Lane order is independent of where a replay started. On the next trip
  // the wing already nearest the sideline fans out instead of crossing four
  // teammates to get to a spot dictated by roster index.
  const lanes = [...offense].sort((a,b) => goal(a).y-goal(b).y);
  const laneY = (id:string) => 310 + (lanes.indexOf(id)-(lanes.length-1)/2)*82;
  const transitionLane = (id:string) => {
    if (id === handler) return spot(fast ? 560 : 473,-22);
    if (id === screener) return offScreen ? spot(584,78) : spot(526,57);
    const side = laneY(id);
    const lead=(profiles?.get(id)?.speed??.5)*67;
    return { x:(id===shooter?561:id===big?443:510)+lead+(fast?43:0), y:side };
  };

  function route(id: string, i: number, attacking: boolean) {
    const initial = start(id,i,attacking);
    const r: Route = {id, keys: [{...initial,t:0}], anchors: [], defense: !attacking};
    const add = (t: number, p: CourtPoint, until?: number) => {
      r.keys.push({x:p.x,y:p.y,t});
      if (until != null) {
        r.keys.push({x:p.x,y:p.y,t:until});
        r.anchors.push([t,until]);
      }
    };
    if (attacking) {
      // Split the lanes relative to the actual receiving spots instead of lineup order.
      let plant:Waypoint|undefined;
      if (id === first && loose) {
        add(pickup, {x:clamp(loose.x,78,922),y:clamp(loose.y,100,520)});
        r.anchors.push([pickup-.01,pickup+.004]);
        // Stay out of play until the pass is away. Make the follow-up route
        // yield to the planted inbounder even if the next play is a fast break.
        if (inbound) add(outlet-.009,afterMake?{x:82,y:loose.y+sign*15}:
          {x:clamp(loose.x,79,921),y:clamp(loose.y,101,519)},outlet+.013);
        plant=r.keys[r.keys.length-1];
      }
      // Meet the first pass in the backcourt. The safety curls toward
      // the inbounder instead of already being halfway to the other rim.
      if(id===handler && first!==handler && !entry.secondChance){
        const launch=loose??positions.get(first);
        if(launch && launch.x<360){
          const guardY=launch.y<310?389:231;
          const receive={x:clamp(launch.x+(fast?195:113),156,443),y:guardY};
          add(caught,mix(initial,receive,clamp(caught*seconds*166/Math.max(1,distance(initial,receive)))));
        }
      }
      if (!entry.secondChance && initial.x < 525 && !(loose && id === first)) {
        const lane = transitionLane(id);
        const time = .191+.008*((i+salt)%4);
        const last=r.keys[r.keys.length-1];
        if(last.t<time-.035) {
          const pace=(fast?181:144)+44*(profiles?.get(id)?.speed??.5);
          add(time,mix(last,lane,clamp(((time-last.t)*seconds*pace)/Math.max(1,distance(last,lane)),.18,1)));
        }
      }
      attack(r,i,add);
      if(plant){
        // The inbounder has to hold the floor until release. A sprint
        // towards a scripted spacing spot must not drag him off the line
        // before he's even picked up the ball. Limit subsequent goals to
        // the ground he can cover after releasing the pass.
        const pace=162+45*(profiles?.get(id)?.speed??.5);
        for(const key of r.keys){
          if(key.t<=plant.t || (!foul && key.t>=.5)) continue;
          const travel=(key.t-plant.t)*seconds*pace;
          const gap=distance(plant,key);
          if(gap>travel)Object.assign(key,mix(plant,key,travel/gap));
        }
      }
    } else {
      const assigned=guards.byDefender.get(id);
      // Follow the ball side during a pick and recover to the logged
      // assignment in time for the recorded attempt.
      for(const t of [.144,.213,.258,.292,.318,.34,.363,.388,.412,.438,.46,.484,.506,.528,.55,RELEASE,.585,.61,BLOCK,.643,.667]) {
        if(lost&&t>.51)break;
        if(foul&&t>.55)break;
        add(t,cover(id,assigned,t));
      }
      if(!lost&&!foul&&id===contest&&pressure>0) {
        r.anchors.push(play.blockerId?[.604,.635]:[.547,.583]);
      }
    }

    if (freeThrows) {
      const lane = attacking ? offLine[off.indexOf(id)%4] : defLine[i%5];
      add(1, id === shooter ? spot(758,0) : spot(lane[0],lane[1]));
    } else if (lost) {
      const steal = id === play.stealerId;
      // For a dead-ball turnover the nearest defender goes to the ball.
      // Otherwise the next play would start with a sprint from midcourt.
      const retrieve = !play.stealerId && !attacking && i < 2;
      add(.96,steal ? spot(327,15) : retrieve ? i===0 ? spot(908,139) : spot(886,95)
        : spot((attacking?527:449)+31*(i%2), (i-2)*80));
    } else if (miss) {
      const mark=attacking?id:guards.byDefender.get(id);
      const origin=r.keys[r.keys.length-1];
      const contestBoard=mark && boxout(mark,attacking,origin);
      if (id === play.rebounderId) {
        // Release the seal on the way up and beat the bounce to its
        // landing zone. Keep both feet under the catch and the landing.
        add(.743,mix(origin,board,.52));
        add(.851,board,.942);
        add(1,mix(board,attacking?rim:spot(board.x-63,18),.26));
      } else if (play.outOfBounds && (attacking ? id===off[0] || id===off[1] : i < 2)) {
        // Either team can retain a ball off hands. Finish the chase at the
        // actual boundary so the next inbound doesn't originate in midair.
        const chase=mix(deadBall,rim,attacking ? .32 : i===1 ? .52 : .12);
        if(attacking && id===off[1])chase.x-=58;
        add(.975,chase);
      } else if(contestBoard){
        add(.752,contestBoard.start);
        // Yield the last half-step to the jumper, whose catch is anchored.
        add(.861,contestBoard.end);
        const released=attacking?spot(772,-57):spot(756,83);
        add(1,mix(contestBoard.end,released,.22));
      } else {
        // Perimeter players track the flight, then one safety drops
        // while wings widen for either a second chance or the outlet.
        const y=mark?laneY(mark):310+(i-(defense.length-1)/2)*76;
        const next={x:(attacking ? 535 : 647)+37*(i%3),y};
        add(.756+.008*((i+salt)%3),mix(origin,rim,.095));
        add(1,next);
      }
    } else if (play.shotMade) {
      if (attacking && id === shooter) add(1,shot);
      else if (!attacking && i === 0) add(.97,spot(898,-44));
      else if (!attacking && i === 1) add(.97,spot(832,45));
      else {
        const lane = attacking ? id : guards.byDefender.get(id)??offense[i];
        // A short-handed team may not have a corresponding matchup for
        // every defender. Give the whole defense independent recovery lanes.
        const y = !attacking && defense.length!==offense.length ? 310+(i-(defense.length-1)/2)*82 : laneY(lane);
        const retreat = {x:(attacking ? 537 : 643)+39*(i%2), y};
        const turn = .756+.012*((i+salt)%4);
        add(turn, mix(r.keys[r.keys.length-1],retreat,.18));
        add(1,retreat);
      }
    } else if(foul){
      // Non-shooting foul with possession retained. The final locations
      // must be independent of how far back a viewer sought into the log.
      add(1,id===shooter?shot:spot((attacking?623:746)+43*(i%2),(i-2)*72));
    }
    routes.push(r);
  }

  offense.forEach((id,i) => route(id,i,true));
  cover=coveragePlanner({offense:routes,passes,first,creator,handler,shooter,screen,screener,screenEnd,
    pindown:offScreen,contest,helper,double,drive,blocker:play.blockerId,stealer:play.stealerId,
    turnover:lost,shot,pressure,sign,seconds,profiles,coverage,assignment,postPlayer});
  defense.forEach((id,i) => route(id,i,false));
  const at = solveRoutes(routes,seconds,profiles);
  // A crowded sideline can delay the last step by a few frames. Wait for
  // the actual planted foot to be within reach before lifting the ball.
  // Leave enough room for the gather before the scheduled overhead pass.
  if(inbound && loose){
    let gap=distance(at(first,pickup),loose);
    const start=pickup, window=outlet-start-.024;
    for(let i=1;gap>23 && i<=8;i++){
      const t=start+window*i/8;
      const next=distance(at(first,t),loose);
      if(next<gap){pickup=t;gap=next;}
    }
  }
  // A short trip followed by several free throws can compress the inbound
  // to a fraction of a second. Use spare time before the next pass to keep
  // a long throw readable. The passer must still be planted and the next
  // receiver must still have time to gather.
  const opening=passes[0];
  if(opening && opening.from===first && opening.to===handler && opening.kind==='overheadPass'){
    const launch=at(first,opening.start);
    const latest=Math.min(.282,(passes[1]?.start??.32)-.017);
    for(let n=0;n<2;n++){
      const required=distance(launch,at(handler,opening.end))/(seconds*570);
      const need=required-(opening.end-opening.start);
      if(need<=0)break;
      opening.end=Math.max(opening.end,Math.min(latest,opening.end+need));
      if(inbound)opening.start=Math.max(pickup+.027,Math.min(opening.start,opening.end-required));
    }
  }
  for (const p of passes) if (p.kind === 'chestPass' && distance(at(p.from,p.start),at(p.to,p.end)) > 292) p.kind = 'overheadPass';
  const teams = new Map(routes.map((r,i) => [r.id,i < offense.length ? entry.offenseTeamId : home ? awayId : homeId]));
  return {at,teams,shooter,handler,creator,first,passes,pickup,inbound,loose,mirror,spot,deadBall,set,screener,screenStart,screenEnd,contest,screenGuard,drive,fast,miss,
    guards:guards.byDefender,guardsForScreen:screener&&guards.byPlayer.get(screener),helper,double,pressure,
    assignment,coverage,screen,screenFacing:offScreen?1:-1,formation,postPlayer,roll};
}
export type CourtPlan = ReturnType<typeof planCourt>;
