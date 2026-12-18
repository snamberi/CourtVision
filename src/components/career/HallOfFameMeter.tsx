import { hallOfFame } from '../../career/career';

const HALL = 45;
const FIRST_BALLOT = 90;

/** Where a Legacy Score stands against the Hall of Fame (45) and first-ballot (90) lines. */
export function hallOfFameProgress(legacy: number) {
  const status = hallOfFame(legacy);
  const target = status === 'no' ? HALL : FIRST_BALLOT;
  return {
    status,
    target,
    remaining: Math.max(0, Math.round((target - legacy) * 10) / 10),
    percent: Math.max(0, Math.min(100, (100 * legacy) / FIRST_BALLOT)),
  };
}

export function HallOfFameMeter({ legacy }: { legacy: number }) {
  const { status, remaining, percent, target } = hallOfFameProgress(legacy);
  const headline = status === 'first-ballot' ? 'First-ballot pace' : status === 'yes' ? 'Hall of Fame pace' : 'Hall of Fame track';
  const detail = status === 'first-ballot' ? 'Your legacy already clears the first-ballot line.'
    : status === 'yes' ? `Hall of Fame line cleared · ${remaining.toLocaleString()} Legacy to first ballot`
    : `${remaining.toLocaleString()} Legacy to the Hall of Fame line`;
  return <div className="career-hof-meter">
    <p className="career-hof-heading"><strong>{headline}</strong><small>Legacy {legacy.toLocaleString()} / {target}</small></p>
    <div className="career-hof-bar" role="meter" aria-label="Hall of Fame progress" aria-valuemin={0} aria-valuemax={FIRST_BALLOT}
      aria-valuenow={Math.min(legacy, FIRST_BALLOT)} aria-valuetext={detail}>
      <i style={{ width: `${percent}%` }} data-status={status} />
      <span className="career-hof-mark" style={{ left: `${(100 * HALL) / FIRST_BALLOT}%` }} aria-hidden="true" />
    </div>
    <small>{detail}</small>
  </div>;
}
