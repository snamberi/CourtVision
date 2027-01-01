import { useState } from 'react';
import { humanize, plural } from '../../lib/humanize';
import { ROLE_HINTS } from '../../simulation/hints';
import { ratingAt } from '../../simulation/ratingLocks';
import type { PlayerSeason } from '../../simulation/types';
import { BadgePicker } from '../BadgePicker';
import { RATING_HINTS, ratingGroups } from '../playerRatings';
import { RatingGroupsEditor } from '../RatingGroupsEditor';
import { Level } from './Level';
import '../godTools.css';
import './god.css';

/** Every rating of a player, in groups. `mine` is what was set by hand. */
export function Ratings({ player, mine, onSet, onLetGo }: { player: PlayerSeason; mine: ReadonlySet<string>; onSet: (paths: string[], value: number) => void; onLetGo?: (paths: string[]) => void }) {
  const [past, setPast] = useState(false), groups = ratingGroups(player), byHand = groups.flatMap(g => g.paths).filter(p => mine.has(p)), high = past || byHand.some(p => ratingAt(player, p) > 99) || !!player.highRatings;
  return <div className="god-ratings">
    <p>A slider moves the whole group, and Fine-tune opens each rating. What you set here stays put: moving Overall afterwards changes only the rest of him.</p>
    {byHand.length > 0 && <p className="god-held"><b>{plural(byHand.length, 'rating')} set by you.</b>{onLetGo && <button type="button" onClick={() => onLetGo(byHand)}>Let go of all</button>}</p>}
    <RatingGroupsEditor groups={groups} value={path => ratingAt(player, path)} min={0} max={high ? 199 : 99} onSet={onSet} hints={RATING_HINTS} mine={mine} onReset={onLetGo} />
    <label className="god-check"><input type="checkbox" checked={high} onChange={e => setPast(e.target.checked)} /> Let ratings go past 99</label>
  </div>;
}

const HABITS = [['shot', 'The shots he takes'], ['driving', 'How he drives'], ['passing', 'How he passes'], ['role', 'His part in the offense']] as const;
/** Tendencies and badges. */
export function Habits({ player, mine, onSet, onBadges, onLetGo }: { player: PlayerSeason; mine: ReadonlySet<string>; onSet: (paths: string[], value: number) => void; onBadges: (badges: string[]) => void; onLetGo?: (paths: string[]) => void }) {
  const count = (group: string) => [...mine].filter(p => p.startsWith(`${group}.`)).length;
  return <div className="god-habits">
    <div className="god-levels"><Level label="How much runs through him" min={0} max={100} value={player.tendencies.ballDominance} onChange={v => onSet(['ballDominance'], v)} /></div>
    {HABITS.map(([group, name]) => <details key={group} className="god-more"><summary>{name}{count(group) ? <small>{count(group)} set by you</small> : null}</summary>
      <div className="god-levels">{Object.entries(player.tendencies[group]).filter(([, v]) => typeof v === 'number').map(([k, v]) => <div key={k} title={(ROLE_HINTS as Record<string, string>)[k]}><Level label={humanize(k).replace(/(\d)/, ' $1')} min={0} max={100} value={Number(v)} onChange={n => onSet([`${group}.${k}`], n)} /></div>)}</div>
      {onLetGo && count(group) > 0 && <button type="button" onClick={() => onLetGo([...mine].filter(p => p.startsWith(`${group}.`)))}>Let go of these</button>}</details>)}
    <details className="god-more"><summary>Badges<small>{player.badges.length ? plural(player.badges.length, 'badge') : 'None'}</small></summary><BadgePicker badges={player.badges} onChange={onBadges} /></details>
  </div>;
}
