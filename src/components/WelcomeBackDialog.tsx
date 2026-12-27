import { useEffect, useMemo, useRef, useState } from 'react';
import { listCareers } from '../career/storage';
import { markReleasesSeen, unseenReleases } from '../content/whatsNew';
import { plural } from '../lib/humanize';
import { careerProgress, localProgress } from '../menu/inProgress';
import { modeById, type ModeEntry } from '../menu/modeCatalog';
import { loadRelics } from '../relics/relics';
import { readActivity } from '../retention/activity';
import { CHALLENGE_INFO, challengeDone, challengeFor, today } from '../retention/dailyChallenge';
import { activeHolidays, daysLeft } from '../retention/holiday';
import { collectGift, giftFor, withGift, type Absence } from '../retention/welcomeBack';
import { formatSeasonYear } from '../simulation/calendar';
import type { SaveSummary } from '../storage/saves';
import { Modal } from './Modal';
import { PixelIcon } from './PixelIcon';
import './welcomeBack.css';

const RESUME_SHOWN = 3, NEWS_SHOWN = 3;
interface Row { key: string; title: string; line: string; open: () => void }

/** After a week or more away: a gift, what you were in the middle of, and what's new since. */
export function WelcomeBackDialog({ absence, saves, onDone, onResume, onOpenMode }: { absence: Absence; saves: SaveSummary[]; onDone: () => void; onResume: (id: string) => void; onOpenMode: (entry: ModeEntry) => void }) {
  const [career, setCareer] = useState<string | null>(null);
  useEffect(() => { let live = true; void listCareers().then(list => { if (live) setCareer(careerProgress(list)); }, () => {}); return () => { live = false; }; }, []);
  const [gift] = useState(() => { const now = loadRelics(), g = giftFor(absence.days); return { ...g, coins: withGift(now, absence).coins - now.coins || g.coins }; });
  const [news] = useState(() => unseenReleases());
  const [last] = useState(() => readActivity().filter(a => new Date(a.at).toISOString().slice(0, 10) <= absence.from)[0]);
  const [now] = useState(() => new Date());
  const events = useMemo(() => activeHolidays(now), [now]);

  const open = (id: string) => () => { const entry = modeById(id); if (entry) onOpenMode(entry); };
  const league = saves.filter(s => !s.archived).sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const progress = localProgress();
  const rows: Row[] = [
    ...(league ? [{ key: 'league', title: league.name, line: [league.controlledTeamName, league.season && formatSeasonYear(league.season)].filter(Boolean).join(' · ') || 'Your league', open: () => onResume(league.id) }] : []),
    ...(career ? [{ key: 'career', title: 'Career Mode', line: career, open: open('career') }] : []),
    ...Object.entries(progress).flatMap(([id, line]) => { const entry = modeById(id); return entry && line ? [{ key: id, title: entry.title, line, open: open(id) }] : []; }),
  ].slice(0, RESUME_SHOWN);
  const day = today(now), challenge = challengeFor(day);
  if (!challengeDone(day)) rows.push({ key: 'daily', title: `Today: ${CHALLENGE_INFO[challenge].title}`, line: 'Finish it for a free Lucky Spin.', open: open(challenge === 'hunt' ? 'legends' : challenge) });

  // Every way out collects the gift. The release notes were summed up here, so they don't open again right after.
  const left = useRef(false);
  const leave = (then?: () => void) => {
    if (left.current) return;
    left.current = true;
    collectGift(absence);
    if (news.length) markReleasesSeen();
    onDone();
    then?.();
  };

  return <Modal label="Welcome back" onClose={() => leave()} className="welcome-back" dismissOnBackdrop={false}>
    <h2>Welcome back</h2>
    <p>It’s been {plural(absence.days, 'day')}. Here’s a gift for coming back.</p>
    <ul className="welcome-back-gift" aria-label="Your gift">
      <li><PixelIcon name="shuffle" size={18} /><b>{gift.spins}</b> relic spins</li>
      <li><PixelIcon name="coin" size={18} /><b>{gift.coins.toLocaleString()}</b> coins</li>
      <li><PixelIcon name="gem" size={18} /><b>{gift.gems}</b> gems</li>
    </ul>
    <h3>Pick up where you left off</h3>
    {last && <p className="hint-text">Last time: {last.line}</p>}
    {rows.length > 0 && <ul className="welcome-back-rows">{rows.map(row => <li key={row.key}>
      <button type="button" className="arena-row" onClick={() => leave(row.open)}>
        <span className="arena-row-copy"><strong>{row.title}</strong><small>{row.line}</small></span><span className="arena-chevron" aria-hidden="true">›</span>
      </button></li>)}</ul>}
    {(news.length > 0 || events.length > 0) && <>
      <h3>While you were away</h3>
      <ul className="welcome-back-news">
        {events.map(run => <li key={run.key}>{run.holiday.name} is on, with {plural(daysLeft(run, now), 'day')} left.</li>)}
        {news.slice(0, NEWS_SHOWN).map(r => <li key={r.id}>{r.title}</li>)}
        {news.length > NEWS_SHOWN && <li>And {plural(news.length - NEWS_SHOWN, 'more update')}.</li>}
      </ul></>}
    <div className="contest-actions dialog-actions">
      <button type="button" data-dialog-focus className="primary" onClick={() => leave()}>Collect and play</button>
      {news.length > 0 && <button type="button" className="link-button" onClick={() => leave(() => { location.hash = '#/updates'; })}>See what’s new</button>}
    </div>
  </Modal>;
}
