import { memo, useMemo } from 'react';
import type { AvatarLook } from '../../profile/avatar';
import type { PetId, PetLook } from '../../profile/pets';
import { buildAvatarSprite, buildFigureSprite, AVATAR_H, AVATAR_W, type FigureOptions } from '../../visuals/avatarSprite';
import { pixelTextPath, pixelTextWidth } from '../../visuals/pixelFont';
import { trophyRects } from '../../visuals/trophyArt';
import { PetSprite } from '../locker/PetSprite';

/*
 * The title parade: an open-top bus in the team's colours rolls down a street full of fans, with your own character,
 * your pet and the cup on the top deck. Every colour is written in the drawing, so the same picture can be saved.
 */
export const PARADE_W = 640, PARADE_H = 400;
const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h-${w}z`;
const mix = (hex: string, to: string, k: number) => { const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16); return `#${[16, 8, 0].map(s => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k).toString(16).padStart(2, '0')).join('')}`; };
const light = (hex: string) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11; };
const SKINS = ['#f1c9a5', '#8d5a3b', '#d9a273', '#5f3a26', '#c68a5b', '#e8b88f', '#74492f', '#b67a4e'], HAIRS = ['#2a1a12', '#5b3a1e', '#c99a4a', '#151014', '#8a3f1f', '#3b2a22', '#d8c6a0', '#1f1512'];
const STYLES: FigureOptions['hairStyle'][] = ['short', 'afro', 'long', 'curly', 'waves', 'buzz', 'short', 'afro'] as FigureOptions['hairStyle'][];

function Text({ text, x, y, max, limit, fill, shade }: { text: string; x: number; y: number; max: number; limit: number; fill: string; shade?: string }) {
  const w = pixelTextWidth(text), k = Math.min(limit, max / Math.max(1, w)), d = pixelTextPath(text), left = x - w * k / 2;
  return <>{shade && <path d={d} fill={shade} transform={`translate(${left + 2} ${y + 2}) scale(${k})`} />}<path d={d} fill={fill} transform={`translate(${left} ${y}) scale(${k})`} /></>;
}

