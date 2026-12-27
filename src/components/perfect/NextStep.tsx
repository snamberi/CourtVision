import { useMemo, useState } from 'react';
import type { NbaHistory } from '../../history/nbaHistoryData';
import { displayRating } from '../../simulation/engine/overall';
import { teamColors } from '../../simulation/teamColors';
import { squadStars, type SquadStar } from '../../career/squadStar';
import { perfectCategoryBest, perfectDailyBest, type PerfectRecords } from '../../perfect/storage';
import { summary, type PerfectRun } from '../../perfect/run';
import { weeklyCategory } from '../../perfect/categories';
import { weekEndsAt, weekKey } from '../../retention/week';
import { plural } from '../../lib/humanize';
import { matchesRunName } from '../presentation/cardFinish';
import { runMvp } from '../../hunt/statLines';
import { PlayerAvatar } from '../PlayerAvatar';
import { PixelIcon } from '../PixelIcon';

export type NextRun = 'daily' | 'weekly';

/** Which shared 82-0 run is still open to this player: today's Daily first, then this week's category. */
export function nextSharedRun(records: PerfectRecords, now = new Date()): NextRun | null {
  if (!perfectDailyBest(records, now.toISOString().slice(0, 10))) return 'daily';
  return perfectCategoryBest(records, weekKey(now)) ? null : 'weekly';
}

/** Hours (or minutes, near the end) until the next Daily at midnight UTC. */
export function untilTomorrow(now = new Date()): string {
  const minutes = Math.max(1, Math.ceil((Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - now.getTime()) / 60_000));
  return minutes >= 60 ? plural(Math.round(minutes / 60), 'hour') : plural(minutes, 'minute');
}

/** What to do after a finished 82-0 run: take one of the ten into Career Mode, or play the day's or week's shared run. */
export function NextStep({ h, run, records, onCareer, onShared }: {
  h: NbaHistory; run: PerfectRun; records: PerfectRecords; onCareer?: (star: SquadStar) => void; onShared: (kind: NextRun) => void;
}) {
  const stars = useMemo(() => squadStars(h, run), [h, run]);
  const [picked, setPicked] = useState(stars[0]?.id);
  const s = summary(run), record = `${s.w}–${s.l}`;
  const star = stars.find(c => c.id === picked) ?? stars[0];
  const mvp = runMvp(run.lines, 20)?.name;
  const [now] = useState(() => new Date());
  const shared = nextSharedRun(records, now);
  const days = Math.max(1, Math.ceil((weekEndsAt(now) - now.getTime()) / 86_400_000));
  return <section className="p820-after" aria-labelledby="p820-after-title">
    <h3 id="p820-after-title" className="hunt-subhead">What’s next</h3>
    {onCareer && star && <div className="p820-after-career">
      <PlayerAvatar playerId={star.name} primaryColor={teamColors(star.team).primary} secondaryColor={teamColors(star.team).secondary} size={84} />
      <div>
        <b>Give {star.name} his own career</b>
        <p>He’s drafted into the NBA at 19 and grows into the {star.end} season you picked. You run his career from there.</p>
        <div className="p820-after-picks" role="group" aria-label="Pick a player from your team">
          {stars.map(c => <button key={c.id} type="button" aria-pressed={c.id === star.id} className={c.id === star.id ? 'on' : ''} onClick={() => setPicked(c.id)}>
            {c.name} <small>{c.end} · {displayRating(c.ovr)}{matchesRunName(c, mvp ?? '') ? ' · MVP' : ''}</small></button>)}
        </div>
        <button type="button" className="primary" onClick={() => onCareer({ cardId: star.id, record, ...(s.champion ? { champion: true } : {}) })}><PixelIcon name="play" size={14} /> Start his career</button>
      </div>
    </div>}
    <p className="p820-after-shared">{shared === 'daily'
      ? <><span><b>Today’s Daily is still open.</b> Everyone gets the same spins, and your best try counts on the weekly board.</span> <button type="button" onClick={() => onShared('daily')}>Play the Daily</button></>
      : shared === 'weekly'
        ? <><span><b>This week’s category: {weeklyCategory(h, weekKey(now)).name}.</b> {plural(days, 'day')} left to post a score.</span> <button type="button" onClick={() => onShared('weekly')}>Play the weekly</button></>
        : <span><b>You’ve played today’s Daily.</b> A new one opens in {untilTomorrow(now)}.</span>}</p>
  </section>;
}

