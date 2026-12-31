import { useState } from 'react';
import { displayRatingRange } from '../../simulation/engine/overall';
import { personOf, GROUP_NAME } from '../../college/people';
import { school, shortPlace } from '../../college/schools';
import {
  act, blocked, boardScore, boardStars, classRank, classRanking, decidesText, effect, interest, lead, likes, MOVES, needs, offersLeft, offersOut, places, POINTS, scouting, standing, suitors, wantsOf, WANT_NAME, type Move,
} from '../../college/recruiting';
import { OFFENSES } from '../../college/game';
import { nextGames } from '../../college/season';
import type { CollegeRun } from '../../college/types';
import { Modal } from '../Modal';
import { Tip } from '../page/Tip';
import { Fold } from '../page/Fold';
import { Bar, Chips, Face, SchoolBadge, Stars, height, ordinal } from './parts';

type View = 'best' | 'mine' | 'guard' | 'wing' | 'big' | 'signed';
const VIEWS: [View, string][] = [['best', 'Best bets'], ['mine', 'My offers'], ['guard', 'Guards'], ['wing', 'Wings'], ['big', 'Big men'], ['signed', 'Committed']];
const SHORT: Record<Move, string> = { scout: 'Scout', call: 'Call', staff: 'Send assistant', home: 'Home visit', campus: 'Campus visit', offer: 'Offer', promise: 'Promise a job', drop: 'Take offer back' };
const MOVE_ORDER: Move[] = ['offer', 'scout', 'call', 'staff', 'home', 'campus', 'promise', 'drop'];

const FIRST = 8;
const heat = (gap: number) => (gap >= 1 ? 'good' : gap >= -8 ? 'near' : '');
/** The one move that makes sense next for a recruit. */
export function nextMove(run: CollegeRun, i: number): Move | null {
  const order: Move[] = run.pitches[i]?.offer ? ['home', 'staff', 'call', 'scout'] : ['offer', 'scout', 'call'];
  return order.find(m => !blocked(run, m, i)) ?? null;
}

