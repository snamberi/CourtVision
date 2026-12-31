import { describe, expect, it } from 'vitest';
import { AVATAR_CATEGORIES } from '../profile/avatar';
import { RELICS } from '../relics/relics';
import { RELEASES } from '../content/whatsNew';
import { WARDROBE_RULES } from './wardrobeRules.snapshot';

/** Names that point at somebody else's character, show or brand. The ids may still say so: they are save keys. */
const BORROWED = /anime|manga|ninja|scouter|sorcerer|warrior|web hero|one.punch|soul reaper|demon hunter|super (gold|blue|spikes)|saiyan|\bgi\b|haori|mech pilot|monster trainer|survival game|air monk|cursed energy|balboa|o'brien/i;

describe('the wardrobe is our own', () => {
  it('keeps every piece under its id with the rule that opens it', () => {
    for (const [category, pieces] of Object.entries(WARDROBE_RULES)) {
      const items = new Map(AVATAR_CATEGORIES.find(c => c.id === category)!.items.map(i => [i.id, Object.entries(i.rule).map(([k, v]) => `${k}:${v}`).join()]));
      for (const [id, rule] of Object.entries(pieces)) expect(items.get(id), `${category}:${id}`).toBe(rule);
    }
  });
  it('shows no borrowed name on a piece, a relic or in the update notes about them', () => {
    for (const { items } of AVATAR_CATEGORIES) for (const { name } of items) expect(name).not.toMatch(BORROWED);
    for (const { name } of RELICS) expect(name).not.toMatch(BORROWED);
    const notes = RELEASES.flatMap(r => [r.title, ...r.items]).filter(text => /outfit|costume|character piece|your character|gear/i.test(text));
    for (const text of notes) expect(text.replace(/Golden State Warriors|'?\d\d'? Warriors/g, '')).not.toMatch(/anime|ninja|scouter|sorcerer|warrior (hair|tail|boots|gear|aura)|web hero|one.punch|soul reaper|demon hunter|martial arts/i);
  });
});
