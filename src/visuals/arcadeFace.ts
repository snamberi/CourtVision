import type { Appearance } from './playerSprite';
import type { WardrobeRect as Rect } from './wardrobeFit';

export const PLAYER_INK = '#100b12';
const RIM = '#343047', RIM_LIGHT = '#6d657b', IVORY = '#f4dcc0';
const LENSES = [[43, 11], [57, 8]] as const;

/** Stepped corners and an offset bridge fit the turn of the face. Clear lenses leave the eyes exposed. */
function lens(r: Rect, x: number, w: number, y: number, h: number, rim: string, tint?: string) {
  r(x + 1, y, w - 2, 1, rim); r(x, y + 1, 1, h - 2, rim);
  r(x + w - 1, y + 1, 1, h - 2, rim); r(x + 1, y + h - 1, w - 2, 1, rim);
  if (tint) r(x + 1, y + 1, w - 2, h - 2, tint);
}

export function drawArcadeEyewear(r: Rect, id: string) {
  switch (id) {
    case 'glasses':
      r(39, 30, 6, 3, RIM);
      r(45, 27, 9, 3, RIM); r(57, 27, 9, 3, RIM);
      r(45, 33, 9, 3, RIM); r(57, 33, 9, 3, RIM);
      r(51, 30, 6, 3, RIM); r(63, 30, 3, 3, RIM);
      return;
    case 'shades': case 'threeD': {
      const stereo = id === 'threeD';
      const rim = stereo ? IVORY : PLAYER_INK;
      const fill = stereo ? ['#c74355', '#4198ba'] : ['#383853', '#2d2d47'];
      r(39, 30, 4, 1, rim); r(40, 29, 3, 1, rim); r(54, 30, 3, 1, rim);
      LENSES.forEach(([x, w], i) => lens(r, x, w, 28, 8, rim, fill[i]));
      r(45, 30, 3, 3, stereo ? '#ed8590' : '#9794ad');
      if (id === 'shades') r(45, 31, 2, 1, '#74738f');
      return;
    }
    case 'goggles':
      r(38, 30, 5, 2, RIM); r(53, 30, 4, 2, RIM);
      lens(r, 42, 12, 27, 8, RIM, '#456779');
      lens(r, 56, 10, 27, 8, RIM, '#3b586e');
      r(44, 28, 5, 2, '#a1d1cf'); r(46, 30, 2, 1, '#a1d1cf');
      return;
    case 'skiGoggles': case 'snowGoggles': case 'lavaGoggles': {
      const [tint, light] = id === 'lavaGoggles' ? ['#9d3927', '#ffb274'] : id === 'skiGoggles' ? ['#a46937', '#f8ca83']
        : ['#416783', '#b6d9e4'];
      r(39, 30, 4, 3, RIM); r(43, 28, 23, 4, PLAYER_INK); r(44, 32, 21, 2, PLAYER_INK);
      r(45, 34, 8, 2, PLAYER_INK); r(57, 34, 7, 2, PLAYER_INK);
      r(44, 29, 21, 3, tint); r(46, 32, 7, 3, tint); r(57, 32, 6, 3, tint);
      r(45, 29, 8, 1, light); r(45, 30, 4, 1, light);
      return;
    }
    case 'monocle':
      lens(r, 56, 9, 28, 8, '#c29755'); r(58, 28, 3, 1, '#f7d189');
      r(64, 35, 1, 4, '#c29755'); r(63, 38, 1, 2, '#c29755'); return;
    case 'heartShades':
      r(40, 30, 4, 1, '#952d51'); r(53, 30, 4, 1, '#952d51');
      for (const [x, w] of LENSES) {
        r(x + 1, 27, 3, 2, '#ed6d94'); r(x + w - 4, 27, 3, 2, '#ed6d94');
        r(x, 29, w, 2, '#b94569'); r(x + 1, 31, w - 2, 1, '#b94569');
        r(x + 2, 32, w - 4, 1, '#b94569'); r(x + 3, 33, w - 6, 1, '#952d51');
        r(x + Math.floor((w - 2) / 2), 34, 2, 1, '#952d51');
      }
      return;
    case 'eyepatch':
      r(40, 27, 7, 1, RIM); r(48, 28, 17, 1, RIM); r(44, 29, 9, 5, PLAYER_INK);
      r(45, 34, 7, 2, PLAYER_INK); r(45, 30, 4, 1, RIM_LIGHT); return;
    case 'blindfold':
      r(40, 28, 25, 7, PLAYER_INK); r(42, 28, 22, 2, RIM); r(39, 31, 2, 5, PLAYER_INK); return;
    case 'glitchVisor': case 'cyberVisor': {
      const color = id === 'glitchVisor' ? '#72d9e2' : '#f3777c';
      r(40, 29, 26, 5, PLAYER_INK); r(43, 30, 20, 2, color); r(43, 32, 8, 1, id === 'glitchVisor' ? '#a161a0' : '#833b53');
      r(63, 28, 3, 6, RIM); return;
    }
    case 'scouter':
      lens(r, 56, 9, 28, 8, '#364052', '#70bc93'); r(58, 29, 4, 1, '#b9e6bb'); r(64, 27, 3, 10, '#93434e'); return;
    case 'voidFace':
      r(43, 24, 19, 16, '#101633'); r(42, 27, 22, 11, '#101633'); r(45, 40, 15, 2, '#101633');
      r(43, 27, 2, 10, '#344681'); r(46, 26, 6, 1, '#344681'); r(54, 31, 2, 1, '#c2d4f7'); return;
    case 'glowRed': case 'sparkle': case 'starEyes': case 'sharingan': {
      const color = id === 'sparkle' ? '#6e93c1' : id === 'starEyes' ? '#cc9a52' : '#be4a56';
      for (const x of [49, 61]) {
        r(x, 30, 3, 4, color);
        if (id === 'starEyes') r(x - 1, 31, 5, 1, color);
        r(x + 1, 31, 1, 2, id === 'sharingan' ? PLAYER_INK : IVORY);
      }
      return;
    }
  }
}
