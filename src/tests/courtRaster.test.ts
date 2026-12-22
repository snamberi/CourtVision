import { describe, expect, it } from 'vitest';
import { ANIMATIONS, POSES, rasterizePose, rasterizePoseGrid, SPRITE_H, SPRITE_W, type CourtView } from '../visuals/actionSprites';
import type { SpriteGrid, SpritePath } from '../visuals/playerSprite';

const kit = { playerId: 'Test Guard', primary: '#5d3582', secondary: '#ffe995', jerseyNumber: 14 };

/** Repaint the integer rectangles that go to the browser. */
function unpack(paths: SpritePath[]) {
  const cells: SpriteGrid = Array.from({ length: SPRITE_H }, () => Array(SPRITE_W).fill(null));
  for (const {fill, d} of paths) {
    for (const [,x,y,w,h] of d.matchAll(/M(\d+) (\d+)h(\d+)v(\d+)h-\3z/g)) {
      for (let row = +y; row < +y + +h; row++) cells[row].fill(fill, +x, +x + +w);
    }
  }
  return cells;
}

describe('court sprite rasterization', () => {
  it('preserves every cell when compacting same-color runs in a turning player', () => {
    const views: CourtView[] = ['front','frontRight','right','backRight','back','backLeft','left','frontLeft'];
    for (const [i, view] of views.entries()) {
      const pose = ANIMATIONS.run[i], facing = i < 4 ? 1 : -1;
      const cells = rasterizePoseGrid(pose, kit, facing, view);
      expect(unpack(rasterizePose(pose, kit, facing, view)), view).toEqual(cells);
    }
  });

  it('clears wide silhouettes without changing previously returned frames', () => {
    const still = rasterizePoseGrid(POSES.STAND, kit, 1, 'front');
    const saved = JSON.stringify(still);
    const dive = rasterizePose(ANIMATIONS.dive[2], {...kit, primary: '#10abcd'}, -1, 'left');
    expect(dive.map(path => path.fill)).toContain('#10abcd');
    expect(JSON.stringify(still)).toBe(saved);
    expect(unpack(rasterizePose(POSES.STAND, kit, 1, 'front'))).toEqual(still);
  });
});
