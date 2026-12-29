import type { League } from '../../simulation/league';
import type { GMLeagueExtras } from '../../simulation/gm';
import type { PlayerSeason } from '../../simulation/types';
import { marketPrice } from '../../simulation/pricing';
import { priceNotes } from '../../simulation/priceTalk';

/** Why a player costs what he costs, in a few short lines: green lifts the price, red holds it down. */
export function PriceWhy({ player, league, extras }: { player: PlayerSeason; league: League; extras: GMLeagueExtras }) {
  const price = Math.round(marketPrice(player, league, extras));
  return <div className="price-why" role="group" aria-label={`What ${player.playerId} costs and why`}>
    <b>Why {player.playerId} costs {price >= 35 ? 'a lot' : price >= 12 ? 'something' : price >= 2 ? 'little' : 'next to nothing'}{extras.tradeSettings.showValues && <span title="100 is a star of this league in top form">Value {price}</span>}</b>
    <ul>{priceNotes(player, league, extras).map(n => <li key={n.text} className={n.up ? 'up' : 'down'}>{n.text}</li>)}</ul>
  </div>;
}
