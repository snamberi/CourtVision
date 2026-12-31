import { useState } from 'react';
import { nameOf, personOf } from '../../college/people';
import { school } from '../../college/schools';
import { perGame } from '../../college/game';
import type { CollegeRun, SeasonRow } from '../../college/types';
import { YEAR_NAME } from '../../college/types';
import { seasonLabel } from '../../college/season';
import { Fold } from '../page/Fold';
import { SendClass } from './DraftNight';
import { Chips, Face, SchoolBadge, one, ordinal, plural, schoolColors } from './parts';

const MARCH = ['Round of 16', 'Quarterfinal', 'Semifinal', 'Final', 'Champions'];
/** Your career: banners, the best players you coached and the ones who turned pro. */
export function HallTab({ run, flush }: { run: CollegeRun; flush?: () => Promise<unknown> }) {
  const [all, setAll] = useState(false), h = run.history, w = h.reduce((n, r) => n + r.w, 0), l = h.reduce((n, r) => n + r.l, 0);
  const banners = h.flatMap((r): [SeasonRow, string][] => [...(r.round === 4 ? [[r, 'Tournament champions'] as [SeasonRow, string]] : r.round === 3 ? [[r, 'Finalists'] as [SeasonRow, string]] : []), ...(r.place === 1 ? [[r, 'Conference champions'] as [SeasonRow, string]] : [])]);
  return <>
    <Chips label="Your career" items={[[`${w}-${l}`, 'Record'], [h.filter(r => r.round === 4).length, 'Tournaments won'], [h.filter(r => r.place === 1).length, 'Conference titles'], [run.pros.length, 'Pros'], [h.length, 'Seasons']]} />
    <section className="clg-rafters" aria-label="Banners">{banners.length ? banners.slice(-12).reverse().map(([r, what]) => <div key={`${r.y}${what}`} className={`clg-banner ${what.startsWith('Tour') ? 'gold' : ''}`} style={schoolColors(r.at)}><strong>{r.y + 1}</strong><span>{what}</span><small>{school(r.at).short}</small></div>) : <p className="clg-note">The rafters are empty. Win the conference or the tournament to hang a banner.</p>}</section>
    <h2 className="page-part">Your best players</h2>
    {run.hall.length ? <ul className="clg-class clg-hall">{run.hall.slice(0, all ? 99 : 4).map(p => { const g = perGame(p.t), who = personOf(p.s); return <li key={p.s}><Face s={p.s} at={p.at} size={78} full /><strong>{who.name}</strong><small>{school(p.at).short}, {YEAR_NAME[p.n].toLowerCase()} in {p.y + 1}</small><small>{one(g.pts)} pts, {one(g.reb)} reb, {one(g.ast)} ast</small>{(p.mvp || p.all || p.pick) && <b>{p.mvp ? 'Player of the year' : p.all ? 'All-conference' : `Pick ${p.pick}`}</b>}</li>; })}</ul> : <p className="clg-note">They come here when they leave you for the pros.</p>}
    {!all && run.hall.length > 4 && <button type="button" className="page-side clg-more" onClick={() => setAll(true)}>Show all {run.hall.length}</button>}
    <SendClass run={run} flush={flush} />
    <div className="page-folds">
      <Fold title="Your pros" icon="jersey" note={run.pros.length ? plural(run.pros.length, 'player') : 'Nobody yet'}><ol className="clg-list">{[...run.pros].reverse().map(([s, pick, y, at]) => <li key={`${s}${y}`}><b>{pick}</b><SchoolBadge at={at} size={26} /><span>{nameOf(s)}<small>{y} draft</small></span><em>{pick <= 30 ? 'Round 1' : 'Round 2'}</em></li>)}</ol></Fold>
      <Fold title="Season by season" icon="almanac" note={h.length ? plural(h.length, 'season') : 'The first is under way'}><ol className="clg-list">{[...h].reverse().map(r => <li key={r.y}><SchoolBadge at={r.at} size={26} /><span>{seasonLabel(r.y)}<small>{MARCH[r.round]}{r.fired ? ', fired' : ''}, class {ordinal(r.cls)}, {plural(r.picks, 'pick')}</small></span><em>{r.w}-{r.l}, {ordinal(r.place)}</em></li>)}</ol></Fold>
    </div>
  </>;
}
