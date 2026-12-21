import type { LiveTeam } from '../simulation/liveBox';
import type { PossessionLogEntry, PossessionPlayback } from '../simulation/boxscore';

export interface Revealed {
  field: boolean; points:number; attempts:number; makes:number;
  rebound: boolean; turnover: boolean; foul: boolean;
}

/** Apply only the part of the current play that has actually happened.
 * The immutable base already contains all completed possessions. Replacing
 * this overlay at the boundary is safe on replay, pause and backward seeks. */
export function boxAtEvent(base:{home:LiveTeam;away:LiveTeam},entry:PossessionLogEntry,
  play:PossessionPlayback,r:Revealed) {
  if(!(r.field||r.attempts||r.rebound||r.turnover||r.foul||r.points))return base;
  const three=['aboveBreak3','corner3','pullUp3','catchAndShoot3','stepback'].includes(play.shotType??'');
  const team=(source:LiveTeam)=>{
    const offense=source.teamId===entry.offenseTeamId;
    let teamFouls=source.teamFouls;
    const lines=source.lines.map(line=>{
      if(!line.onCourt)return line;
      const id=line.playerId;
      const next={...line,pm:line.pm+(offense?r.points:-r.points)};
      if(id===play.shooterId){
        next.pts+=r.points;
        next.ftm+=r.makes;
        next.fta+=r.attempts;
        if(r.field){
          next.fga++;
          if(play.shotMade)next.fgm++;
          if(three)next.tpa++;
          if(three&&play.shotMade)next.tpm++;
        }
      }
      if(r.field&&play.shotMade&&(play.assistId?id===play.assistId:entry.events.includes(id+' AST')))next.ast++;
      if(r.field&&id===play.blockerId)next.blk++;
      if(r.rebound&&id===play.rebounderId){if(offense)next.oreb++;else next.dreb++;}
      if(r.turnover&&id===play.stealerId)next.stl++;
      if(r.turnover&&id===entry.ballHandlerId)next.tov++;
      if(r.foul){
        const n=play.foulerIds?.filter(x=>x===id).length??Number(play.foulerId===id);
        teamFouls+=n;
        next.pf+=n;
      }
      return next;
    });
    return {...source,lines,teamFouls,points:source.points+(offense?r.points:0)};
  };
  return {home:team(base.home),away:team(base.away)};
}
