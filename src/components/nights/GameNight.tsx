import { useEffect, useMemo, useRef, useState } from 'react';
import type { League } from '../../simulation/league';
import { periodScores, starOf, winnerOf, type Moment, type Night, type Span } from '../../simulation/gameNights';
import { resolveTeamIdentity } from '../../simulation/teamIdentity';
import { periodLabel } from '../../simulation/gameLength';
import { setFranchiseOptions } from '../../lib/franchiseOptions';
import { prefersReducedMotion } from '../../lib/accessibility';
import { audioCue } from '../../audio/gameAudio';
import { burst, celebrate } from '../../fx/effects';
import { Modal } from '../Modal';
import { PixelIcon } from '../PixelIcon';
import { PlayerAvatar } from '../PlayerAvatar';
import { TeamLogo } from '../TeamLogo';
import { WhyResult } from './WhyResult';
import { isNewScore } from '../../simulation/scorigami';
import './gameNights.css';

const ICON: Record<Moment['kind'], string> = { title: 'trophy', series: 'medal', clinch: 'star', record: 'crown', fifty: 'boss', streak: 'flame', comeback: 'heart' };
/** The moments that get the whole banner. A streak joins them once it's really hot. */
const isBig = (m: Moment) => m.kind !== 'comeback' && (m.kind !== 'streak' || (m.heat ?? 0) >= 2);

/** The stands behind the score: rows of fans in your colours, drawn once per team. */
function Crowd({ primary, secondary, happy }: { primary: string; secondary: string; happy: boolean }) {
  const paths = useMemo(() => {
    const by = new Map<string, string>();
    const put = (fill: string, d: string) => by.set(fill, (by.get(fill) ?? '') + d);
    let seed = 7;
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let y = 0; y < 7; y++) for (let x = 0; x < 64; x++) {
      const r = next();
      if (r < 0.14) continue;
      const px = x * 5 + (y % 2 ? 2 : 0), py = 4 + y * 8, up = happy && r > 0.72 ? 2 : 0;
      put(['#e7b98f', '#8a5a3a', '#c98d5e', '#5a3825'][Math.floor(next() * 4)], `M${px + 1} ${py - up}h2v2h-2z`);
      put(r > 0.6 ? primary : r > 0.42 ? secondary : '#3a4456', `M${px} ${py + 2 - up}h4v4h-4z`);
      if (up) put('#f4f0e6', `M${px - 1} ${py - 2}h1v3h-1zM${px + 4} ${py - 2}h1v3h-1z`);
    }
    return [...by];
  }, [primary, secondary, happy]);
  return <svg className="night-crowd" viewBox="0 0 320 62" preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges" aria-hidden="true">{paths.map(([fill, d]) => <path key={fill} fill={fill} d={d} />)}</svg>;
}

/** How many periods are on the board so far: a Game 7 comes in one at a time, anything else at once. */
function useReveal(periods: number, slow: boolean): [number, () => void] {
  const [shown, setShown] = useState(() => slow && periods > 1 && !prefersReducedMotion() ? 0 : periods);
  useEffect(() => {
    if (shown >= periods) return;
    const t = window.setTimeout(() => setShown(n => n + 1), 850);
    return () => window.clearTimeout(t);
  }, [shown, periods]);
  return [shown, () => setShown(periods)];
}

interface Props {
  league: League; teamId: string; span: Span;
  /** The next step from here: "Next game", "Play Game 5". */
  next?: { label: string; go: () => void };
  onBox: (night: Night) => void;
  onWatch: (night: Night, possession: number) => void;
  onSelectPlayer: (id: string) => void;
  /** Opens the page where you can fix what went wrong. */
  onFix?: (tab: 'coaching' | 'yourTeam' | 'medical' | 'trade') => void;
  onClose: () => void;
}

