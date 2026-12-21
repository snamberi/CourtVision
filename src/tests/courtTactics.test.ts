import { describe, expect, it } from 'vitest';
import type { PossessionLogEntry } from '../simulation/boxscore';
import { planCourt, RELEASE, BOARD } from '../simulation/courtPlaybook';
import { distance } from '../simulation/courtTracks';
import type { CourtProfile } from '../simulation/courtProfiles';

const offense=['point','wing','big','guard','forward'];
const defense=offense.map(id=>'D-'+id);
const neutral:CourtProfile={speed:.5,agility:.5,defense:.5,size:.5,shooting:.5,handling:.5,position:'SG',left:false};
const profile=(skills:Partial<CourtProfile>)=>({...neutral,...skills});
const roster=new Map([...offense,...defense].map(id=>[id,neutral]));
roster.set('big',profile({size:.87,position:'C'}));
roster.set('guard',profile({speed:.89,agility:.83}));
const entry:PossessionLogEntry={
  quarter:1,clockSeconds:480,offenseTeamId:'H',ballHandlerId:'point',durationSeconds:15,
  action:'pnr',events:[],result:'MISS',onCourtHome:offense,onCourtAway:defense,
  homeScoreAfter:7,awayScoreAfter:6,
};
const trip=(action:string,shotType:string,salt:number,shooter='wing',players=roster,board='D-big')=>{
  const play={shotType,shooterId:shooter,assistId:shooter==='point'?undefined:'point',shotMade:false,rebounderId:board};
  const shot=shotType==='layup'?{x:874,y:325}:shotType==='hook'?{x:838,y:359}:{x:651,y:367};
  return planCourt({...entry,action},play,undefined,'H','A',true,salt,shot,12.5,players);
};

describe('Watch Mode team actions',()=>{
  it('uses a saved screen call, letting a third player dive when the skip pass goes to a corner',()=>{
    const record={...entry,action:'corner3',debug:{playCall:'pnr'}};
    const play={shooterId:'wing',shotType:'corner3',passerId:'point',shotMade:true};
    const p=planCourt(record,play,undefined,'H','A',true,3,{x:854,y:506},12.5,roster);
    expect(p.set).toBe('pnr');
    expect(p.screener).toBe('big');
    expect(p.at('big',RELEASE).x-p.at('big',.38).x).toBeGreaterThan(108);
    expect(p.at('wing',.491).y).toBeGreaterThan(476);
    expect(p.passes.at(-1)).toMatchObject({from:'point',to:'wing'});
  });

  it('sets a real screen for the guard and sends the recorded receiver to the rim or out to space',()=>{
    const roll=trip('pnr','layup',3),pop=trip('pnr','catchAndShoot3',3);
    for(const plan of [roll,pop]){
      expect(plan.screener).toBe('wing');
      expect(distance(plan.at('wing',.36),plan.at('wing',.4))).toBeLessThan(5);
      const guard=(t:number)=>plan.at('point',t);
      expect(guard(.31).y).toBeGreaterThan(plan.screen.y);
      expect(guard(.41).y).toBeLessThan(plan.screen.y);
      expect(guard(.43).x).toBeGreaterThan(plan.screen.x+19);
      expect(distance(guard(.39),plan.screen)).toBeLessThan(66);
      expect(plan.passes.at(-1)).toMatchObject({from:'point',to:'wing'});
    }
    expect(roll.at('wing',RELEASE).x).toBeGreaterThan(850);
    expect(pop.at('wing',RELEASE).x).toBeLessThan(680);
  });

  it('uses the roster to find screeners and choose routes against a shooter',()=>{
    const poor=new Map(roster), shooter=new Map(roster);
    poor.set('point',profile({shooting:.18}));
    shooter.set('point',profile({shooting:.94}));
    const duck=trip('pnr','layup',2,'point',poor);
    const drop=trip('pnr','layup',2,'point',shooter);
    expect(duck.screener).toBe('big');
    expect(duck.coverage).toBe('under');
    expect(drop.coverage).toBe('drop');
    expect(duck.at('D-point',.39).x).toBeGreaterThan(drop.at('D-point',.39).x+23);
    expect(drop.at('D-big',.39).x).toBeGreaterThan(drop.screen.x+67);
  });

  it('switches both assignments for the pick and recovers to the official matchups',()=>{
    const plan=trip('pnr','layup',9);
    expect(plan.coverage).toBe('switch');
    for(const t of [.23,.39,RELEASE]){
      const ids=defense.map(id=>plan.assignment(id,t));
      expect(new Set(ids).size).toBe(5);
      expect(ids[0]).toBe(t===.39?'wing':'point');
      expect(ids[1]).toBe(t===.39?'point':'wing');
    }
  });

  it('keeps a handoff short, gets inside on a kickout, and seals for a post-up',()=>{
    const h=trip('catchAndShoot','aboveBreak3',2,'point');
    const give=h.passes.at(-1)!;
    expect(give.phase).toBe('Dribble handoff');
    expect(distance(h.at(give.from,give.start),h.at(give.to,give.end))).toBeLessThan(65);
    const kick=trip('drive','aboveBreak3',2);
    expect(kick.at('point',.427).x).toBeGreaterThan(746);
    expect(kick.at('point',.427).x-kick.at('wing',.49).x).toBeGreaterThan(75);
    const post=trip('postUp','hook',2,'point');
    expect(post.postPlayer).toBe('point');
    expect(post.at('point',.45).x).toBeGreaterThan(post.at('point',.33).x+25);
  });

  it('keeps box-out pairs together, sends a safety back and releases the recorded rebounder',()=>{
    for(const board of ['D-wing','wing']){
      const plan=trip('pnr','aboveBreak3',4,'wing',roster,board);
      const crasher=plan.at('big',BOARD),seal=plan.at('D-big',BOARD);
      expect(seal.x).toBeGreaterThan(crasher.x);
      expect(distance(crasher,seal)).toBeLessThan(67);
      expect(plan.at('guard',1).x).toBeLessThan(690);
      expect(distance(plan.at(board,BOARD),plan.at(board,BOARD+.04))).toBeLessThan(5);
    }
  });

  it('does not invent a screener, partner or pass on a solo floor',()=>{
    const p=planCourt({...entry,onCourtHome:['point'],onCourtAway:['D-point']},
      {shooterId:'point',shotType:'layup'},undefined,'H','A',true,11,{x:874,y:325},11.9);
    expect(p.screener).toBeUndefined();
    expect(p.teams.size).toBe(2);
    expect(p.passes).toHaveLength(0);
    for(const id of p.teams.keys())expect(Number.isFinite(p.at(id,.43).x)).toBe(true);
  });
});
