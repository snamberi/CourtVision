import { describe, expect, it } from 'vitest';
import type { CourtActor, CourtAnimKind } from '../simulation/courtMotion';
import { ANIMATIONS, upperHand } from '../visuals/actionSprites';
import { chibiUpperHand } from '../visuals/chibiSprite';
import { ballHeight, CHIBI_RATIO, chibiView, presentAthlete, RIM_GRIP } from '../visuals/courtPresentation';

const hoop = { x: 900, y: 310 };
const loose = { x: 670, y: 310, z: 21, spin: 0 };
const actor = (kind:CourtAnimKind, t:number, jump=0, facing=1):CourtActor => ({
  id:'Test Guard', teamId:'G', x:500, y:310, jump, facing, pose:'idle', stride:0, anim:{ kind, t },
});
const at = (kind:CourtAnimKind, t:number, jump=0) => presentAthlete(actor(kind,t,jump),loose,hoop,false);

describe('Watch Mode action drawings', () => {
  it('keeps the joints on whole cells through every action and seek', () => {
    const kinds = Object.keys(ANIMATIONS).filter(k =>
      !['idle','walk','run','sprint','backpedal','slide','dribble'].includes(k)) as CourtAnimKind[];
    for (const kind of kinds) {
      for (let i=0;i<=17;i++) {
        const { pose }=at(kind,i/17);
        const coordinates=[pose.body,pose.lF,pose.rF,pose.lK,pose.rK,pose.lE,pose.rE,pose.lH,pose.rH];
        expect(coordinates.flat().every(Number.isInteger)).toBe(true);
      }
      expect(at(kind,.35)).toEqual(at(kind,.35));
    }
  });

  it('brings the palm to a block without a midair turn on either grid', () => {
    for (const facing of [-1,1]) for (const height of [72,79,85]) {
      const player=actor('block',.5,19,facing);
      const ball={...loose,x:player.x+10*facing,z:36};
      const v=presentAthlete(player,ball,hoop,false,height);
      const arm=upperHand(v.pose,facing,v.view);
      const gap=(x:number,y:number)=>Math.hypot(x*v.scale-10*facing,y*v.scale+ballHeight(ball.z)-v.lift);
      expect(gap(...arm)).toBeLessThan(8);
      const contact={
        x:Math.round(v.target![0]*facing/CHIBI_RATIO),
        y:Math.round(v.target![1]/CHIBI_RATIO),both:false,
      };
      const [x,y]=chibiUpperHand(v.pose,chibiView(v.view),facing,contact);
      expect(gap(x*CHIBI_RATIO,y*CHIBI_RATIO)).toBeLessThan(8);
      const after=presentAthlete(actor('block',.68,13,facing),{...ball,x:player.x-35*facing},hoop,false,height);
      expect(after.facing).toBe(v.facing);
      expect(upperHand(after.pose,after.facing,after.view)[1]).toBeGreaterThan(arm[1]);
    }
  });

  it('uses all eight discrete views during a spin in either direction', () => {
    for (const facing of [-1,1]) {
      const views=Array.from({length:9},(_,i)=>presentAthlete(actor('spin',i/8,0,facing),loose,hoop,true).view);
      expect(new Set(views)).toHaveLength(8);
      expect(views[0]).toEqual(views[8]);
      expect(views[1]).toBe(facing>0?'right':'left');
      expect(views[5]).toBe(facing>0?'left':'right');
    }
  });

  it('separates pass heights and cushions a catch after the ball arrives', () => {
    const high=at('overheadPass',.47), chest=at('chestPass',.47), low=at('bouncePass',.47);
    expect(high.pose.rH[1]).toBeLessThan(chest.pose.rH[1]);
    expect(low.pose.rH[1]).toBeGreaterThan(chest.pose.rH[1]);
    const wait=at('catch',.48), tuck=at('catch',.77);
    expect(tuck.pose.body[1]).toBeGreaterThan(wait.pose.body[1]);
    expect(tuck.pose.rH[0]).toBeLessThan(wait.pose.rH[0]);
  });

  it('snaps the wrist over the release, then lands with the follow-through still up', () => {
    for (const [kind,release] of [['jumper',.43],['stepback',.71],['fadeaway',.54]] as const) {
      const shot=at(kind,release,15);
      const land=at(kind,release+(1-release)/4);
      const recover=at(kind,.99);
      expect(land.pose.rH[0]).toBeGreaterThan(shot.pose.rH[0]);
      expect(land.pose.rH[1]).toBeLessThan(recover.pose.rH[1]);
      expect(land.pose.body[1]).toBeGreaterThan(recover.pose.body[1]);
      expect(land.pose.lF[1]).toBe(49);
      expect(land.pose.rF[1]).toBe(49);
    }
    const layup=at('layup',.43,13), floater=at('floater',.54,13);
    expect(layup.pose.rK[0]).toBeGreaterThan(floater.pose.rK[0]);
    expect(layup.pose.rH[1]).toBeGreaterThan(floater.pose.rH[1]);
  });

  it('slides the wrist from the leather onto the near lip without a horizontal pop', () => {
    for (const facing of [-1,1]) {
      const dunk={...actor('dunk',.76,19,facing),x:hoop.x-22*facing};
      const ball={...hoop,z:34,spin:0};
      const hold=presentAthlete(dunk,ball,hoop,true);
      const hang=presentAthlete(dunk,ball,hoop,false);
      expect(hold.offsetX).toBeCloseTo(hang.offsetX);
      const hand=upperHand(hold.pose,facing,hold.view);
      expect(dunk.x+hold.offsetX+hand[0]*hold.scale).toBeCloseTo(hoop.x-facing*RIM_GRIP);
    }
  });
});
