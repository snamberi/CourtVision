import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildPlayerSprite, buildPlayerGrid, outlineGrid, playerTraits, detailedSpritePaths, HAIR_STYLES, BEARD_STYLES, HAT_STYLES } from '../visuals/playerSprite';
import { PlayerAvatar } from '../components/PlayerAvatar';

const player = { playerId: 'Damon Cross', primary: '#552583', secondary: '#fdb927', jerseyNumber: 1 };

describe('pixel player identity and rendering', () => {
  it('keeps all character detail on whole pixel cells', () => {
    const paths = detailedSpritePaths([['#123456', '#123456'], ['#123456', '#123456']]);
    expect(paths).toEqual([{ fill: '#123456', d: 'M0 0h2v1h-2zM0 1h2v1h-2z' }]);
    expect(buildPlayerSprite(player).every(path => (path.d.match(/\d+(?:\.\d+)?/g) ?? []).every(value => Number.isInteger(Number(value))))).toBe(true);
  });

  it('draws every saved hair, beard and headwear option into a native 96px bitmap', () => {
    const looks = [
      ...HAIR_STYLES.map(hairStyle => ({ hairStyle })),
      ...BEARD_STYLES.map(beardStyle => ({ beardStyle })),
      ...HAT_STYLES.map(hatStyle => ({ hatStyle })),
    ];
    for (const appearance of looks) {
      const grid = buildPlayerGrid({ ...player, appearance });
      expect(grid).toHaveLength(96);
      expect(grid.every(row => row.length === 96)).toBe(true);
      expect(grid.flat().every(c => c === null || /^#[\da-f]{6}$/i.test(c))).toBe(true);
      expect(grid.flat().filter(Boolean).length).toBeGreaterThan(1400);
    }
  });

  it('keeps the existing identity choices for a known saved player', () => {
    expect(playerTraits('Damon Cross')).toMatchObject({
      skin: '#5c3a21', hair: '#2b1a10', hairStyle: 'shortWide',
      beardStyle: 'fullWide', hatStyle: 'headband', hatColor: '#6b21a8',
    });
    expect(buildPlayerSprite(player)).toEqual(buildPlayerSprite({ ...player }));
  });

  it('matches the original 96px reference artwork cell for cell', () => {
    const grid = outlineGrid(buildPlayerGrid({
      playerId: 'Reference guard', primary: '#096459', secondary: '#fbe1af', jerseyLabel: '07',
      appearance: { skinHex: '#a65b31', hairHex: '#21151a', hairStyle: 'twists', hatStyle: 'none', beardStyle: 'none', expression: 'neutral', eyeStyle: 'steady' },
    }));
    const fingerprint = createHash('sha256').update(JSON.stringify(grid)).digest('hex');
    expect(fingerprint).toBe('3bfaf05202638b973ecba2326547e66a3669401bcc23aba82a90524cdffbd19e');
  });

  it('gives the bald cut a rounded scalp in the selected skin tone', () => {
    for (const skinHex of ['#f2c9a0', '#a86b3c', '#3d2616']) {
      const grid = buildPlayerGrid({ ...player, appearance: { skinHex, hairStyle: 'bald', hatStyle: 'none', beardStyle: 'none' } });
      const crown = grid[12].flatMap((cell, x) => cell === skinHex ? [x] : []);
      const temple = grid[21].flatMap((cell, x) => cell === skinHex ? [x] : []);
      expect(crown.length).toBeGreaterThan(0);
      expect(temple.at(-1)! - temple[0]).toBeGreaterThan(crown.at(-1)! - crown[0]);
      expect(grid[16][32]).toBeNull();
    }
  });

  it('mirrors the hand-drawn face and keeps the uniform lettering readable', () => {
    const right = buildPlayerGrid({ ...player, jerseyLabel: '07', view: 'right' });
    const left = buildPlayerGrid({ ...player, jerseyLabel: '07', view: 'left' });
    expect(left.slice(0, 46)).toEqual(right.slice(0, 46).map(row => row.toReversed()));
    const label = (grid: typeof left, x: number) =>
      grid.slice(54, 61).map(row => row.slice(x, x + 11).map(cell => cell === player.secondary));
    expect(label(left, 40)).toEqual(label(right, 45));
  });

  it('changes the kit after a trade while retaining identity colors', () => {
    const original = buildPlayerSprite(player);
    const traded = buildPlayerSprite({ ...player, primary: '#003da5', secondary: '#f2a900' });
    expect(traded).not.toEqual(original);
    for (const color of ['#5c3a21', '#2b1a10', '#6b21a8']) {
      expect(traded.find((path) => path.fill === color)).toEqual(original.find((path) => path.fill === color));
    }
    expect(traded.some((path) => path.fill === '#003da5')).toBe(true);
  });

  it('handles missing numbers and imported colors without invalid SVG', () => {
    for (const jerseyNumber of [undefined, null, NaN, Infinity, -1, 123, 30]) {
      const paths = buildPlayerSprite({ ...player, primary: 'bad-color', secondary: '#abc', jerseyNumber });
      expect(paths.length).toBeGreaterThan(6);
      for (const path of paths) {
        expect(path.fill).toMatch(/^#[\da-f]{6}$/i);
        expect(path.d).not.toMatch(/NaN|Infinity|undefined/);
      }
    }
  });

  it('keeps SVG node counts small and uses matching art in both crops', () => {
    const props = { playerId: 'Damon Cross', teamId: 'test', jerseyNumber: 30 };
    const full = renderToStaticMarkup(<PlayerAvatar {...props} mode="full" size={160} />);
    const portrait = renderToStaticMarkup(<PlayerAvatar {...props} mode="portrait" size={24} />);
    expect(full).toContain('viewBox="0 0 96 96"');
    expect(portrait).toContain('viewBox="21 0 54 54"');
    expect(full).toContain('Damon Cross avatar');
    expect((full.match(/<path/g) ?? []).length).toBeLessThan(50);
    const artPaths = portrait.match(/<path[^>]*>/g)!;
    expect(artPaths.every((path) => full.includes(path))).toBe(true);
  });
});
