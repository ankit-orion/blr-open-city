import { clamp, damp, hash } from './core.js';

// Scooters and motorbikes of the traffic (and the parked ones) that are run into. The blow tips the machine over the way it
// was pushed, about the line its tyres stand on; it slides and turns until the road has stopped it, and lies there. Whoever was
// on it comes off (people.spill), gets up, walks back, lifts it and rides on. A parked one stays down until the rider is well away.
const LIFT = 1.15, BEND = 0.7; // seconds to lift it, and from the start of the person's bending down until it moves

// How a machine lies: for each lean (degrees either way) how far its lowest point is under the line it stands on, and the lean at which it comes to rest
export function lieTable(geos, comY = 0.48) {
  const P = []; for (const g of geos) { const a = g.attributes.position.array, st = Math.max(1, Math.floor(a.length / 3 / 6000)) * 3; for (let i = 0; i < a.length; i += st) P.push(a[i], a[i + 1]); }
  const side = (sg) => { const low = []; for (let d = 0; d <= 110; d += 2) { const s = Math.sin((sg * d * Math.PI) / 180), c = Math.cos((d * Math.PI) / 180); let m = 0; for (let i = 0; i < P.length; i += 2) { const y = P[i] * s + P[i + 1] * c; if (y < m) m = y; } low.push(m); }
    let rest = 45, best = 1e9; for (let k = 25; k < low.length; k++) { const h = comY * Math.cos((k * 2 * Math.PI) / 180) - low[k]; if (h < best - 1e-4) { best = h; rest = k; } else if (h > best + 0.02) break; } return { low, rest: (rest * 2 * Math.PI) / 180 }; };
  return { r: side(1), l: side(-1) }; } // r: over on its right side (a positive lean), l: on its left

