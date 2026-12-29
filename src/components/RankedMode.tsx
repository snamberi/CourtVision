import { lazy, Suspense, useEffect, useState } from 'react';
import { cloudEnabled, useAccount } from '../cloud/account';
import { currentSeason, rankedHuntEvent, rankedHuntPoints, rankedHuntSeason, RANKED_SOURCES, seasonEndsAt, seasonLabel, tierFor, type RankedEvent } from '../cloud/ranked';
import { loadRankedLedger, loadSeasonPlace } from '../cloud/rankedLedger';
import { earnedNow, seasonPace } from '../cloud/rankedPace';
import { openSignIn } from '../cloud/signIn';
import { loadRankedRun, localRankedResult, rankedHunt } from '../hunt/storage';
import { DECKS, DIFFICULTIES, SERIES_COUNT } from '../hunt/run';
import { weekEndsAt, weekKey } from '../retention/week';
import { Ranked } from './cloud/Community';
import { MenuHeading } from './menu/MenuScreen';
import { ClutchCalls } from './RankedChallenges';
import { NextPassReward, RankedPass } from './RankedPass';
import { RankedRecap } from './RankedRecap';
import { PixelIcon } from './PixelIcon';
import './rankedMode.css';
import { useRememberedTab } from '../qol/rememberTab';
import { DailyClutchSet } from './DailyClutchSet';

const LeagueHunt = lazy(() => import('./hunt/LeagueHunt').then(module => ({ default: module.LeagueHunt })));

