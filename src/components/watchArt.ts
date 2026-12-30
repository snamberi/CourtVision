import { lookNow } from '../visuals/agedLook';
import type { CourtActor, CourtBall } from '../simulation/courtMotion';
import type { TeamIdentity } from '../simulation/teamIdentity';
import type { PlayerSeason } from '../simulation/types';
import { headTop, ORIGIN_X, ORIGIN_Y } from '../visuals/actionSprites';
import { chibiHeadTop, CHIBI_ORIGIN_X, CHIBI_ORIGIN_Y } from '../visuals/chibiSprite';
import { ballHeight, CHIBI_RATIO, type presentAthlete } from '../visuals/courtPresentation';
import { snapPixel } from '../visuals/watchCamera';
import { gridToPaths } from '../visuals/playerSprite';
import type { CourtSprites } from './WatchCourt';

type AthleteFrame = ReturnType<typeof presentAthlete>;
export interface AthleteProps {
  actor: CourtActor;
  player?: PlayerSeason;
  identity: TeamIdentity;
  hot: boolean;
  visual: AthleteFrame;
  sprites?: CourtSprites;
  numbers?: boolean;
  unit?: number;
}
export function athleteArt({ actor, player, identity, visual, sprites = 'native', numbers=true }: AthleteProps) {
  const { pose, frameId, facing, view, lift, offsetX } = visual;
  const v2 = sprites === 'v2';
  const look = {
    playerId: actor.id, primary: identity.primary, secondary: identity.secondary,
    jerseyNumber: numbers ? player?.jerseyNumber : undefined, age: player?.age,
    jerseyStyle: identity.jerseyStyle, appearance: player && lookNow(player),
  };
  const ratio = CHIBI_RATIO;
  const scale = v2 ? visual.scale * ratio : visual.scale;
  const scaleX = v2 ? visual.scaleX * ratio : visual.scaleX;
  const contact = v2 && visual.target ? {
    x: Math.round(visual.target[0] * facing / ratio), y: Math.round(visual.target[1] / ratio), both: visual.twoHands,
  } : undefined;
  return {pose,frameId,facing,view,lift,offsetX,look,v2,contact,scale,scaleX,
    originX:v2 ? CHIBI_ORIGIN_X : ORIGIN_X, originY:v2 ? CHIBI_ORIGIN_Y : ORIGIN_Y,
    top: -(v2 ? chibiHeadTop(pose) : headTop(pose)) * scale};
}

export function footShadow({lift,pose,scaleX}:AthleteFrame){
  const spread = Math.abs(pose.rF[0]-pose.lF[0]);
  return {radius:Math.max(7, (10 + spread*.16)*scaleX/.45 - lift*.13),
    shade:Math.max(.1,.27-lift*.005),height:Math.max(2,4-lift*.05)};
}

// A stationary silhouette and fixed overhead light keep the ball round on
// the pixel grid. Only the seams move as the replay applies backspin.
export const balls = Array.from({length: 32}, (_, frame) => {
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

export function ballArt(ball:CourtBall,unit:number,compact:boolean) {
  const frame = Math.round(ball.spin * balls.length / 180) & (balls.length-1);
  const scale=compact?.65:.5;
  const y = ball.y - Math.max(11*scale, ballHeight(ball.z));
  return {frame,scale,x:snapPixel(ball.x,unit),y:snapPixel(y,unit)};
}
