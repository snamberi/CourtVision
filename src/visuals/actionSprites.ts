import { buildPlayerGrid, outlineGrid, gridToPaths, playerTraits, type Appearance, type SpriteGrid, type SpritePath } from './playerSprite';
import { drawPlayerShoe, PLAYER_PIXELS, PLAYER_CENTER_X, PLAYER_FEET_Y, PLAYER_NECK_Y, PLAYER_SHOULDER_Y, PLAYER_HIP_Y, RIG_X_SCALE, RIG_Y_SCALE, RIG_HEAD_SCALE, RIG_LEAN_SCALE, type PlayerView } from './pixelPlayer';
import { PLAYER_INK } from './arcadeFace';
import { arcadeSkinShade } from './wardrobeFit';
import { SPRITE_CELL } from './spriteGrid';
import { courtTorso } from './courtFacing';

/*
 * Frame-by-frame court animations for the players everyone already knows: the head, face, hair, beard, headwear and
 * jersey come straight from the player's avatar (so he looks exactly like his portrait), and each frame is a pose
 * model that places his arms and legs, drawn in the same pixel style. Run cycles, dribbles, jump shots, layups,
 * dunks, passes, defence, rebounds, screens and celebrations are all separate models.
 *
 * The 40 × 52 choreography rig projects into court coordinates, then snaps to sprite cells.
 * When a player faces left, the body mirrors and the jersey number stays readable.
 */

export type P = readonly [number, number];
export interface Pose {
  /** Shift of the head and torso (a crouch is +y). */
  body: P;
  lE: P; lH: P; rE: P; rH: P; // left and right elbow and hand, relative to the body
  lK: P; lF: P; rK: P; rF: P; // knees and feet, on the floor grid
  air?: boolean;
  /** The upper body leans this many pixels (at the top of the head) toward the way he faces; negative leans back. */
  lean?: number;
  /** Lying on the floor: 1 head first the way he faces (a dive), -1 on his back (a charge, a fall). The body pivots at the waist. */
  lie?: 1 | -1;
}

const PAD_X = 33, PAD_TOP = 42;
export const SPRITE_W = PLAYER_PIXELS + PAD_X * 2, SPRITE_H = PLAYER_PIXELS + PAD_TOP + 24;
/** The point on the floor under the player, in sprite pixels. */
export const ORIGIN_X = PLAYER_CENTER_X + PAD_X, ORIGIN_Y = PLAYER_FEET_Y + PAD_TOP;
const FOOT = 49;

const pose = (p: Pose): Pose => p;

// ---------------------------------------------------------------- the pose models (facing right)

const LEGS_STAND = { lK: [14, 44], lF: [14, 49], rK: [26, 44], rF: [26, 49] } as const;
const LEGS_BENT = { lK: [13, 45], lF: [13, 49], rK: [27, 45], rF: [27, 49] } as const;
const LEGS_WIDE = { lK: [12, 45], lF: [11, 49], rK: [28, 45], rF: [29, 49] } as const;
const LEGS_TOGETHER = { lK: [16, 44], lF: [16, 49], rK: [24, 44], rF: [24, 49] } as const;
const LEGS_TUCK = { lK: [15, 43], lF: [14, 47], rK: [25, 43], rF: [26, 47] } as const;

const STAND = pose({ body: [0, 0], lE: [8, 32], lH: [6, 37], rE: [32, 32], rH: [34, 37], ...LEGS_STAND });
const JOINTS = ['body', 'lE', 'lH', 'rE', 'rH', 'lK', 'lF', 'rK', 'rF'] as const;
const BREATH = pose({ ...STAND, body: [0, 1] });
/** Triple threat: knees bent, the ball on the right hip. */
const READY = pose({ body: [0, 2], lE: [11, 34], lH: [20, 36], rE: [31, 34], rH: [27, 37], ...LEGS_BENT });

const RUN_A = pose({ body: [1, 0], lean: 3, lE: [12, 27], lH: [20, 24], rE: [28, 34], rH: [22, 39], lK: [12, 43], lF: [7, 49], rK: [30, 38], rF: [33, 44] });
const RUN_B = pose({ body: [1, 2], lean: 2, lE: [10, 31], lH: [15, 32], rE: [31, 30], rH: [29, 28], lK: [18, 44], lF: [21, 49], rK: [23, 42], rF: [16, 45] });
const RUN_C = pose({ body: [1, 0], lean: 3, lE: [10, 34], lH: [5, 38], rE: [29, 27], rH: [24, 23], lK: [22, 38], lF: [28, 44], rK: [22, 44], rF: [16, 49] });
const RUN_D = pose({ body: [1, 2], lean: 2, lE: [11, 30], lH: [16, 28], rE: [30, 32], rH: [26, 35], lK: [16, 42], lF: [9, 45], rK: [26, 44], rF: [30, 49] });
const RUN = [RUN_A, RUN_B, RUN_C, RUN_D];

/** The dribble hand by ball height (high, mid, low) and the off arm out as a bar. */
const DRIBBLE_HAND: [P, P][] = [[[33, 33], [35, 37]], [[34, 35], [36, 41]], [[34, 36], [37, 44]]];
const DRIBBLE = DRIBBLE_HAND.map(([rE, rH]) => pose({ body: [0, 2], lE: [7, 31], lH: [4, 33], rE, rH, ...LEGS_WIDE }));
const RUN_DRIBBLE = DRIBBLE_HAND.map(([rE, rH]) => RUN.map(r => pose({ ...r, lE: [7, 31], lH: [4, 32], rE, rH })));

