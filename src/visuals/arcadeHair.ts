import type { BeardStyle, HairStyle } from './playerSprite';
import type { WardrobeRect as Rect } from './wardrobeFit';
import { PixelMask } from './pixelMask';
import type { HeadPalette } from './playerTones';

/** Which way the skull is turned. The three-quarter head is the portrait; the court also needs the other three. */
export type HeadView = 'angled' | 'front' | 'profile' | 'back';
type Texture = 'smooth' | 'swept' | 'buzz' | 'waves' | 'curl' | 'coil';
type Point = readonly [x: number, y: number];

const HAIR = 1, FADE = 2, SCALP = 3;
const LOC_LENGTHS: Partial<Record<HairStyle, number>> = {
  dreadsShort: 31, dreadsMedium: 38, dreadsLong: 47, dreadsPiled: 33, boxBraids: 48,
};

// ---------------------------------------------------------------- light

/** A stable scatter for hair texture: the same cell always lands on the same strand. */
const scatter = (x: number, y: number) => { const n = Math.imul(x * 374761393 + y * 668265263, 1274126177); return ((n ^ (n >>> 15)) >>> 0) % 97; };
/** Loose curls drawn by hand. +: the lit arc of a lock, -: the gap under it. */
const CURLS = [[' ++  ', '+  +-', '   --', ' --  '], ['  ++ ', ' +  -', ' + --', '  -  '], ['     ', ' ++- ', '+  - ', ' --  ']] as const;
function grain(texture: Texture, x: number, y: number): number {
  if (texture === 'curl') {
    const row = Math.floor((y + 12) / 4), shifted = x + 25 + (row % 2) * 2 + scatter(row, 3) % 2, column = Math.floor(shifted / 5);
    const cell = CURLS[scatter(column, row) % 3][(y + 12) % 4][shifted % 5];
    return cell === '+' ? 1.1 : cell === '-' ? -1.1 : 0;
  }
  if (texture === 'coil') {
    // Tight coils read as grain, two cells at a time.
    const n = scatter((x + 24 + (Math.floor((y + 12) / 2) % 2)) >> 1, (y + 12) >> 1);
    return n < 19 ? -1 : n > 76 ? 1 : 0;
  }
  switch (texture) {
    case 'swept': { const s = (x + 2 * y + 96) % 9; return s === 0 ? .9 : s === 4 ? -.8 : 0; }
    case 'buzz': return (x * 3 + y * 5 + 96) % 7 === 0 ? -.8 : (x * 5 + y * 3 + 96) % 11 === 0 ? .9 : 0;
    case 'waves': { const ring = Math.round(Math.hypot(x - 46, (y - 27) * 1.15)) % 4; return ring === 0 ? 1.2 : ring === 2 ? -.9 : 0; }
    default: return 0;
  }
}

/** One light from the upper left turns the whole cut: a bright band over the crown, shadow at the far side and the hairline. */
export function paintHair(r: Rect, mask: PixelMask, tones: HeadPalette, texture: Texture, style?: HairStyle) {
  const ramp = [tones.hairDeep, tones.hairShade, tones.hair, tones.hairMid, tones.hairLight, tones.hairShine];
  const [top] = mask.rows;
  mask.paint(r, (x, y, kind) => {
    if (kind === SCALP) return y > 23 ? tones.shadowLight : style === 'mohawkFade' ? tones.stubble : tones.shadow;
    if (kind === FADE) return (x + y) % 2 && mask.at(x, y - 1) === HAIR ? tones.hair : mask.at(x, y - 3) === FADE ? tones.stubble : tones.fade;
    const up = mask.reach(x, y, 0, -1, 6), left = mask.reach(x, y, -1, 0, 6);
    let level = 3.15 - (x - 46) * .056 - (y - top - 8) * .056;
    if (!up || (!left && x < 46)) level += .5;
    const depth = Math.min(up, left);
    if (texture === 'smooth' || texture === 'swept') { if (depth >= 2 && depth <= 3 && x > 36 && x < 54 && y < top + 9) level += 1.5; }
    if (!mask.at(x + 1, y) || !mask.at(x + 2, y)) level -= 1;
    if (!mask.at(x, y + 1)) level -= 1.1;
    level += grain(texture, x, y);
    return ramp[Math.max(0, Math.min(5, Math.round(level)))];
  });
}

