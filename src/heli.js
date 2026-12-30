import { THREE, clamp, damp, lerp, pip, wrapPi } from './core.js';
import { KERB } from './ground.js';
import { buildHeli, HELI } from './helimodel.js';
import { buildGunship, GUNSHIP } from './gunship.js';
import { charred } from './rides.js';

// Flying: the helicopter as something to ride (what bike.js asks of any motor), how it flies, what it runs into, and its camera.
// b is the ride (bike.js). b.x, b.z, b.y: the middle of the skids; b.h: its heading; b.air: speeds in the world (m/s, vy up), attitude (pitch + nose
// up, roll + to the right) and how whole it still is (hp, 100 to 0). The rotor makes the only force there is: tipping the machine tips the force.
const G = 9.81; // each machine's own numbers (its size, its feet, its rotor's full speed) come with its model, as P
const RING = Array.from({ length: 16 }, (_, k) => [Math.cos((k * Math.PI) / 8), Math.sin((k * Math.PI) / 8)]);

export function makeHeliMotor(M, small, kind) {
  const K = kind === 'gunship' ? GUNSHIP : HELI, H = (kind === 'gunship' ? buildGunship : buildHeli)(M, small), s = K.seat, e = K.eye, P = K.spec, OMEGA = P.omega; let n = 0, ang = 0, tang = 0, panelT = 0, solid = true, broken = false, beat = 0;
  const api = { spec: P, root: H.root, turn: H.turn, bodyG: H.body, H, seat: new THREE.Vector3(...s), eye: [-e[0], e[1], -e[2]], length: P.length, shown: P.length > 12 ? 11.5 : 0 /* the length that fills its picture: the blades may run out of it */, width: P.width, height: P.height, wheelbase: 0, rearB: 0, dents: [], hurt() { return false; }, hp: 100, shot: 0, flat: [], flatN: 0, char(on) { if (on) { api.whole(false); api.n = 0; } charred(H.root, on); }, mend() { charred(H.root, false); api.whole(true); }, dress() {}, color: () => 0xffffff, window() {}, pose() {}, clear(on) { H.pane.visible = !on; },
    get n() { return n; }, set n(v) { n = v; },
    // the blades fly off when it has hit something hard, and are there again when it is made new
    whole(on) { broken = !on; for (const q of [...H.blades, ...H.tblades]) q.visible = on; if (!on) H.disc.visible = H.tdisc.visible = false; },
    // on: the engine is running. S: what the instruments show
    tick(dt, on, S, cam) { const want = on && !broken ? 1 : 0; n = want ? Math.min(1, n + dt * (n < 0.25 ? 0.1 : 0.21)) : Math.max(0, n - dt * (n > 0.3 ? 0.12 : 0.07)); const w = OMEGA * n; ang = (ang + w * dt) % 6.2831853; tang = (tang + w * 5.2 * dt) % 6.2831853; H.spin.rotation.y = ang; H.tspin.rotation.y = tang; beat += dt;
      if (!broken) { const blur = clamp((n - 0.12) / 0.16, 0, 1), fast = blur >= 1; if (fast === solid) { solid = !fast; for (const q of [...H.blades, ...H.tblades]) q.material = fast ? H.ghost : H.bladeM; } /* the blades themselves still cast their shadow */ H.disc.visible = H.tdisc.visible = blur > 0.01; const ex = Math.min(dt, 0.034) * 0.42, u = H.disc.material.uniforms, t = H.tdisc.material.uniforms; u.uAng.value = ang; u.uSweep.value = Math.max(0.05, w * ex); u.uShow.value = blur; t.uAng.value = tang; t.uSweep.value = Math.max(0.1, w * 5.2 * ex); t.uShow.value = blur; }
      const lit = n > 0.02; H.beacon.visible = lit && beat % 1.3 < 0.12; H.strobe.visible = lit && (beat + 0.65) % 1.3 < 0.12; const f = beat % 1.1; H.strobeW.visible = lit && (f < 0.05 || (f > 0.12 && f < 0.17));
      if (S) { H.stick.rotation.set(damp(H.stick.rotation.x, S.sp * 0.13, 10, dt), 0, damp(H.stick.rotation.z, S.sr * 0.13, 10, dt)); H.lever.rotation.x = damp(H.lever.rotation.x, 0.12 - S.up * 0.16, 8, dt); panelT -= dt; if (panelT <= 0 && cam) { panelT = 0.066; S.rotor = n; S.t = beat; H.panel.draw(S); } } } };
  return api;
}

