import { getOwnerLuck } from '../profile/ownerLuck';
import { rewardMultiplier } from '../profile/rewardMultipliers';
import { mergeFeats50, noteRelicFeat50, type RelicFeat50 } from './mastery50';
import { cleanNights } from './nightPasses';
import { cleanStatues, mergeStatues } from './statueCode';
import { applyDeliveries, cleanDeliveries, type Delivery } from './deliveries';
import { annualEventBalance } from '../retention/holiday';
import { GEM_COSMETICS } from './gemShop';
import { RELEASE_SECRETS, type ReleaseSecretId } from './releaseSecrets';
import { activeRun, type HolidayId } from '../retention/holiday';
import { localRead, type Read } from '../lib/kv';
import { SECRET_COSMETIC_CHANCE, SECRET_COSMETIC_KEYS } from './secretCosmetics';
import { isEvent } from '../retention/weeklyEvent';

/*
 * Relics: a collection that belongs to you, the player, across every mode. You earn Relic Spins by finishing things
 * (winning a League Hunt, a title in the 82-0 Challenge, a long Survival run, finishing Story Mode, a Career, a
 * Franchise title) and by unlocking achievements. Each spin lands on a relic:
 *
 *   Common 54.87% (+1% luck) · Rare 28% (+2%) · Epic 12.43% (+3%) · Legendary 4.5% (+4%) · Mythic 0.2% (+5%)
 *
 * Every relic you own adds its luck once; luck makes the good outcomes of a spin more likely in every spin-based mode
 * (League Hunt reels, 82-0 spins, the Career wheel, the Survival deal). A relic you already own pays out coins instead
 * (more for rarer relics). Stacking relics are the exception: each copy adds +1%, up to five copies. Coins buy spins,
 * Lucky Spins (no Commons, double odds on Epic and up), the three relics in the daily shop, and upgrades (+50% luck
 * for a relic that doesn't stack). Secret relics are hidden behind a tiny chance on any spin (or a feat); each unlocks
 * a permanent ability somewhere in the game. Ultra Cheat comes only from owning every relic.
 *
 * Fairness: Dailies, Weeklies, duels and other shared-seed runs ignore luck and abilities, so boards stay fair.
 */

export type RelicRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
export const RARITY_ORDER: RelicRarity[] = ['common', 'rare', 'epic', 'legendary', 'mythic'];
export const RELIC_RARITY: Record<RelicRarity, { name: string; odds: number; luck: number; coins: number }> = {
  common: { name: 'Common', odds: 0.5497, luck: 1, coins: 43 },
  rare: { name: 'Rare', odds: 0.28, luck: 2, coins: 85 },
  epic: { name: 'Epic', odds: 0.1243, luck: 3, coins: 213 },
  legendary: { name: 'Legendary', odds: 0.045, luck: 4, coins: 510 },
  mythic: { name: 'Mythic', odds: 0.001, luck: 6.25, coins: 2550 },
};
/** Every relic's luck is scaled by this (a 20% nerf on the table above, stacking relics included). */
export const RELIC_LUCK_SCALE = 0.68;
export const MYTHIC_LUCK_SCALE = 0.8;
/** Coins earned from runs, duplicates and the daily visit are this share of what they were (pets can cut prices). */
export const INCOME_RATE = 0.85;

/** Stacking relics: +1% luck per copy, up to this many copies. */
export const STACK_MAX = 5;
export const STACK_LUCK = 1;

