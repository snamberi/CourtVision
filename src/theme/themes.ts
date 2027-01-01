import { skinForMode, nativeLookMode, type LookMode } from './skins';
import { hasOwnerAccess } from '../profile/ownerAccess';
import { PALETTE } from './palette.gen';
import { roadLevel } from '../profile/cosmetics';
import { trophyNeed } from '../profile/trophyRoad';
import { seasonTier, seasonRule } from '../retention/season';
import { shopOwned } from '../relics/shopOwned';
import { eventPieceHidden } from '../retention/holiday';

/*
 * App themes. Every colour in the stylesheets is a variable named by its role and original value
 * (--c-bg-13213a, --c-fg-f3f6fb…; see scripts/theme-palette.mjs), falling back to that value, so the original look
 * needs nothing. A theme maps each of those colours to its own palette:
 *
 *  - Neutral colours (the navy surfaces, lines and cream text) follow the theme's ramp for that role, by lightness,
 *    so panels stay panels and dim text stays dim, whatever the theme's colours are.
 *  - Accents (orange, gold, green, red, blue, purple) become the theme's colour for that family, keeping meaning:
 *    green is still good, red still bad, the orange action colour becomes the theme's action colour.
 *  - Alpha is kept, so glows and overlays keep their strength.
 *
 * The picked theme is kept in this browser (cv-theme) and applied before the first render.
 */

export const STARTER_THEME_IDS = ['original', 'cartridge', 'prodark'] as const;

export type ThemeId = typeof STARTER_THEME_IDS[number]
  // Unlocked on the Level Road (LEVEL_ROAD in profile/cosmetics.ts, reward kind 'look').
  | 'hardwood' | 'blacktop' | 'broadcast' | 'neongrid' | 'championship'
  // Unlocked on the Trophy Road (profile/trophyRoad.ts).
  | 'aurora' | 'immortal'
  // The game owner's (hidden from everyone else).
  | 'sovereign'
  // Season Pass looks (retention/season.ts).
  | 'glitch' | 'frozen' | 'inferno'
  // Bought in the Relic Shop (relics/weeklyLooks.ts).
  | 'rosegold' | 'deepsea' | 'claycourt'
  // Holiday event looks (retention/holidayShop.ts).
  | 'haunted' | 'winterland';
type Family = 'red' | 'orange' | 'gold' | 'green' | 'blue' | 'purple';
type Stop = [number, string];
type Role = 'bg' | 'fg' | 'border' | 'shadow' | 'any';

export interface ThemeSpec {
  id: ThemeId;
  name: string;
  blurb: string;
  /** Light themes flip the colour scheme for form controls and scrollbars. */
  light?: boolean;
  /** Neutral colours by role: original lightness (0 black … 1 white) → this theme's colour. */
  ramps?: Record<'bg' | 'fg' | 'border', Stop[]>;
  shadow?: string;
  /** Accent families as surfaces and lines, as text, and for tokens used both ways. */
  accent?: Record<Family, string>;
  accentText?: Record<Family, string>;
  accentAny?: Record<Family, string>;
  fonts?: Partial<Record<'display' | 'pixel' | 'body' | 'mono' | 'vt', string>>;
  /** Loads the theme's web fonts (bundled, so they work offline). */
  /** The -ext files hold č, š, ş, ū and the like: load one for every weight, or those letters come out in another font. */
  loadFonts?: () => Promise<unknown>;
  /** Game Owner only (profile/ownerAccess.ts): hidden from everyone else. */
  staff?: boolean;
  /** Opened at a Season Pass tier (retention/season.ts). */
  season?: { season: string; tier: number };
  /** Bought in a holiday event shop: its key in the relic save's cosmetics. */
  shop?: string;
  /** Colours for the picker's preview card. */
  preview: { bg: string; panel: string; line: string; text: string; dim: string; accent: string; onAccent: string; hi: string; display: string; body: string };
}

const ORIGINAL_PREVIEW = { bg: '#060a12', panel: '#13213a', line: '#2f4666', text: '#f3f6fb', dim: '#b6c4d6', accent: '#ff9a3a', onAccent: '#0b1018', hi: '#ffd166', display: "'Oswald', sans-serif", body: "'Inter', sans-serif" };

