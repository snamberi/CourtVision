import { useId, useMemo, useState } from 'react';
import { plural } from '../../lib/humanize';
import { formatDraftYear } from '../../simulation/calendar';
import { calculateOverall, displayOverall, playerCaliber } from '../../simulation/engine/overall';
import { RNG } from '../../simulation/engine/rng';
import { computeAskingSalary, type GMLeagueExtras } from '../../simulation/gm';
import { addProspect, changeWaiting, createPlayer, draftOnNow, draftYears, planProblem } from '../../simulation/godDraft';
import type { League } from '../../simulation/league';
import { COLLEGES, NATIONALITIES, generatePlayerOrigin } from '../../simulation/names';
import { collectPlayerIds } from '../../simulation/playerIds';
import { AGE, HEIGHT, LEVEL, POSITIONS, POSITION_NAME, buildPlayer, stylesFor, type PlayerPlan, type WaitingProspect } from '../../simulation/playerMaker';
import { ARCHETYPES } from '../../simulation/archetypes';
import { PlayerAvatar } from '../PlayerAvatar';
import '../godTools.css';
import './god.css';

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

/** A number you can drag or type. */
export function Level({ label, value, min = LEVEL.min, max = LEVEL.max, note, onChange }: { label: string; value: number; min?: number; max?: number; note?: string; onChange: (n: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const set = (text: string) => { const n = Math.round(Number(text)); setTyped(text); if (text.trim() && Number.isFinite(n) && n >= min && n <= max) onChange(n); };
  return <div className="god-level"><label><span>{label}</span>{note && <small>{note}</small>}
    <input type="number" inputMode="numeric" min={min} max={max} value={typed ?? value} onChange={e => set(e.target.value)} onBlur={() => setTyped(null)} /></label>
    <input type="range" min={min} max={max} value={value} aria-label={`${label}, slider`} onChange={e => { setTyped(null); onChange(Number(e.target.value)); }} /></div>;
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
  const { name: _name, ...rest } = plan, built = useMemo(() => buildPlayer({ ...rest, name: 'x y' }, '2026', null), [JSON.stringify(rest)]); // eslint-disable-line react-hooks/exhaustive-deps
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
      setPlan(p => ({ ...stranger(league, extras, kind), pos: p.pos, age: p.age, overall: p.overall, potential: p.potential }));
      setTried(false);
    } catch (e) { onToast(say(e), 'error'); }
  };

  return <div className="god-maker">
    <div className="god-maker-top">
      <PlayerAvatar playerId={plan.name.trim() || 'x'} teamId={team?.teamId} jerseyNumber={built.jerseyNumber} heightInches={height} size={72} title="What he looks like" />
      <p aria-live="polite"><b>{plan.name.trim() || 'No name yet'}</b><span>{POSITION_NAME[plan.pos]}, {plan.age}, {feet(height)}, {built.attributes.physical.weightLbs} lb</span><span>{built.archetypeLabel}. {playerCaliber(displayOverall(built))} today.</span></p>
    </div>
    <div className="god-row"><label className="god-wide">Name <input value={plan.name} maxLength={40} autoComplete="off" aria-invalid={tried && !!problem} onChange={e => set({ name: e.target.value })} /></label>
      <button type="button" onClick={() => { const s = stranger(league, extras, kind); set({ name: s.name, from: s.from, college: s.college, seed: s.seed }); }}>Someone else</button></div>
    {tried && problem && <p role="alert">{problem}</p>}
    <div className="god-next" role="radiogroup" aria-label="Position"><em>Position</em>{POSITIONS.map(p => <button key={p} type="button" role="radio" aria-checked={plan.pos === p} title={POSITION_NAME[p]} onClick={() => set({ pos: p, style: undefined })}>{p}</button>)}</div>
    <div className="god-levels">
      <Level label="Overall" value={plan.overall} note={plan.overall > LEVEL.normalTop ? 'Past the best ever' : undefined} onChange={overall => set({ overall, potential: Math.max(plan.potential, overall) })} />
      <Level label="Potential" value={plan.potential} onChange={potential => set({ potential, overall: Math.min(plan.overall, potential) })} />
      <Level label={kind === 'prospect' ? 'Age on draft day' : 'Age'} value={plan.age} min={AGE.min} max={age} onChange={n => set({ age: n })} />
    </div>
    <details className="god-more"><summary>Style, height, home and number</summary><div className="god-row">
      <label>Style <select value={plan.style ?? ''} onChange={e => set({ style: e.target.value || undefined })}><option value="">Any that fits</option>
        <optgroup label={`Fits a ${POSITION_NAME[plan.pos].toLowerCase()}`}>{fits.map(a => <option key={a.key} value={a.key}>{a.label}</option>)}</optgroup>
        <optgroup label="Something new">{others.map(a => <option key={a.key} value={a.key}>{a.label}</option>)}</optgroup></select></label>
      <label>Height <select value={plan.height ?? ''} onChange={e => set({ height: e.target.value ? Number(e.target.value) : undefined })}><option value="">What suits the position</option>{Array.from({ length: HEIGHT.max - HEIGHT.min + 1 }, (_, i) => HEIGHT.min + i).map(h => <option key={h} value={h}>{feet(h)}</option>)}</select></label>
      <label>From <input list={`${ids}n`} value={plan.from ?? ''} maxLength={30} onChange={e => set({ from: e.target.value || undefined })} /></label>
      <label>College <input list={`${ids}c`} value={plan.college ?? ''} maxLength={40} placeholder="None" onChange={e => set({ college: e.target.value || undefined })} /></label>
      <label>Number <input type="number" inputMode="numeric" min={0} max={99} value={plan.number ?? ''} placeholder="Any" onChange={e => { const n = Number(e.target.value); set({ number: e.target.value !== '' && Number.isInteger(n) && n >= 0 && n <= 99 ? n : undefined }); }} /></label>
      {kind === 'prospect' && <label>Scouts <select value={plan.scouts ?? ''} onChange={e => set({ scouts: (e.target.value || undefined) as PlayerPlan['scouts'] })}><option value="">See him as he is</option><option value="less">Miss how good he is</option><option value="more">Think he’s better</option></select></label>}
      <datalist id={`${ids}n`}>{NATIONALITIES.map(n => <option key={n.country} value={n.country} />)}</datalist><datalist id={`${ids}c`}>{COLLEGES.map(c => <option key={c} value={c} />)}</datalist>
    </div></details>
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
