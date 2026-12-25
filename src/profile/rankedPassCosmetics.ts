interface PassCosmetic {
  id: string;
  name: string;
  tier: number;
}

export const PASS_ICONS: (PassCosmetic & { rows: string[]; palette: Record<string, string> })[] = [
  { id: 'ranked-pass-clock', name: 'Shot Clock', tier: 31, rows: [
    '..........', '.kkkkkkkk.', 'kgwwwwwwgk', 'kgkkkkkkgk', 'kgkwkwwkgk',
    'kgkkkwkkgk', 'kgkwkkwkgk', 'kgkwwwwkgk', 'kggggggggk', '.kkkkkkkk.',
  ], palette: { g: '#24a382', w: '#d7ffaf' } },
  { id: 'ranked-pass-rim', name: 'Rim Rattle', tier: 34, rows: [
    '..s.....s.', '...s...s..', '....gg....', '..kgggk...', '.kggGgGk..',
    'kwwwwwwwwk', '.kbbbbbbk.', '..kbwbwk..', '...kwbk...', '....kk....',
  ], palette: { s: '#9eebff', g: '#ffb85b', G: '#d47645', b: '#3387d7', w: '#e5f6ff' } },
  { id: 'ranked-pass-playbook', name: 'Ghost Playbook', tier: 37, rows: [
    '....pp....', '..ppwwpp..', '.pwppppwp.', '.pwpBwpwp.', '.pwwpwpwp.',
    '.pwpppwpp.', '.pwpwwpwp.', '.pwwppwwp.', '.pwpwwpwp.', '..p....p..',
  ], palette: { p: '#8262d2', w: '#f0c8ff', B: '#56438d' } },
  { id: 'ranked-pass-bolt', name: 'Buzzer Bolt', tier: 40, rows: [
    '.....www..', '....wggw..', '...wggw...', '..wggw....', '.wgggww...',
    '.wwGggw..s', '...wGw..s.', '..wGw.....', '..ww..s...', '.w........',
  ], palette: { g: '#ffca4f', G: '#e57f31', w: '#fff3a6', s: '#f5a544' } },
  { id: 'ranked-pass-prism', name: 'Prism Hoops', tier: 43, rows: [
    '..s....s..', '...wkkw...', '..wbbppw..', '.wbbkwppw.', '.wbkkgwpw.',
    'wbbkgwpppw', '.wbwkkppw.', '.wbpkkppw.', '..wppbbw..', '...wwww...',
  ], palette: { s: '#a4ffed', g: '#ffe890', b: '#54dcf5', p: '#bc86ff', w: '#fff0f8' } },
];

export const PASS_NAME_COLORS = [
  { id: 'ranked-pass-mint', name: 'Backboard Mint', tier: 32, css: 'linear-gradient(90deg, #64dfbf, #ddffba, #64dfbf)', anim: 'shimmer' },
  { id: 'ranked-pass-steel', name: 'Cold Steel', tier: 35, css: 'linear-gradient(90deg, #8eb8fe, #f0faff 53%, #8eb8fe)', anim: 'flow' },
  { id: 'ranked-pass-blacklight', name: 'Blacklight', tier: 38, css: 'linear-gradient(90deg, #c5a0ff, #ff9ed9, #c5a0ff)', anim: 'pulse' },
  { id: 'ranked-pass-gold', name: 'Overtime Gold', tier: 41, css: 'linear-gradient(90deg, #ffaa5a, #fff1ac, #ffaa5a)', anim: 'shimmer' },
  { id: 'ranked-pass-spectrum', name: 'Spectrum Shift', tier: 44, css: 'linear-gradient(90deg, #77f2d6, #8ebdff, #ebafff, #ffd59c, #77f2d6)', anim: 'flow' },
] as const satisfies readonly (PassCosmetic & { css: string; anim: 'shimmer' | 'flow' | 'pulse' })[];

export const PASS_FRAMES = [
  { id: 'ranked-pass-press', name: 'Full-Court Press', tier: 33, blurb: 'A mint hardwood frame with a half-court diagram in each corner.', accent: '#75e8b1' },
  { id: 'ranked-pass-glass', name: 'Glass Backboard', tier: 36, blurb: 'Brushed steel, blue glass brackets, and a red breakaway rim.', accent: '#9edfff' },
  { id: 'ranked-pass-afterhours', name: 'After Hours', tier: 39, blurb: 'Violet arena lights on a midnight frame.', accent: '#d69eff' },
  { id: 'ranked-pass-foundry', name: 'Finals Foundry', tier: 42, blurb: 'An amber ring capped by molten score bars.', accent: '#ffbf65' },
  { id: 'ranked-pass-lastshot', name: 'The Last Shot', tier: 45, blurb: 'A prismatic championship frame with a starburst at the buzzer.', accent: '#b8f3ff' },
] as const satisfies readonly (PassCosmetic & { blurb: string; accent: string })[];

export type RankedPassFrameId = (typeof PASS_FRAMES)[number]['id'];
export const rankedPassHow = (tier: number) => `Ranked Pass tier ${tier}`;
