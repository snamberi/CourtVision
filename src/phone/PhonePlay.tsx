import { useState, type ReactNode } from 'react';
import { menuArt } from '../menu/art';
import type { MenuDesign } from '../menu/design';
import type { ModeEntry } from '../menu/modeCatalog';
import { formatSeason } from '../simulation/calendar';
import type { SaveSummary } from '../storage/saves';
import { PixelIcon } from '../components/PixelIcon';
import { SegmentView } from './Segments';

/** The Play page on a phone: back into your league with one tap, the two big modes beside each other, then the goals, the
 * other modes and the daily extras, one at a time. */
export function PhonePlay({ design, latest, saves, busy, primary, others, status, onOpen, onPick, onResume, onContinue, onChallenges, goals, extras }: {
  design: MenuDesign; latest?: SaveSummary; saves: number; busy: boolean; primary: ModeEntry[]; others: ModeEntry[]; status: (entry: ModeEntry) => string;
  onOpen: (entry: ModeEntry) => void; onPick: (entry: ModeEntry) => void; onResume: (id: string) => void; onContinue: () => void; onChallenges: () => void; goals: ReactNode; extras: ReactNode;
}) {
  const [part, setPart] = useState<'goals' | 'modes' | 'extras'>('goals');
  return <div className="ph-play ph-panes">
    <div className="ph-pane">
      <h1 className="ph-sr">Play</h1>
      {latest && <section className="ph-hero" aria-label="Your league">
        <img src={menuArt('scene-arena', design)} alt="" />
        <h2>{latest.controlledTeamName ?? latest.name}</h2>
        <p>{[latest.controlledTeamName && latest.name, latest.season && formatSeason(latest.season)].filter(Boolean).join(' · ')}</p>
        <div className="ph-match-actions"><button type="button" className="ph-main" disabled={busy} onClick={() => onResume(latest.id)}><PixelIcon name="play" size={18} />Continue</button>
          <button type="button" className="ph-side" disabled={busy} onClick={onContinue}>Leagues{saves > 1 && ` ${saves}`}</button></div>
      </section>}
      <div className={`ph-modes ${latest ? '' : 'is-tall'}`}>{primary.map(entry => <button type="button" key={entry.id} disabled={busy} onClick={() => onOpen(entry)}>
        <img src={menuArt(entry.id, design)} alt="" /><span><strong>{entry.id === 'career' ? 'Career' : entry.title}</strong><small>{entry.id === 'franchise' ? latest ? 'Start a new league' : 'Run an NBA team' : status(entry) || 'Be one player'}</small></span></button>)}</div>
    </div>
    <div className="ph-pane">
      <SegmentView label="More to play" current={part} onPick={setPart} items={[{ id: 'goals', label: 'Today' }, { id: 'modes', label: 'More modes' }, { id: 'extras', label: 'Extras' }]}>
        {part === 'goals' && goals}
        {part === 'modes' && <div className="ph-tiles ph-mode-tiles">{others.map(entry => <button type="button" key={entry.id} disabled={busy} onClick={() => onPick(entry)}>
          <PixelIcon name={entry.icon} size={22} /><span>{entry.title}</span>{status(entry) && <small>{status(entry)}</small>}</button>)}
          <button type="button" disabled={busy} onClick={onChallenges}><PixelIcon name="hammer" size={22} /><span>Franchise challenges</span></button></div>}
        {part === 'extras' && <div className="ph-extras">{extras}</div>}
      </SegmentView>
    </div>
  </div>;
}
