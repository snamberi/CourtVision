import { VOTER_TYPES, type AwardVote } from '../simulation/awardVoting';

/** How each kind of voter cast its first-place votes: "Numbers voters · Luka Dončić 14, Domantas Sabonis 9". */
export function VoterSplit({ vote, title = 'How the voters split' }: { vote: AwardVote | null | undefined; title?: string }) {
  if (!vote?.blocs?.length) return null;
  const nameOf = (id: string) => vote.lines.find(l => l.id === id)?.id ?? id;
  return <div className="voter-split">
    <h5>{title}</h5>
    <ul>{VOTER_TYPES.map(type => {
      const bloc = vote.blocs!.find(b => b.type === type.id);
      return bloc && <li key={type.id} title={`${bloc.voters} voters who ${type.about}`}>
        <b>{type.label}</b><small>{type.about}</small>
        <span>{bloc.first.map(([id, n]) => `${nameOf(id)} ${n}`).join(' · ')}</span>
      </li>;
    })}</ul>
  </div>;
}
