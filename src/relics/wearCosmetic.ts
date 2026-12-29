import { loadPets, savePets, setLook, type PetAccessory } from '../profile/pets';
import { setTheme, type ThemeId } from '../theme/themes';
import type { WeeklyLook } from './weeklyLooks';
import { equip, type Equipped } from '../profile/profile';
import { readAvatar, saveAvatar } from '../profile/avatar';
import type { ShopCosmetic } from './shopCosmetics';

/** Puts a bought shop cosmetic on straight away. */
export function wear(c: ShopCosmetic): void {
  if (c.kind === 'avatar' && c.category) saveAvatar({ ...readAvatar(), [c.category]: c.id });
  else equip({ [c.kind]: c.id } as Partial<Equipped>);
}
export const reward = (c: ShopCosmetic) => (c.kind === 'avatar' ? { kind: 'avatar' as const, id: `${c.category}:${c.id}` } : { kind: c.kind, id: c.id });

/** Puts a bought weekly look on straight away: a pet outfit goes on the pet you have with you. */
export function wearWeeklyLook(l: WeeklyLook): void {
  if (l.kind === 'pet') { const pets = loadPets(); savePets(setLook(pets, pets.equipped ?? 'cat', { accessory: l.id as PetAccessory })); }
  else if (l.kind === 'look') setTheme(l.id as ThemeId);
  else equip({ [l.kind]: l.id } as Partial<Equipped>);
}