const JUMPER = [
  pose({ body: [0, 3], lE: [12, 35], lH: [18, 34], rE: [29, 35], rH: [24, 34], lK: [12, 46], lF: [13, 49], rK: [28, 46], rF: [27, 49] }),
  pose({ body: [0, -1], lE: [7, 18], lH: [10, 8], rE: [33, 18], rH: [30, 8], ...LEGS_TOGETHER, air: true }),
  pose({ body: [0, -1], lE: [8, 15], lH: [11, 4], rE: [33, 15], rH: [30, 3], ...LEGS_TOGETHER, air: true }),
  pose({ body: [0, -1], lE: [8, 16], lH: [11, 6], rE: [33, 13], rH: [33, 1], ...LEGS_TOGETHER, air: true }),
  pose({ body: [0, -1], lE: [7, 22], lH: [8, 14], rE: [33, 13], rH: [35, 3], ...LEGS_TOGETHER, air: true }),
  pose({ body: [0, 2], lE: [8, 33], lH: [7, 38], rE: [33, 20], rH: [34, 12], ...LEGS_BENT }),
];
const LAYUP = [
  pose({ body: [1, 1], lE: [14, 34], lH: [22, 33], rE: [32, 33], rH: [28, 33], lK: [14, 42], lF: [13, 45], rK: [26, 44], rF: [27, 49] }),
  pose({ body: [0, -1], lE: [8, 27], lH: [4, 22], rE: [33, 19], rH: [33, 9], lK: [15, 44], lF: [15, 49], rK: [25, 40], rF: [26, 44], air: true }),
  pose({ body: [0, -1], lE: [8, 29], lH: [5, 26], rE: [33, 13], rH: [34, 1], lK: [15, 44], lF: [15, 49], rK: [25, 41], rF: [26, 45], air: true }),
  pose({ body: [0, -1], lE: [8, 30], lH: [6, 34], rE: [33, 13], rH: [35, 2], lK: [15, 44], lF: [15, 49], rK: [25, 43], rF: [26, 47], air: true }),
  JUMPER[5],
];
const DUNK = [
  pose({ body: [0, 3], lE: [13, 36], lH: [19, 38], rE: [28, 36], rH: [23, 38], lK: [12, 46], lF: [13, 49], rK: [28, 46], rF: [27, 49] }),
  pose({ body: [0, -2], lE: [7, 15], lH: [9, 3], rE: [33, 15], rH: [31, 3], lK: [14, 41], lF: [13, 45], rK: [26, 41], rF: [27, 45], air: true }),
  pose({ body: [0, -2], lE: [8, 13], lH: [11, 0], rE: [32, 13], rH: [29, 0], ...LEGS_TUCK, air: true }),
  pose({ body: [0, -1], lE: [8, 14], lH: [10, 1], rE: [32, 14], rH: [30, 1], ...LEGS_TOGETHER, air: true }),
  pose({ body: [0, 2], lE: [5, 24], lH: [6, 16], rE: [35, 24], rH: [34, 16], ...LEGS_BENT }),
];
const PASS = [
  pose({ ...READY, lE: [12, 34], lH: [18, 33], rE: [28, 34], rH: [23, 33] }),
  pose({ ...READY, body: [1, 2], lE: [18, 32], lH: [30, 30], rE: [33, 31], rH: [38, 30] }),
  pose({ ...READY, body: [1, 2], lE: [20, 33], lH: [33, 33], rE: [34, 32], rH: [39, 33] }),
];
/** Defensive stance and its shuffle: low and wide, one hand up and one in the passing lane. */
const GUARD = [
  pose({ body: [0, 3], lE: [6, 22], lH: [6, 13], rE: [34, 31], rH: [38, 33], lK: [11, 46], lF: [9, 49], rK: [29, 46], rF: [31, 49] }),
  pose({ body: [0, 3], lE: [6, 31], lH: [2, 33], rE: [34, 22], rH: [34, 13], lK: [12, 46], lF: [11, 49], rK: [28, 46], rF: [29, 49] }),
];
const REACH = pose({ body: [0, -1], lE: [8, 14], lH: [9, 1], rE: [32, 14], rH: [31, 1], ...LEGS_TOGETHER, air: true });
const REBOUND = [
  pose({ ...REACH, ...LEGS_TUCK }),
  pose({ body: [0, 2], lE: [7, 26], lH: [16, 20], rE: [33, 26], rH: [24, 20], ...LEGS_BENT }),
];
const SCREEN = pose({ body: [0, 2], lE: [11, 34], lH: [24, 36], rE: [29, 34], rH: [16, 37], ...LEGS_WIDE });
const CELEBRATE = [
  pose({ ...STAND, lE: [8, 32], lH: [10, 27], rE: [33, 16], rH: [34, 5] }),
  pose({ ...STAND, body: [0, -1], lE: [6, 15], lH: [5, 4], rE: [34, 15], rH: [35, 4] }),
];

// ---------------------------------------------------------------- the animation set (eight run poses, six for other actions)

/** A pose between two others (points, body and lean blend; the second's flags take over halfway). */
function blend(a: Pose, b: Pose, u: number): Pose {
  const m = (x: P, y: P): P => [Math.round(x[0] + (y[0] - x[0]) * u), Math.round(x[1] + (y[1] - x[1]) * u)];
  const late = u >= .5 ? b : a;
  return { body: m(a.body, b.body), lE: m(a.lE, b.lE), lH: m(a.lH, b.lH), rE: m(a.rE, b.rE), rH: m(a.rH, b.rH), lK: m(a.lK, b.lK), lF: m(a.lF, b.lF), rK: m(a.rK, b.rK), rF: m(a.rF, b.rF),
    air: late.air, lean: Math.round((a.lean ?? 0) + ((b.lean ?? 0) - (a.lean ?? 0)) * u) || undefined, lie: late.lie };
}
/** Six frames through a list of key poses (the last frame is the last key). */
function six(keys: Pose[]): Pose[] {
  return Array.from({ length: 6 }, (_, i) => {
    const at = i / 5 * (keys.length - 1), k = Math.min(keys.length - 2, Math.floor(at));
    return blend(keys[k], keys[k + 1], at - k);
  });
}
/** Six frames of a loop through the keys (back to the first after the last). */
function loop(keys: Pose[]): Pose[] {
  return Array.from({ length: 6 }, (_, i) => {
    const at = i / 6 * keys.length, k = Math.floor(at) % keys.length;
    return blend(keys[k], keys[(k + 1) % keys.length], at - Math.floor(at));
  });
}
const with_ = (p: Pose, q: Partial<Pose>): Pose => ({ ...p, ...q });

