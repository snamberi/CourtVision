import { LightShow } from './ArenaNight';
import type { NightLook } from '../arena/arenaNight';
import { memo, useEffect, useId, useMemo, useRef } from 'react';
import type { PlayerSeason } from '../simulation/types';
import type { CourtActor, CourtBall, CourtFrame, CourtShot } from '../simulation/courtMotion';
import { resolveTeamIdentity, type TeamIdentity } from '../simulation/teamIdentity';
import { useTeamIdentity } from '../visuals/TeamIdentityContext';
import { presentAthlete, ballHeight, fitRimContact } from '../visuals/courtPresentation';
import { DEPTH, projectFloor, useWatchCamera, type CourtCamera } from '../visuals/watchCamera';
import type { Cutaway } from '../visuals/watchTimeline';
import { CoachFigure, type CoachPose } from './CoachFigure';
import { coachLook, type CoachLook, type RefCrewMember } from '../visuals/coachLook';
import { useLiveCourt, useWatchLayers } from './watchLayers';
import { Arena, Hoop } from './WatchArena';
import { ArenaLights, Bench, Mascot, Photographers, Referee, VideoBoard } from './WatchSideline';
import { Athlete, GroundPlayer, Ball, BallShadow } from './WatchAthletes';
import { ScoreBug, StatStrip, ChangeStrip, type CourtBug, type Spotlight } from './WatchBroadcast';
import './presentation/livePolish.css';
import './presentation/watchBroadcast.css';

export { FloorPatterns } from './FloorPatterns';
export { Referee };
export type { CourtCamera, CourtBug };
export type CourtSprites = 'native' | 'v2';
type Team = { teamId: string; name: string };

const lastName = (id: string) => (id.split(/\s+/).at(-1) || id).toUpperCase().slice(0, 16);

const ShotChart = memo(function ShotChart({shots,home,homeColor,awayColor}:{shots:CourtShot[];home:string;homeColor:string;awayColor:string}){
 return <g data-testid="court-shot-chart" opacity=".85" pointerEvents="none">{shots.map((s,i)=>{const c=s.teamId===home?homeColor:awayColor;return s.made
  ?<rect key={i} x={s.x-3.5} y={s.y-3.5} width="7" height="7" fill={c} stroke="#0b1018" strokeWidth="1.2" shapeRendering="crispEdges"/>
  :<path key={i} d={`M${s.x-3.5} ${s.y-3.5}L${s.x+3.5} ${s.y+3.5}M${s.x+3.5} ${s.y-3.5}L${s.x-3.5} ${s.y+3.5}`} stroke={c} strokeWidth="2" opacity=".75"/>;})}</g>;
});
function Callout({text,x,y,t,tone,size=10}:{text:string;x:number;y:number;t:number;tone:'make'|'defense'|'neutral';size?:number}){
 if(t<=0||t>=1)return null;
 const pop=t<.15?.6+t/.15*.5:1.1-Math.min(.1,(t-.15)*.3),rise=t*10,fade=t>.6?1-(t-.6)/.4:1;
 const fill=tone==='make'?'#ffd166':tone==='defense'?'#7cc4ff':'#f4f0e6';
 const cx=Math.max(70,Math.min(930,x));
 return <g className="court-callout" transform={`translate(${cx},${y-rise}) scale(${pop.toFixed(3)})`} opacity={fade}>
  <text textAnchor="middle" fontFamily="monospace" fontWeight="bold" fontSize={size} fill={fill} stroke="#0b1018" strokeWidth="5" paintOrder="stroke">{text}</text>
 </g>;
}

/** A time-out is a cut to the bench. Substitutes enter from the scorer's table
 * while the clock is stopped, then join the first frame of the actual possession. */
function beforePlay(players: CourtActor[], homeId: string, change: Cutaway) {
  const count = [0, 0];
  return players.map(actor => {
    const { t, timeout, entering } = change;
    const home = actor.teamId === homeId;
    const side = home ? 1 : -1;
    if (timeout) {
      const i = count[home ? 0 : 1]++;
      const angle = (i - 2) * .59;
      const x = 500 + side * 146 + Math.sin(angle) * 83;
      const y = 60 + Math.cos(angle) * 91;
      return { ...actor, x, y, facing: i < 2 ? 1 : -1, pose: 'idle' as const, anim: undefined,
        jump: 0, vx: 0, vy: -6, stride: 0, gait: undefined, cycle: t * 1.5 + i,
        guard:undefined, showTarget:false, onBall:false };
    }
    if (!entering.includes(actor.id)) return actor;
    const approach = 1 - t*t*(3-2*t);
    return { ...actor, y: actor.y - 24 * approach, vx: 0, vy: 24*6*t*(1-t)/1.45,
      gait: 'walk' as const, pose: 'run' as const, anim: undefined, stride: 1, cycle: (1-approach)*24/26,
      footfall:undefined, guard:undefined, showTarget:false, onBall:false };
  });
}

