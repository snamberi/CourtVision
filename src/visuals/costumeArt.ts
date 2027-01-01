import type { CostumeKind } from '../profile/avatar';
import { mix } from './playerSprite';
import { PLAYER_INK } from './arcadeFace';
import { paintCuffs, paintLegPads, type ArcadeStance, type GarmentCut, type WardrobeRect as Rect, type WardrobeShade as Shade } from './wardrobeFit';

/*
 * The costumes: outfits with a cut and one strong emblem of their own. Each is a job, a sport or a day out, drawn from
 * scratch. `r` paints only where the garment already has cloth; `free` lays new cloth (a poncho, wide sleeves).
 */

export const flatCloth = (c: string): Shade => ({ c, l: mix(c, '#fff3df', .12), d: mix(c, PLAYER_INK, .22) });

/** Paint a small emblem from rows of letters; anything without a colour is left alone. */
export function stamp(r: Rect, x: number, y: number, rows: readonly string[], colors: Record<string, string>) {
  rows.forEach((row, dy) => {
    for (let start = 0; start < row.length;) {
      let end = start + 1;
      while (end < row.length && row[end] === row[start]) end++;
      const color = colors[row[start]];
      if (color) r(x + start, y + dy, end - start, 1, color);
      start = end;
    }
  });
}

const DIGITS = {
  two: ['######', '######', '....##', '....##', '######', '######', '##....', '##....', '######', '######'],
  four: ['##..##', '##..##', '##..##', '##..##', '######', '######', '....##', '....##', '....##', '....##'],
};
const BOLT = ['.....#####', '....#####.', '...#####..', '..#####...', '.########.', '.#######..', '....####..', '...####...', '...###....', '..###.....', '..##......', '.##.......', '.#........'];
const LEAF = ['...#...', '..###..', '#.###.#', '#######', '.#####.', '..###..', '...|...', '...|...'];
const HEX = ['..###..', '.#ooo#.', '#ooooo#', '#ooooo#', '#ooooo#', '.#ooo#.', '..###..'];
const BALL = ['...#####...', '..#oo#oo#..', '.#ooo#ooo#.', '#o#oo#oo#o#', '#oo#o#o#oo#', '###########', '#oo#o#o#oo#', '#o#oo#oo#o#', '.#ooo#ooo#.', '..#oo#oo#..', '...#####...'];
const GAUGE = ['..#####..', '.#ooooo#.', '#oooo/oo#', '#ooo/ooo#', '#oo//ooo#', '#ooooooo#', '#o|o|o|o#', '.#ooooo#.', '..#####..'];
const BLOSSOM = ['.##.', '#oo#', '#oo#', '.##.'];

interface Costume { r: Rect; free: Rect; cut: GarmentCut; stance: ArcadeStance; main: Shade; trim: Shade }

