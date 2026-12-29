import { PageBanner } from './page/PageBanner';
import { AudioSettings } from '../audio/AudioSettings';
import { Diagnostics } from './qol/Diagnostics';
import { Glossary } from './qol/Glossary';
import { EventCalendar } from './qol/EventCalendar';
import { SaveStatus } from './qol/SaveStatus';
import { CareerCloud } from './cloud/CareerCloud';
import { useState, type ReactNode } from 'react';
import { PixelIcon } from './PixelIcon';
import { SettingsNavigation } from './SettingsNavigation';
import { InstallAppButton } from './InstallAppButton';
import { ThemeChip } from './ThemePicker';
import { OnlineStatus } from './cloud/OnlineStatus';
import { AccountBar } from './cloud/Accounts';
import { CookieSettingsLink } from '../consent/ConsentBanner';
import { PrivacyLink } from './PrivacyLink';
import { IS_DESKTOP_BUILD } from '../appMode';
import { liteMode, performanceSetting, setPerformanceSetting, type PerformanceSetting } from '../lib/performanceMode';
import { colourSafe, setColourSafe, setTextSize, textSize, reduceMotionSetting, setReduceMotion, type TextSize } from '../lib/accessibility';
import { DifficultyCards } from './DifficultyCards';
import { MENU_DESIGNS, readMenuDesign, saveMenuDesign, type MenuDesign } from '../menu/design';
import { LEVELS, LEVEL_NAME, defaultLevel, setDefaultLevel, type Level } from '../retention/challenge';
import { GOLD_UNLOCK_SECONDS, goldProgress, goldUnlocked, menuStyle, setMenuStyle, type MenuStyle } from '../lib/menuStyle';
import { formatPlayTime, readPlayTime } from '../retention/playTime';
import './locker/locker.css';
import './hunt/hunt.css';

/** Graphics: Auto (lite on low-end devices), Lite or Full: three plain choices. */
export function PerformanceToggle() {
  const [setting, setSetting] = useState<PerformanceSetting>(() => performanceSetting());
  const options: { id: PerformanceSetting; label: string }[] = [{ id: 'auto', label: `Auto (${liteMode('auto') ? 'lite' : 'full'} here)` }, { id: 'lite', label: 'Lite' }, { id: 'full', label: 'Full' }];
  return <div className="hunt-pills perf-choice" role="radiogroup" aria-label="Graphics">
    {options.map(o => <button key={o.id} role="radio" aria-checked={setting === o.id} className={`hunt-pill ${setting === o.id ? 'on' : ''}`}
      onClick={() => { setPerformanceSetting(o.id); setSetting(o.id); }}>{o.label}</button>)}
  </div>;
}

/** Accessibility: text size, colour-blind-safe colours and reduced motion. */
export function AccessibilityToggles() {
  const [size, setSize] = useState<TextSize>(() => textSize());
  const [safe, setSafe] = useState(() => colourSafe());
  const [calm, setCalm] = useState(() => reduceMotionSetting());
  const sizes: { id: TextSize; label: string }[] = [{ id: 'normal', label: 'Normal' }, { id: 'large', label: 'Large' }, { id: 'larger', label: 'Larger' }];
  return <>
    <div className="hunt-pills perf-choice" role="radiogroup" aria-label="Text size">
      {sizes.map(o => <button key={o.id} role="radio" aria-checked={size === o.id} className={`hunt-pill ${size === o.id ? 'on' : ''}`}
        onClick={() => { setTextSize(o.id); setSize(o.id); }}>{o.label} text</button>)}
    </div>
    <label className="settings-check"><input type="checkbox" checked={safe} onChange={e => { setColourSafe(e.target.checked); setSafe(e.target.checked); }} /> Colour-blind-safe colours (rarities, wins and losses, charts)</label>
    <label className="settings-check"><input type="checkbox" checked={calm} onChange={e => { setReduceMotion(e.target.checked); setCalm(e.target.checked); }} /> Reduce motion (no animations, spins land at once)</label>
  </>;
}

const LEVEL_INFO: Record<Level, string> = {
  rookie: 'Softer opponents and more help. Scores count a little less.',
  pro: 'The standard game. Daily and weekly runs always use it.',
  legend: 'Tougher teams, fewer second chances, bigger scores.',
};
/** Settings > Default difficulty. */
function DefaultDifficulty() {
  const [level, setLevel] = useState<Level>(defaultLevel);
  return <DifficultyCards label="Default difficulty" value={level} onChange={l => { setDefaultLevel(l); setLevel(l); }}
    options={LEVELS.map((l, i) => ({ id: l, name: LEVEL_NAME[l], blurb: LEVEL_INFO[l], level: i + 1 + (i === 2 ? 1 : 0) }))} />;
}

