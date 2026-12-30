import { THREE } from './core.js';

// What people do when they are run into: stumble and catch themselves, or go down, lie there a moment and get up again.
// Nobody recorded these, so they are posed here on each person's own skeleton (public/people/joints.json, worked out from
// the recorded clips by pipeline/people/joints.mjs) and added as more rows to that person's table of baked frames. From
// then on they are clips like any other: the shader knows no difference.
//
// A pose is a list of joint turns in degrees [x, y, z] away from the first frame of the standing clip, each about the
// person's own axes and carried on to everything below that joint. x to the person's left, y up, z forwards, so:
//   x  + bends forwards what points up (back, neck, head) and swings back what hangs down (arm, thigh); a calf bends with +, a forearm with -
//   y  + turns to the left          z  + leans to the right; lifts a hanging left arm out to the side (the right one needs -)
// `body` turns the whole person about the pelvis. The height is not posed: every frame is set down so that its lowest point touches the ground.
const FPS = 20;
const CLIPS = {
  // pushed from behind, on the feet: the hips are knocked out from under the shoulders, two long steps, upright again
  trip_f: [
    [0, {}],
    [0.12, { body: [6, 0, 0], Spine: [-10, 0, 0], Spine2: [-8, 0, 0], Head: [-16, 0, 0], LArm: [22, 0, 10], RArm: [26, 0, -10], LFore: [-15, 0, 0], RFore: [-15, 0, 0], LThigh: [-22, 0, 0], LCalf: [34, 0, 0] }],
    [0.34, { body: [20, 0, 4], Spine: [8, 0, 0], Spine2: [8, -8, 0], Head: [-12, 0, 0], LArm: [-38, 0, 38], RArm: [-66, 0, -26], LFore: [-36, 0, 0], RFore: [-30, 0, 0], LThigh: [-52, 0, 0], LCalf: [40, 0, 0], RThigh: [12, 0, 0], RCalf: [16, 0, 0], RFoot: [18, 0, 0] }],
    [0.62, { body: [17, 0, -4], Spine: [9, 0, 0], Spine2: [7, 10, 0], Head: [-8, 0, 0], LArm: [-62, 0, 24], RArm: [-24, 0, -42], LFore: [-34, 0, 0], RFore: [-40, 0, 0], LThigh: [6, 0, 0], LCalf: [16, 0, 0], LFoot: [16, 0, 0], RThigh: [-46, 0, 0], RCalf: [38, 0, 0] }],
    [0.92, { body: [8, 0, 0], Spine: [8, 0, 0], Spine2: [5, 0, 0], Head: [2, 16, 0], LArm: [-20, 0, 22], RArm: [-14, 0, -24], LFore: [-28, 0, 0], RFore: [-26, 0, 0], LThigh: [-20, 0, 0], LCalf: [22, 0, 0], RThigh: [-10, 0, 0], RCalf: [12, 0, 0] }],
    [1.25, { body: [1, 0, 0], Spine: [3, 0, 0], Head: [4, 34, 0], LArm: [-6, 0, 8], RArm: [-4, 0, -8], LFore: [-14, 0, 0], RFore: [-10, 0, 0] }],
    [1.6, {}],
  ],
  // pushed from the front, on the feet: folds over the blow, two steps back with the arms out
  trip_b: [
    [0, {}],
    [0.12, { body: [-3, 0, 0], Spine: [16, 0, 0], Spine2: [10, 0, 0], Head: [16, 0, 0], LArm: [-34, 0, 12], RArm: [-36, 0, -12], LFore: [-22, 0, 0], RFore: [-22, 0, 0] }],
    [0.34, { body: [-13, 0, -4], Spine: [10, 0, 0], Spine2: [6, 8, 0], Head: [12, 0, 0], LArm: [-46, 0, 44], RArm: [-22, 0, -56], LFore: [-34, 0, 0], RFore: [-30, 0, 0], RThigh: [32, 0, 0], RCalf: [26, 0, 0], RFoot: [-10, 0, 0], LThigh: [-12, 0, 0], LCalf: [16, 0, 0] }],
    [0.62, { body: [-9, 0, 4], Spine: [10, 0, 0], Spine2: [6, -8, 0], Head: [8, 0, 0], LArm: [-20, 0, 54], RArm: [-44, 0, -36], LFore: [-28, 0, 0], RFore: [-36, 0, 0], LThigh: [30, 0, 0], LCalf: [24, 0, 0], LFoot: [-10, 0, 0], RThigh: [-14, 0, 0], RCalf: [20, 0, 0] }],
    [0.95, { body: [-1, 0, 0], Spine: [12, 0, 0], Spine2: [6, 0, 0], Head: [4, 0, 0], LArm: [-22, 0, 20], RArm: [-20, 0, -20], LFore: [-34, 0, 0], RFore: [-34, 0, 0], LThigh: [-12, 0, 0], LCalf: [20, 0, 0], RThigh: [-14, 0, 0], RCalf: [22, 0, 0] }],
    [1.3, { Spine: [5, 0, 0], Head: [2, 0, 0], LArm: [-8, 0, 8], RArm: [-8, 0, -8], LFore: [-16, 0, 0], RFore: [-16, 0, 0] }],
    [1.65, {}],
  ],
  // knocked down from behind: a step that comes too late, onto the knees and hands, flat on the front; up over hands and knees
  fall_f: [
    [0, {}],
    [0.1, { body: [8, 0, 0], Spine: [-14, 0, 0], Spine2: [-10, 0, 0], Head: [-22, 0, 0], LArm: [28, 0, 14], RArm: [30, 0, -14], LFore: [-14, 0, 0], RFore: [-14, 0, 0], LThigh: [-16, 0, 0], LCalf: [30, 0, 0], RThigh: [-6, 0, 0], RCalf: [20, 0, 0] }],
    [0.3, { body: [32, 0, 4], Spine: [4, 0, 0], Spine2: [4, 0, 0], Head: [-26, 0, 0], LArm: [-78, 0, 18], RArm: [-88, 0, -14], LFore: [-30, 0, 0], RFore: [-24, 0, 0], LThigh: [-52, 0, 0], LCalf: [72, 0, 0], RThigh: [-14, 0, 0], RCalf: [46, 0, 0], RFoot: [24, 0, 0] }],
    [0.52, { body: [58, 0, 3], Spine: [4, 0, 0], Spine2: [2, 0, 0], Head: [-34, 0, 0], LArm: [-92, 0, 14], RArm: [-98, 0, -14], LFore: [-24, 0, 0], RFore: [-22, 0, 0], LThigh: [-52, 0, 0], LCalf: [80, 0, 0], RThigh: [-40, 0, 0], RCalf: [74, 0, 0], LFoot: [30, 0, 0], RFoot: [34, 0, 0] }],
    [0.74, { body: [82, 0, 0], Spine: [-4, 0, 0], Spine2: [-6, 0, 0], Head: [-22, 24, 0], LArm: [-120, 0, 30], RArm: [-126, 0, -30], LFore: [-70, 0, 0], RFore: [-66, 0, 0], LThigh: [-8, 0, 6], LCalf: [24, 0, 0], RThigh: [2, 0, -6], RCalf: [14, 0, 0], LFoot: [52, 0, 0], RFoot: [56, 0, 0] }],
    [0.92, { body: [88, 0, 0], Spine: [0, 0, 0], Spine2: [-3, 0, 0], Head: [-10, 52, 0], LArm: [-128, 0, 34], RArm: [-134, 0, -36], LFore: [-78, 0, 0], RFore: [-70, 0, 0], LThigh: [-2, 0, 9], LCalf: [9, 0, 0], RThigh: [1, 0, -8], RCalf: [4, 0, 0], LFoot: [58, 0, 0], RFoot: [60, 0, 0] }],
    [1.7, { body: [88, 0, 0], Spine: [0, 0, 0], Spine2: [-2, 0, 0], Head: [-8, 50, 0], LArm: [-128, 0, 34], RArm: [-134, 0, -36], LFore: [-80, 0, 0], RFore: [-72, 0, 0], LThigh: [-2, 0, 9], LCalf: [10, 0, 0], RThigh: [1, 0, -8], RCalf: [5, 0, 0], LFoot: [58, 0, 0], RFoot: [60, 0, 0] }],
    [2.15, { body: [80, 0, 0], Spine: [-10, 0, 0], Spine2: [-10, 0, 0], Head: [-22, 18, 0], LArm: [-96, 0, 24], RArm: [-98, 0, -24], LFore: [-62, 0, 0], RFore: [-60, 0, 0], LThigh: [-26, 0, 8], LCalf: [48, 0, 0], RThigh: [-10, 0, -6], RCalf: [28, 0, 0], LFoot: [42, 0, 0], RFoot: [48, 0, 0] }],
    [2.65, { body: [70, 0, 0], Spine: [4, 0, 0], Spine2: [4, 0, 0], Head: [-10, 0, 0], LArm: [-84, 0, 8], RArm: [-84, 0, -8], LFore: [-10, 0, 0], RFore: [-10, 0, 0], LThigh: [-74, 0, 6], LCalf: [94, 0, 0], RThigh: [-70, 0, -6], RCalf: [90, 0, 0], LFoot: [30, 0, 0], RFoot: [30, 0, 0] }],
    [3.2, { body: [30, 0, 0], Spine: [12, 0, 0], Spine2: [8, 0, 0], Head: [0, 0, 0], LArm: [-52, 0, 8], RArm: [-26, 0, -10], LFore: [-22, 0, 0], RFore: [-20, 0, 0], LThigh: [-108, 0, 6], LCalf: [84, 0, 0], LFoot: [-6, 0, 0], RThigh: [-34, 0, -4], RCalf: [94, 0, 0], RFoot: [-34, 0, 0] }],
    [3.7, { body: [32, 0, 0], Spine: [12, 0, 0], Spine2: [6, 0, 0], Head: [-4, 0, 0], LArm: [-52, 0, 8], RArm: [-34, 0, -10], LFore: [-20, 0, 0], RFore: [-20, 0, 0], LThigh: [-76, 0, 4], LCalf: [58, 0, 0], LFoot: [-14, 0, 0], RThigh: [-38, 0, -4], RCalf: [44, 0, 0], RFoot: [-8, 0, 0] }],
    [4.2, { body: [8, 0, 0], Spine: [13, 0, 0], Spine2: [6, 0, 0], Head: [16, -10, 0], LArm: [-26, 0, 8], RArm: [-30, 0, -4], LFore: [-40, 0, 0], RFore: [-52, 0, 0], LThigh: [-18, 0, 0], LCalf: [14, 0, 0], LFoot: [-4, 0, 0], RThigh: [-14, 0, 0], RCalf: [12, 0, 0] }],
    [4.75, {}],
  ],
  // knocked down from the front: folds over the blow, sits down hard, onto the back; sits up, rolls over the feet and stands
  fall_b: [
    [0, {}],
    [0.1, { body: [-4, 0, 0], Spine: [20, 0, 0], Spine2: [12, 0, 0], Head: [20, 0, 0], LArm: [-44, 0, 12], RArm: [-46, 0, -12], LFore: [-20, 0, 0], RFore: [-20, 0, 0], LThigh: [-8, 0, 0], RThigh: [-12, 0, 0] }],
    [0.3, { body: [-24, 0, -4], Spine: [16, 0, 0], Spine2: [8, 0, 0], Head: [20, 0, 0], LArm: [-54, 0, 40], RArm: [-48, 0, -44], LFore: [-28, 0, 0], RFore: [-30, 0, 0], LThigh: [-34, 0, 0], LCalf: [42, 0, 0], RThigh: [-14, 0, 0], RCalf: [40, 0, 0] }],
    [0.5, { body: [-36, 0, -3], Spine: [14, 0, 0], Spine2: [8, 0, 0], Head: [22, 0, 0], LArm: [24, 0, 36], RArm: [28, 0, -36], LFore: [-20, 0, 0], RFore: [-18, 0, 0], LThigh: [-66, 0, 4], LCalf: [56, 0, 0], RThigh: [-52, 0, -4], RCalf: [50, 0, 0] }],
    [0.74, { body: [-68, 0, 0], Spine: [8, 0, 0], Spine2: [6, 0, 0], Head: [24, 0, 0], LArm: [6, 0, 58], RArm: [4, 0, -60], LFore: [-34, 0, 0], RFore: [-30, 0, 0], LThigh: [-48, 0, 6], LCalf: [40, 0, 0], RThigh: [-30, 0, -8], RCalf: [26, 0, 0] }],
    [0.94, { body: [-88, 0, 0], Spine: [2, 0, 0], Spine2: [0, 0, 0], Head: [4, 14, 0], LArm: [-4, 0, 62], RArm: [-4, 0, -58], LFore: [-28, 0, 0], RFore: [-40, 0, 0], LThigh: [-26, 0, 8], LCalf: [46, 0, 0], RThigh: [-4, 0, -9], RCalf: [6, 0, 0], RFoot: [14, 0, 0] }],
    [1.7, { body: [-88, 0, 0], Spine: [3, 0, 0], Spine2: [1, 0, 0], Head: [6, -12, 0], LArm: [-4, 0, 60], RArm: [-20, 0, -40], LFore: [-28, 0, 0], RFore: [-66, 0, 0], LThigh: [-34, 0, 6], LCalf: [60, 0, 0], RThigh: [-6, 0, -9], RCalf: [10, 0, 0], RFoot: [14, 0, 0] }],
    [2.3, { body: [-46, 0, 0], Spine: [20, 0, 0], Spine2: [10, 0, 0], Head: [12, 0, 0], LArm: [30, 0, 22], RArm: [26, 0, -22], LFore: [-14, 0, 0], RFore: [-16, 0, 0], LThigh: [-66, 0, 6], LCalf: [66, 0, 0], RThigh: [-52, 0, -8], RCalf: [44, 0, 0] }],
    [2.85, { body: [-6, 0, 0], Spine: [28, 0, 0], Spine2: [14, 0, 0], Head: [-8, 0, 0], LArm: [-44, 0, 16], RArm: [8, 0, -24], LFore: [-30, 0, 0], RFore: [-10, 0, 0], LThigh: [-112, 0, 10], LCalf: [124, 0, 0], LFoot: [-6, 0, 0], RThigh: [-108, 0, -12], RCalf: [122, 0, 0], RFoot: [-8, 0, 0] }],
    [3.35, { body: [34, 0, 0], Spine: [18, 0, 0], Spine2: [8, 0, 0], Head: [-14, 0, 0], LArm: [-58, 0, 10], RArm: [-54, 0, -10], LFore: [-18, 0, 0], RFore: [-20, 0, 0], LThigh: [-98, 0, 6], LCalf: [88, 0, 0], LFoot: [-24, 0, 0], RThigh: [-92, 0, -6], RCalf: [84, 0, 0], RFoot: [-26, 0, 0] }],
    [3.9, { body: [14, 0, 0], Spine: [15, 0, 0], Spine2: [6, 0, 0], Head: [6, 0, 0], LArm: [-24, 0, 8], RArm: [4, 0, -14], LFore: [-26, 0, 0], RFore: [-46, 0, 0], LThigh: [-34, 0, 0], LCalf: [30, 0, 0], LFoot: [-10, 0, 0], RThigh: [-28, 0, 0], RCalf: [24, 0, 0], RFoot: [-10, 0, 0] }],
    [4.55, {}],
  ],
};
// thrown off a scooter or a motorbike: it begins as they sat, hands out to the bars, and ends like the fall on the front
CLIPS.spill = [
  [0, { Spine: [10, 0, 0], Head: [-4, 0, 0], LArm: [-56, 0, 8], RArm: [-56, 0, -8], LFore: [-24, 0, 0], RFore: [-24, 0, 0], LThigh: [-78, 0, 12], LCalf: [84, 0, 0], RThigh: [-78, 0, -12], RCalf: [84, 0, 0] }],
  [0.16, { body: [20, 0, 6], Spine: [4, 0, 0], Head: [-20, 0, 0], LArm: [-82, 0, 26], RArm: [-74, 0, -30], LFore: [-22, 0, 0], RFore: [-26, 0, 0], LThigh: [-64, 0, 16], LCalf: [70, 0, 0], RThigh: [-44, 0, -18], RCalf: [62, 0, 0] }],
  [0.36, { body: [46, 0, 4], Spine: [2, 0, 0], Spine2: [2, 0, 0], Head: [-32, 0, 0], LArm: [-94, 0, 18], RArm: [-100, 0, -20], LFore: [-22, 0, 0], RFore: [-20, 0, 0], LThigh: [-50, 0, 6], LCalf: [70, 0, 0], RThigh: [-26, 0, -8], RCalf: [56, 0, 0], RFoot: [24, 0, 0] }],
  ...CLIPS.fall_f.filter((k) => k[0] > 0.5),
];
// bending down to a machine that lies on the road, and walking it upright by the bars
CLIPS.lift = [
  [0, {}],
  [0.6, { body: [22, 0, 0], Spine: [26, 0, 0], Spine2: [14, 0, 0], Head: [-6, 0, 0], LArm: [-76, 0, 10], RArm: [-76, 0, -10], LFore: [-8, 0, 0], RFore: [-8, 0, 0], LThigh: [-66, 0, 6], LCalf: [58, 0, 0], LFoot: [-14, 0, 0], RThigh: [-36, 0, -6], RCalf: [44, 0, 0], RFoot: [-30, 0, 0] }],
  [0.8, { body: [22, 0, 0], Spine: [24, 0, 0], Spine2: [13, 0, 0], Head: [-10, 0, 0], LArm: [-76, 0, 10], RArm: [-76, 0, -10], LFore: [-12, 0, 0], RFore: [-12, 0, 0], LThigh: [-66, 0, 6], LCalf: [58, 0, 0], LFoot: [-14, 0, 0], RThigh: [-36, 0, -6], RCalf: [44, 0, 0], RFoot: [-30, 0, 0] }],
  [1.4, { body: [10, 0, 0], Spine: [12, 0, 0], Spine2: [6, 0, 0], Head: [-4, 0, 0], LArm: [-60, 0, 8], RArm: [-60, 0, -8], LFore: [-20, 0, 0], RFore: [-20, 0, 0], LThigh: [-32, 0, 3], LCalf: [28, 0, 0], LFoot: [-6, 0, 0], RThigh: [-6, 0, -3], RCalf: [14, 0, 0], RFoot: [-18, 0, 0] }],
  [1.85, { Spine: [5, 0, 0], Head: [4, 0, 0], LArm: [-44, 0, 6], RArm: [-44, 0, -6], LFore: [-22, 0, 0], RFore: [-22, 0, 0] }],
  [2.3, { Spine: [5, 0, 0], Head: [4, 0, 0], LArm: [-44, 0, 6], RArm: [-44, 0, -6], LFore: [-22, 0, 0], RFore: [-22, 0, 0] }],
];
// running from gunfire: one stride with each leg, a loop (the second half is the first in a mirror)
const MIRROR = (p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k[0] === 'L' ? 'R' + k.slice(1) : k[0] === 'R' ? 'L' + k.slice(1) : k, [v[0], -v[1], -v[2]]]));
const STRIDE = [
  { body: [11, 0, 0], Spine: [5, 0, 0], Spine2: [3, 9, 0], Head: [-12, -6, 0], RThigh: [-40, 0, 0], RCalf: [24, 0, 0], RFoot: [-4, 0, 0], LThigh: [10, 0, 0], LCalf: [66, 0, 0], LFoot: [24, 0, 0], LArm: [-44, 0, 6], LFore: [-84, 0, 0], RArm: [44, 0, -10], RFore: [-78, 0, 0] },
  { body: [12, 0, 1], Spine: [5, 0, 0], Spine2: [3, 2, 0], Head: [-12, -1, 0], RThigh: [-14, 0, 0], RCalf: [36, 0, 0], RFoot: [-8, 0, 0], LThigh: [-12, 0, 0], LCalf: [98, 0, 0], LFoot: [20, 0, 0], LArm: [-10, 0, 9], LFore: [-82, 0, 0], RArm: [8, 0, -9], RFore: [-82, 0, 0] },
  { body: [11, 0, 0], Spine: [5, 0, 0], Spine2: [3, -7, 0], Head: [-12, 5, 0], RThigh: [22, 0, 0], RCalf: [16, 0, 0], RFoot: [26, 0, 0], LThigh: [-56, 0, 0], LCalf: [80, 0, 0], LFoot: [4, 0, 0], LArm: [28, 0, 10], LFore: [-80, 0, 0], RArm: [-28, 0, -6], RFore: [-86, 0, 0] },
];
CLIPS.run = [...STRIDE.map((p, i) => [i * 0.1, p]), ...STRIDE.map((p, i) => [0.3 + i * 0.1, MIRROR(p)]), [0.6, STRIDE[0]]];
// down on the haunches with the arms over the head, shaking, and up again
const DUCK = (s) => ({ body: [16, s * 2, 0], Spine: [30, 0, 0], Spine2: [18, s * 3, 0], Head: [26, 0, 0], LArm: [-128, 0, 22], RArm: [-130, 0, -22], LFore: [-118, 0, 0], RFore: [-116, 0, 0], LThigh: [-104, 0, 9], LCalf: [122, 0, 0], LFoot: [-10, 0, 0], RThigh: [-96, 0, -9], RCalf: [120, 0, 0], RFoot: [-8, 0, 0] });
CLIPS.cower = [[0, {}], [0.4, DUCK(0)], [0.55, DUCK(1)], [0.7, DUCK(-1)], [0.85, DUCK(1)], [1, DUCK(0)], [1.7, {}]];
// both arms out in front, a pistol in them, the feet apart
{ const A = (b) => ({ body: [0, 0, 0], Spine: [5 + b, 0, 0], Spine2: [2, 0, 0], Head: [-2, 0, 0], RArm: [-84, 17, 0], RFore: [-6, 0, 0], LArm: [-82, -26, 0], LFore: [-10, 0, 0], LThigh: [-13, 0, 5], LCalf: [9, 0, 0], RThigh: [9, 0, -5], RCalf: [6, 0, 0] }); CLIPS.aim = [[0, A(0)], [0.6, A(0.8)], [1.2, A(0)]]; }
// a glass of tea in the left hand, a cigarette in the right: a drag, the ash off, a sip, another drag. The arms were worked out with dev_pose.js
{ const RR = { RArm: [2, -4, -8], RFore: [-46, -4, 17], RHand: [-18, 7, 15] }, RM = { RArm: [-66, 12, 9], RFore: [-103, 71, -31], RHand: [7, -42, 6] }, RH = { RArm: [-34, 4, 0], RFore: [-84, 34, -8], RHand: [-6, -18, 10] }, LG = { LArm: [-2, -24, 5], LFore: [-69, 5, -7], LHand: [-13, 10, -12] }, LS = { LArm: [-60, -56, 56], LFore: [-101, -20, 5], LHand: [28, 32, -9] };
  const P = (r, l, s, hx, hy, b = 0) => ({ body: [0, 0, 0], Spine: [2, 0, s], Spine2: [0, hy * 0.18, -s * 0.6], Head: [hx, hy, 0], LThigh: [-6 - b, 0, 5], LCalf: [9 + b * 1.6, 0, 0], LFoot: [-2, 0, 0], RThigh: [2, 0, -4], RCalf: [1, 0, 0], ...r, ...l });
  CLIPS.sutta = [[0, {}], [1.2, P(RR, LG, 0, 2, 0)], [2.2, P(RR, LG, 0.6, 2, 10)], [2.7, P(RH, LG, 0.6, 3, 4)], [3.2, P(RM, LG, 0.4, 2, 0)], [4.9, P(RM, LG, 0.4, 0, 0)], [5.5, P(RH, LG, 0, -3, 0)], [6.2, P(RR, LG, 0, -9, -3)], [8.2, P(RR, LG, -0.8, -4, -8)], [9.0, P({ ...RR, RFore: [-54, -4, 17], RHand: [-2, 7, 15] }, LG, -1, 8, -10)], [9.25, P({ ...RR, RFore: [-48, -4, 17], RHand: [-24, 7, 15] }, LG, -1, 9, -10)], [9.8, P(RR, LG, -1, 4, -22, 2)], [11.6, P(RR, LG, -1, 2, -26, 2)], [12.6, P(RR, LG, -0.4, 4, -4, 1)], [13.5, P(RR, LS, 0, -4, 0)], [14.9, P(RR, LS, 0, -9, 0)], [15.8, P(RR, LG, 0.4, 2, 6)], [17.6, P(RR, LG, 1, 1, 24, 1)], [18.6, P(RH, LG, 0.8, 3, 8)], [19.1, P(RM, LG, 0.5, 2, 0)], [20.8, P(RM, LG, 0.4, 0, 0)], [21.4, P(RH, LG, 0, -4, 4)], [22.1, P(RR, LG, 0, -10, 8)], [24.2, P(RR, LG, 0.2, 0, 4)], [25.4, P(RR, LG, 0.6, 2, 10)]]; }
