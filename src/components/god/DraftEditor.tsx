import { useMemo, useState } from 'react';
import { plural } from '../../lib/humanize';
import { formatDraftYear } from '../../simulation/calendar';
import { consensusScore } from '../../simulation/draftNight';
import { displayOverall, displayPotential, displayRating } from '../../simulation/engine/overall';
import type { DraftProspect } from '../../simulation/gm';
import { canOpenClass, changeProspect, clearOrder, draftOnNow, draftOrderNow, givePick, movePick, openClass, otherClass, removeProspects, removeWaiting, waitingFor } from '../../simulation/godDraft';
import type { League } from '../../simulation/league';
import { AGE, atLevel, baseFor, scoutsSee, withPotential, withSet, type ProspectChange } from '../../simulation/playerMaker';
import { madeByYou } from '../../simulation/rookieEligibility';
import { primaryPosition } from '../../simulation/teamStatus';
import type { PlayerSeason } from '../../simulation/types';
import { ratingGroups } from '../playerRatings';
import { useConfirmation } from '../useConfirmation';
import { Level } from './Level';
import { Body, Fold, MakePlayer, feet, say, type GodPageProps } from './MakePlayer';
import { Habits, Ratings } from './Skills';
import { TurnOut, WAYS, range, turned, useOutlook, type TurnChoice } from './TurnOut';

const SHOWN = 12;

/** Make a prospect, and see who is waiting for a later draft. */
export function ProspectTools(props: GodPageProps) {
  const { league, extras, onChange, onToast } = props, [editing, setEditing] = useState<string | null>(null);
  const list = [...waitingFor(extras)].sort((a, b) => parseInt(a.year, 10) - parseInt(b.year, 10) || b.potential - a.potential), one = list.find(w => w.name === editing);
  return <>
    {one ? <MakePlayer key={one.name} {...props} kind="prospect" waiting={one} onDone={() => setEditing(null)} /> : <MakePlayer {...props} kind="prospect" />}
    {list.length > 0 && <><h4 className="god-sub">Waiting for their draft</h4><ul className="god-list">{list.map(w => <li key={w.name}><b>{w.name}</b><small>{formatDraftYear(w.year)} draft, {w.pos}, {w.overall} overall, {w.potential} potential</small>
      <span className="god-acts"><button type="button" onClick={() => setEditing(w.name)}>Change</button><button type="button" onClick={() => { onChange(league, removeWaiting(league, extras, w.name)); onToast(`${w.name} is off the list.`, 'info'); }}>Remove</button></span></li>)}</ul></>}
  </>;
}

/** The class on the board and the pick order, for the draft that comes next or is on now. */
export function DraftEditor(props: GodPageProps) {
  const [part, setPart] = useState<'class' | 'order'>('class');
  return <div className="god-draft">
    <div className="god-next" role="radiogroup" aria-label="What to edit">{([['class', 'The prospects'], ['order', 'The pick order']] as const).map(([id, label]) => <button key={id} type="button" role="radio" aria-checked={part === id} onClick={() => setPart(id)}>{label}</button>)}</div>
    {part === 'class' ? <ClassEditor {...props} /> : <OrderEditor {...props} />}
  </div>;
}

