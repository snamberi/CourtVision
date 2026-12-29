import { jerseyPatternSmall } from '../simulation/teamDesigns';
import { playerTraits, mix, gridToPaths, type HairStyle, type BeardStyle, type HatStyle, type SpritePath } from './playerSprite';
import type { ActionLook, Pose } from './actionSprites';
import { PLAYER_PIXEL_SCALE, RIG_X_SCALE, RIG_Y_SCALE } from './pixelPlayer';
import { coversCrown } from './arcadeFace';

/*
 * CourtVision v2 characters: 44 px tall, slightly cartoonish (a big head on a compact body), drawn from four
 * directions — front, angled (three-quarter), side and back.
 *
 * Nothing new is saved: the player's skin, hair, beard, headwear, eyes and expression all come from playerTraits(), so a
 * v2 character is the same person as his classic avatar. The poses come from the classic animation sheet
 * (actionSprites.ts) and are re-projected for each view, so every court action works in every direction.
 *
 * Coordinates are v2 avatar pixels: 44 × 44, feet on row 43. Poses face right; a player facing left gets a mirrored
 * body, but his jersey number always reads the right way round.
 */

export type CourtView = 'front' | 'angled' | 'side' | 'back';
export const COURT_VIEWS: readonly CourtView[] = ['front', 'angled', 'side', 'back'];

const W = 44, H = 44, FOOT = 43;
const PAD_X = 18, PAD_TOP = 16;
export const CHIBI_SIZE = 44;
export const CHIBI_W = W + PAD_X * 2, CHIBI_H = H + PAD_TOP + 9;
export const CHIBI_RATIO = PLAYER_PIXEL_SCALE * 1.38;
/** The point on the floor under the player, in sprite pixels. */
export const CHIBI_ORIGIN_X = 22 + PAD_X, CHIBI_ORIGIN_Y = FOOT + 1 + PAD_TOP;

const OUTLINE = '#080d19';
const WHITE = '#fff3df';
const SOLE = '#e9edf3';
const DIGITS: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'], '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'], '9': ['111', '101', '111', '001', '111'],
};
const hex = (v: string, fallback: string) => /^#[\da-f]{6}$/i.test(v) ? v
  : /^#[\da-f]{3}$/i.test(v) ? '#' + v.slice(1).split('').map(c => c + c).join('') : fallback;

// ---------------------------------------------------------------- the head and body (no arms or legs)

type Grid = (string | null)[][];
const blank = (): Grid => Array.from({ length: H }, () => Array(W).fill(null));
interface Upper { runs: [number, number, number, string][]; digits: [number, number][]; numberColor: string }

/** Head silhouette by row: [left, right] columns (front, angled and back views). */
const HEAD_ROWS: Record<number, [number, number]> = { 4: [15, 28], 5: [14, 29], 18: [14, 29], 19: [14, 29], 20: [15, 28], 21: [17, 26] };
const headSpan = (y: number): [number, number] | null => y < 4 || y > 21 ? null : HEAD_ROWS[y] ?? [13, 30];
/** Side profile facing right: the back of the skull on the left, nose and chin forward. */
const SIDE_ROWS: Record<number, [number, number]> = { 4: [16, 27], 5: [14, 28], 18: [14, 29], 19: [15, 29], 20: [16, 28], 21: [19, 27] };
const sideSpan = (y: number): [number, number] | null => y < 4 || y > 21 ? null : SIDE_ROWS[y] ?? [13, 29];

interface HairShape { extra: number; bulge: number; front: number; side: number; back: number; bumpy?: boolean; flat?: boolean; strands?: number }
function hairShape(style: HairStyle): HairShape | null {
  switch (style) {
    case 'bald': return null;
    case 'lowFade': case 'buzzCut': return { extra: .4, bulge: 0, front: 6, side: 8, back: 12 };
    case 'medium': case 'mediumWide': return { extra: 2, bulge: style === 'mediumWide' ? 1.6 : 1, front: 8, side: 14, back: 18 };
    case 'shortWide': case 'cropWide': return { extra: 1.6, bulge: 1.2, front: 7, side: 10, back: 14 };
    case 'curlyShort': case 'curlyFade': return { extra: 2, bulge: 1, front: 7, side: style === 'curlyFade' ? 8 : 10, back: 14, bumpy: true };
    case 'curlyMedium': case 'afroSmall': return { extra: 3.5, bulge: 2.5, front: 7, side: 12, back: 16, bumpy: true };
    case 'afroMedium': return { extra: 5, bulge: 4, front: 7, side: 13, back: 17, bumpy: true };
    case 'afroLarge': return { extra: 6.5, bulge: 5.5, front: 7, side: 14, back: 18, bumpy: true };
    case 'afroFlatTop': return { extra: 5, bulge: 3, front: 7, side: 12, back: 16, flat: true };
    case 'highTopFlat': case 'highTopFade': return { extra: 6, bulge: style === 'highTopFlat' ? 1 : 0, front: 7, side: 9, back: 13, flat: true };
    case 'mohawkThin': case 'mohawkThick': case 'mohawkFade': return { extra: 4, bulge: 0, front: 7, side: 7, back: 13 };
    case 'dreadsShort': return { extra: 2, bulge: 1, front: 7, side: 10, back: 14, strands: 6 };
    case 'dreadsMedium': case 'twists': return { extra: 2, bulge: 1, front: 7, side: 10, back: 14, strands: 10 };
    case 'dreadsLong': case 'boxBraids': return { extra: 2, bulge: 1, front: 7, side: 10, back: 14, strands: 16 };
    case 'dreadsPiled': return { extra: 6, bulge: 1, front: 7, side: 10, back: 14, strands: 6 };
    default: return { extra: 1.5, bulge: .5, front: 7, side: 10, back: 14 };
  }
}

