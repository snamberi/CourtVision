import type { ReactNode } from 'react';
import type { Delivery } from '../../relics/deliveries';
import { ICONS, NAME_COLORS } from '../../profile/cosmetics';
import { YEAR_TITLES } from '../../profile/memberPerks';
import { PixelIcon } from '../PixelIcon';
import { ProfileIcon, Tinted } from '../ProfileIcon';
import './registerPerks.css';

export type Reward = Pick<Delivery, 'coins' | 'spins' | 'lucky' | 'gems'> & { cosmetics?: readonly string[] };
const sold = (key: string) => (x: { rule: object }) => 'shop' in x.rule && x.rule.shop === key;

/** The icon and name colour a reward unlocks, as the ids you equip. */
export function looksIn(cosmetics: readonly string[] = []): { icon?: string; color?: string } {
  const icon = cosmetics.map(k => ICONS.find(sold(k))?.id).find(Boolean), color = cosmetics.map(k => NAME_COLORS.find(sold(k))?.id).find(Boolean);
  return { ...(icon ? { icon } : {}), ...(color ? { color } : {}) };
}

/** How far along something is, in the theme's own colours. */
export const ProgressBar = ({ value, max, label }: { value: number; max: number; label: string }) =>
  <span className="member-bar" role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} aria-label={label}><i style={{ width: `${Math.round(Math.min(1, value / max) * 100)}%` }} /></span>;

/** A reward as a row of tiles: what it is, how much, and what it looks like. `mini` keeps one row on a phone, with one-word labels. */
export function RewardTiles({ reward, size: shape = 'full' }: { reward: Reward; size?: 'full' | 'small' | 'mini' }) {
  const size = shape === 'full' ? 24 : 18, mini = shape === 'mini';
  const tiles: { key: string; art: ReactNode; big: string; label: string; short: string }[] = [
    ...([['coins', 'coin', 'coin', 'Coins'], ['spins', 'star', 'Relic Spin', 'Spins'], ['lucky', 'flame', 'Lucky Spin', 'Lucky'], ['gems', 'gem', 'gem', 'Gems']] as const).flatMap(([key, icon, one, short]) => (reward[key]
      ? [{ key, art: <PixelIcon name={icon} size={size} />, big: reward[key].toLocaleString('en-US'), label: `${one}${reward[key] === 1 ? '' : 's'}`, short }] : [])),
    ...(reward.cosmetics ?? []).flatMap(k => {
      const icon = ICONS.find(sold(k)), color = NAME_COLORS.find(sold(k)), title = YEAR_TITLES.find(t => t.key === k);
      if (icon) return [{ key: k, art: <ProfileIcon id={icon.id} size={size} title="" />, big: icon.name, label: 'icon', short: 'Icon' }];
      if (color) return [{ key: k, art: <b className="reward-ink" aria-hidden="true"><Tinted css={color.css} anim={color.anim}>GM</Tinted></b>, big: color.name, label: 'name colour', short: 'Colour' }];
      return title ? [{ key: k, art: <PixelIcon name="crown" size={size} />, big: title.title, label: 'title', short: 'Title' }] : [];
    }),
  ];
  return <ul className={`reward-tiles reward-tiles-${shape}`} aria-label="Reward">{tiles.map(t => {
    const look = t.key.startsWith('member-');
    return <li key={t.key} className={`reward-tile reward-${look ? 'look' : t.key}`} aria-label={mini ? `${t.big} ${t.label}` : undefined}>
      {t.art}{!(mini && look) && <b>{t.big}</b>}{' '}<small>{mini ? t.short : t.label}</small></li>;
  })}</ul>;
}
