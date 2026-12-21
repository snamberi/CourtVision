import { memo } from 'react';
import type { CourtActor, CourtBall } from '../simulation/courtMotion';
import type { TeamIdentity } from '../simulation/teamIdentity';
import type { PlayerSeason } from '../simulation/types';
import { actionSprite, headTop, rigPoint, ORIGIN_X, ORIGIN_Y } from '../visuals/actionSprites';
import { chibiSprite, chibiHeadTop, CHIBI_ORIGIN_X, CHIBI_ORIGIN_Y } from '../visuals/chibiSprite';
import { ballHeight, chibiView, CHIBI_RATIO, type presentAthlete } from '../visuals/courtPresentation';
import { PLAYER_CENTER_X, PLAYER_FEET_Y } from '../visuals/pixelPlayer';
import { snapPixel } from '../visuals/watchCamera';
import { gridToPaths, type SpritePath } from '../visuals/playerSprite';
import type { CourtSprites } from './WatchCourt';

type AthleteFrame = ReturnType<typeof presentAthlete>;
// The pose is cached by identity, kit and frame. Only the transform changes
// between two animation ticks, so the actual artwork can stay mounted.
const Pixels = memo(function Pixels({ paths }: { paths: SpritePath[] }) {
  return <>{paths.map(({fill,d}) => <path key={fill} fill={fill} d={d}/>)}</>;
});

interface AthleteProps {
  actor: CourtActor;
  player?: PlayerSeason;
  identity: TeamIdentity;
  hot: boolean;
  visual: AthleteFrame;
  sprites?: CourtSprites;
  numbers?: boolean;
  unit?: number;
}
export function Athlete({ actor, player, identity, hot, visual, sprites = 'native', numbers=true, unit=.5 }: AthleteProps) {
  const { pose, frameId, facing, view, lift, offsetX } = visual;
  const v2 = sprites === 'v2';
  const look = {
    playerId: actor.id, primary: identity.primary, secondary: identity.secondary,
    jerseyNumber: numbers ? player?.jerseyNumber : undefined, age: player?.age,
    jerseyStyle: identity.jerseyStyle, appearance: player?.appearance,
  };
  const ratio = CHIBI_RATIO;
  const scale = v2 ? visual.scale * ratio : visual.scale;
  const scaleX = v2 ? visual.scaleX * ratio : visual.scaleX;
  const contact = v2 && visual.target ? {
    x: Math.round(visual.target[0] * facing / ratio), y: Math.round(visual.target[1] / ratio), both: visual.twoHands,
  } : undefined;
  const paths = v2
    ? chibiSprite(frameId, pose, look, chibiView(view), facing, contact)
    : actionSprite(frameId, pose, look, facing, view);
  const top = -(v2 ? chibiHeadTop(pose) : headTop(pose)) * scale;
  return <g className="court-player" data-player-id={actor.id} data-pose={actor.pose} data-view={view}
    data-sprites={sprites} data-frame={frameId} transform={`translate(${snapPixel(actor.x+offsetX,unit)},${snapPixel(actor.y-lift,unit)})`}>
    <g shapeRendering="crispEdges" transform={`scale(${scaleX.toFixed(4)} ${scale.toFixed(4)}) translate(${-(v2 ? CHIBI_ORIGIN_X : ORIGIN_X)},${-(v2 ? CHIBI_ORIGIN_Y : ORIGIN_Y)})`}>
      <Pixels paths={paths}/>
    </g>
    {hot && <g transform={`translate(-4,${top - 9})`} shapeRendering="crispEdges">
      <path d="M3 0H5V2H7V4H8V8H6V9H2V8H0V4H2V5H3Z" fill="#ab3013"/>
      <path d="M4 3H5V5H6V8H2V6H4Z" fill="#ffbd39"/>
    </g>}
  </g>;
}

export function GroundPlayer({ actor, visual, ring, carrier }: {
  actor: CourtActor; visual: AthleteFrame; ring: string; carrier: boolean;
}) {
  const { lift, pose, scale, scaleX, offsetX } = visual;
  // Keep each heel shadow at the contact point. The torso casts a wider,
  // softer patch when a defender gets low and spreads the base.
  const spread = Math.abs(pose.rF[0]-pose.lF[0]);
  const radius = Math.max(7, (10 + spread*.16)*scaleX/.45 - lift*.13);
  const shade = Math.max(.1,.27-lift*.005);
  return <g data-testid="player-ground" transform={`translate(${(actor.x + offsetX).toFixed(2)},${actor.y.toFixed(2)})`} pointerEvents="none">
    <ellipse rx={radius} ry={Math.max(2, 4 - lift * .05)} fill="#351b1a" opacity={shade}/>
    {lift < 3 && !pose.air && [pose.lF, pose.rF].map((foot, i) => {
      if (pose.plant===undefined ? foot[1]<48 : pose.plant!==i*2-1) return null;
      const [x,y]=rigPoint(foot);
      return <ellipse key={i} cx={(x-PLAYER_CENTER_X)*scaleX*visual.facing} cy={1+(y-PLAYER_FEET_Y)*scale} rx="4" ry="1.4" fill="#24121a" opacity=".42"/>;
    })}
    {carrier && <g data-testid="ball-handler" fill="none" shapeRendering="crispEdges">
      <ellipse rx="15" ry="6" stroke="#271416" strokeWidth="2.6" opacity=".36"/>
      <ellipse rx="15" ry="6" stroke="#fff9d8" strokeWidth="1.65"/>
      <path d="M-3 6H3" stroke={ring} strokeWidth="2"/>
    </g>}
  </g>;
}

// A stationary silhouette and fixed overhead light keep the ball round on
// the pixel grid. Only the seams move as the replay applies backspin.
const balls = Array.from({length: 32}, (_, frame) => {
  const angle = frame * Math.PI / 32;
  const c = Math.cos(angle), s = Math.sin(angle);
  return gridToPaths(Array.from({length: 22}, (_, row) => Array.from({length: 22}, (_, col) => {
    const x = col - 10.5, y = row - 10.5;
    const d = x * x + y * y;
    if (d > 119) return null;
    if (d > 88) return '#240e10';
    const u = x * c + y * s, v = y * c - x * s;
    if (Math.abs(u)<.8 || Math.abs(v)<.8 || Math.abs(Math.abs(u)-4.7-v*v*.062)<.82) return '#5b1d09';
    if (x<-2 && y<-2 && d<61) return '#ffc45c';
    return x+y>7||d>75 ? '#b5390b' : x+y>2 ? '#e95b0c' : '#ff8620';
  })));
});

export function BallShadow({ ball }: { ball: CourtBall }) {
  const height = Math.min(1, ballHeight(ball.z) / 74);
  return <ellipse data-testid="ball-shadow" cx={ball.x} cy={ball.y} rx={5.6 - 2 * height} ry="1.8" fill="#321815" opacity={.38 - height * .24}/>;
}

export function Ball({ ball, unit=.5, compact=false }: { ball: CourtBall; unit?:number; compact?:boolean }) {
  const frame = Math.round(ball.spin * balls.length / 180) & (balls.length-1);
  const scale=compact?.65:.5;
  const y = ball.y - Math.max(11*scale, ballHeight(ball.z));
  return <g data-testid="court-ball" data-height={ball.z.toFixed(2)} data-spin-frame={frame} shapeRendering="crispEdges"
    transform={`translate(${snapPixel(ball.x,unit)},${snapPixel(y,unit)}) scale(${scale}) translate(-11,-11)`}>
    <Pixels paths={balls[frame]}/>
  </g>;
}
