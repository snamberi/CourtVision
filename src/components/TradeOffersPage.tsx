import { PixelIcon } from './PixelIcon';
import { TeamText } from './TeamLink';
import { useState } from 'react';
import type { League } from '../simulation/league';
import type { GMLeagueExtras, TradeProposal, FutureDraftPick } from '../simulation/gm';
import { validateTrade, evaluateTradeSides, futureAssetValue, isTradeDeadlinePassed } from '../simulation/gm';
import type { PlayerSeason } from '../simulation/types';
import { tradeVerdict, TradePlayerCompareTable } from './gmShared';
import { offerKey } from '../simulation/aiGM';
import { completeTrade } from '../simulation/tradeDesk';
import { marketPrice } from '../simulation/pricing';

interface Props {
  league: League;
  extras: GMLeagueExtras;
  controlledTeamId: string | null;
  onChange: (league: League, extras: GMLeagueExtras) => void;
}

function pickLabel(pick: FutureDraftPick): string {
  return `${pick.year} Round ${pick.round}${pick.protection ? ` (${pick.protection.label})` : ''}`;
}

function PickList({ title, picks, value, showValues }: { showValues: boolean; title: string; picks: FutureDraftPick[]; value: (pick: FutureDraftPick) => number }) {
  if (picks.length === 0) return null;
  return (
    <div>
      <h5 className="stats-subheading">{title}</h5>
      <ul className="badge-grid" style={{ listStyle: 'none', padding: 0 }}>
        {picks.map((p) => (
          <li key={p.id} className="badge-chip">{pickLabel(p)} {showValues && <> (value {Math.round(value(p))})</>}</li>
        ))}
      </ul>
    </div>
  );
}

export function TradeOffersPage({ league, extras, controlledTeamId, onChange }: Props) {
  const [message, setMessage] = useState<string | null>(null);
  const offers = extras.pendingTradeOffers.filter(o => !!controlledTeamId && (o.teamAId === controlledTeamId || o.teamBId === controlledTeamId));
  const pickValue = (pick: FutureDraftPick) => futureAssetValue(league, extras, pick.id, '');

  const decline = (offer: TradeProposal) => {
    if (!offers.includes(offer)) return;
    // Remembered for the season (the last 40), so the same deal isn't pitched again.
    const declinedOffers = [...(extras.declinedOffers ?? []).filter(k => k.startsWith(`${league.season}|`)), offerKey(league, offer)].slice(-40);
    onChange(league, { ...extras, pendingTradeOffers: extras.pendingTradeOffers.filter((o) => o !== offer), declinedOffers });
    setMessage('Offer declined.');
  };

  const accept = (offer: TradeProposal) => {
    if (!offers.includes(offer) || isTradeDeadlinePassed(league)) return;
    const validation = validateTrade(league, extras, offer, controlledTeamId);
    if (!validation.valid) {
      setMessage(`Can't accept: ${validation.reasons.join(' ')}`);
      onChange(league, { ...extras, pendingTradeOffers: extras.pendingTradeOffers.filter((o) => o !== offer) });
      return;
    }
    const { league: newLeague, extras: newExtras } = completeTrade(league, extras, offer, controlledTeamId);
    onChange(newLeague, { ...newExtras, pendingTradeOffers: newExtras.pendingTradeOffers.filter((o) => o !== offer) });
    setMessage('Trade accepted.');
  };

  if (!controlledTeamId) {
    return <p className="empty-state">Incoming trade offers are available when you control a team.</p>;
  }

  const findSeasons = (teamId: string, playerIds: string[]) => {
    const team = league.teams.find((t) => t.teamId === teamId);
    return playerIds.map((id) => team?.seasons.find((s) => s.playerId === id)).filter((s): s is PlayerSeason => !!s);
  };
  const findPicks = (pickIds: string[] | undefined) =>
    (pickIds ?? []).map((id) => extras.futurePicks?.find((p) => p.id === id)).filter((p): p is FutureDraftPick => !!p);

  const deadlinePassed = isTradeDeadlinePassed(league);
  const showValues = extras.tradeSettings.showValues === true, price = showValues ? (p: PlayerSeason) => marketPrice(p, league, extras) : undefined;

  return (
    <div>
      {deadlinePassed && <p className="calendar-banner">Trade deadline has passed for this season - offers can no longer be accepted.</p>}
      {offers.length === 0 && <p className="empty-state">No trade offers right now. Teams call as the season goes on.</p>}
      {offers.map((offer, i) => {
        const youGiveUp = offer.teamAId === controlledTeamId ? offer.playersFromA : offer.playersFromB;
        const youReceive = offer.teamAId === controlledTeamId ? offer.playersFromB : offer.playersFromA;
        const picksYouGiveUp = offer.teamAId === controlledTeamId ? offer.picksFromA : offer.picksFromB;
        const picksYouReceive = offer.teamAId === controlledTeamId ? offer.picksFromB : offer.picksFromA;
        const partnerTeamId = offer.teamAId === controlledTeamId ? offer.teamBId : offer.teamAId;
        const partnerName = league.teams.find((t) => t.teamId === partnerTeamId)?.name ?? partnerTeamId;
        const giveSeasons = findSeasons(controlledTeamId, youGiveUp);
        const receiveSeasons = findSeasons(partnerTeamId, youReceive);
        const givePicks = findPicks(picksYouGiveUp);
        const receivePicks = findPicks(picksYouReceive);
        // Judged from your own team's situation, the same way the AI front offices judge it.
        const sides = evaluateTradeSides(league, extras, offer);
        const mine = sides.a.teamId === controlledTeamId ? sides.a : sides.b;
        const verdict = tradeVerdict(mine.give, mine.receive);
        return (
          <div key={i} className="trade-comparison-block">
            <p className="hint-text">Offer from <TeamText text={partnerName} /></p>
            {offer.note && <p className="trade-offer-note"><PixelIcon name="phone" size={12} /> <TeamText text={offer.note} /></p>}
            <div className={`trade-verdict ${verdict.className}`}>{verdict.label}</div>
            <div className="trade-compare-columns">
              <div>
                <TradePlayerCompareTable value={price} title="You give up" players={giveSeasons} />
                <PickList showValues={showValues} title="Picks you give up" picks={givePicks} value={pickValue} />
              </div>
              <div>
                <TradePlayerCompareTable value={price} title="You receive" players={receiveSeasons} />
                <PickList showValues={showValues} title="Picks you receive" picks={receivePicks} value={pickValue} />
              </div>
            </div>
            <div className="trade-actions">
              <button className="primary" disabled={deadlinePassed} onClick={() => accept(offer)}>Accept</button>
              <button onClick={() => decline(offer)}>Decline</button>
            </div>
          </div>
        );
      })}
      {message && <p className="hint-text"><TeamText text={message} /></p>}
    </div>
  );
}
