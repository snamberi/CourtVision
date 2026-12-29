import { CourtDesign } from './CourtDesign';
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { equippedFloor } from '../profile/profile';
import { formatSeasonYear } from '../simulation/calendar';
import type { TeamIdentity } from '../simulation/teamIdentity';
import { RIM_HEIGHT } from '../visuals/courtPresentation';
import { CLYDE_PATH } from '../visuals/discordGlyph';
import { pixelTextPath, pixelTextWidth, splitTeamName } from '../visuals/pixelFont';
import { DISCORD_URL } from './DiscordLink';
import { FloorPatterns } from './FloorPatterns';
import { CrestArt } from './TeamCrest';
import { TeamMark } from './TeamMark';
import './watchArena.css';

type Team = { teamId: string; name: string };
interface ArenaProps {
  home: Team;
  identity: TeamIdentity;
  awayKit: TeamIdentity;
  id: string;
  hype: number;
  beat?: number;
  fill?: number;
  loud?: number;
  /** Everyone in the home colour (an arena night). */
  colorOut?: boolean;
  mascot?: number;
  rivalry?: boolean;
  building?: { name: string; suites: number };
}

const ink = '#151421', white = '#fff5e4';
const times = <T,>(count: number, f: (index: number) => T) => Array.from({ length: count }, (_, i) => f(i));
const lightColor = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (n >> 16) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114 > 155;
};
const floorStyle = (id: string) =>
  /^(BOS|GEN0?4)$/.test(id) || [...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 6 === 0 ? 'parquet' : 'planks';

// A repeating staggered board layout. Batch rectangles of the same shade into one path.
function maple() {
  const tones = ['#efad74', '#f7b981', '#f3b478', '#efb077', '#f7b47d', '#f6b77c', '#fabf86'];
  const boards = tones.map(() => '');
  const grain = ['', ''];
  for (let row = 0; row < 13; row++) {
    const y = row * 6;
    for (let col = -1; col < 7; col++) {
      const x = col * 66 + (row * 25 + row * row * 3) % 66;
      const n = (col + 7) % 7 + row * 7;
      boards[(n * n + n * 3 + row * 5) % 7] += `M${x} ${y}h66v6h-66Z`;
      grain[n % 2] += `M${x + (n * 13) % 21} ${y + 1 + n % 4}h${14 + (n * 7) % 30}v1h-${14 + (n * 7) % 30}Z`;
    }
  }
  return <>
    <rect width="462" height="78" fill="#f1b079" />
    {boards.map((d, i) => <path key={i} d={d} fill={tones[i]} />)}
    <path d={grain[0]} fill="#97522a" opacity=".09" />
    <path d={grain[1]} fill="#fff0cf" opacity=".16" />
    <path d={times(13, i => `M0 ${i * 6}h462v1H0Z`).join('')} fill="#994722" opacity=".065" />
  </>;
}
const mapleTile = maple();

function CourtLines({ line, lane }: { line: string; lane: string }) {
  // Local origin is the upper left corner of the floor. Mirror the exact same markings at the other end.
  return <g fill="none" strokeWidth="2" stroke={line} shapeRendering="crispEdges">
    <path d="M500 85V535" />
    <ellipse cx="500" cy="310" rx="56" ry="54" />
    {[1, -1].map(side => <g key={side} transform={`translate(${side > 0 ? 62 : 938} 85) scale(${side} 1)`}>
      <path d="M0 27H121A221 214 0 0 1 121 423H0M261 0V17M261 450V433" />
      <path d="M177 171A56 54 0 0 1 177 279" />
      <g stroke={lane}>
        <path d="M0 153H177V297H0M24 189H38A37 36 0 0 1 38 261H24" />
        <path d="M177 171A56 54 0 0 0 177 279" strokeDasharray="9 7" />
        {[153, 297].map(y => <g key={y} transform={`translate(0 ${y}) scale(1 ${y === 153 ? -1 : 1})`}>
          <path d="M65 0V7M93 0V7M121 0V7M149 0V7" />
          <rect x="56" width="9" height="7" fill={lane} stroke="none" />
        </g>)}
      </g>
    </g>)}
    <rect x="62" y="85" width="876" height="450" stroke={white} strokeWidth="2.5" />
  </g>;
}

/** Scale tracking separately from height so long custom names stay on the apron below the stanchion. */
function Baseline({ text, side }: { text: string; side: number }) {
  const w = pixelTextWidth(text);
  return <g transform={`translate(${side > 0 ? 31 : 969} 425) rotate(${-90 * side}) scale(${Math.min(7, 192 / Math.max(w, 1))} 5) skewX(-9) translate(${.55 - w / 2} -3.5)`}>
    <path d={pixelTextPath(text)} fill={white} stroke={white} strokeWidth=".2" />
  </g>;
}

function Floor({ id, home, identity, rivalry, awayTrim }: { id: string; home: Team; identity: TeamIdentity; rivalry: boolean; awayTrim: string }) {
  const { primary, secondary, courtPaint, courtApron, baselineText, centerMark, abbreviation } = identity;
  const { city, nickname } = splitTeamName(home.name);
  const picked = equippedFloor();
  const style = picked === 'team' ? floorStyle(home.teamId) : picked;
  const light = ['planks', 'parquet', 'blonde', 'sand', 'ice', 'gold', 'herringbone', 'frozen', 'schoolgym', 'pastel'].includes(style);
  const line = light ? ink : white;
  const lane = lightColor(courtPaint) ? ink : white;
  return <g shapeRendering="crispEdges">
    <defs>
      {style === 'planks'
        ? <pattern id={`${id}-planks`} width="462" height="78" patternUnits="userSpaceOnUse">{mapleTile}</pattern>
        : <FloorPatterns id={id} />}
      <g id={`${id}-reflection`} fill="#fff7d3">
        <path d="M0 0H13V20H0ZM18 6H36V22H18ZM40 0H46V20H40Z" opacity=".10" />
        <path d="M1 4H13V8H1ZM18 11H36V17H18ZM42 5H46V8H42ZM8 25H24V27H8Z" opacity=".31" />
        <path d="M0 29H13V36H0ZM18 25H36V31H18ZM43 20H46V28H43Z" opacity=".12" />
      </g>
    </defs>
    {/* Dark lacquer beyond the end lines with a narrow strip of the team's apron color. */}
    <rect x="-24" y="65" width="1048" height="490" fill={courtApron} />
    <rect x="-17" y="65" width="1034" height="490" fill="#100f19" opacity=".93" />
    <path d="M-21 76H1021M-21 544H1021" stroke={primary} strokeWidth="3" />
    {rivalry && <rect data-testid="rivalry-trim" x="-21" y="68" width="1042" height="484" stroke={awayTrim} strokeWidth="5" strokeDasharray="18 18" fill="none" />}
    <Baseline text={baselineText || city || abbreviation} side={1} />
    <Baseline text={baselineText || nickname || abbreviation} side={-1} />
    {[31, 969].map(x => <g key={x} transform={`translate(${x - 25} 98)`}><TeamMark logo={identity.logo} fill={secondary} accent={primary} /></g>)}
    <rect x="62" y="85" width="876" height="450" fill={`url(#${id}-${style})`} />
    {style === 'parquet' && <rect x="62" y="85" width="876" height="450" fill="#ffce89" opacity=".22" />}
    {identity.courtDesign && <CourtDesign design={identity.courtDesign} paint={courtPaint} trim={courtApron} />}
    <path d="M62 238H239V382H62ZM938 238H761V382H938Z" fill={courtPaint} opacity=".97" />
    <path d="M62 238H239V245H62ZM938 238H761V245H938Z" fill={white} opacity=".06" />
    <CourtLines line={line} lane={lane} />
    {centerMark === 'initials' && <g data-testid="home-court-logo" transform={`translate(500 310) scale(${Math.min(6, 100 / pixelTextWidth(abbreviation))} 7) translate(${-pixelTextWidth(abbreviation) / 2} -3.5)`}>
      <path d={pixelTextPath(abbreviation)} fill={primary} stroke={white} strokeWidth=".6" paintOrder="stroke" />
    </g>}
    {centerMark !== 'none' && centerMark !== 'initials' && <g data-testid="home-court-logo" transform="translate(422 232) scale(.78)">
      <CrestArt team={home} identity={identity} />
    </g>}
    <g transform="translate(358 110) skewX(-14)" fill={line}>
      <path d={pixelTextPath(rivalry ? 'RIVALRY WEEK' : 'COURTVISION', 1.8)} />
    </g>
    {light && [[110, 184], [340, 166], [588, 120], [662, 120], [741, 187], [302, 402], [364, 408], [660, 405], [838, 427]].map(([x, y]) =>
      <use key={x} href={`#${id}-reflection`} x={x} y={y} opacity={y < 200 ? .88 : .58} />)}
  </g>;
}

const skin = ['#dea078', '#b86742', '#ffbd85', '#985535', '#f4c999', '#76452e'];
const hair = ['#181221', '#452832', '#73382a', '#cf9256', '#2a1a25'];
const shirts = ['#61709b', '#9c4453', '#f1dacd', '#36476b', '#c66e43', '#343140', '#98705b', '#55516d'];

// Spectators are reusable sprites. The shirt color comes from the individual seat's <use>.
function Fan({ n, back }: { n: number; back: boolean }) {
  const tone = skin[n % skin.length], cut = hair[n % hair.length];
  return <>
    <path d="M4 2H6V0H14V2H16V11H14V13H17V15H19V26H1V15H3V13H6V11H4Z" fill="#0c0b14" />
    <path d="M4 14H7V12H13V14H16V16H18V24H2V16H4Z" fill="currentColor" />
    <path d="M5 17H6V22H5ZM14 17H15V24H14ZM7 13H13V15H7ZM3 22H18V25H3Z" opacity=".32" />
    <path d="M5 4H15V11H13V13H7V11H5ZM3 19H5V24H3ZM15 19H17V24H15Z" fill={tone} />
    <path d="M12 6H15V11H13V13H7V11H12Z" opacity=".22" />
    {n % 5 !== 1 && <path d={back
      ? 'M7 1H13V2H15V11H13V12H7V11H5V2H7Z'
      : 'M7 1H13V2H15V7H14V5H12V4H8V5H6V7H5V2H7Z'} fill={cut} />}
    {!back && <path d="M7 7H9V9H7ZM11 7H13V9H11ZM9 10H11V11H9Z" fill="#1b1019" />}
    {n % 4 === 0 && <path d="M6 1H14V2H16V4H18V5H4V2H6Z" fill="currentColor" />}
    {n % 5 === 2 && <path d="M4 4H7V11H5V15H3V6H4ZM13 5H16V7H17V15H15V11H13Z" fill={cut} />}
    {n % 3 === 0 && <path d="M7 16H9V18H11V16H13V20H11V22H9V20H7Z" fill="#fff0d1" opacity=".64" />}
    {back && <path d="M2 22H18V24H19V32H1V24H2Z" fill="#2c2939" stroke="#100e17" strokeWidth="2" />}
  </>;
}

function CrowdDefs({ id }: { id: string }) {
  return <defs>
    {times(24, n => <g id={`${id}-fan-${n}`} key={n}><Fan n={n} back={n >= 16} /></g>)}
    <g id={`${id}-chair`}>
      <path d="M2 8H18V10H19V26H1V10H2Z" fill="#302c3f" stroke="#0b0b14" strokeWidth="2" />
      <path d="M3 10H17V12H3Z" fill="#484553" />
      <path d="M3 20H17V25H3Z" fill="#1e1d2c" />
    </g>
    <g id={`${id}-hands`}>
      <path d="M0 17H-2V12H-4V6H-1V10H1V15H4V18H0ZM16 15H19V10H21V6H24V12H22V17H20V18H16Z" fill="#d8976b" stroke="#120e1b" />
    </g>
    <g id={`${id}-aisle`}>
      <rect width="50" height="180" fill="#221e32" />
      {times(12, i => <g key={i} transform={`translate(0 ${i * 15})`}>
        <path d="M0 1H50V4H0Z" fill="#4d4959" />
        <path d="M0 11H50V14H0Z" fill="#171524" />
        <path d="M21 5H29V10H21Z" fill="#e8793d" />
        <path d="M22 6H28V9H22Z" fill="#ffe5ad" />
      </g>)}
    </g>
  </defs>;
}

// Rasterize the seating once at native pixel density. The SVG fallback is used for SSR and
// when a locked-down browser disallows canvas reads. Data URIs also travel with exported clips.
function StaticLayer({ children, floor=false }: { children: ReactNode; floor?: boolean }) {
  const source = useRef<SVGGElement>(null);
  const [bitmap, setBitmap] = useState('');
  const [x,y,w,h]=floor ? [-24,65,1048,490] : [-140,-175,1280,865];
  const density=floor ? 2 : 1;
  useEffect(() => {
    if (!source.current || typeof CanvasRenderingContext2D === 'undefined') return;
    // Custom image crests may rely on the document's origin. Keep those
    // courts as vectors instead of dropping an asset from an isolated SVG.
    if (source.current.querySelector('image')) return;
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width=w*density; canvas.height=h*density;
      const g = canvas.getContext('2d');
      if (!g) return;
      g.drawImage(image, 0, 0);
      try { setBitmap(canvas.toDataURL()); } catch { /* retain the vector seating */ }
    };
    const scene = new XMLSerializer().serializeToString(source.current);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w*density}" height="${h*density}">${scene}</svg>`;
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    return () => { image.onload = null; };
  }, [x,y,w,h,density]);
  return bitmap ? <image href={bitmap} x={x} y={y} width={w} height={h} style={{ imageRendering: 'pixelated' }} /> :
    <g ref={source} shapeRendering="crispEdges">{children}</g>;
}

