import type { CourtDesignId } from '../simulation/teamDesigns';

const X = 62, Y = 85, W = 876, H = 450, CX = X + W / 2, CY = Y + H / 2;
/** Both long sides, the second one a mirror of the first. */
const both = (d: string, fill: string, opacity = 1) => <><path d={d} fill={fill} opacity={opacity} /><path d={d} fill={fill} opacity={opacity} transform={`translate(0 ${CY * 2}) scale(1 -1)`} /></>;
const step = (n: number) => Math.round(n / 4) * 4;

/** A painted court in the team's colours, on the floor inside the lines (Watch Game and the design picker). */
export function CourtDesign({ design, paint, trim, opacity = 0.8 }: { design: CourtDesignId; paint: string; trim: string; opacity?: number }) {
  const floor = Y + H;
  const art = () => {
    switch (design) {
      case 'stripes': return Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${X - 220 + i * 100} ${floor}l220 ${-H}h50l-220 ${H}z`} fill={i % 2 ? trim : paint} />);
      case 'rings': return [420, 360, 300, 240, 180, 120].map((r, i) => <circle key={r} cx={CX} cy={CY} r={r} fill={i % 2 ? trim : paint} opacity={i % 2 ? 0.75 : 1} />);
      case 'diamonds': return <>{Array.from({ length: 7 }, (_, i) => { const x = X + 54 + i * 128, r = 64; return <g key={i}><path d={`M${x} ${CY - 160}l${r} 160l${-r} 160l${-r} -160z`} fill={i % 2 ? trim : paint} /><path d={`M${x} ${CY - 80}l${r / 2} 80l${-r / 2} 80l${-r / 2} -80z`} fill={i % 2 ? paint : trim} /></g>; })}</>;
      case 'rays': return Array.from({ length: 24 }, (_, i) => { const a = i * Math.PI / 12, b = a + Math.PI / 24; return <path key={i} d={`M${CX} ${CY}L${CX + Math.cos(a) * 620} ${CY + Math.sin(a) * 620}L${CX + Math.cos(b) * 620} ${CY + Math.sin(b) * 620}z`} fill={i % 2 ? trim : paint} />; });
      case 'peaks': return <>{both(`M${X} ${floor}V${floor - 60}L${X + 110} ${floor - 170}L${X + 220} ${floor - 70}L${X + 330} ${floor - 190}L${X + 438} ${floor - 90}L${X + 560} ${floor - 200}L${X + 680} ${floor - 80}L${X + 780} ${floor - 160}L${X + W} ${floor - 60}V${floor}z`, paint)}
        {both(`M${X + 80} ${floor - 140}l30 -30l34 31l-16 8l-14 -8l-14 10zM${X + 296} ${floor - 153}l34 -37l36 34l-18 8l-16 -9l-14 10zM${X + 526} ${floor - 164}l34 -36l38 38l-20 7l-16 -9l-16 10zM${X + 752} ${floor - 138}l28 -22l28 30l-14 5l-14 -8l-12 8z`, trim)}</>;
      case 'waves': return [0, 1, 2].map(k => <g key={k}>{both(`M${X} ${floor}V${floor - 130 + k * 44}${Array.from({ length: 11 }, (_, i) => `q22 ${i % 2 ? 30 : -30} 44 0t44 0`).join('')}V${floor}z`, k % 2 ? trim : paint)}</g>);
      case 'bolts': return [X + 300, X + W - 300].map((x, i) => <path key={x} d={`M${x + (i ? -30 : 30)} ${Y}l${i ? 120 : -120} 250h${i ? -70 : 70}l${i ? 60 : -60} 200l${i ? -170 : 170} -255h${i ? 74 : -74}l${i ? -80 : 80} -195z`} fill={i ? trim : paint} />);
      case 'skyline': { const tops = [46, 92, 64, 130, 84, 108, 58, 142, 96, 70, 120, 88, 52, 110, 76, 134, 62, 98], w = W / tops.length;
        const blocks = tops.map((t, i) => `M${step(X + i * w)} ${floor}v${-t}h${step(w) + 4}v${t}z`).join('');
        const windows = tops.flatMap((t, i) => Array.from({ length: Math.floor((t - 16) / 20) }, (_, r) => ((i * 3 + r) % 3 ? `M${step(X + i * w) + 10} ${floor - t + 12 + r * 20}h9v9h-9zM${step(X + i * w) + 28} ${floor - t + 12 + r * 20}h9v9h-9z` : ''))).join('');
        return <>{both(blocks, paint)}{both(windows, trim)}</>; }
    }
  };
  return <svg x={X} y={Y} width={W} height={H} viewBox={`${X} ${Y} ${W} ${H}`} aria-hidden="true" data-testid={`court-design-${design}`}><g opacity={opacity}>{art()}</g></svg>;
}

/** The design on a small court, for the picker. */
export function CourtDesignPreview({ design, paint, trim, apron, width = 120 }: { design: CourtDesignId | null; paint: string; trim: string; apron?: string; width?: number }) {
  return <svg viewBox="42 65 916 490" width={width} height={Math.round(width * 490 / 916)} shapeRendering="crispEdges" aria-hidden="true">
    <rect x="42" y="65" width="916" height="490" fill={apron ?? trim} /><rect x="62" y="85" width="876" height="450" fill="#dba45c" />
    <path d="M62 145h876M62 205h876M62 265h876M62 325h876M62 385h876M62 445h876M62 505h876" stroke="#b97f3e" strokeWidth="3" opacity=".6" />
    {design && <CourtDesign design={design} paint={paint} trim={trim} />}
    <path d="M62 238h177v144H62zM938 238H761v144h177z" fill={paint} />
    <path d="M62 85h876v450H62zM500 85v450M62 238h177v144H62M938 238H761v144h177M62 118h90q190 60 190 192T152 502H62M938 118h-90q-190 60 -190 192t190 192h90" fill="none" stroke="#f6ecd2" strokeWidth="6" /><circle cx="500" cy="310" r="56" fill={paint} stroke="#f6ecd2" strokeWidth="6" />
  </svg>;
}
