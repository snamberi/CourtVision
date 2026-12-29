import { PixelGrid } from './pixels.mjs';
import { mark, pennant } from './stamps.mjs';

/*
 * Wide scenes for the top of a page. The words sit on the left, so everything worth looking at is in the right-hand
 * half; the left only carries quiet wall and floor. Three palettes, like every other menu sprite.
 */
export const SCENE_WIDTH = 160;
export const SCENE_HEIGHT = 60;
const W = SCENE_WIDTH, H = SCENE_HEIGHT;

/** Rows of heads behind a rail: the crowd. Seeded by position, so it is the same picture every time. */
function crowd(g, y, rows, from = 0, to = W) {
  g.box(from, y - 2, to - from, rows * 4 + 3, 'k');
  for (let row = 0; row < rows; row++) for (let x = from + (row % 2) * 2; x < to - 2; x += 4) {
    const n = (x * 7 + row * 13) % 11, top = y + row * 4 + (n % 3 === 0 ? -1 : 0);
    g.box(x, top + 2, 3, 2, n === 4 ? 'r' : n === 7 ? 'w' : 'b');
    g.box(x + 1, top, 2, 2, n % 2 ? 'u' : 's');
    if (n === 4) g.dot(x, top - 1, 'o');
  }
}
/** Hardwood in rough perspective, with the lane at `lane`. */
function floor(g, y, lane) {
  g.box(0, y, W, H - y, 'w');
  g.box(0, y, W, 1, 'k'); g.box(0, y + 1, W, 1, 'c');
  for (let x = -40; x < W + 40; x += 13) g.line(x + 14, y + 2, x, H - 1, 'u');
  for (let row = y + 6; row < H; row += 7) g.box(0, row, W, 1, 'u');
  g.box(0, y + 1, W, 1, 'c');
  if (lane != null) {
    for (let row = y + 2; row < H; row++) g.box(lane - 12 - ((row - y) >> 1), row, 24 + (row - y), 1, 'r');
    g.line(lane - 12, y + 2, lane - 12 - ((H - y) >> 1), H - 1, 'c'); g.line(lane + 11, y + 2, lane + 11 + ((H - y) >> 1), H - 1, 'c');
  }
}
function lamp(g, x, y, reach) {
  g.box(x - 5, y, 11, 3, 'k'); g.box(x - 4, y + 2, 9, 1, 'l');
  for (let i = 0; i < reach; i++) for (let dx = -4 - (i >> 1); dx <= 4 + (i >> 1); dx++)
    if ((x + dx + y + i) % 2 === 0 && (i < reach - 5 || (x + dx) % 4 === 0) && g.rows[y + 3 + i]?.[x + dx] === 'd') g.dot(x + dx, y + 3 + i, 'b');
}
function backstop(g, x, y, scale = 2) { g.stamp([
  'kkkkkkkkkkkkk', 'kccccccccccck', 'kcsssssssssck', 'kcscccccscsck', 'kcsckkkcccsck', 'kccckckcccsck', 'kkkkkkkkkkkkk', '...roooooor..', '....ckckck...', '....kccck....', '.....ckc.....',
], x, y, { scale }); }
function shelf(g, x, y, w) { g.box(x, y, w, 2, 'w'); g.box(x, y + 2, w, 1, 'k'); }