export function GameNight({ league, teamId, span, next, onBox, onWatch, onSelectPlayer, onFix, onClose }: Props) {
  const team = league.teams.find(t => t.teamId === teamId)!, identity = resolveTeamIdentity(team);
  const one = span.nights.length === 1 ? span.nights[0] : null, night = span.nights.at(-1)!;
  const rows = useMemo(() => one ? periodScores(one.result) : [], [one]);
  const [shown, finish] = useReveal(rows.length, !!one?.series?.decider);
  const over = shown >= rows.length;
  const good = one ? one.won : span.wins >= span.losses;
  const star = useMemo(() => starOf(span.nights), [span]), shot = one ? winnerOf(one) : null;
  const big = span.moments.find(isBig), rest = span.moments.filter(m => m !== big);
  const heading = useRef<HTMLHeadingElement>(null);

  // Sparks and a sound once the score is in: more of them when it's a night to remember.
  useEffect(() => {
    if (!over || !good) return;
    const t = window.setTimeout(() => {
      audioCue('reward');
      burst(heading.current, { colors: ['#ffd166', identity.primary, '#f4f0e6'], count: big ? 60 : 34, power: big ? 8 : 6 });
      if (big && (big.kind === 'clinch' || big.kind === 'series' || big.kind === 'record')) celebrate([identity.primary, identity.secondary, '#ffd166', '#f4f0e6']);
    }, 260);
    return () => window.clearTimeout(t);
  }, [over, good, big, identity.primary, identity.secondary]);

  const opponent = (id: string) => league.teams.find(t => t.teamId === id);
  const other = opponent(night.opponentId), short = (id: string) => { const t = opponent(id); return t ? resolveTeamIdentity(t).abbreviation : id; };
  const points = (home: boolean) => over ? (home ? night.result.homeScore : night.result.awayScore) : rows.slice(0, shown).reduce((n, r) => n + (home ? r.home : r.away), 0);
  const label = one ? `${one.won ? 'Win' : 'Loss'}: ${team.name} ${one.us}, ${other?.name ?? one.opponentId} ${one.them}` : `Your last ${span.nights.length} games: ${span.wins} wins, ${span.losses} losses`;
  const s = night.series;
  const seriesLine = s && over ? s.over === 'won' ? `You won the series ${s.us}-${s.them}` : s.over === 'lost' ? `They won the series ${s.them}-${s.us}` : s.us === s.them ? `Series tied ${s.us}-${s.them}` : `${s.us > s.them ? 'You lead' : 'They lead'} ${Math.max(s.us, s.them)}-${Math.min(s.us, s.them)}` : null;
  const side = (home: boolean) => {
    const mine = home === night.home, t = mine ? team : other;
    return <div className={`night-side${over && (mine ? one!.won : !one!.won) ? ' ahead' : ''}`}>{t && <TeamLogo team={t} size={46} />}<b>{mine ? identity.abbreviation : short(night.opponentId)}</b><strong>{points(home)}</strong></div>;
  };

  return <Modal label={label} onClose={onClose} className="night-modal" panelClassName={`night ${good ? 'good' : 'bad'}`}>
    <div className="night-stage" style={{ ['--night-team' as string]: identity.primary, ['--night-trim' as string]: identity.secondary }} onClick={over ? undefined : finish}>
      <Crowd primary={identity.primary} secondary={identity.secondary} happy={good && over} />
      <button type="button" className="night-close" aria-label="Close" onClick={onClose}>×</button>
      {over && big && <div className={`night-big ${big.kind}`}><PixelIcon name={ICON[big.kind]} size={34} /><div><strong>{big.title}</strong><span>{big.detail}</span></div></div>}
      <h2 ref={heading} className="night-verdict">{one ? over ? one.won ? 'You win' : 'You lose' : s?.toWin === 4 ? 'Game 7' : 'Last game' : `${span.wins}-${span.losses}`}</h2>
      {one ? <><div className="night-score">{side(false)}<span className="night-final">{over ? one.overtime ? 'Final, overtime' : 'Final' : `End of ${shown ? periodLabel(rows[shown - 1].period, night.result.regulationPeriods ?? 4) : 'warm-ups'}`}</span>{side(true)}</div>
        {rows.length > 0 && <table className="night-periods"><thead><tr><th scope="col">Team</th>{rows.map(r => <th key={r.period} scope="col">{periodLabel(r.period, night.result.regulationPeriods ?? 4)}</th>)}</tr></thead>
          <tbody>{[false, true].map(home => <tr key={String(home)}><th scope="row">{home === night.home ? identity.abbreviation : short(night.opponentId)}</th>{rows.map((r, i) => <td key={r.period}>{i < shown ? home ? r.home : r.away : ''}</td>)}</tr>)}</tbody></table>}</>
        : <p className="night-sub">Your last {span.nights.length} games</p>}
      {seriesLine && <p className="night-sub">{s!.round}, Game {s!.game}. {seriesLine}.</p>}
    </div>
    {!one && <ol className="night-list">{span.nights.slice(-20).map(n => <li key={n.key}><button type="button" className={n.won ? 'won' : 'lost'} onClick={() => onBox(n)} aria-label={`${n.won ? 'Won' : 'Lost'} ${n.us}-${n.them} ${n.home ? 'against' : 'at'} ${short(n.opponentId)}`}><b>{n.won ? 'W' : 'L'}</b><span>{n.us}-{n.them}</span><small>{n.home ? 'vs' : 'at'} {short(n.opponentId)}</small></button></li>)}</ol>}
    {over && <>
      {star && <button type="button" className="night-star" onClick={() => onSelectPlayer(star.playerId)}>
        <PlayerAvatar playerId={star.playerId} teamId={teamId} jerseyNumber={team.seasons.find(p => p.playerId === star.playerId)?.jerseyNumber} size={76} mode="full" pose={star.night.won ? 'raise' : 'stand'} />
        <span><small>{one ? 'Star of the game' : `Best night, ${star.night.home ? 'vs' : 'at'} ${short(star.night.opponentId)}`}</small><b>{star.playerId}</b><span>{star.summary}</span></span>
      </button>}
      {shot && <p className="night-shot"><PixelIcon name="hoop" size={18} /><span>{shot.text}.</span><button type="button" className="page-side" onClick={() => onWatch(night, shot.possession)}>Watch the shot</button></p>}
      {one && isNewScore(league, one.result) && <p className="night-shot"><PixelIcon name="star" size={18} /><span>The first {Math.max(one.us, one.them)}-{Math.min(one.us, one.them)} in your league's history.</span></p>}
      {one && <WhyResult result={one.result} team={team} rival={other?.name} onFix={onFix} />}
      {rest.length > 0 && <ul className="night-moments">{rest.map(m => <li key={m.kind + m.title} className={m.kind}><PixelIcon name={ICON[m.kind]} size={20} /><span><b>{m.title}</b> {m.detail}</span></li>)}</ul>}
      <div className="night-actions">
        {next && <button type="button" className="page-main" data-dialog-focus onClick={next.go}>{next.label}</button>}
        <button type="button" className={next ? 'page-side' : 'page-main'} {...(next ? {} : { 'data-dialog-focus': true })} onClick={onClose}>Continue</button>
        {one && <button type="button" className="page-side" onClick={() => onBox(one)}>Box score</button>}
      </div>
      <button type="button" className="night-off" onClick={() => { setFranchiseOptions({ gameNights: false }); onClose(); }}>Don't show these</button>
    </>}
  </Modal>;
}
