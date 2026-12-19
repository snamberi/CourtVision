import type { PossessionLogEntry, PossessionPlayback } from './boxscore';
import type { CourtFrame, CourtPoint } from './courtMotion';
import { clamp, distance, follow, mix, solveRoutes, type Route } from './courtTracks';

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
  const screen = set === 'pindown' ? spot(799,121) : spot(671,12);
  const screener = set === 'roll' ? shooter : ['pnr','pop','pindown','horns'].includes(set) ? big : undefined;
  const screenEnd = set === 'pindown' ? .435 : .412;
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
  const pickup = loose ? clamp(distance(start(first,offense.indexOf(first),true),loose) / (seconds * 180), .045, .14) : 0;

  // Schedule real receivers. A recorded assist takes precedence over a different
  // ball handler who initiated the trip. Swing the ball only when there is time.
  const passes: Pass[] = [];
  const pass = (from: string, to: string, start: number, end: number, phase: string, kind: Pass['kind'] = 'chestPass') => {
    if (from && to && from !== to) passes.push({from,to,start,end,phase,kind});
  };
  const outlet = pickup + (inbound ? .043 : .025);
  if (first !== handler) pass(first,handler,outlet,outlet+.062,inbound?'Inbound':'Outlet pass','overheadPass');
  if (handler !== creator) pass(handler,creator,.29,.355,'Swing pass');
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
  const screenGuard = defense[offense.indexOf(creator)];
  const shooterGuard = defense[offense.indexOf(shooter)];
  const helper = drive ? defense.find((id,i) => offense[i] === big && id !== shooterGuard) : undefined;
  const contest = play.blockerId || (foul && play.foulerId) || shooterGuard;
  const off = offense.filter(id => id !== shooter);
  const other = others.filter(id => id !== big && id !== cutter);
  const clear = [spot(866,-197), spot(693,-154), spot(864,195), spot(674,146)];
  const goal = (id: string) => id === shooter ? shot : id === creator ? spot(675,22)
    : id === big ? spot(844,-68) : id === cutter ? spot(678,153) : clear[other.indexOf(id)%clear.length] ?? clear[0];

  function route(id: string, i: number, attacking: boolean) {
    const initial = start(id,i,attacking);
    const r: Route = {id, keys: [{...initial,t:0}], anchors: []};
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
        r.anchors.push([pickup-.01,pickup+.02]);
        if (inbound) add(outlet,spot(78,-48));
      }
      if (!entry.secondChance && initial.x < 525 && !(loose && id === first)) {
        const lane = id === handler ? spot(481,-40) : {x:548 + 31*(i%2), y:target.y};
        add(.204,mix(initial,lane,clamp((.204*seconds*173)/Math.max(1,distance(initial,lane)),.18,1)));
      }
      if (id === shooter) {
        if (!paired) {
          add(.31,spot(610,-40));
          add(.39,spot(639,-9));
          const attack = drive ? spot(735,42) : {x:shot.x + (type === 'stepback' ? 53 : -43), y:shot.y - sign*32};
          add(.457,attack);
        } else if (set === 'roll') add(.358,screen,screenEnd);
        else if (set === 'backdoor') { add(.31,spot(703,172)); add(.395,spot(730,151)); }
        else if (set === 'pindown') { add(.31,spot(861,181)); add(.397,spot(830,166)); }
        else if (set === 'horns') add(.357,spot(747,81));
        else add(.352,mix(initial,shot,.77));
        if (drive) add(.505,spot(805,40));
        const stopAt = foul ? .52 : drive ? RELEASE : .535;
        add(stopAt,shot,foul ? .555 : type === 'dunk' && freeThrows ? .788 : .668);
      } else if (id === creator) {
        add(.305,spot(626,-47));
        add(.382,spot(628,-5));
        add(.459,spot(697,51));
        add(.559,spot(647,96));
      } else if (id === screener) {
        add(.302,set === 'pindown' ? spot(801,47) : spot(737,-69));
        add(.358,screen,screenEnd);
        add(.565,set === 'pop' ? spot(648,-135) : spot(846,-64));
      } else if (id === big && set === 'handoff') {
        add(.315,spot(665,41)); add(.37,spot(675,20)); add(.557,spot(843,-74));
      } else if (id === cutter && !drive && set !== 'post') {
        add(.306,spot(707,165)); add(.417,spot(853,62)); add(.573,spot(850,-176));
      } else {
        // Lift out of the corner or fill behind a drive, never wander through the handler.
        const corner = id === big && drive ? spot(848,-163) : target;
        add(.31,mix(spot(707,(corner.y-310)*sign),corner,.4));
        add(.547,corner);
      }
    } else {
      const man = routes[i%Math.max(1,offense.length)], guarded = man?.id;
      // Read the receiver with a short reaction delay. Weak-side defenders show
      // help in the lane. Follow the real contest level on the final closeout.
      const mark = (t: number) => {
        const player = man ? follow(man.keys,t-.013) : spot(735,0);
        const gap = guarded === handler ? 44 : 55;
        return mix(player,rim,gap/Math.max(65,distance(player,rim)));
      };
      add(.23,mix(initial,mark(.26),.8));
      add(.307,mark(.324));
      if (id === screenGuard && screener && set !== 'pindown') {
        add(.37,spot(663,-49)); add(.421,spot(721,-26));
      } else {
        const shadow = mark(.391);
        const help = guarded !== creator && guarded !== shooter;
        add(.384,help ? mix(shadow,spot(815,0),.19) : shadow);
      }
      if (lost && id === play.stealerId) {
        add(.49,spot(shot.x+34,(shot.y-310)*sign));
      } else if (id === contest) {
        const gap = play.blockerId || foul ? 31 : entry.debug?.contest === 'open' ? 87 : entry.debug?.contest === 'light' ? 59 : 39;
        const close = drive ? spot(892,-33) : mix(shot,rim,gap/Math.max(45,distance(shot,rim)));
        add(.537,close);
        if (play.blockerId) add(BLOCK,mix(shot,rim,.27));
        else if (!foul) add(.644,close);
      } else if (id === helper || (entry.events.includes('Double team') && i === (offense.indexOf(shooter)+1)%5)) {
        add(.53,drive ? spot(825,-16) : {x:shot.x+37,y:shot.y+sign*54});
      } else add(.551,mark(.551));
    }

    if (freeThrows) {
      const lane = attacking ? offLine[off.indexOf(id)%4] : defLine[i%5];
      add(1, id === shooter ? spot(758,0) : spot(lane[0],lane[1]));
    } else if (lost) {
      const steal = id === play.stealerId;
      add(.96,steal ? spot(327,15) : spot((attacking?527:449)+31*(i%2), (i-2)*80));
    } else if (miss) {
      if (id === play.rebounderId) {
        add(.844,board,1);
      } else if (id === big || id === helper || id === shooterGuard || id === shooter || id === contest) {
        // A weak-side crasher and a staggered box-out leave the landing lane open.
        const slot = id === big ? spot(827,-60) : id === helper ? spot(879,-46)
          : id === shooterGuard ? spot(888,20) : id === shooter ? shot : spot(813,-16);
        add(.866,slot);
      } else add(.958,spot(attacking ? 559+32*(i%2) : 686+31*(i%2), (i-2)*78));
    } else if (play.shotMade) {
      if (attacking && id === shooter) add(1,shot);
      else if (!attacking && i === 0) add(.97,spot(898,-44));
      else {
        const retreat = spot((attacking ? 517 : 620)+45*(i%2),(i-2)*79);
        add(.8, mix(r.keys[r.keys.length-1],retreat,.14));
        add(1,retreat);
      }
    }
    routes.push(r);
  }

  offense.forEach((id,i) => route(id,i,true));
  defense.forEach((id,i) => route(id,i,false));
  const at = solveRoutes(routes,seconds);
  for (const p of passes) if (p.kind === 'chestPass' && distance(at(p.from,p.start),at(p.to,p.end)) > 292) p.kind = 'overheadPass';
  const teams = new Map(routes.map((r,i) => [r.id,i < offense.length ? entry.offenseTeamId : home ? awayId : homeId]));
  return {at,teams,shooter,handler,creator,first,passes,pickup,inbound,loose,mirror,spot,set,screener,screenEnd,contest,screenGuard,drive,fast,miss};
}
export type CourtPlan = ReturnType<typeof planCourt>;