const IDLE6 = loop([STAND, with_(STAND, { body: [0, 1], lH: [6, 38], rH: [34, 38] }), BREATH]);
const WALK6 = loop([
  pose({ body: [0, 0], lE: [9, 32], lH: [11, 36], rE: [31, 32], rH: [30, 38], lK: [16, 44], lF: [17, 49], rK: [24, 44], rF: [22, 49] }),
  pose({ body: [0, 1], lE: [8, 32], lH: [7, 37], rE: [32, 32], rH: [33, 37], lK: [15, 44], lF: [15, 49], rK: [25, 44], rF: [25, 49] }),
  pose({ body: [0, 0], lE: [8, 32], lH: [5, 37], rE: [32, 32], rH: [35, 36], lK: [14, 44], lF: [12, 49], rK: [26, 44], rF: [28, 49] }),
]);
// Eight explicitly posed contact / compression / passing / lift frames.
// The torso translates rigidly by 0–2 pixels; it is never sheared through a run.
const RUN8: Pose[] = [
  {body:[0,0],lean:1,lE:[12,27],lH:[17,25],rE:[31,33],rH:[29,38],lK:[13,44],lF:[8,49],rK:[27,39],rF:[31,43]},
  {body:[0,2],lean:1,lE:[11,29],lH:[16,28],rE:[31,32],rH:[30,36],lK:[14,45],lF:[12,49],rK:[25,41],rF:[29,44]},
  {body:[0,1],lean:1,lE:[10,31],lH:[13,33],rE:[31,30],rH:[29,31],lK:[17,44],lF:[18,49],rK:[23,41],rF:[21,44]},
  {body:[0,0],lean:1,lE:[10,33],lH:[9,37],rE:[30,28],rH:[26,25],lK:[20,42],lF:[23,49],rK:[21,41],rF:[15,46]},
  {body:[0,0],lean:1,lE:[9,33],lH:[11,38],rE:[28,27],rH:[23,25],lK:[13,39],lF:[9,43],rK:[27,44],rF:[32,49]},
  {body:[0,2],lean:1,lE:[9,32],lH:[10,36],rE:[29,29],rH:[24,28],lK:[15,41],lF:[11,44],rK:[26,45],rF:[28,49]},
  {body:[0,1],lean:1,lE:[9,30],lH:[11,31],rE:[30,31],rH:[27,33],lK:[17,41],lF:[19,44],rK:[23,44],rF:[22,49]},
  {body:[0,0],lean:1,lE:[10,28],lH:[14,25],rE:[30,33],rH:[31,37],lK:[19,41],lF:[25,46],rK:[20,42],rF:[17,49]},
];
const SPRINT6 = loop([
  pose({ body: [2, 1], lean: 6, lE: [10, 30], lH: [18, 27], rE: [30, 35], rH: [27, 41], lK: [18, 40], lF: [17, 44], rK: [25, 45], rF: [21, 49] }),
  pose({ body: [2, 2], lean: 6, lE: [9, 33], lH: [10, 38], rE: [31, 32], rH: [33, 36], lK: [15, 45], lF: [12, 49], rK: [27, 44], rF: [29, 47] }),
  pose({ body: [2, 1], lean: 6, lE: [8, 35], lH: [5, 40], rE: [31, 30], rH: [26, 27], lK: [13, 45], lF: [9, 49], rK: [28, 40], rF: [30, 44] }),
  pose({ body: [2, 2], lean: 6, lE: [9, 33], lH: [10, 38], rE: [31, 32], rH: [33, 36], lK: [15, 44], lF: [16, 47], rK: [26, 45], rF: [26, 49] }),
]);
const BACKPEDAL6 = loop([
  pose({ body: [-1, 1], lean: -3, lE: [7, 31], lH: [3, 35], rE: [33, 31], rH: [37, 35], lK: [14, 45], lF: [11, 49], rK: [26, 44], rF: [26, 49] }),
  pose({ body: [-1, 2], lean: -3, lE: [7, 31], lH: [4, 36], rE: [33, 31], rH: [36, 36], lK: [15, 45], lF: [15, 49], rK: [25, 45], rF: [24, 49] }),
  pose({ body: [-1, 1], lean: -3, lE: [7, 31], lH: [3, 35], rE: [33, 31], rH: [37, 35], lK: [15, 44], lF: [15, 49], rK: [25, 45], rF: [22, 49] }),
]);
const SLIDE6 = loop([
  pose({ body: [0, 3], lE: [6, 27], lH: [3, 21], rE: [34, 30], rH: [38, 31], lK: [11, 46], lF: [9, 49], rK: [29, 46], rF: [31, 49] }),
  pose({ body: [0, 4], lE: [6, 28], lH: [3, 23], rE: [34, 31], rH: [38, 32], lK: [14, 46], lF: [14, 49], rK: [26, 46], rF: [26, 49] }),
  pose({ body: [0, 3], lE: [6, 27], lH: [3, 21], rE: [34, 30], rH: [38, 31], lK: [10, 46], lF: [7, 49], rK: [30, 46], rF: [33, 49] }),
]);
const DRIBBLE6 = [0, 1, 2, 2, 1, 0].map(l => DRIBBLE[l]);
/** Ball crosses from the right hand to the left in front, low. */
const CROSSOVER6 = six([
  DRIBBLE[1],
  pose({ body: [0, 3], lE: [9, 33], lH: [10, 39], rE: [32, 37], rH: [30, 45], ...LEGS_WIDE }),
  pose({ body: [-1, 4], lE: [10, 36], lH: [14, 45], rE: [30, 37], rH: [24, 44], ...LEGS_WIDE }),
  pose({ body: [-2, 3], lE: [7, 36], lH: [5, 44], rE: [33, 31], rH: [36, 33], ...LEGS_WIDE }),
  pose({ body: [-1, 2], lE: [7, 35], lH: [5, 41], rE: [33, 31], rH: [36, 33], ...LEGS_WIDE }),
]);
/** Ball goes behind the back from the right hand to the left. */
const BEHIND6 = six([
  DRIBBLE[1],
  pose({ body: [0, 2], lE: [7, 31], lH: [4, 33], rE: [31, 36], rH: [26, 42], ...LEGS_WIDE }),
  pose({ body: [0, 3], lE: [9, 36], lH: [14, 41], rE: [29, 36], rH: [21, 41], ...LEGS_WIDE }),
  pose({ body: [0, 2], lE: [7, 36], lH: [4, 43], rE: [33, 31], rH: [37, 33], ...LEGS_WIDE }),
  pose({ body: [0, 2], lE: [7, 35], lH: [5, 41], rE: [33, 31], rH: [36, 33], ...LEGS_WIDE }),
]);
/** A spin: plant, turn your back (the frames flip), come out the other side. */
const SPIN6 = six([
  DRIBBLE[1],
  pose({ body: [1, 3], lE: [9, 31], lH: [12, 35], rE: [33, 35], rH: [36, 41], lK: [15, 46], lF: [16, 49], rK: [26, 46], rF: [28, 49] }),
  pose({ body: [0, 3], lE: [7, 30], lH: [4, 31], rE: [33, 33], rH: [37, 38], ...LEGS_TOGETHER }),
  pose({ body: [0, 3], lE: [7, 30], lH: [4, 31], rE: [33, 33], rH: [37, 38], ...LEGS_TOGETHER }),
  pose({ body: [1, 2], lE: [7, 31], lH: [4, 33], rE: [34, 35], rH: [36, 41], ...LEGS_WIDE }),
]);
/** Jab step: triple threat, the lead foot jabs out and back. */
const JAB6 = six([READY, with_(READY, { rK: [30, 45], rF: [33, 49], body: [1, 3] }), READY, with_(READY, { rK: [31, 45], rF: [34, 49], body: [2, 3] }), READY]);
/** Pump fake: the ball comes up to the forehead and back down; the feet never leave the floor. */
const PUMP6 = six([READY, pose({ body: [0, 0], lE: [9, 25], lH: [15, 17], rE: [31, 25], rH: [25, 17], ...LEGS_STAND }), pose({ body: [0, -1], lE: [8, 21], lH: [13, 12], rE: [32, 21], rH: [27, 12], ...LEGS_STAND }), READY]);
const JUMPER6 = JUMPER;
const STEPBACK6 = [
  DRIBBLE[1],
  pose({ body: [-3, 2], lE: [9, 33], lH: [16, 36], rE: [31, 34], rH: [26, 37], lK: [10, 44], lF: [7, 47], rK: [24, 45], rF: [22, 49], air: true }),
  pose({ body: [-4, 3], lE: [12, 35], lH: [18, 34], rE: [29, 35], rH: [24, 34], lK: [8, 46], lF: [7, 49], rK: [22, 46], rF: [21, 49] }),
  with_(JUMPER[1], { body: [-4, -1] }), with_(JUMPER[3], { body: [-4, -1] }), with_(JUMPER[5], { body: [-4, 2] }),
];
const FADE6 = [
  JUMPER[0],
  with_(JUMPER[1], { lean: -3, lK: [17, 43], lF: [19, 47], rK: [26, 43], rF: [29, 46] }),
  with_(JUMPER[2], { lean: -6, body: [-2, -1], lK: [18, 43], lF: [21, 46], rK: [27, 42], rF: [31, 45] }),
  with_(JUMPER[3], { lean: -7, body: [-3, -1], lK: [18, 43], lF: [21, 46], rK: [27, 42], rF: [31, 45] }),
  with_(JUMPER[4], { lean: -6, body: [-4, -1], lK: [17, 44], lF: [19, 48], rK: [26, 44], rF: [28, 48] }),
  with_(JUMPER[5], { body: [-4, 2] }),
];
const FT6 = [
  DRIBBLE[0], DRIBBLE[2],
  pose({ body: [0, 2], lE: [12, 34], lH: [18, 31], rE: [29, 34], rH: [24, 31], ...LEGS_STAND }),
  with_(JUMPER[2], { ...LEGS_STAND, body: [0, 0], air: false }),
  with_(JUMPER[4], { ...LEGS_STAND, body: [0, 0], air: false }),
  with_(JUMPER[5], { ...LEGS_STAND, body: [0, 0] }),
];
const LAYUP6 = [LAYUP[0], blend(LAYUP[0], LAYUP[1], .5), LAYUP[1], LAYUP[2], LAYUP[3], LAYUP[4]];
/** A floater: one-foot take-off, the ball pushed up and forward with one hand. */
const FLOATER6 = [
  LAYUP[0],
  pose({ body: [1, 0], lE: [10, 31], lH: [18, 27], rE: [32, 27], rH: [28, 22], lK: [15, 44], lF: [15, 49], rK: [25, 41], rF: [26, 45], air: true }),
  pose({ body: [1, -1], lE: [8, 28], lH: [5, 25], rE: [33, 19], rH: [35, 11], lK: [15, 43], lF: [15, 48], rK: [25, 40], rF: [26, 44], air: true }),
  pose({ body: [1, -1], lE: [8, 29], lH: [5, 27], rE: [35, 18], rH: [39, 10], lK: [15, 43], lF: [15, 48], rK: [25, 40], rF: [26, 44], air: true }),
  pose({ body: [1, 0], lE: [8, 31], lH: [6, 33], rE: [34, 21], rH: [38, 16], lK: [15, 44], lF: [15, 49], rK: [25, 43], rF: [26, 47], air: true }),
  JUMPER[5],
];
const DUNK6 = [DUNK[0], DUNK[1], DUNK[2], DUNK[3], blend(DUNK[3], DUNK[4], .5), DUNK[4]];
/** Alley-oop: in at full speed, up, one hand back for the lob, then the slam. */
const OOP6 = [
  SPRINT6[0],
  DUNK[0],
  pose({ body: [0, -2], lE: [8, 18], lH: [10, 8], rE: [31, 13], rH: [27, -1], ...LEGS_TUCK, air: true }),
  pose({ body: [0, -2], lE: [8, 18], lH: [9, 8], rE: [32, 12], rH: [31, -2], ...LEGS_TUCK, air: true }),
  DUNK[2], DUNK[4],
];
const CHEST6 = six([
  pose({ ...READY, lE: [12, 32], lH: [19, 30], rE: [28, 32], rH: [23, 30] }),
  pose({ ...READY, body: [1, 2], lE: [16, 31], lH: [27, 30], rE: [31, 31], rH: [33, 30] }),
  pose({ ...READY, body: [2, 2], lE: [21, 31], lH: [36, 31], rE: [34, 31], rH: [40, 31] }),
  pose({ ...READY, body: [1, 2], lE: [19, 32], lH: [33, 34], rE: [33, 32], rH: [38, 35] }),
  READY,
]);
const BOUNCE6 = six([
  pose({ ...READY, lE: [12, 32], lH: [19, 31], rE: [28, 32], rH: [23, 31] }),
  pose({ ...READY, body: [1, 3], lE: [16, 34], lH: [26, 35], rE: [31, 34], rH: [33, 35] }),
  pose({ ...READY, body: [2, 4], lE: [20, 36], lH: [33, 41], rE: [33, 36], rH: [38, 42] }),
  pose({ ...READY, body: [1, 3], lE: [19, 36], lH: [31, 42], rE: [33, 36], rH: [37, 43] }),
  READY,
]);
const OVERHEAD6 = six([
  pose({ body: [0, 1], lE: [10, 20], lH: [17, 9], rE: [30, 20], rH: [24, 9], ...LEGS_STAND }),
  pose({ body: [-1, 1], lean: -2, lE: [10, 19], lH: [15, 7], rE: [30, 19], rH: [22, 7], ...LEGS_WIDE }),
  pose({ body: [1, 1], lean: 3, lE: [16, 20], lH: [30, 15], rE: [32, 20], rH: [38, 15], ...LEGS_WIDE }),
  pose({ body: [1, 2], lean: 2, lE: [18, 25], lH: [34, 24], rE: [33, 25], rH: [39, 25], ...LEGS_WIDE }),
  STAND,
]);
/** Catch: target hands out, the ball arrives, pull it in to the chest, triple threat. */
const CATCH6 = six([
  pose({ body: [0, 1], lE: [16, 30], lH: [30, 28], rE: [32, 30], rH: [37, 30], ...LEGS_STAND }),
  pose({ body: [1, 1], lE: [18, 30], lH: [33, 29], rE: [33, 30], rH: [39, 31], ...LEGS_STAND }),
  pose({ body: [0, 2], lE: [14, 32], lH: [24, 31], rE: [31, 32], rH: [29, 32], ...LEGS_BENT }),
  READY,
]);
const REBOUND6 = [
  pose({ body: [0, 4], lE: [10, 35], lH: [14, 31], rE: [30, 35], rH: [26, 31], lK: [12, 46], lF: [12, 49], rK: [28, 46], rF: [28, 49] }),
  REACH, with_(REACH, { ...LEGS_TUCK, body: [0, -2] }),
  pose({ body: [0, -1], lE: [6, 22], lH: [14, 15], rE: [34, 22], rH: [26, 15], ...LEGS_TUCK, air: true }),
  pose({ body: [0, 3], lE: [5, 28], lH: [15, 25], rE: [35, 28], rH: [25, 25], ...LEGS_WIDE }),
  pose({ body: [0, 2], lE: [7, 29], lH: [15, 27], rE: [33, 29], rH: [25, 27], ...LEGS_WIDE }),
];
const BLOCK6 = [
  GUARD[0],
  pose({ body: [0, 4], lE: [8, 34], lH: [8, 38], rE: [32, 30], rH: [33, 24], lK: [12, 46], lF: [12, 49], rK: [28, 46], rF: [28, 49] }),
  pose({ body: [0, -2], lE: [8, 30], lH: [6, 34], rE: [32, 14], rH: [32, 1], ...LEGS_TOGETHER, air: true }),
  pose({ body: [1, -2], lE: [8, 30], lH: [6, 34], rE: [33, 13], rH: [35, -2], ...LEGS_TOGETHER, air: true }),
  pose({ body: [1, -1], lE: [8, 30], lH: [6, 34], rE: [35, 18], rH: [40, 14], ...LEGS_TOGETHER, air: true }),
  GUARD[1],
];
/** Contest: close out under control, a high hand at the shooter's eyes. */
const CONTEST6 = six([
  SLIDE6[0],
  pose({ body: [2, 2], lean: 3, lE: [8, 32], lH: [6, 36], rE: [33, 18], rH: [37, 7], ...LEGS_STAND }),
  pose({ body: [2, 1], lean: 4, lE: [8, 32], lH: [6, 36], rE: [33, 15], rH: [37, 3], lK: [14, 44], lF: [14, 49], rK: [27, 44], rF: [29, 49] }),
  pose({ body: [1, 2], lean: 2, lE: [8, 32], lH: [6, 35], rE: [33, 17], rH: [36, 6], ...LEGS_STAND }),
]);
/** Steal: a quick swipe at the ball, low and long, then away with it. */
const STEAL6 = six([
  GUARD[1],
  pose({ body: [2, 4], lean: 5, lE: [8, 33], lH: [6, 38], rE: [34, 37], rH: [41, 42], lK: [12, 46], lF: [10, 49], rK: [28, 45], rF: [32, 49] }),
  pose({ body: [2, 4], lean: 5, lE: [10, 36], lH: [14, 42], rE: [33, 39], rH: [37, 44], lK: [12, 46], lF: [10, 49], rK: [28, 45], rF: [32, 49] }),
  RUN_B,
]);
/** Box out: low and wide, backside into the man, forearms out. */
const BOXOUT6 = loop([
  pose({ body: [-1, 4], lean: -2, lE: [5, 29], lH: [1, 26], rE: [35, 29], rH: [39, 26], lK: [11, 46], lF: [9, 49], rK: [29, 46], rF: [31, 49] }),
  pose({ body: [-2, 5], lean: -3, lE: [5, 30], lH: [1, 27], rE: [35, 30], rH: [39, 27], lK: [11, 47], lF: [9, 49], rK: [29, 47], rF: [31, 49] }),
]);
/** Set screen: a wide base, arms crossed over the chest, braced for contact. */
const SCREEN6 = loop([SCREEN, with_(SCREEN, { body: [0, 3] }), with_(SCREEN, { body: [-1, 3], lean: -1 })]);
/** Loose-ball dive: run, launch, full stretch on the floor, push up. */
const DIVE6 = [
  SPRINT6[2],
  pose({ body: [3, 2], lean: 12, lE: [16, 28], lH: [30, 24], rE: [32, 28], rH: [42, 26], lK: [12, 43], lF: [6, 44], rK: [20, 44], rF: [14, 47], air: true }),
  pose({ body: [-16, 6], lie: 1, lE: [30, 44], lH: [42, 44], rE: [30, 50], rH: [43, 50], lK: [-2, 45], lF: [-10, 46], rK: [-2, 50], rF: [-10, 51] }),
  pose({ body: [-16, 6], lie: 1, lE: [28, 44], lH: [38, 43], rE: [28, 50], rH: [39, 49], lK: [-2, 45], lF: [-10, 46], rK: [-2, 50], rF: [-10, 51] }),
  pose({ body: [-6, 6], lean: 14, lE: [16, 40], lH: [22, 48], rE: [30, 40], rH: [34, 49], lK: [8, 46], lF: [2, 49], rK: [18, 47], rF: [12, 49] }),
  pose({ body: [0, 5], lean: 4, lE: [10, 37], lH: [16, 44], rE: [31, 37], rH: [32, 44], ...LEGS_WIDE }),
];
/** Take a charge: square up, absorb the hit, go down on your back, get up. */
const CHARGE6 = [
  SCREEN,
  pose({ body: [-2, 1], lean: -5, lE: [12, 29], lH: [24, 31], rE: [28, 29], rH: [16, 31], lK: [16, 44], lF: [18, 48], rK: [26, 43], rF: [29, 47], air: true }),
  pose({ body: [16, 6], lie: -1, lE: [6, 40], lH: [0, 36], rE: [6, 50], rH: [-1, 53], lK: [38, 44], lF: [44, 47], rK: [38, 50], rF: [44, 51] }),
  pose({ body: [16, 6], lie: -1, lE: [4, 42], lH: [-2, 40], rE: [6, 50], rH: [1, 52], lK: [37, 43], lF: [42, 46], rK: [38, 50], rF: [44, 51] }),
  pose({ body: [4, 6], lean: -10, lE: [14, 42], lH: [12, 49], rE: [28, 42], rH: [30, 49], lK: [18, 44], lF: [24, 49], rK: [28, 45], rF: [34, 49] }),
  pose({ body: [0, 3], lE: [10, 34], lH: [13, 40], rE: [30, 34], rH: [27, 40], ...LEGS_BENT }),
];
/** Fall and get up: knocked off balance, down, back up through a crouch. */
const FALL6 = [
  pose({ body: [-2, 1], lean: -6, lE: [6, 24], lH: [1, 18], rE: [34, 24], rH: [39, 18], lK: [16, 44], lF: [19, 48], rK: [26, 44], rF: [30, 47], air: true }),
  pose({ body: [16, 6], lie: -1, lE: [4, 40], lH: [-3, 37], rE: [6, 50], rH: [-1, 54], lK: [38, 44], lF: [44, 47], rK: [38, 50], rF: [44, 51] }),
  pose({ body: [16, 6], lie: -1, lE: [6, 42], lH: [1, 39], rE: [6, 50], rH: [0, 52], lK: [37, 43], lF: [42, 46], rK: [38, 50], rF: [44, 51] }),
  pose({ body: [4, 7], lean: -9, lE: [12, 42], lH: [10, 49], rE: [28, 42], rH: [30, 49], lK: [17, 45], lF: [22, 49], rK: [27, 45], rF: [32, 49] }),
  pose({ body: [0, 5], lean: 3, lE: [10, 37], lH: [15, 43], rE: [30, 37], rH: [26, 43], lK: [13, 47], lF: [12, 49], rK: [27, 47], rF: [28, 49] }),
  STAND,
];
/** Land and recover: absorb the landing in a deep crouch, then stand tall. */
const LAND6 = six([
  with_(REACH, { ...LEGS_TUCK }),
  pose({ body: [0, 6], lE: [8, 36], lH: [9, 42], rE: [32, 36], rH: [31, 42], lK: [12, 47], lF: [12, 49], rK: [28, 47], rF: [28, 49] }),
  pose({ body: [0, 4], lE: [8, 35], lH: [8, 40], rE: [32, 35], rH: [32, 40], ...LEGS_BENT }),
  STAND,
]);
const CELEBRATE6 = [
  CELEBRATE[0],
  pose({ ...STAND, lE: [8, 32], lH: [12, 26], rE: [33, 22], rH: [36, 14] }),
  with_(CELEBRATE[1], { body: [0, -1], ...LEGS_TUCK, air: true }),
  CELEBRATE[1],
  pose({ ...STAND, lE: [6, 24], lH: [10, 20], rE: [34, 24], rH: [30, 20] }),
  pose({ ...STAND, lE: [8, 32], lH: [6, 37], rE: [34, 24], rH: [40, 18] }),
];

