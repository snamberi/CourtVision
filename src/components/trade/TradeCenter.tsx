import { useState } from 'react';
import type { League } from '../../simulation/league';
import type { GMLeagueExtras, TradeProposal } from '../../simulation/gm';
import { TradePage } from '../TradePage';
import { TradeOffersPage } from '../TradeOffersPage';
import { TradeBlockPage } from '../TradeBlockPage';
import { ThreeTeamTradePage } from '../ThreeTeamTradePage';
import { FindTrade } from './FindTrade';
import { TradeRumors } from './TradeRumors';
import { TradeReactions } from './TradeReactions';
import { Fold } from '../page/Fold';
import { usePhone } from '../../phone/screen';
import type { TradePart } from '../../navigation/menu';
import './tradeCenter.css';

/**
 * The Trade Center: every way to make a deal in one place. Its parts are pages of the app (so old links, shortcuts
 * and the back button land in the right one), and the deal on your desk stays put while you look around.
 */
export function TradeCenter({ part, onPart, league, extras, controlledTeamId, sandboxMode, recallKey, onChange, onSelectPlayer, onToast, onOnlineOffer }: {
  part: TradePart; onPart: (part: TradePart) => void; league: League; extras: GMLeagueExtras;
  /** The team you run, if any. God mode may also trade between any two others. */
  controlledTeamId: string | null; sandboxMode: boolean; recallKey?: string;
  onChange: (league: League, extras: GMLeagueExtras) => void; onSelectPlayer: (id: string) => void;
  onToast?: (message: string, tone?: 'info' | 'success' | 'error') => void; onOnlineOffer?: (proposal: TradeProposal) => Promise<string>;
}) {
  const [desk, setDesk] = useState<{ n: number; start?: TradeProposal; partner?: string }>({ n: 0 }), [target, setTarget] = useState<string | null>(null);
  const phone = usePhone();
  const runs = controlledTeamId && league.teams.some(t => t.teamId === controlledTeamId) ? controlledTeamId : null;
  const three = part === 'threeTeam', building = part === 'trade' || three;
  const reaction = extras.lastReaction?.season === league.season ? extras.lastReaction : undefined;
  // Each builder opens the first time you need it, then keeps your deal while you look around.
  const [opened, setOpened] = useState({ two: false, three: false }), two = opened.two || part === 'trade', threeOpen = opened.three || three;
  if (two !== opened.two || threeOpen !== opened.three) setOpened({ two, three: threeOpen });
  const noTeam = <p className="empty-state">Take a team to use this part of the Trade Center.</p>;
  return <div className="trade-center">
    {building && runs && !(phone && !three) && <div className="deal-size" role="group" aria-label="How many teams">
      <button type="button" aria-pressed={!three} onClick={() => onPart('trade')}>Two teams</button><button type="button" aria-pressed={three} onClick={() => onPart('threeTeam')}>Three or four teams</button></div>}
    {two && <div hidden={part !== 'trade'}><TradePage key={desk.n} start={desk.start} partner={desk.partner} recallKey={desk.n ? undefined : recallKey} league={league} extras={extras} controlledTeamId={runs ?? (sandboxMode ? null : controlledTeamId)}
      sandboxMode={sandboxMode} onSelectPlayer={onSelectPlayer} onChange={onChange} onToast={onToast} onOnlineOffer={onOnlineOffer} onMoreTeams={runs ? () => onPart('threeTeam') : undefined} /></div>}
    {threeOpen && <div hidden={!three}><ThreeTeamTradePage league={league} extras={extras} controlledTeamId={runs} sandboxMode={sandboxMode} onChange={onChange} /></div>}
    {part === 'tradeFind' && (runs ? <FindTrade league={league} extras={extras} me={runs} target={target} onTarget={setTarget} onChange={onChange} onSelectPlayer={onSelectPlayer} onBuild={p => { setDesk(d => ({ n: d.n + 1, start: p })); onPart('trade'); }} /> : noTeam)}
    {part === 'tradeOffers' && <TradeOffersPage league={league} extras={extras} controlledTeamId={runs} onChange={onChange} />}
    {part === 'tradeBlock' && <TradeBlockPage league={league} extras={extras} controlledTeamId={runs} manageAny={sandboxMode} onChange={onChange} onSelectPlayer={onSelectPlayer} />}
    {part === 'tradeRumors' && <TradeRumors league={league} extras={extras} me={runs} onFind={id => { setTarget(id); onPart('tradeFind'); }} onCall={team => { setDesk(d => ({ n: d.n + 1, partner: team })); onPart('trade'); }} />}
    {reaction && part !== 'tradeRumors' && !(phone && part === 'trade') && <Fold title="Your latest trade" icon="news" open note="What your fans, players and owner say"><TradeReactions reaction={reaction} /></Fold>}
  </div>;
}
