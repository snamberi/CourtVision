import { useEffect, useState, type ReactNode } from 'react';
import { menuArt } from '../../menu/art';
import type { MenuDesign } from '../../menu/design';
import { localProgress, careerProgress } from '../../menu/inProgress';
import { modeById, subModesOf, type ModeEntry } from '../../menu/modeCatalog';
import { modeRecords } from '../../menu/modePresentation';
import { modeOfWeek } from '../../retention/modeOfWeek';
import { formatSeason } from '../../simulation/calendar';
import type { SaveSummary } from '../../storage/saves';
import { hasPlayed } from '../../tutorial/firstGame';
import { Modal } from '../Modal';
import { PixelIcon } from '../PixelIcon';
import { needsThemeChoice, ThemeWelcome } from '../ThemePicker';
import { ChestAndSpins } from './ChestAndSpins';
import { TodayGoals } from './TodayGoals';
import { usePhone } from '../../phone/screen';
import { PhonePlay } from '../../phone/PhonePlay';

const primaryModes = ['franchise', 'career'].map(id => modeById(id)!);
const otherModes = ['legends', 'perfect', 'college', 'milestoneHunt', 'survival', 'story', 'yourCareer'].map(id => modeById(id)!);

interface Props {
  design?: MenuDesign;
  onOpen: (entry: ModeEntry) => void;
  onContinue: () => void;
  onResume: (id: string) => void;
  saves: SaveSummary[];
  busy: string | null;
  playerTools?: ReactNode;
  onWeek?: () => void;
  onSpins?: () => void;
}

