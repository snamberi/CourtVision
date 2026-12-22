import {describe,it,expect} from 'vitest';
import {courtView,presentAthlete,reachBall,labelOffsets,ballHeight,RIM_HEIGHT,fitRimContact,chibiView,CHIBI_RATIO,RIM_GRIP} from '../visuals/courtPresentation';
import {ANIMATIONS,actionSprite,mirrorPose,rasterizePoseGrid,ORIGIN_X,ORIGIN_Y,unprojectRigPoint,upperHand,type CourtView} from '../visuals/actionSprites';
import {chibiUpperHand} from '../visuals/chibiSprite';
import { PLAYER_SHOULDER_Y } from '../visuals/pixelPlayer';
import {playerTraits} from '../visuals/playerSprite';
import type {CourtActor} from '../simulation/courtMotion';
const actor:CourtActor={id:'Stephen Curry',teamId:'GSW',x:500,y:310,jump:0,stride:1,pose:'run',facing:1,vx:100,vy:0,cycle:.3,gait:'run'};
const hoop={x:900,y:310},ball={x:512,y:307,z:23,spin:0};
describe('court presentation',()=>{
 it('reuses the kit across eight independently cached court directions',()=>{
  const expected:CourtView[]=['right','frontRight','front','frontLeft','left','backLeft','back','backRight'];
  const sprites=new Set<string>();
  for(let i=0;i<8;i++){
   const view=courtView(Math.cos(i*Math.PI/4)*100,Math.sin(i*Math.PI/4)*100);
   expect(view).toBe(expected[i]);
   const facing = view.toLowerCase().endsWith('left') ? -1 : 1;
   const look={playerId:actor.id,primary:'#1d428a',secondary:'#ffc72c',jerseyNumber:30};
   const paths=actionSprite('view-test',ANIMATIONS.run[0],look,facing,view);
   expect(actionSprite('view-test',ANIMATIONS.run[0],look,facing,view)).toBe(paths);
   expect(paths.some(p=>p.fill==='#1d428a')).toBe(true);sprites.add(JSON.stringify(paths));
  }
  expect(sprites.size).toBe(8);
 });
 it('alternates left and right contacts with a flight phase and bends on braking',()=>{
  const contacts=new Set();
  for(let i=0;i<32;i++){
   const frame=presentAthlete({...actor,cycle:i/32},ball,hoop,false);
   const {plant,lF,rF}=frame.pose;
   contacts.add(plant);
   if(plant)expect((plant===1?rF:lF)[1]).toBe(49);
   else expect(Math.min(lF[1],rF[1])).toBeLessThan(47);
  }
  expect(contacts).toEqual(new Set([-1,0,1]));
  const brake=presentAthlete({...actor,momentum:-200},ball,hoop,false);
  const accelerate=presentAthlete({...actor,momentum:200},ball,hoop,false);
  expect(brake.pose.body[1]).toBeGreaterThan(accelerate.pose.body[1]);
  expect(brake.pose.lean).toBeLessThan(accelerate.pose.lean!);
 });
 it('reaches a nearby ball with bounded arms on either side and never reaches a released ball',()=>{
  const input=ANIMATIONS.catch[2];
  for(const facing of [-1,1]){
   const result=reachBall(input,[18*facing,-24],facing);
   const p=facing<0?mirrorPose(result):result;
   const hand=facing<0?p.lH:p.rH,elbow=facing<0?p.lE:p.rE;
   const shoulder=unprojectRigPoint([facing<0?38:60,PLAYER_SHOULDER_Y]);
   expect(Math.hypot(hand[0]-elbow[0],hand[1]-elbow[1])).toBeLessThan(14);
   expect(Math.hypot(elbow[0]-shoulder[0],elbow[1]-shoulder[1])).toBeLessThan(14);
  }
  expect(reachBall(input,[300,-200],1)).toEqual(input);
 });
 it('clamps dunk corrections near the rim and preserves raw actor positions',()=>{
  const a={...actor,x:870,anim:{kind:'dunk' as const,t:.55},jump:27};const before=JSON.stringify(a);
  const near=presentAthlete(a,ball,hoop,false),far=presentAthlete({...a,x:500},ball,hoop,false);
  expect(near.contact).toBeGreaterThan(.9);expect(Math.abs(near.offsetX)).toBeLessThanOrEqual(35);
  expect(far.offsetX).toBe(0);expect(JSON.stringify(a)).toBe(before);
 });
 it('anchors the shortened dunk hand to either rim on both sprite grids',()=>{
  for(const facing of [1,-1])for(const height of [72,85]){
   const rim={x:500+facing*22,y:310};
   const a={...actor,facing,anim:{kind:'dunk' as const,t:.69},jump:19};
   const v=presentAthlete(a,{...rim,z:34,spin:0},rim,false,height);
   const native=upperHand(v.pose,facing,v.view);
   const small=fitRimContact(v,'v2');
   expect(v.view).toBe(facing===1?'frontRight':'frontLeft');
   const chibi=chibiUpperHand(v.pose,chibiView(v.view),facing);
   expect(a.x+v.offsetX+native[0]*v.scale).toBeCloseTo(rim.x-facing*RIM_GRIP);
   expect(a.y-v.lift+native[1]*v.scale).toBeCloseTo(rim.y-RIM_HEIGHT);
   expect(a.x+small.offsetX+chibi[0]*v.scale*CHIBI_RATIO).toBeCloseTo(rim.x-facing*RIM_GRIP);
   expect(a.y-small.lift+chibi[1]*v.scale*CHIBI_RATIO).toBeCloseTo(rim.y-RIM_HEIGHT);
  }
 });
 it('keeps the rendered pixel hand at the carried ball at either end of the court',()=>{
  for(const facing of [-1,1]){
   const a={...actor,pose:'dribble' as const,stride:0,vx:0,facing};
   const b={x:a.x+12*facing,y:a.y,z:8,spin:0};
   const visual=presentAthlete(a,b,hoop,true);
   const grid=rasterizePoseGrid(visual.pose,{playerId:a.id,primary:'#1d428a',secondary:'#ffc72c'},visual.facing,visual.view);
   const x=Math.floor((ORIGIN_X+(b.x-a.x-visual.offsetX)/visual.scale));
   const y=Math.floor((ORIGIN_Y+(b.y-ballHeight(b.z)-a.y+visual.lift)/visual.scale));
   // A 12-cell ball should meet the palm on its upper surface.
   const near=grid.slice(y-14,y-6).flatMap(row=>row.slice(x-6,x+7));
   expect(near).toContain(playerTraits(a.id).skin);
   expect(grid[y][x]).toBeNull();
   expect(96*visual.scale).toBeGreaterThan(40);
   expect(96*visual.scale).toBeLessThan(44);
  }
 });
 it('keeps the projection continuous and label lanes separate',()=>{
  expect(ballHeight(34)).toBe(RIM_HEIGHT);
  for(const z of [3,8,15,28,34,53])expect(ballHeight(z+1)-ballHeight(z)).toBeCloseTo(1.65);
  const ps=[actor,{...actor,id:'B',x:515,y:311},{...actor,id:'C',x:490,y:308}];
  const offsets=labelOffsets(ps,actor.id);
  expect(offsets.get(actor.id)).toBe(19);
  const ys=ps.map(p=>p.y+offsets.get(p.id)!);
  for(let i=0;i<ys.length;i++)for(let j=i+1;j<ys.length;j++)expect(Math.abs(ys[i]-ys[j])).toBeGreaterThanOrEqual(12);
 });
 it('uses individual shot and celebration forms without changing the logged action',()=>{
  const a={...actor,anim:{kind:'jumper' as const,t:.5}};
  const curry=presentAthlete(a,{...ball,x:700},hoop,false);
  const kd=presentAthlete({...a,id:'Kevin Durant'},{...ball,x:700},hoop,false);
  expect(curry.pose.rH[1]).toBeGreaterThan(kd.pose.rH[1]);
  expect(a.anim.kind).toBe('jumper');
 });
});
