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
export function PhonePlay({ design, latest, saves, busy, primary, others, status, onOpen, onPick, onResume, onContinue, onChallenges, goals, extras, wide }: {
  design: MenuDesign; latest?: SaveSummary; saves: number; busy: boolean; primary: ModeEntry[]; others: ModeEntry[]; status: (entry: ModeEntry) => string;
  onOpen: (entry: ModeEntry) => void; onPick: (entry: ModeEntry) => void; onResume: (id: string) => void; onContinue: () => void; onChallenges: () => void; goals: ReactNode; extras: ReactNode; /** On a computer: all of it on one page. */ wide?: boolean;
}) {
  const [part, setPart] = useState<'goals' | 'modes' | 'extras'>('goals');
  const tiles = <div className="ph-tiles ph-mode-tiles">{others.map(entry => <button type="button" key={entry.id} disabled={busy} title={wide ? entry.desc : undefined} onClick={() => onPick(entry)}>
    <PixelIcon name={entry.icon} size={wide ? 26 : 22} /><span>{entry.title}</span>{status(entry) && <small>{status(entry)}</small>}</button>)}
    <button type="button" disabled={busy} onClick={onChallenges}><PixelIcon name="hammer" size={wide ? 26 : 22} /><span>Franchise challenges</span></button></div>;
  return <div className={`ph-play ph-panes ${wide ? 'is-wide' : ''}`}>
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
      {!latest && <button type="button" className="ph-more" disabled={busy} onClick={onContinue}>Saved leagues</button>}
    </div>
    {wide ? <><div className="ph-pane">{goals}</div><div className="ph-wide-more"><h2 className="ph-h">More ways to play</h2>{tiles}{extras}</div></> : <div className="ph-pane">
      <SegmentView label="More to play" current={part} onPick={setPart} items={[{ id: 'goals', label: 'Today' }, { id: 'modes', label: 'More modes' }, { id: 'extras', label: 'Extras' }]}>
        {part === 'goals' && goals}
        {part === 'modes' && tiles}
        {part === 'extras' && <div className="ph-extras">{extras}</div>}
      </SegmentView>
    </div>}
  </div>;
}
