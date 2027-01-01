import { buildLegacyPlayerGrid as buildPlayerGrid, buildPlayerGrid as nativePlayerGrid, outlineGrid, detailedSpritePaths, gridToPaths, mix, HAIR_STYLES, BEARD_STYLES, HAT_STYLES, type SpriteGrid, type SpritePath, type HairStyle, type BeardStyle, type Appearance } from './playerSprite';
import { teamColors } from '../simulation/teamColors';
import { PLAYER_PIXELS } from './pixelPlayer';
import { SKINS, HAIR_COLORS, SHOES, RAINBOW, outfitDef, colorHex, type AvatarLook, type Outfit } from '../profile/avatar';
import { ARCADE_SKIN_SHADOW, arcadeGarmentCut, arcadeSkinShade, drawArcadeHands, drawArcadeLowerLegs, drawArcadeShoes, fitWardrobeRect, paintLegPads, type ArcadeStance, type GarmentCut, type ShoeStyle, type WardrobeRect as Rect, type WardrobeShade as Shade } from './wardrobeFit';
import { coversCrown, drawArcadeEyewear, drawClassicHeadwear, PLAYER_INK } from './arcadeFace';
import { drawCostume, drawKimono, drawSailor, flatCloth, stamp } from './costumeArt';
import { drawBeard as drawPlayerBeard, drawHair as drawPlayerHair, paintHair } from './arcadeHair';
import { drawEar, NEAR_EAR } from './arcadeHead';
import { PixelMask } from './pixelMask';
import { pixelShape } from './pixelShapes';
import { HEAD_TONES, headPalette, type HeadPalette, type HeadTone } from './playerTones';
import { paintSpriteRect, SPRITE_CELL } from './spriteGrid';

/*
 * Draws the profile character from the saved cosmetic masks and the 96 × 96 player body:
 * outfit, shoes, new hair and beards, headwear, eyewear, neck and back pieces, and an aura around the outline. The
 * finished grid has a six-cell margin for the aura.
 */

export const AVATAR_PAD = 6;
export const AVATAR_W = PLAYER_PIXELS + AVATAR_PAD * 2;
export const AVATAR_H = PLAYER_PIXELS + AVATAR_PAD * 2;
const GRID_SIZE = AVATAR_W / SPRITE_CELL;
const GRID_PAD = AVATAR_PAD / SPRITE_CELL;
/** The head and shoulders, in the padded grid. */
export const AVATAR_PORTRAIT_VIEWBOX = '24 6 60 60';
export function avatarPortraitViewBox(look: AvatarLook): string {
  const specialHat = look.hat !== 'none' && !(HAT_STYLES as readonly string[]).includes(look.hat);
  const specialHair = !(HAIR_STYLES as readonly string[]).includes(look.hair);
  return specialHat || specialHair ? '18 0 72 72' : AVATAR_PORTRAIT_VIEWBOX;
}
/** A fixed body seed: steady eyes, a smile, no earring. */
const BODY_ID = 'cv-you-4';
const OUTLINE = '#080d19';
const WHITE = '#fff3df';
/** Stand-ins for rainbow skin and hair, recoloured row by row at the end. */
const SKIN_KEY = '#fe01fe', HAIR_KEY = '#01fefe';
/** Season 1's glitch colours: cyan and magenta channels, a dark screen, white noise. */
const G_CYAN = '#00f0ff', G_MAGENTA = '#ff2bd6', G_DARK = '#12141f', G_WHITE = '#eefcff';
/** Season 2's ice colours: deep ice, ice, frost and snow white. */
const I_DEEP = '#4d86b3', I_ICE = '#9fd8ff', I_FROST = '#dff4ff', I_SNOW = '#ffffff';
/** Season 3 (Inferno) reuses the Frozen shapes in lava colours: deep, mid, light and hot. */
const F_DEEP = '#7a1010', F_LAVA = '#ff4d2e', F_EMBER = '#ffb347', F_HOT = '#ffe066';
const ICE_SET = { deep: I_DEEP, mid: I_ICE, light: I_FROST, top: I_SNOW }, FIRE_SET = { deep: F_DEEP, mid: F_LAVA, light: F_EMBER, top: F_HOT };

const shade = (c: string): Shade => ({ c, l: mix(c, WHITE, 0.25), d: mix(c, OUTLINE, 0.4) });

export interface AvatarOptions { look: AvatarLook; /** Your favourite team's colours for "Your team" pieces. */ team?: { primary: string; secondary: string } | null }
export interface AvatarSprite { paths: SpritePath[]; aura: SpritePath[]; auraKind: string }

// ---------------------------------------------------------------- the body parts

function torso(r: Rect, s: Shade) {
  r(12, 25, 4, 13, s.c); r(24, 25, 4, 13, s.c); r(16, 27, 8, 11, s.c);
  r(11, 25, 5, 2, s.c); r(24, 25, 5, 2, s.c);
  r(14, 27, 2, 10, s.l); r(25, 26, 3, 12, s.d);
  r(16, 27, 8, 1, s.d);
}
function longSleeves(r: Rect, s: Shade) { r(9, 26, 4, 6, s.c); r(7, 29, 4, 3, s.c); r(9, 26, 2, 3, s.l); r(27, 26, 4, 6, s.d); r(29, 29, 4, 3, s.c); r(7, 31, 3, 1, s.d); r(30, 31, 3, 1, s.d); }
function shortSleeves(r: Rect, s: Shade) { r(9, 26, 4, 3, s.c); r(9, 26, 2, 2, s.l); r(27, 26, 4, 3, s.d); }
function pants(r: Rect, s: Shade) {
  r(12, 38, 16, 3, s.c); r(12, 41, 6, 5, s.c); r(22, 41, 6, 5, s.c);
  r(16, 41, 2, 5, s.d); r(26, 41, 2, 5, s.d); r(12, 38, 16, 1, s.d); r(13, 41, 2, 4, s.l);
}
/** A coat's skirt to the knees, open in the middle. */
function coatSkirt(r: Rect, s: Shade, inner: string) { r(11, 38, 18, 7, s.c); r(18, 38, 4, 7, inner); r(11, 44, 18, 1, s.d); r(26, 38, 3, 7, s.d); }

const legacyGarmentCut = (r: Rect): GarmentCut => ({
  top: s => torso(r, s), long: s => longSleeves(r, s), short: s => shortSleeves(r, s),
  trousers: s => pants(r, s), coat: (s, lining) => coatSkirt(r, s, lining),
});

/** Clothes for the sideline figures (coaches, referees, fans). The character's own outfits are in drawStudioOutfit. */
function drawOutfit(r: Rect, o: Outfit, team: { primary: string; secondary: string }, cut: GarmentCut = legacyGarmentCut(r)) {
  const { top, long, short, trousers, coat } = cut;
  const main = shade(team.primary), trim = shade(team.secondary);
  const black = shade('#161a24'), gold = '#ffd166';
  switch (o.kind) {
    case 'jersey': return; // the body's own uniform, in these colours
    case 'tee': top(main); short(main); trousers(trim); return;
    case 'hoodie':
      top(main); long(main); trousers(trim);
      r(12, 23, 4, 3, main.d); r(24, 23, 4, 3, main.d); r(15, 32, 10, 4, main.d); r(16, 33, 8, 2, main.c);
      r(18, 28, 1, 3, WHITE); r(21, 28, 1, 3, WHITE); return;
    case 'track':
      top(main); long(main); trousers(main);
      r(12, 26, 1, 12, trim.c); r(27, 26, 1, 12, trim.c); r(9, 27, 1, 5, trim.c); r(30, 27, 1, 5, trim.c);
      r(20, 28, 1, 10, trim.l); r(12, 41, 1, 5, trim.c); r(27, 41, 1, 5, trim.c); return;
    case 'suit': case 'tux': {
      top(main); long(main); trousers(main);
      r(18, 27, 4, 9, WHITE); r(17, 27, 1, 8, main.d); r(22, 27, 1, 8, main.d);
      if (o.kind === 'suit') r(19, 28, 2, 7, trim.c); else { r(17, 27, 6, 2, black.c); r(19, 27, 2, 2, black.l); }
      r(20, 36, 1, 1, main.l); return;
    }
    case 'varsity':
      top(main); long(trim); trousers(shade('#3b5b8f'));
      r(21, 29, 4, 5, trim.c); r(22, 30, 2, 3, main.c); r(12, 36, 16, 1, trim.c); r(20, 28, 1, 8, trim.d); return;
    case 'overalls':
      top(trim); short(trim); trousers(main);
      r(15, 29, 10, 9, main.c); r(15, 25, 2, 4, main.c); r(23, 25, 2, 4, main.c); r(16, 30, 1, 1, gold); r(23, 30, 1, 1, gold); r(18, 31, 4, 3, main.d); return;
    case 'labcoat':
      top(main); long(main); trousers(shade('#3a3f4a'));
      r(17, 27, 6, 11, trim.c); r(19, 28, 2, 8, shade('#c8102e').c); coat(main, '#3a3f4a'); r(13, 33, 3, 3, main.d); return;
    case 'chef':
      top(main); long(main); trousers(trim);
      for (const y of [29, 32, 35]) { r(17, y, 1, 1, trim.c); r(22, y, 1, 1, trim.c); } return;
    case 'referee':
      top(main); short(main); trousers(trim);
      for (let x = 12; x < 28; x += 3) r(x, 26, 1, 12, trim.c);
      r(9, 26, 1, 3, trim.c); r(30, 26, 1, 3, trim.c); return;
    case 'hawaiian':
      top(main); short(main); trousers(trim);
      for (const [x, y, c] of [[13, 28, '#ff6fb8'], [22, 27, '#ffd166'], [17, 32, '#ffd166'], [24, 34, '#ff6fb8'], [14, 35, '#f4f6fa'], [20, 30, '#f4f6fa'], [10, 27, '#ff6fb8']] as const) r(x, y, 2, 2, c);
      r(20, 27, 1, 11, main.d); return;
    case 'santa':
      top(main); long(main); trousers(main);
      r(19, 27, 2, 11, trim.c); r(12, 36, 16, 2, trim.c); r(12, 34, 16, 2, black.c); r(19, 34, 2, 2, gold); r(7, 31, 3, 1, trim.c); r(30, 31, 3, 1, trim.c); return;
    case 'astronaut':
      top(main); long(main); trousers(main);
      r(16, 29, 8, 5, trim.c); r(17, 30, 2, 1, '#e85d5d'); r(20, 30, 2, 1, '#6fdc93'); r(17, 32, 5, 1, '#4da3ff'); r(12, 38, 16, 1, trim.d); r(12, 43, 6, 1, trim.c); r(22, 43, 6, 1, trim.c); return;
    case 'armor':
      top(main); long(shade(o.trim)); trousers(shade(o.trim));
      r(9, 24, 5, 3, main.l); r(26, 24, 5, 3, main.c); r(12, 30, 16, 1, main.d); r(12, 34, 16, 1, main.d); r(19, 27, 2, 10, main.l); r(12, 42, 6, 2, main.c); r(22, 42, 6, 2, main.c); return;
    case 'sovereign':
      // A sapphire robe in gold: gold pauldrons and collar, a gold sash and belt, a blue jewel, gold-trimmed hems.
      top(main); long(main); trousers(main); coat(main, main.d);
      r(9, 24, 6, 3, trim.c); r(25, 24, 6, 3, trim.c); r(9, 24, 6, 1, trim.l); r(25, 26, 6, 1, trim.d);
      r(15, 24, 10, 2, trim.c); r(16, 25, 8, 1, trim.d);
      for (let i = 0; i < 11; i++) r(14 + i, 27 + i, 2, 1, trim.c);
      r(11, 37, 18, 2, trim.c); r(11, 38, 18, 1, trim.d); r(19, 36, 3, 3, '#6fd3ff'); r(19, 36, 1, 1, '#9fe7ff');
      r(11, 44, 18, 1, trim.c); r(7, 31, 3, 1, trim.c); r(30, 31, 3, 1, trim.c); r(18, 39, 4, 6, '#0e1a5a'); return;
    case 'royal':
      top(main); long(main); trousers(main); coat(main, main.d);
      r(11, 24, 18, 3, WHITE); for (const x of [13, 17, 22, 26]) r(x, 25, 1, 1, OUTLINE);
      r(19, 27, 2, 18, trim.c); r(11, 44, 18, 1, trim.c); r(7, 31, 3, 1, WHITE); r(30, 31, 3, 1, WHITE); return;
    case 'wizard':
      top(main); long(main); coat(main, main.d); r(12, 41, 6, 5, main.c); r(22, 41, 6, 5, main.c);
      for (const [x, y] of [[13, 28], [24, 30], [16, 34], [22, 40], [13, 42], [26, 36], [9, 28], [30, 29]] as const) r(x, y, 1, 1, gold);
      r(12, 35, 16, 1, trim.c); return;
  }
}

