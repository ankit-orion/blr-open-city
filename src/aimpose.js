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
export { QA };