/** A loc or braid is its own rope: lit on the left, notched along its length, swinging out a little and tapered at the tip. */
function paintLock(r: Rect, x: number, y: number, end: number, width: number, tones: HeadPalette, bead?: string, swing = 0) {
  const phase = scatter(x, 7) % 4;
  for (let row = y; row < end; row++) {
    const w = width - (row >= end - 2 && width > 2 ? 1 : 0), at = x + Math.round(swing * (row - y) / 12);
    // The twist crosses each rope on a slant.
    for (let i = 0; i < w; i++) {
      const wrap = (row + i + phase) % 4;
      r(at + i, row, 1, 1, wrap === 0 ? tones.hairShade : i === width - 1 ? tones.hair : wrap === 2 && i < 2 ? tones.hairLight : tones.hairMid);
    }
    r(at + w, row, 1, 1, tones.hairDeep);
  }
  if (bead) r(x + Math.round(swing * (end - y - 5) / 12), end - 5, width, 2, bead);
}

// ---------------------------------------------------------------- the cuts

/** Curly silhouettes: an ellipse with a scalloped edge. */
function cloud(mask: PixelMask, cx: number, cy: number, rx: number, ry: number, scallops: number, bottom: number) {
  for (let y = Math.ceil(cy - ry - 2); y < bottom; y++) for (let x = Math.floor(cx - rx - 2); x <= cx + rx + 2; x++) {
    const dx = (x + .5 - cx) / rx, dy = (y + .5 - cy) / ry;
    const bump = 1 + .034 * Math.cos(Math.atan2(dy, dx) * scallops);
    if (dx * dx + dy * dy <= bump * bump) mask.rect(x, y, 1, 1);
  }
}

interface Face { left: number; right: number; hairline: readonly Point[]; sides: (mask: PixelMask, kind: number, drop: number) => void }
/** Where skin starts under the hair for each turn of the head: the hairline runs right to left, then the sideburns. */
const FACES: Record<HeadView, Face> = {
  angled: {
    left: 32, right: 67, hairline: [[66, 23], [64, 21], [60, 19], [52, 19], [44, 20], [41, 22]],
    sides: (m, kind, drop) => { m.shape([[33, 20], [41, 20], [40, 24], [38, 27], [38, 27 + drop], [35, 27 + drop], [33, 26]], kind); m.rect(64, 20, 2, 3 + Math.max(0, drop - 2), kind); },
  },
  front: {
    left: 32, right: 65, hairline: [[62, 24], [59, 21], [54, 19], [43, 19], [38, 21], [35, 24]],
    sides: (m, kind, drop) => { m.rect(33, 20, 4, 6 + drop, kind); m.rect(60, 20, 4, 6 + drop, kind); },
  },
  profile: {
    left: 32, right: 65, hairline: [[64, 21], [61, 19], [57, 20], [54, 23], [50, 25]],
    sides: (m, kind, drop) => { m.shape([[33, 19], [52, 19], [50, 26], [49, 28 + drop], [46, 28 + drop], [45, 27], [41, 28], [41, 37], [38, 38], [35, 35], [33, 30]], kind); },
  },
  back: {
    left: 32, right: 65, hairline: [[64, 29], [59, 32], [39, 32], [33, 29]],
    sides: (m, kind) => { m.shape([[33, 19], [64, 19], [64, 31], [62, 34], [58, 37], [40, 37], [35, 34], [33, 31]], kind); },
  },
};

/** The scalp-hugging layer every cut grows from. */
function crown(mask: PixelMask, face: Face, top: number, grow: number, kind = HAIR) {
  const left = face.left - grow, right = face.right + grow;
  mask.shape([[left + 1, 24], [left, 20], [left + 3, top + 6], [left + 8, top + 2], [left + 14, top], [right - 12, top], [right - 6, top + 3], [right - 2, top + 7],
    [right, 21], [right - 1, 24], ...face.hairline], kind);
}

