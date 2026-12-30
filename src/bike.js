import { THREE, clamp, damp, pip, smooth, wrapPi } from './core.js';
import { KERB, WATER_Y } from './ground.js';
import { makeBike } from './bikemodel.js';
import { loadRider } from './rider.js';
import * as BG from './bikegeom.js';
// A phone held upright: the angle is measured top to bottom, so the same number shows a narrow slice of the street. Open it up
// until the picture is as wide as on a screen 1.2 times wider than tall, but never past 96 degrees, where the edges stretch.
export function tallFov(fov, aspect) { if (!(aspect < 1.2)) return fov; return Math.min(96, 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.2 / aspect) * 180 / Math.PI); }
import { makeSolid } from './physics.js';
import { RIDES, GARAGE, makeMotor, fit } from './rides.js';
import { KIND } from './traffic.js';
import { flyHeli, heliCamera, freshAir, standY, wallAt } from './heli.js';

// The ride: its physics, the cycle and rider models, and the two cameras (the rider's eyes, and a chase view).
const PROBES = [[0.6, 0.26], [0.02, 0.3], [-0.62, 0.26]], RING = []; for (let k = 0; k < 16; k++) RING.push(Math.cos((k * Math.PI) / 8), Math.sin((k * Math.PI) / 8)); // the cycle's three circles (metres ahead of its middle, radius), and the directions tried when one is stuck
// what the traffic weighs, for knocks (kg)
const MASS = { hatch: 1050, sedan: 1300, suv: 1900, tempo: 3500, bus: 12000, auto: 400, scooter: 170, motorbike: 210, wedge: 1420, gt: 1600, crossover: 1250, classic: 1150, mpv: 1550, luxury: 1950, police: 1750, sportbike: 200, commuter: 150, escooter: 150 };
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyV', 'KeyC', 'KeyT', 'Space', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'KeyE', 'ShiftLeft', 'KeyG', 'KeyQ', 'KeyR', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
export class Bike {
  constructor(ctx) {
    this.ctx = ctx; this.x = 0; this.z = 0; this.h = 0; this.v = 0; this.y = 0; this.steer = 0; this.lean = 0; this.lookYaw = 0; this.lookPitch = 0; this.lookIdle = 9; this.dist = 0; this.wheelSpin = 0; this.events = []; this.pedal = 0; this.braking = 0; this.bump = 0;
    this.left = {}; this.outfit = 'cyclist'; this.keys = {}; this.touch = null; this.enabled = false; this.ride = RIDES.cycle; this.rideId = 'cycle'; this.halfL = RIDES.cycle.halfL; this.halfW = RIDES.cycle.halfW; this.motors = {}; this.motor = null; this.roll = 0; this.throttle = 0; this.gear = 0; this.shift = 0; this.rev = 0; this.leanV = 0; this.pitch = 0; this.pitchV = 0; this.delta = 0; this.yawRate = 0; this.along = 0; this._sv = new THREE.Vector3();
    this.act = null; this.meO = { me: true, fire: null, get x() { return b0.x; }, get z() { return b0.z; }, get y() { return b0.y; }, get a() { return Math.PI - b0.h; }, get hl() { return b0.halfL; }, get hw() { return b0.halfW; } }; const b0 = this; /* the vehicle he is in, as the fire sees it */
    const m = makeBike(); this.model = m; this.group = new THREE.Group(); this.group.add(m.root); ctx.scene.add(this.group); this.group.visible = false; m.root.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
    // crank angle (0: right pedal at the top), which view is up, and where the chase camera is looking from
    this.slx = 0; this.slz = 0; this.spin = 0; this.down = null; this.sink = null; this.stun = 0; this.hitDv = 0; // after a knock: sideways speed (world), spin, lying on its side, in the water, engine cut
    this.crank = 1.2; this.steerAngle = 0; this.view = 'fpp'; try { if (localStorage.getItem('ride.view') === 'tpp') this.view = 'tpp'; } catch (e) { /* private window */ } this.camYaw = null; this.camDist = 3.6; this.rider = null; this.eye = [0, 1.56, 0.42]; // first-person eye: behind and above the bars, so they and the arms are in view
    this.riderReady = loadRider().then((r) => { this.rider = r; m.root.add(r.group); m.root.add(r.extras); r.shoulder = [0.2, this.eye[1] - 0.29, this.eye[2] + 0.02]; r.setHead(this.view === 'tpp'); }).catch((e) => console.warn('rider not loaded (' + e.message + ')'));
    const el = ctx.canvas;
    addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; this.keys[e.code] = true; if (this.enabled && GAME_KEYS.has(e.code)) e.preventDefault(); if ((e.code === 'KeyV' || e.code === 'KeyC') && this.enabled && !e.repeat) this.toggleView(); if (this.enabled && !e.repeat && /^Digit[1234]$/.test(e.code)) this.garage(['cycle', 'moto', 'car', 'heli'][+e.code.slice(5) - 1]); if (e.code === 'Enter' && this.enabled && !e.repeat) this.change(); if (e.code === 'Space' && this.enabled) { this.events.push('bell'); e.preventDefault(); } if (e.code.startsWith('Arrow')) e.preventDefault(); });
    addEventListener('keyup', (e) => { this.keys[e.code] = false; }); addEventListener('blur', () => { this.keys = {}; });
    let drag = null;
    el.addEventListener('pointerdown', (e) => { if (!this.enabled || (this.armed && e.pointerType === 'mouse')) return; if (e.pointerType === 'touch' && !this.pad) { this.touch = { id: e.pointerId, x0: e.clientX, x: e.clientX, y0: e.clientY, y: e.clientY }; } else { drag = { x: e.clientX, y: e.clientY }; } el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', (e) => { if (this.armed && e.pointerType === 'mouse') { const k = 0.0024 * (1 - ((this.zoomBy || 18) > 30 ? 0.82 : 0.5) * (this.gunZoom || 0)); this.lookYaw = clamp(this.lookYaw + clamp(e.movementX || 0, -150, 150) * k, -2.5, 2.5); this.lookPitch = clamp(this.lookPitch - clamp(e.movementY || 0, -150, 150) * k, -0.6, 0.62); return; } if (this.touch && e.pointerId === this.touch.id) { this.touch.x = e.clientX; this.touch.y = e.clientY; } else if (drag) { this.lookYaw = clamp(this.lookYaw + (e.clientX - drag.x) * 0.0045, -2.4, 2.4); this.lookPitch = clamp(this.lookPitch - (e.clientY - drag.y) * 0.0035, -0.9, 0.75); drag.x = e.clientX; drag.y = e.clientY; this.lookIdle = 0; } });
    const end = (e) => { if (this.touch && e.pointerId === this.touch.id) this.touch = null; drag = null; }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  // ---------- on foot ----------
  // Enter: out of whatever is being ridden, or into whatever stands nearest
  change() { if (this.sink || this.down || this.act) return false; return this.ride.foot ? this.getIn() : this.getOff(); }
  // 2 and 3 pressed again, or the same picture clicked again: the next bike, the next car
  garage(id, keepPlace = true) { const L = GARAGE[id], i = L ? L.indexOf(this.rideId) : -1; if (i < 0) return this.setRide(id, keepPlace); if (this.act || this.sink || this.down || Math.abs(this.v) > 14) { if (Math.abs(this.v) > 14) this.word('Slow down to change'); return this.rideId; }
    for (let k = 1; k < L.length; k++) { const R = RIDES[L[(i + k) % L.length]]; if (this.ctx.blast && this.meO.fire) return this.rideId; if (!R.street) { this.group.visible = this.group.visible; const x = this.x, z = this.z, h = this.h; this.reclaim(R.id); this.outfit = R.id === 'moto' ? 'suit' : 'plain'; if (this.motors[R.id]) this.motors[R.id].mend(); this.swapTo(R, x, z, h); } else { if (!this.build(R)) continue; const mo = this.motors[R.id], col = (KIND[R.kind] || KIND.hatch).colors, y = this.y; mo.mend(); mo.dress(col[Math.floor(Math.random() * col.length)], []); this.outfit = R.leanMax ? 'suit' : 'plain'; this.swapTo(R, this.x, this.z, this.h); this.y = y; } this.camOff = null; if (keepPlace && !this.fits(this.x, this.z, this.h)) this.findRoom(); if (this.enabled) this.word(this.ride.name); return this.rideId; } return this.rideId; }
  word(t) { if (this.say) this.say(t); }
  footBlocked(x, z, r) { const w = this.ctx, B = w.meta.bound; if (x < B.x0 + 30 || x > B.x1 - 30 || z < B.z0 + 30 || z > B.z1 - 30) return true; if (!this.solid) this.solid = makeSolid(w); if (w.fly && w.fly.solid(x, z, r, this.y)) return true; if (w.traffic && w.traffic.hits(x, z, r, this.y)) return true; if (this.y > 1.7) { for (let i = 0; i < 16; i += 4) if (wallAt(w, x + RING[i * 2] * r, z + RING[i * 2 + 1] * r, this.y + 0.6)) return true; return false; } return this.solid.hit(x, z, r) || !!(w.ground.inWater && w.ground.inWater(x, z)); }
  getOff() { const R = this.ride, T = this.ctx.traffic; if (R.foot || !T || !T.leave) return false; if (R.heli && !(this.air.land && !this.air.lost)) { this.word('Land first to get out'); return false; } if (Math.abs(this.v) > 4) { this.word('Slow down to get out'); return false; }
    const s = Math.sin(this.h), c = Math.cos(this.h), W = R.halfW + (R.heli ? 0.75 : 0.42), L = R.halfL + 0.42, sd = R.car || R.heli ? 1 : -1; let at = null; for (const [r, f] of [[sd * W, R.heli ? 1.2 : R.car ? 0.2 : -0.1], [-sd * W, 0.2], [sd * W, -R.halfL * 0.6], [-sd * W, -R.halfL * 0.6], [0, -L], [0, L]]) { const x = this.x + c * r + s * f, z = this.z + s * r - c * f; if (!this.footBlocked(x, z, 0.3)) { at = [x, z]; break; } }
    if (!at) { this.word('No room to get out here'); return false; } this.leaveRide(); this.swapTo(RIDES.foot, at[0], at[1], this.h); return true; }
  getIn() { const T = this.ctx.traffic, q = T && T.beside ? T.beside(this.x, this.z, this.y, 1.5) : null; if (!q) return false; const o = q.o; if (o.own) { { const f = o.fire; this.reclaim(o.own); if (f) this.passFire(f, true); } if (o.own === 'cycle') this.outfit = 'cyclist'; this.build(RIDES[o.own]); this.swapTo(RIDES[o.own], o.x, o.z, Math.PI - o.a); return true; }
    if (!this.build(RIDES[o.kind])) return false; if (this.ctx.police && !o.burnt) this.ctx.police.crime(o.kind === 'police' ? 'copram' : 'theft'); const g = T.take(o, { x: this.x, z: this.z }), mo = this.motors[o.kind]; mo.dress(g.col, g.dents); mo.hp = 100 - Math.min(60, g.shot * 4); mo.shot = g.shot; mo.flat.fill(0); if (g.flat) g.flat.forEach((v, i) => { if (i < mo.flat.length) mo.flat[i] = v; }); mo.char(false); if (g.fire) this.passFire(g.fire, true); this.swapTo(RIDES[o.kind], g.x, g.z, Math.PI - g.a); this.v = Math.min(g.v, 2); if (!this.fits(this.x, this.z, this.h)) this.findRoom(); return true; }
  // what is left behind stands where it was left: the player's own cycle, motorbike and car as they are, a vehicle of the street among the parked ones
  leaveRide() { const R = this.ride, T = this.ctx.traffic, a = wrapPi(Math.PI - this.h); if (R.foot || !T || !T.leave) return; const mo = this.motor;
    if (R.street) { let o; const d = [], l = mo.dents; for (const i of [...Array(l.length / 4).keys()].sort((p, q) => (l[q * 4 + 3] % 1) - (l[p * 4 + 3] % 1)).slice(0, 2)) d.push(...l.slice(i * 4, i * 4 + 4)); o = T.leave({ kind: R.id, x: this.x, z: this.z, y: this.y, a, c: mo.color(), dents: d.length ? d : undefined, shot: mo.shot || (mo.hp < 40 ? 10 : 0), flat: mo.flatN ? mo.flat.slice() : null }); this.passFire(o); return o; }
    const obj = R.kind ? mo.root : this.model.root, g = new THREE.Group(); g.position.set(this.x, this.y, this.z); g.rotation.set(this.slope || 0, -this.h, 0, 'YXZ'); this.riderPlace(true); g.add(obj); obj.visible = true; obj.rotation.z = R.leanMax ? 0.15 : 0; if (R.leanMax) obj.position.y = 0; this.ctx.scene.add(g); this.left[R.id] = T.leave({ own: R.id, kind: R.id, x: this.x, z: this.z, y: this.y, a, hl: R.halfL, hw: R.halfW, high: R.heli ? 2.2 : R.car ? 1.05 : 0.95, group: g, obj, hurt: R.car ? (x, y, z) => { const dx = x - g.position.x, dz = z - g.position.z, h = Math.PI - a; mo.hurt(dx * Math.cos(h) + dz * Math.sin(h), dx * Math.sin(h) - dz * Math.cos(h), 0.03, y); } : null, shot: R.kind ? mo.shot || 0 : 0, char: R.kind ? (on) => mo.char(on) : null, wheels: R.kind && mo.wheels ? mo.wheels.map((w) => ({ x: R.leanMax ? 0 : w.pivot.position.x, z: w.z, radius: w.radius })) : [], flat: R.kind && mo.flatN ? mo.flat.slice() : null, onFlat: R.kind ? (i) => { mo.flat[i] = 1; if (mo.pose) mo.pose(this.roll, 0, 0, 0); } : null }); this.passFire(this.left[R.id]); return this.left[R.id]; }
  // a fire stays with the vehicle, whoever sits in it
  passFire(o, back) { const from = back ? o : this.meO, to = back ? this.meO : o, f = back ? o : from.fire; if (!f) return; const F = back ? o : f; from.fire = null; to.fire = F; F.o = to; F.boom = back ? () => this.blowUp() : this.ctx.traffic.explode; }
  reclaim(id) { const o = this.left[id]; if (!o) return; if (id === 'heli') this.y = o.y; delete this.left[id]; this.ctx.traffic.forget(o); o.obj.rotation.z = 0; if (this.ctx.blast && o.burnt) this.ctx.blast.out(o); this.group.add(o.obj); this.ctx.scene.remove(o.group); }
  // ---------- what the player's own vehicle takes ----------
  // off his feet: flung away from (x, z), and up again after a while unless he is dead
  thrown(x, z, sp, dead) { const dx = this.x - x, dz = this.z - z, l = Math.hypot(dx, dz), ux = l > 0.05 ? dx / l : -Math.sin(this.h), uz = l > 0.05 ? dz / l : Math.cos(this.h), to = Math.atan2(ux, -uz), front = Math.cos(to - this.h) < 0; this.h = front ? wrapPi(to + Math.PI) : to; this.sp = 0; if (this.view !== 'tpp') this.toggleView(); this.act = { clip: front ? 'fall_b' : 'fall_f', t: 0.04, vx: ux * sp, vz: uz * sp, vy: sp > 4 ? 1.2 + sp * 0.3 : 0, up: 0, hold: dead ? 1.3 : undefined, len: dead ? 1e9 : 3.9, w: 1 }; }
  // the tank has gone: what he was in is left there as a wreck, and he is thrown out of it
  blowUp() { const R = this.ride, T = this.ctx.traffic; if (R.foot || !R.kind) return null; const cy = this.camYaw === null ? this.h : this.camYaw; const o = this.leaveRide(), x = this.x, z = this.z, h = this.h, y = this.y; if (!o) return null; o.fire = null; const w = T.explode(o), s = Math.sin(h), c = Math.cos(h); this.swapTo(RIDES.foot, x + c * 0.9 - s * 0.4, z + s * 0.9 + c * 0.4, h); this.y = y; this.camYaw = cy; return w; }
  hurtRide(a) { const mo = this.motor; if (!mo || !(a > 0) || this.ride.heli) return; mo.hp -= a; if (mo.hp <= 0 && this.ctx.blast) this.ctx.blast.ignite(this.meO, () => this.blowUp(), 5 + Math.random() * 2, true); }
  wear(dt) { const mo = this.motor, B = this.ctx.blast, R = this.ride; if (!mo || !B) return; if (R.heli) { if (this.air.boom && !this.boomed) { this.boomed = true; const x = this.x, y = this.y, z = this.z, w = this.blowUp(); B.explode(x, y, z, 1.35, false, w); if (w) { w.burnt = 1; w.fire = null; B.ignite({ get x() { return w.x; }, get z() { return w.z; }, y: w.y, a: w.a, body: w.body, hl: 2.2, hw: 1 }, null, 0.01, false); } if (this.ctx.life) this.ctx.life.hurt(200, x, z, 'blast', 1); } return; }
    if (mo.hp < 40 && !this.meO.fire) { this.smokeT = (this.smokeT || 0) + dt * (mo.hp < 20 ? 14 : 7); const f = R.leanMax ? 0.1 : this.halfL * (R.id === 'car' ? -0.6 : 0.75), s = Math.sin(this.h), c = Math.cos(this.h); while (this.smokeT > 1) { this.smokeT -= 1; B.smoke(this.x + s * f, this.y + 0.85, this.z - c * f, 1, mo.hp < 20 ? 1 : 0); } } }
  // the model of a ride, made the first time it is wanted
  build(R) { if (!R.kind || this.motors[R.id]) return true; try { const mo = makeMotor(R); mo.root.visible = false; if (R.street) fit(R, mo); else if (mo.wheelbase > 0.5) { R.wb = mo.wheelbase; R.rearB = mo.rearB; } this.motors[R.id] = mo; this.group.add(mo.root); return true; } catch (e) { console.warn(R.name + ' not built (' + e.message + ')'); return false; } }
  // go from one to the other without the picture jumping: the camera slides over from where it was
  swapTo(R, x, z, h) { const yaw = this.camYaw === null ? this.h : this.camYaw + this.lookYaw, ox = this.x, oy = this.y, oz = this.z, y = this.y, pitch = this.lookPitch; this.ride = null; this.mount(R); this.x = x; this.z = z; this.h = wrapPi(h); this.y = y; this.targetY = y; this.camYaw = R.foot ? yaw : this.h; this.lookYaw = 0; this.lookPitch = R.foot ? pitch : 0; this.mv = this.h; this.camOff = [ox - x, oy - y, oz - z, 1]; for (const c in this.keys) if (c !== 'KeyW' && c !== 'ShiftLeft') this.keys[c] = false; }
  // whose body the player has: on the cycle the cyclist is part of it, elsewhere he is drawn in the poses people.js works out
  riderPlace(off = false) { const r = this.rider; if (!r) return; if (!off && this.ride && this.ride.id === 'cycle') { if (r.group.parent !== this.model.root) { this.model.root.add(r.group); r.unwear(); r.extras.visible = this.view !== 'tpp'; } return; } if (r.group.parent !== this.group) { this.group.add(r.group); } r.extras.visible = false; r.group.visible = false; /* wear() shows it again */ }
  walk(dt) {
    if (this.act) { const a = this.act; a.t += dt; const k = Math.exp(-(a.up > 0.05 ? 0.3 : 5) * dt); if (a.vx || a.vz) { const nx = this.x + a.vx * dt, nz = this.z + a.vz * dt; if (this.footBlocked(nx, nz, 0.25) && !this.footBlocked(this.x, this.z, 0.25)) a.vx = a.vz = 0; else { this.x = nx; this.z = nz; } a.vx *= k; a.vz *= k; } if (a.vy || a.up > 0) { a.vy -= 9.81 * dt; a.up = Math.max(0, a.up + a.vy * dt); if (!a.up && a.vy < 0) a.vy = 0; }
      const gy = Math.max(0, standY(this.ctx, this.x, this.z, this.y)); this.y = this.y - gy > 0.5 ? Math.max(gy, this.y - 7 * dt) : damp(this.y, gy, 12, dt); this.v = 0; this.sp = 0; this.lookIdle += dt; if (this.camYaw === null) this.camYaw = this.h; this.camYaw = wrapPi(this.camYaw + this.lookYaw); this.lookYaw = 0; this.group.position.set(this.x, this.y, this.z); this.group.rotation.set(0, -this.h, 0, 'YXZ'); this.nearRide = null; if (a.tick) a.tick(dt); if (this.act === a && a.len && a.t > a.len) { this.act = null; if (a.done) a.done(); } return; }
    const k = this.keys, R = this.ride, tpp = this.view === 'tpp'; let f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), s = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0); const t = this.touch; if (t) { s = clamp((t.x - t.x0) / 60, -1, 1); f = clamp((t.y0 - t.y) / 60, -1, 1); if (Math.hypot(f, s) < 0.25) f = s = 0; } if (!this.enabled) f = s = 0;
    if (this.camYaw === null) this.camYaw = this.h; this.camYaw = wrapPi(this.camYaw + this.lookYaw); this.lookYaw = 0; if (this.pad && !t && s) { this.camYaw = wrapPi(this.camYaw + s * 2 * dt); s = 0; } /* on a phone the steering bar turns him */ const yaw = this.camYaw, go = f || s, face = this.armed || !tpp, sprint = k.ShiftLeft || k.ShiftRight;
    const top = !go ? 0 : sprint ? (this.armed ? 3.6 : R.run) : R.walk; this.sp = this.sp || 0; this.sp += clamp(top - this.sp, -9 * dt, (this.sp < 1.6 ? 5 : 7) * dt);
    if (go) { const to = yaw + Math.atan2(s, f); if (this.mv === undefined || this.sp < 0.6) this.mv = to; else this.mv = wrapPi(this.mv + clamp(wrapPi(to - this.mv), -11 * dt, 11 * dt)); }
    let want = this.mv === undefined ? this.h : this.mv, back = false; if (face) { const rel = wrapPi(want - yaw); if (this.sp > 0.15) { back = Math.abs(rel) > 1.75; want = yaw + (back ? wrapPi(rel + Math.PI) : rel) * (tpp ? 0.9 : 0); } else want = yaw; }
    this.h = tpp ? wrapPi(this.h + clamp(wrapPi(want - this.h) * (1 - Math.exp(-9 * dt)), -7.5 * dt, 7.5 * dt)) : yaw;
    // the step, and along whatever is in the way
    let mx = Math.sin(this.mv || 0), mz = -Math.cos(this.mv || 0), d = this.sp * dt, done = 0; const r = 0.28;
    if (this.footBlocked(this.x, this.z, r)) { out: for (let q = 1; q <= 14; q++) for (let i = 0; i < 16; i++) { const x = this.x + RING[i * 2] * q * 0.12, z = this.z + RING[i * 2 + 1] * q * 0.12; if (!this.footBlocked(x, z, r)) { const e = Math.min(1, (3 * dt) / (q * 0.12)); this.x += (x - this.x) * e; this.z += (z - this.z) * e; break out; } } }
    else if (d > 0) for (const o of [0, 0.45, -0.45, 0.9, -0.9, 1.3, -1.3]) { const c = Math.cos(o), sn = Math.sin(o), dx = mx * c - mz * sn, dz = mx * sn + mz * c, e = d * c; if (!this.footBlocked(this.x + dx * (e + 0.02), this.z + dz * (e + 0.02), r)) { this.x += dx * e; this.z += dz * e; done = e; mx = dx; mz = dz; break; } }
    if (d > 0 && done < d * 0.99) this.sp = Math.min(this.sp, Math.max(done / dt, 0.4));
    if (this.sp > 2.6 && this.y < 1.7 && this.ctx.people && this.ctx.people.strike) { const n = this.ctx.people.strike(this.x, this.z, 0.22, mx * this.sp, mz * this.sp, 0.6); if (n) { this.manV = this.sp * 0.5; this.events.push('person'); this.sp *= 0.45; } }
    if (this.sp > 2.2 && this.y < 1.7 && this.ctx.dogs) this.ctx.dogs.strike(this.x, this.z, 0.24, mx * this.sp, mz * this.sp, 75); if (this.sp > 1 && this.y < 1.7 && this.ctx.clutter && this.ctx.clutter.kick) this.ctx.clutter.kick(this.x, this.z, 0.24, mx * this.sp, mz * this.sp);
    this.v = back ? -this.sp : this.sp; if (d > 0 && !done) this.v = 0; this.dist += done; if (!tpp && done) { this.pace = (this.pace || 0) + done / (this.sp > 2.3 ? 1.2 : 0.78); if (this.pace > 1) { this.pace -= 1; this.events.push('step'); } } /* through his own eyes: the steps are counted by the metre, from behind they are heard as each foot lands (people.js) */ const F = this.ctx.fly, dk = F ? F.surface(this.x, this.z, this.y) : -1, gy = this.y > 1.7 ? Math.max(0, standY(this.ctx, this.x, this.z, this.y)) : dk >= 0 ? dk : this.ctx.ground.onRoad(this.x, this.z) ? 0 : KERB; if (this.y - gy > 0.6) { this.fallV = (this.fallV || 0) + 9.81 * dt; this.y = Math.max(gy, this.y - this.fallV * dt); } else { if (this.fallV > 7 && this.onFall) this.onFall(this.fallV); this.fallV = 0; this.y = damp(this.y, gy, 14, dt); } this.targetY = gy;
    this.lookIdle += dt; this.group.position.set(this.x, this.y, this.z); this.group.rotation.set(0, -this.h, 0, 'YXZ'); this.steer = this.lean = this.pitch = this.pedal = this.braking = this.throttle = this.rev = this.yawRate = this.slx = this.slz = this.spin = this.bump = this.slope = this.stun = 0;
    this.nearT = (this.nearT || 0) - dt; if (this.nearT <= 0) { this.nearT = 0.12; const T = this.ctx.traffic, q = T && T.beside ? T.beside(this.x, this.z, this.y, 1.5) : null; this.nearRide = q ? RIDES[q.o.own || q.o.kind] : null; this.nearOwn = !!(q && q.o.own); }
  }
  // change what is ridden: the cycle, the motorbike or the supercar (built the first time it is asked for)
  setRide(id, keepPlace) {
    let R = RIDES[id] || RIDES.cycle; if (!this.build(R)) R = RIDES.cycle; if (this.motors[R.id] && this.motors[R.id].mend) this.motors[R.id].mend(); /* picked again: as new */
    if (this.ctx.blast && this.meO.fire && !(this.ride && this.ride.street)) this.ctx.blast.out(this.meO); if (R === this.ride) return R.id; if (this.ride && this.ride.street && this.group.visible) this.leaveRide(); const high = this.y > 1.7; this.reclaim(R.id); this.outfit = R.id === 'moto' ? 'suit' : R.id === 'cycle' ? 'cyclist' : 'plain'; this.mount(R);
    try { localStorage.setItem('ride.vehicle', R.id); } catch (e) { /* private window */ } if (keepPlace) { if (R.heli) this.hover(); else if (high) this.toRoad(); else this.findRoom(); } return R.id;
  }
  // into the air: over the roofs near by, the rotor at speed
  hover() { const W = this.ctx; let top = 0; for (const b of W.bld.grid.near ? W.bld.grid.near(this.x, this.z, 26) : W.bld.grid.at(this.x, this.z)) top = Math.max(top, b.h); this.y = Math.max(this.y, Math.min(120, top + 12), 16); this.boomed = false; const A = this.air = freshAir(); A.land = false; this.motor.n = 1; this.motor.whole(true); this.targetY = this.y; }
  // back down: the nearest road, for whatever cannot stand where it is
  toRoad() { const n = this.ctx.roads.nearest(this.x, this.z, 120, (r) => r.k <= 5 && !r.h) || this.ctx.roads.nearest(this.x, this.z, 400); if (n) { this.x = n.px; this.z = n.pz; this.h = Math.atan2(n.dx, -n.dz); } this.y = this.restY(this.x, this.z); this.targetY = this.y; this.fallV = 0; this.findRoom(); }
  mount(R) {
    if (R.heli) { this.air = freshAir(); this.boomed = false; } this.act = null;
    this.ride = R; this.rideId = R.id; this.halfL = R.halfL; this.halfW = R.halfW; this.motor = R.kind ? this.motors[R.id] : null; if (!this.left.cycle) this.model.root.visible = R.id === 'cycle'; for (const k in this.motors) if (!this.left[k]) this.motors[k].root.visible = k === R.id; this.slx = this.slz = this.spin = this.stun = this.sp = 0; this.revHold = 0; this.nearRide = null;
    this.eye = (R.kind && this.motor && this.motor.eye && (R.car || R.heli ? [this.motor.eye[0], this.motor.eye[1], this.motor.eye[2] - (R.eyeAhead || 0)] : [0, this.motor.eye[1], this.motor.eye[2]])) || R.eye; this.v = 0; this.lean = 0; this.leanV = 0; this.pitch = 0; this.pitchV = 0; this.steer = 0; this.delta = 0; this.gear = 0; this.shift = 0; this.rev = 0; this.throttle = 0; this.camYaw = null; this.camDist = R.cam.d; this.touching = 0; this.lookYaw = 0; this.lookPitch = 0;
    this.riderPlace(); if (this.onRide) this.onRide(R); return R.id;
  }
  // is the whole vehicle clear of walls, trunks, furniture and other vehicles here?
  fits(x, z, h) { const fx = Math.sin(h), fz = -Math.cos(h); for (const pr of this.ride.probes) if (this.solidAt(x + fx * pr[0], z + fz * pr[0], pr[1] + 0.12)) return false; return true; }
  // move to the nearest spot where it fits: tried along its own line first, then to either side
  findRoom() { if (this.fits(this.x, this.z, this.h)) return true; const fx = Math.sin(this.h), fz = -Math.cos(this.h), rx = -fz, rz = fx; for (let d = 1; d <= 40; d += 1) for (const sd of [0, 1.2, -1.2, 2.4, -2.4, 3.8, -3.8]) for (const al of [d, -d]) { const x = this.x + fx * al + rx * sd, z = this.z + fz * al + rz * sd; if (this.fits(x, z, this.h)) { this.x = x; this.z = z; this.y = this.restY(x, z); return true; } } return false; }
  // whoever rides the motorbike or drives the car is one of the seated people the traffic uses: listed each frame after the traffic's own
  seatRider(rd, cam) { const R = this.ride, mo = this.motor; if (!rd) return; this.riderPlace(); rd.me = null; if (!rd.body && this.rider) rd.body = (row, av, M) => this.rider.wear(row, av, M);
    if (R.foot) { if (this.view === 'tpp' && this.group.visible) rd.me = { on: true, x: this.x, y: this.y + (this.act ? this.act.up || 0 : 0), z: this.z, a: Math.PI - this.h, v: this.v, outfit: this.outfit, act: this.act, dist: Math.hypot(cam.position.x - this.x, cam.position.z - this.z), aim: this.ctx.guns ? this.ctx.guns.pose : null, step: this.onStep || (this.onStep = () => this.events.push('step')) }; return; }
    if (mo && (R.street || R.heli) && mo.clear) mo.clear(this.view !== 'tpp'); if (!mo || !mo.seat || !rd || !this.group.visible || !R.pose) return; if (this.view !== 'tpp' && !R.fppRider) return;
    (mo.bodyG || mo.turn).updateWorldMatrix(true, false); const p = this._sv.copy(mo.seat); if (R.seatUp) p.y += R.seatUp; p.applyMatrix4((mo.bodyG || mo.turn).matrixWorld); rd.add(p.x, p.y, p.z, Math.PI - this.h, -this.lean /* the people's roll is the other way round from the ride's */, R.pose, 9001, Math.hypot(cam.position.x - p.x, cam.position.z - p.z), R.helmet || 0, (R.car || R.heli ? 2 : 1) | (this.outfit === 'suit' ? 4 : this.outfit === 'cyclist' ? 8 : 0)); }
  toggleView() { this.view = this.view === 'tpp' ? 'fpp' : 'tpp'; this.camYaw = null; this.lookYaw = 0; this.lookPitch = 0; if (this.rider) this.rider.setHead(this.view === 'tpp'); try { localStorage.setItem('ride.view', this.view); } catch (e) { /* private window */ } if (this.onView) this.onView(this.view); }
  camBlocked(x, z, y) { if (this.y > 1.7 ? wallAt(this.ctx, x, z, y - 0.3) : this.inBuilding(x, z)) return true; const tr = this.ctx.trees; if (tr && y < this.y + 3.2) for (const t of tr.grid.at(x, z)) if (Math.hypot(t.x - x, t.z - z) < t.r + 0.3) return true; return false; }
  inBuilding(x, z) { for (const b of this.ctx.bld.grid.at(x, z)) { if (x < b.bb[0] || x > b.bb[2] || z < b.bb[1] || z > b.bb[3]) continue; if (pip(b.ring, x, z)) { let hole = false; for (const h of b.holes) if (pip(h, x, z)) { hole = true; break; } if (!hole) return true; } } return false; }
  // put down somewhere else, at rest: a clear spot is found near it and the camera starts again behind
  teleport(x, z, h) { this.place(x, z, h); const up = !!(this.ride && this.ride.heli); this.lean = this.leanV = this.steer = this.throttle = this.roll = this.pitch = this.pitchV = this.delta = this.yawRate = this.along = 0; this.gear = 0; this.shift = 0; this.rev = 0; this.touching = 0; this.slx = this.slz = this.spin = this.stun = 0; this.down = null; this.sink = null; this.camYaw = null; this.lookYaw = this.lookPitch = 0; for (const c in this.keys) this.keys[c] = false; return up || this.findRoom(); }
  place(x, z, h) { this.x = x; this.z = z; this.h = h; this.v = 0; this.fallV = 0; this.y = this.restY(x, z); if (this.ride && this.ride.heli) { this.y = 0; this.hover(); this.slope = 0; return; } this.targetY = this.y; this.slope = 0; }
  // does a circle of radius rad at (x, z) touch anything solid: walls, trunks, street furniture, people, vehicles, the edge of the map?
  solidAt(x, z, rad) { const w = this.ctx, B = w.meta.bound; if (x < B.x0 + 30 || x > B.x1 - 30 || z < B.z0 + 30 || z > B.z1 - 30) return true; if (!this.solid) this.solid = makeSolid(w);
    this.hitCar = null; this.hitObj = null; const F = w.fly; if (F && F.solid(x, z, rad, this.y)) return true;
    if (this.y > 1.7) { if (w.traffic && w.traffic.hits(x, z, rad, this.y)) { this.hitCar = w.traffic.hitCar; this.hitObj = w.traffic.hitAny; return true; } return false; } // up on a flyover: the street below is not in the way
    if (this.solid.hit(x, z, rad) || (w.people && w.people.hits && w.people.hits(x, z, rad))) return true; if (w.traffic && w.traffic.hits(x, z, rad, this.y)) { this.hitCar = w.traffic.hitCar; this.hitObj = w.traffic.hitAny; return true; } return false; }
  // what a knock leaves behind: (rx, rz) is where it landed from the vehicle's middle, hard the change of its speed, closing the speed they met at
  wreck(rx, rz, fx, fz, hard, closing, dvx, dvz, car, thing, R) { const M = R.mass || 100, T = this.ctx.traffic, D = this.ctx.debris, wx = this.x + rx, wz = this.z + rz, two = thing && MASS[thing.kind] < 250, big = M > 600;
    let own = 0; if (big && this.motor && this.motor.hurt) { own = clamp((two ? closing * 0.35 - 1 : hard - 1.6) * 0.028, 0, 0.3); if (own > 0.012) this.motor.hurt(rx * Math.cos(this.h) + rz * Math.sin(this.h), rx * fx + rz * fz, own); }
    let its = 0; if (thing && !two && T.dent) { const mo = MASS[thing.kind] || 1200, dv = (closing * 1.26 * M) / (M + mo); its = clamp((dv - 0.9) * 0.034, 0, 0.36); if (its > 0.012) T.dent(thing, wx, wz, its); if (car && T.shove) T.shove(car, (-dvx * M) / mo, (-dvz * M) / mo, wx, wz); }
    if (D && this.y < 3) { const d = Math.max(own, its), vx = fx * this.v * 0.5, vz = fz * this.v * 0.5, y = this.y + 0.55; if (d > 0.07) { D.shards(wx, y, wz, vx, vz, Math.round(8 + d * 110)); D.shards(wx, y, wz, vx, vz, Math.round(d * 40), [0.05, 0.05, 0.055], 0.035); if (big) D.sparks(wx, y - 0.2, wz, vx, vz, Math.round(6 + d * 60)); for (let i = 0; i < 2 + d * 8; i++) D.puff(wx, y, wz, vx * 0.3, 0.3, vz * 0.3, 0.2, 0.9, 0.7 + d * 1.5, [0.55, 0.52, 0.48], 0.35); } else if (big && two && closing > 4) D.sparks(wx, y - 0.3, wz, vx, vz, 12); } }
  // the height something put down at (x, z) stands at: on the deck when the nearest road there is a flyover, else road or kerb
  restY(x, z) { const w = this.ctx, F = w.fly; if (F && F.count) { const n = w.roads.nearest(x, z, 9); if (n && n.r.h) { const h = F.heightOn(n); if (h > 0.3 && n.d < n.r.w / 2) return h; } } return w.ground.onRoad(x, z) ? 0 : KERB; }
  blocked(x, z) {
    const w = this.ctx; const B = w.meta.bound; if (x < B.x0 + 30 || x > B.x1 - 30 || z < B.z0 + 30 || z > B.z1 - 30) return true;
    for (const b of w.bld.grid.at(x, z)) { if (x < b.bb[0] || x > b.bb[2] || z < b.bb[1] || z > b.bb[3]) continue; if (pip(b.ring, x, z)) { let hole = false; for (const h of b.holes) if (pip(h, x, z)) { hole = true; break; } if (!hole) return true; } }
    if (w.trees) for (const t of w.trees.grid.at(x, z)) if (Math.hypot(t.x - x, t.z - z) < t.r + 0.22) return true;
    if (w.people && w.people.hits && w.people.hits(x, z, 0.32)) return true;
    if (w.solids && w.solids.hits && w.solids.hits(x, z, 0.3)) return true;
    if (w.metro) for (const p of w.metro.piers) if (Math.hypot(p[0] - x, p[1] - z) < 1.25) return true;
    if (w.traffic && w.traffic.hits(x, z, 0.35)) return true;
    return false;
  }
  update(dt) {
    this.wear(dt);
    if (this.motors.heli && !this.ride.heli && this.motors.heli.n > 0) this.motors.heli.tick(dt, false); /* left standing: its blades wind down */
    if (this.ride.heli) { flyHeli(this, dt); return; }
    if (this.ride.foot) { this.walk(dt); return; }
    const k = this.keys, t = this.touch; let thr = (k.KeyW || k.ArrowUp ? 1 : 0), brk = (k.KeyS || k.ArrowDown ? 1 : 0), st = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0); const sprint = k.ShiftLeft || k.ShiftRight;
    if (t) { thr = 1; st = clamp((t.x - t.x0) / 90, -1, 1); if (t.y - t.y0 > 70) { thr = 0; brk = 1; } }
    if (!this.enabled) { thr = 0; brk = 0; st = 0; }
    if (this.stun > 0) { this.stun -= dt; thr = 0; } if (this.down) { thr = 0; brk = 0; st = 0; } if (this.sink) { thr = 0; brk = 0; st *= 0.15; }
    const R = this.ride, motor = !!R.kind, v0 = this.v; this.pedal = thr; this.braking = brk;
    if (motor) {
      // an engine and a gearbox: the throttle comes on over a quarter of a second, the push is what the tyres can take at low speed and what the
      // engine's power gives at high speed, and each change up cuts the drive for a moment
      this.throttle = thr ? Math.min(1, this.throttle + 4 * dt) : Math.max(0, this.throttle - 7 * dt);
      const G = R.gears; let g = Math.min(this.gear, G.length - 1); if (this.v > G[g] * 0.985 && g < G.length - 1) { g++; this.shift = R.shift; } else if (g > 0 && this.v < G[g - 1] * 0.62) g--; this.gear = g; if (this.shift > 0) this.shift -= dt;
      if (this.v >= 0 && this.throttle > 0 && !(this.shift > 0) && this.v < G[G.length - 1]) this.v += Math.min(R.acc, R.power / Math.max(this.v, 1)) * this.throttle * dt;
      this.rev = clamp(Math.max(Math.max(0, this.v) / G[g], g ? 0 : this.throttle * 0.24), 0, 1);
      if (this.v > 0) this.v -= (R.drag0 + R.drag2 * this.v * this.v + (this.throttle > 0 ? 0 : R.engBrake)) * dt;
    } else {
      this.throttle = thr ? (sprint ? 1 : 0.7) : 0;
      const vmax = sprint ? R.sprint : R.vmax; if (thr && this.v < vmax) this.v += (sprint ? R.accSprint : R.acc) * (1 - (this.v / vmax) * R.fade) * dt;
      if (this.v > 0) this.v -= (R.drag0 + R.drag2 * this.v * this.v + (this.y > 0.1 ? 0.12 : 0)) * dt; if (!thr && this.v > vmax) this.v -= 1.2 * dt;
    }
    // S brakes while rolling forward; held at a standstill it walks the cycle backward (or puts the car in reverse)
    if (this.v > 0) { if (brk) this.v -= (R.brake + (R.brake2 || 0) * this.v * this.v) * dt; if (this.v < 0) this.v = 0; this.revHold = this.v > 0.05 ? 0 : (brk ? (this.revHold || 0) + dt : 0); }
    if (this.v <= 0) { if (brk && !thr) { this.revHold = (this.revHold || 0) + dt; if (this.revHold > 0.4) this.v = Math.max(-R.rev, this.v - R.revAcc * dt); } else { this.revHold = 0; this.v = Math.min(0, this.v + (thr ? 7 : 2.2) * dt); } }
    this.reversing = this.v < -0.02;
    // the bars or the steering wheel are turned at a steady rate and come back a little faster
    { const sr = (st && Math.sign(st) !== -Math.sign(this.steer) ? R.steerIn : R.steerOut) * dt; this.steer += clamp(st - this.steer, -sr, sr); }
    // How it turns (om: radians a second, to the right).
    // A car follows its front wheels: they turn as far as the steering lock allows at low speed and only as far as the tyres can hold at high speed.
    // Two wheels lean first: steering asks for a lean, the machine rolls over to it in about half a second, and the lean is what bends its path,
    // so it leans into a turn before it turns and stands up again as it straightens. At walking pace the bars steer it directly.
    const av = Math.abs(this.v); let om, latA = 0;
    if (R.wb && !R.leanMax) {
      const grip = Math.min(R.alatMax, R.alat + R.aero * av * av), dmax = Math.min(R.lock, Math.atan((R.wb * grip) / Math.max(av * av, 0.01))); this.delta = this.steer * dmax; om = (this.v / R.wb) * Math.tan(this.delta); latA = om * this.v;
      const k = R.rollW * R.rollW; this.leanV += ((R.roll * latA * 0.1 - this.lean) * k - this.leanV * 2 * 0.45 * R.rollW) * dt; this.lean += this.leanV * dt;
    } else {
      // two wheels answer the bars at once (as tightly as the steering allows at low speed, as the tyres allow at speed) and lean over by what
      // that turn needs, quickly and without swinging past it, so the machine never keeps turning after the bars are let go
      om = this.steer * Math.min(av / R.rmin, R.alat / Math.max(av, 0.5)) * (this.v < 0 ? -1 : 1) + this.steer * R.spot * (this.touching > 0 ? 2.2 : 1) * Math.max(0, 1 - av / 1.5) * (this.v < -0.05 ? -1 : 1); latA = om * this.v;
      const dn = this.down, cmd = dn && !dn.up ? dn.lean : -clamp(Math.atan((om * av) / 9.81), -R.leanMax, R.leanMax) + (R.kind || dn ? 0 : (this.stand || 0) * 0.13) /* stopped, the cycle rests over on the rider's left foot */, lw = dn ? (dn.up ? 4.5 : 10) : R.leanW, k = lw * lw; this.leanV += ((cmd - this.lean) * k - this.leanV * 2 * R.leanZ * lw) * dt; this.lean += this.leanV * dt; if (dn) om = 0; { const lim = R.leanMax + 0.02; if (Math.abs(this.lean) > lim) { this.lean = Math.sign(this.lean) * lim; if (this.leanV * this.lean > 0) this.leanV *= -0.2; /* its lowest parts would touch the road beyond this */ } }
      this.delta = clamp(Math.atan2(R.wb * om * (this.v < 0 ? -1 : 1), Math.max(av, 1.2)) + this.steer * 0.3 * Math.max(0, 1 - av / 1.2), -R.barMax, R.barMax);
    }
    // a flat tyre drags, pulls the vehicle to its side, holds the road badly and throws sparks off the rim
    { const mo = this.motor, n = motor && mo ? mo.flatN || 0 : 0; if (n && av > 0.3) { let pull = 0; mo.flat.forEach((f, i) => { if (f && mo.wheels[i]) pull += R.leanMax ? 0 : -Math.sign(mo.wheels[i].pivot.position.x) * (mo.wheels[i].steer ? 1 : 0.5); }); om = om * (1 - 0.11 * n) + (pull * 0.09 + Math.sin(this.dist * (R.leanMax ? 1.3 : 0.5)) * (R.leanMax ? 0.1 : 0.025) * n) * Math.min(1, av / 9); this.v -= Math.sign(this.v) * Math.min(av, (0.9 + 0.055 * av + 0.0016 * av * av) * n * dt); this.bump = Math.max(this.bump || 0, 0.12 * Math.min(1, av / 8)); this.rimT = (this.rimT || 0) + dt * (av > 9 ? av * 0.7 : 0); while (this.rimT > 1) { this.rimT -= 1; const w = mo.wheels[mo.flat.indexOf(1)]; if (w && this.ctx.debris) { const lx = -(R.leanMax ? 0 : w.pivot.position.x), s = Math.sin(this.h), c = Math.cos(this.h); this.ctx.debris.sparks(this.x + c * lx + s * w.z, this.y + 0.04, this.z + s * lx - c * w.z, -s * this.v * 0.35, c * this.v * 0.35, 2, 0.9); } } } }
    this.yawRate = om; if (this.v > 0) this.v = Math.max(0, this.v - R.scrub * Math.abs(latA) * dt);
    // the body squats under power and dives under the brakes, on its springs
    { const a = clamp((this.v - v0) / Math.max(dt, 1e-3), -26, 16); this.along = damp(this.along, a, 12, dt); const pw = R.pitchW || 9, k = pw * pw; this.pitchV += (((R.pitchK || 0) * this.along - this.pitch) * k - this.pitchV * 2 * 0.5 * pw) * dt; this.pitch += this.pitchV * dt; }
    // move, then settle against whatever is solid: the cycle is three circles (front wheel, frame, back wheel). A circle
    // that ends up inside something is moved to the nearest clear spot, which also tells which way the surface faces: the
    // cycle then loses the speed it had into that surface and keeps the rest, so it slides along a wall or a bus and stops
    // dead (with a knock back) only when it hits square on. A push on the front or back wheel turns the cycle as well.
    // A fast vehicle is moved in short steps so that it cannot skip over something thin.
    const PR = R.probes, nsub = Math.max(1, Math.min(12, Math.ceil((Math.abs(this.v) * dt) / 0.45))), sdt = dt / nsub, rb = R.rearB; let moved = 0;
    const two = !!R.leanMax, KK2 = (R.halfL * R.halfL + R.halfW * R.halfW) / 3; // KK2: the square of its radius of gyration (a box of its length and width)
    for (let si = 0; si < nsub; si++) {
      // knocked loose: it keeps the sideways speed and the spin a hit gave it until the tyres (or, lying down, the road) scrub them off. The heading
      // turns with the spin while the whole motion carries on the way it was going, so a car that is spun slides on sideways.
      const loose = Math.hypot(this.slx, this.slz);
      if (loose > 0 || this.spin) { let f0x = Math.sin(this.h), f0z = -Math.cos(this.h); const wvx = f0x * this.v + this.slx, wvz = f0z * this.v + this.slz; this.h = wrapPi(this.h + this.spin * sdt); f0x = Math.sin(this.h); f0z = -Math.cos(this.h); this.v = wvx * f0x + wvz * f0z; this.slx = wvx - this.v * f0x; this.slz = wvz - this.v * f0z;
        const sl = Math.hypot(this.slx, this.slz), dec = (this.down ? 6 : R.slipDec || 9) * sdt; if (sl <= dec) { this.slx = 0; this.slz = 0; } else { this.slx *= (sl - dec) / sl; this.slz *= (sl - dec) / sl; }
        this.spin -= Math.sign(this.spin) * Math.min(Math.abs(this.spin), (two ? 5 : 3.2) * sdt); this.spin *= Math.exp(-0.9 * sdt); if (sl > 1) this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), 3 * Math.min(1, sl / 6) * sdt); this.x += this.slx * sdt; this.z += this.slz * sdt;
        }
      const omS = om * (1 - Math.min(1, loose / 5)); const step = this.v * sdt; let fx = Math.sin(this.h), fz = -Math.cos(this.h); /* it turns about its back wheel: that follows the path and the front swings round */ const bx = this.x - fx * rb + fx * step, bz = this.z - fz * rb + fz * step; this.h = wrapPi(this.h + omS * sdt); fx = Math.sin(this.h); fz = -Math.cos(this.h); this.x = bx + fx * rb; this.z = bz + fz * rb; this.dist += step; moved += step;
      // People are not posts: whoever is run into at more than a walk is knocked aside (people.js decides how), and costs the vehicle the speed that takes:
      // a cycle loses a good part of its way and wobbles, a car hardly notices. Slower than that they are in the way like anything else.
      if (Math.abs(this.v) > 1.1 && this.y < 1.7 && this.ctx.people && this.ctx.people.strike) { const M = R.mass || 100, vx = fx * this.v + this.slx, vz = fz * this.v + this.slz; let hit = 0; for (const pr of PR) hit += this.ctx.people.strike(this.x + fx * pr[0], this.z + fz * pr[0], pr[1], vx, vz, M / 100); if (hit && this.ctx.police) for (let i = 0; i < hit; i++) this.ctx.police.crime('hit');
        if (hit) { const sp = Math.abs(this.v); this.v *= M / (M + 55 * Math.min(2, hit)); this.manV = sp; this.events.push('person'); this.bump = Math.max(this.bump || 0, clamp((sp * 18) / M, 0.12, 0.9)); this.pitchV += two ? 0.12 : 0.02; if (two) this.leanV += (this.steer > 0 ? -1 : this.steer < 0 ? 1 : Math.sin(this.dist * 7) > 0 ? 1 : -1) * clamp(sp * 0.22, 0.4, 1.6); } }
      // Dogs are knocked aside. Posts, signs, carts and the like give way when they are hit hard enough for what they are (poles.js), and cost the speed that takes; below that they are as good as a wall.
      if (this.y < 1.7 && Math.abs(this.v) + loose > 1.2) { const W = this.ctx, C = W.clutter, vx = fx * this.v + this.slx, vz = fz * this.v + this.slz, M = R.mass || 100, sp = Math.hypot(vx, vz); let keep = 1, at = null; for (const pr of PR) { const cx = this.x + fx * pr[0], cz = this.z + fz * pr[0]; if (W.dogs && W.dogs.strike(cx, cz, pr[1], vx, vz, M)) { this.v *= M / (M + 18); this.manV = sp * 0.6; this.events.push('person'); this.pitchV += two ? 0.1 : 0.02; if (two) this.leanV += (Math.sin(this.dist * 7) > 0 ? 1 : -1) * clamp(sp * 0.14, 0.2, 1); }
          if (C && C.strike) { const f = C.strike(cx, cz, pr[1], vx * keep, vz * keep, M); if (f) { keep *= f.keep; at = pr; } if (C.kick) C.kick(cx, cz, pr[1], vx, vz); } }
        if (at && keep < 1) { const hard = sp * (1 - keep), dir = this.v < 0 ? -1 : 1; this.v *= keep; this.slx *= keep; this.slz *= keep; const e = at[0] + at[1] * Math.sign(at[0] || 1); if (hard > 0.8) { this.wreck(fx * e, fz * e, fx, fz, hard * 1.25, hard, -fx * hard * dir, -fz * hard * dir, null, null, R); this.hitDv = this.events.includes('crash') ? Math.max(this.hitDv, hard) : Math.max(2, hard); this.events.push('crash'); } this.bump = Math.max(this.bump || 0, clamp(hard / 5, 0.25, 1.5)); this.pitchV += clamp(hard * 0.03, 0, 0.4) * dir; if (motor && hard > 2.5) this.hurtRide(Math.min(24, hard * 1.6)); if (two) { this.leanV += (Math.sin(this.dist * 5) > 0 ? 1 : -1) * clamp(hard * 0.6, 0.4, 3); if (hard > (R.fall || 4)) this.stun = Math.max(this.stun, 0.5); } if (hard > 3 && W.police) W.police.crime('damage'); } }
      let px = 0, pz = 0, turn = 0, n = 0, pa = 0, prad = 0; let car = null, thing = null; for (const pr of PR) { const cx = this.x + fx * pr[0], cz = this.z + fz * pr[0], rad = pr[1]; if (!this.solidAt(cx, cz, rad)) continue; if (this.hitCar) car = this.hitCar; if (this.hitObj) thing = this.hitObj;
        let ox = 0, oz = 0, got = false; for (let ring = 1; ring <= 24 && !got; ring++) { const d = ring <= 8 ? ring * 0.06 : 0.48 + (ring - 8) * 0.16; let ax = 0, az = 0; for (let k = 0; k < 16; k++) { const dx = RING[k * 2], dz = RING[k * 2 + 1]; if (!this.solidAt(cx + dx * d, cz + dz * d, rad)) { ax += dx; az += dz; got = true; } }
          if (got) { const l = Math.hypot(ax, az); if (l > 0.01) { ox = (ax / l) * d; oz = (az / l) * d; } else got = false; } }
        if (!got) continue; px += ox; pz += oz; n++; pa += pr[0]; prad += rad; turn += ((ox * Math.cos(this.h) + oz * Math.sin(this.h)) * Math.sign(pr[0])) / R.front; }
      if (n) { px /= n; pz /= n; const pl = Math.hypot(px, pz) || 1, nx = px / pl, nz = pz / pl, dir = this.v < 0 ? -1 : 1, mx = fx * dir, mz = fz * dir, dot = mx * nx + mz * nz, sp = Math.abs(this.v); // (mx, mz): the way it is moving; dot < 0: into the surface
        this.x += px; this.z += pz;
        // what it hit may itself be moving: only the speed the two close at counts, and afterwards the cycle goes at most as fast as that thing does along the cycle's own line
        const ovx = car ? Math.sin(car.a) * car.v : 0, ovz = car ? Math.cos(car.a) * car.v : 0, into = -((fx * this.v - ovx) * nx + (fz * this.v - ovz) * nz), along = clamp(ovx * fx + ovz * fz, -3, 12);
        // A real knock: worked out as an impulse at the point of contact, as for a rigid body. The speed into the surface is given back in part (cars
        // and walls crumple, so only a little), rubbing along it takes some of the speed along it, and because the blow lands away from the middle
        // it spins the vehicle: a corner clipped at speed swings the tail round, a square hit stops it and throws it back. Against a moving
        // vehicle only the closing speed counts and the heavier of the two is moved less.
        const ra = pa / n, rr = prad / n, rx = fx * ra - nx * rr, rz = fz * ra - nz * rr, cvx = fx * this.v + this.slx - ovx - this.spin * rz, cvz = fz * this.v + this.slz - ovz + this.spin * rx, vn = cvx * nx + cvz * nz;
        if (vn < -1.8 || ((loose > 0.5 || Math.abs(this.spin) > 0.3) && vn < 0)) {
          const e = car ? 0.26 : 0.16, mu = 0.38, mo = car ? MASS[car.kind] || 1200 : 0, share = car ? mo / ((R.mass || 100) + mo) : 1;
          const rn = rx * nz - rz * nx, jn = (-(1 + e) * vn / (1 + (rn * rn) / KK2)) * share, tx = -nz, tz = nx, vt = cvx * tx + cvz * tz, rt = rx * tz - rz * tx, jt = clamp((-vt / (1 + (rt * rt) / KK2)) * share, -mu * jn, mu * jn);
          const dvx = jn * nx + jt * tx, dvz = jn * nz + jt * tz, wvx = fx * this.v + this.slx + dvx, wvz = fz * this.v + this.slz + dvz, hard = Math.hypot(dvx, dvz);
          this.spin = clamp(this.spin + (jn * rn + jt * rt) / KK2, -(R.spinMax || 5), R.spinMax || 5); this.v = wvx * fx + wvz * fz; this.slx = wvx - this.v * fx; this.slz = wvz - this.v * fz;
          if (car && this.ctx.traffic.knock) { const k = (R.mass || 100) / mo; this.ctx.traffic.knock(car, -dvx * k, -dvz * k, { x: this.x, z: this.z, fx: mx, fz: mz, heavy: (R.mass || 100) > 600 }); } // a scooter or a motorbike goes over
          this.wreck(rx, rz, fx, fz, hard, -vn, dvx, dvz, car, thing, R); if (motor && hard > 3.5) this.hurtRide(Math.min(46, (hard - 3) * 1.45)); if (this.ctx.police && thing && hard > 4) this.ctx.police.crime(thing.crew ? 'copram' : 'ram'); if (this.ctx.life && hard > (R.car ? 13 : 9)) this.ctx.life.hurt((hard - (R.car ? 12 : 8)) * (R.car ? 1.5 : 3.2), this.x, this.z, 'crash');
          if (hard > 2.4) { this.hitDv = this.events.includes('crash') ? Math.max(this.hitDv, hard) : hard; this.events.push('crash'); } /* the hardest knock of this frame is the one that is heard */ this.bump = Math.max(this.bump || 0, clamp(hard / 7, 0.3, 1.8)); this.stun = Math.max(this.stun, clamp(hard / 22, 0, 0.9)); this.pitchV += clamp(-(dvx * fx + dvz * fz) * 0.02, -0.5, 0.5);
          if (car && hard > 1) car.v = Math.max(0, car.v - hard * (1 - share) * 0.6); // the one it ran into is slowed too
          if (two && hard > 1.5) { this.leanV += (dvx * Math.cos(this.h) + dvz * Math.sin(this.h) > 0 ? -1 : 1) * clamp(hard * 0.55, 0.8, 4.5); /* knocked over towards the side away from the blow: it rocks as far as its lowest parts allow and comes back up, it is never laid on the road */ if (hard > (R.fall || 4)) this.stun = Math.max(this.stun, 0.55); }
        } else
        if (into > 0) {
          if (into > 2.6 && dot < -0.72) { this.events.push('crash'); this.bump = 1; this.v = along - dir * Math.min(1.2, into * 0.2); } // square on: stopped and knocked back
          else { // otherwise it gives up the speed it had into the surface; a glancing hit also turns it to run along the surface (the faster, the harder), which leaves the rider free to steer out when slow
            if (dot > -0.72 && dot < 0) { let tx = mx - dot * nx, tz = mz - dot * nz; const tl = Math.hypot(tx, tz); if (tl > 0.05) { tx = (tx / tl) * dir; tz = (tz / tl) * dir; const want = Math.atan2(tx, -tz), dh = wrapPi(want - this.h), rate = sp * 0.9 * sdt; this.h = wrapPi(this.h + clamp(dh, -rate, rate)); } }
            const k = Math.min(1, (dot < -0.72 ? 14 : 0.6 - Math.min(0, dot) * 5) * sdt); this.v += (along - this.v) * k; if (into > 1.6 && !(this.touching > 0)) this.bump = Math.max(this.bump || 0, 0.4); } }
        else this.h = wrapPi(this.h + clamp(turn * 0.6, -0.08, 0.08));
        this.touching = 0.25; } else if (this.touching > 0) this.touching -= sdt; }
    const step = moved;
    // down on its side after a fall: it scrapes to a stop, lies there a moment, and is then stood up again
    if (this.down) { const d = this.down; d.t += dt; this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), 6.5 * dt); if (!d.up && d.t > 1.5 && Math.abs(this.v) < 0.3 && Math.hypot(this.slx, this.slz) < 0.3) d.up = true; if (d.up && Math.abs(this.lean) < 0.06) this.down = null; }
    // into the water: it drops onto the surface with a jolt, loses its way, fills and goes down; the ride then puts it back on the nearest road
    const GR = this.ctx.ground; if (!this.sink && GR.inWater && GR.inWater(this.x, this.z)) { this.sink = { t: 0, v: Math.abs(this.v) }; this.events.push('splash'); this.bump = 1.4; this.slx *= 0.3; this.slz *= 0.3; this.spin *= 0.3; }
    if (this.sink) { const s = this.sink; s.t += dt; this.v *= Math.exp(-(s.t < 0.3 ? 3.6 : 2.4) * dt); const afloat = WATER_Y - (R.car ? 0.3 : 0.5), under = WATER_Y - (R.car ? 1.6 : 2.1); this.y = s.t < 0.4 ? damp(this.y, afloat, 10, dt) : Math.max(under, this.y - (R.car ? 0.55 : 0.95) * dt * Math.min(1, s.t)); this.targetY = this.y; this.pitch = damp(this.pitch, R.car ? -0.16 : 0, 1.2, dt); this.bump = damp(this.bump, 0, 7, dt); if (s.t > 2.7 && !s.done) { s.done = true; if (this.onSunk) this.onSunk(); } }
    else { const sh = Math.sin(this.h), ch = Math.cos(this.h), F = this.ctx.fly, dF = F ? F.surface(this.x + sh * R.front, this.z - ch * R.front, this.y) : -1, dB = F && dF >= 0 ? F.surface(this.x - sh * R.front, this.z + ch * R.front, this.y) : -1;
      if (dF >= 0) { // on a flyover: it follows the deck under its two wheels, and tips with the slope
        const gy = dB >= 0 ? (dF + dB) / 2 : dF; this.targetY = gy; this.y = damp(this.y, gy, 30, dt); this.slope = damp(this.slope || 0, dB >= 0 ? Math.atan2(dF - dB, 2 * R.front) : 0, 12, dt); this.bump = damp(this.bump, 0, 7, dt); }
      else { const gy = this.ctx.ground.onRoad(this.x + sh * R.front, this.z - ch * R.front) ? 0 : KERB; if (Math.abs(gy - this.targetY) > 0.05 && Math.abs(this.v) > 0.8) { this.events.push(this.y - gy > 1.5 ? 'crash' : 'kerb'); this.bump = motor ? 0.6 : 1; this.v *= 0.94; } this.targetY = gy; this.y = this.y - gy > 0.6 ? Math.max(gy, this.y - Math.max(4, (this.y - gy) * 9) * dt) : damp(this.y, gy, 14, dt); this.slope = damp(this.slope || 0, 0, 10, dt); this.bump = damp(this.bump, 0, 7, dt); } }
    this.lookIdle += dt; if (this.lookIdle > 1.6 && !this.armed) { this.lookYaw = damp(this.lookYaw, 0, 2.2, dt); this.lookPitch = damp(this.lookPitch, 0, 2.2, dt); }
    this.wheelSpin += step / BG.WHEEL_R; this.roll += step;
    const g = this.group; g.position.set(this.x, this.y, this.z); g.rotation.set(this.slope || 0, -this.h, 0, 'YXZ');
    if (motor) { const mo = this.motor, two = !!R.leanMax; mo.root.rotation.z = two ? this.lean : 0; mo.root.position.y = two ? (R.tyreR || 0.06) * (1 - Math.cos(this.lean)) : 0; mo.pose(this.roll, this.delta, this.pitch, two ? 0 : -this.lean); return; }
    { const kmh = Math.round(Math.abs(this.v) * 3.6), key = kmh + (this.reversing ? 1000 : 0); if (key !== this.dispKey) { this.dispKey = key; this.model.drawSpeed(kmh, this.reversing); } }
    // the cranks turn only while pedalling; coasting, the feet settle level
    const tip = Math.abs(this.lean) > 0.16; if (thr && this.v > 0.25 && !tip) this.crank += (0.5 + 0.105 * this.v) * 6.2832 * dt; else if (tip) { const up = this.lean > 0 ? Math.PI : 0, lv = Math.round((this.crank - up) / 6.2832) * 6.2832 + up; this.crank = damp(this.crank, lv, 9, dt); /* leaning: the inside pedal is held at the top, as a rider does in a turn */ } else { const lv = Math.round((this.crank - 1.5708) / Math.PI) * Math.PI + 1.5708; this.crank = damp(this.crank, lv, 3.5, dt); }
    // pose the cycle and the rider
    // Stopped for a moment, the rider puts the left foot down; it is back on its pedal as the cycle pushes off. Pedalling hard from low speed rocks the
    // cycle from side to side under the rider. The head turns into a bend, stays nearer upright than the cycle, and looks about while waiting.
    this.stillT = Math.abs(this.v) < 0.3 && !thr && !this.down ? (this.stillT || 0) + dt : 0; const wait = this.stillT > 0.25;
    this.stand = damp(this.stand || 0, wait ? 1 : 0, wait ? 5 : 9, dt);
    this.rockA = damp(this.rockA || 0, thr && this.v > 0.25 && !tip ? clamp(1.15 - this.v / 8, 0.2, 1) : 0, 5, dt);
    this.headLook = damp(this.headLook || 0, this.stillT > 1.2 ? Math.sin((this.stillT - 1.2) * 0.75) * 0.6 : clamp((this.yawRate || 0) * 0.6, -0.5, 0.5), 3.5, dt);
    const m = this.model; m.root.rotation.z = this.lean + Math.sin(this.crank) * 0.028 * this.rockA;
    const sd = clamp(-this.delta, -BG.STEER_MAX, BG.STEER_MAX); this.steerAngle = sd; m.steer.rotation.y = sd; m.frontWheel.rotation.x = -this.wheelSpin; m.rearWheel.rotation.x = -this.wheelSpin; m.crank.rotation.x = -this.crank;
    m.pedals.forEach((p, i) => { const ph = this.crank + i * Math.PI; p.rotation.x = this.crank - (14 + 11 * Math.sin(ph - 2.3)) * 0.01745; });
    if (this.rider) { const A = this.ctx.guns && this.ctx.guns.pose.on && this.view === 'tpp' ? this.ctx.guns.pose : null; this.rider.update({ aim: A, crank: this.crank, steer: sd, look: A ? A.look : this.headLook, level: this.lean * 0.6, foot: this.stand, at: [this.x, this.y, this.z, Math.sin(this.h), -Math.cos(this.h)] }); }
  }
  // the camera: at the rider's eyes, or following a few metres behind and above
  applyCamera(cam, dt) {
    const sh = Math.sin(this.h), ch = Math.cos(this.h), R = this.ride, C = R.cam, motor = !!R.kind; let fov;
    if (R.heli) { fov = tallFov(heliCamera(this, cam, dt), cam.aspect); if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = damp(cam.fov, fov, 3, dt); cam.updateProjectionMatrix(); } return; }
    if (this.view === 'tpp') {
      // the chase camera swings round behind the cycle with a little lag; dragging orbits it, and it comes in closer rather than pass through a building
      if (this.camYaw === null) this.camYaw = this.h; { const e = wrapPi(this.h - this.camYaw); if (!R.foot) this.camYaw += e * Math.min(1, 3.4 * dt); else if (!this.armed && this.lookIdle > 1.2 && this.v > 1) this.camYaw += e * Math.min(1, 0.9 * dt) * Math.max(0, Math.cos(e)); }
      const yaw = this.camYaw + this.lookYaw, pitch = clamp(0.2 - this.lookPitch * 0.8, -0.12, 1.1), sy = Math.sin(yaw), cy = Math.cos(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), want = C.d + Math.max(0, this.v) * C.dv;
      const fx = this.x, fy = this.y + C.h, fz = this.z; let d = want; for (let i = 1; i <= 9; i++) { const t = (want * i) / 9; if (this.camBlocked(fx - sy * cp * t, fz + cy * cp * t, fy + sp * t)) { d = Math.max(C.min, (want * (i - 1)) / 9 - 0.25); break; } }
      this.camDist = d < this.camDist ? d : damp(this.camDist, d, 2.5, dt); d = this.camDist;
      cam.position.set(fx - sy * cp * d, Math.max(this.y + 0.35, fy + sp * d + 0.25), fz + cy * cp * d); cam.up.set(0, 1, 0); cam.lookAt(fx + sy * C.look, fy + 0.3, fz - cy * C.look); fov = C.fov + (motor ? Math.min(16, Math.max(0, this.v) * 0.22) : Math.min(9, Math.max(0, this.v) * 0.75));
      // a gun in hand: over the right shoulder, looking exactly where it is pointed
      if (this.gunK > 0) { const g = this.gunK * this.gunK * (3 - 2 * this.gunK), zm = this.gunZoom || 0, G = R.gunCam, el = clamp(this.lookPitch, -0.6, 0.62), ce = Math.cos(el), dx = sy * ce, dy = Math.sin(el), dz = -cy * ce; this.gunQ = this.gunQ || cam.quaternion.clone(); this.gunQ.copy(cam.quaternion); const px = cam.position.x, py = cam.position.y, pz = cam.position.z; let off = G[1], q = G[0] * (1 - 0.38 * zm); const qy = this.y + G[2]; while (off > 0.1 && this.camBlocked(this.x + cy * off, this.z + sy * off, qy)) off -= 0.15; const cx = this.x + cy * off, cz = this.z + sy * off; for (let i = 1; i <= 8; i++) { const t = (q * i) / 8; if (this.camBlocked(cx - dx * t, cz - dz * t, qy - dy * t)) { q = Math.max(0.5, (q * (i - 1)) / 8 - 0.2); break; } }
        cam.position.set(cx - dx * q, Math.max(this.y + 0.3, qy - dy * q), cz - dz * q); cam.lookAt(cam.position.x + dx, cam.position.y + dy, cam.position.z + dz); if (g < 1) { cam.position.set(px + (cam.position.x - px) * g, py + (cam.position.y - py) * g, pz + (cam.position.z - pz) * g); cam.quaternion.slerpQuaternions(this.gunQ, cam.quaternion.clone(), g); } fov += (56 - (this.zoomBy || 18) * zm - fov) * g; }
      if (this.camOff) { const o = this.camOff; o[3] = Math.max(0, o[3] - dt / 0.45); const e = o[3] * o[3] * (3 - 2 * o[3]); cam.position.x += o[0] * e; cam.position.y += o[1] * e; cam.position.z += o[2] * e; if (!o[3]) this.camOff = null; }
    } else { this.camOff = null;
      const tl = motor ? 0 : (this.turnLook = damp(this.turnLook || 0, this.v > 1 ? clamp((this.yawRate || 0) * 0.14, -0.1, 0.1) : 0, 4, dt)) /* the eyes lead a little into a bend */, rk = motor ? 0 : this.rockA || 0, bob = (motor ? 0 : Math.sin(this.dist * 2.1) * 0.004 * Math.min(1, this.v / 3) + Math.sin(this.crank * 2) * 0.007 * rk) + this.bump * 0.03 * Math.sin(this.ctx.state.t * 40), e = this.eye, cl = Math.cos(this.lean), sl = Math.sin(this.lean), ey = e[1] * cl + e[0] * sl, ex = e[0] * cl - e[1] * sl + Math.sin(this.crank) * 0.012 * rk, ez = e[2];
      cam.position.set(this.x + ex * ch - ez * sh, this.y + ey + bob, this.z + ex * sh + ez * ch); cam.rotation.set(R.pitch + this.lookPitch + (this.slope || 0) * Math.cos(this.lookYaw), -this.h - this.lookYaw - tl, this.lean * (motor && !R.leanMax ? 1 : 0.55), 'YXZ'); fov = R.fov + (motor ? Math.min(14, Math.max(0, this.v) * 0.19) : Math.min(8, this.v * 0.7));
    }
    fov = tallFov(fov, cam.aspect);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = damp(cam.fov, fov, 3, dt); cam.updateProjectionMatrix(); }
  }
}