export const THEMES: ThemeSpec[] = [
  { id: 'original', name: 'Court Vision', blurb: 'The original: arena navy, orange and pixel shadows.', preview: ORIGINAL_PREVIEW },
  {
    id: 'cartridge', name: 'Cartridge', blurb: 'The light theme: grey plastic, black outlines, red light.', light: true,
    ramps: {
      bg: [[0, '#bdbdbd'], [0.06, '#c8c8c8'], [0.11, '#ffffff'], [0.2, '#f3f3f3'], [0.3, '#e5e5e5'], [0.5, '#a3a3a3'], [0.75, '#2a2a2a'], [1, '#111111']],
      fg: [[0, '#ffffff'], [0.25, '#ffffff'], [0.4, '#6b6b6b'], [0.7, '#555555'], [0.85, '#3a3a3a'], [0.93, '#161616'], [1, '#111111']],
      border: [[0, '#111111'], [0.15, '#111111'], [0.24, '#c4c4c4'], [0.34, '#aaaaaa'], [0.45, '#5e5e5e'], [0.55, '#111111'], [1, '#111111']],
    },
    shadow: '#111111',
    accent: { red: '#b3261e', orange: '#e40521', gold: '#e0a100', green: '#15913f', blue: '#1d5fd1', purple: '#7b3fe4' },
    accentText: { red: '#b3261e', orange: '#c4001a', gold: '#8a5a00', green: '#0f7a36', blue: '#1a4fb8', purple: '#6a2fd0' },
    accentAny: { red: '#b3261e', orange: '#d0021b', gold: '#9a6700', green: '#12813a', blue: '#1a4fb8', purple: '#6a2fd0' },
    fonts: { display: "'Pixelify Sans', 'Oswald', sans-serif", pixel: "'Press Start 2P', monospace", vt: "'Pixelify Sans', monospace" },
    loadFonts: () => Promise.all([import('@fontsource/pixelify-sans/latin-500.css'), import('@fontsource/pixelify-sans/latin-700.css'), import('@fontsource/pixelify-sans/latin-ext-500.css'), import('@fontsource/pixelify-sans/latin-ext-700.css')]),
    preview: { bg: '#c8c8c8', panel: '#ffffff', line: '#111111', text: '#111111', dim: '#555555', accent: '#e40521', onAccent: '#ffffff', hi: '#c4001a', display: "'Pixelify Sans', sans-serif", body: "'Inter', sans-serif" },
  },
  {
    id: 'prodark', name: 'Pro Dark', blurb: 'Quiet charcoal, thin lines, orange only where it counts.',
    ramps: {
      bg: [[0, '#0b0d10'], [0.06, '#0d0f12'], [0.15, '#14171c'], [0.2, '#191c22'], [0.27, '#20242b'], [0.4, '#2b3039'], [0.7, '#9aa1ab'], [1, '#e6e8eb']],
      fg: [[0, '#0d0f12'], [0.25, '#14171c'], [0.4, '#5c636e'], [0.7, '#8b919c'], [0.8, '#a3a9b3'], [0.92, '#e6e8eb'], [1, '#f2f3f5']],
      border: [[0, '#050608'], [0.15, '#0a0c0f'], [0.29, '#262a32'], [0.43, '#343a44'], [0.56, '#454c58'], [1, '#c9ced6']],
    },
    shadow: '#00000000',
    accent: { red: '#e5534b', orange: '#f47b20', gold: '#e8b04a', green: '#46c28a', blue: '#5b9cf5', purple: '#a07cf0' },
    accentText: { red: '#f06b63', orange: '#ff9a4d', gold: '#f0c060', green: '#5fd39d', blue: '#79aff8', purple: '#b597f5' },
    fonts: { display: "'IBM Plex Sans', 'Inter', sans-serif", pixel: "'Press Start 2P', monospace", body: "'IBM Plex Sans', 'Inter', sans-serif", vt: "'IBM Plex Sans', 'Inter', sans-serif" },
    loadFonts: () => Promise.all([import('@fontsource/ibm-plex-sans/latin-400.css'), import('@fontsource/ibm-plex-sans/latin-600.css'), import('@fontsource/ibm-plex-sans/latin-ext-400.css'), import('@fontsource/ibm-plex-sans/latin-ext-600.css')]),
    preview: { bg: '#0d0f12', panel: '#14171c', line: '#262a32', text: '#e6e8eb', dim: '#8b919c', accent: '#f47b20', onAccent: '#140800', hi: '#f0c060', display: "'IBM Plex Sans', sans-serif", body: "'IBM Plex Sans', sans-serif" },
  },
];

/** Ramps for a light look: a coloured floor, pale panels, dark text; lines by strength. */
function lightRamps(c: { floor: string; panel: string; panel2: string; panel3: string; mid: string; text: string; dim: string; line: string; lineMid: string; lineStrong: string; onAccent?: string }): ThemeSpec['ramps'] {
  const on = c.onAccent ?? '#ffffff';
  return {
    bg: [[0, c.floor], [0.06, c.floor], [0.11, c.panel], [0.2, c.panel2], [0.3, c.panel3], [0.5, c.mid], [0.75, c.dim], [1, c.text]],
    fg: [[0, on], [0.25, on], [0.4, c.dim], [0.7, c.dim], [0.85, c.dim], [0.93, c.text], [1, c.text]],
    border: [[0, c.lineStrong], [0.15, c.lineStrong], [0.24, c.line], [0.34, c.line], [0.45, c.lineMid], [0.55, c.lineStrong], [1, c.lineStrong]],
  };
}
/** Ramps for a dark look: a floor, three panel shades, lines, dim and bright text. */
function darkRamps(c: { floor: string; panel: string; panel2: string; panel3: string; raised: string; line: string; lineMid: string; lineStrong: string; dim: string; text: string; bright: string; ink: string }): ThemeSpec['ramps'] {
  return {
    bg: [[0, c.floor], [0.06, c.floor], [0.15, c.panel], [0.2, c.panel2], [0.27, c.panel3], [0.4, c.raised], [0.7, c.lineStrong], [1, c.text]],
    fg: [[0, c.ink], [0.25, c.ink], [0.4, c.lineStrong], [0.7, c.dim], [0.8, c.dim], [0.92, c.text], [1, c.bright]],
    border: [[0, '#000000'], [0.15, c.floor], [0.29, c.line], [0.43, c.lineMid], [0.56, c.lineStrong], [1, c.bright]],
  };
}
const fontsOf = (...loads: (() => Promise<unknown>)[]) => () => Promise.all(loads.map(l => l()));

