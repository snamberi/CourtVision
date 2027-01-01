import { Tip } from './page/Tip';
import { OfficeArt } from './OfficeDisplay';
import { useScreenRecall } from '../navigation/screenRecall';
import { Fragment, useMemo, useState } from 'react';
import type { League } from '../simulation/league';
import type { DraftProspect, GMLeagueExtras } from '../simulation/gm';
import { calculateOverall, displayOverall, displayRatingRange } from '../simulation/engine/overall';
import { primaryPosition } from '../simulation/teamStatus';
import { combineResults, perceivedPotential, scoutingAccuracy, scoutingLevel, scoutingReport, toggleWorkout, workoutSlots, workoutsFor, drillsFor, COMBINE_TESTS, type CombineResults } from '../simulation/scouting';
import { CombineDrills } from './CombineDrills';
import { PlayerNameTag } from './PlayerAvatar';
import { TeamLink } from './TeamLink';
import { classHonors, collegeSeason, collegeSeasonToDate, type CollegeSeason } from '../simulation/collegeSeason';
import { mockDraft, draftRumors, seasonProgress } from '../simulation/draftSeason';
import { assignScout, scoutDept, prospectRegion, EYE_LABEL, scoutVerdict } from '../simulation/scoutDept';
import { draftQueueFor } from '../simulation/draftQueue';

const ftIn = (inches: number) => `${Math.floor(inches / 12)}′ ${(inches % 12).toFixed(inches % 1 ? 2 : 0).replace(/\.?0+$/, '')}″`;
type View = 'board' | 'scouts' | 'college' | 'mock' | 'rumors' | 'combine' | 'drills' | 'workouts';
type CombineKey = keyof CombineResults;
const COMBINE_COLS: { key: CombineKey; label: string; fmt: (v: number) => string; lowerIsBetter?: boolean }[] = [
  { key: 'heightNoShoes', label: 'Ht (no shoes)', fmt: ftIn }, { key: 'wingspan', label: 'Wingspan', fmt: ftIn },
  { key: 'standingReach', label: 'Reach', fmt: ftIn }, { key: 'weight', label: 'Wt', fmt: v => `${v}` },
  { key: 'maxVertical', label: 'Max vert', fmt: v => `${v.toFixed(1)}″` }, { key: 'standingVertical', label: 'Standing vert', fmt: v => `${v.toFixed(1)}″` },
  { key: 'laneAgility', label: 'Lane agility', fmt: v => `${v.toFixed(2)}s`, lowerIsBetter: true }, { key: 'sprint', label: '¾ sprint', fmt: v => `${v.toFixed(2)}s`, lowerIsBetter: true },
  { key: 'benchReps', label: 'Bench', fmt: v => `${v}` },
];

interface Props {
  league: League; extras: GMLeagueExtras; controlledTeamId: string | null; myTurn: boolean;
  recallKey?: string;
  onDraft: (prospectId: string) => void; onChange: (league: League, extras: GMLeagueExtras) => void; onSelectPlayer: (id: string) => void;
}