export interface ParadeProps { id: string; team: string; year: string; primary: string; secondary: string; gm: string; look: AvatarLook; favorite?: { primary: string; secondary: string } | null; pet?: { id: PetId; look: PetLook } | null }
export const ParadeScene = memo(function ParadeScene({ id, team, year, primary, secondary, gm, look, favorite, pet }: ParadeProps) {
  // Two team colours that stay apart on the bus, even when a team's own are close.
  const body = primary, trim = Math.abs(light(primary) - light(secondary)) < 40 ? light(primary) > 130 ? '#141a26' : '#f7f3e8' : secondary;
  const dark = mix(body, '#05070d', 0.42), pale = mix(body, '#ffffff', 0.3), ink = light(body) > 140 ? '#141a26' : '#ffffff', cut = light(body) > 140 ? mix(body, '#ffffff', .45) : dark;
  const me = useMemo(() => buildAvatarSprite({ look, team: favorite }), [look, favorite]);
  const fans = useMemo(() => SKINS.map((skin, i) => buildFigureSprite({ id: `parade-fan-${i}`, skin, hair: HAIRS[i], hairStyle: STYLES[i], kind: 'tee', main: [body, trim, '#f4f0e6', body, mix(body, '#ffffff', .25), '#2b3350', trim, body][i], trim: i % 2 ? body : trim, pose: i % 3 === 2 ? 'whistle' : 'up' } as FigureOptions)), [body, trim]);
  const fan = (n: number, x: number, y: number, k: number, key: string) => <use key={key} href={`#${id}-fan${n % 8}`} transform={`translate(${x} ${y}) scale(${k})`} />;
  const confetti = Array.from({ length: 96 }, (_, i) => ({ x: (i * 97 + (i % 7) * 31) % 640, y: (i * 61 + (i % 5) * 43) % 330, w: 3 + (i % 3), h: 3 + ((i * 7) % 4), c: [body, trim, '#ffd65c', '#ffffff', pale][i % 5] }))
    // None across your own face.
    .filter(c => c.x < 262 || c.x > 326 || c.y < 100 || c.y > 214);
  const wheel = (x: number) => <g key={x}><path d={`M${x - 14} 330h28v4h6v6h4v22h-4v6h-6v4h-28v-4h-6v-6h-4v-22h4v-6h6z`} fill="#0b0d14" /><path d={`M${x - 10} 340h20v4h4v16h-4v4h-20v-4h-4v-16h4z`} fill="#6c7487" /><path d={`M${x - 5} 347h10v10h-10z`} fill="#d4dae6" /></g>;
  const cup = trophyRects('champion');
  return <svg className="parade-scene" xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${PARADE_W} ${PARADE_H}`} width={PARADE_W} height={PARADE_H} shapeRendering="crispEdges" role="img" aria-label={`Title parade for the ${year} champions, ${team}`}>
    <defs>{fans.map((paths, i) => <g key={i} id={`${id}-fan${i}`}>{paths.map(p => <path key={p.fill} fill={p.fill} d={p.d} />)}</g>)}</defs>
    <path d={rect(0, 0, 640, 70)} fill="#3a62b4" /><path d={rect(0, 70, 640, 50)} fill="#5d86cf" /><path d={rect(0, 120, 640, 50)} fill="#8db2e4" /><path d={rect(0, 170, 640, 60)} fill="#c4dcf3" />
    <path d="M60 34h64v8h24v8H36v-8h24zM430 22h52v8h30v8h-98v-8h16zM250 60h40v6h20v6h-80v-6h20z" fill="#dfecfb" />
    {/* The street: tall blocks behind, shopfronts in front, every window lit in a simple grid. */}
    {[[0, 96, 74, '#4b5878'], [80, 60, 66, '#5a6888'], [152, 110, 80, '#46526f'], [238, 78, 58, '#5a6888'], [302, 118, 76, '#4b5878'], [384, 64, 70, '#53607f'], [460, 104, 78, '#46526f'], [544, 74, 96, '#5a6888']].map(([x, y, w, c]) => <g key={x as number}><path d={rect(x as number, y as number, w as number, 230 - (y as number))} fill={c as string} /><path d={rect(x as number, y as number, w as number, 4)} fill="#7c8aab" />
      <path d={Array.from({ length: Math.floor((226 - (y as number)) / 16) }, (_, r) => Array.from({ length: Math.floor(((w as number) - 10) / 13) }, (_, k) => ((r * 5 + k * 3 + (x as number)) % 7 < 4 ? rect((x as number) + 8 + k * 13, (y as number) + 12 + r * 16, 6, 9) : '')).join('')).join('')} fill="#ffe3a1" />
      <path d={Array.from({ length: Math.floor((226 - (y as number)) / 16) }, (_, r) => Array.from({ length: Math.floor(((w as number) - 10) / 13) }, (_, k) => ((r * 5 + k * 3 + (x as number)) % 7 < 4 ? '' : rect((x as number) + 8 + k * 13, (y as number) + 12 + r * 16, 6, 9))).join('')).join('')} fill="#2f3a56" /></g>)}
    {/* Bunting in the team's colours over the road. */}
    <path d="M0 44h80v3h80v3h80v3h160v-3h80v-3h80v-3h80v2h-80v3h-80v3h-80v3H240v-3h-80v-3H80v-3H0z" fill="#e8ecf6" />
    {Array.from({ length: 26 }, (_, i) => { const x = i * 25 + 4, y = 49 + (i > 3 && i < 23 ? 3 : 0) + (i > 6 && i < 19 ? 3 : 0) + (i > 9 && i < 16 ? 3 : 0); return <path key={i} d={`M${x} ${y}h16v4h-2v4h-2v4h-2v4h-4v-4h-2v-4h-2v-4h-2z`} fill={i % 2 ? body : trim} />; })}
    <path d={rect(0, 228, 640, 40)} fill="#38415c" />
    <g className="parade-crowd-back">{Array.from({ length: 23 }, (_, i) => fan(i * 5 + 1, i * 29 - 22, 196 + (i % 3) * 5, 0.52, `b${i}`))}</g>
    <path d={rect(0, 246, 640, 5)} fill="#dfe4ee" /><path d={rect(0, 251, 640, 20)} fill="#aeb6c8" /><path d={Array.from({ length: 27 }, (_, i) => rect(i * 24 + 4, 251, 3, 20)).join('')} fill="#7d879d" />
    <path d={rect(0, 271, 640, 129)} fill="#3b4152" /><path d={rect(0, 271, 640, 4)} fill="#8c94a8" /><path d={Array.from({ length: 8 }, (_, i) => rect(i * 84 + 10, 376, 46, 5)).join('')} fill="#e5c65b" />
    {/* The bus */}
    <g className="parade-bus">
      <path d={rect(96, 366, 452, 8)} fill="#1b1f2b" />
      {/* Who's on top stands behind the rail. */}
      <g transform={`translate(${294 - AVATAR_W * 1.25 / 2} ${228 - AVATAR_H * 1.25 + 14}) scale(1.25)`}>{me.aura.map(p => <path key={`a${p.fill}`} fill={p.fill} d={p.d} />)}{me.paths.map(p => <path key={p.fill} fill={p.fill} d={p.d} />)}</g>
      <g transform="translate(376 126) scale(5)">{cup.map((r, i) => <path key={i} d={rect(r.x, r.y, r.w, 1)} fill={r.fill} />)}</g>
      {pet && <g transform="translate(196 158)"><PetSprite id={pet.id} look={pet.look} size={58} /></g>}
      <path d={rect(100, 214, 440, 4)} fill={pale} /><path d={rect(100, 218, 440, 26)} fill={body} /><path d={rect(100, 240, 440, 4)} fill={dark} />
      <path d={rect(96, 244, 452, 104)} fill={body} /><path d={rect(96, 244, 452, 4)} fill={pale} /><path d={rect(96, 336, 452, 12)} fill={dark} /><path d={rect(96, 326, 452, 5)} fill={trim} />
      <path d={[112, 168, 224, 280, 336, 392].map(x => rect(x, 254, 48, 30)).join('')} fill="#101a30" /><path d={[112, 168, 224, 280, 336, 392].map(x => rect(x + 4, 258, 12, 5) + rect(x + 4, 263, 5, 9)).join('')} fill="#9cc4ec" />
      <path d={rect(452, 254, 34, 82)} fill="#101a30" /><path d={rect(468, 254, 2, 82)} fill={body} /><path d={rect(496, 254, 52, 42)} fill="#101a30" /><path d={`${rect(502, 259, 16, 6)}${rect(502, 265, 6, 12)}`} fill="#9cc4ec" />
      <path d={rect(540, 306, 10, 12)} fill="#ffe9a6" /><path d={rect(94, 306, 6, 12)} fill="#f0533e" /><path d={rect(544, 340, 10, 10)} fill="#c9d0dd" />
      <Text text={`CHAMPIONS ${year}`} x={276} y={290} max={336} limit={4} fill={ink} shade={cut} />
      <Text text={team} x={320} y={223} max={420} limit={2} fill={ink} shade={cut} />
      {wheel(176)}{wheel(476)}
    </g>
    <g className="parade-crowd-front">{Array.from({ length: 13 }, (_, i) => fan(i * 3 + 2, i * 52 - 62, 318 + (i % 2) * 6, 1.05, `m${i}`))}{Array.from({ length: 12 }, (_, i) => fan(i * 5, i * 58 - 74, 330 + (i % 3) * 7, 1.35, `f${i}`))}</g>
    <path d={rect(0, 384, 640, 16)} fill="#141a29" /><Text text={`GM ${gm}`} x={320} y={388.5} max={600} limit={1.1} fill="#ffd65c" />
    <g className="parade-confetti">{confetti.map((c, i) => <path key={i} d={rect(c.x, c.y, c.w, c.h)} fill={c.c} />)}</g>
  </svg>;
});
