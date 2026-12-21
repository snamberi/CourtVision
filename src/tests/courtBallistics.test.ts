import { describe, expect, it } from 'vitest';
import type { PossessionLogEntry } from '../simulation/boxscore';
import { courtBallAt, courtFrame, mainPlayShare } from '../simulation/courtMotion';
import { BOARD, BLOCK, RELEASE, RIM } from '../simulation/courtPlaybook';
import { courtProfiles } from '../simulation/courtProfiles';
import { buildDemoTeam } from '../simulation/presets/samplePlayers';
import { simulateGame } from '../simulation/engine/game';
import { DEFAULT_GAME_SETTINGS } from '../simulation/types';
import { playProgress, watchTimeline } from '../visuals/watchTimeline';

const home=buildDemoTeam('H','Home'),away=buildDemoTeam('A','Away');
const log=simulateGame({home,away,settings:{...DEFAULT_GAME_SETTINGS,seed:44,injuriesEnabled:false}}).possessionLog;
const roster=[...home.seasons,...away.seasons];
const profiles=courtProfiles(roster);
const shooter=log[0].onCourtHome[0],defender=log[0].onCourtAway[0],board=log[0].onCourtAway[1];
const shot=(shotType:string,made=true):PossessionLogEntry=>({
  ...log[0],offenseTeamId:'H',clockSeconds:612,quarter:1,ballHandlerId:shooter,action:'pnr',
  result:made?'MAKE':'MISS',homeScoreAfter:made?(shotType.endsWith('3')?3:2):0,awayScoreAfter:0,
  durationSeconds:14,events:[],debug:{},playback:{shooterId:shooter,shotType,shotMade:made,rebounderId:made?undefined:board},
});
const frame=(e:PossessionLogEntry,t:number)=>courtFrame(e,t,'H','A',4,undefined,profiles);