export interface Relic { id: string; name: string; rarity: RelicRarity; blurb: string; icon: string; /** Stacks (+1% a copy, up to STACK_MAX) instead of paying coins for duplicates. */ stack?: true }
export const RELICS: Relic[] = [
  { id: 'netScrap', name: 'Torn Net Scrap', rarity: 'common', blurb: 'Cut down after a pickup game nobody remembers.', icon: 'court' },
  { id: 'chalkBag', name: 'Chalk Bag', rarity: 'common', blurb: 'One clap and the arena knows.', icon: 'star' },
  { id: 'rookieCard', name: 'Creased Rookie Card', rarity: 'common', blurb: 'Worth nothing. Priceless to you.', icon: 'list' },
  { id: 'wristband', name: 'Sweat-Soaked Wristband', rarity: 'common', blurb: 'Still damp. Somehow.', icon: 'heart' },
  { id: 'ticketStub', name: 'Nosebleed Ticket Stub', rarity: 'common', blurb: 'Row ZZ. Best seat in the house.', icon: 'calendar' },
  { id: 'whistle', name: 'Referee\'s Whistle', rarity: 'rare', blurb: 'Every call goes your way. Allegedly.', icon: 'warning' },
  { id: 'clipboard', name: 'Coach\'s Clipboard', rarity: 'rare', blurb: 'The last play is still drawn on it.', icon: 'chart' },
  { id: 'gameBall', name: 'Game-Winner Ball', rarity: 'rare', blurb: 'Signed by everyone on the floor that night.', icon: 'play' },
  { id: 'warmups', name: 'Throwback Warm-ups', rarity: 'rare', blurb: 'Tear-away snaps still work.', icon: 'jersey' },
  { id: 'floorboard', name: 'Old Arena Floorboard', rarity: 'rare', blurb: 'From a building they tore down years ago.', icon: 'court' },
  { id: 'goldShoes', name: 'Gold Sneakers', rarity: 'epic', blurb: 'Laced for a Finals game. Never washed.', icon: 'shoe' },
  { id: 'banner', name: 'Rafters Banner', rarity: 'epic', blurb: 'A number nobody will ever wear again.', icon: 'trophy' },
  { id: 'champagne', name: 'Locker-Room Champagne', rarity: 'epic', blurb: 'The cork is still in your pocket.', icon: 'flame' },
  { id: 'scoutNotes', name: 'Legendary Scout\'s Notebook', rarity: 'epic', blurb: 'He saw them all coming.', icon: 'search' },
  { id: 'ring', name: 'Championship Ring', rarity: 'legendary', blurb: 'Heavy. In the best way.', icon: 'crown' },
  { id: 'trophy', name: 'The Larry O\'Brien Replica', rarity: 'legendary', blurb: 'Gold, and it knows it.', icon: 'trophy' },
  { id: 'mvpBall', name: 'MVP Game Ball', rarity: 'legendary', blurb: 'From the night the league crowned him.', icon: 'star' },
  { id: 'firstBall', name: 'The First Basketball', rarity: 'mythic', blurb: 'Leather, laces and 1891.', icon: 'crown' },
  { id: 'peachBasket', name: 'The Peach Basket', rarity: 'mythic', blurb: 'Before nets. Before everything.', icon: 'trophy' },
  // Commons
  { id: 'benchTowel', name: 'Bench Towel', rarity: 'common', blurb: 'Waved for every three from the corner.', icon: 'jersey' },
  { id: 'headband', name: 'Terry Headband', rarity: 'common', blurb: 'Pulled low for the fourth quarter.', icon: 'heart' },
  { id: 'gameProgram', name: 'Game Program', rarity: 'common', blurb: 'The starting lineups, circled in pen.', icon: 'list' },
  { id: 'foamFinger', name: 'Foam Finger', rarity: 'common', blurb: 'We\'re number one. Probably.', icon: 'up' },
  { id: 'bobblehead', name: 'Giveaway Bobblehead', rarity: 'common', blurb: 'First 10,000 fans. You were 9,998.', icon: 'team' },
  { id: 'mouthguard', name: 'Chewed Mouthguard', rarity: 'common', blurb: 'Hanging out of a mouth on a game-winner.', icon: 'check' },
  { id: 'scoreSheet', name: 'Scorer\'s Sheet', rarity: 'common', blurb: 'Every point, by hand.', icon: 'chart' },
  { id: 'clockBulb', name: 'Shot Clock Bulb', rarity: 'common', blurb: 'Burned out at 0.4 seconds.', icon: 'clock' },
  { id: 'luckyPenny', name: 'Lucky Penny', rarity: 'common', blurb: 'Heads up, found at center court.', icon: 'star', stack: true },
  { id: 'luckySocks', name: 'Lucky Socks', rarity: 'common', blurb: 'Unwashed since the streak began.', icon: 'shoe', stack: true },
  { id: 'paradeConfetti', name: 'Parade Confetti', rarity: 'common', blurb: 'Still finding it in your coat.', icon: 'flame', stack: true },
  { id: 'fanAutograph', name: 'Fan Autograph', rarity: 'common', blurb: 'On a napkin. Still counts.', icon: 'list', stack: true },
  // Rares
  { id: 'pressPass', name: 'Press Pass', rarity: 'rare', blurb: 'Access all areas, one night only.', icon: 'phone' },
  { id: 'lockerPlate', name: 'Locker Nameplate', rarity: 'rare', blurb: 'Pried off when the old arena closed.', icon: 'lock' },
  { id: 'playbook', name: 'Dog-Eared Playbook', rarity: 'rare', blurb: 'Page 42: the play that won it.', icon: 'menu' },
  { id: 'draftCap', name: 'Draft Night Cap', rarity: 'rare', blurb: 'The sticker\'s still on the brim.', icon: 'calendar' },
  { id: 'allStarJersey', name: 'All-Star Jersey', rarity: 'rare', blurb: 'Worn for one weekend, framed forever.', icon: 'jersey' },
  { id: 'tunnelSign', name: 'Tunnel Sign', rarity: 'rare', blurb: 'Touched by every player, every night.', icon: 'warning' },
  { id: 'tipoffBall', name: 'Opening Tip Ball', rarity: 'rare', blurb: 'The first ball of a dynasty season.', icon: 'play' },
  { id: 'signedSneaker', name: 'Signed Sneaker', rarity: 'rare', blurb: 'Just the left one.', icon: 'shoe' },
  { id: 'rookiePack', name: 'Unopened Card Pack', rarity: 'rare', blurb: 'Could be anything in there.', icon: 'list', stack: true },
  { id: 'seasonTicket', name: 'Season Ticket', rarity: 'rare', blurb: 'Forty-one home games of hope.', icon: 'calendar', stack: true },
  { id: 'benchChain', name: 'Bench Mob Chain', rarity: 'rare', blurb: 'Passed down the bench after every big play.', icon: 'team', stack: true },
  // Epics
  { id: 'bentRim', name: 'Bent Dunk Rim', rarity: 'epic', blurb: 'They had to stop the game.', icon: 'court' },
  { id: 'buzzerClock', name: 'Buzzer-Beater Clock', rarity: 'epic', blurb: 'Frozen at 0.0, forever.', icon: 'clock' },
  { id: 'coachTie', name: 'Coach\'s Lucky Tie', rarity: 'epic', blurb: 'Worn for every Game 7.', icon: 'settings' },
  { id: 'allStarMvp', name: 'All-Star MVP Trophy', rarity: 'epic', blurb: 'A Sunday night to remember.', icon: 'trophy' },
  { id: 'streakBall', name: 'Win Streak Ball', rarity: 'epic', blurb: 'Signed after win number 33.', icon: 'flame' },
  { id: 'iceBag', name: 'Ice Veins Bag', rarity: 'epic', blurb: 'Kept the closer cool.', icon: 'ice' },
  { id: 'bannerThread', name: 'Banner Thread', rarity: 'epic', blurb: 'A loose thread from a title banner.', icon: 'trophy', stack: true },
  { id: 'hofBallot', name: 'Hall of Fame Ballot', rarity: 'epic', blurb: 'One vote. It counted.', icon: 'check', stack: true },
  // Legendaries
  { id: 'game7Ball', name: 'Game 7 Ball', rarity: 'legendary', blurb: 'The last ball of the last game.', icon: 'play' },
  { id: 'retiredJersey', name: 'Retired Jersey', rarity: 'legendary', blurb: 'Lowered from the rafters for one night.', icon: 'jersey' },
  { id: 'dynastyRing', name: 'Dynasty Ring', rarity: 'legendary', blurb: 'The third one in a row.', icon: 'crown' },
  { id: 'fluSneakers', name: 'Flu Game Sneakers', rarity: 'legendary', blurb: 'He could barely stand. He scored 38.', icon: 'shoe' },
  { id: 'lastWhiteboard', name: 'Last-Shot Whiteboard', rarity: 'legendary', blurb: 'The X\'s and O\'s of a miracle.', icon: 'chart' },
  { id: 'hofJacket', name: 'Hall of Fame Jacket', rarity: 'legendary', blurb: 'Orange, and earned.', icon: 'jersey', stack: true },
  // Mythics
  { id: 'dynastyLedger', name: 'Dynasty Ledger', rarity: 'mythic', blurb: 'A keepsake from basketball’s greatest nights.', icon: 'crown' },
  { id: 'immortalJersey', name: 'Immortal Jersey', rarity: 'mythic', blurb: 'A keepsake from basketball’s greatest nights.', icon: 'crown' },
  { id: 'celestialCourt', name: 'Celestial Court', rarity: 'mythic', blurb: 'A keepsake from basketball’s greatest nights.', icon: 'crown' },
  { id: 'foundersRing', name: 'Founder’s Ring', rarity: 'mythic', blurb: 'A keepsake from basketball’s greatest nights.', icon: 'crown' },
  { id: 'eternalScoreboard', name: 'Eternal Scoreboard', rarity: 'mythic', blurb: 'A keepsake from basketball’s greatest nights.', icon: 'crown' },
  { id: 'platinumWhistle', name: 'Platinum Whistle', rarity: 'mythic', blurb: 'A keepsake from basketball’s greatest nights.', icon: 'crown' },
  { id: 'championsCompass', name: 'Champion’s Compass', rarity: 'mythic', blurb: 'A keepsake from basketball’s greatest nights.', icon: 'crown' },
  { id: 'legacyCrown', name: 'Legacy Crown', rarity: 'mythic', blurb: 'A keepsake from basketball’s greatest nights.', icon: 'crown' },
  { id: 'infinitePlaybook', name: 'Infinite Playbook', rarity: 'mythic', blurb: 'A keepsake from basketball’s greatest nights.', icon: 'crown' },
  { id: 'auroraBall', name: 'Aurora Ball', rarity: 'mythic', blurb: 'A keepsake from basketball’s greatest nights.', icon: 'crown' },
  { id: 'goldenNet', name: 'The Golden Net', rarity: 'mythic', blurb: 'Every shot through it went in.', icon: 'court' },
  { id: 'firstJumpBall', name: 'The First Jump Ball', rarity: 'mythic', blurb: 'Tossed up before there was a league.', icon: 'up' },
  { id: 'gavel', name: 'The Commissioner\'s Gavel', rarity: 'mythic', blurb: 'It decides everything.', icon: 'settings' },
];
export const RELIC_BY_ID = new Map(RELICS.map(r => [r.id, r]));

/** Secret relics: each one is a permanent ability. */
export type SecretId = 'eternalSpin' | 'secondWind' | 'goldenTouch' | 'ironWill' | 'extraPick' | 'clutchGene' | 'ownersFavorite' | 'lastLook'
  | 'luckyCharm' | 'sixthSense' | 'filmRoom' | 'phoneTree' | 'ultraCheat' | ReleaseSecretId;
