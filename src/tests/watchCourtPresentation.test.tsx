// @vitest-environment jsdom
import {it,expect,afterEach} from 'vitest';
import {render,cleanup} from '@testing-library/react';
import {WatchCourt} from '../components/WatchCourt';
import {generateFullLeague} from '../simulation/leagueGenerator';
import type {CourtFrame,CourtActor} from '../simulation/courtMotion';
import {TeamIdentityProvider} from '../visuals/TeamIdentityContext';
afterEach(cleanup);
const actor=(id:string,x:number,y:number):CourtActor=>({id,teamId:'GSW',x,y,jump:0,stride:1,pose:'dribble',facing:1,vx:80,vy:0,gait:'run',cycle:.3});
const frame:CourtFrame={players:[actor('Stephen Curry',500,310),actor('Klay Thompson',510,311)],ball:{x:512,y:307,z:20,spin:0},carrier:'Stephen Curry',phase:'Work the ball',hoop:{x:900,y:310},attackRight:true,net:0,offenseTeamId:'GSW'};

it('prints the ending year on championship banners made from older saves', () => {
  const { league } = generateFullLeague(7, 4, 8, 10, '1999-00', { priorSeasons: false });
  const [home, away] = league.teams;
  const { container } = render(<TeamIdentityProvider teams={league.teams} currentChampion={home.teamId} season={league.season}>
    <WatchCourt frame={frame} home={home} away={away} rosters={[]} />
  </TeamIdentityProvider>);
  expect(container.querySelector('[data-testid="championship-rafters"]')?.textContent).toBe('CHAMPION2000');
});
it('keeps shadows below the scene, the carried ball in front of its player, and a single contextual label above it',()=>{
 const {container}=render(<WatchCourt frame={frame} home={{teamId:'GSW',name:'Golden State'}} away={{teamId:'CLE',name:'Cleveland'}} rosters={[]}/>);
 expect(container.querySelectorAll('.court-player')).toHaveLength(2);
 expect(container.querySelectorAll('[data-testid="player-ground"]')).toHaveLength(2);
 const layers=[...container.querySelectorAll('[data-depth-layer]')].map(n=>n.getAttribute('data-depth-layer'));
 expect(layers.indexOf('ball')).toBeGreaterThan(layers.indexOf('Stephen Curry'));
 expect(layers.indexOf('ball')).toBeLessThan(layers.indexOf('Klay Thompson'));
 const labels=[...container.querySelectorAll('.court-player-label')];expect(labels).toHaveLength(1);
 expect(labels[0].textContent).toBe('CURRY');
 expect(container.querySelectorAll('[data-testid="ball-handler"]')).toHaveLength(1);
 expect(container.querySelector('.court-player')?.getAttribute('data-view')).toBe('frontRight');
});
it('makes extra ball trails opt-in and keeps contact cues small',()=>{
 const flight={...frame,flightTrail:[{x:510,y:307,z:20,spin:0}],carrier:undefined};
 const props={frame:flight,home:{teamId:'GSW',name:'Golden State'},away:{teamId:'CLE',name:'Cleveland'},rosters:[]};
 const {container,rerender}=render(<WatchCourt {...props}/>);
 expect(container.querySelectorAll('.court-ball-trail')).toHaveLength(0);
 rerender(<WatchCourt {...props} trail/>);
 expect(container.querySelectorAll('.court-ball-trail')).toHaveLength(1);
 expect(container.querySelectorAll('[data-testid="ball-shadow"]')).toHaveLength(1);
});
