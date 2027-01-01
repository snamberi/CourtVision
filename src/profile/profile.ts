import { shopOwned } from '../relics/shopOwned';
import { rewardBonusXp } from './rewardMultipliers';
import { readActivityScore, activityScore } from './activityScore';
import { countsForCareerRewards } from '../career/modes';
import { readPickemWins, PICKEM_XP } from './pickem';
import { readDailyDraftWith, dailyDraftXp } from '../arcade/dailyDraft';
import { seasonTier, seasonRule, seasonHow } from '../retention/season';
import { readLegacy, legacyTotals } from '../storage/gmLegacy';
import { trophyNeed } from './trophyRoad';
import { avatarItem, type AvatarCategory } from './avatar';
import { loadRecords } from '../hunt/storage';
import { loadRebuildRecords } from '../simulation/rebuildChallenge';
import { loadWeeklyRecords } from '../retention/weekly';
import { loadPerfectRecords, perfectDailyDays } from '../perfect/storage';
import { readBonusLog, bonusXp } from '../retention/modeOfWeek';
import { readXpPay, modeXp, type PayMode } from './xpPay';
import { dailyGoalXp } from './dailyGoals';
import { readArcade, arcadeXp } from '../arcade/storage';
import { readMissions, missionsXp, missionsClaimed } from '../retention/missions';
import { readQuests, questsXp } from '../tutorial/quests';
import { localRead, type Read } from '../lib/kv';
import { TITLE_COLORS, titleColorOpen } from './trophyRoad';
import { hasOwnerAccess } from './ownerAccess';
import { avatarFrameDef, avatarFrameOpen, AVATAR_FRAMES, type AvatarFrameId } from './avatarFrames';
import { ICONS, NAME_COLORS, LEVEL_ROAD, ROAD_TITLES, ROAD_LOOK_NAMES, roadLevel, unlockContext, isOpen, earnedExtraTitles, iconDef, type IconId, type ColorId, type RewardKind } from './cosmetics';

/*
 * The GM Profile: one level across every mode. XP is worked out from the records each mode already keeps (GM
 * legacy, League Hunt, Rebuild, Career, weekly results, daily goals), so nothing can be counted twice, old progress
 * counts from day one, and a restored backup brings the level back with it. Levels unlock cosmetics: share-card
 * frames, court floors for Watch Game, and GM titles.
 */

export interface XpPart { id: string; label: string; xp: number; detail: string }

