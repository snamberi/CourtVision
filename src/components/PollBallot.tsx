import type { Poll } from '../cloud/playerVoice';

export function PollBallot({ poll, picked, recorded, busy, disabled, onChoose, onVote }: {
  poll: Pick<Poll, 'id' | 'question' | 'options' | 'scheduled_close_at'>;
  picked?: number; recorded?: number; busy?: boolean; disabled?: boolean;
  onChoose?: (option: number) => void; onVote?: () => void;
}) {
  return <fieldset className="player-voice-poll" disabled={disabled || !!recorded || busy}>
    <legend>{poll.question}</legend>
    {poll.scheduled_close_at && <p>Voting closes <time dateTime={poll.scheduled_close_at}>{new Date(poll.scheduled_close_at).toLocaleString()}</time></p>}
    {poll.options.map((option, index) => <label key={index}>
      <input type="radio" name={poll.id} checked={(recorded ?? picked) === index + 1} onChange={() => onChoose?.(index + 1)} />
      {option}
    </label>)}
    {recorded ? <p role="status">Vote recorded.</p>
      : onVote && <button className="primary" disabled={!picked} onClick={onVote}>{busy ? 'Saving vote…' : 'Vote'}</button>}
  </fieldset>;
}
