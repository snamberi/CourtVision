import type { PossessionLogEntry, PossessionPlayback } from './boxscore';
import type { CourtFrame, CourtPoint } from './courtMotion';
import { clamp, distance, mix, solveRoutes, type Route } from './courtTracks';
import { assignGuards, coveragePlanner, shotPressure } from './courtCoverage';

/** Times are fractions of the main play, excluding free throws. */
export const RELEASE = .56, BLOCK = .62, RIM = .76, BOARD = .89;
export const SETS = {
  pnr: 'Pick and roll', pop: 'Pick and pop', handoff: 'Dribble handoff', iso: 'Isolation',
  pindown: 'Pin-down screen', backdoor: 'Backdoor cut', roll: 'Screen and roll',
  post: 'Post-up', horns: 'Horns', transition: 'Push it', reset: 'Second chance',
};
type SetName = keyof typeof SETS;
export type Pass = { from: string; to: string; start: number; end: number; kind: 'chestPass' | 'overheadPass' | 'bouncePass'; phase: string };
const pick = (pool: string[], salt: number) => pool[salt % pool.length];
const rim = {x: 900, y: 310};
const offLine = [[839,-89],[839,89],[689,-127],[689,127]];
const defLine = [[880,-89],[880,89],[798,-89],[798,89],[666,0]];

/** Convert a recorded possession to deterministic routes. No simulation RNG or stats writes.
 * Work in a right-facing half-court. Mirroring happens only at the edge of the presentation. */
