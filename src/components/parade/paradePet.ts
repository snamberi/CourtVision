import { activePet, loadPets, lookOf, type PetId, type PetLook } from '../../profile/pets';
import { levelFor, totalXp } from '../../profile/profile';

/** The pet that comes along: the one you have with you now, in its own colours. */
export function paradePet(): { id: PetId; look: PetLook } | null {
  const id = activePet(levelFor(totalXp()).level);
  return id ? { id, look: lookOf(loadPets(), id) } : null;
}
