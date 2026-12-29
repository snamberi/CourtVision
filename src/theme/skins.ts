import type { ThemeId } from './themes';

/** Visual roles shared by the app, theme thumbnails, and the bundled scene generator. */
export interface ThemeSkin {
  page: string; panel: string; raised: string; line: string; edge: string;
  text: string; muted: string; accent: string; onAccent: string; secondary: string;
  shadow: string; radius: string; border: string; pixel: string; body: string;
}
type Colors = [string, string, string, string, string, string, string, string, string, string];
function skin([page, panel, raised, line, edge, text, muted, accent, onAccent, secondary]: Colors, details: Partial<ThemeSkin> = {}): ThemeSkin {
  return { page, panel, raised, line, edge, text, muted, accent, onAccent, secondary,
    shadow: `3px 3px 0 ${page}`, radius: '0px', border: '1px',
    pixel: "'Press Start 2P', monospace", body: "'Inter', sans-serif", ...details };
}

// page, panel, raised, line, edge, text, muted, action, action ink, secondary
export const THEME_SKINS: Record<ThemeId, ThemeSkin> = {
  original: skin(['#07111e','#12253b','#1b3551','#365775','#598bb4','#f4f0e6','#b8cadb','#ff963f','#171109','#8dc6f6'], { border: '2px' }),
  cartridge: skin(['#cfcec5','#f2f1e5','#e0dfd3','#9e9f92','#43483f','#222a23','#535d51','#ae3038','#ffffff','#485d69'], { border: '2px', radius: '5px', shadow: 'inset 1px 1px 0 #ffffff, inset -1px -2px 0 #b1b2a5, 3px 4px 0 #9b9c90' }),
  prodark: skin(['#131517','#1c1f22','#272b30','#393f45','#606971','#f1f2ef','#adb7bf','#ed8b48','#1b130c','#94b8d4'], { radius: '3px', shadow: 'none', pixel: "'IBM Plex Sans', sans-serif", body: "'IBM Plex Sans', sans-serif" }),
  hardwood: skin(['#c99c65','#fff7e9','#f1e3c9','#bb9f75','#48637b','#19344d','#52616a','#245983','#ffffff','#8c531f'], { border: '2px', shadow: '2px 3px 0 #9c7950' }),
  blacktop: skin(['#252723','#292c27','#373b33','#767c6c','#c5c8b2','#f4f0df','#c5caba','#ef995c','#25251d','#bfc9b1'], { shadow: '2px 3px 0 #141713', border: '2px' }),
  broadcast: skin(['#091636','#102b60','#1a4080','#607da2','#b3c2cf','#fff9e9','#c8d8ee','#f0c761','#172440','#a9c9ed'], { border: '2px', shadow: 'inset 0 2px 0 #849cb8, 3px 4px 0 #030b1b', pixel: "'Teko', sans-serif" }),
  neongrid: skin(['#110f26','#1c1636','#2d204a','#544074','#9a84bd','#f4ecfb','#cdbfe2','#81e5e9','#13242b','#eb91c3'], { shadow: '2px 3px 0 #060612' }),
  championship: skin(['#10120f','#191c16','#262920','#685c3f','#bca16b','#f8f0dc','#c9c1a9','#d4b578','#1b1b12','#dbceac'], { shadow: 'inset 0 1px 0 #4c4835, 2px 3px 0 #070a06' }),
  aurora: skin(['#081922','#0e2631','#183b43','#396575','#7ebdae','#edfaf4','#bddad5','#8ee1c2','#102d26','#b6a6e3'], { shadow: '0 3px 0 #061117' }),
  immortal: skin(['#0b101a','#131d2b','#202d40','#667387','#abbcd0','#f1f3fa','#c3cbd8','#f2cf91','#24221c','#9ad6e3'], { shadow: '0 3px 0 #050811' }),
  sovereign: skin(['#071525','#10273e','#1a3853','#7a6d4f','#ccb174','#fcf2db','#c3d5e4','#dfc17e','#172433','#99d4ed'], { border: '2px', shadow: 'inset 0 1px 0 #375477, 3px 4px 0 #040d16' }),
  haunted: skin(['#0e0718','#1a0f2a','#26173c','#3c2a56','#a87ef0','#fbeee0','#d9c9ef','#ff7a1a','#0e0718','#8bdc3f'], { shadow: '0 3px 0 #050208' }),
  rosegold: skin(['#170c12','#26141d','#432535','#613a4c','#ffc9b8','#fff4f0','#ecd0d3','#f0a08a','#170c12','#ffd98a'], { shadow: '0 3px 0 #170c12' }),
  deepsea: skin(['#04121a','#0a212d','#153b4d','#20566d','#8be4f2','#f0fbfd','#c3e2ea','#ff8a6b','#04121a','#ffd98a'], { shadow: '0 3px 0 #04121a' }),
  claycourt: skin(['#150d08','#261811','#442d20','#684532','#ffd0a3','#fff6ec','#ecd6c2','#f08548','#150d08','#ffd98a'], { shadow: '0 3px 0 #150d08' }),
  winterland: skin(['#06150f','#0c241b','#173d2d','#245a42','#dff6ff','#f4fbff','#cfe8dc','#ff5a64','#06150f','#ffd166'], { shadow: '0 3px 0 #020805' }),
  frozen: skin(['#071827','#0d2438','#16334d','#2c5677','#bfe6ff','#f2fbff','#cfe6f5','#9fd8ff','#071827','#ffffff'], { shadow: '0 3px 0 #03101c' }),
  inferno: skin(['#140604','#22100a','#33180e','#5a2a14','#ffb347','#fff1e6','#f2c9a8','#ff6b2d','#140604','#ffe066'], { shadow: '0 3px 0 #070201' }),
  glitch: skin(['#07080d','#0f1119','#181b28','#3a2a55','#00f0ff','#eefcff','#a9b4c8','#00f0ff','#06121a','#ff2bd6'], { shadow: '-2px 0 0 #ff2bd6, 2px 2px 0 #00f0ff' }),
};

