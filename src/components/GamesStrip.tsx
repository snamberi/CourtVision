import { useEffect, useMemo, useRef, useState } from 'react';
import type { League, LeagueTeam } from '../simulation/league';
import type { PlayoffBracket } from '../simulation/playoffs';
import { nextGameFor, pregameHomeChance, seasonGames, type StripGame } from '../simulation/pregame';
import { resolveTeamIdentity } from '../simulation/teamIdentity';
import { forcedWinner } from '../simulation/forcedGame';
import { TeamLogo } from './TeamLogo';
import { useFranchiseOptions } from '../lib/franchiseOptions';
import './gamesStrip.css';

/** Chances already worked out this visit, so moving between pages never plays the same game again. */
const known = new Map<string, number>();
let worker: Worker | null = null;

/** The home team's chance in the coming game. Null while it is being worked out. */
export function useHomeChance(league: League, next: ReturnType<typeof nextGameFor>, paused: boolean): number | null {
  const home = league.teams.find(t => t.teamId === next?.homeTeamId), away = league.teams.find(t => t.teamId === next?.awayTeamId);
  // What the game depends on: both teams as they stand, who is hurt, and the rules. Anything else leaves it alone.
  const key = useMemo(() => !next || !home || !away ? '' : JSON.stringify([next.key, league.season, league.settings.seed, sides(home), sides(away),
    Object.values(league.injuries ?? {}).filter(i => i.teamId === home.teamId || i.teamId === away.teamId).map(i => [i.playerId, i.gamesRemaining > 0]),
    league.settings.homeCourtAdvantage, league.settings.shootingVariance, league.settings.sandboxMode, league.settings.pacePreset]),
  [next, home, away, league.season, league.settings, league.injuries]);
  const [chance, setChance] = useState<{ key: string; home: number } | null>(null);
  const latest = useRef(next);
  useEffect(() => { latest.current = next; });
  useEffect(() => {
    if (!key || known.has(key) || paused) return;
    let live = true;
    const done = (value: number) => { if (known.size > 40) known.clear(); known.set(key, value); if (live) setChance({ key, home: value }); };
    const timer = setTimeout(() => {
      const input = latest.current?.input();
      if (!input) return;
      if (typeof Worker === 'undefined') { done(pregameHomeChance(input, 12)); return; }
      try {
        worker ??= new Worker(new URL('../workers/winChanceWorker.ts', import.meta.url), { type: 'module' });
        const mine = worker;
        const heard = (e: MessageEvent<{ id: string; home: number }>) => { if (e.data.id !== key) return; mine.removeEventListener('message', heard); done(e.data.home); };
        mine.addEventListener('message', heard);
        // Only what the engine reads: a player's past seasons stay here.
        const slim = <T extends typeof input.home>(side: T): T => ({ ...side, seasons: side.seasons.map(p => ({ ...p, careerHistory: undefined, historicalAwards: undefined, history: undefined, ...(p.real ? { real: { ...p.real, frames: [] } } : {}) })) });
        mine.postMessage({ id: key, input: { ...input, recordTargets50: undefined, home: slim(input.home), away: slim(input.away) } });
      } catch { done(pregameHomeChance(input, 12)); }
    }, 500);
    return () => { live = false; clearTimeout(timer); };
  }, [key, paused]);
  return key ? known.get(key) ?? (chance?.key === key ? chance.home : null) : null;
}
const sides = (t: LeagueTeam) => [t.teamId, Math.round(t.chemistry ?? 50), t.coach, t.rotationOrder, t.scoringOptions, t.business?.arena,
  t.seasons.map(p => [p.playerId, p.minutes, p.rotationRole, p.attributes.offense, p.attributes.defense, p.attributes.physical, p.attributes.mental])];

export function abbreviation(team: LeagueTeam | undefined, id: string): string {
  return team ? resolveTeamIdentity(team).abbreviation : id.slice(0, 3).toUpperCase();
}

interface Props {
  league: League; teamId: string; bracket: PlayoffBracket | null;
  /** A season is being played in the background: keep the last chance until it stops. */
  busy?: boolean;
  onOpenGame: (gameId: string) => void; onSchedule: () => void; onPlayoffs: () => void;
}