function buildUpper(look: ActionLook, view: CourtView): Upper {
  const t = playerTraits(look.playerId, look.appearance);
  const g = blank();
  const digits: [number, number][] = [];
  const set = (x: number, y: number, c: string | null) => { if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c; };
  const rect = (x: number, y: number, w: number, h: number, c: string | null) => { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) set(xx, yy, c); };
  const at = (x: number, y: number) => (x >= 0 && x < W && y >= 0 && y < H ? g[y][x] : null);

  const skin = t.skin, skinLight = mix(skin, '#ffe9cb', .28), skinDark = mix(skin, '#542c30', .32), skinDeep = mix(skin, '#351c29', .55);
  const blush = mix(skin, '#e8705f', .3);
  const hair = t.hair, hairLight = mix(hair, '#b4acc0', .32), hairDark = mix(hair, OUTLINE, .4);
  const kit = hex(look.primary, '#4a5160'), trim = hex(look.secondary, '#c9ccd1');
  const kitLight = mix(kit, WHITE, .22), kitDark = mix(kit, OUTLINE, .4), trimLight = mix(trim, WHITE, .4);
  const front = view === 'front', side = view === 'side', angled = view === 'angled', back = view === 'back';

  // ---- shorts and jersey
  const [jl, jr] = side ? [17, 26] : [16, 27];
  rect(jl - 1, 31, jr - jl + 3, 4, kit);
  rect(jl - 1, 31, jr - jl + 3, 1, trim);
  rect(jl - 1, 34, jr - jl + 3, 1, trim);
  if (!side) { rect(21, 33, 2, 2, null); rect(jl - 1, 32, 1, 2, trim); rect(jr + 1, 32, 1, 2, trim); rect(jl, 32, 2, 2, kitLight); rect(jr - 1, 32, 2, 2, kitDark); }
  else { rect(21, 32, 1, 2, trim); rect(jr, 32, 2, 2, kitDark); }
  rect(jl, 22, jr - jl + 1, 9, kit);
  rect(jl, 23, 1, 8, kitLight);
  rect(jr - 1, 23, 2, 8, kitDark);
  for (let py = 23; py < 31; py++) for (let px = jl; px <= jr; px++) if (jerseyPatternSmall(look.jerseyStyle, px - jl, jr - jl + 1, py - 22)) rect(px, py, 1, 1, trim);
  if (!side) {
    // Tank straps and armholes, a V (front) or round (back) collar.
    rect(jl, 22, 3, 1, trim); rect(jr - 2, 22, 3, 1, trim);
    rect(jl, 23, 1, 2, trim); rect(jr, 23, 1, 2, trim);
    if (back) { rect(19, 22, 6, 1, trim); }
    else {
      const cx = angled ? 23 : 21;
      rect(cx - 1, 22, 4, 1, skinDark); rect(cx, 23, 2, 1, skinDark); rect(cx - 2, 22, 1, 1, trim); rect(cx + 3, 22, 1, 1, trim); rect(cx - 1, 23, 1, 1, trim); rect(cx + 2, 23, 1, 1, trim); rect(cx, 24, 2, 1, trim);
    }
    if (look.jerseyStyle === 'stripe') rect(jl + 1, 24, jr - jl - 1, 1, trim);
    if (look.jerseyStyle === 'split') rect(jl + 1, 25, 1, 6, trim);
    if (angled) rect(jl, 23, 2, 8, kitDark); // the far side turns away
  } else {
    rect(jl, 22, jr - jl + 1, 1, trim);
    rect(jr - 3, 23, 2, 1, skinDark);
    rect(21, 23, 1, 8, trim);
  }
  rect(jl, 30, jr - jl + 1, 1, kitDark);

  // Keep the same label as the base player, including a leading zero.
  const n = look.jerseyLabel && /^\d{1,2}$/.test(look.jerseyLabel) ? look.jerseyLabel
    : look.jerseyNumber != null && Number.isFinite(look.jerseyNumber) ? String(Math.max(0, Math.min(99, Math.round(look.jerseyNumber)))) : '';
  if (!side && n) {
    const top = back ? 24 : 25;
    const start = (angled ? 23 : 22) - (n.length === 1 ? 2 : 4);
    for (let i = 0; i < n.length; i++) DIGITS[n[i]].forEach((row, y) => [...row].forEach((b, x) => { if (b === '1') digits.push([start + i * 4 + x, top + y]); }));
  }

  // ---- head
  const span = side ? sideSpan : headSpan;
  for (let y = 4; y <= 21; y++) { const s = span(y)!; rect(s[0], y, s[1] - s[0] + 1, 1, skin); }
  // Neck under the chin.
  rect(19, 21, 6, 1, skinDark);
  if (side) { rect(30, 14, 1, 2, skin); rect(30, 16, 1, 1, skinDark); } // nose
  // Light from the upper left; the jaw and far side in shade.
  for (let y = 6; y <= 13; y++) { const s = span(y)!; set(s[0] + 1, y, skinLight); }
  for (let y = 7; y <= 19; y++) { const s = span(y)!; set(s[1], y, skinDark); if (!side) set(s[1] - 1, y, y > 16 ? skinDark : at(s[1] - 1, y)!); }
  rect(17, 20, 10, 1, skinDark);
  // Ears.
  const ear = (x: number) => { rect(x, 12, 2, 4, skin); set(x + (x < 22 ? 0 : 1), 13, skinDark); set(x + (x < 22 ? 0 : 1), 14, skinDark); };
  if (front || back) { ear(11); ear(31); }
  else if (angled) ear(12);
  else { rect(18, 11, 3, 5, skinDark); rect(19, 12, 1, 3, skin); }

  // ---- face
  const eye = (x: number, w: number) => {
    const top = t.eyeStyle === 'relaxed' ? 12 : t.eyeStyle === 'wide' ? 10 : 11;
    const iris = front ? x + 1 : x + w - 2;
    const brow = top - 1;
    rect(x, top, w, 15 - top, WHITE);
    rect(iris, top, 2, 15 - top, mix(t.eyeColor, OUTLINE, .45));
    rect(iris + 1, top, 1, 15 - top, OUTLINE);
    rect(x, brow, w, 1, OUTLINE);
    if (t.eyeStyle === 'focused') set(x < 22 ? x + w - 1 : x, top, OUTLINE);
  };
  const mouth = (x: number, w: number) => {
    if (t.expression === 'grin') { rect(x, 18, w, 1, WHITE); rect(x, 19, w, 1, skinDeep); set(x - 1, 17, skinDeep); set(x + w, 17, skinDeep); }
    else if (t.expression === 'smile') { rect(x, 18, w, 1, skinDeep); set(x - 1, 17, skinDeep); set(x + w, 17, skinDeep); rect(x + 1, 19, w - 2, 1, skinLight); }
    else if (t.expression === 'determined') { rect(x, 18, w, 1, skinDeep); set(x - 1, 19, skinDeep); set(x + w, 19, skinDeep); }
    else rect(x + 1, 18, w - 2, 1, skinDeep);
  };
  if (front) {
    eye(16, 4); eye(24, 4);
    rect(21, 15, 2, 1, skinLight); rect(21, 16, 2, 1, skinDark);
    rect(15, 16, 2, 1, blush); rect(27, 16, 2, 1, blush);
    mouth(19, 6);
  } else if (angled) {
    eye(18, 4); eye(26, 4);
    rect(28, 15, 2, 2, skinDark); set(28, 15, skinLight); set(30, 16, skinDark);
    rect(18, 16, 2, 1, blush);
    mouth(23, 5);
  } else if (side) {
    eye(25, 4);
    rect(23, 16, 2, 1, blush);
    rect(26, 18, 3, 1, skinDeep);
    if (t.expression === 'smile' || t.expression === 'grin') set(25, 17, skinDeep);
  }

  // ---- facial hair (not on the back of the head)
  const beard = t.beardStyle;
  if (!back && beard !== 'none') drawBeard(beard, view, rect, set, skin, hair, hairLight, hairDark);
  if (!back && t.beardStyle !== 'none' && !/stubble|chinstrap|thinLine|mutton|soulPatch/.test(beard)) {
    // Redraw the mouth inside the beard so the face stays readable.
    if (front) rect(20, 18, 4, 1, skinDeep); else if (angled) rect(24, 18, 3, 1, skinDeep); else rect(27, 18, 2, 1, skinDeep);
  }

  // ---- hair
  // A fitted cap tucks the hair underneath its crown. Headbands and visors
  // allow the original hairstyle to extend over the top.
  const style = coversCrown(t.hatStyle) && t.hairStyle !== 'bald' ? 'lowFade' : t.hairStyle;
  const shape = hairShape(style);
  if (shape) {
    const cx = side ? 20.5 : 21.5, rx = 9.5 + shape.bulge, ry = 7.5 + shape.extra, cy = 11.5;
    const limit = (x: number) => {
      // Where the hair stops, by column and view: a hairline at the face, sideburns, and lower at the back.
      if (back) return shape.back;
      if (front) return x <= 14 || x >= 29 ? shape.side : x <= 15 || x >= 28 ? shape.side - 2 : shape.front;
      if (angled) return x <= 15 ? shape.back - 2 : x <= 18 ? shape.side : x >= 30 ? shape.side - 1 : shape.front;
      return x <= 17 ? shape.back : x <= 21 ? shape.side + 1 : x <= 23 ? shape.side - 1 : shape.front; // side, facing right
    };
    const flatTop = Math.round(cy - ry) + 1;
    for (let y = 0; y < 26; y++) for (let x = 0; x < W; x++) {
      const dx = (x - cx) / rx, dy = (y - cy) / ry;
      const inCap = y <= cy && dx * dx + dy * dy <= 1;
      const s = span(y);
      const onHead = !!s && x >= s[0] - (shape.bulge > 1 ? Math.round(shape.bulge) : 0) && x <= s[1] + (shape.bulge > 1 ? Math.round(shape.bulge) : 0);
      if (!(inCap || onHead)) continue;
      if (y > limit(x)) continue;
      if (shape.flat && y < flatTop) continue;
      if (shape.bumpy && inCap && dx * dx + dy * dy > .78 && (x * 2 + y * 3) % 5 < 2) continue;
      if (side && x >= 30) continue;
      set(x, y, hair);
    }
    if (shape.flat) for (let x = 0; x < W; x++) if (g[flatTop]?.[x] === hair) set(x, flatTop, hairLight);
    if (style.startsWith('mohawk')) {
      // Shave the sides back to skin (a shadow of stubble), keep a crest.
      const [c0, c1] = side ? [14, 27] : style === 'mohawkThick' ? [18, 25] : [19, 24];
      for (let y = 0; y < 26; y++) for (let x = 0; x < W; x++) if (g[y][x] === hair && (side ? y > 8 + (x < 18 ? 2 : 0) : x < c0 || x > c1)) {
        g[y][x] = y < 4 ? null : style === 'mohawkFade' ? mix(skin, hair, .45) : skinDark;
      }
      if (side) for (let x = c0; x <= c1; x++) set(x, x % 3 === 0 ? 1 : 0, null);
    }
    if (style === 'cornrows') for (let y = 2; y < 16; y++) for (let x = 0; x < W; x++) if (g[y][x] === hair && (back || side ? y % 3 === 0 : x % 3 === 0)) g[y][x] = skinDark;
    if (style === 'waves') for (let y = 2; y < 16; y++) for (let x = 0; x < W; x++) if (g[y][x] === hair && (x + y * 2) % 5 === 0) g[y][x] = hairLight;
    if (style === 'sidePart' && !back) { const px = side ? 22 : angled ? 21 : 18; for (let y = 3; y < 8; y++) if (g[y][px] === hair) g[y][px] = skinDark; }
    if (style === 'lowFade') for (let y = 0; y < 26; y++) for (let x = 0; x < W; x++) if (g[y][x] === hair && y >= 6) g[y][x] = mix(skin, hair, .55);
    if (style === 'dreadsPiled') { rect(17, 0, 10, 3, hair); rect(19, 0, 5, 1, hairLight); }
    if (shape.strands) {
      const len = shape.strands;
      const xs = back ? [12, 15, 18, 21, 24, 27, 30] : front ? [11, 31] : angled ? [11, 14] : [13, 16, 19];
      for (const x of xs) {
        const top = 8;
        const bottom = Math.min(30, (back ? 12 : 10) + len - ((x * 7) % 3));
        for (let y = top; y <= bottom; y++) { set(x, y, (y + x) % 4 === 0 ? hairLight : hair); set(x + 1, y, hairDark); }
        if (t.hairStyle === 'boxBraids') set(x, bottom, trimLight);
      }
      if (front) { rect(12, 9, 2, 6, hair); rect(30, 9, 2, 6, hair); }
    }
    // Keep highlights in small clusters so the crown reads at court scale.
    for (let y = 0; y < 26; y++) for (let x = 0; x < W; x++) {
      if (g[y][x] !== hair) continue;
      if (x >= 14 && x <= 21 && y === (x < 17 ? 5 : 4) && x !== 17) g[y][x] = hairLight;
      else if (x > (side ? 25 : 27)) g[y][x] = hairDark;
    }
  }
  if (look.age != null && look.age >= 36) {
    const gray = look.age >= 43 ? '#c6bec4' : '#a79caa';
    for (let y = 8; y < 16; y++) for (const x of [13, 14, 29, 30]) if ([hair, hairDark, hairLight].includes(g[y][x] ?? '')) set(x, y, gray);
  }

  // ---- headwear
  drawHat(t.hatStyle, t.hatColor, view, rect, skin);

  // ---- goggles
  if (t.goggles && !back) {
    if (front) { rect(12, 10, 20, 1, OUTLINE); for (const x of [15, 23]) { rect(x, 10, 6, 6, OUTLINE); rect(x + 1, 11, 4, 4, '#9fd3e6'); set(x + 1, 11, WHITE); } }
    else if (angled) { rect(12, 10, 19, 1, OUTLINE); rect(17, 10, 6, 6, OUTLINE); rect(18, 11, 4, 4, '#9fd3e6'); rect(25, 10, 5, 6, OUTLINE); rect(26, 11, 3, 4, '#9fd3e6'); }
    else { rect(14, 11, 12, 1, OUTLINE); rect(24, 10, 6, 6, OUTLINE); rect(25, 11, 4, 4, '#9fd3e6'); }
  }
  // A small earring on one ear for some players (a stable trait).
  if (t.seed % 6 === 0 && (front || back)) set(11, 16, '#ffd166');

  const color = parseInt(kit.slice(1), 16);
  const light = (color >> 16) * .3 + ((color >> 8) & 255) * .59 + (color & 255) * .11 > 156;
  const runs: Upper['runs'] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W;) {
    const c = g[y][x];
    let end = x + 1;
    while (end < W && g[y][end] === c) end++;
    if (c) runs.push([x, y, end - x, c]);
    x = end;
  }
  return { runs, digits, numberColor: light ? OUTLINE : WHITE };
}