interface WatchCourtProps {
  frame: CourtFrame; home: Team; away: Team; rosters: PlayerSeason[];
  camera?: CourtCamera; zoom?: number; elapsed?: number; sprites?: CourtSprites;
  labels?: boolean; hotId?: string; trail?: boolean; ghosts?: CourtBall[]; shots?: CourtShot[];
  bug?: CourtBug; spotlight?: Spotlight; change?: Cutaway;
  showFPS?: boolean; fast?: boolean; quality?: import('../visuals/watchQuality').WatchQuality; numbers?: boolean; clean?: boolean; intensity?: number;
  /** What the building wears on an arena night. */
  night?: NightLook | null;
  crowdFill?: number; arena?: Partial<Record<'scoreboard'|'lights'|'crowd'|'mascot', number>>;
  building?: { name: string; suites: number }; rivalry?: boolean; duos?: Set<string>;
  coaches?: { home?: CoachLook; away?: CoachLook }; refs?: number[]; crew?: RefCrewMember[];
}

function useIdentity(team: Team) {
  const identity = useTeamIdentity(team.teamId);
  return useMemo(() => identity ?? resolveTeamIdentity(team), [identity, team]);
}

function lightKit(team: TeamIdentity) {
  const color = parseInt(team.primary.slice(1),16);
  const luma = (color >> 16)*.3 + ((color >> 8) & 255)*.59 + (color & 255)*.11;
  return luma > 180;
}

// Count distinct committed replay positions. A second requestAnimationFrame
// loop would report the display refresh rate even if the court dropped frames.
function FrameMeter({cursor}:{cursor:number}) {
  const label=useRef<HTMLSpanElement>(null);
  const windowStart=useRef<number | undefined>(undefined);
  const frames=useRef(0);
  useEffect(()=>{
    const now=performance.now();
    if(windowStart.current===undefined) {
      windowStart.current=now;
      return;
    }
    frames.current++;
    const elapsed=now-windowStart.current;
    if(elapsed<1000 || !label.current)return;
    label.current.textContent=Math.round(1000*frames.current/elapsed)+' FPS';
    windowStart.current=now;
    frames.current=0;
  },[cursor]);
  return <span className="watch-fps" ref={label} aria-label="Replay frames per second">… FPS</span>;
}

