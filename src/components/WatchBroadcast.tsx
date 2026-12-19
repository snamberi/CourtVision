import { memo } from 'react';
import type { TeamIdentity } from '../simulation/teamIdentity';
import type { LiveLine } from '../simulation/liveBox';
import { TeamMark } from './TeamMark';
import type { Cutaway } from '../visuals/watchTimeline';

export interface CourtBug {
  homeScore: number;
  awayScore: number;
  clock: string;
  shotClock?: number;
}

export interface Spotlight {
  line: LiveLine;
  number?: number | null;
  home: boolean;
}

function shortScore(value: number) {
  return value < 1000 ? value : new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

// Keep this a self-contained SVG so the exact same score survives WebM / GIF export.
export const ScoreBug = memo(function ScoreBug({ home, away, homeScore, awayScore, clock, shotClock, offense }: CourtBug & {
  home: TeamIdentity; away: TeamIdentity; offense?: 'home' | 'away';
}) {
  const [period, time] = clock.split(/\s+/);
  const side = (team: TeamIdentity, score: number, x: number, hasBall: boolean) => (
    <g transform={`translate(${x},3)`}>
      <path d="M0 0H155V37H0Z" fill={team.primary}/>
      <path d="M0 0H155V37H0Z" fill="#0b0915" opacity=".36"/>
      <path d="M96 0H155V37H84Z" fill="#10101b" opacity=".92"/>
      <path d="M1 1H155" stroke="#fff" opacity=".25"/>
      <g transform="translate(0,-2) scale(.82)"><TeamMark logo={team.logo} fill={team.secondary} accent={team.primary}/></g>
      <text x="43" y="27" fontSize={team.abbreviation.length > 3 ? 18 : 22}>{team.abbreviation}</text>
      <text x="146" y="28" fontSize={score > 999 ? 18 : 25} textAnchor="end">{shortScore(score)}</text>
      {hasBall && <path d="M1 34H80V37H1Z" fill="#ffb353"/>}
    </g>
  );
  return <svg className="watch-bug" data-testid="court-score-bug" viewBox="0 0 520 44" aria-hidden="true" fontFamily="Oswald, Arial Narrow, sans-serif" fontWeight="700" fill="#fff9f0">
    <path d="M4 1H516L519 4V39L516 42H4L1 39V4Z" fill="#13131e" stroke="#c6bfba" strokeWidth="1.5"/>
    {side(away, awayScore, 3, offense === 'away')}
    {side(home, homeScore, 160, offense === 'home')}
    <path d="M317 3V40M463 3V40" stroke="#625d66" strokeWidth="2"/>
    <text x={time ? 353 : 389} y="29" fontSize="21" textAnchor="middle">{period}</text>
    <text x="452" y="29" fontSize="23" textAnchor="end">{time}</text>
    <text x="490" y="29" fontSize="23" fill={shotClock != null && shotClock <= 5 ? '#ff404d' : '#ff6d65'} textAnchor="middle">{shotClock ?? '–'}</text>
  </svg>;
});

export const StatStrip = memo(function StatStrip({ player, identity }: { player: Spotlight; identity: TeamIdentity }) {
  const { line, number } = player;
  const stats = [
    ['PTS', shortScore(line.pts)], ['REB', line.oreb + line.dreb], ['AST', line.ast],
    ['FG', `${line.fgm}/${line.fga}`], ['3PT', `${line.tpm}/${line.tpa}`],
  ];
  return <div className="watch-stat-strip" data-testid="watch-spotlight">
    <svg viewBox="0 0 50 50" aria-hidden="true" style={{backgroundColor:identity.primary}}>
      <TeamMark logo={identity.logo} fill={identity.secondary} accent={identity.primary}/>
    </svg>
    <span className="watch-stat-name" title={line.playerId}>{number != null && <b>#{number} </b>}{line.playerId}</span>
    {stats.map(([label, value]) => <span key={label}><small>{label}</small>{value}</span>)}
  </div>;
});

export function ChangeStrip({ change, home, away, homeId }: { change: Cutaway; home: TeamIdentity; away: TeamIdentity; homeId: string }) {
  const { timeout, entering, leaving } = change;
  const label = timeout ? (timeout === homeId ? home : away).abbreviation + ' TIMEOUT' : 'SUBSTITUTION';
  const names = (ids: string[]) => ids.map(id => id.split(' ').at(-1)).join(', ');
  return <div className="watch-stat-strip watch-change" data-testid="watch-stoppage" role="status">
    <strong>{label}</strong>
    {entering.length > 0 && <span><b>IN</b> {names(entering)}</span>}
    {leaving.length > 0 && <span><b>OUT</b> {names(leaving)}</span>}
  </div>;
}
