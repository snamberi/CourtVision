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

// Heels, knees and wrists are planted independently so the two sides carry different weight.
const STANCES = {
  athletic: { nearElbow: 29, nearWrist: 31, farElbow: 66, farWrist: 65, nearKnee: 38, farKnee: 54, nearHeel: 33, farHeel: 59, farLift: 2 },
  relaxed: { nearElbow: 31, nearWrist: 37, farElbow: 63, farWrist: 64, nearKnee: 37, farKnee: 53, nearHeel: 32, farHeel: 58, farLift: 2 },
  formal: { nearElbow: 33, nearWrist: 34, farElbow: 62, farWrist: 62, nearKnee: 41, farKnee: 54, nearHeel: 38, farHeel: 56, farLift: 1 },
} satisfies Record<ArcadeStance, Record<string, number>>;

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

export function drawArcadeAnkles(r: WardrobeRect, skin: WardrobeShade, stance: ArcadeStance) {
  const { nearKnee, farKnee, nearHeel, farHeel, farLift } = STANCES[stance];
  r(nearKnee - 2, 74, 9, 5, skin.c); r(nearHeel, 78, 8, 7, skin.c);
  r(nearHeel + 5, 79, 3, 6, skin.d);
  r(farKnee - 3, 75, 9, 4, skin.d); r(farHeel - 5, 78, 7, 7 - farLift, skin.d);
}

/** Neck, bent elbows, inseam and cuffs are native 96-pixel paths shared by every outfit cut. */
export function arcadeGarmentCut(r: WardrobeRect, stance: ArcadeStance): GarmentCut {
  const { nearElbow, nearWrist, farElbow, farWrist, nearKnee, farKnee, nearHeel, farHeel, farLift } = STANCES[stance];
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
    r(38, 67, 23, 8, s.c); r(nearKnee - 3, 72, 12, 6, s.c); r(nearHeel - 1, 77, 11, 8, s.c);
    r(farKnee - 4, 73, 12, 7, s.d); r(farHeel - 7, 78, 10, 7 - farLift, s.d);
    r(nearKnee - 1, 73, 4, 6, s.l); r(nearHeel + 1, 78, 3, 5, s.l);
    r(nearHeel + 7, 78, 3, 6, s.d);
    r(farKnee - 3, 76, 4, 3, s.c); r(farHeel - 5, 80, 4, 3 - farLift, s.c);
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
  const { nearHeel, farHeel, farLift } = STANCES[stance];
  const light = mix(upper, CREAM, .25), dark = mix(upper, INK, .44);
  for (const [x, y, direction] of [[nearHeel + 2, 92, -1], [farHeel, 92 - farLift, 1]] as const) {
    const shoe: WardrobeRect = (dx, dy, w, h, fill) => r(x + (direction < 0 ? 1 - dx - w : dx), y + dy, w, h, fill);
    if (cut === 'boot') {
      shoe(-3, -14, 11, 10, upper); shoe(-3, -14, 11, 2, trim);
      shoe(-2, -11, 3, 6, light); shoe(6, -12, 2, 7, dark);
    }
    if (cut === 'sandal') {
      shoe(-4, -8, 9, 4, skin.c); shoe(-4, -5, 13, 4, skin.c);
      shoe(-3, -6, 3, 2, skin.l); shoe(0, -5, 2, 4, trim); shoe(4, -4, 3, 3, trim);
      shoe(-5, -1, 14, 2, sole);
      continue;
    }
    shoe(-4, -8, 10, 6, upper); shoe(-5, -4, 14, 4, upper); shoe(8, -3, 2, 3, dark);
    shoe(-4, -6, 2, 5, dark); shoe(3, -4, 5, 1, light); shoe(-5, 0, 15, 2, sole);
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