type RectFn = (x: number, y: number, w: number, h: number, c: string | null) => void;
type SetFn = (x: number, y: number, c: string | null) => void;

function drawBeard(beard: BeardStyle, view: CourtView, rect: RectFn, set: SetFn, skin: string, hair: string, hairLight: string, hairDark: string) {
  const front = view === 'front', side = view === 'side';
  // Jaw columns by view: [left, right] at the chin.
  const [l, r] = front ? [14, 29] : side ? [20, 29] : [16, 30];
  const mx = front ? 19 : side ? 26 : 23, mw = front ? 6 : side ? 3 : 5; // mouth
  if (beard.startsWith('stubble')) {
    const c = mix(skin, hair, beard === 'stubbleFull' ? .45 : .32);
    for (let y = 17; y <= 21; y++) for (let x = l; x <= r; x++) if ((x * 2 + y) % 3 === 0 && !(y === 18 && x >= mx && x < mx + mw)) set(x, y, c);
    return;
  }
  if (beard === 'mustache' || beard === 'mustacheThick') { rect(mx - 1, 17, mw + 2, beard === 'mustacheThick' ? 1 : 1, hair); if (beard === 'mustacheThick') { set(mx - 1, 18, hair); set(mx + mw, 18, hair); } return; }
  if (beard === 'soulPatch') { rect(mx + Math.floor(mw / 2) - 1, 20, 2, 1, hair); return; }
  if (['goatee', 'goateeWide', 'vandyke', 'circleBeard', 'anchor', 'balboa'].includes(beard)) {
    const w = beard === 'goateeWide' || beard === 'circleBeard' ? mw + 2 : mw;
    rect(mx + (mw - w) / 2, 19, w, 3, hair);
    rect(mx + (mw - w) / 2, 21, w, 1, hairDark);
    if (beard !== 'goatee' && beard !== 'goateeWide') rect(mx - 1, 17, mw + 2, 1, hair);
    if (beard === 'circleBeard') { set(mx - 1, 18, hair); set(mx + mw, 18, hair); }
    set(mx + 1, 19, hairLight);
    return;
  }
  if (beard === 'chinstrap' || beard === 'chinstrapThick' || beard === 'thinLine') {
    const thick = beard === 'chinstrapThick' ? 2 : 1;
    if (!side) rect(l - (front ? 1 : 0), 13, thick, 6, hair);
    rect(r - thick + 1, 13, thick, 6, hair);
    rect(l + 1, 20, r - l - 1, thick, hair);
    return;
  }
  if (beard === 'mutton') {
    if (!side) rect(l - (front ? 1 : 0), 12, 3, 7, hair);
    rect(r - 2, 12, 3, 7, hair);
    return;
  }
  // Full beards: sideburns into a jaw band, a moustache, longer styles grow down over the collar.
  const long = /Long|lumberjack|fullMedium/.test(beard), xl = /XL|LongWide/.test(beard);
  if (!side) rect(l - (front ? 1 : 0), 12, 2, 7, hair);
  rect(r - 1, 12, 2, 7, hair);
  rect(l, 18, r - l + 1, 4, hair);
  rect(l + 2, 22, r - l - 3, long ? (xl ? 4 : 3) : 1, hair);
  if (beard !== 'shortBoxed') rect(mx - 1, 17, mw + 2, 1, hair);
  rect(l, 20, 2, 2, hairLight);
  rect(r - 2, 19, 2, 3, hairDark);
  if (long) rect(l + 3, 23, r - l - 5, 1, hairDark);
}