export const freshAir = () => ({ vx: 0, vy: 0, vz: 0, pitch: 0, roll: 0, pv: 0, rv: 0, yaw: 0, hp: 100, on: true, land: true, alt: 0, floor: 0, lost: 0, hitT: 0, torque: 0.2, shake: 0, sp: 0, sr: 0, up: 0 });

// ---------- what is there ----------
const inRing = (b, x, z) => { if (x < b.bb[0] || x > b.bb[2] || z < b.bb[1] || z > b.bb[3] || !pip(b.ring, x, z)) return false; for (const h of b.holes) if (pip(h, x, z)) return false; return true; };
// the highest thing something at height y can stand on at (x, z): a roof, a flyover, the road, the footpath, the water (-0.25)
export function standY(W, x, z, y, step = 0.9) { let top = W.ground.onRoad(x, z) ? 0 : W.ground.inWater && W.ground.inWater(x, z) ? -0.25 : KERB; const F = W.fly, d = F ? F.surface(x, z, y + Math.max(0, step - 1.2)) : -1; if (d > top) top = d; for (const b of W.bld.grid.at(x, z)) if (b.h > top && b.h <= y + step && inRing(b, x, z)) top = b.h; return top; }
// is there a building at (x, z) that reaches above y?
export function wallAt(W, x, z, y) { for (const b of W.bld.grid.at(x, z)) if (b.h > y && inRing(b, x, z)) return true; return false; }
const nearWall = (W, x, z, r, y) => { if (wallAt(W, x, z, y)) return true; for (let i = 0; i < 16; i += 2) if (wallAt(W, x + RING[i][0] * r, z + RING[i][1] * r, y)) return true; return false; };
const NEAR = [];
// does an upright post of air, radius rad from y0 to y1, touch anything fixed?
function touches(W, x, z, rad, y0, y1) {
  if (wallAt(W, x, z, y0)) return true; if (rad > 0.4) for (let i = 0; i < 16; i += 2) if (wallAt(W, x + RING[i][0] * rad, z + RING[i][1] * rad, y0)) return true;
  if (y0 < 13 && W.trees) for (const t of W.trees.grid.near(x, z, rad + 3.2, NEAR)) { const top = Math.min(13, 4 + t.r * 16), k = y0 > 2.6 ? Math.min(3.2, t.r * 7) : t.r; if (y0 < top && Math.hypot(t.x - x, t.z - z) < k + rad * 0.8) return true; }
  if (y0 < 7.5 && W.clutter) { const q = W.clutter.solids.hit(x, z, Math.min(rad, 1.6)), o = q && (q.o || q); if (o && (y0 < 1 || (o.ax === undefined && (o.h === undefined || o.h > y0)))) return true; }
  if (W.metro && y1 > 8.6 && y0 < 12.6 && W.metro.near(x, z, 4.6 + rad)) return true; if (W.metro && y0 < 10) for (const p of W.metro.piers) if (Math.hypot(p[0] - x, p[1] - z) < 0.95 + rad) return true;
  if (W.fly && W.fly.count) { const d = W.fly.surface(x, z, 40); if (d > y0 + 0.9 && d - 1.9 < y1) return true; }
  return false; }