/** Career Mode lives in IndexedDB; its totals are cached here whenever careers are listed. */
export interface CareerXpCache {
  careers: number; retired: number; legacy: number; hallOfFame: number;
  /** For the Career achievements: first-ballot Hall of Famers, all-time Top 10 finishes, careers with an MVP, and one career's most titles and points. */
  /** Career XP in the totals above that the clock already paid for (xpPay.ts). */ old?: number;
  firstBallot?: number; top10?: number; mvpCareers?: number; mostTitles?: number; mostPoints?: number;
}
const CAREER_KEY = 'cv-profile-careers';
type CareerLike = { mode?: string; paid?: { n: number; xp: number }; retired?: { legacy: number; hallOfFame: string; rank?: number | null }; years?: { stats?: { points?: number }; awards?: { key: string }[] }[] };
/** What finished careers' records are worth for the seasons the clock paid for: that part isn't counted again. */
export const careerOldXp = (all: CareerLike[]) => Math.round(all.reduce((n, m) => n + (m.retired && m.paid ? (XP.careerRetired + Math.max(0, m.retired.legacy) + (m.retired.hallOfFame !== 'no' ? XP.careerHof : 0)) * Math.min(1, m.paid.n / Math.max(1, m.years?.length ?? 1)) : 0), 0));
/** The career summary behind XP and the Career achievements (the server builds the same one from synced careers). */
export function careerCacheOf(all: CareerLike[]): CareerXpCache {
  const old = careerOldXp(all.filter(m => countsForCareerRewards(m)));
  const metas = all.filter(countsForCareerRewards);
  const retired = metas.filter(m => m.retired);
  const awards = (m: CareerLike, key: string) => (m.years ?? []).reduce((n, y) => n + (y.awards ?? []).filter(a => a.key === key).length, 0);
  const points = (m: CareerLike) => (m.years ?? []).reduce((n, y) => n + (y.stats?.points ?? 0), 0);
  return {
    ...(old ? { old } : {}), careers: metas.length, retired: retired.length, legacy: retired.reduce((n, m) => n + Math.max(0, m.retired!.legacy), 0), hallOfFame: retired.filter(m => m.retired!.hallOfFame !== 'no').length,
    firstBallot: retired.filter(m => m.retired!.hallOfFame === 'first-ballot').length, top10: retired.filter(m => m.retired!.rank != null && m.retired!.rank <= 10).length,
    mvpCareers: retired.filter(m => awards(m, 'mvp') > 0).length, mostTitles: Math.max(0, ...retired.map(m => awards(m, 'champion'))), mostPoints: Math.max(0, ...retired.map(points)),
  };
}
export function noteCareers(metas: CareerLike[]): void {
  const next = JSON.stringify(careerCacheOf(metas));
  try {
    if (localStorage.getItem(CAREER_KEY) === next) return;
    localStorage.setItem(CAREER_KEY, next);
    window.dispatchEvent(new Event('courtvision:progress'));
  } catch { /* storage blocked */ }
}
export function careerCache(read: Read): CareerXpCache {
  try { return { careers: 0, retired: 0, legacy: 0, hallOfFame: 0, ...(JSON.parse(read(CAREER_KEY) ?? '{}') as Partial<CareerXpCache>) }; } catch { return { careers: 0, retired: 0, legacy: 0, hallOfFame: 0 }; }
}

export const XP = {
  gmSeason: 60, gmWin: 1, gmTitle: 300, achievement: 50,
  huntRun: 40, huntWin: 300, huntDaily: 40,
  rebuildAttempt: 100, rebuildStar: 75, rebuildTitle: 250,
  careerRetired: 150, careerHof: 150,
  weekly: 150,
  perfectRun: 40, perfectDaily: 40, perfectTitle: 250, perfectSeason: 1000, perfect98: 1500,
} as const;

/** XP one finished 82-0 run earns (also what the Mode of the Week doubles). */
export const perfectRunXp = (r: { champion: boolean; perfectSeason: boolean; perfect98: boolean; daily: boolean }) =>
  XP.perfectRun + (r.daily ? XP.perfectDaily : 0) + (r.champion ? XP.perfectTitle : 0) + (r.perfectSeason ? XP.perfectSeason : 0) + (r.perfect98 ? XP.perfect98 : 0);