function drawShoes(r: Rect, id: string, o: Outfit, skin: Shade) {
  if (id === 'team') return;
  for (const x of [12, 23]) {
    if (id === 'sandals') { r(x - 1, 46, 7, 2, skin.c); r(x - 1, 48, 7, 1, '#8a5a2b'); r(x - 1, 49, 7, 1, '#5a3a1a'); r(x + 1, 46, 1, 2, '#c8102e'); continue; }
    if (id === 'cosmicBoots') { r(x - 1, 41, 7, 8, '#0e1a5a'); r(x - 1, 41, 7, 1, '#ffd166'); r(x, 43, 1, 5, '#4da3ff'); r(x + 4, 42, 2, 7, '#060b2a'); r(x - 1, 49, 7, 1, '#6fd3ff'); r(x, 50, 5, 1, '#9fe7ff'); continue; }
    if (id === 'iceSkates') { r(x - 1, 44, 7, 5, I_FROST); r(x - 1, 44, 7, 1, I_SNOW); r(x + 4, 45, 2, 4, I_ICE); r(x, 46, 4, 1, I_DEEP); r(x - 2, 49, 9, 1, '#c9d1dc'); r(x - 2, 50, 9, 1, '#8a93a3'); continue; }
    if (id === 'magmaBoots') { r(x - 1, 42, 7, 7, '#2a0d08'); r(x - 1, 42, 7, 1, F_EMBER); r(x, 44, 1, 4, F_LAVA); r(x + 3, 45, 2, 1, F_HOT); r(x + 4, 43, 2, 6, '#1a0603'); r(x - 2, 49, 9, 1, F_LAVA); r(x - 1, 50, 7, 1, F_DEEP); continue; }
    if (id === 'glitch') { r(x - 1, 46, 7, 3, G_DARK); r(x - 1, 46, 3, 1, G_CYAN); r(x + 3, 47, 3, 1, G_MAGENTA); r(x + 1, 46, 1, 2, G_WHITE); r(x - 1, 49, 7, 1, G_CYAN); r(x + 2, 49, 2, 1, G_MAGENTA); continue; }
    if (id === 'boots') {
      const c = shade('#6b4423');
      r(x - 1, 41, 7, 8, c.c); r(x - 1, 41, 2, 7, c.l); r(x + 4, 41, 2, 8, c.d); r(x - 1, 49, 7, 1, '#2b1a10'); continue;
    }
    const c = shade(id === 'rocket' ? '#c9d1dc' : colorHex(SHOES, id) ?? o.main);
    r(x - 1, 46, 7, 3, c.c); r(x - 1, 46, 3, 2, c.l); r(x + 1, 46, 3, 1, WHITE); r(x + 4, 47, 2, 1, c.d); r(x - 1, 49, 7, 1, id === 'black' ? '#f4f6fa' : WHITE);
    if (id === 'rocket') { r(x, 50, 5, 1, '#ff9d3d'); r(x + 1, 51, 3, 1, '#ffd166'); }
  }
}

/** The new hair styles (the 25 classic ones are the body's own). */
function drawHair(r: Rect, id: string, hair: Shade) {
  const h = (x: number, y: number, w: number, hh: number) => r(x, y, w, hh, hair.c);
  switch (id) {
    case 'wildSpikes':
      h(11, 5, 18, 6); h(10, 8, 3, 5); h(27, 8, 3, 5);
      for (const [x, top] of [[10, 2], [14, 1], [18, 2], [22, 1], [26, 3]] as const) h(x, top, 3, 5);
      h(29, 5, 3, 2); h(8, 5, 3, 2); return;
    case 'topknot': h(12, 6, 16, 4); h(11, 8, 2, 3); h(27, 8, 2, 3); h(17, 2, 6, 4); h(18, 1, 4, 1); r(17, 5, 6, 1, '#c8102e'); return;
    case 'spaceBuns': h(12, 6, 16, 4); h(11, 8, 2, 4); h(27, 8, 2, 4); h(9, 2, 6, 5); h(25, 2, 6, 5); r(10, 3, 2, 1, hair.l); r(26, 3, 2, 1, hair.l); return;
    case 'sideSwept': h(12, 5, 16, 5); h(11, 8, 3, 3); h(27, 8, 2, 3); h(12, 9, 9, 3); h(12, 12, 5, 2); r(13, 6, 8, 1, hair.l); return;
    case 'pompadour': h(12, 6, 16, 4); h(11, 8, 2, 3); h(27, 8, 2, 3); h(12, 2, 16, 5); h(14, 1, 12, 1); r(14, 3, 10, 1, hair.l); return;
    case 'bowlCut': h(11, 5, 18, 7); h(10, 8, 2, 6); h(28, 8, 2, 6); r(12, 11, 16, 1, hair.d); r(13, 6, 10, 1, hair.l); return;
    case 'punkSpikes': h(12, 7, 16, 3); for (let x = 12; x < 28; x += 3) { h(x, 2, 2, 5); h(x, 1, 1, 1); } return;
    case 'sovereignFlame': {
      h(13, 3, 6, 8); h(18, 1, 9, 10); h(11, 7, 18, 5);
      r(10, 10, 4, 11, hair.d); r(27, 9, 4, 11, hair.d);
      r(11, 12, 2, 6, hair.c); r(16, 5, 7, 2, hair.l);
      return;
    }
    case 'iceSpikes': case 'magmaSpikes': {
      // Hair frozen into icicles pointing up, with frost on the tips (Inferno: spikes of magma with glowing tips).
      const c = id === 'magmaSpikes' ? FIRE_SET : ICE_SET;
      h(11, 5, 18, 6); h(10, 8, 3, 5); h(27, 8, 3, 5);
      for (const [x, top] of [[11, 2], [14, 0], [17, 1], [20, 0], [23, 1], [26, 2]] as const) { h(x, top + 1, 2, 5 - top); r(x, top, 1, 1, c.top); }
      r(13, 6, 12, 1, hair.l); r(15, 2, 1, 4, c.top); r(21, 1, 1, 4, c.top); r(9, 9, 1, 3, c.mid); r(30, 9, 1, 3, c.mid); return;
    }
    case 'glitchSpikes':
      // Square pixel spikes, torn sideways, with the colour channels split off the edges.
      h(11, 5, 18, 6); h(10, 8, 3, 5); h(27, 8, 3, 5);
      for (const [x, top] of [[11, 1], [15, 2], [18, 0], [22, 2], [25, 1]] as const) h(x, top, 3, 6 - top);
      h(7, 4, 3, 2); h(30, 6, 3, 2); h(13, 10, 4, 2); h(21, 10, 3, 3);
      r(10, 1, 1, 5, G_CYAN); r(9, 8, 1, 4, G_CYAN); r(28, 1, 1, 5, G_MAGENTA); r(30, 8, 1, 4, G_MAGENTA);
      r(12, 6, 6, 1, G_WHITE); r(20, 3, 7, 1, hair.d); r(26, 4, 4, 1, G_CYAN); r(16, 0, 2, 1, G_MAGENTA); return;
  }
}

function drawBeard(r: Rect, id: string, hair: Shade) {
  if (id === 'stardust') { for (const [x, y] of [[14, 20], [17, 22], [20, 21], [23, 22], [25, 20], [19, 24], [16, 25], [22, 25]] as const) r(x, y, 1, 1, (x + y) % 2 ? '#9fe7ff' : '#ffffff'); return; }
  if (id === 'frostBeard' || id === 'emberBeard') {
    // A beard frosted white, with little icicles hanging off it (Inferno: smouldering, with embers dripping off it).
    const c = id === 'emberBeard' ? FIRE_SET : ICE_SET;
    r(12, 18, 3, 4, c.light); r(25, 18, 3, 4, c.light); r(14, 21, 12, 5, c.light); r(16, 25, 8, 2, c.light); r(17, 20, 7, 1, '#351c29');
    for (const x of [15, 18, 21, 24]) { r(x, 27, 1, 2, c.mid); r(x, 29, 1, 1, c.top); }
    r(14, 22, 1, 3, c.top); r(25, 22, 1, 3, c.mid); return;
  }
  if (id === 'glitchBeard') {
    // A blocky pixel beard, half of it out of sync.
    for (let y = 19; y < 28; y += 2) for (let x = 13 + Math.max(0, y - 23); x < 27 - Math.max(0, y - 23); x += 2) r(x, y, 2, 2, (x + y) % 4 ? hair.c : hair.d);
    r(17, 20, 7, 1, '#351c29'); r(12, 21, 1, 3, G_CYAN); r(27, 23, 1, 3, G_MAGENTA); r(15, 27, 4, 1, G_CYAN); r(22, 25, 3, 1, G_MAGENTA); return;
  }
  if (id === 'flameBeard') {
    r(12, 19, 3, 3, '#ff9d3d'); r(25, 19, 3, 3, '#ff9d3d'); r(14, 21, 12, 5, '#ff9d3d'); r(15, 23, 10, 5, '#e8322e'); r(17, 26, 6, 3, '#ffd166'); r(19, 28, 2, 2, '#ff9d3d');
    r(17, 20, 7, 1, '#351c29'); return;
  }
  const h = (x: number, y: number, w: number, hh: number) => r(x, y, w, hh, hair.c);
  if (id === 'wizard') { h(12, 18, 3, 4); h(25, 18, 3, 4); h(14, 21, 12, 6); h(15, 26, 10, 5); h(17, 30, 6, 4); h(19, 33, 2, 2); r(16, 19, 9, 1, hair.c); r(16, 23, 1, 8, hair.l); r(17, 20, 7, 1, '#351c29'); return; }
  if (id === 'viking') { h(12, 18, 3, 4); h(25, 18, 3, 4); h(14, 21, 12, 3); r(16, 19, 9, 1, hair.c); for (const x of [15, 22]) { h(x, 24, 3, 6); r(x, 26, 3, 1, '#c9d1dc'); r(x, 29, 3, 1, '#c9d1dc'); } r(17, 20, 7, 1, '#351c29'); return; }
  if (id === 'handlebar') { h(15, 19, 11, 1); h(14, 18, 2, 1); h(25, 18, 2, 1); h(13, 17, 1, 1); h(27, 17, 1, 1); return; }
  if (id === 'sideburns') { h(11, 11, 2, 9); h(27, 11, 2, 9); h(12, 18, 3, 3); h(25, 18, 3, 3); }
}

