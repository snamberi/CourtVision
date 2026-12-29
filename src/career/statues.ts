import { spendCoins, type RelicState } from '../relics/relics';
import { metalRank, readStatue, statueCode, type StatueMetal, type StatuePose, type StatueRecord } from '../relics/statueCode';
import { LIKENESS_KEY, hasBuiltInLikeness, likenessCode, likenessKey } from '../visuals/likeness';
import type { Appearance } from '../visuals/playerSprite';
import { careerResume, type CareerMeta } from './career';

/*
 * A statue for a finished career. You pay when you put it up, in bronze, silver or gold, and can have it recast in a
 * better metal later for the difference. It's only something to look at: it changes no rating, reward or board.
 */
export const STATUE_METALS: { id: StatueMetal; name: string; price: number }[] = [
  { id: 'b', name: 'Bronze', price: 250 }, { id: 's', name: 'Silver', price: 900 }, { id: 'g', name: 'Gold', price: 3000 },
];
export const metalOf = (id: StatueMetal) => STATUE_METALS.find(m => m.id === id)!;
export const STATUE_POSES: { id: StatuePose; name: string }[] = [
  { id: '0', name: 'Layup' }, { id: '1', name: 'Fist up' }, { id: '2', name: 'Arms up' }, { id: '3', name: 'Drive' },
];

/** Only a player you made gets a figure. An 82-0 star's career, or one named after a player whose real look is built in, has a trophy on the stand instead. */
export const statueShowsPlayer = (m: Pick<CareerMeta, 'mode' | 'squadStar' | 'playerId'>) => m.mode !== 'squad' && !m.squadStar && !hasBuiltInLikeness(m.playerId);

export const statueOf = (s: Pick<RelicState, 'statues'>, careerId: string): StatueRecord | null => readStatue(s.statues?.[careerId]);
/** What this metal costs for a career: the full price, or the difference from the metal already standing. */
export function statuePrice(s: Pick<RelicState, 'statues'>, careerId: string, metal: StatueMetal): number {
  const has = statueOf(s, careerId);
  return Math.max(0, metalOf(metal).price - (has ? metalOf(has.metal).price : 0));
}
/** Puts up a statue, or recasts it in a better metal. Null when there aren't enough coins or it already stands in that metal or better. */
export function buyStatue(s: RelicState, career: { id: string; name: string; showsPlayer: boolean }, metal: StatueMetal, pose: StatuePose): RelicState | null {
  const has = statueOf(s, career.id);
  if (has && metalRank(has.metal) >= metalRank(metal)) return null;
  const paid = spendCoins(s, statuePrice(s, career.id, metal), `${metalOf(metal).name} statue: ${career.name}`);
  return paid && { ...paid, statues: { ...paid.statues, [career.id]: statueCode({ metal, pose: career.showsPlayer ? pose === 't' ? '0' : pose : 't' }) } };
}
/** Turns a statue to another pose, free. */
export function poseStatue(s: RelicState, careerId: string, pose: StatuePose): RelicState | null {
  const has = statueOf(s, careerId);
  return has && has.pose !== 't' && pose !== 't' && has.pose !== pose ? { ...s, statues: { ...s.statues, [careerId]: statueCode({ ...has, pose }) } } : null;
}

export interface GardenStatue extends StatueRecord { careerId: string; name: string; line: string; legacy: number }
/** The words on the plaque: what he won, or how long he played. */
export function plaqueLine(m: CareerMeta): string {
  const r = careerResume(m), hof = m.retired && m.retired.hallOfFame !== 'no';
  const won = [r.titles && `${r.titles} TITLE${r.titles === 1 ? '' : 'S'}`, r.mvp && `${r.mvp} MVP`, hof && 'HALL OF FAME'].filter(Boolean) as string[];
  return won.length ? won.slice(0, 2).join(' - ') : r.allStar ? `${r.allStar}X ALL-STAR` : `${m.years.length} SEASON${m.years.length === 1 ? '' : 'S'}`;
}
/** Every statue whose career is here, best metal first, then the greatest careers. */
export function statueGarden(s: Pick<RelicState, 'statues'>, careers: readonly CareerMeta[]): GardenStatue[] {
  return careers.flatMap(m => { const st = statueOf(s, m.id); return st && m.retired ? [{ ...st, careerId: m.id, name: m.playerId, line: plaqueLine(m), legacy: m.retired.legacy }] : []; })
    .sort((a, b) => metalRank(b.metal) - metalRank(a.metal) || b.legacy - a.legacy);
}

/** A statue as others see it on your public profile: name, plaque, metal, pose, number, and the look you gave him. */
export interface PublicStatue { n: string; l: string; m: StatueMetal; p: StatuePose; j?: number; a?: string }
export const PUBLIC_STATUES = 3;
/** Your three finest, small enough to keep with the rest of the profile (about 100 bytes each). */
export function publicStatues(s: Pick<RelicState, 'statues'>, careers: readonly CareerMeta[], cleanName: (name: string) => string | null, read: (key: string) => string | null): PublicStatue[] {
  let looks: Record<string, Appearance> = {};
  try { looks = (JSON.parse(read(LIKENESS_KEY) ?? '{}') ?? {}) as Record<string, Appearance>; } catch { /* none saved */ }
  const byId = new Map(careers.map(m => [m.id, m])), out: PublicStatue[] = [];
  for (const g of statueGarden(s, careers)) {
    const m = byId.get(g.careerId)!, n = cleanName(g.name), jersey = m.identity?.jersey, look = looks[likenessKey(g.name)];
    if (!n || out.length >= PUBLIC_STATUES) continue;
    const figure = statueShowsPlayer(m), a = figure && look && typeof look === 'object' ? likenessCode(look) : '';
    out.push({ n, l: g.line.slice(0, 40), m: g.metal, p: figure ? g.pose === 't' ? '0' : g.pose : 't', ...(figure && Number.isInteger(jersey) && jersey >= 0 && jersey <= 99 ? { j: jersey } : {}), ...(a && a.length <= 200 ? { a } : {}) });
  }
  return out;
}
