import type { ActionLook, CourtView } from './actionSprites';
import { coversCrown, drawClassicHeadwear, PLAYER_INK } from './arcadeFace';
import { drawClassicBeard, drawFittedHair } from './arcadeHair';
import { PLAYER_PIXELS, PLAYER_NECK_Y } from './pixelPlayer';
import { pixelShape } from './pixelShapes';
import { buildPlayerGrid, mix, playerTraits, type SpriteGrid } from './playerSprite';
import type { WardrobeRect } from './wardrobeFit';

/** Preserve the native colors and digits. At broadcast scale a one-cell
 * stroke is less than a screen pixel, so expand the lettering into the
 * spare fabric on either side without resampling the player's face. */
function courtNumber(grid:SpriteGrid, left:boolean) {
  const x = left ? 40 : 45;
  const rows = grid.slice(54,61).map(r=>r.slice(x,x+11));
  const columns = [0,0,1,2,3,4,4,5,5,6,6,7,8,9,10,10];
  [0,0,1,2,3,3,4,5,6,6].forEach((row,y)=>{
    const cells = rows[row];
    columns.forEach((column,i)=>{grid[54+y][x-2+i]=cells[column];});
  });
}

/** Face landmarks turn with the head. The avatar provides the jersey, hair,
 * accessories, palette and three-quarter face in both directions. */
