import type { BeardStyle, HairStyle } from './playerSprite';
import type { WardrobeRect as Rect } from './wardrobeFit';

const SHORT_CUTS: Partial<Record<HairStyle, readonly [top: number, width: number, temple: number]>> = {
  buzzCut: [14, 28, 23], lowFade: [12, 30, 24], short: [10, 30, 25], shortWide: [10, 34, 25],
  crop: [9, 28, 26], cropWide: [9, 32, 26], medium: [8, 31, 29], mediumWide: [8, 35, 29],
  waves: [13, 32, 23], sidePart: [9, 31, 25], slickBack: [7, 32, 24], undercut: [8, 29, 21],
};

const CURL_CUTS: Partial<Record<HairStyle, readonly [top: number, width: number, temple: number]>> = {
  curlyShort: [10, 33, 25], curlyMedium: [8, 37, 28], curlyFade: [9, 35, 23],
  afroSmall: [8, 39, 26], afroMedium: [5, 43, 29], afroLarge: [3, 47, 31],
};

const LOC_LENGTHS: Partial<Record<HairStyle, number>> = {
  dreadsShort: 29, dreadsMedium: 36, dreadsLong: 45, dreadsPiled: 32, boxBraids: 44,
};

export function drawClassicHair(r: Rect, cut: HairStyle, hair: string, light: string, fade: string) {
  const silhouette = SHORT_CUTS[cut];
  if (silhouette) {
    const [top, width, temple] = silhouette;
    const left = 49 - Math.floor(width / 2), right = left + width;
    r(left + 7, top, width - 14, 3, hair);
    r(left + 3, top + 3, width - 6, 4, hair);
    r(left, top + 6, width, Math.max(4, 21 - top), hair);
    r(left, 19, 6, temple - 19, hair); r(right - 5, 19, 5, 5, hair);
    r(left + 7, top + 4, 9, 2, light); r(left + 4, top + 6, 6, 2, light);
    if (cut === 'lowFade' || cut === 'undercut') r(left + 1, 22, 5, 3, fade);
    if (cut === 'sidePart' || cut === 'slickBack') {
      r(right - 10, top + 3, 2, 6, fade); r(right - 8, top + 6, 4, 2, light);
    }
    if (cut === 'waves') for (const x of [left + 4, left + 13, left + 22]) r(x, 20, 4, 1, light);
    return;
  }

  const curls = CURL_CUTS[cut];
  if (curls) {
    const [top, width, temple] = curls;
    const left = 48 - Math.floor(width / 2);
    r(left + 9, top, width - 18, 3, hair); r(left + 4, top + 3, width - 8, 4, hair);
    r(left + 1, top + 6, width - 2, 6, hair); r(left, top + 10, width, 21 - top - 10, hair);
    r(left + 2, 19, 9, temple - 19, hair); r(left + width - 8, 19, 6, 5, hair);
    for (const [x, y] of [[left + 9, top + 5], [left + 18, top + 3], [left + width - 13, top + 7]] as const) {
      r(x, y, 5, 2, light); r(x - 2, y + 2, 4, 2, light);
    }
    if (cut === 'curlyFade') r(left + 5, 23, 4, 3, fade);
    return;
  }

  const locLength = LOC_LENGTHS[cut];
  if (locLength) {
    const top = cut === 'dreadsPiled' ? 4 : 9;
    r(38, top, 19, 4, hair); r(32, top + 3, 31, 10, hair);
    r(29, top + 8, 36, 15 - top, hair);
    for (const [x, end] of [[29, locLength], [34, locLength - 5], [60, locLength - 6], [64, locLength - 2]] as const) {
      r(x, 20, 5, end - 20, hair); r(x + 1, 22, 2, end - 24, light);
      if (cut === 'boxBraids') r(x, end - 4, 5, 1, fade);
    }
    r(42, top + 3, 8, 2, light);
    return;
  }

  if (cut === 'cornrows') {
    r(40, 12, 20, 3, hair); r(35, 15, 29, 5, hair); r(34, 20, 30, 4, fade);
    for (const x of [36, 43, 50, 57]) {
      r(x + 2, 14, 4, 3, light); r(x, 17, 4, 3, hair); r(x - 2, 20, 4, 5, hair);
    }
    return;
  }

  if (cut === 'highTopFlat' || cut === 'highTopFade' || cut === 'afroFlatTop') {
    const wide = cut === 'afroFlatTop';
    r(wide ? 31 : 37, 5, wide ? 35 : 25, 4, hair); r(wide ? 29 : 35, 9, wide ? 39 : 29, 11, hair);
    r(36, 20, 7, 5, cut === 'highTopFade' ? fade : hair); r(59, 19, 6, 4, hair);
    r(39, 8, 11, 2, light);
    if (wide) r(33, 13, 5, 2, light);
    return;
  }

  if (cut === 'mohawkThin' || cut === 'mohawkThick' || cut === 'mohawkFade') {
    const width = cut === 'mohawkThin' ? 6 : cut === 'mohawkThick' ? 16 : 12;
    r(49 - Math.floor(width / 2), 6, width, 13, hair);
    r(47, 5, 6, 4, hair); r(48, 8, 3, 7, light);
    if (cut === 'mohawkFade') { r(37, 20, 7, 5, fade); r(59, 20, 5, 4, fade); }
  }
}