interface Cut { texture: Texture; top: number; grow: number; sides: 'hair' | 'fade' | 'bare'; drop?: number }
const CUTS: Partial<Record<HairStyle, Cut>> = {
  buzzCut: { texture: 'buzz', top: 10, grow: 0, sides: 'hair' },
  lowFade: { texture: 'buzz', top: 9, grow: 0, sides: 'fade' },
  waves: { texture: 'waves', top: 9, grow: 0, sides: 'fade' },
  short: { texture: 'swept', top: 7, grow: 0, sides: 'fade' },
  shortWide: { texture: 'swept', top: 7, grow: 2, sides: 'hair' },
  crop: { texture: 'swept', top: 8, grow: 0, sides: 'fade' },
  cropWide: { texture: 'swept', top: 8, grow: 2, sides: 'hair' },
  medium: { texture: 'smooth', top: 6, grow: 1, sides: 'hair', drop: 4 },
  mediumWide: { texture: 'smooth', top: 5, grow: 3, sides: 'hair', drop: 9 },
  sidePart: { texture: 'swept', top: 6, grow: 0, sides: 'fade' },
  slickBack: { texture: 'swept', top: 6, grow: 0, sides: 'hair' },
  undercut: { texture: 'swept', top: 4, grow: 0, sides: 'fade' },
  curlyShort: { texture: 'curl', top: 7, grow: 1, sides: 'fade' },
  curlyFade: { texture: 'curl', top: 4, grow: 0, sides: 'fade' },
};

type Lock = readonly [x: number, start: number, shorter: number, swing: number];
/** Locs hang in layers: longer behind the ear, shorter over the temple, and none across the face. */
const LOCKS: Record<HeadView, readonly Lock[]> = {
  angled: [[36, 20, 9, 0], [28, 18, 2, -1], [32, 19, 0, -1], [70, 19, 4, 1], [66, 18, 8, 0]],
  front: [[32, 19, 4, 0], [28, 18, 1, -1], [63, 19, 4, 0], [67, 18, 1, 1]],
  profile: [[46, 20, 9, 0], [42, 20, 5, 0], [38, 19, 1, 0], [34, 18, 0, -1], [30, 18, 3, -1]],
  back: [[31, 18, 2, -1], [35, 19, 0, 0], [39, 19, 3, 0], [43, 19, 1, 0], [47, 19, 0, 0], [51, 19, 2, 0], [55, 19, 1, 0], [59, 19, 0, 0], [63, 18, 3, 1]],
};

