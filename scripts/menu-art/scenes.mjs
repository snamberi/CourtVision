// Wide pixel scenes for page banners (120 x 44), the relic spin stage and its crate, and the coloured icons on
// folded sections. One drawing per scene: the three menu designs differ by palette and by the wall behind it.
// To add a page's art: write a scene here, add its name to sceneNames, then run `node scripts/menu-art/generate.mjs`.
import { PixelGrid } from './pixels.mjs';
import { blocks, fence, mark, pennant } from './stamps.mjs';

export const BANNER = { width: 120, height: 44 };
export const sceneNames = ['page-vault', 'page-shelf', 'page-shop', 'stage', 'crate', 'crate-open'];
export const iconNames = ['icon-dice', 'icon-forge', 'icon-puzzle', 'icon-mask', 'icon-hanger', 'icon-bag', 'icon-receipt', 'icon-ticket', 'icon-slot', 'icon-ultra'];

function disc(g, cx, cy, radius, ink) {
  for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++)
    if (x * x + y * y <= radius * radius + radius * .6) g.dot(cx + x, cy + y, ink);
}
/** A ball drawn as a disc with seams, lit from the upper left. */
function bigBall(g, cx, cy, r) {
  disc(g, cx, cy, r, 'k');
  for (let y = -r + 1; y < r; y++) for (let x = -r + 1; x < r; x++) {
    if (x * x + y * y > (r - 1) * (r - 1) + r * .5) continue;
    g.dot(cx + x, cy + y, x + y > r * .7 ? 'u' : x + y < -r * .5 ? 'o' : 'w');
  }
  g.box(cx, cy - r + 1, 1, 2 * r - 1, 'k'); g.box(cx - r + 1, cy, 2 * r - 1, 1, 'k');
  const bend = Math.round(r * .62);
  for (let y = -r + 2; y < r - 1; y++) {
    const x = bend + Math.round((y * y) / (r * 1.6)) - 1;
    if (x < r - 1) { g.dot(cx - x, cy + y, 'k'); g.dot(cx + x, cy + y, 'k'); }
  }
}
const glint = (g, x, y, ink = 'l') => { g.box(x - 1, y, 3, 1, ink); g.box(x, y - 1, 1, 3, ink); };
function wall(g, style, floor) {
  g.box(0, 0, g.width, g.height, 'd');
  if (style === 'blacktop') { blocks(g, 24, 'o', 'k'); for (let x = 40; x < g.width; x += 40) g.box(x, 14, 22, 10, 'k'); g.box(0, 24, g.width, floor - 24, 'k'); fence(g, 12, floor, 'd'); }
  else { g.box(0, 3, g.width, 2, 'b'); for (let x = 7; x < g.width; x += 16) g.box(x, 5, 1, floor - 5, style === 'pocket' ? 'k' : 'k'); }
  g.box(0, floor, g.width, 1, 'k'); g.box(0, floor + 1, g.width, g.height - floor - 1, 'w'); g.box(0, floor + 1, g.width, 1, 'h');
  for (let x = 4; x < g.width; x += 18) g.box(x, floor + 3, 9, 1, 'u');
}
function lamp(g, x, floor, spread = 9) {
  for (let y = 7; y < floor; y++) { const half = 2 + Math.round((y - 7) * spread / (floor - 7)); for (let col = x - half; col <= x + half; col++) if ((col + y) % 2 === 0 && g.rows[y][col] !== undefined && ['d', 'k'].includes(g.rows[y][col])) g.dot(col, y, 'b'); }
  g.box(x, 0, 1, 4, 'k'); g.box(x - 3, 4, 7, 2, 'k'); g.box(x - 2, 5, 5, 1, 'o'); g.box(x - 1, 6, 3, 1, 'l');
}
const shelf = (g, x, y, w) => { g.box(x, y, w, 3, 'k'); g.box(x, y, w, 1, 'w'); g.box(x + 1, y + 1, w - 2, 1, 'u'); };
const gemStamp = ['..kkkkk..', '.kaappvk.', 'kaapppvvk', 'kkkkkkkkk', '.kappvvk.', '..kapvk..', '...kvk...', '....k....'];
const capStamp = ['..kkkk...', '.kbssbk..', 'kbsbbbbk.', 'kbbbbbbkk', 'kccccccck', '.kkkkkkk.'];
const ringStamp = ['..ktk..', '.ktlsk.', '..kkk..', '.kooowk', 'ko...ok', 'ko...wk', '.kowwk.', '..kkk..'];
const whistleStamp = ['....kkkkkkk', '..kksssssck', '.kssskkkkkk', 'kssksk.....', 'ksskssk....', 'kbssssk....', '.kbbbk.....', '..kkk......'];

