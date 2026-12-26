import { useState } from 'react';
import { useAccount } from '../../cloud/account';
import { GM_AWARD_ICON, GM_AWARD_KINDS, GM_AWARD_NAME, gmAwardFeat, gmAwardPeriod, isTeamAward, nextGmAwardTimes, recentGmAwards, type GmAward, type GmAwardKind } from '../../cloud/gmAwards';
import { awardRecords, gmHistory, margin, mostDecorated, yearBooks, type YearBook } from '../../cloud/awardHistory';
import { CodeAvatar } from '../AvatarFrame';
import { NameTag } from '../ProfileIcon';
import { FollowButton } from './friends/FollowButton';
import { PixelIcon } from '../PixelIcon';
import { awardTime, Countdown, GmName } from './AwardRaces';

const score = (a: GmAward) => (a.kind === 'legacy' ? a.value.toLocaleString() : (a.value / 100).toFixed(1));
const gmOf = (a: GmAward) => ({ id: a.userId, username: a.username, icon: a.icon, color: a.color, avatar: a.avatar });
/** "Beat @maya by 0.4 · 13 GMs in the race" */
function raceNote(a: GmAward): string {
  const by = margin(a), parts: string[] = [];
  if (a.runnerUp && by != null) parts.push(`${a.runnerUp.username ? `Beat @${a.runnerUp.username}` : 'Won'} by ${by < 0.1 ? by.toFixed(2) : by.toFixed(1)}`);
  else if (a.runnerUp) parts.push(`${a.runnerUp.username ? `@${a.runnerUp.username}` : 'Second place'} had ${a.runnerUp.value.toLocaleString()}`);
  if (a.field) parts.push(`${a.field.toLocaleString()} ${a.field === 1 ? 'GM' : 'GMs'} in the race`);
  return parts.join(' · ');
}

/** What the winner gained, without the score that already stands beside it. */
const took = (a: GmAward) => gmAwardFeat(a).replace(/^Score [\d.]+( · )?/, '');

/** One award on one line. */
function AwardLine({ award: a, onGm, named = true }: { award: GmAward; onGm: (name: string) => void; named?: boolean }) {
  const note = raceNote(a);
  return <li className={`aw-line gm-award-${a.kind}`}><PixelIcon name={GM_AWARD_ICON[a.kind]} size={18} />
    <span className="aw-line-what"><strong>{gmAwardPeriod(a.kind, a.period)}</strong>{!named && <small>{GM_AWARD_NAME[a.kind]}{isTeamAward(a.kind) ? ` · #${a.place} on the team` : ''}</small>}
      {named && <GmName gm={gmOf(a)} size={22} link={onGm} />}</span>
    <b className="aw-line-score">{score(a)}</b>
    <small className="aw-line-how">{took(a)}{note && <em>{note}</em>}</small>
  </li>;
}

const WEEKS_SHOWN = 8;
function Year({ book, onGm }: { book: YearBook; onGm: (name: string) => void }) {
  const gm = book.gm;
  const [all, setAll] = useState(false);
  const weeks = all ? book.weeks : book.weeks.slice(0, WEEKS_SHOWN);
  return <section className="locker-bay aw-year" aria-label={`Awards of ${book.year}`}>
    <h2>{book.year}</h2>
    {gm && <article className="aw-plaque gm-award-year">
      {gm.avatar && <span className="wb-character"><CodeAvatar code={gm.avatar} full size={92} title={`${gm.username}'s character`} /></span>}
      <div><small>GM OF THE YEAR</small><GmName gm={{ ...gmOf(gm), avatar: undefined }} link={onGm} /><p>{took(gm)}</p>{raceNote(gm) && <p className="hint-text">{raceNote(gm)}</p>}</div>
      <b>{score(gm)}</b>
    </article>}
    {book.teams.length > 0 && <><h3>All-GM Teams</h3><div className="aw-teams">{book.teams.map((t, i) => <section key={t.kind} className={`aw-team aw-team-${i + 1}`} aria-label={GM_AWARD_NAME[t.kind]}>
      <header><h3>{GM_AWARD_NAME[t.kind].replace('All-GM ', '')}</h3></header>
      <ol>{t.winners.map(a => <li key={a.place}><span className="aw-place">{a.place}</span><GmName gm={gmOf(a)} size={34} link={onGm} /><b>{score(a)}</b></li>)}</ol></section>)}</div></>}
    {book.months.length > 0 && <><h3>Months</h3><div className="aw-months">{book.months.map(m => <article key={m.period} className="aw-month"><h4>{gmAwardPeriod('month', m.period).replace(` ${book.year}`, '')}</h4>
      <ul>{[m.gm, m.legacy].map((a, i) => a && <li key={a.kind} className={`gm-award-${a.kind}`}><small><PixelIcon name={GM_AWARD_ICON[a.kind]} size={12} /> {i ? 'Legacy Maker' : 'GM of the Month'}</small><GmName gm={gmOf(a)} size={24} link={onGm} />
        <span><b>{score(a)}</b>{a.detail && ` with ${a.detail}`}</span></li>)}</ul></article>)}</div></>}
    {book.weeks.length > 0 && <><h3>Weeks</h3><ol className="aw-lines">{weeks.map(a => <AwardLine key={a.period} award={a} onGm={onGm} />)}</ol>
      {book.weeks.length > WEEKS_SHOWN && <button type="button" className="arena-secondary" onClick={() => setAll(v => !v)}>{all ? `Show the last ${WEEKS_SHOWN}` : `Show all ${book.weeks.length} weeks`}</button>}</>}
  </section>;
}

