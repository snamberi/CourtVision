import { describe, it, expect } from 'vitest';
import { DEFAULT_GAME_SETTINGS } from '../simulation/types';
import { buildDemoTeam } from '../simulation/presets/samplePlayers';
import { simulateGame } from '../simulation/engine/game';
import { courtFrame, courtShot, type CourtFrame } from '../simulation/courtMotion';
import { RELEASE, RIM } from '../simulation/courtPlaybook';
import { advanceCursor, broadcastClocks, broadcastScore, playProgress, sampleSegment, watchTimeline } from '../visuals/watchTimeline';
import { cameraView, trackCamera, MAX_ZOOM, DEPTH, type CameraPosition } from '../visuals/watchCamera';
import { ballHeight } from '../visuals/courtPresentation';

const home = buildDemoTeam('H', 'Home'), away = buildDemoTeam('A', 'Away');
const game = simulateGame({home, away, settings:{...DEFAULT_GAME_SETTINGS,seed:37,injuriesEnabled:false}});
const log = game.possessionLog;
const get = (i:number, p:number) => courtFrame(log[i],p,'H','A',4,log[i-1]);

describe('replay timeline', () => {
  it('uses the same flight clock in the game and exported clips, preserving stops and free throws',()=>{
    const segments=watchTimeline(log);
    let shots=0;
    for(const s of segments){
      const live=s.duration-s.stoppage;
      expect(playProgress(s,0)).toBe(0);
      expect(playProgress(s,1)).toBe(1);
      const f=s.flight;
      if(!f)continue;
      shots++;
      expect(f.arc).toBeLessThanOrEqual(1370);
      expect(playProgress(s,f.release/live)).toBeCloseTo(RELEASE*f.main/f.nominal);
      expect(playProgress(s,(f.release+f.arc)/live)).toBeCloseTo(RIM*f.main/f.nominal);
      let previous=0;
      for(let k=1;k<=32;k++) {
        const cursor=(s.stoppage+k*live/32)/s.duration;
        const progress=sampleSegment(s,cursor).progress;
        expect(progress).toBeCloseTo(playProgress(s,k/32));
        expect(progress).toBeGreaterThan(previous);
        previous=progress;
      }
    }
    expect(shots).toBeGreaterThan(50);
  });
  it('keeps high arcs and both corners in frame at maximum zoom', () => {
    const corner=log.findIndex(e=>e.playback?.shotType==='corner3');
    expect(corner).toBeGreaterThanOrEqual(0);
    for(const mode of ['broadcast','follow'] as const){
      let last:CameraPosition|undefined;
      for(const i of [0,1,corner,corner+1])for(let t=0;t<=100;t++){
        const f=get(i,t/100);
        last=trackCamera(f,mode,MAX_ZOOM,(i*101+t)*100,last);
        const [x,y,w,h]=cameraView(last).split(' ').map(Number);
        const cy=f.ball.y*DEPTH-ballHeight(f.ball.z);
        expect(f.ball.x).toBeGreaterThan(x+6);
        expect(f.ball.x).toBeLessThan(x+w-6);
        expect(cy).toBeGreaterThan(y+6);
        expect(cy).toBeLessThan(y+h-6);
      }
    }
  });
  it('plays an entire overtime game without changing outcomes, lineups, shots or possession boundaries', () => {
    const before = JSON.stringify(game);
    expect(log.at(-1)!.quarter).toBeGreaterThan(4);
    let previous: CourtFrame | undefined;
    let boards=0, shots=0, throws=0;
    for (const [i,e] of log.entries()) {
      const start = get(i,0), end = get(i,1);
      const score = broadcastScore(game,i,end,false);
      expect(score).toEqual({home:e.homeScoreAfter,away:e.awayScoreAfter});
      if (previous && e.quarter===log[i-1].quarter) {
        for (const a of start.players) {
          const b=previous.players.find(p=>p.id===a.id);
          if (b) expect(Math.hypot(a.x-b.x,a.y-b.y)).toBeLessThan(.1);
        }
        expect(Math.hypot(start.ball.x-previous.ball.x,start.ball.y-previous.ball.y)).toBeLessThan(.1);
      }
      if (e.quarter>4) {
        expect(broadcastClocks(game,i,start,0,false).clock).toContain('OT');
        expect(end.attackRight).toBe(e.offenseTeamId==='A');
      }
      const spot = courtShot(e,'H');
      if (spot) {
        const shot = get(i, RELEASE * (e.playback?.freeThrows ? .72 : 1));
        const shooter = shot.players.find(p=>p.id===e.playback?.shooterId)!;
        expect(Math.hypot(shooter.x-spot.x,shooter.y-spot.y)).toBeLessThan(40);
        expect(shot.pointsRevealed).toBe(0);
        shots++;
      }
      if (e.playback?.freeThrows) {
        expect(end.throwsTaken).toBe(e.playback.freeThrows.attempted);
        expect(end.throwsMade).toBe(e.playback.freeThrows.made);
        expect(broadcastClocks(game,i,end,1,false).shotClock).toBeUndefined();
        throws++;
      } else if (e.playback?.rebounderId) {
        expect(end.carrier).toBe(e.playback.rebounderId);
        boards++;
      }
      previous=end;
    }
    expect(Math.min(shots,boards,throws)).toBeGreaterThan(0);
    expect(broadcastScore(game,log.length-1,previous!,true)).toEqual({home:game.homeScore,away:game.awayScore});
    expect(JSON.stringify(game)).toBe(before);
  });

  it('holds the clock for real substitutions and timeouts and hides future scoring', () => {
    const first = log[0];
    const second = {...log[1],onCourtHome:['New player',...first.onCourtHome.slice(1)],events:['H timeout']};
    const [a,b] = watchTimeline([first,second]);
    expect(a.stoppage).toBe(0);
    expect(b.change).toMatchObject({timeout:'H',entering:['New player'],leaving:[first.onCourtHome[0]]});
    expect(sampleSegment(b,b.stoppage*.5/b.duration).progress).toBe(0);
    expect(sampleSegment(b,.75).cutaway).toBeUndefined();
    const idx=log.findIndex(e=>e.result==='MAKE');
    expect(broadcastScore(game,idx,get(idx,.7),false)).toEqual(broadcastScore(game,idx,get(idx,0),false));
    expect(broadcastScore(game,idx,get(idx,.81),false)).toEqual({home:log[idx].homeScoreAfter,away:log[idx].awayScoreAfter});
    const secondChance = log.findIndex(e=>e.secondChance && e.clockSeconds>24);
    expect(broadcastClocks(game,secondChance,get(secondChance,0),0,false).shotClock).toBe(14);
  });

  it('steps all playback speeds across stoppages and finishes at the identical logged play', () => {
    const segments=watchTimeline(log);
    const runtime=segments.reduce((n,s)=>n+s.duration,0);
    for (const speed of [.5,1,2,4,8]) {
      let cursor=0;
      const step=17*speed;
      const count=Math.floor(runtime*.57/step);
      for(let i=0;i<count;i++) cursor=advanceCursor(segments,cursor,step);
      expect(sampleSegment(segments[Math.floor(cursor)],cursor%1).elapsed).toBeCloseTo(count*step,2);
      for(let i=count;i<=Math.ceil(runtime/step);i++) cursor=advanceCursor(segments,cursor,step);
      expect(cursor).toBe(log.length);
    }
  });

  it('keeps the ball and attacking hoop framed in either direction without frame-count-dependent drift', () => {
    const a=get(0,.4);
    const begin=trackCamera(a,'broadcast',1,0);
    const target = {...a, ball:{...a.ball,x:610}, hoop:{x:900,y:310}, attackRight:true};
    const advance=(fps:number)=>{
      let cam=begin;
      for(let i=1;i<=fps;i++) cam=trackCamera(target,'broadcast',1,1000*i/fps,cam);
      return cam.x;
    };
    expect(Math.abs(advance(30)-advance(120))).toBeLessThan(2);
    let camera: CameraPosition | undefined;
    for (let i=0;i<12;i++) for (let t=0;t<=100;t+=2) {
      const f=get(i,t/100);
      camera=trackCamera(f,'follow',1.25,(i*100+t)*100,camera);
      const [left,top,w,h]=cameraView(camera).split(' ').map(Number);
      expect(Math.abs(camera.x-f.ball.x)).toBeLessThan(w/2-24);
      if (t>=54 && t<=84 && f.shotFrom && !f.shotAttempt) {
        expect(f.hoop.x).toBeGreaterThan(left);
        expect(f.hoop.x).toBeLessThan(left+w);
      }
      expect(top).toBeLessThan(38);
      expect(top+h).toBeGreaterThan(406);
    }
  });
});
