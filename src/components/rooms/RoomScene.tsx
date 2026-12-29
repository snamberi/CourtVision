import { memo, type ReactNode } from 'react';
import { SHELL_COVERS, type RoomId, type RoomLook } from '../../rooms/rooms';
import { pixelTextPath, pixelTextWidth } from '../../visuals/pixelFont';
import { ROOM_H, ROOM_W, drawPiece, type RoomColors } from './roomArt';

const R = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h-${w}z`;
/** What your work put in the room: it isn't bought. */
export interface RoomFacts { titles?: number; numbers?: number[]; jersey?: number | null }

function Cup({ x, y }: { x: number; y: number }) { return <path d={`M${x + 1} ${y}h7v5h-2v3h2v2h-7v-2h2v-3h-2zM${x - 1} ${y + 1}h2v3h-2zM${x + 8} ${y + 1}h2v3h-2z`} fill="#ffd166" />; }
function Num({ n, cx, y, fill, k = 1 }: { n: number; cx: number; y: number; fill: string; k?: number }) { const t = String(n); return <path d={pixelTextPath(t)} fill={fill} transform={`translate(${cx - pixelTextWidth(t) * k / 2} ${y}) scale(${k})`} />; }

function Desk({ facts, c }: { facts: RoomFacts; c: RoomColors }) {
  const titles = Math.min(6, facts.titles ?? 0), numbers = (facts.numbers ?? []).slice(0, 3);
  return <>
    {numbers.map((n, i) => <g key={i}><path d={`M${250 + i * 22} 10h18v24l-9 -5l-9 5z`} fill={c.team} stroke="#0b1018" /><Num n={n} cx={259 + i * 22} y={15} fill={c.trim} /></g>)}
    <path d={R(246, 60, 66, 4)} fill="#8a5a34" /><path d={R(250, 64, 3, 5) + R(305, 64, 3, 5)} fill="#5c3b22" />
    {Array.from({ length: titles }, (_, i) => <Cup key={i} x={249 + i * 10.5} y={50} />)}
    <path d={R(252, 98, 66, 48)} fill="#0b1018" /><path d={R(250, 100, 70, 7)} fill="#a8713f" /><path d={R(254, 107, 62, 38)} fill="#7d5433" /><path d={R(258, 112, 24, 13) + R(258, 128, 24, 13) + R(290, 112, 22, 29)} fill="#63401f" /><path d={R(268, 117, 4, 2) + R(268, 133, 4, 2) + R(293, 125, 2, 4)} fill="#ffd166" />
    <path d={R(258, 92, 15, 8)} fill="#23272f" /><path d={R(256, 89, 19, 4)} fill="#e8323c" /><path d={R(288, 82, 24, 15)} fill="#0b1018" /><path d={R(290, 84, 20, 11)} fill="#4da3ff" /><path d={R(297, 97, 6, 3)} fill="#59657c" /><path d={R(292, 91, 3, 3) + R(297, 88, 3, 6) + R(302, 86, 3, 8)} fill="#ffffff" />
  </>;
}
function Lockers({ facts, c }: { facts: RoomFacts; c: RoomColors }) {
  return <>{[0, 1, 2].map(i => { const x = 248 + i * 24; return <g key={i}>
    <path d={R(x, 34, 23, 112)} fill="#0b1018" /><path d={R(x + 1, 35, 21, 110)} fill={i === 1 ? '#241a12' : '#6e4524'} /><path d={R(x + 1, 35, 21, 9)} fill={c.team} /><path d={R(x + 1, 44, 21, 1)} fill={c.trim} />
    {i === 1 ? <><path d={R(x + 4, 50, 15, 1)} fill="#8b95a8" /><path d={`M${x + 5} 53h3l3 3h1l3 -3h3v26h-13z`} fill={c.team} /><path d={`M${x + 5} 53h2v5h-2zM${x + 16} 53h2v5h-2z`} fill={c.trim} />{facts.jersey != null && <Num n={facts.jersey} cx={x + 11.5} y={62} fill={c.trim} />}<path d={R(x + 1, 122, 21, 2)} fill="#8a5a34" /><path d={`M${x + 4} 138v-6h5l5 3h4v3z`} fill="#f4f0e6" /><path d={R(x + 4, 138, 14, 2)} fill="#e8552a" /></>
      : <><path d={R(x + 4, 50, 15, 3) + R(x + 4, 56, 15, 3) + R(x + 4, 62, 15, 3)} fill="#4a2c14" /><path d={R(x + 16, 92, 3, 9)} fill="#c9ced8" /><path d={R(x + 2, 46, 1, 96)} fill="#94602f" /></>}
  </g>; })}</>;
}

/** The office or the locker room as it stands, with whoever is in it. */
export const RoomScene = memo(function RoomScene({ room, look, colors, facts = {}, person, label }: { room: RoomId; look: RoomLook; colors: RoomColors; facts?: RoomFacts; person?: ReactNode; label: string }) {
  const put = (slot: Exclude<keyof RoomLook, 'shell'>) => (look.shell && SHELL_COVERS.includes(slot) ? null : drawPiece(slot, look[slot] ?? '', colors));
  return <svg className="room-scene" viewBox={`0 0 ${ROOM_W} ${ROOM_H}`} shapeRendering="crispEdges" role="img" aria-label={label}>
    {look.shell && drawPiece('shell', look.shell, colors)}
    {put('wall')}{put('floor')}{put('view')}{put('art')}{put('rug')}
    {room === 'office' ? <Desk facts={facts} c={colors} /> : <Lockers facts={facts} c={colors} />}
    {put('light')}{put('seat')}{put('corner')}
    {person && <><ellipse cx="156" cy="160" rx="22" ry="5" fill="#05070d" opacity=".4" /><g transform="translate(106 66)">{person}</g></>}
  </svg>;
});
