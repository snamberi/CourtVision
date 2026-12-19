import { describe, it, expect } from 'vitest';
import { chibiSprite, rasterizeChibi, courtView, chibiHandReach, chibiHeadTop, chibiUpperHand, projectPose, COURT_VIEWS, CHIBI_ORIGIN_Y, CHIBI_ORIGIN_X } from '../visuals/chibiSprite';
import { ANIMATIONS, POSES } from '../visuals/actionSprites';
import { HAIR_STYLES, BEARD_STYLES, HAT_STYLES } from '../visuals/playerSprite';

const look = { playerId: 'Test Player', primary: '#1d428a', secondary: '#f58426', jerseyNumber: 30 };
type Paths = ReturnType<typeof rasterizeChibi>;
const cells = (paths: Paths, fill?: string) => paths.filter(p => !fill || p.fill === fill).flatMap(p => [...p.d.matchAll(/M(\d+) (\d+)h(\d+)/g)].map(m => [+m[1], +m[2], +m[3]] as const));
const rows = (paths: Paths) => cells(paths).map(c => c[1]);
const height = (paths: Paths) => Math.max(...rows(paths)) - Math.min(...rows(paths)) + 1;
const digitCells = (paths: Paths) => cells(paths, '#fff3df').filter(([, y]) => y >= 16 + 24 && y <= 16 + 30);