export function xpParts(read: Read = localRead, boosted = read === localRead ? rewardBonusXp() : 0): XpPart[] {
  const gm = legacyTotals(readLegacy(read));
  const hunt = loadRecords(read);
  const daily = Object.keys(hunt.daily ?? {}).length;
  const rebuild = Object.values(loadRebuildRecords(read));
  const rbAttempts = rebuild.reduce((n, r) => n + r.attempts, 0), rbStars = rebuild.reduce((n, r) => n + r.stars, 0), rbTitles = rebuild.filter(r => r.titleIn != null).length;
  const c = careerCache(read);
  const weeks = Object.values(loadWeeklyRecords(read)).reduce((n, w) => n + (w.rebuild ? 1 : 0) + (w.career ? 1 : 0), 0);
  const goals = dailyGoalXp(read);
  const p820 = loadPerfectRecords(read), p820Days = perfectDailyDays(p820);
  const bonus = bonusXp(readBonusLog(read));
  const arcade = arcadeXp(readArcade(read));
  const missions = readMissions(read), done = missionsClaimed(missions);
  const quests = readQuests(read);
  const pickem = readPickemWins(read).length;
  const pay = readXpPay(read), more = (id: PayMode, label: string, detail: string) => { const xp = modeXp(pay, id); return xp > 0 ? [{ id, label, xp, detail }] : []; };
  const drafts = Object.values(readDailyDraftWith(read));
  return [
    { id: 'activity', label: 'Active competition', xp: activityScore(readActivityScore(read)), detail: '20 Court Score per completed run, up to five per UTC day; earned since Update 50' },
    { id: 'gm', label: 'GM leagues', xp: modeXp(pay, 'gm', gm.seasons * XP.gmSeason + gm.wins * XP.gmWin + gm.titles * XP.gmTitle) + gm.achievements * XP.achievement, detail: `${gm.seasons} season${gm.seasons === 1 ? '' : 's'} · ${gm.wins} wins · ${gm.titles} title${gm.titles === 1 ? '' : 's'} · ${gm.achievements} achievement${gm.achievements === 1 ? '' : 's'}` },
    { id: 'career', label: 'Career Mode', xp: modeXp(pay, 'career', Math.max(0, c.retired * XP.careerRetired + c.legacy + c.hallOfFame * XP.careerHof - (c.old ?? 0))), detail: `${c.retired} retired · ${c.hallOfFame} Hall of Famer${c.hallOfFame === 1 ? '' : 's'} · Legacy ${c.legacy} in all` },
    { id: 'hunt', label: 'League Hunt', xp: modeXp(pay, 'hunt', hunt.runs * XP.huntRun + hunt.wins * XP.huntWin) + daily * XP.huntDaily, detail: `${hunt.runs} run${hunt.runs === 1 ? '' : 's'} · ${hunt.wins} won · ${daily} Daily Legend${daily === 1 ? '' : 's'}` },
    { id: 'perfect', label: '82-0 Challenge', xp: modeXp(pay, 'perfect', p820.runs * XP.perfectRun + p820.titles * XP.perfectTitle) + p820Days * XP.perfectDaily + p820.perfectSeasons * XP.perfectSeason + p820.perfect98 * XP.perfect98, detail: `${p820.runs} run${p820.runs === 1 ? '' : 's'} · ${p820.titles} title${p820.titles === 1 ? '' : 's'} · ${p820.perfectSeasons} perfect season${p820.perfectSeasons === 1 ? '' : 's'}` },
    { id: 'rebuild', label: 'Rebuild Challenge', xp: modeXp(pay, 'rebuild', rbAttempts * XP.rebuildAttempt + rbStars * XP.rebuildStar + rbTitles * XP.rebuildTitle), detail: `${rbAttempts} finished · ${rbStars} star${rbStars === 1 ? '' : 's'} · ${rbTitles} rebuilt to a title` },
    ...more('survival', 'Survival', 'For the time you played'), ...more('story', 'Story Mode', 'For the time you played'), ...more('mycareer', 'Your Career', 'For the time you played'), ...more('college', 'College Coach', 'For the time you played'),
    ...more('world', 'World Games', 'For the time you played'), ...more('milestone', 'Milestone Hunt', 'For the time you played'), ...more('quick', 'Quick games, played', 'For the time you played'),
    { id: 'weekly', label: 'Weekly challenges', xp: weeks * XP.weekly, detail: `${weeks} weekly result${weeks === 1 ? '' : 's'}` },
    { id: 'daily', label: 'Daily goals', xp: goals.xp, detail: `${goals.done} goal${goals.done === 1 ? '' : 's'} done` },
    { id: 'bonus', label: 'Mode of the Week', xp: bonus.xp, detail: 'Double XP in the featured mode' },
    ...(boosted > 0 ? [{ id: 'developerBoost', label: 'XP boosts', xp: boosted, detail: 'Bonus XP earned during developer boosts' }] : []),
    { id: 'quests', label: 'Tutorial quests', xp: questsXp(quests), detail: `${quests.length} first-season lesson${quests.length === 1 ? '' : 's'} done` },
    { id: 'missions', label: 'Weekly missions', xp: missionsXp(missions), detail: `${done} mission${done === 1 ? '' : 's'} done` },
    { id: 'pickem', label: "Playoff pick'em", xp: pickem * PICKEM_XP, detail: `${pickem} right call${pickem === 1 ? '' : 's'}` },
    { id: 'dailyDraft', label: 'Daily Draft', xp: drafts.reduce((n, d) => n + dailyDraftXp(d.grade), 0), detail: `${drafts.length} draft${drafts.length === 1 ? '' : 's'} played` },
    { id: 'arcade', label: 'Quick games', xp: arcade.xp, detail: `${arcade.solved} puzzle${arcade.solved === 1 ? '' : 's'} solved · ${arcade.brackets} bracket${arcade.brackets === 1 ? '' : 's'} · ${arcade.hiloWeeks} Higher or Lower week${arcade.hiloWeeks === 1 ? '' : 's'}` },
  ];
}