THEMES.push(
  {
    id: 'hardwood', name: 'Hardwood', blurb: 'Warm maple floorboards, painted lines and key-blue actions.', light: true,
    ramps: lightRamps({ floor: '#dcb485', panel: '#fbf3e6', panel2: '#f5e8d3', panel3: '#ecd9bb', mid: '#b08a5c', text: '#2b1a10', dim: '#5a3f2a', line: '#dcc6a4', lineMid: '#a88660', lineStrong: '#4a3120' }),
    shadow: '#5b3517',
    accent: { red: '#b3261e', orange: '#1f5fbf', gold: '#b27a00', green: '#1f7a3a', blue: '#1f5fbf', purple: '#6b3fa0' },
    accentText: { red: '#9e1f18', orange: '#194f9e', gold: '#7a5200', green: '#17602d', blue: '#194f9e', purple: '#5a3288' },
    accentAny: { red: '#9e1f18', orange: '#194f9e', gold: '#7a5200', green: '#17602d', blue: '#194f9e', purple: '#5a3288' },
    fonts: { display: "'Anton', 'Oswald', sans-serif", pixel: "'Anton', sans-serif", vt: "'Anton', sans-serif" },
    loadFonts: fontsOf(() => import('@fontsource/anton/latin-400.css'), () => import('@fontsource/anton/latin-ext-400.css')),
    preview: { bg: '#dcb485', panel: '#fbf3e6', line: '#4a3120', text: '#2b1a10', dim: '#5a3f2a', accent: '#1f5fbf', onAccent: '#ffffff', hi: '#9e1f18', display: "'Anton', sans-serif", body: "'Inter', sans-serif" },
  },
  {
    id: 'blacktop', name: 'Blacktop', blurb: 'Streetball asphalt, chalk lines and spray-paint orange.',
    ramps: darkRamps({ floor: '#1c1e21', panel: '#26292d', panel2: '#2c2f34', panel3: '#34373c', raised: '#3f4248', line: '#45484e', lineMid: '#6b6f75', lineStrong: '#9a9d98', dim: '#bdbdb4', text: '#f1f1ec', bright: '#ffffff', ink: '#1a0b00' }),
    shadow: '#000000',
    accent: { red: '#ff5a52', orange: '#ff6a00', gold: '#ffd400', green: '#7bd88f', blue: '#5cc8ff', purple: '#c9a2ff' },
    // Permanent Marker has no č, š, ş or ū either.
    fonts: { display: "'Permanent Marker', 'Inter', sans-serif", pixel: "'Permanent Marker', 'Inter', sans-serif", vt: "'Permanent Marker', 'Inter', sans-serif" },
    loadFonts: fontsOf(() => import('@fontsource/permanent-marker/latin-400.css')),
    preview: { bg: '#1c1e21', panel: '#26292d', line: '#9a9d98', text: '#f1f1ec', dim: '#bdbdb4', accent: '#ff6a00', onAccent: '#1a0b00', hi: '#ffd400', display: "'Permanent Marker', cursive", body: "'Inter', sans-serif" },
  },
  {
    id: 'broadcast', name: '90s Broadcast', blurb: 'Friday-night TV: glossy blue bars and gold lettering.',
    ramps: darkRamps({ floor: '#050f3d', panel: '#0c2470', panel2: '#102b80', panel3: '#16338f', raised: '#1d3fa6', line: '#2a4fb8', lineMid: '#4a74d6', lineStrong: '#8fb0ff', dim: '#c6d4ff', text: '#ffffff', bright: '#ffffff', ink: '#0b1a4f' }),
    shadow: '#020824',
    accent: { red: '#ff5a5a', orange: '#f9c80e', gold: '#ffe066', green: '#5dfc8d', blue: '#6cc6ff', purple: '#d09bff' },
    fonts: { display: "'Teko', 'Oswald', sans-serif", pixel: "'Teko', sans-serif", vt: "'Teko', sans-serif" },
    loadFonts: fontsOf(() => import('@fontsource/teko/latin-500.css'), () => import('@fontsource/teko/latin-600.css'), () => import('@fontsource/teko/latin-ext-500.css'), () => import('@fontsource/teko/latin-ext-600.css')),
    preview: { bg: '#050f3d', panel: '#0c2470', line: '#4a74d6', text: '#ffffff', dim: '#c6d4ff', accent: '#f9c80e', onAccent: '#0b1a4f', hi: '#f9c80e', display: "'Teko', sans-serif", body: "'Inter', sans-serif" },
  },
  {
    id: 'neongrid', name: 'Neon Grid', blurb: 'Synthwave night: pink grid, sunset glow, cyan lights.',
    ramps: darkRamps({ floor: '#0d0221', panel: '#170536', panel2: '#1d0744', panel3: '#250a55', raised: '#300e6b', line: '#3d1466', lineMid: '#6a2aa6', lineStrong: '#b06ee0', dim: '#d8bff2', text: '#fdf2ff', bright: '#ffffff', ink: '#0d0221' }),
    shadow: '#05000f',
    accent: { red: '#ff3d7f', orange: '#00f0ff', gold: '#ffe46b', green: '#5dffb0', blue: '#4da3ff', purple: '#ff2ec4' },
    accentText: { red: '#ff5c93', orange: '#5ff6ff', gold: '#ffe46b', green: '#5dffb0', blue: '#7dbbff', purple: '#ff6ad6' },
    // Orbitron has no č, š, ş or ū: Inter is the closest in width and height for those letters.
    fonts: { display: "'Orbitron', 'Inter', sans-serif", pixel: "'Orbitron', 'Inter', sans-serif", vt: "'Orbitron', 'Inter', sans-serif" },
    loadFonts: fontsOf(() => import('@fontsource/orbitron/latin-600.css'), () => import('@fontsource/orbitron/latin-700.css')),
    preview: { bg: '#0d0221', panel: '#170536', line: '#b06ee0', text: '#fdf2ff', dim: '#d8bff2', accent: '#00f0ff', onAccent: '#0d0221', hi: '#ff5c93', display: "'Orbitron', sans-serif", body: "'Inter', sans-serif" },
  },
  {
    id: 'championship', name: 'Championship', blurb: 'Black and gold, engraved like a trophy. The last reward.',
    ramps: darkRamps({ floor: '#0a0a0b', panel: '#141311', panel2: '#191815', panel3: '#211f1a', raised: '#2a2720', line: '#3a3222', lineMid: '#6e5a2a', lineStrong: '#b8964a', dim: '#c4b595', text: '#f5ecd5', bright: '#fff8e4', ink: '#1a1405' }),
    shadow: '#000000',
    accent: { red: '#e5675a', orange: '#d4af37', gold: '#f0d27a', green: '#7ccf8f', blue: '#8fb8e8', purple: '#c9a0e8' },
    fonts: { display: "'Cinzel', 'Oswald', serif", pixel: "'Cinzel', serif", vt: "'Cinzel', serif" },
    loadFonts: fontsOf(() => import('@fontsource/cinzel/latin-600.css'), () => import('@fontsource/cinzel/latin-700.css'), () => import('@fontsource/cinzel/latin-ext-600.css'), () => import('@fontsource/cinzel/latin-ext-700.css')),
    preview: { bg: '#0a0a0b', panel: '#141311', line: '#6e5a2a', text: '#f5ecd5', dim: '#c4b595', accent: '#d4af37', onAccent: '#1a1405', hi: '#f0d27a', display: "'Cinzel', serif", body: "'Inter', sans-serif" },
  },
  // ---- The Trophy Road looks (each has a moving backdrop in themes.css) ----
  {
    id: 'aurora', name: 'Aurora', blurb: 'Northern lights: green and violet curtains drifting over a polar night.',
    ramps: darkRamps({ floor: '#04121a', panel: '#0a1f2b', panel2: '#0d2634', panel3: '#112e3e', raised: '#15384b', line: '#1d4a5c', lineMid: '#2f7a86', lineStrong: '#6fd6c2', dim: '#bfe8e0', text: '#effffb', bright: '#ffffff', ink: '#04121a' }),
    shadow: '#010609',
    accent: { red: '#ff6b9a', orange: '#6fffb0', gold: '#e8ff8a', green: '#6fffb0', blue: '#6fd3ff', purple: '#c79bff' },
    preview: { bg: '#04121a', panel: '#0a1f2b', line: '#2f7a86', text: '#effffb', dim: '#bfe8e0', accent: '#6fffb0', onAccent: '#04121a', hi: '#c79bff', display: "'Oswald', sans-serif", body: "'Inter', sans-serif" },
  },
  {
    id: 'immortal', name: 'Immortal', blurb: 'The final reward: a living rainbow edge around a night-black arena.',
    ramps: darkRamps({ floor: '#07070c', panel: '#101018', panel2: '#14141f', panel3: '#191926', raised: '#20202f', line: '#2c2c40', lineMid: '#55557a', lineStrong: '#c8c8ff', dim: '#d8d8ee', text: '#ffffff', bright: '#ffffff', ink: '#07070c' }),
    shadow: '#000000',
    accent: { red: '#ff4d6a', orange: '#ffb347', gold: '#ffe066', green: '#6fffb0', blue: '#6fd3ff', purple: '#d38cff' },
    fonts: { display: "'Bungee', 'Oswald', sans-serif", pixel: "'Bungee', sans-serif" },
    loadFonts: fontsOf(() => import('@fontsource/bungee/latin-400.css'), () => import('@fontsource/bungee/latin-ext-400.css')),
    preview: { bg: '#07070c', panel: '#101018', line: '#55557a', text: '#ffffff', dim: '#d8d8ee', accent: '#ffb347', onAccent: '#07070c', hi: '#6fd3ff', display: "'Bungee', sans-serif", body: "'Inter', sans-serif" },
  },
  {
    id: 'sovereign', name: 'Celestial Sovereign', blurb: 'Deep space, blue fire and royal gold. Game Owner only.', staff: true,
    ramps: darkRamps({ floor: '#03061a', panel: '#071033', panel2: '#0a1640', panel3: '#0e1c4e', raised: '#13245e', line: '#1c3480', lineMid: '#3a62d8', lineStrong: '#9fe7ff', dim: '#c4d6ff', text: '#f4f8ff', bright: '#ffffff', ink: '#03061a' }),
    shadow: '#01030d',
    accent: { red: '#ff5c7a', orange: '#ffd166', gold: '#ffd166', green: '#6fffb0', blue: '#6fd3ff', purple: '#9f8cff' },
    fonts: { display: "'Cinzel', 'Oswald', serif", pixel: "'Cinzel', serif", vt: "'Cinzel', serif" },
    loadFonts: fontsOf(() => import('@fontsource/cinzel/latin-600.css'), () => import('@fontsource/cinzel/latin-700.css'), () => import('@fontsource/cinzel/latin-ext-600.css'), () => import('@fontsource/cinzel/latin-ext-700.css')),
    preview: { bg: '#03061a', panel: '#071033', line: '#3a62d8', text: '#f4f8ff', dim: '#c4d6ff', accent: '#ffd166', onAccent: '#03061a', hi: '#6fd3ff', display: "'Cinzel', serif", body: "'Inter', sans-serif" },
  },
  {
    id: 'glitch', name: 'Glitch', blurb: 'Season 1: black glass, scanlines and a cyan-magenta channel split on every heading.', season: seasonRule('look', 'glitch'),
    ramps: darkRamps({ floor: '#05050b', panel: '#0c0c18', panel2: '#10101f', panel3: '#141428', raised: '#1a1a33', line: '#24244a', lineMid: '#3c3c7a', lineStrong: '#00f0ff', dim: '#bfeaff', text: '#f2fbff', bright: '#ffffff', ink: '#05050b' }),
    shadow: '#000000',
    accent: { red: '#ff3d6e', orange: '#ff2bd6', gold: '#f4ff5a', green: '#7dff5a', blue: '#00f0ff', purple: '#b06bff' },
    fonts: { display: "'Press Start 2P', 'Oswald', monospace" },
    preview: { bg: '#05050b', panel: '#0c0c18', line: '#00f0ff', text: '#f2fbff', dim: '#bfeaff', accent: '#ff2bd6', onAccent: '#05050b', hi: '#00f0ff', display: "'Press Start 2P', monospace", body: "'Inter', sans-serif" },
  },
  {
    id: 'frozen', name: 'Frozen', blurb: 'Season 2: midnight ice, frosted panels and snow falling behind everything.', season: seasonRule('look', 'frozen', 'frozen'),
    ramps: darkRamps({ floor: '#071827', panel: '#0d2438', panel2: '#112b42', panel3: '#16334d', raised: '#1c3d5b', line: '#2c5677', lineMid: '#4d86b3', lineStrong: '#bfe6ff', dim: '#cfe6f5', text: '#f2fbff', bright: '#ffffff', ink: '#071827' }),
    shadow: '#03101c',
    accent: { red: '#ff7a8a', orange: '#9fd8ff', gold: '#e8f6ff', green: '#7fe0c4', blue: '#6db8ff', purple: '#b8a8ff' },
    preview: { bg: '#071827', panel: '#0d2438', line: '#4d86b3', text: '#f2fbff', dim: '#cfe6f5', accent: '#9fd8ff', onAccent: '#071827', hi: '#ffffff', display: "'Oswald', sans-serif", body: "'Inter', sans-serif" },
  },
  {
    id: 'inferno', name: 'Inferno', blurb: 'Season 3: scorched basalt, molten edges and embers drifting up behind everything.', season: seasonRule('look', 'inferno', 'inferno'),
    ramps: darkRamps({ floor: '#140604', panel: '#22100a', panel2: '#2a140c', panel3: '#33180e', raised: '#3d1d10', line: '#5a2a14', lineMid: '#a8401c', lineStrong: '#ffb347', dim: '#f2c9a8', text: '#fff1e6', bright: '#ffffff', ink: '#140604' }),
    shadow: '#070201',
    accent: { red: '#ff4d2e', orange: '#ff6b2d', gold: '#ffe066', green: '#c8e05a', blue: '#ffb347', purple: '#ff7a8a' },
    preview: { bg: '#140604', panel: '#22100a', line: '#a8401c', text: '#fff1e6', dim: '#f2c9a8', accent: '#ff6b2d', onAccent: '#140604', hi: '#ffe066', display: "'Oswald', sans-serif", body: "'Inter', sans-serif" },
  },
  {
    id: 'rosegold', name: 'Rose Gold', blurb: 'Relic Shop: deep plum panels, rose gold lines and warm copper buttons.', shop: 'look-look-rosegold',
    ramps: darkRamps({ floor: '#170c12', panel: '#26141d', panel2: '#2d1823', panel3: '#361d2a', raised: '#432535', line: '#613a4c', lineMid: '#a5677f', lineStrong: '#ffc9b8', dim: '#ecd0d3', text: '#fff4f0', bright: '#ffffff', ink: '#170c12' }),
    shadow: '#170c12',
    accent: { red: '#ff6b6b', orange: '#f0a08a', gold: '#ffd98a', green: '#7fd69a', blue: '#8cc4f0', purple: '#cfa8f0' },
    preview: { bg: '#170c12', panel: '#26141d', line: '#a5677f', text: '#fff4f0', dim: '#ecd0d3', accent: '#f0a08a', onAccent: '#170c12', hi: '#ffd98a', display: "'Oswald', sans-serif", body: "'Inter', sans-serif" },
  },
  {
    id: 'deepsea', name: 'Deep Sea', blurb: 'Relic Shop: dark teal water, pale foam lines and coral buttons.', shop: 'look-look-deepsea',
    ramps: darkRamps({ floor: '#04121a', panel: '#0a212d', panel2: '#0d2836', panel3: '#103040', raised: '#153b4d', line: '#20566d', lineMid: '#368aa8', lineStrong: '#8be4f2', dim: '#c3e2ea', text: '#f0fbfd', bright: '#ffffff', ink: '#04121a' }),
    shadow: '#04121a',
    accent: { red: '#ff6b6b', orange: '#ff8a6b', gold: '#ffd98a', green: '#7fd69a', blue: '#8cc4f0', purple: '#cfa8f0' },
    preview: { bg: '#04121a', panel: '#0a212d', line: '#368aa8', text: '#f0fbfd', dim: '#c3e2ea', accent: '#ff8a6b', onAccent: '#04121a', hi: '#ffd98a', display: "'Oswald', sans-serif", body: "'Inter', sans-serif" },
  },
  {
    id: 'claycourt', name: 'Clay Court', blurb: 'Relic Shop: brown clay panels, sandy lines and burnt orange buttons.', shop: 'look-look-claycourt',
    ramps: darkRamps({ floor: '#150d08', panel: '#261811', panel2: '#2d1d14', panel3: '#362319', raised: '#442d20', line: '#684532', lineMid: '#ad7048', lineStrong: '#ffd0a3', dim: '#ecd6c2', text: '#fff6ec', bright: '#ffffff', ink: '#150d08' }),
    shadow: '#150d08',
    accent: { red: '#ff6b6b', orange: '#f08548', gold: '#ffd98a', green: '#7fd69a', blue: '#8cc4f0', purple: '#cfa8f0' },
    preview: { bg: '#150d08', panel: '#261811', line: '#ad7048', text: '#fff6ec', dim: '#ecd6c2', accent: '#f08548', onAccent: '#150d08', hi: '#ffd98a', display: "'Oswald', sans-serif", body: "'Inter', sans-serif" },
  },
  {
    id: 'haunted', name: 'Haunted', blurb: 'Spooky Season: a purple night, pumpkin-orange buttons and ghostly green glows.', shop: 'evt-halloween-theme',
    ramps: darkRamps({ floor: '#0e0718', panel: '#1a0f2a', panel2: '#201333', panel3: '#26173c', raised: '#2e1c48', line: '#3c2a56', lineMid: '#6a4a96', lineStrong: '#a87ef0', dim: '#d9c9ef', text: '#fbeee0', bright: '#ffffff', ink: '#0e0718' }),
    shadow: '#050208',
    accent: { red: '#ff4d5e', orange: '#ff7a1a', gold: '#ffd23f', green: '#8bdc3f', blue: '#a87ef0', purple: '#c084ff' },
    preview: { bg: '#0e0718', panel: '#1a0f2a', line: '#6a4a96', text: '#fbeee0', dim: '#d9c9ef', accent: '#ff7a1a', onAccent: '#0e0718', hi: '#8bdc3f', display: "'Oswald', sans-serif", body: "'Inter', sans-serif" },
  },
  {
    id: 'winterland', name: 'Winterland', blurb: 'Winter Wonderland: evergreen panels, candy-red buttons, gold lights and snow.', shop: 'evt-christmas-theme',
    ramps: darkRamps({ floor: '#06150f', panel: '#0c241b', panel2: '#0f2b20', panel3: '#123325', raised: '#173d2d', line: '#245a42', lineMid: '#3f8a63', lineStrong: '#dff6ff', dim: '#cfe8dc', text: '#f4fbff', bright: '#ffffff', ink: '#06150f' }),
    shadow: '#020805',
    accent: { red: '#ff4d5e', orange: '#ff5a64', gold: '#ffd166', green: '#5fd38a', blue: '#9fd8ff', purple: '#c9a0ff' },
    accentText: { red: '#ff6b78', orange: '#ff6b6b', gold: '#ffd166', green: '#5fd38a', blue: '#9fd8ff', purple: '#c9a0ff' },
    preview: { bg: '#06150f', panel: '#0c241b', line: '#3f8a63', text: '#f4fbff', dim: '#cfe8dc', accent: '#ff5a64', onAccent: '#06150f', hi: '#ffd166', display: "'Oswald', sans-serif", body: "'Inter', sans-serif" },
  },

);