function drawCustomHat(r: Rect, id: string, hairHex: string) {
  switch (id) {
    case 'glitchHalo':
      // A halo that failed to load: broken segments, split colours and an error block.
      r(13, 1, 4, 1, G_CYAN); r(18, 1, 3, 1, G_WHITE); r(23, 1, 4, 1, G_MAGENTA); r(15, 0, 3, 1, G_MAGENTA); r(21, 0, 4, 1, G_CYAN); r(14, 2, 2, 1, G_WHITE); r(24, 2, 3, 1, G_CYAN);
      r(29, 0, 2, 2, G_MAGENTA); r(9, 2, 1, 1, G_CYAN); return;
    case 'halo': r(13, 1, 14, 1, '#ffe066'); r(15, 0, 10, 1, '#fff6c4'); r(15, 2, 10, 1, '#e6b800'); return;
    case 'catEars': for (const x of [12, 23]) { r(x, 5, 5, 4, hairHex); r(x + 1, 3, 3, 2, hairHex); r(x + 2, 2, 1, 1, hairHex); r(x + 1, 5, 3, 3, '#ff9fc8'); } return;
    case 'devilHorns': r(12, 4, 3, 4, '#d0202e'); r(12, 2, 2, 2, '#d0202e'); r(12, 1, 1, 1, '#ff6b6b'); r(25, 4, 3, 4, '#d0202e'); r(26, 2, 2, 2, '#d0202e'); r(27, 1, 1, 1, '#ff6b6b'); return;
    case 'bunnyEars': r(13, 0, 4, 8, '#f4f6fa'); r(23, 0, 4, 8, '#f4f6fa'); r(14, 1, 2, 6, '#ff9fc8'); r(24, 1, 2, 6, '#ff9fc8'); r(11, 8, 18, 2, '#f4f6fa'); return;
    case 'wizardHat': {
      const c = shade('#5a437d');
      for (let y = 0; y < 9; y++) r(20 - Math.ceil(y * .9), y, 1 + Math.ceil(y * 1.8), 1, c.c);
      r(8, 9, 24, 2, c.d); r(14, 8, 13, 1, c.d);
      r(19, 5, 1, 3, '#d6b271'); r(18, 6, 3, 1, '#d6b271'); return;
    }
    case 'topHat': r(13, 0, 14, 9, '#161a24'); r(14, 0, 3, 8, '#2b3040'); r(13, 6, 14, 2, '#c8102e'); r(9, 9, 22, 2, '#161a24'); return;
    case 'vikingHelmet': r(12, 4, 16, 6, '#b8c0cc'); r(13, 4, 5, 2, '#eef1f6'); r(11, 9, 18, 2, '#5b6b82'); r(19, 4, 2, 6, '#8a93a3');
      r(8, 4, 3, 5, '#f4f0e6'); r(7, 1, 2, 4, '#f4f0e6'); r(29, 4, 3, 5, '#f4f0e6'); r(31, 1, 2, 4, '#f4f0e6'); return;
    case 'partyHat': for (let y = 0; y < 9; y++) r(20 - Math.floor(y * 0.7), y, 1 + Math.floor(y * 1.4), 1, y % 3 === 0 ? '#ffd166' : y % 3 === 1 ? '#ff6fb8' : '#4da3ff'); r(19, 0, 2, 1, '#f4f6fa'); return;
    case 'chefHat': r(12, 0, 16, 7, '#f4f6fa'); r(11, 1, 3, 5, '#f4f6fa'); r(26, 1, 3, 5, '#f4f6fa'); r(12, 7, 16, 3, '#e3e7ee'); r(14, 1, 3, 1, '#ffffff'); return;
    case 'elfHat':
      // A green elf cap flopping to one side, red trim and a gold bell.
      r(12, 4, 16, 6, '#1f8a3a'); r(14, 4, 4, 1, '#3fbf5f'); r(22, 2, 7, 3, '#1f8a3a'); r(28, 3, 3, 4, '#1f8a3a'); r(30, 6, 3, 3, '#ffd166'); r(31, 7, 1, 1, '#c9971f'); r(11, 8, 18, 3, '#e8323c'); r(12, 8, 16, 1, '#ff6b6b'); return;
    case 'witchHat': {
      // A tall, crooked black witch hat with a purple band and a little buckle.
      const c = shade('#1f1830');
      for (let y = 0; y < 9; y++) r(21 - Math.ceil(y * 0.9) + (y < 3 ? 2 : 0), y, 1 + Math.ceil(y * 1.8), 1, c.c);
      r(7, 9, 26, 2, c.d); r(13, 7, 14, 2, '#7a3fc0'); r(19, 7, 2, 2, '#ffd166'); r(23, 1, 2, 1, c.l); return;
    }
    case 'reindeerAntlers':
      // Brown antlers branching up from a headband, and a red nose... on the band.
      r(11, 9, 18, 2, '#6b4423');
      for (const [x, d] of [[12, -1], [27, 1]] as const) { r(x, 3, 2, 6, '#8a5a2b'); r(x + d * 2, 1, 2, 3, '#8a5a2b'); r(x - d, 0, 1, 3, '#8a5a2b'); r(x + d * 3, 4, 2, 2, '#8a5a2b'); r(x, 3, 1, 6, '#b07a42'); }
      r(19, 9, 2, 2, '#e8323c'); return;
  }
}

function drawFigureGlasses(r: Rect) {
  for (const [x, w] of [[12, 7], [22, 6]] as const) {
    r(x, 13, w, 1, OUTLINE); r(x, 18, w, 1, OUTLINE);
    r(x, 13, 1, 6, OUTLINE); r(x + w - 1, 13, 1, 6, OUTLINE);
  }
  r(19, 15, 3, 1, OUTLINE);
}

function drawNeck(r: Rect, id: string) {
  const cape = CAPE_PALETTES[id];
  if (cape) {
    const [base, fold, edge] = cape;
    r(36, 46, 9, 3, base); r(38, 49, 6, 3, fold);
    r(57, 46, 8, 4, base); r(44, 46, 14, 2, edge);
    r(44, 48, 3, 3, edge); r(55, 48, 3, 3, edge);
    r(48, 50, 6, 2, fold);
    return;
  }
  const chain = (left: string, right = left) => {
    r(44, 46, 2, 3, left); r(45, 49, 3, 1, left); r(47, 50, 3, 1, left);
    r(56, 46, 2, 3, right); r(54, 49, 3, 1, right); r(53, 50, 3, 1, right);
    r(49, 51, 5, 1, right);
  };
  switch (id) {
    case 'goldChain': case 'silverChain': {
      const c = id === 'goldChain' ? '#ffd166' : '#d7dde6';
      chain(c); r(50, 51, 3, 3, c); return;
    }
    case 'headphones':
      r(43, 47, 16, 2, '#2b2f3a'); r(44, 47, 13, 1, '#65586d');
      r(42, 47, 4, 5, '#b54558'); r(56, 47, 4, 5, '#b54558');
      r(44, 48, 2, 4, PLAYER_INK); r(56, 48, 2, 4, PLAYER_INK); return;
    case 'whistle':
      chain('#a82f49'); r(50, 51, 6, 3, '#b6c6d1'); r(52, 52, 2, 1, PLAYER_INK); return;
    case 'bowtie':
      r(45, 47, 5, 4, '#ad344c'); r(53, 47, 5, 4, '#ad344c');
      r(49, 48, 5, 2, '#723043'); return;
    case 'medal':
      chain('#4b6eab', '#ae4552'); r(49, 50, 5, 4, '#d5a250'); r(50, 51, 3, 2, '#f9d692'); return;
    case 'backpack': case 'jetpack': {
      const strap = id === 'backpack' ? '#714b44' : '#657187';
      r(39, 46, 4, 6, strap); r(40, 52, 3, 11, strap);
      r(59, 46, 4, 8, strap); r(58, 54, 3, 9, strap); return;
    }
    case 'scarf': {
      // Chunky mustard knit: ribs run round the neck and down the loose end, which finishes in a fringe.
      const knit = '#dca22c', rib = '#a8741c', light = '#f5cc6a';
      r(40, 44, 23, 6, knit); r(42, 50, 19, 1, rib); r(41, 44, 14, 1, light);
      for (let x = 42; x < 62; x += 3) { r(x, 45, 1, 5, rib); r(x + 1, 45, 1, 2, light); }
      r(57, 48, 8, 15, knit); r(63, 49, 2, 14, rib); r(57, 48, 1, 15, light);
      for (let y = 51; y < 63; y += 3) { r(58, y, 6, 1, rib); r(58, y + 1, 3, 1, light); }
      for (let x = 57; x < 65; x += 2) r(x, 63, 1, 4, x < 61 ? knit : rib);
      return;
    }
    case 'holidayScarf': {
      const [base, fold, edge] = ['#478368', '#356450', '#d3b392'];
      r(41, 45, 21, 3, base); r(43, 48, 17, 2, fold); r(44, 45, 11, 1, edge);
      r(57, 47, 6, 8, base); r(59, 54, 5, 8, base);
      r(59, 58, 5, 2, '#ae4e5e'); r(59, 61, 5, 1, edge); return;
    }
    case 'weightedCape': {
      // The blanket wraps over both shoulders and hangs open, clear of the jersey number.
      r(40, 45, 22, 3, BLANKET[0]); r(43, 48, 16, 1, mix(BLANKET[0], PLAYER_INK, .3)); r(42, 45, 12, 1, mix(BLANKET[0], WHITE, .25));
      for (let y = 46; y < 62; y++) {
        const color = blanketRow(y);
        r(33 - Math.floor((y - 46) / 5), y, 9 + Math.floor((y - 46) / 8), 1, color);
        r(59 + Math.floor((y - 46) / 8), y, 9 + Math.floor((y - 46) / 6), 1, mix(color, PLAYER_INK, .2));
      }
      for (let x = 30; x < 42; x += 2) r(x, 62, 1, 2, BLANKET[1]);
      for (let x = 60; x < 71; x += 2) r(x, 62, 1, 2, mix(BLANKET[1], PLAYER_INK, .2));
      return;
    }
    case 'katana':
      for (let i = 0; i < 8; i++) r(41 + i, 46 + i, 3, 1, '#744b43');
      return;
  }
}

