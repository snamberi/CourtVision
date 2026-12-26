import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useAccount } from '../../cloud/account';
import { openSignIn } from '../../cloud/signIn';
import { GM_AWARD_ICON, GM_AWARD_NAME, gmAwardPeriod, type GmAward } from '../../cloud/gmAwards';
import {
  clockTo, dayTime, loadAwardRaces, PART_NAME, PART_POINTS, PARTS, projectedTeams, racePeriod, raceMove, requirements, scoreParts, teamOfPlace, toPass, RacesUnavailable,
  type AwardRaces as Races, type LegacyRace, type Race, type RaceGm, type RaceRow,
} from '../../cloud/awardRaces';
import type { RaceView } from '../../navigation/awardRoute';
import { hasOwnerAccess } from '../../profile/ownerAccess';
import { CodeAvatar } from '../AvatarFrame';
import { NameTag } from '../ProfileIcon';
import { PixelIcon } from '../PixelIcon';

export const awardTime = (at: number) => new Date(at).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const clockTime = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const utcDay = (day: string) => new Date(dayTime(day)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const points = (n: number) => n.toFixed(1);
const openProfile = (username: string) => { window.location.hash = `#/u/${encodeURIComponent(username)}`; };

/** Asks again every five minutes while the page is on screen, and when it comes back to the front. */
export function useAwardRaces(): { races: Races | null; error: 'setup' | 'offline' | null; refresh: () => void } {
  const [state, setState] = useState<{ races: Races | null; error: 'setup' | 'offline' | null }>({ races: null, error: null });
  const alive = useRef(true), asked = useRef(0);
  const ask = useCallback((again: boolean) => {
    asked.current = Date.now();
    loadAwardRaces(again ? String(asked.current) : undefined).then(races => { if (alive.current) setState({ races, error: null }); },
      e => { if (alive.current) setState(s => ({ races: s.races, error: e instanceof RacesUnavailable && e.setup ? 'setup' : 'offline' })); });
  }, []);
  useEffect(() => {
    alive.current = true;
    ask(false);
    const due = () => { if (!document.hidden && Date.now() - asked.current >= 300_000) ask(true); };
    const timer = setInterval(due, 15_000);
    document.addEventListener('visibilitychange', due);
    return () => { alive.current = false; clearInterval(timer); document.removeEventListener('visibilitychange', due); };
  }, [ask]);
  const refresh = useCallback(() => ask(true), [ask]);
  return { ...state, refresh };
}

/** Days, hours, minutes and seconds until an award is given. Ticks on its own, so the page around it stays still. */
export function Countdown({ at, label, onOver }: { at: number; label: string; onOver?: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const c = clockTo(at, now), told = useRef(false);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (!c.over || told.current || !onOver) return;
    told.current = true;
    const t = setTimeout(onOver, 150_000); // the server counts a minute after the hour
    return () => clearTimeout(t);
  }, [c.over, onOver]);
  return <div className="aw-clock">
    <div className="aw-clock-face" role="timer" aria-label={`${label} ${awardTime(at)}`}>
      {([['days', 'days'], ['hours', 'hrs'], ['minutes', 'min'], ['seconds', 'sec']] as const).map(([key, unit]) => <span key={key}><b>{String(c[key]).padStart(2, '0')}</b><small>{unit}</small></span>)}
    </div>
    <p>{c.over ? 'Time is up. The final scores are being counted.' : <>{label} <strong>{awardTime(at)}</strong></>}</p>
  </div>;
}

export function Move({ change }: { change: number | 'new' | null }) {
  if (change == null) return null;
  if (change === 'new') return <span className="wb-move new" title="Joined the race since the last daily snapshot">NEW</span>;
  if (change === 0) return <span className="wb-move same" title="Same place as at the last daily snapshot" aria-label="No change">–</span>;
  return <span className={`wb-move ${change > 0 ? 'up' : 'down'}`} title={`${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)} since the last daily snapshot`}><PixelIcon name={change > 0 ? 'up' : 'down'} size={12} />{Math.abs(change)}</span>;
}

export function GmName({ gm, size = 26, link = openProfile }: { gm: Pick<RaceGm, 'id' | 'username' | 'color' | 'title' | 'avatar'> & { icon?: string | null }; size?: number; link?: ((username: string) => void) | null }) {
  const body = <><CodeAvatar code={gm.avatar} size={size} /><NameTag name={`@${gm.username}`} icon={gm.avatar ? null : gm.icon} color={gm.color} title={gm.title} accountId={gm.id} /></>;
  return link ? <button type="button" className="aw-gm" onClick={() => link(gm.username)} aria-label={`@${gm.username}`}>{body}</button> : <span className="aw-gm">{body}</span>;
}