function drawHat(style: HatStyle | null, color: string, view: CourtView, rect: RectFn, skin: string) {
  if (!style) return;
  const light = mix(color, WHITE, .35), dark = mix(color, OUTLINE, .4);
  const side = view === 'side', back = view === 'back', front = view === 'front';
  const [l, r] = side ? [13, 29] : [13, 30];
  if (style === 'headband' || style === 'headbandWide' || style === 'visor') {
    const top = style === 'headbandWide' ? 6 : 7;
    rect(l, top, r - l + 1, 9 - top, color);
    rect(l + 1, top, r - l - 1, 1, light);
    if (style === 'visor' && !back) { if (front) { rect(l + 1, 9, r - l - 1, 1, dark); } else rect(26, 9, 8, 1, dark); }
    return;
  }
  // Caps and beanies cover the crown down to the brow.
  const top = style.startsWith('beanie') ? 0 : 2;
  for (let y = top; y <= 8; y++) {
    const inset = y === top ? 3 : y === top + 1 ? 1 : 0;
    rect(l - 1 + inset, y, r - l + 3 - inset * 2, 1, color);
  }
  rect(l, 8, r - l + 1, 1, dark);
  rect(16, top + 1, 3, 3, light);
  if (style === 'beanieCuffed') { rect(l, 6, r - l + 1, 3, light); rect(l, 8, r - l + 1, 1, dark); }
  if (style === 'skullCap') rect(l + 1, 7, r - l - 1, 1, light);
  if (style === 'beanie') { rect(20, top - 1 < 0 ? 0 : top - 1, 4, 1, light); }
  if (style === 'cap') {
    if (front) { rect(12, 9, 20, 1, dark); rect(13, 8, 18, 1, color); }
    else if (view === 'angled') rect(23, 8, 10, 2, dark);
    else if (side) rect(25, 8, 10, 2, dark);
  }
  if (style === 'capBack') {
    if (side) rect(8, 8, 8, 2, dark); else if (view === 'angled') rect(9, 8, 7, 2, dark); else if (back) { rect(15, 7, 14, 2, dark); }
    if (front) rect(19, 7, 6, 2, skin);
  }
  if (style === 'bucket') { rect(10, 8, 24, 2, color); rect(10, 9, 24, 1, dark); }
  if (style === 'durag') {
    if (side) { rect(11, 8, 3, 3, dark); rect(11, 11, 2, 9, color); }
    else if (back) { rect(20, 8, 4, 12, color); rect(21, 8, 2, 12, dark); }
    else if (view === 'angled') { rect(11, 9, 2, 8, color); }
  }
}