export const totalXp = (parts = xpParts()) => parts.reduce((n, p) => n + p.xp, 0);

/** XP needed to go from `level` to the next: 175, 200, 225… (the level road runs to 750; see cosmetics.ts). */
export const levelCost = (level: number) => 150 + 25 * level;
export const MAX_LEVEL = 750;
export function levelFor(xp: number): { level: number; into: number; need: number } {
  let level = 1, left = xp;
  while (level < MAX_LEVEL && left >= levelCost(level)) { left -= levelCost(level); level++; }
  return { level, into: left, need: level >= MAX_LEVEL ? 0 : levelCost(level) };
}

// ---------------------------------------------------------------- cosmetics

export type FrameId = 'classic' | 'gold' | 'hardwood' | 'neon' | 'banner' | 'fire'
  | 'diamond' | 'jade' | 'pixel' | 'ice' | 'lightning' | 'ember' | 'royal' | 'galaxy' | 'rainbow' | 'legend' | 'sovereign' | 'glitch' | 'frozen' | 'inferno' | 'chalk' | 'ticket' | 'varsity' | 'mosaic';
export type FloorId = 'team' | 'planks' | 'parquet' | 'blonde' | 'midnight' | 'asphalt'
  | 'cherry' | 'sand' | 'retro' | 'herringbone' | 'ebony' | 'ice' | 'neon' | 'lava' | 'gold' | 'galaxy' | 'celestial' | 'glitch' | 'frozen' | 'inferno' | 'clay' | 'bluewood' | 'schoolgym' | 'pastel';
export type PhoneId = 'classic' | 'courtside' | 'hardwood' | 'jersey' | 'neon' | 'handheld' | 'ice' | 'gold' | 'lava' | 'galaxy' | 'diamond' | 'glitch' | 'frozen' | 'inferno' | 'bubblegum' | 'scoreboard' | 'denim' | 'mint' | 'sunset';
export interface Unlock<T extends string> { id: T; name: string; level: number; blurb: string; /** Opened on the Trophy Road at this many trophies instead of a level. */ trophies?: number; /** The game owner's account only (ownerAccess.ts); hidden from everyone else. */ staff?: boolean;
  /** Opened at this tier of a season's pass (season.ts) instead. */ season?: { season: string; tier: number };
  /** Bought with coins: its key in the relic save (relics/weeklyLooks.ts). */ shop?: string }
/** Whether a level-road, Trophy Road or Season Pass unlock is open. */
export const unlockOpen = (u: { level: number; trophies?: number; staff?: boolean; shop?: string; season?: { season: string; tier: number } }, level: number, trophies: number) =>
  hasOwnerAccess() || (!u.staff && (u.shop ? shopOwned().includes(u.shop) : u.season ? seasonTier(u.season.season) >= u.season.tier : u.trophies != null ? trophies >= u.trophies : u.level <= level));