describe('v2 characters', () => {
  it('stands about 44 px tall with a big head, feet on the origin row', () => {
    const s = rasterizeChibi(POSES.STAND, look, 'front');
    expect(height(s)).toBeGreaterThanOrEqual(42);
    expect(height(s)).toBeLessThanOrEqual(48);
    expect(Math.max(...rows(s))).toBe(CHIBI_ORIGIN_Y - 1 + 1); // the outline sits one row under the sole
    expect(s.map(p => p.fill)).toContain('#1d428a');
    expect(s.map(p => p.fill)).toContain('#080d19');
  });
  it('draws four distinct directions; the number shows on the front, angle and back but not in profile', () => {
    const views = COURT_VIEWS.map(v => rasterizeChibi(POSES.STAND, look, v));
    expect(new Set(views.map(v => JSON.stringify(v))).size).toBe(4);
    const [front, angled, side, back] = views;
    expect(digitCells(front).length).toBeGreaterThan(5);
    expect(digitCells(angled).length).toBeGreaterThan(5);
    expect(digitCells(back).length).toBeGreaterThan(5);
    expect(digitCells(side).length).toBeLessThan(digitCells(front).length);
  });
  it('turns to face left without mirroring the jersey number', () => {
    const r = rasterizeChibi(POSES.DRIBBLE[0], look, 'angled', 1), l = rasterizeChibi(POSES.DRIBBLE[0], look, 'angled', -1);
    expect(l).not.toEqual(r);
    const shape = (p: Paths) => { const c = digitCells(p); const x0 = Math.min(...c.map(v => v[0])); return c.map(([x, y, w]) => `${x - x0},${y},${w}`).sort().join(' '); };
    expect(shape(l)).toBe(shape(r));
  });
  it('draws every frame of the animation sheet in every direction, and caches them', () => {
    for (const [name, frames] of Object.entries(ANIMATIONS)) for (const f of frames) for (const v of COURT_VIEWS) {
      const p = rasterizeChibi(f, look, v);
      expect(p.length, `${name} ${v}`).toBeGreaterThan(4);
      expect(p.map(q => q.fill), `${name} ${v}`).toContain('#1d428a');
    }
    expect(chibiSprite('S', POSES.STAND, look, 'back')).toBe(chibiSprite('S', POSES.STAND, look, 'back'));
  });
  it('raises the palms alongside the temples and lies flat on a dive', () => {
    for (const view of COURT_VIEWS) {
      const reach = chibiHandReach(POSES.REACH, view);
      expect(reach).toBeGreaterThan(chibiHandReach(POSES.STAND, view) + 14);
      expect(reach).toBeLessThan(chibiHeadTop(POSES.REACH));
      const [x, y] = chibiUpperHand(POSES.REACH, view, 1);
      expect(x).toBeGreaterThan(9);
      expect(chibiUpperHand(POSES.REACH, view, -1)).toEqual([-x, y]);
    }
    expect(height(rasterizeChibi(ANIMATIONS.dive[2], look, 'side'))).toBeLessThan(height(rasterizeChibi(POSES.STAND, look, 'side')) * .75);
  });
  it('bounds both arm segments through the sheet and when a ball travels out of reach', () => {
    const length = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const contacts = [undefined, {x: 14, y: -11, both: false}, {x: -13, y: -37, both: true}, {x: 0, y: -20, both: true}];
    for (const view of COURT_VIEWS) {
      let longest = 0;
      for (const frames of Object.values(ANIMATIONS)) for (const pose of frames) for (const ball of contacts) {
        const q = projectPose(pose, view, ball);
        longest = Math.max(longest, length(q.lS,q.lE), length(q.lE,q.lH), length(q.rS,q.rE), length(q.rE,q.rH));
      }
      expect(longest).toBeLessThanOrEqual(7.001);
      expect(projectPose(POSES.READY, view, {x: 55, y: -10, both: true})).toEqual(projectPose(POSES.READY, view));
      const { lH, rH } = projectPose(POSES.READY, view, {x: 0, y: -16, both: true});
      expect(lH[0]).toBeLessThan(rH[0]);
      for (const h of [lH, rH]) expect(length(h, [21.5, 27.5])).toBeCloseTo(5.5);
      const dribble = projectPose(POSES.DRIBBLE[1], view, {x: 13, y: -13, both: false});
      expect(dribble.rH[1]).toBeLessThan(30.5 - 4);
      const release = projectPose(POSES.JUMPER[2], view, {x: 13, y: -34, both: false});
      expect(release.rH[1]).toBeGreaterThan(9.5 + 3);
    }
  });
  it('keeps the palm anchor inside the raster for either facing', () => {
    for (const view of COURT_VIEWS) for (const facing of [-1, 1]) {
      const pose = ANIMATIONS.dunk[2];
      const [x,y] = chibiUpperHand(pose, view, facing);
      const paths = rasterizeChibi(pose, look, view, facing);
      const pixel = cells(paths).some(([px,py,w]) =>
        px <= CHIBI_ORIGIN_X + x && CHIBI_ORIGIN_X + x < px+w && py === Math.floor(CHIBI_ORIGIN_Y + y));
      expect(pixel).toBe(true);
    }
  });
  it('keeps fitted hats over the crown and distinguishes number labels on white uniforms', () => {
    const fitted = (hairStyle: 'afroLarge' | 'lowFade') => rasterizeChibi(POSES.STAND, {
      ...look, appearance: { hairStyle, hatStyle: 'cap' },
    }, 'front');
    expect(fitted('afroLarge')).toEqual(fitted('lowFade'));
    const light = { ...look, primary: '#fff8ec' };
    const single = chibiSprite('stand', POSES.STAND, {...light, jerseyLabel: '7'}, 'front');
    const double = chibiSprite('stand', POSES.STAND, {...light, jerseyLabel: '07'}, 'front');
    const ink = (paths: Paths) => cells(paths, '#080d19').filter(([x, y]) => x >= 36 && x <= 42 && y >= 40 && y <= 44);
    expect(ink(single).length).toBeGreaterThan(3);
    expect(ink(double).length).toBeGreaterThan(ink(single).length);
  });
  it('keeps lenses and headband locked together when the player leans', () => {
    const dressed = { ...look, appearance: { hairStyle:'curlyFade', hatStyle:'headbandWide', hatHex:'#34b7bc', goggles:true } } as const;
    const landmarks = (paths: Paths) => {
      const band = cells(paths, '#34b7bc'), lenses = cells(paths, '#9fd3e6');
      expect(band.length).toBeGreaterThan(0);
      expect(lenses.length).toBeGreaterThan(0);
      return lenses.map(([x, y, w]) => [x - band[0][0], y - band[0][1], w]);
    };
    for (const view of ['front','angled','side'] as const) {
      const base = landmarks(rasterizeChibi(POSES.STAND, dressed, view));
      const lean = landmarks(rasterizeChibi({ ...POSES.STAND, body:[2, 2], lean:6 }, dressed, view));
      expect(lean).toEqual(base);
    }
  });
  it('renders every hairstyle, beard and hat', () => {
    const base = rasterizeChibi(POSES.STAND, { ...look, appearance: { hairStyle: 'bald', beardStyle: 'none', hatStyle: 'none' } }, 'front');
    for (const hairStyle of HAIR_STYLES.filter(h => h !== 'bald')) expect(rasterizeChibi(POSES.STAND, { ...look, appearance: { hairStyle, beardStyle: 'none', hatStyle: 'none' } }, 'front'), hairStyle).not.toEqual(base);
    for (const beardStyle of BEARD_STYLES.filter(b => b !== 'none')) expect(rasterizeChibi(POSES.STAND, { ...look, appearance: { hairStyle: 'bald', beardStyle, hatStyle: 'none' } }, 'front'), beardStyle).not.toEqual(base);
    for (const hatStyle of HAT_STYLES) expect(rasterizeChibi(POSES.STAND, { ...look, appearance: { hairStyle: 'bald', beardStyle: 'none', hatStyle } }, 'front'), hatStyle).not.toEqual(base);
  });
  it('picks the view from movement: front coming down the screen, back going up, profile along the court', () => {
    expect(courtView({ vx: 0, vy: 200, pose: 'run' })).toBe('front');
    expect(courtView({ vx: 0, vy: -200, pose: 'run' })).toBe('back');
    expect(courtView({ vx: 200, vy: 0, pose: 'run' })).toBe('side');
    expect(courtView({ vx: 150, vy: 150, pose: 'run' })).toBe('angled');
    expect(courtView({ vx: 0, vy: 0, pose: 'guard' })).toBe('angled');
    expect(courtView({ vx: 0, vy: 200, pose: 'shoot', anim: { kind: 'jumper', t: .5 } })).toBe('side');
    // Hysteresis: just past a boundary he keeps the view he had.
    const nearEdge = { vx: 100, vy: 100 * Math.tan(63 * Math.PI / 180), pose: 'run' };
    expect(courtView(nearEdge)).toBe('front');
    expect(courtView(nearEdge, 'angled')).toBe('angled');
  });
});
