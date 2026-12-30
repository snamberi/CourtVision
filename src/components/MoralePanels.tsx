import { useMemo } from 'react';
import type { League, LeagueTeam } from '../simulation/league';
import type { GMLeagueExtras } from '../simulation/gm';
import type { PlayerSeason } from '../simulation/types';
import { friendsOf, goalsOf, interestsOf } from '../simulation/offCourt';
import { homeOf } from '../simulation/hometown';
import { brandDeals, brandMoney, fameOf, fameWord } from '../simulation/brands';
import './offCourt.css';
import { lockerRoom, moraleLabel, personalityOf, playerMorale, teamRoles, ROLE_LABEL, PERSONALITY_BLURB } from '../simulation/personality';

/** Compact mood cell for roster tables: stored morale snapshot, personality type and any trade request. */
export function MoraleCell({ p, fallback, fallbackTitle }: { p: PlayerSeason; fallback: string; fallbackTitle: string }) {
  const per = personalityOf(p);
  const m = p.morale;
  if (!m || m.teamId !== p.teamId) return <td className="roster-mood" title={`${per.type} · ${fallbackTitle}`}>{fallback}</td>;
  return <td className={`roster-mood mood-${moraleLabel(m.score).toLowerCase()}`} title={`${per.type} · morale ${m.score}/100 · ${fallbackTitle}`}>
    {moraleLabel(m.score)}{m.tradeRequest && <span className="mood-request" title="Has requested a trade"> ⚑</span>}
  </td>;
}