export interface SecretRelic { event?: HolidayId; id: SecretId; name: string; mode: string; ability: string; /** Shown while it's still hidden. */ hint: string; /** A feat that uncovers it (besides luck). */ feat?: string; /** Only its feat uncovers it (never a spin). */ earnedOnly?: true }
export const SECRET_RELICS: SecretRelic[] = [
  ...RELEASE_SECRETS,
  { id: 'eternalSpin', name: 'The Eternal Spin', mode: 'Career Mode', ability: 'Always +1 respin on the Career wheel.', hint: 'Voted in on the first ballot, the wheel turns once more.', feat: 'Retire a first-ballot Hall of Famer in Career Mode.' },
  { id: 'secondWind', name: 'Second Wind', mode: 'League Hunt', ability: 'Start every hunt with one extra life.', hint: 'Survive the hardest road and you breathe twice.', feat: 'Win a League Hunt on Legend.' },
  { id: 'goldenTouch', name: 'Golden Touch', mode: 'League Hunt', ability: 'Start every hunt with 30 extra coins.', hint: 'Only luck finds the hand that turns leather to gold.' },
  { id: 'ironWill', name: 'Iron Will', mode: 'Survival', ability: 'Start every Survival run with one extra Shield.', hint: 'Fifteen times they came for your best. Fifteen times you stood.', feat: 'Win 15 rounds in one Survival run.' },
  { id: 'extraPick', name: 'The Extra Pick', mode: '82-0 Challenge', ability: 'One extra reroll in every 82-0 run.', hint: 'Eighty-two up, none down, and a pick to spare.', feat: 'Finish an 82-0 regular season.' },
  { id: 'clutchGene', name: 'The Clutch Gene', mode: 'Story Mode', ability: 'Your story player starts with +2 grit.', hint: 'From the park with no nets to a legend\'s ending.', feat: 'Reach the legend ending in Story Mode.' },
  { id: 'ownersFavorite', name: 'Owner\'s Favorite', mode: 'Franchise', ability: 'The owner\'s demands ask for one fewer win.', hint: 'Luck alone gets you a seat in the owner\'s box.' },
  { id: 'lastLook', name: 'The Last Look', mode: 'Daily Grid', ability: 'One extra guess on Endless grids.', hint: 'Luck alone gives you one more look at the board.' },
  { id: 'luckyCharm', name: 'The Lucky Charm', mode: 'Career Mode', ability: 'One extra Lucky Spin on the Career wheel.', hint: 'Luck alone finds the charm that finds more luck.' },
  { id: 'sixthSense', name: 'Sixth Sense', mode: 'Categorize', ability: 'One extra mistake on Endless boards.', hint: 'See every group without a single wrong guess.', feat: 'Solve a Categorize board with no mistakes.' },
  { id: 'filmRoom', name: 'The Film Room', mode: 'Guess the Team', ability: 'One extra guess on every team.', hint: 'Ten teams in a row and the tapes start talking.', feat: 'Name 10 teams in a row in Guess the Team.' },
  { id: 'phoneTree', name: 'The Phone Tree', mode: 'Franchise', ability: 'Seek trade brings in 4 more offers.', hint: 'Luck alone gets every GM to pick up.' },
  { id: 'ultraCheat', name: 'Ultra Cheat', mode: 'Career Mode', ability: 'Spend 2 Lucky Spins on the Career wheel for one category of your choice rated 130.', hint: 'Own every relic in the vault and the last door opens.', feat: 'Own every relic in the vault.', earnedOnly: true },
];
/** Every relic in the vault owned (the key to Ultra Cheat). */
export const ownsEveryRelic = (s: Pick<RelicState, 'owned'>) => RELICS.every(r => (s.owned[r.id] ?? 0) > 0);
/** Secrets a collection has earned on its own (Ultra Cheat once every relic is owned). */
export const withEarnedSecrets = <T extends Pick<RelicState, 'owned' | 'secrets'>>(s: T): T => (ownsEveryRelic(s) && !s.secrets.includes('ultraCheat') ? { ...s, secrets: [...s.secrets, 'ultraCheat'] } : s);
export const SECRET_BY_ID = new Map(SECRET_RELICS.map(r => [r.id, r]));
/** The chance any spin uncovers a secret relic you don't have yet (rarer than a Mythic: a secret is a permanent ability). */
export const SECRET_CHANCE = 0.0007;

export interface SpinResult { kind: 'relic' | 'secret'; id: string; rarity: RelicRarity | 'secret'; duplicate: boolean; coins: number; /** A stacking relic: copies now held (capped at STACK_MAX). */ stack?: number; /** From a Lucky Spin. */ lucky?: boolean; /** A secret cosmetic this spin also dropped (secretCosmetics.ts). */ cosmetic?: string }
export interface RelicState {
  deliveries?: Record<string, Delivery>;
  v: 1;
  gems?: number;
  adRewards?: number[];
  gemLedger?: Record<string, number>;
  mastery?: string[];
  feats50?: Record<string, RelicFeat50>;
  chestDay?: string;
  eventKeys?: Record<string, number>;
  eventKeysUsed?: Record<string, number>;
  spins: number;
  coins: number;
  /** Relic id -> how many times you've landed it. */
  owned: Record<string, number>;
  secrets: SecretId[];
  /** Rewards already granted (so a result pays out once). */
  granted: string[];
  history: (SpinResult & { at: number })[];
  /** Upgraded relics (+50% luck). */
  upgraded: string[];
  /** Today's shop: three relics, each bought at most once. */
  shop?: { day: string; offers: string[]; bought: string[] };
  /** Makes your daily shop different from everyone else's. */
  salt?: number;
  /** Relics in your slots: only these add luck. */
  equipped: string[];
  /** Extra slots bought with coins (0 to EXTRA_SLOTS). */
  slotsBought: number;
  /** Spins since the last Epic, Legendary and Mythic (or better), and Lucky Spins bought. */
  pity: { epic: number; legendary: number; mythic: number; lucky: number };
  /** Spins opened, ever. */
  opens: number;
  /** The one-time hidden secret guarantee has been used. */
  secretPityDone?: boolean;
  /** Where coins came from and went. Newest last. */
  ledger: { at: number; amount: number; why: string }[];
  /** Earned before relics existed: paid as coins once, spins after that. */
  achSeeded?: boolean;
  /** The last day the daily coins were collected. */
  dailyCoins?: string;
  /** Rewards from finished runs, for the end screens. */
  rewards: { key: string; spins: number; coins: number; secret?: SecretId }[];
  /** Free Lucky Spins waiting (the Season Pass pays one a tier). */
  luckySpins?: number;
  /** Duplicate copies already fused away, per relic (see fuseDuplicates). */
  fused?: Record<string, number>;
  /** Cosmetics bought in the Relic Shop (their shop keys, see shopCosmetics.ts): yours for good. */
  cosmetics?: string[];
  /** Today's cosmetic offers: three shop cosmetics a day. */
  cosmeticShop?: { day: string; offers: string[] };
  /** Shop cosmetics you starred: the phone's Shop app tells you the day one is on offer. */
  wishlist?: string[];
  /** Coins ever spent and earned, by device: a sync takes off what another device spent, so nothing bought is refunded. */
  coinFlow?: Record<string, { out: number; in: number }>;
  /** Statues of finished careers: career id -> metal and pose (statueCode.ts). */
  statues?: Record<string, string>;
  /** Seasons with arena nights paid for (arena/arenaNight.ts). */
  nights?: string[];
}

export const RELICS_KEY = 'cv-relics';
export const RELICS_EVENT = 'cv-relics-changed';
/** Set before opening the vault to land on a section (read once, from sessionStorage). */
export const RELICS_FOCUS_KEY = 'cv-relics-focus';
/** The day the vault (and its daily shop) was last opened: the phone's Shop dot. */
export const SHOP_SEEN_KEY = 'cv-shop-seen';
const keyCounter = (n: unknown): number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : 0;
/** This browser's short name in `coinFlow` (kept here only, never synced). */
export const COIN_DEVICE_KEY = 'cv-coin-device';
let coinDevice = '';
function deviceName(): string {
  if (coinDevice) return coinDevice;
  const fresh = Math.random().toString(36).slice(2, 7) || 'dev';
  try {
    const kept = localStorage.getItem(COIN_DEVICE_KEY);
    if (kept && /^[a-z0-9]{3,8}$/.test(kept)) return coinDevice = kept;
    localStorage.setItem(COIN_DEVICE_KEY, fresh);
  } catch { /* storage blocked: the name lasts this visit */ }
  return coinDevice = fresh;
}
type CoinFlow = NonNullable<RelicState['coinFlow']>;
const cleanFlow = (v: unknown): CoinFlow => Object.fromEntries(Object.entries(v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, { out?: unknown; in?: unknown } | null> : {})
  .filter(([id, f]) => /^[a-z0-9]{3,8}$/.test(id) && !!f && typeof f === 'object').slice(0, 40).map(([id, f]) => [id, { out: keyCounter(f!.out), in: keyCounter(f!.in) }]));
/** Notes coins that moved on this device. */
function flow(s: RelicState, way: 'out' | 'in', amount: number): CoinFlow {
  const id = deviceName(), all = s.coinFlow ?? {}, mine = all[id] ?? { out: 0, in: 0 };
  return { ...all, [id]: { ...mine, [way]: mine[way] + amount } };
}
/** What `base` has to give up for coins spent in the other copy that it never saw. Coins that copy also earned cover the bill first. */
function unseenSpending(base: CoinFlow, other: CoinFlow): number {
  let out = 0, earned = 0;
  for (const [id, f] of Object.entries(other)) { out += Math.max(0, f.out - (base[id]?.out ?? 0)); earned += Math.max(0, f.in - (base[id]?.in ?? 0)); }
  return Math.max(0, out - earned);
}
const mergeFlow = (a: CoinFlow, b: CoinFlow): CoinFlow => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])]
  .map(id => [id, { out: Math.max(a[id]?.out ?? 0, b[id]?.out ?? 0), in: Math.max(a[id]?.in ?? 0, b[id]?.in ?? 0) }]));
const keyCounters = (v: unknown): Record<string, number> => Object.fromEntries(Object.entries(v && typeof v === 'object' && !Array.isArray(v) ? v : {}).map(([k, n]) => [k, keyCounter(n)]));
const empty = (): RelicState => ({ v: 1, spins: 0, coins: 0, owned: {}, secrets: [], granted: [], history: [], upgraded: [], equipped: [], slotsBought: 0, pity: { epic: 0, legendary: 0, mythic: 0, lucky: 0 }, opens: 0, ledger: [], rewards: [] });

