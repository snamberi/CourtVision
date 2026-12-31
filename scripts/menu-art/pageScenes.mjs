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
  /** The road to the title: hills, a winding road, a trophy at the end of it. */
  road(g) {
    g.box(0, 0, W, H, 'd');
    for (const [x, y] of [[70, 6], [83, 14], [98, 5], [112, 11], [127, 4], [150, 8], [141, 15], [60, 17]]) g.dot(x, y, 'l');
    g.box(146, 3, 7, 7, 'c'); g.box(145, 4, 9, 5, 'c'); g.box(145, 4, 4, 4, 'l');
    for (let x = 0; x < W; x++) {
      const far = 26 + Math.round(5 * Math.sin(x / 13) + 3 * Math.sin(x / 6)), near = 37 + Math.round(4 * Math.sin(x / 17 + 2));
      g.box(x, far, 1, H - far, 'b'); g.dot(x, far, 's');
      g.box(x, near, 1, H - near, 't'); g.dot(x, near, 'k');
    }
    for (let y = 36; y < H; y++) {
      const t = (y - 36) / 24, x = Math.round(122 - 26 * Math.sin(t * 5.2) * (1 - t * 0.35)), w = 2 + Math.round(t * 15);
      g.box(x - w, y, w * 2 + 1, 1, 'k'); g.box(x - w + 1, y, w * 2 - 1, 1, 'u');
      if (Math.floor(t * 14) % 2 === 0) g.box(x, y, 1 + Math.round(t * 2), 1, 'c');
    }
    // The prize waits where the road ends.
    g.box(116, 29, 13, 7, 'k'); g.box(117, 30, 11, 5, 'w');
    g.stamp(['kkkkkkkkkkkkk', 'kkooooooookkk', 'k.kooolook..k', 'kk.koooook.kk', '.kkkooookkkk.', '....kook.....', '....kook.....', '...kooook....', '..kkkkkkkk...'], 116, 20);
    pennant(g, 88, 28, 6, 9, 'r', 'c'); pennant(g, 146, 26, 6, 9, 'o', 'c');
  },
  /** The street court where everyone meets: fence, rim and the lights of the block. */
  street(g) {
    g.box(0, 0, W, H, 'd');
    for (const [x, w, top] of [[0, 18, 18], [20, 14, 11], [36, 20, 21], [58, 16, 13], [76, 22, 7], [100, 14, 16], [116, 20, 9], [138, 22, 14]]) {
      g.box(x, top, w, 32, 'k'); g.box(x + 1, top + 1, w - 2, 32, 'b');
      for (let wx = x + 3; wx < x + w - 3; wx += 5) for (let wy = top + 4; wy < 36; wy += 6) g.box(wx, wy, 2, 3, (wx * 3 + wy) % 5 < 2 ? 'o' : 'd');
    }
    for (let x = 0; x < W; x += 5) for (let y = 24; y < 43; y += 5) { g.dot(x, y, 's'); g.dot(x + 1, y + 1, 's'); g.dot(x + 4, y + 1, 's'); g.dot(x + 2, y + 2, 's'); g.dot(x + 3, y + 2, 's'); }
    g.box(0, 22, W, 1, 's'); for (let x = 10; x < W; x += 30) { g.box(x, 21, 2, 23, 'k'); g.box(x, 21, 1, 23, 's'); }
    g.box(0, 43, W, 17, 'k'); g.box(0, 44, W, 16, 's'); g.box(0, 44, W, 1, 'l');
    for (let x = 60; x < W; x += 7) g.dot(x, 47 + (x % 5) * 2, 'b');
    g.line(96, 45, 80, H - 1, 'c'); g.line(140, 45, 156, H - 1, 'c'); g.box(92, 50, 53, 1, 'c');
    g.box(134, 18, 3, 28, 'k'); g.box(135, 18, 1, 28, 's'); backstop(g, 118, 13, 1);
    // Three friends waiting for a fourth.
    for (const [x, shirt, hair] of [[92, 'r', 'u'], [104, 't', 'k'], [150, 'o', 'u']]) {
      g.box(x, 34, 6, 5, 'k'); g.box(x + 1, 35, 4, 4, 'h'); g.box(x + 1, 34, 4, 2, hair);
      g.box(x - 1, 39, 8, 8, 'k'); g.box(x, 40, 6, 6, shirt); g.box(x + 1, 46, 2, 6, 'd'); g.box(x + 4, 46, 2, 6, 'd'); g.box(x, 52, 3, 1, 'k'); g.box(x + 4, 52, 3, 1, 'k');
    }
    g.box(112, 49, 4, 4, 'k'); g.box(113, 49, 2, 4, 'o'); g.box(112, 50, 4, 2, 'o'); g.dot(113, 50, 'c');
  },
  /** The arcade: a row of cabinets glowing in the dark. */
  arcade(g) {
    g.box(0, 0, W, H, 'd');
    for (let x = 0; x < W; x += 12) g.box(x, 0, 1, 46, 'k');
    g.box(0, 46, W, 14, 'k'); for (let y = 47; y < H; y += 4) for (let x = (y % 8 === 3 ? 0 : 6); x < W; x += 12) g.box(x, y, 6, 4, 'b');
    g.box(70, 3, 78, 9, 'k'); g.box(71, 4, 76, 7, 'r'); for (let x = 73; x < 146; x += 5) g.dot(x, 4 + (x % 2) * 6, 'c'); g.text('1VS1', 101, 5, 'c');
    for (const [x, side, glow] of [[66, 'b', 't'], [88, 'r', 'o'], [110, 't', 'c'], [132, 'w', 'l']]) {
      g.box(x, 15, 19, 40, 'k'); g.box(x + 1, 16, 17, 38, side); g.box(x + 2, 17, 15, 4, glow); g.box(x + 4, 18, 11, 1, 'k');
      g.box(x + 2, 22, 15, 13, 'k'); g.box(x + 3, 23, 13, 11, 'd');
      g.box(x + 3, 32, 13, 2, 'w'); g.box(x + 13, 25, 1, 7, 'c'); g.box(x + 10, 26, 3, 1, 'r'); g.box(x + 5, 27, 2, 2, 'o'); g.dot(x + 4, 24, glow); g.dot(x + 8, 24, glow);
      g.box(x + 1, 36, 17, 4, 'k'); g.box(x + 2, 36, 15, 3, 's'); g.box(x + 4, 35, 1, 3, 'k'); g.dot(x + 4, 34, 'r'); g.dot(x + 10, 37, 'r'); g.dot(x + 12, 37, 'o'); g.dot(x + 14, 37, 't');
      g.box(x + 6, 44, 7, 6, 'k'); g.box(x + 7, 45, 5, 4, 'd'); g.box(x + 9, 46, 1, 2, 'o');
      g.box(x - 1, 55, 21, 1, glow);
    }
  },
  /** A quiet desk with the story so far: books, a lamp, an open page. */
  library(g) {
    g.box(0, 0, W, H, 'd');
    for (const y of [2, 21]) {
      g.box(58, y, 102, 19, 'k'); g.box(60, y, 100, 17, 'u');
      let x = 62; const inks = ['r', 'b', 'c', 't', 'o', 's', 'r', 'w', 'b'];
      for (let n = 0; x < 157; n++) { const w = 3 + (n * 5) % 4, tall = 11 + (n * 7) % 5; if ((n + y) % 9 === 5) { x += 5; continue; } g.box(x, y + 17 - tall, w, tall, 'k'); g.box(x, y + 18 - tall, w - 1, tall - 1, inks[(n + y) % 9]); g.dot(x + 1, y + 20 - tall, 'l'); x += w; }
      g.box(58, y + 17, 102, 2, 'w');
    }
    g.box(0, 41, W, 19, 'k'); g.box(0, 42, W, 18, 'w'); g.box(0, 42, W, 1, 'c'); for (let y = 47; y < H; y += 5) g.box(0, y, W, 1, 'u');
    g.box(80, 40, 21, 3, 'k'); g.box(82, 26, 2, 15, 'o'); g.box(82, 39, 15, 2, 'o'); g.stamp(['..kkkkkkkk..', '.koooooookk.', 'koooooooooak', 'kkkkkkkkkkkk'].map(r => r.replace('a', 'o')), 77, 22);
    for (let r = 0; r < 14; r++) for (let x = 78 - r; x < 88 + r; x++) if ((x + r) % 2 === 0 && x > 60) g.dot(x, 26 + r, 'c');
    g.box(110, 44, 38, 11, 'k'); g.box(111, 44, 17, 9, 'c'); g.box(130, 44, 17, 9, 'c'); g.box(128, 44, 2, 10, 's');
    for (let y = 46; y < 52; y += 2) { g.box(113, y, 12, 1, 's'); g.box(132, y, y === 50 ? 7 : 12, 1, 's'); }
    g.line(141, 51, 152, 40, 'r'); g.line(142, 51, 153, 40, 'k');
  },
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
  /** The old college gym on a fall evening: brick, tall windows, banners, a coach's path to the door. */
  campus(g) {
    g.box(0, 0, W, H, 'd');
    for (const [x, y] of [[48, 6], [58, 12], [66, 4], [152, 6], [146, 13]]) g.dot(x, y, 'l');
    // Trees at the edges.
    for (const [x, y, ink] of [[52, 30, 't'], [152, 29, 't'], [62, 34, 'o']]) { g.box(x - 1, y + 8, 3, 12, 'k'); g.stamp(['..kkkk..', '.k1111k.', 'k111111k', 'k111111k', 'k111111k', '.k1111k.', '..kkkk..'], x - 4, y, { colors: { 1: ink } }); }
    // The gym: gable, clock, five tall windows, the doors.
    for (let i = 0; i < 12; i++) g.box(108 - i * 3 - 3, 5 + i, i * 6 + 7, 1, 'k'); for (let i = 1; i < 12; i++) g.box(108 - i * 3 - 1, 5 + i, i * 6 + 3, 1, 'u');
    g.box(70, 17, 77, 31, 'k'); g.box(71, 18, 75, 30, 'r'); for (let y = 21; y < 48; y += 4) for (let x = 72 + (y % 8 ? 0 : 3); x < 145; x += 6) g.dot(x, y, 'u');
    g.box(69, 16, 79, 2, 'c'); g.box(104, 8, 9, 7, 'k'); g.box(105, 8, 7, 6, 'c'); g.box(108, 9, 1, 3, 'k'); g.box(108, 11, 2, 1, 'k');
    for (const x of [75, 86, 122, 133]) { g.box(x, 23, 8, 16, 'k'); g.box(x + 1, 24, 6, 14, 'o'); g.box(x + 4, 24, 1, 14, 'w'); g.box(x + 1, 30, 6, 1, 'w'); }
    g.box(98, 26, 21, 22, 'k'); g.box(99, 27, 19, 21, 'c'); g.box(101, 30, 7, 18, 'k'); g.box(109, 30, 7, 18, 'k'); g.box(102, 31, 5, 16, 'w'); g.box(110, 31, 5, 16, 'w'); g.dot(106, 39, 'l'); g.dot(110, 39, 'l');
    pennant(g, 79, 40, 6, 7, 'b', 'c'); pennant(g, 128, 40, 6, 7, 'b', 'c');
    // The lawn and the path.
    g.box(0, 48, W, 12, 't'); g.box(0, 48, W, 1, 'k'); for (let x = 3; x < W; x += 9) g.dot(x, 52 + (x % 5), 'b');
    for (let y = 48; y < H; y++) { const w = 10 + (y - 48) * 2; g.box(108 - w, y, w * 2 + 1, 1, 'c'); if (y % 4 === 1) g.box(108 - w, y, w * 2 + 1, 1, 's'); }
    g.box(136, 45, 5, 5, 'k'); g.box(137, 45, 3, 5, 'o'); g.box(136, 46, 5, 3, 'o'); g.box(138, 46, 1, 3, 'k');
  },
  /** March: a full dome, the bracket on the big screen, the net about to be cut. */
  march(g) {
    g.box(0, 0, W, H, 'd'); g.box(0, 0, W, 3, 'k');
    for (const x of [66, 156]) lamp(g, x, 2, 12);
    g.frame(76, 5, 58, 25, 'k', 's'); g.frame(78, 7, 54, 21, 'k', 'k');
    for (const [y, side] of [[10, 0], [15, 0], [20, 0], [25, 0], [10, 1], [15, 1], [20, 1], [25, 1]]) g.box(side ? 121 : 81, y - 1, 8, 1, 'c');
    for (const [a, b] of [[9, 14], [19, 24]]) { g.box(89, a, 1, b - a + 1, 'c'); g.box(120, a, 1, b - a + 1, 'c'); g.box(89, (a + b) >> 1, 5, 1, 'c'); g.box(116, (a + b) >> 1, 5, 1, 'c'); }
    g.box(94, 11, 1, 11, 'o'); g.box(115, 11, 1, 11, 'o'); g.box(94, 16, 5, 1, 'o'); g.box(111, 16, 5, 1, 'o'); mark(g, 'cup', 99, 11);
    crowd(g, 33, 2); floor(g, 43, 105);
    g.box(142, 12, 2, 34, 'k'); g.box(143, 12, 1, 34, 's'); backstop(g, 134, 14, 1);
    // A ladder under the rim, for the winner.
    g.line(140, 27, 134, 50, 'k'); g.line(147, 27, 153, 50, 'k'); for (let i = 0; i < 6; i++) g.box(139 - i, 30 + i * 4, 9 + i * 2, 1, 'l');
  },
  /** Signing day: a table, a row of caps, a microphone. */
  signing(g) {
    g.box(0, 0, W, H, 'd');
    for (let y = 2; y < 34; y += 9) for (let x = 60 + (y % 2) * 8; x < W; x += 17) { g.box(x, y, 9, 5, 'b'); g.box(x + 2, y + 2, 5, 1, 's'); }
    lamp(g, 96, 0, 8); lamp(g, 134, 0, 8);
    // The player: bust behind the table.
    mark(g, 'bust', 103, 15, { scale: 2 });
    g.box(58, 34, 102, 26, 'k'); g.box(59, 35, 101, 25, 'r'); g.box(59, 35, 101, 2, 'o'); g.box(59, 44, 101, 1, 'u');
    for (const [x, ink, brim] of [[66, 'b', 'c'], [84, 't', 'k'], [132, 'o', 'r']]) g.stamp(['...kkkk....', '..k1111k...', '.k111111kk.', '.k11111111k', 'kk11kkkk22k', 'k22kk...kk.'], x, 28, { colors: { 1: ink, 2: brim } });
    g.box(124, 24, 3, 5, 'k'); g.box(124, 25, 3, 3, 's'); g.box(125, 29, 1, 6, 'k'); g.box(122, 34, 7, 1, 'k');
    g.frame(110, 38, 14, 9, 'k', 'c'); g.box(112, 40, 9, 1, 's'); g.box(112, 42, 7, 1, 's'); g.line(121, 45, 126, 38, 'b');
    pennant(g, 144, 5, 11, 20, 'r', 'c');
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
