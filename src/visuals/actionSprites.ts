import { buildPlayerGrid, outlineGrid, gridToPaths, playerTraits, type Appearance, type SpriteGrid, type SpritePath } from './playerSprite';
import { drawPlayerShoe, PLAYER_PIXELS, PLAYER_CENTER_X, PLAYER_FEET_Y, PLAYER_NECK_Y, PLAYER_HIP_Y, RIG_X_SCALE, RIG_Y_SCALE, RIG_HEAD_SCALE, RIG_LEAN_SCALE, type PlayerView } from './pixelPlayer';
import { PLAYER_INK } from './arcadeFace';
import { arcadeSkinShade } from './wardrobeFit';
import { SPRITE_CELL } from './spriteGrid';
import { courtTorso } from './courtFacing';
import { armSocket, fitArm, paintArm, type ArmSide } from './courtArms';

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
  /** Supporting shoe during locomotion, 0 for the flight between steps. */
  plant?: -1 | 0 | 1;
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

const STAND = pose({ body: [0, 0], lE: [8, 31], lH: [9, 36], rE: [31, 31], rH: [32, 35], ...LEGS_STAND });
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
const DRIBBLE_HAND: [P, P][] = [[[30, 30], [35, 29]], [[31, 30], [35, 33]], [[31, 31], [35, 35]]];
const DRIBBLE = DRIBBLE_HAND.map(([rE, rH],i) => pose({ body: [0, 1+i], lE: [8, 30], lH: [4, 29], rE, rH, ...LEGS_WIDE }));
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

const IDLE6 = loop([STAND, with_(STAND, { body: [0, 1], lH: [8, 36], rH: [32, 36] }), BREATH]);

// One leg from heel strike to toe-off, then recovery to the next step.
// The other leg is half a cycle ahead. A planted foot sweeps backwards
// against the direction of travel, instead of skating forwards.
type StepKey = readonly [knee:P, foot:P, elbow:P, hand:P, dip:number];
function stride(keys:StepKey[], lean:number):Pose[] {
  return keys.map(([lK,lF,lE,lH,dip],i) => {
    const [rK,rF,rE,rH] = keys[(i+keys.length/2)%keys.length];
    return {body:[0,dip],lean,lK,lF,rK,rF,lE,lH,rE:[rE[0]+16,rE[1]],rH:[rH[0]+16,rH[1]]};
  });
}
const WALK6 = stride([
  [[22,44],[27,49],[9,31],[6,35],0],
  [[20,45],[22,49],[10,32],[10,36],1],
  [[18,44],[16,49],[11,31],[14,36],0],
  [[16,44],[12,48],[12,31],[17,34],0],
  [[19,43],[16,46],[11,31],[14,35],1],
  [[22,43],[22,47],[10,31],[10,36],0],
],1);
const RUN8 = stride([
  [[25,42],[31,49],[7,30],[5,34],0],
  [[22,44],[25,49],[8,31],[6,35],2],
  [[19,44],[19,49],[9,32],[14,34],1],
  [[16,44],[13,49],[11,32],[17,30],0],
  [[14,43],[9,46],[14,31],[19,27],0],
  [[17,42],[10,43],[13,31],[18,27],2],
  [[23,40],[16,43],[11,32],[16,31],1],
  [[26,40],[25,45],[8,31],[10,35],0],
],2);
const SPRINT6 = stride([
  [[26,41],[33,49],[7,29],[3,32],0],
  [[22,44],[24,49],[8,30],[6,34],2],
  [[17,44],[14,49],[10,31],[17,31],1],
  [[14,42],[7,45],[15,29],[20,24],0],
  [[18,42],[9,40],[13,29],[19,25],2],
  [[26,39],[21,42],[10,31],[12,34],1],
],4);
const BACKPEDAL6 = loop([
  pose({ body: [-1, 1], lean: -3, lE: [7, 31], lH: [3, 35], rE: [33, 31], rH: [37, 35], lK: [14, 45], lF: [11, 49], rK: [26, 44], rF: [26, 49] }),
  pose({ body: [-1, 2], lean: -3, lE: [7, 31], lH: [4, 36], rE: [33, 31], rH: [36, 36], lK: [15, 45], lF: [15, 49], rK: [25, 45], rF: [24, 49] }),
  pose({ body: [-1, 1], lean: -3, lE: [7, 31], lH: [3, 35], rE: [33, 31], rH: [37, 35], lK: [15, 44], lF: [15, 49], rK: [25, 45], rF: [22, 49] }),
]);
// Open, push off, recover. The trail foot follows the lead without crossing.
const SLIDE6 = ([
  [11,29,49,49,0], [11,32,49,48,1], [11,33,49,49,1],
  [12,31,48,49,0], [15,30,48,49,-1], [13,29,49,49,-1],
] as const).map(([left,right,ly,ry,shift])=>pose({
  body:[shift,shift ? 2 : 3],lE:[8,29],lH:[3,29+shift],rE:[32,29],rH:[38,30-shift],
  lK:[left+1,45],lF:[left,ly],rK:[right-1,45],rF:[right,ry],
}));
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
export const headTop = (p: Pose) => PLAYER_FEET_Y - 3 - rigOffset(p)[1];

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
const cuts = {
  jumper: [.12, .3, .45, .58, .85], layup: [.1, .2, .3, .5, .8],
  dunk: [.19, .35, .55, .84, .93], ft: [.08, .15, .22, .4, .75],
};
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
      case 'jumper': { const i = step(t, cuts.jumper); return { id: `J${i}`, pose: JUMPER[i] }; }
      case 'layup': { const i = step(t, cuts.layup); return { id: `L${i}`, pose: LAYUP6[i] }; }
      case 'dunk': { const i = step(t, cuts.dunk); return { id: `K${i}`, pose: DUNK6[i] }; }
      case 'ft': return frameOf('ft', step(t, cuts.ft));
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