/** The level required for a Level Road look. */
export const themeLevel = (id: ThemeId) => roadLevel('look', id) ?? 1;
/** Trophies a look needs (the Trophy Road looks), or 0. */
export const themeTrophies = (id: ThemeId) => trophyNeed('look', id) ?? 0;
/** Whether a look is open at this level and trophy count. */
export const themeOpen = (id: ThemeId, level: number, trophies: number) => {
  const t = THEME_BY_ID.get(id);
  if (!t) return false;
  if (hasOwnerAccess()) return true;
  if (t.shop) return shopOwned().includes(t.shop);
  if (t.season) return seasonTier(t.season.season) >= t.season.tier;
  return !t.staff && level >= themeLevel(id) && trophies >= themeTrophies(id);
};
/** The looks this browser can see (Game Owner looks only for the owner; holiday looks while their event is on, or once owned). */
export const visibleThemes = () => (hasOwnerAccess() ? THEMES : THEMES.filter(t => !t.staff && !eventPieceHidden(t.shop, shopOwned())));

export const THEME_BY_ID = new Map(THEMES.map(t => [t.id, t]));

// ---------------------------------------------------------------- colour maths

type RGBA = [number, number, number, number];
export const parseHex = (h: string): RGBA => {
  const s = h.replace('#', '');
  return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16)).concat(s.length === 8 ? parseInt(s.slice(6, 8), 16) / 255 : 1) as RGBA;
};
const hx = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
const toHex = ([r, g, b, a]: RGBA) => `#${hx(r)}${hx(g)}${hx(b)}${a >= 1 ? '' : hx(a * 255)}`;
const mix = (a: RGBA, b: RGBA, t: number): RGBA => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3]];