function vault(g, style) {
  wall(g, style, 37);
  shelf(g, 6, 18, 44); shelf(g, 6, 32, 44);
  mark(g, 'highTop', 9, 9); g.stamp(ringStamp, 25, 10); mark(g, 'star', 38, 11);
  g.stamp(capStamp, 10, 26); g.stamp(whistleStamp, 25, 24); mark(g, 'ball', 39, 25);
  // The round vault door: rim, bolts, and a ball for its wheel.
  const cx = 82, cy = 21;
  g.box(cx - 20, 2, 41, 36, 'k'); g.box(cx - 19, 3, 39, 34, 'b');
  disc(g, cx, cy, 17, 'k'); disc(g, cx, cy, 16, 's'); disc(g, cx, cy, 13, 'k'); disc(g, cx, cy, 12, 'b');
  for (const [x, y] of [[-14, 0], [14, 0], [0, -14], [0, 14], [-10, -10], [10, -10], [-10, 10], [10, 10]]) { g.box(cx + x - 1, cy + y - 1, 2, 2, 'c'); g.dot(cx + x, cy + y, 'k'); }
  for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.box(cx + x * 11 - (x ? 0 : 1), cy + y * 11 - (y ? 0 : 1), x ? 1 : 3, y ? 1 : 3, 't');
  bigBall(g, cx, cy, 8);
  g.box(cx + 18, cy - 9, 4, 5, 'k'); g.box(cx + 19, cy - 8, 2, 3, 's'); g.box(cx + 18, cy + 5, 4, 5, 'k'); g.box(cx + 19, cy + 6, 2, 3, 's');
  glint(g, cx - 7, cy - 14, 'l'); glint(g, 58, 8, 'o'); glint(g, 55, 27, 'c');
  pennant(g, 108, 4, 10, 18, 'r', 'c');
}

function display(g, style) {
  wall(g, style, 38);
  g.box(12, 7, 100, 32, 'k'); g.box(13, 8, 98, 30, 'b'); g.box(14, 9, 96, 28, 'd');
  for (const x of [45, 78]) { g.box(x, 8, 2, 30, 'k'); g.box(x, 8, 1, 30, 'w'); }
  for (const x of [29, 62, 95]) lamp(g, x, 35, 11);
  shelf(g, 13, 21, 98); shelf(g, 13, 35, 98);
  mark(g, 'cup', 17, 9); g.stamp(ringStamp, 32, 13);
  mark(g, 'highTop', 49, 12); mark(g, 'ball', 64, 14);
  g.stamp(whistleStamp, 82, 13); mark(g, 'star', 98, 14);
  g.stamp(capStamp, 17, 29); mark(g, 'smallBall', 33, 31); mark(g, 'shirt', 50, 30); g.stamp(gemStamp, 62, 27);
  mark(g, 'bolt', 84, 27); mark(g, 'highTop', 97, 26, { flip: true, colors: { b: 'r', s: 'w' } });
  g.box(12, 5, 100, 2, 'k'); g.box(13, 5, 98, 1, 'o');
}