/** In-between action drawings land on integer joints. The sprite artwork
 * is always rasterized afresh, never warped between two images. */
export function smoothFrame(a: AnimInput): ReturnType<typeof pickFrame> {
  const frame = pickFrame(a);
  if (!a.anim) return frame;
  const {kind,t}=a.anim;
  const name=kind==='pass'?'chestPass':kind;
  const keys=ANIMATIONS[name];
  const times=Object.hasOwn(cuts,name)?cuts[name as keyof typeof cuts]:undefined;
  const loop=name==='celebrate'||name==='clap';
  const cursor=t*(name==='celebrate'?9:keys.length);
  const i=times?step(t,times):Math.floor(cursor)%keys.length;
  const j=loop?(i+1)%keys.length:i+1;
  if(!keys[j]||(!loop&&t>=1)||keys[i].lie!==keys[j].lie||name==='spin'&&(i===1||i===3))return frame;
  const start=times?.[i-1]??0;
  const u=times?(t-start)/(times[i]-start):cursor-Math.floor(cursor);
  const sub=Math.round(u*4);
  if(!sub)return frame;
  return {...frame,id:`${frame.id}.${sub}`,pose:blend(keys[i],keys[j],sub/4)};
}

/** Position of the upper hand relative to the sprite's foot anchor. */
/** Old choreography uses a 40×52 rig. Project joints to the new pixel-art grid,
 * keeping the existing replay paths and simulation entirely independent of artwork. */