export function planCourt(entry: PossessionLogEntry, play: PossessionPlayback, prior: CourtFrame | undefined,
  homeId: string, awayId: string, right: boolean, salt: number, shot: CourtPoint, seconds: number) {
  const home = entry.offenseTeamId === homeId;
  const offense = home ? entry.onCourtHome : entry.onCourtAway;
  const defense = home ? entry.onCourtAway : entry.onCourtHome;
  const handler = offense.includes(entry.ballHandlerId) ? entry.ballHandlerId : offense[0];
  const shooter = play.shooterId && offense.includes(play.shooterId) ? play.shooterId : handler;
  const creator = [play.assistId, play.passerId].find(id => id && offense.includes(id)) ?? handler;
  const others = offense.filter(id => id !== creator && id !== shooter);
  const big = others[others.length - 1], cutter = others[0];
  const paired = shooter !== creator;
  const type = play.shotType ?? '', drive = ['rim','layup','dunk','close'].includes(type);
  const foul = entry.result === 'FOUL', lost = entry.result === 'TURNOVER', freeThrows = !!play.freeThrows?.attempted;
  const miss = !lost && !foul && !!play.shooterId && !play.shotMade;
  const fast = entry.action === 'transition' || (entry.durationSeconds != null && entry.durationSeconds < 6);
  const set: SetName = entry.secondChance ? 'reset' : fast || foul ? 'transition'
    : type === 'postShot' || type === 'hook' ? 'post'
    : !paired ? drive || entry.action === 'pnr' ? salt%4 === 0 ? 'iso' : 'pnr' : (['iso','pop','handoff'] as const)[salt%3]
    : drive ? salt%2 ? 'roll' : 'backdoor' : salt%2 ? 'horns' : 'pindown';

  const sign = shot.y < 310 ? -1 : shot.y > 310 ? 1 : salt%2 ? 1 : -1;
  const spot = (x: number, y: number): CourtPoint => ({x, y: 310 + y*sign});
  const mirror = (p: CourtPoint): CourtPoint => ({x: right ? p.x : 1000-p.x, y: p.y});
  const board = spot(826 + salt%24, 36 + salt%26);
  const deadBall = lost ? spot(940,155) : salt%3 ? spot(940,144) : spot(780,227);
  const screen = set === 'pindown' ? spot(799,121) : spot(671,12);
  const screener = set === 'roll' ? shooter : ['pnr','pop','pindown','horns'].includes(set) ? big : undefined;
  // Reach the spot and brake *before* switching to the planted screen sprite.
  const screenStart = .354, screenEnd = set === 'pindown' ? .435 : .412;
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
  const inbound = !!loose && prior?.offenseTeamId !== entry.offenseTeamId && (prior?.pointsRevealed ?? 0) > 0 && loose.x < 145;
  const nearest = (p: CourtPoint) => offense.filter(id => !inbound || id !== handler)
    .sort((a,b) => distance(start(a,offense.indexOf(a),true),p) - distance(start(b,offense.indexOf(b),true),p))[0];
  const first = loose ? nearest(loose) ?? handler : prior?.carrier ?? handler;
  const pickupGap = loose ? distance(start(first,offense.indexOf(first),true),loose) : 0;
  const pickup = !loose ? 0 : !inbound && pickupGap<=23 ? .002
    : clamp(pickupGap / (seconds * 155),.045,inbound ? .149 : .167);

  // Schedule real receivers. A recorded assist takes precedence over a different
  // ball handler who initiated the trip. Swing the ball only when there is time.
  const passes: Pass[] = [];
  const pass = (from: string, to: string, start: number, end: number, phase: string, kind: Pass['kind'] = 'chestPass') => {
    if (from && to && from !== to) passes.push({from,to,start,end,phase,kind});
  };
  const outlet = pickup + (inbound ? .043 : .025);
  if (first !== handler) pass(first,handler,outlet,outlet+.062,inbound?'Inbound':'Outlet pass','overheadPass');
  if (handler !== creator) pass(handler,creator,foul?.26:.29,foul?.298:.355,'Swing pass');
  else if (!foul && !fast && !entry.secondChance) {
    const wing = set === 'handoff' ? big : pick(others.filter(id => id !== screener),salt);
    pass(handler,wing,.268,.318,'Swing pass',salt%4 === 0 ? 'bouncePass' : 'chestPass');
    pass(wing,creator,.346,.389,'Swing pass');
  }
  if (paired) {
    const bounce = drive && type !== 'dunk' && salt%2 === 1;
    pass(creator,shooter,foul?.30:.427,foul?.39:.497,bounce?'Bounce pass':'Pass',bounce?'bouncePass':'chestPass');
  }

  const routes: Route[] = [];
  const guards=assignGuards(offense,defense,play.matchups);
  const screenGuard=guards.byPlayer.get(creator);
  const shooterGuard=guards.byPlayer.get(shooter);
  const helper=drive ? guards.byPlayer.get(big) : undefined;
  const contest=play.blockerId || (foul && play.foulerId) || shooterGuard;
  const pressure=shotPressure(entry.debug?.contest,!!play.blockerId);
  const double=entry.events.includes('Double team')?guards.byPlayer.get(offense.find(id=>id!==handler&&id!==shooter)??''):undefined;
  let cover:ReturnType<typeof coveragePlanner>;
  const off = offense.filter(id => id !== shooter);
  const other = others.filter(id => id !== big && id !== cutter);
  // Keep the shooter's corner and driving lane clear. An empty corner is
  // filled on a cut, but a shot from there sends that teammate to the wing.
  const cornerTaken = shot.x>757 && Math.abs(shot.y-310)>105;
  const corner = spot(868,194), weakCorner = spot(866,-191);
  const dunker = spot(drive?795:826,-76), weakWing = spot(666,-169);
  const goal = (id: string) => {
    if (id===shooter) return shot;
    if (id===creator) return spot(623,-112);
    if (id===cutter) return cornerTaken ? spot(651,141) : corner;
    if (id===big) return set==='pop' ? spot(631,-112) : dunker;
    if (id===other[0]) return weakCorner;
    return set==='pop' ? dunker : weakWing;
  };
  const returnPass = passes.find(p=>p.phase==='Swing pass' && p.to===creator && p.from!==handler);
  // Lane order is independent of where a replay started. On the next trip
  // the wing already nearest the sideline fans out instead of crossing four
  // teammates to get to a spot dictated by roster index.
  const lanes = [...offense].sort((a,b) => goal(a).y-goal(b).y);
  const laneY = (id:string) => 310 + (lanes.indexOf(id)-(lanes.length-1)/2)*82;
  const transitionLane = (id:string) => {
    if (id === handler) return spot(fast ? 549 : 473,-22);
    if (id === screener) return set === 'pindown' ? spot(584,78) : spot(526,57);
    const side = laneY(id);
    return { x: (id === shooter ? 587 : id === big ? 485 : 546) + (fast ? 34 : 0), y:side };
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
      const target = goal(id);
      if (id === first && loose) {
        add(pickup, {x:clamp(loose.x,78,922),y:clamp(loose.y,100,520)});
        r.anchors.push([pickup-.01,pickup+.004]);
        // Stay out of play until the pass is away. Make the follow-up route
        // yield to the planted inbounder even if the next play is a fast break.
        if (inbound) add(outlet-.009,{x:83,y:loose.y+sign*15},outlet+.013);
      }
      if (!entry.secondChance && initial.x < 525 && !(loose && id === first)) {
        const lane = transitionLane(id);
        const time = .192+.007*((i+salt)%4);
        add(time,mix(initial,lane,clamp((time*seconds*172)/Math.max(1,distance(initial,lane)),.18,1)));
      }
      if (id === shooter) {
        if (entry.secondChance || fast) {
          // Putbacks and breaks go directly into the gather. No retreat to a
          // scripted half-court set after the offensive board.
          const entrySpot = drive ? spot(entry.secondChance ? 824 : 730,57) : mix(shot,rim,.18);
          add(.315,mix(initial,entrySpot,entry.secondChance ? .82 : .89));
          add(.436,entrySpot);
        } else if (!paired) {
          add(.31,spot(610,-40));
          add(.39,spot(639,-9));
          const attack = drive ? spot(735,42) : {x:shot.x + (type === 'stepback' ? 53 : -43), y:shot.y - sign*32};
          add(.457,attack);
        } else if (set === 'roll') {
          add(.277,spot(633,61));
          add(.332,screen,screenEnd+.01);
          add(.455,spot(718,38));
        } else if (set === 'backdoor') {
          // Sell the catch on the wing, then plant and turn in behind the denial.
          add(.31,spot(757,145)); add(.388,spot(688,166)); add(.445,spot(777,123));
        } else if (set === 'pindown') {
          // Brush the planted screener's shoulder. Fade back to the corner
          // against a high chase, otherwise curl up toward the recorded catch.
          add(.31,spot(840,180));
          add(.392,spot(834,154));
          add(.432,cornerTaken ? spot(850,123) : spot(775,164));
        } else if (set === 'horns') {
          add(.338,spot(741,76)); add(.4,spot(765,57));
        }
        else add(.352,mix(initial,shot,.77));
        if (drive) add(.497,spot(entry.secondChance ? 840 : 805,40));
        const stopAt = foul ? .52 : drive ? RELEASE : .516;
        add(stopAt,shot,foul ? .555 : type === 'dunk' && freeThrows ? .788 : .668);
      } else if (id === creator) {
        if (fast || entry.secondChance) {
          add(.33,spot(entry.secondChance ? 756 : 611,-68));
          add(.435,spot(744,-57));
          add(.56,spot(790,-126));
        } else {
          add(.305,spot(626,-47));
          add(.382,spot(628,-5));
          // Turn the corner, deliver the pass and fill the empty slot
          // behind the action. Leave the roller a clear line to the rim.
          add(.427,spot(675,-37));
          add(.493,spot(690,-99));
          add(.559,target);
        }
      } else if (id === screener) {
        // Enter from the far shoulder so the guard's route to the pick
        // remains clear while the screener sets both feet.
        add(.266,set === 'pindown' ? spot(705,72) : spot(635,57));
        add(.332,screen,screenEnd+.01);
        add(.488,set === 'pop' ? spot(608,-50) : set === 'pindown' ? spot(851,29) : spot(732,-46));
        add(.565,target);
      } else if (id === big && set === 'handoff') {
        add(.315,spot(665,41)); add(.37,spot(675,20)); add(.557,spot(843,-74));
      } else {
        const strong = id===cutter;
        const weak = id===other[0];
        const wing = strong ? spot(675,149) : weak ? spot(761,-169) : spot(698,-105);
        const clears = set==='pindown' || set==='backdoor' || cornerTaken;
        const receive = strong && clears ? spot(609,120) : wing;
        if (returnPass?.from===id) {
          // Meet the swing pass with a hop stop. Don't drag the catch
          // through a second dribble before immediately returning the ball.
          add(.315,receive,returnPass.start);
        } else if (id===handler) {
          add(.29,spot(591,12));
          add(.37,receive);
        } else if (!entry.secondChance) {
          add(.306,wing);
        }
        if (entry.secondChance || fast) {
          // Fan out directly from a rebound or outlet. The trailer takes
          // the high slot while the wings stretch the baseline.
          add(.45,mix(r.keys[r.keys.length-1],target,.82));
        } else if (strong) {
          if (clears) {
            // Replace the baseline cutter after he has cleared the wing.
            add(.402,spot(619,166));
            add(.472,cornerTaken ? spot(611,108) : spot(736,192));
          } else if (drive || set==='post') {
            add(.42,spot(807,178));
            add(.49,spot(829,192));
          } else {
            // A decoy dive draws the low defender inside before flaring back out.
            add(.411,spot(793,82));
            add(.471,spot(840,112));
          }
        } else if (weak) {
          // Start to lift as the ball swings, then drift along the baseline
          // to give the driver a passing angle beyond the help defender.
          add(.396,spot(809,-185));
          add(.453,spot(768,-170));
        } else if (id===big || set==='pop') {
          add(.419,spot(781,-111)); add(.49,spot(847,-85));
        } else {
          add(.41,spot(606,-107)); add(.482,spot(626,-167));
        }
        add(.536+.007*((salt+i)%4),target);
      }
    } else {
      const assigned=guards.byDefender.get(id);
      // Re-evaluate the ball side as each pass is thrown. Keep the same
      // assignment through a screen, including the recovery to a pop.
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
      const retrieve = !play.stealerId && !attacking && i === 0;
      add(.96,steal ? spot(327,15) : retrieve ? spot(908,139) : spot((attacking?527:449)+31*(i%2), (i-2)*80));
    } else if (miss) {
      if (id === play.rebounderId) {
        add(.844,board,1);
      } else if (play.outOfBounds && i === 0 && (!attacking || id !== shooter)) {
        // Either team can retain a ball off hands. Finish the chase at the
        // actual boundary so the next inbound doesn't originate in midair.
        add(.975,mix(deadBall,rim,attacking ? .32 : .12));
      } else if (id === big || id === helper || id === shooterGuard || id === shooter || id === contest) {
        // A weak-side crasher and a staggered box-out leave the landing lane open.
        const slot = id === big ? spot(827,-60) : id === helper ? spot(879,-46)
          : id === shooterGuard ? spot(888,20) : id === shooter ? shot : spot(813,-16);
        add(.866,slot);
      } else add(.958,spot(attacking ? 559+32*(i%2) : 686+31*(i%2), (i-2)*78));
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
    }
    routes.push(r);
  }

  offense.forEach((id,i) => route(id,i,true));
  cover=coveragePlanner({offense:routes,passes,first,creator,handler,shooter,screen,screener,screenEnd,
    pindown:set==='pindown',contest,helper,double,drive,blocker:play.blockerId,stealer:play.stealerId,
    turnover:lost,shot,pressure,sign,seconds});
  defense.forEach((id,i) => route(id,i,false));
  const at = solveRoutes(routes,seconds);
  for (const p of passes) if (p.kind === 'chestPass' && distance(at(p.from,p.start),at(p.to,p.end)) > 292) p.kind = 'overheadPass';
  const teams = new Map(routes.map((r,i) => [r.id,i < offense.length ? entry.offenseTeamId : home ? awayId : homeId]));
  return {at,teams,shooter,handler,creator,first,passes,pickup,inbound,loose,mirror,spot,deadBall,set,screener,screenStart,screenEnd,contest,screenGuard,drive,fast,miss,
    guards:guards.byDefender,guardsForScreen:screener&&guards.byPlayer.get(screener),helper,double,pressure};
}
export type CourtPlan = ReturnType<typeof planCourt>;