/** HSL lightness, chroma (max − min) and hue of a colour, all 0..1 except hue in degrees. */
export function analyse([r, g, b]: RGBA) {
  const R = r / 255, G = g / 255, B = b / 255, max = Math.max(R, G, B), min = Math.min(R, G, B), c = max - min;
  let h = 0;
  if (c) h = max === R ? ((G - B) / c) % 6 : max === G ? (B - R) / c + 2 : (R - G) / c + 4;
  return { l: (max + min) / 2, c, h: (h * 60 + 360) % 360 };
}
export const family = (h: number): Family => (h < 15 || h >= 335 ? 'red' : h < 42 ? 'orange' : h < 70 ? 'gold' : h < 170 ? 'green' : h < 255 ? 'blue' : 'purple');
/** The lightness an accent family is usually used at in the original (so lighter/darker variants stay lighter/darker). */
const FAMILY_L: Record<Family, number> = { red: 0.7, orange: 0.61, gold: 0.7, green: 0.66, blue: 0.73, purple: 0.66 };

function ramp(stops: Stop[], l: number): RGBA {
  if (l <= stops[0][0]) return parseHex(stops[0][1]);
  for (let i = 1; i < stops.length; i++) {
    const [l1, c1] = stops[i];
    if (l <= l1) { const [l0, c0] = stops[i - 1]; return mix(parseHex(c0), parseHex(c1), l1 === l0 ? 1 : (l - l0) / (l1 - l0)); }
  }
  return parseHex(stops[stops.length - 1][1]);
}

