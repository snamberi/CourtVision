import { useState, type ReactNode } from 'react';
import type { NbaHistory } from '../history/nbaHistoryData';
import { cardPool, seasonLabel } from '../hunt/cards';
import { CATEGORIES, categoryLabel, categoryScore, feetInches, type CategoryId, type CategoryValues } from '../career/categories';
import { primeOverall, projectedPrime, suggestPosition, type Prime } from '../career/create';
import { boostLeft, canSpin, careerRarity, eliteRanks, isComplete, landed, luckyLeft, move, mustTake, neighbour, PRIME_BOOST_POINTS, primeBoost, rerollLowest, respin, spin, STAR_BONUS, take, ULTRA_CARD, wheelCategories, type WheelState } from '../career/wheel';
import { displayRating } from '../simulation/engine/overall';
import { teamColors } from '../simulation/teamColors';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { PixelIcon } from '../components/PixelIcon';
import { Sheet } from './Sheet';

const short = (id: CategoryId, v: CategoryValues) => id === 'size' ? feetInches(v['physical.heightInches']) : categoryScore(v);
/** What the big number leaves out: his reach and his weight. */
const detail = (id: CategoryId, v: CategoryValues) => id === 'size' ? `${feetInches(v['physical.wingspanInches'])} arms` : id === 'body' ? `${Math.round(v['physical.weightLbs'])} lb` : '';
const surname = (name = '') => name.split(' ').slice(1).join(' ') || name;
const RARITY: Record<string, string> = { mythic: 'Mythic', legendary: 'Star', epic: 'Great', rare: 'Good', common: 'Common' };

/** Random mode on one phone screen: the wheel, who it stopped on, and the ten skills as tiles you tap to take. The
 * buttons at the bottom are only the ones you can use right now. Turned, the tiles stand beside the wheel. */