/** Settings > Menu style: Classic, or Gold Arcade after 24 hours played. */
function MenuStylePicker() {
  const [style, setStyle] = useState<MenuStyle>(menuStyle);
  const total = readPlayTime().total, open = goldUnlocked(total);
  const pick = (s: MenuStyle) => { setMenuStyle(s); setStyle(menuStyle()); };
  return <>
    <DifficultyCards label="Menu style" value={style} onChange={pick} options={[
      { id: 'classic', name: 'Classic', blurb: 'The standard navy and orange menu.', level: 1, icon: 'court' },
      { id: 'gold', name: 'Gold Arcade', blurb: 'Gold accents on the main menu.', level: 4, icon: 'star', locked: open ? undefined : `play ${formatPlayTime(GOLD_UNLOCK_SECONDS - total)} more (24 hours in total)` },
    ]} />
    {!open && <><i className="settings-progress" aria-hidden="true"><i style={{ width: `${goldProgress(total) * 100}%` }} /></i>
      <p className="hint-text">{formatPlayTime(total)} of 24 hours played.</p></>}
  </>;
}

function MenuArtworkPicker() {
  const [design, setDesign] = useState(readMenuDesign);
  const pick = (next: MenuDesign) => {
    saveMenuDesign(next);
    setDesign(next);
  };
  return <div className="hunt-pills perf-choice" role="group" aria-label="Menu artwork">
    {MENU_DESIGNS.map(option => <button key={option.id} type="button" className={`hunt-pill ${design===option.id?'on':''}`}
      aria-pressed={design===option.id} title={option.blurb} onClick={()=>pick(option.id)}>{option.name}</button>)}
  </div>;
}

function SettingCard({ title, blurb, children }: { title: string; blurb?: string; children: ReactNode }) {
  return <section className="setting-card">
    <h2>{title}</h2>
    {blurb && <p className="hint-text">{blurb}</p>}
    <div className="setting-card-body">{children}</div>
  </section>;
}

const SECTIONS = [
  { id: 'appearance', label: 'Appearance & sound' },
  { id: 'gameplay', label: 'Gameplay & accessibility' },
  { id: 'saves', label: 'Saves & recovery' },
  { id: 'support', label: 'App & support' },
] as const;

export function SettingsPage({ onExit, backup, recovery }: { onExit: () => void; backup: ReactNode; recovery: ReactNode }) {
  const [active, setActive] = useState<(typeof SECTIONS)[number]['id']>('appearance');
  return <div className="cv-arena settings-shell">
    <main className="arena-content settings-workspace">
      <PageBanner scene="office" title="Settings" note="Make the game look and play your way." className="menu-banner"
        corner={<button type="button" className="arena-secondary" onClick={onExit}><PixelIcon name="exit" size={16} /> Main Menu</button>} />
      <AccountBar />
      <SettingsNavigation label="Settings categories" sections={SECTIONS} active={active} onSelect={setActive} />

      <div className="settings-panel settings-panel-grid" hidden={active !== 'appearance'}>
        <SettingCard title="Appearance">
          <div className="settings-row"><h3>App theme</h3><span className="settings-theme"><ThemeChip /></span></div>
          <div className="settings-row"><h3>Menu artwork</h3><MenuArtworkPicker /></div>
          <div className="settings-row"><h3>Menu style</h3><MenuStylePicker /></div>
        </SettingCard>
        <SettingCard title="Music & sound"><AudioSettings /></SettingCard>
      </div>

      <div className="settings-panel settings-panel-grid" hidden={active !== 'gameplay'}>
        <SettingCard title="Default difficulty" blurb="Used when starting a new run. You can also choose a difficulty in each mode.">
          <DefaultDifficulty />
        </SettingCard>
        <SettingCard title="Graphics" blurb="Lite reduces animation and uses fewer simulation workers. Auto chooses for your device.">
          <PerformanceToggle />
        </SettingCard>
        <SettingCard title="Accessibility"><AccessibilityToggles /></SettingCard>
      </div>

      <div className="settings-panel settings-panel-grid" hidden={active !== 'saves'}>
        <div className="wide"><SaveStatus /></div>
        <SettingCard title="Backup everything">{backup}</SettingCard>
        <SettingCard title="League recovery">{recovery}</SettingCard>
        <div className="wide"><CareerCloud /></div>
      </div>

      <div className="settings-panel settings-panel-grid" hidden={active !== 'support'}>
        <SettingCard title="Install the app">
          <p className="settings-install"><InstallAppButton /></p>
          <p className="hint-text settings-install-note">You're playing the installed app.</p>
        </SettingCard>
        <SettingCard title="Privacy">
          <p className="settings-links"><PrivacyLink /> · <CookieSettingsLink /></p>
          {import.meta.env.VITE_BUILD_STAMP && <p className="hint-text settings-build">Version {import.meta.env.VITE_BUILD_STAMP}</p>}
        </SettingCard>
        <SettingCard title="Help">
          <details className="settings-utility"><summary>Event calendar</summary><EventCalendar /></details>
          <details className="settings-utility"><summary>Search the game glossary</summary><Glossary /></details>
          <Diagnostics />
        </SettingCard>
        {!IS_DESKTOP_BUILD && <SettingCard title="Online services">
          <details className="settings-utility"><summary>Online status</summary><OnlineStatus /></details>
        </SettingCard>}
      </div>
    </main>
  </div>;
}