// Curry brings both hands to his cheek, tilts, and holds the night-night pose.
const NIGHT_NIGHT6 = six([
  STAND,
  pose({ ...STAND, lE: [12, 24], lH: [29, 17], rE: [35, 23], rH: [31, 16] }),
  pose({ ...STAND, body: [1, 2], lean: 5, lE: [15, 22], lH: [30, 12], rE: [34, 23], rH: [31, 13] }),
  pose({ ...STAND, body: [1, 2], lean: 5, lE: [15, 22], lH: [30, 12], rE: [34, 23], rH: [31, 13] }),
]);
const CLAP6 = loop([
  pose({ ...STAND, lE: [9, 28], lH: [15, 24], rE: [31, 28], rH: [26, 24] }),
  pose({ ...STAND, lE: [11, 28], lH: [20, 24], rE: [29, 28], rH: [21, 24] }),
  pose({ ...STAND, body: [0, -1], lE: [9, 28], lH: [14, 23], rE: [31, 28], rH: [27, 23] }),
]);
export const POSES = { STAND, BREATH, READY, RUN, DRIBBLE, RUN_DRIBBLE, JUMPER, LAYUP, DUNK, PASS, GUARD, REACH, REBOUND, SCREEN, CELEBRATE } as const;
/** The full animation sheet: six frames per action (the court and the animation sheet test read these). */
export const ANIMATIONS = {
  idle: IDLE6, walk: WALK6, run: RUN8, sprint: SPRINT6, backpedal: BACKPEDAL6, slide: SLIDE6, dribble: DRIBBLE6,
  crossover: CROSSOVER6, behindBack: BEHIND6, spin: SPIN6, jab: JAB6, pumpFake: PUMP6, jumper: JUMPER6, stepback: STEPBACK6,
  fadeaway: FADE6, ft: FT6, layup: LAYUP6, floater: FLOATER6, dunk: DUNK6, alleyOop: OOP6, chestPass: CHEST6, bouncePass: BOUNCE6,
  overheadPass: OVERHEAD6, catch: CATCH6, rebound: REBOUND6, block: BLOCK6, contest: CONTEST6, steal: STEAL6, boxOut: BOXOUT6,
  screen: SCREEN6, dive: DIVE6, charge: CHARGE6, fall: FALL6, land: LAND6, celebrate: CELEBRATE6, nightNight: NIGHT_NIGHT6, clap: CLAP6,
} as const;
export type AnimationName = keyof typeof ANIMATIONS;

