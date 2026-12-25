import { describe, expect, it } from 'vitest';
import type { PossessionLogEntry } from '../simulation/boxscore';
import { planCourt, RELEASE } from '../simulation/courtPlaybook';
import { distance } from '../simulation/courtTracks';

const offense = ['handler','finisher','wing','corner','post'];
const entry: PossessionLogEntry = {
  quarter:1, clockSeconds:635, durationSeconds:15, offenseTeamId:'H', ballHandlerId:'handler',
  action:'halfCourt', events:[], result:'MAKE', onCourtHome:offense,
  onCourtAway:offense.map(id=>'defender-'+id), homeScoreAfter:2, awayScoreAfter:0,
};

function trip(shotType:'layup'|'corner3'|'pullUp3',salt:number,sign=1) {
  const play={shooterId:'finisher',passerId:'handler',shotType,shotMade:true};
  const [x,offset]=shotType==='layup'?[874,15]:shotType==='corner3'?[871,206]:[651,44];
  return planCourt(entry,play,undefined,'H','A',true,salt,{x,y:310+sign*offset},12.5);
}

describe('off-ball movement',()=>{
  it('sells the backdoor cut, vacates the passing lane and fills the cleared corner',()=>{
    const {at,set,passes}=trip('layup',2);
    expect(set).toBe('backdoor');
    const last=passes[passes.length-1];
    const fake=at('finisher',.39);
    expect(fake.x).toBeLessThan(at('finisher',.31).x-20);
    expect(at('finisher',last.end).x).toBeGreaterThan(fake.x+70);
    expect(at('wing',RELEASE).x).toBeGreaterThan(at('wing',.39).x+140);
    expect(at('wing',RELEASE).y).toBeGreaterThan(465);
    expect(distance(at('handler',last.start),at('handler',RELEASE))).toBeGreaterThan(60);
    expect(at('handler',RELEASE).y).toBeLessThan(240);
  });

  it('plants on the swing catch and rolls into a pass after releasing the screen',()=>{
    const {at,set,passes,screenEnd,screener}=trip('layup',3);
    expect(set).toBe('roll');
    expect(screener).toBe('finisher');
    const [swing,back,feed]=passes;
    expect(swing.to).toBe(back.from);
    expect(distance(at(swing.to,swing.end),at(back.from,back.start))).toBeLessThan(20);
    expect(distance(at('finisher',.37),at('finisher',screenEnd))).toBeLessThan(8);
    expect(at('finisher',feed.end).x).toBeGreaterThan(at('finisher',screenEnd).x+90);
  });

  it('clears an occupied corner, keeps both wings spaced, and mirrors the weak side',()=>{
    for(const sign of [1,-1]){
      for(const salt of [2,3]){
        const corner=trip('corner3',salt,sign), high=trip('pullUp3',salt,sign);
        expect(corner.at('wing',RELEASE).x).toBeLessThan(710);
        expect(high.at('wing',RELEASE).x).toBeGreaterThan(810);
        for(const {at} of [corner,high]){
          expect((at('corner',RELEASE).y-310)*sign).toBeLessThan(-150);
          for(const [i,id] of offense.entries()) for(const other of offense.slice(i+1)){
            expect(distance(at(id,RELEASE),at(other,RELEASE))).toBeGreaterThan(80);
          }
        }
      }
    }
  });
});
