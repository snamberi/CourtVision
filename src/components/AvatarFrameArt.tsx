/* oxlint-disable react/only-export-components -- Pure SVG drawing helpers, not a Fast Refresh component boundary. */
import type { CSSProperties, ReactNode } from 'react';
import type { AvatarFrameId } from '../profile/avatarFrames';
import { PASS_FRAMES } from '../profile/rankedPassCosmetics';
import { pixelTextPath, pixelTextWidth } from '../visuals/pixelFont';

// All artwork stays inside the 100×100 box, with a clear 62×62 portrait aperture.
// Asset colours are deliberately independent of the application's theme palette.
const INK = '#080e19';
type Metal = { base: string; dark: string; light: string; gem: string };
const copper: Metal = { base: '#d48643', dark: '#693c22', light: '#ffe1a3', gem: '#ff963f' };
const silver: Metal = { base: '#b2cddd', dark: '#435a78', light: '#f1fcff', gem: '#68d8ff' };
const gold: Metal = { base: '#edbd49', dark: '#865624', light: '#fff3b5', gem: '#ee5670' };
const jade: Metal = { base: '#41ba89', dark: '#164b48', light: '#c4ffe1', gem: '#ffc96b' };
const violet: Metal = { base: '#ab84ee', dark: '#40316e', light: '#e9deff', gem: '#7fe9ff' };
const blue: Metal = { base: '#4b9eff', dark: '#1c315f', light: '#dcf7ff', gem: '#f3cf78' };
const polar = (a: number, r: number) => [50 + Math.sin(a * Math.PI / 180) * r, 50 - Math.cos(a * Math.PI / 180) * r];
const polygon = (r: number, n = 32, offset = 0) => Array.from({ length: n }, (_, i) => polar(i * 360 / n + offset, r).map(v => Math.round(v)).join(',')).join(' ');
const around = (n: number, r: number, draw: (x: number, y: number, i: number) => ReactNode, offset = 0) => Array.from({ length: n }, (_, i) => { const [x, y] = polar(i * 360 / n + offset, r); return <g key={i}>{draw(x, y, i)}</g>; });

function Gem({ x, y, color, size = 3 }: { x: number; y: number; color: string; size?: number }) {
  return <g transform={`translate(${x} ${y})`}>
    <path d={`M0 ${-size-1}L${size+1} 0L0 ${size+1}L${-size-1} 0Z`} fill={INK} />
    <path d={`M0 ${-size}L${size} 0L0 ${size}L${-size} 0Z`} fill={color} />
    <path d={`M0 ${-size}L0 0H${-size}Z`} fill="#fff" opacity=".7" />
    <path d={`M0 0H${size}L0 ${size}Z`} fill={INK} opacity=".38" />
  </g>;
}