/** How a locked unlock opens, for the pickers. */
export const unlockHow = (u: { level: number; trophies?: number; shop?: string; season?: { season: string; tier: number } }) => (u.shop ? 'Relic Shop' : u.season ? seasonHow(u.season) : u.trophies != null ? `${u.trophies.toLocaleString()} trophies` : `Level ${u.level}`);
/** Owner-only items are listed only for the owner. */
export const listedFor = <T extends { staff?: boolean }>(list: T[]) => (hasOwnerAccess() ? list : list.filter(u => !u.staff));

// Levels come from the level road (cosmetics.ts), so each reward is listed in one place.
const road = (kind: RewardKind, id: string) => roadLevel(kind, id) ?? 1;
export const FRAMES: Unlock<FrameId>[] = [
  { id: 'classic', name: 'Classic', level: 1, blurb: 'The orange Court Vision border.' },
  { id: 'gold', name: 'Gold', level: road('frame', 'gold'), blurb: 'A double gold border.' },
  { id: 'hardwood', name: 'Hardwood', level: road('frame', 'hardwood'), blurb: 'Maple planks top and bottom.' },
  { id: 'neon', name: 'Neon', level: road('frame', 'neon'), blurb: 'Arcade cyan and magenta.' },
  { id: 'banner', name: 'Banner', level: road('frame', 'banner'), blurb: 'Championship banners in the rafters.' },
  { id: 'fire', name: 'On Fire', level: road('frame', 'fire'), blurb: 'Pixel flames. For the heaters.' },
  // The Trophy Road.
  ...([['diamond', 'Diamond', 'Ice-blue double border with corner gems.'], ['jade', 'Jade', 'Green lacquer with knotted corners.'], ['pixel', '8-bit', 'Alternating pixel blocks all round.'],
    ['ice', 'Icicles', 'Frost along the top, icicles hanging.'], ['lightning', 'Lightning', 'A zigzag bolt top and bottom.'], ['ember', 'Ember', 'Glowing coals along the border.'],
    ['royal', 'Royal', 'Purple velvet and gold corners.'], ['galaxy', 'Galaxy', 'Deep space, scattered with stars.'], ['rainbow', 'Rainbow', 'Every colour, all the way round.'],
    ['legend', 'Legend', 'Gold and white with stars: the rarest frame.']] as [FrameId, string, string][]).map(([id, name, blurb]) => ({ id, name, blurb, level: 1, trophies: trophyNeed('frame', id) ?? 750_000 })),
  // The game owner's.
  { id: 'sovereign', name: 'Celestial Sovereign', level: 1, staff: true, blurb: 'Deep space, blue fire and a king\'s crown. Game Owner only.' },
  { id: 'glitch', name: 'Glitch', level: 1, season: seasonRule('frame', 'glitch'), blurb: 'Torn scanlines and a cyan-magenta channel split. Season 1.' },
  { id: 'frozen', name: 'Frozen', level: 1, season: seasonRule('frame', 'frozen', 'frozen'), blurb: 'Packed snow, hanging icicles and drifting flakes. Season 2.' },
  // The Relic Shop's weekly looks.
  { id: 'chalk', name: 'Chalkboard', level: 1, shop: 'look-frame-chalk', blurb: 'A coach\'s board with a play drawn on it.' },
  { id: 'ticket', name: 'Ticket stub', level: 1, shop: 'look-frame-ticket', blurb: 'Cream card with torn, punched edges.' },
  { id: 'varsity', name: 'Varsity stripes', level: 1, shop: 'look-frame-varsity', blurb: 'Navy wool with cream and red stripes.' },
  { id: 'mosaic', name: 'Mosaic', level: 1, shop: 'look-frame-mosaic', blurb: 'Small coloured tiles all round.' },
  { id: 'inferno', name: 'Inferno', level: 1, season: seasonRule('frame', 'inferno', 'inferno'), blurb: 'Cracked obsidian, rivers of lava and rising embers. Season 3.' },
];
export const FLOORS: Unlock<FloorId>[] = [
  { id: 'team', name: "Home team's floor", level: 1, blurb: 'Each arena keeps its own floor.' },
  { id: 'planks', name: 'Classic maple', level: road('floor', 'planks'), blurb: 'Long maple planks, every arena.' },
  { id: 'parquet', name: 'Parquet', level: road('floor', 'parquet'), blurb: 'The old Garden look.' },
  { id: 'blonde', name: 'Blonde maple', level: road('floor', 'blonde'), blurb: 'Pale, bright 90s wood.' },
  { id: 'midnight', name: 'Midnight', level: road('floor', 'midnight'), blurb: 'Dark stained wood.' },
  { id: 'asphalt', name: 'Street court', level: road('floor', 'asphalt'), blurb: 'Blacktop, outdoors.' },
  // The Trophy Road.
  ...([['cherry', 'Cherry wood', 'Rich red-brown planks.'], ['sand', 'Beach court', 'Packed sand, sun-bleached.'], ['retro', 'Retro checker', 'A 70s checkerboard.'],
    ['herringbone', 'Herringbone', 'Zigzag wood blocks.'], ['ebony', 'Ebony', 'Black wood with gold seams.'], ['ice', 'Frozen court', 'Ice tiles with frost lines.'],
    ['neon', 'Neon grid', 'A dark floor with glowing lines.'], ['lava', 'Lava floor', 'Cooled rock with glowing cracks.'], ['gold', 'Gold rush', 'Polished gold planks.'],
    ['galaxy', 'Galaxy court', 'Play among the stars.']] as [FloorId, string, string][]).map(([id, name, blurb]) => ({ id, name, blurb, level: 1, trophies: trophyNeed('floor', id) ?? 750_000 })),
  { id: 'celestial', name: 'Celestial throne', level: 1, staff: true, blurb: 'A starfield floor laced with blue fire. Game Owner only.' },
  { id: 'glitch', name: 'Corrupted court', level: 1, season: seasonRule('floor', 'glitch'), blurb: 'Black tiles, dead pixels and cyan error lines. Season 1.' },
  { id: 'frozen', name: 'Frozen rink', level: 1, season: seasonRule('floor', 'frozen', 'frozen'), blurb: 'A polished ice rink with skate marks and blue lines. Season 2.' },
  // The Relic Shop's weekly looks.
  { id: 'clay', name: 'Clay tiles', level: 1, shop: 'look-floor-clay', blurb: 'Warm terracotta tiles from an outdoor court.' },
  { id: 'bluewood', name: 'Blue stain', level: 1, shop: 'look-floor-bluewood', blurb: 'Maple planks stained deep blue.' },
  { id: 'schoolgym', name: 'School gym', level: 1, shop: 'look-floor-schoolgym', blurb: 'Honey wood with a little wear and tape.' },
  { id: 'pastel', name: 'Pastel tiles', level: 1, shop: 'look-floor-pastel', blurb: 'Pink, mint and sky playground tiles.' },
  { id: 'inferno', name: 'Lava court', level: 1, season: seasonRule('floor', 'inferno', 'inferno'), blurb: 'Black basalt with glowing lava seams. Season 3.' },
];
/** Looks for the phone on the main menu: five on the level road, five on the Trophy Road. */
export const PHONES: Unlock<PhoneId>[] = [
  { id: 'classic', name: 'Classic', level: 1, blurb: 'Matches the app look.' },
  { id: 'courtside', name: 'Courtside', level: road('phone', 'courtside'), blurb: 'Basketball orange with black seams.' },
  { id: 'hardwood', name: 'Hardwood', level: road('phone', 'hardwood'), blurb: 'A maple case with a painted line.' },
  { id: 'jersey', name: 'Home jersey', level: road('phone', 'jersey'), blurb: 'White with red and blue trim.' },
  { id: 'neon', name: 'Neon', level: road('phone', 'neon'), blurb: 'Black glass, glowing edges.' },
  { id: 'handheld', name: 'Handheld', level: road('phone', 'handheld'), blurb: 'Grey plastic and a green screen.' },
  ...([['ice', 'Frost', 'Pale blue ice with frosted corners.'], ['gold', 'Gold', 'Polished gold, for champions.'], ['lava', 'Lava', 'Black rock with glowing cracks.'],
    ['galaxy', 'Galaxy', 'Deep space and drifting stars.'], ['diamond', 'Diamond', 'Cut crystal that catches the light.']] as [PhoneId, string, string][])
    .map(([id, name, blurb]) => ({ id, name, blurb, level: 1, trophies: trophyNeed('phone', id) ?? 750_000 })),
  { id: 'glitch', name: 'Glitch', level: 1, season: seasonRule('phone', 'glitch'), blurb: 'A cracked black screen that never stops glitching. Season 1.' },
  { id: 'frozen', name: 'Frozen', level: 1, season: seasonRule('phone', 'frozen', 'frozen'), blurb: 'A frosted case with falling snow. Season 2.' },
  // The Relic Shop's weekly looks.
  { id: 'bubblegum', name: 'Bubblegum', level: 1, shop: 'look-phone-bubblegum', blurb: 'Soft pink with a glossy shine.' },
  { id: 'scoreboard', name: 'Scoreboard', level: 1, shop: 'look-phone-scoreboard', blurb: 'Black case with amber bulbs.' },
  { id: 'denim', name: 'Denim', level: 1, shop: 'look-phone-denim', blurb: 'Blue denim with orange stitches.' },
  { id: 'mint', name: 'Mint', level: 1, shop: 'look-phone-mint', blurb: 'Cool mint green and cream.' },
  { id: 'sunset', name: 'Sunset', level: 1, shop: 'look-phone-sunset', blurb: 'Purple to orange, like the last game outside.' },
  { id: 'inferno', name: 'Inferno', level: 1, season: seasonRule('phone', 'inferno', 'inferno'), blurb: 'A molten case with embers drifting up. Season 3.' },
];
export const TITLES: Unlock<string>[] = ROAD_TITLES.map(id => ({ id, name: id, level: id === 'Rookie GM' ? 1 : road('title', id), blurb: '' }));

