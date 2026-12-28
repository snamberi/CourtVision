// Run `node scripts/menu-art/generate.mjs` with ImageMagick 7 to export all menu sprites.
// Name parts after it to export only those: `node scripts/menu-art/generate.mjs page- icon-`.
// ImageMagick 6 works too: MAGICK=convert node scripts/menu-art/generate.mjs
// Drawing happens on integer grids. The encoder only packages their exact RGBA pixels.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { palettes } from './pixels.mjs';
import { poster, playNames } from './posters.mjs';
import { minigame, miniNames } from './minigames.mjs';
import { equipment, equipmentNames, chrome } from './equipment.mjs';
import { railInks, sideline } from './sidelines.mjs';
import { icon, iconNames, scene, sceneNames } from './scenes.mjs';
import { pageScene, pageSceneNames } from './pageScenes.mjs';
import { pageIcon, pageIconNames } from './pageIcons.mjs';

const out = fileURLToPath(new URL('../../src/assets/menu/', import.meta.url));

const only = process.argv.slice(2);
const magick = process.env.MAGICK || 'magick';

function write(grid, colors, path) {
  if (only.length && !only.some(part => path.includes(part))) return;
  execFileSync(magick, [
    '-size', `${grid.width}x${grid.height}`, '-depth', '8', 'rgba:-',
    '-strip', '-define', 'webp:lossless=true', '-define', 'webp:exact=true', path,
  ], { input: grid.rgba(colors) });
}

for (const [style,palette] of Object.entries(palettes)) {
  const dir = join(out,style);
  mkdirSync(dir,{recursive:true});
  for (const name of playNames) write(poster(style,name),palette,join(dir,name+'.webp'));
  for (const name of miniNames) write(minigame(style,name),palette,join(dir,'mini-'+name+'.webp'));
  for (const name of equipmentNames) write(equipment(style,name),palette,join(dir,name+'.webp'));
  const jewel = {...palette,p:'#ab73c7',v:'#724774',a:'#efc5dc'};
  for (const name of ['coin','gem','hoop']) write(chrome(style,name),jewel,join(dir,name+'.webp'));
  for (const name of sceneNames) write(scene(style,name),jewel,join(dir,name+'.webp'));
  for (const name of iconNames) write(icon(style,name),jewel,join(dir,name+'.webp'));
  write(sideline(style),railInks[style],join(dir,'sideline.webp'));
  for (const name of pageSceneNames) write(pageScene(name),palette,join(dir,'scene-'+name+'.webp'));
  for (const name of pageIconNames) write(pageIcon(name),palette,join(dir,'icon-'+name+'.webp'));
}
