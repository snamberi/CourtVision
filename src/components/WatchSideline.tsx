import { lookNow } from '../visuals/agedLook';
import type { NightCostume } from '../arena/arenaNight';
import { memo } from 'react';
import { PlayerAvatar } from './PlayerAvatar';
import { RefereeFigure } from './CoachFigure';
import type { CourtBug } from './WatchBroadcast';
import type { TeamIdentity } from '../simulation/teamIdentity';
import type { PlayerSeason } from '../simulation/types';
import { actionSprite, pickFrame, ORIGIN_X, ORIGIN_Y } from '../visuals/actionSprites';
import { PLAYER_PIXEL_SCALE } from '../visuals/pixelPlayer';
import { pixelTextPath, pixelTextWidth } from '../visuals/pixelFont';

const shade=(hex:string,amt:number)=>{const n=parseInt(hex.slice(1),16),c=[n>>16,(n>>8)&255,n&255].map(v=>Math.max(0,Math.min(255,Math.round(amt<0?v*(1+amt):v+(255-v)*amt))));return `#${c.map(v=>v.toString(16).padStart(2,'0')).join('')}`;};

/** The home video board, hung over the top sideline: bigger and brighter with each upgrade level. */
export function VideoBoard({level,identity,bug,hype}:{level:number;identity:TeamIdentity;bug?:CourtBug;hype:number}){
 const w=[0,104,136,172][level],x=500-w/2,h=level>=3?44:38,screen=level>=2?'#07101c':'#0b1018';
 const line=bug?`${bug.homeScore}-${bug.awayScore}`:identity.abbreviation,lw=pixelTextWidth(line),px=level>=3?3:2;
 return <g data-testid="arena-scoreboard" data-level={level} transform={`translate(${x},4)`} shapeRendering="crispEdges">
  <rect x="-3" y="-3" width={w+6} height={h+6} fill="#05080e"/><rect width={w} height={h} fill={shade(identity.primary,-.35)}/>
  <rect x="4" y="4" width={w-8} height={h-12} fill={screen}/>
  <g transform={`translate(${(w/2-lw*px/2).toFixed(1)},${level>=3?10:9})`}><path d={pixelTextPath(line,px)} fill={level>=2?'#ffe7af':'#f6ab64'}/></g>
  {/* LED ribbon along the bottom edge, running in the team colours */}
  {level>=2&&Array.from({length:Math.floor((w-8)/6)},(_,i)=><rect key={i} className="court-led" style={{animationDelay:`${(i%6)*.1}s`}} x={4+i*6} y={h-7} width="4" height="3" fill={i%2?identity.primary:identity.secondary}/>)}
  {level>=3&&<><rect x="6" y={h-16} width={Math.round((w-12)*Math.min(1,.35+hype*.65))} height="3" fill="#f47b20"/><rect x="-10" y="6" width="7" height="22" fill="#05080e"/><rect x={w+3} y="6" width="7" height="22" fill="#05080e"/></>}
 </g>;
}
/** Light rigs over the corners and their beams on the floor; the top level adds moving team-colour spotlights. */
export function ArenaLights({level,identity}:{level:number;identity:TeamIdentity}){
 return <g pointerEvents="none" data-testid="arena-lights" data-level={level}>
  <rect x="62" y="85" width="876" height="450" fill="#fffbe8" opacity={.025*level}/>
  {[[-40,60],[1040,60],[-40,560],[1040,560]].map(([x,y],i)=><g key={i}>
   <path d={`M${x} ${y}L${x<500?300:700} ${y<300?250:370}L${x<500?180:820} ${y<300?360:260}Z`} fill="#fff6d6" opacity={.035+level*.015}/>
   <g transform={`translate(${x},${y})`} shapeRendering="crispEdges"><rect x="-14" y="-8" width="28" height="16" fill="#0b1018"/>{[0,1,2].slice(0,level).map(k=><rect key={k} x={-11+k*8} y="-5" width="6" height="10" fill="#fff4c2"/>)}</g>
  </g>)}
  {level>=3&&[0,1].map(i=><ellipse key={i} className={`court-spot court-spot-${i}`} cx={i?660:340} cy="310" rx="70" ry="34" fill={i?identity.secondary:identity.primary} opacity=".12"/>)}
 </g>;
}
/** The home mascot, bouncing on the sideline; a cape at level 2, a T-shirt cannon at level 3. */
export function Mascot({level,identity,hype,costume='none'}:{level:number;identity:TeamIdentity;hype:number;/** Worn on an arena night. */costume?:NightCostume}){
 const fur=identity.primary,trim=identity.secondary,dark=shade(identity.primary,-.4);
 return <g data-testid="arena-mascot" data-level={level} transform="translate(650,556)"><g className={hype>0?'court-mascot court-mascot-hype':'court-mascot'} shapeRendering="crispEdges">
  {level>=2&&<path d="M-10 0H10L14 24H-14Z" fill={trim} stroke="#0b1018"/>}
  <rect x="-6" y="22" width="5" height="10" fill={dark}/><rect x="1" y="22" width="5" height="10" fill={dark}/>
  <rect x="-9" y="4" width="18" height="20" fill={fur} stroke="#0b1018"/><rect x="-5" y="8" width="10" height="10" fill="#f4f0e6"/>
  <rect x="-13" y="6" width="4" height="12" fill={fur} stroke="#0b1018"/><rect x="9" y="6" width="4" height="12" fill={fur} stroke="#0b1018"/>
  <rect x="-11" y="-18" width="22" height="22" fill={fur} stroke="#0b1018"/>
  <rect x="-12" y="-24" width="7" height="8" fill={fur} stroke="#0b1018"/><rect x="5" y="-24" width="7" height="8" fill={fur} stroke="#0b1018"/>
  <rect x="-6" y="-11" width="4" height="5" fill="#fff"/><rect x="2" y="-11" width="4" height="5" fill="#fff"/><rect x="-5" y="-9" width="2" height="3" fill="#0b1018"/><rect x="3" y="-9" width="2" height="3" fill="#0b1018"/>
  <rect x="-4" y="-3" width="8" height="3" fill={trim}/>
  {costume!=='none'&&<Costume id={costume} trim={trim}/>}
  {level>=3&&<><rect x="11" y="2" width="16" height="6" fill="#3a4b63" stroke="#0b1018"/><rect x="25" y="1" width="4" height="8" fill="#0b1018"/>{hype>0&&<rect className="court-tshirt" x="30" y="-8" width="7" height="6" fill={trim} stroke="#0b1018"/>}</>}
 </g></g>;
}

