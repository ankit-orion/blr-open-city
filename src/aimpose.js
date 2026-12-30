import { THREE } from './core.js';

// Raising an arm to point a gun: the sums shared by the cyclist (rider.js, real bones) and by whoever sits on the motorbike or in
// the car (people.js, one row of the baked frames written afresh). Both bodies stand in the same bind pose: facing +z, left is +x,
// arms out and down, thumbs forward.
const V = () => new THREE.Vector3(); const a = V(), b = V(), n = V(), p = V(), MA = new THREE.Matrix4(), MB = new THREE.Matrix4(), QA = new THREE.Quaternion(), x1 = V(), x2 = V();
// the way the fingers and the thumb of a hand point in the bind pose. side: 1 right, -1 left
export const FINGERS = { 1: new THREE.Vector3(-0.66, -0.7, 0.2).normalize(), [-1]: new THREE.Vector3(0.66, -0.7, 0.2).normalize() }, THUMB = new THREE.Vector3(0, 0, 1);
const basis = (M, f, t) => { x1.copy(f).normalize(); x2.copy(t).addScaledVector(x1, -t.dot(x1)).normalize(); return M.makeBasis(x1, x2, p.crossVectors(x1, x2)); };
// The turn that takes a hand (skin: its skinning matrix as it is now) to pointing along dir with the thumb side towards up
export function handTurn(out, skin, side, dir, up) { a.copy(FINGERS[side]).transformDirection(skin); b.copy(THUMB).transformDirection(skin); basis(MA, a, b); basis(MB, dir, up); return out.setFromRotationMatrix(MB.multiply(MA.transpose())); }
// Shoulder S, elbow E and wrist W as they are; T: where the wrist should be (moved in when it is out of reach); pole: the way the elbow points. Returns the elbow.
export function elbow(out, S, E, W, T, pole) { const l1 = E.distanceTo(S), l2 = W.distanceTo(E), most = (l1 + l2) * 0.992; n.subVectors(T, S); let d = n.length() || 1e-4; n.divideScalar(d); if (d > most) { d = most; T.copy(S).addScaledVector(n, d); }
  const al = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - al * al)); p.copy(pole).addScaledVector(n, -pole.dot(n)).normalize(); return out.copy(S).addScaledVector(n, al).addScaledVector(p, h); }
// Where the wrist goes to hold the gun out along dir from shoulder S (k: the body's size); back: the kick, metres
export function reachOut(out, S, dir, side, up, k, back = 0) { p.crossVectors(up, dir).normalize(); /* to the left */ return out.copy(S).addScaledVector(dir, (0.47 - back) * k).addScaledVector(p, 0.07 * side * k).addScaledVector(up, 0.02 * k); }
// The gun in that hand: origin in the middle of the grip, +z along the barrel, +y up
export function gunAt(out, W, dir, up, side, k) { x1.crossVectors(up, dir).normalize(); x2.crossVectors(dir, x1).normalize(); a.copy(W).addScaledVector(dir, 0.088 * k).addScaledVector(x1, 0.022 * side * k).addScaledVector(x2, 0.004); return out.makeBasis(x1, x2, dir).setPosition(a); }
export const turnTo = (out, from, to) => out.setFromUnitVectors(x1.copy(from).normalize(), x2.copy(to).normalize());
// a matrix that turns by q about the point `from` and moves that point to `to`
export function about(out, q, from, to) { out.makeRotationFromQuaternion(q); a.copy(from).applyQuaternion(q); return out.setPosition(to.x - a.x, to.y - a.y, to.z - a.z); }
// Where the knuckles are. The Rocketbox bodies come with finger bones, but joints.json lists only the big joints and its parents are not to be
// trusted below the wrist, so the fingers are found from the skin: each finger bone sits where its skin is, and a finger is three of them in a
// row away from the wrist. Per hand: thumb first, then index to little finger. b: the three bones, j: the joint each turns about, ax: the line a
// finger curls about (towards the palm), all in the bind pose. Nothing comes back for a hand that is not five fingers of three bones.
export function fingerJoints(pos, si, sw, sk) { const nb = sk.p.length, acc = new Float64Array(nb * 4), out = {}, n = pos.length / 3;
  for (let v = 0; v < n; v++) for (let k = 0; k < 4; k++) if (sw[v * 4 + k] > 110) { const o = si[v * 4 + k] * 4; if (o >= acc.length) continue; acc[o] += pos[v * 3]; acc[o + 1] += pos[v * 3 + 1]; acc[o + 2] += pos[v * 3 + 2]; acc[o + 3]++; }
  const V = (b) => new THREE.Vector3(acc[b * 4] / acc[b * 4 + 3], acc[b * 4 + 1] / acc[b * 4 + 3], acc[b * 4 + 2] / acc[b * 4 + 3]);
  for (const [L, sd] of [['R', 1], ['L', -1]]) { if (!sk.j[L + 'Hand']) continue; const hb = sk.j[L + 'Hand'][0], F = FINGERS[sd], N = new THREE.Vector3().crossVectors(F, THUMB).multiplyScalar(-sd).normalize() /* the way the palm faces */, wrist = new THREE.Vector3(sk.j[L + 'Hand'][1], sk.j[L + 'Hand'][2], sk.j[L + 'Hand'][3]);
    const set = []; for (let b = 0; b < nb; b++) { if (b === hb || !acc[b * 4 + 3]) continue; let q = sk.p[b], g = 0; while (q >= 0 && q !== hb && g++ < 8) q = sk.p[q]; if (q === hb) set.push(b); } if (set.length !== 15) continue;
    const c = {}; for (const b of set) c[b] = V(b); const pairs = [], d = new THREE.Vector3(); for (const x of set) for (const y of set) { if (x === y) continue; d.subVectors(c[y], c[x]); const l = d.length(), along = d.dot(F); if (l < 0.05 && along > 0.008 && along / l > 0.6) pairs.push([l / (along / l), x, y]); } pairs.sort((p, q) => p[0] - q[0]);
    const next = {}, prev = {}; for (const [, x, y] of pairs) if (next[x] === undefined && prev[y] === undefined) { next[x] = y; prev[y] = x; }
    const list = []; for (const b of set) if (prev[b] === undefined) { const ch = [b]; while (next[ch[ch.length - 1]] !== undefined) ch.push(next[ch[ch.length - 1]]); list.push(ch); } if (list.length !== 5 || list.some((ch) => ch.length !== 3)) continue;
    const fs = list.map((b) => { const p = b.map((x) => c[x]), j = [p[0].clone().addScaledVector(d.subVectors(p[1], p[0]), -0.5), p[0].clone().add(p[1]).multiplyScalar(0.5), p[1].clone().add(p[2]).multiplyScalar(0.5)]; return { b, j: j.map((x) => x.toArray()), dir: new THREE.Vector3().subVectors(p[2], p[0]).normalize(), near: p[0].distanceTo(wrist), z: p[0].z }; });
    const thumb = fs.reduce((p, q) => (q.near < p.near ? q : p)), rest = fs.filter((f) => f !== thumb).sort((p, q) => q.z - p.z); /* in the bind pose the thumbs are to the front */
    out[L] = [thumb, ...rest].map((f, i) => ({ b: f.b, j: f.j, ax: new THREE.Vector3().crossVectors(f.dir, i ? N : N.clone().addScaledVector(F, 0.8).normalize()).normalize().toArray() })); }
  return out.R && out.L ? out : null; }
export { QA };