function stall(g, style) {
  wall(g, style, 38);
  g.box(34, 6, 3, 34, 'k'); g.box(35, 6, 1, 34, 'w'); g.box(113, 6, 3, 34, 'k'); g.box(114, 6, 1, 34, 'w');
  g.box(37, 14, 76, 24, 'k'); g.box(38, 14, 74, 12, 'd');
  g.box(38, 15, 74, 1, 's');
  mark(g, 'jersey', 41, 15); mark(g, 'jersey', 97, 15, { colors: { c: 't', b: 'c', l: 'c' } });
  // Counter with coins, a gem and a ball.
  g.box(33, 27, 84, 13, 'k'); g.box(34, 28, 82, 2, 'h'); g.box(34, 30, 82, 9, 'w');
  for (let x = 40; x < 114; x += 12) g.box(x, 31, 1, 8, 'u');
  for (const [x, n] of [[55, 3], [62, 5], [69, 2]]) for (let i = 0; i < n; i++) { g.box(x, 26 - i * 2, 6, 2, 'k'); g.box(x + 1, 26 - i * 2, 4, 1, i % 2 ? 'w' : 'o'); }
  g.stamp(gemStamp, 78, 20); mark(g, 'ball', 88, 21);
  g.box(69, 32, 15, 6, 'k'); g.box(70, 33, 13, 4, 'c'); g.box(72, 35, 9, 1, 'b');
  // Striped awning.
  g.box(30, 3, 90, 9, 'k');
  for (let x = 31, i = 0; x < 119; x += 8, i++) { const ink = i % 2 ? 'c' : 'r'; g.box(x, 4, 8, 7, ink); g.box(x + 1, 11, 6, 2, ink); g.box(x + 1, 13, 6, 1, 'k'); g.box(x, 9, 8, 1, i % 2 ? 'h' : 'u'); }
  // Lights on a wire.
  g.stroke([[0, 5], [12, 9], [30, 6]], 'k'); for (const [x, y] of [[4, 8], [12, 11], [21, 9]]) { g.box(x, y, 2, 2, 'o'); g.dot(x, y, 'l'); }
  mark(g, 'tag', 10, 22, { colors: { b: 'o' } });
}

/** The spin stage: spotlights on an empty stand in the middle (the crate or the relic is drawn over it). */
function stage(style) {
  const g = new PixelGrid(144, 72), cx = 72;
  g.box(0, 0, 144, 72, 'k'); g.box(0, 0, 144, 58, 'd');
  if (style === 'blacktop') { fence(g, 14, 57, 'k'); g.box(0, 0, 144, 3, 'k'); }
  else for (let y = 6, row = 0; y < 57; y += 7, row++) { g.box(0, y, 144, 1, 'k'); for (let x = row % 2 ? 6 : 14; x < 144; x += 16) g.box(x, y, 1, 7, 'k'); }
  // Two beams crossing on the stand.
  for (let y = 4; y < 58; y++) {
    const t = (y - 4) / 54;
    for (const [from, to] of [[22, cx - 1], [122, cx + 1]]) {
      const mid = Math.round(from + (to - from) * t), half = Math.round(2 + t * 15);
      for (let x = mid - half; x <= mid + half; x++) if ((x + y) % 2 === 0) g.dot(x, y, 'b');
    }
  }
  // A soft glow behind the stand.
  for (let y = 18; y < 58; y++) for (let x = cx - 26; x <= cx + 26; x++) { const d = Math.hypot((x - cx) / 26, (y - 42) / 24); if (d < .62 || (d < 1 && (x + y) % 2 === 0)) g.dot(x, y, 'b'); }
  for (const x of [18, 118]) { g.box(x, 0, 9, 3, 'k'); g.box(x + 1, 3, 7, 3, 's'); g.box(x + 2, 5, 5, 1, 'l'); }
  pennant(g, 3, 8, 13, 24, 'r', 'c'); pennant(g, 128, 8, 13, 24, 't', 'c'); mark(g, 'star', 6, 16, { colors: { k: 'r' } }); mark(g, 'smallBall', 132, 17);
  // Floor and stand.
  g.box(0, 57, 144, 1, 'k'); g.box(0, 58, 144, 14, 'w'); g.box(0, 58, 144, 1, 'h'); g.line(0, 71, 34, 58, 'c'); g.line(143, 71, 109, 58, 'c');
  for (let x = 8; x < 144; x += 22) g.box(x, 63 + (x % 3) * 2, 12, 1, 'u');
  g.box(cx - 25, 60, 51, 9, 'k'); g.box(cx - 24, 61, 49, 3, 's'); g.box(cx - 24, 64, 49, 4, 'b');
  g.box(cx - 20, 53, 41, 9, 'k'); g.box(cx - 19, 54, 39, 2, 'c'); g.box(cx - 19, 56, 39, 5, 's'); g.box(cx - 19, 59, 39, 1, 'o');
  for (const [x, y] of [[40, 22], [103, 27], [51, 38], [96, 14]]) glint(g, x, y, 'c');
  return g;
}

