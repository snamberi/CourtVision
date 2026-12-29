import { listCareers, CAREER_SAVED_EVENT } from '../career/storage';
import { isDeadlineDayOpen } from '../simulation/deadlineDay';
import { currentDraftOrder } from '../simulation/gm';
import { OfficeArt } from './OfficeDisplay';
import { useEffect, useState } from 'react';
import type { League } from '../simulation/league';
import { teamGamesPlayed } from '../simulation/league';
import type { GMLeagueExtras } from '../simulation/gm';
import { loadInbox, markAllRead, clearInbox, type InboxMessage } from '../inbox';
import { formatSeasonYear } from '../simulation/calendar';
import '../improvements.css';

/** Inbox: what needs you right now, then every message from this league (newest first). */
export function InboxPage({ league, extras, saveId, teamId, onNavigate, onSelectPlayer, onOpenCareer }: {
  league: League; extras: GMLeagueExtras; saveId: string | null; teamId: string | null; onNavigate: (tab: string) => void; onSelectPlayer: (id: string) => void; onOpenCareer?: (id: string) => void;
}) {
  const [messages, setMessages] = useState<InboxMessage[]>(() => loadInbox(saveId));
  const [careerDecisions, setCareerDecisions] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    if (!onOpenCareer) return;
    let live = true;
    const refresh = () => void listCareers().then(rows => {
      if (live) setCareerDecisions(rows.filter(row => row.status === 'active' && row.pendingMoment).map(row => ({ id: row.id, name: row.identity.name })));
    });
    refresh();
    window.addEventListener(CAREER_SAVED_EVENT, refresh);
    return () => { live = false; window.removeEventListener(CAREER_SAVED_EVENT, refresh); };
  }, [onOpenCareer]);
  const [filter, setFilter] = useState<'all' | 'success' | 'error' | 'info'>('all');
  useEffect(() => {
    const refresh = () => setMessages(loadInbox(saveId));
    refresh();
    window.addEventListener('courtvision:inbox', refresh);
    // Opening the inbox reads everything in it.
    const t = window.setTimeout(() => markAllRead(saveId), 1500);
    return () => { window.removeEventListener('courtvision:inbox', refresh); window.clearTimeout(t); };
  }, [saveId]);

  const team = league.teams.find(t => t.teamId === teamId);
  const played = teamId ? teamGamesPlayed(league, teamId) : 0;
  const injured = team ? team.seasons.filter(p => (league.injuries?.[p.playerId]?.gamesRemaining ?? 0) > 0) : [];
  const holdouts = Object.entries(league.holdouts ?? {}).filter(([, h]) => h.teamId === teamId && h.season === league.season && played < h.games);
  const offers = extras.pendingTradeOffers.length;
  const expiring = team ? team.seasons.filter(p => extras.contracts[p.playerId]?.yearsRemaining === 1).length : 0;
  const needs: { text: string; tab?: string; player?: string }[] = [
    ...(isDeadlineDayOpen(league) && teamId && !league.settings.coachOnly ? [{ text: 'Deadline Day is open', tab: 'deadline' }] : []),
    ...(league.seasonPhase === 'all_star' ? [{ text: 'All-Star Break is waiting', tab: 'allStarWeekend' }] : []),
    ...(league.seasonPhase === 'regular_season' && league.schedule.length > 0 && league.schedule.every(g => g.played) ? [{ text: 'The regular season is complete. Open the playoffs.', tab: 'playoffs' }] : []),
    ...(extras.draftDayOpen && teamId && currentDraftOrder(league, extras)[extras.draftPickIndex] === teamId && !league.settings.coachOnly
      ? [{ text: `Your team is on the clock at pick #${extras.draftPickIndex + 1}`, tab: 'draft' }] : []),
    ...(league.seasonPhase === 'resign_waive' && teamId && !league.settings.coachOnly ? [{ text: 'Review contract and option decisions', tab: 'resignWaive' }] : []),
    ...(offers ? [{ text: `${offers} trade offer${offers === 1 ? '' : 's'} waiting for an answer`, tab: 'tradeOffers' }] : []),
    ...injured.map(p => ({ text: `${p.playerId} is injured (${league.injuries![p.playerId].gamesRemaining} games)`, player: p.playerId })),
    ...holdouts.map(([id]) => ({ text: `${id} is holding out for a new contract`, player: id })),
    ...(expiring ? [{ text: `${expiring} of your players are on expiring deals`, tab: 'extensions' }] : []),
  ];
  const shown = [...messages].reverse().filter(m => filter === 'all' || m.tone === filter);

  return (
    <div className="inbox-page office-page">
      <div className="season-feature-header office-heading"><OfficeArt name="gifts" /><div><span className="pixel-eyebrow">{formatSeasonYear(league.season).toUpperCase()}</span><h2 className="page-old-title">Inbox</h2></div></div>
      <section className="reset-preview" aria-label="Needs your attention">
        <h4>Needs your attention <b className="office-count">{needs.length + careerDecisions.length}</b></h4>
        {needs.length || careerDecisions.length ? <ul>{careerDecisions.map(career => <li key={career.id}><button className="link-button" onClick={() => onOpenCareer?.(career.id)}>{career.name} has a Career decision waiting</button></li>)}{needs.map((n, i) => <li key={i}>{n.tab ? <button className="link-button" onClick={() => onNavigate(n.tab!)}>{n.text}</button>
          : n.player ? <button className="link-button" onClick={() => onSelectPlayer(n.player!)}>{n.text}</button> : n.text}</li>)}</ul>
          : <p className="hint-text">Nothing waiting on you. Nice.</p>}
      </section>
      <div className="fa-controls">
        <div className="stats-view-toggle">{(['all', 'success', 'info', 'error'] as const).map(f => <button key={f} aria-pressed={filter === f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>
          {f === 'all' ? 'All' : f === 'success' ? 'Good news' : f === 'info' ? 'Updates' : 'Problems'}</button>)}</div>
        {messages.length > 0 && <button onClick={() => { clearInbox(saveId); setMessages([]); }}>Clear inbox</button>}
      </div>
      {shown.length === 0 ? <p className="empty-state">{messages.length ? 'No messages in this category.' : 'No messages yet. League updates will appear here.'}</p> : (
        <ul className="inbox-list">{shown.map(m => <li key={m.id} className={`inbox-msg ${m.tone} ${m.read ? '' : 'unread'}`}>
          <span className="inbox-when">{m.date ?? new Date(m.at).toLocaleDateString()}{m.season ? ` · ${formatSeasonYear(m.season)}` : ''}</span>
          <span>{m.text}</span>
        </li>)}</ul>)}
    </div>
  );
}