// Seat colors and attendance stay fixed across replays, independent of the simulation seed.
function Crowd({ id, primary, secondary, fill, loud, colorOut }: { id: string; primary: string; secondary: string; fill: number; loud: number; colorOut: boolean }) {
  const active: ReactNode[] = [];
  const fan = (x: number, y: number, opacity: number, back = false, section = false) => {
    const mix = Math.imul(x + 191, 14879137) ^ Math.imul(y + 213, 73428767);
    const n = Math.imul(mix ^ (mix >>> 16), 0x45d9f3b) >>> 0;
    const index = (n >>> 4) % (back ? 8 : 16) + (back ? 16 : 0);
    const club = section && loud > 0;
    const shade = (n >>> 11) % 12;
    const color = club || colorOut || shade < 4 ? primary : shade === 4 ? secondary : shirts[(n >>> 8) % shirts.length];
    const key = x * 1000 + y;
    if (!club && (n % 1000) / 1000 >= fill) return <use key={key} x={x} y={y} href={`#${id}-chair`} />;
    const fy = y + (n >>> 12) % 3;
    const wave = (n >>> 14) % (club ? 4 : opacity > .8 ? 18 : 56);
    if (wave >= 3) return <use key={key} color={color} href={`#${id}-fan-${index}`} x={x} y={fy} />;
    const stand = club && loud >= 2 && wave < loud;
    active.push(<g key={key} className={`bowl-wave-${wave}${stand ? ' bowl-stand' : ''}`} opacity={opacity}>
      <use color={color} href={`#${id}-live-fan-${index}`} x={x} y={fy} />
      <use display="none" className="bowl-hands" href={`#${id}-live-hands`} x={x} y={fy} />
      {club && loud >= 2 && wave === 1 && <path className="court-foam" d={`M${x - 3} ${fy + 11}v-9h2v-6h3v6h-3v9Z`} fill={secondary} stroke={ink} />}
    </g>);
    return null;
  };
  return <g shapeRendering="crispEdges">
    <StaticLayer key={[id, primary, secondary, fill, loud, colorOut].join(':')}>
      <CrowdDefs id={id} />
      <rect x="-140" y="-175" width="1280" height="865" fill="#12101b" />
      {[-175, 601].map(y => <g key={y} transform={`translate(-140 ${y})`}>
        {times(5, i => <use key={i} href={`#${id}-aisle`} x={105 + i * 255} />)}
      </g>)}
      {times(7, row => <g key={row} opacity={.35 + .09 * row}>
        {times(64, i => {
          const x = i * 20 + (row % 2) * 3;
          return x % 255 < 90 || x % 255 >= 155 ? fan(x - 140, -178 + row * 24, .35 + .09 * row) : null;
        })}
      </g>)}
      <path d="M-140 -5H1140V4H-140Z" fill="#242332" />
      <path d="M-140 6H1140V39H-140Z" fill={primary} opacity=".56" />
      {[-140, 1040].map(x => <g key={x}>
        <rect x={x} y="5" width="100" height="550" fill="#201d31" />
        <path d={`M${x} 255h100v64h-100Z`} fill="#090812" />
        {times(20, row => times(5, col => fan(x + col * 20, (row < 10 ? 3 : 68) + row * 24, 1, false, row >= 10 && x < 0)))}
      </g>)}
      <path d="M-140 582H1140V601H-140Z" fill={primary} opacity=".63" />
      {times(5, row => <g key={row} opacity={1 - row * .1}>
        {times(64, col => {
          const x = col * 20 + (row % 2) * 3;
          return !row || x % 255 < 90 || x % 255 >= 155 ? fan(x - 140, 561 + row * 29 + (row ? 12 : 0), 1 - row * .1, true) : null;
        })}
      </g>)}
    </StaticLayer>
    <CrowdDefs id={`${id}-live`} />
    {active}
    <path d="M-140 -19H1140M-140 -4H1140" stroke="#696273" strokeWidth="2" />
    <path d="M-140 -12H1140" stroke="#514c5f" strokeWidth="14" strokeDasharray="2 16" />
  </g>;
}