export function drawCostume(kind: CostumeKind, { r, free, cut, stance, main, trim }: Costume) {
  const long = (top = main, pants = main) => { cut.top(top); cut.long(top); cut.trousers(pants); };
  /** The far side of the chest is in shadow, so a stripe or panel changes shade there. */
  const across = (x: number, y: number, w: number, h: number, s: Shade) => { r(x, y, w, h, s.c); if (x + w > 58) r(Math.max(58, x), y, x + w - Math.max(58, x), h, s.d); };
  const cuffs = (s: Shade, h = 3) => paintCuffs(r, stance, s, h);
  const legs = (dx: number, y: number, w: number, h: number, s: Shade) => paintLegPads(r, stance, dx, y, w, h, s);
  switch (kind) {
    case 'shotClock': {
      // The whole chest is the clock: a dark screen, "24" in lamps, and the red light strip round the edges.
      long();
      const red = flatCloth('#ff3b30');
      r(41, 50, 18, 14, '#05070c'); r(41, 50, 18, 1, '#454c60'); r(41, 63, 18, 1, '#454c60');
      stamp(r, 43, 52, DIGITS.two, { '#': trim.c }); stamp(r, 51, 52, DIGITS.four, { '#': trim.c });
      across(39, 66, 23, 1, red); r(38, 47, 7, 1, red.c); r(56, 47, 7, 1, red.d);
      legs(-4, 72, 1, 12, red); cuffs(red, 1);
      return;
    }
    case 'marchingBand': {
      const white = flatCloth('#f3efe6');
      long(main, white);
      across(39, 65, 23, 2, white); r(48, 65, 4, 2, trim.d);
      r(44, 45, 13, 4, trim.c); r(44, 47, 13, 1, trim.d);
      for (const [i, y] of [51, 55, 59, 62].entries()) {
        const w = 17 - i * 2;
        r(50 - (w >> 1), y, w, 2, trim.c); r(50 - (w >> 1), y + 1, w, 1, trim.d); r(49, y, 2, 2, '#fff0b8');
      }
      free(34, 46, 10, 3, trim.c); free(57, 46, 9, 3, trim.d); free(35, 46, 7, 1, '#ffe39a');
      for (let x = 34; x < 43; x += 2) free(x, 49, 1, 2, trim.c);
      for (let x = 58; x < 66; x += 2) free(x, 49, 1, 2, trim.d);
      cuffs(trim, 2); legs(-4, 70, 2, 16, main);
      return;
    }
    case 'warmupRobe': {
      // A boxing-style robe over bare shins: wide shawl collar, tied sash, a stripe round the hem.
      cut.top(main); cut.long(main);
      free(38, 66, 23, 6, main.c); free(37, 72, 25, 6, main.c); free(57, 66, 5, 12, main.d); free(50, 68, 1, 10, main.d);
      r(45, 46, 11, 12, '#e9edf2'); r(53, 46, 3, 12, '#c3cad6');
      for (let i = 0; i < 17; i++) {
        const near = 41 + Math.floor(i * .5), far = 55 - Math.floor(i * .4);
        r(near, 46 + i, 6, 1, trim.c); r(far, 46 + i, 6, 1, trim.d); r(near + 5, 46 + i, 1, 1, trim.d);
      }
      across(39, 62, 23, 3, trim); r(39, 64, 23, 1, trim.d);
      r(45, 61, 5, 5, trim.l); r(46, 63, 3, 1, trim.d);
      r(44, 66, 3, 9, trim.c); r(48, 66, 3, 7, trim.d); r(44, 74, 3, 1, trim.l); r(48, 72, 3, 1, trim.l);
      r(37, 75, 20, 2, trim.c); r(57, 75, 5, 2, trim.d);
      cuffs(trim, 4);
      return;
    }
    case 'catcher': {
      // Ribbed chest protector and knee guards over a cream kit.
      long(trim, trim);
      const strap = '#3b2a2a';
      r(28, 52, 12, 2, strap); r(61, 52, 6, 2, strap); r(39, 64, 23, 1, strap);
      r(39, 47, 8, 6, main.c); r(54, 47, 8, 6, main.d); r(39, 47, 6, 1, main.l);
      const seam = mix(main.c, PLAYER_INK, .5);
      r(40, 50, 21, 13, seam); r(42, 63, 17, 3, seam); r(45, 66, 11, 2, seam);
      r(41, 50, 19, 12, main.c); r(57, 50, 3, 12, main.d); r(43, 62, 15, 3, main.c); r(46, 65, 9, 2, main.d);
      r(47, 48, 7, 2, trim.d);
      for (const y of [53, 56, 59, 62]) { r(41, y, 19, 1, seam); r(42, y + 1, 14, 1, main.l); }
      r(50, 51, 1, 15, main.d);
      legs(-6, 74, 11, 11, main); legs(-4, 75, 6, 3, flatCloth(main.l));
      for (const y of [79, 81, 83]) legs(-6, y, 11, 1, flatCloth(seam));
      return;
    }
    case 'pitCrew': {
      long();
      across(35, 46, 28, 6, trim); r(44, 46, 13, 2, trim.d); r(46, 48, 9, 1, WHITE);
      r(30, 50, 4, 14, trim.c); r(66, 50, 4, 14, trim.d);
      for (let row = 0; row < 2; row++) for (let i = 0; i < 8; i++) {
        r(39 + i * 3, 54 + row * 3, 3, 3, (i + row) % 2 ? '#fbfcfd' : '#1b1f2b');
      }
      r(50, 60, 1, 7, main.d); across(39, 65, 23, 2, trim); r(48, 65, 4, 2, '#1b1f2b');
      legs(-5, 70, 3, 16, trim);
      return;
    }
    case 'poncho': {
      // One wide sheet from the neck to the thighs, over the arms.
      long(flatCloth(main.d), flatCloth('#2d3a4f'));
      for (let y = 46; y < 71; y++) {
        const spread = Math.min(16, y - 46), left = 41 - Math.round(spread * .86), right = 60 + Math.round(spread * .66);
        for (let x = left; x < right; x++) {
          const hem = 70 - Math.floor(Math.abs(x - 49) * .46);
          if (y >= hem) continue;
          const fold = (x - 49) / (4 + spread) * 4;
          free(x, y, 1, 1, y >= hem - 2 ? main.l : x > 60 || Math.abs(fold - 3.2) < .3 || Math.abs(fold + 3.2) < .24 ? main.d : main.c);
        }
      }
      r(42, 45, 17, 3, main.d); r(44, 46, 12, 1, main.l);
      stamp(free, 44, 51, BOLT, { '#': trim.c });
      for (const [x, y] of [[36, 54], [40, 61], [58, 53], [61, 59], [55, 63]] as const) { free(x + 1, y, 1, 1, '#d7f0ff'); free(x, y + 1, 2, 2, '#a5dcff'); }
      return;
    }
    case 'leafCoat': {
      const lining = flatCloth('#4a352b');
      long(main, lining); cut.coat(main, lining.c);
      r(46, 47, 9, 21, '#efe0c0'); r(52, 47, 3, 21, '#d2bd97');
      r(43, 47, 4, 20, main.d); r(54, 47, 3, 20, main.d); r(43, 47, 3, 6, main.l); r(56, 47, 3, 6, main.l);
      const gold = { '#': trim.c, '|': '#7a4a1c' }, pale = { '#': '#ffd97a', '|': '#7a4a1c' }, amber = { '#': '#e88a2c', '|': '#7a4a1c' };
      stamp(r, 31, 51, LEAF, gold); stamp(r, 38, 57, LEAF, pale); stamp(r, 56, 54, LEAF, amber);
      stamp(r, 38, 70, LEAF, gold); stamp(r, 52, 73, LEAF, gold); stamp(r, 53, 65, LEAF, pale); stamp(r, 63, 52, LEAF, gold);
      cuffs(flatCloth(main.d), 2);
      return;
    }
    case 'dockhand': {
      const shirt = flatCloth('#f4e9d2');
      long(shirt, flatCloth('#2c3242'));
      for (let y = 50; y < 65; y += 4) { r(27, y, 31, 2, trim.c); r(58, y, 14, 2, trim.d); }
      r(39, 47, 8, 20, main.c); r(54, 47, 8, 20, main.d); r(46, 47, 1, 20, main.d); r(39, 47, 2, 18, main.l);
      for (const y of [53, 58, 63]) r(44, y, 2, 2, '#e2b04a');
      r(55, 57, 5, 1, main.c); r(39, 66, 23, 2, '#3a2418'); r(48, 65, 5, 3, '#e2b04a'); r(50, 66, 2, 1, '#3a2418');
      legs(-6, 82, 13, 3, flatCloth('#465066'));
      return;
    }
    case 'ranger': {
      // Chest pockets, and a rolled-up bed tied across the body.
      long(main, flatCloth('#5b6238'));
      r(44, 46, 5, 4, main.l); r(53, 46, 5, 4, main.d); r(50, 49, 1, 17, main.d);
      for (const x of [41, 52]) { r(x, 53, 8, 7, main.d); r(x + 1, 55, 6, 4, main.c); r(x, 53, 8, 2, main.l); r(x + 3, 55, 2, 1, '#6a5528'); }
      r(39, 65, 23, 2, '#5a3d22'); r(48, 65, 4, 2, '#e2b04a');
      // The roll is round: lit along the top, dark underneath, with a coil showing at the end over the shoulder.
      for (let i = 0; i < 25; i++) {
        const x = 37 + i, y = 45 + Math.round(i * .8), tie = [7, 8, 17, 18].includes(i);
        const [top, middle, under] = tie ? ['#7a5632', '#5a3d22', '#3a2414'] : ['#ffb277', trim.c, mix(trim.c, PLAYER_INK, .32)];
        r(x, y, 1, 8, middle); r(x, y, 1, 2, top); r(x, y + 6, 1, 2, under);
      }
      free(35, 43, 5, 7, trim.d); free(34, 44, 7, 5, trim.d); free(35, 44, 5, 5, trim.c); free(36, 45, 3, 3, '#ffb277'); free(37, 46, 2, 1, trim.d); free(37, 47, 1, 1, trim.d);
      cuffs(flatCloth(main.d), 2);
      return;
    }
    case 'diveSuit': {
      // A copper collar ring, a pressure gauge and ribbed air hoses.
      long();
      const ring = mix(trim.c, '#ffe2ae', .5), lead = '#9aa6b8';
      r(39, 46, 23, 6, trim.c); r(40, 46, 20, 1, ring); r(39, 51, 23, 1, mix(trim.c, PLAYER_INK, .45)); r(56, 47, 6, 4, trim.d);
      for (const x of [41, 46, 53, 58]) r(x, 48, 2, 2, '#ffe2ae');
      for (let y = 52; y < 65; y++) { r(41, y, 3, 1, y % 2 ? '#c9d1dc' : '#6d7789'); r(58, y, 3, 1, y % 2 ? '#a9b3c2' : '#5a6477'); }
      stamp(r, 46, 53, GAUGE, { '#': trim.c, o: '#fdf3da', '/': '#d8322f', '|': '#4a4f5c' });
      across(39, 65, 23, 3, flatCloth('#262b38')); for (const x of [41, 47, 53]) r(x, 65, 4, 3, lead);
      cuffs(trim, 2); legs(-3, 76, 5, 3, flatCloth(mix(main.c, '#8fd8ff', .28)));
      return;
    }
    case 'kiteTunic': {
      const white = flatCloth('#f5f1e6'), spar = '#a05a2a', tail = '#e8505f';
      long(main, white);
      free(37, 66, 24, 7, main.c); free(56, 66, 5, 7, main.d); free(37, 72, 24, 1, main.d);
      r(45, 46, 11, 3, trim.c); r(45, 48, 11, 1, trim.d);
      // The kite: short at the top, long at the bottom, with a tail that wanders off down the tunic.
      const half = [0, 1, 2, 3, 5, 6, 7, 6, 6, 5, 4, 4, 3, 2, 1, 0];
      half.forEach((w, i) => { free(50 - w, 50 + i, w * 2 + 1, 1, trim.c); free(50, 50 + i, w + 1, 1, '#ecd9ae'); free(50 - w, 50 + i, 1, 1, spar); free(50 + w, 50 + i, 1, 1, spar); });
      free(43, 56, 15, 1, spar); free(50, 50, 1, 16, spar);
      stamp(free, 45, 52, ['....', '..##', '.###', '####'], { '#': '#ffb347' }); stamp(free, 51, 57, ['#####', '####.', '###..', '##...'], { '#': '#ffb347' });
      for (const [x, y] of [[49, 66], [48, 67], [47, 68], [47, 69], [48, 70], [49, 71]] as const) free(x, y, 1, 1, spar);
      free(45, 67, 2, 2, tail); free(48, 68, 2, 1, tail); free(49, 72, 2, 2, tail); free(52, 71, 2, 2, tail); free(51, 72, 1, 1, spar);
      cuffs(trim, 2);
      return;
    }
    case 'flannel': {
      cut.top(trim); cut.long(main); cut.trousers(flatCloth('#465e7e'));
      const line = mix(main.c, PLAYER_INK, .5), yarn = '#f0c060';
      r(39, 47, 8, 20, main.c); r(54, 47, 8, 20, main.d);
      const plaid = (x0: number, w: number, dim: number) => {
        for (let y = 48; y < 67; y++) for (let x = x0; x < x0 + w; x++) {
          const v = x % 6 < 2, h = y % 6 < 2;
          if (v && h) r(x, y, 1, 1, line); else if (v || h) r(x, y, 1, 1, mix(main.c, PLAYER_INK, .26 + dim)); else if (x % 6 === 4 || y % 6 === 4) r(x, y, 1, 1, mix(main.c, yarn, .42 - dim));
        }
      };
      plaid(27, 20, 0); plaid(54, 18, .14);
      r(46, 49, 1, 18, line); r(54, 49, 1, 18, line);
      r(43, 46, 4, 3, main.l); r(54, 46, 4, 3, main.c); r(47, 50, 7, 1, trim.d);
      return;
    }
    case 'skiSuit': {
      long();
      const teal = '#2fd0c0', cream = '#fdf0d8';
      const zigzag = (base: number, color: string, tall: number) => {
        for (let x = 27; x < 72; x++) { const step = Math.abs(((x - 50) % 10 + 10) % 10 - 5); r(x, base - step + 3, 1, tall, x > 60 ? mix(color, PLAYER_INK, .2) : color); }
      };
      zigzag(52, trim.c, 3); zigzag(56, cream, 2); zigzag(59, teal, 3);
      r(43, 45, 15, 4, trim.c); r(43, 48, 15, 1, trim.d); r(50, 46, 1, 5, cream);
      across(39, 66, 23, 2, flatCloth(teal)); r(48, 66, 4, 2, cream);
      legs(-5, 70, 3, 16, trim); legs(-2, 70, 1, 16, flatCloth(teal));
      return;
    }
    case 'beekeeper': {
      long();
      r(44, 46, 13, 3, main.d); r(50, 49, 1, 18, main.d);
      const comb = { '#': '#a8620f', o: trim.c };
      stamp(r, 43, 50, HEX, comb); stamp(r, 49, 50, HEX, { '#': '#a8620f', o: '#ffd36b' }); stamp(r, 46, 55, HEX, comb); stamp(r, 52, 55, HEX, comb);
      r(39, 65, 23, 2, main.d); r(39, 65, 23, 1, mix(main.d, PLAYER_INK, .16));
      cuffs(trim, 3); legs(-6, 80, 13, 4, trim);
      return;
    }
    case 'popcornCoat': {
      // Candy stripes from the collar to the hem, and a pocket that popped over.
      long(main, flatCloth('#2b2c38')); cut.coat(main, main.d);
      for (let x = 28; x < 72; x += 6) { r(x, 46, 3, 37, x > 56 ? trim.d : trim.c); }
      r(44, 46, 13, 3, main.c); r(45, 47, 4, 4, '#2b2c38'); r(52, 47, 4, 4, '#2b2c38'); r(49, 48, 3, 2, '#4b4d60');
      r(50, 52, 1, 31, main.d);
      const tub = '#7e1a22', shell = '#b9801c';
      r(51, 60, 10, 8, tub); r(52, 61, 8, 1, '#a82a32'); r(52, 66, 8, 1, '#5c1118');
      for (const [x, y] of [[50, 57], [53, 55], [56, 56], [59, 58], [52, 58], [55, 58]] as const) { r(x, y, 4, 4, shell); }
      for (const [x, y] of [[50, 57], [53, 55], [56, 56], [59, 58], [52, 58], [55, 58]] as const) { r(x, y, 3, 3, '#ffe28a'); r(x, y, 2, 1, '#fff8dc'); }
      cuffs(trim, 2);
      return;
    }
    case 'choirRobe': {
      cut.top(main); cut.long(main); cut.trousers(main); cut.coat(main, main.c);
      free(26, 57, 12, 7, main.c); free(26, 63, 11, 1, main.d); free(63, 56, 9, 7, main.d); free(26, 57, 2, 6, main.l);
      for (const [x, y] of [[42, 68], [47, 70], [52, 68], [56, 70]] as const) r(x, y, 1, 83 - y, main.d);
      r(45, 45, 12, 4, '#f7f3ea'); r(50, 45, 1, 4, '#cfcabd');
      for (let i = 0; i < 18; i++) {
        const near = 40 + Math.floor(i * .5), far = 56 - Math.floor(i * .43);
        r(near, 47 + i, 6, 1, trim.c); r(far, 47 + i, 6, 1, i < 14 ? trim.d : trim.c); r(near, 47 + i, 1, 1, '#ffe39a');
      }
      r(48, 65, 7, 1, trim.c); r(49, 66, 5, 1, trim.c); r(50, 67, 3, 1, trim.d);
      free(26, 61, 12, 2, trim.c); free(63, 60, 9, 2, trim.d);
      r(36, 80, 26, 1, trim.d);
      return;
    }
    case 'conductor': {
      long();
      r(45, 46, 11, 7, WHITE); r(49, 47, 3, 8, '#a8323a'); r(48, 47, 5, 2, '#a8323a');
      r(42, 47, 4, 6, main.l); r(44, 52, 4, 3, main.l); r(55, 47, 4, 6, main.d); r(53, 52, 4, 3, main.d); r(50, 55, 1, 12, main.d);
      for (const y of [55, 59, 63]) { r(44, y, 3, 2, trim.c); r(54, y, 3, 2, trim.c); r(44, y, 1, 1, '#fff0b8'); r(54, y, 1, 1, '#fff0b8'); }
      // A watch chain from the middle button.
      for (const [x, y] of [[47, 60], [48, 61], [49, 62], [50, 62], [51, 62], [52, 61], [53, 60]] as const) r(x, y, 1, 1, trim.c);
      cuffs(trim, 1); legs(-4, 70, 1, 16, trim);
      free(35, 46, 7, 2, trim.c); free(59, 46, 6, 2, trim.d);
      return;
    }
    case 'constellation': {
      long(main, flatCloth('#262238'));
      const thread = mix(main.c, '#b9a4ff', .62), stars = [[41, 57], [45, 52], [51, 54], [56, 50], [57, 58], [51, 62], [44, 63]] as const;
      const join = ([ax, ay]: readonly [number, number], [bx, by]: readonly [number, number]) => {
        const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
        for (let i = 0; i <= steps; i++) r(Math.round(ax + (bx - ax) * i / steps) + 1, Math.round(ay + (by - ay) * i / steps) + 1, 1, 1, thread);
      };
      for (const [a, b] of [[0, 1], [1, 2], [2, 3], [2, 5], [5, 4], [5, 6]] as const) join(stars[a], stars[b]);
      for (const [i, [x, y]] of stars.entries()) { r(x + 1, y, 1, 3, trim.c); r(x, y + 1, 3, 1, trim.c); if (i % 3 === 2) r(x, y, 3, 3, trim.c); r(x + 1, y + 1, 1, 1, '#ffffff'); }
      r(33, 53, 1, 3, trim.c); r(32, 54, 3, 1, trim.c); r(65, 56, 1, 1, trim.c); r(36, 59, 1, 1, trim.c); r(63, 52, 1, 1, trim.c);
      r(44, 46, 13, 3, main.l); r(39, 66, 23, 2, main.l); r(58, 66, 4, 2, main.c); cuffs(flatCloth(main.l), 2);
      return;
    }
    case 'ringerTee': {
      cut.top(main); cut.short(main); cut.trousers(flatCloth('#465e7e'));
      r(44, 47, 13, 3, trim.c); r(47, 47, 7, 1, trim.d); r(33, 54, 8, 3, trim.c); r(61, 53, 6, 3, trim.d);
      stamp(r, 45, 53, BALL, { '#': '#4a2016', o: '#ef7d2a' }); r(47, 55, 2, 1, '#ffb878'); r(46, 56, 1, 1, '#ffb878');
      return;
    }
    case 'skydiver': {
      // Shoulder, chest and leg straps with steel buckles.
      long();
      const steel = '#d5dde8', loop = '#8a95a8';
      r(44, 46, 13, 3, main.l);
      r(42, 47, 4, 19, trim.c); r(55, 47, 4, 19, trim.c); r(42, 47, 1, 19, trim.l);
      r(42, 55, 17, 3, trim.c); r(48, 54, 5, 5, steel); r(49, 55, 3, 3, loop); r(50, 54, 1, 5, steel);
      r(39, 64, 23, 3, trim.c); r(42, 50, 4, 2, steel); r(55, 50, 4, 2, loop); r(42, 63, 4, 2, steel); r(55, 63, 4, 2, loop);
      legs(-7, 71, 14, 3, trim); legs(-2, 71, 3, 3, flatCloth(steel));
      cuffs(trim, 2);
      return;
    }
    case 'cruiseCoat': {
      const white = flatCloth('#f6f3ea');
      long(main, white);
      free(37, 66, 25, 6, main.c); free(56, 66, 6, 6, main.d); free(37, 71, 25, 1, main.d); r(50, 60, 1, 11, main.d);
      r(46, 46, 9, 9, '#dfe5ee'); r(49, 47, 3, 8, main.d);
      for (let i = 0; i < 14; i++) { r(42 + Math.floor(i * .5), 47 + i, 5, 1, white.c); r(55 - Math.floor(i * .4), 47 + i, 5, 1, white.d); }
      for (const y of [62, 66]) { r(44, y, 3, 2, trim.c); r(54, y, 3, 2, trim.c); r(44, y, 1, 1, '#fff0b8'); r(54, y, 1, 1, '#fff0b8'); }
      free(34, 46, 9, 3, trim.c); free(58, 46, 8, 3, trim.d); free(34, 48, 9, 1, trim.d);
      cuffs(trim, 1); r(28, 60, 11, 1, trim.c); r(63, 59, 8, 1, trim.d);
      return;
    }
  }
}

