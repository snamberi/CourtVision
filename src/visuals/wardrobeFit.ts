import { mix } from './playerSprite';
import { PLAYER_INK } from './arcadeFace';

export type WardrobeRect = (x: number, y: number, w: number, h: number, color: string) => void;
export interface WardrobeShade { c: string; l: string; d: string }
export interface GarmentCut {
  top: (shade: WardrobeShade) => void;
  long: (shade: WardrobeShade) => void;
  short: (shade: WardrobeShade) => void;
  trousers: (shade: WardrobeShade) => void;
  coat: (shade: WardrobeShade, lining: string) => void;
}

type Anchor = readonly [art: number, player: number];
const fitAxis = (anchors: readonly Anchor[], value: number) => {
  const next = anchors.findIndex(([art], index) => index > 0 && value <= art);
  const end = next === -1 ? anchors.length - 1 : next;
  const [x0, y0] = anchors[end - 1], [x1, y1] = anchors[end];
  return Math.round(y0 + (value - x0) * (y1 - y0) / (x1 - x0));
};

/** Place recipe edges at sprite landmarks, leaving every stroke on the integer grid. */
export function fitWardrobeRect(rect: WardrobeRect, across: readonly Anchor[], down: readonly Anchor[]): WardrobeRect {
  return (x, y, width, height, color) => {
    const left = fitAxis(across, x), top = fitAxis(down, y);
    const right = fitAxis(across, x + width), bottom = fitAxis(down, y + height);
    rect(left, top, right - left, bottom - top, color);
  };
}

export const ARCADE_SKIN_SHADOW = .18;
export const arcadeSkinShade = (c: string): WardrobeShade => ({ c, l: c, d: mix(c, PLAYER_INK, ARCADE_SKIN_SHADOW) });

export type ArcadeStance = 'athletic' | 'relaxed' | 'formal';

interface LegPlacement { hip: number; knee: number; ankle: number; floor: number; toes: -1 | 1 }
// Shoe origins are shared with the jersey model. Changing kicks never moves the legs.
export const JERSEY_FEET = {
  near: { hip: 43, knee: 41, ankle: 38, floor: 94, toes: -1 },
  far: { hip: 55, knee: 58, ankle: 60, floor: 92, toes: 1 },
} as const;
const STANCES = {
  athletic: {
    nearElbow: 29, nearWrist: 30, farElbow: 66, farWrist: 66,
    ...JERSEY_FEET,
  },
  relaxed: {
    nearElbow: 31, nearWrist: 34, farElbow: 64, farWrist: 65,
    near: { hip: 43, knee: 42, ankle: 41, floor: 94, toes: 1 },
    far: { hip: 55, knee: 57, ankle: 58, floor: 92, toes: 1 },
  },
  formal: {
    nearElbow: 33, nearWrist: 33, farElbow: 64, farWrist: 65,
    near: { hip: 44, knee: 43, ankle: 42, floor: 94, toes: 1 },
    far: { hip: 55, knee: 56, ankle: 58, floor: 93, toes: 1 },
  },
} as const satisfies Record<ArcadeStance, { nearElbow: number; nearWrist: number; farElbow: number; farWrist: number; near: LegPlacement; far: LegPlacement }>;

const HIP_ROW = 70, KNEE_ROW = 78;
const legX = ({ hip, knee, ankle, floor }: LegPlacement, y: number) => {
  const ankleRow = floor - 8;
  if (y >= ankleRow) return ankle;
  if (y <= KNEE_ROW) return Math.round(hip + (knee - hip) * (y - HIP_ROW) / (KNEE_ROW - HIP_ROW));
  return Math.round(knee + (ankle - knee) * (y - KNEE_ROW) / (ankleRow - KNEE_ROW));
};

/** Bare legs and garment legs use the same hip, knee and ankle centerline. */
function paintLeg(r: WardrobeRect, leg: LegPlacement, shade: WardrobeShade, top: number, widths: readonly number[], near: boolean) {
  for (const [i, width] of widths.entries()) {
    const y = top + i;
    const x = legX(leg, y) - Math.floor(width / 2);
    r(x, y, width, 1, near ? shade.c : shade.d);
    if (near && i > 1 && width > 6) r(x + width - 2, y, 2, 1, shade.d);
    if (near && y === KNEE_ROW) r(x + 1, y, Math.min(4, width - 2), 1, shade.l);
  }
}