function ScorersTable({ name, primary, secondary }: { name: string; primary: string; secondary: string }) {
  const text = name.toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim().slice(0, 22) || 'COURTVISION';
  const w = pixelTextWidth(text);
  return <g transform="translate(385 4)" shapeRendering="crispEdges">
    <rect x="2" y="46" width="228" height="16" fill="#000" opacity=".4" />
    {times(5, i => <g key={i} transform={`translate(${31 + i * 37} 1) scale(1.12 1.3)`} color="#393644">
      <Fan n={i + 5} back={false} />
      <path d="M8 13H12V15H11V19H9V15H8Z" fill={white} />
      <path d="M-1 17H14V23H-1Z" fill="#75727e" stroke={ink} /><path d="M1 19H12V22H1Z" fill="#a7a9b9" />
      <path d="M19 18H22V24H19Z" fill={i % 2 ? '#ec8344' : '#89aed3'} />
    </g>)}
    <path d="M0 30H230V56H0Z" fill="#211e2e" stroke="#080812" strokeWidth="3" />
    <path d="M0 30H230M2 54H228" stroke="#655f6d" strokeWidth="2" />
    <path d="M8 52L15 32H28L21 52ZM203 52L210 32H223L216 52Z" fill={primary} />
    <path d="M6 52L13 32M201 52L208 32" stroke={secondary} strokeWidth="2" />
    <path transform={`translate(115 43) skewX(-13) scale(${Math.min(2, 150 / w)} 2) translate(${-w / 2} -3.5)`} d={pixelTextPath(text)} fill="#fff6ec" />
    <a href={DISCORD_URL} target="_blank" rel="noopener noreferrer" aria-label="Join the Court Vision Discord (opens in a new tab)" className="court-discord">
      <rect x="5" y="8" width="20" height="19" fill="#434b91" stroke="#100f1e" strokeWidth="2" />
      <path transform="translate(7 10)" d={CLYDE_PATH} fill="#fff" />
    </a>
  </g>;
}