function RecordBook({ awards, onGm }: { awards: readonly GmAward[]; onGm: (name: string) => void }) {
  const records = awardRecords(awards);
  if (!records.length) return null;
  return <section className="locker-bay"><h2>Record book</h2><dl className="aw-records">{records.map(r => <div key={r.id} className={`gm-award-${r.award.kind}`}>
    <dt>{r.label}</dt><dd><b>{r.value}</b><GmName gm={gmOf(r.award)} size={22} link={onGm} /><small>{GM_AWARD_NAME[r.award.kind]}, {gmAwardPeriod(r.award.kind, r.award.period)}{r.note ? ` · ${r.note}` : ''}</small></dd></div>)}</dl></section>;
}

const MEDALS: { kind: GmAwardKind; short: string }[] = [{ kind: 'year', short: 'Year' }, { kind: 'all-gm-1', short: '1st Team' }, { kind: 'all-gm-2', short: '2nd Team' }, { kind: 'all-gm-3', short: '3rd Team' }, { kind: 'month', short: 'Month' }, { kind: 'legacy', short: 'Legacy' }, { kind: 'week', short: 'Week' }];
function Decorated({ awards, onGm }: { awards: readonly GmAward[]; onGm: (name: string) => void }) {
  const { userId } = useAccount();
  const [all, setAll] = useState(false);
  const rows = mostDecorated(awards), shown = all ? rows : rows.slice(0, 10);
  return <section className="locker-bay"><h2>Most decorated GMs</h2>
    <p className="hint-text">Most awards first. The bigger award breaks a tie.</p>
    <ol className="aw-decorated">{shown.map(d => <li key={d.gm.userId} className={d.gm.userId === userId ? 'aw-mine' : undefined}>
      <span className="aw-place">{d.rank}</span><GmName gm={{ ...gmOf(d.gm), title: d.gm.title }} size={30} link={onGm} />
      <span className="aw-medals">{MEDALS.filter(m => d.counts[m.kind]).map(m => <span key={m.kind} className={`gm-award-${m.kind}`} title={GM_AWARD_NAME[m.kind]}><PixelIcon name={GM_AWARD_ICON[m.kind]} size={12} />{m.short} <b>×{d.counts[m.kind]}</b></span>)}</span>
      <b className="aw-total">{d.total}<small>{d.total === 1 ? 'award' : 'awards'}</small></b></li>)}</ol>
    {rows.length > 10 && <button type="button" className="arena-secondary" onClick={() => setAll(v => !v)}>{all ? 'Show the first 10' : `Show all ${rows.length}`}</button>}
  </section>;
}

/** Before the first award: when each one is given for the first time. */
function FirstAwards({ onRaces }: { onRaces: () => void }) {
  const [now] = useState(() => new Date());
  const next = nextGmAwardTimes(now);
  return <section className="locker-bay aw-first">
    <div className="aw-head"><span className="aw-head-icon"><PixelIcon name="trophy" size={24} /></span><div><h2>The first name goes up here soon</h2><small>No GM award has been given yet. Every one from now on stays on this page.</small></div><Countdown at={next[0].at} label="First award" /></div>
    <ul className="aw-next">{next.map(n => <li key={n.at}><strong>{n.kinds.filter(k => k !== 'all-gm-2' && k !== 'all-gm-3').map(k => (k === 'all-gm-1' ? 'All-GM Teams' : GM_AWARD_NAME[k])).join(' and ')}</strong><span>{awardTime(n.at)}</span></li>)}</ul>
    <button type="button" className="arena-gold" onClick={onRaces}>See who's leading</button>
  </section>;
}