const scenes = {
  /** Tip-off night: a full house, the scoreboard over the lane. */
  arena(g) {
    g.box(0, 0, W, H, 'd');
    g.box(0, 0, W, 4, 'k'); for (let x = 3; x < W; x += 16) g.box(x, 1, 9, 1, 's');
    for (const x of [84, 116, 148]) lamp(g, x, 3, 16);
    pennant(g, 60, 3, 9, 14, 'b', 'c'); pennant(g, 71, 3, 9, 14, 'r', 'o');
    crowd(g, 25, 3);
    g.box(106, 0, 1, 7, 's'); g.box(127, 0, 1, 7, 's');
    g.frame(100, 6, 34, 15, 'k', 's'); g.frame(102, 8, 30, 11, 'k', 'k');
    g.text('82', 105, 11, 'o'); g.text('80', 119, 11, 'o'); g.box(115, 12, 2, 1, 'c'); g.box(115, 15, 2, 1, 'c');
    floor(g, 39, 117);
  },
  /** The walk out: a dark tunnel that opens on the bright floor. */
  tunnel(g) {
    g.box(0, 0, W, H, 'k'); g.box(0, 0, 84, H, 'd');
    for (let y = 5; y < 44; y += 7) { g.box(0, y, 82, 1, 'k'); for (let x = (y % 2) * 8; x < 82; x += 16) g.box(x, y, 1, 7, 'k'); }
    g.box(0, 44, W, 16, 'b'); g.box(0, 44, W, 1, 'k'); g.box(0, 45, W, 1, 's');
    // The mouth of the tunnel.
    g.box(86, 4, 70, 41, 'k'); g.box(89, 7, 64, 37, 'd'); g.box(89, 7, 64, 2, 'l');
    for (const x of [99, 121, 143]) { g.box(x - 4, 10, 9, 2, 'l'); g.box(x - 2, 12, 5, 1, 'c'); }
    crowd(g, 19, 3, 89, 153);
    g.box(89, 33, 64, 12, 'w'); g.box(89, 33, 64, 1, 'c'); for (let x = 94; x < 153; x += 9) g.line(x + 3, 34, x, 44, 'u');
    backstop(g, 134, 14, 1); g.box(140, 25, 1, 9, 'k');
    // Light spills onto the floor.
    for (let row = 46; row < H; row++) for (let x = 89 - (row - 45) * 2; x < 153 + (row - 45); x++) if ((x + row) % 2 === 0 && x > 0 && x < W) g.dot(x, row, row < 52 ? 'c' : 's');
    g.box(72, 10, 8, 12, 'k'); g.box(73, 11, 6, 10, 'r'); g.box(75, 13, 2, 6, 'c');
  },
  /** Draft night: the stage, the podium, a cap waiting. */
  draft(g) {
    g.box(0, 0, W, H, 'd');
    for (let x = 0; x < W; x += 10) g.box(x, 0, 5, 42, 'k');
    for (let x = 60; x < W; x += 20) lamp(g, x, 0, 10);
    // The big board.
    g.frame(72, 9, 50, 26, 'k', 's'); g.frame(74, 11, 46, 22, 'k', 'b');
    for (let row = 0; row < 4; row++) { g.box(77, 14 + row * 5, 3, 3, row ? 's' : 'o'); g.box(83, 15 + row * 5, row ? 20 : 28, 1, row ? 's' : 'c'); g.box(113, 14 + row * 5, 4, 3, row % 2 ? 'r' : 't'); }
    g.box(0, 42, W, 18, 'b'); g.box(0, 42, W, 2, 'o'); g.box(0, 44, W, 1, 'k');
    for (let x = 6; x < W; x += 12) g.box(x, 50, 6, 1, 'd');
    // Podium and cap.
    g.frame(130, 27, 22, 24, 'k', 'w'); g.box(128, 25, 26, 4, 'k'); g.box(129, 26, 24, 2, 'c'); g.box(135, 35, 12, 9, 'u'); mark(g, 'star', 138, 36);
    mark(g, 'cap', 135, 19); g.line(127, 25, 131, 17, 's'); g.box(130, 16, 3, 2, 'k');
  },
  /** The general manager's desk above the city. */
  office(g) {
    g.box(0, 0, W, H, 'd'); g.box(0, 0, W, 2, 'k');
    // The window and the skyline.
    g.frame(70, 5, 52, 32, 'k', 's'); g.box(72, 7, 48, 28, 't'); g.box(72, 7, 48, 9, 'b');
    for (const [x, w, h] of [[72, 7, 14], [80, 6, 20], [87, 9, 11], [97, 6, 22], [104, 8, 15], [113, 7, 19]]) {
      g.box(x, 35 - h, w, h, 'k'); for (let wy = 37 - h; wy < 34; wy += 4) for (let wx = x + 1; wx < x + w - 1; wx += 3) if ((wx * 3 + wy) % 5) g.dot(wx, wy, 'o');
    }
    g.box(111, 9, 5, 5, 'l'); g.box(95, 7, 2, 28, 's'); g.box(72, 21, 48, 1, 's');
    // The shelf: a cup, a ball, books.
    shelf(g, 128, 20, 28); mark(g, 'cup', 130, 8); mark(g, 'ball', 144, 13);
    shelf(g, 128, 36, 28); for (const [x, ink, h] of [[130, 'r', 9], [133, 'b', 11], [136, 'o', 8], [139, 't', 10], [142, 'c', 9]]) { g.box(x, 36 - h, 3, h, 'k'); g.box(x, 37 - h, 2, h - 1, ink); }
    g.frame(148, 27, 7, 9, 'k', 'c'); g.box(150, 29, 3, 4, 'r');
    // The desk: play board, phone, lamp.
    g.box(0, 44, W, 16, 'w'); g.box(0, 44, W, 1, 'c'); g.box(0, 45, W, 1, 'u'); g.box(0, 53, W, 1, 'u');
    g.frame(84, 38, 24, 9, 'k', 'c'); g.box(87, 40, 9, 1, 'b'); g.box(87, 42, 14, 1, 's'); g.box(87, 44, 11, 1, 's'); mark(g, 'smallBall', 102, 40);
    g.box(116, 41, 12, 5, 'k'); g.box(117, 42, 10, 3, 'r'); g.box(115, 38, 14, 3, 'k'); g.box(116, 38, 12, 1, 'r');
    g.box(72, 43, 8, 2, 'k'); g.line(76, 43, 74, 34, 's'); g.box(70, 31, 9, 4, 'k'); g.box(71, 34, 7, 1, 'l');
  },
  /** The trophy hall. */
  hall(g) {
    g.box(0, 0, W, H, 'd'); g.box(0, 0, W, 3, 'k');
    for (const x of [86, 115, 144]) lamp(g, x, 2, 9);
    for (const [x, big] of [[74, false], [101, true], [132, false]]) {
      const w = big ? 29 : 25; g.frame(x, 12, w, 34, 'k', 'u'); g.box(x + 2, 14, w - 4, 30, 'k'); g.box(x + 3, 15, w - 6, 28, 'd');
      if (big) mark(g, 'cup', x + 4, 16, { scale: 2 }); else { mark(g, 'cup', x + 7, 16); g.box(x + 3, 29, 19, 1, 'w'); mark(g, x < 100 ? 'ball' : 'star', x + 9, 32); }
      g.box(x + (w >> 1) - 6, 41, 13, 3, 'k'); g.box(x + (w >> 1) - 5, 41, 11, 2, 'o');
    }
    pennant(g, 58, 4, 11, 17, 'r', 'o'); pennant(g, 43, 4, 11, 17, 'b', 'c');
    g.box(0, 47, W, 13, 'b'); g.box(0, 47, W, 1, 'k'); for (let x = 0; x < W; x += 16) for (let y = 49; y < H; y += 6) g.box(x + ((y % 4) * 4), y, 8, 3, 'd');
    g.box(70, 52, 90, 1, 'r'); g.box(66, 53, 94, 7, 'r'); g.box(66, 53, 94, 1, 'o');
  },
  /** Lockers and a bench. */
  lockers(g) {
    g.box(0, 0, W, H, 'd'); g.box(0, 0, W, 2, 'k');
    for (let i = 0; i < 7; i++) {
      const x = 22 + i * 20; g.frame(x, 4, 19, 38, 'k', i < 3 ? 'd' : 's'); g.box(x + 2, 6, 15, 34, i < 3 ? 'k' : 'b'); if (i < 3) continue;
      g.box(x + 3, 12, 13, 27, 'd'); g.box(x + 5, 8, 9, 2, 's'); g.box(x + 3, 14, 13, 1, 's');
      if (i !== 4) mark(g, 'jersey', x + 3, 16, i === 5 ? { colors: { c: 'r', b: 'o', l: 'r' } } : i === 6 ? { colors: { c: 't', b: 'c' } } : {}); else { mark(g, 'ball', x + 6, 30); }
      if (i !== 4) mark(g, 'highTop', x + 4, 30);
    }
    g.box(0, 42, W, 18, 'b'); g.box(0, 42, W, 1, 'k'); g.box(74, 47, 80, 4, 'k'); g.box(74, 47, 80, 2, 'w'); g.box(82, 51, 3, 8, 'k'); g.box(143, 51, 3, 8, 'k');
    mark(g, 'ball', 124, 40);
  },
};
export const pageSceneNames = Object.keys(scenes);

export function pageScene(name) {
  const g = new PixelGrid(W, H, 'd');
  scenes[name](g);
  return g;
}
