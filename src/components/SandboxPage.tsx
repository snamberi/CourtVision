import { Tip } from './page/Tip';
import { RulesLab50 } from './RulesLab50';
import { AwardStudio } from './AwardStudio';
import { PixelIcon } from './PixelIcon';
import { GodPanel, type GodFocus } from './GodTools';
import type { League } from '../simulation/league';
import type { GMLeagueExtras } from '../simulation/gm';
import { ImportHistoryPanel, StickyPanel } from './SandboxTools';
export function SandboxPage({ enabled, onToggle, league, extras, onChange, onToast, controlledTeamId = null, onTakeTeam, onOpenGame, onOpenPlayer, focus }: { enabled: boolean; onToggle: () => void; league?: League; extras?: GMLeagueExtras;
  controlledTeamId?: string | null; onTakeTeam?: (teamId: string) => void; onOpenGame?: (gameId: string) => void; onOpenPlayer?: (playerId: string) => void; focus?: GodFocus | null;
  onChange?: (league: League, extras: GMLeagueExtras) => void; onToast?: (text: string, tone?: 'success' | 'error' | 'info') => void }) {
  return <section className="sandbox-page"><span className="pixel-eyebrow">LEAGUE CONTROL</span><h2><PixelIcon name="settings" size={28} /> God mode</h2>
    <p>Take full control of your league, or play as your team’s general manager.</p>
    <button className={`sandbox-switch ${enabled ? 'enabled' : ''}`} role="switch" aria-checked={enabled} onClick={onToggle}><PixelIcon name={enabled ? 'unlock' : 'lock'} /> God mode (Sandbox): {enabled ? 'On' : 'Off'}</button>
    {enabled && league && extras && onChange && onTakeTeam && onOpenGame && <GodPanel league={league} extras={extras} controlledTeamId={controlledTeamId} onChange={onChange} onTakeTeam={onTakeTeam} onOpenGame={onOpenGame} onOpenPlayer={onOpenPlayer ?? (() => {})} focus={focus} onToast={onToast ?? (() => {})} />}
    <ul><li>Make a player for any team or free agency, a prospect for any draft year, and set the pick order.</li><li>Edit player ratings, identities, tendencies, development and badges.</li><li>Manage any team’s coaching, roster and free-agent signings.</li><li>Use God Mode, Fast Edit, Bulk Editor, Code Mode, Import/Export and the Simulation Lab.</li><li>Use expanded ratings and experimental badges supported by the simulator.</li></ul>
    <p>Turning Sandbox off locks these tools again. It does not undo edits, trades or signings made while it was on.</p>
    <Tip>This setting is saved separately for each league. Auto Play, player profiles, read-only team profiles and save backups remain available when Sandbox is off.</Tip>
    {enabled && league && extras && onChange && <>
      <RulesLab50 league={league} onChange={l => onChange(l, extras)} />
      <AwardStudio league={league} extras={extras} onChange={l => onChange(l, extras)} />
      <ImportHistoryPanel key={controlledTeamId} initialTeamId={controlledTeamId} league={league} extras={extras} onChange={onChange} onToast={onToast} />
      <StickyPanel league={league} extras={extras} onChange={onChange} onToast={onToast} />
    </>}
  </section>;
}
