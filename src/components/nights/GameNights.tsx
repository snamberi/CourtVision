import { useEffect, useRef, useState, type RefObject } from 'react';
import type { League } from '../../simulation/league';
import { playedKeys, spanBetween, type Night, type Span } from '../../simulation/gameNights';
import type { PlayoffBracket } from '../../simulation/playoffs';
import { useFranchiseOptions } from '../../lib/franchiseOptions';
import { GameNight } from './GameNight';

interface Props {
  league: League; bracket: PlayoffBracket | null; saveId: string | null; teamId: string;
  /** Games are being played in the background: one summary comes when they stop. */
  busy: boolean;
  /** Set just before a game the player is about to watch: its score stays a secret. */
  quiet: RefObject<boolean>;
  /** True while a result is on screen, so the title celebration waits its turn. */
  open: RefObject<boolean>;
  /** A watched game that just ended (its id): its result comes up as well. */
  ended?: string | null;
  next?: { label: string; go: () => void };
  onBox: (night: Night) => void; onWatch: (night: Night, possession: number) => void; onSelectPlayer: (id: string) => void; onFix?: (tab: 'coaching' | 'yourTeam' | 'medical' | 'trade') => void; onClosed: () => void;
}

/** Watches the league and shows what your newest games came to: one game's night, or one summary for a whole stretch. */
/** First results already shown: opening the league again does not bring one back. */
const shownEnds = new Set<string>();

export function GameNights({ league, bracket, saveId, teamId, busy, quiet, open, ended, next, onBox, onWatch, onSelectPlayer, onFix, onClosed }: Props) {
  const { gameNights } = useFranchiseOptions();
  const seen = useRef<{ league: League; bracket: PlayoffBracket | null; saveId: string | null; teamId: string; keys: Set<string> } | null>(null);
  const [shown, setShown] = useState<{ id: string; span: Span } | null>(null);
  useEffect(() => {
    if (busy) return;
    const was = seen.current;
    if (was && was.league === league && was.bracket === bracket && was.teamId === teamId) return;
    const keys = playedKeys(league, bracket, teamId), same = !!was && was.saveId === saveId && was.teamId === teamId && was.league.season === league.season;
    const news = same && [...keys].some(k => !was.keys.has(k));
    // Nothing of yours was played: keep the older look, so what a stretch adds up to is still measured from its start.
    if (same && !news) return;
    const span = news && !quiet.current && gameNights ? spanBetween(was, { league, bracket }, teamId, was.keys) : null;
    seen.current = { league, bracket, saveId, teamId, keys };
    if (news || !same) quiet.current = false; // a first look has nothing to keep quiet about any more
    if (!span) return;
    open.current = true;
    setShown({ id: span.nights.at(-1)!.key, span });
  }, [league, bracket, saveId, teamId, busy, gameNights, quiet, open]);
  useEffect(() => {
    if (!ended || shownEnds.has(`${saveId}:${ended}`)) return;
    const others = playedKeys(league, bracket, teamId);
    if (!others.delete(ended)) return;
    const span = spanBetween({ league, bracket }, { league, bracket }, teamId, others);
    if (span) { shownEnds.add(`${saveId}:${ended}`); open.current = true; setShown({ id: ended, span }); }
  }, [ended]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { open.current = false; }, [open]);
  if (!shown) return null;
  const close = () => { open.current = false; setShown(null); onClosed(); };
  return <GameNight key={shown.id} league={league} teamId={teamId} span={shown.span} next={next && { ...next, go: () => { close(); next.go(); } }}
    onBox={n => { close(); onBox(n); }} onWatch={(n, p) => { close(); onWatch(n, p); }} onSelectPlayer={id => { close(); onSelectPlayer(id); }} onFix={onFix && (tab => { close(); onFix(tab); })} onClose={close} />;
}
