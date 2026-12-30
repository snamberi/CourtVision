import { useRef, useState } from 'react';
import type { League } from '../../simulation/league';
import type { GMLeagueExtras } from '../../simulation/gm';
import { displayOverall } from '../../simulation/engine/overall';
import { formatSeason } from '../../simulation/calendar';
import { addSharedPlayer, canBringIn, canUseClass, readShare, shareClass, shareLeague, sharePlayer, takeSharedClass, type Shared } from '../../share/shareCode';
import './share.css';

const KIND = { player: 'Player', class: 'Draft class', league: 'Custom league' } as const;
const size = (n: number) => n < 1000 ? `${n} letters` : `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)} KB`;
export function saveCode(code: string, name: string) {
  const url = URL.createObjectURL(new Blob([code], { type: 'text/plain' })), a = document.createElement('a');
  a.href = url; a.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'share'}.courtvision.txt`;
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

/** A made code: copy it, or save it as a small file when it's long. */
function Made({ code, name }: { code: string; name: string }) {
  const [said, setSaid] = useState('');
  return <div className="share-made"><code>{code.slice(0, 60)}{code.length > 60 && '…'}</code>
    <div><button type="button" className={code.length < 1900 ? 'primary' : ''} onClick={async () => { try { await navigator.clipboard.writeText(code); setSaid('Copied.'); } catch { setSaid('Your browser didn’t let me copy it. Save the file instead.'); } }}>Copy code</button>
      <button type="button" className={code.length < 1900 ? '' : 'primary'} onClick={() => { saveCode(code, name); setSaid('Saved.'); }}>Save as a file</button><small>{size(code.length)}{code.length >= 1900 && '. Most chats cut a code this long, so send the file.'}</small></div>
    {said && <p role="status">{said}</p>}</div>;
}

/** Paste a code or pick its file, and see what's in it before you use it. */
export function OpenShare({ onRead, label = 'Open a code' }: { onRead: (shared: Shared) => void; label?: string }) {
  const [code, setCode] = useState(''), [error, setError] = useState(''), file = useRef<HTMLInputElement>(null);
  const read = (text: string) => { try { const shared = readShare(text); setError(''); setCode(''); onRead(shared); } catch (e) { setError(e instanceof Error ? e.message : 'This code can’t be opened.'); } };
  return <form className="share-open" onSubmit={e => { e.preventDefault(); if (code.trim()) read(code); }}>
    <label htmlFor="share-code">{label}</label>
    <div><input id="share-code" value={code} onChange={e => { setCode(e.target.value); setError(''); }} placeholder="Paste it here" autoComplete="off" spellCheck={false} />
      <button className="primary" disabled={!code.trim()}>Open</button><button type="button" onClick={() => file.current?.click()}>Choose a file</button></div>
    <input ref={file} type="file" accept=".txt,.courtvision" hidden aria-label="Share file" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; if (f.size > 1_500_000) { setError('That file is too big to be a share code.'); return; } read(await f.text()); }} />
    {error && <p className="share-error" role="alert">{error}</p>}
  </form>;
}

/** Pick your team and start a league somebody sent you. */
export function StartShared({ shared, onStart, onCancel }: { shared: Shared; onStart: (shared: Shared, teamId: string) => void; onCancel: () => void }) {
  const teams = [...(shared.t ?? [])].sort((a, b) => a.n.localeCompare(b.n)), [team, setTeam] = useState(teams[0]?.id ?? '');
  return <section className="share-card" aria-label="Shared league"><span className="pixel-eyebrow">CUSTOM LEAGUE</span><h3>{shared.n}</h3>
    <p>{teams.length} teams, {formatSeason(shared.y)}, {teams.reduce((n, t) => n + t.p.length, 0)} players.</p>
    <label>Your team <select value={team} onChange={e => setTeam(e.target.value)}>{teams.map(t => <option key={t.id} value={t.id}>{t.n}</option>)}</select></label>
    <div className="share-actions"><button type="button" className="primary" onClick={() => onStart(shared, team)}>Start this league</button><button type="button" onClick={onCancel}>Not now</button></div>
    <small>It opens as its own save. Shared leagues don’t count on the boards.</small></section>;
}

/** More > Share: send a league, a draft class or a player, and open what friends send you. */
export function SharePage({ league, extras, teamId, onChange, onStart }: { league: League; extras: GMLeagueExtras; teamId: string | null; onChange: (league: League, extras: GMLeagueExtras) => void; onStart: (shared: Shared, teamId: string) => void }) {
  const [made, setMade] = useState<{ what: 'player' | 'class' | 'league'; code: string; name: string } | null>(null), [got, setGot] = useState<Shared | null>(null), [note, setNote] = useState('');
  const [name, setName] = useState('My league'), [who, setWho] = useState('');
  const everyone = [...league.teams.flatMap(t => t.seasons), ...extras.freeAgents], player = everyone.find(p => p.playerId.toLowerCase() === who.trim().toLowerCase()) ?? extras.draftClass.find(d => d.playerId.toLowerCase() === who.trim().toLowerCase())?.trueSeason;
  const make = (what: 'player' | 'class' | 'league', code: string, title: string) => setMade({ what, code, name: title });
  const god = canBringIn(league), card = (what: 'player' | 'class' | 'league') => made?.what === what && <Made code={made.code} name={made.name} />;
  return <div className="share-page">
    <header><span className="pixel-eyebrow">MORE</span><h2 className="page-old-title">Share</h2><p>Send what you made as a code or a small file. Friends open it on this page or from the main menu.</p></header>
    <OpenShare onRead={s => { setGot(s); setNote(''); }} />
    {note && <p className="share-note" role="status">{note}</p>}
    {got?.k === 'league' && <StartShared shared={got} onStart={onStart} onCancel={() => setGot(null)} />}
    {got && got.k !== 'league' && <section className="share-card" aria-label="Shared with you"><span className="pixel-eyebrow">{KIND[got.k].toUpperCase()}</span><h3>{got.n}</h3>
      {got.k === 'class' ? <p>{got.r!.length} prospects, led by {got.r!.slice().sort((a, b) => b.u - a.u).slice(0, 3).map(r => r.p.i).join(', ')}.</p> : <p>Age {got.p!.a}{got.p!.tl ? `, ${got.p!.tl}` : ''}.</p>}
      {!god ? <p>Turn on god mode to bring this in. Leagues that count on the boards keep their own players.</p> : got.k === 'class' ? canUseClass(league, extras)
        ? <div className="share-actions"><button type="button" className="primary" onClick={() => { onChange(league, takeSharedClass(league, extras, got)); setGot(null); setNote(`${got.n} is this year’s draft class now.`); }}>Use it for this year’s draft</button><button type="button" onClick={() => setGot(null)}>Not now</button></div>
        : <p>You can swap the draft class during the season, before draft day.</p>
      : <div className="share-actions">{[...(teamId ? [{ to: teamId, text: 'Put on my team' }] : []), { to: null, text: 'Make a free agent' }].map((x, i) => <button key={x.text} type="button" className={i ? '' : 'primary'} onClick={() => { const r = addSharedPlayer(league, extras, got, x.to); onChange(r.league, r.extras); setGot(null); setNote(`${r.name} is in your league.`); }}>{x.text}</button>)}<button type="button" onClick={() => setGot(null)}>Not now</button></div>}
    </section>}
    <div className="share-grid">
      <section><h3>Your league</h3><p>Every team, player, contract and rule, without games and history.</p>
        <label>Name <input value={name} maxLength={60} onChange={e => setName(e.target.value)} /></label>
        <button type="button" disabled={!name.trim()} onClick={() => make('league', shareLeague(league, extras, name.trim()), name.trim())}>Make a code</button>{card('league')}</section>
      <section><h3>A draft class</h3><p>{extras.draftClass.length ? `This year’s ${extras.draftClass.length} prospects, with their real ratings.` : 'There is no draft class right now. One arrives with the season.'}</p>
        <button type="button" disabled={!extras.draftClass.length} onClick={() => { const title = `Draft class of ${extras.draftClass[0].trueSeason.season}`; make('class', shareClass(extras.draftClass, title), title); }}>Make a code</button>{card('class')}</section>
      <section><h3>A player</h3><p>His ratings, look and badges. His stats stay in your league.</p>
        <label>Name <input list="share-players" value={who} onChange={e => setWho(e.target.value)} placeholder="Type a name" /></label><datalist id="share-players">{who.length > 1 && everyone.filter(p => p.playerId.toLowerCase().includes(who.toLowerCase())).slice(0, 12).map(p => <option key={p.playerId} value={p.playerId}>{displayOverall(p)} OVR</option>)}</datalist>
        <button type="button" disabled={!player} onClick={() => player && make('player', sharePlayer(player), player.playerId)}>Make a code</button>{card('player')}</section>
    </div>
  </div>;
}

/** The main menu's box for a league somebody sent you. */
export function SharedEntry({ onStart }: { onStart: (shared: Shared, teamId: string) => void }) {
  const [got, setGot] = useState<Shared | null>(null);
  if (got?.k === 'league') return <StartShared shared={got} onStart={onStart} onCancel={() => setGot(null)} />;
  return <><OpenShare label="Have a custom league from a friend?" onRead={setGot} />
    {got && <p className="share-note" role="status">{got.n} is a {got.k === 'class' ? 'draft class' : 'player'}. Open it in a god mode league, under More, then Share.</p>}</>;
}
