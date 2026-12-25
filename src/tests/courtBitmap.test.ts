import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANIMATIONS, POSES, rasterizePose, SPRITE_H, SPRITE_W, type CourtView } from '../visuals/actionSprites';
import { CHIBI_H, CHIBI_W, rasterizeChibi } from '../visuals/chibiSprite';
import { athleteBitmap } from '../visuals/courtBitmap';
import { chibiView } from '../visuals/courtPresentation';
import type { SpritePath } from '../visuals/playerSprite';

const look = {
  playerId: 'Guard', primary: '#472a6d', secondary: '#f73', jerseyNumber: 14,
  appearance: { hairStyle: 'afroMedium', sleeve: true, hatStyle: 'headband', skinHex: '#92512b' },
} as const;

// Copy on upload like a real 2D canvas. A later upload must leave other
// cached surfaces unchanged even though all uploads reuse one ImageData.
const bytes = new WeakMap<HTMLCanvasElement, Uint8ClampedArray>();
function canvasStub() {
  const canvas = {
    getContext: () => ({
      canvas,
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (image: ImageData) => bytes.set(canvas, image.data.slice()),
    }),
  } as unknown as HTMLCanvasElement;
  return canvas;
}

function expected(paths: SpritePath[], width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (const { fill, d } of paths) {
    const rgb = parseInt(fill.slice(1), 16);
    const rgba = [rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255];
    for (const [, x, y, w, h] of d.matchAll(/M(\d+) (\d+)h(\d+)v(\d+)h-\3z/g)) {
      for (let row = +y; row < +y + +h; row++) {
        for (let col = +x; col < +x + +w; col++) data.set(rgba, 4 * (width * row + col));
      }
    }
  }
  return data;
}

describe('Watch Mode live pixel surfaces', () => {
  beforeEach(() => { vi.stubGlobal('document', { createElement: canvasStub }); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('matches all pixels of the SVG drawings on both grids, including left-facing digits and catch contacts', () => {
    const directions: CourtView[] = ['right','frontRight','front','frontLeft','left','backLeft','back','backRight'];
    for (const [i, view] of directions.entries()) {
      const pose = ANIMATIONS.run[i], facing = i < 3 || i === 7 ? 1 : -1;
      const contact = { x: i - 3, y: -30, both: i % 2 === 0 };
      for (const chibi of [false,true]) {
        const surface = athleteBitmap('run-' + i, pose, look, facing, view, chibi, contact);
        const paths = chibi ? rasterizeChibi(pose, look, chibiView(view), facing, contact)
          : rasterizePose(pose, look, facing, view);
        expect(surface.width).toBe(chibi ? CHIBI_W : SPRITE_W);
        expect(surface.height).toBe(chibi ? CHIBI_H : SPRITE_H);
        const uploaded = bytes.get(surface)!;
        const svg = expected(paths, surface.width, surface.height);
        expect(uploaded.findIndex((n,k) => n !== svg[k]), view).toBe(-1);
      }
    }
  });

  it('invalidates changed numbers, colors and hand positions and bounds the surface pool', () => {
    const stand = (kit = look, x = 7) => athleteBitmap('stand', POSES.STAND, kit, 1, 'front', true, { x, y: -28 });
    const player = stand();
    const kit = { ...look, jerseyNumber: 73, primary: '#22305f' };
    expect(athleteBitmap('stand', POSES.STAND, kit, 1, 'front', true, { x: 7, y: -28 })).not.toBe(player);
    expect(stand(look, -7)).not.toBe(player);
    expect(stand({ ...look })).toBe(player);
    const surfaces = new Set<HTMLCanvasElement>();
    for (let i = 0; i < 150; i++) {
      surfaces.add(athleteBitmap('dive-' + i, ANIMATIONS.dive[2], look, -1, 'left', false));
    }
    expect(surfaces.size).toBeLessThanOrEqual(64);
    const reused = athleteBitmap('stand', POSES.STAND, look, 1, 'front', false);
    const svg = expected(rasterizePose(POSES.STAND, look, 1, 'front'), SPRITE_W, SPRITE_H);
    expect(bytes.get(reused)!.findIndex((n,k) => n !== svg[k])).toBe(-1);
  });
});