const upperCache = new Map<string, Upper>();
const lookKey = (l: ActionLook) => `${l.playerId}|${l.primary}|${l.secondary}|${l.jerseyLabel ?? ''}|${l.jerseyNumber ?? ''}|${l.age ?? ''}|${l.jerseyStyle ?? ''}|${l.appearance ? JSON.stringify(l.appearance) : ''}`;
function upper(look: ActionLook, view: CourtView): Upper {
  const key = `${view}|${lookKey(look)}`;
  let u = upperCache.get(key);
  if (!u) {
    if (upperCache.size >= 280) upperCache.delete(upperCache.keys().next().value!);
    u = buildUpper(look, view);
    upperCache.set(key, u);
  }
  return u;
}

// ---------------------------------------------------------------- projecting the classic poses into each view

type P = readonly [number, number];
type V = [number, number];
/** Shoulders are narrower in profile. Hip and shoe spacing are kept separate:
 * a sideways player still has a planted back foot when the knees overlap. */
const JOINTS: Record<CourtView, { shoulders: P; hips: P; feet: P; stride: number }> = {
  front: { shoulders: [15, 28], hips: [18, 25], feet: [16, 27], stride: .65 },
  back: { shoulders: [15, 28], hips: [18, 25], feet: [16, 27], stride: .65 },
  angled: { shoulders: [16, 28], hips: [18, 25], feet: [16, 27], stride: .8 },
  side: { shoulders: [19, 24], hips: [19, 24], feet: [17, 26], stride: .94 },
};
interface Projected { body: V; lean: number; lie: number; air: boolean; lS: V; rS: V; lE: V; lH: V; rE: V; rH: V; lHip: V; rHip: V; lK: V; lF: V; rK: V; rF: V }
/** Ball centre relative to the foot anchor in v2 cells, before mirroring. */
export interface ChibiContact { x: number; y: number; both: boolean }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Fit the authored bend to a compact two-link arm. The elbow may fold in
 * perspective, but neither link can stretch when a pass leaves the hand. */
