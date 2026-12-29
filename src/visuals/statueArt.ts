import type { StatueMetal, StatuePose } from '../relics/statueCode';
import { trophyRects } from './trophyArt';
import { POSES, ORIGIN_X, ORIGIN_Y, SPRITE_H, SPRITE_W, rasterizePoseGrid, upperHand, type Pose } from './actionSprites';
import { gridToPaths, type Appearance, type SpriteGrid, type SpritePath } from './playerSprite';

/*
 * A statue is the player's own court figure, cast in one metal: his hair, beard, headwear and number stay, his colours
 * go. Each cell's tone comes from the figure's drawing and from where it sits on the shape, with the light from the
 * upper left, so it reads as one solid piece instead of a grey photo.
 */

/** Darkest to brightest. The first is the outline. */
export const METAL_RAMPS: Record<StatueMetal, readonly string[]> = {
  b: ['#26120a', '#4a2613', '#6d3b1d', '#93552a', '#b8743b', '#d9995a', '#f0c288', '#ffe6bf'],
  s: ['#171e2b', '#343f52', '#556277', '#7c8a9f', '#a4b1c3', '#c8d2de', '#e6ecf3', '#ffffff'],
  g: ['#321d05', '#6a420c', '#9b6913', '#c9921f', '#ebb731', '#ffd65c', '#ffeb99', '#fffbe2'],
};
/** The part of the court sprite a statue shows: 100 cells wide, 118 tall, the feet on the last rows. */
export const STATUE_W = 100, STATUE_H = 118;
const LEFT = Math.round(ORIGIN_X - STATUE_W / 2), TOP = ORIGIN_Y - STATUE_H + 3;

const POSE_OF: Record<Exclude<StatuePose, 't'>, { pose: Pose; ball?: 'on' | 'under' }> = {
  '0': { pose: POSES.LAYUP[2], ball: 'on' }, '1': { pose: POSES.CELEBRATE[0] }, '2': { pose: POSES.CELEBRATE[1] }, '3': { pose: POSES.RUN_DRIBBLE[0][0], ball: 'under' },
};
const light = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255; };
const INK = '#100b12', BALL = '#9a9a9a', SEAM = '#4a4a4a';

function ballOn(grid: SpriteGrid, cx: number, cy: number): void {
  const r = 9;
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const d = Math.hypot(x, y);
    if (d > r || !grid[cy + y] || cx + x < 0 || cx + x >= grid[0].length) continue;
    grid[cy + y][cx + x] = d > r - 1.1 ? INK : x === 0 || y === 0 || Math.abs(Math.hypot(Math.abs(x) - 11, y) - 7) < 0.6 ? SEAM : BALL;
  }
}

/** Casts a coloured grid in metal. */
export function castGrid(grid: SpriteGrid, metal: StatueMetal): SpriteGrid {
  const ramp = METAL_RAMPS[metal], solid = (x: number, y: number) => !!grid[y]?.[x];
  return grid.map((row, y) => row.map((fill, x) => {
    if (!fill) return null;
    const tone = light(fill);
    if (tone < 0.09) return ramp[0];
    // The drawing's own shading, pressed toward the middle, then the light on the shape.
    let k = 3.6 + (tone - 0.55) * 4.4;
    if (!solid(x - 4, y - 4)) k += 1.5; else if (!solid(x - 7, y - 7)) k += 0.6;
    if (!solid(x + 4, y + 4)) k -= 1.4; else if (!solid(x + 7, y + 7)) k -= 0.6;
    return ramp[Math.max(1, Math.min(7, Math.round(k)))];
  }));
}

export interface StatueLook { playerId: string; number?: number | null; appearance?: Appearance }
/** The figure (or the trophy, for a career that shows no player) as paths on a STATUE_W × STATUE_H grid. */
export function statuePaths(look: StatueLook, metal: StatueMetal, pose: StatuePose): SpritePath[] {
  const cut: SpriteGrid = Array.from({ length: STATUE_H }, () => Array<string | null>(STATUE_W).fill(null));
  if (pose === 't') {
    const scale = 5, left = Math.round((STATUE_W - 16 * scale) / 2), top = STATUE_H - 20 * scale;
    for (const r of trophyRects('champion')) for (let y = 0; y < scale; y++) for (let x = 0; x < r.w * scale; x++) if (cut[top + r.y * scale + y]) cut[top + r.y * scale + y][left + r.x * scale + x] = r.fill;
  } else {
    const { pose: p, ball } = POSE_OF[pose];
    const grid = rasterizePoseGrid(p, { playerId: look.playerId, primary: '#8c8c8c', secondary: '#d4d4d4', jerseyNumber: look.number, appearance: { ...look.appearance, skinHex: '#adadad', hairHex: '#5a5a5a', hatHex: '#7c7c7c' } }, 1);
    if (ball) { const h = upperHand(p, 1); ballOn(grid, ORIGIN_X + h[0] + (ball === 'under' ? 4 : 0), ORIGIN_Y + h[1] + (ball === 'on' ? -9 : 12)); }
    for (let y = 0; y < STATUE_H; y++) for (let x = 0; x < STATUE_W; x++) { const v = grid[y + TOP]?.[x + LEFT]; if (v && y + TOP < SPRITE_H && x + LEFT < SPRITE_W) cut[y][x] = v; }
  }
  return gridToPaths(castGrid(cut, metal));
}