/** Pieces worn behind the body (drawn only where the body isn't). */
function drawBack(back: Rect, id: string) {
  switch (id) {
    case 'jetpack': back(7, 26, 5, 12, '#8a93a3'); back(28, 26, 5, 12, '#8a93a3'); back(8, 26, 3, 1, '#c9d1dc'); back(29, 26, 3, 1, '#c9d1dc'); back(8, 38, 3, 3, '#ff9d3d'); back(29, 38, 3, 3, '#ff9d3d'); back(9, 41, 1, 2, '#ffd166'); back(30, 41, 1, 2, '#ffd166'); return;
    case 'backpack':
      back(7, 27, 26, 11, '#9f3e4f'); back(9, 25, 22, 3, '#b8545e');
      back(6, 32, 7, 7, '#773647'); back(7, 33, 4, 1, '#d48b8d');
      back(29, 29, 4, 7, '#773647'); return;
    case 'katana':
      // A sword on the back, the hilt over the right shoulder.
      for (let i = 0; i < 30; i++) {
        const x = 32 - i, y = 15 + i;
        if (i < 6) { back(x, y, 2, 1, i % 2 ? '#c8102e' : '#161a24'); continue; }
        if (i === 6) { back(x - 1, y - 1, 4, 3, '#ffd166'); continue; }
        back(x, y, 2, 1, '#c9d1dc'); back(x + 1, y, 1, 1, '#eef1f6');
      }
      return;

  }
}

// ---------------------------------------------------------------- auras