/** Draw a haircut on the skull. Under a hat only a close layer shows, plus any braids and locs long enough to pass the brim. */
export function drawHair(r: Rect, style: HairStyle, tones: HeadPalette, options: { covered?: boolean; view?: HeadView; bead?: string } = {}) {
  const { covered = false, view = 'angled', bead } = options;
  if (style === 'bald') return;
  const face = FACES[view], mask = new PixelMask();
  const length = LOC_LENGTHS[style];
  const locks = () => {
    if (!length) return;
    for (const [x, start, shorter, swing] of LOCKS[view]) paintLock(r, x, start, Math.max(25, length - shorter), 3, tones, style === 'boxBraids' ? bead ?? tones.hairShine : undefined, swing);
  };

  if (covered) {
    face.sides(mask, FADE, 0);
    crown(mask, face, 10, 0);
    paintHair(r, mask, tones, 'buzz');
    locks();
    return;
  }

  const cut = CUTS[style];
  if (cut) {
    const drop = cut.drop ?? 0;
    if (cut.sides !== 'bare') face.sides(mask, cut.sides === 'fade' ? FADE : HAIR, drop);
    crown(mask, face, cut.top, cut.grow);
    if (view === 'back' && cut.sides === 'hair' && drop) mask.shape([[31, 24], [66, 24], [66, 36 + drop / 2], [58, 42], [39, 42], [31, 36 + drop / 2]]);
    if (view !== 'back') styleFront(mask, style, view);
    paintHair(r, mask, tones, cut.texture);
    if (style === 'sidePart' && view !== 'back') { r(view === 'angled' ? 57 : 55, 9, 1, 8, tones.fade); r(view === 'angled' ? 58 : 56, 8, 1, 3, tones.hairShade); }
    return;
  }

  if (style.startsWith('afro') && style !== 'afroFlatTop' || style === 'curlyMedium' || style === 'twists') {
    const [cy, rx, ry, scallops] = style === 'afroSmall' ? [21, 20, 15, 13] : style === 'afroMedium' ? [21, 23, 18, 15] : style === 'afroLarge' ? [22, 26, 20.5, 17]
      : style === 'twists' ? [20, 20, 14.5, 11] : [19, 20, 14, 11];
    cloud(mask, 49, cy, rx, ry, scallops, view === 'back' ? 38 : style === 'curlyMedium' || style === 'twists' ? 28 : 31);
    if (view === 'back') face.sides(mask, HAIR, 0);
    else openFace(mask, view, style === 'curlyMedium' || style === 'twists');
    paintHair(r, mask, tones, style === 'afroSmall' || style === 'afroMedium' || style === 'afroLarge' ? 'coil' : 'curl');
    if (style === 'twists') {
      const front: readonly Point[] = view === 'back' ? [] : view === 'profile' ? [[54, 17], [59, 16]] : [[42, 18], [47, 17], [52, 18], [57, 17]];
      for (const [x, y] of front) paintLock(r, x, y, y + 6 + x % 2, 3, tones);
      for (const x of view === 'front' ? [30, 63] : view === 'back' ? [32, 38, 44, 50, 56, 61] : [30, 34]) paintLock(r, x, 24, view === 'back' ? 38 : 31 - x % 2, 3, tones);
    }
    return;
  }

  if (style === 'highTopFlat' || style === 'highTopFade' || style === 'afroFlatTop') {
    const wide = style === 'afroFlatTop', out = wide ? 4 : style === 'highTopFlat' ? 1 : 0;
    face.sides(mask, style === 'highTopFade' ? FADE : HAIR, 0);
    const left = 34 - out, right = 64 + out;
    mask.shape([[left, 20], [left - 1, 12], [left, 5], [left + 2, 3], [right - 2, 3], [right, 5], [right + 1, 12], [right, 22], ...face.hairline]);
    if (wide) { mask.rect(left, 18, 6, 10); if (view !== 'profile') mask.rect(right - 4, 18, 4, 7); }
    if (view !== 'back') openFace(mask, view, true);
    paintHair(r, mask, tones, 'coil');
    r(left + 3, 4, right - left - 10, 1, tones.hairShine);
    return;
  }

  if (style.startsWith('mohawk')) {
    if (style !== 'mohawkThin') { face.sides(mask, SCALP, 0); crown(mask, face, 11, 0, SCALP); }
    const w = style === 'mohawkThin' ? 3 : style === 'mohawkThick' ? 7 : 5;
    if (view === 'angled') mask.shape([[54 + w, 19], [54 - w, 20], [50 - w, 16], [44 - w, 15], [38, 18], [36, 17], [38, 10], [43, 4], [49, 2], [55, 4], [59, 9], [59 + w - 2, 14]]);
    else if (view === 'profile') mask.shape([[60, 20], [52, 14], [44, 14], [37, 19], [35, 28], [31, 27], [31, 17], [36, 8], [44, 3], [54, 3], [61, 9], [63, 17]]);
    else mask.shape([[49 - w, 20], [48 - w, 8], [47 - w / 2, 3], [51 + w / 2, 3], [50 + w, 8], [49 + w, 20], ...(view === 'back' ? [[49 + w - 1, 38], [49 - w + 1, 38]] as Point[] : [])]);
    paintHair(r, mask, tones, 'coil', style);
    return;
  }

  if (style === 'cornrows') {
    face.sides(mask, HAIR, 0); crown(mask, face, 10, 0);
    // Raised braids sweep from the hairline over the crown in even rows, with a line of scalp between them.
    const [cx, cy] = view === 'angled' ? [37, 33] : view === 'profile' ? [43, 33] : [0, 0];
    mask.paint(r, (x, y) => {
      const straight = view === 'front' || view === 'back';
      const across = straight ? (x + .5 - 48.5) * (1 + (y - 10) * .006) + 100.5 : Math.hypot(x + .5 - cx, (y + .5 - cy) * 1.02);
      const along = straight ? y : Math.round(Math.atan2(y + .5 - cy, x + .5 - cx) * 15 + 96), lane = across % 5;
      if (lane < 1) return tones.fade;
      if (lane > 4) return tones.hairDeep;
      const knot = (along + Math.floor(across / 5) * 2) % 4;
      return knot === 0 ? tones.hairDeep : knot === 2 && lane < 3 ? tones.hairLight : lane < 2 && x < 54 ? tones.hairLight : tones.hairMid;
    });
    for (const x of view === 'angled' ? [31, 35] : view === 'front' ? [31, 62] : view === 'profile' ? [32, 37] : [36, 41, 46, 51, 56]) paintLock(r, x, view === 'back' ? 36 : 33, 45 - x % 2, 3, tones);
    return;
  }

  if (length) {
    if (style === 'dreadsPiled') cloud(mask, 47, 6, 10, 5.5, 9, 12);
    face.sides(mask, HAIR, 0);
    crown(mask, face, style === 'dreadsPiled' ? 9 : 7, 2);
    paintHair(r, mask, tones, 'curl');
    locks();
    if (view === 'angled' && style !== 'boxBraids' && style !== 'dreadsPiled') for (const [x, end] of [[41, 25], [45, 23], [58, 23]] as const) paintLock(r, x, 15, end, 3, tones);
  }
}