function armJoints(s: V, e: V, h: V, side: number, shift: number, ball?: ChibiContact): [V, V] {
  let dx = h[0] - s[0], dy = h[1] - s[1];
  if (ball) {
    const x = 21.5 + ball.x - s[0], y = 43.5 + ball.y - s[1];
    const radius = 5.5;
    // Contact rolls from the top of the dribble to the underside of a
    // raised shot. Two hands cup opposite sides just below the equator.
    const angle = ball.both ? .4 : -Math.PI * (.4 + clamp((-y - 1) / 6, 0, 1) * 1.05);
    const weight = clamp((24 - Math.hypot(x, y)) / 5, 0, 1);
    const grip = ball.both ? side : -side;
    dx += (x + radius * Math.cos(angle) * grip - dx) * weight;
    dy += (y + radius * Math.sin(angle) - dy) * weight;
  }
  // Keep raised hands alongside the face. Eyes and headbands must stay
  // readable during a closeout or the follow-through of a jumper.
  const up = clamp((-dy - 2) / 6, 0, 1);
  const outward = (side < 0 ? 8 : 35) + shift - s[0];
  dx += (side < 0 ? Math.min(0, outward - dx) : Math.max(0, outward - dx)) * up;
  dy = Math.max(-12, dy);
  const distance = Math.hypot(dx, dy) || 1;
  const max = 10.8 + up * 3.2;
  const reach = Math.min(distance, max - .45);
  const ux = dx / distance, uy = dy / distance;
  const hand: V = [s[0] + ux * reach, s[1] + uy * reach];
  const bendLimit = Math.sqrt(Math.max(0, max * max - reach * reach)) / 2;
  const hint = (e[1] - s[1]) * ux - (e[0] - s[0]) * uy;
  const bend = clamp(hint * (1 - up) + side * (up * 3 + .65), -bendLimit, bendLimit);
  return [[s[0] + ux * reach / 2 - uy * bend, s[1] + uy * reach / 2 + ux * bend], hand];
}

/** A classic pose (40 × 52, facing right) in v2 pixels for one view, still facing right. */
export function projectPose(p: Pose, view: CourtView, contact?: ChibiContact): Projected {
  const joints = JOINTS[view];
  const lean = Math.round((p.lean ?? 0) * .5);
  const body: V = [Math.round(p.body[0] * .85) + lean, Math.round(p.body[1] * .85)];
  const lie = p.lie ?? 0;
  const abs = (q: P): V => [22 + (q[0] - 20) * .85, FOOT - (49 - q[1]) * .85];
  const arm = (i: 0 | 1, elbow: P, hand: P): [V, V, V] => {
    const sign = i * 2 - 1;
    const shoulder: V = lie ? [22 + body[0] + lie * 10, 33 + body[1] + sign * 3]
      : [joints.shoulders[i] + body[0], 23 + body[1]];
    const local = (q: P): V => lie ? abs(q) : [
      shoulder[0] + (q[0] - (20 + sign * 7)) * .82,
      shoulder[1] + (q[1] - 27) * .85,
    ];
    const ball = contact && !lie && (contact.both || (contact.x < 0) === (i === 0)) ? contact : undefined;
    const [e, h] = armJoints(shoulder, local(elbow), local(hand), sign, body[0], ball);
    return [shoulder, e, h];
  };
  const [lS, lE, lH] = arm(0, p.lE, p.lH), [rS, rE, rH] = arm(1, p.rE, p.rH);
  const leg = (i: 0 | 1, knee: P, foot: P): [V, V, V] => {
    if (lie) return [[22 + body[0], 32 + body[1] + i * 4], abs(knee), abs(foot)];
    const rest = i ? 26 : 14;
    const hip: V = [joints.hips[i] + body[0], 33 + body[1]];
    if (p.plant!==undefined) {
      // Use the same floor mark on both sprite grids. No view-dependent
      // stretch: it would move a planted foot when the player turns.
      const onGrid=(v:P):V=>[21.5+(v[0]-20)*RIG_X_SCALE/CHIBI_RATIO, FOOT+(v[1]-49)*RIG_Y_SCALE/CHIBI_RATIO];
      return [hip,onGrid(knee),onGrid(foot)];
    }
    // Bend into the stride, with the grounded shoe pinned when the torso bobs.
    const shoe: V = [joints.feet[i] + (foot[0] - rest) * joints.stride, FOOT + foot[1] - 49];
    const kneecap: V = [joints.hips[i] + (knee[0] - rest) * joints.stride + (i ? 1 : -1),
      37 + (knee[1] - 44) + body[1] * .25];
    return [hip, kneecap, shoe];
  };
  const [lHip, lK, lF] = leg(0, p.lK, p.lF), [rHip, rK, rF] = leg(1, p.rK, p.rF);
  return { body, lean, lie, air: !!p.air, lS, rS, lE, lH, rE, rH, lHip, rHip, lK, lF, rK, rF };
}

/** Palm centre relative to the feet, in the same cells used by the rasterizer. */
export function chibiUpperHand(p: Pose, view: CourtView, facing: number, contact?: ChibiContact): V {
  const q = projectPose(p, view, contact);
  const [x, y] = q.lH[1] < q.rH[1] ? q.lH : q.rH;
  return [(Math.round(x) - 21.5) * (facing < 0 ? -1 : 1), Math.round(y) - 43.5];
}
export const chibiHandReach = (p: Pose, view: CourtView = 'side') => -chibiUpperHand(p, view, 1)[1];
/** Distance from feet to the top of the skull, excluding hair and headwear. */
export const chibiHeadTop = (p: Pose) => FOOT - 3 - Math.round(p.body[1] * .85);

// ---------------------------------------------------------------- the rasterizer