const AURA_COLORS: Partial<Record<string, readonly [string, string, ...string[]]>> = {
  fire: ['#ff4d2e', '#ff9d3d', '#ffd166'], golden: ['#f2b632', '#ffe9a3'], lightning: ['#6fd3ff', '#ffffff', '#4da3ff'],
  shadow: ['#3b1d5a', '#6a3fb5', '#1a1030'], ice: ['#bfe6ff', '#ffffff', '#6db8ff'], toxic: ['#7dff5a', '#3fae5f', '#d0ff8a'],
  cosmic: ['#6a45c0', '#ff7ad9'], rainbow: ['#d1747f', '#d8a46e', '#c6c77f', '#71b4a0', '#7799cd', '#a48fc0'], sparkles: ['#ffd166', '#ffffff'], hearts: ['#ff4d8d', '#ff9fc8'],
  superWarrior: ['#ff5d6c', '#ffd23f', '#3ecf8e', '#4da3ff', '#c77dff', '#ffffff'], storm: ['#7b4dff', '#c9b3ff', '#3b1d9a'],
  sakura: ['#ffb7d5', '#ff8fc0', '#fff0f6'], hunter: ['#e8322e', '#ffd166', '#ff9d3d', '#7a1010'], cursed: ['#7fd3f7', '#ffffff', '#d3f1ff'],
  cosmicFire: ['#9fe7ff', '#1f4fd9', '#6fd3ff', '#ffffff', '#4a2fbf', '#0a1f7a'],
  glitch: [G_CYAN, G_MAGENTA, G_WHITE],
  blizzard: [I_SNOW, I_FROST, I_ICE],
  inferno: [F_LAVA, F_EMBER, F_HOT, F_DEEP],
  haunted: ['#7a3fc0', '#8bdc3f', '#2a1a40', '#ff7a1a'],
  snowfall: ['#ffffff', '#dff4ff', '#e8323c', '#3fbf5f', '#ffd166'],
};
function auraCells(grid: SpriteGrid, kind: string): SpriteGrid {
  const out: SpriteGrid = grid.map(row => row.map(() => null));
  const colors = AURA_COLORS[kind];
  if (!colors) return out;
  const [main, accent] = colors;
  const draw: Rect = (x, y, w, h, color) => paintSpriteRect(x, y, w, h, (column, row) => {
    if (grid[row]?.[column] === null) out[row][column] = color;
  });
  const star = (x: number, y: number, fill: string) => {
    draw(x + 2, y, 1, 5, fill); draw(x, y + 2, 5, 1, fill);
  };
  const atEdge = (y: number, side: 'left' | 'right', width: number) => {
    const edges = grid.slice(y - 3, y + 10).map(row =>
      side === 'left' ? row.findIndex(Boolean) : row.findLastIndex(Boolean)).filter(x => x >= 0);
    return side === 'left' ? Math.max(1, Math.min(...edges, 29) - width - 4)
      : Math.min(AVATAR_W - width - 1, Math.max(...edges, 73) + 5);
  };
  if (['sparkles', 'hearts', 'sakura', 'snowfall', 'blizzard', 'cosmic', 'haunted'].includes(kind)) {
    const clusters = [[23, 'left'], [33, 'right'], [69, 'left'], [75, 'right']] as const;
    for (const [i, [y, side]] of clusters.entries()) {
      const x = atEdge(y, side, 7);
      const fill = colors[i % colors.length];
      if (kind === 'hearts' || kind === 'haunted') {
        draw(x, y, 2, 2, fill); draw(x + 3, y, 2, 2, fill);
        draw(x + 1, y + 2, 3, 1, fill); draw(x + 2, y + 3, 1, 1, fill);
      } else if (kind === 'sakura') {
        draw(x, y + 2, 5, 2, fill); draw(x + 2, y, 2, 6, fill); draw(x + 2, y + 2, 2, 2, accent);
      } else {
        star(x, y, fill);
        if (kind === 'snowfall' || kind === 'blizzard') {
          draw(x, y, 1, 1, fill); draw(x + 4, y + 4, 1, 1, fill);
        }
      }
      if (kind === 'cosmic' || kind === 'blizzard') draw(x + 6, y + 6, 1, 1, accent);
    }
    return out;
  }

  if (kind === 'golden') {
    // Short rays all the way round, each starting just off the outline and pointing away from the middle.
    const rays = 24, ray = (i: number) => { const angle = Math.PI * (.5 + (i + .5) * 2 / rays); return [Math.cos(angle), Math.sin(angle)] as const; };
    const edges = Array.from({ length: rays }, (_, i) => {
      const [dx, dy] = ray(i); let edge = 0;
      for (let d = 0; d < 80; d++) if (grid[Math.round(56 + dy * d)]?.[Math.round(55 + dx * d)]) edge = d;
      return edge;
    });
    for (let i = 3; i < rays - 3; i++) {
      const [dx, dy] = ray(i), start = Math.max(edges[i - 1], edges[i], edges[i + 1]) + 4, length = i % 2 ? 4 : 7;
      for (let d = 0; d < length; d++) draw(Math.round(55 + dx * (start + d)), Math.round(56 + dy * (start + d)), 2, 2, d < length / 2 ? main : accent);
    }
    return out;
  }
  if (kind === 'superWarrior') {
    // Paper squares and strips falling on both sides, no two the same way up.
    for (const [i, [x, y]] of ([[6, 10], [17, 4], [28, 12], [79, 5], [90, 13], [100, 7], [12, 24], [23, 31], [4, 38], [84, 24], [97, 30], [16, 47], [7, 58], [92, 44], [101, 53], [22, 66], [11, 76], [86, 66], [96, 72], [19, 88], [6, 94], [84, 85], [98, 92]] as const).entries()) {
      const fill = colors[i % colors.length], turn = i % 4;
      if (turn === 0) draw(x, y, 3, 3, fill);
      else if (turn === 1) draw(x, y, 2, 4, fill);
      else if (turn === 2) draw(x, y, 4, 2, fill);
      else { draw(x, y, 2, 2, fill); draw(x + 1, y + 2, 2, 2, fill); }
    }
    return out;
  }
  if (kind === 'cursed') {
    // Soap bubbles: a thin ring with a glint, some big, some small.
    for (const [cx, cy, radius] of [[17, 72, 6], [27, 50, 3], [12, 40, 4], [22, 20, 5], [90, 82, 4], [96, 58, 6], [84, 38, 3], [92, 18, 4]] as const) {
      for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++) {
        const d = Math.hypot(x, y);
        if (d <= radius + .35 && d > radius - .75) draw(cx + x, cy + y, 1, 1, y > radius / 3 ? main : colors[2]);
      }
      draw(cx - Math.ceil(radius / 2), cy - Math.ceil(radius / 2), radius > 4 ? 2 : 1, radius > 4 ? 2 : 1, accent);
    }
    return out;
  }

  // A few broad accents leave the silhouette and face readable when a full outfit is equipped.
  for (const [y, side] of [[44, 'left'], [58, 'right'], [77, 'left']] as const) {
    const x = atEdge(y, side, 11);
    const direction = side === 'left' ? 1 : -1;
    if (kind === 'glitch') {
      draw(x + 1, y, 6, 2, main); draw(x + 4, y + 3, 6, 2, accent); draw(x + 2, y + 6, 4, 1, G_WHITE);
    } else if (kind === 'lightning' || kind === 'storm') {
      draw(x + 4, y, 3, 6, main); draw(x + 2, y + 4, 7, 2, accent); draw(x + 2, y + 6, 2, 5, main);
    } else if (kind === 'ice' || kind === 'toxic' || kind === 'shadow') {
      draw(x + 3, y, 2, 3, accent); draw(x + 2, y + 3, 4, 4, main);
      draw(x + 3, y + 7, 2, 2, colors[2] ?? accent); draw(x + 8, y + 6, 2, 2, accent);
    } else {
      for (let i = 0; i < 5; i++) {
        const fill = kind === 'rainbow' ? colors[(i + (direction < 0 ? 2 : 0)) % colors.length] : i < 2 ? accent : main;
        draw(x + 4 + i * direction, y + i * 2, i + 1, 2, fill);
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- the whole character

const rainbowAt = (x: number, y: number) => RAINBOW[Math.floor((x + y * 2) / 20) % RAINBOW.length];
/** Larger scanlines survive the thumbnail crop. */
const glitchAt = (x: number, y: number, base: string) => {
  if (y % 15 < 2 && x % 16 < 12) return G_CYAN;
  if (y % 15 === 2 && x % 16 > 7) return G_MAGENTA;
  return base;
};
/** A few frost veins follow the same light direction as the character. */
const frozenAt = (x: number, y: number) => {
  const band = (x + Math.floor(y / 3)) % 23;
  return band < 2 ? I_FROST : band < 8 ? '#b8e2fb' : I_ICE;
};
/** Inferno skin and hair: dark cooling rock with glowing lava cracks. */
const infernoAt = (x: number, y: number) => {
  const band = (x + Math.floor(y / 3) * 2) % 27;
  return band === 0 ? F_EMBER : band < 3 ? F_LAVA : '#3a1612';
};
const patterned = (hex: string) => hex === 'rainbow' || hex === 'glitch' || hex === 'frozen' || hex === 'inferno';
const patternAt = (hex: string, x: number, y: number, base: string) => hex === 'glitch' ? glitchAt(x, y, base) : hex === 'frozen' ? frozenAt(x, y) : hex === 'inferno' ? infernoAt(x, y) : rainbowAt(x, y);

/** An outfit's colours and number: a jersey can wear any team's colours and any number (your favourite team's for "Your team"). */
export function outfitKit(look: AvatarLook, team?: AvatarOptions['team']): { primary: string; secondary: string; number: number | null } {
  const o = outfitDef(look.outfit);
  if (o.kind !== 'jersey') return { primary: o.main, secondary: o.trim, number: null };
  const colors = look.kitTeam ? teamColors(look.kitTeam) : o.id === 'jersey-fav' && team ? team : { primary: o.main, secondary: o.trim };
  return { ...colors, number: look.kitNumber ?? o.number ?? null };
}

const HEAD_X = [[0, 10], [10, 31], [15, 40], [20, 51], [27, 64], [33, 75], [40, 89]] as const;
const HAT_Y = [[0, -4], [4, 6], [8, 16], [11, 23], [15, 32], [21, 45]] as const;
const HAIR_Y = [[0, 1], [8, 17], [15, 30], [22, 42], [32, 59]] as const;
const BEARD_Y = [[11, 25], [16, 33], [19, 40], [22, 45], [28, 54], [35, 65]] as const;
const JERSEY_BEARD_Y = [[11, 25], [16, 33], [19, 39], [22, 43], [28, 49], [35, 54]] as const;
const EYE_X = [[10, 38], [12, 42], [16, 47], [19, 53], [22, 56], [25, 61], [28, 65], [31, 69]] as const;
const BACK_X = [[0, 4], [9, 28], [20, 49], [30, 70], [40, 94]] as const;
const BACK_Y = [[14, 26], [25, 48], [38, 68], [51, 94]] as const;

/** A tied style needs a root below the brim. Cropping the old recipe at forehead
 * height left the ponytail floating, and straight bangs hid the far pupil. */
function drawStudioHair(r: Rect, id: string, hair: Shade, tones: HeadPalette, covered: boolean) {
  const { c, d, l } = hair;
  if (id === 'longStraight' || id === 'flowingLong' || id === 'ponytail' || id === 'twinTails') {
    if (id === 'ponytail' || id === 'twinTails') {
      const twin = id === 'twinTails';
      for (const sign of twin ? [-1, 1] : [-1]) {
        const lock: Rect = (x, y, w, h, color) => r(sign < 0 ? x : 100 - x - w, y, w, h, color);
        lock(29, 20, 8, 6, c); lock(26, 23, 7, 6, c);
        lock(24, 27, 7, 11, c); lock(25, 37, 5, 5, d); lock(26, 42, 3, 2, d);
        lock(26, 27, 2, 8, l);
        lock(30, 23, 3, 4, twin ? '#ff6fb8' : d);
      }
    } else {
      const flow = id === 'flowingLong';
      r(31, 18, 8, 13, c); r(30, 29, 7, 13, c);
      r(64, 19, 5, 9, c); r(66, 26, 4, 16, c);
      r(30, 39, 5, 7, d); r(66, 40, 4, 5, d);
      r(33, 22, 2, 14, l);
      if (flow) {
        r(28, 31, 5, 12, c); r(26, 42, 6, 7, c); r(24, 47, 5, 3, d);
        r(68, 36, 4, 10, c); r(70, 45, 4, 4, d);
      }
    }
    return;
  }
  if (covered) return;
  if (!drawSculptedHair(r, id, hair, tones)) drawHair(fitWardrobeRect(r, HEAD_X, HAIR_Y), id, hair);
}

/** Hair with a shape of its own, cut straight on the 96 pixel head. Seams use the deepest hair tone, so they follow patterned hair too. */
function drawSculptedHair(r: Rect, id: string, hair: Shade, { hairDeep: deep, hairLight: light, hairShine: shine }: HeadPalette): boolean {
  const lock = (...points: (readonly [number, number])[]) => pixelShape(r, hair.c, points);
  const strand = (color: string, ...points: (readonly [number, number])[]) => {
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1], [bx, by] = points[i], steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
      for (let s = 0; s <= steps; s++) r(Math.round(ax + (bx - ax) * s / steps), Math.round(ay + (by - ay) * s / steps), 1, 1, color);
    }
  };
  switch (id) {
    case 'superSpikes': {
      // A round puff with every end standing up: the outline zigzags all the way from ear to ear.
      const rim: [number, number][] = [];
      for (let i = 0; i <= 42; i++) {
        const angle = Math.PI * (1.15 - i * 1.28 / 42), out = i % 2 ? 1 : .88;
        rim.push([Math.round(49 + Math.cos(angle) * 24 * out), Math.round(18 - Math.sin(angle) * 22 * out)]);
      }
      lock(...rim, [67, 27], [65, 21], [59, 19], [50, 20], [42, 20], [38, 24], [36, 30]);
      for (const [x, y] of [[37, 5], [45, 1], [54, 3], [61, 8], [41, 11], [50, 8], [57, 14], [33, 14], [65, 16], [48, 16], [30, 23], [36, 20]] as const) {
        strand(light, [x, y + 2], [x + 2, y], [x + 4, y + 2]); strand(deep, [x, y + 3], [x + 2, y + 1], [x + 4, y + 3]);
      }
      return true;
    }
    case 'flameWarrior': {
      // Three rings of hair, each smaller than the one below, and a tip that flops over.
      lock([32, 21], [29, 18], [30, 13], [34, 11], [66, 11], [70, 14], [70, 18], [67, 21]);
      lock([37, 12], [34, 10], [34, 6], [38, 4], [61, 4], [65, 7], [65, 10], [62, 12]);
      lock([42, 5], [39, 3], [39, 0], [43, -2], [56, -2], [60, 0], [60, 3], [56, 5]);
      lock([46, -1], [47, -4], [51, -5], [59, -5], [63, -3], [63, -1], [59, -2], [55, -1]);
      for (const [left, right, y] of [[33, 66, 12], [38, 61, 5], [43, 57, -1]] as const) {
        strand(deep, [left, y + 1], [Math.round((left + right) / 2), y], [right, y - 1]); strand(light, [left, y + 3], [Math.round((left + right) / 2), y + 2]);
        strand(shine, [left + 1, y + 4], [left + 9, y + 3]);
      }
      return true;
    }
    case 'spikyNinja': {
      // Shaggy layers: a loose crown, long jagged sides over the ears and an uneven fringe above the eyes.
      lock([31, 24], [29, 16], [32, 9], [38, 5], [47, 3], [56, 3], [63, 7], [68, 13], [70, 21], [68, 25], [60, 20], [41, 20]);
      lock([31, 16], [38, 18], [39, 28], [37, 40], [35, 36], [33, 44], [31, 38], [28, 42], [27, 34], [25, 36], [27, 24]);
      lock([63, 17], [69, 17], [72, 26], [73, 34], [70, 33], [69, 40], [67, 36], [66, 30]);
      lock([38, 18], [46, 18], [44, 22], [41, 27], [39, 25]); lock([45, 18], [54, 18], [53, 22], [49, 26]); lock([53, 18], [60, 18], [58, 22], [55, 25]); lock([59, 18], [67, 18], [66, 28], [63, 24]);
      strand(deep, [36, 12], [34, 19], [33, 27], [33, 34]); strand(deep, [44, 9], [41, 15], [40, 21]); strand(deep, [53, 8], [51, 14], [49, 20]); strand(deep, [61, 11], [62, 17], [63, 22]); strand(deep, [68, 20], [69, 28], [69, 34]);
      strand(deep, [30, 22], [29, 30], [29, 36]);
      return true;
    }
    case 'spikyWarrior': {
      // Tied on top of the head, then up and over on both sides like a fountain.
      lock([45, 9], [45, -4], [56, -4], [56, 9]);
      lock([51, -5], [42, -5], [34, -3], [28, 2], [24, 9], [22, 19], [25, 17], [27, 23], [30, 17], [33, 19], [36, 11], [41, 6], [47, 4]);
      lock([50, -5], [59, -5], [67, -3], [73, 2], [77, 9], [79, 19], [76, 17], [74, 23], [71, 17], [68, 19], [65, 11], [60, 6], [54, 4]);
      strand(deep, [47, 0], [40, 1], [34, 6], [30, 15]); strand(deep, [46, -3], [38, -2], [31, 3], [27, 10], [26, 16]); strand(deep, [46, 3], [40, 5], [36, 9], [34, 15]);
      strand(deep, [54, 0], [61, 1], [67, 6], [71, 15]); strand(deep, [55, -3], [63, -2], [70, 3], [74, 10], [75, 16]); strand(deep, [55, 3], [61, 5], [65, 9], [67, 15]);
      strand(shine, [44, -4], [37, -3], [31, 1], [27, 7]); strand(light, [57, -4], [64, -3], [70, 1]); strand(light, [45, 1], [39, 3], [35, 7]);
      r(45, 3, 11, 5, '#ff8a2a'); r(45, 3, 8, 1, '#ffc07a'); r(45, 7, 11, 1, '#a8501a');
      return true;
    }
    case 'sorcererSpikes': {
      // One big wave: it climbs from the near side, breaks at the top and curls back in on itself.
      lock([33, 22], [30, 15], [31, 8], [35, 2], [42, -3], [51, -5], [61, -4], [69, 0], [74, 6], [74, 13], [70, 17], [65, 17], [62, 13], [64, 9], [58, 8], [56, 12], [60, 20], [41, 20]);
      strand(deep, [57, 19], [55, 14], [56, 9], [60, 6], [66, 7], [68, 10], [67, 13], [65, 13]); strand(deep, [58, 19], [56, 14], [57, 9], [61, 7]);
      strand(deep, [46, 19], [45, 12], [48, 6], [54, 2], [62, 1], [69, 5]); strand(deep, [38, 19], [36, 12], [40, 5], [47, 0]);
      strand(shine, [42, 14], [43, 8], [48, 3], [56, -2], [64, -1]); strand(shine, [34, 12], [37, 5], [43, 0]);
      return true;
    }
  }
  return false;
}

const CAPE_PALETTES: Record<string, [base: string, fold: string, edge: string]> = {
  capeRed: ['#ae354b', '#652a43', '#ca5560'], capeBlack: ['#34354a', '#201f31', '#55526a'],
  capeGold: ['#b58b55', '#78533f', '#d8ac6f'], sovereignCape: ['#c39a58', '#765548', '#4d6091'],
  frostCape: ['#83a8b9', '#526d8b', '#c5e1e7'], flameCape: ['#ab4e39', '#652e36', '#eda26c'],
  ghostCape: ['#b3aec9', '#737397', '#ddd9e8'],
};

/** The bench blanket's stripes, from the shoulders down. */
const BLANKET = ['#2c7a72', '#f4e6c6', '#e5762f'] as const;
const blanketRow = (y: number) => { const row = ((y - 46) % 13 + 13) % 13; return row < 5 ? BLANKET[0] : row < 7 ? BLANKET[1] : row < 11 ? BLANKET[2] : BLANKET[1]; };

function drawStudioBack(r: Rect, id: string) {
  if (id === 'weightedCape') {
    for (let y = 47; y < 82; y++) {
      const drift = Math.floor((y - 47) / 6), left = 34 - drift, right = 66 + drift, color = blanketRow(y);
      r(left, y, right - left, 1, color); r(right - 7, y, 7, 1, mix(color, PLAYER_INK, .22));
      if (y === 81) for (let x = left; x < right; x += 2) r(x, 82, 1, 4, x > right - 8 ? mix(BLANKET[1], PLAYER_INK, .22) : BLANKET[1]);
    }
    return;
  }
  if (id === 'tail') {
    // A fat ringed tail swinging up beside the leg, dark at the tip.
    const fur = '#9a8f8c', ring = '#3b3438';
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, x = 60 + 17 * Math.sin(t * 1.9), y = 72 - 28 * t * t + 6 * Math.sin(t * Math.PI), radius = 2.6 + 3.4 * Math.sin(Math.min(1, t * 1.25) * Math.PI * .62);
      const dark = Math.floor((.4 * t + .59 * t * t) * 9) % 2 === 0;
      for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
        if (dx * dx + dy * dy > radius * radius) continue;
        r(Math.round(x + dx), Math.round(y + dy), 1, 1, dark ? ring : dx + dy < -radius * .5 ? '#c4bab4' : dx + dy > radius * .8 ? '#6f6464' : fur);
      }
    }
    return;
  }
  const cape = CAPE_PALETTES[id];
  if (cape) {
    const [base, fold, edge] = cape;
    for (let y = 47; y < 89; y++) {
      const drift = Math.floor((y - 47) / 4);
      const left = 38 - drift, right = 64 + drift + Math.floor(drift / 2);
      r(left, y, right - left, 1, base);
      r(right - 6, y, 6, 1, fold);
      if (y >= 83) r(left + 2, y, 2, 1, edge);
      if (y >= 87) r(left + 2, y, right - left - 4, 1, edge);
    }
    return;
  }
  if (id === 'batWings') {
    for (const [x, dir] of [[38, -1], [63, 1]] as const) {
      for (let i = 0; i < 27; i++) {
        const top = 49 - Math.floor(i / 2);
        const bottom = 70 - Math.floor(i / 2) - (i % 9 >= 4 ? 4 : 0);
        r(x + i * dir, top, 1, bottom - top, '#5a3974');
        r(x + i * dir, top, 1, 2, '#825798');
        r(x + i * dir, bottom - 4, 1, 4, '#3b284f');
      }
    }
    return;
  }
  if (id === 'blackWings' || id === 'angelWings' || id === 'glitchWings') {
    const [base, shadow, edge] = id === 'angelWings' ? ['#c4c5d4', '#82849e', '#efebea']
      : id === 'glitchWings' ? ['#445474', '#28354f', '#73b5bf'] : ['#333950', '#222439', '#6579a1'];
    for (const [x, dir] of [[39, -1], [62, 1]] as const) for (let i = 0; i < 26; i++) {
      const top = 47 - Math.floor(i / 2), tall = 29 - Math.floor(i * .75) - (i % 6 >= 4 ? 3 : 0);
      r(x + i * dir, top, 1, tall, base);
      r(x + i * dir, top + Math.floor(tall * .55), 1, Math.ceil(tall * .45), shadow);
      r(x + i * dir, top, 1, 2, edge);
    }
    return;
  }
  drawBack(fitWardrobeRect(r, BACK_X, BACK_Y), id);
}