/** Clear the forehead and temples out of a round cut. */
function openFace(mask: PixelMask, view: HeadView, soft: boolean) {
  const drop = soft ? 0 : 1;
  if (view === 'angled') mask.cut([[39, 40], [39, 26 + drop], [41, 22 + drop], [45, 20 + drop], [58, 19 + drop], [63, 21 + drop], [66, 24], [76, 26 + drop * 2], [76, 40]]);
  else if (view === 'front') mask.cut([[37, 40], [37, 25], [40, 21 + drop], [45, 20 + drop], [54, 20 + drop], [58, 21 + drop], [61, 25], [61, 40]]);
  else mask.cut([[50, 40], [51, 27], [55, 22 + drop], [60, 20 + drop], [76, 22 + drop], [76, 40]]);
}

/** The part of a short cut that falls over the forehead. */
function styleFront(mask: PixelMask, style: HairStyle, view: HeadView) {
  const x = view === 'angled' ? 0 : view === 'front' ? -2 : 4;
  if (style.startsWith('crop')) {
    if (view === 'profile') mask.shape([[53, 18], [64, 17], [64, 23], [61, 22], [58, 24], [55, 22]]);
    else mask.shape([[41 + x, 18], [64 + x, 18], [64 + x, 22], [62 + x, 24], [59 + x, 21], [56 + x, 24], [53 + x, 22], [50 + x, 24], [47 + x, 22], [44 + x, 25], [41 + x, 24]]);
  } else if (style.startsWith('medium')) {
    if (view === 'profile') mask.shape([[50, 16], [64, 16], [65, 22], [62, 24], [57, 22], [53, 27], [50, 30]]);
    else {
      // A swept fringe, longer over the near temple.
      mask.shape([[38 + x, 18], [66 + x, 18], [66 + x, 25], [64 + x, 23], [60 + x, 20], [55 + x, 22], [49 + x, 22], [44 + x, 25], [41 + x, 29], [38 + x, 30]]);
    }
    if (style === 'mediumWide' && view !== 'profile') mask.rect(view === 'front' ? 63 : 66, 20, 3, 15);
  } else if (style === 'undercut' || style === 'slickBack') {
    if (view !== 'profile') mask.shape([[42 + x, 19], [40 + x, 12], [45 + x, 5], [58 + x, 4], [66 + x, 9], [66 + x, 16], [62 + x, 20]]);
  } else if (style === 'short' || style === 'sidePart') {
    if (view !== 'profile') mask.shape([[43 + x, 19], [47 + x, 13], [62 + x, 9], [65 + x, 14], [65 + x, 20], [59 + x, 21], [52 + x, 20]]);
  } else if (style === 'curlyShort' || style === 'curlyFade') {
    for (const px of view === 'profile' ? [54, 59] : [43 + x, 49 + x, 55 + x, 60 + x]) mask.rect(px, 18, 4, 3 + px % 2);
  }
}

// ---------------------------------------------------------------- facial hair

/** Jaw landmarks for each turn: the near and far sideburn, the mouth's left edge, the chin's centre. */
const JAWS = {
  angled: { near: 39, far: 65, mouth: 51, chin: 54, width: 8 },
  front: { near: 34, far: 64, mouth: 45, chin: 49, width: 8 },
  profile: { near: 48, far: 66, mouth: 58, chin: 61, width: 7 },
} as const;
const BEARD_DEPTH: Partial<Record<BeardStyle, readonly [drop: number, wide: number]>> = {
  shortBoxed: [1, 0], shortRound: [2, -1], fullShort: [2, 0], fullMedium: [4, 0], fullWide: [4, 2],
  fullLong: [7, 0], fullLongWide: [7, 2], lumberjack: [7, 1], lumberjackXL: [8, 3],
};