// One synchronous painter serves both live bitmaps and SVG exports. The
// working layers are private so a new pose cannot alter a cached frame.
const grid = new Array<string>(CHIBI_H * CHIBI_W);
const part = new Int8Array(grid.length);
const startCell = new Uint8Array(CHIBI_H), endCell = new Uint8Array(CHIBI_H);
function paintChibi(pose: Pose, look: ActionLook, view: CourtView, facing: number,
  contact: ChibiContact | undefined, emit: (i: number, c: string) => void) {
  const t = playerTraits(look.playerId, look.appearance);
  const q = projectPose(pose, view, contact);
  const left = facing < 0;
  part.fill(-1);
  startCell.fill(CHIBI_W);
  endCell.fill(0);
  const skinSet = new Set<string>();
  let layer = 0;
  // Facing left mirrors the whole figure about its centre column (the number is put back the right way round below).
  const mx = (x: number) => left ? 43 - x : x;
  const set = (x: number, y: number, c: string) => {
    const gx = Math.round(mx(x)) + PAD_X, gy = Math.round(y) + PAD_TOP;
    if (gx >= 0 && gx < CHIBI_W && gy >= 0 && gy < CHIBI_H) {
      const index = gy * CHIBI_W + gx;
      startCell[gy] = Math.min(startCell[gy], gx);
      endCell[gy] = Math.max(endCell[gy], gx+1);
      grid[index] = c;
      part[index] = layer;
    }
  };
  const seg = (a: V, b: V, w: number, c: string) => {
    const r = w / 2, dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy || 1;
    for (let y = Math.floor(Math.min(a[1], b[1]) - r); y <= Math.ceil(Math.max(a[1], b[1]) + r); y++)
      for (let x = Math.floor(Math.min(a[0], b[0]) - r); x <= Math.ceil(Math.max(a[0], b[0]) + r); x++) {
        const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / len2));
        const ex = a[0] + dx * u - x, ey = a[1] + dy * u - y;
        if (ex * ex + ey * ey <= r * r) set(x, y, c);
      }
  };
  const lerp = (a: V, b: V, u: number): V => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];

  const skin = t.skin, skinLight = mix(skin, '#ffe9cb', .28), skinDark = mix(skin, '#542c30', .32), skinFar = mix(skin, '#542c30', .22);
  const kit = hex(look.primary, '#4a5160'), trim = hex(look.secondary, '#c9ccd1'), kitLight = mix(kit, WHITE, .22), kitDark = mix(kit, OUTLINE, .4);
  for (const c of [skin, skinLight, skinDark, skinFar]) skinSet.add(c);
  const [bx, by] = q.body;
  const lie = q.lie;
  // The head, accessories and uniform move as a rigid piece on the pixel grid.
  const place = (x: number, y: number): V => lie ? [22 + bx + lie * (34 - y), 33 + by + Math.round((x - 22) * .5)] : [x + bx, y + by - 1];
  const profile = view === 'side' || view === 'angled';

  const leg = (hip: V, knee: V, foot: V, far: boolean) => {
    const sk = far && profile ? skinFar : skin;
    const ankle: V = [foot[0], foot[1] - 2];
    seg(hip, knee, 3.8, sk);
    seg(knee, ankle, 3, sk);
    const fx = Math.round(foot[0]), fy = Math.round(foot[1]);
    const toe = profile ? 1 : fx < 22 ? -1 : 1;
    const shoe = far && profile ? kitDark : kit;
    // Socks, laces and sole stay locked to a single ankle across the run cycle.
    for (let i = -1; i <= 1; i++) {
      set(fx + i, fy - 4, trim);
      set(fx + i, fy - 3, WHITE);
    }
    const kick=profile && pose.plant!==undefined && fy<FOOT-3 && fx<19;
    for (let i = -2; i <= (profile ? 4 : 3); i++) {
      const x = fx + i * toe;
      const y=fy+(kick?Math.floor(i*.66):0);
      if (i <= 1) set(x, y - 2, i < 0 ? shoe : WHITE);
      set(x, y - 1, i >= 2 ? (far ? shoe : kitLight) : shoe);
      set(x, y, SOLE);
    }
  };
  const legs = () => {
    layer = 0; leg(q.lHip, q.lK, q.lF, profile);
    layer = 1; leg(q.rHip, q.rK, q.rF, false);
  };

  // A three-cell upper arm tapers to a two-cell wrist. Attach bands to the
  // forearm, then place a compact palm with a thumb on the inside edge.
  const arm = (sh: V, e: V, h: V, sign: number, far: boolean) => {
    const sk = far && profile ? skinFar : skin;
    const sleeveSide = left !== (view === 'back') ? 1 : -1;
    const sleeve = t.sleeve && sign === sleeveSide;
    const band = sign < 0 ? t.seed % 3 === 0 : t.seed % 4 < 2;
    const shade = sleeve ? '#b9bdc9' : skinDark;
    const cloth = sleeve ? WHITE : sk;
    const wrist = lerp(e, h, .75);
    seg(sh, e, 3.1, cloth);
    seg(e, wrist, 2.6, cloth);
    seg(wrist, h, 2.2, sk);
    if (band || sleeve) {
      const c = lerp(e, h, .56);
      const across = Math.abs(h[0] - e[0]) > Math.abs(h[1] - e[1]);
      for (let i = -1; i <= 1; i++) set(c[0] + (across ? 0 : i), c[1] + (across ? i : 0), sleeve ? shade : trim);
    }
    const x = Math.round(h[0]), y = Math.round(h[1]);
    const raised = y < sh[1] - 3;
    for (let i = -1; i <= 1; i++) {
      set(x + i, y - 1, sk);
      set(x + i, y, sk);
      set(x + i, y + 1, i === -sign ? skinDark : sk);
    }
    set(x - sign * 2, y, sk);
    if (raised) { set(x, y - 2, sk); set(x + sign, y - 2, sk); }
  };
  const leftArm = (far: boolean) => arm(q.lS, q.lE, q.lH, -1, far);
  const rightArm = (far: boolean) => arm(q.rS, q.rE, q.rH, 1, far);

  // The head and body from the cached view, shifted, leaned or laid down with the pose.
  const u = upper(look, view);
  const torso = () => {
    layer = 2;
    for (const [x, y, len, c] of u.runs) {
      const gx = (left ? W - x - bx - len : x + bx) + PAD_X, gy = y + by - 1 + PAD_TOP;
      if (lie || gx < 0 || gx + len > CHIBI_W || gy < 0 || gy >= CHIBI_H) {
        for (let dx = 0; dx < len; dx++) {
          const [px, py] = place(x + dx, y);
          set(px, py, c);
        }
        continue;
      }
      startCell[gy] = Math.min(startCell[gy], gx);
      endCell[gy] = Math.max(endCell[gy], gx + len);
      const start = gy * CHIBI_W + gx;
      for (let i = start; i < start + len; i++) {
        grid[i] = c;
        part[i] = layer;
      }
    }
  };

  if (profile) {
    layer = 0; leftArm(true);
    legs();
    torso();
    layer = 3; rightArm(false);
  } else if (view === 'back') {
    // From behind, arms in front of the chest are hidden by the body; raised arms show.
    const raised = (h: V) => h[1] < 24;
    legs();
    layer = 0; if (!raised(q.lH)) leftArm(false); if (!raised(q.rH)) rightArm(false);
    torso();
    layer = 3; if (raised(q.lH)) leftArm(false); if (raised(q.rH)) rightArm(false);
  } else {
    legs();
    torso();
    // The arm crossing in front of the body is drawn last.
    const leftFront = q.lH[0] > 22 && q.rH[0] >= 22;
    layer = 3;
    if (leftFront) { rightArm(false); layer = 4; leftArm(false); } else { leftArm(false); layer = 4; rightArm(false); }
  }

  // The jersey number, placed with the body but never mirrored.
  if (u.digits.length && !lie) {
    const placed = u.digits.map(([x, y]) => place(x, y));
    const minX = Math.min(...placed.map(p => p[0])), maxX = Math.max(...placed.map(p => p[0]));
    for (const [x, y] of placed) {
      const gx = (left ? (43 - maxX) + (x - minX) : x) + PAD_X, gy = y + PAD_TOP;
      if (gx >= 0 && gx < CHIBI_W && part[gy * CHIBI_W + gx] === 2) grid[gy * CHIBI_W + gx] = u.numberColor;
    }
  }

  // Resolve inner and outer edges from the unmodified layers, so an
  // outline never grows another outline. Only four adjacent cells count.
  const inFront = (i: number, j: number) => part[j] > part[i] && part[j] >= 3 && skinSet.has(grid[j]);
  for (let y = 0; y < CHIBI_H; y++) {
    const row = y * CHIBI_W;
    for (let x = startCell[y]; x < endCell[y]; x++) {
      const i = row + x;
      if (part[i] === -1) continue;
      if (x && part[i-1] === -1) emit(i-1, OUTLINE);
      if (x < CHIBI_W-1 && part[i+1] === -1) emit(i+1, OUTLINE);
      if (part[i-CHIBI_W] === -1) emit(i-CHIBI_W, OUTLINE);
      if (part[i+CHIBI_W] === -1) emit(i+CHIBI_W, OUTLINE);
      const c = grid[i];
      const shade = skinSet.has(c) && ((x && inFront(i,i-1)) || (x < CHIBI_W-1 && inFront(i,i+1))
        || inFront(i,i-CHIBI_W) || inFront(i,i+CHIBI_W));
      emit(i, shade ? mix(c, OUTLINE, .7) : c);
    }
  }
}

