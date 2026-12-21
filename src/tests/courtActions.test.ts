import { describe, expect, it } from 'vitest';
import type { CourtActor } from '../simulation/courtMotion';
import { actionSprite, upperHand } from '../visuals/actionSprites';
import { chibiSprite, projectPose, chibiUpperHand } from '../visuals/chibiSprite';
import { CHIBI_RATIO, chibiView, presentAthlete, RIM_GRIP, fitRimContact } from '../visuals/courtPresentation';

const player:CourtActor={id:'Test Wing',teamId:'W',x:600,y:280,pose:'idle',jump:0,stride:0,facing:1};
const ball={x:410,y:306,z:7,spin:0};
const rim={x:900,y:280};
const draw=(patch:Partial<CourtActor>)=>presentAthlete({...player,...patch},ball,rim,false);
const look={playerId:player.id,primary:'#441980',secondary:'#fff59d',jerseyNumber:12};

describe('Watch Mode action transitions',()=>{
  it('locks a screen through contact and turns toward the pass after rolling',()=>{
    const screen={...player,pose:'screen' as const,screenProgress:.5};
    const before=presentAthlete(screen,ball,rim,false);
    const after=presentAthlete({...screen,screenProgress:.72},{...ball,x:850},rim,false);
    expect(before.view).toBe(after.view);
    expect(before.pose).toEqual(after.pose);
    expect(before.pose.lH[0]).toBeGreaterThan(before.pose.rH[0]);
    expect(before.pose.rF[0]-before.pose.lF[0]).toBeGreaterThan(17);
    const roll=draw({pose:'run',gait:'run',vx:60,rolling:true});
    expect(roll.facing).toBe(-1);
    expect(roll.pose.rH[1]).toBeLessThan(21);
    const catchBall=draw({rolling:true,anim:{kind:'catch',t:.44},passAim:{dx:0,dy:-180}});
    expect(catchBall.view).toBe('back');
    expect(catchBall.pose.rH).not.toEqual(roll.pose.rH);
  });

  it('backs down in the post, plants the inside shoe and opens toward the rim',()=>{
    const back=draw({postUp:.25}), turn=draw({postUp:.78}), finish=draw({postUp:1});
    expect(back.facing).toBe(-1);
    expect(turn.view).toBe('front');
    expect(finish.facing).toBe(1);
    expect(back.pose.body[1]).toBeGreaterThan(finish.pose.body[1]);
    for(const pivot of [1,-1]){
      const {pose}=draw({pivot});
      expect(pose.plant).toBe(pivot);
      expect((pivot===1?pose.rF:pose.lF)[1]).toBe(49);
      expect((pivot===1?pose.lF:pose.rF)[1]).toBeLessThan(49);
    }
  });

  it('uses distinct drawings for a hook, runner, reverse, putback, pull-up and set jumper',()=>{
    const jumper={anim:{kind:'jumper' as const,t:.1}};
    const runner={anim:{kind:'layup' as const,t:.43},jump:13};
    const hook={anim:{kind:'floater' as const,t:.54},jump:13};
    const variants=[draw({...hook,shotType:'hook'}),draw(hook),draw(runner),
      draw({...runner,reverseFinish:true,facing:-1}),draw({...jumper,putback:true}),
      draw({...jumper,shotType:'pullUp3'}),draw({...jumper,catchShoot:true})];
    expect(variants[3].facing).toBe(-1);
    expect(variants[3].pose.lK[1]).toBeLessThan(variants[2].pose.lK[1]);
    for(const renderer of ['native','v2']){
      const outputs=variants.map(v=>renderer==='native'
        ? actionSprite(v.frameId,v.pose,look,v.facing,v.view)
        : chibiSprite(v.frameId,v.pose,look,chibiView(v.view),v.facing));
      expect(new Set(outputs.map(paths=>JSON.stringify(paths))).size).toBe(variants.length);
    }
  });

  it('keeps the planted feet and palm contact on a high pump fake by a shorter player',()=>{
    const a={...player,anim:{kind:'pumpFake' as const,t:.56}};
    const v=presentAthlete(a,{...ball,x:609,y:280,z:21},rim,true,74,211);
    const contact={x:Math.round(v.target![0]/CHIBI_RATIO),y:Math.round(v.target![1]/CHIBI_RATIO),both:true};
    const p=projectPose(v.pose,chibiView(v.view),contact);
    expect(Math.hypot((Math.round(p.rH[0])-21.5)*v.scaleX*CHIBI_RATIO-9,
      (Math.round(p.rH[1])-43.5)*v.scale*CHIBI_RATIO+21*1.65)).toBeLessThan(8);
    expect(v.lift).toBe(0);
    expect(v.pose.lF[1]).toBe(49);
    expect(v.pose.rF[1]).toBe(49);
  });

  it('respects both grids at the rim across heights and builds',()=>{
    const a={...player,x:878,anim:{kind:'dunk' as const,t:.76},jump:19};
    for(const height of [71,86]) for(const weight of [155,265]){
      const v=presentAthlete(a,{...rim,z:34,spin:0},rim,true,height,weight);
      const alt=fitRimContact(v,'v2');
      const x=upperHand(v.pose,v.facing,v.view)[0];
      const cx=chibiUpperHand(v.pose,chibiView(v.view),v.facing)[0];
      expect(v.scaleX/v.scale).toBeCloseTo(weight===155?(height===71?.96:.94):height===71?1.06:1.02);
      expect(a.x+v.offsetX+v.scaleX*x).toBeCloseTo(rim.x-RIM_GRIP);
      expect(a.x+alt.offsetX+v.scaleX*CHIBI_RATIO*cx).toBeCloseTo(rim.x-RIM_GRIP);
    }
  });
});