/** A score as one bar: its four parts in fixed colours, against the full 100. */
function ScoreBar({ race, row }: { race: Race; row: RaceRow }) {
  const parts = scoreParts(row.gains, race.best);
  return <span className="aw-bar" aria-hidden="true">{PARTS.map(k => parts[k] > 0 && <i key={k} className={`aw-part-${k}`} style={{ width: `${parts[k]}%` }} />)}</span>;
}
function PartsLegend() {
  return <ul className="aw-legend">{PARTS.map(k => <li key={k}><i className={`aw-part-${k}`} />{PART_NAME[k]} <small>up to {PART_POINTS[k]}</small></li>)}</ul>;
}
export function Breakdown({ race, row }: { race: Race; row: RaceRow }) {
  const parts = scoreParts(row.gains, race.best);
  return <table className="aw-breakdown"><thead><tr><th scope="col">Part</th><th scope="col">Gained</th><th scope="col">Points</th></tr></thead>
    <tbody>{PARTS.map(k => <tr key={k}><th scope="row"><i className={`aw-part-${k}`} />{PART_NAME[k]}</th>
      <td>{k === 'weeklyWins' ? row.gains[k] : `+${row.gains[k].toLocaleString()}`}</td><td><b>{points(parts[k])}</b> <small>of {PART_POINTS[k]}</small></td></tr>)}</tbody></table>;
}

function Podium({ race }: { race: Race }) {
  const steps = [race.rows[1], race.rows[0], race.rows[2]], medal = ['Silver', 'Gold', 'Bronze'], place = [2, 1, 3];
  return <ol className="wb-podium aw-podium" aria-label="Top three">{steps.map((r, i) => <li key={place[i]} className={`wb-step p${place[i]}`}>
    {r ? <>
      {r.gm.avatar && <span className="wb-character"><CodeAvatar code={r.gm.avatar} full size={place[i] === 1 ? 74 : 58} title={`${r.gm.username}'s character`} /></span>}
      <span className="wb-who"><GmName gm={{ ...r.gm, avatar: undefined, title: undefined, icon: r.gm.avatar ? null : r.gm.icon }} /></span>
      <b className="wb-pscore">{points(r.score)} <small>{place[i] === 1 ? 'leads' : `${points(race.rows[0].score - r.score)} behind`}</small></b>
      <Move change={raceMove(race, r)} />
    </> : <span className="aw-open">Open</span>}
    <span className="wb-block"><i>{place[i]}</i><small>{medal[i]}</small></span>
  </li>)}</ol>;
}

/** What it takes to pass the GM ahead. */
function PassTips({ race, mine, target }: { race: Race; mine: RaceRow; target: RaceRow }) {
  const ways = (['xp', 'trophies', 'ranked'] as const).flatMap(part => { const n = toPass(race, mine.gains, target, part); return n ? [{ part, n }] : []; });
  return <div className="aw-pass"><p>To pass <strong>@{target.gm.username}</strong>, who is {points(target.score - mine.score)} ahead, gain any one of these:</p>
    {ways.length ? <ul>{ways.map(w => <li key={w.part}><i className={`aw-part-${w.part}`} /><b>+{w.n.toLocaleString()}</b> {w.part === 'xp' ? 'XP' : w.part === 'trophies' ? 'trophies' : 'Ranked points'}</li>)}</ul> : <p>That gap needs XP and trophies together.</p>}
  </div>;
}

