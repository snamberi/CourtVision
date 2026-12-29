import { JerseyBanner, TitleBanner } from './Banners';
import { formatSeasonYear } from '../simulation/calendar';
import { TeamLink } from './TeamLink';
import { useState } from 'react';
import type { FranchiseHistoryRecord, LeagueTeam } from '../simulation/league';
import { LOGO_STYLES, resolveTeamIdentity, type TeamIdentity } from '../simulation/teamIdentity';
import { JERSEY_DESIGNS } from '../simulation/teamDesigns';
import { CourtDesignPreview } from './CourtDesign';
import { TeamDesignPicker, unboughtDesigns, useDesignWallet } from './TeamDesignPicker';
import { TeamLogo } from './TeamLogo';
import { PlayerAvatar } from './PlayerAvatar';
export function TeamIdentityPanel({ team, history = [], currentChampion, currentSeason, onChange }: {
  team: LeagueTeam; history?: FranchiseHistoryRecord[]; currentChampion?: string | null; currentSeason?: string;
  onChange?: (identity: TeamIdentity) => void;
}) {
  const identity = resolveTeamIdentity(team);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(identity);
  const years = [...new Set([...history.filter(h => h.championTeamId === team.teamId).map(h => h.season),
    ...(currentChampion === team.teamId && currentSeason ? [currentSeason] : [])])];
  const preview = { ...team, identity: draft }, wallet = useDesignWallet();
  // A design that came with the save (a shared league, another device) stays; a new one has to be bought.
  const unbought = unboughtDesigns(draft, wallet.cosmetics ?? []).filter(d => d.id !== identity.jerseyStyle && d.id !== identity.courtDesign);
  return <section className="team-identity" aria-label={`${team.name} identity`}>
    <div className="team-identity-heading"><TeamLogo team={team} /><div><span className="pixel-eyebrow">FRANCHISE IDENTITY</span><h3><TeamLink name={team.name} /></h3><p>{identity.abbreviation} · {years.length} championship{years.length === 1 ? '' : 's'}</p></div>
      {onChange && <button onClick={() => { setDraft(identity); setEditing(!editing); }}>{editing ? 'Close Editor' : 'Edit Team Identity'}</button>}
    </div>
    {editing && onChange && <form className="identity-editor" onSubmit={e => { e.preventDefault(); if (unbought.length) return; onChange(resolveTeamIdentity(preview)); setEditing(false); }}>
      <div className="identity-preview" style={{ background: draft.courtApron }}><TeamLogo team={preview} size={100} /><PlayerAvatar playerId={team.seasons[0]?.playerId ?? team.name} primaryColor={draft.primary} secondaryColor={draft.secondary} jerseyStyle={draft.jerseyStyle} jerseyNumber={team.seasons[0]?.jerseyNumber ?? 30} size={80} />{draft.courtDesign ? <CourtDesignPreview design={draft.courtDesign} paint={draft.courtPaint} trim={draft.courtApron} width={184} /> : <div className="identity-court-preview" style={{ background: draft.courtPaint }}>HOME COURT</div>}</div>
      <div className="identity-fields">
        <label>Abbreviation<input aria-label="Team abbreviation" value={draft.abbreviation} maxLength={4} required pattern="[A-Za-z0-9]{1,4}" onChange={e => setDraft({ ...draft, abbreviation: e.target.value.toUpperCase() })} /></label>
        <label>Arena name<input aria-label="Arena name" maxLength={60} value={draft.arenaName ?? ''} onChange={e => setDraft({ ...draft, arenaName: e.target.value })} /></label>
        <label>Baseline text<input aria-label="Baseline text" maxLength={30} value={draft.baselineText ?? ''} placeholder={team.name} onChange={e => setDraft({ ...draft, baselineText: e.target.value })} /></label>
        <label>Center court<select value={draft.centerMark ?? 'crest'} onChange={e => setDraft({ ...draft, centerMark: e.target.value as TeamIdentity['centerMark'] })}><option value="crest">Team crest</option><option value="initials">Team initials</option><option value="none">Clear center court</option></select></label>
        <label>Championship banners<select value={draft.bannerPlacement ?? 'left'} onChange={e => setDraft({ ...draft, bannerPlacement: e.target.value as TeamIdentity['bannerPlacement'] })}><option value="left">Left rafters</option><option value="right">Right rafters</option><option value="hidden">Hidden</option></select></label>
        <label>Logo<select aria-label="Logo" value={draft.logo} onChange={e => setDraft({ ...draft, logo: e.target.value as TeamIdentity['logo'] })}>{LOGO_STYLES.map(logo => <option key={logo}>{logo}</option>)}</select></label>
        <label>Jersey design<select aria-label="Jersey design" value={draft.jerseyStyle} onChange={e => setDraft({ ...draft, jerseyStyle: e.target.value as TeamIdentity['jerseyStyle'] })}>{JERSEY_DESIGNS.map(d => <option key={d.id} value={d.id}>{d.name}{d.price ? ` (${d.price.toLocaleString()} coins)` : ''}</option>)}</select></label>
        {(['primary', 'secondary', 'courtPaint', 'courtApron'] as const).map((key, i) => <label key={key}>{['Jersey primary', 'Jersey trim', 'Court paint', 'Court border'][i]}<input aria-label={['Jersey primary', 'Jersey trim', 'Court paint', 'Court border'][i]} type="color" value={draft[key]} onChange={e => setDraft({ ...draft, [key]: e.target.value })} /></label>)}
        <TeamDesignPicker draft={draft} onDraft={setDraft} playerId={team.seasons[0]?.playerId ?? team.name} number={team.seasons[0]?.jerseyNumber ?? 30} />
        <button className="primary" type="submit" disabled={unbought.length > 0} title={unbought.length ? `Buy ${unbought.map(d => d.name).join(' and ')} first, or pick a design you own` : undefined}>Save Team Identity</button><button type="button" onClick={() => setDraft(resolveTeamIdentity({ ...team, identity: undefined }))}>Use Original Design</button>
      </div>
    </form>}
    <div className="franchise-rafters" aria-label="Franchise banners">
      {years.map(year => <TitleBanner key={year} identity={identity} year={formatSeasonYear(year)} />)}
      {(team.retiredJerseys ?? []).map(j => <JerseyBanner key={`jersey-${j.number}-${j.playerId}`} identity={identity} number={j.number} name={j.playerId} years={formatSeasonYear(j.season)} />)}
      {!years.length && !team.retiredJerseys?.length && <p className="hint-text">The rafters are waiting. Championships and retired numbers will appear here.</p>}
    </div>
  </section>;
}
