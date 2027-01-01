import type { ReactNode } from 'react';
import { TeamText } from '../components/TeamLink';

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d={d} /></svg>;
const ICONS = {
  play: 'M7 4v16l13-8z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z', back: 'M6 5h2v14H6zM19 5v14L9 12z', next: 'M16 5h2v14h-2zM5 5v14l10-7z',
  loud: 'M4 9v6h4l5 5V4L8 9zM16 8c2 2 2 6 0 8M16 7l1.4-1.4c3.6 3.6 3.6 9.2 0 12.8L16 17c2.6-2.8 2.6-7.2 0-10z', mute: 'M4 9v6h4l5 5V4L8 9zM21 9.4 19.6 8 17.5 10.1 15.4 8 14 9.4l2.1 2.1L14 13.6 15.4 15l2.1-2.1 2.1 2.1 1.4-1.4-2.1-2.1z',
  big: 'M4 4h7v2H6v5H4zM20 20h-7v-2h5v-5h2z', small: 'M9 4h2v7H4V9h5zM15 20h-2v-7h7v2h-5z', end: 'M4 5v14l8-7zM12 5v14l8-7z',
};

/** Under the court on a phone: the controls you use while a game plays, big enough for a thumb, and the call of the play. */
export function PhoneWatchBar(p: {
  playing: boolean; finished: boolean; speed: number; sound: boolean; big: boolean; call: string;
  onPlay: () => void; onBack: () => void; onNext?: () => void; onSpeed: () => void; onSound: () => void; onBig: () => void; onSkip: () => void; children?: ReactNode; /** On a computer the call stands beside the buttons. */ wide?: boolean;
}) {
  return <div className="ph-watch-bar">
    <div className="ph-watch-keys" role="group" aria-label="Playback">
      <button type="button" onClick={p.onBack} aria-label="Previous possession"><Icon d={ICONS.back} /></button>
      <button type="button" className="is-main" onClick={p.onPlay} aria-label={p.finished ? 'Replay game' : p.playing ? 'Pause' : 'Play'}><Icon d={p.playing ? ICONS.pause : ICONS.play} /></button>
      <button type="button" onClick={p.onNext} disabled={!p.onNext} aria-label="Next highlight"><Icon d={ICONS.next} /></button>
      <button type="button" onClick={p.onSpeed} aria-label={`Speed ${p.speed}×, change`}><b>{p.speed}×</b></button>
      <button type="button" onClick={p.onSound} aria-pressed={p.sound} aria-label={p.sound ? 'Sound on' : 'Sound off'}><Icon d={p.sound ? ICONS.loud : ICONS.mute} /></button>
      <button type="button" className="ph-only-side" onClick={p.onBig} aria-pressed={p.big} aria-label={p.big ? 'Show the panels' : 'Bigger court'}><Icon d={p.big ? ICONS.small : ICONS.big} /></button>
      <button type="button" className="is-skip" onClick={p.onSkip}>{p.finished ? 'Box score' : 'Skip'}</button>
    </div>
    <p className="ph-call" aria-hidden="true"><TeamText text={p.call} /></p>
  </div>;
}
