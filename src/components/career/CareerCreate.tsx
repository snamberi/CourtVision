import { Tip } from '../page/Tip';
import { Fold } from '../page/Fold';
import { usePhone } from '../../phone/screen';
import { PhoneWheel } from '../../phone/PhoneWheel';
import { PhoneMyPlayer } from '../../phone/PhoneMyPlayer';
import { teamColors } from '../../simulation/teamColors';
import { formatSeason } from '../../simulation/calendar';
import { playerFinish } from '../presentation/cardFinish';
import { RevealSparks } from '../presentation/PlayerFinish';
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { PrototypeCard } from '../locker/PrototypeCard';
import { LuckChip } from '../relics/RelicReward';
import type { NbaHistory } from '../../history/nbaHistoryData';
import { cardPool, seasonLabel } from '../../hunt/cards';
import { CATEGORIES, categoryLabel, categoryScore, feetInches, type CategoryId, type CategoryValues } from '../../career/categories';
import { careerRarity, eliteRanks, rerollLowest, newWheel, spin, respin, move, take, landed, neighbour, wheelCategories, primeBoost, mustTake, canSpin, isComplete, openWheels, luckyLeft, boostLeft, ultraCheat, ultraOptions, REEL_LENGTH, STAR_BONUS, ELITE_MAX, PRIME_BOOST_POINTS, ULTRA_COST, ULTRA_RATING, ULTRA_CARD, type WheelState, type Wheel, type WheelRelics } from '../../career/wheel';
import {
  READINESS, NORMAL_READINESS, sandboxBuild, sandboxRatingCap, setSandbox, primeFromSandbox, categoryPaths, SANDBOX_MIN, SANDBOX_MAX, SANDBOX_HEIGHT, SANDBOX_WEIGHT, type SandboxBuild,
  suggestPosition, primeOverall, projectedPrime, buildPlayer, startProgress, primeFromBuild, capFor, buildSpent, rollPotential, RATING_CATEGORIES, BUILD_MIN, START_AGE, POTENTIAL_REROLLS,
  primeShape, preDraftWorkout, type Prime, type Readiness, type Position, type Build, type PreDraftWorkout,
} from '../../career/create';
import { MyPlayerBoard, BodyBoard, type BoardCell } from './MyPlayerBoard';
import { displayOverall, displayRating, playerCaliber } from '../../simulation/engine/overall';
import type { CareerSetup } from '../../career/career';
import { godModeLabel } from '../../simulation/engine/godMode';
import { PlayerAvatar } from '../PlayerAvatar';
import { PixelIcon } from '../PixelIcon';
import { PURE_SCORER_FROM } from '../../simulation/engine/superstar';
import { RatingGroupsEditor, type RatingGroup } from '../RatingGroupsEditor';
import { BuildLibrary } from './BuildLibrary';

