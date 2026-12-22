import { describe, it, expect } from 'vitest';
import { simulateGame } from '../simulation/engine/game';
import { buildDemoTeam } from '../simulation/presets/samplePlayers';
import { courtProfiles } from '../simulation/courtProfiles';
import { courtFrame, replayDuration } from '../simulation/courtMotion';
import { DEFAULT_GAME_SETTINGS } from '../simulation/types';
import { liveBoxScore } from '../simulation/liveBox';
import { solveRoutes, type Route } from '../simulation/courtTracks';
import { arenaMoment, broadcastClocks, broadcastScore, sampleSegment, watchTimeline } from '../visuals/watchTimeline';
import { boxAtEvent } from '../visuals/watchBox';
import { cameraView, trackCamera, type CameraPosition } from '../visuals/watchCamera';

const home=buildDemoTeam('H','Home'), away=buildDemoTeam('A','Away');
const profiles=courtProfiles([...home.seasons,...away.seasons]);
const game=simulateGame({home,away,settings:{...DEFAULT_GAME_SETTINGS,seed:37,injuriesEnabled:false}});
const log=game.possessionLog;
const order={home:Object.keys(game.homeBox.players),away:Object.keys(game.awayBox.players)};
const timeline=watchTimeline(log);

describe('Watch presentation with full rosters',()=>{
  it('lets an overtime heave beat the clock without crediting the shot early',()=>{
    const e={...log[0],quarter:5,clockSeconds:2,durationSeconds:2,action:'isolation',events:[],
      offenseTeamId:'H',ballHandlerId:log[0].onCourtHome[0],homeScoreAfter:103,awayScoreAfter:102,
      result:'MAKE' as const,playback:{shooterId:log[0].onCourtHome[0],shotMade:true,shotType:'aboveBreak3'}};
    const prev={...log[0],quarter:4,homeScoreAfter:100,awayScoreAfter:102};
    const buzzer={...game,possessionLog:[prev,e],homeScore:103,awayScore:102};
    const air=courtFrame(e,.61,'H','A',4,prev,profiles);
    expect(broadcastClocks(buzzer,1,air,.61,false).clock).toContain(' 0:00');
    expect(air.ball.state).toBe('shooting');
    expect(broadcastScore(buzzer,1,air,false)).toEqual({home:100,away:102});
    const bucket=courtFrame(e,.76,'H','A',4,prev,profiles);
    expect(broadcastScore(buzzer,1,bucket,false)).toEqual({home:103,away:102});
    expect(arenaMoment(e,4,1,3,'H').deciding).toBe(true);
    expect(arenaMoment(e,4,-1,3,'H').deciding).toBe(false);
    expect(arenaMoment(e,4,25,3,'H').intensity).toBeLessThan(arenaMoment(e,4,1,3,'H').intensity);
  });

  it('reconstructs a legacy game without stored participants and uses a short putback clock',()=>{
    const base=log.find(e=>e.result==='MAKE'&&e.playback?.shotType==='midrange')!;
    const old={...base,playback:undefined,debug:undefined};
    const frame=courtFrame(old,.82,'H','A');
    expect(frame.players).toHaveLength(10);
    expect(frame.ball.z).toBeGreaterThanOrEqual(0);
    expect(frame).toEqual(courtFrame(old,.82,'H','A'));
    const putback={...base,secondChance:true,playback:{shooterId:base.ballHandlerId,shotType:'dunk',shotMade:true}};
    expect(replayDuration(putback)).toBeLessThan(replayDuration({...putback,secondChance:false})*.55);
  });

  it('keeps turns and crossings separate and varies stride by size',()=>{
    const route=(id:string,dx:number):Route=>({id,defense:false,anchors:[],
      keys:[{x:500-dx,y:310,t:0},{x:500+dx,y:310,t:1}]});
    const first=home.seasons[0], second=home.seasons[1];
    const set=new Map(profiles);
    set.set(first.playerId,{...profiles.get(first.playerId)!,size:0});
    set.set(second.playerId,{...profiles.get(second.playerId)!,size:1});
    const at=solveRoutes([route(first.playerId,190),route(second.playerId,-190)],3.8,set);
    let closest=Infinity;
    for(let k=0;k<=240;k++){
      const a=at(first.playerId,k/240),b=at(second.playerId,k/240);
      closest=Math.min(closest,Math.hypot(a.x-b.x,(a.y-b.y)*.78));
    }
    expect(closest).toBeGreaterThan(26);
    expect(at(first.playerId,1).cycle).toBeGreaterThan(at(second.playerId,1).cycle);
    expect(at(first.playerId,1).x).toBe(690);
  });

  it('uses the chosen play call and clock without changing official time or results',()=>{
    const e=log[0];
    expect(log.filter(x=>x.debug?.playCall).length).toBeGreaterThan(log.length/2);
    const pace=(playCall:string,durationSeconds:number)=>replayDuration({...e,secondChance:false,
      playback:{shooterId:e.ballHandlerId,shotType:'midrange'},result:'MAKE',debug:{playCall},durationSeconds});
    expect(pace('transition',5)).toBeLessThan(pace('isolation',14));
    expect(pace('isolation',14)).toBeLessThan(pace('postUp',22));
    const old=JSON.stringify(game);
    const checks=new Set<string>();
    for (let i=0;i<log.length;i++){
      const entry=log[i];
      const f=courtFrame(entry,1,'H','A',4,log[i-1],profiles);
      expect(broadcastScore(game,i,f,false)).toEqual({home:entry.homeScoreAfter,away:entry.awayScoreAfter});
      const start=courtFrame(entry,0,'H','A',4,log[i-1],profiles);
      if(i>0 && entry.quarter===log[i-1].quarter){
        const end=courtFrame(log[i-1],1,'H','A',4,log[i-2],profiles);
        expect(Math.hypot(start.ball.x-end.ball.x,start.ball.y-end.ball.y,start.ball.z-end.ball.z)).toBeLessThan(.1);
        for (const actor of start.players){
          const last=end.players.find(p=>p.id===actor.id);
          if(last)expect(Math.hypot(actor.x-last.x,actor.y-last.y)).toBeLessThan(.1);
        }
      }
      if(f.form)checks.add(f.form);
    }
    expect(checks.size).toBeGreaterThanOrEqual(5);
    expect(JSON.stringify(game)).toBe(old);
  },30000);

  it('shows points and the assist at rim contact and can scrub back to a clean box',()=>{
    const i=log.findIndex(e=>e.result==='MAKE'&&e.playback?.assistId&&!e.playback.freeThrows);
    expect(i).toBeGreaterThanOrEqual(0);
    const e=log[i],p=e.playback!,base=liveBoxScore(log,i,'H','A',order);
    const original=JSON.stringify(base);
    const read=(fraction:number)=>{
      const f=courtFrame(e,fraction,'H','A',4,log[i-1],profiles);
      const stats=boxAtEvent(base,e,p,{field:!!f.fieldResolved,points:f.pointsRevealed??0,
        attempts:0,makes:0,rebound:false,turnover:false,foul:false});
      const score=broadcastScore(game,i,f,false);
      expect([stats.home.points,stats.away.points]).toEqual([score.home,score.away]);
      const team=e.offenseTeamId==='H'?stats.home:stats.away;
      return team.lines.find(l=>l.playerId===p.assistId)!.ast;
    };
    const before=read(.75999);
    expect(read(.76)).toBe(before+1);
    expect(read(.52)).toBe(before);
    expect(JSON.stringify(base)).toBe(original);
  });

  it('protects the ball and the shooter through release on both halves',()=>{
    let camera:CameraPosition|undefined;
    for (let i=0;i<log.length;i+=7)for(let k=0;k<40;k++){
      const {progress,elapsed}=sampleSegment(timeline[i],k/40);
      const f=courtFrame(log[i],progress,'H','A',4,log[i-1],profiles);
      camera=trackCamera(f,'follow',2,elapsed,camera);
      const [x,,width]=cameraView(camera).split(' ').map(Number);
      expect(f.ball.x).toBeGreaterThan(x+7);
      expect(f.ball.x).toBeLessThan(x+width-7);
      if(f.shotPhase==='flight')for(const pt of [f.hoop,f.shotFrom!]){
        expect(pt.x).toBeGreaterThan(x+5);
        expect(pt.x).toBeLessThan(x+width-5);
      }
    }
  },20000);
});
