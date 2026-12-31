import { useMemo, useState } from 'react';
import { personOf } from '../../college/people';
import { school, shortPlace } from '../../college/schools';
import { boardStars, classRanking, places } from '../../college/recruiting';
import { hats, pitchesLeft, pitchTransfer, PITCHES, resultOf, TALK, talkOdds, talksLeft, talkTo, TALKS, contractDone } from '../../college/offseason';
import { CONTRACT, goalText, mood } from '../../college/job';
import type { CollegeRun, Talk } from '../../college/types';
import { YEAR_NAME, YEAR_SHORT } from '../../college/types';
import { perGame } from '../../college/game';
import { PixelIcon } from '../PixelIcon';
import { RelicReward } from '../relics/RelicReward';
import { Bar, Cap, Card, Chips, Face, ProgramStars, SchoolBadge, Stars, one, ordinal, plural, rating, upside } from './parts';

export const rewardKey = (run: CollegeRun, no: number) => `college:${run.id}:${no}`;

/** One more year? Three talks, each with the chance it leaves you. */
export function Talks({ run, onChange }: { run: CollegeRun; onChange: (run: CollegeRun) => void }) {
  const list = run.leaving ?? [], left = talksLeft(run), seniors = run.rosters[run.me].filter(p => p.y === 4);
  return <>
    <Chips label="Your team" items={[[`${left} of ${TALKS}`, 'Talks left'], [plural(seniors.length, 'senior'), 'Leaving for sure']]} />
    {!list.length && <p className="clg-note">Nobody who can stay wants to go.</p>}
    <div className="clg-talks">{list.map(l => { const p = run.rosters[run.me].find(x => x.s === l.s)!, who = personOf(l.s); return <section key={l.s} className="clg-talk" aria-label={who.name}>
      <Face s={l.s} at={run.me} size={56} />
      <div><strong>{who.name}</strong><small>{YEAR_NAME[p.y]} {who.pos}, {rating(p.o)}, {upside(p.p).toLowerCase()}</small><small>{l.to === 'draft' ? `The pros see him around pick ${l.pick}` : 'Unhappy. Other schools are calling.'}</small></div>
      <p className="clg-stay"><b>{l.stay}%</b><small>he stays</small></p>
      {l.talk ? <p className="clg-talked"><PixelIcon name="check" size={13} /> {TALK[l.talk].name}</p>
        : <div className="clg-talk-ways">{(Object.keys(TALK) as Talk[]).map(t => <button key={t} type="button" className="page-side" disabled={!left} title={TALK[t].blurb} onClick={() => onChange(talkTo(run, l.s, t))}>{TALK[t].name}<em>{talkOdds(run, l, t)}%</em></button>)}</div>}
    </section>; })}</div>
    <p className="clg-note">A promised job must be kept next season, or recruits hear about it.</p>
  </>;
}

/** Signing day, one hat at a time. Yours come last, the best of them at the very end. */
export function SigningDay({ run, onDone }: { run: CollegeRun; onDone: () => void }) {
  const all = useMemo(() => hats(run), [run]), stars = boardStars(run);
  const show = useMemo(() => { const mine = all.filter(h => h.hats.includes(run.me) || run.pitches[h.i]?.offer).sort((a, b) => stars[a.i] - stars[b.i] || b.i - a.i), other = all.filter(h => !mine.includes(h) && stars[h.i] === 5).slice(0, 2); return [...other, ...mine]; }, [all, run, stars]);
  const [at, setAt] = useState(0), [open, setOpen] = useState(false);
  const h = show[at], ended = !h;
  if (ended) {
    const after = { ...run, commits: run.commits.map((c, i) => all.find(x => x.i === i)?.pick ?? c) }, ranks = classRanking(after), mine = after.commits.flatMap((c, i) => (c === run.me ? [i] : [])), place = ranks.findIndex(r => r.at === run.me) + 1;
    return <section className="clg-stage" aria-label="Your class"><p className="clg-kicker">Signing day is over</p><h2>{mine.length ? `The ${ordinal(place)} best class` : 'Nobody signed'}</h2>
      <ul className="clg-class">{mine.map(i => <li key={i}><Face s={run.board[i]} at={run.me} size={64} /><strong>{personOf(run.board[i]).name}</strong><Stars n={stars[i]} /><small>{personOf(run.board[i]).pos}</small></li>)}</ul>
      <button type="button" className="page-main" autoFocus onClick={onDone}>Open the transfer portal</button></section>;
  }
  const who = personOf(run.board[h.i]), yes = open && h.pick === run.me;
  return <section className={`clg-stage ${yes ? 'yes' : ''}`} aria-label="Signing day" aria-live="polite">
    <p className="clg-kicker">{at + 1} of {show.length}</p>
    <Face s={who.seed} at={open ? h.pick : -1} size={104} full />
    <h2>{who.name}</h2><p><Stars n={stars[h.i]} /> {who.pos}, {shortPlace(who.place)}</p>
    <div className="clg-hats">{h.hats.map(x => <Cap key={x} at={x} on={open && x === h.pick} />)}</div>
    <p className="clg-call">{!open ? h.hats.length > 1 ? 'He looks at the hats...' : 'One hat on the table...' : yes ? `He puts on yours. Welcome to ${school(run.me).short}!` : `He picks ${school(h.pick).short}.`}</p>
    <div className="clg-stage-go"><button type="button" className="page-main" autoFocus onClick={() => { if (open) { setOpen(false); setAt(at + 1); } else setOpen(true); }}>{!open ? 'Pick a hat' : at + 1 < show.length ? 'Next player' : 'See your class'}</button>
      <button type="button" className="page-side" onClick={() => { setAt(show.length); setOpen(false); }}>Skip to the end</button></div>
  </section>;
}

