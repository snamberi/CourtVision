import { maxTiers, startTiers, tiersStartNow } from '../simulation/tiers';
import { teamPayroll } from '../simulation/gm';
import { useId, useState, type ReactNode } from 'react';
import type { League } from '../simulation/league';
import type { GMLeagueExtras, TradeDifficulty } from '../simulation/gm';
import type { GameSettings } from '../simulation/types';
import { DEFAULT_LEAGUE_RULES, type LeagueRulesSettings } from '../simulation/leagueRules';
import { SETTINGS_PRESETS } from '../simulation/settingsPresets';
import { LOTTERY_CHOICES } from '../menu/createSettings';
import { CAP_LIMITS, CAP_PRESETS, allowedCap, capConfigOf, capPresetOf, capStartsNow, chooseCap, sameCap, type CapConfig, type CapNumber } from '../simulation/capConfig';
import { formatSeason } from '../simulation/calendar';
import { setFranchiseOptions, useFranchiseOptions } from '../lib/franchiseOptions';
import { Fold } from './page/Fold';
import './leagueOptions.css';

type SetLeague = (update: (l: League) => League) => void;

/** One setting: its name, the control, and a line that says what it does now. */
function Option({ name, note, wide, children }: { name: string; note?: ReactNode; wide?: boolean; children: ReactNode }) {
  return <div className={`lo-option${wide ? ' wide' : ''}`} role="group" aria-label={name}><b>{name}</b>{children}{note && <small>{note}</small>}</div>;
}
function Choice<T extends string | number>({ name, value, options, onPick, disabled }: { name: string; value: T | null; options: { id: T; label: string; off?: boolean }[]; onPick: (id: T) => void; disabled?: boolean }) {
  return <div className="lo-choice" role="radiogroup" aria-label={name}>{options.map(o => <button key={o.id} type="button" role="radio" aria-checked={o.id === value} disabled={disabled || o.off} onClick={() => onPick(o.id)}>{o.label}</button>)}</div>;
}
function Check({ on, set, children, disabled }: { on: boolean; set: (on: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return <label className="lo-check"><input type="checkbox" checked={on} disabled={disabled} onChange={e => set(e.target.checked)} /> <span>{children}</span></label>;
}

/* ---------------------------------------------------------------- Season and games */

const FEEL_NAMES = ['Realistic', 'Simulation', 'Balanced', 'Arcade', 'Chaos'] as const;
const FEEL_LINES: Record<(typeof FEEL_NAMES)[number], string> = {
  Realistic: 'NBA-like scoring, pace and shooting.', Simulation: 'The better team wins more often.', Balanced: 'A little more swing in every game.',
  Arcade: 'Fast, high-scoring, fewer turnovers.', Chaos: 'Hot streaks, fouls and upsets.',
};
const FEEL_KEYS = ['pacePreset', 'shootingVariance', 'foulFrequency', 'turnoverFrequencyMultiplier'] as const;
const feelOf = (s: GameSettings) => FEEL_NAMES.find(f => FEEL_KEYS.every(k => SETTINGS_PRESETS[f][k] === s[k])) ?? null;

/** A league whose terms were set by a challenge keeps them, unless god mode has already taken it off the boards. */
export const termsLocked = (league: League) => !league.settings.sandboxMode && !!(league.rebuildChallenge || league.scenarioChallenge || league.decade);

/** League settings > Season and games: everything the "new league" page asks, open to change in a league being played. */
export function SeasonOptions({ league, extras, onLeague, onExtras }: { league: League; extras: GMLeagueExtras; onLeague: SetLeague; onExtras: (extras: GMLeagueExtras) => void }) {
  const s = league.settings, rules = { ...DEFAULT_LEAGUE_RULES, ...league.rulesSettings };
  const set = (patch: Partial<GameSettings>) => onLeague(l => ({ ...l, settings: { ...l.settings, ...patch } }));
  const rule = (patch: Partial<LeagueRulesSettings>) => onLeague(l => ({ ...l, rulesSettings: { ...DEFAULT_LEAGUE_RULES, ...l.rulesSettings, ...patch } }));
  const feel = feelOf(s), locked = termsLocked(league), world = !!league.worldLeague;
  const deadline = s.tradeDeadlinePct ?? 0.65, wins = s.playoffWins ?? 4;
  const inPlayoffs = league.seasonPhase === 'playoffs';
  return <div className="lo-page">
    <section className="settings-card"><h2>Games</h2><div className="lo-grid">
      <Option name="Game style" wide note={feel ? FEEL_LINES[feel] : 'The league\'s own mix of pace, shooting and fouls.'}>
        <Choice name="Game style" value={feel} options={FEEL_NAMES.map(f => ({ id: f, label: f }))} onPick={f => set(Object.fromEntries(FEEL_KEYS.map(k => [k, SETTINGS_PRESETS[f][k]])) as Partial<GameSettings>)} />
      </Option>
      <Option name="Injuries" note={s.injuriesEnabled ? 'Players miss games and need the Medical Room.' : 'Nobody gets hurt.'}>
        <Choice name="Injuries" value={s.injuriesEnabled ? s.injuryFrequencyMultiplier : 0} options={[{ id: 0, label: 'Off' }, { id: 0.5, label: 'Fewer' }, { id: 1, label: 'Normal' }, { id: 2, label: 'More' }]}
          onPick={n => set(n ? { injuriesEnabled: true, injuryFrequencyMultiplier: n } : { injuriesEnabled: false })} />
      </Option>
      <Option name="Recovery time" note="How long an injured player is out.">
        <Choice name="Recovery time" value={rules.recoveryTimeMultiplier} disabled={!s.injuriesEnabled} options={[{ id: 50, label: 'Half' }, { id: 100, label: 'Normal' }, { id: 150, label: 'Longer' }, { id: 200, label: 'Double' }]} onPick={n => rule({ recoveryTimeMultiplier: n })} />
      </Option>
      <Option name="Injury-prone players" note={rules.injuryProneImpact === 0 ? 'A fragile player gets hurt no more than anyone.' : 'How much more often a fragile player gets hurt.'}>
        <Choice name="Injury-prone players" value={rules.injuryProneImpact} disabled={!s.injuriesEnabled} options={[{ id: 0, label: 'No effect' }, { id: 50, label: 'Normal' }, { id: 100, label: 'Double' }]} onPick={n => rule({ injuryProneImpact: n })} />
      </Option>
      <Option name="Rival coaches adjust" note={rules.rivalCoaches === false ? 'The other bench sticks to its plan.' : 'The other bench reacts during your games to what is hurting it.'}>
        <Check on={rules.rivalCoaches !== false} set={on => rule({ rivalCoaches: on ? undefined : false })}>They react to what is hurting them</Check>
      </Option>
      <Option name="Home-court edge" note={s.homeCourtAdvantage === 0 ? 'None: both teams start even.' : `${Math.round(s.homeCourtAdvantage * 100)}%. The NBA is about 3%.`}>
        <input type="range" aria-label="Home-court edge" min={0} max={0.1} step={0.01} value={s.homeCourtAdvantage} onChange={e => set({ homeCourtAdvantage: Number(e.target.value) })} />
      </Option>
      <Option name="In every game">
        <Check on={s.fatigueEnabled} set={on => set({ fatigueEnabled: on })}>Players get tired</Check>
        <Check on={s.teamChemistryEnabled} set={on => set({ teamChemistryEnabled: on })}>Team chemistry counts</Check>
      </Option>
    </div></section>

    <section className="settings-card"><h2>Season and playoffs</h2><div className="lo-grid">
      <Option name="Trade deadline" note={rules.tradeDeadlineEnabled ? `Trades stop after ${Math.round(deadline * 100)}% of the season.` : 'Trades stay open all season.'}>
        <Check on={rules.tradeDeadlineEnabled} set={on => rule({ tradeDeadlineEnabled: on })}>There is a deadline</Check>
        <input type="range" aria-label="When the deadline is" min={0.3} max={0.9} step={0.05} disabled={!rules.tradeDeadlineEnabled} value={deadline} onChange={e => set({ tradeDeadlinePct: Number(e.target.value) })} />
      </Option>
      <Option name="All-Star break" note={rules.allStarEnabled ? 'The season stops for the weekend.' : 'No weekend and no break.'}>
        <Check on={rules.allStarEnabled !== false} set={on => onLeague(l => ({ ...l, rulesSettings: { ...DEFAULT_LEAGUE_RULES, ...l.rulesSettings, allStarEnabled: on }, seasonPhase: !on && l.seasonPhase === 'all_star' ? 'regular_season' : l.seasonPhase }))}>Play All-Star Weekend</Check>
      </Option>
      {!world && <Option name="Playoff series" note={inPlayoffs ? 'From next year: this year\'s playoffs have started.' : `First to ${wins} win${wins === 1 ? '' : 's'}, in every round.`}>
        <Choice name="Playoff series" value={wins} options={[{ id: 1, label: 'One game' }, { id: 2, label: 'Best of 3' }, { id: 3, label: 'Best of 5' }, { id: 4, label: 'Best of 7' }]} onPick={n => set({ playoffWins: n })} />
      </Option>}
      {!world && <Option name="Play-in" note={rules.playInEnabled === false ? 'The top 8 go straight in.' : 'Seeds 7 to 10 play for the last two spots.'}>
        <Check on={rules.playInEnabled !== false} set={on => rule({ playInEnabled: on })}>Play the play-in</Check>
      </Option>}
      {maxTiers(league) > 1 && <Option name="Promotion and relegation" note={(rules.divisions ?? 1) > 1 ? `The best teams of each lower division go up, the worst go down. Only the First Division plays for the title.${(league.tiers?.n ?? 1) === rules.divisions ? '' : ' Starts next season.'}` : `One league, as always.${league.tiers ? ' Conferences are back next season.' : ''}`}>
        <Choice name="Promotion and relegation" value={rules.divisions ?? 1} options={[{ id: 1, label: 'Off' }, { id: 2, label: '2 divisions' }, ...(maxTiers(league) > 2 ? [{ id: 3, label: '3 divisions' }] : [])]}
          onPick={n => onLeague(l => { const next = { ...l, rulesSettings: { ...DEFAULT_LEAGUE_RULES, ...l.rulesSettings, divisions: n > 1 ? n : undefined } }; return tiersStartNow(next) ? startTiers(next) : next; })} />
      </Option>}
      <Option name="Free agency" note="How many days the summer market stays open.">
        <Choice name="Free agency" value={s.freeAgencyDurationDays ?? 30} options={[7, 14, 30, 45].map(n => ({ id: n, label: `${n} days` }))} onPick={n => set({ freeAgencyDurationDays: n })} />
      </Option>
      <Option name="Hometown pull" note={rules.homeTeamPreference === 0 ? 'Players sign anywhere just the same.' : 'Free agents ask for less near where they grew up.'}>
        <Choice name="Hometown pull" value={rules.homeTeamPreference} options={[{ id: 0, label: 'Off' }, { id: 50, label: 'Normal' }, { id: 100, label: 'Strong' }]} onPick={n => rule({ homeTeamPreference: n })} />
      </Option>
      <Option name="Draft lottery" note="Who picks first.">
        <select aria-label="Draft lottery" value={s.draftLottery ?? 'auto'} onChange={e => set({ draftLottery: e.target.value as GameSettings['draftLottery'] })}>{LOTTERY_CHOICES.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}</select>
      </Option>
      {!world && <Option name="World Games" note="Every four summers, the best players play for their countries.">
        <Check on={!league.worldGames?.off} set={on => onLeague(l => ({ ...l, worldGames: { ...(l.worldGames ?? { history: [] }), off: on ? undefined : true } }))}>Hold the World Games</Check>
      </Option>}
    </div></section>

    <section className="settings-card"><h2>Trades and rookies</h2>
      {locked && <p className="hint-text">This league is a challenge, so its trade difficulty stays as it started.</p>}
      <div className="lo-grid">
        <Option name="Trade difficulty" note={{ easy: 'Teams take deals that lose them some value.', normal: 'Teams want close to a fair deal.', hard: 'Teams want every deal to be even or better.' }[extras.tradeSettings.difficulty]}>
          <Choice<TradeDifficulty> name="Trade difficulty" disabled={locked} value={extras.tradeSettings.difficulty} options={[{ id: 'easy', label: 'Easy' }, { id: 'normal', label: 'Normal' }, { id: 'hard', label: 'Hard' }]}
            onPick={difficulty => onExtras({ ...extras, tradeSettings: { ...extras.tradeSettings, difficulty } })} />
        </Option>
        <Option name="Trades between other teams" note="How often they deal with each other.">
          <Choice name="Trades between other teams" value={rules.tradeAIAggressiveness} options={[{ id: 15, label: 'Few' }, { id: 50, label: 'Normal' }, { id: 90, label: 'Many' }]} onPick={n => rule({ tradeAIAggressiveness: n })} />
        </Option>
        <Option name="First-round contracts" note="For players drafted from now on.">
          <Choice name="First-round contracts" value={rules.rookieContractLengthYears} options={[2, 3, 4, 5].map(n => ({ id: n, label: `${n} years` }))} onPick={n => rule({ rookieContractLengthYears: n })} />
        </Option>
      </div>
    </section>
  </div>;
}

/* ---------------------------------------------------------------- Salary cap */

const money = (n: number) => `$${(n / 1e6).toLocaleString('en-US', { maximumFractionDigits: 2 })}M`;
const FIELDS: { key: CapNumber; name: string; say: (c: CapConfig) => string; hidden?: (c: CapConfig) => boolean }[] = [
  { key: 'salaryCap', name: 'Salary cap', say: c => `${money(c.salaryCap)} a team.` },
  { key: 'taxPct', name: 'Luxury tax line', say: c => `Starts at ${money(c.salaryCap * c.taxPct / 100)}, ${c.taxPct}% of the cap.` },
  { key: 'taxRate', name: 'Tax rate', say: c => c.taxRate === 0 ? 'No tax.' : `$${c.taxRate} for every $1 over the line.` },
  { key: 'apronPct', name: 'Spending line', say: c => c.apronPct ? `Teams above ${money(c.salaryCap * Math.max(c.apronPct, c.taxPct) / 100)} can't take on salary in a trade.` : 'Off. Big spenders trade like everyone else.' },
  { key: 'tradeMatchPct', name: 'Salary matching in trades', say: c => `A team over the cap may take back ${c.tradeMatchPct}% of what it sends.` },
  { key: 'maxPct', name: 'Max contract', say: c => `${money(c.salaryCap * c.maxPct / 100)} a year, ${c.maxPct}% of the cap.` },
  { key: 'supermaxPct', name: 'Supermax', say: c => `${money(c.salaryCap * Math.max(c.supermaxPct, c.maxPct) / 100)} for a franchise player who stays.` },
  { key: 'minSalary', name: 'Minimum contract', say: c => `${money(c.minSalary)} a year.` },
  { key: 'rookiePct', name: 'Rookie pay', say: c => c.rookiePct === 100 ? 'The usual scale.' : `${c.rookiePct}% of the usual scale.` },
  { key: 'floorPct', name: 'Minimum team spending', say: c => c.floorPct ? `Other teams push to spend ${money(c.salaryCap * c.floorPct / 100)}.` : 'No minimum.' },
  { key: 'growthPct', name: 'Growth every summer', say: c => c.growthPct ? `${c.growthPct}% a year, so about ${money(c.salaryCap * (1 + c.growthPct / 100) ** 5)} in 5 years.` : 'The cap stays the same.' },
];

/** League settings > Salary cap: pick a set-up or move any number, look at what it does to your team, then use it. */
export function CapOptions({ league, extras, teamId, onExtras, onToast }: { league: League; extras: GMLeagueExtras; teamId: string | null; onExtras: (extras: GMLeagueExtras) => void; onToast: (text: string, kind: 'success' | 'info') => void }) {
  const god = !!league.settings.sandboxMode, now = capStartsNow(league), locked = termsLocked(league);
  const current = capConfigOf(extras.capSettings), filed = extras.capSettings.next;
  const [draft, setDraft] = useState<CapConfig>(filed ?? current);
  const id = useId();
  const choice = allowedCap(draft, god), preset = capPresetOf(choice);
  const set = (patch: Partial<CapConfig>) => setDraft(d => ({ ...d, ...patch }));
  const changed = !sameCap(choice, filed ?? current);
  const team = league.teams.find(t => t.teamId === teamId);
  const payroll = team ? teamPayroll(extras.contracts, team) : 0;
  const after = choice.scaleContracts ? payroll * choice.salaryCap / Math.max(1, current.salaryCap) : payroll;
  const nextSeason = formatSeason(Number.parseInt(league.season ?? '2025', 10) + 1);
  const use = () => {
    const done = chooseCap(league, extras, choice);
    onExtras(done.extras);
    onToast(done.now ? `The salary cap is ${money(choice.salaryCap)} now.` : `Saved. The new cap starts with the ${nextSeason} season.`, 'success');
  };
  if (league.online) return <section className="settings-card"><h2>Salary cap</h2><p>An online league keeps the cap it was made with, so every GM plays by the same numbers.</p></section>;
  return <div className="lo-page">
    <section className="settings-card">
      <h2>Salary cap</h2>
      <p>{now ? god ? 'God mode: a change starts right away.' : 'No games played yet, so a change starts right away.' : `A change starts with the ${nextSeason} season, for every team at once.`}</p>
      {locked ? <p className="hint-text">This league is a challenge, so its cap stays as it started.</p> : <>
        <div className="lo-presets" role="radiogroup" aria-label="Cap set-ups">{CAP_PRESETS.map(p => <button key={p.id} type="button" role="radio" aria-checked={preset?.id === p.id} disabled={p.godMode && !god} onClick={() => setDraft({ ...p.config, deadMoney: !p.config.noCap && draft.deadMoney, scaleContracts: draft.scaleContracts })}>
          <b>{p.name}</b><span>{p.line}</span>{p.godMode && !god && <em>Needs god mode</em>}</button>)}</div>
        <Fold title="Every number" icon="settings" note={preset ? `${preset.name} set-up` : 'Your own mix'} open={!preset}>
          <div className="lo-grid">
            <Option name="Hard cap" note={choice.noCap ? 'There is no cap.' : choice.hardCap ? 'No team may go over, even for its own players.' : 'Teams may go over to keep their own players.'}>
              <Check on={choice.hardCap} disabled={choice.noCap} set={on => set({ hardCap: on })}>Nobody goes over the cap</Check>
              {god && <Check on={choice.noCap} set={on => set({ noCap: on })}>No cap at all</Check>}
            </Option>
            <Option name="Players you let go" note={choice.deadMoney ? 'Their salary stays on your books. Stretch it, or agree on a buyout.' : 'Their salary comes off your books right away.'}>
              <Check on={choice.deadMoney} set={on => set({ deadMoney: on })}>Waived salary still counts</Check>
            </Option>
            {FIELDS.map(f => { const [low, high] = CAP_LIMITS[f.key][god ? 'god' : 'counts']; return <Option key={f.key} name={f.name} note={f.say(choice)}>
              <input type="range" aria-label={f.name} aria-describedby={`${id}-${f.key}`} min={low} max={high} step={CAP_LIMITS[f.key].step} value={choice[f.key]} onChange={e => set({ [f.key]: Number(e.target.value) })} />
            </Option>; })}
          </div>
        </Fold>
        {god && choice.salaryCap !== current.salaryCap && <Check on={choice.scaleContracts} set={on => set({ scaleContracts: on })}>Move every contract with the cap, so teams stay as far over or under as they are</Check>}
        {team && <p className="lo-effect"><b>{team.name}</b> <span>Payroll {money(after)}</span> <span>{choice.noCap ? 'No cap to stay under' : after > choice.salaryCap ? `${money(after - choice.salaryCap)} over the cap` : `${money(choice.salaryCap - after)} of room`}</span>
          <span>{after > choice.salaryCap * choice.taxPct / 100 && choice.taxRate ? `${money((after - choice.salaryCap * choice.taxPct / 100) * choice.taxRate)} tax` : 'No tax'}</span></p>}
        <div className="lo-actions">
          <button type="button" className="primary" disabled={!changed} onClick={use}>{now ? 'Use this cap' : `Use it from ${nextSeason}`}</button>
          {changed && <button type="button" onClick={() => setDraft(filed ?? current)}>Undo</button>}
          {filed && !changed && <button type="button" onClick={() => { const { next: _next, ...cap } = extras.capSettings; onExtras({ ...extras, capSettings: cap }); setDraft(capConfigOf(cap)); }}>Keep today's cap instead</button>}
        </div>
        {filed && <p className="hint-text">Waiting for {nextSeason}: a {money(filed.salaryCap)} cap{capPresetOf(filed) ? ` (${capPresetOf(filed)!.name})` : ''}. Until then it's {money(current.salaryCap)}.</p>}
        {!god && <p className="hint-text">These limits keep the league on the boards. God mode opens every number wider and adds a league with no cap.</p>}
      </>}
    </section>
  </div>;
}

/* ---------------------------------------------------------------- Header and flow (this device) */

export interface FlowToggle { id: string; label: string; note: string; on: boolean; set: (on: boolean) => void }

/** Franchise settings > Header and flow: what shows on top of every page, and which stops play themselves. */
export function DisplayOptions({ flow }: { flow: FlowToggle[] }) {
  const options = useFranchiseOptions();
  return <div className="lo-page">
    <section className="settings-card"><h2>Header</h2><div className="lo-grid">
      <Option name="Games list" note={options.gamesStrip ? 'Your last games and the next one, on every page.' : 'Hidden.'}>
        <Check on={options.gamesStrip} set={gamesStrip => setFranchiseOptions({ gamesStrip })}>Show it under the header</Check>
      </Option>
      <Option name="How far back"><Choice name="How far back" disabled={!options.gamesStrip} value={options.stripGames} options={[{ id: 10, label: '10 games' }, { id: 20, label: '20 games' }, { id: 82, label: 'All season' }]} onPick={stripGames => setFranchiseOptions({ stripGames })} /></Option>
      <Option name="Win chance" note="The game engine plays your next game 72 times to work it out. Turn it off on a slow phone.">
        <Check on={options.winChance} set={winChance => setFranchiseOptions({ winChance })}>Show both teams' chance</Check>
      </Option>
    </div></section>
    <section className="settings-card"><h2>After your games</h2><div className="lo-grid">
      <Option name="Results and big moments" note={options.gameNights ? 'The score, your star, streaks, a clinched spot, records. One summary after a week or a month.' : 'Games end without a word.'}>
        <Check on={options.gameNights} set={gameNights => setFranchiseOptions({ gameNights })}>Show them</Check>
      </Option>
    </div></section>
    <section className="settings-card"><h2>What plays itself</h2><div className="lo-grid">
      {flow.map(f => <Option key={f.id} name={f.label} note={f.note}><Check on={f.on} set={f.set}>{f.on ? 'On' : 'Off'}</Check></Option>)}
    </div></section>
    <p className="hint-text">These are for this device. They don't change the league.</p>
  </div>;
}