export function loadRelics(read: Read = localRead): RelicState {
  try {
    const r = JSON.parse(read(RELICS_KEY) ?? 'null') as RelicState | null;
    if (r && r.v === 1) {
      const base: RelicState = { ...empty(), ...r, ...(r.coinFlow ? { coinFlow: cleanFlow(r.coinFlow) } : {}), ...(r.statues ? { statues: cleanStatues(r.statues) } : {}), ...(r.nights ? { nights: cleanNights(r.nights) } : {}), deliveries: cleanDeliveries(r.deliveries), adRewards: cleanAdRewards(r.adRewards), gems: gemBalance(r), gemLedger: gemEntries(r), mastery: Array.isArray(r.mastery) ? r.mastery.filter(id => RELIC_BY_ID.get(id)?.rarity === 'mythic') : [], eventKeys: keyCounters(r.eventKeys), eventKeysUsed: keyCounters(r.eventKeysUsed), owned: r.owned ?? {}, secrets: (r.secrets ?? []).filter(s => SECRET_BY_ID.has(s)), granted: r.granted ?? [], history: r.history ?? [],
        upgraded: (r.upgraded ?? []).filter(id => RELIC_BY_ID.has(id)), pity: { ...empty().pity, ...r.pity }, ledger: r.ledger ?? [], rewards: r.rewards ?? [], slotsBought: Math.max(0, Math.min(EXTRA_SLOTS, r.slotsBought ?? 0)), opens: r.opens ?? 0, equipped: [], fused: Object.fromEntries(Object.entries(r.fused ?? {}).filter(([id, n]) => RELIC_BY_ID.has(id) && Number.isInteger(n) && n > 0)), luckySpins: Math.max(0, Math.floor(Number(r.luckySpins) || 0)) };
      // Saves from before slots: the best relics you own go in.
      return withEarnedSecrets({ ...base, equipped: Array.isArray(r.equipped) ? r.equipped.filter(id => (base.owned[id] ?? 0) > 0 && RELIC_BY_ID.has(id)).slice(0, slotCount(base)) : autoEquip(base) });
    }
  } catch { /* fall through */ }
  return empty();
}
export function saveRelics(s: RelicState): void {
  try { localStorage.setItem(RELICS_KEY, JSON.stringify(s)); } catch { /* storage blocked */ }
  try { window.dispatchEvent(new Event(RELICS_EVENT)); } catch { /* no window (tests) */ }
}

/** Luck from one relic: its rarity's luck (+50% upgraded), or a little a copy for a stacking relic; `power` is 2 with the 15th slot. */
export function relicLuck(relic: Relic, count: number, upgraded: boolean | number = false, power = 1): number {
  if (count <= 0) return 0;
  const raw = relic.stack ? Math.min(count, STACK_MAX) * STACK_LUCK : RELIC_RARITY[relic.rarity].luck * (1 + Math.min(2, Number(upgraded)) * 0.5);
  return Math.round(raw * (relic.rarity === 'mythic' ? MYTHIC_LUCK_SCALE : RELIC_LUCK_SCALE) * power * 100) / 100;
}
/* ---- Slots: only the relics in your slots add luck. Ten to start, five more to buy. ---- */

export const BASE_SLOTS = 10;
export const EXTRA_SLOTS = 5;
/** Prices of the 11th to 15th slots. The 15th is the big one: it doubles only the relic in slot 15. */
export const SLOT_PRICES = [1000, 2000, 3500, 5000, 2_500_000];
export const MAX_SLOTS = BASE_SLOTS + EXTRA_SLOTS;
export const slotCount = (s: Pick<RelicState, 'slotsBought'>) => BASE_SLOTS + Math.max(0, Math.min(EXTRA_SLOTS, s.slotsBought ?? 0));
/** 2 once the 15th slot is bought: only the relic equipped in slot 15 gives twice the luck. */
export const relicPower = (s: { slotsBought?: number; equipped?: string[] }, id?: string) => (id && slotCount({ slotsBought: s.slotsBought ?? 0 }) >= MAX_SLOTS && s.equipped?.[14] === id ? 2 : 1);
type LuckView = Pick<RelicState, 'owned'> & { upgraded?: string[]; mastery?: string[]; equipped?: string[]; slotsBought?: number };
const luckOf = (s: LuckView, id: string) => { const r = RELIC_BY_ID.get(id); return r ? relicLuck(r, s.owned[id] ?? 0, upgradeLevel(s, id), relicPower(s, id)) : 0; };
/** The best relics you own, as many as fit. */
export function autoEquip(s: LuckView): string[] {
  const base = { ...s, equipped: [] };
  const ids = Object.keys(s.owned).filter(id => (s.owned[id] ?? 0) > 0 && RELIC_BY_ID.has(id)).sort((a, b) => luckOf(base, b) - luckOf(base, a)).slice(0, slotCount({ slotsBought: s.slotsBought ?? 0 }));
  if (ids.length === MAX_SLOTS) [ids[0], ids[14]] = [ids[14], ids[0]];
  return ids;
}
export function buySlot(state: RelicState): RelicState | null {
  if (state.slotsBought >= EXTRA_SLOTS) return null;
  const price = SLOT_PRICES[state.slotsBought];
  if (state.coins < price) return null;
  const next = spend({ ...state, slotsBought: state.slotsBought + 1 }, price, `Relic slot ${BASE_SLOTS + state.slotsBought + 1}`);
  // The new slot takes your best relic that isn't in one yet.
  const spare = autoEquip({ ...next, slotsBought: EXTRA_SLOTS }).find(id => !next.equipped.includes(id));
  return spare ? { ...next, equipped: [...next.equipped, spare] } : next;
}
export function equipRelic(state: RelicState, id: string): RelicState | null {
  if (!(state.owned[id] > 0) || state.equipped.includes(id) || state.equipped.length >= slotCount(state)) return null;
  return { ...state, equipped: [...state.equipped, id] };
}
export const unequipRelic = (state: RelicState, id: string): RelicState => ({ ...state, equipped: state.equipped.filter(x => x !== id) });
/** Puts a newly found relic in a free slot. */
const fillSlot = (s: RelicState, id: string): RelicState => (s.equipped.includes(id) || s.equipped.length >= slotCount(s) ? s : { ...s, equipped: [...s.equipped, id] });

/* ---- Sets: hold every relic in a set for bonus luck. ---- */

export interface RelicSet { id: string; name: string; relics: string[]; bonus: number }
export const RELIC_SETS: RelicSet[] = [
  { id: 'finalsNight', name: 'Finals Night', relics: ['game7Ball', 'champagne', 'buzzerClock', 'paradeConfetti'], bonus: 2 },
  { id: 'streetBall', name: 'Street Ball', relics: ['netScrap', 'chalkBag', 'wristband', 'mouthguard', 'luckySocks'], bonus: 2 },
  { id: 'oldArena', name: 'The Old Arena', relics: ['floorboard', 'lockerPlate', 'tunnelSign', 'clockBulb', 'ticketStub'], bonus: 2 },
  { id: 'draftDay', name: 'Draft Day', relics: ['draftCap', 'rookieCard', 'rookiePack', 'scoutNotes'], bonus: 2 },
  { id: 'coachesRoom', name: 'The Coaches\' Room', relics: ['clipboard', 'playbook', 'coachTie', 'lastWhiteboard', 'whistle'], bonus: 2 },
  { id: 'hallOfFame', name: 'Hall of Fame', relics: ['hofBallot', 'hofJacket', 'retiredJersey', 'banner', 'mvpBall'], bonus: 3 },
  { id: 'origins', name: 'Origins', relics: ['firstBall', 'peachBasket', 'firstJumpBall'], bonus: 5 },
];
export const setComplete = (s: Pick<RelicState, 'owned'>, set: RelicSet) => set.relics.every(id => (s.owned[id] ?? 0) > 0);
export const setBonus = (s: Pick<RelicState, 'owned'>) => RELIC_SETS.reduce((n, set) => n + (setComplete(s, set) ? set.bonus : 0), 0);

/** Total luck in percent: the relics in your slots (stacking relics per copy, up to five), plus complete sets. */
export function luckPercent(s: LuckView): number {
  const active = s.equipped ?? autoEquip(s);
  const total = active.reduce((n, id) => n + luckOf(s, id), 0) + setBonus(s);
  return Math.round(total * 100) / 100;
}
/** Can another copy of this relic still add luck? */
export const canGain = (s: Pick<RelicState, 'owned'>, r: Relic) => (s.owned[r.id] ?? 0) < (r.stack ? STACK_MAX : 1);
/* ---- The relic of the week: one relic gets +50% luck while it's in a slot. ---- */