function crate(style, open) {
  const g = new PixelGrid(36, 34);
  const front = open ? 18 : 16;
  if (open) {
    // The lid stands behind the box; light pours out in front of it.
    g.box(5, 3, 26, 12, 'k'); g.box(6, 4, 24, 10, 'u'); g.box(6, 4, 24, 1, 'w'); for (const x of [8, 25]) g.box(x, 4, 3, 10, 'w');
    for (let y = 0; y < 17; y++) { const half = 5 + Math.round((17 - y) * .55); for (let x = 18 - half; x < 18 + half; x++) if (half - Math.abs(x + .5 - 18) > 5 || (x + y) % 2 === 0) g.dot(x, y, y > 11 ? 'l' : (x + y) % 2 ? 'o' : 'l'); }
    g.box(3, 14, 30, 5, 'k'); g.box(5, 15, 26, 3, 'l');
  } else {
    g.box(5, 4, 26, 6, 'k'); g.box(3, 8, 30, 8, 'k');
    g.box(6, 5, 24, 5, 'w'); g.box(6, 5, 24, 1, 'h'); g.box(4, 9, 28, 5, 'w'); g.box(4, 9, 28, 1, 'h');
  }
  g.box(3, front, 30, 34 - front, 'k'); g.box(4, front, 28, 33 - front, 'u'); g.box(4, front, 28, 1, 'w');
  for (const x of [7, 26]) for (const [y, h] of open ? [[front, 33 - front]] : [[5, 9], [front, 33 - front]]) { g.box(x, y, 3, h, 'o'); g.box(x + 2, y, 1, h, 'w'); }
  const plate = open ? front + 2 : 14;
  g.box(13, plate, 10, 12, 'k'); g.box(14, plate + 1, 8, 10, 'c');
  g.stamp(['.111.', '1...1', '....1', '..11.', '..1..', '.....', '..1..'], 16, plate + 2, { colors: { 1: 'r' } });
  for (const [x, y] of [[4, front], [31, front], [4, 32], [31, 32]]) g.dot(x, y, 'k');
  if (!open) { glint(g, 33, 5, 'l'); glint(g, 2, 6, 'o'); }
  return g;
}

export function scene(style, name) {
  if (name === 'stage') return stage(style);
  if (name === 'crate' || name === 'crate-open') return crate(style, name === 'crate-open');
  const g = new PixelGrid(BANNER.width, BANNER.height);
  ({ 'page-vault': vault, 'page-shelf': display, 'page-shop': stall })[name](g, style);
  return g;
}