/** Who meshes and who clashes on a roster, and where team chemistry stands. */
export function LockerRoomPanel({ team }: { team: LeagueTeam }) {
  const { links, chemistryDelta } = useMemo(() => lockerRoom(team), [team]);
  const roles = useMemo(() => teamRoles(team), [team]);
  const requests = team.seasons.filter(p => p.morale?.tradeRequest && p.morale.teamId === team.teamId);
  const scores = team.seasons.map(p => p.morale?.teamId === team.teamId ? p.morale.score : null).filter((v): v is number => v != null);
  const avg = scores.length ? Math.round(scores.reduce((n, v) => n + v, 0) / scores.length) : null;
  return <section className="locker-room" aria-label="Locker room">
    <div className="locker-room-head">
      <span className="section-label">LOCKER ROOM</span>
      <span>Chemistry <b>{Math.round(team.chemistry ?? 70)}</b></span>
      {avg != null && <span>Avg morale <b>{avg}</b> ({moraleLabel(avg)})</span>}
      <span>Fit <b className={chemistryDelta >= 0 ? 'delta-up' : 'delta-down'}>{chemistryDelta > 0 ? '+' : ''}{chemistryDelta.toFixed(1)}</b></span>
    </div>
    <ul className="locker-roles" aria-label="Roles">{(Object.keys(ROLE_LABEL) as (keyof typeof ROLE_LABEL)[]).map(k => <li key={k} className={`locker-role role-${k}`}>
      <small>{ROLE_LABEL[k]}</small><b>{roles[k] ?? '—'}</b><em>{k === 'leader' ? '+3 morale for everyone else' : k === 'sixthMan' ? '+4 morale for him (18+ minutes off the bench)' : '-3 morale for everyone else: trade him or win him over'}</em></li>)}</ul>
    {requests.length > 0 && <p className="locker-requests">⚑ Trade request{requests.length > 1 ? 's' : ''}: {requests.map(p => p.playerId).join(', ')}. Unhappy players drag chemistry down until they're moved or won back.</p>}
    {links.length ? <ul className="locker-links">{links.slice(0, 8).map((l, i) => <li key={i} className={`locker-${l.kind}`}>
      <span aria-hidden="true">{l.kind === 'clash' ? '✕' : '♥'}</span> <b>{l.a}</b> {l.kind === 'clash' ? 'vs' : '&'} <b>{l.b}</b> <small>{l.reason}</small></li>)}</ul>
      : <p className="hint-text">No strong personalities pulling in either direction.</p>}
  </section>;
}

/** Personality and morale detail for one player (player profile). */
export function PersonalityPanel({ p, league, extras }: { p: PlayerSeason; league: League; extras: GMLeagueExtras }) {
  const team = league.teams.find(t => t.teamId === p.teamId);
  const view = useMemo(() => team ? playerMorale(p, team, league, extras) : null, [p, team, league, extras]);
  const per = view?.personality ?? personalityOf(p);
  const traits: [string, number][] = [['Ego', per.ego], ['Loyalty', per.loyalty], ['Winning', per.winning], ['Money', per.greed], ['Leadership', per.leadership], ['Temper', per.temper]];
  return <section className="personality-panel" aria-label="Personality and morale">
    <div className="personality-type"><span className="section-label">PERSONALITY</span><b>{per.type}</b><small>{PERSONALITY_BLURB[per.type]}</small></div>
    <div className="personality-traits">{traits.map(([k, v]) => <div key={k}><small>{k}</small><span className="trait-bar"><span style={{ width: `${Math.round(v)}%` }} /></span></div>)}</div>
    {view && <div className="personality-morale">
      <span className="section-label">MORALE</span>
      <b className={`mood-${view.label.toLowerCase()}`}>{view.score} · {view.label}</b>{p.morale?.tradeRequest && <span className="mood-request"> ⚑ Wants a trade</span>}
      <ul>{view.factors.slice(0, 5).map(f => <li key={f.label} className={f.delta >= 0 ? 'delta-up' : 'delta-down'}>{f.delta > 0 ? '+' : ''}{f.delta} {f.label}</li>)}</ul>
    </div>}
    {!!p.morale?.grudges?.length && <p className="hint-text">Holds a grudge against: {p.morale.grudges.map(id => league.teams.find(t => t.teamId === id)?.name ?? id).join(', ')}.</p>}
  </section>;
}

/** Away from the ball: where he's from, who his friends are, what he's into, what he still wants, and who pays him to wear it. */
export function OffCourtPanel({ p, league, extras, onSelectPlayer }: { p: PlayerSeason; league: League; extras: GMLeagueExtras; onSelectPlayer?: (id: string) => void }) {
  const view = useMemo(() => {
    const now = league.teams.find(t => t.seasons.some(s => s.playerId === p.playerId)), me = now ? { ...p, teamId: now.teamId } : p, fame = fameOf(me, league);
    return { home: homeOf(p, league.teams), friends: friendsOf(me, league, extras.freeAgents), goals: goalsOf(me, league), fame, deals: now ? brandDeals(me, fame) : [] };
  }, [p, league, extras.freeAgents]);
  const name = (id: string) => league.teams.find(t => t.teamId === id)?.name, near = view.home?.teamId ? name(view.home.teamId) : undefined;
  return <section className="off-court" aria-label="Off the court"><h3>Off the court</h3>
    <dl>
      {view.home && <div><dt>From</dt><dd>{view.home.place}{near && <small>Closest team: {near}</small>}</dd></div>}
      <div><dt>Into</dt><dd>{interestsOf(p).join(' and ')}{p.real && <small>Made up for the game</small>}</dd></div>
      <div className="wide"><dt>Wants to</dt><dd><ul>{view.goals.map(g => <li key={g.id} className={g.done ? 'done' : ''}><b>{g.text}</b><small>{g.note}</small></li>)}</ul></dd></div>
      <div><dt>Friends</dt><dd>{view.friends.length ? <ul>{view.friends.map(f => <li key={f.playerId}>{onSelectPlayer ? <button type="button" className="link-button" onClick={() => onSelectPlayer(f.playerId)}>{f.playerId}</button> : <b>{f.playerId}</b>}<small>{f.teamId ? name(f.teamId) : 'Free agent'} · {f.why}</small></li>)}</ul> : 'Nobody close in the league yet'}</dd></div>
      <div><dt>Brand deals</dt><dd>{view.deals.length ? <><ul>{view.deals.map(d => <li key={d.brand}><b>{d.brand}</b><small>{d.kind} · ${(d.yearly / 1e6).toFixed(1)}M a year</small></li>)}</ul><small>{fameWord(view.fame)} · ${(brandMoney(view.deals) / 1e6).toFixed(1)}M a year in all</small></> : <>None yet<small>{fameWord(view.fame)}</small></>}</dd></div>
    </dl>
  </section>;
}
