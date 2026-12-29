import { jerseyPattern, type JerseyStyle } from '../simulation/teamDesigns';
import { gridToPaths, mix, type SpriteGrid, type SpritePath } from './playerSprite';

/*
 * A jersey on its own, drawn pixel by pixel: the team's colours and pattern, its letters over a chunky number, light
 * on the left shoulder and folds down the right side. A retired one wears two rings of gold.
 */

/** Left half of the shirt, mirrored for the right: o edge, t trim, b cloth. */
const HALF = [
  '....oooo......', '....otbto.....', '....otbbto....', '....otbbbto...', '....otbbbbtoo.', '....otbbbbbttt', '....otbbbbbbbb', '....otbbbbbbbb',
  '....otbbbbbbbb', '...ottbbbbbbbb', '..ottbbbbbbbbb', '.ottbbbbbbbbbb', '.obbbbbbbbbbbb', '.obbbbbbbbbbbb', '.obbbbbbbbbbbb', '.obbbbbbbbbbbb',
  '.obbbbbbbbbbbb', '.obbbbbbbbbbbb', '.obbbbbbbbbbbb', '.obbbbbbbbbbbb', '.obbbbbbbbbbbb', '.obbbbbbbbbbbb', '.obbbbbbbbbbbb', '.obbbbbbbbbbbb',
  '.obbbbbbbbbbbb', '.obbbbbbbbbbbb', '.obbbbbbbbbbbb', '.otttttttttttt', '.obbbbbbbbbbbb', '..oooooooooooo',
];
const SMALL: Record<string, string> = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011',
  H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101',
  O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111',
  V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111',
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111',
  6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111',
};
export const JERSEY_W = 32, JERSEY_H = 34;
const INK = '#0b1018', GOLD = ['#ffe9a3', '#ffd166', '#c9862b'];
const bright = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; };

export function jerseyGrid({ primary, secondary, style, number, letters = '', retired = false }: { primary: string; secondary: string; style?: JerseyStyle; number: number; letters?: string; retired?: boolean }): SpriteGrid {
  const grid: SpriteGrid = Array.from({ length: JERSEY_H }, () => Array<string | null>(JERSEY_W).fill(null));
  const OX = 2, OY = 2, tint = (c: string, a: number) => a === 0 ? c : mix(c, a > 0 ? '#ffffff' : '#000000', Math.abs(a));
  // Trim that would vanish on the cloth is lifted until it shows.
  const trim = Math.abs(bright(primary) - bright(secondary)) < 0.12 ? tint(secondary, bright(primary) > 0.5 ? -0.55 : 0.6) : secondary;
  HALF.forEach((half, y) => {
    const row = half + [...half].reverse().join('');
    [...row].forEach((c, x) => {
      if (c === '.') return;
      if (c === 'o') { grid[y + OY][x + OX] = INK; return; }
      const pattern = c === 'b' && y >= 6 && y < 27 ? jerseyPattern(style, x - 2, (y - 6)) : 0;
      const band = style === 'stripe' && c === 'b' && (y === 24 || y === 25), side = style === 'split' && c === 'b' && x >= 20;
      let base = c === 't' || band || side ? trim : pattern >= 0.5 ? trim : pattern > 0 ? mix(primary, trim, pattern) : primary;
      const fold = x >= 24 ? -0.22 : x >= 21 ? -0.1 : x <= 3 ? 0.12 : x === 6 && y > 13 ? 0.08 : (x === 9 && y > 22) || (x === 18 && y > 20) ? -0.12 : y >= 28 ? -0.18 : 0;
      base = tint(base, fold);
      grid[y + OY][x + OX] = base;
    });
  });
  const light = bright(primary) < 0.62;
  const ink = light ? '#fff8e8' : '#141a26', under = light ? tint(trim, bright(trim) > 0.7 ? -0.6 : 0) : trim;
  const glyph = (ch: string, x: number, y: number, k: number, fill: string) => [...(SMALL[ch] ?? '')].forEach((bit, i) => {
    if (bit === '1') for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) { const gy = y + Math.floor(i / 3) * k + a, gx = x + i % 3 * k + b; if (grid[gy]?.[gx] && grid[gy][gx] !== INK) grid[gy][gx] = fill; }
  });
  const word = letters.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4), mid = OX + 14;
  [...word].forEach((ch, i) => glyph(ch, mid - Math.floor((word.length * 4 - 1) / 2) + i * 4, OY + 8, 1, ink));
  const digits = String(Math.max(0, Math.min(99, Math.round(number)))), wide = digits.length * 6 + (digits.length - 1) * 2, left = mid - wide / 2;
  [...digits].forEach((d, i) => { glyph(d, left + i * 8 + 1, OY + 16, 2, under); });
  [...digits].forEach((d, i) => { glyph(d, left + i * 8, OY + 15, 2, ink); });
  if (!retired) return grid;
  // Two rings of gold around the shirt, brighter toward the light.
  for (let ring = 0; ring < 2; ring++) {
    const edge: [number, number][] = [];
    for (let y = 0; y < JERSEY_H; y++) for (let x = 0; x < JERSEY_W; x++) if (!grid[y][x] && [[1, 0], [-1, 0], [0, 1], [0, -1], ...(ring ? [] : [[1, 1], [-1, 1], [1, -1], [-1, -1]])].some(([dx, dy]) => grid[y + dy]?.[x + dx])) edge.push([x, y]);
    for (const [x, y] of edge) grid[y][x] = ring ? GOLD[2] : x + y < 24 ? GOLD[0] : GOLD[1];
  }
  return grid;
}

export const jerseyPaths = (o: Parameters<typeof jerseyGrid>[0]): SpritePath[] => gridToPaths(jerseyGrid(o));