const SHOE_STYLES: Record<string, ShoeStyle> = {
  boots: { upper: '#6b4423', trim: '#c18d57', sole: '#2b1a10', cut: 'boot' },
  heroBoots: { upper: '#2b3040', trim: '#ff8a2a', sole: '#e0661a', cut: 'boot' },
  warriorBoots: { upper: '#f7c62f', trim: '#fff0a6', sole: '#c2861a', cut: 'boot' },
  cosmicBoots: { upper: '#0e1a5a', trim: '#ffd166', sole: '#6fd3ff', cut: 'boot', effect: 'spark' },
  magmaBoots: { upper: '#42140b', trim: F_EMBER, sole: F_LAVA, cut: 'boot', effect: 'flame' },
  rocket: { upper: '#adb8c9', trim: '#e2ebfa', sole: '#414f68', cut: 'boot', effect: 'flame' },
  sandals: { upper: '#8a5a2b', trim: '#b12735', sole: '#8a5a2b', cut: 'sandal' },
  iceSkates: { upper: I_FROST, trim: I_SNOW, sole: I_DEEP, effect: 'blade' },
  glitch: { upper: G_DARK, trim: G_WHITE, sole: G_CYAN, effect: 'glitch' },
  candyCane: { upper: '#e8323c', trim: WHITE, sole: WHITE, effect: 'candy' },
  batKicks: { upper: '#332147', trim: '#aa7fe1', sole: '#5a2d91', effect: 'bat' },
  lava: { upper: '#ff4d1a', trim: '#ffe0a1', sole: '#873b38' },
  midnight: { upper: '#262b6b', trim: '#8984ca', sole: '#22233a' },
  chrome: { upper: '#d8dee8', trim: '#7688a0', sole: '#b1becf' },
  stardust: { upper: '#ffe7a3', trim: '#f7cf74', sole: '#b39868', effect: 'spark' },
};

function arcadeShoeStyle(id: string, outfit: Outfit): ShoeStyle {
  if (id === 'team') {
    switch (outfit.kind) {
      case 'suit': case 'tux': case 'marchingBand': case 'conductor': return { upper: '#292530', trim: '#675c6d', sole: '#201a26', cut: 'dress' };
      case 'cruiseCoat': return { upper: '#f1eee6', trim: '#b9a06a', sole: '#8a6a3c', cut: 'dress' };
      case 'santa': case 'wizard': case 'royal': case 'sovereign':
        return { upper: mix(outfit.main, OUTLINE, .65), trim: outfit.trim, sole: '#201a26', cut: 'boot' };
      default: return { upper: outfit.main, trim: outfit.trim, sole: WHITE };
    }
  }
  return SHOE_STYLES[id] ?? { upper: colorHex(SHOES, id), trim: id === 'white' ? '#aab9c9' : WHITE, sole: WHITE };
}

type StudioPose = { stance: ArcadeStance; eyes: Appearance['eyeStyle']; expression: Appearance['expression'] };
function studioPose(outfit: Outfit): StudioPose {
  switch (outfit.kind) {
    case 'jersey': return { stance: 'athletic', eyes: 'steady', expression: 'neutral' };
    case 'hoodie': case 'tee': case 'hawaiian': case 'flannel': case 'kiteTunic': case 'poncho': case 'ranger': case 'beekeeper': case 'leafCoat': case 'overalls': return { stance: 'relaxed', eyes: 'relaxed', expression: 'smile' };
    case 'varsity': case 'santa': case 'ringerTee': case 'popcornCoat': case 'warmupRobe': case 'dockhand': case 'skiSuit': return { stance: 'relaxed', eyes: 'steady', expression: 'grin' };
    case 'suit': case 'tux': case 'royal': case 'choirRobe': case 'conductor': case 'marchingBand': return { stance: 'formal', eyes: 'steady', expression: 'neutral' };
    case 'wizard': case 'sovereign': case 'cruiseCoat': return { stance: 'formal', eyes: 'focused', expression: 'determined' };
    default: return { stance: 'athletic', eyes: 'focused', expression: 'determined' };
  }
}

/** Give each style one recognizable cut or emblem before adding a second colour. */
function drawStudioOutfit(r: Rect, free: Rect, cut: GarmentCut, outfit: Outfit, stance: ArcadeStance) {
  const main = flatCloth(outfit.main), trim = flatCloth(outfit.trim);
  const dark = flatCloth('#292d3b'), denim = flatCloth('#465e7e');
  const long = (top = main, pants = main) => { cut.top(top); cut.long(top); cut.trousers(pants); };
  const short = (top = main, pants = trim) => { cut.top(top); cut.short(top); cut.trousers(pants); };
  switch (outfit.kind) {
    case 'jersey': return;
    case 'hoodie':
      long(main, dark);
      r(43, 47, 15, 2, main.d); r(46, 49, 10, 2, main.d);
      r(46, 60, 9, 2, main.l); r(44, 62, 13, 3, main.d);
      if (outfit.id === 'uglySweater') {
        r(40, 55, 20, 1, trim.c); r(40, 59, 20, 1, trim.c);
        for (const x of [43, 49, 55]) r(x, 57, 2, 1, trim.c);
      }
      return;
    case 'tee':
      short(); r(45, 48, 11, 2, main.d);
      return;
    case 'varsity':
      cut.top(main); cut.long(trim); cut.trousers(denim);
      r(45, 47, 11, 3, main.d); r(49, 50, 2, 16, main.d);
      r(54, 53, 4, 4, trim.c); r(55, 54, 2, 2, main.c);
      return;
    case 'suit': case 'tux': {
      const cloth = flatCloth(mix(outfit.main, '#687f9b', .18));
      long(cloth, flatCloth(mix(outfit.main, '#738298', .34)));
      r(46, 48, 10, 4, WHITE); r(48, 52, 6, 5, WHITE); r(50, 57, 3, 2, WHITE);
      r(43, 49, 3, 4, cloth.l); r(45, 53, 3, 4, cloth.l); r(54, 51, 3, 4, cloth.d);
      if (outfit.kind === 'suit') r(50, 50, 3, 8, trim.c);
      else { r(47, 50, 8, 2, PLAYER_INK); r(50, 49, 2, 4, PLAYER_INK); }
      return;
    }
    case 'track':
      long(); r(49, 49, 2, 17, trim.c); r(58, 52, 2, 14, trim.c);
      return;
    case 'overalls': {
      // Dark denim over a striped shirt, with a wheat stalk in the bib pocket.
      const shirt = flatCloth('#f3ecd6'), stitch = mix(outfit.main, '#d8e4f4', .42), brass = '#e2b04a';
      short(shirt, main);
      for (let x = 33; x < 68; x += 4) r(x, 46, 2, 20, x > 57 ? trim.d : trim.c);
      r(42, 47, 4, 9, main.c); r(54, 47, 4, 9, main.d); r(42, 54, 16, 13, main.c); r(56, 55, 2, 12, main.d);
      r(42, 54, 16, 1, stitch); r(42, 53, 4, 3, brass); r(54, 53, 4, 3, brass); r(43, 54, 2, 1, main.d); r(55, 54, 2, 1, main.d);
      r(46, 58, 8, 7, main.d); r(46, 58, 8, 1, stitch); r(46, 64, 8, 1, stitch);
      r(51, 55, 1, 4, '#c98f22'); r(50, 53, 3, 3, '#f0c65a'); r(51, 52, 1, 1, '#f0c65a');
      paintLegPads(r, stance, -6, 82, 13, 3, flatCloth(stitch));
      return;
    }
    case 'labcoat':
      long(main, dark); cut.coat(main, dark.c);
      r(47, 48, 6, 14, trim.c);
      return;
    case 'chef':
      long(main, trim);
      for (const x of [45, 54]) for (const y of [54, 60]) r(x, y, 2, 2, trim.c);
      return;
    case 'referee':
      short();
      for (const x of [40, 46, 52, 58]) r(x, 50, 2, 17, trim.c);
      return;
    case 'hawaiian':
      short();
      r(43, 52, 4, 4, '#efa5ad'); r(52, 59, 5, 4, WHITE); r(43, 63, 4, 3, trim.c);
      return;
    case 'santa':
      long();
      r(48, 48, 4, 19, trim.c); r(39, 66, 22, 3, trim.c);
      r(39, 61, 23, 3, '#3b2936'); r(48, 60, 5, 5, '#dab674');
      return;
    case 'armor':
      long(trim, trim);
      r(39, 47, 24, 3, main.d);
      r(41, 50, 19, 8, main.c); r(43, 58, 15, 5, main.c); r(45, 62, 11, 3, main.d);
      r(43, 51, 10, 2, main.l); r(57, 53, 3, 5, main.d);
      return;
    case 'astronaut':
      long(); r(43, 53, 14, 8, trim.c); r(46, 55, 8, 3, '#336d94');
      return;
    case 'schoolUniform':
      long(); r(44, 47, 13, 3, trim.c);
      r(49, 51, 2, 13, main.d); r(49, 55, 2, 2, trim.c);
      return;
    case 'sailor': drawSailor(r, cut, main, trim); return;
    case 'kimono': drawKimono(r, free, cut, main, trim); return;
    case 'corrupted':
      long();
      r(39, 65, 22, 3, trim.c);
      r(47, 52, 7, 6, trim.c);
      return;
    case 'skeleton':
      // A robe with the bones printed on: a spine, four ribs and a belt.
      long(); cut.coat(main, main.d);
      r(44, 48, 10, 2, trim.c); r(49, 50, 2, 13, trim.c);
      for (const [i, y] of [51, 54, 57, 60].entries()) { const w = i === 1 ? 14 : i === 3 ? 8 : 12; r(50 - (w >> 1), y, w, 1, trim.c); if (i < 3) { r(50 - (w >> 1), y + 1, 1, 1, trim.c); r(49 + (w >> 1), y + 1, 1, 1, trim.c); } }
      r(39, 64, 22, 2, trim.c);
      return;
    case 'royal': case 'sovereign': case 'wizard':
      long(main, flatCloth(main.d)); cut.coat(main, main.d);
      r(39, 47, 23, 3, outfit.kind === 'royal' && outfit.id !== 'sovereign' ? WHITE : trim.c);
      if (outfit.kind === 'sovereign') {
        r(43, 50, 4, 4, trim.c); r(46, 54, 4, 4, trim.c); r(49, 58, 4, 5, trim.c);
      } else if (outfit.kind === 'wizard') {
        r(48, 55, 2, 7, trim.c); r(45, 57, 8, 2, trim.c);
      } else r(49, 51, 3, 15, trim.c);
      r(38, 79, 22, 2, trim.c);
      return;
    default: drawCostume(outfit.kind, { r, free, cut, stance, main, trim });
  }
}

