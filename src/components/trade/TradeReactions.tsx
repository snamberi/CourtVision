import type { TradeReaction } from '../../simulation/tradeReactions';

const face = (delta: number) => delta >= 3 ? 'Love it' : delta > 0 ? 'Like it' : delta === 0 ? 'Even' : delta > -3 ? 'Unsure' : 'Hate it';
/** What your latest trade stirred up. */
export function TradeReactions({ reaction }: { reaction: TradeReaction }) {
  const lines = [['Fans', reaction.fans], ['Locker room', reaction.room], ['Owner', reaction.owner]] as const;
  return <section className="trade-reactions" aria-label="Reactions to your latest trade">
    <p><b>{reaction.got.join(', ') || 'Nobody'}</b> in, <b>{reaction.gave.join(', ') || 'nobody'}</b> out <small>with {reaction.with}</small></p>
    <ul>{lines.map(([who, r]) => <li key={who} className={r.delta > 0 ? 'up' : r.delta < 0 ? 'down' : ''}><strong>{who}</strong><span>{r.text}</span><em>{face(r.delta)}</em></li>)}</ul>
  </section>;
}
