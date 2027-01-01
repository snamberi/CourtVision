import { useId, useMemo, useState, type ReactNode } from 'react';
import { plural } from '../../lib/humanize';
import { formatDraftYear } from '../../simulation/calendar';
import { calculateOverall, displayOverall, playerCaliber } from '../../simulation/engine/overall';
import { RNG } from '../../simulation/engine/rng';
import { computeAskingSalary, type GMLeagueExtras } from '../../simulation/gm';
import { addProspect, changeWaiting, createPlayer, draftOnNow, draftYears, planProblem } from '../../simulation/godDraft';
import type { League } from '../../simulation/league';
import { COLLEGES, NATIONALITIES, generatePlayerOrigin } from '../../simulation/names';
import { collectPlayerIds } from '../../simulation/playerIds';
import { AGE, HEIGHT, LEVEL, POSITIONS, POSITION_NAME, buildPlayer, planAt, settled, stylesFor, type PlayerPlan, type WaitingProspect } from '../../simulation/playerMaker';
import { ARCHETYPES } from '../../simulation/archetypes';
import type { PlayerSeason } from '../../simulation/types';
import { PlayerAvatar } from '../PlayerAvatar';
import { Level } from './Level';
import { Habits, Ratings } from './Skills';
import { TurnOut, WAYS, range, useOutlook, type TurnChoice } from './TurnOut';
import '../godTools.css';
import './god.css';

const MEASURED = new Set(['physical.weightLbs', 'physical.wingspanInches', 'physical.standingReachInches']);
export type Toast = (text: string, tone?: 'success' | 'error' | 'info') => void;
export interface GodPageProps {
  league: League; extras: GMLeagueExtras; controlledTeamId: string | null;
  onChange: (league: League, extras: GMLeagueExtras) => void; onOpenPlayer: (playerId: string) => void; onToast: Toast;
}
export const say = (e: unknown) => e instanceof Error ? e.message : String(e);
export const feet = (inches: number) => `${Math.floor(inches / 12)}′ ${inches % 12}″`;

/** Somebody new, with a name nobody in the league has. */
function stranger(league: League, extras: GMLeagueExtras, kind: 'prospect' | 'player'): PlayerPlan {
  const seed = 1 + Math.floor(Math.random() * 1_999_999_999), rng = new RNG(seed), from = generatePlayerOrigin(rng, collectPlayerIds(league, extras));
  return { name: from.name, pos: POSITIONS[rng.nextInt(5)], seed, from: from.nationality, ...(from.college ? { college: from.college } : {}), ...(kind === 'prospect' ? { age: 19, overall: 50, potential: 70 } : { age: 25, overall: 60, potential: 65 }) };
}

/** What is folded away, with what it says now. */
export function Fold({ title, now, children }: { title: string; now?: ReactNode; children: () => ReactNode }) {
  const [open, setOpen] = useState(false);
  return <details className="god-more god-fold" open={open} onToggle={e => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }}><summary>{title}{now ? <small>{now}</small> : null}</summary>{open && children()}</details>;
}
/** His measurements. */
export function Body({ player, suits, onSet }: { player: PlayerSeason; /** His height follows from his position. */ suits?: boolean; onSet: (path: string, value: number | undefined) => void }) {
  const b = player.attributes.physical, pick = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i), span = Math.round(b.wingspanInches), height = Math.round(b.heightInches);
  return <>
    <label>Height <select value={suits ? '' : height} onChange={e => onSet('physical.heightInches', e.target.value ? Number(e.target.value) : undefined)}>{suits != null && <option value="">What suits the position</option>}{pick(Math.min(HEIGHT.min, height), Math.max(HEIGHT.max, height)).map(h => <option key={h} value={h}>{feet(h)}</option>)}</select></label>
    <label>Wingspan <select value={span} onChange={e => onSet('physical.wingspanInches', Number(e.target.value))}>{pick(Math.min(64, span), Math.max(102, span)).map(h => <option key={h} value={h}>{feet(h)}</option>)}</select></label>
    <label>Weight, lb <input type="number" inputMode="numeric" min={130} max={400} key={Math.round(b.weightLbs)} defaultValue={Math.round(b.weightLbs)} onBlur={e => { const n = Math.round(Number(e.target.value)); if (n >= 130 && n <= 400 && n !== Math.round(b.weightLbs)) onSet('physical.weightLbs', n); }} /></label>
  </>;
}

