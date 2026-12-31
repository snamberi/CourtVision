import type { GameResult } from '../../simulation/boxscore';
import { school } from '../../college/schools';
import { goalText, metGoal, mood } from '../../college/job';
import { cupOpponent, CUP_ROUND, FOCUS, honors, nextGames, placeOf, stillIn, table } from '../../college/season';
import { resultOf } from '../../college/offseason';
import { personOf } from '../../college/people';
import { perGame } from '../../college/game';
import type { CollegeRun, Focus, Tournament } from '../../college/types';
import { BoxScoreTable } from '../BoxScoreTable';
import { Fold } from '../page/Fold';
import { PixelIcon } from '../PixelIcon';
import { Bar, Card, Face, SchoolBadge, one, ordinal } from './parts';

export interface LastGame { result: GameResult & { star?: string }; at: number; us: number; them: number; label: string }

/** The last game: the score, the star of the night and the box score if you want it. */
export function LastGameCard({ run, last }: { run: CollegeRun; last: LastGame }) {
  const won = last.us > last.them, mine = last.result.homeTeamId === school(run.me).teamId ? last.result.homeBox : last.result.awayBox, other = mine === last.result.homeBox ? last.result.awayBox : last.result.homeBox;
  const star = last.result.star ? mine.players[last.result.star] : undefined, who = star && run.rosters[run.me].find(p => personOf(p.s).name === star.playerId);
  return <section className={`clg-last ${won ? 'won' : 'lost'}`} aria-label="Last game">
    <p className="clg-score"><SchoolBadge at={run.me} /><b>{last.us}</b><span>{won ? 'Win' : 'Loss'}<small>{last.label}</small></span><b>{last.them}</b><SchoolBadge at={last.at} /></p>
    {star && <p className="clg-star">{who && <Face s={who.s} at={run.me} size={40} />}<span><strong>{star.playerId}</strong><small>{star.points} points, {star.oreb + star.dreb} rebounds, {star.ast} assists</small></span></p>}
    <details className="clg-box"><summary>Box score</summary><BoxScoreTable box={mine} title={school(run.me).short} /><BoxScoreTable box={other} title={school(last.at).short} /></details>
  </section>;
}

