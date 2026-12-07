/** One square artwork cell occupies three units in the existing court coordinate system. */
export const SPRITE_CELL = 3;

export function paintSpriteRect(x: number, y: number, w: number, h: number, paint: (column: number, row: number) => void) {
  if (w <= 0 || h <= 0) return;
  const left = Math.round(x / SPRITE_CELL), top = Math.round(y / SPRITE_CELL);
  const right = Math.max(left + 1, Math.round((x + w) / SPRITE_CELL));
  const bottom = Math.max(top + 1, Math.round((y + h) / SPRITE_CELL));
  for (let row = top; row < bottom; row++) {
    for (let column = left; column < right; column++) paint(column, row);
  }
}
