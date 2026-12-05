import { nativeLookMode, type LookMode } from '../theme/skins';
import { useEffect, useRef, useState } from 'react';
import './themePicker.css';
import { Modal } from './Modal';
import { STARTER_THEME_IDS, THEME_BY_ID, THEME_EVENT, readLookMode, setLookMode, readTheme, setTheme, applyTheme, themeLevel, themeTrophies, themeOpen, visibleThemes, type ThemeId, type ThemeSpec } from '../theme/themes';
import { totalTrophies } from '../profile/trophyRoad';
import { levelFor, totalXp, PROFILE_EVENT } from '../profile/profile';

const starterThemes = STARTER_THEME_IDS.map(id => THEME_BY_ID.get(id)!);
const standardTheme = (theme: ThemeSpec) => !theme.season && !theme.shop && !theme.staff;

/** The theme picked in this browser, following changes made anywhere (the picker, another tab). */
export function useTheme(): ThemeId {
  const [id, setId] = useState<ThemeId>(() => readTheme() ?? 'original');
  useEffect(() => {
    const sync = () => setId(readTheme() ?? 'original');
    window.addEventListener(THEME_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(THEME_EVENT, sync); window.removeEventListener('storage', sync); };
  }, []);
  return id;
}

/** The player's level (looks on the Level Road open with it). */
function useLevel(): number {
  const [level, setLevel] = useState(() => levelFor(totalXp()).level);
  useEffect(() => {
    const sync = () => setLevel(levelFor(totalXp()).level);
    window.addEventListener(PROFILE_EVENT, sync);
    return () => window.removeEventListener(PROFILE_EVENT, sync);
  }, []);
  return level;
}

/** A small Court Vision screen drawn in a theme's own colours and fonts, so every card previews its look. */
function Preview({ t, mode }: { t: ThemeSpec; mode: LookMode }) {
  return <span className="theme-preview" data-theme-preview={t.id} data-preview-mode={mode} aria-hidden="true">
    <span className="tp-top"><i />COURT VISION<span>01</span></span>
    <span className="tp-scene" />
    <span className="tp-stats"><span className="tp-row"><b>S. Curry</b><em>96</em></span>
      <span className="tp-row"><b>J. Brown</b><em>88</em></span></span>
    <span className="tp-btn">Play <span>→</span></span>
  </span>;
}

/** The looks as radio cards. Picking one applies it to the whole app straight away; road looks open with the level. */
export function ThemePicker({ value, onPick, level, trophies = totalTrophies(), themes = visibleThemes() }: { value: ThemeId; onPick: (id: ThemeId) => void; level: number; trophies?: number; themes?: ThemeSpec[] }) {
  const [mode, updateMode] = useState(readLookMode);
  useEffect(() => { const sync = () => updateMode(readLookMode()); window.addEventListener(THEME_EVENT, sync); window.addEventListener('storage', sync); return () => { window.removeEventListener(THEME_EVENT, sync); window.removeEventListener('storage', sync); }; }, []);
  // The previews use each theme's fonts; load them (small, bundled) so the cards look right.
  useEffect(() => { for (const t of themes) void t.loadFonts?.().catch(() => null); }, [themes]);
  const eventThemes = themes.filter(t => t.season || t.shop);
  const developerThemes = themes.filter(t => t.staff);
  const renderCards = (list: ThemeSpec[]) => <div className="theme-picker">{list.map(t => {
    const need = themeLevel(t.id), cups = themeTrophies(t.id), locked = !themeOpen(t.id, level, trophies), on = value === t.id;
    const requirement = t.season ? `Season tier ${t.season.tier}` : t.shop ? 'Event shop' : cups ? `${cups / 1000}K trophies` : `LV ${need}`;
    return <button key={t.id} type="button" role="radio" aria-checked={on} disabled={locked} title={t.blurb}
      className={`theme-card ${on ? 'selected' : ''} ${locked ? 'locked' : ''}`} onClick={() => onPick(t.id)}>
      <span className={`theme-preview-wrap ${on || locked ? 'tagged' : ''}`}><Preview t={t} mode={mode ?? nativeLookMode(t.id)} />
        {on ? <i className="theme-tag on">In use</i> : locked && <i className="theme-tag">{requirement}</i>}</span>
      <span className="theme-card-head"><b>{t.name}</b></span>
      <span className="theme-card-blurb">{t.blurb}</span>
    </button>;
  })}</div>;
  return <>
    <div className="hunt-pills" role="group" aria-label="Appearance brightness">{(['light', 'dark'] as const).map(m =>
      <button key={m} type="button" aria-pressed={(mode ?? nativeLookMode(value)) === m} className={`hunt-pill ${(mode ?? nativeLookMode(value)) === m ? 'on' : ''}`}
        onClick={() => { updateMode(m); setLookMode(m); }}>{m === 'light' ? 'Light' : 'Dark'}</button>)}</div>
    <div className="theme-groups" role="radiogroup" aria-label="App look">
      {renderCards(themes.filter(standardTheme))}
      {eventThemes.length > 0 && <details><summary>Event and season themes</summary>{renderCards(eventThemes)}</details>}
      {developerThemes.length > 0 && <details><summary>Developer themes</summary>{renderCards(developerThemes)}</details>}
    </div>
  </>;
}