const Bowl = memo(function Bowl({ homeId, name, identity, awayTrim, id, fill, loud, colorOut, rivalry, arenaName, suites }: {
  homeId: string; name: string; identity: TeamIdentity; awayTrim: string; id: string;
  fill: number; loud: number; colorOut: boolean; rivalry: boolean; arenaName: string; suites: number;
}) {
  const { primary, secondary, bannerPlacement, championshipYears } = identity;
  return <>
    <Crowd id={id} primary={primary} secondary={secondary} fill={fill} loud={loud} colorOut={colorOut} />
    <StaticLayer floor key={JSON.stringify([homeId,name,identity,awayTrim,rivalry])}>
      <Floor id={id} home={{ teamId: homeId, name }} identity={identity} awayTrim={awayTrim} rivalry={rivalry} />
    </StaticLayer>
    <ScorersTable name={arenaName} primary={primary} secondary={secondary} />
    {suites > 0 && <g data-testid="arena-suites">
      <rect x="60" y="-118" width="880" height="13" fill="#151523" />
      {times(suites * 9, i => <rect key={i} x={60 + (i + .5) * 880 / (suites * 9) - 7} y="-114" width="14" height="5" fill={i % 4 ? '#ffd166' : '#fff3c4'} />)}
    </g>}
    {bannerPlacement !== 'hidden' && <g data-testid="championship-rafters">
      {championshipYears?.slice(-8).map((year, i) => <g key={year} transform={`translate(${(bannerPlacement === 'right' ? 640 : 70) + i * 38} -71)`}>
        <path d="M0 0H32V29L16 35L0 29Z" fill={secondary} stroke={primary} strokeWidth="2" />
        <g fill={lightColor(secondary) ? ink : white} fontFamily="monospace" textAnchor="middle">
          <text x="16" y="12" fontSize="5">CHAMPION</text>
          <text x="16" y="24" fontSize="10" fontWeight="bold">{formatSeasonYear(year)}</text>
        </g>
      </g>)}
    </g>}
  </>;
});