// ---------- putting itself down ----------
// the nearest place to (x, z) where the machine can stand as it is turned now: level under all its feet, dry, nothing in the way of its body, and best with room for the blades
export function landingSpot(b) {
  const W = b.ctx, P = b.motor.spec, A = b.air, s = Math.sin(b.h), c = Math.cos(b.h), lead = 0.5 + Math.hypot(A.vx, A.vz) / 15 /* as far on as it takes to stop */, cx = b.x + A.vx * lead, cz = b.z + A.vz * lead, B = W.meta.bound; let best = null, cost = 1e9;
  for (let r = 0; r <= 90 && r < cost; r += r < 24 ? 2.5 : 5) { const n = r ? Math.max(8, Math.round((r * 6.283) / (r < 24 ? 4 : 8))) : 1;
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (x < B.x0 + 40 || x > B.x1 - 40 || z < B.z0 + 40 || z > B.z1 - 40) continue;
      let lo = 1e9, hi = -1e9; for (const [q, f] of [MID, ...P.feet]) { const y = standY(W, x + c * q + s * f, z + s * q - c * f, b.y); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (hi - lo > 0.4 || lo < -0.1) continue;
      let k = r + (W.ground.onRoad(x, z) && hi < 1 ? 4 : 0); if (k >= cost || (W.traffic && W.traffic.hits(x, z, P.width * 0.6, hi))) continue; let ok = true;
      for (const [f, rad, y0, y1, bl] of P.posts) { if (!touches(W, x + s * f, z - c * f, rad, hi + y0, hi + y1)) continue; if (bl) k += touches(W, x, z, rad * 0.55, hi + y0, hi + y1) ? 24 : 12; else { ok = false; break; } } if (!ok || k >= cost) continue;
      for (const f of [P.length * 0.12, 0, -P.length * 0.36]) if (touches(W, x + s * f, z - c * f, P.width * 0.7, hi + 0.7, hi + 2.6)) k += 22; /* elbow room for the wings and the tail */ if (k >= cost) continue;
      const d = Math.hypot(x - b.x, z - b.z); for (let t = 3; t < d; t += 3) if (wallAt(W, b.x + ((x - b.x) * t) / d, b.z + ((z - b.z) * t) / d, b.y - 0.5)) { ok = false; break; } if (ok) { best = { x, z, y: hi, t: 0 }; cost = k; } } }
  return best; }
// Enter in the air: it flies to that place and comes down by itself; any flying key takes over again
export function landHeli(b) { const A = b.air; if (A.land || A.lost || b.sink) return false; if (A.auto) { A.auto = null; if (b.say) b.say('You have control'); return true; } const at = landingSpot(b); if (!at) { if (b.say) b.say('Nowhere to land here. Fly on a little'); return false; } A.auto = at; if (b.say) b.say('Landing'); return true; }