const WHITE = '#fff3df';

/** The sailor suit: a wide collar with two stripes, and a plain knotted tie. */
export function drawSailor(r: Rect, cut: GarmentCut, main: Shade, trim: Shade) {
  cut.top(main); cut.short(main); cut.trousers(trim);
  for (let i = 0; i < 11; i++) {
    const near = 38 + Math.floor(i * .8), far = 62 - Math.floor(i * .8);
    r(near, 46 + i, 9 - Math.floor(i * .35), 1, trim.c); r(far - 8 + Math.floor(i * .35), 46 + i, 9 - Math.floor(i * .35), 1, trim.d);
    r(near + 2, 46 + i, 1, 1, main.c); r(far - 2, 46 + i, 1, 1, main.d);
  }
  r(46, 55, 9, 3, trim.c); r(46, 55, 9, 1, trim.l); r(49, 55, 3, 4, trim.l); r(46, 58, 3, 6, trim.c); r(47, 58, 3, 7, trim.c); r(51, 58, 3, 6, trim.d); r(52, 58, 2, 5, trim.d);
  r(33, 54, 8, 3, trim.c); r(33, 55, 8, 1, main.c); r(61, 53, 6, 3, trim.d); r(61, 54, 6, 1, main.d);
}

/** The kimono: one side folded over the other, a wide sash with a cord, and a branch of blossoms down to the ankles. */
export function drawKimono(r: Rect, free: Rect, cut: GarmentCut, main: Shade, trim: Shade) {
  cut.top(main); cut.long(main); cut.trousers(main); cut.coat(main, main.c);
  free(27, 58, 10, 9, main.c); free(27, 66, 10, 1, trim.c); free(65, 57, 7, 9, main.d); free(65, 65, 7, 1, trim.d);
  r(46, 46, 9, 5, main.d);
  for (let i = 0; i < 13; i++) { r(55 - Math.floor(i * .45), 46 + i, 4, 1, trim.d); r(54 - Math.floor(i * .45), 46 + i, 1, 1, '#ffffff'); }
  for (let i = 0; i < 13; i++) { r(42 + Math.floor(i * .75), 46 + i, 4, 1, trim.c); r(46 + Math.floor(i * .75), 46 + i, 1, 1, '#ffffff'); }
  r(39, 57, 23, 10, trim.c); r(58, 57, 4, 10, trim.d); r(39, 57, 19, 1, trim.l); r(39, 61, 23, 2, '#e8b84a'); r(48, 60, 5, 4, '#f5d47c'); r(49, 61, 3, 2, '#b98a2a');
  // It falls straight to the ankles, one edge over the other.
  free(38, 67, 24, 21, main.c); free(57, 67, 5, 21, main.d); free(38, 86, 24, 2, trim.c); free(57, 86, 5, 2, trim.d);
  for (let i = 0; i < 19; i++) r(47 + Math.floor(i / 5), 67 + i, 1, 1, main.d);
  r(40, 78, 1, 6, '#8a5a3a'); r(41, 75, 1, 4, '#8a5a3a'); r(42, 72, 1, 4, '#8a5a3a');
  for (const [x, y] of [[41, 69], [39, 74], [43, 77], [40, 81], [54, 72], [57, 79], [53, 82]] as const) stamp(r, x, y, BLOSSOM, { '#': '#e0405c', o: '#ffd76a' });
}
