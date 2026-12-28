# Simple pages

How a page should look since the relics pages were redone: a picture on top, one main thing to do, and everything else folded away. The relics pages (`src/components/relics/`) are the example to copy.

## The order on every page

1. **Banner** with pixel art: the page's name, one short line, the way back.
2. **Tabs**, when the page does more than one job (`SectionLinks`). Each tab gets its own banner picture. Three or four short tabs are better than one long page.
3. **What you have**, as small chips. Only the numbers a player needs on this tab.
4. **One main thing**: one big `button.primary`. Say what's waiting ("16 spins are waiting"). Other actions are smaller and sit under it.
5. **A few cards** for what changes daily or weekly.
6. **Folded rows** for the rest: rules, odds, history, long lists, rarely used tools. The row says what's inside now ("6 of 33 found"), and shows a badge when there's something to do in it ("2 ready").

Rules of thumb: the main button shows on the first phone screen without scrolling; a tab is about two phone screens when nothing is open; no paragraph stands outside a fold; long lists are small picture tiles that open a sheet, with the first 12 shown and "Show all"; every number is on a tab once. Nothing a player could do may disappear: it moves into a tab, a fold or a sheet.

## The parts

`src/components/page/SimplePage.tsx`, styles in `simplePage.css` (every class starts with `pg-`):

| Part | Use |
|---|---|
| `PageBanner art title line onBack` | The top of the page. Replaces `MenuHeading`. `art` is a scene name. |
| `Wallet label items` | Chips with a small picture, a number and a word. |
| `Section title note action` | A titled part with a small grey note beside the title. |
| `Folds label` + `Fold art title note ready` | The folded rows: two to a line on a wide screen, one on a phone. An open one takes the full width. What's inside is built only when it opens. Pass `open` and `onOpen` to control one from outside. |
| `PageArt name className` | Any picture from the menu art, in the menu design the player chose. |
| `.pg-card`, `.pg-text`, `.pg-foot` | A plain card, small grey text, the page's end. |

The page's root is `<div className="extras-room my-page">` inside `MenuScreen`, which gives it the menu width. Drop `<PageJumps />` (it takes 200 px on a wide screen and a short page doesn't need it) and put `<PagePins />` in a `.pg-foot`, so pinning a page still works.

Buttons: `primary` for the one main button, `arena-gold` to buy or confirm, `arena-secondary` for the rest, `arena-text-link` for "Change" or "See all".

Colours come from the `--menu-*` tokens, so every look and light mode work. Don't write a colour of your own unless it carries meaning (a rarity, green for good).

## The art

Scenes and icons are drawn in code: `scripts/menu-art/scenes.mjs`. One drawing works for all three menu designs (Fieldhouse, Blacktop, Pocket GM), because the letters are colours from `palettes` in `pixels.mjs`.

- **Banner scenes** are 120 x 44 pixels (`page-...`). Put what matters in the right 80 columns: the left fades out under the title. Draw the wall and floor with `wall(g, style, floor)`, then build from the stamps in `stamps.mjs`.
- **Row icons** are 20 x 20 (`icon-...`). The pictures in `equipment.mjs` (`chest`, `gifts`, `achievements`, `collection`, `credits`, `almanac`, `settings`, `podium`) and `coin` and `gem` work too.
- Add the name to `sceneNames` or `iconNames`, then export: `node scripts/menu-art/generate.mjs page- icon-` (ImageMagick 7, or `MAGICK=convert` in front for version 6). A scene is about 0.6 KB and an icon about 0.15 KB.
- No NBA or team logos, no real people, no known characters.

## Things to buy

`ShopItem` and `Price` in `src/components/relics/shopParts.tsx` make a shop card with a picture, a name, a few words and its price button. Put new things in `RelicShop.tsx`: a new `ShopItem` in the Spins section, or a `Section` of its own under Today's deals.
