import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildPlayerSprite, buildPlayerGrid, outlineGrid, playerTraits, detailedSpritePaths, HAIR_STYLES, BEARD_STYLES, HAT_STYLES } from '../visuals/playerSprite';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { courtTorso } from '../visuals/courtFacing';
import { clothPalette, headPalette } from '../visuals/playerTones';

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

  it('matches the native 96px guard artwork cell for cell', () => {
    const grid = outlineGrid(buildPlayerGrid({
      playerId: 'Reference guard', primary: '#096459', secondary: '#fbe1af', jerseyLabel: '07',
      appearance: { skinHex: '#a65b31', hairHex: '#21151a', hairStyle: 'twists', hatStyle: 'none', beardStyle: 'none', expression: 'neutral', eyeStyle: 'steady' },
    }));
    const fingerprint = createHash('sha256').update(JSON.stringify(grid)).digest('hex');
    expect(fingerprint).toBe('597a0cf4a3b5321110f1be9b30062cdf54683fb75fe8f2284551d9b9f5be5bc1');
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

  it('shades every skin, hair and kit colour into tones that can be told apart', () => {
    for (const skin of ['#ffe0bd', '#c68a5a', '#3d2616']) for (const hair of ['#0b0b0b', '#b8860b', '#f4f4f4']) {
      const t = headPalette(skin, hair);
      expect(new Set([t.skin, t.skinLight, t.skinShade, t.skinDeep, t.lip, t.line]).size, skin).toBe(6);
      expect(new Set([t.hairDeep, t.hair, t.hairLight, t.hairShine]).size, hair).toBe(4);
      expect([t.skin, t.hair]).toEqual([skin, hair]);
    }
    for (const kit of ['#000000', '#ffffff', '#1d428a']) expect(new Set([clothPalette(kit).base, clothPalette(kit).shade, clothPalette(kit).light]).size, kit).toBeGreaterThan(kit === '#1d428a' ? 2 : 1);
  });

  it('leaves no beard, eyes or loose braids on the back of a turned player', () => {
    const look = { ...player, appearance: { skinHex: '#f2c9a0', hairHex: '#8a3a1a', hairStyle: 'bald' as const, beardStyle: 'lumberjackXL' as const, hatStyle: 'none' as const } };
    const beard = headPalette('#f2c9a0', '#8a3a1a');
    const tones = new Set([beard.hair, beard.hairShade, beard.hairLight]);
    expect(courtTorso(look, 'front').flat().some(cell => cell && tones.has(cell))).toBe(true);
    for (const view of ['back', 'backLeft', 'backRight'] as const) expect(courtTorso(look, view).flat().some(cell => cell && tones.has(cell)), view).toBe(false);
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
    // The portrait is the top of the same drawing: every colour starts exactly like the full body, and stops at the crop.
    const art = (html: string) => new Map([...html.matchAll(/<path fill="(#[\da-f]{6})" d="([^"]*)"/g)].map(([, fill, d]) => [fill, d]));
    const whole = art(full), head = art(portrait);
    expect(head.size).toBeGreaterThan(10);
    for (const [fill, d] of head) expect(whole.get(fill)?.startsWith(d), fill).toBe(true);
    expect(portrait.length).toBeLessThan(full.length);
  });
});