/** One original colour (role and hex) in a theme. */
export function mapColor(t: ThemeSpec, role: Role, hex: string): string {
  if (!t.ramps || !t.accent) return hex;
  const src = parseHex(hex), a = src[3], { l, c, h } = analyse(src);
  const withAlpha = (x: RGBA): string => toHex([x[0], x[1], x[2], a]);
  if (role === 'shadow' && (c < 0.33 || l < 0.2)) {
    const s = parseHex(t.shadow ?? '#000000');
    return toHex([s[0], s[1], s[2], a * s[3]]);
  }
  if (c >= 0.33 && l > 0.12 && l < 0.92) {
    const f = family(h);
    const set = role === 'fg' ? t.accentText ?? t.accent : role === 'any' ? t.accentAny ?? t.accent : t.accent;
    let out = parseHex(set[f]);
    // A darker or lighter shade of the family (e.g. the dim orange of a pressed button) stays darker or lighter.
    const d = l - FAMILY_L[f];
    if (d < -0.12) out = mix(out, [0, 0, 0, 1], Math.min(0.55, -d * 1.1));
    else if (d > 0.12) out = mix(out, [255, 255, 255, 1], Math.min(0.5, d * 1.2));
    return withAlpha(out);
  }
  const base = ramp(t.ramps[role === 'fg' ? 'fg' : role === 'border' ? 'border' : 'bg'], l);
  // A tinted neutral (a dark red danger panel, a cream badge) keeps a little of its colour; the navy of the original
  // is the neutral itself and carries none.
  const navy = h >= 195 && h < 245;
  if (!navy && c >= 0.1) return withAlpha(mix(base, parseHex(t.accent[family(h)]), Math.min(0.35, c)));
  return withAlpha(base);
}