export function WatchCourt({
  frame, home, away, rosters, hotId, sprites='native', labels=true, trail=false,
  camera='broadcast', zoom=1, elapsed, ghosts=[], shots=[], bug, spotlight, change,
  crowdFill=1, night, arena, building, rivalry=false, duos, coaches, refs, crew, showFPS=false, fast=false, quality='normal', numbers=true, clean=false, intensity=.65,
}: WatchCourtProps) {
  const hi = useIdentity(home), ai = useIdentity(away), id = useId().replace(/:/g,'');
  const homeKit = useMemo(() => lightKit(ai)
    ? lightKit(hi) ? { ...hi, primary:'#141421', secondary:hi.primary } : hi
    : { ...hi, primary:'#fff8ec', secondary:hi.primary }, [hi, ai]);
  const homeCoach = useMemo(() => coaches?.home ?? coachLook(home.teamId+'-coach'), [coaches?.home, home.teamId]);
  const awayCoach = useMemo(() => coaches?.away ?? coachLook(away.teamId+'-coach'), [coaches?.away, away.teamId]);
  const rosterById = useMemo(() => new Map(rosters.map(p=>[p.playerId,p])), [rosters]);
  const onCourt = frame.players.map(a=>a.id).sort().join('|');
  const [homeBench, awayBench] = useMemo(() => {
    const court = new Set(onCourt.split('|'));
    const side = (t: string) => rosters.filter(p => p.teamId===t && !court.has(p.playerId));
    return [side(home.teamId), side(away.teamId)];
  }, [rosters, onCourt, home.teamId, away.teamId]);
  const timeout = change?.timeout;
  const live=useLiveCourt(fast);
  const { svg, viewBox, viewport, pixels, tight, unit, compact, portrait } = useWatchCamera(frame, timeout ? 'full' : camera, zoom, elapsed,live.active,quality);
  const players = (change ? beforePlay(frame.players, home.teamId, change) : frame.players)
    .map(projectFloor).sort((a,b)=>a.y-b.y);
  const ball = projectFloor(frame.ball), hoop = projectFloor(frame.hoop);
  const carrier = change ? undefined : frame.carrier;
  const call = change ? undefined : frame.callout;
  const handler = players.find(a=>a.id===carrier);
  const offense = (handler?.teamId??frame.offenseTeamId) === home.teamId ? 'home' : 'away';
  const reactionFor = (teamId: string) => {
    if (!call || call.t<=0 || call.t>=1) return 0;
    return (call.tone==='make' && frame.offenseTeamId===teamId) ||
      (call.tone==='defense' && frame.offenseTeamId!==teamId) ? call.t : 0;
  };
  // The bench has a few discrete celebration poses. Only update it when
  // the next visible step is due, independent of the live court refresh rate.
  const benchBeat=(teamId:string)=>Math.round(reactionFor(teamId)*18)/18;
  const cheer = Math.sin(reactionFor(home.teamId)*Math.PI);
  const hype = Math.max(rivalry ? .35 : 0, Math.round(cheer*intensity*8)/8);
  const whistle = !!change || frame.phase==='Whistle' || call?.text==='FOUL';
  const coachPose = (teamId: string): CoachPose => {
    if (timeout) return 'point';
    if (call?.tone==='make' || call?.tone==='defense') return reactionFor(teamId) ? 'up' : 'cross';
    return frame.offenseTeamId===teamId ? (Math.floor(ball.x/155)%2?'point':'down') : 'cross';
  };
  const visuals = new Map(players.map(a=>[a.id,fitRimContact(
    presentAthlete(a,ball,hoop,a.id===carrier,rosterById.get(a.id)?.attributes?.physical?.heightInches,
      rosterById.get(a.id)?.attributes?.physical?.weightLbs),sprites,
  )]));
  const athletes=players.map(actor=>({
    actor,player:rosterById.get(actor.id),identity:actor.teamId===home.teamId?homeKit:ai,
    ring:actor.teamId===home.teamId?hi.primary:ai.primary,hot:actor.id===hotId,
    visual:visuals.get(actor.id)!,numbers,sprites,unit,
  }));
  const transfer=handler?.anim?.kind==='behindBack' ? handler.anim.t%0.5 : 0;
  const finishing = handler?.anim?.kind==='dunk'||handler?.anim?.kind==='alleyOop';
  const ballDepth = frame.net>0&&ball.z>16 ? hoop.y-.1
    : handler && transfer>.2 && transfer<.3 ? handler.y-.1
    : handler&&finishing&&ball.z>=34 ? Math.max(handler.y,hoop.y)+.1 : (handler?.y??ball.y)+.1;
  const {back,front,hoops:rimLayer,titles:textLayer,refs:refLayer}=useWatchLayers({...live,viewport,pixels,unit,compact,players:athletes,carrier,
    ball:timeout?undefined:ball,ballDepth,rimDepth:hoop.y});
  const hoops=[100,900].map(x=>({key:'hoop-'+x, y:hoop.y, node:<g transform={`translate(0,${hoop.y-310})`}>
      <Hoop x={x} pad={hi.primary} net={hoop.x===x?frame.net:0} rim={hoop.x===x?frame.rim??0:0}
        shotClock={clean?undefined:bug?.shotClock} clock={clean?undefined:bug?.clock}/>
    </g>}));
  const depthLayers = live.active ? hoops : [
    ...athletes.map(a=>({key:a.actor.id,y:a.actor.y,node:<Athlete {...a}/>})),
    ...hoops,
    ...(!timeout ? [{key:'ball', y:ballDepth, node:<Ball ball={ball} unit={unit} compact={compact}/>}]:[]),
  ].sort((a,b)=>a.y-b.y);
  const center = players.reduce((s,a)=>s+a.x,0)/Math.max(1, players.length);
  const sideline = 500 + (center-500)*.84;
  const baseline = players.reduce((s,a)=>s+a.y,0)/Math.max(1, players.length);
  const phase = timeout ? 'Timeout' : change ? 'Substitution' : frame.phase;
  const duo = call?.tone==='make' && frame.duo && duos?.has(frame.duo.key) ? frame.duo : null;
  const officials=<>
      <Referee x={sideline} y={437} facing={ball.x>sideline?1:-1} number={refs?.[0]} whistle={whistle}/>
      <Referee x={51} y={Math.max(93,Math.min(142,baseline*.42+14))} facing={1} number={refs?.[1]} whistle={whistle&&ball.x<500}/>
      <Referee x={949} y={Math.max(285,Math.min(399,baseline*.54+212))} facing={-1} number={refs?.[2]} whistle={whistle&&ball.x>=500}/>
      {trail && !change && [...ghosts,...(frame.flightTrail??[])].slice(0,3).map((g,i)=><ellipse className="court-play-effects court-ball-trail" key={i} cx={g.x} cy={g.y*DEPTH-ballHeight(g.z)} rx={5-i*.8} ry={5-i*.8} fill="#ffcf8a" opacity={.4-i*.08}/>)}
  </>;
  const titles=<>
      {!clean && labels && handler && <g className="court-player-label" transform={`translate(${Math.min(908,Math.max(92,handler.x))},${handler.y+(compact?28:18)})`}>
        <text textAnchor="middle" fill="#fffaf2" stroke="#191420" strokeWidth="3.4" paintOrder="stroke" fontFamily="monospace" fontWeight="bold" fontSize={compact?19:12}>{lastName(handler.id)}</text>
      </g>}
      {!clean && call && <g className="court-play-effects" pointerEvents="none">
        <Callout {...call} text={frame.celebration==='nightNight' ? 'NIGHT NIGHT' : call.text} y={call.y*DEPTH-21}/>
        {duo && <Callout text={`${lastName(duo.passer)} > ${lastName(duo.shooter)}`} x={call.x} y={call.y*DEPTH-6} t={call.t} tone="defense" size={10}/>}
      </g>}
  </>;
  const objects=depthLayers.map(layer=><g key={layer.key} data-depth-layer={layer.key}>{layer.node}</g>);
  return <div className="watch-arena" data-tight={tight}>
    <div className="watch-layers">
    <svg ref={svg} className={live.active?'watch-court watch-scenery':'watch-court'} viewBox={viewBox} style={portrait?{aspectRatio:'4 / 3'}:undefined} role="img" aria-label={`${home.name} home court. ${phase}.`}>
      <g transform={`scale(1,${DEPTH})`}>
        <Arena home={home} identity={hi} awayKit={ai} id={id} hype={hype} beat={Math.floor((elapsed??0)/500)} fill={rivalry ? 1 : crowdFill} loud={arena?.crowd} colorOut={!!night?.crowd} rivalry={rivalry} building={building}/>
        {night?.lights && <LightShow identity={hi}/>}
        {!!arena?.lights && <ArenaLights level={arena.lights} identity={hi}/>}
        {shots.length>0 && <ShotChart shots={shots} home={home.teamId} homeColor={hi.primary} awayColor={ai.primary}/>}
      </g>
      {!!arena?.scoreboard && <g transform="translate(0 -55)"><VideoBoard level={arena.scoreboard} identity={hi} bug={bug} hype={hype}/></g>}
      {(!!arena?.mascot || (!!night && night.costume !== 'none')) && <g transform="translate(0 -123)"><Mascot level={arena?.mascot || 1} identity={hi} hype={hype} costume={night?.costume}/></g>}
      <Bench home={false} players={awayBench} kit={ai} teamId={away.teamId} reaction={benchBeat(away.teamId)} leaving={change?.leaving}/>
      <Bench home players={homeBench} kit={homeKit} teamId={home.teamId} reaction={benchBeat(home.teamId)} leaving={change?.leaving}/>
      <g data-testid="coach-away" transform={`translate(354,${timeout?68:49})`}><CoachFigure look={awayCoach} primary={ai.primary} secondary={ai.secondary} pose={coachPose(away.teamId)} scale={.8}/></g>
      <g data-testid="coach-home" transform={`translate(646,${timeout?68:49})`}><CoachFigure look={homeCoach} primary={hi.primary} secondary={hi.secondary} pose={coachPose(home.teamId)} scale={.8}/></g>
      <Photographers flash={frame.net>.8}/>
      {!live.active && <>
      {officials}
      {!timeout && <BallShadow ball={ball}/>}
      {players.map(a=><GroundPlayer key={a.id} actor={a} visual={visuals.get(a.id)!} ring={a.teamId===home.teamId?hi.primary:ai.primary} carrier={a.id===carrier}/>)}
      {objects}
      </>}
      {!live.active && titles}
    </svg>
    {live.active && <>
      <svg ref={refLayer} aria-hidden="true">{officials}</svg>
      <canvas ref={back} aria-hidden="true"/>
      <svg ref={rimLayer} aria-hidden="true">{objects}</svg>
      <canvas ref={front} aria-hidden="true"/>
      <svg ref={textLayer} aria-hidden="true">{titles}</svg>
    </>}
    {showFPS && !clean && elapsed!=null && <FrameMeter cursor={elapsed}/>}
    </div>
    {!clean && bug && <ScoreBug {...bug} home={hi} away={ai} offense={bug.clock==='FINAL' ? undefined : offense}/>}
    {!clean && (change ? <ChangeStrip change={change} home={hi} away={ai} homeId={home.teamId}/>
      : spotlight && <StatStrip player={spotlight} identity={spotlight.home?hi:ai}/>)}
    <div className="watch-arena-caption"><span>{home.name} arena</span>
      {crew&&<span className="watch-crew" title={crew.map(r=>r.role+': '+r.name+' #'+r.number).join(' · ')}>Officials: {crew.map(r=>r.name.split(' ').at(-1)+' #'+r.number).join(', ')}</span>}
      <span>{phase}</span>
    </div>
  </div>;
}