export const rigPoint = (p: P): P => [Math.round(PLAYER_CENTER_X+(p[0]-20)*RIG_X_SCALE), Math.round(p[1]<=24?p[1]*RIG_HEAD_SCALE:PLAYER_NECK_Y+(p[1]-24)*RIG_Y_SCALE)];
export const unprojectRigPoint = (p: P): P => [20+(p[0]-PLAYER_CENTER_X)/RIG_X_SCALE,p[1]<=PLAYER_NECK_Y?p[1]/RIG_HEAD_SCALE:24+(p[1]-PLAYER_NECK_Y)/RIG_Y_SCALE];
// Reserve room for the knee to bend between the shorts and high tops.
export const rigOffset = (p: Pose): P => [Math.round(p.body[0]*RIG_X_SCALE)+Math.round((p.lean??0)*RIG_LEAN_SCALE),Math.round(p.body[1]*RIG_Y_SCALE)-(p.lie?0:4)];
export function upperHand(input: Pose, facing: number, view:CourtView = facing < 0 ? 'left' : 'right'): P {
  const p = facing < 0 ? mirrorPose(input) : input;
  const left = fitArm(-1,armSocket(-1,view),rigPoint(p.lE),rigPoint(p.lH)).hand;
  const right = fitArm(1,armSocket(1,view),rigPoint(p.rE),rigPoint(p.rH)).hand;
  const point = left[1] === right[1] ? (facing < 0 ? left : right) : left[1] < right[1] ? left : right;
  const offset=rigOffset(p);
  return [point[0]+offset[0]-PLAYER_CENTER_X,point[1]+offset[1]-PLAYER_FEET_Y];
}

/** The pose for a player facing left: arms and legs mirrored and swapped (the head and jersey are drawn unmirrored). */
export function mirrorPose(p: Pose): Pose {
  const m = (v: P): P => [40 - v[0], v[1]];
  return { body: [-p.body[0], p.body[1]], lE: m(p.rE), lH: m(p.rH), rE: m(p.lE), rH: m(p.lH), lK: m(p.rK), lF: m(p.rF), rK: m(p.lK), rF: m(p.lF), air: p.air,
    ...(p.plant!==undefined ? {plant:(-p.plant) as -1|0|1} : {}),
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

interface UpperBody {
  runs: Uint16Array;
  palette: string[];
}
const upperCache = new Map<string, UpperBody>();
const lookKey = (l: ActionLook) => `${l.playerId}|${l.primary}|${l.secondary}|${l.jerseyLabel ?? l.jerseyNumber ?? ''}|${l.age ?? ''}|${l.jerseyStyle ?? ''}|${l.appearance ? JSON.stringify(l.appearance) : ''}`;
function upperBody(look: ActionLook, view: CourtView): UpperBody {
  const key = `${view}|${lookKey(look)}`;
  const cached = upperCache.get(key);
  if (cached) return cached;
  // Stamp horizontal color runs instead of scanning 9,216 portrait cells
  // for every new limb pose. Evict one old view at a time during long games.
  const runs:number[]=[], palette:string[]=[];
  courtTorso(look, view).forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const color = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === color) end++;
      if (color) {
        const index=palette.indexOf(color);
        runs.push(x, y, end - x, index < 0 ? palette.push(color)-1 : index);
      }
      x = end;
    }
  });
  if (upperCache.size >= 280) upperCache.delete(upperCache.keys().next().value!);
  const body={runs:Uint16Array.from(runs),palette};
  upperCache.set(key, body);
  return body;
}

const width = SPRITE_W / SPRITE_CELL, height = SPRITE_H / SPRITE_CELL;
// Scratch space for one synchronous paint. Only owned paths / copies of the
// pixels escape the rasterizer. Avoid allocating and discarding two 162²
// arrays of color references every time a player changes pose.
const pixels = new Uint16Array(width * height);
const OUTLINE = 1;
// Track the occupied span in each row, including the outline once painted.
const firstCell = new Uint16Array(height), endCell = new Uint16Array(height);
type Palette = (string | null)[];

/** Mark a two-cell contour around painted runs. Reserve index 1 for the
 * contour (even actual black paint gets its own index), so a mark never
 * grows another mark while we scan down the same buffer. */
function courtOutline() {
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = firstCell[y]; x < endCell[y];) {
      if (pixels[row + x] <= OUTLINE) { x++; continue; }
      let end = x + 1;
      while (end < width && pixels[row + end] > OUTLINE) end++;
      for (let dy = -2; dy <= 2; dy++) {
        if (y + dy < 0 || y + dy >= height) continue;
        const pad = 2 - Math.abs(dy);
        const line = row + dy * width;
        const first = Math.max(0, x - pad), last = Math.min(width, end + pad);
        firstCell[y + dy] = Math.min(firstCell[y + dy], first);
        endCell[y + dy] = Math.max(endCell[y + dy], last);
        for (let i = line + first; i < line + last; i++) {
          if (!pixels[i]) pixels[i] = OUTLINE;
        }
      }
      x = end;
    }
  }
}