// ---------------------------------------------------------------- applying

export const THEME_KEY = 'cv-theme';
export const THEME_EVENT = 'courtvision:theme';
const isTheme = (v: unknown): v is ThemeId => typeof v === 'string' && THEME_BY_ID.has(v as ThemeId);
const retiredThemes = new Map<string, ThemeId>([
  ['scoreboard', 'original'], ['terminal', 'prodark'], ['frontoffice', 'cartridge'],
  ['playbook', 'prodark'], ['handheld', 'cartridge'], ['arcade', 'original'], ['comicpop', 'cartridge'],
  ['royalcourt', 'original'], ['galaxy', 'prodark'], ['hallowed', 'cartridge'], ['eclipse', 'prodark'],
]);

/** The theme picked in this browser, or null if none was picked yet. */
export function readTheme(): ThemeId | null {
  try {
    const id = localStorage.getItem(THEME_KEY);
    if (isTheme(id)) return id;
    return id ? retiredThemes.get(id) ?? null : null;
  } catch { return null; }
}

export const LOOK_MODE_KEY = 'cv-look-mode';
export function readLookMode(): LookMode | null {
  try { const v = localStorage.getItem(LOOK_MODE_KEY); return v === 'light' || v === 'dark' ? v : null; } catch { return null; }
}
export function setLookMode(mode: LookMode): void {
  try { localStorage.setItem(LOOK_MODE_KEY, mode); } catch { /* apply for this visit */ }
  applyTheme((document.documentElement.dataset.cvTheme as ThemeId) || 'original', mode);
  window.dispatchEvent(new Event(THEME_EVENT));
}
const cssCache = new Map<string, string>();
/** The variables a theme sets: every palette colour, and its fonts. */
export function themeCss(id: ThemeId, mode?: LookMode | null): string {
  const key = id + (mode ?? '');
  const hit = cssCache.get(key);
  if (hit != null) return hit;
  let t = THEME_BY_ID.get(id)!;
  if (mode && mode !== nativeLookMode(id)) {
    const p = skinForMode(id, mode);
    t = { ...t, light: mode === 'light', shadow: p.page,
      ramps: mode === 'light' ? lightRamps({ floor:p.page,panel:p.panel,panel2:p.raised,panel3:p.raised,mid:p.line,text:p.text,dim:p.muted,line:p.line,lineMid:p.edge,lineStrong:p.edge }) : darkRamps({ floor:p.page,panel:p.panel,panel2:p.raised,panel3:p.raised,raised:p.raised,line:p.line,lineMid:p.edge,lineStrong:p.edge,dim:p.muted,text:p.text,bright:p.text,ink:p.onAccent }),
      accent: { red:mode==='light'?'#ae2727':'#ff8b85', orange:p.accent,gold:mode==='light'?'#806000':'#f6ce7a',green:mode==='light'?'#176b3c':'#90e2ad',blue:mode==='light'?'#245b9a':'#9fcfff',purple:mode==='light'?'#713d9c':'#d4b4ff' }, accentText:undefined, accentAny:undefined };
  }
  const vars = PALETTE.map(k => { const i = k.indexOf('-'); return `--c-${k}:${mapColor(t, k.slice(0, i) as Role, k.slice(i + 1))};`; });
  const fonts = Object.entries(t.fonts ?? {}).map(([k, v]) => `--ff-${k}:${v};`);
  const selector = id === 'original' ? ':root:not([data-cv-theme])' : `:root[data-cv-theme="${id}"]`;
  const css = id === 'original' && (!mode || mode === 'dark') ? '' : `${selector}{${vars.join('')}${fonts.join('')}}`;
  cssCache.set(key, css);
  return css;
}