const MID = [0, 0];
// ---------- one step of flight ----------
export function flyHeli(b, dt) {
  const A = b.air, k = b.keys, W = b.ctx, mo = b.motor, P = mo.spec, t = b.touch, on = b.enabled && !A.lost && !b.sink;
  let f = on ? (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) : 0, s = on ? (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) : 0, q = on ? (k.KeyE ? 1 : 0) - (k.KeyQ ? 1 : 0) : 0, up = on ? (k.Space ? 1 : 0) - (k.ShiftLeft || k.ShiftRight || k.KeyC === 2 ? 1 : 0) : 0; if (t && on) { s = clamp((t.x - t.x0) / 90, -1, 1); f = clamp((t.y0 - t.y) / 90, -1, 1); }
  const au = A.auto; let wf = 0, wr = 0; if (au) { if (f || s || q || up > 0 || !on || A.land) A.auto = null; else { au.t += dt; const dx = au.x - b.x, dz = au.z - b.z, l = Math.hypot(dx, dz), v = Math.min(45, l * 0.6, Math.sqrt(12 * l)), k2 = l > 0.01 ? v / l : 0; wf = (dx * Math.sin(b.h) - dz * Math.cos(b.h)) * k2; wr = (dx * Math.cos(b.h) + dz * Math.sin(b.h)) * k2; if (l < 1.6 && Math.hypot(A.vx, A.vz) < 2.5) au.down = true; if (au.down) up = -1; else if (b.y > au.y + 22 + l * 0.12) { let free = true; for (let t2 = 0; t2 <= l && free; t2 += 6) free = !wallAt(W, b.x + dx * (l ? t2 / l : 0), b.z + dz * (l ? t2 / l : 0), b.y - 16); if (free) up = -1; } /* on the way there it comes down as far as the roofs allow */ if (au.t > 16) { const at = landingSpot(b); if (at) A.auto = at; else au.t = 0; } } }
  const n = mo.n, lift = n * n, sh = Math.sin(b.h), ch = Math.cos(b.h), vf = A.vx * sh - A.vz * ch, vr = A.vx * ch + A.vz * sh, sp = Math.hypot(A.vx, A.vz), flying = n > 0.86 && !A.lost;
  // ---------- how it is held: the keys ask for a tilt; let go, it brakes itself to a hover ----------
  const quick = clamp(sp / 22, 0, 1); let wantP = 0, wantR = 0, wantY = 0;
  if (!A.land && flying) { wantP = f ? -f * (f > 0 ? 0.36 : 0.3) : clamp(vf * 0.03, -0.24, 0.24); const turn = s * lerp(0.1, 0.8, quick); wantR = turn + (q ? q * 0.26 : 0) + (q || (s && quick > 0.3) ? 0 : clamp(-vr * 0.05, -0.3, 0.3)); wantY = s * lerp(1.25, 0.5, quick); if (f < 0 && vf < -12) wantP = clamp(wantP, 0, 0.05); if (A.auto) { wantP = clamp((vf - wf) * 0.05, -0.3, 0.3); wantR = clamp((wr - vr) * 0.06, -0.3, 0.3); } }
  const w = 3.4, z = 0.85, st = (v, sv, to) => sv + ((to - v) * w * w - sv * 2 * z * w) * dt; A.pv = st(A.pitch, A.pv, wantP); A.rv = st(A.roll, A.rv, wantR); A.pitch += A.pv * dt; A.roll += A.rv * dt;
  // ---------- forces ----------
  const boost = 1.75, ax0 = -Math.tan(clamp(A.pitch, -0.7, 0.7)) * G * boost * P.push * lift /* push: how much harder than a real one it pulls away */, ar0 = Math.tan(clamp(A.roll, -1.1, 1.1)) * G * boost * lerp(1, P.push, 0.6 * quick) * lift; let af = ax0, ar = ar0;
  // the air holds it back, sideways far more than nose first (the long tail), which also swings the nose round to where it is going
  af -= vf * Math.abs(vf) * P.drag + vf * 0.03; ar -= vr * Math.abs(vr) * 0.012 + vr * (0.12 + 0.55 * quick); const side = quick > 0.2 ? (ar0 / Math.max(sp, 14)) * quick : 0;
  A.yaw = damp(A.yaw, A.land && n < 0.9 ? 0 : wantY + side + clamp(vr * 0.02, -0.3, 0.3) * quick, 4.2, dt); if (!A.land || n > 0.9) b.h = wrapPi(b.h + A.yaw * dt * (A.land ? 0 : 1));
  if (!A.land) { A.vx += (sh * af + ch * ar) * dt; A.vz += (-ch * af + sh * ar) * dt; }
  // up and down: the lever asks for a climb, let go it holds its height. Close to the ground it comes down gently and rides on its own cushion of air
  const hs = b.y - A.floor, near = clamp(hs / 7, 0, 1); let wantV = up > 0 ? 13 : up < 0 ? -lerp(1.1, 8.5, near) - 7 * clamp((hs - 12) / 40, 0, 1) : 0;
  if (A.lost) { A.vy -= (G * (A.lost > 1 ? 0.95 : 0.6) + A.vy * 0.08) * dt; A.spinOut = (A.spinOut || 0) + dt * 2.4; b.h = wrapPi(b.h + Math.min(5, A.spinOut) * dt); A.lost += dt; A.pitch += Math.sin(A.lost * 2.1) * 0.5 * dt; A.roll += Math.cos(A.lost * 1.7) * 0.7 * dt; }
  else if (n > 0.86) { const reach = (up > 0 ? 6.5 : 7.5) * dt; A.vy += clamp(wantV - A.vy, -reach, reach); if (A.land && up <= 0) A.vy = 0; else if (A.land && up > 0) { A.land = false; A.vy = Math.max(A.vy, 0.5); } }
  else if (A.land) A.vy = 0; else A.vy = Math.max(A.vy - G * (1 - lift) * dt, -9); // the engine is not up to speed yet: it stays down, or sinks with the blades windmilling
  A.torque = damp(A.torque, A.land ? 0.2 * n : clamp(0.55 + A.vy * 0.03 + quick * 0.1 * (vf / 62) + Math.abs(A.roll) * 0.2 + (sp < 8 ? 0.1 : 0), 0.15, 1.1) * n, 3, dt);
  // ---------- move, a little at a time ----------
  const dist = Math.hypot(A.vx, A.vy, A.vz) * dt, ns = Math.max(1, Math.min(10, Math.ceil(dist / 0.7))), d = dt / ns; let bang = 0, blade = false, nx = 0, nz = 0; A.hitT -= dt; const B = W.meta.bound;
  for (let i = 0; i < ns; i++) { const ox = b.x, oz = b.z, oy = b.y; b.x = clamp(b.x + A.vx * d, B.x0 + 32, B.x1 - 32); b.z = clamp(b.z + A.vz * d, B.z0 + 32, B.z1 - 32); b.y = Math.min(b.y + A.vy * d, 520);
    // what is under it: the highest of what is beneath its skids and its middle
    let fl = -1; const s0 = Math.sin(b.h), c0 = Math.cos(b.h); for (const [r, a] of [MID, ...P.feet]) fl = Math.max(fl, standY(W, b.x + c0 * r + s0 * a, b.z + s0 * r - c0 * a, oy)); if (W.traffic && fl < b.y && b.y < fl + 1.9 && W.traffic.hits(b.x, b.z, 1.1, b.y)) fl = Math.max(fl, Math.min(b.y, fl + 1.55)); A.floor = fl;
    if (b.y <= fl) { const v = -A.vy; b.y = fl; if (!A.land) { if (v > 4.2) bang = Math.max(bang, v * 1.6); else if (v > 1.4) b.events.push('kerb'); if (v > 5.5 || A.lost || Math.abs(A.roll) > 0.6 || Math.abs(A.pitch) > 0.6) bang = Math.max(bang, A.lost ? 99 : v * 4); { const run = Math.hypot(A.vx, A.vz); const ok = P.wheels ? 26 : 7; if (run > ok) bang = Math.max(bang, run > ok + 20 ? 99 : (run - ok + 3) * 0.6); } /* put down while still flying along */ A.land = !A.lost; if (A.land && !bang && b.enabled && b.say) b.say(b.pad ? 'Landed. Tap Get out to leave it' : 'Landed. Press Enter to get out'); } A.vy = Math.max(0, A.vy); } else if (A.land && b.y > fl + 0.06) b.y = Math.max(fl, b.y - 5 * d); /* what it stood on has driven off */
    // the body, the nose, the tail and the sweep of the blades against whatever stands there
    if (b.y < 190) { let hit = null; const slow = A.vx * A.vx + A.vz * A.vz < 81; /* coming down slowly, twigs and poles do not stop the blades: only walls do, and close ones */ for (const [a, r, y0, y1, bl] of P.posts) if (bl && slow ? nearWall(W, b.x, b.z, r * 0.6, b.y + y0) : touches(W, b.x + s0 * a, b.z - c0 * a, r, b.y + y0, b.y + y1)) { hit = [a, r, y0, y1, bl]; break; }
      if (hit) { let mx = 0, mz = 0, got = false; for (let ring = 1; ring <= 12 && !got; ring++) { const e = ring * 0.35; for (const [u, v] of RING) if (hit[4] && slow ? !nearWall(W, b.x + u * e, b.z + v * e, hit[1] * 0.6, b.y + hit[2]) : !touches(W, b.x + s0 * hit[0] + u * e, b.z - c0 * hit[0] + v * e, hit[1], b.y + hit[2], b.y + hit[3])) { mx += u; mz += v; got = true; } } const l = Math.hypot(mx, mz);
        if (got && l > 0.01) { nx = mx / l; nz = mz / l; const vn = A.vx * nx + A.vz * nz; b.x = ox + nx * 0.14; b.z = oz + nz * 0.14; if (vn < 0) { A.vx -= 1.35 * vn * nx; A.vz -= 1.35 * vn * nz; bang = Math.max(bang, -vn); if (hit[4]) blade = true; } A.vx *= 0.96; A.vz *= 0.96; } else if (!slow || (!hit[4] && nearWall(W, b.x + s0 * hit[0], b.z - c0 * hit[0], hit[1], b.y + hit[2]))) { b.x = ox; b.z = oz; b.y = Math.max(fl, oy); bang = Math.max(bang, Math.hypot(A.vx, A.vz) * 0.6); A.vx *= -0.3; A.vz *= -0.3; if (hit[4]) blade = true; } } } }
  // held down but wedged between things just above the ground: it looks for a place near by instead
  if (up < 0 && !A.land && !A.lost && n > 0.86 && !(A.auto && !A.auto.down) && b.y > A.floor + 0.05 && b.y > (A.lowY === undefined ? 1e9 : A.lowY) - 0.25 * dt) { A.wedge = (A.wedge || 0) + dt; if (A.wedge > 0.7) { A.wedge = 0; const at = landingSpot(b); if (at) A.auto = at; else if (b.say) b.say('Nowhere to land here. Fly on a little'); } } else A.wedge = 0; A.lowY = b.y;
  // ---------- knocks ----------
  if (blade && n > 0.3 && W.debris) { const a = Math.atan2(-nz, -nx), x = b.x + Math.cos(a) * P.blade[0], z2 = b.z + Math.sin(a) * P.blade[0]; W.debris.sparks(x, b.y + P.blade[1], z2, -nz * 9, nx * 9, 7, 3); W.debris.puff(x, b.y + P.blade[1], z2, nx, 0.4, nz, 0.5, 2, 1.1, [0.6, 0.57, 0.52], 0.5); }
  if (bang > 1.2 && A.hitT <= 0) { A.hitT = 0.22; A.hp -= ((blade ? 5 : 0) + (bang > 3 ? bang * bang * 0.075 + bang * 0.4 : 0)) * (bang > 60 ? 1 : P.tough); b.hitDv = bang; b.events.push('crash'); A.shake = clamp(bang / 9, 0.2, 1.6); A.rv += (nx * ch + nz * sh) * clamp(bang * 0.12, 0, 1.6); A.pv += clamp(bang * 0.05, 0, 0.6); if (W.debris && bang > 4) W.debris.shards(b.x - nx * 1.4, b.y + 1.4, b.z - nz * 1.4, A.vx * 0.4, A.vz * 0.4, Math.round(6 + bang * 2), [0.8, 0.81, 0.83], 0.05); }
  // the blades are deadly to anybody they reach, and so is the machine coming down on them
  if (b.y < 1.7 && W.people && W.people.strike && (sp > 2 || A.vy < -2)) { const c = W.people.strike(b.x + sh * P.strike[0], b.z - ch * P.strike[0], P.strike[1], A.vx, A.vz, 12); if (c) { b.manV = Math.max(sp, 4); b.events.push('person'); } }
  if (A.hp <= 0 && !A.lost && !b.sink) { A.lost = 0.001; if (b.say) b.say('It is going down!'); }
  if ((A.lost && (A.land || b.y <= A.floor + 0.05) && A.lost > 0.02) || A.hp < -60) { A.boom = true; }
  // smoke when it is badly hurt
  A.smoke = (A.smoke || 0) - dt; if (A.hp < 45 && A.smoke <= 0 && W.debris) { A.smoke = A.hp < 20 ? 0.05 : 0.1; const dk = A.hp < 20 ? 0.06 : 0.3; W.debris.puff(b.x - sh * P.smoke[0], b.y + P.smoke[1], b.z + ch * P.smoke[0], A.vx * 0.5, 1.2, A.vz * 0.5, 0.5, 2.6, 1.7, [dk, dk, dk], 0.6); }
  // dust thrown out from under it
  A.dust = (A.dust || 0) - dt; const gh = b.y - A.floor; if (n > 0.6 && gh < 9 && A.dust <= 0 && W.debris && A.floor > -0.2) { A.dust = 0.05 + gh * 0.012; const a = Math.random() * 6.283, r = P.dust + Math.random() * 3.5, v = (5 + Math.random() * 5) * (1 - gh / 11) * n; W.debris.puff(b.x + Math.cos(a) * r, A.floor + 0.25, b.z + Math.sin(a) * r, Math.cos(a) * v, 0.35, Math.sin(a) * v, 0.8, 3.4, 1.5, [0.62, 0.56, 0.47], 0.34 * (1 - gh / 9.5)); }
  if (W.ground.inWater && b.y < 0 && W.ground.inWater(b.x, b.z) && A.floor < 0 && !b.sink) { b.sink = { t: 0, v: sp }; b.events.push('splash'); }
  if (b.sink) { const q2 = b.sink; q2.t += dt; A.vx *= Math.exp(-2.5 * dt); A.vz *= Math.exp(-2.5 * dt); b.y -= 0.9 * dt; A.floor = -9; A.on = false; if (q2.t > 2.7 && !q2.done) { q2.done = true; if (b.onSunk) b.onSunk(); } }
  if (A.land) { const run = Math.hypot(A.vx, A.vz), e = run > 0.01 ? Math.max(0, run - (P.wheels ? 1.6 + run * 0.1 : 6.5 + run * 0.25) * dt) / run : 0; /* on its skids, scraping to a stop, or rolling on its wheels */ if (run > 3 && W.debris && !P.wheels) { A.scrape = (A.scrape || 0) + dt * run; while (A.scrape > 1.2) { A.scrape -= 1.2; const s2 = Math.random() < 0.5 ? -0.95 : 0.95; W.debris.sparks(b.x + ch * s2, b.y + 0.06, b.z + sh * s2, A.vx * 0.5, A.vz * 0.5, 3, 1); } A.shake = Math.max(A.shake, Math.min(0.5, run * 0.03)); } A.vx *= e; A.vz *= e; A.pitch = damp(A.pitch, 0, 6, dt); A.roll = damp(A.roll, 0, 6, dt); A.pv = A.rv = 0; }
  // ---------- what the rest of the ride reads ----------
  A.alt = Math.max(0, b.y - Math.min(A.floor, standY(W, b.x, b.z, 0.5))); A.shake = damp(A.shake, 0, 5, dt); b.v = Math.abs(vf) > 0.05 ? vf : 0; b.dist += sp * dt; b.targetY = b.y; b.yawRate = A.yaw; b.throttle = A.torque; b.rev = n; b.steer = b.lean = b.bump = b.slope = b.pedal = b.braking = b.stun = 0; b.slx = b.slz = b.spin = 0; b.reversing = vf < -0.3;
  b.lookIdle += dt; if (b.lookIdle > 1.6) { b.lookYaw = damp(b.lookYaw, 0, 2.2, dt); b.lookPitch = damp(b.lookPitch, 0, 2.2, dt); }
  const g = b.group; g.position.set(b.x, b.y, b.z); g.rotation.set(0, -b.h, 0, 'YXZ'); const R = mo.root, tq = n > 0.3 ? (Math.sin(A.dust * 90 + b.dist) * 0.0012 + Math.sin(performance.now() * 0.047) * 0.0011) * n : 0; /* the shiver of a running machine */ R.rotation.set(A.pitch + tq, 0, -A.roll, 'YXZ'); R.position.set(-P.pivot * Math.sin(-A.roll) * (A.land ? 0 : 1), A.land ? 0 : P.pivot * (1 - Math.cos(A.roll) * Math.cos(A.pitch)), P.pivot * Math.sin(-A.pitch) * (A.land ? 0 : 1));
  A.sp = damp(A.sp, f, 8, dt); A.sr = damp(A.sr, s || q, 8, dt); A.up = damp(A.up, up, 6, dt); S.roll = A.roll; S.pitch = A.pitch; S.kmh = sp * 3.6; S.alt = A.alt; S.head = ((b.h * 57.2958) % 360 + 360) % 360; S.vs = A.vy; S.torque = A.torque; S.sp = A.sp; S.sr = A.sr; S.up = A.up; S.warn = A.hp < 30 ? 'ENGINE FIRE' : A.hp < 60 ? 'CHECK ENGINE' : n < 0.86 && !A.land ? 'LOW ROTOR' : '';
  mo.tick(dt, A.on && !A.lost && !b.sink, S, b.view !== 'tpp');
}
const S = { roll: 0, pitch: 0, kmh: 0, alt: 0, head: 0, vs: 0, rotor: 0, torque: 0, t: 0, warn: '', sp: 0, sr: 0, up: 0 };

