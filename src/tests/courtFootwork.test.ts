import { describe, expect, it } from 'vitest';
import { courtFrame, replayDuration } from '../simulation/courtMotion';
import { BOARD, BLOCK, RELEASE } from '../simulation/courtPlaybook';
import { distance, solveRoutes } from '../simulation/courtTracks';
import { simulateGame } from '../simulation/engine/game';
import { buildDemoTeam } from '../simulation/presets/samplePlayers';
import { DEFAULT_GAME_SETTINGS } from '../simulation/types';
import { ballHeight, presentAthlete } from '../visuals/courtPresentation';
import { mirrorPose, rigOffset, rigPoint } from '../visuals/actionSprites';
import { armSocket, fitArm } from '../visuals/courtArms';
import { projectPose, CHIBI_RATIO } from '../visuals/chibiSprite';
import { projectFloor } from '../visuals/watchCamera';
import { PLAYER_CENTER_X, PLAYER_FEET_Y } from '../visuals/pixelPlayer';

const game = simulateGame({
  home: buildDemoTeam('H','Home'), away: buildDemoTeam('A','Away'),
  settings: {...DEFAULT_GAME_SETTINGS,seed:44,injuriesEnabled:false},
});
const log = game.possessionLog;
const frame = (i:number,t:number) => courtFrame(log[i],t,'H','A',4,log[i-1]);