// for chai.js: the part that goes round, when he draws on it, breathes out, sips, knocks the ash off (seconds into the clip)
export const SUTTA = { loop: [2.2, 25.35], drags: [[3.25, 4.9], [19.15, 20.8]], out: [[6.0, 7.9], [21.9, 23.9]], sips: [[13.4, 15.0]], flick: [9.16] };
export const RUN_STRIDE = 2.25; // metres covered by one loop of the run
// seconds into the fall at which the body lands (the thud), and between which it lies still
export const LANDS = { fall_f: 0.62, fall_b: 0.52, spill: 0.6 };

const NAMES = ['body', 'LThigh', 'LCalf', 'LFoot', 'RThigh', 'RCalf', 'RFoot', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LClavicle', 'LArm', 'LFore', 'LHand', 'RClavicle', 'RArm', 'RFore', 'RHand'];
// the turns of every joint at time t: a smooth curve through the keys that does not overshoot where a key is held
const TRACKS = Object.fromEntries(Object.entries(CLIPS).map(([id, keys]) => { const n = keys.length, T = keys.map((k) => k[0]), tr = {};
  for (const nm of NAMES) if (keys.some((k) => k[1][nm])) tr[nm] = [0, 1, 2].map((a) => { const v = keys.map((k) => (k[1][nm] ? k[1][nm][a] : 0)); const m = v.map((_, i) => { if (!i || i === n - 1) return 0; const s0 = (v[i] - v[i - 1]) / (T[i] - T[i - 1]), s1 = (v[i + 1] - v[i]) / (T[i + 1] - T[i]); return s0 * s1 <= 0 ? 0 : (2 * s0 * s1) / (s0 + s1); }); return { v, m }; });
  const at = (nm, a, t) => { const c = tr[nm][a]; let i = 0; while (i < n - 2 && T[i + 1] <= t) i++; const h = T[i + 1] - T[i], u = Math.min(1, (t - T[i]) / h), u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * c.v[i] + (u3 - 2 * u2 + u) * h * c.m[i] + (3 * u2 - 2 * u3) * c.v[i + 1] + (u3 - u2) * h * c.m[i + 1]; };
  return [id, { tr, at, len: T[n - 1] }]; }));

// meta, anim, pos, si, sw, op: one person's file as src/people.js reads it; skel: that person's entry in joints.json.
// Returns the longer table of frames and adds the clips to meta.clips (kind 'react', played once).
export function addReactions(meta, anim, pos, si, sw, op, skel) {
  const from = THREE.DataUtils.fromHalfFloat, to = THREE.DataUtils.toHalfFloat, nb = meta.bones, W = nb * 12, idle = meta.clips.find((c) => c.id === 'idle'); if (!idle || !skel || skel.p.length !== nb) return anim;
  const base = new Float32Array(W); for (let i = 0; i < W; i++) base[i] = from(anim[idle.row * W + i]);
  const jointOf = new Array(nb).fill(null); jointOf[skel.root] = 'body'; for (const k in skel.j) jointOf[skel.j[k][0]] = k; const order = [], done = new Set(); const visit = (b) => { if (done.has(b)) return; if (skel.p[b] >= 0) visit(skel.p[b]); done.add(b); order.push(b); }; for (let b = 0; b < nb; b++) visit(b);
  // where each joint is in the standing pose
  const at = {}; const hip = [0, 1, 2].map((k) => (skel.j.LThigh[1 + k] + skel.j.RThigh[1 + k]) / 2); for (const k of NAMES) { const b = k === 'body' ? skel.root : skel.j[k][0], p = k === 'body' ? hip : skel.j[k].slice(1), o = b * 12; at[k] = [0, 1, 2].map((r) => base[o + r * 4] * p[0] + base[o + r * 4 + 1] * p[1] + base[o + r * 4 + 2] * p[2] + base[o + r * 4 + 3]); }
  const test = []; { const n = pos.length / 3, st = Math.max(1, Math.floor(n / 700)); for (let v = 0; v < n; v += st) if (op[v * 4 + 3] >= 0) test.push(v); } // skin and clothes, not the phone or the helmet
  const ids = Object.keys(TRACKS).filter((id) => !meta.clips.some((c) => c.id === id)); /* the run posed here is only for want of the recorded one (moves.js) */ let floor = null, total = 1; /* one row to spare, written afresh every frame while the rider holds a gun (people.js) */ for (const id of ids) total += Math.round(TRACKS[id].len * FPS) + 1; const rows0 = meta.animSize[1], out = new Uint16Array((rows0 + total) * W); out.set(anim); let row = rows0;
  const G = Array.from({ length: nb }, () => new THREE.Matrix4()), L = new THREE.Matrix4(), B = new THREE.Matrix4(), E = new THREE.Euler(), R = new Float32Array(W), D = Math.PI / 180;
  for (const id of ids) { const { tr, at: val, len } = TRACKS[id], frames = Math.round(len * FPS) + 1, clip = { id, kind: 'react', row, frames, fps: FPS, len };
    for (let f = 0; f < frames; f++, row++) { const t = f / FPS;
      for (const b of order) { const nm = jointOf[b], g = G[b]; if (skel.p[b] >= 0) g.copy(G[skel.p[b]]); else g.identity();
        if (nm && tr[nm]) { const c = at[nm]; L.makeRotationFromEuler(E.set(val(nm, 0, t) * D, val(nm, 1, t) * D, val(nm, 2, t) * D, 'YXZ')); const e = L.elements; e[12] = c[0] - (e[0] * c[0] + e[4] * c[1] + e[8] * c[2]); e[13] = c[1] - (e[1] * c[0] + e[5] * c[1] + e[9] * c[2]); e[14] = c[2] - (e[2] * c[0] + e[6] * c[1] + e[10] * c[2]); g.multiply(L); }
        const o = b * 12; B.set(base[o], base[o + 1], base[o + 2], base[o + 3], base[o + 4], base[o + 5], base[o + 6], base[o + 7], base[o + 8], base[o + 9], base[o + 10], base[o + 11], 0, 0, 0, 1).premultiply(g); const e = B.elements; R[o] = e[0]; R[o + 1] = e[4]; R[o + 2] = e[8]; R[o + 3] = e[12]; R[o + 4] = e[1]; R[o + 5] = e[5]; R[o + 6] = e[9]; R[o + 7] = e[13]; R[o + 8] = e[2]; R[o + 9] = e[6]; R[o + 10] = e[10]; R[o + 11] = e[14]; }
      let low = Infinity; for (const v of test) { let y = 0; const x = pos[v * 3], yy = pos[v * 3 + 1], z = pos[v * 3 + 2]; for (let k = 0; k < 4; k++) { const w = sw[v * 4 + k]; if (!w) continue; const o = si[v * 4 + k] * 12 + 4; y += w * (R[o] * x + R[o + 1] * yy + R[o + 2] * z + R[o + 3]); } if (y < low) low = y; } low /= 255;
      if (floor === null) floor = low; for (let b = 0; b < nb; b++) R[b * 12 + 7] -= low - floor; // the very first frame is the standing pose, which is on the ground already: its lowest point is the ground
      const o = row * W; for (let i = 0; i < W; i++) out[o + i] = to(R[i]); }
    meta.clips.push(clip); }
  meta.liveRow = rows0 + total - 1; meta.animSize[1] = rows0 + total; return out;
}