// Keep the bowl mounted without rebuilding seating or the painted floor on a cheer.
const TableLights=memo(function TableLights({beat,accent}:{beat:number;accent:string}){
  const ad=Math.floor(beat/24)%3;
  const message=ad===1?'COURTVISION':ad===2?'FILM ROOM':'';
  return <g transform="translate(385 4)" shapeRendering="crispEdges">
    <path d={`M${50+37*(beat%5)} 23h3v2h-3Z`} fill="#f6d483"/>
    {message && <g transform="translate(115 43)">
      <path d="M-85 -10H85V10H-85Z" fill="#191724"/>
      <path d="M-85 9H85" stroke={accent} strokeWidth="2"/>
      <path transform={`skewX(-12) scale(2) translate(${-pixelTextWidth(message)/2} -3.5)`} d={pixelTextPath(message)} fill="#fff8ea"/>
    </g>}
  </g>;
});

export function Arena({ home, identity, awayKit, id, hype, beat=0, fill = 1, loud = 0, colorOut = false, rivalry = false, building }: ArenaProps) {
  return <g className="court-bowl" data-cheer={Math.min(3, Math.floor(hype * 3.4))}>
    <Bowl homeId={home.teamId} name={home.name} identity={identity} awayTrim={awayKit.secondary} id={id}
      fill={fill} loud={loud} colorOut={colorOut} rivalry={rivalry} arenaName={identity.arenaName || building?.name || ''} suites={building?.suites ?? 0} />
    <TableLights beat={beat} accent={identity.secondary}/>
  </g>;
}