/** What the mascot wears on an arena night, over its own fur. */
function Costume({id,trim}:{id:Exclude<NightCostume,'none'>;trim:string}){
 const o='#0b1018';
 if(id==='astronaut')return <g data-testid="mascot-astronaut"><path d="M-9 4H9V24H-9ZM-13 6H-9V16H-13ZM9 6H13V16H9ZM-6 22H-1V30H-6ZM1 22H6V30H1Z" fill="#eef2f7" stroke={o}/><path d="M-5 9H5V16H-5Z" fill="#9fb0c6"/><path d="M-3 11H-1V13H-3Z" fill="#e85d5d"/><path d="M1 11H3V13H1Z" fill="#6fdc93"/><path d="M-9 19H9V21H-9Z" fill={trim}/>
  <path d="M-11 -27H11V-24H15V-1H11V4H-11V-1H-15V-24H-11Z" fill="#dff2ff" fillOpacity=".34" stroke={o} strokeWidth="2"/><path d="M-11 -24H-3V-21H-11ZM-13 -20H-11V-10H-13Z" fill="#ffffff" opacity=".85"/><path d="M-12 1H12V5H-12Z" fill="#c3cedd" stroke={o}/></g>;
 if(id==='wizard')return <g data-testid="mascot-wizard"><path d="M-9 4H9L13 28H-13Z" fill="#3d2f8f" stroke={o}/><path d="M-2 4H2V28H-2Z" fill="#5b49c0"/><path d="M-8 14h2v2h-2ZM6 20h2v2h-2ZM-9 23h2v2h-2ZM6 11h2v2h-2Z" fill="#ffd166"/>
  <path d="M-17 -20H17V-15H-17Z" fill="#3d2f8f" stroke={o}/><path d="M-11 -20L-5 -32L3 -45L6 -42L9 -20Z" fill="#4c3bab" stroke={o}/><path d="M-10 -23H9V-20H-10Z" fill="#ffd166"/><path d="M-1 -34h3v3h-3ZM-5 -28h2v2h-2Z" fill="#ffd166"/><path d="M15 -14H18V28H15Z" fill="#7a5230" stroke={o}/><path d="M12 -22H21V-13H12Z" fill="#7de3ff" stroke={o}/><path d="M14 -20H17V-17H14Z" fill="#ffffff"/></g>;
 if(id==='cowboy')return <g data-testid="mascot-cowboy"><path d="M-9 4H-4V24H-9ZM4 4H9V24H4Z" fill="#8a5630" stroke={o}/><path d="M-9 20H9V23H-9Z" fill="#4a2c17"/><path d="M-2 19H3V24H-2Z" fill="#ffd166" stroke={o}/><path d="M-9 2H9L3 9H-3Z" fill="#d13438" stroke={o}/><path d="M5 9h2v2h-2Z" fill="#ffd166"/>
  <path d="M-21 -23H-17V-20H17V-23H21V-16H-21Z" fill="#a86c3a" stroke={o}/><path d="M-10 -20V-33H-5V-31H5V-33H10V-20Z" fill="#b97a44" stroke={o}/><path d="M-10 -23H10V-20H-10Z" fill="#4a2c17"/></g>;
 return <g data-testid="mascot-hero"><path d="M-10 2H10L17 28H-17Z" fill="#d13438" stroke={o}/><path d="M-9 4H9V24H-9Z" fill="#2b56b8" stroke={o}/><path d="M-9 19H9V22H-9Z" fill="#ffd166"/><path d="M0 7L6 10L4 16L0 18L-4 16L-6 10Z" fill="#ffd166" stroke={o}/><path d="M-1 9H2L0 12H2L-1 16L0 13H-2Z" fill="#d13438"/><path d="M-6 24H-1V32H-6ZM1 24H6V32H1Z" fill="#d13438" stroke={o}/>
  <path d="M-12 -13H12V-4H-12Z" fill="#d13438"/><path d="M-6 -11H-2V-6H-6ZM2 -11H6V-6H2Z" fill="#ffffff"/><path d="M-5 -9H-3V-6H-5ZM3 -9H5V-6H3Z" fill={o}/></g>;
}