// The same scratch memory is reused by a single synchronous paint. Store a
// run as five small integers instead of allocating a new object for every
// stripe in every pose. A sprite path only owns the finished string.
const bands = new Uint16Array(pixels.length * 5);
const latest = new Int32Array(width);
const rectCommand: string[]=[];
/** Extend identical runs down through adjacent rows. */
function courtPaths(colors: Palette): SpritePath[] {
  let count = 0;
  latest.fill(-1);
  // The outline owns index one during contouring. The same ink used on the
  // jersey can now share its SVG path.
  const ink = colors.indexOf(PLAYER_INK,2);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = firstCell[y]; x < endCell[y];) {
      const index = pixels[row + x];
      const fill = index===ink ? OUTLINE : index;
      if (!fill) { x++; continue; }
      let end = x + 1;
      while (end < endCell[y]) {
        const next = pixels[row + end];
        if (next!==fill && !(next===ink && fill===OUTLINE)) break;
        end++;
      }
      const band = latest[x];
      if (band>=0 && bands[band+2]===y && bands[band+3]===end-x && bands[band+4]===fill) {
        bands[band+2]++;
      } else {
        latest[x]=count;
        bands[count++]=x;
        bands[count++]=y;
        bands[count++]=y+1;
        bands[count++]=end-x;
        bands[count++]=fill;
      }
      x = end;
    }
  }
  const path:string[][]=Array.from({length:colors.length},()=>[]);
  for (let i=0;i<count;i+=5) {
    const x=bands[i], y=bands[i+1], w=bands[i+3];
    const h=bands[i+2]-y, size=w*(height+1)+h;
    const shape=rectCommand[size]??=(`h${w}v${h}h-${w}z`);
    path[bands[i+4]].push(`M${x} ${y}${shape}`);
  }
  const result:SpritePath[]=[];
  for(let i=1;i<path.length;i++) if(path[i].length) result.push({fill:colors[i]!,d:path[i].join('')});
  return result;
}

/** Every frame is rasterized once to integer cells. A rigid head/torso keeps the
 * character's silhouette intact; only arms and legs change between drawn poses. */
export function rasterizePose(input: Pose, look: ActionLook, facing = 1, view?: CourtView): SpritePath[] {
  if (!view) return gridToPaths(rasterizePoseGrid(input, look, facing), SPRITE_CELL);
  return courtPaths(paintPose(input, look, facing, view));
}
/** Write the same indexed cells as the SVG painter straight into the live
 * canvas buffer. Convert each uniform/skin color once per pose. */
export function paintPoseBitmap(input: Pose, look: ActionLook, facing: number, view: CourtView,
  output: Uint32Array, pack: (hex: string) => number) {
  const colors = paintPose(input, look, facing, view);
  const rgba = colors.map(c => c ? pack(c) : 0);
  output.fill(0);
  for (let y = 0; y < height; y++) {
    const row = y * width, end = row + endCell[y];
    for (let i = row + firstCell[y]; i < end; i++) output[i] = rgba[pixels[i]];
  }
}

