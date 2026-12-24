import { drawBeard, drawHair, type HeadView } from './arcadeHair';
import { coversCrown, drawClassicHeadwear, PLAYER_INK } from './arcadeFace';
import { mix, type playerTraits } from './playerSprite';
import { PixelMask } from './pixelMask';
import { headPalette, type HeadPalette } from './playerTones';
import type { WardrobeRect as Rect } from './wardrobeFit';

type Traits = ReturnType<typeof playerTraits>;
type Point = readonly [x: number, y: number];
const SCLERA = '#fbf1e0', SCLERA_SHADE = '#d9c8bd', GLINT = '#ffffff', TEETH = '#fff8ea', DARK_EYE = '#4a2c1c';

/** Stamp a small hand-drawn picture: one letter per cell, blanks left alone. */
function art(r: Rect, x: number, y: number, rows: readonly string[], colors: Record<string, string>) {
  rows.forEach((row, dy) => {
    for (let i = 0; i < row.length;) {
      let end = i + 1;
      while (end < row.length && row[end] === row[i]) end++;
      const fill = colors[row[i]];
      if (fill) r(x + i, y + dy, end - i, 1, fill);
      i = end;
    }
  });
}

// ---------------------------------------------------------------- the skull

const SKULLS: Record<HeadView, readonly Point[]> = {
  angled: [[33, 25], [35, 18], [40, 13], [46, 11], [54, 11], [60, 13], [64, 17], [66, 23], [66, 29], [65, 31], [66, 34], [65, 38], [62, 42], [58, 45], [51, 46], [47, 45], [42, 42], [38, 38], [35, 34], [33, 30]],
  front: [[33, 24], [35, 17], [40, 12], [46, 11], [52, 11], [58, 12], [62, 17], [64, 24], [64, 33], [62, 38], [58, 43], [53, 46], [44, 46], [39, 43], [35, 38], [33, 33]],
  profile: [[33, 26], [34, 19], [39, 13], [46, 11], [54, 11], [60, 13], [64, 18], [65, 24], [65, 29], [64, 31], [68, 35], [68, 37], [66, 38], [67, 40], [66, 42], [66, 44], [63, 46], [56, 46], [50, 43], [46, 40], [38, 38], [34, 33]],
  back: [[33, 24], [35, 17], [40, 12], [46, 11], [52, 11], [58, 12], [62, 17], [64, 24], [64, 33], [61, 38], [56, 42], [42, 42], [36, 38], [33, 33]],
};

function drawSkull(r: Rect, view: HeadView, t: HeadPalette) {
  const mask = new PixelMask().shape(SKULLS[view]), glow = view === 'profile' ? 55 : 46;
  mask.paint(r, (x, y) => {
    const right = mask.reach(x, y, 1, 0, 6), down = mask.reach(x, y, 0, 1, 5);
    if (y > 38 && down < 1 && right < 9) return t.skinDeep;
    // The far cheek turns away, and the underside of the jaw falls into shade.
    if (right < (y < 28 ? 2 : y < 36 ? 2 : 4) || (y > 40 && down < 2)) return t.skinShade;
    if (view === 'back') return t.skin;
    // A soft shine on the brow and the crown of a bald head.
    if (((x - glow) / 4.6) ** 2 + ((y - 22) / 1.7) ** 2 < 1 || ((x - glow - 1) / 4) ** 2 + ((y - 15.5) / 1.8) ** 2 < 1) return t.skinLight;
    return t.skin;
  });
}

/** The near ear sits in front of the hair, just behind the jaw. */
export const NEAR_EAR = 31;
export function drawEar(r: Rect, x: number, t: HeadPalette) {
  art(r, x, 28, ['.LBB..', 'LBBBBB', 'LBDDBB', 'LBSDBB', 'BBSDBB', 'BBBSBB', '.BBBBB', '..SBB.'], { L: t.skinLight, B: t.skin, D: t.skinDeep, S: t.skinShade });
}

// ---------------------------------------------------------------- the face

