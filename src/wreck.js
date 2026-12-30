import { THREE } from './core.js';
import { standY } from './heli.js';
import { makeSolid } from './physics.js';

// A vehicle thrown into the air by an explosion: a box with weight. Its eight corners meet the ground one by one, each with its own
// blow and its own rubbing, so it turns over, lands on its wheels, its side or its roof, rocks and comes to rest there.
const G = 9.81, r = new THREE.Vector3(), t = new THREE.Vector3(), c = new THREE.Vector3(), pv = new THREE.Vector3(), im = new THREE.Vector3(), dq = new THREE.Quaternion(), qi = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), F = new THREE.Vector3();
let solid = null;
// (x, y, z): the middle of its underside; a: heading (as the traffic's); hl, hw, h: half length, half width, height; v, w: speed and spin
export function makeBody({ W, x, y, z, a, hl, hw, h, vx = 0, vy = 0, vz = 0, w = [0, 0, 0] }) {
  if (!solid) solid = makeSolid(W); const hh = h * 0.46, e = [hw * 0.94, hh, hl * 0.96], I = [3 / (e[1] * e[1] + e[2] * e[2]), 3 / (e[0] * e[0] + e[2] * e[2]), 3 / (e[0] * e[0] + e[1] * e[1])]; // one over the moment of inertia about each of its axes, for a mass of one
  const p = new THREE.Vector3(x, y + hh, z), q = new THREE.Quaternion().setFromAxisAngle(UP, a), v = new THREE.Vector3(vx, vy, vz), om = new THREE.Vector3(...w); let still = false, rest = 0, hit = 0;
  const spin = (out, imp, arm) => { out.crossVectors(arm, imp).applyQuaternion(qi.copy(q).invert()); out.x *= I[0]; out.y *= I[1]; out.z *= I[2]; return out.applyQuaternion(q); }; // what an impulse at `arm` does to the spin
  const heavy = (n, arm) => { t.crossVectors(arm, n).applyQuaternion(qi.copy(q).invert()); return 1 + t.x * t.x * I[0] + t.y * t.y * I[1] + t.z * t.z * I[2]; };
  const api = { p, q, v, om, hh, get still() { return still; }, get hit() { const k = hit; hit = 0; return k; }, x, y, z, a, wake(dx, dy, dz, wy = 0) { still = false; rest = 0; v.x += dx; v.y += dy; v.z += dz; om.y += wy; },
    step(dt) { if (still) return; const n = Math.max(1, Math.min(6, Math.ceil(dt / 0.009))), d = dt / n;
      const gy = standY(W, p.x, p.z, p.y - 0.2, 0.9);
      for (let s = 0; s < n; s++) { v.y -= G * d; const k = Math.exp(-0.12 * d); v.x *= k; v.z *= k; om.multiplyScalar(Math.exp(-0.25 * d));
        const nx = p.x + v.x * d, nz = p.z + v.z * d; if (p.y - hh < gy + 6 && solid.hit(nx, nz, hw * 0.8)) { hit = Math.max(hit, Math.hypot(v.x, v.z)); v.x *= -0.25; v.z *= -0.25; om.y *= 0.5; } else { p.x = nx; p.z = nz; } p.y += v.y * d;
        const w2 = om.length(); if (w2 > 1e-5) { if (w2 > 9) om.multiplyScalar(9 / w2); dq.setFromAxisAngle(t.copy(om).normalize(), om.length() * d); q.premultiply(dq).normalize(); }
        for (let i = 0; i < 8; i++) { r.set(i & 1 ? e[0] : -e[0], i & 2 ? e[1] : -e[1], i & 4 ? e[2] : -e[2]).applyQuaternion(q); const pen = gy - (p.y + r.y); if (pen <= 0) continue; pv.crossVectors(om, r).add(v); const vn = pv.y;
          let jn = 0; const want = vn < -1.2 ? -vn * 1.22 : vn < 0 ? -vn : 0, fix = Math.min(1.2, pen * 7); if (vn < fix) jn = Math.max(0, (Math.max(want + Math.min(0, vn) - vn - Math.min(0, vn), fix - vn)) / heavy(UP, r)) * 0.55; if (!(jn > 0)) continue; if (vn < -2.5) hit = Math.max(hit, -vn);
          v.y += jn; om.add(spin(t, im.set(0, jn, 0), r)); pv.crossVectors(om, r).add(v); const sl = Math.hypot(pv.x, pv.z); if (sl > 1e-3) { c.set(-pv.x / sl, 0, -pv.z / sl); const jt = Math.min(0.62 * jn, (sl / heavy(c, r)) * 0.5); im.copy(c).multiplyScalar(jt); v.add(im); om.add(spin(t, im, r)); } }
      }
      if (v.length() < 0.35 && om.length() < 0.4) { rest += dt; v.multiplyScalar(0.92); om.multiplyScalar(0.9); if (rest > 0.45) still = true; } else rest = 0;
      F.set(0, 0, 1).applyQuaternion(q); api.a = Math.atan2(F.x, F.z); api.x = p.x; api.z = p.z; api.y = gy; } };
  return api;
}