const SLICE = 132;
/** Slices the strip travels before it stops, and slices kept after the stop (so the right side is never empty). */
const LEAD = 40, TAIL = 16, START = 6;
const reducedMotion = () => typeof window !== 'undefined' && (!!(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion')) || document.documentElement.classList.contains('lite'));

/**
 * One wheel: a strip of real players that spins to a stop; the slices either side are the Move Left/Right options.
 * The strip is built around where it stops (LEAD slices of travel, TAIL after), so it is full on both sides from the
 * first frame to the last. It is keyed by the spin, so a Move only slides it one slice. `onSettled` fires when it stops.
 */
function Reel({ h, wheel, onSettled }: { h: NbaHistory; wheel: Wheel; onSettled: () => void }) {
  const pool = cardPool(h);
  const [stop0] = useState(wheel.stop);
  const shift = ((wheel.stop - stop0 + REEL_LENGTH + 12) % REEL_LENGTH) - 12;
  const at = (i: number) => wheel.reel[(((stop0 - LEAD + i) % REEL_LENGTH) + REEL_LENGTH) % REEL_LENGTH];
  const strip = Array.from({ length: LEAD + 1 + TAIL }, (_, i) => at(i));
  const target = LEAD + shift;
  const hit = pool.byId.get(landed(wheel))!;
  useEffect(() => { if (reducedMotion()) onSettled(); }, [onSettled]);
  return <div className={`cv-reel ${wheel.lucky ? 'lucky' : ''}`} aria-label="The wheel">
    <div className={`cv-reel-marker rarity-${careerRarity(h, hit.id)}`} aria-hidden="true" />
    <div className="cv-reel-strip" onAnimationEnd={e => { if (e.animationName === 'cv-spin') onSettled(); }} style={{ transform: `translateX(${-(target * SLICE + SLICE / 2)}px)`, ['--from' as string]: `${-(START * SLICE + SLICE / 2)}px` }}>
      {strip.map((id, i) => { const c = pool.byId.get(id)!; return <div key={i} className={`cv-slice rarity-${careerRarity(h, c.id)} ${i === target ? 'on' : ''}`}>
        <PlayerAvatar playerId={c.name} mode="portrait" size={30} primaryColor={teamColors(c.team).primary} secondaryColor={teamColors(c.team).secondary} />
        <span><b>{c.name}</b><small>{c.end} · {Math.min(125,c.ovr+(wheel.ownerOvr??0))}</small></span>
      </div>; })}
    </div>
  </div>;
}

/** The player a wheel landed on, with his ten categories to take from. */
function Landed({ h, s, wheel, index, onTake, onBoost }: { h: NbaHistory; s: WheelState; wheel: Wheel; index: number; onTake: (cat: CategoryId) => void; onBoost: () => void }) {
  const pool = cardPool(h);
  const id = landed(wheel), c = pool.byId.get(id)!;
  const cats = wheelCategories(h, wheel);
  const elite = eliteRanks(h).get(id);
  const used = s.takenFrom.includes(index);
  const rolledRarity = careerRarity(h, c.id);
  const star = c.rarity === 'legendary';
  const boost = wheel.boost;
  const raised = (cat: CategoryId) => !!boost && Object.keys(cats[cat]).some(k => boost.raised.includes(k));
  const canBoost = !used && !boost && mustTake(s) && boostLeft(s) > 0;
  return <div style={playerFinish(c.team)} className={`cv-landed player-finish rarity-${careerRarity(h, c.id)} ${used ? 'used' : ''}`}>
    {rolledRarity === 'mythic' && <span className="cv-mythic-label">MYTHIC · ELITE ROLL</span>}
    <RevealSparks key={id} rarity={rolledRarity} active={!used} />
    {star && !used && <div className="cv-star-burst" aria-hidden="true">STAR!</div>}
    <div className="cv-landed-head"><PlayerAvatar playerId={c.name} primaryColor={teamColors(c.team).primary} secondaryColor={teamColors(c.team).secondary} size={56} pose={star ? 'raise' : 'stand'} />
      <div><small>{careerRarity(h, c.id).toUpperCase()} · {c.pos}{star ? ` · +${STAR_BONUS} TO EVERY SKILL` : ''}</small><strong>{c.name}{boost && <span className="cv-boost-badge">{boost.mode === 'prime' ? 'PRIME' : 'SURGE'}</span>}</strong><span>{seasonLabel(c.end)} {c.teamName} · {displayRating(Math.min(125, c.ovr + (wheel.ownerOvr ?? 0)))} OVR</span></div></div>
    {boost
      ? <p className="hint-text">{boost.mode === 'prime' ? `Prime Boost: +${PRIME_BOOST_POINTS} on ${boost.raised.length} ratings.` : `Already at his peak: ${boost.raised.length} skills up 10-20%.`} Height never changes; nothing passes {ELITE_MAX}.</p>
      : !used && <button className="cv-boost-btn" disabled={!canBoost} onClick={onBoost}
        title={boostLeft(s) <= 0 ? 'Prime Boost used' : `+${PRIME_BOOST_POINTS} to every one of his ratings. One, free.`}>
        Prime Boost {boostLeft(s) > 0 ? '(1 free)' : '(used)'}</button>}
    <ul className="cv-cats">{CATEGORIES.map(cat => { const taken = s.picks[cat.id]; return <li key={cat.id}>
      <span>{cat.name}{elite?.[cat.id] ? <small className="cv-elite-tag"> #{elite[cat.id]} ever</small> : null}</span><b className={`${categoryScore(cats[cat.id]) > 99 ? 'cv-elite' : ''} ${raised(cat.id) ? 'cv-raised' : ''}`}>{categoryLabel(cat.id, cats[cat.id])}</b>
      {taken ? <small>{taken.cardId === id ? 'Taken' : 'Filled'}</small> : <button className="cv-take" disabled={used} onClick={() => onTake(cat.id)}>Take</button>}
    </li>; })}</ul>
  </div>;
}

/**
 * Your build so far on the same pixel body board as MyPlayer: each category filled from the wheel shows its rating and
 * who it came from. With one wheel waiting, the open callouts show what you would take and take it when clicked.
 */
function WheelBoard({ h, s, settled, onTake }: { h: NbaHistory; s: WheelState; settled: boolean; onTake: (cat: CategoryId) => void }) {
  const pool = cardPool(h);
  const filled = CATEGORIES.filter(c => s.picks[c.id]).length;
  const offer = settled && mustTake(s) && s.current!.length === 1 ? s.current![0] : null;
  const partial = Object.fromEntries(CATEGORIES.filter(c => s.picks[c.id]).map(c => [c.id, s.picks[c.id]!.values])) as Partial<Prime>;
  const est = projectedPrime(partial), estPos = suggestPosition(est), estOvr = primeOverall(est, 'balanced', estPos);
  const offered = offer ? wheelCategories(h, offer) : null;
  const heightIn = Math.round(s.picks.size?.values['physical.heightInches'] ?? 79);
  // The callouts are narrow: height alone for the frame (the list above shows the span).
  const short = (id: CategoryId, v: CategoryValues) => (id === 'size' ? feetInches(v['physical.heightInches']) : categoryLabel(id, v));
  const cells = Object.fromEntries(CATEGORIES.map(cat => {
    const p = s.picks[cat.id];
    if (p) {
      const from = pool.byId.get(p.cardId);
      return [cat.id, { value: short(cat.id, p.values), sub: from ? `${from.name} ${from.end}` : p.cardId === ULTRA_CARD ? 'Ultra Cheat' : undefined, state: 'filled' }];
    }
    if (offered) return [cat.id, { value: short(cat.id, offered[cat.id]), sub: 'Click to take', state: 'pickable' }];
    return [cat.id, { value: '—', state: 'empty' }];
  })) as Record<CategoryId, BoardCell>;
  return <div className="cv-board-wrap"><h3><span>Your player</span><span>{filled}/10</span></h3>
    <div className="cv-prime-calc" aria-live="polite"><div><small>PRIME OVR</small><b>{displayRating(estOvr)}</b></div><div><small>POSITION</small><b>{estPos}</b></div>
      {s.picks.finishing && categoryScore(s.picks.finishing.values) >= PURE_SCORER_FROM && <div title="Finishing 105+: about 10-15% more points and that much fewer assists"><small>ABILITY</small><b>Pure Scorer</b></div>}
      <span>{filled === CATEGORIES.length ? 'His overall at his prime (balanced readiness).' : `Projected at his prime: the ${CATEGORIES.length - filled} empty categor${CATEGORIES.length - filled === 1 ? 'y counts' : 'ies count'} as plain 65s until you fill ${CATEGORIES.length - filled === 1 ? 'it' : 'them'}.`}</span></div>
    <BodyBoard heightIn={heightIn} name="" cells={cells} onSelect={offered ? onTake : undefined} label="Your player's build from the wheel" /></div>;
}

/** Ultra Cheat (a secret relic): two Lucky Spins for one category of your choice, every rating in it at 130. */
function UltraCheat({ s, onUse }: { s: WheelState; onUse: (cat: CategoryId) => void }) {
  const open = ultraOptions(s);
  const [cat, setCat] = useState<CategoryId | ''>('');
  const pick = cat && open.includes(cat) ? cat : open[0] ?? '';
  return <div className="cv-ultra">
    <span className="pixel-eyebrow">ULTRA CHEAT · SECRET RELIC</span>
    <p>Trade {ULTRA_COST} Lucky Spins for one category of your choice with every rating at <b>{ULTRA_RATING}</b>. You have {luckyLeft(s)}.</p>
    <label>Category <select value={pick} disabled={!open.length} onChange={e => setCat(e.target.value as CategoryId)}>
      {open.length ? CATEGORIES.filter(c => open.includes(c.id)).map(c => <option key={c.id} value={c.id}>{c.name}</option>) : <option value="">{luckyLeft(s) < ULTRA_COST ? 'Not enough Lucky Spins' : mustTake(s) ? 'Take from the wheel first' : 'Nothing left to fill'}</option>}
    </select></label>
    <button className="cv-ultra-btn" disabled={!pick} onClick={() => pick && onUse(pick)}>Use Ultra Cheat</button>
  </div>;
}

export function WheelBuilder({ h, seed, fav, relics, onDone, onBack }: { h: NbaHistory; seed: number; /** Your favourite player (not in the weekly career). */ fav?: string; /** Relic luck and secret relics (not in the weekly career). */ relics?: WheelRelics & { luck: number }; onDone: (prime: Prime) => void; onBack: () => void }) {
  const [s, setS] = useState<WheelState>(() => newWheel(seed, fav, relics));
  /** The spin whose wheels have stopped: nothing about where they landed shows before that. */
  const [settledSpin, setSettledSpin] = useState(0);
  const settle = useCallback((spinCount: number) => setSettledSpin(n => Math.max(n, spinCount)), []);
  const done = isComplete(s);
  const single = s.current?.length === 1;
  const pool = cardPool(h);
  const w0 = s.current?.[0];
  const settled = !s.current || settledSpin >= s.spinCount;
  const busy = !settled;
  const phone = usePhone();
  const howto = <p className="hint-text">Every player in NBA history is on the wheel once, at his best season; the odds lean a little toward good players (Star about 7%, Great about 18%), and among Stars the all-time greats come up most. Take one category from the player it stops on: you get his exact ratings as your player's prime, +{STAR_BONUS} on every skill from a Star. The best ever at a skill go past 99, up to {ELITE_MAX}. Two Lucky Spins (70% Legendary and 30% Mythic; every visible slice belongs to one of those tiers), Move Left and Move Right once each, two respins, one triple spin (take one category from each of the three), and one free Prime Boost: +{PRIME_BOOST_POINTS} to every rating of the player you landed on (never his height, never past {ELITE_MAX}).</p>;
  const reels = s.current?.map((w, i) => <Reel key={`${s.spinCount}-${i}`} h={h} wheel={w} onSettled={() => settle(s.spinCount)} />);
  const ultra = s.ultra && !done && <UltraCheat s={s} onUse={cat => setS(ultraCheat(s, cat))} />;
  if (phone) return <PhoneWheel h={h} s={s} set={setS} settled={settled} reels={reels} help={<>{howto}<LuckChip luck={relics?.luck} /></>} ultra={ultra} onDone={onDone} onBack={onBack} />;
  return <section className="hunt-stage cv-builder">
    <CreateSteps step={0} />
    <div className="cv-builder-head"><span className="pixel-eyebrow">RANDOM MODE · SPIN {s.spinCount}</span> <LuckChip luck={relics?.luck} /><h2>{done ? 'Your player is built' : busy ? 'Spinning…' : mustTake(s) ? 'Take one category' : 'Spin the wheel'}</h2></div>
    <div className="cv-tools">
      <button className="primary cv-spin-btn" disabled={!canSpin(s)} onClick={() => setS(spin(h, s))}>Spin</button>
      <button className="cv-lucky-btn" disabled={!canSpin(s) || luckyLeft(s) <= 0} onClick={() => setS(spin(h, s, false, true))} title="70% Legendary · 30% Mythic">Lucky Spin ({luckyLeft(s)})</button>
      <button disabled={!canSpin(s) || !s.triple} onClick={() => setS(spin(h, s, true))} title="Three wheels at once; take from any of them">Triple Spin {s.triple ? '(1)' : '(used)'}</button>
      <button disabled={busy || !mustTake(s) || s.respins <= 0 || !!s.current?.some(w => w.boost)} onClick={() => setS(respin(h, s))} title="Spin again without taking anything">Respin ({s.respins})</button>
      <button disabled={busy || !mustTake(s) || !single || !s.moves.left || !!w0?.boost} onClick={() => setS(move(s, 'left'))} title={w0 && !busy ? `Move to ${pool.byId.get(neighbour(w0, 'left'))?.name}` : ''}>← Move left</button>
      <button disabled={busy || !mustTake(s) || !single || !s.moves.right || !!w0?.boost} onClick={() => setS(move(s, 'right'))} title={w0 && !busy ? `Move to ${pool.byId.get(neighbour(w0, 'right'))?.name}` : ''}>Move right →</button>
    </div>
    <details className="cv-howto"><summary>How the wheel works</summary>{howto}</details>
    {ultra}
    {s.current?.[0]?.lucky && <p className="cv-lucky-note">LUCKY SPIN · Legendary or Mythic guaranteed</p>}
    {s.current ? <div className="cv-wheels">{reels}</div>
      : !done && <p className="empty-state">Spin to start. Ten categories to fill.</p>}
    <div className="cv-build-grid">
      {s.current && <div className="cv-landed-col">{settled
        ? s.current.map((w, i) => <Landed key={i} h={h} s={s} wheel={w} index={i} onTake={cat => setS(take(h, s, i, cat))} onBoost={() => setS(primeBoost(h, s, i))} />)
        : <div className="cv-landed cv-landed-wait" aria-live="polite"><strong>The wheel is spinning…</strong><span>Who it lands on shows when it stops.</span></div>}
        {settled && openWheels(s).length > 0 && s.takenFrom.length > 0 && !done && <p className="hint-text">You can take from the other wheels too, or spin again.</p>}
      </div>}
      <WheelBoard h={h} s={s} settled={settled} onTake={cat => setS(take(h, s, 0, cat))} />
    </div>
    {done && s.cursedDice && <button onClick={() => setS(rerollLowest(h, s))}>Cursed Dice: reroll lowest skill category (free · once)</button>}
    {done && <button className="primary hunt-play" onClick={() => onDone(Object.fromEntries(CATEGORIES.map(c => [c.id, s.picks[c.id]!.values])) as Prime)}>Next: name your player</button>}
    <button className="link-button" onClick={onBack}>Back</button>
  </section>;
}

/** Where you are in making a player: build him, name him, the draft. */
export function CreateSteps({ step }: { step: 0 | 1 | 2 }) {
  return <ol className="cv-steps" aria-label="Create your player">{['Build', 'Profile', 'Draft'].map((l, i) => <li key={l} className={i < step ? 'done' : i === step ? 'on' : ''} aria-current={i === step ? 'step' : undefined}><b>{i + 1}</b>{l}</li>)}</ol>;
}

// ---------------------------------------------------------------- MyPlayer

const DEFAULT_BUILD: Build = { heightIn: 79, weightLbs: 215, wingspanIn: 83, ratings: { body: 65, athleticism: 72, finishing: 72, midRange: 70, threePoint: 72, playmaking: 70, perimeterD: 68, interiorD: 60, iq: 71 } };

/** Brings a build within a budget, taking points from the highest ratings first. */
function fitBuild(b: Build, budget: number): Build {
  const ratings = { ...b.ratings };
  for (let over = buildSpent(b) - budget; over > 0; over--) {
    const top = RATING_CATEGORIES.reduce((a, c) => (ratings[c] > ratings[a] ? c : a));
    if (ratings[top] <= BUILD_MIN) break;
    ratings[top]--;
  }
  return { ...b, ratings };
}

export function MyPlayerBuilder({ seed, onDone, onBack }: { seed: number; onDone: (prime: Prime) => void; onBack: () => void }) {
  const [b, setB] = useState<Build>(() => fitBuild(DEFAULT_BUILD, rollPotential(seed, 0).budget));
  const [roll, setRoll] = useState(0);
  const [selected, setSelected] = useState<CategoryId>('threePoint');
  const stock = rollPotential(seed, roll);
  const budget = stock.budget;
  const spent = buildSpent(b), left = budget - spent;
  const setRating = (id: (typeof RATING_CATEGORIES)[number], v: number) => {
    const cap = capFor(id, b.heightIn);
    const room = left + b.ratings[id];
    setB({ ...b, ratings: { ...b.ratings, [id]: Math.max(BUILD_MIN, Math.min(cap, room, v)) } });
  };
  const setHeight = (h: number) => {
    // A new height changes the caps: anything above its new cap comes down.
    const ratings = { ...b.ratings };
    for (const id of RATING_CATEGORIES) ratings[id] = Math.min(ratings[id], capFor(id, h));
    setB({ ...b, heightIn: h, wingspanIn: Math.max(h - 2, Math.min(h + 10, b.wingspanIn + (h - b.heightIn))), weightLbs: Math.round(Math.max(165, Math.min(300, b.weightLbs + (h - b.heightIn) * 6))), ratings });
  };
  const prime = primeFromBuild(b, seed);
  const pos = suggestPosition(prime);
  const cat = CATEGORIES.find(c => c.id === selected)!;
  const ratingId = selected === 'size' ? null : selected as (typeof RATING_CATEGORIES)[number];
  const phone = usePhone();
  const reroll = () => { setRoll(roll + 1); setB(fitBuild(b, rollPotential(seed, roll + 1).budget)); };
  const about = "These are his prime ratings: what he grows into. Pick a part of him to work on. Height sets the limits: a big man can't handle like a point guard, and a guard can't protect the rim like a center.";
  if (phone) return <PhoneMyPlayer b={b} set={setB} setRating={setRating} setHeight={setHeight} left={left} stock={stock.tier.name} rerolls={POTENTIAL_REROLLS - roll} onReroll={reroll}
    overall={displayRating(primeOverall(prime, 'balanced', pos))} pos={pos} help={<><p>{about}</p><p>{stock.tier.name}: {stock.tier.blurb} {budget} points for his prime.</p></>} onDone={() => onDone(prime)} onBack={onBack} />;
  return <section className="hunt-stage cv-builder">
    <CreateSteps step={0} />
    <div className="hunt-stage-head"><div><span className="pixel-eyebrow">MYPLAYER</span><h2>Build him yourself</h2></div>
      <div className="cv-budget"><span>POINTS LEFT</span><b className={left < 0 ? 'down' : ''}>{left}</b></div></div>
    <div className={`mp-stock tier-${stock.tier.id}`}>
      <div><small>DRAFT STOCK</small><b>{stock.tier.name}</b><span>{stock.tier.blurb} {budget} points for his prime.</span></div>
      <button disabled={roll >= POTENTIAL_REROLLS} onClick={reroll}>Reroll ({POTENTIAL_REROLLS - roll})</button>
    </div>
    <Tip>{about}</Tip>
    <div className="mp-layout">
      <MyPlayerBoard b={b} name="" selected={selected} onSelect={setSelected} />
      <div className="mp-editor">
        <span className="pixel-eyebrow">{cat.short}</span>
        <h3>{cat.name}</h3>
        <p className="hint-text">{cat.blurb}</p>
        {selected === 'size' ? <div className="cv-sliders mp-sliders">
          <label><span>Height <b>{feetInches(b.heightIn)}</b></span><input type="range" min={69} max={89} value={b.heightIn} onChange={e => setHeight(Number(e.target.value))} /></label>
          <label><span>Wingspan <b>{feetInches(b.wingspanIn)}</b></span><input type="range" min={b.heightIn - 2} max={b.heightIn + 10} value={b.wingspanIn} onChange={e => setB({ ...b, wingspanIn: Number(e.target.value) })} /></label>
        </div> : <div className="cv-sliders mp-sliders">
          <label><span>{cat.name} <b>{b.ratings[ratingId!]}</b><small> max {capFor(ratingId!, b.heightIn)}</small></span>
            <span className="mp-stepper">
              <button type="button" aria-label={`Lower ${cat.name}`} onClick={() => setRating(ratingId!, b.ratings[ratingId!] - 1)}>−</button>
              <input type="range" min={BUILD_MIN} max={capFor(ratingId!, b.heightIn)} value={b.ratings[ratingId!]} onChange={e => setRating(ratingId!, Number(e.target.value))} />
              <button type="button" aria-label={`Raise ${cat.name}`} onClick={() => setRating(ratingId!, b.ratings[ratingId!] + 1)}>+</button>
            </span></label>
          {selected === 'body' && <label><span>Weight <b>{b.weightLbs} lb</b></span><input type="range" min={165} max={300} value={b.weightLbs} onChange={e => setB({ ...b, weightLbs: Number(e.target.value) })} /></label>}
        </div>}
        <ul className="mp-summary">{RATING_CATEGORIES.map(id => <li key={id} className={id === selected ? 'on' : ''}><button type="button" onClick={() => setSelected(id)}><span>{CATEGORIES.find(c => c.id === id)!.short}</span><b>{b.ratings[id]}</b></button></li>)}</ul>
        <p>Suggested position: <b>{pos}</b> · prime overall about <b>{displayRating(primeOverall(prime, 'balanced', pos))}</b></p>
      </div>
    </div>
    <div className="contest-actions"><button className="primary" disabled={left < 0} onClick={() => onDone(prime)}>Next: name your player</button><button className="link-button" onClick={onBack}>Back</button></div>
  </section>;
}

// ---------------------------------------------------------------- Create Anything (unranked)

export interface SandboxDraft { build: SandboxBuild; locked: ReadonlySet<string> }

/** Create Anything: build an unranked player with optional rating locks. */
export function SandboxBuilder({ draft, onDone, onBack }: {
  draft?: SandboxDraft;
  onDone: (prime: Prime, locks: Record<string, number>, draft: SandboxDraft) => void;
  onBack: () => void;
}) {
  const [b, setB] = useState(() => draft?.build ?? sandboxBuild());
  const [locked, setLocked] = useState<ReadonlySet<string>>(() => draft?.locked ?? new Set());
  const prime = primeFromSandbox(b);
  const pos = suggestPosition(prime);
  const cap = sandboxRatingCap(b);
  const presets = [1, 50, 75, 99, SANDBOX_MAX];
  if (cap > SANDBOX_MAX) presets.push(cap);
  const groups = useMemo<RatingGroup[]>(() => CATEGORIES.filter(c => c.id !== 'size').map(c => ({ id: c.id, name: c.name, blurb: c.blurb, paths: categoryPaths(c.id) })), []);
  const free = (paths: string[]) => paths.filter(p => !locked.has(p));
  const setAll = (v: number) => setB(x => setSandbox(x, free(groups.flatMap(g => g.paths)), v));
  const lock = (paths: string[], on: boolean) => setLocked(prev => { const next = new Set(prev); for (const p of paths) { if (on) next.add(p); else next.delete(p); } return next; });
  const done = () => onDone(prime, Object.fromEntries([...locked].map(p => [p, prime[groups.find(g => g.paths.includes(p))!.id as CategoryId][p]])), { build: b, locked });
  const overall = primeOverall(prime, 'exact', pos);
  const overallBadge = <><span>PRIME OVERALL</span><b>{displayRating(overall)}</b></>;
  const godModeEnabled = !!b.godMode && b.godMode !== 'growth';
  return <section className="hunt-stage cv-builder cv-sandbox">
    <CreateSteps step={0} />
    <div className="hunt-stage-head"><h2>Create Anything</h2>
      {b.extendedRatings ? <div className="cv-budget">{overallBadge}</div>
        : <button type="button" className="cv-budget cv-sandbox-unlock" aria-label="Prime Overall (unlock 500 rating cap)"
            onClick={() => setB(current => ({ ...current, extendedRatings: true }))}>{overallBadge}</button>}
    </div>
    <p className="hint-text" aria-live="polite">Ratings {SANDBOX_MIN}–{cap}. Sandbox careers play for fun. Ranked play and rewards are disabled.</p>
    <BuildLibrary build={b} locks={locked} onLoad={entry => { setB(entry.build); setLocked(new Set(entry.locks)); }} />
    {b.extendedRatings && <fieldset className="cv-god-mode">
      <label>
        <input type="checkbox" checked={godModeEnabled} aria-describedby="cv-god-mode-warning"
          onChange={e => {
            const enabled = e.target.checked;
            setB(current => ({ ...current, godMode: enabled ? true : undefined }));
          }} />
        God Mode
      </label>
      <p id="cv-god-mode-warning"><b>WARNING — THE LEAGUE WILL NOT SURVIVE.</b> The scoreboard will scream past 5,000. A thousand rebounds, assists, steals and blocks every night will turn the record books to ash. When he steps onto the court, the other team will hear the final buzzer long before it sounds.</p>
      {godModeEnabled && <div className="cv-ultra-god-mode">
        <label>
          <input type="checkbox" checked={b.godMode !== true} aria-describedby="cv-ultra-god-mode-warning"
            onChange={e => {
              const enabled = e.target.checked;
              setB(current => ({ ...current, godMode: enabled ? 'ultra' : true }));
            }} />
          {godModeLabel('ultra')}
        </label>
        <p id="cv-ultra-god-mode-warning"><b>WARNING — THE SCOREBOARD IS THE LAST THING STILL ALIVE.</b> A million points and 20,000 rebounds, assists, steals and blocks each night. By the time the buzzer sounds, the league will be a ghost story.</p>
        {b.godMode !== true && <div className="cv-cosmic-god-mode">
          <label>
            <input type="checkbox" checked={b.godMode === 'cosmic'} aria-describedby="cv-cosmic-god-mode-warning"
              onChange={e => {
                const enabled = e.target.checked;
                setB(current => ({ ...current, godMode: enabled ? 'cosmic' : 'ultra' }));
              }} />
            {godModeLabel('cosmic')}
          </label>
          <p id="cv-cosmic-god-mode-warning"><b>WARNING — WHEN HE SHOOTS, UNIVERSES EXPLODE.</b> The instant the ball leaves his hand, whole universes detonate. Galaxies vanish before the ball reaches the rim. The final buzzer will echo through whatever reality is left. Expect around 100 billion points, rebounds, assists, steals and blocks per game.</p>
        </div>}
      </div>}
    </fieldset>}
    {b.extendedRatings && <fieldset className="cv-god-mode">
      <label>
        <input type="checkbox" checked={b.godMode === 'growth'} aria-describedby="cv-season-growth-help"
          onChange={e => {
            const enabled = e.target.checked;
            setB(current => ({ ...current, godMode: enabled ? 'growth' : undefined }));
          }} />
        {godModeLabel('growth')}
      </label>
      <p id="cv-season-growth-help">Start with 1 point, 1 rebound, 1 assist, 1 steal and 1 block per game. All five multiply by 5 each new season.</p>
    </fieldset>}
    <div className="cv-sandbox-presets" role="group" aria-label="Set every rating">
      <span>Set everything to</span>{presets.map(v => <button key={v} type="button" onClick={() => setAll(v)}>{v}</button>)}
      {locked.size > 0 && <span className="hint-text">({locked.size} locked, left as they are)</span>}
    </div>
    <details className="career-options">
      <summary>Height, wingspan & weight <small>{feetInches(b.heightIn)} · {b.weightLbs} lb</small></summary>
      <div className="cv-sliders cv-sandbox-size">
        <label><span>Height <b>{feetInches(b.heightIn)}</b></span><input type="range" min={SANDBOX_HEIGHT.min} max={SANDBOX_HEIGHT.max} value={b.heightIn} onChange={e => { const h = Number(e.target.value); setB({ ...b, heightIn: h, wingspanIn: b.wingspanIn + (h - b.heightIn) }); }} /></label>
        <label><span>Wingspan <b>{feetInches(prime.size['physical.wingspanInches'])}</b></span><input type="range" min={b.heightIn - 12} max={b.heightIn + 18} value={b.wingspanIn} onChange={e => setB({ ...b, wingspanIn: Number(e.target.value) })} /></label>
        <label><span>Weight <b>{b.weightLbs} lb</b></span><input type="range" min={SANDBOX_WEIGHT.min} max={SANDBOX_WEIGHT.max} value={b.weightLbs} onChange={e => setB({ ...b, weightLbs: Number(e.target.value) })} /></label>
      </div>
    </details>
    <p className="hint-text"><PixelIcon name="lock" size={12} /> Lock ratings to keep them at the same value through presets, training, and aging.</p>
    <RatingGroupsEditor groups={groups} value={p => b.values[p] ?? SANDBOX_MIN} min={SANDBOX_MIN} max={cap}
      onSet={(paths, v) => setB(x => setSandbox(x, paths, v))} locked={locked} onLock={lock}
      lockHint="Locked: he keeps this number his whole career (no growth, no aging); the group slider skips it." />
    <p>Suggested position: <b>{pos}</b> · prime overall <b>{displayRating(overall)}</b> <small className="hint-text">(over 99 a rating unlocks superstar effects: 110 athleticism plays all 48 minutes, 110 body owns the paint, 110 IQ lifts the team)</small></p>
    <div className="contest-actions"><button className="primary" onClick={done}>Next: name your player</button><button className="link-button" onClick={onBack}>Back</button></div>
  </section>;
}

// ---------------------------------------------------------------- name, position, number

const FIRST = ['Marcus', 'Jalen', 'Andre', 'Tyrese', 'Devin', 'Malik', 'Isaiah', 'Caleb', 'Darius', 'Jordan', 'Cam', 'Trey', 'Xavier', 'Elijah', 'Kobe', 'Zion'];
const LAST = ['Carter', 'Hayes', 'Brooks', 'Walker', 'Ellis', 'Grant', 'Mitchell', 'Reed', 'Coleman', 'Vaughn', 'Porter', 'Banks', 'Fields', 'Harlan', 'Stokes', 'Monroe'];

import { COUNTRIES } from '../../worldGames/data';
import { childName, FAMILY_BONUS, familyStrengths, inheritPrime, type UniverseParent } from '../../career/familyLegacy';
import { CATEGORY_BY_ID } from '../../career/categories';

export interface IdentityChoice { name: string; pos: Position; jersey: number; nationality?: string; readiness: Readiness; workout?: PreDraftWorkout; setup?: CareerSetup; parentId?: string; inheritedPrime?: Prime }

function CustomStart({ h, setup, change }: { h: NbaHistory; setup: CareerSetup | undefined; change: (start?: CareerSetup) => void }) {
  const [first, newest] = h.manifest.coverage.supportedStartYears;
  const defaultYear = newest + 1;
  const teams = setup && h.teams.filter(t => t.season === setup.seasonYear + 1 && (t.league === 'NBA' || t.league === 'BAA'))
    .sort((a, b) => a.name.localeCompare(b.name));
  return <div className="career-custom-start">
    <label className="career-custom-toggle"><input type="checkbox" checked={!!setup} onChange={event => change(event.target.checked ? {
      age: START_AGE, seasonYear: defaultYear, teamId: null, progression: 'normal',
    } : undefined)} /><span>Customize starting season, team and growth</span></label>
    {setup && <div className="career-custom-fields">
      <label><span>Starting age</span><select value={setup.age} onChange={event => change({ ...setup, age: Number(event.target.value) })}>
        {Array.from({ length: 22 }, (_, i) => i + 18).map(age => <option key={age}>{age}</option>)}
      </select></label>
      <label><span>First season</span><select value={setup.seasonYear} onChange={event => {
        const seasonYear = Number(event.target.value);
        const validTeam = h.teams.some(t => t.season === seasonYear + 1 && t.abbr === setup.teamId && t.league !== 'ABA');
        const startingTeam = seasonYear === first ? h.teams.find(t => t.season === first + 1 && t.league === 'BAA')?.abbr : null;
        change({ ...setup, seasonYear, teamId: validTeam ? setup.teamId : startingTeam ?? null });
      }}>
        {Array.from({ length: newest - first + 2 }, (_, i) => defaultYear - i).map(year =>
          <option key={year} value={year}>{formatSeason(year)}{year === defaultYear ? ' (through the draft)' : ''}</option>)}
      </select></label>
      <label><span>Starting team</span><select value={setup.teamId ?? ''} onChange={event => change({ ...setup, teamId: event.target.value || null })}>
        {setup.seasonYear !== first && <option value="">Enter the draft</option>}
        {teams && teams.map(team => <option key={team.abbr} value={team.abbr}>{team.name}</option>)}
      </select></label>
      <label><span>Offseason progression</span><select value={setup.progression} onChange={event => change({ ...setup, progression: event.target.value as CareerSetup['progression'] })}>
        <option value="normal">Standard</option><option value="slow">Slow (0.5×)</option><option value="fast">Fast (1.5×)</option><option value="fixed">No offseason growth or decline</option>
      </select></label>
    </div>}
  </div>;
}

export function IdentityView({ family = [], defaultName, prime: builtPrime, seed, onDone, onBack, ready, pct, rankedNotice, sandbox, h, locks, allowWorkout = false, allowCustomStart = false }: { family?: UniverseParent[]; /** The name to start from (a player from your 82-0 team). */ defaultName?: string; allowWorkout?: boolean; allowCustomStart?: boolean; rankedNotice?: string; prime: Prime; seed: number; onDone: (c: IdentityChoice) => void; onBack: () => void; ready: boolean; pct: number | null; /** Create Anything: "Exactly as built" is offered (and picked). */ sandbox?: boolean; /** For his prototype (the real players he plays like). */ h?: NbaHistory; /** Create Anything's locked ratings. */ locks?: Record<string, number> }) {
  const [name, setName] = useState(() => defaultName?.slice(0, 28) ?? `${FIRST[seed % FIRST.length]} ${LAST[Math.floor(seed / 7) % LAST.length]}`);
  const [parentId, setParentId] = useState('');
  const parent = family.find(f => f.playerId === parentId);
  const prime = useMemo(() => parent ? inheritPrime(builtPrime, parent.season) : builtPrime, [builtPrime, parent]);
  const [pos, setPos] = useState<Position>(() => suggestPosition(prime));
  const [jersey, setJersey] = useState(() => (seed % 50) + 1);
  const [nationality, setNationality] = useState('USA');
  const [readiness, setReadiness] = useState<Readiness>(sandbox ? 'exact' : 'balanced');
  const [workout, setWorkout] = useState<PreDraftWorkout>('skip');
  const [setup, setSetup] = useState<CareerSetup>();
  const [comparePlayers, setComparePlayers] = useState(false);
  const concern = preDraftWorkout(prime, seed, workout);
  const rookie = displayOverall(buildPlayer({ name: 'x', pos, jersey }, prime, startProgress(), readiness, String(setup?.seasonYear ?? 2026), setup?.age ?? START_AGE, seed, locks));
  const primeOvr = displayRating(primeOverall(prime, readiness, pos));
  const height = prime.size['physical.heightInches'];
  const shape = useMemo(() => primeShape(prime), [prime]);
  const teamId = setup?.teamId;
  const phone = usePhone();
  const extras = <>
        {h && allowCustomStart && <CustomStart h={h} setup={setup} change={setSetup} />}
        {allowWorkout && !teamId && <label className="career-workout">Pre-draft workout <select value={workout} onChange={e => setWorkout(e.target.value as PreDraftWorkout)}>
          <option value="skip">Skip the workout</option><option value="standard">Standard team workout</option><option value="max">Maximum effort workout</option>
        </select><small>{concern.risk}% chance of a setback. A strong workout can improve early readiness and scout interest.</small></label>}
  </>;
  return <section className="hunt-stage cv-builder career-identity-builder">
    <CreateSteps step={1} />
    <div className="cv-builder-head"><h2>Create your player</h2></div>
    <div className="career-identity-layout">
      <div className="career-identity-form">
        <div className="career-identity-fields">
          <label><span>Name</span><input className="year-input" value={name} maxLength={28} onChange={e => setName(e.target.value)} /></label>
          <label><span>Position <small>Suggested {suggestPosition(prime)}</small></span><select value={pos} onChange={e => setPos(e.target.value as Position)}>{(['PG', 'SG', 'SF', 'PF', 'C'] as Position[]).map(p => <option key={p}>{p}</option>)}</select></label>
          <label><span>{phone ? 'Number' : 'Jersey number'}</span><input className="year-input" type="number" min={0} max={99} value={jersey} onChange={e => setJersey(Math.max(0, Math.min(99, Number(e.target.value) || 0)))} /></label>
          {family.length > 0 && <label><span>Family <small>Child of a retired Universe player</small></span><select value={parentId} onChange={e => { const id = e.target.value; setParentId(id); if (id) setName(n => childName(n, id)); }}>
            <option value="">No family tie</option>
            {family.map(f => <option key={f.playerId} value={f.playerId}>Child of {f.playerId}</option>)}
          </select>{parent && <small>+{FAMILY_BONUS} in {familyStrengths(parent.season).map(id => CATEGORY_BY_ID.get(id)?.name ?? id).join(', ') || 'no skills (no record kept)'}</small>}</label>}
          {allowCustomStart && <label><span>{phone ? 'Country' : 'National team'}</span><select value={nationality} onChange={e => setNationality(e.target.value)}>
            {COUNTRIES.map(country => <option key={country.name} value={country.name}>{country.name}</option>)}
          </select></label>}
        </div>
        <fieldset className="career-readiness">
          <legend>Rookie readiness</legend>
          <div className="hunt-choices">{(sandbox ? ['exact', ...NORMAL_READINESS] as Readiness[] : NORMAL_READINESS).map(r => <button key={r} className={`hunt-choice ${readiness === r ? 'on' : ''}`} aria-pressed={readiness === r} onClick={() => setReadiness(r)}><b>{READINESS[r].name}</b><span>{READINESS[r].blurb}</span></button>)}</div>{phone && <p className="career-readiness-note">{READINESS[readiness].blurb}</p>}
        </fieldset>
        {(h && allowCustomStart || allowWorkout && !teamId) && (phone ? <Fold title="More choices" note="Start, team, growth and workout">{extras}</Fold> : extras)}
      </div>
      <aside className="career-identity-side">
        <section className="career-prospect career-court-panel" aria-label="Prospect preview"
          style={teamId ? { '--career-team-color': teamColors(teamId).primary } as CSSProperties : undefined}>
          <div className="career-court-art" aria-hidden="true">
            <PlayerAvatar playerId={name || 'Career prospect'} teamId={teamId} jerseyNumber={jersey} heightInches={height} age={setup?.age ?? START_AGE} size={138} />
          </div>
          <div className="career-prospect-copy">
            <strong>{name.trim() || 'Your prospect'}</strong>
            <p>{pos} · {feetInches(height)} · {prime.body['physical.weightLbs']} lb · Age {setup?.age ?? START_AGE}</p>
            <dl className="career-player-metrics">
              <div><dt>Starting OVR</dt><dd title={playerCaliber(rookie)}>{rookie}</dd></div>
              <div><dt>Prime OVR</dt><dd title={playerCaliber(primeOvr)}>{primeOvr}</dd></div>
            </dl>
          </div>
        </section>
        {h && <details className="career-options career-comparison" onToggle={event => setComparePlayers(event.currentTarget.open)}>
          <summary>NBA player comparisons</summary>
          {comparePlayers && <PrototypeCard shape={shape} h={h} showHeading={false} />}
        </details>}
      </aside>
    </div>
    <div className="career-identity-footer">
      <div>
        {rankedNotice && <p className="hint-text">{setup ? 'Custom career starts stay off the Legacy leaderboard.' : rankedNotice}</p>}
        {!ready && !setup && <p className="hint-text">Preparing your draft{pct != null ? ` · ${pct}%` : '…'}</p>}
      </div>
      <div className="career-actions">
        <button className="arena-secondary" onClick={onBack}>Back</button>
        <button className="arena-gold" disabled={!name.trim()} onClick={() => onDone({ name: name.trim(), pos, jersey, nationality, readiness, setup, ...(allowWorkout && !teamId ? { workout } : {}), ...(parent ? { parentId: parent.playerId, inheritedPrime: prime } : {}) })}>{teamId ? 'Start career' : 'Enter the draft'}</button>
      </div>
    </div>
  </section>;
}
