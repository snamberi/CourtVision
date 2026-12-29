import { FloorInlay } from './FloorInlay';

/** Every court floor's SVG pattern (ids `${id}-<floor>`): the live game court and the profile previews share them. */
export function FloorPatterns({id}:{id:string}){
 return <>
   <pattern id={`${id}-planks`} width="120" height="10" patternTransform="scale(1 1.6)" patternUnits="userSpaceOnUse" shapeRendering="crispEdges">
    <rect width="120" height="10" fill="#e3b479"/><rect y="5" width="120" height="5" fill="#dcab6e"/>
    <path d="M0 0H120M0 5H120" stroke="#a8743f" strokeOpacity=".3"/><path d="M34 0V5M92 0V5M8 5V10M66 5V10" stroke="#a8743f" strokeOpacity=".25"/>
    <path d="M44 2H80M12 7H40M76 7H100" stroke="#f2cd96" strokeOpacity=".35"/>
   <g opacity=".5"><FloorInlay material="planks" /></g></pattern>
   <pattern id={`${id}-parquet`} width="48" height="48" patternUnits="userSpaceOnUse" shapeRendering="crispEdges">
    <rect width="48" height="48" fill="#b7784a"/>
    {[0,1].map(r=>[0,1].map(c=>{const vertical=(r+c)%2===0,ox=c*24,oy=r*24;return <g key={`${r}${c}`}>{[0,1,2].map(k=>vertical
     ?<rect key={k} x={ox+k*8} y={oy} width="8" height="24" fill={k%2?'#c68a55':'#ad6f42'} stroke="#7d4a28" strokeOpacity=".6"/>
     :<rect key={k} x={ox} y={oy+k*8} width="24" height="8" fill={k%2?'#c68a55':'#b27446'} stroke="#7d4a28" strokeOpacity=".6"/>)}</g>;}))}
   <FloorInlay material="parquet" /></pattern>
   <pattern id={`${id}-blonde`} width="120" height="10" patternUnits="userSpaceOnUse" shapeRendering="crispEdges">
    <rect width="120" height="10" fill="#f0cf97"/><rect y="5" width="120" height="5" fill="#ebc68a"/>
    <path d="M0 0H120M0 5H120" stroke="#c89a5c" strokeOpacity=".45"/><path d="M28 0V5M86 0V5M14 5V10M60 5V10" stroke="#c89a5c" strokeOpacity=".4"/>
   <FloorInlay material="blonde" /></pattern>
   <pattern id={`${id}-midnight`} width="120" height="10" patternUnits="userSpaceOnUse" shapeRendering="crispEdges">
    <rect width="120" height="10" fill="#4a2e1d"/><rect y="5" width="120" height="5" fill="#43291a"/>
    <path d="M0 0H120M0 5H120" stroke="#23150c" strokeOpacity=".7"/><path d="M40 0V5M100 0V5M18 5V10M72 5V10" stroke="#23150c" strokeOpacity=".6"/>
    <path d="M50 2H84M16 7H44" stroke="#6b4630" strokeOpacity=".5"/>
   <FloorInlay material="midnight" /></pattern>
   <pattern id={`${id}-asphalt`} width="24" height="24" patternUnits="userSpaceOnUse" shapeRendering="crispEdges">
    <rect width="24" height="24" fill="#4b5058"/>
    {[[2,3],[9,14],[17,6],[21,19],[5,20],[13,9]].map(([x,y])=><rect key={`${x}-${y}`} x={x} y={y} width="2" height="2" fill={(x+y)%3?'#5b6069':'#3c4047'}/>)}
   <FloorInlay material="asphalt" /></pattern>
   {/* The Trophy Road floors. */}
   <pattern id={`${id}-cherry`} width="120" height="10" patternUnits="userSpaceOnUse" shapeRendering="crispEdges"><rect width="120" height="10" fill="#9a4a2e"/><rect y="5" width="120" height="5" fill="#8c4229"/><path d="M0 0H120M0 5H120" stroke="#5a2414" strokeOpacity=".6"/><path d="M30 0V5M90 0V5M10 5V10M64 5V10" stroke="#5a2414" strokeOpacity=".5"/><FloorInlay material="cherry" /></pattern>
   <pattern id={`${id}-sand`} width="24" height="24" patternUnits="userSpaceOnUse" shapeRendering="crispEdges"><rect width="24" height="24" fill="#e2c88f"/>{[[3,4],[11,15],[18,7],[20,20],[6,19],[14,10]].map(([x,y])=><rect key={`${x}-${y}`} x={x} y={y} width="2" height="2" fill={(x+y)%3?'#d1b277':'#efdcad'}/>)}<FloorInlay material="sand" /></pattern>
   <pattern id={`${id}-retro`} width="40" height="40" patternUnits="userSpaceOnUse" shapeRendering="crispEdges"><rect width="40" height="40" fill="#c8732b"/><rect width="20" height="20" fill="#7a4520"/><rect x="20" y="20" width="20" height="20" fill="#7a4520"/><FloorInlay material="retro" /></pattern>
   <pattern id={`${id}-herringbone`} width="32" height="32" patternUnits="userSpaceOnUse" shapeRendering="crispEdges"><rect width="32" height="32" fill="#c98e57"/>{[0,8,16,24].map(k=><g key={k}><path d={`M${k} 0L${k+8} 8L${k} 16L${k+8} 24L${k} 32`} stroke="#8a5530" strokeOpacity=".7" fill="none"/></g>)}<path d="M0 8H32M0 24H32" stroke="#e0aa72" strokeOpacity=".35"/><FloorInlay material="herringbone" /></pattern>
   <pattern id={`${id}-ebony`} width="120" height="10" patternUnits="userSpaceOnUse" shapeRendering="crispEdges"><rect width="120" height="10" fill="#1d1612"/><rect y="5" width="120" height="5" fill="#241b16"/><path d="M0 0H120M0 5H120" stroke="#c9971f" strokeOpacity=".55"/><path d="M40 0V5M100 0V5M18 5V10M72 5V10" stroke="#c9971f" strokeOpacity=".4"/><FloorInlay material="ebony" /></pattern>
   <pattern id={`${id}-ice`} width="48" height="48" patternUnits="userSpaceOnUse" shapeRendering="crispEdges"><rect width="48" height="48" fill="#cfeeff"/><rect width="24" height="24" fill="#d9f3ff"/><rect x="24" y="24" width="24" height="24" fill="#d9f3ff"/><path d="M4 30L14 22L20 26M30 6L36 14L44 10" stroke="#ffffff" strokeOpacity=".9" fill="none"/><FloorInlay material="ice" /></pattern>
   <pattern id={`${id}-neon`} width="40" height="40" patternUnits="userSpaceOnUse" shapeRendering="crispEdges"><rect width="40" height="40" fill="#120c24"/><path d="M0 0H40M0 0V40" stroke="#3ef2ff" strokeOpacity=".55"/><rect x="0" y="0" width="2" height="2" fill="#ff4fd8"/><FloorInlay material="neon" /></pattern>
   <pattern id={`${id}-lava`} width="60" height="60" patternUnits="userSpaceOnUse" shapeRendering="crispEdges"><rect width="60" height="60" fill="#2a1a16"/><path d="M0 20L14 26L22 18L36 28L60 22M10 60L18 44L30 50L44 40L52 48" stroke="#ff6b2d" strokeWidth="2" fill="none"/><path d="M14 26L22 18M30 50L44 40" stroke="#ffd166" strokeWidth="1" fill="none"/><FloorInlay material="lava" /></pattern>
   <pattern id={`${id}-gold`} width="120" height="10" patternUnits="userSpaceOnUse" shapeRendering="crispEdges"><rect width="120" height="10" fill="#e8b84a"/><rect y="5" width="120" height="5" fill="#d9a83a"/><path d="M0 0H120M0 5H120" stroke="#9a7212" strokeOpacity=".55"/><path d="M44 2H80M12 7H40" stroke="#fff3c4" strokeOpacity=".7"/><FloorInlay material="gold" /></pattern>
   <pattern id={`${id}-galaxy`} width="80" height="80" patternUnits="userSpaceOnUse" shapeRendering="crispEdges"><rect width="80" height="80" fill="#160d33"/><rect x="0" y="0" width="80" height="80" fill="#3b1d82" opacity=".25"/>{[[8,12,'#ffffff'],[40,30,'#ff7ad9'],[66,8,'#6fd3ff'],[20,58,'#ffffff'],[58,62,'#ffd166'],[34,74,'#ffffff']].map(([x,y,c])=><rect key={`${x}-${y}`} x={x as number} y={y as number} width="2" height="2" fill={c as string}/>)}<FloorInlay material="galaxy" /></pattern>
   {/* The Relic Shop's weekly looks. */}
   <pattern id={`${id}-clay`} width="32" height="32" patternUnits="userSpaceOnUse" shapeRendering="crispEdges"><rect width="32" height="32" fill="#8f4a2c"/><rect x="1" y="1" width="14" height="14" fill="#c4704a"/><rect x="17" y="1" width="14" height="14" fill="#b9643f"/><rect x="1" y="17" width="14" height="14" fill="#b9643f"/><rect x="17" y="17" width="14" height="14" fill="#cb7a54"/><path d="M2 2h5M18 2h4M2 18h4M18 18h6" stroke="#e5a27d" strokeOpacity=".8"/><path d="M9 10h2M24 7h2M6 26h2M27 27h2" stroke="#7c3c22" strokeOpacity=".6"/></pattern>
   <pattern id={`${id}-bluewood`} width="120" height="10" patternUnits="userSpaceOnUse" shapeRendering="crispEdges"><rect width="120" height="10" fill="#2b5a8f"/><rect y="5" width="120" height="5" fill="#275282"/><path d="M0 0H120M0 5H120" stroke="#14304f" strokeOpacity=".7"/><path d="M34 0V5M94 0V5M14 5V10M66 5V10" stroke="#14304f" strokeOpacity=".6"/><path d="M42 2H70M4 7H11M72 8H98" stroke="#6fa0d0" strokeOpacity=".45"/></pattern>
   <pattern id={`${id}-schoolgym`} width="120" height="40" patternUnits="userSpaceOnUse" shapeRendering="crispEdges"><rect width="120" height="40" fill="#d79a4a"/><rect y="10" width="120" height="10" fill="#cd8f40"/><rect y="30" width="120" height="10" fill="#dda257"/><path d="M0 0H120M0 10H120M0 20H120M0 30H120" stroke="#8a5620" strokeOpacity=".55"/><path d="M28 0V10M88 0V10M52 10V20M108 10V20M16 20V30M76 20V30M40 30V40M98 30V40" stroke="#8a5620" strokeOpacity=".5"/><path d="M34 4H60M62 15H84M22 25H40M50 35H78" stroke="#f0c27c" strokeOpacity=".6"/><path d="M92 24h9v2h-9zM8 14h5v1h-5z" fill="#2f6d52" fillOpacity=".5"/></pattern>
   <pattern id={`${id}-pastel`} width="48" height="48" patternUnits="userSpaceOnUse" shapeRendering="crispEdges"><rect width="48" height="48" fill="#f3b8c6"/><rect x="16" width="16" height="16" fill="#a9dcc8"/><rect x="32" width="16" height="16" fill="#a7cdea"/><rect y="16" width="16" height="16" fill="#a7cdea"/><rect x="32" y="16" width="16" height="16" fill="#a9dcc8"/><rect y="32" width="16" height="16" fill="#a9dcc8"/><rect x="16" y="32" width="16" height="16" fill="#a7cdea"/><path d="M0 0H48M0 16H48M0 32H48M0 0V48M16 0V48M32 0V48" stroke="#ffffff" strokeOpacity=".75"/></pattern>
   {/* Season 2: Frozen. Pale ice with a faint red line through it. */}
   <pattern id={`${id}-frozen`} width="48" height="48" patternUnits="userSpaceOnUse" shapeRendering="crispEdges"><rect width="48" height="48" fill="#e6f6ff"/><rect y="20" width="48" height="8" fill="#dcefff"/><path d="M0 24H48" stroke="#c8102e" strokeOpacity=".25"/><FloorInlay material="frozen" /></pattern>
   {/* Season 3: Inferno. Black basalt with glowing lava seams. */}
   <pattern id={`${id}-inferno`} width="48" height="48" patternUnits="userSpaceOnUse" shapeRendering="crispEdges"><rect width="48" height="48" fill="#1c0b07"/><rect width="24" height="24" fill="#241009"/><rect x="24" y="24" width="24" height="24" fill="#241009"/><FloorInlay material="inferno" /></pattern>
   {/* Season 1: Glitch. Black tiles, dead pixels and torn cyan and magenta lines. */}
   <pattern id={`${id}-glitch`} width="48" height="48" patternUnits="userSpaceOnUse" shapeRendering="crispEdges"><rect width="48" height="48" fill="#08080f"/><rect width="24" height="24" fill="#0d0d1a"/><rect x="24" y="24" width="24" height="24" fill="#0d0d1a"/><FloorInlay material="glitch" /></pattern>
   {/* The game owner's: a starfield laced with blue fire and gold crowns. */}
   <pattern id={`${id}-celestial`} width="120" height="120" patternUnits="userSpaceOnUse" shapeRendering="crispEdges">
    <rect width="120" height="120" fill="#060b2a"/><rect width="120" height="120" fill="#1f4fd9" opacity=".18"/>
    <path d="M0 96L10 88L18 94L30 80L40 90L52 76L62 88L74 74L86 86L98 72L108 84L120 78" stroke="#4da3ff" strokeWidth="3" fill="none" opacity=".75"/>
    <path d="M0 102L12 96L22 100L34 90L46 98L58 86L70 96L82 84L94 94L106 82L120 90" stroke="#9fe7ff" strokeWidth="1.5" fill="none" opacity=".8"/>
    {[[8,10,'#ffffff'],[34,22,'#9fe7ff'],[70,8,'#ffffff'],[96,30,'#b8a8ff'],[18,52,'#ffffff'],[54,44,'#6fd3ff'],[88,58,'#ffffff'],[110,12,'#9fe7ff']].map(([x,y,c])=><rect key={`${x}-${y}`} x={x as number} y={y as number} width="2" height="2" fill={c as string}/>)}
    <path d="M52 30H64L66 24L61 27L58 21L55 27L50 24Z" fill="#ffd166" opacity=".55"/>
   <FloorInlay material="celestial" /></pattern>
 </>;
}