function Spark({ x, y, color = '#fff5cd', delay = 0, size = 1 }: { x: number; y: number; color?: string; delay?: number; size?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${size})`} className="avf-detail">
    <path className="avf-spark" style={{ animationDelay: `${delay}s` }} d="M-1-4H1V-1H4V1H1V4H-1V1H-4V-1H-1Z" fill={color} />
  </g>;
}

function Ring({ metal, r = 34, rivets = false }: { metal: Metal; r?: number; rivets?: boolean }) {
  return <g fill="none">
    <polygon points={polygon(r)} stroke={INK} strokeWidth="9" />
    <polygon points={polygon(r)} stroke={metal.dark} strokeWidth="7" />
    <polygon points={polygon(r - .6)} stroke={metal.base} strokeWidth="4.2" />
    <path d={`M${50-r} 50A${r} ${r} 0 0 1 ${50+r} 50`} stroke={metal.light} strokeWidth="1.4" />
    <circle cx="50" cy="50" r="30.9" stroke={INK} strokeWidth="1.4" />
    <circle cx="50" cy="50" r={r+2.8} stroke={metal.light} strokeWidth=".6" opacity=".55" />
    {rivets && around(12, r, (x, y) => <g><rect x={x-1} y={y-1} width="2" height="2" fill={metal.dark} /><rect x={x-1} y={y-1} width="1" height="1" fill={metal.light} /></g>, 15)}
  </g>;
}

/** Layered, stepped feathers. A mirrored group keeps both wings within the art box. */
function Wings({ metal, count = 6, dragon = false }: { metal: Metal; count?: number; dragon?: boolean }) {
  return <g>{[-1, 1].map(side => <g key={side} transform={side === 1 ? 'translate(100 0) scale(-1 1)' : undefined}>
    {Array.from({ length: count }, (_, i) => {
      const y = 22 + i*6, tip = 2 + i*1.2, end = 27 - i*.4;
      return <g key={i}>
        <path d={`M${end} ${y+7}H${tip+8}V${y+3}H${tip+4}V${y-1}H${tip}V${y-8}L${end+3} ${y+1}Z`} fill={metal.dark} stroke={INK} strokeWidth="1" />
        <path d={`M${tip+2} ${y-6}L${end+1} ${y+2}L${end-1} ${y+4}H${tip+9}V${y}H${tip+5}V${y-2}H${tip+2}Z`} fill={i%2 ? metal.base : metal.light} opacity={dragon ? .85 : 1} />
        <path d={`M${tip+6} ${y-2}L${end-1} ${y+3}`} fill="none" stroke={metal.dark} strokeWidth=".7" />
        {dragon && <rect x={tip+8} y={y} width="2" height="2" fill={metal.gem} opacity=".5" />}
      </g>;
    })}
    <path d="M21 28L30 35L22 66L17 72L18 60Z" fill={metal.base} stroke={INK} strokeWidth="1" />
    <path d="M22 34L25 37L21 58" stroke={metal.light} fill="none" />
  </g>)}</g>;
}

function Crown({ metal = gold, sapphire = false }: { metal?: Metal; sapphire?: boolean }) {
  return <g>
    <path d="M33 18V6H36V8H39V11H43V7H46V3H48V1H52V3H54V7H57V11H61V8H64V6H67V18L64 22H36Z" fill={metal.dark} stroke={INK} strokeWidth="1.6" />
    <path d="M36 9L43 14L50 4L57 14L64 9V17H36Z" fill={metal.base} />
    <path d="M38 12L43 15L50 7L57 15L62 12" stroke={metal.light} strokeWidth="1.2" fill="none" />
    <path d="M36 18H64V21H36Z" fill={metal.light} /><path d="M36 21H64" stroke={metal.dark} />
    <Gem x={50} y={13} color={sapphire ? '#6bceff' : metal.gem} size={3} />
    {[40,60].map(x => <rect key={x} x={x-1} y="18" width="2" height="2" fill={sapphire ? '#3e7dea' : metal.gem} />)}
  </g>;
}

function Label({ text, metal, dark = false }: { text: string; metal: Metal; dark?: boolean }) {
  const px = text.length > 5 ? .95 : 1.55, width = pixelTextWidth(text)*px;
  return <g>
    <path d="M23 81H77V86H81L77 91L81 96H67V93H33V96H19L23 91L19 86H23Z" fill={metal.dark} stroke={INK} strokeWidth="1" />
    <path d="M25 81H75V93H25Z" fill={dark ? '#111c2b' : metal.base} stroke={INK} strokeWidth="1" />
    <path d="M26 82H74M26 82V91" stroke={metal.light} strokeWidth="1" />
    <path d={pixelTextPath(text, px)} transform={`translate(${50-width/2} ${text.length>5?84:82})`} fill={dark ? metal.light : INK} />
  </g>;
}

function Rank({ rank, metal }: { rank: number; metal: Metal }) {
  return <g><path d="M40 79H60V92L50 98L40 92Z" fill={metal.dark} stroke={INK} strokeWidth="1.4" />
    <path d="M42 81H58V91L50 95L42 91Z" fill={metal.base} />
    <path d="M43 82H57" stroke={metal.light} />
    <path d={pixelTextPath(String(rank),1.35)} transform={`translate(${50-pixelTextWidth(String(rank))*1.35/2} 84)`} fill={INK} />
  </g>;
}

function Ball({ x, y, r = 5 }: { x: number; y: number; r?: number }) {
  return <g transform={`translate(${x} ${y})`}>
    <circle r={r+1} fill={INK} /><circle r={r} fill="#cb601e" />
    <path d={`M${-r} 0A${r} ${r} 0 0 1 ${r} 0Z`} fill="#ffae53" />
    <path d={`M${-r} 0H${r}M0 ${-r}V${r}M${-r*.65} ${-r*.75}Q0 0 ${-r*.65} ${r*.75}M${r*.65} ${-r*.75}Q0 0 ${r*.65} ${r*.75}`} stroke="#642d1e" strokeWidth=".8" fill="none" />
    <path d={`M-2 ${-r+1}H0`} stroke="#ffe2b5" strokeWidth="1" />
  </g>;
}

function Flames({ blueFire = false }: { blueFire?: boolean }) {
  const colors = blueFire ? ['#2149b1','#4a9cff','#c2f5ff'] : ['#b82a35','#fc7028','#ffe085'];
  return <g>{Array.from({length:16},(_,i) => <g key={i} transform={`rotate(${i*22.5} 50 50)`}>
    <g className={`avf-flame avf-flame-${i%3}`} style={{ animationDelay: `${-i*.13}s` }}>
      <path d="M44 20L43 15L47 16L46 10L50 3L50 10L54 13L55 20Z" fill={colors[0]} stroke={INK} strokeWidth=".7" />
      <path d="M46 20L46 16L49 17L49 12L50 9L52 15L53 20Z" fill={colors[1]} />
      <path d="M48 20L50 15L52 20Z" fill={colors[2]} />
    </g>
  </g>)}</g>;
}

function Laurels({ metal }: { metal: Metal }) {
  return <g>{[-1,1].map(side => <g key={side} transform={side===1?'translate(100 0) scale(-1 1)':undefined}>
    <path d="M38 90Q2 70 14 34" stroke={metal.dark} strokeWidth="3" fill="none" />
    {Array.from({length:7},(_,i) => <g key={i} transform={`translate(${10+i*i*.46} ${35+i*7.5}) rotate(${-25+i*8})`}>
      <path d="M0 8L-7 3V-5L0-1L2 4L7-2L9-4V4L4 10Z" fill={metal.base} stroke={INK} strokeWidth=".8" />
      <path d="M-5-2L0 4M3 7L7 2" stroke={metal.light} fill="none" />
    </g>)}
  </g>)}</g>;
}

export function frameArtwork(id: AvatarFrameId): { under?: ReactNode; over: ReactNode } {
  switch (id) {
    case 'rookie': return { over: <><Ring metal={copper} rivets /><circle cx="50" cy="50" r="37.5" fill="none" stroke="#efc184" strokeDasharray="1 3" strokeWidth="1" />{around(4,35,(x,y)=><Ball x={x} y={y} />)}</> };
    case 'courtside': return { under: <>
      <polygon points={polygon(44,8,22.5)} fill="#503122" stroke={INK} strokeWidth="2" />
      <polygon points={polygon(41,8,22.5)} fill="#bf884c" stroke="#eaca88" strokeWidth="1" />
      {Array.from({length:9},(_,i)=><path key={i} d={`M${24+(i%3)*2} ${14+i*9}h${50-(i%3)*2}m-39 2h24`} stroke={i%2?'#704923':'#e7b976'} strokeWidth=".9" opacity=".65" />)}
    </>, over: <><Ring metal={copper} />{around(8,40,(x,y)=><g><rect x={x-2} y={y-2} width="4" height="4" fill="#61432d" /><rect x={x-1.5} y={y-1.5} width="3" height="3" fill="#f2d088" /><path d={`M${x-1} ${y}h2`} stroke="#68472c" strokeWidth=".7" /></g>,22.5)}<Label text="CV" metal={copper} dark /></> };
    case 'neon': return { under: <><circle cx="50" cy="50" r="41" fill="#111731" stroke="#28365a" strokeWidth="1" />{around(4,42,(x,y,i)=><g transform={`rotate(${i*90+45} ${x} ${y})`}><rect x={x-5} y={y-3} width="10" height="6" fill="#132844" stroke="#459ba9" /><path d={`M${x-3} ${y}h6`} stroke="#ff81dd" strokeWidth="2" /></g>,45)}</>, over: <>
      <Ring metal={{base:'#49d6e5',dark:'#244779',light:'#d4ffff',gem:'#ef7edc'}} />
      <circle className="avf-pulse" cx="50" cy="50" r="40" fill="none" stroke="#ff69d6" strokeWidth="1.5" strokeDasharray="36 5 7 5" />
      <g className="avf-orbit"><circle cx="50" cy="50" r="38" fill="none" stroke="#9af7ff" strokeWidth="1.5" strokeDasharray="18 100" /><rect x="48" y="10" width="4" height="3" fill="#edffff" /></g>
    </> };
    case 'blaze': return { under:<Flames />, over:<><Ring metal={{base:'#ee7840',dark:'#79313a',light:'#ffce78',gem:'#ffefba'}} rivets />{[[-1,0],[1,1]].map(([s,i])=><g key={i} className="avf-embers" style={{animationDelay:`${-i*1.4}s`}}><rect x={50+s*41} y="24" width="2" height="3" fill="#ffd281" /><rect x={50+s*39} y="64" width="2" height="2" fill="#f49a3f" /></g>)}<Gem x={50} y={85} color="#ffd281" size={4} /></> };
    case 'dragon': return { under:<Wings metal={jade} dragon />, over:<>
      <Ring metal={jade} rivets />{around(12,35,(x,y)=><path d={`M${x-2} ${y-1}l2 3l2-3`} fill="none" stroke="#c4ffe1" strokeWidth=".8" />,15)}
      <path d="M38 13L35 4H39L44 9L50 4L56 9L61 4H65L62 13L59 21L53 24H47L41 21Z" fill="#276c5b" stroke={INK} strokeWidth="1.4" />
      <path d="M38 5L43 11L39 11ZM62 5L57 11H61Z" fill="#f1d18a" />
      <path d="M42 12L50 7L58 12L55 17H45Z" fill="#61cb94" />
      <path d="M43 15H47V17H43ZM53 15H57V17H53Z" fill="#ffe7a5" /><path d="M44 15H45V17H44ZM55 15H56V17H55Z" fill={INK} />
      <path d="M47 20H53L50 23Z" fill="#b0f7b2" /><Gem x={50} y={87} color="#93e9c6" size={5} /><Spark x={12} y={32} color="#c0ffe2" delay={.8} size={.6} />
    </> };
    case 'celestial': return { under:<><circle cx="50" cy="50" r="43" fill="#1d1637" stroke="#443568" /><circle cx="50" cy="50" r="40" fill="none" stroke="#7963ad" strokeDasharray="1 5" />{around(12,42,(x,y,i)=><rect x={x} y={y} width="1" height="1" fill={i%2?'#f7d5ff':'#66bff2'} />)}</>, over:<>
      <Ring metal={violet} /><g className="avf-orbit avf-orbit-slow"><circle cx="50" cy="50" r="42" fill="none" stroke="#76bddf" strokeWidth=".8" strokeDasharray="26 62" />{around(3,42,(x,y,i)=><Spark x={x} y={y} size={.85} delay={i} />)}</g>
      <Gem x={50} y={14} color="#bcacff" size={5} /><Gem x={50} y={86} color="#82e8ff" size={4} /><Spark x={18} y={24} color="#91e9ff" delay={1.2} size={.6} />
    </> };
    case 'bronzeCrest': return { under:<><path d="M20 17L50 11L80 17V57L70 77L50 96L30 77L20 57Z" fill="#573831" stroke={INK} strokeWidth="2" /><path d="M24 20L50 15L76 20V55L66 74L50 89L34 74L24 55Z" fill="#8b5435" stroke="#d59961" /><Wings metal={copper} count={4} /></>, over:<><Ring metal={copper} rivets /><Gem x={50} y={14} color="#f8c389" size={4} /><Rank rank={3} metal={copper} /></> };
    case 'silverWings': return { under:<Wings metal={silver} />, over:<><Ring metal={silver} rivets /><path d="M50 2L54 9L62 10L56 16L57 23L50 19L43 23L44 16L38 10L46 9Z" fill={silver.base} stroke={INK} strokeWidth="1.5" /><path d="M50 5L50 16L42 11L47 11Z" fill={silver.light} /><Rank rank={2} metal={silver} /><Spark x={24} y={28} color="#e1fcff" delay={.9} size={.7} /></> };
    case 'goldCrown': return { under:<Wings metal={gold} count={7} />, over:<><Ring metal={gold} rivets />{around(4,34,(x,y,i)=><Gem x={x} y={y} color={i%2?'#87d1f4':'#ee5670'} size={2.5} />,45)}<Crown /><Rank rank={1} metal={gold} /><Spark x={17} y={27} size={.7} /><Spark x={79} y={62} delay={1.5} size={.65} /></> };
    case 'undefeated': return { under:<><circle cx="50" cy="50" r="39" fill="#253348" />{[-1,1].map(s=><path key={s} transform={s===1?'translate(100 0) scale(-1 1)':undefined} d="M15 28H9V35H5V65H9V72H15V65H19V35H15Z" fill="#708ca1" stroke={INK} strokeWidth="1.4" />)}</>, over:<><Ring metal={silver} rivets /><path d="M50 3L54 10H62L56 16L58 23L50 19L42 23L44 16L38 10H46Z" fill="#def1fc" stroke={INK} strokeWidth="1.2" /><Gem x={50} y={14} color="#5c92b4" size={2.5} /><Label text="82-0" metal={silver} dark /></> };
    case 'perfectGold': return { under:<Laurels metal={gold} />, over:<><Ring metal={gold} rivets />{around(6,34,(x,y)=><Gem x={x} y={y} color="#d9f5ff" size={2} />,30)}<Crown /><Label text="98-0" metal={gold} /><Spark x={21} y={28} size={.7} delay={1} /><Spark x={83} y={63} size={.6} delay={2} /></> };
    case 'founding': return { under:<><path d="M50 8L80 19L90 50L77 80L50 95L23 80L10 50L20 19Z" fill="#693926" stroke={INK} strokeWidth="1.5" /><path d="M50 12L77 22L86 50L74 77L50 91L26 77L14 50L23 22Z" fill="#a2512b" stroke="#e7ba88" strokeDasharray="2 2" /></>, over:<><Ring metal={copper} rivets /><Ball x={50} y={11} r={8} /><Label text="FOUNDER" metal={{...copper,base:'#f9ddb0',light:'#fff3de'}} /></> };
    case 'sovereign': return { under:<><Wings metal={{base:'#38435f',dark:'#111d35',light:'#687b98',gem:'#6dcfff'}} count={7} /><Flames blueFire /></>, over:<><Ring metal={blue} rivets />{around(4,34,(x,y)=><Gem x={x} y={y} color="#80deff" size={2.5} />,45)}<Crown sapphire /><Label text="GM" metal={gold} dark /><Spark x={13} y={28} color="#a2eaff" size={.65} /><Spark x={86} y={58} color="#a2eaff" delay={1.5} size={.65} /></> };
    // Season 1: a corrupted ring, split into cyan and magenta, with torn slices and dead pixels.
    case 'glitch': return { under:<><circle cx="50" cy="50" r="41" fill="#07070f" stroke="#1c1c33" strokeWidth="1" />{[[16,'#00f0ff',-3],[30,'#ff2bd6',4],[62,'#00f0ff',3],[76,'#ff2bd6',-4]].map(([y,c,dx])=><rect key={y as number} x={10+(dx as number)} y={y as number} width="80" height="3" fill={c as string} opacity=".55" />)}</>, over:<>
      <g className="avf-glitch-a"><circle cx="48.5" cy="50" r="36" fill="none" stroke="#00f0ff" strokeWidth="3" opacity=".9" /></g>
      <g className="avf-glitch-b"><circle cx="51.5" cy="50" r="36" fill="none" stroke="#ff2bd6" strokeWidth="3" opacity=".9" /></g>
      <circle cx="50" cy="50" r="36" fill="none" stroke="#f4f4ff" strokeWidth="1.2" strokeDasharray="9 3 2 3" />
      {[[14,22,'#00f0ff'],[84,30,'#ff2bd6'],[20,74,'#ffffff'],[80,80,'#7dff5a'],[50,9,'#ff2bd6'],[47,91,'#00f0ff']].map(([x,y,c])=><rect key={`${x}-${y}`} x={x as number} y={y as number} width="3" height="3" fill={c as string} />)}
      <g className="avf-glitch-tear"><rect x="6" y="44" width="30" height="4" fill="#00f0ff" opacity=".8" /><rect x="66" y="56" width="28" height="4" fill="#ff2bd6" opacity=".8" /></g>
    </> };
    // Season 3: a ring of cooling basalt with lava cracks, flames along the bottom and embers rising.
    case 'inferno': return { under:<><circle cx="50" cy="50" r="41" fill="#2a0d08" stroke="#120402" strokeWidth="1.5" />{around(10,41,(x,y,i)=><rect key={i} x={x-1} y={y-1} width="2" height="2" fill={i%2?'#ffb347':'#ff4d2e'} opacity=".85" />,0)}</>, over:<>
      <circle cx="50" cy="50" r="36" fill="none" stroke="#3a1a12" strokeWidth="5" />
      <circle cx="50" cy="50" r="36" fill="none" stroke="#ff6b2d" strokeWidth="1.4" strokeDasharray="6 3 2 4" />
      {[28,36,44,52,60,68].map((x,i)=><path key={x} className="avf-flame" d={`M${x-4} ${86-Math.abs(50-x)*0.3}Q${x} ${72-(i%3)*3-Math.abs(50-x)*0.3} ${x+4} ${86-Math.abs(50-x)*0.3}Z`} fill={i%2?'#ffb347':'#ff4d2e'} />)}
    </> };
    // Season 2: a ring of packed ice with icicles hanging below and snowflakes drifting round it.
    case 'frozen': return { under:<><circle cx="50" cy="50" r="41" fill="#123a5c" stroke="#0a2238" strokeWidth="1.5" />{around(8,40,(x,y,i)=><circle key={i} cx={x} cy={y} r="1.6" fill="#ffffff" opacity=".8" />,0)}</>, over:<>
      <circle cx="50" cy="50" r="36" fill="none" stroke="#dff4ff" strokeWidth="4.5" />
      <circle cx="50" cy="50" r="36" fill="none" stroke="#6db8ff" strokeWidth="1.2" strokeDasharray="3 4" />
      {[30,38,46,54,62,70].map((x,i)=><path key={x} d={`M${x-3} ${83-Math.abs(50-x)*0.35}L${x+3} ${83-Math.abs(50-x)*0.35}L${x} ${92+(i%2)*4-Math.abs(50-x)*0.3}Z`} fill="#eaf8ff" stroke="#6db8ff" strokeWidth=".6" />)}
      <g className="avf-snow">{[[16,20],[84,26],[12,60],[88,66],[50,6]].map(([x,y])=><path key={`${x}-${y}`} d={`M${x-3} ${y}H${x+3}M${x} ${y-3}V${y+3}M${x-2} ${y-2}L${x+2} ${y+2}M${x+2} ${y-2}L${x-2} ${y+2}`} stroke="#ffffff" strokeWidth="1" />)}</g>
    </> };
    // Spooky Season: a purple ring wrapped in cobwebs, a spider on a thread and two little pumpkins.
    case 'cobweb': return { under:<><circle cx="50" cy="50" r="41" fill="#1a0f2a" stroke="#0b0614" strokeWidth="1.5" />{around(12,41,(x,y)=><path d={`M50 50L${x} ${y}`} stroke="#3c2a56" strokeWidth=".8" />)}</>, over:<>
      <circle cx="50" cy="50" r="36" fill="none" stroke="#2a1a40" strokeWidth="5" />
      <circle cx="50" cy="50" r="36" fill="none" stroke="#a87ef0" strokeWidth="1.2" strokeDasharray="5 3" />
      {[[12,14,26],[88,14,74]].map(([x,y,x2])=><path key={x} d={`M${x} ${y}Q${(x+x2)/2} ${y+10} ${x2} ${y+3}M${x} ${y+6}Q${(x+x2)/2} ${y+15} ${x2} ${y+9}M${x+(x2>x?4:-4)} ${y-2}L${x+(x2>x?10:-10)} ${y+12}`} fill="none" stroke="#e9eef7" strokeWidth=".7" opacity=".85" />)}
      <path d="M78 4V20" stroke="#e9eef7" strokeWidth=".6" /><g className="avf-detail"><circle cx="78" cy="22" r="3" fill={INK} /><path d="M74 20L72 18M74 23L71 24M82 20L84 18M82 23L85 24" stroke={INK} strokeWidth="1" /><rect x="76.5" y="21" width="1" height="1" fill="#ff7a1a" /><rect x="78.5" y="21" width="1" height="1" fill="#ff7a1a" /></g>
      {[[26,86],[74,86]].map(([x,y])=><g key={x}><ellipse cx={x} cy={y} rx="7" ry="5.5" fill="#ff7a1a" stroke={INK} strokeWidth="1.2" /><path d={`M${x-2.5} ${y-5}V${y+5}M${x+2.5} ${y-5}V${y+5}`} stroke="#d9580b" strokeWidth="1" /><rect x={x-1} y={y-8} width="2" height="3" fill="#3f7a24" /><path d={`M${x-4} ${y-1}h2v1.5h-2zM${x+2} ${y-1}h2v1.5h-2zM${x-3} ${y+2}h6v1h-6z`} fill="#ffd166" /></g>)}
    </> };
    // Winter Wonderland: a ribbon-wrapped ring, a big red bow on top, holly and twinkling lights.
    case 'giftWrap': return { under:<><circle cx="50" cy="50" r="41" fill="#0f3a2a" stroke="#06150f" strokeWidth="1.5" />{around(16,40,(x,y,i)=><circle cx={x} cy={y} r="1.5" fill={['#e8323c','#ffd166','#4da3ff','#ffffff'][i%4]} className="avf-detail" />)}</>, over:<>
      <circle cx="50" cy="50" r="36" fill="none" stroke="#e8323c" strokeWidth="5" />
      <circle cx="50" cy="50" r="36" fill="none" stroke="#ffd166" strokeWidth="1" strokeDasharray="2 6" />
      <path d="M50 4L38 -2L40 12ZM50 4L62 -2L60 12Z" fill="#e8323c" stroke={INK} strokeWidth="1.2" /><path d="M50 12L46 22H49L50 18L51 22H54Z" fill="#c8102e" stroke={INK} strokeWidth=".8" /><circle cx="50" cy="8" r="3.2" fill="#ff5a64" stroke={INK} strokeWidth="1" />
      {[[22,84],[78,84]].map(([x,y])=><g key={x}><path d={`M${x} ${y}l-7 -3l3 -2l-3 -3l6 1z M${x} ${y}l7 -3l-3 -2l3 -3l-6 1z`} fill="#1f8a3a" stroke={INK} strokeWidth=".8" /><circle cx={x-1} cy={y+1} r="1.6" fill="#e8323c" /><circle cx={x+1.5} cy={y+2} r="1.6" fill="#e8323c" /></g>)}
    </> };
    case 'laurel': return { under:<circle cx="50" cy="50" r="38" fill="#14301f" stroke={INK} strokeWidth="1.5" />, over:<>
      <circle cx="50" cy="50" r="34.5" fill="none" stroke="#865624" strokeWidth="3" /><circle cx="50" cy="50" r="34" fill="none" stroke="#edbd49" strokeWidth="1.2" />
      {Array.from({ length: 9 }, (_, i) => 24 + i * 16).flatMap(a => [a, -a]).map(a => <g key={a} transform={`rotate(${a} 50 50) rotate(${a > 0 ? -38 : 38} 50 11)`}><path d="M50 2Q56 9 50 18Q44 9 50 2Z" fill="#edbd49" stroke="#5c3a10" strokeWidth="1" /><path d="M50 4V16" stroke="#fff3b5" strokeWidth=".9" /></g>)}
      <path d="M50 86L38 97L43 88ZM50 86L62 97L57 88Z" fill="#a8182c" stroke={INK} strokeWidth=".8" /><path d="M42 82h16v7h-16z" fill="#e8323c" stroke={INK} strokeWidth="1" /><path d="M44 84h12" stroke="#ff8f95" strokeWidth="1" />
    </> };
    case 'hoopnet': return { under:<>{Array.from({ length: 24 }, (_, i) => <path key={i} transform={`rotate(${i * 15} 50 50)`} d="M46.4 12L50 4.500L53.600 12M50 4.500V1.500" fill="none" stroke="#f6f3ea" strokeWidth="1.500" />)}{Array.from({ length: 24 }, (_, i) => <circle key={`k${i}`} transform={`rotate(${i * 15} 50 50)`} cx="50" cy="4.500" r="1.200" fill="#c9c4b4" />)}</>, over:<>
      <circle cx="50" cy="50" r="36" fill="none" stroke={INK} strokeWidth="8" /><circle cx="50" cy="50" r="36" fill="none" stroke="#e8552a" strokeWidth="5.500" /><path d="M20 38A32 32 0 0 1 50 14" transform="translate(0 0)" fill="none" stroke="#ffb27d" strokeWidth="1.600" /><circle cx="50" cy="50" r="33.600" fill="none" stroke="#8f2a10" strokeWidth="1" />
      {[45, 135, 225, 315].map(a => <path key={a} transform={`rotate(${a} 50 50)`} d="M47 10.500h6v7h-6z" fill="#b8c1cf" stroke={INK} strokeWidth=".9" />)}
    </> };
    case 'stitched': return { under:<circle cx="50" cy="50" r="45" fill="#8f3f16" stroke={INK} strokeWidth="1.500" />, over:<>
      <circle cx="50" cy="50" r="39" fill="none" stroke="#c4622a" strokeWidth="11" /><circle cx="50" cy="50" r="39" fill="none" stroke="#e08a4b" strokeWidth="11" strokeDasharray=".8 2.700" opacity=".55" />
      <circle cx="50" cy="50" r="45" fill="none" stroke={INK} strokeWidth="1.500" /><circle cx="50" cy="50" r="33" fill="none" stroke="#1b100b" strokeWidth="2" />
      {[0, 90, 180, 270].map(a => <g key={a} transform={`rotate(${a} 50 50)`}><path d="M50 4.500V17M38 6Q43 12 41 19M62 6Q57 12 59 19" fill="none" stroke="#1b100b" strokeWidth="1.600" /></g>)}
      <circle cx="50" cy="50" r="35.500" fill="none" stroke="#fff6e4" strokeWidth="1.100" strokeDasharray="3 2.200" /><circle cx="50" cy="50" r="42.800" fill="none" stroke="#fff6e4" strokeWidth="1.100" strokeDasharray="3 2.200" />
    </> };
    // The fan fund's monthly frames.
    case 'snowglobe': return { under:<><circle cx="50" cy="48" r="45" fill="#16325c" stroke={INK} strokeWidth="1.500" /><path d="M22 82h56l7 15H15z" fill="#865624" stroke={INK} strokeWidth="1.500" /><path d="M22 86h56M19 92h62" stroke="#dba85d" strokeWidth="1.200" /></>, over:<>
      <circle cx="50" cy="48" r="39.500" fill="none" stroke="#2c5a94" strokeWidth="9" /><circle cx="50" cy="48" r="44.500" fill="none" stroke="#d6f4ff" strokeWidth="1.600" /><circle cx="50" cy="48" r="34.500" fill="none" stroke="#8fd0f2" strokeWidth="1.200" />
      {around(26, 39.500, (x, y, i) => <circle cx={x} cy={y - 2} r={i % 3 ? 1.200 : 2} fill="#ffffff" />)}
      <path d="M16 70Q30 62 40 81Q50 86 60 81Q70 62 84 70Q74 90 50 91Q26 90 16 70Z" fill="#f4f8ff" stroke="#b9cfe6" strokeWidth="1" />
      <path d="M14 30Q20 14 36 8" fill="none" stroke="#ffffff" strokeWidth="2.400" opacity=".8" /><path d="M41 86h18v7H41z" fill="#edbd49" stroke={INK} strokeWidth="1" />
    </> };
    case 'crowdwave': return { under:<circle cx="50" cy="50" r="46" fill="#1b2438" stroke={INK} strokeWidth="1.500" />, over:<>
      <circle cx="50" cy="50" r="35.500" fill="none" stroke="#edbd49" strokeWidth="2" />
      {Array.from({ length: 20 }, (_, i) => { const up = 2.500 + 2.500 * Math.sin(i * Math.PI / 5), skin = ['#c68642', '#8d5524', '#f1c27d', '#5c3a21'][i % 4], shirt = ['#e8323c', '#4da3ff', '#ffd166', '#f4f0e6', '#5fd68a'][i % 5]; return <g key={i} transform={`rotate(${i * 18} 50 50) translate(0 ${-up})`}>
        <path d="M44.500 6v6M55.500 6v6" stroke={skin} strokeWidth="1.800" /><path d="M44 10.500h12v5H44z" fill={shirt} stroke={INK} strokeWidth=".8" /><path d="M47 4.500h6v6h-6z" fill={skin} stroke={INK} strokeWidth=".8" /><path d="M47 4.500h6v2h-6z" fill={INK} />
      </g>; })}
    </> };
    case 'confetti': return { under:<circle cx="50" cy="50" r="38" fill="#241a3a" stroke={INK} strokeWidth="1.500" />, over:<>
      <circle cx="50" cy="50" r="36" fill="none" stroke="#5a3aa8" strokeWidth="4" /><circle cx="50" cy="50" r="34" fill="none" stroke="#c9b3ff" strokeWidth="1" />
      {Array.from({ length: 44 }, (_, i) => { const a = i * 137.500, r = 35 + (i * 7) % 13; return <path key={i} transform={`rotate(${a} 50 50) translate(50 ${50 - r}) rotate(${i * 53})`} d={i % 3 ? 'M-1.800 -1h3.600v2h-3.600z' : 'M-1.400 -1.400h2.800v2.800h-2.800z'} fill={['#ff5a64', '#ffd166', '#4da3ff', '#5fd68a', '#ff9ad5', '#f4f0e6'][i % 6]} />; })}
      {[[20, '#ffd166'], [100, '#ff5a64'], [190, '#5fd68a'], [285, '#4da3ff']].map(([a, c]) => <path key={a} transform={`rotate(${a} 50 50)`} d="M50 3q4 3 0 6t0 6t0 6" fill="none" stroke={String(c)} strokeWidth="2" />)}
    </> };
    case 'foamfingers': return { over:<>
      <circle cx="50" cy="50" r="37" fill="none" stroke={INK} strokeWidth="8" /><circle cx="50" cy="50" r="37" fill="none" stroke="#1d5fbf" strokeWidth="5.500" /><circle cx="50" cy="50" r="37" fill="none" stroke="#f4f0e6" strokeWidth="1.200" strokeDasharray="4 3" />
      {[-58, -20, 20, 58].map((a, i) => <g key={a} transform={`rotate(${a} 50 50) translate(0 -1.5)`}><path d="M47 0Q50 -3 53 0V9H57Q61 9 61 13V21H40V15Q40 11 44 11H47Z" fill={i % 2 ? '#ffd166' : '#e8323c'} stroke={INK} strokeWidth="1.500" /><path d="M46 14v5M50 14v5M54 14v5" stroke={i % 2 ? '#a8761f' : '#8c1420'} strokeWidth="1" /></g>)}
      <path d="M36 84h28v11H36z" fill="#ffd166" stroke={INK} strokeWidth="1.500" /><path d="M40.25 85.75h4.5v1.5h-4.5zM46.25 85.75h4.5v1.5h-4.5zM52.25 85.75h1.5v1.5h-1.5zM58.25 85.75h1.5v1.5h-1.5zM40.25 87.25h1.5v1.5h-1.5zM46.25 87.25h1.5v1.5h-1.5zM49.25 87.25h1.5v1.5h-1.5zM52.25 87.25h3v1.5h-3zM58.25 87.25h1.5v1.5h-1.5zM40.25 88.75h3v1.5h-3zM46.25 88.75h4.5v1.5h-4.5zM52.25 88.75h1.5v1.5h-1.5zM55.25 88.75h1.5v1.5h-1.5zM58.25 88.75h1.5v1.5h-1.5zM40.25 90.25h1.5v1.5h-1.5zM46.25 90.25h1.5v1.5h-1.5zM49.25 90.25h1.5v1.5h-1.5zM52.25 90.25h1.5v1.5h-1.5zM56.75 90.25h3v1.5h-3zM40.25 91.75h1.5v1.5h-1.5zM46.25 91.75h1.5v1.5h-1.5zM49.25 91.75h1.5v1.5h-1.5zM52.25 91.75h1.5v1.5h-1.5zM58.25 91.75h1.5v1.5h-1.5z" fill={INK} />
    </> };
    case 'fanscarf': return { under:<><path d="M20 78L12 98H27L32 84ZM36 86L33 99H47L46 88Z" fill="#c8102e" stroke={INK} strokeWidth="1.500" /><path d="M16 90h14M35 94h12" stroke="#f4ecd8" strokeWidth="2.500" /><path d="M13 98v2.500M17 98v2.500M21 98v2.500M25 98v2.500M35 98.500v2M39 98.500v2M43 98.500v2" stroke="#c8102e" strokeWidth="1.500" /></>, over:<>
      <circle cx="50" cy="50" r="39.500" fill="none" stroke={INK} strokeWidth="13" /><circle cx="50" cy="50" r="39.500" fill="none" stroke="#c8102e" strokeWidth="10.500" />
      <circle cx="50" cy="50" r="39.500" fill="none" stroke="#f4ecd8" strokeWidth="10.500" strokeDasharray="7.500 13.180" /><circle cx="50" cy="50" r="42" fill="none" stroke="#1b100b" strokeWidth="1" strokeDasharray="1 1.600" opacity=".35" /><circle cx="50" cy="50" r="37" fill="none" stroke="#1b100b" strokeWidth="1" strokeDasharray="1 1.600" opacity=".35" />
      <path d="M22 74L38 88L46 82L30 68Z" fill="#a80d26" stroke={INK} strokeWidth="1.500" /><path d="M27 72L40 84" stroke="#ff5a64" strokeWidth="1.500" />
    </> };
    case 'floodlights': return { under:<><circle cx="50" cy="50" r="38" fill="#0c1b33" stroke={INK} strokeWidth="1.500" />{[[8, 8], [92, 8]].map(([x, y]) => <path key={x} d={`M${x} ${y}L${x < 50 ? 60 : 40} 30L${x < 50 ? 30 : 70} 60Z`} fill="#fff6c8" opacity=".35" />)}</>, over:<>
      <circle cx="50" cy="50" r="36" fill="none" stroke="#3a4a63" strokeWidth="5" /><circle cx="50" cy="50" r="36" fill="none" stroke="#fff3b5" strokeWidth="1" /><circle cx="50" cy="50" r="33.200" fill="none" stroke={INK} strokeWidth="1" />
      {[[14, 14, -45], [86, 14, 45], [14, 86, -135], [86, 86, 135]].map(([x, y, a]) => <g key={`${x}${y}`} transform={`translate(${x} ${y}) rotate(${a})`}>
        <path d="M-1.500 5h3v9h-3z" fill="#7f8ba0" stroke={INK} strokeWidth=".8" /><path d="M-10 -7h20v12h-20z" fill="#5c6a80" stroke={INK} strokeWidth="1.500" />
        {[-7.500, -2.500, 2.500, 7.500].flatMap(dx => [-3.800, 1.500].map(dy => <circle key={`${dx}${dy}`} cx={dx} cy={dy} r="2" fill="#fff6c8" stroke="#edbd49" strokeWidth=".7" />))}
      </g>)}
    </> };
    case 'clock10': return clockFrame('10H', copper);
    case 'clock50': return clockFrame('50H', silver);
    case 'clock100': return clockFrame('100H', gold, true);
    case 'clock500': return clockFrame('500H', blue, true, true);
    case 'ranked-pass-press': return { over: <>
      <Ring metal={jade} />
      {[[16, 16], [84, 16], [16, 84], [84, 84]].map(([x, y]) => <g key={`${x}:${y}`} transform={`translate(${x} ${y})`}>
        <path d="M-11-7H11V7H-11Z" fill="#154d42" stroke={INK} strokeWidth="2" />
        <path d="M-9-5H9V5H-9ZM0-5V5M-9-2H-5V2H-9M9-2H5V2H9" fill="none" stroke="#b6ffce" />
        <rect x="-1.5" y="-1.5" width="3" height="3" fill="#80e4b7" />
      </g>)}
    </> };
    case 'ranked-pass-glass': return { over: <>
      <Ring metal={blue} r={36} />
      <path d="M5 32V5H32M68 5H95V32M5 68V95H32M68 95H95V68" fill="none" stroke={INK} strokeWidth="8" />
      <path d="M5 32V5H32M68 5H95V32M5 68V95H32M68 95H95V68" fill="none" stroke="#4896ce" strokeWidth="5" />
      <path d="M8 23V8H23M77 8H92V23M8 77V92H23M77 92H92V77" fill="none" stroke="#d6f4ff" strokeWidth="1.5" />
      <path d="M37 83H63V88H37Z" fill="#ff7a64" stroke={INK} strokeWidth="2" />
      <path d="M42 88L46 97H54L58 88M48 88L50 96L52 88" fill="none" stroke="#d6f4ff" />
    </> };
    case 'ranked-pass-afterhours': return { over: <>
      <Ring metal={violet} />
      {around(8, 43, (x, y, i) => <g transform={`translate(${Math.round(x)} ${Math.round(y)}) rotate(${i * 45})`}>
        <path d="M-6-4H6V4H-6Z" fill="#311f55" stroke={INK} strokeWidth="2" />
        <path d="M-4-2H-1V1H-4ZM1-2H4V1H1Z" fill={i % 2 ? '#ff9adf' : '#b8afff'} />
      </g>)}
    </> };
    case 'ranked-pass-foundry': return { over: <>
      <Ring metal={copper} r={35} rivets />
      <path d="M32 2H68V18H60V20H40V18H32ZM32 82H40V80H60V82H68V98H32Z" fill="#46272b" stroke={INK} strokeWidth="2" />
      <path d="M36 5H64V8H36ZM36 91H64V95H36Z" fill="#ffcf72" />
      <path d="M38 11H46V15H38ZM54 11H62V15H54ZM38 84H46V88H38ZM54 84H62V88H54Z" fill="#ff8551" />
      <Gem x={12} y={50} color="#ffb958" size={5} /><Gem x={88} y={50} color="#ffb958" size={5} />
    </> };
    case 'ranked-pass-lastshot': return { over: <>
      <Ring metal={silver} r={37} />
      {around(8, 41, (x, y, i) => <Gem x={Math.round(x)} y={Math.round(y)} size={i % 2 ? 5 : 3}
        color={['#85eed9', '#9abcff', '#daa1ff', '#ffa6ce', '#ffcd82', '#ffa6ce', '#daa1ff', '#9abcff'][i]} />)}
      <path d="M50 1H52V6H55V9H61V12H55V15H52V20H48V15H45V12H39V9H45V6H48V1Z" fill="#e7fbff" stroke={INK} strokeWidth="1.5" />
      <path d="M41 83H59V92H54V97H46V92H41Z" fill="#172657" stroke="#b6bffe" strokeWidth="2" />
      <path d="M45 86H55V89H45ZM48 91H52V94H48Z" fill="#ffdc9e" />
    </> };
    default: return { over:<circle cx="50" cy="50" r="32" fill="none" stroke="#3a4a5f" strokeWidth="1.5" /> };
  }
}

/** The time-played frames: a clock face, a metal ring, a stopwatch crown and the hours on a plate. */
function clockFrame(text: string, metal: Metal, gems = false, crown = false): { under: ReactNode; over: ReactNode } {
  return {
    under: <><circle cx="50" cy="50" r="41" fill="#111c2b" stroke={INK} strokeWidth="1.5" />{around(12, 39, (x, y, i) => <rect x={x - 1} y={y - 1} width={i % 3 ? 2 : 3} height={i % 3 ? 2 : 3} fill={i % 3 ? metal.dark : metal.light} />)}</>,
    over: <>
      <Ring metal={metal} rivets />
      {gems && around(4, 34, (x, y) => <Gem x={x} y={y} color={metal.gem} size={2.5} />, 45)}
      {crown ? <Crown metal={gold} sapphire /> : <g><rect x="45" y="3" width="10" height="5" fill={metal.base} stroke={INK} strokeWidth="1.2" /><rect x="48" y="8" width="4" height="5" fill={metal.dark} stroke={INK} strokeWidth="1" /><path d="M46 4H54" stroke={metal.light} /></g>}
      <Label text={text} metal={metal} dark />
      {crown && <><Spark x={16} y={30} color={metal.light} size={.7} /><Spark x={84} y={60} color={metal.light} delay={1.4} size={.65} /></>}
    </>,
  };
}

export const frameAccent = (id: string): CSSProperties => ({ '--frame-accent': PASS_FRAMES.find(frame => frame.id === id)?.accent ?? ({ rookie:'#e79857', courtside:'#dabb83', neon:'#6fe3ee', blaze:'#ff935c', dragon:'#7ae0ae', celestial:'#b8a0f4', bronzeCrest:'#d7a277', silverWings:'#c0deef', goldCrown:'#f7d278', undefeated:'#b8d4e5', perfectGold:'#f7d278', founding:'#efb57e', sovereign:'#79c9ff', cobweb:'#a87ef0', giftWrap:'#e8323c', laurel:'#edbd49', hoopnet:'#e8552a', stitched:'#c4622a', clock10:'#d48643', clock50:'#b2cddd', clock100:'#edbd49', clock500:'#4b9eff' } as Record<string,string>)[id] ?? '#8797ac' } as CSSProperties);