describe('Watch Mode ball state and timing',()=>{
  it('keeps ownership and velocity deterministic on the trail path, across seeks and a change of ends',()=>{
    const sample=[...log.slice(0,18),...log.slice(-8)];
    const before=JSON.stringify(sample), states=new Set<string>();
    for(const [i,e] of sample.entries()){
      for(const p of [0,.14,.31,.43,.56,.665,.77,.92,1]){
        const f=courtFrame(e,p,'H','A',4,sample[i-1],profiles);
        const b=courtBallAt(e,p,'H','A',4,sample[i-1],profiles);
        expect(b).toEqual(f.ball);
        expect(b.owner).toBe(f.carrier);
        expect([b.vx,b.vy,b.vz].every(Number.isFinite)).toBe(true);
        if(f.passing)expect(b.owner).toBeUndefined();
        states.add(b.state!);
      }
    }
    for(const state of ['dribbling','passing','shooting','held','rebounding','throughNet'])expect(states.has(state),state).toBe(true);
    expect(JSON.stringify(sample)).toBe(before);
  });

  it('mirrors a left-handed dribble on the same saved possession without poisoning the scene cache',()=>{
    const e=shot('aboveBreak3');
    const at=(handedness:'L'|'R')=>{
      const prefs=courtProfiles(roster.map(p=>({...p,handedness})));
      const f=courtFrame(e,.165,'H','A',4,undefined,prefs);
      const player=f.players.find(p=>p.id===shooter)!;
      expect(f.ball.state).toBe('dribbling');
      expect(f.ball.owner).toBe(shooter);
      expect(player.dribbleSide).toBe(handedness==='L'?-1:1);
      return f.ball.x-player.x;
    };
    expect(at('R')).toBeGreaterThan(8);
    expect(at('L')).toBeLessThan(-8);
  });

  it('computes velocity in replay seconds and scores a three at rim contact',()=>{
    const e=shot('pullUp3');
    const segment=watchTimeline([e])[0];
    const f=segment.flight!;
    const time=f.release+.34*f.arc;
    const atMs=(ms:number)=>frame(e,playProgress(segment,ms/segment.duration));
    const b=atMs(time).ball,next=atMs(time+1).ball;
    expect(b.state).toBe('shooting');
    expect(b.vx).toBeCloseTo((next.x-b.x)*1000,3);
    expect(b.vy).toBeCloseTo((next.y-b.y)*1000,3);
    expect(b.vz).toBeGreaterThan(0);
    expect(atMs(f.release+f.arc-.01).pointsRevealed).toBe(0);
    const through=atMs(f.release+f.arc);
    expect(through.ball).toMatchObject({contact:'net',state:'throughNet',z:34});
    expect(through.pointsRevealed).toBe(3);
    expect(through.ball.vz).toBeLessThan(0);
    const arc=(kind:string)=>watchTimeline([shot(kind)])[0].flight!.arc;
    expect(arc('layup')).toBeLessThan(arc('hook'));
    expect(arc('hook')).toBeLessThan(arc('midrange'));
    expect(arc('midrange')).toBeLessThan(arc('pullUp3'));
  });

  it('sends a swat down and away before the logged rebounder takes control',()=>{
    const e=shot('layup',false);
    e.playback!.blockerId=defender;
    const impact=frame(e,BLOCK);
    expect(impact.ball).toMatchObject({contact:'block',state:'deflected'});
    expect(impact.ball.vz).toBeLessThan(0);
    expect(impact.ball.owner).toBeUndefined();
    expect(frame(e,RIM).pointsRevealed).toBe(0);
    const skip=Array.from({length:60},(_,i)=>frame(e,BLOCK+(BOARD-BLOCK)*i/60).ball.z);
    expect(Math.min(...skip)).toBeLessThan(6);
    expect(frame(e,BOARD).ball).toMatchObject({owner:board,contact:'catch',state:'held'});
    expect(frame(e,1).carrier).toBe(board);
  });

  it('distinguishes a live steal from a dead turnover without inventing an assist',()=>{
    const e:PossessionLogEntry={...shot('midrange',false),result:'TURNOVER',playback:{stealerId:defender}};
    expect(frame(e,.51).ball.state).toBe('deflected');
    expect(frame(e,.55).ball.owner).toBe(defender);
    expect(frame(e,.8).ball.state).toBe('dribbling');
    expect(frame({...e,playback:{}},.8).ball.state).toBe('outOfBounds');
    const basket=shot('midrange');
    basket.playback!.passerId=basket.onCourtHome[1];
    expect(frame(basket,.9).duo).toBeUndefined();
  });

  it('preserves a free throw sequence across the rim boundary, including an intermediate miss',()=>{
    const e:PossessionLogEntry={...shot('layup'),result:'FOUL',playback:{shooterId:shooter,
      freeThrows:{made:2,attempted:3,outcomes:[true,false,true]}}};
    const share=mainPlayShare(3,true);
    for(let i=0;i<3;i++){
      const contact=share+(i+.75)*(1-share)/3;
      expect(frame(e,contact-.00001).throwsTaken).toBe(i);
      const f=frame(e,contact+.00001);
      expect(f.throwsTaken).toBe(i+1);
      expect(f.ball.contact).toBe(i===1?'rim':'net');
      expect(f.pointsRevealed).toBe(i===2?2:1);
    }
  });

  it('fits pass windows to the moving receivers and still meets each hand on the catch',()=>{
    let short=0,long=0;
    const timeline=watchTimeline(log);
    for(const [i,e] of log.slice(0,70).entries()){
      // Before a shot, normalized time advances at the playbook's rate.
      const at=(p:number)=>courtFrame(e,p,'H','A',4,log[i-1],profiles);
      const cuts=at(0).ballCuts!;
      let release:number|undefined;
      for(const p of [...new Set(cuts)].sort((a,b)=>a-b)){
        if(at(p+1e-6).passing){
          release??=p;
        }else if(release!==undefined){
          const f=at(release+1e-6), catchFrame=at(p+1e-6);
          expect(catchFrame.carrier).toBe(f.passing!.to);
          const length=Math.hypot(f.ball.x-catchFrame.ball.x,f.ball.y-catchFrame.ball.y);
          const nominal=timeline[i].flight?.nominal;
          if(nominal){
            const ms=(p-release)*nominal;
            if(length<70){ short++; expect(ms).toBeLessThan(340); }
            if(length>250){ long++; expect(ms).toBeGreaterThan(325); }
            if(length>35)expect(length/ms*1000).toBeGreaterThan(150);
          }
          release=undefined;
        }
      }
    }
    expect(short).toBeGreaterThan(0);
    expect(long).toBeGreaterThan(0);
  });

  it('uses a separate free throw clock after the whistle and on an and-one',()=>{
    for(const result of ['FOUL','AND1'] as const){
      const e:PossessionLogEntry={...shot('layup'),result,durationSeconds:24,
        homeScoreAfter:result==='AND1'?3:1, playback:{shooterId:shooter,shotType:'layup',shotMade:result==='AND1',
          freeThrows:{made:1,attempted:1,outcomes:[true]}}};
      const segment=watchTimeline([e])[0];
      const at=(ms:number)=>frame(e,playProgress(segment,ms/segment.duration));
      const contact=segment.duration-550;
      expect(at(contact-921).ball.state).toBe('held');
      expect(at(contact-919).ball.state).toBe('shooting');
      const mid=at(contact-460).ball, later=at(contact-459).ball;
      expect(mid.vx).toBeCloseTo((later.x-mid.x)*1000,3);
      expect(at(contact-.01).pointsRevealed).toBe(e.homeScoreAfter-1);
      expect(at(contact).pointsRevealed).toBe(e.homeScoreAfter);
      expect(at(contact).ball.contact).toBe('net');
    }
  });

  it('shortens the dead ball after a turnover without rushing a steal',()=>{
    const e:PossessionLogEntry={...shot('midrange',false),result:'TURNOVER',durationSeconds:24,playback:{}};
    const dead=watchTimeline([e])[0];
    const live=watchTimeline([{...e,playback:{stealerId:defender}}])[0];
    expect(dead.duration).toBeLessThan(live.duration);
    expect(frame(e,playProgress(dead,1-1900/dead.duration)).ball.state).toBe('loose');
    expect(frame(e,playProgress(dead,1-1850/dead.duration)).ball.state).toBe('outOfBounds');
  });

  it('finishes on the far shoulder on reverses and keeps a direct putback in hand',()=>{
    const layup=shot('layup');
    const alternatives=Array.from({length:12},(_,n)=>({...layup,clockSeconds:500+n}));
    const reverse=alternatives.find(e=>frame(e,RELEASE).players.some(a=>a.reverseFinish))!;
    expect(reverse).toBeDefined();
    const launch=frame(reverse,RELEASE),scorer=launch.players.find(a=>a.id===shooter)!;
    expect(scorer.x).toBeGreaterThan(launch.hoop.x);
    expect(launch.ball.x).toBeLessThan(scorer.x);
    expect(frame(reverse,RELEASE+(RIM-RELEASE)*.68).ball.contact).toBe('backboard');
    const putback={...layup,secondChance:true};
    expect(frame(putback,.3).ball).toMatchObject({state:'held',owner:shooter});
    expect(frame(putback,RELEASE).players.find(a=>a.id===shooter)?.putback).toBe(true);
  });
});
