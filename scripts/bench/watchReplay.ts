/** Bundle like engineBench.ts. Time the reusable replay sampler independently
 * of React, video encoding and window size. Use one seeded game for both paths. */
import { buildDemoTeam } from '../../src/simulation/presets/samplePlayers';
import { DEFAULT_GAME_SETTINGS } from '../../src/simulation/types';
import { simulateGame } from '../../src/simulation/engine/game';
import { courtBallAt, courtFrame } from '../../src/simulation/courtMotion';
import { courtProfiles } from '../../src/simulation/courtProfiles';
import { sampleSegment, watchTimeline } from '../../src/visuals/watchTimeline';

const home=buildDemoTeam('H','Home'),away=buildDemoTeam('A','Away');
const profiles=courtProfiles([...home.seasons,...away.seasons]);
const game=simulateGame({home,away,settings:{...DEFAULT_GAME_SETTINGS,seed:44,injuriesEnabled:false}});
const log=game.possessionLog,timeline=watchTimeline(log);
const setup:number[]=[], samples:number[]=[], legacyTrails:number[]=[], trails:number[]=[];
const median=(times:number[])=>times.sort((a,b)=>a-b)[Math.floor(times.length/2)];
const frames=120;
let checksum=0;

for(let i=1;i<=100;i++){
  const frame=(t:number)=>courtFrame(log[i],t,'H','A',4,log[i-1],profiles);
  const ball=(t:number)=>courtBallAt(log[i],t,'H','A',4,log[i-1],profiles);
  const times=Array.from({length:frames},(_,n)=>sampleSegment(timeline[i],n/frames).progress);
  const start=performance.now();
  frame(0);
  const ready=performance.now();
  for(const t of times)checksum+=frame(t).ball.z;
  const sampled=performance.now();
  if(i>10){
    setup.push(ready-start);
    samples.push((sampled-ready)/frames);
  }
  // The old trail cast all ten players four times and displayed only three
  // balls. Alternate order so neither measurement always pays the GC cost.
  for(const full of [i%2===0,i%2!==0]){
    const before=performance.now();
    for(const time of times)for(let k=1;k<=(full?4:3);k++){
      const t=time-k*.012;
      if(t>=0)checksum+=full?frame(t).ball.z:ball(t).z;
    }
    if(i>10)(full?legacyTrails:trails).push((performance.now()-before)/frames);
  }
}
if(!Number.isFinite(checksum))throw Error('Non-finite sample');
console.log('Median ms over 90 possessions after ten warmups, 120 samples per possession');
console.table({prepare:median(setup),frame:median(samples),fourFullTrailFrames:median(legacyTrails),threeBallSamples:median(trails)});