/** Eye pictures by mood. L lash line, W white, w shaded white, I pupil rim, C iris, G glint, D lower lid. */
const EYES = {
  near: {
    steady: ['..LLLLLL.', '.LwwIIIIL', 'LWWWIGCIW', '.WWWICCIW', '.WWWICCIW', '.DWWIIIID', '..DDDDDD.'],
    wide: ['..LLLLLL.', '.LwwIIIIL', 'LWWWIGCIW', '.WWWICCIW', '.WWWICCIW', '.WWWICCIW', '.DWWIIIID', '..DDDDDD.'],
    relaxed: ['.........', '.LLLLLLL.', 'LLLLLLLLL', '.WWWICCIW', '.WWWICCIW', '.DWWIIIID', '..DDDDDD.'],
    focused: ['..LL.....', '.LLLLLL..', 'LWWwIIILL', '.WWWIGCIL', '.WWWICCIW', '.DWWIIIID', '..DDDDDD.'],
  },
  far: {
    steady: ['.LLLLL.', 'LwIIILL', 'WWIGIW.', 'WWICIW.', 'WWICIW.', 'DWIIID.', '.DDDD..'],
    wide: ['.LLLLL.', 'LwIIILL', 'WWIGIW.', 'WWICIW.', 'WWICIW.', 'WWICIW.', 'DWIIID.', '.DDDD..'],
    relaxed: ['.......', '.LLLLL.', 'LLLLLLL', 'WWICIW.', 'WWICIW.', 'DWIIID.', '.DDDD..'],
    focused: ['.....LL', '..LLLLL', 'LLIIIwL', 'LWIGIW.', 'WWICIW.', 'DWIIID.', '.DDDD..'],
  },
} as const;
const BROWS = {
  near: { steady: ['...BBBBB..', '.BBBBBBBB.', 'BBB....BBB'], wide: ['...BBBBB..', '.BBBBBBBB.', 'BBB.......'], relaxed: ['..........', '..BBBBBBB.', 'BBBBBBBBBB'], focused: ['.BBBB.....', 'BBBBBBBB..', '....BBBBBB'] },
  far: { steady: ['.BBBBB..', 'BBBBBBB.', 'B.....BB'], wide: ['.BBBBB..', 'BBBBBBB.', '......BB'], relaxed: ['........', 'BBBBBBB.', 'BBBBBBBB'], focused: ['....BBB.', '..BBBBB.', 'BBBBB...'] },
} as const;

function drawEyes(r: Rect, view: HeadView, traits: Traits, t: HeadPalette, eyeColor?: number) {
  const mood = traits.eyeStyle, iris = eyeColor == null ? DARK_EYE : mix(PLAYER_INK, traits.eyeColor, .85);
  const colors = { L: PLAYER_INK, I: PLAYER_INK, W: SCLERA, w: SCLERA_SHADE, C: iris, G: GLINT, D: t.skinShade };
  const brow = { B: t.brow }, top = mood === 'wide' ? 27 : 28;
  const flip = (rows: readonly string[]) => rows.map(row => [...row].reverse().join(''));
  if (view === 'angled') {
    r(42, 27, 10, 1, t.skinShade); r(57, 27, 8, 1, t.skinShade);
    art(r, 42, 23 - (mood === 'wide' ? 1 : 0), BROWS.near[mood], brow); art(r, 57, 23 - (mood === 'wide' ? 1 : 0), BROWS.far[mood], brow);
    art(r, 43, top, EYES.near[mood], colors); art(r, 58, top, EYES.far[mood], colors);
  } else if (view === 'front') {
    r(36, 27, 9, 1, t.skinShade); r(53, 27, 9, 1, t.skinShade);
    art(r, 35, 23 - (mood === 'wide' ? 1 : 0), BROWS.near[mood], brow); art(r, 52, 23 - (mood === 'wide' ? 1 : 0), flip(BROWS.near[mood]), brow);
    // Looking straight ahead, both eyes are the narrow drawing with its lashes turned outwards.
    art(r, 38, top, flip(EYES.far[mood === 'focused' ? 'steady' : mood]), colors); art(r, 53, top, EYES.far[mood === 'focused' ? 'steady' : mood], colors);
    if (mood === 'focused') { r(42, 27, 3, 2, t.brow); r(53, 27, 3, 2, t.brow); }
  } else {
    art(r, 57, 23 - (mood === 'wide' ? 1 : 0), BROWS.far[mood], brow);
    art(r, 58, top, EYES.far[mood], colors);
  }
}

function drawNose(r: Rect, view: HeadView, t: HeadPalette) {
  const colors = { L: t.skinLight, D: t.skinDeep, S: t.skinShade };
  if (view === 'angled') art(r, 53, 30, ['...S..', '..LS..', '..LS..', '.LLS..', '.LLLS.', 'S.LLSS', 'SD..DS', '.S.SS.'], colors);
  else if (view === 'front') art(r, 45, 31, ['...L...', '...L...', '..LL...', '..LLS..', '.LLL.S.', 'SDS.SDS', '.S...S.'], colors);
  else art(r, 62, 31, ['.L....', '..L...', '...L..', '..DS.S', '..SS..'], colors);
}

