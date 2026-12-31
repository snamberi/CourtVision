import { PixelIcon } from './PixelIcon';
import { usePhone } from '../phone/screen';
import { OPEN_PLAY } from '../phone/play';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { SeasonPhase } from '../simulation/league';
import type { RosterComplianceIssue } from '../simulation/rosterRequirements';
import { describeRosterIssue } from '../simulation/rosterRequirements';
import type { AutoPlayProgress, SeasonSimProgress } from '../workers/useBackgroundJobs';
import type { ProgressStore } from '../workers/progressStore';
import type { PlayoffBracket } from '../simulation/playoffs';

/** A week and a month advance by calendar days. */
const PRESETS = [
  { label: '1 Week', days: 7 },
  { label: '1 Month', days: 30 },
];

export interface PlayButtonProps {
  seasonPhase: SeasonPhase;
  rosterIssues: RosterComplianceIssue[];

  // --- regular season: games remaining for the schedule as a whole ---
  leagueUnplayedCount: number;
  /** Your team's games left (when you run a team): what the button counts down. */
  teamUnplayedCount?: number | null;
  tradeDeadlinePassed: boolean;
  onWatchNext?: () => void;
  /** Watch the controlled team's next game with live coaching (timeouts, subs, pace, defense). */
  onCoachNext?: () => void;
  onPlayAllStar?: () => void;
  onOpenAllStar?: () => void;
  autoAllStar?: boolean;
  onToggleAutoAllStar?: (on: boolean) => void;
  autoDeadline?: boolean;
  onToggleAutoDeadline?: (on: boolean) => void;
  /** Hands-off: All-Star, Deadline Day, press, injury and staff calls, the Year in Review and the owner's verdict all run themselves. */
  handsOff?: boolean;
  onToggleHandsOff?: (on: boolean) => void;
  /** Runs Deadline Day to the 3 PM deadline in one go. */
  onSkipDeadline?: () => void;
  /** Plays your team's next `count` games (with no team: `count` game days). */
  onSimulateGames: (count: number) => void;
  /** Plays the next `days` calendar days. */
  onSimulateDays: (days: number) => void;
  onSimulateToDeadline: () => void;
  /** The Deadline Day clock ("11:00 AM") while the day is under way. */
  deadlineClockLabel?: string | null;
  onOpenDeadline?: () => void;
  onOpenYearInReview?: () => void;
  onSimulateToDecision?: () => void;
  seasonSimJob: { running: boolean; progress: ProgressStore<SeasonSimProgress>; start: () => void; cancel: () => void; pause?: () => void };
  autoPlayJob: { running: boolean; progress: AutoPlayProgress | null; start: (years: number) => void; cancel: () => void };

  // --- phase transitions: each is a single automated step, replacing the old "Continue to X" buttons ---
  seasonComplete: boolean;
  onBeginPlayoffs: () => void;
  playoffBracket: PlayoffBracket | null;
  onSimulateEntirePlayoffs: () => void;
  /** Your own next postseason game, while you're still in it. */
  onPlayMyPlayoffGame?: { label: string; go: () => void };
  /** Plays one game in every series still going. */
  onPlayPlayoffGameDay?: () => void;
  onViewSeasonRecap: () => void;
  onContinueToDraft: () => void;
  draftPicksRemaining: number;
  hasUpcomingDraftPick: boolean;
  onSimToMyNextPick: () => void;
  onSimEntireDraftAndContinue: () => void;
  onContinueToResignWaive: () => void;
  onContinueToFreeAgency: () => void;
  freeAgencyDaysRemaining: number;
  onSkipFreeAgencyAndContinue: () => void;
  onStartRegularSeason: () => void;
}

/**
 * The single, fixed-position control for advancing the season. Replaces the old scattered set of
 * "Sim Week" / "Sim Month" / "Continue to Draft" / "Start Free Agency" / etc. buttons — clicking Play
 * always shows exactly the menu of things you can do *right now*, sized to the current phase, and
 * every phase transition it offers happens automatically (no separate "open"/"start" step needed).
 */