export function drawBeard(r: Rect, style: BeardStyle, tones: HeadPalette, view: Exclude<HeadView, 'back'> = 'angled') {
  if (style === 'none') return;
  const { near, far, mouth, chin, width } = JAWS[view];
  const mask = new PixelMask(), end = mouth + width;
  const full = BEARD_DEPTH[style];
  const moustache = (thick: number) => mask.shape([[mouth - 1, 40], [mouth, 38], [mouth + 3, 38 - (thick > 1 ? 1 : 0)], [end - 2, 38 - (thick > 1 ? 1 : 0)], [end, 38], [end + 1, 40]]);
  if (full) {
    const [drop, wide] = full, low = 45 + drop;
    mask.shape([[near - 1 - wide, 31], [near + 2, 31], [near + 3, 35], [near + 7, 38], [mouth - 1, 38], [mouth + 2, 37], [end - 1, 37], [far - 4, 38], [far - 2, 33], [far - 1, 33],
      [far + wide, 38], [far - 1 + wide, 42], [Math.min(far - 3, chin + 7) + wide, low - 1], [chin + 3 + wide, low + 1], [chin - 5 - wide, low + 1], [near + 4 - wide, low - 2], [near - wide, 41]]);
    // Lips stay clear of the beard.
    mask.cut([[mouth, 40], [end, 40], [end, 42], [end - 1, 43], [mouth + 1, 43], [mouth, 42]]);
    paintHair(r, mask, tones, style.startsWith('short') ? 'buzz' : 'curl');
    return;
  }
  switch (style) {
    case 'stubbleLight': case 'stubbleFull': {
      mask.shape([[near, 33], [near + 2, 35], [near + 6, 39], [mouth, 38], [end, 38], [far - 3, 38], [far - 1, 34], [far - 1, 40], [far - 5, 44], [chin + 2, 46], [chin - 5, 46], [near + 3, 42]]);
      mask.cut([[mouth, 39], [end, 39], [end, 43], [mouth, 43]]);
      const dense = style === 'stubbleFull';
      mask.paint(r, (x, y) => {
        if (mask.at(x, y - 1) && mask.at(x, y + 1) && mask.at(x - 1, y) && mask.at(x + 1, y) && scatter(x, y) % (dense ? 3 : 9) === 0) return tones.stubble;
        return dense ? tones.shadow : tones.shadowLight;
      });
      return;
    }
    case 'soulPatch': mask.rect(chin - 1, 43, 3, 2); break;
    case 'mustache': moustache(1); break;
    case 'mustacheThick': moustache(2); mask.rect(mouth - 1, 39, 2, 2); mask.rect(end, 39, 1, 2); break;
    case 'thinLine': mask.rect(mouth + 1, 38, width - 2, 1); mask.shape([[near, 34], [near + 1, 34], [near + 4, 42], [chin - 3, 45], [chin + 3, 45], [chin + 3, 46], [chin - 5, 46], [near + 2, 42]]); break;
    case 'chinstrap': case 'chinstrapThick': case 'mutton': {
      const t = style === 'chinstrap' ? 2 : 4;
      if (style === 'mutton') { mask.shape([[near, 31], [near + 3, 31], [near + 4, 35], [mouth - 1, 37], [mouth - 1, 41], [near + 6, 44], [near + 2, 42]]); mask.rect(far - 3, 33, 3, 9); }
      else mask.shape([[near, 31], [near + t, 31], [near + t + 1, 38], [near + t + 5, 45 - t + 1], [far - t - 4, 45 - t + 1], [far - t, 38], [far - t + 1, 32], [far, 32], [far, 39], [far - 5, 45], [chin + 2, 47], [chin - 6, 47], [near + 3, 43]]);
      break;
    }
    case 'goatee': case 'goateeWide': case 'vandyke': case 'circleBeard': case 'balboa': case 'anchor': {
      const wide = style === 'goateeWide' || style === 'anchor' ? 2 : 0, long = style === 'vandyke' ? 3 : 0;
      moustache(1);
      mask.shape([[chin - 3 - wide, 43], [chin + 3 + wide, 43], [chin + 3 + wide, 45], [chin + 2, 47 + long], [chin - 1, 47 + long], [chin - 3 - wide, 45]]);
      if (style === 'goatee') mask.rect(mouth, 44, width, 1);
      if (style === 'circleBeard' || style === 'goateeWide') { mask.rect(mouth - 2, 39, 2, 6); mask.rect(end, 39, 2, 5); mask.rect(mouth - 1, 44, width + 1, 1); }
      if (style === 'balboa') { mask.shape([[near + 4, 41], [mouth - 1, 43], [mouth - 1, 46], [near + 6, 45]]); mask.shape([[end, 43], [far - 2, 41], [far - 4, 45], [end, 46]]); }
      if (style === 'anchor') mask.shape([[mouth - 4, 42], [mouth - 2, 42], [chin - 2, 45], [chin + 3, 45], [end + 2, 42], [end + 3, 42], [chin + 4, 47], [chin - 4, 47]]);
      break;
    }
  }
  paintHair(r, mask, tones, 'buzz');
}
