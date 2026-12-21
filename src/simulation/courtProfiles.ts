import type { PlayerSeason, PositionSuitability } from './types';

/** Physical and tactical cues for the replay renderer only. A 500-rated
 * custom player still has to reach a screen without skipping any frames. */
export interface CourtProfile {
  speed: number;
  agility: number;
  defense: number;
  size: number;
  shooting: number;
  handling: number;
  position: string;
  left: boolean;
}
export type CourtProfiles = ReadonlyMap<string, CourtProfile>;
const positions: (keyof PositionSuitability)[] = ['PG','SG','SF','PF','C'];
const unit = (value:number) => Number.isFinite(value) ? Math.min(1,Math.max(0,value)) : .5;
const rating = (value:number) => unit((value-30)/66);

/** Legacy season records have no PlayerIdentity. Use a stable visual
 * preference in those replays, without attaching it to the saved player. */
function prefersLeft(id:string) {
  let hash = 0;
  for (let i=0;i<id.length;i++) hash = (Math.imul(31,hash)+id.charCodeAt(i)) >>> 0;
  return hash%9===2;
}

export function courtProfiles(players:readonly (PlayerSeason & {handedness?:'L'|'R'})[]):CourtProfiles {
  const profiles=new Map<string,CourtProfile>();
  for (const player of players) {
    const {physical:p,offense:o,defense:d}=player.attributes??{};
    if (!p || !o || !d) continue;
    const pos=player.positions;
    const position=pos ? positions.reduce((a,b)=>pos[b]>pos[a]?b:a) : 'SF';
    const size=.65*unit((p.heightInches-70)/16)+.35*unit((p.weightLbs-155)/125);
    profiles.set(player.playerId,{
      speed:rating(p.speed), agility:.55*rating(p.agility)+.45*rating(p.acceleration), size, position,
      defense:.35*rating(d.defensiveAwareness)+.25*rating(d.pickAndRollDefense)
        +.20*rating(d.closeout)+.20*rating(size>.63?d.interiorDefense:d.perimeterDefense),
      shooting:.7*rating(o.threePoint)+.3*rating(o.catchAndShoot),
      handling:.7*rating(o.ballHandling)+.3*rating(o.speedWithBall),
      left:player.handedness ? player.handedness==='L' : prefersLeft(player.playerId),
    });
  }
  return profiles;
}