export function drawArcadeArms(r: WardrobeRect, skin: WardrobeShade, stance: ArcadeStance) {
  const { nearElbow, nearWrist, farElbow, farWrist } = STANCES[stance];
  r(35, 48, 8, 6, skin.c); r(33, 52, 9, 5, skin.c);
  r(nearElbow, 55, 8, 6, skin.c); r(nearWrist, 60, 7, 4, skin.c);
  r(nearElbow + 5, 57, 3, 3, skin.d);
  r(59, 48, 6, 8, skin.d); r(farElbow - 3, 53, 7, 8, skin.d); r(farWrist - 3, 60, 6, 4, skin.d);
  drawArcadeHands(r, skin, stance);
}

/** Paint knuckles in front of the garment, where a cuff or coat would hide the fist. */
export function drawArcadeHands(r: WardrobeRect, skin: WardrobeShade, stance: ArcadeStance) {
  const { nearWrist: x, farWrist: far } = STANCES[stance];
  r(x, 63, 6, 4, skin.c); r(x + 1, 67, 5, 2, skin.d);
  r(x + 1, 66, 3, 2, skin.c); r(x + 5, 64, 2, 3, skin.d);
  r(x + 5, 63, 2, 2, skin.c);
  r(far - 2, 62, 6, 4, skin.d); r(far - 1, 66, 4, 2, skin.d);
  r(far - 1, 63, 3, 3, skin.c);
}

export function drawArcadeLowerLegs(r: WardrobeRect, skin: WardrobeShade, stance: ArcadeStance) {
  const { near, far } = STANCES[stance];
  paintLeg(r, far, skin, 74, [8, 8, 8, 7, 7, 8, 8, 7, 7, 6, 6, 6], false);
  paintLeg(r, near, skin, 74, [9, 9, 8, 8, 8, 9, 9, 8, 8, 7, 7, 6, 6, 6], true);
}

export function drawArcadeShorts(r: WardrobeRect, cloth: WardrobeShade, trim: string, stance: ArcadeStance) {
  const { near, far } = STANCES[stance];
  r(38, 67, 24, 6, cloth.c); r(56, 67, 6, 6, cloth.d); r(39, 68, 22, 2, trim);
  paintLeg(r, far, cloth, 72, [12, 12, 12, 11], false);
  paintLeg(r, near, cloth, 72, [12, 12, 12, 11, 11], true);
  r(legX(far, 75) - 5, 75, 11, 1, trim);
  r(legX(near, 76) - 5, 76, 11, 1, trim);
}

/** The same body landmarks anchor the neck, sleeves and cuffs of every outfit. */
export function arcadeGarmentCut(r: WardrobeRect, stance: ArcadeStance): GarmentCut {
  const { nearElbow, nearWrist, farElbow, farWrist, near, far } = STANCES[stance];
  const top: GarmentCut['top'] = s => {
    r(38, 46, 9, 3, s.c); r(54, 46, 9, 3, s.d);
    r(36, 49, 29, 4, s.c); r(39, 53, 24, 6, s.c);
    r(39, 59, 23, 7, s.c); r(40, 66, 22, 3, s.d);
    r(58, 49, 6, 4, s.d); r(59, 53, 3, 13, s.d);
    r(47, 49, 8, 2, s.d); r(39, 49, 6, 1, s.l);
  };
  const short: GarmentCut['short'] = s => {
    r(35, 48, 8, 5, s.c); r(33, 52, 8, 4, s.c); r(34, 55, 6, 2, s.d);
    r(60, 48, 5, 5, s.d); r(61, 52, 5, 4, s.d);
  };
  const long: GarmentCut['long'] = s => {
    short(s);
    r(nearElbow - 1, 54, 10, 6, s.c); r(nearElbow, 58, 9, 3, s.c);
    r(nearElbow + 6, 56, 3, 4, s.d);
    r(nearWrist - 1, 60, 9, 2, s.c); r(nearWrist - 1, 62, 8, 2, s.d);
    r(farElbow - 4, 53, 8, 8, s.d); r(farWrist - 3, 59, 7, 4, s.d);
  };
  const trousers: GarmentCut['trousers'] = s => {
    r(38, 67, 23, 6, s.c); r(54, 69, 7, 4, s.d);
    const widths = [12, 12, 11, 11, 11, 10, 10, 11, 11, 10, 10, 9, 9, 9, 8, 8];
    paintLeg(r, far, s, 71, widths.slice(0, far.floor - 78), false);
    paintLeg(r, near, s, 72, widths, true);
  };
  const coat: GarmentCut['coat'] = (s, lining) => {
    r(38, 66, 23, 6, s.c); r(37, 72, 24, 6, s.c); r(36, 78, 26, 4, s.c);
    r(47, 68, 4, 14, lining); r(57, 73, 5, 9, s.d);
    r(37, 81, 11, 2, s.d); r(51, 81, 11, 2, s.d);
  };
  return { top, short, long, trousers, coat };
}

