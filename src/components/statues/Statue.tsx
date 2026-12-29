import { memo, useMemo } from 'react';
import { usePlayerLook } from '../../visuals/TeamIdentityContext';
import { pixelTextPath, pixelTextWidth } from '../../visuals/pixelFont';
import { METAL_RAMPS, STATUE_H, STATUE_W, statuePaths } from '../../visuals/statueArt';
import type { Appearance } from '../../visuals/playerSprite';
import type { StatueMetal, StatuePose } from '../../relics/statueCode';
import './statues.css';

/** One statue's piece of the garden: they stand side by side, so the hedge and the path run on behind them. */
export const PLOT_W = 128, PLOT_H = 196;
const FLOOR = 158, STAND_Y = 128, FEET = STAND_Y + 1;
const METAL_NAME: Record<StatueMetal, string> = { b: 'bronze', s: 'silver', g: 'gold' };
const fold = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9 .'&/-]/g, '').trim();
/** A line of plaque text, as large as fits. */
function Line({ text, y, max, fill, limit = 1 }: { text: string; y: number; max: number; fill: string; limit?: number }) {
  const w = pixelTextWidth(text);
  if (!w) return null;
  const k = Math.min(limit, max / w);
  return <path d={pixelTextPath(text)} fill={fill} transform={`translate(${PLOT_W / 2 - w * k / 2} ${y}) scale(${k})`} />;
}
const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h-${w}z`;

/** The evening garden: sky, arena lights, a hedge and a stone path. */
const Plot = memo(function Plot() {
  return <>
    <path d={rect(0, 0, PLOT_W, 60)} fill="#141b33" /><path d={rect(0, 60, PLOT_W, 34)} fill="#1d2745" /><path d={rect(0, 94, PLOT_W, 30)} fill="#2b3557" />
    <path d="M9 14h1v1h-1zM31 38h1v1h-1zM47 9h1v1h-1zM88 22h1v1h-1zM104 47h1v1h-1zM119 12h1v1h-1zM17 63h1v1h-1zM75 51h1v1h-1z" fill="#e9ecff" />
    <path d="M0 104h10v-8h8v8h14v-14h12v14h40v-10h10v10h16v-16h8v16h10v20H0z" fill="#1a2340" />
    <path d="M36 96h2v2h-2zM40 100h2v2h-2zM112 94h2v2h-2zM86 100h2v2h-2zM12 101h2v2h-2z" fill="#ffcf73" />
    <path d={rect(0, 118, PLOT_W, 30)} fill="#1d4a37" />
    <path d="M0 118h6v-2h9v2h11v-3h8v3h13v-2h10v2h14v-3h11v3h9v-2h12v2h8v-2h9v2h8v3H0z" fill="#2a6549" />
    <path d="M4 126h3v2h-3zM21 133h3v2h-3zM38 125h3v2h-3zM92 129h3v2h-3zM109 136h3v2h-3zM119 125h3v2h-3z" fill="#3b8560" />
    <path d={rect(0, 148, PLOT_W, 48)} fill="#4a4f63" /><path d={rect(0, 148, PLOT_W, 2)} fill="#6d738c" />
    <path d="M0 164h128v1H0zM0 180h128v1H0zM20 150h1v14h-1zM84 150h1v14h-1zM50 165h1v15h-1zM112 165h1v15h-1zM22 181h1v15h-1zM86 181h1v15h-1z" fill="#383d50" />
  </>;
});

export interface StatueProps { name: string; line?: string; metal: StatueMetal; pose: StatuePose; number?: number | null; size?: number; /** Stand in the garden (the default), or on a plain ground. */ garden?: boolean; className?: string; /** How he looks, for someone else's player. */ look?: Appearance }
/** A finished career's player in bronze, silver or gold, on his stand with a plaque. */
export const Statue = memo(function Statue({ name, line = '', metal, pose, number, size = 160, garden = true, className, look: given }: StatueProps) {
  const saved = usePlayerLook(pose === 't' ? '' : name), look = given ?? saved;
  const key = look ? JSON.stringify(look) : '';
  const paths = useMemo(() => statuePaths({ playerId: name, number, appearance: key ? JSON.parse(key) : undefined }, metal, pose), [name, number, key, metal, pose]);
  const ramp = METAL_RAMPS[metal], words = fold(name), last = words.split(' ').at(-1) ?? words;
  // A long name keeps the family name, so it can be read on a phone.
  const plaque = pixelTextWidth(words) > 80 ? last : words;
  return <svg className={`statue statue-${METAL_NAME[metal]}${className ? ` ${className}` : ''}`} viewBox={`0 0 ${PLOT_W} ${PLOT_H}`} width={size} height={Math.round(size * PLOT_H / PLOT_W)} shapeRendering="crispEdges" role="img" aria-label={`${METAL_NAME[metal]} statue of ${name}${line ? `: ${line.toLowerCase()}` : ''}`}>
    {garden && <Plot />}
    <path d={rect(14, 184, 100, 4)} fill="#0b0e18" opacity=".45" />
    {/* The stand: three stone steps, lit from the left. */}
    <path d={rect(30, STAND_Y, 68, 6)} fill="#aab1c4" /><path d={rect(30, STAND_Y, 68, 1)} fill="#dfe4ef" /><path d={rect(30, STAND_Y + 5, 68, 1)} fill="#5b627a" />
    <path d={rect(34, STAND_Y + 6, 60, FLOOR - STAND_Y + 12)} fill="#7e8599" /><path d={rect(34, STAND_Y + 6, 4, FLOOR - STAND_Y + 12)} fill="#a3aabd" /><path d={rect(88, STAND_Y + 6, 6, FLOOR - STAND_Y + 12)} fill="#5b627a" />
    <path d={rect(26, FLOOR + 18, 76, 10)} fill="#989fb3" /><path d={rect(26, FLOOR + 18, 76, 1)} fill="#cdd3e1" /><path d={rect(26, FLOOR + 26, 76, 2)} fill="#5b627a" /><path d={rect(96, FLOOR + 19, 6, 7)} fill="#6d748b" />
    {/* The plaque, in the statue's metal. */}
    <path d={rect(20, STAND_Y + 14, 88, 28)} fill={ramp[1]} /><path d={rect(22, STAND_Y + 16, 84, 24)} fill={ramp[3]} /><path d={rect(22, STAND_Y + 16, 84, 1)} fill={ramp[6]} /><path d={rect(22, STAND_Y + 16, 1, 24)} fill={ramp[5]} /><path d={rect(22, STAND_Y + 39, 84, 1)} fill={ramp[2]} />
    {[[24, 18], [103, 18], [24, 37], [103, 37]].map(([x, y]) => <path key={`${x}-${y}`} d={rect(x, STAND_Y + y - 0, 1, 1)} fill={ramp[7]} />)}
    <Line text={plaque} y={STAND_Y + (line ? 19 : 24)} max={76} fill={ramp[0]} limit={1.4} />
    {line && <Line text={line} y={STAND_Y + 31} max={76} fill={ramp[0]} limit={0.8} />}
    <g transform={`translate(${(PLOT_W - STATUE_W) / 2} ${FEET - STATUE_H})`}>{paths.map(p => <path key={p.fill} fill={p.fill} d={p.d} />)}</g>
    {metal === 'g' && <g className="statue-shine" fill="#ffffff"><path d="M36 40h1v2h2v1h-2v2h-1v-2h-2v-1h2z" /><path d="M92 62h1v2h2v1h-2v2h-1v-2h-2v-1h2z" /><path d="M46 100h1v2h2v1h-2v2h-1v-2h-2v-1h2z" /></g>}
  </svg>;
});