/** A referee in stripes who trails the play along the sideline. */
export function Referee({x,y,facing=1,number,whistle=false}:{x:number;y:number;facing?:number;number?:number;whistle?:boolean}){
 return <g transform={`translate(${x.toFixed(1)},${y}) scale(${facing*.85},.85)`} shapeRendering="crispEdges" data-testid="court-referee" data-whistle={whistle?'1':undefined}>
  <RefereeFigure number={number} whistle={whistle}/>
  {number!=null&&<><rect x="-3" y="-21" width="7" height="6" fill="#f4f6fa"/><text x="0.5" y="-16.2" textAnchor="middle" transform={facing<0?'scale(-1,1)':undefined} fontFamily="monospace" fontSize="5.5" fontWeight="bold" fill="#12151c">{number}</text></>}
 </g>;
}


export const Bench = memo(function Bench({ home, players, kit, teamId, reaction, leaving }: {
  home: boolean; players: PlayerSeason[]; kit: TeamIdentity; teamId: string; reaction: number; leaving?: string[];
}) {
  const side = home ? 1 : -1;
  const seats = Math.min(10, Math.max(8, players.length));
  const gap = Math.min(28, 215 / (seats - 1));
  return <g data-testid={`bench-${teamId}`} data-reacting={reaction>0?'true':'false'} shapeRendering="crispEdges" transform={`translate(${home ? 672 : 328},44)`}>
    <path d={`M-12 0h${side*232}v5h${-side*232}Z`} fill="#050510" opacity=".6"/>
    <g transform={`translate(${side * 231},0)`}>
      <path d="M-13 3V-19H13V3M-13 -6H13" fill="none" stroke="#625964" strokeWidth="3"/>
      <path d="M-11 -15H11V-8H-11ZM-10 -37H10V-18H-10Z" fill="#d34420" stroke="#301b2a" strokeWidth="2"/>
      <path d="M-11 -38H11V-34H-11ZM-5 -31H-1V-27H5V-22H-5Z" fill="#fff8ef"/>
      <path d="M-8 -33V-20M-9 -14H7" stroke="#ff854e" strokeWidth="2"/>
    </g>
    {Array.from({length:seats}, (_,i) => {
      const p = players[i], t = Math.min(1, reaction - i * .025);
      const active = p && t > 0 && t < .98;
      const checkOut = p && leaving?.includes(p.playerId);
      const f = active ? pickFrame({pose:'idle', anim:{kind:i%4===0?'celebrate':'clap',t}, carrier:false, moving:false, ballZ:0}) : null;
      const sprite = p && f && actionSprite(f.id, f.pose, {playerId:p.playerId,primary:kit.primary,secondary:kit.secondary,jerseyNumber:p.jerseyNumber,age:p.age,jerseyStyle:kit.jerseyStyle,appearance:lookNow(p)});
      return <g key={i} transform={`translate(${Math.round(i * gap) * side},0)`}>
        <path d="M-10 -23H10V-4H-10Z" stroke="#0a0913" strokeWidth="2" fill="#33303e"/>
        <path d="M-9 -3V2M9 -3V2" stroke="#6f6573" strokeWidth="3"/>
        <path d="M-10 -21H10V-19H-10ZM-10 -8H10V-6H-10Z" fill={kit.secondary}/>
        {p && <g className={active?'bench-rest bench-rest-hidden':'bench-rest'} transform="translate(-18,-32)">
          <PlayerAvatar playerId={p.playerId} teamId={teamId} size={36} jerseyNumber={p.jerseyNumber} age={p.age} primaryColor={kit.primary} secondaryColor={kit.secondary} jerseyStyle={kit.jerseyStyle} appearance={lookNow(p)}/>
        </g>}
        {checkOut && <path d="M-10 -6H10V-1H-10Z" fill="#e2dcd3"/>}
        {sprite && <g className="bench-reaction" transform={`translate(0,${3-Math.round(Math.sin(t*Math.PI)*6)}) scale(${.66/PLAYER_PIXEL_SCALE}) translate(${-ORIGIN_X},${-ORIGIN_Y})`}>
          {sprite.map((path,j)=><path key={j} d={path.d} fill={path.fill}/>)}
        </g>}
      </g>;
    })}
  </g>;
});

export const Photographers = memo(function Photographers({flash}:{flash:boolean}) {
  return <g shapeRendering="crispEdges">
    {[[6,107],[6,332],[994,107],[994,332]].map(([x,y],i)=><g key={i} transform={`translate(${x},${y}) scale(${i<2?1:-1},1)`}>
      <ellipse rx="11" ry="3" fill="#06050d"/>
      <path d="M-7 0V-13H4V-5H9V0Z" fill="#373442" stroke="#090811" strokeWidth="2"/>
      <path d="M-6 -14V-24H4V-14Z" fill={i%2?'#945337':'#e1ac81'} stroke="#12101c" strokeWidth="2"/>
      <path d="M-9 -19V-26H4V-24H8V-22H-5V-19Z" fill="#141420"/>
      <path d="M0 -21H11V-19H17V-13H11V-11H0Z" fill="#171826" stroke="#050716" strokeWidth="1.5"/>
      <path d="M3 -20H7V-18H3ZM14 -19H16V-13H14Z" fill="#878499"/>
      {flash&&i%2===0&&<path className="court-play-effects" d="M17 -24L19 -18L25 -16L19 -14L17 -8L15 -14L9 -16L15 -18Z" fill="#fffbe8"/>}
    </g>)}
  </g>;
});