/** Titles earned in ranked seasons (the best tier you have reached; kept in this browser after each sync). */
export const RANK_TITLES: { id: string; tier: string; order: number }[] = [
  { id: 'Gold GM', tier: 'gold', order: 2 }, { id: 'Platinum GM', tier: 'platinum', order: 3 }, { id: 'Diamond GM', tier: 'diamond', order: 4 }, { id: 'Legend GM', tier: 'legend', order: 5 },
];
const TIER_ORDER = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'legend'];
export const RANKED_BEST_KEY = 'cv-ranked-best';
export function rankTitles(read: Read = localRead): string[] {
  const best = hasOwnerAccess(read) ? Infinity : TIER_ORDER.indexOf(read(RANKED_BEST_KEY) ?? '');
  return RANK_TITLES.filter(t => best >= t.order).map(t => t.id);
}

export interface Equipped { frame: FrameId; floor: FloorId; /** The menu phone's look. */ phone: PhoneId; title: string; icon: IconId; color: ColorId; titleColor: string; /** The profile-picture frame (avatarFrames.ts). */ avatarFrame: AvatarFrameId }
const EQUIP_KEY = 'cv-profile-equip';
export const PROFILE_EVENT = 'courtvision:profile';

/** What is equipped, never beyond what is unlocked (a lower level after a reset falls back to what is open). */
export function equipped(level = levelFor(totalXp()).level): Equipped {
  let raw: Partial<Equipped> = {};
  try { raw = JSON.parse(localStorage.getItem(EQUIP_KEY) ?? '{}') as Partial<Equipped>; } catch { /* default */ }
  const ctx = unlockContext(level);
  const ok = <T extends string>(list: Unlock<T>[], v: T | undefined, fallback: T): T => { const u = list.find(x => x.id === v); return u && unlockOpen(u, level, ctx.trophies) ? u.id : fallback; };
  const openTitles = TITLES.filter(t => t.level <= ctx.level);
  const special = [...rankTitles(), ...earnedExtraTitles(ctx)];
  const title = raw.title && special.includes(raw.title) ? raw.title : ok(TITLES, raw.title, openTitles[openTitles.length - 1].id);
  const icon = ICONS.find(i => i.id === raw.icon && isOpen(i.rule, ctx))?.id ?? 'ball';
  const color = NAME_COLORS.find(c => c.id === raw.color && isOpen(c.rule, ctx))?.id ?? 'cream';
  const titleColor = TITLE_COLORS.find(c => c.id === raw.titleColor && titleColorOpen(c, ctx))?.id ?? 'plain';
  const af = avatarFrameDef(raw.avatarFrame);
  const avatarFrame = avatarFrameOpen(af, ctx) ? af.id : 'none';
  return { frame: ok(FRAMES, raw.frame, 'classic'), floor: ok(FLOORS, raw.floor, 'team'), phone: ok(PHONES, raw.phone, 'classic'), title, icon, color, titleColor, avatarFrame };
}