/** The draft board as the user's front office sees it: fogged potential ranges, combine numbers and workouts. */
export function ScoutingBoard({ league, extras, controlledTeamId, myTurn, onDraft, onChange, onSelectPlayer: openProfile, recallKey }: Props) {
  const recall = useScreenRecall<{ view: View; open: string | null; sort: { key: CombineKey; dir: 1 | -1 } }>(recallKey);
  const [view, setView] = useState<View>(recall.previous?.view ?? 'board');
  const [open, setOpen] = useState<string | null>(recall.previous?.open ?? null);
  const [sort, setSort] = useState<{ key: CombineKey; dir: 1 | -1 }>(recall.previous?.sort ?? { key: 'maxVertical', dir: -1 });
  const onSelectPlayer = (id: string) => { recall.remember({ view, open, sort }); openProfile(id); };
  const [note, setNote] = useState<string | null>(null);
  const team = controlledTeamId;
  const queue = team && league.teams.some(t => t.teamId === team) ? draftQueueFor(league, extras, team) : null;
  const updateQueue = (ids: string[], useOnSim: boolean) => {
    if (!team || !queue) return;
    onChange(league, { ...extras, draftQueue: { ...extras.draftQueue, [team]: { ...queue, ids, useOnSim } } });
  };
  const moveQueued = (index: number, offset: number) => {
    if (!queue) return;
    const ids = [...queue.ids];
    [ids[index], ids[index + offset]] = [ids[index + offset], ids[index]];
    updateQueue(ids, queue.useOnSim);
  };
  const workouts = workoutsFor(extras, team);
  const slots = workoutSlots(league, team);
  const level = scoutingLevel(league, team), accuracy = scoutingAccuracy(league, team);
  const board = useMemo(() => extras.draftClass.map(p => ({ p, report: scoutingReport(p, league, extras, team), ovr: calculateOverall(p.trueSeason), combine: combineResults(p.trueSeason) }))
    .sort((a, b) => (perceivedPotential(b.p, league, extras, team) * 0.65 + b.ovr * 0.35) - (perceivedPotential(a.p, league, extras, team) * 0.65 + a.ovr * 0.35) || a.p.playerId.localeCompare(b.p.playerId)), [league, extras, team]);
  const best = useMemo(() => {
    const out = {} as Record<CombineKey, number>;
    for (const c of COMBINE_COLS) { const vals = board.map(b => b.combine[c.key]); out[c.key] = vals.length ? (c.lowerIsBetter ? Math.min(...vals) : Math.max(...vals)) : NaN; }
    return out;
  }, [board]);
  const invite = (p: DraftProspect) => {
    if (!team) return;
    const r = toggleWorkout(league, extras, team, p.playerId);
    setNote(r.error ?? null);
    if (!r.error) onChange(league, r.extras);
  };
  const progress = seasonProgress(league);
  const college = useMemo(() => new Map(extras.draftClass.map(p => [p.playerId, collegeSeasonToDate(collegeSeason(p.trueSeason), progress)])), [extras.draftClass, progress]);
  const honors = useMemo(() => progress >= 1 ? classHonors(extras.draftClass) : new Map<string, string[]>(), [extras.draftClass, progress]);
  const mock = useMemo(() => view === 'mock' ? mockDraft(league, extras) : [], [view, league, extras]);
  const rumors = useMemo(() => view === 'rumors' ? draftRumors(league, extras) : [], [view, league, extras]);
  const teamName = (id: string) => league.teams.find(t => t.teamId === id)?.name ?? id;
  const rows = view === 'workouts' ? board.filter(b => workouts.includes(b.p.playerId)) : board;
  const combineRows = [...board].sort((a, b) => (a.combine[sort.key] - b.combine[sort.key]) * sort.dir);

  return <section className="scouting-board" aria-label="Scouting board">
    <header className="scouting-head"><OfficeArt name="mini-guess" />
      <div><span className="section-label">SCOUTING DEPARTMENT</span><h4>Big board · {extras.draftClass.length} prospects</h4></div>
      <div className="scouting-meters">
        <span title="Set in Finances → expense levels">Budget <b>{Math.round(level)}</b></span>
        <span title="How far your read on potential can be off">Read ±<b>{Math.round(3 + (1 - accuracy) * 22)}</b> POT</span>
        {team && <span>Workouts <b>{workouts.length}/{slots}</b></span>}
      </div>
    </header>
    <details className="franchise-disclosure"><summary>Scouting coverage</summary>
      <p>{board.length} prospects on the board · {workouts.length} private workouts</p>
      <ul>{[...new Set(board.map(row => row.report.confidence))].map(confidence => <li key={confidence}>{confidence} · {board.filter(row => row.report.confidence === confidence).length} prospects</li>)}</ul>
    </details>
    <Tip>Potential shows as your scouts' range. A bigger scouting budget narrows it and adds workout slots; a workout nearly removes the guesswork and reveals character. Other front offices draft from their own reads.</Tip>
    <div className="stats-view-toggle" role="tablist" aria-label="Scouting views">
      {(['board', ...(team ? ['scouts' as View] : []), 'college', 'mock', 'rumors', 'combine', ...(team ? ['drills' as View] : []), 'workouts'] as View[]).map(v => <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>{v === 'board' ? 'Big Board' : v === 'scouts' ? 'Scouts' : v === 'college' ? 'College Stats' : v === 'mock' ? 'Mock Draft' : v === 'rumors' ? 'Rumour Mill' : v === 'combine' ? 'Draft Combine' : v === 'drills' ? `Combine Drills (${Object.keys(drillsFor(extras, team)).length}/${COMBINE_TESTS})` : `Workouts (${workouts.length})`}</button>)}
    </div>
    {note && <p className="hint-text" role="status">{note}</p>}
    {view === 'board' && queue && <details className="franchise-disclosure">
      <summary>Draft queue ({queue.ids.length})</summary>
      <label><input type="checkbox" checked={queue.useOnSim} onChange={event => updateQueue(queue.ids, event.target.checked)} /> Pick my highest available prospect when simulating</label>
      {queue.ids.length > 0 ? <ol>{queue.ids.map((id, index) => {
        const taken = extras.draftPicksMade?.find(pick => pick.playerId === id);
        return <li key={id}>
          {id}{taken ? ` · Taken #${taken.pickNumber + 1} by ${teamName(taken.teamId)}` : !board.some(row => row.p.playerId === id) ? ' · Unavailable' : ''}
          <button type="button" aria-label={`Move ${id} higher`} disabled={index === 0} onClick={() => moveQueued(index, -1)}>↑</button>
          <button type="button" aria-label={`Move ${id} lower`} disabled={index === queue.ids.length - 1} onClick={() => moveQueued(index, 1)}>↓</button>
          <button type="button" onClick={() => updateQueue(queue.ids.filter(player => player !== id), queue.useOnSim)}>Remove</button>
        </li>;
      })}</ol> : <p>Add prospects from the Big Board.</p>}
    </details>}

    {view === 'drills' && team ? <CombineDrills league={league} extras={extras} teamId={team} board={board} onChange={onChange} onSelectPlayer={onSelectPlayer} />
      : view === 'scouts' && team ? <ScoutsPanel league={league} extras={extras} team={team} board={board} onChange={onChange} onSelectPlayer={onSelectPlayer} />
      : view === 'college' ? <CollegeTable board={board} college={college} honors={honors} progress={progress} onSelectPlayer={onSelectPlayer} />
      : view === 'rumors' ? <div className="rumor-mill">
        <ul>{rumors.map(r => <li key={r.pick} className={`rumor ${r.source === 'Smokescreen?' ? 'smoke' : ''} ${r.teamId === team ? 'mine' : ''}`}>
          <span className="rumor-pick">#{r.pick}</span>
          <span className="rumor-body"><small>{r.source.toUpperCase()}</small><span>{r.text}</span>
            <button className="prospect-name" onClick={() => onSelectPlayer(r.prospectId)}><PlayerNameTag playerId={r.prospectId} size={20} /></button></span>
        </li>)}</ul>
        <Tip>Front-office sources are usually right; agents push their own players; rival scouts guess; and some teams leak smokescreens on purpose. The real draft is decided by each team's private board.</Tip>
      </div>
      : view === 'mock' ? <div className="finances-table-wrap"><table className="db-table mock-draft-table">
        <thead><tr><th>Pick</th><th>Team</th><th>Player</th><th>Pos</th><th>School / club</th><th>Why</th><th>Slot salary</th></tr></thead>
        <tbody>{mock.map(m => <tr key={m.pick} className={m.teamId === team ? 'current-season-row' : undefined}>
          <td>{m.pick <= league.teams.length ? `R1 · #${m.pick}` : `R2 · #${m.pick - league.teams.length}`}</td>
          <td><TeamLink name={teamName(m.teamId)} /></td>
          <td><button className="prospect-name" onClick={() => onSelectPlayer(m.prospectId)}><PlayerNameTag playerId={m.prospectId} size={22} /></button></td>
          <td>{m.position}</td><td>{m.school}</td><td className="hint-text">{m.note}</td><td>${(m.salary / 1e6).toFixed(2)}M</td>
        </tr>)}</tbody>
      </table><p className="hint-text">{league.seasonPhase === 'draft' ? 'Remaining picks in the real order.' : 'Order if the season ended today, without lottery luck.'} A consensus mock from public scouting and each team's thinnest position; every front office drafts from its own private reads, so expect surprises. Your picks are highlighted.</p></div>
      : view !== 'combine' && view !== 'drills' ? <div className="finances-table-wrap"><table className="db-table scouting-table">
      <thead><tr><th>#</th><th>Player</th><th>Pos</th><th>Age</th><th>OVR</th><th>POT (scouted)</th><th>Read</th><th title="Looks your scouts have filed on him">Looks</th><th>Best tool</th><th>Flags</th><th></th><th></th></tr></thead>
      <tbody>{rows.map((b, i) => {
        const { p, report: r } = b, isOpen = open === p.playerId, worked = workouts.includes(p.playerId);
        const topGrade = Object.entries(r.grades).sort((x, y) => gradeRank(y[1]) - gradeRank(x[1]))[0];
        return <Fragment key={p.playerId}>
          <tr className={isOpen ? 'scouting-row-open' : ''}>
            <td>{view === 'board' ? i + 1 : board.indexOf(b) + 1}</td>
            <td><button className="prospect-name" onClick={() => onSelectPlayer(p.playerId)}><PlayerNameTag playerId={p.playerId} size={24} /></button></td>
            <td>{primaryPosition(p.trueSeason)}</td><td>{p.trueSeason.age}</td><td>{displayOverall(p.trueSeason)}</td>
            <td className="scouting-pot"><PotBar low={r.potLow} high={r.potHigh} />{displayRatingRange(r.potLow, r.potHigh)}</td>
            <td><span className={`scout-conf scout-conf-${r.confidence.toLowerCase()}`}>{r.confidence}</span></td>
            <td>{r.looks >= 0.5 ? r.looks.toFixed(1) : '—'}</td>
            <td>{topGrade ? `${topGrade[0]} ${topGrade[1]}` : '—'}</td>
            <td className="scouting-flags">{r.flags.length ? r.flags.map(f => <span key={f} title={f} className={f.startsWith('Medical') || f.startsWith('Interview') || f.startsWith('Raw') ? 'flag-risk' : 'flag-good'}>{f.startsWith('Medical') ? '✚' : f.startsWith('Interview') ? '?' : f.startsWith('Raw') ? '◆' : f.startsWith('Older') ? '⌛' : '★'}</span>) : '—'}</td>
            <td className="scouting-actions">
              <button onClick={() => setOpen(isOpen ? null : p.playerId)} aria-expanded={isOpen}>{isOpen ? 'Close' : 'Report'}</button>
              {team && <button className={worked ? 'active' : ''} aria-pressed={worked} onClick={() => invite(p)} disabled={!worked && workouts.length >= slots}>{worked ? 'Worked out' : 'Invite'}</button>}
              {view === 'board' && queue && <button type="button" aria-pressed={queue.ids.includes(p.playerId)} onClick={() =>
                updateQueue(queue.ids.includes(p.playerId) ? queue.ids.filter(id => id !== p.playerId) : [...queue.ids, p.playerId], queue.useOnSim)}>Queue</button>}
            </td>
            <td><button disabled={!myTurn} onClick={() => onDraft(p.playerId)}>Draft</button></td>
          </tr>
          {isOpen && <tr className="scouting-report-row"><td colSpan={12}><ReportCard b={b} season={college.get(p.playerId)} honors={honors.get(p.playerId)} /></td></tr>}
        </Fragment>;
      })}</tbody>
    </table>{rows.length === 0 && <p className="empty-state">{view === 'workouts' ? 'No workouts scheduled. Invite prospects from the Big Board.' : 'No prospects remaining.'}</p>}</div>
      : <div className="finances-table-wrap"><table className="db-table combine-table">
        <thead><tr><th>Player</th><th>Pos</th>{COMBINE_COLS.map(c => <th key={c.key} aria-sort={sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
          <button className="th-sort" onClick={() => setSort(s => ({ key: c.key, dir: s.key === c.key ? (s.dir === 1 ? -1 : 1) : (c.lowerIsBetter ? 1 : -1) }))}>{c.label}{sort.key === c.key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</button></th>)}</tr></thead>
        <tbody>{combineRows.map(b => <tr key={b.p.playerId}>
          <td><button className="prospect-name" onClick={() => onSelectPlayer(b.p.playerId)}><PlayerNameTag playerId={b.p.playerId} size={22} /></button></td><td>{primaryPosition(b.p.trueSeason)}</td>
          {COMBINE_COLS.map(c => <td key={c.key} className={b.combine[c.key] === best[c.key] ? 'prospect-best' : ''}>{c.fmt(b.combine[c.key])}</td>)}
        </tr>)}</tbody>
      </table><p className="hint-text">Combine results are public. The best mark in each drill is highlighted.</p></div>}
  </section>;
}

const GRADES = ['F', 'D', 'D+', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+'];
const gradeRank = (g: string) => GRADES.indexOf(g);

function PotBar({ low, high }: { low: number; high: number }) {
  const x = (v: number) => Math.max(0, Math.min(100, (v - 40) / 59 * 100));
  return <span className="pot-bar" aria-hidden="true"><span style={{ left: `${x(low)}%`, width: `${Math.max(3, x(high) - x(low))}%` }} /></span>;
}

function ReportCard({ b, season, honors }: { b: { p: DraftProspect; report: ReturnType<typeof scoutingReport>; combine: CombineResults }; season?: CollegeSeason; honors?: string[] }) {
  const { report: r, combine: c, p } = b;
  return <div className="scouting-report">
    <div className="scouting-report-grades">
      {Object.entries(r.grades).map(([k, g]) => <div key={k} className={`grade-chip grade-${g[0]}`}><small>{k}</small><b>{g}</b></div>)}
    </div>
    <div className="scouting-report-text">
      <p><b>Projects as:</b> {p.trueSeason.archetypeLabel ?? primaryPosition(p.trueSeason)} · potential {displayRatingRange(r.potLow, r.potHigh)} ({r.confidence === 'Workout' ? 'seen in a private workout' : `${r.confidence.toLowerCase()} confidence`})</p>
      <p><b>Scouts' verdict:</b> "{scoutVerdict(r.potMid)}"{r.looks >= 0.5 ? ` (${r.looks.toFixed(1)} looks)` : ' (no scout has seen him in person)'}</p>
      <p className="scout-plus">+ {r.strengths.join(' · ')}</p>
      <p className="scout-minus">− {r.weaknesses.join(' · ')}</p>
      {r.flags.length > 0 && <p className="scout-flags">{r.flags.join(' · ')}</p>}
      {season && <p className="scout-college"><b>{season.team}{p.trueSeason.schoolRun?.me ? ', coached by you' : ''}</b> ({season.level === 'college' ? `${season.year}, ${season.circuit}` : season.circuit}): {season.gp ? `${season.ppg} PTS · ${season.rpg} REB · ${season.apg} AST · ${pct(season.fgPct)} FG · ${pct(season.tpPct)} 3P in ${season.gp} games` : 'season not started'}{honors?.length ? ` · ${honors.join(', ')}` : ''}</p>}
      <p className="hint-text">Combine: {ftIn(c.heightNoShoes)} without shoes · {ftIn(c.wingspan)} wingspan · {c.maxVertical.toFixed(1)}″ max vertical · {c.laneAgility.toFixed(2)}s lane agility</p>
    </div>
  </div>;
}

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

type CollegeKey = 'gp' | 'mpg' | 'ppg' | 'rpg' | 'apg' | 'spg' | 'bpg' | 'fgPct' | 'tpPct' | 'ftPct';
const COLLEGE_COLS: { key: CollegeKey; label: string; fmt: (v: number) => string }[] = [
  { key: 'gp', label: 'GP', fmt: v => `${v}` }, { key: 'mpg', label: 'MIN', fmt: v => v.toFixed(1) }, { key: 'ppg', label: 'PTS', fmt: v => v.toFixed(1) },
  { key: 'rpg', label: 'REB', fmt: v => v.toFixed(1) }, { key: 'apg', label: 'AST', fmt: v => v.toFixed(1) }, { key: 'spg', label: 'STL', fmt: v => v.toFixed(1) },
  { key: 'bpg', label: 'BLK', fmt: v => v.toFixed(1) }, { key: 'fgPct', label: 'FG%', fmt: pct }, { key: 'tpPct', label: '3P%', fmt: pct }, { key: 'ftPct', label: 'FT%', fmt: pct },
];

/** Every prospect's pre-draft season, sortable. Games played follow the league calendar. */
function CollegeTable({ board, college, honors, progress, onSelectPlayer }: {
  board: { p: DraftProspect }[]; college: Map<string, CollegeSeason>; honors: Map<string, string[]>; progress: number; onSelectPlayer: (id: string) => void;
}) {
  const [sort, setSort] = useState<{ key: CollegeKey; dir: 1 | -1 }>({ key: 'ppg', dir: -1 });
  const rows = board.map(b => ({ p: b.p, s: college.get(b.p.playerId)! })).filter(r => r.s)
    .sort((a, b) => (a.s[sort.key] - b.s[sort.key]) * sort.dir || a.p.playerId.localeCompare(b.p.playerId));
  const started = rows.some(r => r.s.gp > 0);
  return <div className="finances-table-wrap"><table className="db-table college-table">
    <thead><tr><th>Player</th><th>School / club</th><th>Yr</th>{COLLEGE_COLS.map(c => <th key={c.key} aria-sort={sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button className="th-sort" onClick={() => setSort(s => ({ key: c.key, dir: s.key === c.key ? (s.dir === 1 ? -1 : 1) : -1 }))}>{c.label}{sort.key === c.key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</button></th>)}<th>Honors</th></tr></thead>
    <tbody>{rows.map(({ p, s }) => <tr key={p.playerId}>
      <td><button className="prospect-name" onClick={() => onSelectPlayer(p.playerId)}><PlayerNameTag playerId={p.playerId} size={22} /></button></td>
      <td>{s.team}<small className="hint-text"> · {p.trueSeason.schoolRun?.me ? 'coached by you' : s.circuit}</small></td><td>{s.level === 'college' ? s.year.slice(0, 2) : 'Pro'}</td>
      {COLLEGE_COLS.map(c => <td key={c.key}>{s.gp ? c.fmt(s[c.key]) : '—'}</td>)}
      <td className="hint-text">{honors.get(p.playerId)?.join(', ') ?? ''}</td>
    </tr>)}</tbody>
  </table><p className="hint-text">{!started ? 'The college season tips off with yours: lines fill in as your season is played.' : progress < 1 ? `College seasons are ${Math.round(progress * 100)}% complete, in step with yours. Honors are voted when they finish.` : 'Final college and overseas lines. Box scores flatter some prospects and hide others; pro players overseas post smaller numbers against grown men.'}</p></div>;
}

/** Your scouts: send each one to watch a prospect; looks pile up as your season is played. */
function ScoutsPanel({ league, extras, team, board, onChange, onSelectPlayer }: {
  league: League; extras: GMLeagueExtras; team: string; board: { p: DraftProspect; report: ReturnType<typeof scoutingReport> }[];
  onChange: (league: League, extras: GMLeagueExtras) => void; onSelectPlayer: (id: string) => void;
}) {
  const dept = scoutDept(league, extras, team);
  const offseason = league.schedule.length > 0 && league.schedule.every(g => g.played);
  const needs = {
    rim: { label: 'Rim protection', grade: 'Defense' }, shooting: { label: 'Shooting', grade: 'Shooting' },
    passing: { label: 'Playmaking', grade: 'Playmaking' }, rebounding: { label: 'Rebounding', grade: 'Rebounding' },
  } as const;
  const assignment = extras.draftScoutNeeds?.[team];
  const [need, setNeed] = useState(assignment?.need ?? 'rim');
  const [fromPick, setFromPick] = useState(assignment?.fromPick ?? 15);
  const candidates = (target: typeof need, from: number) => board.map((row, index) => ({ ...row, pick: index + 1 }))
    .filter(row => row.pick >= from && (target !== 'rim' || ['PF', 'C'].includes(primaryPosition(row.p.trueSeason))))
    .sort((a, b) => gradeRank(b.report.grades[needs[target].grade]) - gradeRank(a.report.grades[needs[target].grade]) || a.pick - b.pick);
  const assignNeed = () => {
    const best = candidates(need, fromPick);
    let next = extras;
    dept.scouts.slice(0, Math.min(best.length, 3)).forEach((scout, index) => { next = assignScout(league, next, team, scout.id, best[index].p.playerId); });
    onChange(league, { ...next, draftScoutNeeds: { ...next.draftScoutNeeds, [team]: { need, fromPick } } });
  };
  return <div className="scouts-panel">
    <p className="hint-text">Each scout files a look every few days of your season on the prospect he is watching, more often in his own region. Looks narrow your read on potential; a scout's specialty adds what only he notices. The scouting budget sets how many scouts you have.{offseason ? ' The season is over: no new looks until next season.' : ''}</p>
    <details className="franchise-disclosure"><summary>Scout for a team need</summary>
      <label>Need <select value={need} onChange={event => setNeed(event.target.value as typeof need)}>
        {Object.entries(needs).map(([id, item]) => <option key={id} value={id}>{item.label}</option>)}</select></label>
      <label>From projected pick <input type="number" min={1} max={80} value={fromPick} onChange={event => setFromPick(Math.max(1, Math.min(80, Number(event.target.value) || 1)))} /></label>
      <button type="button" disabled={!candidates(need, fromPick).length || !dept.scouts.length} onClick={assignNeed}>Assign scouts</button>
      {assignment && <section aria-label="Team need reports"><h4>{needs[assignment.need].label} reports</h4>
        <ul>{candidates(assignment.need, assignment.fromPick).slice(0, 5).map(row => <li key={row.p.playerId}>
          <button type="button" onClick={() => onSelectPlayer(row.p.playerId)}>{row.p.playerId}</button> · projected #{row.pick} · {row.report.grades[needs[assignment.need].grade]} fit · {row.report.confidence} confidence · {row.report.looks.toFixed(1)} looks
        </li>)}</ul>
      </section>}
    </details>
    <div className="finances-table-wrap"><table className="db-table scouts-table">
      <thead><tr><th className="col-name">Scout</th><th>Region</th><th>Eye</th><th>Skill</th><th>Watching</th></tr></thead>
      <tbody>{dept.scouts.map(sc => { const a = dept.assignments[sc.id]; return <tr key={sc.id}>
        <td className="col-name">{sc.name}</td><td>{sc.region}</td><td>{EYE_LABEL[sc.eye]}</td><td>{sc.skill}</td>
        <td><select aria-label={`Assignment for ${sc.name}`} value={a?.prospectId ?? ''} onChange={e => onChange(league, assignScout(league, extras, team, sc.id, e.target.value || null))}>
          <option value="">— home office —</option>
          {board.map(b => { const reg = prospectRegion(b.p); return <option key={b.p.playerId} value={b.p.playerId}>{b.p.playerId} · {reg}{reg === sc.region ? ' ★' : ''}</option>; })}
        </select>{a && <button className="link-button" onClick={() => onSelectPlayer(a.prospectId)}>Profile</button>}</td>
      </tr>; })}</tbody>
    </table></div>
    <p className="hint-text">★ = in the scout's own region (looks come 50% faster).</p>
  </div>;
}
