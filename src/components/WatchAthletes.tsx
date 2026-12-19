import { memo } from 'react';
import type { CourtActor, CourtBall } from '../simulation/courtMotion';
import type { TeamIdentity } from '../simulation/teamIdentity';
import type { PlayerSeason } from '../simulation/types';
import { actionSprite, headTop, rigPoint, ORIGIN_X, ORIGIN_Y, type CourtView } from '../visuals/actionSprites';
import { chibiSprite, chibiHeadTop, CHIBI_ORIGIN_X, CHIBI_ORIGIN_Y, type CourtView as ChibiView } from '../visuals/chibiSprite';
import { ballHeight, type presentAthlete } from '../visuals/courtPresentation';
import { PLAYER_CENTER_X, PLAYER_PIXEL_SCALE } from '../visuals/pixelPlayer';
import { gridToPaths, type SpritePath } from '../visuals/playerSprite';
import type { CourtSprites } from './WatchCourt';

type AthleteFrame = ReturnType<typeof presentAthlete>;
const chibiView = (view: CourtView): ChibiView => {
  if (view === 'left' || view === 'right') return 'side';
  if (view.startsWith('back')) return 'back';
  return view === 'front' ? 'front' : 'angled';
};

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
}
export function Athlete({ actor, player, identity, hot, visual, sprites = 'native' }: AthleteProps) {
  const { pose, frameId, facing, view, lift, offsetX } = visual;
  const v2 = sprites === 'v2';
  const look = {
    playerId: actor.id, primary: identity.primary, secondary: identity.secondary,
    jerseyNumber: player?.jerseyNumber, age: player?.age,
    jerseyStyle: identity.jerseyStyle, appearance: player?.appearance,
  };
  const ratio = PLAYER_PIXEL_SCALE * 1.38;
  const scale = v2 ? visual.scale * ratio : visual.scale;
  const contact = v2 && visual.target ? {
    x: Math.round(visual.target[0] * facing / ratio), y: Math.round(visual.target[1] / ratio), both: visual.twoHands,
  } : undefined;
  const paths = v2
    ? chibiSprite(frameId, pose, look, chibiView(view), facing, contact)
    : actionSprite(frameId, pose, look, facing, view);
  const top = -(v2 ? chibiHeadTop(pose) : headTop(pose)) * scale - lift;
  return <g className="court-player" data-player-id={actor.id} data-pose={actor.pose} data-view={view}
    data-sprites={sprites} data-frame={frameId} transform={`translate(${actor.x.toFixed(2)},${actor.y.toFixed(2)})`}>
    <g shapeRendering="crispEdges" transform={`translate(${offsetX.toFixed(2)},${(-lift).toFixed(2)}) scale(${scale.toFixed(4)}) translate(${-(v2 ? CHIBI_ORIGIN_X : ORIGIN_X)},${-(v2 ? CHIBI_ORIGIN_Y : ORIGIN_Y)})`}>
      <Pixels paths={paths}/>
    </g>
    {hot && <g transform={`translate(${offsetX - 4},${top - 9})`} shapeRendering="crispEdges">
      <path d="M3 0H5V2H7V4H8V8H6V9H2V8H0V4H2V5H3Z" fill="#ab3013"/>
      <path d="M4 3H5V5H6V8H2V6H4Z" fill="#ffbd39"/>
    </g>}
  </g>;
}

export function GroundPlayer({ actor, visual, ring, carrier }: {
  actor: CourtActor; visual: AthleteFrame; ring: string; carrier: boolean;
}) {
  const { lift, pose, scale, offsetX } = visual;
  return <g data-testid="player-ground" transform={`translate(${(actor.x + offsetX).toFixed(2)},${actor.y.toFixed(2)})`} pointerEvents="none">
    <ellipse rx={Math.max(7, 12 - lift * .14)} ry={Math.max(2, 4 - lift * .05)} fill="#351b1a" opacity={Math.max(.1, .27 - lift * .005)}/>
    {lift < 3 && !pose.air && [pose.lF, pose.rF].map((foot, i) => foot[1] >= 48 &&
      <ellipse key={i} cx={(rigPoint(foot)[0] - PLAYER_CENTER_X) * scale * visual.facing} cy="1" rx="4" ry="1.4" fill="#24121a" opacity=".42"/>)}
    {carrier && <g data-testid="ball-handler" fill="none" shapeRendering="crispEdges">
      <ellipse rx="15" ry="6" stroke="#271416" strokeWidth="2.6" opacity=".36"/>
      <ellipse rx="15" ry="6" stroke="#fff9d8" strokeWidth="1.65"/>
      <path d="M-3 6H3" stroke={ring} strokeWidth="2"/>
    </g>}
  </g>;
}

// A stationary silhouette and fixed overhead light keep the ball round on
// the pixel grid. Only the seams move as the replay applies backspin.
const balls = Array.from({length: 16}, (_, frame) => {
  const angle = frame * Math.PI / 16;
  const c = Math.cos(angle), s = Math.sin(angle);
  return gridToPaths(Array.from({length: 12}, (_, row) => Array.from({length: 12}, (_, col) => {
    const x = col - 5.5, y = row - 5.5;
    const d = x * x + y * y;
    if (d > 35) return null;
    if (d > 24) return '#240e10';
    const u = x * c + y * s, v = y * c - x * s;
    if (Math.abs(u - .3) < .46 || Math.abs(v + .25) < .45 || Math.abs(Math.abs(u) - 2.8 - v * v * .096) < .44) return '#662008';
    if (x < -1 && y < -1) return '#ffc45c';
    return x + y > 3.3 ? '#b5390b' : '#f47719';
  })));
});

export function BallShadow({ ball }: { ball: CourtBall }) {
  const height = Math.min(1, ballHeight(ball.z) / 74);
  return <ellipse data-testid="ball-shadow" cx={ball.x} cy={ball.y} rx={5.6 - 2 * height} ry="1.8" fill="#321815" opacity={.38 - height * .24}/>;
}

export function Ball({ ball }: { ball: CourtBall }) {
  const frame = Math.round(ball.spin * balls.length / 180) & 15;
  const y = ball.y - Math.max(5, ballHeight(ball.z));
  return <g data-testid="court-ball" data-height={ball.z.toFixed(2)} data-spin-frame={frame} shapeRendering="crispEdges"
    transform={`translate(${ball.x.toFixed(2)},${y.toFixed(2)}) scale(.92) translate(-6,-6)`}>
    <Pixels paths={balls[frame]}/>
  </g>;
}