describe('Watch Mode footwork', () => {
  it('turns around a shooter instead of snapping across him on the last step',()=>{
    // A retreating guard arrives at the far side of the shooting spot
    // just as control changes. The next possession needs these exact marks.
    const at=solveRoutes([
      {id:'shooter',defense:false,anchors:[],keys:[{t:0,x:650,y:310},{t:1,x:650,y:310}]},
      {id:'guard',defense:true,anchors:[],keys:[{t:0,x:705,y:310},{t:.56,x:700,y:310},{t:1,x:610,y:310}]},
    ],12);
    let step=0, separation=Infinity;
    for(let n=1;n<=440;n++){
      const t=n/440, a=at('shooter',t), b=at('guard',t);
      step=Math.max(step,distance(b,at('guard',t-1/440)),distance(a,at('shooter',t-1/440)));
      separation=Math.min(separation,Math.hypot(a.x-b.x,.78*(a.y-b.y)));
    }
    expect(step).toBeLessThan(5);
    expect(separation).toBeGreaterThan(30);
    expect(at('guard',1)).toMatchObject({x:610,y:310});
    expect(at('shooter',1)).toMatchObject({x:650,y:310});
  });

  it('holds each stance shoe on its floor mark across speeds, sizes and directions',()=>{
    for(const speed of [33,88,164]) for(const facing of [1,-1]) for(const height of [72,85]){
      const path=solveRoutes([{id:'wing',defense:false,anchors:[],
        keys:[{x:500,y:270,t:0},{x:500+speed*facing*2,y:270,t:1}]}],2);
      let contacts=0,flight=0, greatestDrift=0, smallDrift=0;
      const marks=new Map<number,number[]>();
      for(let k=0;k<120;k++){
        const p=path('wing',k/120);
        const step=Math.round(p.cycle*2);
        const mark=path.footfall('wing',step*.5);
        const v=presentAthlete({id:'wing',teamId:'H',...p,facing,pose:'run',jump:0,
          gait:speed>118?'sprint':speed<49?'walk':'run',stride:1,vx:facing*speed,vy:0,
          footfall:{dx:mark.x-p.x,dy:0,length:mark.length}},
          {x:800,y:270,z:3,spin:0},{x:900,y:310},false,height);
        const {pose,scale}=v;
        if(!pose.plant){flight++;continue;}
        const shoe=pose.plant===1?'rF':'lF';
        const x=p.x+facing*(rigPoint(pose[shoe])[0]-PLAYER_CENTER_X)*scale;
        const small=p.x+facing*(Math.round(projectPose(pose,'side')[shoe][0])-21.5)*scale*CHIBI_RATIO;
        const first=marks.get(step);
        if(!first){marks.set(step,[x,small]);continue;}
        contacts++;
        greatestDrift=Math.max(greatestDrift,Math.abs(x-first[0]));
        smallDrift=Math.max(smallDrift,Math.abs(small-first[1]));
      }
      expect(contacts).toBeGreaterThan(20);
      expect(greatestDrift).toBeLessThan(1.4);
      expect(smallDrift).toBeLessThan(2);
      if(speed>80) expect(flight).toBeGreaterThan(20);
    }
  });

  it('keeps a caught rebound at the hand through landing and the tuck to the chest',()=>{
    const i=log.findIndex(e=>e.playback?.rebounderId && !e.playback.freeThrows);
    expect(i).toBeGreaterThanOrEqual(0);
    for(let n=0;n<=40;n++){
      const f=frame(i,BOARD+n*.002);
      const a=projectFloor(f.players.find(p=>p.id===f.carrier)!);
      const b=projectFloor(f.ball);
      const v=presentAthlete(a,b,projectFloor(f.hoop),true);
      const pose=v.facing<0?mirrorPose(v.pose):v.pose;
      const [ox,oy]=rigOffset(pose);
      const gaps=([-1,1] as const).map(side=>{
        const { hand }=fitArm(side,armSocket(side,v.view),rigPoint(side<0?pose.lE:pose.rE),rigPoint(side<0?pose.lH:pose.rH));
        const x=a.x+v.offsetX+(hand[0]+ox-PLAYER_CENTER_X)*v.scale;
        const y=a.y-v.lift+(hand[1]+oy-PLAYER_FEET_Y)*v.scale;
        return Math.hypot(x-b.x,y-b.y+ballHeight(b.z));
      });
      expect(Math.min(...gaps)).toBeLessThan(8);
    }
  });
  it('turns continuously between planning steps and accumulates strides across changes of pace', () => {
    const path = solveRoutes([{
      id:'wing', defense:false, anchors:[],
      keys:[{x:150,y:300,t:0},{x:445,y:277,t:.45},{x:600,y:166,t:.84},{x:623,y:150,t:1}],
    }],4);
    let previous = path('wing',0);
    for (let k=1;k<48;k++) {
      const t=k/48, a=path('wing',t-.00001), b=path('wing',t), c=path('wing',t+.00001);
      expect(Math.hypot(c.x+a.x-2*b.x,c.y+a.y-2*b.y)).toBeLessThan(.0001);
      const stride = (b.travel-previous.travel)/(b.cycle-previous.cycle);
      expect(stride).toBeGreaterThanOrEqual(25.99);
      expect(stride).toBeLessThanOrEqual(65.01);
      previous=b;
    }
  });

  it('brakes before setting a pick and separates the two teams throughout the screen', () => {
    let screens=0, fastest=0, nearest=Infinity;
    for (let i=0;i<22;i++) {
      const dt=1000/16/replayDuration(log[i]);
      for (let t=.35;t<.44;t+=dt) {
        const f=frame(i,t);
        const screener=f.players.find(p=>p.pose==='screen');
        if (!screener) continue;
        screens++;
        const prior=frame(i,t-dt).players.find(p=>p.id===screener.id)!;
        fastest=Math.max(fastest,distance(prior,screener)*16);
        for (const p of f.players) if (p.id!==screener.id) {
          nearest=Math.min(nearest,Math.hypot(p.x-screener.x,(p.y-screener.y)*.75));
        }
      }
    }
    expect(screens).toBeGreaterThan(10);
    expect(fastest).toBeLessThan(25);
    expect(nearest).toBeGreaterThan(25);
  });

  it('bounces across to the other hand and back without dragging the ball across the floor', () => {
    const i=log.findIndex((_,k)=>frame(k,.4325).players.some(p=>p.anim?.kind==='crossover'));
    expect(i).toBeGreaterThanOrEqual(0);
    const at=(t:number)=>frame(i,.39+t*.085);
    const cross=at(.5), player=cross.players.find(p=>p.id===cross.carrier)!;
    expect(at(.25).ball.z).toBeCloseTo(3);
    expect(cross.ball.z).toBeCloseTo(8.5);
    expect((cross.ball.x-player.x)*(cross.attackRight?1:-1)).toBeLessThan(-9);
    expect(at(.75).ball.z).toBeCloseTo(3);
    expect(at(1).ball.z).toBeGreaterThan(3);
  });

  it('times contests, blocks and rebounds to their own contact points', () => {
    const i=log.findIndex((e,k)=>e.debug?.contest==='contested'&&frame(k,RELEASE).players.some(p=>p.anim?.kind==='contest'));
    expect(i).toBeGreaterThanOrEqual(0);
    expect(frame(i,RELEASE).players.find(p=>p.anim?.kind==='contest')?.jump).toBe(11);
    const j=log.findIndex(e=>e.playback?.blockerId && e.playback.rebounderId);
    expect(j).toBeGreaterThanOrEqual(0);
    const play=log[j].playback!;
    expect(frame(j,BLOCK).players.find(p=>p.id===play.blockerId)?.jump).toBe(19);
    expect(frame(j,BOARD).players.find(p=>p.id===play.rebounderId)?.jump).toBe(15);
    expect(frame(j,BOARD+.05).players.find(p=>p.id===play.rebounderId)?.jump).toBe(0);
  });
});