function ClassEditor({ league, extras, onChange, onOpenPlayer, onToast }: GodPageProps) {
  const [find, setFind] = useState(''), [all, setAll] = useState(false), [open, setOpen] = useState<string | null>(null);
  const { ask, confirmation } = useConfirmation();
  const year = formatDraftYear(draftOnNow(league, extras)), list = useMemo(() => [...extras.draftClass].sort((a, b) => consensusScore(b) - consensusScore(a)), [extras.draftClass]);
  const attempt = (work: () => typeof extras, done?: string) => { try { onChange(league, work()); if (done) onToast(done, 'success'); } catch (e) { onToast(say(e), 'error'); } };
  if (!list.length) return canOpenClass(league, extras)
    ? <><p>The {year} class isn’t on the board yet. You can look at it now and change it.</p><button type="button" className="primary" onClick={() => attempt(() => openClass(league, extras))}>Show the {year} class</button></>
    : <p>The {year} class comes with the new season. Prospects you make before that wait for it.</p>;
  const mine = list.filter(p => madeByYou(p.trueSeason)), word = find.trim().toLowerCase(), found = word ? list.filter(p => p.playerId.toLowerCase().includes(word)) : list, shown = all || word ? found : found.slice(0, SHOWN);
  return <>{confirmation}
    <p><b>The {year} draft</b> has {plural(list.length, 'prospect')}{mine.length ? `, ${mine.length} of them yours` : ''}. These are their true levels, not what scouts say.</p>
    {list.length > SHOWN && <div className="god-row"><label className="god-wide">Find a prospect <input value={find} onChange={e => setFind(e.target.value)} /></label></div>}
    <ol className="god-list">{shown.map(p => <li key={p.playerId} className={open === p.playerId ? 'is-open' : ''}>
      <b>{p.playerId}</b><small>{primaryPosition(p.trueSeason)}, {p.trueSeason.age}, {displayOverall(p.trueSeason)} overall, {displayPotential(p.trueSeason)} potential{scoutsSee(p) ? `, scouts say ${displayRating(p.scoutedPotential)}` : ''}</small>
      <span className="god-acts"><button type="button" aria-expanded={open === p.playerId} onClick={() => setOpen(o => o === p.playerId ? null : p.playerId)}>Change</button><button type="button" onClick={() => attempt(() => removeProspects(league, extras, [p.playerId]), `${p.playerId} is out of the ${year} draft.`)}>Remove</button></span>
      {open === p.playerId && <ProspectEditor prospect={p} rules={league.rulesSettings} onOpen={() => onOpenPlayer(p.playerId)} onSave={to => { attempt(() => changeProspect(league, extras, p.playerId, to), `${p.playerId} is changed.`); setOpen(null); }} />}
    </li>)}</ol>
    {!shown.length && <p className="hint-text">Nobody here has that name.</p>}
    <div className="god-row">{!word && found.length > SHOWN && <button type="button" onClick={() => setAll(a => !a)}>{all ? 'Show fewer' : `Show all ${found.length}`}</button>}
      {!(extras.draftDayOpen && extras.draftPickIndex > 0) && <button type="button" onClick={() => ask({ title: 'Draw another class?', description: mine.length ? `Everyone you didn’t make is replaced by someone new. Your ${plural(mine.length, 'prospect')} stay.` : 'Everyone in this class is replaced by someone new.', confirmLabel: 'Draw another class', onConfirm: () => attempt(() => otherClass(league, extras, Math.floor(Math.random() * 1e9)), `The ${year} class is new.`) })}>Draw another class</button>}
      {mine.length > 0 && mine.length < list.length && <button type="button" onClick={() => ask({ title: 'Keep only yours?', description: `${plural(list.length - mine.length, 'prospect')} you didn’t make leave the ${year} draft. Picks nobody is left for are skipped.`, confirmLabel: 'Keep only mine', destructive: true, onConfirm: () => attempt(() => removeProspects(league, extras, list.filter(p => !madeByYou(p.trueSeason)).map(p => p.playerId)), `Only your prospects are left in the ${year} draft.`) })}>Keep only mine</button>}</div>
  </>;
}

