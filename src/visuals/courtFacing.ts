import type { ActionLook, CourtView } from './actionSprites';
import type { HeadView } from './arcadeHair';
import { drawPlayerHead } from './arcadeHead';
import { kitColor, PLAYER_PIXELS, PLAYER_NECK_Y } from './pixelPlayer';
import { buildPlayerGrid, playerTraits, type SpriteGrid } from './playerSprite';
import { headPalette } from './playerTones';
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

const HEAD_VIEWS: Record<CourtView, HeadView> = {
  front: 'front', frontLeft: 'angled', frontRight: 'angled', left: 'profile', right: 'profile', back: 'back', backLeft: 'back', backRight: 'back',
};

/** Face landmarks turn with the head. The avatar provides the jersey, palette and three-quarter face in both directions. */
export function courtTorso(look: ActionLook, view: CourtView): SpriteGrid {
  const head = HEAD_VIEWS[view];
  const grid = buildPlayerGrid({ ...look, view, pose: 'none', legs: false, head: head === 'angled' });
  const back = head === 'back', left = view === 'left' || view.endsWith('Left');
  if (look.jerseyNumber != null || look.jerseyLabel) courtNumber(grid, left);
  if (head === 'angled') return grid;
  const traits = playerTraits(look.playerId, look.appearance);
  const kit = kitColor(look.primary), trim = kitColor(look.secondary);
  for (let y = 0; y < PLAYER_NECK_Y; y++) grid[y].fill(null);
  // Center the kit when seen straight on, without reversing the digits.
  if (head !== 'profile') {
    const shift = left ? -2 : 2;
    for (let y = PLAYER_NECK_Y; y < grid.length; y++) {
      const row = grid[y];
      grid[y] = row.map((_, x) => row[x + shift] ?? null);
    }
  }
  const stamp: WardrobeRect = (x, y, w, h, color) => {
    const start = left ? PLAYER_PIXELS - x - w : x;
    for (let i = Math.max(0, y); i < Math.min(grid.length, y + h); i++) grid[i].fill(color, Math.max(0, start), Math.max(0, start + w));
  };
  const tones = headPalette(traits.skin, traits.hair);
  if (back) {
    // The back of the tank rises to the nape.
    stamp(43, 46, 12, 6, kit); stamp(43, 47, 12, 1, trim);
    stamp(43, 41, 12, 6, tones.skin); stamp(52, 41, 3, 6, tones.skinShade); stamp(43, 42, 12, 2, tones.skinDeep);
  } else {
    stamp(43, 41, 11, 7, tones.skin); stamp(51, 41, 3, 7, tones.skinShade); stamp(43, 45, 11, 2, tones.skinDeep);
  }
  drawPlayerHead(stamp, traits, { view: head, age: look.age, eyeColor: look.appearance?.eyeColor, bead: look.secondary });
  return grid;
}