export function themeScene(id: ThemeId): string {
  return new URL(`../assets/looks/scenes/${id}.svg`, import.meta.url).href;
}

export type LookMode = 'light' | 'dark';
const LIGHT_LOOKS = new Set<ThemeId>(['cartridge', 'hardwood']);
export const nativeLookMode = (id: ThemeId): LookMode => LIGHT_LOOKS.has(id) ? 'light' : 'dark';
function blend(a: string, b: string, weight: number): string {
  const rgb = (s: string) => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  return '#' + rgb(a).map((v, i) => Math.round(v * (1 - weight) + rgb(b)[i] * weight).toString(16).padStart(2, '0')).join('');
}
/** Alternate materials retain the look's pigment, typography, geometry and action family. */
export function skinForMode(id: ThemeId, mode: LookMode): ThemeSkin {
  const s = THEME_SKINS[id];
  if (mode === nativeLookMode(id)) return s;
  if (mode === 'light') return { ...s,
    page: blend(s.secondary, '#ffffff', .85), panel: blend(s.secondary, '#ffffff', .97), raised: blend(s.secondary, '#ffffff', .9),
    text: blend(s.page, '#000000', .3), muted: blend(s.secondary, '#000000', .65),
    line: blend(s.secondary, '#ffffff', .45), edge: blend(s.secondary, '#000000', .45),
    accent: blend(s.accent, '#000000', .53), onAccent: '#ffffff', secondary: blend(s.secondary, '#000000', .53),
    shadow: `0 3px 0 ${blend(s.secondary, '#ffffff', .55)}`,
  };
  return { ...s,
    page: blend(s.text, '#000000', .65), panel: blend(s.text, '#000000', .4), raised: blend(s.text, '#000000', .15),
    text: blend(s.panel, '#ffffff', .65), muted: blend(s.panel, '#ffffff', .25),
    line: blend(s.edge, '#ffffff', .2), edge: blend(s.edge, '#ffffff', .45),
    accent: blend(s.accent, '#ffffff', .65), onAccent: '#101010', secondary: blend(s.secondary, '#ffffff', .65),
    shadow: `3px 4px 0 ${blend(s.text, '#000000', .8)}`,
  };
}