/** How far above the feet the highest hand reaches, in avatar pixels (for meeting the rim on a dunk). */
export const handReach = (p: Pose) => FOOT - Math.min(p.lH[1], p.rH[1]) - p.body[1];
/** How far above the feet the top of the head is, in avatar pixels. */
export const headTop = (p: Pose) => PLAYER_FEET_Y - 3 - Math.round(p.body[1] * RIG_Y_SCALE);

// ---------------------------------------------------------------- choosing a frame

export type AnimKind = 'jumper' | 'layup' | 'dunk' | 'ft' | 'pass' | 'rebound' | 'celebrate' | 'nightNight' | 'clap'
  | 'stepback' | 'fadeaway' | 'floater' | 'alleyOop' | 'chestPass' | 'bouncePass' | 'overheadPass' | 'catch' | 'block' | 'contest'
  | 'steal' | 'boxOut' | 'screen' | 'dive' | 'charge' | 'fall' | 'land' | 'crossover' | 'behindBack' | 'spin' | 'jab' | 'pumpFake';
export type Gait = 'walk' | 'run' | 'sprint' | 'backpedal' | 'slide';
export interface AnimInput {
  pose: string; anim?: { kind: AnimKind; t: number }; cycle?: number; carrier: boolean; moving: boolean;
  /** Ball height while dribbling: picks the hand (high, mid, low). */
  ballZ: number;
  /** How he's moving off the ball (from his speed and direction): walk, run, sprint, backpedal, defensive slide. */
  gait?: Gait;
  /** Guarding the ball: a low stance with a hand up, feet always shuffling. */
  onBall?: boolean;
}
const step = (t: number, cuts: number[]) => { let i = 0; while (i < cuts.length && t >= cuts[i]) i++; return i; };
const frac = (v: number) => ((v % 1) + 1) % 1;
const at6 = (t: number) => Math.max(0, Math.min(5, Math.floor(t * 6)));
/** Frame ids by animation (two letters, then the frame), so a sprite drawn once is reused everywhere. */
const CODE: Record<AnimationName, string> = {
  idle: 'ID', walk: 'WK', run: 'RN', sprint: 'SP', backpedal: 'BP', slide: 'SL', dribble: 'DB', crossover: 'CX', behindBack: 'BB', spin: 'SN',
  jab: 'JB', pumpFake: 'PF', jumper: 'JS', stepback: 'SB', fadeaway: 'FA', ft: 'FT', layup: 'LU', floater: 'FL', dunk: 'DK', alleyOop: 'AO',
  chestPass: 'CP', bouncePass: 'BO', overheadPass: 'OP', catch: 'CA', rebound: 'RB', block: 'BL', contest: 'CT', steal: 'ST', boxOut: 'BX',
  screen: 'SC', dive: 'DV', charge: 'CH', fall: 'FG', land: 'LD', celebrate: 'CE', nightNight: 'NN', clap: 'CL',
};
const frameOf = (name: AnimationName, i: number) => ({ id: `${CODE[name]}${i}`, pose: ANIMATIONS[name][i] });
const gaitFrame = (name: AnimationName, cycle: number) => frameOf(name, Math.floor(frac(cycle) * ANIMATIONS[name].length));