/**
 * God mode's player maker. A prospect goes into the draft of the year you choose; a player goes straight onto a team or
 * into free agency. With `waiting`, it changes a prospect whose year hasn't come yet.
 */
export function MakePlayer({ kind, league, extras, onChange, onOpenPlayer, onToast, teamId, waiting, onDone }: GodPageProps & {
  kind: 'prospect' | 'player'; /** The team chosen to begin with. */ teamId?: string | null; waiting?: WaitingProspect; onDone?: () => void;
}) {
  const ids = useId();
  const [plan, setPlan] = useState<PlayerPlan>(() => { if (waiting) { const { year: _, ...his } = waiting; return his; } return stranger(league, extras, kind); });
  const years = draftYears(league, extras), [year, setYear] = useState(waiting?.year ?? years[0]);
  const [to, setTo] = useState(teamId ?? ''), [deal, setDeal] = useState({ years: 3, pay: '' });
  const [last, setLast] = useState<{ name: string; where: string; page: boolean } | null>(null), [tried, setTried] = useState(false);
  const set = (patch: Partial<PlayerPlan>) => setPlan(p => ({ ...p, ...patch }));
  // What he is made from changed, so the overall is read from him again when some of it was set by hand.
  const shape = (patch: Partial<PlayerPlan>) => setPlan(p => settled({ ...p, ...patch }));
  const choice: TurnChoice = { turn: plan.turn ?? 'luck', path: plan.path }, mine = useMemo(() => new Set(Object.keys(plan.set ?? {})), [plan.set]);
  const { name: _name, turn: _turn, path: _path, from: _from, college: _college, ...rest } = plan, built = useMemo(() => buildPlayer({ ...rest, name: 'x y' }, '2026', null), [JSON.stringify(rest)]); // eslint-disable-line react-hooks/exhaustive-deps
  const out = useOutlook(built, choice, league.rulesSettings), ratings = [...mine].filter(p => /^(physical|offense|defense|mental)\./.test(p) && !MEASURED.has(p)).length, habits = [...mine].filter(p => /^(shot|passing|driving|role|ballD)/.test(p)).length;
  const byHand = (paths: string[], value: number) => setPlan(p => settled({ ...p, set: { ...p.set, ...Object.fromEntries(paths.map(path => [path, value])) } }));
  const letGo = (paths: string[]) => setPlan(p => settled({ ...p, set: Object.fromEntries(Object.entries(p.set ?? {}).filter(([path]) => !paths.includes(path))) }));
  const team = league.teams.find(t => t.teamId === to), problem = planProblem(league, extras, plan, waiting?.name), asks = computeAskingSalary(calculateOverall(built), extras.capSettings);
  const fits = stylesFor(plan.pos), others = ARCHETYPES.filter(a => !fits.includes(a)), full = team && team.seasons.length >= extras.capSettings.maxRosterSize;
  const age = kind === 'prospect' ? 30 : AGE.max, height = built.attributes.physical.heightInches;
  const atDraft = draftOnNow(league, extras), onBoard = extras.draftClass[0]?.trueSeason.season === atDraft;

  const make = () => {
    setTried(true);
    if (problem) return;
    try {
      if (kind === 'prospect') {
        onChange(league, waiting ? changeWaiting(league, extras, waiting.name, plan, year) : addProspect(league, extras, plan, year));
        setLast({ name: plan.name.trim(), where: `in the ${formatDraftYear(year)} draft`, page: year === atDraft && onBoard });
        onToast(`${plan.name.trim()} is in the ${formatDraftYear(year)} draft.`, 'success');
      } else {
        const pay = deal.pay.trim() === '' ? undefined : Number(deal.pay) * 1_000_000, r = createPlayer(league, extras, plan, team?.teamId ?? null, { years: deal.years, ...(pay != null && Number.isFinite(pay) ? { pay } : {}) });
        onChange(r.league, r.extras);
        setLast({ name: r.name, where: team ? `with ${team.name}` : 'a free agent', page: true });
        onToast(team ? `${r.name} plays for ${team.name} now.` : `${r.name} is a free agent now.`, 'success');
      }
      if (waiting) { onDone?.(); return; }
      // The next one starts as a stranger again, at the level you were working at.
      setPlan(p => ({ ...stranger(league, extras, kind), pos: p.pos, age: p.age, overall: p.overall, potential: p.potential, ...(p.turn ? { turn: p.turn } : {}) }));
      setTried(false);
    } catch (e) { onToast(say(e), 'error'); }
  };

  return <div className="god-maker">
    <div className="god-maker-top">
      <PlayerAvatar playerId={plan.name.trim() || 'x'} teamId={team?.teamId} jerseyNumber={built.jerseyNumber} heightInches={height} size={72} title="What he looks like" />
      <p aria-live="polite"><b>{plan.name.trim() || 'No name yet'}</b><span>{POSITION_NAME[plan.pos]}, {plan.age}, {feet(height)}, {built.attributes.physical.weightLbs} lb</span><span>{built.archetypeLabel}. {playerCaliber(displayOverall(built))} today.</span></p>
    </div>
    <div className="god-row"><label className="god-wide">Name <input value={plan.name} maxLength={40} autoComplete="off" aria-invalid={tried && !!problem} onChange={e => set({ name: e.target.value })} /></label>
      <button type="button" onClick={() => { const s = stranger(league, extras, kind); shape({ name: s.name, from: s.from, college: s.college, seed: s.seed }); }}>Someone else</button></div>
    {tried && problem && <p role="alert">{problem}</p>}
    <div className="god-next" role="radiogroup" aria-label="Position"><em>Position</em>{POSITIONS.map(p => <button key={p} type="button" role="radio" aria-checked={plan.pos === p} title={POSITION_NAME[p]} onClick={() => shape({ pos: p, style: undefined })}>{p}</button>)}</div>
    <div className="god-levels">
      <Level label="Overall" value={plan.overall} note={plan.overall > LEVEL.normalTop ? 'Past the best ever' : undefined} onChange={overall => setPlan(p => { const next = planAt(p, overall); return { ...next, potential: Math.max(p.potential, next.overall) }; })} />
      <Level label="Potential" value={plan.potential} note="What people expect" onChange={potential => setPlan(p => { const next = potential < p.overall ? planAt(p, potential) : p; return { ...next, potential: Math.max(potential, next.overall) }; })} />
      <Level label={kind === 'prospect' ? 'Age on draft day' : 'Age'} value={plan.age} min={AGE.min} max={age} onChange={n => shape({ age: n })} />
    </div>
    <Fold title="How he turns out" now={`${WAYS[plan.turn ?? 'luck'][0]}${out ? `: ${range(out.peak)}` : ''}`}>{() => <TurnOut player={built} choice={choice} out={out} onChange={({ turn, path }) => set({ turn: turn === 'luck' || turn === null ? undefined : turn, path: path && Object.keys(path).length ? path : undefined })} />}</Fold>
    <Fold title="Every rating" now={ratings ? `${ratings} set by you` : 'From his level and style'}>{() => <Ratings player={built} mine={mine} onSet={byHand} onLetGo={letGo} />}</Fold>
    <Fold title="How he plays, and badges" now={habits || plan.badges ? 'Changed by you' : 'From his style'}>{() => <Habits player={built} mine={mine} onSet={byHand} onLetGo={letGo} onBadges={badges => set({ badges })} />}</Fold>
    <Fold title="Style, body and home" now={built.archetypeLabel}>{() => <div className="god-row">
      <label>Style <select value={plan.style ?? ''} onChange={e => shape({ style: e.target.value || undefined })}><option value="">Any that fits</option>
        <optgroup label={`Fits a ${POSITION_NAME[plan.pos].toLowerCase()}`}>{fits.map(a => <option key={a.key} value={a.key}>{a.label}</option>)}</optgroup>
        <optgroup label="Something new">{others.map(a => <option key={a.key} value={a.key}>{a.label}</option>)}</optgroup></select></label>
      <Body player={built} suits={plan.height == null} onSet={(path, v) => path === 'physical.heightInches' ? shape({ height: v }) : byHand([path], v!)} />
      <label>From <input list={`${ids}n`} value={plan.from ?? ''} maxLength={30} onChange={e => set({ from: e.target.value || undefined })} /></label>
      <label>College <input list={`${ids}c`} value={plan.college ?? ''} maxLength={40} placeholder="None" onChange={e => set({ college: e.target.value || undefined })} /></label>
      <label>Number <input type="number" inputMode="numeric" min={0} max={99} value={plan.number ?? ''} placeholder="Any" onChange={e => { const n = Number(e.target.value); set({ number: e.target.value !== '' && Number.isInteger(n) && n >= 0 && n <= 99 ? n : undefined }); }} /></label>
      {kind === 'prospect' && <label>Scouts <select value={plan.scouts ?? ''} onChange={e => set({ scouts: (e.target.value || undefined) as PlayerPlan['scouts'] })}><option value="">See him as he is</option><option value="less">Miss how good he is</option><option value="more">Think he’s better</option></select></label>}
      <datalist id={`${ids}n`}>{NATIONALITIES.map(n => <option key={n.country} value={n.country} />)}</datalist><datalist id={`${ids}c`}>{COLLEGES.map(c => <option key={c} value={c} />)}</datalist>
    </div>}</Fold>
    {kind === 'prospect'
      ? <div className="god-row"><label>Draft <select value={year} onChange={e => setYear(e.target.value)}>{years.map((y, i) => <option key={y} value={y}>{formatDraftYear(y)}{i === 0 ? extras.draftDayOpen ? ' (on now)' : ' (the next one)' : ''}</option>)}</select></label>
        <button type="button" className="primary" onClick={make}>{waiting ? 'Save' : `Put him in the ${formatDraftYear(year)} draft`}</button>{waiting && <button type="button" onClick={onDone}>Cancel</button>}</div>
      : <div className="god-row"><label>Goes to <select value={to} onChange={e => setTo(e.target.value)}><option value="">Free agency</option>{league.teams.map(t => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}</select></label>
        {team && <><label>Years <select value={deal.years} onChange={e => setDeal(d => ({ ...d, years: Number(e.target.value) }))}>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
          <label>Pay a year, $M <input type="number" inputMode="decimal" min={0} max={200} step={0.5} value={deal.pay} placeholder={(asks / 1e6).toFixed(1)} onChange={e => setDeal(d => ({ ...d, pay: e.target.value }))} /></label></>}
        <button type="button" className="primary" onClick={make}>{team ? `Add him to ${team.name}` : 'Make him a free agent'}</button></div>}
    {full && <p className="hint-text">{team.name} has {plural(team.seasons.length, 'player')} already. {team.teamId === to && league.frontOffice?.teamId === to ? 'You may have to let someone go before the next game.' : 'An AI team lets its weakest player go when it has too many.'}</p>}
    {last && <p className="god-made" role="status"><b>{last.name}</b> is {last.where}. {last.page ? <button type="button" onClick={() => onOpenPlayer(last.name)}>Open his page</button> : 'He joins when that class is made.'}</p>}
  </div>;
}
