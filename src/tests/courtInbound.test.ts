import { describe, expect, it } from 'vitest';
import { simulateGame } from '../simulation/engine/game';
import { buildDemoTeam } from '../simulation/presets/samplePlayers';
import { DEFAULT_GAME_SETTINGS } from '../simulation/types';
import { courtFrame } from '../simulation/courtMotion';
import { courtProfiles } from '../simulation/courtProfiles';
import { distance } from '../simulation/courtTracks';

const home=buildDemoTeam('H','Home'),away=buildDemoTeam('A','Away');
const profiles=courtProfiles([...home.seasons,...away.seasons]);

describe('Dead-ball inbounds',()=>{
  it('keeps the ball on the floor until a teammate arrives',()=>{
    for(const seed of [18,37,82]){
      const log=simulateGame({home,away,settings:{...DEFAULT_GAME_SETTINGS,seed,injuriesEnabled:false}}).possessionLog;
      let count=0;
      for(const [i,e] of log.entries()){
        const prior=log[i-1];
        if(!prior || prior.quarter!==e.quarter)continue;
        const stopped=prior.playback?.outOfBounds || prior.result==='TURNOVER'&&!prior.playback?.stealerId;
        if(!stopped)continue;
        const at=(t:number)=>courtFrame(e,t,'H','A',4,prior,profiles);
        const start=at(0);
        if(start.phase!=='Inbound')continue;
        const pickup=start.ballCuts![0];
        const waiting=at(pickup*.99), held=at(pickup+.00001);
        expect(waiting.carrier).toBeUndefined();
        expect(distance(waiting.ball,start.ball)).toBeLessThan(.1);
        const player=held.players.find(a=>a.id===held.carrier)!;
        expect(player.teamId).toBe(e.offenseTeamId);
        expect(distance(player,start.ball),`possession ${i}`).toBeLessThan(30);
        const pass=held.ballCuts!.find(t=>t>pickup && at(t+.00001).passing?.from===held.carrier);
        expect(pass).toBeDefined();
        const release=at(pass!+.00001);
        expect(release.passing?.to).toBe(e.ballHandlerId);
        const passer=release.players.find(a=>a.id===held.carrier)!;
        expect(Math.min(passer.x-78,922-passer.x,passer.y-100,520-passer.y)).toBeLessThan(20);
        expect(release.clockProgress).toBe(0);
        count++;
      }
      expect(count).toBeGreaterThan(1);
    }
  });
});