/** Everything about next year's class on one board: who you can win, how it stands, and the next move for each. */
export function RecruitBoard({ run, onChange, onStaff }: { run: CollegeRun; onChange: (run: CollegeRun) => void; onStaff: () => void }) {
  const [view, setView] = useState<View>('best'), [open, setOpen] = useState<number | null>(null), [all, setAll] = useState(false);
  const stars = boardStars(run), left = places(run, run.me), short = needs(run), live = ['season', 'tournament', 'signing'].includes(run.stage);
  const list = run.board.map((_, i) => i).filter(i => view === 'signed' ? run.commits[i] >= 0 : run.commits[i] < 0 && (view === 'best' || (view === 'mine' ? !!run.pitches[i]?.offer : personOf(run.board[i]).group === view)))
    .sort(view === 'signed' ? (a, b) => Number(run.commits[b] === run.me) - Number(run.commits[a] === run.me) || a - b : (a, b) => boardScore(run, b) - boardScore(run, a));
  const shown = all ? list : list.slice(0, FIRST), games = nextGames(run, 2 - run.round % 2), home = games.find(g => g.home);
  return <>
    <Chips label="Your recruiting" items={[[live ? `${run.pts} of ${POINTS}` : '0', 'Actions left'], [Math.max(0, left), 'Scholarships left'], [`${offersOut(run)} out, ${offersLeft(run)} left`, 'Offers'], [ordinal(classRank(run)), 'Class rank']]} />
    {live && <div className="page-next"><span><strong>{run.stage === 'signing' ? 'Last calls before signing day' : run.pts ? `${run.pts} ${run.pts === 1 ? 'action' : 'actions'} to use this week` : 'This week’s work is done'}</strong>
      <small>{run.stage === 'season' && home ? `${school(home.at).short} comes to your gym this week. A campus visit counts more if you win.` : short.length ? `You need a ${GROUP_NAME[short[0]].toLowerCase()}${short[1] ? ` and a ${GROUP_NAME[short[1]].toLowerCase()}` : ''}.` : 'Your roster is balanced.'}</small></span>
      <button type="button" className="page-side" disabled={!run.pts && offersLeft(run) === 0} onClick={onStaff}>Let the staff do it</button></div>}
    <div className="clg-tabs" role="group" aria-label="Show">{VIEWS.map(([id, name]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => { setView(id); setAll(false); }}>{name}</button>)}</div>
    {list.length === 0 && <p className="clg-note">{view === 'mine' ? 'No offers out. Nobody comes without one.' : view === 'signed' ? 'Nobody has decided yet.' : 'Nobody left here.'}</p>}
    <ul className="clg-board" aria-label="Recruits">{shown.map(i => <RecruitRow key={i} run={run} i={i} stars={stars[i]} onOpen={() => setOpen(i)} onMove={m => onChange(act(run, m, i))} live={live} />)}</ul>
    {!all && list.length > FIRST && <button type="button" className="page-side clg-more" onClick={() => setAll(true)}>Show all {list.length}</button>}
    <div className="page-folds"><Fold title="Class rankings" icon="chart" note={`You are ${ordinal(classRank(run))}`}><ol className="clg-list">{classRanking(run).map((c, n) => <li key={c.at} className={c.at === run.me ? 'me' : ''}><b>{n + 1}</b><SchoolBadge at={c.at} size={26} /><span>{school(c.at).short}</span><em>{c.stars.length ? `${c.stars.join(', ')} star${c.stars.length === 1 && c.stars[0] === 1 ? '' : 's'}` : 'Nobody yet'}</em></li>)}</ol></Fold>
      <Fold title="How recruiting works" icon="whistle" note="Offers, visits and signing day"><p>You have thirteen scholarships. Seniors leave, so their places are free next season, and you may have two more offers out than places.</p><p>Find out what a player cares about, then work on the ones your program suits. Calls and assistants help a little every week. A home visit helps once, a campus visit helps most when you win at home.</p><p>Some players decide early, others wait for signing day. A promised starting job is strong, but break it and recruits stop believing you.</p></Fold></div>
    {open != null && <RecruitSheet run={run} i={open} stars={stars[open]} live={live} onMove={m => onChange(act(run, m, open))} onClose={() => setOpen(null)} />}
  </>;
}

function RecruitRow({ run, i, stars, live, onOpen, onMove }: { run: CollegeRun; i: number; stars: number; live: boolean; onOpen: () => void; onMove: (m: Move) => void }) {
  const who = personOf(run.board[i]), to = run.commits[i], seen = scouting(run, i), mine = interest(run, i, run.me), gap = lead(run, i), best = mine - gap, move = live && to < 0 ? nextMove(run, i) : null, rival = suitors(run, i, 16).find(s => s.at !== run.me);
  return <li className={`clg-recruit ${to === run.me ? 'mine' : ''}`}>
    <button type="button" className="clg-recruit-main" onClick={onOpen} aria-label={`${who.name}, ${stars}-star ${who.pos}`}>
      <Face s={who.seed} at={to} />
      <span className="clg-row-who"><strong>{who.name}</strong><small><Stars n={stars} /> {who.pos}, {shortPlace(who.place)}</small>
        <small>Now {displayRatingRange(seen.now[0], seen.now[1])}, ceiling {displayRatingRange(seen.top[0], seen.top[1])}</small></span>
    </button>
    {to >= 0 ? <span className="clg-recruit-to"><SchoolBadge at={to} size={30} /><small>{to === run.me ? 'Yours' : school(to).short}</small></span> : <span className="clg-recruit-heat">
      <small className={heat(gap)}>{standing(gap)}{run.pitches[i]?.offer ? '' : ', no offer'}</small>
      <Bar value={mine} mark={best} tone={heat(gap)} label={`Interest in you ${Math.round(mine)} of 100${rival ? `, ${school(rival.at).short} ${Math.round(rival.interest)}` : ''}`} />
    </span>}
    {move && <button type="button" className="page-side clg-quick" onClick={() => onMove(move)} aria-label={`${SHORT[move]}: ${who.name}`}>{SHORT[move]}{MOVES[move].cost > 1 && <em>{MOVES[move].cost}</em>}</button>}
  </li>;
}