/** The profile's "App look" section: every look, the road ones locked until their level. */
export function ThemeSection() {
  const id = useTheme(), level = useLevel();
  const trophies = totalTrophies();
  const list = visibleThemes().filter(standardTheme);
  const open = list.filter(t => themeOpen(t.id, level, trophies)).length;
  return <div className="profile-picker theme-section"><h3 className="hunt-subhead">App look <small>{open} of {list.length} standard themes unlocked</small></h3>
    <ThemePicker value={id} onPick={setTheme} level={level} trophies={trophies} />
  </div>;
}

/** First visit: pick a look before anything else (shown once; the original stays if you just continue). */
export function ThemeWelcome({ onDone }: { onDone: () => void }) {
  const [id, setId] = useState<ThemeId>(() => readTheme() ?? 'original');
  const level = useLevel();
  const keepRef = useRef<HTMLButtonElement>(null);
  const keep = () => { setTheme(id); onDone(); };
  useEffect(() => {
    keepRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') keep(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Try a look on the whole app while choosing; it is saved on "Play in this look".
  const pick = (next: ThemeId) => { setId(next); applyTheme(next); };
  return <div className="share-modal theme-welcome" role="dialog" aria-modal="true" aria-labelledby="theme-welcome-title">
    <div className="share-box">
      <h2 id="theme-welcome-title">Pick your look</h2>
      <p className="hint-text">Try each look here. To change it later, open More, then Closet, then App look.</p>
      <ThemePicker value={id} onPick={pick} level={level} themes={starterThemes} />
      <div className="contest-actions"><button ref={keepRef} className="primary" onClick={keep}>Play in this look</button></div>
    </div>
  </div>;
}

/** Whether the first-visit picker still has to be shown. */
export const needsThemeChoice = () => readTheme() === null;

/** The masthead's "Theme: <name>" chip: opens every look in a dialog. */
export function ThemeChip() {
  const id = useTheme();
  const [open, setOpen] = useState(false);
  const t = THEME_BY_ID.get(id) ?? THEME_BY_ID.get('original')!;
  return <>
    <button className="account-chip mh-theme" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`Change theme: ${t.name}`} title={`Change theme: ${t.name}`}>
      <i className="mh-theme-dot" aria-hidden="true" /><span className="mh-theme-name">{t.name}</span>
    </button>
    {open && <Modal label="App look" onClose={() => setOpen(false)} className="theme-modal">
      <ThemeSection />
      <div className="theme-modal-actions"><button className="primary" onClick={() => setOpen(false)}>Done</button></div>
    </Modal>}
  </>;
}
