import { describe, expect, it } from 'vitest';
import { BEARDS, DEFAULT_AVATAR, HAIRS, NECKS, OUTFITS, SHOES, type AvatarLook } from '../profile/avatar';
import { AVATAR_PAD, buildAvatarGrid } from '../visuals/avatarSprite';
import { buildPlayerGrid, outlineGrid } from '../visuals/playerSprite';
import { headPalette } from '../visuals/playerTones';

function avatar(options: Partial<AvatarLook>) {
  const { grid } = buildAvatarGrid({ look: { ...DEFAULT_AVATAR, ...options } });
  return grid.slice(AVATAR_PAD, -AVATAR_PAD).map(row => row.slice(AVATAR_PAD, -AVATAR_PAD));
}

describe('gear fitted to the 96 pixel player', () => {
  it('uses the same three-quarter face, headband and jersey as the player renderer', () => {
    for (const hairStyle of ['bald', 'twists', 'dreadsLong', 'afroLarge'] as const) {
      for (const hatStyle of ['cap', 'headband'] as const) {
        const native = outlineGrid(buildPlayerGrid({
          playerId: 'Test', primary: '#1d428a', secondary: '#ffc72c', jerseyNumber: 30, jerseyStyle: 'stripe',
          appearance: { skinHex: '#d9a066', hairHex: '#0b0b0b', hairStyle, beardStyle: 'none',
            hatStyle, hatHex: '#1d428a', eyeStyle: 'steady', expression: 'neutral' },
        }));
        const equipped = avatar({ outfit: 'jersey-blue', hair: hairStyle, hat: hatStyle });
        expect(equipped, hairStyle + ' ' + hatStyle).toEqual(native);
      }
    }
  });

  it('keeps both pupils behind clear lenses on every haircut', () => {
    for (const { id: hair } of HAIRS) {
      const head = avatar({ hair, eyes: 'glasses' });
      expect([head[32][50], head[32][62]], hair).toEqual(['#100b12', '#100b12']);
    }
  });

  it('tucks short hair under caps and connects ponytails and braids to the brim', () => {
    expect(avatar({ hair: 'afroLarge', hat: 'cap' })).toEqual(avatar({ hair: 'short', hat: 'cap' }));
    const { hairDeep, hairShade, hair: base, hairMid, hairLight, hairShine } = headPalette('#d9a066', '#0b0b0b');
    const blackHair = new Set([hairDeep, hairShade, base, hairMid, hairLight, hairShine]);
    for (const hair of ['ponytail', 'twinTails', 'dreadsLong', 'boxBraids']) {
      const head = avatar({ hair, hat: 'beanie' });
      for (let y = 22; y <= 37; y++) {
        expect(head[y].slice(22, 34).some(cell => cell && blackHair.has(cell)), hair + ' row ' + y).toBe(true);
      }
    }
  });

  it('keeps hair, ears and glasses inside a closed helmet', () => {
    for (const hat of ['guardMask', 'pumpkinHead']) {
      expect(avatar({ hat, hair: 'dreadsLong', eyes: 'skiGoggles', beard: 'wizard' })).toEqual(avatar({ hat }));
    }
  });

  it('leaves the whole jersey number readable under every beard and neck item', () => {
    const digits = (opts: Partial<AvatarLook>) => avatar({ ...opts, kitNumber: 88 })
      .slice(54, 61).map(row => row.slice(45, 56));
    const plain = digits({});
    for (const { id: beard } of BEARDS) expect(digits({ beard }), beard).toEqual(plain);
    for (const { id: neck } of NECKS) expect(digits({ neck }), neck).toEqual(plain);
  });

  it('keeps both hands visible outside every cuff and coat', () => {
    for (const { id: outfit } of OUTFITS) {
      const body = avatar({ outfit, skin: 's3' });
      for (const x of [27, 62]) {
        const palm = body.slice(63, 68).flatMap(row => row.slice(x, x + 15));
        expect(palm.filter(cell => cell === '#d9a066').length, outfit).toBeGreaterThan(3);
      }
    }
  });

  it('keeps the same shorts and ankles when changing shoes', () => {
    const native = avatar({});
    for (const { id: shoes } of SHOES) {
      const body = avatar({ shoes });
      expect(body.slice(0, 77), shoes).toEqual(native.slice(0, 77));
      for (const [x, bottom] of [[38, 93], [60, 91]]) {
        expect(body.slice(76, bottom + 1).every(row => row[x]), shoes).toBe(true);
      }
    }
  });
});