/** The name shown on your profile card when you are not signed in (signed in, it is your GM name). */
const NAME_KEY = 'cv-profile-name';
export const localName = () => { try { return localStorage.getItem(NAME_KEY) || 'You'; } catch { return 'You'; } };
export function setLocalName(name: string): void {
  try { localStorage.setItem(NAME_KEY, name.slice(0, 18)); window.dispatchEvent(new Event(PROFILE_EVENT)); } catch { /* storage blocked */ }
}
export function equip(patch: Partial<Equipped>): void {
  let raw: Partial<Equipped> = {};
  try { raw = JSON.parse(localStorage.getItem(EQUIP_KEY) ?? '{}') as Partial<Equipped>; } catch { /* default */ }
  try { localStorage.setItem(EQUIP_KEY, JSON.stringify({ ...raw, ...patch })); window.dispatchEvent(new Event(PROFILE_EVENT)); } catch { /* storage blocked */ }
}

/** The equipped floor for Watch Game ('team' keeps each arena's own). Cheap: reads storage only. */
export function equippedFloor(): FloorId { try { return equipped().floor; } catch { return 'team'; } }

/** Unlocks reached between two levels (the level road), for the level-up note. */
export function unlocksBetween(from: number, to: number): string[] {
  const name: Record<RewardKind, (id: string) => string> = {
    icon: id => `the ${iconDef(id).name} icon`, color: id => `the ${NAME_COLORS.find(c => c.id === id)?.name ?? id} name colour`,
    title: id => `the "${id}" title`, frame: id => `the ${FRAMES.find(f => f.id === id)?.name ?? id} card frame`, floor: id => `the ${FLOORS.find(f => f.id === id)?.name ?? id} court`,
    look: id => `the ${ROAD_LOOK_NAMES[id] ?? id} app look`,
    phone: id => `the ${PHONES.find(f => f.id === id)?.name ?? id} phone`,
    avatarFrame: id => `the ${AVATAR_FRAMES.find(f => f.id === id)?.name ?? id} profile-picture frame`,
    avatar: id => { const [cat, piece] = id.split(':') as [AvatarCategory, string]; return `${avatarItem(cat, piece)?.name ?? piece} for your character`; },
  };
  return LEVEL_ROAD.filter(([l]) => l > from && l <= to).map(([, k, id]) => name[k](id));
}

const SEEN_KEY = 'cv-profile-seen-level';
/** The level last shown to the player; the first call records the current level without a celebration. */
export function takeLevelUp(level: number): { from: number; to: number } | null {
  try {
    const seen = Number(localStorage.getItem(SEEN_KEY) ?? 0);
    localStorage.setItem(SEEN_KEY, String(level));
    return seen && level > seen ? { from: seen, to: level } : null;
  } catch { return null; }
}