/** Draws one pose for one player from one direction, as run-length SVG paths. `facing` -1 turns him to the left. */
export function rasterizeChibi(pose: Pose, look: ActionLook, view: CourtView = 'side', facing = 1, contact?: ChibiContact): SpritePath[] {
  const outlined = new Array<string | null>(grid.length).fill(null);
  paintChibi(pose, look, view, facing, contact, (i, c) => { outlined[i] = c; });
  return gridToPaths(Array.from({length: CHIBI_H}, (_, y) => outlined.slice(y * CHIBI_W, (y+1) * CHIBI_W)));
}

export function paintChibiBitmap(pose: Pose, look: ActionLook, view: CourtView, facing: number,
  contact: ChibiContact | undefined, output: Uint32Array, pack: (hex: string) => number) {
  output.fill(0);
  let prev = '', color = 0;
  paintChibi(pose, look, view, facing, contact, (i,c) => {
    if (prev !== c) { color = pack(c); prev = c; }
    output[i] = color;
  });
}

const cache = new Map<string, SpritePath[]>();
/** One player in one frame, view and facing, drawn once and reused. */
export function chibiSprite(frameId: string, pose: Pose, look: ActionLook, view: CourtView = 'side', facing = 1, contact?: ChibiContact): SpritePath[] {
  const reach = contact ? `${contact.x},${contact.y},${contact.both}` : '';
  const key = `${frameId}|${view}|${facing < 0 ? 'L' : 'R'}|${reach}|${lookKey(look)}`;
  let hit = cache.get(key);
  if (!hit) {
    if (cache.size >= 2800) cache.delete(cache.keys().next().value!);
    hit = rasterizeChibi(pose, look, view, facing, contact);
    cache.set(key, hit);
  }
  return hit;
}

// ---------------------------------------------------------------- which way he is seen from

export interface ViewInput { vx?: number; vy?: number; pose: string; anim?: { kind: string; t: number } }
/** Actions that read best in profile: shots at the rim and passes go toward a basket or a teammate along the court. */
const PROFILE_ANIMS = new Set(['jumper', 'layup', 'dunk', 'ft', 'stepback', 'fadeaway', 'floater', 'alleyOop', 'chestPass', 'bouncePass', 'overheadPass', 'pass', 'dive', 'charge', 'fall', 'steal']);
/**
 * The direction to draw a player from: moving down the screen he is seen from the front, up the screen from the back,
 * along it in profile, and on a diagonal (or standing, guarding, waiting) at an angle. `prev` adds hysteresis so a
 * player running near a boundary does not flicker between two views.
 */
export function courtView(a: ViewInput, prev?: CourtView): CourtView {
  if (a.anim && PROFILE_ANIMS.has(a.anim.kind)) return 'side';
  const vx = a.vx ?? 0, vy = a.vy ?? 0, speed = Math.hypot(vx, vy);
  if (speed < 30) return a.pose === 'shoot' || a.pose === 'pass' ? 'side' : 'angled';
  const angle = Math.atan2(Math.abs(vy), Math.abs(vx)) * 180 / Math.PI; // 0 = along the court, 90 = toward/away from camera
  const slack = prev ? 6 : 0;
  const vertical = vy > 0 ? 'front' : 'back';
  const pick = (deg: number): CourtView => deg >= 62 ? vertical : deg >= 28 ? (vy > 0 ? 'angled' : 'side') : 'side';
  const now = pick(angle);
  if (prev && prev !== now && (pick(angle + slack) === prev || pick(angle - slack) === prev)) return prev;
  return now;
}