type HoopProps = { x: number; net: number; rim: number; pad: string; shotClock?: number; clock?: string };

const Clock = memo(function Clock({ clock, shotClock }: Pick<HoopProps, 'clock' | 'shotClock'>) {
  const game = clock?.match(/\d+:\d{2}/)?.[0];
  if (!game && shotClock == null) return null;
  return <g transform="translate(-15 -16)">
    <path d="M-1 -1H31V31H-1Z" fill="#0d0b15" stroke="#696474" strokeWidth="2" />
    {game && <g transform={`translate(${(30 - pixelTextWidth(game)) / 2} 3)`} fill="#ffd174">
      <path d={pixelTextPath(game)} />
      <path d="M0 1H1V3H0ZM0 5H1V7H0Z" transform={`translate(${game.indexOf(':') * 6 + 1} 0)`} />
    </g>}
    {shotClock != null && <path d={pixelTextPath(String(shotClock), 2)} fill="#ff3941" transform={`translate(${15 - pixelTextWidth(String(shotClock))} 13)`} />}
  </g>;
});

export const Hoop = memo(function Hoop({ x, net, rim, pad, clock, shotClock }: HoopProps) {
  const side = x < 500 ? 1 : -1;
  const shake = Math.round(Math.sin(rim * 12) * rim * 2);
  const drop = Math.round(net * 7), flare = Math.round(net * 3);
  return <g transform={`translate(${x} 310) scale(${side} 1)`} shapeRendering="crispEdges">
    {/* The padded base sits behind the baseline. The truss casts a narrow shadow toward midcourt. */}
    <ellipse cx="-82" cy="5" rx="38" ry="6" fill="#080813" opacity=".68" />
    <path d="M-88 -3H-17V6H-88Z" fill="#190d24" opacity=".16" />
    <path d="M-112 4V-11L-102 -20H-90V-46H-70V6H-112Z" fill="#302c39" stroke="#090913" strokeWidth="3" />
    <path d="M-111 -10H-88V-1H-111ZM-86 -44H-72V2H-86Z" fill={pad} />
    <path d="M-86 -45V0H-82V-45ZM-104 -18H-93V-14H-108Z" fill="#fff" opacity=".22" />
    <path d="M-77 2H-72V-44H-77Z" opacity=".3" />
    <g transform={`translate(0 ${-RIM_HEIGHT})`}>
      <path d="M-79 18V-38M-76 16L-46 -6M-75 -8L-21 -26" fill="none" stroke="#090913" strokeWidth="6" />
      <path d="M-79 18V-38M-76 16L-46 -6M-75 -8L-21 -26" fill="none" stroke="#9e9aa7" strokeWidth="2" />
      <path d="M-91 13V3L-63 -12H-15V1H-60L-87 14Z" fill="#675f70" stroke="#090913" strokeWidth="2" />
      <path d="M-89 10V4L-62 -10H-18V-5H-62Z" fill="#dedde4" />
      <g transform={`translate(-79 -47) scale(${side} 1)`}><Clock clock={clock} shotClock={shotClock} /></g>
      <g transform={`translate(0 ${shake})`}>
        {/* Raked glass, alignment square, breakaway hardware and a team-colored bumper. */}
        <path d="M-25 -17L-13 -39V-8L-25 15Z" fill="#a3cee4" fillOpacity=".62" stroke="#0e0d1a" strokeWidth="5" />
        <path d="M-25 -17L-13 -39V-8L-25 15Z" fill="none" stroke="#fffdf7" strokeWidth="2" />
        <path d="M-21 -7L-16 -16V-7L-21 3Z" fill="none" stroke={white} strokeWidth="2" />
        <path d="M-26 12L-13 -11V-6L-26 18Z" fill={pad} stroke="#090913" strokeWidth="1.5" />
        <path d="M-19 -2H-9V2H-19Z" fill="#c64714" stroke="#110e14" />
        <ellipse rx="10" ry="4" stroke="#130d14" strokeWidth="4" fill="none" />
        <g fill="none" stroke={white} strokeWidth="1.3">
          {[-8, -4, 0, 4, 8].map(x => <path key={x} d={`M${x} 2L${x * .6 + flare} ${16 + drop}`} />)}
          {times(3, row => <path key={row} transform={`translate(${row * flare / 3} ${4 + row * (4 + drop / 3)}) scale(${1 - row * .12} ${1 + drop / 15})`} d="M-8 0L-4 4L0 0L4 4L8 0" />)}
        </g>
        <ellipse rx="10" ry="4" fill="none" stroke="#fb6318" strokeWidth="2.5" />
        <path d="M-8 2Q0 6 8 2" fill="none" stroke="#ffb746" strokeWidth="1.4" />
      </g>
    </g>
  </g>;
});
