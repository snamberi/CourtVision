import { describe, it, expect } from 'vitest';
import { pickFrame, smoothFrame, rasterizePose, rasterizePoseGrid, actionSprite, POSES, ANIMATIONS, rigPoint, type P, type CourtView } from '../visuals/actionSprites';
import { armSocket, fitArm } from '../visuals/courtArms';
import { courtTorso } from '../visuals/courtFacing';

const look = { playerId: 'Test Player', primary: '#1d428a', secondary: '#f58426', jerseyNumber: 23 };
const base = { pose: 'run', carrier: false, moving: true, ballZ: 20 };

describe('court animations', () => {
  it('steps through the jump shot, layup and dunk frames by shot progress', () => {
    const ids = (kind: 'jumper' | 'layup' | 'dunk') => [0, .1, .2, .4, .5, .7, .95].map(t => pickFrame({ ...base, pose: 'shoot', anim: { kind, t } }).id);
    expect(ids('jumper')).toEqual(['J0', 'J0', 'J1', 'J2', 'J3', 'J4', 'J5']);
    expect(new Set(ids('layup')).size).toBeGreaterThanOrEqual(4);
    expect(ids('dunk').at(-1)).toBe('K5');
  });
  it('runs an eight-pose cycle, dribbles with the hand at the ball, and guards in a shuffle', () => {
    const run = Array.from({length:8}, (_,i) => pickFrame({ ...base, cycle: i/8 }));
    expect(new Set(run.map(f => JSON.stringify(rasterizePoseGrid(f.pose, look)))).size).toBe(8);
    expect(run.every(f => Math.max(f.pose.lF[1], f.pose.rF[1]) === 49)).toBe(true);
    expect(pickFrame({ ...base, carrier: true, ballZ: 25, cycle: 0 }).id).toBe('RD00');
    expect(pickFrame({ ...base, carrier: true, ballZ: 5, cycle: 0 }).id).toBe('RD20');
    expect(pickFrame({ ...base, pose: 'dribble', moving: false, ballZ: 6 }).id).toBe('D1');
    expect(new Set([0, .6].map(c => pickFrame({ ...base, pose: 'guard', moving: false, cycle: c }).id))).toEqual(new Set(['G0', 'G1']));
    // On the move, a defender slides.
    expect(pickFrame({ ...base, pose: 'guard', cycle: 0 }).id).toBe('SL0');
    expect(pickFrame({ ...base, pose: 'idle', carrier: true }).id).toBe('RDY');
  });
  it('keeps the avatar kit, outline and legible jersey digits when turning', () => {
    const sprite = rasterizePose(POSES.STAND, look);
    const fills = sprite.map(p => p.fill);
    expect(fills).toContain('#1d428a');
    expect(fills).toContain('#100b12');
    expect(actionSprite('S', POSES.STAND, look)).toBe(actionSprite('S', POSES.STAND, look)); // cached
    // The blue and orange kit uses cream lettering for contrast on both facings.
    const digits = (facing: number) => rasterizePoseGrid(POSES.STAND, look, facing)
      .slice(96, 103).map(row => row.slice(facing < 0 ? 73 : 78, facing < 0 ? 84 : 89).map(c => c === '#fbe1af' ? 1 : 0));
    expect(digits(-1)).toEqual(digits(1));
    expect(digits(1)).toEqual([
      '01110011110','11011000011','00011000011','00110001110',
      '01100000011','11000000011','11111011110',
    ].map(row => [...row].map(Number)));
  });
  it('bounds the two arm segments and keeps raised hands beside the face on all eight turns', () => {
    const distance=(a:P,b:P)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    let longest=0,totalReach=0;
    for(const view of ['front','frontRight','right','backRight','back','backLeft','left','frontLeft'] as CourtView[]){
      for(const side of [-1,1] as const){
        const sh=armSocket(side,view);
        for(const frames of Object.values(ANIMATIONS))for(const p of frames){
          const a=fitArm(side,sh,rigPoint(side===1?p.rE:p.lE),rigPoint(side===1?p.rH:p.lH),!!p.lie);
          longest=Math.max(longest,distance(sh,a.elbow),distance(a.elbow,a.hand));
          totalReach=Math.max(totalReach,distance(sh,a.hand));
        }
        const raised=fitArm(side,sh,rigPoint(side===1?POSES.REACH.rE:POSES.REACH.lE),rigPoint(side===1?POSES.REACH.rH:POSES.REACH.lH));
        expect(raised.hand[1]).toBeLessThan(sh[1]-18);
        expect((raised.hand[0]-sh[0])*side).toBeGreaterThan(11);
      }
      const dressed = {...look,appearance:{hairStyle:'dreadsLong',hatStyle:'cap',hatHex:'#03f4f4',goggles:true}} as const;
      const base=courtTorso({...dressed,appearance:{...dressed.appearance,beardStyle:'none'}},view);
      const beard=courtTorso({...dressed,appearance:{...dressed.appearance,beardStyle:'lumberjackXL'}},view);
      expect(beard.slice(54,64)).toEqual(base.slice(54,64));
      expect(beard.slice(0,23).flat()).toContain('#03f4f4');
      expect(beard.slice(27,38).flat()).toContain('#343047');
    }
    expect(longest).toBeLessThan(16);
    expect(totalReach).toBeLessThan(28);
  });
  it('draws every action as whole pixel cells, from idle to celebrate', () => {
    expect(Object.keys(ANIMATIONS).length).toBeGreaterThanOrEqual(35);
    for (const [name, frames] of Object.entries(ANIMATIONS)) {
      expect(frames.length, name).toBeGreaterThanOrEqual(6);
      for (const f of frames) {
        const paths = rasterizePose(f, look);
        expect(paths.length, name).toBeGreaterThan(3);
        expect(paths.map(p => p.fill)).toContain('#1d428a');
        expect(paths.every(p => (p.d.match(/\d+(?:\.\d+)?/g) ?? []).every(value => Number.isInteger(Number(value)))), name).toBe(true);
        expect(paths.every(p => /^#[\da-f]{6}$/i.test(p.fill)), name).toBe(true);
        // Padded native frames must contain the full silhouette, including falls
        // and raised hands; no outline may be cut by the frame's edge.
        for(const facing of [-1,1]){
          const grid=rasterizePoseGrid(f,look,facing);
          expect(grid).toHaveLength(162);
          expect(grid.every(row=>row.length===162),name).toBe(true);
          expect([...grid[0],...grid[161],...grid.flatMap(row=>[row[0],row[161]])].every(c=>c===null),name).toBe(true);
        }
      }
    }
  });
  it('picks gaits, dribble moves and the new actions by kind and progress', () => {
    expect(pickFrame({ ...base, gait: 'sprint', cycle: 0 }).id).toBe('SP0');
    expect(pickFrame({ ...base, gait: 'walk', cycle: .5 }).id).toBe('WK3');
    expect(pickFrame({ ...base, gait: 'backpedal', cycle: 0 }).id).toBe('BP0');
    expect([0, .5, .99].map(t => pickFrame({ ...base, anim: { kind: 'crossover', t } }).id)).toEqual(['CX0', 'CX3', 'CX5']);
    // The spin turns him round in the middle frames.
    expect(pickFrame({ ...base, anim: { kind: 'spin', t: .45 } }).flip).toBe(true);
    expect(pickFrame({ ...base, anim: { kind: 'spin', t: .05 } }).flip).toBeFalsy();
    for (const kind of ['floater', 'alleyOop', 'stepback', 'fadeaway', 'block', 'steal', 'contest', 'dive', 'charge', 'fall', 'land', 'catch', 'overheadPass', 'bouncePass'] as const)
      expect(pickFrame({ ...base, anim: { kind, t: .5 } }).pose, kind).toBeTruthy();
  });
  it('lies flat on the floor for a dive or a charge, and leans into a sprint', () => {
    const rows = (paths: ReturnType<typeof rasterizePose>) => paths.flatMap(p => [...p.d.matchAll(/M\d+(?:\.\d+)? (\d+(?:\.\d+)?)/g)].map(m => +m[1]));
    const tall = (paths: ReturnType<typeof rasterizePose>) => Math.max(...rows(paths)) - Math.min(...rows(paths));
    expect(tall(rasterizePose(ANIMATIONS.dive[2], look))).toBeLessThan(tall(rasterizePose(POSES.STAND, look)) * .6);
    expect(tall(rasterizePose(ANIMATIONS.charge[3], look, -1))).toBeLessThan(tall(rasterizePose(POSES.STAND, look)) * .6);
    expect(rasterizePose(ANIMATIONS.sprint[0], look)).not.toEqual(rasterizePose(ANIMATIONS.run[0], look));
  });
});

describe('discrete player poses', () => {
  it('retains the base gait sheet and rounds all action in-betweens to the grid', () => {
    const a = smoothFrame({...base,cycle:.08});
    expect(a).toEqual(pickFrame({...base,cycle:.08}));
    expect(a.pose).toBe(smoothFrame({...base,cycle:.12}).pose);
    expect(a.pose).not.toEqual(smoothFrame({...base,cycle:.13}).pose);
    expect(actionSprite(a.id,a.pose,look)).toBe(actionSprite(a.id,a.pose,look));
    for(const frames of Object.keys(ANIMATIONS)) {
      for(const t of [0,.15,.45,.7,1]) {
        const frame=smoothFrame({...base,anim:{kind:frames as 'jumper',t}});
        const {body,lE,lH,rE,rH,lK,lF,rK,rF}=frame.pose;
        expect([body,lE,lH,rE,rH,lK,lF,rK,rF].flat().every(Number.isInteger)).toBe(true);
      }
    }
  });
  it('mirrors the contact hand for dunks at either basket', async () => {
    const { upperHand } = await import('../visuals/actionSprites');
    const pose=ANIMATIONS.dunk[3];
    const right=upperHand(pose,1),left=upperHand(pose,-1);
    expect(left[0]).toBe(-right[0]);
    expect(left[1]).toBe(right[1]);
  });
});
