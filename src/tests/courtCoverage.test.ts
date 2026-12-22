import { describe, expect, it } from 'vitest';
import type { PossessionLogEntry } from '../simulation/boxscore';
import { assignGuards } from '../simulation/courtCoverage';
import { courtFrame, mainPlayShare } from '../simulation/courtMotion';
import { RELEASE, BLOCK } from '../simulation/courtPlaybook';
import { simulateGame } from '../simulation/engine/game';
import { buildDemoTeam } from '../simulation/presets/samplePlayers';
import { DEFAULT_GAME_SETTINGS } from '../simulation/types';

const home=buildDemoTeam('H','Home'), away=buildDemoTeam('A','Away');
const game=simulateGame({home,away,settings:{...DEFAULT_GAME_SETTINGS,seed:44,injuriesEnabled:false}});
const e=game.possessionLog[0];
const shot=(contest:string, quarter=1):PossessionLogEntry=>({
  ...e, quarter, offenseTeamId:'H', ballHandlerId:e.onCourtHome[0], events:[],
  result:'MISS',action:'aboveBreak3',debug:{contest,shotFeet:25},
  playback:{matchups:[4,3,2,1,0],shooterId:e.onCourtHome[0],shotType:'aboveBreak3',shotMade:false,rebounderId:e.onCourtAway[2]},
});
const at=(entry:PossessionLogEntry,t:number)=>courtFrame(entry,t,'H','A');

describe('Watch Mode coverage',()=>{
  it('records the engine assignments and guards each assigned man through a change of possession',()=>{
    let mismatches=0, samples=0;
    for(const [i,entry] of game.possessionLog.slice(0,50).entries()){
      const slots=entry.playback?.matchups;
      if(!slots)continue;
      const [off,def]=entry.offenseTeamId==='H'?[entry.onCourtHome,entry.onCourtAway]:[entry.onCourtAway,entry.onCourtHome];
      const main=mainPlayShare(entry.playback?.freeThrows?.attempted??0,entry.result==='FOUL');
      const frame=courtFrame(entry,.26*main,'H','A',4,game.possessionLog[i-1]);
      for(const [j,index] of slots.entries()){
        if(index<0)continue;
        const defender=frame.players.find(p=>p.id===def[index]);
        expect(defender?.guard?.id).toBe(off[j]);
        if(index!==j)mismatches++;
        samples++;
      }
    }
    expect(mismatches).toBeGreaterThan(0);
    expect(samples).toBeGreaterThan(180);
  });
  it('closes out to the receiver while the ball is still in flight',()=>{
    let reads=0;
    for(const entry of game.possessionLog.slice(0,25)){
      const main=mainPlayShare(entry.playback?.freeThrows?.attempted??0,entry.result==='FOUL');
      for(let step=22;step<48;step++){
        const frame=at(entry,step/100*main);
        if(!frame.passing)continue;
        const marker=frame.players.find(p=>p.guard?.id===frame.passing?.to);
        if(marker?.guard?.role==='closeout')reads++;
      }
    }
    expect(reads).toBeGreaterThan(10);
  });
  it('keeps fallback coverage one-to-one for incomplete or older logs',()=>{
    expect([...assignGuards(['a','b','c'],['x','y']).byPlayer]).toEqual([['a','x'],['b','y']]);
    const map=assignGuards(['a','b','c'],['x','y','z'],[1,1,9]);
    expect(map.byDefender.size).toBe(3);
    expect(map.byDefender.get('y')).toBe('a');
    const old=shot('contested');
    delete old.playback!.matchups;
    expect(at(old,RELEASE).players.find(p=>p.anim?.kind==='contest')?.id).toBe(e.onCourtAway[0]);
  });
  it('changes closeout distance, hand timing and elevation with recorded pressure at either basket',()=>{
    for(const quarter of [1,3]){
      const readings=['open','light','contested','heavy'].map(level=>{
        const play=shot(level,quarter);
        const root=at(play,RELEASE);
        const player=root.players.find(a=>a.id===e.onCourtHome[0])!;
        const defender=root.players.find(a=>a.id===e.onCourtAway[4])!;
        const contests=root.players.filter(a=>a.anim?.kind==='contest');
        expect(contests.map(a=>a.id)).toEqual(level==='open'?[]:[defender.id]);
        if(level==='light')expect(at(play,RELEASE+.014).players.find(a=>a.id===defender.id)?.jump).toBe(4);
        return {gap:Math.hypot(player.x-defender.x,player.y-defender.y),jump:defender.jump};
      });
      expect(readings[0].gap).toBeGreaterThan(70);
      expect(readings[1].gap).toBeLessThan(readings[0].gap);
      expect(readings[2].gap).toBeLessThan(readings[1].gap);
      expect(readings[3].gap).toBeLessThan(50);
      expect(readings[1].jump).toBeLessThan(4);
      expect(readings[2].jump).toBe(11);
      expect(readings[3].jump).toBe(14);
    }
  });
  it('lets the recorded help blocker take over the contest without changing the primary assignment',()=>{
    const play=shot('open');
    play.playback!.blockerId=e.onCourtAway[1];
    const frame=at(play,BLOCK);
    const blocker=frame.players.find(a=>a.id===e.onCourtAway[1])!;
    expect(blocker.guard?.id).toBe(e.onCourtHome[3]);
    expect(blocker.anim?.kind).toBe('block');
    expect(frame.players.filter(a=>a.anim?.kind==='contest')).toHaveLength(0);
    expect(at(play,BLOCK)).toEqual(frame);
  });
});