export function rasterizePoseGrid(input: Pose, look: ActionLook, facing = 1, view?: CourtView): SpriteGrid {
  const colors = paintPose(input, look, facing, view);
  const grid: SpriteGrid = Array.from({length: height}, () => Array(width).fill(null));
  for (let y = 0; y < height; y++) {
    for (let x = firstCell[y]; x < endCell[y]; x++) grid[y][x] = colors[pixels[y * width + x]];
  }
  return view ? grid : outlineGrid(grid);
}
function paintPose(input: Pose, look: ActionLook, facing: number, view?: CourtView): Palette {
  const p = facing < 0 ? mirrorPose(input) : input, t = playerTraits(look.playerId, look.appearance);
  pixels.fill(0);
  firstCell.fill(width);
  endCell.fill(0);
  const colors: Palette = [null, PLAYER_INK];
  const indices = new Map<string, number>();
  const colorIndex = (c: string) => {
    let id = indices.get(c);
    if (id === undefined) { id = colors.length; colors.push(c); indices.set(c, id); }
    return id;
  };
  const put = (x: number, y: number, color: string) => {
    if (y >= 0 && y < height && x >= 0 && x < width) {
      firstCell[y] = Math.min(firstCell[y], x);
      endCell[y] = Math.max(endCell[y], x + 1);
      pixels[y * width + x] = colorIndex(color);
    }
  };
  if (!view && !input.lean && !input.lie && JOINTS.every(joint => input[joint] === STAND[joint])) {
    const still = buildPlayerGrid({ ...look, view: facing < 0 ? 'left' : 'right' });
    still.forEach((row, y) => row.forEach((cell, x) => { if (cell) put(x + PAD_X / SPRITE_CELL, y + PAD_TOP / SPRITE_CELL, cell); }));
    return colors;
  }
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    const x0 = Math.max(0, x + PAD_X), x1 = Math.min(width, x + PAD_X + w);
    const y0 = Math.max(0, y + PAD_TOP), y1 = Math.min(height, y + PAD_TOP + h);
    if (x1 <= x0 || y1 <= y0) return;
    const ink = colorIndex(color);
    for (let i = y0; i < y1; i++) {
      firstCell[i] = Math.min(firstCell[i], x0);
      endCell[i] = Math.max(endCell[i], x1);
      const row = i * width;
      for (let j = row + x0; j < row + x1; j++) pixels[j] = ink;
    }
  };
  // Integer Bresenham strokes: small square brushes, deliberately stepped edges.
  const line=(a:P,b:P,w:number,c:string)=>{
    let x=Math.round(a[0]),y=Math.round(a[1]);const xx=Math.round(b[0]),yy=Math.round(b[1]);
    const dx=Math.abs(xx-x),dy=-Math.abs(yy-y),sx=x<xx?1:-1,sy=y<yy?1:-1;let error=dx+dy;
    for(;;){rect(x-Math.floor(w/2),y-Math.floor(w/2),w,w,c);if(x===xx&&y===yy)break;const e=2*error;if(e>=dy){error+=dy;x+=sx;}if(e<=dx){error+=dx;y+=sy;}}
  };
  const {c:skin,d:dark}=arcadeSkinShade(t.skin);
  const kit=hex(look.primary,'#1d428a'),trim=hex(look.secondary,'#ffc72c'),kitDark=mix(kit,PLAYER_INK,.24);
  const bx=Math.round(p.body[0]*RIG_X_SCALE),by=rigOffset(p)[1],lean=Math.round((p.lean??0)*RIG_LEAN_SCALE);
  const joint=(v:P):P=>{const q=rigPoint(v);return[q[0]+bx+lean,q[1]+by];};
  const place=(x:number,y:number):P=>p.lie
    ? [PLAYER_CENTER_X+bx+p.lie*(PLAYER_HIP_Y-y),PLAYER_HIP_Y+by+Math.round((x-PLAYER_CENTER_X)*.5)]
    : [x+bx+lean,y+by];
  const leg=(hip:P,k:P,f:P,near:boolean,side:ArmSide)=>{
    const knee=rigPoint(k),foot=rigPoint(f),ankle:P=[foot[0],foot[1]-5];
    const color = near ? skin : dark;
    line(hip,knee,8,color);line(knee,ankle,7,color);
    line([knee[0]+2,knee[1]],[ankle[0]+2,ankle[1]],view?2:1,dark);
    rect(ankle[0]-4,ankle[1]-4,8,5,WHITE);rect(ankle[0]-4,ankle[1]-4,8,2,trim);
    const direction = view === 'back' || view === 'front' ? (foot[0]<PLAYER_CENTER_X?-1:1) : facing;
    // Hand-drawn angled high-top after toe-off. The heel lifts before the
    // knee travels forward. Keep the stance sole flat on the hardwood.
    const toeDown=p.plant!==undefined&&p.plant!==side&&f[1]<=45&&(f[0]-20)*facing<-3&&view!=='front'&&view!=='back';
    if (toeDown) {
      const stamp=(x:number,y:number,w:number,h:number,c:string)=>
        rect(foot[0]+(direction>0?x:1-x-w),foot[1]+y,w,h,c);
      stamp(-4,-7,8,7,kitDark);
      for(let i=0;i<5;i++){
        stamp(-6+i*2,-5+i*2,5,5,near?kit:kitDark);
        stamp(-6+i*2,-1+i*2,3,2,WHITE);
      }
      stamp(0,-3,4,2,WHITE); stamp(3,0,3,1,trim);
    } else drawPlayerShoe(rect,foot[0],foot[1],near?kit:kitDark,kitDark,trim,direction);
  };
  // Narrow the hips during a crossing stride. Draw the rear leg first so
  // the toe of the lifted shoe can pass behind the weight-bearing ankle.
  const profileStride=p.plant!==undefined&&view!=='front'&&view!=='back';
  const span=profileStride||p.lK[0]>=p.rK[0]?4:8;
  const firstLeft=p.lF[1]<p.rF[1] || (p.lF[1]===p.rF[1]&&facing<0);
  const legAt=(side:ArmSide,near:boolean)=>leg(place(PLAYER_CENTER_X+span*side,PLAYER_HIP_Y),
    side<0?p.lK:p.rK,side<0?p.lF:p.rF,near,side);
  legAt(firstLeft?-1:1,p.lF[1]===p.rF[1]); legAt(firstLeft?1:-1,true);
  const arm=(side:ArmSide,e:P,h:P,sleeve:boolean,band:boolean)=>{
    const sh=place(...armSocket(side,view)),el=p.lie?rigPoint(e):joint(e),hand=p.lie?rigPoint(h):joint(h);
    paintArm(rect,line,side,fitArm(side,sh,el,hand,!!p.lie),skin,dark,sleeve,band?trim:null);
  };
  // A defender facing us shows both palms. Arms reaching toward the far
  // sideline disappear behind the jersey, then emerge above the shoulders.
  const leftNear=facing>0;
  const back=view?.startsWith('back') ?? false;
  const left=()=>arm(-1,p.lE,p.lH,!!t.sleeve&&!back,(back?t.seed%4<2:t.seed%3===0));
  const right=()=>arm(1,p.rE,p.rH,!!t.sleeve&&back,(back?t.seed%3===0:t.seed%4<2));
  const leftFront=view==='front'||(!back&&leftNear);
  const rightFront=view==='front'||(!back&&!leftNear);
  if (!leftFront) left();
  if (!rightFront) right();
  const {runs,palette}=upperBody(look, view ?? (facing < 0 ? 'frontLeft' : 'frontRight'));
  const paints=palette.map(colorIndex);
  for (let r=0;r<runs.length;r+=4) {
    const x=runs[r],y=runs[r+1],len=runs[r+2],c=runs[r+3];
    if (!p.lie) {
      const left=x+bx+lean+PAD_X, top=y+by+PAD_TOP;
      if (left<0 || left+len>width || top<0 || top>=height) {
        rect(x + bx + lean, y + by, len, 1, palette[c]);
        continue;
      }
      firstCell[top]=Math.min(firstCell[top],left);
      endCell[top]=Math.max(endCell[top],left+len);
      const start=top*width+left;
      for (let j=start;j<start+len;j++) pixels[j]=paints[c];
    } else for (let i = 0; i < len; i++) {
      const [px, py] = place(x + i + .5, y + .5);
      put(Math.floor(px + PAD_X), Math.floor(py + PAD_TOP), palette[c]);
    }
  }
  if (leftFront) left();
  if (rightFront) right();
  if (view) courtOutline();
  return colors;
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