export function makeTopple({ solid, lies, seats, events, W }) {
  const pw0 = () => W.people, people = () => (W && W.people) || null, down = []; // the parked ones that are down
  const under = (kind, L) => { const t = L >= 0 ? lies[kind].r : lies[kind].l, k = Math.min(t.low.length - 1.001, (Math.abs(L) * 90) / Math.PI), i = Math.floor(k); return t.low[i] + (t.low[i + 1] - t.low[i]) * (k - i); };
  const groundY = (f) => (f.deck !== null ? f.deck : W && W.ground && W.ground.onRoad(f.x, f.z) ? 0 : 0.14);
  // o: a moving vehicle or a parked one; (dx, dz): the speed the blow gives it; from: whoever did it { x, z, fx, fz } (where, and which way it was going)
  function knock(o, dx, dz, from, moving) {
    const cap = 15, l0 = Math.hypot(dx, dz) || 1; if (l0 > cap) { dx *= cap / l0; dz *= cap / l0; } const l = Math.min(cap, l0);
    // out to the side it was caught on as well, clear of the wheels that hit it
    const px = o.fall ? o.fall.x : o.x, pz = o.fall ? o.fall.z : o.z, off = (px - from.x) * -from.fz + (pz - from.z) * from.fx, sd = Math.sign(off) || 1, out = 0.8 + l * 0.22; dx += -from.fz * sd * out; dz += from.fx * sd * out;
    let f = o.fall; if (f) { if (from.dead && !f.dead) { const r = f.people.find((p) => !p.back); if (r) { pw0().shoot(r, from.fx, from.fz, from); f.dead = true; f.body = r; } return; } f.vx = dx; f.vz = dz; f.om += (hash(f.id + f.t * 60) - 0.5) * 2.4; f.free = 0.4; f.still = false; f.lift = -1; f.phase = 'down'; for (const p of f.people) p.lift = -1; return; }
    const a = o.a, sx = -Math.cos(a), sz = Math.sin(a), lat = dx * sx + dz * sz, id = Math.floor(hash(o.x * 13.7 + o.z * 3.1) * 1e6), side = Math.abs(lat) > 0.15 * l ? Math.sign(lat) : hash(id) < 0.5 ? 1 : -1, v = o.v || 0;
    f = o.fall = { id, t: 0, x: o.x, z: o.z, y: o.y || 0, deck: (o.y || 0) > 1 ? o.y : null, a, L: o.lean || clamp(-(o.turn || 0) * 0.8, -0.35, 0.35), w: side * clamp(0.9 + l * 0.32, 1.2, 4.5), side, vx: Math.sin(a) * v + dx, vz: Math.cos(a) * v + dz, om: clamp((hash(id + 3) - 0.5) * (1.5 + l * 0.7), -4, 4), free: 0.45, phase: 'fall', still: false, lift: -1, people: [], parked: !moving, speed: l };
    o.v = 0; if (!moving) down.push(o); else { f.halfW = o.halfW; o.halfW = 0.6; } if (from.heavy) events.push({ t: 'clash', x: f.x, z: f.z, v: l });
    const pw = people(); if (moving && pw && pw.spill) for (const s of seats(o)) { const k = s.back ? 0.5 : 0.85, open = (d) => !solid.hit(f.x + sx * d, f.z + sz * d, 0.4) && !(W.traffic && (W.traffic.hits(f.x + sx * d, f.z + sz * d, 0.4, f.y) || W.traffic.hits(f.x + sx * d * 1.8, f.z + sz * d * 1.8, 0.4, f.y))), ks = s.back ? -0.9 : from.dead && open(side * 1.2) ? 3.6 : 1.1; /* shot: thrown clear of the machine, if nothing stands there */ /* whoever sits behind comes off later, and to the other side */ const w = pw.spill({ ...s, a, vx: Math.sin(a) * v * k + dx * k * 0.47 + sx * side * ks, vz: Math.cos(a) * v * k + dz * k * 0.47 + sz * side * ks, speed: Math.max(l, v), deck: f.deck }); if (w) { w.back = s.back; if (from.dead && !s.back) { w.dead = true; pw.kill(w); f.body = w; f.dead = true; } else if (from.dead) { w.hit.after = true; w.hit.from = { x: from.x, z: from.z }; w.free = true; continue; /* whoever rode behind runs for it */ } f.people.push(w); } } }
  // the place beside it, on the side away from the one it lies on, where the rider (or whoever sat behind) stands to lift it
  const spot = (f, back) => { const sx = -Math.cos(f.a) * f.side, sz = Math.sin(f.a) * f.side, k = back ? -0.62 : 0.3; return { x: f.x - sx * 0.52 + Math.sin(f.a) * k, z: f.z - sz * 0.52 + Math.cos(f.a) * k, h: Math.atan2(sx, sz) }; };
  // the way there: round the end of the machine, not over it
  const way = (f, p) => { const sx = -Math.cos(f.a) * f.side, sz = Math.sin(f.a) * f.side, fx = Math.sin(f.a), fz = Math.cos(f.a), rx = p.x - f.x, rz = p.z - f.z, s = rx * sx + rz * sz, al = rx * fx + rz * fz; p.via = s > -0.25; if (!p.via) return spot(f, p.back);
    const e = (al < 0 ? -1 : 1) * 1.4, q = Math.abs(al) > 1.15 ? -0.6 : clamp(s, 0.2, 1.6); return { x: f.x + fx * e + sx * q, z: f.z + fz * e + sz * q, h: f.a }; };
  function clear(o) { const f = o.fall; if (!f) return; for (const p of f.people) p.gone = true; if (f.halfW) o.halfW = f.halfW; o.fall = null; }
  // one step of a machine that is down. Returns true when it stands again (and is the traffic's own once more). road: the heading of its lane, if it has one
  function tick(o, dt, bike, road = null) { const f = o.fall, T = lies[o.kind], rest = f.side > 0 ? T.r.rest : T.l.rest; f.t += dt; const near = Math.hypot(bike.x - f.x, bike.z - f.z);
    if (f.free > 0) f.free -= dt; if (f.free <= 0.02 && f.free > -1) f.free = touch(o, bike.x, bike.z, (bike.halfL || 0.92) + 0.05, true) ? 0.02 : -1; // nothing to run into again until whoever hit it is clear of it
    if (f.phase === 'fall') { const up = f.L * f.side; f.w += f.side * 11.5 * Math.sin(Math.max(0.05, up)) * dt; f.L += f.w * dt;
      if (f.L * f.side >= rest) { f.L = rest * f.side; if (Math.abs(f.w) > 1.4) { if (!f.hit) { f.hit = true; events.push({ t: 'drop', x: f.x, z: f.z, v: f.speed }); } f.w *= -0.2; } else { f.w = 0; f.phase = 'down'; } } }
    const sp = Math.hypot(f.vx, f.vz); if (sp > 0.02) { const nx = f.x + f.vx * dt, nz = f.z + f.vz * dt; if (solid.hit(nx, nz, 0.42) || (f.deck !== null && W.fly && W.fly.solid(nx, nz, 0.42, f.deck))) { if (sp > 3) events.push({ t: 'clash', x: f.x, z: f.z, v: sp * 0.6 }); f.vx *= -0.15; f.vz *= -0.15; f.om *= 0.4; } else { f.x = nx; f.z = nz; } const k = Math.max(0, sp - (f.hit ? 6.2 : 2.5) * dt) / sp; f.vx *= k; f.vz *= k; f.a += f.om * dt; f.om *= Math.exp(-(sp < 1 ? 5 : 1.1) * dt); }
    if (f.deck !== null && sp > 0.02 && W.fly) { const h = W.fly.surface(f.x, f.z, f.deck); if (h >= 0) f.deck = h; } /* sliding along a slope: it stays on the deck */
    f.y = f.deck !== null ? f.deck : damp(f.y, groundY(f), 14, dt); f.still = f.phase !== 'fall' && sp < 0.05;
    if (f.parked) { if (f.t > 10 && near > 45) { clear(o); down.splice(down.indexOf(o), 1); } return false; }
    if (near > 108) return true; if (f.dead) return false; // its rider is dead: it lies there until the player is gone // out of sight: up again at once
    if (f.still && f.phase === 'down') { let there = true; for (const p of f.people) { p.goal = way(f, p); if (!p.there || p.via) there = false; } if (there && f.t > 4 && near > (bike.halfL || 0.92) + 1.5) { f.phase = 'lift'; f.lift = 0; } }
    if (f.phase === 'lift') { f.lift += dt; for (const p of f.people) p.lift = f.lift; const u = clamp((f.lift - BEND) / LIFT, 0, 1), e = u * u * (3 - 2 * u); f.L = rest * f.side * (1 - e); if (road !== null) { let d = road - f.a; while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832; f.a += clamp(d, -0.9 * dt, 0.9 * dt) * (u > 0 ? 1 : 0); for (const p of f.people) p.goal = spot(f, p.back); } if (f.lift > BEND + LIFT + 0.35) return true; }
    return false; }
  // does a circle touch it? Lying down it reaches out to the side it fell on
  function touch(o, x, z, rad, any = false) { const f = o.fall; if (!any && f.free > 0) return false; const s = Math.abs(Math.sin(f.L)), sx = -Math.cos(f.a) * f.side, sz = Math.sin(f.a) * f.side, rx = x - f.x - sx * 0.45 * s, rz = z - f.z - sz * 0.45 * s, fx = Math.sin(f.a), fz = Math.cos(f.a); return Math.abs(rx * fx + rz * fz) < 0.85 + rad && Math.abs(rx * fz - rz * fx) < 0.3 + 0.22 * s + rad; }
  return { knock, tick, touch, clear, under, down };
}