export function PlayButton(props: PlayButtonProps) {
  const {
    seasonPhase, rosterIssues,
    leagueUnplayedCount, tradeDeadlinePassed, onSimulateGames, onSimulateDays, onSimulateToDeadline, seasonSimJob, autoPlayJob,
    seasonComplete, onBeginPlayoffs, playoffBracket, onSimulateEntirePlayoffs, onViewSeasonRecap,
    onContinueToDraft, draftPicksRemaining, hasUpcomingDraftPick, onSimToMyNextPick, onSimEntireDraftAndContinue,
    onContinueToResignWaive, onContinueToFreeAgency, freeAgencyDaysRemaining, onSkipFreeAgencyAndContinue, onStartRegularSeason,
  } = props;

  const [open, setOpen] = useState(false);
  const simProgress = useSyncExternalStore(seasonSimJob.progress.subscribe, seasonSimJob.progress.get);
  const [customGames, setCustomGames] = useState(10);
  const [autoPlaySeasons, setAutoPlaySeasons] = useState(5);
  const phone = usePhone();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => { if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false); };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); }
    };
    rootRef.current?.querySelector<HTMLButtonElement>('.play-menu-close')?.focus();
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => { document.removeEventListener('mousedown', onOutside); document.removeEventListener('keydown', onEsc); };
  }, [open]);

  // On a phone, a page's own main button can open this menu.
  useEffect(() => {
    if (!phone) return;
    const show = () => setOpen(true);
    window.addEventListener(OPEN_PLAY, show);
    return () => window.removeEventListener(OPEN_PLAY, show);
  }, [phone]);

  const anyJobRunning = seasonSimJob.running || autoPlayJob.running;
  // Roster sizes never block games any more: AI coaches fix their own rosters, and yours may run short or long.
  const blocked = false;
  const rosterNote = seasonPhase === 'regular_season' && !seasonComplete && rosterIssues.length > 0;

  // Custom counts your team's games, so it's capped at those (the league total when you don't run a team).
  const customMax = Math.max(1, props.teamUnplayedCount || leagueUnplayedCount);
  const doAndClose = (fn: () => void) => { fn(); setOpen(false); };

  // What the button itself shows without opening the menu — a short label for the single most useful next step.
  let idleLabel = 'Play';
  if (blocked) idleLabel = 'Play';
  else if (seasonSimJob.running && simProgress) idleLabel = `Simulating… ${simProgress.pct}%`;
  else if (anyJobRunning) idleLabel = 'Simulating…';
  else if (seasonPhase === 'regular_season' && !seasonComplete) idleLabel = props.teamUnplayedCount === 0 ? 'Finish the season' : props.teamUnplayedCount != null ? `Play · ${props.teamUnplayedCount} game${props.teamUnplayedCount === 1 ? '' : 's'} left` : `Play (${leagueUnplayedCount} left)`;
  else if (seasonPhase === 'regular_season' && seasonComplete) idleLabel = 'Begin Playoffs';
  else if (seasonPhase === 'playoffs' && playoffBracket?.championTeamId) idleLabel = 'View Recap';
  else if (seasonPhase === 'playoffs') idleLabel = 'Play Playoffs';
  else if (seasonPhase === 'awards_recap') idleLabel = 'Continue to Draft';
  else if (seasonPhase === 'draft') idleLabel = 'Play Draft';
  else if (seasonPhase === 'resign_waive') idleLabel = 'Continue';
  else if (seasonPhase === 'free_agency') idleLabel = 'Play';
  else if (seasonPhase === 'preseason') idleLabel = 'Start Season';
  else if (seasonPhase === 'all_star') idleLabel = 'Play All-Star Weekend';
  // One word for the middle of the phone's bar.
  const shortLabel = seasonSimJob.running && simProgress ? `${simProgress.pct}%` : anyJobRunning ? 'Playing…' : ({ awards_recap: 'Draft', draft: 'Draft', resign_waive: 'Continue', preseason: 'Start' } as Partial<Record<SeasonPhase, string>>)[seasonPhase] ?? (seasonPhase === 'regular_season' && seasonComplete ? 'Playoffs' : 'Play');

  return (
    <div className="play-button-root" ref={rootRef}>
      {open && phone && <div className="ph-play-veil" onClick={() => setOpen(false)} />}
      {open && (
        <div className="play-menu" id="franchise-play" role="dialog" aria-label="Play">
          <div className="play-menu-header">
            <strong>Play</strong>
            <button className="play-menu-close" onClick={() => { setOpen(false); triggerRef.current?.focus(); }} aria-label="Close">×</button>
          </div>

          {rosterNote && (
            <div className="play-menu-note">
              <ul>{rosterIssues.map((i) => <li key={i.teamId}>{describeRosterIssue(i)}</li>)}</ul>
              <p className="hint-text">Games still play. AI teams keep 10–18 players on their own; your roster is up to you.</p>
            </div>
          )}

          {anyJobRunning && (
            <div className="play-menu-section">
              {seasonSimJob.running && (
                <>
                  <p>Simulating the season in the background{simProgress ? ` — ${simProgress.played}/${simProgress.total} games (${simProgress.pct}%)` : '…'}</p>
                  {simProgress && <progress aria-label="Season simulation progress" max={simProgress.total} value={simProgress.played} />}
                  {seasonSimJob.pause && <button onClick={seasonSimJob.pause}>Pause and save</button>}
                  <button onClick={seasonSimJob.cancel}>Cancel</button>
                </>
              )}
              {autoPlayJob.running && (
                <>
                  <p>Auto-playing multiple seasons{autoPlayJob.progress ? ` — season ${Math.min(autoPlayJob.progress.year + 1, autoPlayJob.progress.total)} of ${autoPlayJob.progress.total}` : '…'}</p>
                  <button onClick={autoPlayJob.cancel}>Cancel</button>
                </>
              )}
            </div>
          )}

          {!blocked && !anyJobRunning && seasonPhase === 'regular_season' && props.deadlineClockLabel && props.onOpenDeadline && (
            <div className="play-menu-section">
              <p>Trade Deadline Day · {props.deadlineClockLabel}. Playing on runs the clock to the 3 PM deadline.</p>
              <button className="primary" onClick={() => doAndClose(props.onOpenDeadline!)}>Open Deadline Day</button>
              {props.onSkipDeadline && <button onClick={() => doAndClose(props.onSkipDeadline!)}>Sim Deadline Day</button>}
            </div>
          )}

          {!blocked && !anyJobRunning && seasonPhase === 'regular_season' && !seasonComplete && (
            <div className="play-menu-section">
              <p className="hint-text">{props.teamUnplayedCount != null ? `${props.teamUnplayedCount} of your games left (${leagueUnplayedCount} around the league).` : `Generate up to ${leagueUnplayedCount} more games this season.`}</p>
              {props.onWatchNext && <button className="primary" disabled={leagueUnplayedCount === 0} onClick={() => doAndClose(props.onWatchNext!)}>Watch Next Game</button>}
              {props.onCoachNext && <button className="play-menu-secondary" disabled={leagueUnplayedCount === 0} onClick={() => doAndClose(props.onCoachNext!)}>Coach Next Game Live</button>}
              <button disabled={leagueUnplayedCount === 0} onClick={() => doAndClose(() => onSimulateGames(1))}>Next Game</button>
              <details className="play-menu-more"><summary>Simulate more games</summary>
              <div className="play-menu-presets">
                {PRESETS.map((p) => (
                  <button key={p.label} disabled={leagueUnplayedCount === 0} onClick={() => doAndClose(() => onSimulateDays(p.days))}>
                    {p.label}
                  </button>
                ))}
                {props.onSimulateToDecision && <button onClick={() => doAndClose(props.onSimulateToDecision!)}>Sim to next decision</button>}
                {!tradeDeadlinePassed && (
                  <button disabled={leagueUnplayedCount === 0} onClick={() => doAndClose(onSimulateToDeadline)}>To Trade Deadline</button>
                )}
                <button disabled={leagueUnplayedCount === 0} onClick={() => doAndClose(() => seasonSimJob.start())}>Rest of Season</button>
              </div>
              <label className="play-menu-custom">
                Custom:
                <input
                  type="number" min={1} max={customMax} value={customGames}
                  onChange={(e) => setCustomGames(Math.max(1, Math.min(customMax, Number(e.target.value) || 1)))}
                />
                games
                <button disabled={leagueUnplayedCount === 0} onClick={() => doAndClose(() => onSimulateGames(customGames))}>Go</button>
              </label>
              <label className="play-menu-custom">
                Auto Play:
                <input type="number" min={1} max={50} value={autoPlaySeasons} onChange={(e) => setAutoPlaySeasons(Math.max(1, Math.min(50, Number(e.target.value) || 1)))} />
                season{autoPlaySeasons === 1 ? '' : 's'}
                <button onClick={() => doAndClose(() => autoPlayJob.start(autoPlaySeasons))}>Go</button>
              </label>
              </details>
            </div>
          )}

          {!anyJobRunning && seasonPhase === 'all_star' && (
            <div className="play-menu-section">
              <p>All-Star Weekend: the regular season resumes once it's played.</p>
              {props.onPlayAllStar && <button className="primary" onClick={() => doAndClose(props.onPlayAllStar!)}>Sim All-Star Weekend</button>}
              {props.onOpenAllStar && <button onClick={() => doAndClose(props.onOpenAllStar!)}>Open All-Star Central</button>}
            </div>
          )}

          {!blocked && !anyJobRunning && seasonPhase !== 'regular_season' && (
            <div className="play-menu-section">
              <label className="play-menu-custom">
                Auto Play:
                <input type="number" min={1} max={50} value={autoPlaySeasons} onChange={(e) => setAutoPlaySeasons(Math.max(1, Math.min(50, Number(e.target.value) || 1)))} />
                season{autoPlaySeasons === 1 ? '' : 's'}
                <button onClick={() => doAndClose(() => autoPlayJob.start(autoPlaySeasons))}>Go</button>
              </label>
              <p className="hint-text">Finishes this season for you ({seasonPhase === 'playoffs' ? 'playoffs, ' : ''}draft, free agency and all), then plays on{autoPlaySeasons > 1 ? ` for ${autoPlaySeasons - 1} more` : ' to next opening night'}.</p>
            </div>
          )}

          {!anyJobRunning && (props.onToggleHandsOff || props.onToggleAutoAllStar || props.onToggleAutoDeadline) && (
            <details className="play-menu-more"><summary>Automation settings</summary>
          {props.onToggleHandsOff && (
            <label className="play-menu-custom play-menu-toggle"><input type="checkbox" checked={!!props.handsOff} onChange={e => props.onToggleHandsOff!(e.target.checked)} /> Hands-off: handle everything for me (All-Star, Deadline Day, press, injuries, staff calls, recaps)</label>
          )}
          {!props.handsOff && (seasonPhase === 'regular_season' || seasonPhase === 'all_star') && props.onToggleAutoAllStar && (
            <label className="play-menu-custom play-menu-toggle"><input type="checkbox" checked={!!props.autoAllStar} onChange={e => props.onToggleAutoAllStar!(e.target.checked)} /> Auto-play All-Star Weekend when the break arrives</label>
          )}
          {!props.handsOff && seasonPhase === 'regular_season' && props.onToggleAutoDeadline && (
            <label className="play-menu-custom play-menu-toggle"><input type="checkbox" checked={!!props.autoDeadline} onChange={e => props.onToggleAutoDeadline!(e.target.checked)} /> Auto-sim Trade Deadline Day when it arrives</label>
          )}
            </details>
          )}

          {!blocked && !anyJobRunning && seasonPhase === 'regular_season' && seasonComplete && (
            <div className="play-menu-section">
              <p>Regular season complete.</p>
              <button className="primary" onClick={() => doAndClose(onBeginPlayoffs)}>Begin Playoffs</button>
            </div>
          )}

          {!blocked && !anyJobRunning && seasonPhase === 'playoffs' && (
            <div className="play-menu-section">
              {playoffBracket?.championTeamId ? (
                <button className="primary" onClick={() => doAndClose(onViewSeasonRecap)}>View Season Recap</button>
              ) : (
                <>
                  {props.onPlayMyPlayoffGame && <button className="primary" onClick={() => doAndClose(props.onPlayMyPlayoffGame!.go)}>{props.onPlayMyPlayoffGame.label}</button>}
                  {props.onPlayPlayoffGameDay && <button onClick={() => doAndClose(props.onPlayPlayoffGameDay!)}>Play 1 Game (every series)</button>}
                  <button className={props.onPlayMyPlayoffGame ? '' : 'primary'} onClick={() => doAndClose(onSimulateEntirePlayoffs)}>Simulate Entire Playoffs</button>
                </>
              )}
            </div>
          )}

          {!blocked && seasonPhase === 'awards_recap' && (
            <div className="play-menu-section">
              <p>The season is over: the Year in Review and the awards are ready.</p>
              {props.onOpenYearInReview && <button onClick={() => doAndClose(props.onOpenYearInReview!)}>Watch the Year in Review</button>}
              <button className="primary" onClick={() => doAndClose(onContinueToDraft)}>Continue to Draft</button>
            </div>
          )}

          {!blocked && seasonPhase === 'draft' && (
            <div className="play-menu-section">
              {draftPicksRemaining > 0 ? (
                <>
                  {hasUpcomingDraftPick && <button onClick={() => doAndClose(onSimToMyNextPick)}>Sim to My Next Pick</button>}
                  <button className="primary" onClick={() => doAndClose(onSimEntireDraftAndContinue)}>Sim Entire Draft</button>
                </>
              ) : (
                <button className="primary" onClick={() => doAndClose(onContinueToResignWaive)}>Continue to Resign/Waive</button>
              )}
            </div>
          )}

          {!blocked && seasonPhase === 'resign_waive' && (
            <div className="play-menu-section">
              <p className="hint-text">Review your roster on the Resign/Waive page, then continue when ready.</p>
              <button className="primary" onClick={() => doAndClose(onContinueToFreeAgency)}>Continue to Free Agency</button>
            </div>
          )}

          {!blocked && seasonPhase === 'free_agency' && (
            <div className="play-menu-section">
              <p className="hint-text">
                {freeAgencyDaysRemaining > 0
                  ? `${freeAgencyDaysRemaining} day${freeAgencyDaysRemaining === 1 ? '' : 's'} left in free agency.`
                  : 'Free agency has run its course.'}
              </p>
              <button className="primary" onClick={() => doAndClose(onSkipFreeAgencyAndContinue)}>
                {freeAgencyDaysRemaining > 0 ? 'Skip Free Agency & Continue' : 'Continue to Preseason'}
              </button>
            </div>
          )}

          {!blocked && seasonPhase === 'preseason' && (
            <div className="play-menu-section">
              <button className="primary" onClick={() => doAndClose(onStartRegularSeason)}>Start Regular Season</button>
            </div>
          )}
        </div>
      )}

      <button
        ref={triggerRef}
        className={`play-button-fixed ${blocked ? 'blocked' : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? 'franchise-play' : undefined}
        onClick={() => setOpen((v) => !v)}
        aria-label={phone ? idleLabel : undefined}
        title={blocked ? 'Roster requirements not met — click for details' : 'Advance the season'}
      >
        <PixelIcon name={blocked ? "warning" : "play"} /> {phone ? <span>{shortLabel}</span> : idleLabel}
      </button>
    </div>
  );
}
