import {describe,expect,it} from 'vitest';
import type {CourtActor,GuardRead} from '../simulation/courtMotion';
import {upperHand} from '../visuals/actionSprites';
import {chibiUpperHand} from '../visuals/chibiSprite';
import {chibiView,presentAthlete} from '../visuals/courtPresentation';

const ball={x:620,y:310,z:8,spin:0};
const hoop={x:900,y:310};
function defender(role:GuardRead['role'],dx=-48,pressure=.76):CourtActor{
  return {
    id:'Guard',teamId:'A',x:500,y:310,jump:0,facing:1,pose:'guard',stride:0,
    guard:{id:'Wing',dx,dy:0,role,pressure},
  };
}
const draw=(a:CourtActor,b=ball)=>presentAthlete(a,b,hoop,false);

describe('Watch Mode defensive footwork and receivers',()=>{
  it('opens the shoulders toward the assignment and shades the ball with the other hand',()=>{
    const guard=defender('help');
    const first=draw(guard);
    const reverse=draw(guard,{...ball,x:405});
    expect(first.view).toBe('frontLeft');
    expect(reverse.view).toBe(first.view);
    expect(first.pose.lH[1]).toBeLessThan(first.pose.rH[1]);
    expect(reverse.pose.rH[1]).toBeLessThan(reverse.pose.lH[1]);
    const moving={...guard,pose:'run' as const,vx:142,vy:0};
    expect(draw({...moving,gait:'sprint'}).facing).toBe(1);
    expect(draw({...moving,gait:'run',vx:60}).facing).toBe(-1);
    const recovering={...moving,guard:defender('recover').guard,gait:'run' as const,vx:84};
    expect(draw({...recovering,cycle:.25}).pose.lH).not.toEqual(draw({...recovering,cycle:.75}).pose.lH);
  });

  it('raises the lead hand on a gather while keeping the same stance',()=>{
    const guard=defender('contain',35);
    const low=draw(guard).pose;
    const high=draw(guard,{...ball,z:20}).pose;
    expect(high.rH[1]).toBeLessThan(low.rH[1]);
    expect(high.rF).toEqual(low.rF);
    expect(high.lF).toEqual(low.lF);
    const box=draw(defender('boxout')).pose;
    expect(box.body[1]).toBeGreaterThan(low.body[1]);
    expect(box.rF[0]-box.lF[0]).toBeGreaterThan(low.rF[0]-low.lF[0]);
  });

  it('keeps the closeout base wide, snaps the feet to the grid and never crosses ankles',()=>{
    for(const side of [-1,1]) for(let k=0;k<64;k++){
      const {pose}=draw({...defender('closeout',side*35),gait:'run',pose:'run',
        vx:side*86,vy:20,cycle:k/64});
      expect(pose.rF[0]-pose.lF[0]).toBeGreaterThanOrEqual(6);
      expect([pose.lF,pose.rF,pose.lK,pose.rK].flat().every(Number.isInteger)).toBe(true);
      expect(pose.rH[1]).toBeLessThan(pose.lH[1]);
    }
  });

  it('shows a late hand on light pressure and two vertical arms on heavy pressure on both grids',()=>{
    for(const side of [-1,1]){
      const contest=(pressure:number,jump:number,t=.5)=>draw({
        ...defender('closeout',side*36,pressure),jump,anim:{kind:'contest',t},
      });
      const light=contest(.37,4), heavy=contest(1,14);
      expect(light.facing).toBe(side);
      expect(light.pose.lH[1]).toBeGreaterThan(26);
      expect(heavy.pose.lH[1]).toBeLessThan(16);
      expect(heavy.lift).toBeGreaterThan(light.lift);
      const top=(v:typeof heavy)=>upperHand(v.pose,v.facing,v.view)[1]*v.scale-v.lift;
      const smallTop=(v:typeof heavy)=>chibiUpperHand(v.pose,chibiView(v.view),v.facing)[1]-v.lift;
      expect(top(heavy)).toBeLessThan(top(light));
      expect(smallTop(heavy)).toBeLessThan(smallTop(light));
      const ready=draw(defender('closeout',side*36,1));
      expect(Math.abs(ready.pose.rH[1]-contest(1,0,0).pose.rH[1])).toBeLessThanOrEqual(2);
    }
  });

  it('shows a target until catch timing takes over and leaves a screen intact',()=>{
    const wing:CourtActor={id:'Wing',teamId:'H',x:500,y:310,jump:0,facing:-1,pose:'run',
      stride:1,vx:-72,vy:0,gait:'run',cycle:.25};
    const open=draw({...wing,showTarget:true});
    expect(open.facing).toBe(1);
    expect(open.pose.rH[1]).toBeLessThan(24);
    const screen:CourtActor={...wing,pose:'screen'};
    expect(draw({...screen,showTarget:true})).toEqual(draw(screen));
    const receiver:CourtActor={...wing,anim:{kind:'catch',t:.47}};
    expect(draw({...receiver,showTarget:true})).toEqual(draw(receiver));
  });
});