export const WEEKLY_BOOST = 0.5;
/** This week's relic (the same for everyone; a new one every Monday, UTC). Stacking relics never get it. */
export function relicOfWeek(now = new Date()): Relic {
  const pool = RELICS.filter(r => !r.stack);
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7)));
  const week = Math.floor(monday.getTime() / (7 * 86_400_000));
  return pool[((week * 2654435761) >>> 0) % pool.length];
}
/** The extra luck this week's relic gives you (0 unless it's in a slot). */
export function weeklyLuck(s: LuckView, now = new Date()): number {
  const r = relicOfWeek(now), active = s.equipped ?? autoEquip(s);
  return active.includes(r.id) ? Math.round(luckOf(s, r.id) * WEEKLY_BOOST * 100) / 100 : 0;
}
/** The slots with the most luck you can have right now: this week's relic counts with its boost, and slot 15 doubles the relic that gains most from it. */
export function equipBest(s: RelicState, now = new Date()): RelicState {
  const week = relicOfWeek(now).id, round = (n: number) => Math.round(n * 100) / 100, slots = slotCount(s);
  const worth = (id: string, power: number) => { const luck = relicLuck(RELIC_BY_ID.get(id)!, s.owned[id] ?? 0, upgradeLevel(s, id), power); return luck + (id === week ? round(luck * WEEKLY_BOOST) : 0); };
  const all = Object.keys(s.owned).filter(id => (s.owned[id] ?? 0) > 0 && RELIC_BY_ID.has(id)).sort((a, b) => worth(b, 1) - worth(a, 1) || a.localeCompare(b));
  const best = all.slice(0, slots);
  if (best.length < MAX_SLOTS) return { ...s, equipped: best };
  const top = best.reduce((a, b) => worth(b, 2) - worth(b, 1) > worth(a, 2) - worth(a, 1) ? b : a);
  return { ...s, equipped: [...best.filter(id => id !== top), top] };
}
export const unequipAll = (s: RelicState): RelicState => ({ ...s, equipped: [] });

/** All your luck: the relics, sets and this week's relic (no cap). */
export const totalLuck = (s: LuckView, now = new Date()) => getOwnerLuck() ?? Math.round((luckPercent(s) + weeklyLuck(s, now)) * 100) / 100;

/* ---- Fusing: five spare copies of one rarity make a relic of the next rarity up. ---- */

export const FUSE_COST = 5;
export const fuseCost = (rarity: RelicRarity) => rarity === 'legendary' ? 25 : FUSE_COST;
/** Spare copies (beyond the first) of the non-stacking relics of a rarity that haven't been fused yet. */
export function spareCopies(s: Pick<RelicState, 'owned' | 'fused'>, rarity: RelicRarity): number {
  return RELICS.filter(r => r.rarity === rarity && !r.stack).reduce((n, r) => n + Math.max(0, (s.owned[r.id] ?? 0) - 1 - (s.fused?.[r.id] ?? 0)), 0);
}
/** Fuses five spare copies of a rarity into a relic one rarity higher (one you don't have yet, when there is one). */
export function fuseDuplicates(state: RelicState, rarity: RelicRarity, rand: () => number = Math.random): { state: RelicState; result: SpinResult } | null {
  const up = RARITY_ORDER[RARITY_ORDER.indexOf(rarity) + 1];
  if (!up || spareCopies(state, rarity) < fuseCost(rarity)) return null;
  // Use up spares from the relics with the most copies first.
  const fused = { ...(state.fused ?? {}) };
  let left = fuseCost(rarity);
  for (const r of RELICS.filter(x => x.rarity === rarity && !x.stack).sort((a, b) => (state.owned[b.id] ?? 0) - (state.owned[a.id] ?? 0))) {
    const spare = Math.max(0, (state.owned[r.id] ?? 0) - 1 - (fused[r.id] ?? 0)), take = Math.min(spare, left);
    if (take > 0) { fused[r.id] = (fused[r.id] ?? 0) + take; left -= take; }
    if (!left) break;
  }
  const pool = RELICS.filter(r => r.rarity === up);
  const fresh = pool.filter(r => canGain(state, r));
  const from = fresh.length ? fresh : pool;
  const relic = from[Math.floor(rand() * from.length)] ?? from[0];
  const duplicate = !canGain(state, relic), coins = duplicate ? RELIC_RARITY[up].coins : 0, count = (state.owned[relic.id] ?? 0) + 1;
  const result: SpinResult = { kind: 'relic', id: relic.id, rarity: up, duplicate, coins, ...(relic.stack ? { stack: Math.min(count, STACK_MAX) } : {}) };
  let next = fillSlot({ ...earn(state, coins, `Duplicate ${relic.name}`), owned: { ...state.owned, [relic.id]: count }, fused }, relic.id);
  if (['epic','legendary','mythic','secret'].includes(result.rarity)) next = noteRelicFeat50(next, RELICS, state.equipped, { rareDraw: true });
  next = withEarnedSecrets({ ...next, history: [...next.history, { ...result, at: Date.now() }].slice(-50) });
  return { state: next, result };
}

/** Luck as a fraction (0.12 = +12%), for the modes (this week's relic included). */
export const luckFactor = (read: Read = localRead) => totalLuck(loadRelics(read)) / 100;
export const hasSecret = (id: SecretId, read: Read = localRead) => loadRelics(read).secrets.includes(id);

/** Adds `n` spins for a result, once per `key` (e.g. "hunt-won:12345"). Returns the new state. */
export function grantSpins(state: RelicState, key: string, n = 1): RelicState {
  if (n <= 0 || state.granted.includes(key)) return state;
  return { ...state, spins: state.spins + n, granted: [...state.granted, key].slice(-2000) };
}
/** Grants and saves in one go. */
export function awardSpins(key: string, n = 1, read: Read = localRead): number {
  const before = loadRelics(read);
  const after = grantSpins(before, key, n);
  if (after !== before) saveRelics(after);
  return after.spins - before.spins;
}

/** A finished run's reward: spins, coins and maybe a secret relic for a feat. Pays once per key. */
export function grantReward(state: RelicState, key: string, r: { spins: number; coins: number; secret?: SecretId; why?: string }): RelicState {
  if (state.granted.includes(key)) return state;
  const secret = r.secret && !state.secrets.includes(r.secret) ? r.secret : undefined;
  let s: RelicState = { ...state, spins: state.spins + Math.max(0, r.spins), granted: [...state.granted, key].slice(-2000) };
  s = earn(s, r.coins, r.why ?? 'Run reward');
  if (secret) s = { ...s, secrets: [...s.secrets, secret] };
  return { ...s, rewards: [...s.rewards, { key, spins: Math.max(0, r.spins), coins: s.coins - state.coins, ...(secret ? { secret } : {}) }].slice(-20) };
}
/** What a run paid (for its end screen). */
export const rewardOf = (s: RelicState, key: string) => s.rewards.find(r => r.key === key);

/** A Lucky Spin's odds: no Commons, and Epic, Legendary and Mythic twice as likely (then scaled to 100%). */
export const LUCKY_ODDS: Record<RelicRarity, number> = (() => {
  const raw = { common: 0, rare: RELIC_RARITY.rare.odds, epic: RELIC_RARITY.epic.odds * 1.5, legendary: RELIC_RARITY.legendary.odds * 1.5, mythic: RELIC_RARITY.mythic.odds * 1.5 };
  const sum = Object.values(raw).reduce((a, b) => a + b, 0);
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v / sum])) as Record<RelicRarity, number>;
})();

/** The rarity a roll lands on (roll in [0, 1)). */
export function rarityFor(roll: number, lucky = false): RelicRarity {
  let acc = 0;
  for (const r of [...RARITY_ORDER].reverse()) { acc += lucky ? LUCKY_ODDS[r] : RELIC_RARITY[r].odds; if (roll < acc) return r; }
  return lucky ? 'rare' : 'common';
}

/* ---- Coins ---- */