export function AwardHistoryPage({ awards, year, onYear, onGm, onRaces }: { awards: GmAward[] | null; year: string | null; onYear: (year: string | null) => void; onGm: (name: string) => void; onRaces: () => void }) {
  const [kind, setKind] = useState<GmAwardKind | ''>('');
  if (!awards) return <section className="locker-bay"><p role="status">Loading the award history…</p></section>;
  if (!awards.length) return <FirstAwards onRaces={onRaces} />;
  const books = yearBooks(awards), picked = books.some(b => b.year === year) ? year : null;
  const listed = picked ? awards.filter(a => a.period.startsWith(picked)) : awards;
  const winners = new Set(awards.map(a => a.userId)).size;
  const groups = kind ? recentGmAwards(listed.filter(a => a.kind === kind), Infinity) : [];
  return <>
    <div className="aw-filters">
      <label>Year <select value={picked ?? ''} onChange={e => onYear(e.target.value || null)}><option value="">All years</option>{books.map(b => <option key={b.year} value={b.year}>{b.year}</option>)}</select></label>
      <label>Award <select value={kind} onChange={e => setKind(e.target.value as GmAwardKind | '')}><option value="">All awards</option>{GM_AWARD_KINDS.map(k => <option key={k} value={k}>{GM_AWARD_NAME[k]}</option>)}</select></label>
      <p>{awards.length.toLocaleString()} {awards.length === 1 ? 'award' : 'awards'} to {winners.toLocaleString()} {winners === 1 ? 'GM' : 'GMs'} so far</p>
    </div>
    {kind ? <section className="locker-bay"><h2>{GM_AWARD_NAME[kind]}{picked ? ` in ${picked}` : ''}</h2>
      {groups.length ? <ol className="aw-lines">{groups.flatMap(g => g.winners).map(a => <AwardLine key={`${a.period}-${a.place}`} award={a} onGm={onGm} />)}</ol> : <p className="empty-state">Nobody has won this one{picked ? ` in ${picked}` : ''} yet.</p>}</section>
      : books.filter(b => !picked || b.year === picked).map(b => <Year key={b.year} book={b} onGm={onGm} />)}
    <Decorated awards={listed} onGm={onGm} />
    <RecordBook awards={listed} onGm={onGm} />
  </>;
}

/** One GM's awards. */
export function GmAwardHistory({ awards, name, onGm, onAll }: { awards: GmAward[] | null; name: string; onGm: (name: string) => void; onAll: () => void }) {
  if (!awards) return <section className="locker-bay"><p role="status">Loading the award history…</p></section>;
  const h = gmHistory(awards, name);
  const profile = () => { window.location.hash = `#/u/${encodeURIComponent(h?.gm.username ?? name)}`; };
  const links = <div className="contest-actions"><FollowButton id={h?.gm.userId} username={h?.gm.username ?? name} /><button type="button" className="arena-secondary" onClick={profile}>View profile</button><button type="button" className="arena-secondary" onClick={onAll}>All winners</button></div>;
  if (!h) return <section className="locker-bay"><h2>@{name}</h2><p>No GM awards yet. The races decide the next ones.</p>{links}</section>;
  const facts: [string, string][] = [
    ['Awards', h.awards.length.toLocaleString()], ['Most decorated', `#${h.rank}`],
    ...(h.bestScore ? [['Best winning score', score(h.bestScore)] as [string, string]] : []), ...(h.streak ? [['Longest weekly streak', `${h.streak.length} in a row`] as [string, string]] : []),
  ];
  return <>
    <section className="locker-bay aw-person">
      {h.gm.avatar && <span className="wb-character"><CodeAvatar code={h.gm.avatar} full size={92} title={`${h.gm.username}'s character`} /></span>}
      <div><h2><NameTag name={`@${h.gm.username}`} icon={h.gm.icon} color={h.gm.color} title={h.gm.title} accountId={h.gm.userId} size={24} /></h2>
        <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <span className="aw-medals">{MEDALS.filter(m => h.counts[m.kind]).map(m => <span key={m.kind} className={`gm-award-${m.kind}`}><PixelIcon name={GM_AWARD_ICON[m.kind]} size={12} />{GM_AWARD_NAME[m.kind]} <b>×{h.counts[m.kind]}</b></span>)}</span>
        {links}</div>
    </section>
    {h.years.map(y => <section key={y.year} className="locker-bay"><h2>{y.year}</h2><ol className="aw-lines">{y.awards.map(a => <AwardLine key={`${a.kind}-${a.period}`} award={a} onGm={onGm} named={false} />)}</ol></section>)}
  </>;
}
