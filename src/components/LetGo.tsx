import { useState } from 'react';
import type { SalaryCapSettings, Contract } from '../simulation/gm';
import type { PlayerSeason } from '../simulation/types';
import { buyoutOf, owed, stretchOf, type DeadMoney, type WayOut } from '../simulation/tradeMoney';
import { shortMoney } from '../lib/humanize';
import './letGo.css';

const years = (n: number) => `${n} year${n === 1 ? '' : 's'}`, cost = (d: DeadMoney) => `${shortMoney(d.salary)} a year, ${years(d.years)}`;

/** The ways to let a player go. When he still has money coming, each one says what stays on your books before you choose. */
export function LetGo({ player, contract, cap, label, onPick, ask, disabled, title }: {
  player: PlayerSeason; contract?: Contract; cap?: SalaryCapSettings; label: string; onPick: (way: WayOut) => void; /** Always ask first, even when he costs nothing. */ ask?: boolean; disabled?: boolean; title?: string;
}) {
  const [open, setOpen] = useState(false);
  const full = cap ? owed(cap, player, contract) : null;
  if (!open) return <button type="button" disabled={disabled} title={title} onClick={() => (full || ask ? setOpen(true) : onPick('waive'))}>{label}</button>;
  const pick = (way: WayOut) => { setOpen(false); onPick(way); };
  if (!full || !cap) return <span className="waive-confirm"><button className="danger" onClick={() => pick('waive')}>Confirm waive</button><button onClick={() => setOpen(false)}>Cancel</button></span>;
  const deal = buyoutOf(cap, player, contract);
  return <div className="let-go" role="group" aria-label={`Let ${player.playerId} go`}>
    <button type="button" className="danger" onClick={() => pick('waive')}><b>Waive</b><span>{cost(full)}</span></button>
    <button type="button" onClick={() => pick('stretch')}><b>Stretch</b><span>{cost(stretchOf(full))}</span></button>
    {deal ? <button type="button" onClick={() => pick('buyout')}><b>Buy out</b><span>{cost(deal)}</span></button> : <small>No buyout: he wants every dollar of his deal.</small>}
    <button type="button" onClick={() => setOpen(false)}>Keep him</button>
  </div>;
}

/** What players you let go still cost you. */
export function DeadMoneyList({ team }: { team: { deadMoney?: DeadMoney[] } }) {
  if (!team.deadMoney?.length) return null;
  return <section className="dead-money"><h4>Still on your books</h4>
    <ul>{team.deadMoney.map(d => <li key={d.id}><b>{d.id}</b><span>{cost(d)}</span></li>)}</ul></section>;
}