export function courtTorso(look: ActionLook, view: CourtView): SpriteGrid {
  const base = { ...look, view, pose: 'none' as const, legs: false };
  const t = playerTraits(look.playerId, look.appearance);
  const grid = buildPlayerGrid({...base, appearance: {...look.appearance, beardStyle: 'none'}});
  const left = view === 'left' || view.endsWith('Left');
  const angled = view === 'frontLeft' || view === 'frontRight';
  const profile = view === 'right' || view === 'left';
  const back = view.startsWith('back');
  if(look.jerseyNumber!=null || look.jerseyLabel) courtNumber(grid,left);
  if(!angled) for (let y = 0; y < PLAYER_NECK_Y; y++) grid[y].fill(null);
  // Center the kit when seen straight on, without reversing the digits.
  if (!profile && !angled) {
    const shift = left ? -2 : 2;
    for (let y = PLAYER_NECK_Y; y < grid.length; y++) {
      const row = grid[y];
      grid[y] = row.map((_, x) => row[x + shift] ?? null);
    }
  }
  const stamp: WardrobeRect = (x, y, w, h, color) => {
    const start = left ? PLAYER_PIXELS - x - w : x;
    for (let i = y; i < y + h; i++) grid[i].fill(color, start, start + w);
  };
  const { skin, hair, hairStyle, hatStyle } = t;
  const shade = mix(skin, '#442329', .39), lip = mix(skin, PLAYER_INK, .69);
  const fade = mix(hair, skin, .56), glint = mix(hair, '#77606b', .34);
  // Keep the whole beard attached to the jaw, even when it turns. The
  // longest cuts taper over the collar and stop above the jersey number.
  const beard: WardrobeRect = (x, y, w, height, color) => {
    const edge = (n:number) => angled ? n : profile ? Math.round(56+(n-51)*.8)
      : n-(w<16 && x>=49 && x<60 && y<43 ? 5 : 2);
    stamp(edge(x),y,edge(x+w)-edge(x),height,color);
  };
  const facialHair = () => drawClassicBeard(beard,t.beardStyle,hair,glint,mix(hair,skin,.32));
  if (angled) {
    facialHair();
    return grid;
  }
  stamp(44, 41, 10, 6, shade);
  if (back) {
    const kit = grid[52][48]!, trim = grid[67][48]!;
    stamp(42, 47, 14, 5, kit);
    stamp(42, 47, 14, 1, trim);
  }
  pixelShape(stamp, skin, [[32,24],[35,17],[41,12],[48,11],[57,12],[63,16],[65,22],
    [65,34],[62,40],[55,45],[43,45],[36,40],[32,34]]);
  pixelShape(stamp, shade, [[63,17],[65,22],[65,34],[62,40],[55,45],[43,45],
    [39,42],[54,42],[61,38],[63,32]]);
  const ear = (x: number) => {
    stamp(x, 29, 5, 7, skin);
    stamp(x + 1, 31, 3, 3, shade);
    stamp(x, 33, 3, 2, skin);
  };
  const cut = coversCrown(hatStyle) && hairStyle !== 'bald' ? 'lowFade' : hairStyle;
  if (cut !== 'bald') {
    const cropped = /Fade|buzzCut|waves|undercut/.test(cut);
    if (!cut.startsWith('mohawk')) {
      const end = profile ? 45 : view === 'back' ? 64 : 60;
      if (back || profile) {
        // The fade graduates into the nape. Leave the near ear exposed.
        pixelShape(stamp, cropped ? fade : hair, [[33,19],[end,19],[end,30],
          [end-3,34],[end-6,37],[39,37],[34,33]]);
        stamp(33, 19, end - 33, cropped ? 4 : 9, hair);
        if (hairStyle === 'cornrows' || hairStyle === 'boxBraids') {
          for (let x = 36; x < end - 3; x += 6) stamp(x, 21, 2, 15, fade);
        }
        if (back && (hairStyle === 'dreadsLong' || hairStyle === 'boxBraids')) {
          for (let x = 35; x < end; x += 5) stamp(x, 31, 4, 13 + x % 3, hair);
        }
      }
    } else if (back) {
      const w = cut === 'mohawkThin' ? 6 : 12;
      stamp(49 - w / 2, 15, w, 23, hair);
    }
    drawFittedHair(stamp, hairStyle, hair, glint, fade, coversCrown(hatStyle));
    if (look.age != null && look.age >= 36) stamp(36, 23, 2, 3, look.age >= 43 ? '#c6bec4' : '#a79caa');
  }
  if (profile) {
    ear(42);
    stamp(64, 32, 3, 4, skin);
    stamp(65, 35, 2, 1, shade);
  } else {
    ear(view === 'backRight' || view === 'backLeft' ? 38 : 29);
    ear(63);
  }
  if (!back) {
    const h = t.eyeStyle === 'wide' ? 7 : t.eyeStyle === 'relaxed' ? 4 : 6;
    const iris = mix(PLAYER_INK, t.eyeColor, .73);
    for (const x of profile ? [56] : [37, 52]) {
      const pupil = x + (profile ? 5 : 3);
      stamp(x, 25, 9, 2, lip);
      if (t.eyeStyle === 'focused') stamp(x + (x < 49 ? 6 : 0), 27, 3, 1, lip);
      stamp(x, 29, 9, h, '#fbeaca');
      stamp(x, 28, 9, 1, PLAYER_INK);
      stamp(pupil, 29, 4, h, PLAYER_INK);
      stamp(pupil + 1, 30, 2, h - 2, iris);
      stamp(pupil + 1, 30, 1, 1, '#fff5dc');
      if (t.goggles) {
        stamp(x - 2, 27, 13, 10, '#343047');
        stamp(x, 29, 9, 6, '#456779');
        stamp(x, 29, 5, 2, '#a1d1cf');
      }
    }
    if (!profile) stamp(48, 35, 3, 2, shade);
    const mouth = profile ? 56 : 45;
    stamp(mouth, 39, 8, 2, lip);
    if (t.expression === 'grin') stamp(mouth + 1, 39, 6, 1, '#fbeaca');
    if (t.expression === 'smile') stamp(mouth, 38, 2, 1, lip);
    facialHair();
  }
  if (t.goggles) {
    if (back || profile) stamp(profile ? 34 : 32, 30, profile ? 21 : 33, 2, '#343047');
    else stamp(48, 30, 3, 2, '#343047');
  }
  if (hatStyle) drawClassicHeadwear(stamp, hatStyle, t.hatColor, hair, hairStyle);
  return grid;
}