/** A band round both cuffs, just above the hands. */
export function paintCuffs(r: WardrobeRect, stance: ArcadeStance, s: WardrobeShade, height: number) {
  const { nearWrist, farWrist } = STANCES[stance];
  r(nearWrist - 1, 64 - height, 9, height, s.c); r(farWrist - 3, 63 - height, 7, height, s.d);
}

/** Pads, stripes and straps that follow both legs. `dx` counts from the middle of the leg, negative towards the outside. */
export function paintLegPads(r: WardrobeRect, stance: ArcadeStance, dx: number, y: number, w: number, h: number, s: WardrobeShade) {
  const { near, far } = STANCES[stance];
  for (let row = y; row < y + h; row++) {
    r(legX(far, row) - dx - w, row, w, 1, s.d); r(legX(near, row) + dx, row, w, 1, s.c);
  }
}

export interface ShoeStyle {
  upper: string;
  trim: string;
  sole: string;
  cut?: 'dress' | 'boot' | 'sandal';
  effect?: 'blade' | 'flame' | 'candy' | 'glitch' | 'bat' | 'spark';
}

/** Left and right shoes follow their own ankle and toe on the reference stance. */
export function drawArcadeShoes(r: WardrobeRect, style: ShoeStyle, skin: WardrobeShade, stance: ArcadeStance) {
  const { upper, trim, sole, cut, effect } = style;
  const { near, far } = STANCES[stance];
  const dark = mix(upper, PLAYER_INK, .24);
  for (const leg of [far, near]) {
    const { ankle: x, floor, toes: direction } = leg;
    const y = floor - 2;
    const shoe: WardrobeRect = (dx, dy, w, h, fill) => r(x + (direction < 0 ? 1 - dx - w : dx), y + dy, w, h, fill);
    if (cut === 'boot') {
      // Follow the angled shin and leave the shorts hem visible.
      const cuff = Math.max(78, y - 14);
      for (let row = cuff; row < y - 4; row++) {
        const center = legX(leg, row);
        r(center - 5, row, 10, 1, upper);
        if (row < cuff + 2) r(center - 4, row, 8, 1, trim);
        else r(center + 2, row, 3, 1, dark);
      }
    }
    if (cut === 'sandal') {
      shoe(-4, -8, 9, 4, skin.c); shoe(-4, -5, 13, 4, skin.c);
      shoe(0, -5, 2, 4, trim); shoe(4, -4, 3, 3, trim);
      shoe(-5, -1, 14, 3, sole);
      continue;
    }
    if (!cut) {
      shoe(-4, -10, 6, 3, trim);
      shoe(-5, -8, 6, 3, dark);
      shoe(0, -8, 3, 4, upper);
    }
    shoe(-4, -7, 8, 5, upper); shoe(-5, -4, 12, 4, upper);
    shoe(6, -3, 3, 3, upper); shoe(-5, -1, 14, 1, dark);
    shoe(-5, 0, 14, 2, sole);
    if (!cut) {
      shoe(8, -2, 2, 2, dark); shoe(8, 0, 2, 1, sole);
      shoe(-4, -4, 3, 3, mix(upper, sole, .22)); shoe(-1, -3, 3, 1, mix(upper, sole, .22));
    }
    if (!cut || cut === 'boot') {
      shoe(0, -6, 4, 1, trim);
      shoe(2, -4, 4, 1, trim);
    } else {
      shoe(0, -5, 4, 1, trim);
    }

    if (effect === 'blade') {
      shoe(-3, 2, 2, 2, dark); shoe(6, 2, 2, 2, dark); shoe(-5, 4, 16, 1, '#cfecfb');
    } else if (effect === 'flame') {
      shoe(-1, 2, 7, 1, '#e86642'); shoe(1, 3, 4, 1, '#ffad62');
    } else if (effect === 'candy') {
      for (const dx of [-4, 1, 6]) shoe(dx, 0, 2, 2, upper);
    } else if (effect === 'glitch') {
      shoe(-5, -3, 6, 1, '#00f0ff'); shoe(3, -2, 7, 1, '#ff2bd6');
    } else if (effect === 'bat') {
      shoe(-1, -4, 2, 2, trim); shoe(3, -4, 2, 2, trim); shoe(0, -2, 4, 1, trim);
    } else if (effect === 'spark') {
      shoe(3, -10, 1, 5, trim); shoe(1, -8, 5, 1, trim);
    }
  }
}