function YourRace({ race, noun }: { race: Race; noun: string }) {
  const { userId, status } = useAccount();
  if (hasOwnerAccess()) return <aside className="aw-you"><p><strong>You run the game, so your account sits the GM awards out.</strong> This is the page your players see.</p></aside>;
  const mine = race.rows.find(r => r.gm.id === userId) ?? null;
  if (!mine) {
    return <aside className="aw-you"><p><strong>{status === 'signedIn' ? `You aren't in ${noun} yet.` : `Sign in to join ${noun}.`}</strong> Any XP, trophies or Ranked points put you in the race.</p>
      {status !== 'signedIn' && <button type="button" className="arena-gold" onClick={openSignIn}>Sign in</button>}
      {race.players > race.rows.length && status === 'signedIn' && <p className="hint-text">The table shows the first {race.rows.length} GMs of {race.players.toLocaleString()}.</p>}
    </aside>;
  }
  const ahead = race.rows[mine.place - 2], next = race.rows[mine.place];
  return <aside className="aw-you" aria-label="Your race">
    <div className="aw-you-head"><b>#{mine.place}</b><span><strong>You</strong><small>of {race.players.toLocaleString()} in the race</small></span><Move change={raceMove(race, mine)} /><em>{points(mine.score)}</em></div>
    <ScoreBar race={race} row={mine} />
    {ahead ? <PassTips race={race} mine={mine} target={ahead} /> : <p>You lead{next ? <> by <strong>{points(mine.score - next.score)}</strong> over @{next.gm.username}</> : ' alone'}. A gain by anyone can close it, so keep playing.</p>}
    {mine.place > 2 && <p className="hint-text">{points(race.rows[0].score - mine.score)} behind the leader, @{race.rows[0].gm.username}.</p>}
    {mine.gm.leading > 0 && <p className="hint-text">You lead {mine.gm.leading === 1 ? 'one of this week\'s boards' : `${mine.gm.leading} of this week's boards`}. Board wins count once the week closes.</p>}
  </aside>;
}

const FIRST_ROWS = 15;
function Standings({ race }: { race: Race }) {
  const { userId } = useAccount();
  const [all, setAll] = useState(false);
  const rows = all ? race.rows : race.rows.slice(0, FIRST_ROWS);
  return <div className="aw-standings">
    <PartsLegend />
    <ol>{rows.map(r => <li key={r.gm.id} className={r.gm.id === userId ? 'aw-mine' : undefined}><details>
      <summary aria-label={`#${r.place} @${r.gm.username}, score ${points(r.score)}. Show the breakdown.`}>
        <span className="aw-place">{r.place}</span><Move change={raceMove(race, r)} />
        <span className="aw-who"><GmName gm={r.gm} link={null} /></span>
        <ScoreBar race={race} row={r} />
        <span className="aw-score"><b>{points(r.score)}</b><small>{r.place === 1 ? 'leader' : `−${points(race.rows[0].score - r.score)}`}</small></span>
      </summary>
      <div className="aw-more"><Breakdown race={race} row={r} />
        {r.gm.leading > 0 && <p className="hint-text">Leads {r.gm.leading} weekly {r.gm.leading === 1 ? 'board' : 'boards'} right now. A win counts once the week closes.</p>}
        <button type="button" className="arena-secondary" onClick={() => openProfile(r.gm.username)}>View profile</button></div>
    </details></li>)}</ol>
    {race.rows.length > FIRST_ROWS && <button type="button" className="arena-secondary" onClick={() => setAll(v => !v)}>{all ? 'Show the first 15' : `Show all ${race.rows.length}`}</button>}
  </div>;
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(340);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => { if (el.clientWidth) setWidth(Math.max(220, Math.round(el.clientWidth))); };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}