// ---------- the camera ----------
const E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), O = new THREE.Vector3();
export function heliCamera(b, cam, dt) {
  const A = b.air, W = b.ctx, sp = Math.hypot(A.vx, A.vz), j = A.shake * 0.1, jx = Math.sin(performance.now() * 0.071) * j, jy = Math.sin(performance.now() * 0.083) * j; let fov;
  if (b.view === 'tpp') { if (b.camYaw === null) { b.camYaw = b.h; b.cYaw[1] = 0; } { const e = wrapPi(b.h - b.camYaw), q = b.cYaw; q[0] = -e; const d = q[0] * 4.6 + q[1], k = Math.exp(-4.6 * dt); /* the same spring as bike.js, a slower one */ q[1] = (q[1] - 4.6 * d * dt) * k; q[0] = (q[0] + d * dt) * k; b.camYaw = wrapPi(b.camYaw + q[0] + e); }
    const yaw = b.camYaw + b.lookYaw, pt = clamp(0.24 - b.lookPitch * 0.9 - clamp(A.vy * 0.01, -0.12, 0.12), -0.3, 1.2), sy = Math.sin(yaw), cy = Math.cos(yaw), cp = Math.cos(pt), sn = Math.sin(pt), C = b.motor.spec.cam, want = C[0] + sp * 0.05, fy = b.y + C[1]; let d = want;
    for (let i = 1; i <= 12; i++) { const t = (want * i) / 12, y = fy + sn * t; if (wallAt(W, b.x - sy * cp * t, b.z + cy * cp * t, y - 0.4) || y < standY(W, b.x - sy * cp * t, b.z + cy * cp * t, y, 0) + 0.3) { d = Math.max(C[2], (want * (i - 1)) / 12 - 0.4); break; } }
    b.camDist = d < b.camDist ? damp(b.camDist, d, 14, dt) : damp(b.camDist, d, 2, dt); d = b.camDist; const cx = b.x - sy * cp * d, cz = b.z + cy * cp * d; cam.position.set(cx + jx, Math.max(fy + sn * d + 0.7, standY(W, cx, cz, fy + sn * d + 0.7, 0) + 0.5) + jy, cz); cam.up.set(0, 1, 0); cam.lookAt(b.x + sy * 5, fy + 0.7, b.z - cy * 5); fov = 58 + Math.min(12, sp * 0.18);
    if (b.camOff) { const o = b.camOff; o[3] = Math.max(0, o[3] - dt / 0.6); const e = o[3] * o[3] * (3 - 2 * o[3]); cam.position.x += o[0] * e; cam.position.y += o[1] * e; cam.position.z += o[2] * e; if (!o[3]) b.camOff = null; }
  } else { b.camOff = null; const R = b.motor.root; R.updateWorldMatrix(true, false); O.set(b.eye[0], b.eye[1], b.eye[2]).applyMatrix4(R.matrixWorld); cam.position.copy(O); cam.position.x += jx * 0.3; cam.position.y += jy * 0.3; E.set(-0.13 + b.lookPitch, -b.lookYaw, 0, 'YXZ'); cam.quaternion.setFromRotationMatrix(R.matrixWorld).multiply(Q.setFromEuler(E)); fov = 74; }
  return fov;
}
const Q = new THREE.Quaternion();
