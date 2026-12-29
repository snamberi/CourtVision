import { Tip } from './page/Tip';
import { draftGrades, type GradedPick } from '../simulation/draftGrades';
import { TeamLink } from './TeamLink';

/** Draft night grades: a letter for every team's class once the draft is over, with the best haul, steal and reach. */
export function DraftGradesPanel({ picks, teamName, controlledTeamId }: { picks: readonly GradedPick[]; teamName: (id: string) => string; controlledTeamId: string | null }) {
  const grades = draftGrades(picks);
  if (!grades.teams.length) return null;
  const mine = controlledTeamId ? grades.teams.find(team => team.teamId === controlledTeamId) : undefined;
  const haul = grades.teams[0];
  const no = (n: number) => `No. ${n + 1}`;
  return <section className="draft-grades" aria-label="Draft night grades">
    <div className="section-label">DRAFT NIGHT GRADES</div>
    <div className="draft-grades-lead">
      {mine && <p><span className={`draft-grade-letter grade-${mine.letter[0].toLowerCase()}`}>{mine.letter}</span> Your class · {mine.picks} pick{mine.picks === 1 ? '' : 's'}{mine.best ? ` · top prospect: ${mine.best.playerId}` : ''}</p>}
      <p><b>Best haul:</b> <TeamLink name={teamName(haul.teamId)} /> ({haul.letter})</p>
      {grades.steal && <p><b>Steal of the draft:</b> {grades.steal.playerId} at {no(grades.steal.pickNumber)} to <TeamLink name={teamName(grades.steal.teamId)} />, {no(grades.steal.boardRank!)} on the board</p>}
      {grades.reach && <p><b>Biggest reach:</b> {grades.reach.playerId} at {no(grades.reach.pickNumber)} to <TeamLink name={teamName(grades.reach.teamId)} />, {no(grades.reach.boardRank!)} on the board</p>}
    </div>
    <details><summary>Every team’s grade</summary>
      <ol className="draft-grades-list">{grades.teams.map(team => <li key={team.teamId} className={team.teamId === controlledTeamId ? 'mine' : undefined}>
        <span className={`draft-grade-letter grade-${team.letter[0].toLowerCase()}`}>{team.letter}</span> <TeamLink name={teamName(team.teamId)} /> <small>· {team.picks} pick{team.picks === 1 ? '' : 's'}</small>
      </li>)}</ol>
    </details>
    <Tip>Grades compare where each pick sat on the consensus big board with where it was taken, next to how the other teams did. Early picks count more.</Tip>
  </section>;
}