/** Under the header: your last games, newest on the right, and the next one with both teams' chance to win it. */
export function GamesStrip({ league, teamId, bracket, busy = false, onOpenGame, onSchedule, onPlayoffs }: Props) {
  const options = useFranchiseOptions();
  const games = useMemo(() => seasonGames(league, teamId, bracket, options.stripGames), [league, teamId, bracket, options.stripGames]);
  const next = useMemo(() => busy ? null : nextGameFor(league, teamId, bracket), [league, teamId, bracket, busy]);
  // God mode may have decided the next game already.
  const decided = next ? forcedWinner(league, next.homeTeamId, next.awayTeamId) : null;
  const worked = useHomeChance(league, next, busy || !!decided || !options.gamesStrip || !options.winChance);
  const chance = decided ? decided === 'home' ? 1 : 0 : worked;
  const row = useRef<HTMLOListElement>(null);
  const teams = useMemo(() => new Map(league.teams.map(t => [t.teamId, t])), [league.teams]);
  // Open on the newest game, and come back to it whenever a game is added.
  useEffect(() => { const el = row.current; if (el) el.scrollLeft = el.scrollWidth; }, [games.length, next?.key]);
  if (!options.gamesStrip || (!games.length && !next)) return null;
  const slide = (by: number) => row.current?.scrollBy({ left: by * row.current.clientWidth * .8, behavior: 'smooth' });
  const line = (id: string, value: string, strong: boolean) => { const t = teams.get(id); return <span className={`gs-line${strong ? ' strong' : ''}${id === teamId ? ' mine' : ''}`}>
    {t && <TeamLogo team={t} size={16} />}<b>{abbreviation(t, id)}</b><i>{value}</i></span>; };
  const label = (g: StripGame) => `${g.label ? `${g.label}: ` : ''}${teams.get(g.awayTeamId)?.name ?? g.awayTeamId} ${g.awayScore}, ${teams.get(g.homeTeamId)?.name ?? g.homeTeamId} ${g.homeScore}${g.overtime ? ' in overtime' : ''}. You ${g.won ? 'won' : 'lost'}. Open the ${g.gameId ? 'box score' : 'playoffs'}`;
  const pct = (value: number | null) => value == null ? options.winChance ? '···' : '' : `${Math.round(value * 100)}%`;
  const awayChance: number | null = chance == null ? null : 1 - Math.round(chance * 100) / 100;
  return <nav className="games-strip" aria-label="Your last games and the next one">
    <button className="gs-arrow" onClick={() => slide(-1)} aria-label="Earlier games">‹</button>
    <ol ref={row} tabIndex={0} aria-label="Games, oldest first">
      <li><button className="gs-all" onClick={onSchedule}>Full schedule</button></li>
      {games.map((g, i) => <li key={g.gameId ?? `p${i}`}>
        <button className={`gs-game ${g.won ? 'won' : 'lost'}`} aria-label={label(g)} title={g.label} onClick={() => g.gameId ? onOpenGame(g.gameId) : onPlayoffs()}>
          {line(g.awayTeamId, String(g.awayScore), g.awayScore > g.homeScore)}
          {line(g.homeTeamId, String(g.homeScore), g.homeScore > g.awayScore)}
          {g.overtime && <em>OT</em>}
        </button></li>)}
      {next && <li><button className="gs-game next" title={next.label} onClick={next.label === 'Next game' ? onSchedule : onPlayoffs}
        aria-label={`${next.label}: ${teams.get(next.awayTeamId)?.name ?? ''} at ${teams.get(next.homeTeamId)?.name ?? ''}. ${chance == null ? options.winChance ? 'Working out the win chance' : '' : `Your win chance is ${pct(next.homeTeamId === teamId ? chance : awayChance)}`}`}>
        {line(next.awayTeamId, pct(awayChance), (awayChance ?? 0) > .5)}
        {line(next.homeTeamId, pct(chance), (chance ?? 0) > .5)}
        <em>{decided ? 'DECIDED' : 'NEXT'}</em>
      </button></li>}
    </ol>
    <button className="gs-arrow" onClick={() => slide(1)} aria-label="Newer games">›</button>
  </nav>;
}