const LEDGER_MAX = 40;
/** Equipped relics add coin income once each, independent of spare-copy count. */
export function relicCoinBoost(s: RelicState): number {
  return [...new Set(s.equipped)].reduce((sum, id) => {
    const r = RELIC_BY_ID.get(id);
    if (!r || !(s.owned[id] > 0)) return sum;
    const base = r.rarity === 'mythic' ? 6.25 : RARITY_ORDER.indexOf(r.rarity) + 1;
    return sum + base * (1 + upgradeLevel(s, id) * 0.5) * relicPower(s, id);
  }, 0);
}
export const earn = (s: RelicState, amount: number, why: string, multiplier = rewardMultiplier('coins')): RelicState => {
  if (!Number.isFinite(amount) || amount <= 0) return s;
  const paid = Math.round(amount * (1 + relicCoinBoost(s) / 100) * multiplier);
  return { ...s, coins: s.coins + paid, coinFlow: flow(s, 'in', paid), ledger: [...s.ledger, { at: Date.now(), amount: paid, why }].slice(-LEDGER_MAX) };
};
/** `lasting` is false for a purchase a sync can still lose (a Relic Spin kept for later): that one isn't billed on the other device. */
const spend = (s: RelicState, amount: number, why: string, lasting = true): RelicState => ({ ...s, coins: s.coins - amount, ...(lasting ? { coinFlow: flow(s, 'out', amount) } : {}), ledger: [...s.ledger, { at: Date.now(), amount: -amount, why }].slice(-LEDGER_MAX) });
export const DAILY_COINS = Math.round(25 * INCOME_RATE);
/** The daily coins, once a day. */
export function collectDailyCoins(state: RelicState, day = new Date().toISOString().slice(0, 10)): RelicState {
  if (state.dailyCoins === day) return state;
  return { ...earn(state, DAILY_COINS, 'Daily visit'), dailyCoins: day };
}

/* ---- Pity: unlucky streaks end. ---- */

/** A spin that hasn't landed this rarity (or better) in this many spins lands it. */
export const PITY: { epic: number; legendary: number; mythic: number } = { epic: 10, legendary: 50, mythic: 500 };
/** Every this-many-th Lucky Spin lands Legendary or better. */
export const LUCKY_PITY = 10;
/** The one-time hidden guarantee: the 50th spin you ever open uncovers a secret relic. Not shown anywhere. */
const SECRET_PITY_AT = 50;
const RANK: Record<RelicRarity, number> = { common: 0, rare: 1, epic: 2, legendary: 3, mythic: 4 };
function withPity(state: RelicState, rarity: RelicRarity, lucky: boolean): RelicRarity {
  const p = state.pity;
  if (p.mythic + 1 >= PITY.mythic) return 'mythic';
  let r = rarity;
  if (lucky && (p.lucky + 1) % LUCKY_PITY === 0 && RANK[r] < RANK.legendary) r = 'legendary';
  if (p.legendary + 1 >= PITY.legendary && RANK[r] < RANK.legendary) r = 'legendary';
  if (p.epic + 1 >= PITY.epic && RANK[r] < RANK.epic) r = 'epic';
  return r;
}
const nextPity = (p: RelicState['pity'], landed: RelicRarity | null, lucky: boolean): RelicState['pity'] => {
  const k = landed ? RANK[landed] : -1;
  return { epic: k >= RANK.epic ? 0 : p.epic + 1, legendary: k >= RANK.legendary ? 0 : p.legendary + 1, mythic: k >= RANK.mythic ? 0 : p.mythic + 1, lucky: p.lucky + (lucky ? 1 : 0) };
};

/** What a spin opened: one relic, or two in the Double Relics weekly event (`bonus` is the second). */
export interface SpinOutcome { state: RelicState; result: SpinResult; bonus?: SpinResult }
/** One spin: two relics during the Double Relics event, each counting toward the guarantees. */
function openSpin(state: RelicState, rand: () => number, lucky: boolean, now: Date): SpinOutcome {
  const first = roll(state, rand, lucky);
  if (!isEvent('doubleRelics', now)) return first;
  const second = roll(first.state, rand, lucky);
  return { state: second.state, result: first.result, bonus: second.result };
}

/** Spends a spin. `rand` is called for the secret check, the rarity and the relic. */
export function spinRelic(state: RelicState, rand: () => number = Math.random, now = new Date()): SpinOutcome | null {
  if (state.spins <= 0) return null;
  return openSpin({ ...state, spins: state.spins - 1 }, rand, false, now);
}

function roll(state: RelicState, rand: () => number, lucky: boolean, event?: HolidayId, ultra = false): { state: RelicState; result: SpinResult } {
  const lockedSecrets = SECRET_RELICS.filter(r => !r.earnedOnly && (event ? r.event === event : !r.event) && !state.secrets.includes(r.id));
  const opens = state.opens + 1;
  const secretPity = !state.secretPityDone && opens >= SECRET_PITY_AT && lockedSecrets.length > 0;
  let result: SpinResult;
  let next: RelicState = { ...state, opens, ...(secretPity ? { secretPityDone: true } : {}) };
  if (lockedSecrets.length && (secretPity || rand() < (ultra ? 0.01 : SECRET_CHANCE * (event ? 2 : lucky ? 1.5 : 1)))) {
    const sec = lockedSecrets[Math.floor(rand() * lockedSecrets.length)] ?? lockedSecrets[0];
    result = { kind: 'secret', id: sec.id, rarity: 'secret', duplicate: false, coins: 0 };
    next = { ...next, secrets: [...next.secrets, sec.id], pity: nextPity(next.pity, null, lucky) };
  } else {
    const rarity = withPity(state, (ultra ? ultraRarity(rand()) : rarityFor(event ? rand() / 2 : rand(), lucky)), lucky);
    const pool = RELICS.filter(r => r.rarity === rarity);
    const relic = pool[Math.floor(rand() * pool.length)] ?? pool[0];
    const duplicate = !canGain(state, relic);
    const coins = duplicate ? RELIC_RARITY[rarity].coins : 0;
    const count = (state.owned[relic.id] ?? 0) + 1;
    result = { kind: 'relic', id: relic.id, rarity, duplicate, coins, ...(relic.stack ? { stack: Math.min(count, STACK_MAX) } : {}) };
    next = fillSlot({ ...earn(next, coins, `Duplicate ${relic.name}`), owned: { ...next.owned, [relic.id]: count }, pity: nextPity(next.pity, rarity, lucky) }, relic.id);
  }
  if (lucky) result = { ...result, lucky: true };
  // Any spin can also drop a secret cosmetic (a separate draw, after the relic).
  const lockedLooks = SECRET_COSMETIC_KEYS.filter(k => !(next.cosmetics ?? []).includes(k));
  if (lockedLooks.length && rand() < SECRET_COSMETIC_CHANCE * (event || lucky ? 2 : 1) * (isEvent('secretWeek') ? 3 : 1)) {
    const key = lockedLooks[Math.floor(rand() * lockedLooks.length)] ?? lockedLooks[0];
    result = { ...result, cosmetic: key };
    next = { ...next, cosmetics: [...(next.cosmetics ?? []), key] };
  }
  if (['epic','legendary','mythic','secret'].includes(result.rarity)) next = noteRelicFeat50(next, RELICS, state.equipped, { rareDraw: true });
  next = withEarnedSecrets({ ...next, history: [...next.history, { ...result, at: Date.now() }].slice(-50) });
  return { state: next, result };
}

/** Opens up to `n` spins in a row (each one two relics in the Double Relics event). */
export function spinMany(state: RelicState, n: number, rand: () => number = Math.random, now = new Date()): { state: RelicState; results: SpinResult[] } {
  let s = state; const results: SpinResult[] = [];
  for (let i = 0; i < n; i++) { const out = spinRelic(s, rand, now); if (!out) break; s = out.state; results.push(out.result, ...(out.bonus ? [out.bonus] : [])); }
  return { state: s, results };
}

/* ---- The shop: coins buy spins, Lucky Spins, the daily relics and upgrades. ---- */

export const SPIN_PRICE = 200;
export const LUCKY_SPIN_PRICE = 1000;
/** Daily-shop prices, Common first and rising with rarity. */
export const RELIC_PRICE: Record<RelicRarity, number> = { common: 750, rare: 1500, epic: 3000, legendary: 6000, mythic: 12000 };
/** Upgrading a relic that doesn't stack: +50% of its luck. */
export const UPGRADE_PRICE: Record<RelicRarity, number> = { common: 150, rare: 600, epic: 1200, legendary: 2500, mythic: 5000 };
export const SHOP_SIZE = 3;
/** How often each rarity shows up in the daily shop. */
const SHOP_WEIGHTS: Record<RelicRarity, number> = { common: 45, rare: 30, epic: 15, legendary: 8, mythic: 2 };