/** One prospect on the board: every change shows at once, and Save puts it in the class. */
function ProspectEditor({ prospect: p, rules, onSave, onOpen }: { prospect: DraftProspect; rules?: League['rulesSettings']; onSave: (to: ProspectChange) => void; onOpen: () => void }) {
  const was = p.trueSeason, [him, setHim] = useState(was), [set, setSet] = useState<Record<string, number>>({}), [scouts, setScouts] = useState(scoutsSee(p) ?? null), [choice, setChoice] = useState<TurnChoice>({ turn: null });
  const [seed] = useState(() => 1 + Math.floor(Math.random() * 1e9)), mine = useMemo(() => new Set(Object.keys(set)), [set]), out = useOutlook(him, choice, rules), overall = displayOverall(him), ceiling = displayPotential(him);
  const expect = (x: PlayerSeason, potential: number): PlayerSeason => withPotential(x, Math.max(displayOverall(x), potential));
  // What was set by hand stays, and the rest of him moves to the level asked for.
  const level = (to: number) => expect(Object.keys(set).length ? withSet(atLevel(him, baseFor(to, b => withSet(atLevel(him, b), set))), set) : atLevel(him, to), ceiling);
  const put = (paths: string[], value: number) => { const more = Object.fromEntries(paths.map(path => [path, value])); setSet(s => ({ ...s, ...more })); setHim(h => expect(withSet(h, more), ceiling)); };
  const turn = choice.turn ?? (him.development.course ? null : 'luck');
  return <div className="god-edit"><div className="god-levels">
    <Level label="Overall" value={overall} onChange={to => setHim(level(to))} />
    <Level label="Potential" value={ceiling} note="What people expect" onChange={to => setHim(expect(to < overall ? level(to) : him, to))} />
    <Level label="Age" value={him.age} min={AGE.min} max={Math.max(30, was.age)} onChange={age => setHim(h => ({ ...h, age }))} /></div>
    <Fold title="How he turns out" now={`${turn ? WAYS[turn][0] : 'As you decided before'}${out ? `: ${range(out.peak)}` : ''}`}>{() => <TurnOut player={him} choice={choice} out={out} onChange={setChoice} />}</Fold>
    <Fold title="Every rating" now={mine.size ? 'Changed by you' : `${ratingGroups(him).reduce((n, g) => n + g.paths.length, 0)} of them`}>{() => <Ratings player={him} mine={mine} onSet={put} />}</Fold>
    <Fold title="How he plays, and badges">{() => <Habits player={him} mine={mine} onSet={put} onBadges={badges => setHim(h => ({ ...h, badges }))} />}</Fold>
    <Fold title="Body" now={`${feet(Math.round(him.attributes.physical.heightInches))}, ${Math.round(him.attributes.physical.weightLbs)} lb`}>{() => <div className="god-row"><Body player={him} onSet={(path, v) => { if (v != null) setHim(h => expect(withSet(h, { [path]: v }), ceiling)); }} /></div>}</Fold>
    <div className="god-row"><label>Scouts <select value={scouts ?? ''} onChange={e => setScouts((e.target.value || null) as 'less' | 'more' | null)}><option value="">See him about right</option><option value="less">Miss how good he is</option><option value="more">Think he’s better</option></select></label>
      <button type="button" className="primary" onClick={() => onSave({ player: turned(him, choice, seed), scouts })}>Save</button><button type="button" onClick={onOpen}>His look and name, on his page</button></div></div>;
}

function OrderEditor({ league, extras, onChange }: GodPageProps) {
  const [round, setRound] = useState<1 | 2>(1), now = draftOrderNow(league, extras), rows = now.slots.filter(s => s.round === round);
  const name = (id: string) => league.teams.find(t => t.teamId === id)?.name ?? id, first = rows.find(r => !r.done)?.slot, last = rows.at(-1)?.slot;
  const teams = useMemo(() => [...league.teams].sort((a, b) => a.name.localeCompare(b.name)), [league.teams]), set = (next: typeof extras) => onChange(league, next);
  return <>
    <p><b>The {formatDraftYear(now.year)} draft.</b> {now.open ? 'Change who picks next, or move a pick up or down. Picks already made stay.' : now.set ? 'This is your order, and there’s no lottery this year. Traded picks still go to the team that owns them.' : 'So far this follows the standings, with the lottery to come. Change one and the order is yours.'}</p>
    <div className="god-row"><div className="god-next" role="radiogroup" aria-label="Round">{([1, 2] as const).map(r => <button key={r} type="button" role="radio" aria-checked={round === r} onClick={() => setRound(r)}>Round {r}</button>)}</div>
      {now.set && <button type="button" onClick={() => set(clearOrder(league, extras))}>Back to the lottery</button>}</div>
    <ol className="god-list god-order">{rows.map(r => { const here = now.open ? r.owner : r.via ?? r.owner; return <li key={r.slot} className={r.done ? 'is-done' : ''}><b>{r.pick}</b>
      {r.done ? <span>{name(r.owner)}</span> : <select value={here} aria-label={`Pick ${r.pick} of round ${r.round}`} onChange={e => set(givePick(league, extras, r.slot, e.target.value))}>{teams.map(t => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}</select>}
      {r.done ? <small>Made</small> : r.via ? <small>{now.open ? `From ${name(r.via)}` : `Goes to ${name(r.owner)}`}</small> : null}
      {!r.done && <span className="god-acts"><button type="button" aria-label={`Move pick ${r.pick} up`} disabled={r.slot === first} onClick={() => set(movePick(league, extras, r.slot, r.slot - 1))}>↑</button><button type="button" aria-label={`Move pick ${r.pick} down`} disabled={r.slot === last} onClick={() => set(movePick(league, extras, r.slot, r.slot + 1))}>↓</button></span>}</li>; })}</ol>
  </>;
}