/** The top five's scores at each daily snapshot of the last week, and now. */
function RaceChart({ race }: { race: Race }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<number | null>(null);
  const title = useId();
  const top = race.rows.slice(0, race.lines.length), n = race.days.length + 1;
  if (!top.length || n < 3) return null;
  const labels = [...race.days.map(utcDay), 'Now'];
  const series = top.map((r, i) => ({ gm: r.gm, values: [...race.lines[i], r.score] }));
  const height = 200, left = 30, right = 12, head = 10, foot = 22, base = height - foot;
  const x = (i: number) => left + i * (width - left - right) / (n - 1), y = (v: number) => base - v / 100 * (base - head);
  const index = picked == null ? null : Math.max(0, Math.min(n - 1, picked));
  const at = (e: PointerEvent<SVGSVGElement>) => { const box = e.currentTarget.getBoundingClientRect(); setPicked(Math.round(((e.clientX - box.left) * width / Math.max(1, box.width) - left) / ((width - left - right) / (n - 1)))); };
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowLeft: (index ?? n) - 1, ArrowRight: (index ?? -1) + 1, Home: 0, End: n - 1 }[e.key];
    if (e.key === 'Escape') setPicked(null);
    else if (to != null) { e.preventDefault(); setPicked(Math.max(0, Math.min(n - 1, to))); }
  };
  const every = Math.ceil(n / Math.max(2, Math.floor((width - left) / 52)));
  return <div className="aw-chart">
    <h3 id={title}>The last {n - 1} days</h3>
    <ul className="aw-legend">{series.map((s, i) => <li key={s.gm.id}><i className={`aw-line-${i + 1}`} />@{s.gm.username}</li>)}</ul>
    <div className="aw-plot" ref={ref}>
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} role="img" aria-labelledby={title} tabIndex={0} onPointerMove={at} onPointerDown={at} onPointerLeave={e => { if (e.pointerType === 'mouse') setPicked(null); }} onBlur={() => setPicked(null)} onKeyDown={keys}>
        {[0, 25, 50, 75, 100].map(t => <g key={t}><line className="aw-grid" x1={left} x2={width - right} y1={y(t)} y2={y(t)} /><text x={left - 6} y={y(t) + 4} textAnchor="end">{t}</text></g>)}
        {labels.map((l, i) => (n - 1 - i) % every === 0 && <text key={l} x={i === n - 1 ? width - right : x(i)} y={height - 5} textAnchor={i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle'}>{l}</text>)}
        {index != null && <line className="aw-cross" x1={x(index)} x2={x(index)} y1={head} y2={base} />}
        {series.map((s, i) => <g key={s.gm.id} className={`aw-line-${i + 1}`}>
          <polyline points={s.values.map((v, d) => `${x(d).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} />
          <circle cx={x(index ?? n - 1)} cy={y(s.values[index ?? n - 1])} r="4.5" />
        </g>)}
      </svg>
      {index != null && <div className="aw-tip" role="status" style={{ left: `${x(index) / width * 100}%`, transform: `translateX(${x(index) < width * .35 ? '8px' : 'calc(-100% - 8px)'})` }}>
        <span>{index === n - 1 ? 'Now' : `${labels[index]}, daily snapshot`}</span>
        {series.map((s, i) => ({ s, i, v: s.values[index] })).sort((a, b) => b.v - a.v).map(({ s, i, v }) => <span key={s.gm.id}><i className={`aw-line-${i + 1}`} /><b>{points(v)}</b> @{s.gm.username}</span>)}
      </div>}
    </div>
    <details className="aw-table"><summary>Show as a table</summary><div className="feature-table-scroll"><table className="db-table"><thead><tr><th className="col-name">GM</th>{labels.map(l => <th key={l}>{l}</th>)}</tr></thead>
      <tbody>{series.map(s => <tr key={s.gm.id}><td className="col-name">@{s.gm.username}</td>{s.values.map((v, i) => <td key={labels[i]}>{points(v)}</td>)}</tr>)}</tbody></table></div></details>
  </div>;
}

function Requirements({ race, teams = false }: { race: Race; teams?: boolean }) {
  const { userId, status, profile } = useAccount();
  const owner = hasOwnerAccess();
  const list = requirements(race, { signedIn: status === 'signedIn', username: profile?.username ?? null, row: race.rows.find(r => r.gm.id === userId) ?? null });
  return <section className="locker-bay aw-rules">
    <h2>What it takes to qualify</h2>
    <ul className="aw-needs">{list.map(r => <li key={r.id} className={!owner && r.met ? 'met' : undefined}><PixelIcon name={!owner && r.met ? 'check' : 'star'} size={14} /><span><strong>{r.label}</strong><small>{r.how}</small></span>{!owner && r.met && <em>Done</em>}</li>)}</ul>
    <h3>How the score works</h3>
    <p>A score runs from 0 to 100: up to 45 points for XP gained, 45 for trophies, 8 for Ranked points and 2 for weekly board wins. Whoever gained the most of something gets all its points, and half as much gets half. So a score can drop when someone else has a big day.</p>
    <p>Equal scores go to the GM with more XP gained.{teams ? ' The top five make the First Team, the next five the Second and the next five the Third. The first of the First Team is GM of the Year.' : ''} Banned accounts and the game's owner are left out.</p>
  </section>;
}

/** The last winner of this award, or a line while the server is still counting. */
function Holder({ race, awards }: { race: Race; awards: GmAward[] | null }) {
  const last = (awards ?? []).filter(a => a.kind === race.kind).sort((a, b) => b.period.localeCompare(a.period))[0];
  if (!last) return null;
  return <p className="aw-holder"><PixelIcon name="trophy" size={14} /> Last winner: <a href={`#/awards/gm/${encodeURIComponent(last.username)}`}>@{last.username}</a> <small>{gmAwardPeriod(last.kind, last.period)} · {points(last.value / 100)}</small></p>;
}

function RaceHead({ icon, title, period, children }: { icon: string; title: string; period: string; children: ReactNode }) {
  return <header className="aw-head"><span className="aw-head-icon"><PixelIcon name={icon} size={24} /></span><div><h2>{title}</h2><small>{period}</small></div>{children}</header>;
}

function RacePanel({ race, snap, awards, onOver }: { race: Race; snap: string | null; awards: GmAward[] | null; onOver: () => void }) {
  const late = race.since > race.from;
  return <>
    <section className={`locker-bay aw-race gm-award-${race.kind}`}>
      <RaceHead icon={GM_AWARD_ICON[race.kind]} title={GM_AWARD_NAME[race.kind]} period={`${gmAwardPeriod(race.kind, racePeriod(race))}${late ? ` · counting since ${utcDay(race.since)}` : ''}`}>
        <Countdown key={race.to} at={dayTime(race.to)} label="Announced" onOver={onOver} />
      </RaceHead>
      <Holder race={race} awards={awards} />
      {race.rows.length ? <><Podium race={race} /><YourRace race={race} noun={`the ${race.kind}'s race`} /></>
        : <><p className="empty-state">A new race has just started. The first GM to gain XP, trophies or Ranked points takes the lead.</p><YourRace race={race} noun={`the ${race.kind}'s race`} /></>}
    </section>
    {race.rows.length > 0 && <section className="locker-bay"><h2>Standings <small className="aw-count">{race.players.toLocaleString()} {race.players === 1 ? 'GM' : 'GMs'}</small></h2>
      <p className="hint-text">Tap a GM for the breakdown.{race.days.length && snap ? ` Arrows show places won or lost since the daily snapshot at ${clockTime(dayTime(snap))}.` : ' Arrows start after the first daily snapshot.'}</p>
      <Standings race={race} /></section>}
    {race.rows.length > 0 && race.days.length > 1 && <section className="locker-bay"><RaceChart race={race} /></section>}
    <Requirements race={race} />
  </>;
}

function TeamsView({ race, onOver }: { race: Race; onOver: () => void }) {
  const { userId } = useAccount();
  const { teams, open, bubble } = projectedTeams(race);
  const mine = race.rows.find(r => r.gm.id === userId);
  const team = mine ? teamOfPlace(mine.place) : null;
  // The last place of the team above: the GM to pass to move up one.
  const above = mine && mine.place > 5 ? race.rows[mine.place > 15 ? 14 : mine.place > 10 ? 9 : 4] : null;
  return <>
    <section className="locker-bay aw-race gm-award-all-gm-1">
      <RaceHead icon="star" title={`All-GM Teams ${racePeriod(race)}`} period="As they would stand if the year ended now"><Countdown key={race.to} at={dayTime(race.to)} label="Announced" onOver={onOver} /></RaceHead>
      <div className="aw-teams">{teams.map((t, i) => <section key={t.kind} className={`aw-team aw-team-${i + 1}`} aria-label={t.name}>
        <header><h3>{t.name}</h3><small>{t.cut != null ? `Cut line ${points(t.cut)}` : `${t.slots.filter(Boolean).length} of 5 filled`}</small></header>
        <ol>{t.slots.map((r, s) => <li key={s} className={r ? r.gm.id === userId ? 'aw-mine' : undefined : 'aw-vacant'}>
          <span className="aw-place">{i * 5 + s + 1}</span>
          {r ? <><GmName gm={{ ...r.gm, title: undefined }} size={34} /><Move change={raceMove(race, r)} /><b>{points(r.score)}</b></> : <span>Open spot</span>}
        </li>)}</ol>
      </section>)}</div>
      {open > 0 ? <p className="aw-callout"><PixelIcon name="star" size={14} /> <span><strong>{open} {open === 1 ? 'spot is' : 'spots are'} open.</strong> Any GM who gains XP, trophies or Ranked points before the year is counted takes one.</span></p>
        : <div className="aw-bubble"><h3>Just outside</h3>{bubble.length ? <ol>{bubble.map(r => <li key={r.gm.id}><span className="aw-place">{r.place}</span><GmName gm={{ ...r.gm, title: undefined }} /><b>{points(r.score)}</b><small>{points(race.rows[14].score - r.score)} from the Third Team</small></li>)}</ol> : <p className="hint-text">Nobody yet. All 15 spots are taken.</p>}</div>}
      {mine && <aside className="aw-you"><div className="aw-you-head"><b>#{mine.place}</b><span><strong>{team ? `You make the ${team}` : 'You are outside the teams'}</strong><small>{above ? `${points(above.score - mine.score)} from the ${mine.place > 15 ? 'Third Team' : mine.place > 10 ? 'Second Team' : 'First Team'}` : 'the top team'}</small></span><Move change={raceMove(race, mine)} /><em>{points(mine.score)}</em></div>
        {above && <PassTips race={race} mine={mine} target={above} />}</aside>}
      {!mine && <YourRace race={race} noun="the year's race" />}
    </section>
    <Requirements race={race} teams />
  </>;
}

function LegacyView({ race, awards, onOver }: { race: LegacyRace; awards: GmAward[] | null; onOver: () => void }) {
  const { userId } = useAccount();
  const last = (awards ?? []).filter(a => a.kind === 'legacy').sort((a, b) => b.period.localeCompare(a.period))[0];
  return <>
    <section className="locker-bay aw-race gm-award-legacy">
      <RaceHead icon="medal" title="Legacy Maker" period={gmAwardPeriod('legacy', race.from.slice(0, 7))}><Countdown key={race.to} at={dayTime(race.to)} label="Announced" onOver={onOver} /></RaceHead>
      {last && <p className="aw-holder"><PixelIcon name="trophy" size={14} /> Last winner: <a href={`#/awards/gm/${encodeURIComponent(last.username)}`}>@{last.username}</a> <small>Legacy {last.value.toLocaleString()}{last.detail ? ` with ${last.detail}` : ''}</small></p>}
      {race.rows.length ? <ol className="aw-careers">{race.rows.map(r => <li key={r.place} className={r.gm.id === userId ? 'aw-mine' : undefined}>
        <span className="aw-place">{r.place}</span><span className="aw-career"><strong>{r.player}</strong><GmName gm={{ ...r.gm, title: undefined }} size={20} /></span>
        <span className="aw-score"><b>{r.legacy.toLocaleString()}</b><small>{r.place === 1 ? 'leads' : `−${(race.rows[0].legacy - r.legacy).toLocaleString()}`}</small></span></li>)}</ol>
        : <p className="empty-state">No career has been finished this month yet. The first one leads.</p>}
      {race.careers > 0 && <p className="hint-text">{race.careers.toLocaleString()} {race.careers === 1 ? 'career' : 'careers'} by {race.gms.toLocaleString()} {race.gms === 1 ? 'GM' : 'GMs'} this month.</p>}
    </section>
    <section className="locker-bay aw-rules"><h2>What it takes to qualify</h2>
      <ul className="aw-needs">
        <li><PixelIcon name="star" size={14} /><span><strong>Retire a Career Mode player this month</strong><small>The player's Legacy score is what counts, and the best of the month wins.</small></span></li>
        <li><PixelIcon name="star" size={14} /><span><strong>Sync while signed in</strong><small>A career counts for the month it first reaches your account in. New ones show here within the hour.</small></span></li>
        <li><PixelIcon name="star" size={14} /><span><strong>A standard career</strong><small>Create Anything, Rookie and Your Player careers don't count, as on the Created players board.</small></span></li>
      </ul></section>
  </>;
}

const RACE_TABS: readonly { id: RaceView; label: string }[] = [{ id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }, { id: 'year', label: 'Year' }, { id: 'teams', label: 'All-GM Teams' }, { id: 'legacy', label: 'Legacy Maker' }];

export function AwardRacesPage({ view, onView, awards }: { view: RaceView; onView: (view: RaceView) => void; awards: GmAward[] | null }) {
  const { races, error, refresh } = useAwardRaces();
  return <>
    <div className="arena-filters aw-tabs" role="group" aria-label="Race">{RACE_TABS.map(t => <button key={t.id} type="button" aria-pressed={view === t.id} onClick={() => onView(t.id)}>{t.label}</button>)}</div>
    {!races ? <section className="locker-bay">{error === 'setup' ? <><h2>The races open soon</h2><p>They switch on with the rest of Update 51.2. Everything you gain already counts.</p></>
      : error ? <><p role="status">The races aren't available right now.</p><button type="button" className="arena-secondary" onClick={refresh}>Try again</button></>
        : <p role="status">Loading the races…</p>}</section>
      : <>
        {view === 'legacy' ? <LegacyView race={races.legacy} awards={awards} onOver={refresh} />
          : view === 'teams' ? <TeamsView race={races.races.year} onOver={refresh} />
            : <RacePanel key={view} race={races.races[view]} snap={races.snap} awards={awards} onOver={refresh} />}
        <p className="hint-text aw-stamp">Scores as of {clockTime(Date.parse(races.at))}, from what each GM has synced. They refresh about every five minutes.{error ? ' The last refresh failed; trying again soon.' : ''}</p>
      </>}
  </>;
}