/** The pose model and a stable id for this moment of this player's action (`flip` turns him the other way: the spin). */
export function pickFrame(a: AnimInput): { id: string; pose: Pose; flip?: boolean } {
  const level = a.ballZ > 7 ? 0 : a.ballZ > 5 ? 1 : 2;
  const runAt = Math.floor(frac(a.cycle ?? 0) * RUN8.length);
  const runDribble = () => {
    // Ball control stays with the same hand while foot cadence follows the
    // chosen gait. A walking ball handler no longer takes sprinting strides.
    const gait = a.gait ?? 'run';
    const legs = gaitFrame(gait, a.cycle ?? 0);
    return {id:gait === 'run' ? `RD${level}${runAt}` : `D${level}${legs.id}`,
      pose:{...legs.pose,lE:[8,31] as P,lH:[5,33] as P,rE:DRIBBLE_HAND[level][0],rH:DRIBBLE_HAND[level][1]}};
  };
  const cyc6 = Math.floor(frac(a.cycle ?? 0) * 6) % 6;
  if (a.anim) {
    const t = a.anim.t;
    switch (a.anim.kind) {
      // The shot frames keep their timing: the release lands with the ball leaving the hand.
      case 'jumper': { const i = step(t, [.12, .3, .45, .58, .85]); return { id: `J${i}`, pose: JUMPER[i] }; }
      case 'layup': { const i = step(t, [.1, .2, .3, .5, .8]); return { id: `L${i}`, pose: LAYUP6[i] }; }
      case 'dunk': { const i = step(t, [.19, .35, .55, .84, .93]); return { id: `K${i}`, pose: DUNK6[i] }; }
      case 'ft': { const i = step(t, [.08, .15, .22, .4, .75]); return frameOf('ft', i); }
      case 'pass': case 'chestPass': return frameOf('chestPass', at6(t));
      case 'rebound': return frameOf('rebound', at6(t));
      case 'celebrate': return frameOf('celebrate', Math.floor(t * 9) % 6);
      case 'spin': { const i = at6(t); return { ...frameOf('spin', i), flip: i >= 2 && i <= 3 }; }
      default: return frameOf(a.anim.kind as AnimationName, at6(t));
    }
  }
  switch (a.pose) {
    case 'shoot': return { id: 'J3', pose: JUMPER[3] };
    case 'reach': return { id: 'R', pose: REACH };
    case 'rebound': return { id: 'B0', pose: REBOUND[0] };
    case 'screen': return frameOf('screen', cyc6);
    case 'celebrate': return { id: 'C1', pose: CELEBRATE[1] };
    case 'pass': return { id: 'P1', pose: PASS[1] };
    case 'boxout': return frameOf('boxOut', cyc6);
    case 'guard': {
      if (a.moving || a.gait === 'slide' || a.onBall) return frameOf('slide', cyc6);
      const i = Math.floor(frac(a.cycle ?? 0) * 2) % 2; return { id: `G${i}`, pose: GUARD[i] };
    }
    case 'dribble': return a.moving ? runDribble() : { id: `D${level}`, pose: DRIBBLE[level] };
    case 'run': {
      if (a.carrier) return runDribble();
      const g = a.gait ?? 'run';
      return gaitFrame(g, a.cycle ?? 0);
    }
    default: {
      if (a.carrier) return { id: 'RDY', pose: READY };
      return frameOf('idle', cyc6);
    }
  }
}