/** The season's home: what's next, practice, your goals, and the table folded away. */
export function SeasonTab({ run, last, onChange, onRecruit }: { run: CollegeRun; last: LastGame | null; onChange: (run: CollegeRun) => void; onRecruit: () => void }) {
  const rows = table(run), next = nextGames(run, 2 - run.round % 2), m = run.meters, r = resultOf(run);
  const meter: Record<Focus, [number, string]> = { skills: [Math.min(100, 20 + run.skill * 5.5), 'Growth'], defense: [m.def, 'Defense'], fitness: [m.fit, 'Legs'], chemistry: [m.chem, 'Chemistry'] };
  const leaders = honors(run), played = run.rec[run.me][0] + run.rec[run.me][1];
  return <>
    {last && <LastGameCard run={run} last={last} />}
    {run.news.length > 0 && <ul className="clg-news" aria-label="News">{run.news.slice(0, 6).map((n, i) => <li key={i} className={n.endsWith('!') ? 'big' : ''}>{n}</li>)}</ul>}
    {run.stage === 'season' && <div className="clg-next">{next.map(g => <div key={g.round}><SchoolBadge at={g.at} size={40} /><span><strong>{school(g.at).short}</strong><small>{g.home ? 'At home' : 'On the road'}, {run.rec[g.at][0]}-{run.rec[g.at][1]}, {ordinal(placeOf(run, g.at))}</small></span></div>)}
      <button type="button" className="page-side" onClick={onRecruit}>{run.pts ? `Recruit: ${run.pts} left` : 'Recruiting'}</button></div>}
    {run.stage === 'season' && <Card title="Practice this week" note="What you work on shows on the floor">
      <div className="clg-practice" role="radiogroup" aria-label="Practice">{(Object.keys(FOCUS) as Focus[]).map(f => <button key={f} type="button" role="radio" aria-checked={run.plan.focus === f} onClick={() => onChange({ ...run, n: run.n + 1, plan: { ...run.plan, focus: f } })}>
        <strong>{FOCUS[f].name}</strong><Bar value={meter[f][0]} label={`${meter[f][1]} ${Math.round(meter[f][0])} of 100`} tone={f !== 'skills' && meter[f][0] < 45 ? 'low' : 'good'} /><small>{FOCUS[f].blurb}</small></button>)}</div></Card>}
    {run.cup && <Bracket run={run} cup={run.cup} />}
    <Card title="Your goals" note={`Season ${run.job.yr} of a four-season contract`}>
      <ul className="clg-goals">{run.job.goals.map(g => { const on = played > 0 && metGoal(g, r); return <li key={g.kind} className={on ? 'on' : ''}><b aria-hidden="true">{on && <PixelIcon name="check" size={13} />}</b><span>{goalText(g)}{g.main && <small>Main goal</small>}</span><em>{g.kind === 'finish' ? ordinal(r.place) : g.kind === 'wins' ? `${r.wins} of ${g.n}` : g.kind === 'class' ? ordinal(r.cls) : g.kind === 'round' ? `${r.round} of ${g.n}` : run.draftYear === run.year + 1 ? `${r.picks} of ${g.n}` : 'In June'}</em></li>; })}</ul>
      <div className="clg-director"><span>Athletic director: {mood(run.job.sec).toLowerCase()}</span><Bar value={run.job.sec} label={`Patience ${run.job.sec} of 100`} tone={run.job.sec < 30 ? 'low' : 'good'} /></div></Card>
    <div className="page-folds">
      <Fold title="Standings" icon="podium" note={`${ordinal(placeOf(run))}, ${run.rec[run.me][0]}-${run.rec[run.me][1]}`}><ol className="clg-list">{rows.map(x => <li key={x.at} className={x.at === run.me ? 'me' : ''}><b>{x.place}</b><SchoolBadge at={x.at} size={26} /><span>{school(x.at).short}</span><em>{x.w}-{x.l}</em></li>)}</ol></Fold>
      <Fold title="Your games" icon="calendar" note={run.games.length ? `${run.games.length} played` : 'None yet'}><ol className="clg-games">{run.games.map((g, i) => <li key={i} className={g[1] > g[2] ? 'won' : 'lost'}><small>{g[3] === 2 ? 'Cup' : i + 1}</small><SchoolBadge at={g[0]} size={24} /><span>{g[3] === 0 ? 'at ' : ''}{school(g[0]).short}</span><b>{g[1]}-{g[2]}</b></li>)}</ol></Fold>
      {played >= 15 && <Fold title="Best players" icon="achievements" note={leaders.mvp ? `${personOf(leaders.mvp).name} leads the race` : 'After half a season'}><ol className="clg-list">{leaders.all.map((s, i) => { const at = run.rosters.findIndex(ro => ro.some(p => p.s === s)), g = perGame(run.rosters[at]?.find(p => p.s === s)?.l); return <li key={s} className={at === run.me ? 'me' : ''}><b>{i + 1}</b><Face s={s} at={at} size={30} /><span>{personOf(s).name}<small>{school(at).short}</small></span><em>{one(g.pts)} pts, {one(g.reb)} reb</em></li>; })}</ol></Fold>}
    </div>
  </>;
}

/** Sixteen teams, one game a round. */
export function Bracket({ run, cup }: { run: CollegeRun; cup: Tournament }) {
  const now = cup.rounds.length, foe = cupOpponent(run);
  return <section className="clg-bracket" aria-label="Tournament bracket">{CUP_ROUND.map((name, r) => {
    const games = cup.rounds[r] ?? (r === now ? Array.from({ length: cup.alive.length / 2 }, (_, i) => [cup.alive[i * 2], -1, cup.alive[i * 2 + 1], -1] as [number, number, number, number]) : []);
    if (r > now || !games.length) return <div key={name} className="clg-round later"><h3>{name}</h3></div>;
    return <div key={name} className={`clg-round ${r === now ? 'now' : r < now - 1 ? 'old' : ''}`}><h3>{name}</h3><div>{games.map(([a, pa, b, pb]) => <p key={a} className={a === run.me || b === run.me ? 'me' : ''}>{([[a, pa, pb], [b, pb, pa]] as const).map(([at, us, them]) => <span key={at} className={us > them ? 'won' : us < them ? 'out' : ''}><i>{cup.seeds.indexOf(at) + 1}</i><SchoolBadge at={at} size={22} />{school(at).short}<b>{us >= 0 ? us : ''}</b></span>)}</p>)}</div></div>;
  })}{stillIn(run) && foe != null ? null : cup.champion != null && <p className="clg-champ"><SchoolBadge at={cup.champion} size={44} /><strong>{cup.champion === run.me ? 'You are the champions!' : `${school(cup.champion).short} wins it all`}</strong></p>}</section>;
}