const FULL_BEARD: Partial<Record<BeardStyle, readonly [left: number, width: number, depth: number]>> = {
  shortBoxed: [39, 24, 4], shortRound: [40, 22, 4], fullShort: [38, 25, 5], fullMedium: [38, 25, 7],
  fullWide: [36, 29, 7], fullLong: [38, 25, 10], fullLongWide: [36, 29, 10],
  lumberjack: [37, 28, 12], lumberjackXL: [36, 30, 15],
};

export function drawClassicBeard(r: Rect, style: BeardStyle, hair: string, light: string, stubble: string) {
  const full = FULL_BEARD[style];
  if (full) {
    const [left, width, depth] = full;
    r(left, 37, 4, 6, hair); r(left + width - 4, 36, 4, 7, hair);
    r(left + 2, 42, width - 4, 3, hair);
    r(left + 4, 44, width - 8, depth - 2, hair);
    r(left + 7, 43, 5, 2, light);
    return;
  }

  switch (style) {
    case 'none': return;
    case 'stubbleLight': case 'stubbleFull': {
      r(40, 39, 2, 2, stubble); r(44, 43, 3, 1, stubble); r(50, 44, 3, 1, stubble); r(57, 43, 4, 1, stubble);
      if (style === 'stubbleFull') { r(41, 41, 4, 2, stubble); r(59, 39, 3, 3, stubble); }
      return;
    }
    case 'soulPatch': r(54, 42, 3, 2, hair); return;
    case 'mustache': case 'mustacheThick': case 'thinLine':
      r(style === 'thinLine' ? 51 : 49, 38, style === 'thinLine' ? 8 : 12, style === 'mustacheThick' ? 3 : 1, hair);
      return;
    case 'chinstrap': case 'chinstrapThick': case 'mutton': {
      const width = style === 'chinstrap' ? 1 : 3;
      r(39, 36, width, 7, hair); r(61, 35, width, 8, hair);
      if (style === 'mutton') { r(40, 40, 4, 3, hair); r(58, 40, 4, 3, hair); }
      else { r(41, 42, 4, width, hair); r(44, 44, 17, width, hair); }
      return;
    }
    case 'goatee': case 'goateeWide': case 'vandyke': case 'circleBeard': case 'balboa': case 'anchor': {
      r(50, 38, 10, 1, hair);
      const wide = style === 'goateeWide' || style === 'anchor';
      r(wide ? 50 : 53, 44, wide ? 10 : 5, style === 'vandyke' ? 5 : 2, hair);
      if (style === 'circleBeard') { r(49, 39, 2, 6, hair); r(59, 39, 2, 6, hair); }
      if (style === 'balboa') { r(47, 43, 5, 2, hair); r(57, 43, 5, 2, hair); }
      if (style === 'anchor') { r(49, 42, 2, 3, hair); r(59, 42, 2, 3, hair); r(53, 46, 4, 2, hair); }
      return;
    }
  }
}