/** Kept as a compatibility export. Display uses a discrete frame, never a
 * tweened pose. courtFrame samples the action clock at 16 Hz. */
export function smoothFrame(a: AnimInput): ReturnType<typeof pickFrame> {
  return pickFrame(a);
}

/** Position of the upper hand relative to the sprite's foot anchor. */
/** Old choreography uses a 40×52 rig. Project joints to the new pixel-art grid,
 * keeping the existing replay paths and simulation entirely independent of artwork. */
export const rigPoint = (p: P): P => [Math.round(PLAYER_CENTER_X+(p[0]-20)*RIG_X_SCALE), Math.round(p[1]<=24?p[1]*RIG_HEAD_SCALE:PLAYER_NECK_Y+(p[1]-24)*RIG_Y_SCALE)];
export const unprojectRigPoint = (p: P): P => [20+(p[0]-PLAYER_CENTER_X)/RIG_X_SCALE,p[1]<=PLAYER_NECK_Y?p[1]/RIG_HEAD_SCALE:24+(p[1]-PLAYER_NECK_Y)/RIG_Y_SCALE];
export const rigOffset = (p: Pose): P => [Math.round(p.body[0]*RIG_X_SCALE)+Math.round((p.lean??0)*RIG_LEAN_SCALE),Math.round(p.body[1]*RIG_Y_SCALE)];
export function upperHand(input: Pose, facing: number): P {
  const p = facing < 0 ? mirrorPose(input) : input;
  const h = p.lH[1] === p.rH[1] ? (facing < 0 ? p.lH : p.rH) : p.lH[1] < p.rH[1] ? p.lH : p.rH;
  const point=rigPoint(h),offset=rigOffset(p);
  return [point[0]+offset[0]-PLAYER_CENTER_X,point[1]+offset[1]-PLAYER_FEET_Y];
}

/** The pose for a player facing left: arms and legs mirrored and swapped (the head and jersey are drawn unmirrored). */
export function mirrorPose(p: Pose): Pose {
  const m = (v: P): P => [40 - v[0], v[1]];
  return { body: [-p.body[0], p.body[1]], lE: m(p.rE), lH: m(p.rH), rE: m(p.lE), rH: m(p.lH), lK: m(p.rK), lF: m(p.rF), rK: m(p.lK), rF: m(p.lF), air: p.air,
    ...(p.lean ? { lean: -p.lean } : {}), ...(p.lie ? { lie: (-p.lie) as 1 | -1 } : {}) };
}

// ---------------------------------------------------------------- the rasterizer

const WHITE = '#fff3df';
function hex(value: string, fallback: string): string {
  if (/^#[\da-f]{6}$/i.test(value)) return value;
  if (/^#[\da-f]{3}$/i.test(value)) return '#' + value.slice(1).split('').map(v => v + v).join('');
  return fallback;
}
function mix(a: string, b: string, t: number): string {
  const c = [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t));
  return '#' + c.map(n => n.toString(16).padStart(2, '0')).join('');
}

export type CourtView = PlayerView;
export interface ActionLook { playerId: string; primary: string; secondary: string; jerseyNumber?: number | null; jerseyLabel?: string; age?: number; jerseyStyle?: 'classic' | 'stripe' | 'split'; appearance?: Appearance }

type Run = readonly [x: number, y: number, length: number, color: string];
const upperCache = new Map<string, Run[]>();
const lookKey = (l: ActionLook) => `${l.playerId}|${l.primary}|${l.secondary}|${l.jerseyLabel ?? l.jerseyNumber ?? ''}|${l.age ?? ''}|${l.jerseyStyle ?? ''}|${l.appearance ? JSON.stringify(l.appearance) : ''}`;
function upperBody(look: ActionLook, view: CourtView): Run[] {
  const key = `${view}|${lookKey(look)}`;
  const cached = upperCache.get(key);
  if (cached) return cached;
  // Stamp horizontal color runs instead of scanning 9,216 portrait cells
  // for every new limb pose. Evict one old view at a time during long games.
  const runs: Run[] = [];
  courtTorso(look, view).forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const color = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === color) end++;
      if (color) runs.push([x, y, end - x, color]);
      x = end;
    }
  });
  if (upperCache.size >= 280) upperCache.delete(upperCache.keys().next().value!);
  upperCache.set(key, runs);
  return runs;
}

/** The smaller on-court sprite needs a two-cell contour to remain legible at
 * broadcast scale. Grow each occupied run, then paint the interiors above
 * the outline. This avoids testing twelve neighbours per occupied cell. */
function courtOutline(grid: SpriteGrid): SpriteGrid {
  const out: SpriteGrid = grid.map(row => Array(row.length).fill(null));
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    for (let x = 0; x < row.length;) {
      if (!row[x]) { x++; continue; }
      let end = x + 1;
      while (row[end]) end++;
      for (let dy = -2; dy <= 2; dy++) {
        const pad = 2 - Math.abs(dy);
        out[y + dy]?.fill(PLAYER_INK, Math.max(0, x - pad), end + pad);
      }
      x = end;
    }
  }
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    for (let x = 0; x < row.length; x++) if (row[x]) out[y][x] = row[x];
  }
  return out;
}

/** Extend identical runs down through adjacent rows. This cuts down the SVG
 * commands to parse, paint and cache for the solid regions of a jersey. */
function courtPaths(grid: SpriteGrid): SpritePath[] {
  type Band = { x: number; top: number; bottom: number; w: number; fill: string };
  const byColor = new Map<string, Band[]>();
  const latest: Band[] = [];
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    for (let x = 0; x < row.length;) {
      const fill = row[x];
      if (!fill) { x++; continue; }
      let end = x + 1;
      while (row[end] === fill) end++;
      const band = latest[x];
      if (band && band.bottom === y && band.fill === fill && band.w === end - x) {
        band.bottom++;
      } else {
        const b = { x, top: y, bottom: y + 1, w: end - x, fill };
        latest[x] = b;
        const list = byColor.get(fill);
        if (list) list.push(b);
        else byColor.set(fill, [b]);
      }
      x = end;
    }
  }
  return [...byColor].map(([fill, bands]) => ({
    fill, d: bands.map(b => `M${b.x} ${b.top}h${b.w}v${b.bottom-b.top}h-${b.w}z`).join(''),
  }));
}