/** A price after a pet's discount (0 to 0.1, see pets.ts). */
export const discounted = (price: number, discount = 0) => Math.round(price * (1 - Math.max(0, Math.min(0.1, discount))));
export function buySpin(state: RelicState, discount = 0): RelicState | null {
  const price = discounted(SPIN_PRICE, discount);
  if (state.coins < price) return null;
  return spend({ ...state, spins: state.spins + 1 }, price, 'Relic Spin', false);
}
/** Adds free Lucky Spins (the Season Pass). */
export const grantLuckySpins = (state: RelicState, n: number): RelicState => (n > 0 ? { ...state, luckySpins: (state.luckySpins ?? 0) + n } : state);
/** Uses a free Lucky Spin, if you have one. */
export function freeLuckySpin(state: RelicState, rand: () => number = Math.random, now = new Date()): SpinOutcome | null {
  if ((state.luckySpins ?? 0) <= 0) return null;
  return openSpin({ ...state, luckySpins: (state.luckySpins ?? 0) - 1 }, rand, true, now);
}
/** Pays for a Lucky Spin (less a pet's discount) and spins it straight away. */
export function luckySpin(state: RelicState, rand: () => number = Math.random, discount = 0, now = new Date()): SpinOutcome | null {
  const price = discounted(LUCKY_SPIN_PRICE, discount);
  if (state.coins < price) return null;
  return openSpin(spend(state, price, 'Lucky Spin'), rand, true, now);
}

export const shopDay = (now = new Date()) => now.toISOString().slice(0, 10);
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** Today's shop (rolled once a day, from relics that can still add luck for you). Returns the same state when current. */
export function refreshShop(state: RelicState, day = shopDay(), rand: () => number = Math.random): RelicState {
  if (state.shop?.day === day) return state;
  const salt = state.salt ?? Math.floor(rand() * 1e9);
  const r = seeded(hash(`${day}:${salt}`));
  const offers: string[] = [];
  for (let tries = 0; offers.length < SHOP_SIZE && tries < 60; tries++) {
    let x = r() * 100, rarity: RelicRarity = 'common';
    for (const k of RARITY_ORDER) { x -= SHOP_WEIGHTS[k]; if (x < 0) { rarity = k; break; } }
    const pool = RELICS.filter(p => p.rarity === rarity && canGain(state, p) && !offers.includes(p.id));
    if (pool.length) offers.push(pool[Math.floor(r() * pool.length)].id);
  }
  return { ...state, salt, shop: { day, offers, bought: [] } };
}
/** Buys one of today's relics. */
export function buyRelic(state: RelicState, id: string): RelicState | null {
  const relic = RELIC_BY_ID.get(id);
  if (!relic || !state.shop?.offers.includes(id) || state.shop.bought.includes(id) || !canGain(state, relic)) return null;
  const price = RELIC_PRICE[relic.rarity];
  if (state.coins < price) return null;
  return fillSlot({ ...spend(state, price, relic.name), owned: { ...state.owned, [id]: (state.owned[id] ?? 0) + 1 }, shop: { ...state.shop, bought: [...state.shop.bought, id] } }, id);
}
/* ---- Shop cosmetics: three a day, priced high (the list and prices live in shopCosmetics.ts). ---- */

export const COSMETIC_SHOP_SIZE = 3;
/** Today's three cosmetics, from the ones you don't own yet (rolled once a day; the same all day). */
export function refreshCosmeticShop(state: RelicState, catalog: { key: string; weight: number }[], day = shopDay(), rand: () => number = Math.random): RelicState {
  if (state.cosmeticShop?.day === day) return state;
  const salt = state.salt ?? Math.floor(rand() * 1e9);
  const r = seeded(hash(`cosmetics:${day}:${salt}`));
  const pool = catalog.filter(c => !(state.cosmetics ?? []).includes(c.key));
  const offers: string[] = [];
  while (offers.length < COSMETIC_SHOP_SIZE && offers.length < pool.length) {
    const left = pool.filter(c => !offers.includes(c.key));
    let x = r() * left.reduce((n, c) => n + c.weight, 0);
    const pick = left.find(c => (x -= c.weight) < 0) ?? left[left.length - 1];
    offers.push(pick.key);
  }
  return { ...state, salt, cosmeticShop: { day, offers } };
}
/** Buys one of today's cosmetics for good. Null when it isn't on offer, already yours, or too dear. */
export function buyCosmetic(state: RelicState, key: string, price: number, name: string): RelicState | null {
  if (!state.cosmeticShop?.offers.includes(key) || (state.cosmetics ?? []).includes(key) || state.coins < price) return null;
  return { ...spend(state, price, name), cosmetics: [...(state.cosmetics ?? []), key] };
}

/** Stars or unstars a shop cosmetic. */
export const toggleWish = (state: RelicState, key: string): RelicState =>
  ({ ...state, wishlist: (state.wishlist ?? []).includes(key) ? (state.wishlist ?? []).filter(k => k !== key) : [...(state.wishlist ?? []), key] });
/** Starred cosmetics on offer today that you don't own yet. */
export const wishedToday = (state: RelicState): string[] => (state.cosmeticShop?.offers ?? []).filter(k => (state.wishlist ?? []).includes(k) && !(state.cosmetics ?? []).includes(k));

export const upgradeLevel = (s: { upgraded?: string[]; mastery?: string[] }, id: string) => s.mastery?.includes(id) ? 2 : s.upgraded?.includes(id) ? 1 : 0;
export const upgradeCost = (s: RelicState, r: Relic, discount = 0) => upgradeLevel(s, r.id) === 1 && r.rarity === 'mythic' ? { coins: 100_000, gems: 50 } : { coins: discounted(UPGRADE_PRICE[r.rarity], discount), gems: 0 };
export const canUpgrade = (state: RelicState, relic: Relic) => !relic.stack && (state.owned[relic.id] ?? 0) > 0 && upgradeLevel(state, relic.id) < (relic.rarity === 'mythic' ? 2 : 1);
/** Upgrades a relic you own that doesn't stack: +50% luck. */
export function upgradeRelic(state: RelicState, id: string, discount = 0): RelicState | null {
  const relic = RELIC_BY_ID.get(id);
  if (!relic || !canUpgrade(state, relic)) return null;
  const cost = upgradeCost(state, relic, discount);
  if (state.coins < cost.coins || (state.gems ?? 0) < cost.gems) return null;
  return { ...changeGems(spend(state, cost.coins, `Upgrade ${relic.name}`), -cost.gems), upgraded: [...new Set([...state.upgraded, id])], mastery: upgradeLevel(state, id) === 1 ? [...new Set([...(state.mastery ?? []), id])] : state.mastery };
}
/** Spends coins on something outside the vault (a pet's second ability). Null when there aren't enough. */
export function spendCoins(state: RelicState, price: number, why: string): RelicState | null {
  return state.coins < price ? null : spend(state, price, why);
}

/**
 * Two copies of the vault (this device and the cloud): the collection is a union (the most copies of each relic,
 * every secret, upgrade and paid reward), while spins, coins, slots, pity and the shop come from the copy that has
 * done more, so nothing can be spent twice.
 */
