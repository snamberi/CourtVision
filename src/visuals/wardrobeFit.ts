import { mix } from './playerSprite';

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

const INK = '#100b12', CREAM = '#fbe1af';

export type ArcadeStance = 'athletic' | 'relaxed' | 'formal';

interface LegPlacement { hip: number; knee: number; ankle: number; floor: number; toes: -1 | 1 }
const STANCES = {
  athletic: {
    nearElbow: 29, nearWrist: 31, farElbow: 66, farWrist: 65,
    near: { hip: 43, knee: 40, ankle: 36, floor: 94, toes: -1 },
    far: { hip: 55, knee: 56, ankle: 59, floor: 93, toes: 1 },
  },
  relaxed: {
    nearElbow: 31, nearWrist: 37, farElbow: 63, farWrist: 64,
    near: { hip: 43, knee: 42, ankle: 41, floor: 94, toes: 1 },
    far: { hip: 55, knee: 57, ankle: 58, floor: 92, toes: 1 },
  },
  formal: {
    nearElbow: 33, nearWrist: 34, farElbow: 62, farWrist: 62,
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
    if (y >= 73 && y < leg.floor - 8) r(x + 1, y, near ? 2 : 1, 1, near ? shade.l : shade.c);
    if (near) r(x + width - 2, y, 2, 1, shade.d);
  }
}

export function drawArcadeArms(r: WardrobeRect, skin: WardrobeShade, stance: ArcadeStance) {
  const { nearElbow, nearWrist, farElbow, farWrist } = STANCES[stance];
  r(35, 48, 8, 6, skin.c); r(33, 52, 9, 5, skin.c);
  r(nearElbow, 55, 9, 6, skin.c); r(nearElbow + 2, 60, 8, 4, skin.c);
  r(nearElbow + 1, 56, 3, 4, skin.l); r(nearElbow + 6, 59, 3, 4, skin.d);
  r(nearWrist, 63, 7, 4, skin.c); r(nearWrist + 1, 67, 5, 2, skin.d); r(nearWrist + 5, 62, 3, 3, skin.c);
  r(59, 48, 6, 8, skin.d); r(farElbow - 3, 53, 7, 8, skin.d);
  r(farWrist - 2, 60, 7, 6, skin.d); r(farWrist, 66, 4, 2, skin.d);
  r(farWrist - 2, 62, 2, 3, skin.c);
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
  r(legX(far, 75) - 5, 75, 11, 1, mix(trim, cloth.d, .24));
  r(legX(near, 76) - 5, 76, 11, 1, trim);
}

/** Neck, bent elbows, inseam and cuffs are native 96-pixel paths shared by every outfit cut. */
export function arcadeGarmentCut(r: WardrobeRect, stance: ArcadeStance): GarmentCut {
  const { nearElbow, nearWrist, farElbow, farWrist, near, far } = STANCES[stance];
  const top: GarmentCut['top'] = s => {
    r(37, 46, 10, 8, s.c); r(54, 46, 10, 8, s.d);
    r(40, 50, 22, 19, s.c); r(39, 55, 3, 13, s.c);
    r(44, 47, 3, 3, s.d); r(47, 50, 8, 2, s.d);
    r(41, 51, 4, 8, s.l); r(59, 51, 3, 16, s.d);
    r(39, 67, 22, 2, s.d);
  };
  const short: GarmentCut['short'] = s => {
    r(35, 47, 8, 8, s.c); r(33, 51, 8, 5, s.c); r(36, 48, 5, 3, s.l);
    r(33, 55, 8, 1, s.d); r(60, 47, 6, 5, s.d); r(61, 51, 5, 5, s.d);
  };
  const long: GarmentCut['long'] = s => {
    short(s);
    r(nearElbow, 54, 10, 7, s.c); r(nearElbow + 1, 58, 9, 5, s.c);
    r(nearWrist - 1, 61, 9, 3, s.c); r(nearElbow + 2, 55, 3, 5, s.l);
    r(nearElbow + 7, 56, 3, 4, s.d); r(nearWrist, 63, 7, 2, s.d);
    r(farElbow - 4, 53, 8, 8, s.d); r(farWrist - 3, 59, 8, 5, s.d);
    r(farWrist - 2, 61, 6, 2, s.c);
  };
  const trousers: GarmentCut['trousers'] = s => {
    r(38, 67, 23, 6, s.c); r(54, 69, 7, 4, s.d);
    const widths = [12, 12, 11, 11, 11, 10, 10, 11, 11, 10, 10, 9, 9, 9, 8, 8];
    paintLeg(r, far, s, 71, widths.slice(0, far.floor - 78), false);
    paintLeg(r, near, s, 72, widths, true);
  };
  const coat: GarmentCut['coat'] = (s, lining) => {
    r(38, 66, 23, 6, s.c); r(36, 72, 25, 6, s.c); r(34, 78, 29, 5, s.c);
    r(47, 68, 5, 15, lining); r(56, 73, 5, 9, s.d);
    r(39, 74, 3, 7, s.l); r(34, 82, 13, 1, s.d); r(52, 82, 11, 1, s.d);
  };
  return { top, short, long, trousers, coat };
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
  const light = mix(upper, CREAM, .25), dark = mix(upper, INK, .44);
  for (const { ankle: x, floor, toes: direction } of [far, near]) {
    const y = floor - 2;
    const shoe: WardrobeRect = (dx, dy, w, h, fill) => r(x + (direction < 0 ? 1 - dx - w : dx), y + dy, w, h, fill);
    if (cut === 'boot') {
      r(x - 5, y - 14, 10, 10, upper); r(x - 5, y - 14, 10, 2, trim);
      r(x - 3, y - 11, 3, 6, light); r(x + 2, y - 12, 3, 7, dark);
    }
    if (cut === 'sandal') {
      shoe(-4, -8, 9, 4, skin.c); shoe(-4, -5, 13, 4, skin.c);
      shoe(-3, -6, 3, 2, skin.l); shoe(0, -5, 2, 4, trim); shoe(4, -4, 3, 3, trim);
      shoe(-5, -1, 14, 2, sole);
      continue;
    }
    shoe(-4, -7, 9, 5, upper); shoe(-5, -4, 13, 4, upper); shoe(7, -3, 2, 3, dark);
    shoe(-4, -6, 2, 5, dark); shoe(3, -4, 4, 1, light); shoe(-5, 0, 14, 2, sole);
    if (cut === 'dress') shoe(2, -3, 5, 1, light);
    else shoe(0, -7, 5, 2, trim);

    if (effect === 'blade') {
      shoe(-3, 2, 2, 2, dark); shoe(6, 2, 2, 2, dark); shoe(-5, 4, 16, 1, '#cfecfb');
    } else if (effect === 'flame') {
      shoe(-2, 2, 8, 2, '#ff7429'); shoe(0, 3, 4, 2, '#ffca62');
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