export function PhoneWheel({ h, s, set, settled, reels, help, ultra, onDone, onBack }: {
  h: NbaHistory; s: WheelState; set: (next: WheelState) => void; /** The wheels have stopped. */ settled: boolean; reels: ReactNode; help: ReactNode; ultra?: ReactNode;
  onDone: (prime: Prime) => void; onBack: () => void;
}) {
  const [sheet, setSheet] = useState<'help' | 'ultra' | null>(null);
  const [picked, setPicked] = useState({ spin: 0, wheel: 0 });
  const pool = cardPool(h), done = isComplete(s), filled = CATEGORIES.filter(c => s.picks[c.id]).length;
  const wheels = settled && !done ? s.current ?? [] : [];
  const open = wheels.map((_, i) => i).filter(i => !s.takenFrom.includes(i));
  // Three wheels: the one you picked, else the first you can still take from.
  const index = picked.spin === s.spinCount && open.includes(picked.wheel) ? picked.wheel : open[0] ?? 0;
  const wheel = open.length ? wheels[index] : undefined;
  const card = wheel && pool.byId.get(landed(wheel)), values = wheel && wheelCategories(h, wheel), elite = card && eliteRanks(h).get(card.id);
  const rarity = card && careerRarity(h, card.id);
  const partial = Object.fromEntries(CATEGORIES.filter(c => s.picks[c.id]).map(c => [c.id, s.picks[c.id]!.values])) as Partial<Prime>;
  const est = projectedPrime(partial), pos = suggestPosition(est);
  const choosing = settled && mustTake(s), single = s.current?.length === 1, boosted = !!s.current?.some(w => w.boost);
  const side = (dir: 'left' | 'right') => choosing && single && s.moves[dir] && !boosted && s.current ? pool.byId.get(neighbour(s.current[0], dir)) : undefined;
  const left = side('left'), right = side('right');
  return <section className="ph-build ph-wheel" data-ph-own>
    <header className="ph-build-top">
      <button type="button" className="ph-back" onClick={onBack} aria-label="Back to careers">‹</button>
      <h1>Random mode<small>{done ? 'Your player is built' : choosing ? 'Tap a skill to take it' : open.length ? 'Take from another, or spin again' : !settled ? 'Spinning…' : filled ? 'Spin again' : 'Spin for real players’ skills'}</small></h1>
      <p aria-live="polite"><b>{displayRating(primeOverall(est, 'balanced', pos))}</b><small>Prime · {pos}</small></p>
      <button type="button" className="ph-back" onClick={() => setSheet('help')} aria-label="How the wheel works">?</button>
    </header>
    <div className="ph-build-stage">
      {done ? <div className="ph-wheel-wait"><PlayerAvatar playerId="You" primaryColor="#f4f0e6" secondaryColor="#f47b20" size={92} /></div>
        : s.current ? <div className="ph-reels" data-wheels={s.current.length}>{reels}</div> : <div className="ph-wheel-wait"><PixelIcon name="ball" size={30} /><span>Ten skills to fill, one from each spin.</span></div>}
      {wheels.length > 1 && open.length > 0 && <div className="ph-segments" role="tablist" aria-label="Which wheel">{wheels.map((w, i) => <button type="button" role="tab" key={i} disabled={!open.includes(i)} aria-selected={i === index} onClick={() => setPicked({ spin: s.spinCount, wheel: i })}>{surname(pool.byId.get(landed(w))?.name)}</button>)}</div>}
      {card && wheel && <div className={`ph-landed rarity-${rarity}`}>
        <PlayerAvatar playerId={card.name} mode="portrait" size={44} primaryColor={teamColors(card.team).primary} secondaryColor={teamColors(card.team).secondary} />
        <span><strong>{card.name}</strong><small>{RARITY[rarity!]} · {seasonLabel(card.end)} {card.teamName}{card.rarity === 'legendary' ? ` · +${STAR_BONUS} to every skill` : ''}</small></span>
        <b>{displayRating(Math.min(125, card.ovr + (wheel.ownerOvr ?? 0)))}</b>
      </div>}
    </div>
    <ul className="ph-skills">{CATEGORIES.map(c => {
      const mine = s.picks[c.id], offer = !mine && values ? values[c.id] : undefined, from = mine && pool.byId.get(mine.cardId);
      const label = <><span>{c.name}<small>{mine ? mine.cardId === ULTRA_CARD ? 'Ultra Cheat' : surname(from?.name) : offer ? elite?.[c.id] ? `#${elite[c.id]} ever` : detail(c.id, offer) : ''}</small></span>
        <b className={mine && categoryScore(mine.values) > 99 || offer && categoryScore(offer) > 99 ? 'is-elite' : undefined}>{mine ? short(c.id, mine.values) : offer ? short(c.id, offer) : '–'}</b></>;
      return <li key={c.id}>{offer && wheel ? <button type="button" onClick={() => set(take(h, s, index, c.id))} aria-label={`Take ${c.name}, ${categoryLabel(c.id, offer)}`}>{label}</button> : <div className={mine ? 'is-mine' : undefined}>{label}</div>}</li>;
    })}</ul>
    <footer className="ph-build-go">
      {done ? <>{s.cursedDice && <button type="button" className="ph-side" onClick={() => set(rerollLowest(h, s))}>Reroll lowest</button>}
        <button type="button" className="ph-main" onClick={() => onDone(Object.fromEntries(CATEGORIES.map(c => [c.id, s.picks[c.id]!.values])) as Prime)}>Next: name him</button></>
        : choosing ? <>
          <button type="button" className="ph-side" disabled={!left} onClick={() => set(move(s, 'left'))} aria-label={left ? `Move to ${left.name}` : 'Move left'}>‹ {left ? surname(left.name) : 'Left'}</button>
          <button type="button" className="ph-side" disabled={s.respins <= 0 || boosted} onClick={() => set(respin(h, s))}>Respin {s.respins}</button>
          <button type="button" className="ph-side" disabled={boostLeft(s) <= 0 || !!wheel?.boost} onClick={() => set(primeBoost(h, s, index))} title={`+${PRIME_BOOST_POINTS} to every one of his ratings`}>Boost {boostLeft(s)}</button>
          <button type="button" className="ph-side" disabled={!right} onClick={() => set(move(s, 'right'))} aria-label={right ? `Move to ${right.name}` : 'Move right'}>{right ? surname(right.name) : 'Right'} ›</button>
        </> : <>
          <button type="button" className="ph-main" disabled={!settled || !canSpin(s)} onClick={() => set(spin(h, s))}>Spin</button>
          <button type="button" className="ph-side" disabled={!settled || luckyLeft(s) <= 0} onClick={() => set(spin(h, s, false, true))}>Lucky {luckyLeft(s)}</button>
          <button type="button" className="ph-side" disabled={!settled || !s.triple} onClick={() => set(spin(h, s, true))}>Triple {s.triple ? 1 : 0}</button>
          {ultra && <button type="button" className="ph-side" disabled={!settled} onClick={() => setSheet('ultra')}>Ultra</button>}
        </>}
    </footer>
    {sheet && <Sheet title={sheet === 'help' ? 'How the wheel works' : 'Ultra Cheat'} onClose={() => setSheet(null)}>{sheet === 'help' ? help : <div onClick={e => { if ((e.target as Element).closest('.cv-ultra-btn')) setSheet(null); }}>{ultra}</div>}</Sheet>}
  </section>;
}