export function applyTheme(id: ThemeId, mode = readLookMode()): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const found = THEME_BY_ID.get(id) ?? THEMES[0];
  // A Game Owner look on someone else's device falls back to the original.
  const t = found.staff && !hasOwnerAccess() ? THEMES[0] : found;
  let style = document.getElementById('cv-theme') as HTMLStyleElement | null;
  if (t.id === 'original' && (!mode || mode === 'dark')) { root.removeAttribute('data-cv-theme'); style?.remove(); }
  else {
    if (!style) { style = document.createElement('style'); style.id = 'cv-theme'; document.head.appendChild(style); }
    style.textContent = themeCss(t.id, mode);
    if (t.id === 'original') root.removeAttribute('data-cv-theme'); else root.dataset.cvTheme = t.id;
    void t.loadFonts?.().catch(() => { /* fonts are a nicety; the fallback stack still renders */ });
  }
  if (mode) root.dataset.cvMode = mode; else delete root.dataset.cvMode;
  root.style.colorScheme = mode ?? nativeLookMode(t.id);
  // The browser's own chrome (address bar on phones) follows the floor colour.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', skinForMode(t.id, mode ?? nativeLookMode(t.id)).page);
}

export function setTheme(id: ThemeId): void {
  try { localStorage.setItem(THEME_KEY, id); } catch { /* storage blocked: applies for this visit */ }
  applyTheme(id);
  window.dispatchEvent(new Event(THEME_EVENT));
}
