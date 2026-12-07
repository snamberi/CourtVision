# CourtVision character previews

The Update 50 64px and 44px exports in this directory are reference sheets. To export the current game art, run the preview tools with Node dependencies and Python Pillow installed:

```sh
npx rolldown scripts/preview-player-grids.ts --platform node --file node_modules/.cache/player-grids.mjs --log-level silent
node node_modules/.cache/player-grids.mjs node_modules/.cache/player-grids.json
python3 scripts/render-player-previews.py node_modules/.cache/player-grids.json docs/previews
```

The PNGs and GIF use the grids from the real player, avatar, and action renderers. The native output uses binary alpha and one PNG pixel per source cell. Any enlargement uses nearest-neighbor sampling at an integer scale.

The Update 51 player art is authored on a 32×32 grid in `src/visuals/pixelPlayer.ts`. Each square cell spans three court units at render time. The Closet uses a padded 36×36 grid for clothing and effects, and `actionSprites.ts` uses a padded 54×54 grid for motion. One three-quarter sprite faces either side, and jersey numbers keep their direction.