/** Transfers: three pitches, honest odds. */
export function Portal({ run, onChange }: { run: CollegeRun; onChange: (run: CollegeRun) => void }) {
  const list = (run.portal ?? []).filter(p => p.from !== run.me), gone = (run.portal ?? []).filter(p => p.from === run.me), left = pitchesLeft(run), room = places(run, run.me), drafted = (run.leaving ?? []).filter(l => l.left && l.to === 'draft');
  return <>
    <Chips label="Your roster" items={[[Math.max(0, room), 'Places left'], [`${left} of ${PITCHES}`, 'Pitches left']]} />
    {(gone.length > 0 || drafted.length > 0) && <ul className="clg-news" aria-label="Leaving">{drafted.map(l => <li key={l.s}>{personOf(l.s).name} goes to the draft.</li>)}{gone.map(p => <li key={p.p.s}>{personOf(p.p.s).name} leaves for another school.</li>)}</ul>}
    {!list.length ? <p className="clg-note">Nobody good is moving this year.</p> : room <= 0 && <p className="clg-note">Your roster is full, so there is no place for a transfer.</p>}
    <div className="clg-rows">{list.map(t => { const who = personOf(t.p.s); return <div key={t.p.s} className="clg-row"><Face s={t.p.s} at={t.got ? run.me : t.from} /><span className="clg-row-who"><strong>{who.name}</strong><small>{who.pos}, {YEAR_SHORT[t.p.y]}, {school(t.from).short}</small><small>{rating(t.p.o)} now, {upside(t.p.p).toLowerCase()}{t.p.l?.[0] ? `, ${one(perGame(t.p.l).pts)} pts` : ''}</small></span>
      <span className="clg-row-side">{t.tried ? <b className={t.got ? 'good' : 'bad'}>{t.got ? 'He is in' : 'He said no'}</b> : <button type="button" className="page-side" disabled={!left || room <= 0} onClick={() => onChange(pitchTransfer(run, t.p.s))}>Pitch him<em>{t.odds}%</em></button>}</span></div>; })}</div>
  </>;
}

/** The director's verdict, and who else wants you. */
export function Review({ run, onNext, onRetire }: { run: CollegeRun; onNext: (to?: number) => void; onRetire: () => void }) {
  const v = run.review!, r = resultOf(run), now = run.prestige[run.me], done = contractDone(run), years = CONTRACT - run.job.yr;
  return <>
    <Card title={v.fired ? 'You are out' : done ? 'Contract finished' : 'The director’s verdict'} note={v.fired ? 'The director wants a new coach.' : done ? 'Four more seasons, if you want them.' : `${mood(run.job.sec)}. ${plural(years, 'season')} left on your contract.`}>
      <ul className="clg-goals">{run.job.goals.map(g => <li key={g.kind} className={g.done ? 'on' : 'off'}><b aria-hidden="true"><PixelIcon name={g.done ? 'check' : 'cross'} size={13} /></b><span>{goalText(g)}{g.main && <small>Main goal</small>}</span></li>)}</ul>
      <div className="clg-director"><span>His patience</span><Bar value={run.job.sec} label={`Patience ${run.job.sec} of 100`} tone={run.job.sec < 30 ? 'low' : 'good'} /></div>
      {done && <RelicReward rewardKey={rewardKey(run, done.no)} />}
    </Card>
    <Chips label="Season" items={[[`${run.rec[run.me][0]}-${run.rec[run.me][1]}`, 'Record'], [ordinal(r.place), 'Conference'], [r.round === 4 ? 'Champions' : plural(r.round, 'win'), 'Tournament'], [ordinal(v.cls), 'Class'], [r.picks, 'Drafted']]} />
    <Card title="Your program" note={now >= v.was + 5 ? 'On the way up' : now <= v.was - 5 ? 'Slipping' : 'Holding its place'}><div className="clg-director"><ProgramStars prestige={now} /><Bar value={now / 10} mark={v.was / 10} label={`Prestige ${Math.round(now / 10)}, it was ${Math.round(v.was / 10)}`} /><b>{Math.round(now / 10)}</b></div></Card>
    {v.offers.length > 0 && <Card title={v.fired ? 'They still want you' : 'Bigger schools are calling'} note={v.fired ? 'Pick your next job.' : 'A new four-season contract. You leave your players behind.'}>
      <div className="clg-rows">{v.offers.map(at => <div key={at} className="clg-row"><SchoolBadge at={at} size={44} /><span className="clg-row-who"><strong>{school(at).name}</strong><ProgramStars prestige={run.prestige[at]} /><small>{run.rec[at][0]}-{run.rec[at][1]} this season</small></span><span className="clg-row-side"><button type="button" className={v.fired ? 'page-main' : 'page-side'} onClick={() => onNext(at)}>Take the job</button></span></div>)}</div></Card>}
    <button type="button" className="link-button clg-retire" onClick={onRetire}>Retire from coaching</button>
  </>;
}