function timeLeft(end: number, now: number) {
  const minutes = Math.max(1, Math.ceil((end - now) / 60_000));
  const hours = Math.floor(minutes / 60);
  return hours >= 24 ? `${Math.floor(hours / 24)}d ${hours % 24}h` : hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

const resetTime = (end: number) => new Date(end).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
/** Clutch Call wins (5 points each) that would cover a points gap. */
const clutchWinsFor = (points: number) => Math.max(1, Math.ceil(points / 5));

type Load<T> = { key: string; value: T } | { key: string; error: true };

export function RankedMode({ inHunt, onBack, onHunt, onLeaveHunt, onDaily, onRebuild, onCareer, onUser }: {
  inHunt: boolean; onBack: () => void; onHunt: () => void; onLeaveHunt: () => void; onDaily: () => void;
  onRebuild: () => void; onCareer: () => void; onUser: (username: string) => void;
}) {
  const account = useAccount();
  const id = account.status === 'signedIn' ? account.userId : null;
  const [now, setNow] = useState(() => Date.now());
  const [tab, setTab] = useRememberedTab('ranked', ['compete', 'standings', 'pass', 'clutch', 'recap'] as const, 'compete');
  const [retry, setRetry] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [ledger, setLedger] = useState<Load<RankedEvent[]> | null>(null);
  const [placement, setPlacement] = useState<Load<{ rank: number; total: number } | null> | null>(null);
  const date = new Date(now);
  const week = weekKey(date);
  const season = currentSeason(date);
  const previous = currentSeason(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 0)));
  const refreshKey = retry || account.sync.publishedAt ? `${retry}:${account.sync.publishedAt ?? ''}` : undefined;
  const key = `${id}:${week}:${season}:${refreshKey ?? ''}`;
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!id) return;
    let live = true;
    void loadRankedLedger(id, season, week, refreshKey).then(
      value => { if (live) setLedger({ key, value }); },
      () => { if (live) setLedger({ key, error: true }); },
    );
    void loadSeasonPlace(id, season, refreshKey).then(
      value => { if (live) setPlacement({ key, value }); },
      () => { if (live) setPlacement({ key, error: true }); },
    );
    return () => { live = false; };
  }, [id, key, refreshKey, season, week]);

  // Keep settled data visible while refreshing the same account and period. Never reuse another account's data.
  const scope = `${id}:${week}:${season}:`;
  const latestLedger = ledger?.key.startsWith(scope) ? ledger : null;
  const latestPlace = placement?.key.startsWith(scope) ? placement : null;
  const rows = latestLedger && 'value' in latestLedger ? latestLedger.value : null;
  const place = latestPlace && 'value' in latestPlace ? latestPlace.value : null;
  const receipt = rows?.find(event => event.event === rankedHuntEvent(week));
  const local = id ? localRankedResult(id, week) : undefined;
  const run = id ? loadRankedRun(id, week) : null;
  const huntSeason = rankedHuntSeason(week);
  const seasonRows = rows?.filter(event => event.season === season);
  const points = seasonRows?.reduce((total, row) => total + row.points, 0) ?? 0;
  const tier = tierFor(points);
  const pace = seasonRows ? seasonPace(points, date) : null;
  const earned = rows ? new Map(earnedNow(rows, date).map(row => [row.prefix, row])) : null;
  const earnedText = (prefix: 'dl' | 'wr' | 'wc') => {
    const row = earned?.get(prefix);
    return row ? ` · ${row.earned >= row.max ? 'All' : row.earned} of ${row.max} earned ${row.period}` : '';
  };
  const { deck, difficulty } = rankedHunt(week);
  const refresh = async () => {
    setSyncing(true);
    try {
      if (id && local && !receipt) {
        const { syncNow } = await import('../cloud/sync');
        await syncNow();
      }
    } finally {
      setRetry(value => value + 1);
      setSyncing(false);
    }
  };

  const finishedHere = !!local && (run?.stage === 'won' || run?.stage === 'lost');
  if (inHunt && id && (finishedHere || (rows && !receipt && !local))) {
    return <Suspense fallback={<p role="status">Opening Ranked Hunt…</p>}>
      <LeagueHunt key={`${id}:${week}`} ranked={{ week, accountId: id }} onExit={onLeaveHunt} />
    </Suspense>;
  }
  const openAttempt = local
    ? <><strong>{rankedHuntPoints(local.won, local.stop)} points saved on this device</strong>
      <p role="status">{account.sync.state === 'error' ? 'The standings have not confirmed this result. Try syncing again.' : 'Waiting for the standings to confirm your score.'}</p>
      <button type="button" className="arena-secondary" disabled={syncing} onClick={() => void refresh()}>{syncing ? 'Syncing…' : 'Sync result'}</button></>
    : latestLedger && 'error' in latestLedger
      ? <><p role="alert">Could not check your attempt. Reconnect to enter.</p><button type="button" onClick={() => void refresh()} disabled={syncing}>Try again</button></>
      : rows
        ? <button className="arena-gold" type="button" onClick={onHunt}>{run ? 'Resume ranked attempt' : 'Enter Ranked Hunt'}</button>
        : <p role="status">Checking this week’s attempt…</p>;

  return <main className="ranked-mode">
    <MenuHeading art="arena" line="Draft, play, climb the board." title="Ranked" onBack={inHunt ? onLeaveHunt : onBack} backLabel={inHunt ? 'Back to Ranked' : 'Main Menu'} />
    <nav className="ranked-tabs" aria-label="Ranked sections">
      <button type="button" className="arena-secondary" aria-pressed={tab === 'compete'} onClick={() => setTab('compete')}>Compete</button>
      <button type="button" className="arena-secondary" aria-pressed={tab === 'pass'} onClick={() => setTab('pass')}>Ranked Pass</button>
      <button type="button" className="arena-secondary" aria-pressed={tab === 'clutch'} onClick={() => setTab('clutch')}>Clutch Calls</button>
      <button type="button" className="arena-secondary" aria-pressed={tab === 'standings'} onClick={() => setTab('standings')}>Standings</button>
      <button type="button" className="arena-secondary" aria-pressed={tab === 'recap'} onClick={() => setTab('recap')}>Season Recap</button>
    </nav>
    {tab === 'compete' ? <>
      <div className="ranked-grid">
        <section className="arena-panel ranked-event" aria-labelledby="ranked-hunt-heading">
          <div className="ranked-heading"><h2 id="ranked-hunt-heading"><PixelIcon name="podium" size={20} /> Ranked Hunt</h2>
            <small className="arena-clock"><PixelIcon name="clock" size={14} /> {timeLeft(weekEndsAt(date), now)} left</small></div>
          <p>{DECKS[deck].name} · {DIFFICULTIES[difficulty].name} · One scored run each week</p>
          <p className="ranked-reset"><small>New Hunt {resetTime(weekEndsAt(date))}</small></p>
          {huntSeason && huntSeason !== season && <p>This week’s Hunt scores count toward the {seasonLabel(huntSeason)} standings.</p>}
          <ol className="ranked-series" aria-label="Ranked Hunt series cleared">
            {Array.from({ length: SERIES_COUNT }, (_, i) => {
              const cleared = receipt ? receipt.points >= (i + 1) * 12 : i < (local?.wins ?? run?.results.filter(result => result.won).length ?? 0);
              return <li key={i} className={cleared ? 'is-cleared' : ''} aria-label={`Series ${i + 1}, ${cleared ? 'cleared' : 'open'}`}>
                {i === SERIES_COUNT - 1 ? <PixelIcon name="trophy" size={15} /> : i + 1}
              </li>;
            })}
          </ol>
          <p>12 points per series cleared · 120 points for winning the Hunt</p>
          {!cloudEnabled ? <p>Online play is unavailable in this build.</p>
            : !id ? <button className="arena-gold" type="button" onClick={openSignIn}>Log in to compete</button>
            : receipt ? <div className="ranked-receipt"><PixelIcon name="check" size={16} /><strong>{receipt.points} rank points confirmed</strong></div>
            : openAttempt}
          <details><summary>Hunt rules</summary><p>Everyone drafts from the same seed and faces the same opponents. Personal boosts and relic bonuses are disabled. The standings keep the first confirmed result for your account each week.</p></details>
        </section>
        <section className="arena-panel ranked-season" aria-labelledby="ranked-season-heading">
          <div className="ranked-heading"><h2 id="ranked-season-heading">{seasonLabel(season)}</h2><small className="arena-clock">{timeLeft(seasonEndsAt(date), now)} left</small></div>
          <p className="ranked-reset"><small>Standings reset {resetTime(seasonEndsAt(date))}</small></p>
          {id && seasonRows ? <>
            <dl className="ranked-totals"><div><dt>Season points</dt><dd>{points.toLocaleString()}</dd></div>
              <div><dt>Division</dt><dd style={{ color: tier.tier.color }}>{tier.tier.name}</dd></div>
              <div><dt>Place</dt><dd>{place ? `#${place.rank.toLocaleString()}` : '—'}</dd>{place && <small>of {place.total.toLocaleString()}</small>}</div></dl>
            {tier.next && <><progress aria-label={`Progress to ${tier.next.name}`} value={tier.into} max={tier.next.min - tier.tier.min} /><p className="ranked-next-division"><strong>{(tier.next.min - points).toLocaleString()} points to {tier.next.name}</strong>
              <small> · about {clutchWinsFor(tier.next.min - points).toLocaleString()} Clutch Call {clutchWinsFor(tier.next.min - points) === 1 ? 'win' : 'wins'}</small></p></>}
            {!tier.next && <p className="ranked-next-division"><strong>Top division reached</strong></p>}
            {pace && <p className="ranked-pace"><small>On pace for about <strong>{pace.projected.toLocaleString()} points</strong> by the reset
              {pace.tier.id !== tier.tier.id ? <> · <span style={{ color: pace.tier.color }}>{pace.tier.name}</span></> : null}</small></p>}
            <dl className="ranked-breakdown" aria-label="Points by source">{RANKED_SOURCES.map(source =>
              <div key={source.prefix}><dt>{source.label}</dt><dd>{seasonRows.filter(row => row.event.startsWith(`${source.prefix}:`)).reduce((total, row) => total + row.points, 0).toLocaleString()}</dd></div>)}</dl>
            <div className="ranked-season-actions">
              <button className="arena-secondary" type="button" onClick={() => setTab('standings')}>View season standings</button>
              <button className="arena-secondary" type="button" disabled={syncing} onClick={() => void refresh()}>Refresh</button>
            </div>
          </> : <p>{!cloudEnabled ? 'Season progress requires online play.' : !id ? 'Log in to see your place, division, and points by event.' : latestLedger ? 'Season points are unavailable.' : 'Loading season points…'}</p>}
        </section>
      </div>
      <section className="arena-panel" aria-labelledby="ranked-events-heading">
        <h2 id="ranked-events-heading">More ways to score</h2>
        <div className="ranked-events">
          <NextPassReward accountId={id} enabled={cloudEnabled} season={season} syncAt={account.sync.publishedAt ?? null} onOpen={() => setTab('pass')} />
          <button className="arena-row" type="button" onClick={() => setTab('clutch')}><PixelIcon name="clock" size={18} /><span className="arena-row-copy"><strong>Clutch Calls</strong><small>5 points per win · Unlimited rounds</small></span></button>
          <button className="arena-row" type="button" onClick={onDaily}><PixelIcon name="calendar" size={18} /><span className="arena-row-copy"><strong>Daily Legend</strong><small>Up to 40 points per day{earnedText('dl')}</small></span></button>
          <button className="arena-row" type="button" onClick={onRebuild}><PixelIcon name="hammer" size={18} /><span className="arena-row-copy"><strong>Weekly Rebuild</strong><small>Up to 100 points per week{earnedText('wr')}</small></span></button>
          <button className="arena-row" type="button" onClick={onCareer}><PixelIcon name="user" size={18} /><span className="arena-row-copy"><strong>Career of the Week</strong><small>Up to 100 points per week{earnedText('wc')}</small></span></button>
        </div>
      </section>
    </> : tab === 'pass' ? <RankedPass key={`${id}:${season}`} accountId={id} enabled={cloudEnabled} season={season} previous={previous} syncAt={account.sync.publishedAt ?? null} />
      : tab === 'clutch' ? <><ClutchCalls key={`${id}:${season}`} accountId={id} enabled={cloudEnabled} onScored={() => setRetry(value => value + 1)} />{cloudEnabled && id && <DailyClutchSet key={`daily:${id}`} />}</>
      : tab === 'recap' ? <RankedRecap key={`${id}:${season}`} accountId={id} enabled={cloudEnabled} season={season} />
      : cloudEnabled ? <Ranked key={season} onUser={onUser} refreshKey={key} currentPlace={place?.rank} /> : <section className="arena-panel"><p>Online standings are unavailable in this build.</p></section>}
  </main>;
}
