import type { PlayerSeason } from '../simulation/types';
import { hashPlayerId, playerTraits, HAIR_COLORS, type Appearance, type BeardStyle, type HairStyle } from './playerSprite';
import { likenessOf } from './likeness';

/*
 * Players change as the years go by: a rookie's chin fills in, hair is cut, grown or braided, beards come and go, and
 * some go grey. It all follows from who he is, his age and the seasons he has played in your league, so nothing is
 * saved. A real player starts from how he really looks and only changes with the seasons you play. A look you chose
 * yourself in Edit look always wins, and your own Career player never changes by himself.
 */
const BEARDS: BeardStyle[] = ['none', 'stubbleLight', 'stubbleFull', 'goatee', 'shortBoxed', 'fullShort', 'fullMedium', 'fullLong'];
const FAMILIES: HairStyle[][] = [
  ['curlyShort', 'curlyMedium', 'afroSmall', 'afroMedium', 'curlyFade', 'highTopFade', 'lowFade'],
  ['cornrows', 'twists', 'dreadsShort', 'dreadsMedium', 'boxBraids', 'waves', 'lowFade'],
  ['short', 'shortWide', 'crop', 'cropWide', 'medium', 'mediumWide', 'sidePart', 'slickBack', 'undercut'],
];
const familyOf = (h: HairStyle, seed: number) => FAMILIES.find(f => f.slice(0, 6).includes(h)) ?? (/afro|highTop/.test(h) ? FAMILIES[0] : /dread/.test(h) ? FAMILIES[1] : /mohawk/.test(h) ? FAMILIES[2] : [...FAMILIES[seed % 2], 'buzzCut' as HairStyle, 'short' as HairStyle]);
const GREY = HAIR_COLORS.indexOf('#6b6b6b');

/** What the years did to a look. `lived` is how many seasons he has played in this league. */
export function agedLook(playerId: string, age: number, lived: number): Appearance | undefined {
  const seed = hashPlayerId(playerId), roll = (k: string) => hashPlayerId(`${playerId}|${k}`), known = !!likenessOf(playerId), base = playerTraits(playerId), when = roll('when');
  const out: Appearance = {};
  let hair = base.hairStyle, beard = base.beardStyle;
  // Young faces first: the full beard he will have comes in his early twenties.
  const grown = 22 + when % 4;
  if (!known && age < grown && !['none', 'stubbleLight', 'thinLine'].includes(beard)) beard = age < grown - 2 ? 'none' : 'stubbleLight';
  const marks = known ? [3 + when % 3, 7 + when % 4, 11 + when % 4].map(n => lived >= n) : [27 + when % 3, 31 + Math.floor(when / 8) % 3, 35 + Math.floor(when / 64) % 3].map(n => age >= n);
  marks.forEach((passed, i) => {
    if (!passed) return;
    const h = roll(`hair${i}`), b = roll(`beard${i}`), family = familyOf(hair, seed);
    if (i === 2 && h % 100 < 35 && age >= 33) hair = h % 2 ? 'bald' : 'buzzCut';
    else if (hair !== 'bald' && h % 100 < 65) hair = family.filter(x => x !== hair)[Math.floor(h / 100) % (family.length - 1)];
    const at = BEARDS.indexOf(beard);
    if (b % 100 < 55) beard = BEARDS[Math.min(BEARDS.length - 1, (at < 0 ? 3 : at) + 1 + Math.floor(b / 100) % 2)];
    else if (b % 100 < 70) beard = b % 2 ? 'none' : 'stubbleFull';
  });
  if (hair !== base.hairStyle) out.hairStyle = hair;
  if (beard !== base.beardStyle) out.beardStyle = beard;
  // One in five goes grey early, a third of the rest when they are nearly forty.
  if (hair !== 'bald' && (Math.floor(seed / 7) % 5 === GREY ? age >= 34 : when % 3 === 0 && age >= 39)) out.hairColor = GREY;
  return Object.keys(out).length ? out : undefined;
}
const livedOf = (p: PlayerSeason) => (p.careerHistory ?? []).filter(c => !c.imported).length;

const looks = new WeakMap<PlayerSeason, { look: Appearance | undefined }>();
/** How he looks today: the years, then anything chosen in Edit look. */
export function lookNow(p: PlayerSeason): Appearance | undefined {
  let known = looks.get(p);
  if (!known) { const aged = p.careerPlayer ? undefined : agedLook(p.playerId, p.age, livedOf(p)); known = { look: aged && p.appearance ? { ...aged, ...p.appearance } : p.appearance ?? aged }; looks.set(p, known); }
  return known.look;
}

/** The faces he has had, oldest first: one for every season his hair or beard changed, and today's. */
export function throughTheYears(p: PlayerSeason): { age: number; season: string; look: Appearance | undefined }[] {
  if (p.careerPlayer || p.appearance?.hairStyle || p.appearance?.beardStyle) return [];
  const out: { age: number; season: string; look: Appearance | undefined }[] = [];
  let lived = 0;
  for (const c of [...(p.careerHistory ?? []), { age: p.age, season: p.season, imported: false }]) {
    const look = agedLook(p.playerId, c.age, lived), last = out.at(-1);
    if (!last || last.look?.hairStyle !== look?.hairStyle || last.look?.beardStyle !== look?.beardStyle || last.look?.hairColor !== look?.hairColor) out.push({ age: c.age, season: c.season, look: p.appearance ? { ...look, ...p.appearance } : look });
    if (!c.imported) lived++;
  }
  return out;
}
