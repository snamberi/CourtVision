import { loadRelics } from '../relics/relics';
import { careerCache, levelFor, totalXp } from './profile';

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const some = (n: number, one: string) => (n > 0 ? [`${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`] : []);

/** What a guest has on this device that an account would keep, in a few words each. Only things that really sync. */
export function deviceProgress(): string[] {
  try {
    const level = levelFor(totalXp()).level;
    return [...(level > 1 ? [`GM level ${level}`] : []), ...some(Object.keys(loadRelics().owned).length, 'relic'), ...some(careerCache(read).retired, 'finished career')];
  } catch { return []; }
}
