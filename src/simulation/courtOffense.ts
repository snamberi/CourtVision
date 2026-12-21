import type { CourtPoint } from './courtMotion';
import type { Pass } from './courtPlaybook';
import type { tactics, Trip } from './courtTactics';
import { mix, type Route } from './courtTracks';

type Add = (t:number,point:CourtPoint,until?:number)=>void;
interface ActionContext {
  sign:number;
  screenEnd:number;
  release:number;
  freeThrows:boolean;
  handler:string;
  returnPass?:Pass;
}

/** Build the offensive routes between the walk-up and the shot. The
 * screener, receiver and passer share a clock, even when one player
 * fills two of those roles. Positioning never creates a new outcome. */
export function attackRoutes(trip:Trip,scheme:ReturnType<typeof tactics>,context:ActionContext) {
  const {entry,shooter,creator,shot,spot,fast,drive,type,salt}=trip;
  const {set,screen,postPlayer,screener,reset,big,cutter,other,cornerTaken,goal}=scheme;
  const {screenEnd,release,sign,handler,freeThrows,returnPass}=context;
  const offScreen=set==='pindown'||set==='flare';
  const foul=entry.result==='FOUL',paired=creator!==shooter;
  const reverse=drive && shot.x>900,side=reverse?-1:1;
  const rim=spot(900,0);
  return (r:Route,i:number,add:Add)=>{
    const {id}=r, initial=r.keys[0],target=goal(id);
    if (id === shooter) {
      if (entry.secondChance || fast) {
        // Putbacks and breaks go directly into the gather. No retreat to a
        // scripted half-court set after the offensive board.
        const entrySpot = drive ? spot(reset?851:entry.secondChance ? 824 : 730,side*(reset?23:57)) : mix(shot,rim,.18);
        add(.315,mix(initial,entrySpot,entry.secondChance ? .82 : .89));
        add(.436,entrySpot);
      } else if(id===postPlayer){
        // Establish the seal, work backwards, then turn into the hook.
        add(.276,spot(724,114));add(.338,spot(775,87));
        add(.399,spot(801,73));add(.457,spot(825,52));
      } else if(screener===id){
        add(.269,spot(625,92));
        add(.329,screen,screenEnd+.009);
        if(set==='pop') add(.457,mix(screen,shot,.55));
        else add(.455,spot(728,side*44));
      } else if (!paired) {
        if(set==='baseline'){
          add(.316,spot(648,side*154));add(.391,spot(743,side*187));add(.463,spot(837,side*137));
        }else if(screener){
          // Set up the defender on one shoulder then cross tightly
          // along the other. The pick does not chase the dribbler.
          add(.31,spot(590,76));add(.354,{x:screen.x-53,y:screen.y+sign*7});
          add(.39,{x:screen.x-21,y:screen.y-sign*48});
          add(.433,spot(714,-44));
        }else{
          add(.31,spot(610,-40));
          add(.387,set==='handoff'?spot(653,-18):spot(642,-8));
          const attack = drive ? spot(732,side*42) : {x:shot.x+(type==='stepback'||type==='fadeaway'?53:-43),y:shot.y-sign*32};
          add(.455,attack);
        }
      } else if (set === 'backdoor') {
        // Sell the catch on the wing, then plant and turn in behind the denial.
        add(.31,spot(757,145)); add(.388,spot(688,166)); add(.445,spot(777,123));
      } else if (set === 'pindown') {
        // Brush the planted screener's shoulder. Fade back to the corner
        // against a high chase, otherwise curl up toward the recorded catch.
        add(.31,spot(840,180));
        add(.392,spot(834,154));
        add(.432,cornerTaken ? spot(850,123) : spot(775,164));
      } else if (set === 'horns') {
        add(.331,spot(748,84),.366); add(.418,spot(727,137));
      } else if (set === 'flare') {
        add(.295,spot(603,23));add(.371,spot(636,85));
        add(.422,spot(677,169));
      } else if (set === 'giveGo') {
        add(.312,spot(681,126),.346);add(.387,spot(689,111));add(.44,spot(767,68));
      } else if (set === 'kick' || set==='post'||set==='pnr'){
        const space=cornerTaken?spot(841,178):spot(662,147);
        add(.32,space);add(.411,mix(space,shot,.34));
        add(.486,drive?spot(786,side*64):shot);
      }
      else add(.352,mix(initial,shot,.77));
      if(reverse && !foul){
        // Cross under the backboard before planting for the reverse.
        // The baseline stays clear of the defender on the near hip.
        add(.491,spot(846,-38));
        add(.52,spot(898,-5));
      }else if (drive) {
        add(.497,spot(reset?858:entry.secondChance?840:set==='baseline'?858:805,side*(reset?18:set==='baseline'?76:43)));
      }
      const stopAt = foul ? .52 : reverse ? .542 : drive ? release : .516;
      add(stopAt,shot,foul ? .555 : type === 'dunk' && freeThrows ? .788 : .668);
    } else if (id === creator) {
      if (fast || entry.secondChance) {
        add(.33,spot(entry.secondChance ? 756 : 611,-68));
        add(.435,spot(744,-57));
        add(.56,spot(790,-126));
      } else if(id===postPlayer){
        add(.311,spot(704,95));add(.365,spot(776,81));
        add(.428,spot(811,46));add(.526,spot(767,-59));add(.624,target);
      } else if(set==='kick'){
        // The low man has to tag the paint before the kick to the wing.
        add(.305,spot(608,-74));add(.377,spot(685,-36));add(.427,spot(781,-14));
        add(.503,spot(749,-96));add(.591,target);
      } else if(screener===shooter||set==='pnr'){
        add(.31,spot(592,71));add(.354,{x:screen.x-51,y:screen.y+sign*8});
        add(.388,{x:screen.x-16,y:screen.y-sign*47});
        add(.427,spot(711,-39));add(.493,spot(733,-98));add(.565,target);
      } else if(set==='horns'){
        add(.308,spot(619,0));add(.374,spot(694,-42));
        add(.427,spot(774,-21));add(.50,spot(727,-101));add(.58,target);
      } else {
        add(.305,spot(626,-47));
        add(.382,spot(628,-5));
        // Turn the corner, deliver the pass and fill the empty slot
        // behind the action. Leave the roller a clear line to the rim.
        add(.427,spot(675,-37));
        add(.493,spot(690,-99));
        add(.559,target);
      }
    } else if (id === screener) {
      // Enter from the far shoulder so the guard's route to the pick
      // remains clear while the screener sets both feet.
      add(.266,offScreen ? spot(733,72) : set==='horns'?spot(691,-104):spot(636,115));
      add(.329,screen,screenEnd+.01);
      add(.488,set==='pop'?mix(screen,target,.64):offScreen?spot(823,38):spot(761,27));
      add(.565,target);
    } else if (id === big && set === 'handoff') {
      add(.315,spot(665,41)); add(.367,spot(675,20),.394); add(.557,target);
    } else {
      const strong = id===cutter;
      const weak = id===other[0];
      const wing = strong ? spot(675,149) : weak ? spot(761,-169) : spot(698,-105);
      const clears = offScreen || set==='backdoor' || set==='giveGo' || cornerTaken;
      const receive = strong && clears ? spot(609,120) : wing;
      if (returnPass?.from===id) {
        // Meet the swing pass with a hop stop. Don't drag the catch
        // through a second dribble before immediately returning the ball.
        add(.315,receive,returnPass.start);
      } else if (id===handler) {
        add(.29,spot(591,12));
        add(.37,receive);
      } else if (!entry.secondChance) {
        add(.306,wing);
      }
      if (entry.secondChance || fast) {
        // Fan out directly from a rebound or outlet. The trailer takes
        // the high slot while the wings stretch the baseline.
        add(.45,mix(r.keys[r.keys.length-1],target,.82));
      } else if (strong) {
        if (clears) {
          // Replace the baseline cutter after he has cleared the wing.
          add(.402,spot(619,166));
          add(.472,cornerTaken ? spot(611,108) : spot(736,192));
        } else if (drive || set==='post') {
          add(.42,spot(807,178));
          add(.49,spot(829,192));
        } else {
          // A decoy dive draws the low defender inside before flaring back out.
          add(.411,spot(793,82));
          add(.471,spot(840,112));
        }
      } else if (weak) {
        // Start to lift as the ball swings, then drift along the baseline
        // to give the driver a passing angle beyond the help defender.
        add(.396,spot(809,-185));
        add(.453,spot(768,-170));
      } else if (id===big || set==='pop') {
        add(.419,spot(781,-111)); add(.49,spot(847,-85));
      } else {
        add(.41,spot(606,-107)); add(.482,spot(626,-167));
      }
      add(.536+.007*((salt+i)%4),target);
    }
  };
}