function RecruitSheet({ run, i, stars, live, onMove, onClose }: { run: CollegeRun; i: number; stars: number; live: boolean; onMove: (m: Move) => void; onClose: () => void }) {
  const who = personOf(run.board[i]), seen = scouting(run, i), to = run.commits[i], pitch = run.pitches[i], k = pitch?.k ?? 0, list = suitors(run, i, 5), mine = interest(run, i, run.me), gap = lead(run, i), tone = heat(gap);
  return <Modal label={who.name} onClose={onClose} className="arena-dialog clg-sheet">
    <div className="arena-dialog-head"><h2>{who.name}</h2><button type="button" onClick={onClose}>Close</button></div>
    <div className="clg-sheet-top"><Face s={who.seed} at={to} size={78} full /><div>
      <p><Stars n={stars} /> {who.pos}, {height(who.height)}, {who.buildName}</p><p>{shortPlace(who.place)}</p>
      <dl className="clg-ranges"><div><dt>Now</dt><dd>{displayRatingRange(seen.now[0], seen.now[1])}</dd></div><div><dt>Ceiling</dt><dd>{displayRatingRange(seen.top[0], seen.top[1])}</dd></div><div><dt>Decides</dt><dd>{k >= 1 ? decidesText(run, i) : 'Call him to find out'}</dd></div></dl>
      {to < 0 && <div className="clg-recruit-heat"><small className={tone}>{standing(gap)}</small><Bar value={mine} mark={mine - gap} tone={tone} label={`Interest in you ${Math.round(mine)} of 100`} /></div>}
    </div></div>
    <h3>What he cares about</h3>
    <ul className="clg-wants">{wantsOf(run, i).map((w, n) => <li key={w.want}>{w.known ? <><span>{WANT_NAME[w.want]}{w.want === 'style' && `: ${OFFENSES[likes(who)[0]].name.toLowerCase()}`}</span><b className={`clg-grade g${w.grade}`}>{w.grade}</b></> : <><span>{n === 1 ? 'Something else. Call or scout him.' : 'One more thing. Scout or visit him.'}</span><b className="clg-grade">?</b></>}</li>)}</ul>
    {live && to < 0 && <><h3>Your move <small>{run.pts} {run.pts === 1 ? 'action' : 'actions'} left</small></h3>
      <div className="clg-moves">{MOVE_ORDER.filter(m => m !== 'drop' || pitch?.offer).filter(m => !(m === 'offer' && pitch?.offer)).map(m => { const no = blocked(run, m, i); return <button key={m} type="button" className={m === 'offer' ? 'page-main' : 'page-side'} disabled={!!no} onClick={() => onMove(m)}><strong>{MOVES[m].name}</strong><small>{no ?? MOVES[m].blurb}</small>{MOVES[m].cost > 0 && <em aria-label={`Costs ${MOVES[m].cost}`}>{MOVES[m].cost}</em>}</button>; })}</div>
      <Tip>{`Your work so far is worth ${Math.round(effect(run, pitch))} points of his interest. The first visits and calls count most.`}</Tip></>}
    <h3>{to >= 0 ? `He chose ${school(to).short}` : 'Who he likes'}</h3>
    <ul className="clg-suitors">{list.map(s => <li key={s.at} className={s.at === run.me ? 'me' : ''}><SchoolBadge at={s.at} size={26} /><span>{school(s.at).short}<small>{s.offer ? 'Offer out' : s.at === run.me ? 'No offer yet' : 'Watching'}</small></span><Bar value={s.interest} label={`${Math.round(s.interest)} of 100`} tone={s.at === run.me ? 'mine' : ''} /><b>{Math.round(s.interest)}</b></li>)}</ul>
  </Modal>;
}
