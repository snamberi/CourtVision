/** Exports the game's integer color grids. See docs/previews/README.md for the PNG/GIF workflow. */
import { writeFileSync } from 'node:fs';
import { buildPlayerGrid, outlineGrid } from '../src/visuals/playerSprite';
import { rasterizePoseGrid, POSES, ANIMATIONS, pickFrame, type CourtView } from '../src/visuals/actionSprites';
import { buildAvatarGrid } from '../src/visuals/avatarSprite';
import { DEFAULT_AVATAR, OUTFITS } from '../src/profile/avatar';
import type { Appearance } from '../src/visuals/playerSprite';
const ids=['Reference guard','Stephen Curry','LeBron James','Giannis Antetokounmpo','Nikola Jokic','Allen Iverson'];
const kits=[['#096459','#fbe1af'],['#1d428a','#ffc72c'],['#fdb927','#552583'],['#00471b','#eee1c6'],['#0e2240','#fec524'],['#cc1539','#f4f4f4']];
const reference: Appearance = { skinHex: '#a65b31', hairHex: '#21151a', hairStyle: 'twists', hatStyle: 'none', beardStyle: 'none', expression: 'neutral', eyeStyle: 'steady' };
const look=(i:number)=>({playerId:ids[i],primary:kits[i][0],secondary:kits[i][1],jerseyNumber:[7,30,23,34,15,3][i],
  ...(i===0?{appearance:reference,jerseyLabel:'07'}:{})});
const views: CourtView[]=['right','left'];
const animations=Array.from({length:8},(_,i)=>{
 const t=i/8,run=pickFrame({pose:'run',moving:true,carrier:false,ballZ:20,cycle:t,gait:'run'}),dribble=pickFrame({pose:'dribble',moving:true,carrier:true,ballZ:[24,18,10,4,10,18,24,27][i],cycle:t});
 return {run:rasterizePoseGrid(run.pose,look(0)),dribble:rasterizePoseGrid(dribble.pose,look(0)),
  shoot:rasterizePoseGrid(ANIMATIONS.jumper[Math.min(5,Math.floor(i*6/8))],look(0)),dunk:rasterizePoseGrid(ANIMATIONS.dunk[Math.min(5,Math.floor(i*6/8))],look(1)),
  defense:rasterizePoseGrid(ANIMATIONS.slide[Math.min(5,Math.floor(i*6/8))],look(2))};
});
writeFileSync(process.argv[2]??'player-grids.json',JSON.stringify({
 players:ids.map((name,i)=>({name,grid:outlineGrid(buildPlayerGrid(look(i)))})),
 views:views.map(view=>({name:view,grid:rasterizePoseGrid(POSES.STAND,look(0),view==='left'?-1:1)})),animations,
 cosmetics:['jersey','hoodie','royal','wizard','santa','sovereign'].map(kind=>({name:kind,grid:buildAvatarGrid({look:{...DEFAULT_AVATAR,outfit:OUTFITS.find(o=>o.kind===kind)!.id}}).grid})),
}));
