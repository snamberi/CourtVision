import { describe, expect, it } from 'vitest';
import type { PossessionLogEntry } from '../simulation/boxscore';
import { bouncing, courtFrame } from '../simulation/courtMotion';
import { BOARD, RELEASE, RIM } from '../simulation/courtPlaybook';
import { simulateGame } from '../simulation/engine/game';
import { buildDemoTeam } from '../simulation/presets/samplePlayers';
import { DEFAULT_GAME_SETTINGS } from '../simulation/types';

const log = simulateGame({
  home: buildDemoTeam('H','Home'), away: buildDemoTeam('A','Away'),
  settings: {...DEFAULT_GAME_SETTINGS,seed:44,injuriesEnabled:false},
}).possessionLog;
const frame = (e:PossessionLogEntry,t:number,prev?:PossessionLogEntry) => courtFrame(e,t,'H','A',4,prev);
const shot = (shotType:string,made:boolean,quarter=1,clockSeconds=420):PossessionLogEntry => ({
  ...log[0], offenseTeamId:'H', quarter, clockSeconds, action:'pnr', durationSeconds:15,
  result:made?'MAKE':'MISS', ballHandlerId:log[0].onCourtHome[0],
  playback:{shooterId:log[0].onCourtHome[0], shotType, shotMade:made,
    rebounderId:made?undefined:log[0].onCourtAway[0]},
});

describe('Watch Mode ball motion',()=>{
  it('shortens both the height and hang time of each dead-ball bounce before settling',()=>{
    const ratio=Math.sqrt(.45), first=1/(1+ratio+ratio*ratio);
    expect(bouncing(0,10)).toBe(0);
    expect(bouncing(first*.5,10)).toBeCloseTo(10);
    expect(bouncing(first,10)).toBeCloseTo(0);
    expect(bouncing(first*(1+ratio*.5),10)).toBeCloseTo(4.5);
    expect(bouncing(1,10)).toBe(0);
  });

  it('keeps the ball and repeating seam angle continuous across contacts, including free throws',()=>{
    let worstGap = 0, worstSpin = 0;
    for (const [i,e] of log.entries()) {
      const cuts = frame(e,.5,log[i-1]).ballCuts!;
      for (const q of new Set(cuts)) {
        if (q<=0 || q>=1) continue;
        const a=frame(e,q-1e-6,log[i-1]).ball, b=frame(e,q+1e-6,log[i-1]).ball;
        worstGap=Math.max(worstGap,Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z));
        const turn=b.spin-a.spin;
        worstSpin=Math.max(worstSpin,Math.abs(turn-Math.round(turn/180)*180));
      }
    }
    expect(worstGap).toBeLessThan(.2);
    expect(worstSpin).toBeLessThan(.2);
  });

  it('drives the ball out in front, strikes the floor, and returns to the hands before the pass',()=>{
    const e=shot('aboveBreak3',true);
    const fs=Array.from({length:269},(_,i)=>frame(e,i/1000));
    const contacts=fs.filter((f,i)=>i && i<268 && f.ball.z<3.6
      && fs[i-1].ball.z>f.ball.z && fs[i+1].ball.z>=f.ball.z);
    expect(contacts.length).toBeGreaterThanOrEqual(4);
    for (const f of contacts) {
      const runner=f.players.find(p=>p.id===f.carrier)!;
      expect(f.ball.x-runner.x).toBeGreaterThan(10);
    }
    expect(fs[268].passing).toBeDefined();
    expect(fs[268].ball.z).toBe(11);
  });

  it('keeps a trail through contact and loses horizontal speed on a bounce pass',()=>{
    const i=log.findIndex((e,i)=>frame(e,.46,log[i-1]).phase==='Bounce pass');
    expect(i).toBeGreaterThanOrEqual(0);
    const f=(t:number)=>frame(log[i],t,log[i-1]);
    const bounce=f(.46).ballCuts!.find(q=>q>.427 && q<.497)!;
    const before=f(bounce-.001).ball, hit=f(bounce).ball, after=f(bounce+.001);
    expect(hit.z).toBeCloseTo(3);
    expect(before.z).toBeGreaterThan(hit.z);
    expect(after.ball.z).toBeGreaterThan(hit.z);
    expect(after.flightTrail).toHaveLength(3);
    expect(Math.hypot(after.ball.x-hit.x,after.ball.y-hit.y)).toBeLessThan(Math.hypot(before.x-hit.x,before.y-hit.y));
  });

  it('switches sides before lifting the ball for an overhead pass',()=>{
    let lifted=0;
    for(const [i,e] of log.slice(0,35).entries()){
      for(let k=2;k<=20;k++) {
        const f=frame(e,k*.0025,log[i-1]);
        if (!f.carrier || f.ball.z<16) continue;
        const passer=f.players.find(p=>p.id===f.carrier)!;
        expect(Math.abs(f.ball.x-passer.x)).toBeGreaterThan(7);
        lifted++;
      }
    }
    expect(lifted).toBeGreaterThan(0);
  });

  it('banks layups off the glass and carries downward velocity through the net at either basket',()=>{
    for (const quarter of [1,3]) {
      const contact=RELEASE+(RIM-RELEASE)*.68;
      const e=Array.from({length:12},(_,n)=>shot('layup',true,quarter,420+n)).find(play=>{
        const f=frame(play,contact);
        return (f.ball.x-f.hoop.x)*(f.attackRight?1:-1)>11;
      })!;
      expect(e).toBeDefined();
      const f=frame(e,contact), direction=f.attackRight?1:-1;
      for(const q of [contact-.01,contact+.01]) expect((f.ball.x-frame(e,q).ball.x)*direction).toBeGreaterThan(0);
      expect(frame(e,RIM).ball).toMatchObject({...f.hoop,z:34});
      expect(frame(e,RIM+.01).ball.z).toBeLessThan(30);
      expect(frame(e,1).ball.z).toBeCloseTo(3);
    }
  });

  it('uses the rim edge for a miss, then one arc into the recorded rebounder’s hands',()=>{
    const e=shot('pullUp3',false);
    const f=frame(e,RIM);
    expect(Math.hypot(f.ball.x-f.hoop.x,f.ball.y-f.hoop.y)).toBeGreaterThan(4);
    expect(frame(e,(RIM+BOARD)/2).ball.z).toBeGreaterThan(34);
    expect(frame(e,BOARD-.01).ball.z).toBeGreaterThan(frame(e,BOARD).ball.z);
    expect(frame(e,BOARD).carrier).toBe(e.playback!.rebounderId);
  });
});