/** Every frame is rasterized once to integer cells. A rigid head/torso keeps the
 * character's silhouette intact; only arms and legs change between drawn poses. */
export function rasterizePose(input: Pose, look: ActionLook, facing = 1, view?: CourtView): SpritePath[] {
  const grid = rasterizePoseGrid(input,look,facing,view);
  return view ? courtPaths(grid) : gridToPaths(grid, SPRITE_CELL);
}
export function rasterizePoseGrid(input: Pose, look: ActionLook, facing = 1, view?: CourtView): SpriteGrid {
  const p=facing<0?mirrorPose(input):input,t=playerTraits(look.playerId,look.appearance);
  const width = SPRITE_W / SPRITE_CELL, height = SPRITE_H / SPRITE_CELL;
  const grid: SpriteGrid = Array.from({ length: height }, () => Array(width).fill(null));
  const put = (x: number, y: number, color: string) => {
    if (y >= 0 && y < height && x >= 0 && x < width) grid[y][x] = color;
  };
  if (!view && !input.lean && !input.lie && JOINTS.every(joint => input[joint] === STAND[joint])) {
    const still = buildPlayerGrid({ ...look, view: facing < 0 ? 'left' : 'right' });
    still.forEach((row, y) => row.forEach((cell, x) => { if (cell) put(x + PAD_X / SPRITE_CELL, y + PAD_TOP / SPRITE_CELL, cell); }));
    return outlineGrid(grid);
  }
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    const x0 = x + PAD_X, y0 = y + PAD_TOP;
    for (let i = y0; i < y0 + h; i++) grid[i]?.fill(color, Math.max(0, x0), x0 + w);
  };
  // Integer Bresenham strokes: small square brushes, deliberately stepped edges.
  const line=(a:P,b:P,w:number,c:string)=>{
    let x=Math.round(a[0]),y=Math.round(a[1]);const xx=Math.round(b[0]),yy=Math.round(b[1]);
    const dx=Math.abs(xx-x),dy=-Math.abs(yy-y),sx=x<xx?1:-1,sy=y<yy?1:-1;let error=dx+dy;
    for(;;){rect(x-Math.floor(w/2),y-Math.floor(w/2),w,w,c);if(x===xx&&y===yy)break;const e=2*error;if(e>=dy){error+=dy;x+=sx;}if(e<=dx){error+=dx;y+=sy;}}
  };
  const {c:skin,d:dark}=arcadeSkinShade(t.skin);
  const kit=hex(look.primary,'#1d428a'),trim=hex(look.secondary,'#ffc72c'),kitDark=mix(kit,PLAYER_INK,.24);
  const bx=Math.round(p.body[0]*RIG_X_SCALE),by=Math.round(p.body[1]*RIG_Y_SCALE),lean=Math.round((p.lean??0)*RIG_LEAN_SCALE);
  const joint=(v:P):P=>{const q=rigPoint(v);return[q[0]+bx+lean,q[1]+by];};
  const place=(x:number,y:number):P=>p.lie
    ? [PLAYER_CENTER_X+bx+p.lie*(PLAYER_HIP_Y-y),PLAYER_HIP_Y+by+Math.round((x-PLAYER_CENTER_X)*.5)]
    : [x+bx+lean,y+by];
  const leg=(hip:P,k:P,f:P)=>{
    const knee=rigPoint(k),foot=rigPoint(f),ankle:P=[foot[0],foot[1]-5];
    line(hip,knee,9,skin);line(knee,ankle,7,skin);
    line([knee[0]+2,knee[1]],[ankle[0]+2,ankle[1]],view?2:1,dark);
    rect(ankle[0]-4,ankle[1]-1,8,5,WHITE);rect(ankle[0]-4,ankle[1]-1,8,1,trim);
    const direction = view === 'back' || view === 'front' ? (foot[0]<PLAYER_CENTER_X?-1:1) : facing;
    drawPlayerShoe(rect,foot[0],foot[1],kit,kitDark,trim,direction);
  };
  leg(place(39,PLAYER_HIP_Y),p.lK,p.lF);leg(place(57,PLAYER_HIP_Y),p.rK,p.rF);
  const arm=(shoulder:P,e:P,h:P,sleeve:boolean,band:boolean)=>{
    const sh=place(...shoulder),el=p.lie?rigPoint(e):joint(e),hand=p.lie?rigPoint(h):joint(h);
    const a=sleeve?WHITE:skin,shade=sleeve?'#b9bdc9':dark;
    line(sh,el,8,a);line(el,hand,6,a);
    if (view) {
      line([sh[0]+2,sh[1]],[el[0]+2,el[1]],2,shade);
      line([el[0]+1,el[1]],[hand[0]+1,hand[1]],2,shade);
    }
    if(band)rect(hand[0]-3,hand[1]-5,7,3,trim);
    rect(hand[0]-3,hand[1]-2,7,5,skin);
    rect(hand[0]-2,hand[1]+3,5,1,shade);
    rect(hand[0]-3,hand[1]-3,3,2,skin);
    rect(hand[0]+2,hand[1],2,3,shade);
  };
  // A defender facing us shows both palms. Arms reaching toward the far
  // sideline disappear behind the jersey, then emerge above the shoulders.
  const leftNear=facing<0;
  const back=view?.startsWith('back') ?? false;
  const left=()=>arm([38,PLAYER_SHOULDER_Y],p.lE,p.lH,!!t.sleeve&&!back,t.seed%3===0);
  const right=()=>arm([60,PLAYER_SHOULDER_Y],p.rE,p.rH,!!t.sleeve&&back,t.seed%4<2);
  const leftFront=view==='front'||(!back&&leftNear);
  const rightFront=view==='front'||(!back&&!leftNear);
  if (!leftFront) left();
  if (!rightFront) right();
  const up=upperBody(look, view ?? (facing < 0 ? 'frontLeft' : 'frontRight'));
  for (const [x, y, len, color] of up) {
    if (!p.lie) {
      const start = x + bx + lean + PAD_X;
      grid[y + by + PAD_TOP]?.fill(color, start, start + len);
    } else for (let i = 0; i < len; i++) {
      const [px, py] = place(x + i + .5, y + .5);
      put(Math.floor(px + PAD_X), Math.floor(py + PAD_TOP), color);
    }
  }
  if (leftFront) left();
  if (rightFront) right();
  return view ? courtOutline(grid) : outlineGrid(grid);
}

// ---------------------------------------------------------------- cache

const cache = new Map<string, SpritePath[]>();
/** One player in one frame (and facing), drawn once and reused. */
export function actionSprite(frameId: string, pose: Pose, look: ActionLook, facing = 1, view?: CourtView): SpritePath[] {
  const key = `${frameId}|${view ?? ''}|${facing < 0 ? 'L' : 'R'}|${lookKey(look)}`;
  let hit = cache.get(key);
  if (!hit) {
    if (cache.size >= 2800) cache.delete(cache.keys().next().value!);
    hit = rasterizePose(pose, look, facing, view);
    cache.set(key, hit);
  }
  return hit;
}