function drawArcadeHeadwear(r: Rect, id: string, hair: string) {
  switch (id) {
    case 'foxMask': {
      const porcelain = '#eee8e1', shadow = '#bdafbb', red = '#ba4251';
      r(40, 17, 7, 8, porcelain); r(42, 14, 4, 4, porcelain); r(60, 16, 6, 10, porcelain);
      r(41, 22, 26, 5, porcelain); r(39, 26, 30, 12, porcelain);
      r(42, 38, 23, 3, porcelain); r(47, 41, 14, 3, shadow); r(54, 43, 4, 2, shadow);
      r(43, 18, 3, 3, red); r(62, 18, 2, 3, red); r(52, 24, 4, 3, red);
      r(43, 30, 8, 2, red); r(59, 30, 7, 2, red); r(45, 32, 7, 2, PLAYER_INK); r(58, 32, 6, 2, PLAYER_INK);
      r(53, 38, 5, 2, PLAYER_INK); return;
    }
    case 'guardMask': {
      // A beekeeper's straw hat with a dark net hanging from the brim, gathered at the neck. One bee is still interested.
      const straw = flatCloth('#e3bd6c'), net = '#262a38', thread = '#596178';
      for (let y = 17; y < 44; y++) {
        const swell = Math.round(5 * Math.sin((y - 16) / 28 * Math.PI)) - (y > 40 ? y - 40 : 0);
        const left = 35 - swell, right = 65 + swell;
        r(left, y, right - left, 1, net);
        for (let x = left + (y % 4 < 2 ? 1 : 3); x < right; x += 4) if (y % 2 === 0) r(x, y, 1, 1, thread);
        r(left, y, 1, 1, thread);
      }
      r(37, 43, 27, 3, '#f1e6c8'); r(56, 43, 8, 3, '#c9b98f');
      pixelShape(r, straw.c, [[37, 14], [38, 6], [43, 1], [57, 1], [62, 6], [64, 14]]); r(41, 3, 8, 2, '#f7dc9a'); r(58, 5, 5, 9, straw.d);
      r(37, 11, 27, 3, '#8a5a2b');
      r(28, 14, 44, 3, straw.c); r(25, 16, 50, 3, straw.c); r(30, 14, 26, 1, '#f7dc9a'); r(25, 18, 50, 1, straw.d); r(62, 15, 12, 3, straw.d);
      r(74, 27, 6, 4, '#ffc93c'); r(75, 27, 1, 4, PLAYER_INK); r(77, 27, 1, 4, PLAYER_INK); r(74, 25, 2, 2, '#e8f4ff'); r(77, 25, 2, 2, '#e8f4ff');
      return;
    }
    case 'ninjaBand': {
      // Thick terry cloth with one red and one blue stripe.
      const terry = '#f6f3ec', shadow = '#cfcad0';
      r(33, 17, 34, 8, terry); r(32, 18, 1, 7, terry); r(62, 17, 5, 8, shadow); r(35, 17, 22, 1, '#ffffff');
      r(32, 19, 30, 1, '#d8323f'); r(32, 20, 30, 1, '#d8323f'); r(62, 19, 5, 2, '#a32634');
      r(32, 22, 30, 1, '#2f66c4'); r(32, 23, 30, 1, '#2f66c4'); r(62, 22, 5, 2, '#234c94');
      for (let x = 34; x < 62; x += 3) { r(x, 18, 1, 1, shadow); r(x + 1, 21, 1, 1, shadow); r(x, 24, 1, 1, shadow); }
      return;
    }
    case 'strawHat': {
      // Rounded crown, and a brim so wide that it droops in waves.
      const straw = flatCloth('#efcf86'), weave = '#cfa654';
      pixelShape(r, straw.c, [[21, 21], [27, 16], [38, 13], [62, 13], [73, 16], [79, 21], [81, 27], [77, 28], [71, 24], [64, 23], [56, 21], [46, 21], [38, 23], [30, 25], [23, 29], [19, 27]]);
      pixelShape(r, weave, [[19, 27], [23, 27], [30, 23], [38, 21], [46, 19], [56, 19], [64, 21], [71, 22], [77, 26], [81, 25], [81, 27], [77, 28], [71, 24], [64, 23], [56, 21], [46, 21], [38, 23], [30, 25], [23, 29], [19, 28]]);
      pixelShape(r, straw.c, [[36, 15], [36, 9], [39, 3], [45, -1], [56, -1], [61, 3], [64, 9], [64, 15]]);
      r(42, 1, 9, 2, '#fbe7b2'); r(39, 4, 5, 3, '#fbe7b2'); r(60, 5, 3, 6, weave); r(28, 17, 8, 1, '#fbe7b2'); r(66, 17, 8, 1, weave);
      r(36, 11, 28, 4, '#4f9a55'); r(36, 11, 20, 1, '#74bd78'); r(58, 11, 6, 4, '#37703d'); r(36, 15, 28, 1, weave);
      stamp(r, 53, 7, ['...##...', '.######.', '.##oo##.', '##oooo##', '##oooo##', '.##oo##.', '.######.', '...##...'], { '#': '#ffffff', o: '#f6b92f' });
      return;
    }
    case 'pumpkinHead': {
      const pumpkin = '#e06b29', rib = '#a94a30', glow = '#ffda81';
      r(48, 5, 5, 5, '#658450'); r(51, 4, 5, 2, '#91a260');
      r(36, 11, 29, 4, pumpkin); r(33, 15, 36, 5, pumpkin); r(31, 20, 40, 19, pumpkin);
      r(34, 39, 35, 4, pumpkin); r(39, 43, 25, 3, pumpkin);
      r(38, 17, 3, 15, '#f0934e'); r(63, 17, 3, 24, rib);
      r(44, 27, 7, 4, glow); r(46, 25, 4, 2, glow); r(56, 27, 7, 4, glow); r(57, 25, 4, 2, glow);
      r(43, 35, 6, 2, glow); r(47, 37, 14, 3, glow); r(58, 35, 6, 2, glow);
      r(51, 36, 3, 2, rib); return;
    }
    case 'crown': case 'blueCrown': case 'iceCrown': case 'flameCrown': {
      const [metal, shadow, jewel] = id === 'iceCrown' ? ['#b8dce6', '#577990', '#f4f5de']
        : id === 'flameCrown' ? ['#a44a38', '#5b2c36', '#f5b16c']
        : id === 'blueCrown' ? ['#688ec6', '#394e80', '#ebc276'] : ['#d5a760', '#80593d', '#ab566e'];
      r(34, 10, 32, 7, metal); r(35, 5, 5, 7, metal); r(49, 2, 5, 10, metal); r(60, 6, 5, 6, metal);
      r(35, 16, 30, 2, shadow); r(49, 11, 6, 3, jewel); r(51, 10, 2, 5, jewel);
      return;
    }
    case 'propeller':
      drawClassicHeadwear(r, 'cap', '#4da3ff', hair);
      r(48, 1, 3, 5, '#ffd166'); r(39, 1, 10, 2, '#e8322e'); r(50, 0, 9, 2, '#6fdc93');
      return;
    case 'santaHat': {
      const red = flatCloth('#c8102e');
      r(43, 2, 18, 3, red.c); r(39, 5, 26, 3, red.c); r(35, 8, 33, 4, red.c);
      r(33, 12, 30, 6, red.c); r(62, 9, 7, 7, red.d); r(69, 12, 4, 5, red.d);
      r(32, 17, 33, 5, WHITE); r(69, 15, 6, 6, WHITE);
      return;
    }
  }
  drawCustomHat(fitWardrobeRect(r, HEAD_X, HAT_Y), id, hair);
}

/** Special hair and beards are cut from flat shapes: gather them into one silhouette, light it like the player's hair, then add bands, ice and sparks. */
function lightHair(r: Rect, tones: HeadPalette, hair: Shade, draw: (layer: Rect) => void) {
  const mask = new PixelMask(), extras: Parameters<Rect>[] = [];
  let drawn = false;
  draw((x, y, w, h, color) => {
    if (color === hair.c || color === hair.l || color === hair.d) { mask.rect(x, y, w, h); drawn = true; } else extras.push([x, y, w, h, color]);
  });
  if (drawn) paintHair(r, mask, tones, 'swept');
  for (const extra of extras) r(...extra);
}