const mergeMax = (a: Record<string, number> = {}, b: Record<string, number> = {}) => { const out = { ...b }; for (const [k, v] of Object.entries(a)) out[k] = Math.max(v, out[k] ?? 0); return out; };
export function mergeRelics(a: RelicState, b: RelicState): RelicState {
  // Bring both snapshots up to the same receipt set before choosing balances/merging inventory.
  // Otherwise a stale snapshot with more unrelated activity could silently erase a collected gift.
  const deliveries = Object.values({ ...cleanDeliveries(b.deliveries), ...cleanDeliveries(a.deliveries) });
  a = applyDeliveries(a, deliveries); b = applyDeliveries(b, deliveries);
  const progress = (s: RelicState) => s.opens * 4 + s.granted.length * 2 + s.ledger.length;
  const [base, other] = progress(b) > progress(a) ? [b, a] : [a, b];
  const owned: Record<string, number> = { ...other.owned };
  for (const [id, n] of Object.entries(base.owned)) owned[id] = Math.max(n, owned[id] ?? 0);
  const uniq = <T,>(xs: T[]) => [...new Set(xs)];
  const gemLedger = { ...gemEntries(other), ...gemEntries(base) };
  // Coins come from the copy that did more, less whatever the other device spent that this copy never saw.
  const flows = [cleanFlow(base.coinFlow), cleanFlow(other.coinFlow)] as const, coinFlow = mergeFlow(...flows);
  const merged: RelicState = { ...base, coins: Math.max(0, base.coins - unseenSpending(...flows)), ...(Object.keys(coinFlow).length ? { coinFlow } : {}), ...(a.statues || b.statues ? { statues: mergeStatues(base.statues, other.statues) } : {}), ...(a.nights || b.nights ? { nights: cleanNights([...(other.nights ?? []), ...(base.nights ?? [])]) } : {}), adRewards: cleanAdRewards([...cleanAdRewards(a.adRewards), ...cleanAdRewards(b.adRewards)]), gemLedger, gems: gemBalance({ gemLedger }), chestDay: [a.chestDay ?? '', b.chestDay ?? ''].sort().at(-1), owned, eventKeys: mergeMax(a.eventKeys, b.eventKeys), eventKeysUsed: mergeMax(a.eventKeysUsed, b.eventKeysUsed), secrets: uniq([...base.secrets, ...other.secrets]), granted: uniq([...base.granted, ...other.granted]).slice(-2000),
    feats50: mergeFeats50(a.feats50, b.feats50),
    slotsBought: Math.max(base.slotsBought ?? 0, other.slotsBought ?? 0), mastery: uniq([...(base.mastery ?? []), ...(other.mastery ?? [])]), upgraded: uniq([...base.upgraded, ...other.upgraded]), fused: mergeMax(base.fused, other.fused), cosmetics: uniq([...(base.cosmetics ?? []), ...(other.cosmetics ?? [])]), wishlist: uniq([...(base.wishlist ?? []), ...(other.wishlist ?? [])]), opens: Math.max(a.opens, b.opens), secretPityDone: !!(a.secretPityDone || b.secretPityDone), achSeeded: !!(a.achSeeded || b.achSeeded) };
  return { ...noteRelicFeat50(merged, RELICS, Object.keys(merged.feats50 ?? {}), { run: '' }), equipped: merged.equipped.filter(id => (owned[id] ?? 0) > 0).slice(0, slotCount(merged)) };
}

/** How much of the collection you hold. */
export function collectionProgress(s: RelicState): { owned: number; total: number; secrets: number } {
  return { owned: RELICS.filter(r => (s.owned[r.id] ?? 0) > 0).length, total: RELICS.length, secrets: s.secrets.length };
}

/** Good-outcome weight multiplier for spins (1 = no luck): the better rarities get this much more weight. */
export const luckMultiplier = (luck: number | undefined) => 1 + Math.max(0, luck ?? 0);

/** Event keys never spend regular spins. Only the matching active event can unlock its secrets. */
export function spinEventRelic(state: RelicState, event: HolidayId, now = new Date(), rand = Math.random): SpinOutcome | null {
  const run = activeRun(event, now);
  if (!run || eventKeysLeft(state, run.key) < 1) return null;
  return roll({ ...state, eventKeysUsed: { ...state.eventKeysUsed, [run.key]: (state.eventKeysUsed?.[run.key] ?? 0) + 1 } }, rand, false, event);
}
export function moveToPowerSlot(state: RelicState, id: string): RelicState {
  if (slotCount(state) !== MAX_SLOTS || state.equipped.length !== MAX_SLOTS || !state.equipped.includes(id)) return state;
  const equipped = [...state.equipped]; const at = equipped.indexOf(id);
  [equipped[at], equipped[14]] = [equipped[14], equipped[at]];
  return { ...state, equipped };
}

export const eventKeysLeft = (s: RelicState, key: string) => annualEventBalance(s.eventKeys ?? {}, s.eventKeysUsed ?? {}, key);

export const ULTRA_SPIN_PRICE = 20;
function ultraRarity(roll: number): RelicRarity {
  const total = RELIC_RARITY.epic.odds + RELIC_RARITY.legendary.odds + RELIC_RARITY.mythic.odds;
  return roll < RELIC_RARITY.mythic.odds / total ? 'mythic' : roll < (RELIC_RARITY.mythic.odds + RELIC_RARITY.legendary.odds) / total ? 'legendary' : 'epic';
}
export function ultraLuckySpin(s: RelicState, rand: () => number = Math.random): { state: RelicState; result: SpinResult } | null {
  if ((s.gems ?? 0) < ULTRA_SPIN_PRICE) return null;
  return roll(changeGems(s, -ULTRA_SPIN_PRICE), rand, false, undefined, true);
}
/** One manually opened chest per UTC day; permanent streak milestones remain earned. */
export function claimDailyChest(s: RelicState, now = new Date(), rand: () => number = Math.random): { state: RelicState; gems: number; results: SpinResult[] } | null {
  const day = now.toISOString().slice(0, 10);
  if (s.chestDay && s.chestDay >= day) return null;
  const gems = Math.round((12 + Math.floor(rand() * 19)) * rewardMultiplier('gems', now.getTime())), count = 2 + Math.floor(rand() * 4);
  const coinFactor = rewardMultiplier('coins', now.getTime());
  let state = earn({ ...changeGems(s, gems, `chest:${day}`), chestDay: day, spins: s.spins + 2 }, 200, 'Daily chest', coinFactor);
  const results: SpinResult[] = [];
  for (let i = 0; i < count; i++) {
    // Chest contents are relics; secret drops belong to spins and mission rewards.
    const rarity = rarityFor(rand()), pool = RELICS.filter(r => r.rarity === rarity);
    const relic = pool[Math.floor(rand() * pool.length)];
    const duplicate = !canGain(state, relic), coins = duplicate ? RELIC_RARITY[rarity].coins : 0;
    state = fillSlot({ ...earn(state, coins, `Duplicate ${relic.name}`, coinFactor), owned: { ...state.owned, [relic.id]: (state.owned[relic.id] ?? 0) + 1 } }, relic.id);
    results.push({ kind: 'relic', id: relic.id, rarity, duplicate, coins });
  }
  return { state: withEarnedSecrets(state), gems, results };
}

export function buyGemCosmetic(state: RelicState, key: string): RelicState | null {
  const item = GEM_COSMETICS.find(c => c.key === key);
  if (!item || (state.cosmetics ?? []).includes(key) || (state.gems ?? 0) < item.price) return null;
  return { ...changeGems(state, -item.price), cosmetics: [...(state.cosmetics ?? []), key] };
}

/** Immutable gem transactions prevent an older save from restoring spent gems. */
function gemEntries(s: Pick<RelicState,'gems'|'gemLedger'>): Record<string,number> {
  if (!s.gemLedger) return s.gems ? { legacy: keyCounter(s.gems) } : {};
  return Object.fromEntries(Object.entries(s.gemLedger).filter(([key,v]) => key.length <= 100 && Number.isSafeInteger(v) && Math.abs(v) <= 1000000));
}
export function gemBalance(s: Pick<RelicState,'gems'|'gemLedger'>): number { return Math.max(0,Object.values(gemEntries(s)).reduce((n,v)=>n+v,0)); }
export function changeGems(s: RelicState, amount: number, id: string = crypto.randomUUID()): RelicState {
  if (!Number.isSafeInteger(amount) || !amount || Math.abs(amount)>1000000) return s;
  const ledger=gemEntries(s); if (id in ledger || gemBalance(s)+amount<0) return s;
  ledger[id]=amount; return {...s,gemLedger:ledger,gems:gemBalance({gemLedger:ledger})};
}

/** Keep malformed cloud/local records from breaking the rewarded-ad controls. */
function cleanAdRewards(value: unknown): number[] {
  return Array.isArray(value) ? [...new Set(value.filter((t): t is number => typeof t === 'number' && Number.isSafeInteger(t) && t > 0))].sort((a,b)=>b-a).slice(0,3) : [];
}

/** Paid ten-rolls require the displayed full cost; duplicates cannot fund a partly affordable batch. */
export function premiumSpinMany(state: RelicState, kind: 'lucky' | 'ultra' | 'free', discount = 0, rand: () => number = Math.random): { state: RelicState; results: SpinResult[] } | null {
  const cost = kind === 'free' ? 10 : kind === 'ultra' ? 200 : discounted(LUCKY_SPIN_PRICE, discount) * 10;
  if ((kind === 'free' ? state.luckySpins ?? 0 : kind === 'ultra' ? state.gems ?? 0 : state.coins) < cost) return null;
  let next = state; const results: SpinResult[] = [];
  for (let i = 0; i < 10; i++) {
    const out: SpinOutcome | null = kind === 'free' ? freeLuckySpin(next, rand) : kind === 'ultra' ? ultraLuckySpin(next, rand) : luckySpin(next, rand, discount);
    if (!out) return null;
    next = out.state; results.push(out.result);
    if ('bonus' in out && out.bonus) results.push(out.bonus);
  }
  return { state: next, results };
}
