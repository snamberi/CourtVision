import { useState, type ReactNode } from 'react';
import type { LeagueTeam } from '../simulation/league';
import type { PlayerSeason } from '../simulation/types';
import { displayOverall } from '../simulation/engine/overall';
import { primaryPosition } from '../simulation/teamStatus';
import { PixelIcon } from '../components/PixelIcon';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { TeamLogo } from '../components/TeamLogo';
import { Segments } from './Segments';
import { Sheet } from './Sheet';

export interface TradeSide {
  team: LeagueTeam;
  players: string[];
  /** Picks, swaps and cash in the deal, with their names. */
  assets: { id: string; label: string }[];
  toggle: (playerId: string) => void;
  dropAsset: (id: string) => void;
  /** The pick and cash controls the big page uses too. */
  picks: ReactNode;
  /** Other teams to choose from, when this side can change. */
  choose?: { value: string; label: string; options: { id: string; name: string }[]; onChange: (id: string) => void };
}

/** Building a trade on a phone: what goes and what comes stays in view while you tap players in and out of it. Turned, both
 * rosters stand either side of the deal. */
export function PhoneTrade({ sides, salary, value, scale, notices, answer, answerKey, main, tools, about, details, onPlayer, wide }: {
  sides: [TradeSide, TradeSide]; salary: (playerId: string) => string; value?: (p: PlayerSeason) => number;
  scale: ReactNode; notices?: ReactNode; answer?: ReactNode; /** Changes with every new answer, which opens it. */ answerKey?: string;
  main: { label: string; disabled: boolean; onClick: () => void };
  tools: { label: string; disabled?: boolean; onClick: () => void }[];
  about?: ReactNode; details: ReactNode; onPlayer?: (id: string) => void;
  /** On a computer: both rosters stand either side of the deal, and nothing hides in a sheet. */ wide?: boolean;
}) {
  const [side, setSide] = useState<'0' | '1'>('0'), [kind, setKind] = useState<'players' | 'picks'>('players'), [open, setOpen] = useState<'tools' | 'about' | 'details' | 'answer' | null>(null);
  const [picksFor, setPicksFor] = useState<[boolean, boolean]>([false, false]);
  const [heard, setHeard] = useState(answerKey);
  if (heard !== answerKey && !wide) { setHeard(answerKey); setOpen(answer ? 'answer' : null); }
  const picksButton = <button type="button" className="ph-side ph-toggle" aria-pressed={kind === 'picks'} onClick={() => setKind(k => k === 'picks' ? 'players' : 'picks')}>{kind === 'picks' ? 'Players' : 'Picks'}</button>;
  const face = (p: PlayerSeason) => <PlayerAvatar playerId={p.playerId} teamId={p.teamId} jerseyNumber={p.jerseyNumber} mode="portrait" size={38} />;
  const roster = (s: TradeSide, i: 0 | 1) => { const showPicks = wide ? picksFor[i] : kind === 'picks'; return <section className="ph-trade-roster" aria-label={`${s.team.name} players and picks`} data-shown={side === String(i)}>
    <h2 className="ph-h ph-only-side"><TeamLogo team={s.team} size={20} /><span>{s.team.name}</span>{wide ? <button type="button" className="ph-side ph-toggle" aria-pressed={showPicks} onClick={() => setPicksFor(now => i ? [now[0], !now[1]] : [!now[0], now[1]])}>{showPicks ? 'Players' : 'Picks and cash'}</button> : picksButton}</h2>
    {!showPicks ? <ul className="ph-rows">{[...s.team.seasons].sort((a, b) => displayOverall(b) - displayOverall(a)).map(p => {
      const on = s.players.includes(p.playerId);
      return <li key={p.playerId} className={on ? 'on' : undefined}>{wide && onPlayer && <button type="button" className="ph-face" aria-label={`${p.playerId}’s profile`} title="Open his profile" onClick={() => onPlayer(p.playerId)}>{face(p)}</button>}<button type="button" aria-pressed={on} aria-label={`${on ? 'Take' : 'Put'} ${p.playerId} ${on ? 'out of' : 'in'} the trade`} onClick={() => s.toggle(p.playerId)}>
        {!(wide && onPlayer) && face(p)}
        <span><strong className="ph-name"><span>{p.playerId.split(' ')[0]} </span>{p.playerId.split(' ').slice(1).join(' ')}</strong><small>{primaryPosition(p)} · {p.age} · {salary(p.playerId)}{value && ` · value ${Math.round(value(p))}`}</small></span>
        <b>{displayOverall(p)}</b><i className="ph-tick" aria-hidden="true">{on ? '✓' : '+'}</i></button></li>;
    })}</ul> : <div className="ph-picks">{s.picks}</div>}
  </section>; };
  const deal = (s: TradeSide, label: string) => <div>
    <header>{s.choose ? <label><TeamLogo team={s.team} size={26} /><span><small>{label}</small><select aria-label={s.choose.label} value={s.choose.value} onChange={e => s.choose!.onChange(e.target.value)}>{s.choose.options.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></span></label>
      : <><TeamLogo team={s.team} size={26} /><span><small>{label}</small><strong>{s.team.name}</strong></span></>}</header>
    <ul>{s.players.map(id => <li key={id}><button type="button" onClick={() => s.toggle(id)} aria-label={`Take ${id} out`}><span>{id.split(' ').slice(1).join(' ') || id}</span><small>{salary(id)}</small></button></li>)}
      {s.assets.map(a => <li key={a.id}><button type="button" onClick={() => s.dropAsset(a.id)} aria-label={`Take ${a.label} out`}><span>{a.label}</span></button></li>)}
      {!s.players.length && !s.assets.length && <li className="ph-open-slot">Nobody yet</li>}</ul>
  </div>;
  const two = <section className="ph-deal" aria-label="The deal">{deal(sides[0], 'You send')}<PixelIcon name="trade" size={20} />{deal(sides[1], 'You get')}</section>;
  if (wide) return <div className="ph-trade ph-panes is-wide">
    <div className="ph-pane ph-trade-mine">{roster(sides[0], 0)}</div>
    <div className="ph-pane ph-trade-deal" data-tour="trade">
      {notices}{two}{scale}
      <button type="button" className="ph-main" disabled={main.disabled} onClick={main.onClick}>{main.label}</button>
      <div className="ph-trade-tools">{tools.map(t => <button type="button" className="ph-side" key={t.label} disabled={t.disabled} onClick={t.onClick}>{t.label}</button>)}</div>
      {answer}
      {about && <details className="page-fold" open><summary><strong>What their GM wants</strong></summary><div className="page-fold-body">{about}</div></details>}
      <details className="page-fold"><summary><strong>Cap, depth and full comparison</strong></summary><div className="page-fold-body">{details}</div></details>
    </div>
    <div className="ph-pane ph-trade-theirs">{roster(sides[1], 1)}</div>
  </div>;
  return <div className="ph-trade ph-panes">
    <div className="ph-pane ph-trade-deal" data-tour="trade">
      {notices}
      {two}
      {scale}
      {answer && <button type="button" className="ph-side ph-hear" onClick={() => setOpen('answer')}>What they said</button>}
      <div className="ph-action"><button type="button" className="ph-main" disabled={main.disabled} onClick={main.onClick}>{main.label}</button><button type="button" className="ph-side" aria-haspopup="dialog" onClick={() => setOpen('tools')}>More</button></div>
    </div>
    <div className="ph-trade-tabs">
      <Segments label="Whose players" items={[{ id: '0', label: sides[0].team.name }, { id: '1', label: sides[1].team.name }]} current={side} onPick={setSide} />{picksButton}
    </div>
    <div className="ph-pane ph-trade-mine">{roster(sides[0], 0)}</div>
    <div className="ph-pane ph-trade-theirs">{roster(sides[1], 1)}</div>
    {open === 'tools' && <Sheet title="This trade" onClose={() => setOpen(null)}><div className="ph-list">
      {tools.map(t => <button type="button" key={t.label} disabled={t.disabled} onClick={() => { setOpen(null); t.onClick(); }}>{t.label}</button>)}
      {about && <button type="button" onClick={() => setOpen('about')}>What their GM wants</button>}
      <button type="button" onClick={() => setOpen('details')}>Cap, depth and full comparison</button>
      {onPlayer && [...sides[0].players, ...sides[1].players].map(id => <button type="button" key={id} onClick={() => onPlayer(id)}>{id}’s profile</button>)}
    </div></Sheet>}
    {open === 'answer' && answer && <Sheet title="What they said" onClose={() => setOpen(null)}>{answer}</Sheet>}
    {open === 'about' && <Sheet title="Their front office" onClose={() => setOpen(null)}>{about}</Sheet>}
    {open === 'details' && <Sheet title="Trade details" onClose={() => setOpen(null)}>{details}</Sheet>}
  </div>;
}