export function buildAvatarGrid({ look, team }: AvatarOptions): { grid: SpriteGrid; aura: SpriteGrid } {
  const o = outfitDef(look.outfit);
  const skinHex = colorHex(SKINS, look.skin), hairHex = colorHex(HAIR_COLORS, look.hairColor);
  const skinBase = patterned(skinHex) ? SKIN_KEY : skinHex, hairBase = patterned(hairHex) ? HAIR_KEY : hairHex;
  const classicHair = (HAIR_STYLES as readonly string[]).includes(look.hair), classicBeard = (BEARD_STYLES as readonly string[]).includes(look.beard);
  const classicHat = (HAT_STYLES as readonly string[]).includes(look.hat);
  const covered = coversCrown(look.hat);
  const helmet = look.hat === 'guardMask' || look.hat === 'pumpkinHead';
  const layeredHair = !classicHair || covered;
  const hairStyle = layeredHair ? 'bald' : look.hair as HairStyle;
  const kit = outfitKit(look, team);
  const jersey = o.kind === 'jersey';
  const teamShoes = jersey && look.shoes === 'team';
  const { stance, eyes, expression } = studioPose(o);
  const native = nativePlayerGrid({
    playerId: BODY_ID, primary: kit.primary, secondary: kit.secondary, jerseyNumber: kit.number, jerseyStyle: o.style, uniform: jersey, stance, legs: jersey, shoes: teamShoes,
    appearance: { skinHex: skinBase, hairHex: hairBase, hairStyle,
      beardStyle: 'none', hatStyle: 'none',
      hatHex: kit.primary, eyeStyle: eyes, expression },
  });
  const grid: SpriteGrid = Array.from({ length: GRID_SIZE }, (_, y) => Array.from({ length: GRID_SIZE }, (_, x) => native[y - GRID_PAD]?.[x - GRID_PAD] ?? null));
  type Paint = (x: number, y: number, color: string) => void;
  const brush = (paint: Paint): Rect => (x, y, w, h, color) => {
    paintSpriteRect(x + AVATAR_PAD, y + AVATAR_PAD, w, h, (column, row) => {
      if (row >= 0 && row < GRID_SIZE && column >= 0 && column < GRID_SIZE) paint(column, row, color);
    });
  };
  const r = brush((x, y, color) => { grid[y][x] = color; });
  const skin = arcadeSkinShade(skinBase), hair: Shade = { c: hairBase, l: mix(hairBase, '#a8a0b4', .18), d: mix(hairBase, OUTLINE, .25) };

  if (!jersey) {
    drawArcadeLowerLegs(brush((x, y, color) => { grid[y][x] ??= color; }), skin, stance);
    const coverage = new Uint8Array(GRID_SIZE * GRID_SIZE);
    const cloth = brush((x, y, color) => { coverage[y * GRID_SIZE + x] = 1; grid[y][x] = color; });
    const cut = arcadeGarmentCut(cloth, stance);
    const detail = brush((x, y, color) => { if (coverage[y * GRID_SIZE + x]) grid[y][x] = color; });
    drawStudioOutfit(detail, cloth, cut, o, stance);
    drawArcadeHands(r, skin, stance);
  }
  if (!teamShoes) drawArcadeShoes(r, arcadeShoeStyle(look.shoes, o), skin, stance);
  // Scarves and straps go underneath long hair. Smaller ornaments fasten on
  // the front of the collar, below the chin and above a jersey's first digit.
  const ornament = ['headphones', 'bowtie', 'goldChain', 'silverChain', 'medal', 'whistle'].includes(look.neck);
  if (!ornament) drawNeck(r, look.neck);

  if (helmet) {
    // Closed helmets replace the skull. Retain the neck and the collar below it.
    for (let i = 0; i < GRID_PAD + 45; i++) grid[i].fill(null);
  } else {
    const tones = headPalette(skinBase, hairBase);
    if (layeredHair) {
      const cut = classicHair ? look.hair as HairStyle : 'short';
      drawPlayerHair(r, cut, tones, { covered, bead: kit.secondary });
      drawEar(r, NEAR_EAR, tones);
      if (!classicHair) lightHair(r, tones, hair, layer => drawStudioHair(layer, look.hair, hair, tones, covered));
    }
    if (classicBeard) {
      drawPlayerBeard(r, look.beard as BeardStyle, tones);
    } else lightHair(r, tones, hair, layer => drawBeard(fitWardrobeRect(layer, EYE_X, jersey ? JERSEY_BEARD_Y : BEARD_Y), look.beard, hair));
    if (look.hat !== 'foxMask') drawArcadeEyewear(r, look.eyes);
  }
  if (classicHat) drawClassicHeadwear(r, look.hat, /^#[\da-f]{6}$/i.test(kit.primary) ? kit.primary : o.main, hairBase, look.hair);
  else drawArcadeHeadwear(r, look.hat, hairBase);
  if (ornament) drawNeck(r, look.neck);
  if (look.neck !== 'none') {
    const background: SpriteGrid = grid.map(row => row.map(() => null));
    drawStudioBack(brush((x, y, color) => { background[y][x] = color; }), look.neck);
    grid.forEach((row, y) => row.forEach((color, x) => { if (!color) row[x] = background[y][x]; }));
  }

  // Rainbow and glitch skin and hair: every shade of the stand-in colour takes the pattern at that spot, keeping its shading.
  if (patterned(skinHex) || patterned(hairHex)) {
    type Recolor = (x: number, y: number) => string;
    const shades = new Map<string, Recolor>();
    const skinAt: Recolor = (x, y) => patternAt(skinHex, x, y, '#4a5478'), hairAt: Recolor = (x, y) => patternAt(hairHex, x, y, G_DARK);
    const add = (key: string, at: Recolor, toward: string, amt: number) => shades.set(mix(key, toward, amt), (x, y) => mix(at(x, y), toward, amt));
    if (patterned(skinHex)) {
      shades.set(SKIN_KEY, skinAt);
      add(SKIN_KEY, skinAt, PLAYER_INK, ARCADE_SKIN_SHADOW); add(SKIN_KEY, skinAt, PLAYER_INK, .69);
      add(SKIN_KEY, skinAt, '#ffe2af', .23); add(SKIN_KEY, skinAt, '#442329', .39);
    }
    if (patterned(hairHex)) {
      shades.set(HAIR_KEY, hairAt);
      add(HAIR_KEY, hairAt, '#a8a0b4', .18); add(HAIR_KEY, hairAt, OUTLINE, .25); add(HAIR_KEY, hairAt, '#77606b', .34);
      const curlKey = mix(mix(HAIR_KEY, '#77606b', .34), HAIR_KEY, .35);
      shades.set(curlKey, (x, y) => {
        const base = hairAt(x, y);
        return mix(mix(base, '#77606b', .34), base, .35);
      });
    }
    // The head's own ramps, stubble and fades: the same shading, worked out from the pattern at that spot.
    const head = headPalette(skinBase, hairBase);
    for (const name of Object.keys(HEAD_TONES) as HeadTone[]) {
      const tone: (skin: string, hair: string) => string = HEAD_TONES[name];
      if (head[name] === skinBase || head[name] === hairBase) continue;
      shades.set(head[name], (x, y) => tone(patterned(skinHex) ? skinAt(x, y) : skinBase, patterned(hairHex) ? hairAt(x, y) : hairBase));
    }
    for (let y = 0; y < grid.length; y++) for (let x = 0; x < grid[0].length; x++) {
      const c = grid[y][x];
      const f = c ? shades.get(c) : undefined;
      if (f) grid[y][x] = f(x * SPRITE_CELL, y * SPRITE_CELL);
    }
  }

  const outlined = outlineGrid(grid);
  return { grid: outlined, aura: auraCells(outlined, look.aura) };
}
export function buildAvatarSprite(opts: AvatarOptions): AvatarSprite {
  const { grid, aura } = buildAvatarGrid(opts);
  return { paths: gridToPaths(grid, SPRITE_CELL), aura: gridToPaths(aura, SPRITE_CELL), auraKind: opts.look.aura };
}

// ---------------------------------------------------------------- coaches and referees

export type FigurePose = 'down' | 'cross' | 'point' | 'up' | 'whistle';
export interface FigureOptions {
  id: string; skin: string; hair: string; hairStyle?: HairStyle; beard?: BeardStyle; glasses?: boolean;
  /** The outfit kind (suit, track, referee…) in its colours. */
  kind: Outfit['kind']; main: string; trim: string; pose?: FigurePose;
}
/**
 * A sideline figure (a head coach, a referee) on the same detailed body as the players: the face, hair and beard come
 * from the player renderer, the clothes from the character outfits, and the arms are posed for the sideline.
 */
export function buildFigureGrid({ id, skin, hair, hairStyle = 'short', beard = 'none', glasses = false, kind, main, trim, pose = 'down' }: FigureOptions): SpriteGrid {
  const grid = buildPlayerGrid({ playerId: id, primary: main, secondary: trim, jerseyNumber: null, appearance: { skinHex: skin, hairHex: hair, hairStyle, beardStyle: beard, hatStyle: 'none' } });
  const r: Rect = (x, y, w, h, c) => {
    for (let yy = Math.max(0, y); yy < Math.min(grid.length, y + h); yy++) for (let xx = Math.max(0, x); xx < Math.min(grid[0].length, x + w); xx++) grid[yy][xx] = c;
  };
  const skinShade = shade(skin);
  const outfit = { id: 'figure', name: '', rule: { level: 1 }, kind, main, trim } as Outfit;
  drawOutfit(r, outfit, { primary: main, secondary: trim });
  drawShoes(r, 'black', outfit, skinShade);
  if (glasses) drawFigureGlasses(r);
  if (pose !== 'down') {
    // Clear the hanging arms, then pose new ones in the outfit's sleeve colour.
    for (let y = 25; y < 38; y++) for (let x = 0; x < 40; x++) if (x < 12 || x > 27) grid[y][x] = null;
    const sleeve = kind === 'referee' || kind === 'tee' || kind === 'hawaiian' ? skinShade : shade(main);
    const cuff = kind === 'referee' ? '#f4f6fa' : sleeve.c;
    const armDown = (x: number) => { r(x, 25, 3, 9, sleeve.c); r(x, 25, 3, 3, cuff); r(x, 34, 3, 3, skin); };
    const armUp = (x: number) => { r(x, 12, 3, 14, sleeve.c); r(x, 22, 3, 4, cuff); r(x, 9, 3, 3, skin); };
    if (pose === 'cross') {
      r(9, 25, 3, 6, cuff); r(28, 25, 3, 6, cuff);
      r(11, 29, 18, 3, sleeve.c); r(11, 32, 18, 2, sleeve.d); r(10, 29, 2, 2, skin); r(28, 32, 2, 2, skin);
    } else if (pose === 'point') { armDown(9); r(28, 26, 9, 3, sleeve.c); r(28, 26, 3, 3, cuff); r(37, 26, 3, 3, skin); }
    else if (pose === 'up') { armUp(9); armUp(28); }
    else { armDown(9); armUp(28); }
  }
  return outlineGrid(grid);
}
const figureCache = new Map<string, SpritePath[]>();
export function buildFigureSprite(opts: FigureOptions): SpritePath[] {
  const key = JSON.stringify(opts);
  let hit = figureCache.get(key);
  if (!hit) { if (figureCache.size > 300) figureCache.clear(); hit = detailedSpritePaths(buildFigureGrid(opts)); figureCache.set(key, hit); }
  return hit;
}
