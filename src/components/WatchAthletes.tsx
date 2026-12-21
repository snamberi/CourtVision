import { memo } from 'react';
import type { CourtActor, CourtBall } from '../simulation/courtMotion';
import { actionSprite, rigPoint } from '../visuals/actionSprites';
import { chibiSprite } from '../visuals/chibiSprite';
import { ballHeight, chibiView, type presentAthlete } from '../visuals/courtPresentation';
import { PLAYER_CENTER_X, PLAYER_FEET_Y } from '../visuals/pixelPlayer';
import { snapPixel } from '../visuals/watchCamera';
import type { SpritePath } from '../visuals/playerSprite';
import { athleteArt, balls, ballArt, footShadow, type AthleteProps } from './watchArt';

type AthleteFrame = ReturnType<typeof presentAthlete>;
// The pose is cached by identity, kit and frame. Only the transform changes
// between two animation ticks, so the actual artwork can stay mounted.
const Pixels = memo(function Pixels({ paths }: { paths: SpritePath[] }) {
  return <>{paths.map(({fill,d}) => <path key={fill} fill={fill} d={d}/>)}</>;
});

export function Athlete(props:AthleteProps) {
  const {actor,hot,sprites='native',unit=.5}=props;
  const {pose,frameId,facing,view,lift,offsetX,look,v2,contact,scale,scaleX,originX,originY,top}=athleteArt(props);
  const paths = v2
    ? chibiSprite(frameId, pose, look, chibiView(view), facing, contact)
    : actionSprite(frameId, pose, look, facing, view);
  return <g className="court-player" data-player-id={actor.id} data-pose={actor.pose} data-view={view}
    data-sprites={sprites} data-frame={frameId} transform={`translate(${snapPixel(actor.x+offsetX,unit)},${snapPixel(actor.y-lift,unit)})`}>
    <g shapeRendering="crispEdges" transform={`scale(${scaleX.toFixed(4)} ${scale.toFixed(4)}) translate(${-originX},${-originY})`}>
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
  const {radius,shade,height}=footShadow(visual);
  return <g data-testid="player-ground" transform={`translate(${(actor.x + offsetX).toFixed(2)},${actor.y.toFixed(2)})`} pointerEvents="none">
    <ellipse rx={radius} ry={height} fill="#351b1a" opacity={shade}/>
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

export function BallShadow({ ball }: { ball: CourtBall }) {
  const height = Math.min(1, ballHeight(ball.z) / 74);
  return <ellipse data-testid="ball-shadow" cx={ball.x} cy={ball.y} rx={5.6 - 2 * height} ry="1.8" fill="#321815" opacity={.38 - height * .24}/>;
}

export function Ball({ ball, unit=.5, compact=false }: { ball: CourtBall; unit?:number; compact?:boolean }) {
  const {frame,scale,x,y}=ballArt(ball,unit,compact);
  return <g data-testid="court-ball" data-height={ball.z.toFixed(2)} data-spin-frame={frame} shapeRendering="crispEdges"
    transform={`translate(${x},${y}) scale(${scale}) translate(-11,-11)`}>
    <Pixels paths={balls[frame]}/>
  </g>;
}
