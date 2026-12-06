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

/** Neck, bent elbows, inseam and cuffs are native 96-pixel paths shared by every outfit cut. */
export function arcadeGarmentCut(r: WardrobeRect): GarmentCut {
  const top: GarmentCut['top'] = s => {
    r(37, 46, 9, 7, s.c); r(55, 46, 9, 7, s.d);
    r(40, 50, 22, 19, s.c); r(39, 55, 2, 13, s.c); r(38, 64, 24, 5, s.c);
    r(43, 48, 3, 2, s.d); r(46, 50, 9, 2, s.d); r(55, 48, 2, 3, s.d);
    r(40, 51, 2, 8, s.l); r(41, 59, 1, 5, s.l); r(59, 51, 3, 16, s.d);
    r(39, 67, 22, 2, s.d); r(44, 65, 5, 1, s.l);
  };
  const short: GarmentCut['short'] = s => {
    r(34, 47, 7, 7, s.c); r(32, 50, 8, 6, s.c); r(33, 53, 7, 2, s.d);
    r(35, 48, 3, 2, s.l); r(61, 48, 4, 5, s.c); r(62, 51, 5, 5, s.d);
    r(63, 51, 2, 2, s.l);
  };
  const long: GarmentCut['long'] = s => {
    short(s);
    r(31, 54, 9, 4, s.c); r(29, 57, 9, 5, s.c); r(28, 61, 8, 3, s.c);
    r(29, 63, 7, 2, s.d); r(31, 55, 2, 5, s.l); r(36, 56, 3, 4, s.d);
    r(62, 54, 6, 5, s.c); r(63, 58, 7, 5, s.d); r(64, 60, 5, 2, s.c);
    r(65, 63, 5, 2, s.d); r(66, 56, 1, 4, s.l);
  };
  const trousers: GarmentCut['trousers'] = s => {
    r(37, 66, 24, 10, s.c); r(35, 71, 12, 7, s.c); r(34, 76, 11, 8, s.c);
    r(50, 74, 11, 7, s.c); r(51, 79, 10, 6, s.c);
    r(39, 68, 21, 1, s.d); r(43, 75, 3, 6, s.d); r(58, 75, 3, 9, s.d);
    r(36, 74, 2, 7, s.l); r(52, 77, 2, 5, s.l);
    r(34, 82, 11, 2, s.d); r(51, 83, 10, 2, s.d);
  };
  const coat: GarmentCut['coat'] = (s, lining) => {
    r(38, 66, 23, 6, s.c); r(36, 72, 25, 6, s.c); r(34, 78, 29, 5, s.c);
    r(47, 68, 5, 15, lining); r(43, 73, 1, 8, s.d); r(58, 73, 2, 8, s.d);
    r(36, 78, 2, 3, s.l); r(34, 82, 13, 1, s.d); r(52, 82, 11, 1, s.d);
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
export function drawArcadeShoes(r: WardrobeRect, style: ShoeStyle, skin: WardrobeShade) {
  const { upper, trim, sole, cut, effect } = style;
  const light = mix(upper, CREAM, .25), dark = mix(upper, INK, .44);
  for (const [x, y, direction] of [[34, 91, -1], [57, 91, 1]] as const) {
    const shoe: WardrobeRect = (dx, dy, w, h, fill) => r(x + (direction < 0 ? 1 - dx - w : dx), y + dy, w, h, fill);
    if (cut === 'boot') {
      shoe(-3, -14, 11, 10, upper); shoe(-3, -14, 11, 2, trim);
      shoe(-2, -11, 2, 6, light); shoe(6, -12, 2, 7, dark);
      shoe(1, -10, 4, 1, dark);
    }
    if (cut === 'sandal') {
      shoe(-4, -8, 9, 4, skin.c); shoe(-4, -5, 13, 4, skin.c);
      shoe(-3, -6, 3, 2, skin.l); shoe(0, -5, 2, 4, trim); shoe(4, -4, 3, 3, trim);
      shoe(-5, -1, 14, 2, sole);
      continue;
    }
    shoe(-4, -8, 10, 6, upper); shoe(-5, -4, 14, 4, upper); shoe(8, -3, 2, 3, dark);
    shoe(-4, -6, 2, 5, dark); shoe(3, -4, 5, 1, light); shoe(-5, 0, 15, 2, sole);
    if (cut === 'dress') { shoe(2, -3, 5, 1, light); shoe(-4, -5, 3, 1, dark); }
    else { shoe(0, -7, 4, 1, trim); shoe(2, -5, 4, 1, trim); }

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
