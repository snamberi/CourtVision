import { describe, it, expect } from 'vitest';
import { generateDraftClass } from '../simulation/gm';

describe('a generated draft class', () => {
  it('is whole players of 19 to 22 with every skill, at different positions and levels', () => {
    const made = generateDraftClass(20, 2, '2027-28').map(p => p.trueSeason);
    for (const p of made) {
      expect(p.attributes.offense.threePoint).toBeGreaterThan(0);
      expect(p.attributes.defense.rimProtection).toBeGreaterThan(0);
      expect(p.attributes.physical.heightInches).toBeGreaterThan(0);
      expect(p.tendencies).toBeDefined();
      expect(p.age).toBeGreaterThanOrEqual(19); expect(p.age).toBeLessThanOrEqual(22);
    }
    const main = (pos: object) => Object.entries(pos).sort((a, b) => b[1] - a[1])[0][0];
    expect(new Set(made.map(p => main(p.positions))).size).toBeGreaterThan(2);
    expect(new Set(made.map(p => Object.values(p.attributes.offense).reduce((a, b) => a + b, 0))).size).toBeGreaterThan(10);
  });
});