/** Sports goggles: thick frames and clear lenses, so the eyes stay readable. The strap runs back over the ear. */
function drawGoggles(r: Rect, view: HeadView, t: HeadPalette) {
  const rim = '#343047', light = '#6d657b', glass = mix(t.skin, '#a9d6e4', .42), shine = mix(t.skinLight, '#eafaff', .72);
  const lenses = view === 'angled' ? [[41, 13], [56, 11]] : view === 'front' ? [[35, 12], [50, 12]] : [[56, 11]];
  r(view === 'front' ? 33 : 34, 30, view === 'profile' ? 24 : 9, 3, rim);
  if (view === 'front') r(60, 30, 4, 3, rim);
  if (view !== 'profile') r(lenses[0][0] + lenses[0][1] - 1, 30, 4, 2, rim);
  for (const [x, w] of lenses) {
    r(x + 1, 26, w - 2, 11, rim); r(x, 27, w, 9, rim); r(x + 2, 26, w - 5, 1, light);
    r(x + 1, 27, w - 2, 9, glass);
    r(x + 2, 27, 3, 1, shine); r(x + 1, 28, 2, 2, shine);
  }
}

const MOUTHS = {
  neutral: ['.LLLLLLL.', '..RRRRR..', '...SSS...'],
  determined: ['LL.....L.', '.LLLLLLL.', '..SRRRS..'],
  smile: ['L.......L', '.LLLLLLL.', '..RRRRR..', '...SSS...'],
  grin: ['LLLLLLLLL', 'LTTTTTTTL', '.LTTTTTL.', '..RRRRR..', '...SSS...'],
} as const;
function drawMouth(r: Rect, view: HeadView, traits: Traits, t: HeadPalette) {
  const colors = { L: t.line, R: t.lip, S: t.skinShade, T: TEETH };
  const rows = MOUTHS[traits.expression], y = traits.expression === 'neutral' || traits.expression === 'determined' ? 40 : 39;
  if (view === 'angled') art(r, 51, y, rows, colors);
  else if (view === 'front') art(r, 44, y, rows, colors);
  else art(r, 60, y, rows.map(row => row.slice(0, 6)), colors);
}

export interface HeadOptions { view?: HeadView; age?: number; eyeColor?: number; bead?: string }

/** The whole head: skull, ears, face, hair, beard, goggles and headwear, turned to one of four views. */
export function drawPlayerHead(r: Rect, traits: Traits, { view = 'angled', age, eyeColor, bead }: HeadOptions = {}) {
  const { skin, hair, hairStyle, beardStyle, hatStyle } = traits;
  const t = headPalette(skin, hair), covered = coversCrown(hatStyle);
  drawSkull(r, view, t);
  if (view === 'front') { drawEar(r, 29, t); drawEar((x, y, w, h, c) => r(97 - x - w, y, w, h, c), 29, t); }
  if (view === 'back') { drawEar(r, 30, t); drawEar((x, y, w, h, c) => r(97 - x - w, y, w, h, c), 30, t); }
  if (view !== 'back') {
    drawNose(r, view, t);
    drawMouth(r, view, traits, t);
    if (view === 'angled') { r(43, 37, 5, 1, t.blush); r(44, 38, 4, 1, t.blush); }
    if (traits.goggles) drawGoggles(r, view, t);
    drawEyes(r, view, traits, t, eyeColor);
    if (age != null && age >= 40) { r(view === 'angled' ? 42 : 36, 36, 3, 1, t.skinShade); r(view === 'angled' ? 49 : 43, 38, 1, 2, t.skinShade); }
  }
  if (view !== 'back') drawBeard(r, beardStyle, t, view);
  drawHair(r, hairStyle, t, { covered, view, bead });
  if (view === 'angled') drawEar(r, NEAR_EAR, t);
  if (view === 'profile') drawEar(r, 41, t);
  if (view === 'back' && traits.goggles) r(32, 30, 33, 3, '#343047');
  if (hairStyle !== 'bald' && age != null && age >= 36) {
    const gray = age >= 43 ? '#c6bec4' : '#a79caa', x = view === 'profile' ? 46 : view === 'front' ? 34 : 37;
    if (view !== 'back') { r(x, 23, 2, 4, gray); r(x + 1, 27, 1, 2, gray); }
  }
  if (hatStyle) drawClassicHeadwear(r, hatStyle, traits.hatColor, hair, hairStyle, view);
}