export function PlayHub({ design = 'fieldhouse', onOpen, onContinue, onResume, saves, busy, playerTools, onWeek = () => {}, onSpins = () => {} }: Props) {
  const phone = usePhone();
  const [options, setOptions] = useState<ModeEntry | null>(null);
  // Nobody picks a look before their first game any more: it is offered here until they do.
  const [look, setLook] = useState<'offer' | 'open' | null>(() => (needsThemeChoice() && hasPlayed() ? 'offer' : null));
  const [progress] = useState(localProgress);
  const [records] = useState(modeRecords);
  const [career, setCareer] = useState<string>();
  useEffect(() => {
    let live = true;
    import('../../career/storage').then(m => m.listCareers()).then(list => {
      if (!live) return;
      const latest = [...list].sort((a, b) => b.updatedAt - a.updatedAt)[0];
      if (latest) setCareer(careerProgress(list) ?? `${latest.identity.name} · ${latest.years.length} seasons${latest.status === 'retired' ? ' · retired' : ''}`);
    }, () => {});
    return () => { live = false; };
  }, []);
  const latest = saves.filter(save => !save.archived).sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const featured = modeOfWeek();
  const modeInfo: Partial<Record<string, string>> = { ...records, ...progress };
  const status = (entry: ModeEntry) => {
    const note = entry.id === 'career' ? career : modeInfo[entry.id];
    return [entry.id === featured ? '2× XP this week' : undefined, note].filter(Boolean).join(' · ');
  };

  const goals = (
    <TodayGoals busy={!!busy} onOpen={onOpen} onFranchise={latest ? () => onResume(latest.id) : undefined} onWeek={onWeek} />
  );
  const ranked = (
    <button className="arena-row" type="button" disabled={!!busy} onClick={() => onOpen(modeById('ranked')!)}>
      <span className="arena-mode-icon"><PixelIcon name="podium" size={20} /></span>
      <span className="arena-row-copy"><strong>Ranked</strong><small>Enter this week’s Ranked Hunt and climb the season standings.</small></span>
      <span className="arena-chevron" aria-hidden="true">›</span>
    </button>
  );
  const lookRow = <>
    {look && <button className="arena-row" type="button" onClick={() => setLook('open')}>
      <span className="arena-mode-icon"><PixelIcon name="star" size={20} /></span>
      <span className="arena-row-copy"><strong>Pick your look</strong><small>Change the colours and style of the whole game. You can switch any time.</small></span>
      <span className="arena-chevron" aria-hidden="true">›</span>
    </button>}
  </>;
  const windows = <>
    {look === 'open' && <ThemeWelcome onDone={() => setLook(null)} />}
    {options && <Modal label={options.id === 'franchise' ? 'Franchise challenges' : options.title} onClose={() => setOptions(null)} className="arena-dialog">
      <div className="arena-dialog-head"><h2>{options.id === 'franchise' ? 'Franchise challenges' : options.title}</h2><button onClick={() => setOptions(null)}>Close</button></div>
      <div className="arena-option-list">{(options.id === 'franchise' ? subModesOf(options.id) : [options, ...subModesOf(options.id)]).map(entry =>
        <button className="arena-row" type="button" key={entry.id} disabled={!!busy} onClick={() => { setOptions(null); onOpen(entry); }}>
          <span className="arena-mode-icon"><PixelIcon name={entry.icon} size={18} /></span>
          <span className="arena-row-copy"><strong>{entry.title}</strong><small>{entry.desc}</small></span>
          <span className="arena-chevron" aria-hidden="true">›</span>
        </button>)}</div>
    </Modal>}
  </>;
  const pick = (entry: ModeEntry) => { if (subModesOf(entry.id).length) setOptions(entry); else onOpen(entry); };
  if (phone) return <><PhonePlay design={design} latest={latest} saves={saves.length} busy={!!busy} primary={primaryModes} others={[modeById('ranked')!, ...otherModes]} status={status} onOpen={onOpen} onPick={pick} onResume={onResume}
    onContinue={onContinue} onChallenges={() => setOptions(primaryModes[0])} goals={goals} extras={<><ChestAndSpins design={design} onSpins={onSpins} />{lookRow}{playerTools}</>} />{windows}</>;

  return <>
    <div className="arena-heading"><h1>Play</h1>
      <button className="arena-secondary" type="button" disabled={!!busy} onClick={onContinue}>
        <PixelIcon name="list" size={17} />Saved leagues{saves.length > 0 && <> <span className="arena-count">{saves.length}</span></>}
      </button>
    </div>
    {latest && <button className="arena-resume" type="button" aria-labelledby="resume-label resume-league" disabled={!!busy} onClick={() => onResume(latest.id)}>
      <span className="arena-mode-icon"><PixelIcon name="play" size={16} /></span>
      <span><strong id="resume-label">Resume league</strong><small id="resume-league">{[latest.name, latest.controlledTeamName, latest.season && formatSeason(latest.season)].filter(Boolean).join(' · ')}</small></span>
      <span className="arena-chevron" aria-hidden="true">›</span>
    </button>}
    <div className="arena-primary-modes">
      {primaryModes.map(entry => <button key={entry.id} className={`arena-primary-mode arena-primary-${entry.id}`} type="button"
        aria-labelledby={`play-${entry.id}`} aria-describedby={`play-${entry.id}-description`} disabled={!!busy} onClick={() => onOpen(entry)}>
        <img className="arena-mode-art" src={menuArt(entry.id, design)} alt="" />
        <span className="arena-primary-copy">
          <strong id={`play-${entry.id}`}>{entry.title}</strong>
          <span id={`play-${entry.id}-description`} className="arena-primary-description">{entry.desc}</span>
          <span className="arena-primary-action">{entry.id === 'franchise' ? 'New franchise' : 'Open career'} <span aria-hidden="true">→</span></span>
          {status(entry) && <small className="arena-mode-status">{status(entry)}</small>}
        </span>
      </button>)}
    </div>
    {goals}
    <ChestAndSpins design={design} onSpins={onSpins} />
    {ranked}
    {lookRow}
    {playerTools}
    <section className="arena-section" aria-labelledby="other-modes">
      <h2 id="other-modes">More modes</h2>
      <div className="arena-mode-grid">
        {otherModes.map(entry => <button key={entry.id} className="arena-row" type="button" aria-labelledby={`play-${entry.id}`} aria-describedby={`play-${entry.id}-description`} disabled={!!busy} onClick={() => {
          if (subModesOf(entry.id).length) setOptions(entry);
          else onOpen(entry);
        }}>
          <span className="arena-mode-icon"><PixelIcon name={entry.icon} size={19} /></span>
          <span className="arena-row-copy"><strong id={`play-${entry.id}`}>{entry.title}</strong><small id={`play-${entry.id}-description`}>{entry.desc}</small>{status(entry) && <small className="arena-mode-status">{status(entry)}</small>}</span>
          <span className="arena-chevron" aria-hidden="true">›</span>
        </button>)}
        <button className="arena-row" type="button" aria-label="Franchise challenges" disabled={!!busy} onClick={() => setOptions(primaryModes[0])}>
          <span className="arena-mode-icon"><PixelIcon name="hammer" size={19} /></span>
          <span className="arena-row-copy"><strong>Franchise challenges</strong><small>Rebuilds, dynasty runs, all-time drafts and more.</small></span>
          <span className="arena-chevron" aria-hidden="true">›</span>
        </button>
      </div>
    </section>
    {windows}
  </>;
}