/** 20 x 20 coloured icons, on the same grid as equipment.mjs. */
export function icon(style, name) {
  const g = new PixelGrid(20, 20);
  switch (name) {
    case 'icon-dice':
      g.frame(1, 6, 11, 12, 'k', 'c'); g.box(2, 16, 9, 1, 'h');
      for (const [x, y] of [[3, 8], [8, 8], [5, 11], [3, 14], [8, 14]]) g.box(x, y, 2, 2, 'r');
      g.frame(10, 1, 9, 10, 'k', 'r'); g.box(11, 9, 7, 1, 'u'); for (const [x, y] of [[12, 3], [15, 6]]) g.box(x, y, 2, 2, 'c');
      break;
    case 'icon-forge':
      g.stamp(['...kkkkkkkkkkkk.', 'kkkkssssssssssk.', 'kssssssssssssk..', '.kkssssssssskk..', '...kkbbbbbkk....', '.....kbbbk......', '....kkbbbkk.....', '...kbbbbbbbk....', '..kkkkkkkkkkk...'], 2, 9);
      g.stamp(['.kkkk...', 'kwwwwk..', 'kwwwwkkk', 'kuuuukok', '.kkkkkok', '.....kok', '......k.'], 9, 1); glint(g, 5, 6, 'o'); g.dot(3, 3, 'l'); g.dot(8, 7, 'l');
      break;
    case 'icon-puzzle':
      g.frame(2, 2, 8, 8, 'k', 'o'); g.frame(10, 2, 8, 8, 'k', 't'); g.frame(2, 10, 8, 8, 'k', 'r'); g.frame(11, 11, 8, 8, 'k', 'c');
      g.frame(8, 4, 4, 4, 'k', 'o'); g.box(8, 5, 3, 2, 'o'); g.frame(4, 8, 4, 4, 'k', 'r'); g.box(5, 9, 2, 2, 'r'); g.box(3, 3, 5, 1, 'l');
      break;
    case 'icon-mask':
      g.stamp(['....kkkkkkkk....', '..kkbbbbbbbbkk..', '.kbbbbkkkkbbbbk.', '.kbbbkccccKbbbk.', 'kbbbbkkkkccbbbbk', 'kbbbbbbbkcckbbbk', 'kbbbbbbkcckbbbbk', 'kbbbbbbkcckbbbbk', 'kbbbbbbbkkbbbbbk', '.kbbbbbkcckbbbk.', '.kbbbbbkcckbbbk.', '..kkbbbbkkbbkk..', '....kkkkkkkk....'].map(r => r.replace('K', 'k')), 2, 4, { colors: { b: 'u' } });
      break;
    case 'icon-hanger':
      g.stroke([[10, 5], [10, 3], [12, 2]], 'k'); g.stamp(['.....kkkk.....', '...kkwwwwkk...', '.kkttkkkkttkk.', 'kttttttttttttk', 'ktkttttttttktk', 'kkkttttttttkkk', '..kttttttttk..', '..ktccccccck..', '..kttttttttk..', '..kttttttttk..', '..kkkkkkkkkk..'], 3, 6);
      break;
    case 'icon-bag':
      g.stroke([[6, 7], [6, 4], [13, 4], [13, 7]], 'k'); g.frame(1, 7, 18, 11, 'k', 'b'); g.box(2, 8, 16, 1, 's'); g.box(4, 8, 2, 9, 'c'); g.box(14, 8, 2, 9, 'c'); g.box(8, 11, 4, 3, 'k'); g.box(9, 12, 2, 1, 'o');
      break;
    case 'icon-receipt':
      g.frame(4, 1, 12, 17, 'k', 'c'); for (let x = 4; x < 16; x += 3) g.box(x, 17, 2, 2, x % 2 ? '.' : 'k'); g.box(5, 2, 10, 1, 'l');
      for (const [y, w, ink] of [[4, 6, 'b'], [7, 7, 's'], [9, 5, 's'], [11, 7, 's']]) g.box(6, y, w, 1, ink); g.box(6, 14, 3, 1, 'r'); g.box(11, 13, 3, 2, 'o');
      break;
    case 'icon-ticket':
      g.stamp(['.kkkkkkkkkkkkkkkk.', 'koooooooooooooook.', 'kolllllkcckooooowk', '.koooookcckooookk.', '.koooookcckoooowk.', 'koooooowkkwoooooWk', 'kwwwwwwwwwwwwwwwwk', '.kkkkkkkkkkkkkkkk.'].map(r => r.replace('W', 'w')), 1, 6); mark(g, 'star', 6, 6, { colors: { k: 'o', o: 'r', w: 'u' } });
      break;
    case 'icon-slot':
      g.frame(2, 2, 16, 16, 'k', 'b'); g.frame(4, 4, 12, 12, 'k', 'd'); for (const [x, y] of [[2, 2], [16, 2], [2, 16], [16, 16]]) g.box(x, y, 2, 2, 'o');
      g.box(9, 6, 2, 8, 'c'); g.box(6, 9, 8, 2, 'c');
      break;
    case 'icon-ultra':
      g.stamp(gemStamp, 1, 9); mark(g, 'star', 10, 2); glint(g, 4, 5, 'l'); glint(g, 16, 14, 'l'); mark(g, 'smallBall', 12, 15);
      break;
  }
  return g;
}
