import { THREE, Grid, hash, clamp, damp, run } from './core.js';
import { buildVehicleGeometry, createVehicleMaterials } from './vehicles.js';
import { makeSolid, reach } from './physics.js';
import { makeTopple, lieTable } from './topple.js';
import { patchDents, addDent } from './dents.js';
import { makeBody } from './wreck.js';

// Traffic keeps left, as in India. Vehicles near the rider are simulated on the road graph;
// parked ones are placed once along the kerbs and drawn when close.
export const KIND = {
  hatch: { cap: 80, speed: 9.5, colors: [0xf2f2f0, 0xf2f2f0, 0xc9cccf, 0x8d9196, 0x24262a, 0x9a1f1f, 0x2a4f86, 0xb9a98a, 0x5e6a70] },
  sedan: { cap: 50, speed: 10, colors: [0xf2f2f0, 0xc9cccf, 0x8d9196, 0x1b1c1f, 0x2b3a55, 0x6e1c1c, 0xb7b09d] },
  suv: { cap: 50, speed: 10, colors: [0xf2f2f0, 0x1b1c1f, 0x8d9196, 0x4a4f55, 0x7a1e1e, 0x2f4a3a, 0xc9cccf] },
  auto: { cap: 70, speed: 7.8, colors: [0x1f6a2e, 0x216f31, 0x1b5f2a] },
  bus: { cap: 12, speed: 7.5, colors: [0x2f5fa8, 0x2f8a57, 0xa33a2a, 0xdedcd4] },
  scooter: { cap: 150, speed: 8.8, colors: [0xf0f0ee, 0x1c1d20, 0x8d9196, 0x9c1f24, 0x1f6f7a, 0x2d4f8f, 0xc9a227, 0x5a2d82] },
  motorbike: { cap: 110, speed: 9.6, colors: [0x1c1d20, 0x1c1d20, 0x8c1d1d, 0x22407a, 0x8d9196, 0xd9d9d6] },
  tempo: { cap: 16, speed: 7.6, colors: [0xf0f0ee, 0xd8b21c, 0xe9e6dc, 0x3f6fae] },
  // more of them (src/vehicles_more.js): two sports cars, a crossover, an old saloon, a people carrier, a big saloon, the police jeep and three two-wheelers
  wedge: { cap: 6, speed: 15, colors: [0xe0a800, 0xc8460a, 0xf0f0ee, 0x14151a, 0x5c9a1c] },
  gt: { cap: 6, speed: 14, colors: [0x0f3d2e, 0x10131a, 0x8d9196, 0x6a0f16, 0x1c2f5c] },
  razor: { cap: 4, speed: 15, colors: [0x174a58, 0x1f5f6e, 0x33414a, 0xe9e9e6] },
  track: { cap: 4, speed: 15, colors: [0x2a2c30, 0x1a1b1e, 0x4a4d52, 0xd8d8d4] },
  hyper: { cap: 4, speed: 15, colors: [0xa8120f, 0xc21a12, 0x0e3f9a, 0xd89a08] },
  muscle: { cap: 4, speed: 14, colors: [0x5a5d62, 0x3a3d42, 0x14151a, 0x1d3f8a, 0x8a1a14] },
  crossover: { cap: 40, speed: 10.5, colors: [0xb5471b, 0xf2f2f0, 0x8d9196, 0x22407a, 0x9a1f1f, 0x1c1d20] },
  classic: { cap: 16, speed: 8, colors: [0x9fb4a8, 0xe9e2cc, 0xf0f0ee, 0x1c1d20, 0x5b7f9e, 0x7a2a22] },
  mpv: { cap: 30, speed: 10, colors: [0xf2f2f0, 0xf2f2f0, 0xc9cccf, 0x8d9196, 0x5a4a3c] },
  luxury: { cap: 14, speed: 12, colors: [0x10131a, 0x1c1d20, 0xf0f0ee, 0x8d9196, 0x3a1418] },
  police: { cap: 10, speed: 11, colors: [0xf4f4f2] },
  sportbike: { cap: 30, speed: 14, colors: [0x0c3fa8, 0xa81414, 0x14151a, 0x2f7a1f, 0xe8e8e4] },
  commuter: { cap: 90, speed: 9.2, colors: [0x14151a, 0x14151a, 0x8c1d1d, 0x22407a, 0x5a5d62] },
  escooter: { cap: 80, speed: 8.5, colors: [0xe8e8e4, 0x14151a, 0x8d9196, 0x3f8f8a, 0xc9502a, 0x2d4f8f] },
};
export const TWO = new Set(['scooter', 'motorbike', 'sportbike', 'commuter', 'escooter']);
const oneOf = (h, list) => { let a = 0; for (const [k, p] of list) { a += p; if (h < a) return k; } return list[0][0]; };
const PARK2 = [['scooter', 0.34], ['commuter', 0.22], ['motorbike', 0.22], ['escooter', 0.18], ['sportbike', 0.04]], PARK4 = [['hatch', 0.336], ['crossover', 0.16], ['sedan', 0.12], ['suv', 0.1], ['mpv', 0.09], ['classic', 0.05], ['luxury', 0.03], ['gt', 0.008], ['wedge', 0.007], ['auto', 0.055], ['tempo', 0.02], ['razor', 0.006], ['track', 0.006], ['hyper', 0.006], ['muscle', 0.006]];
const MOVING = [['scooter', 0.17], ['motorbike', 0.12], ['commuter', 0.09], ['escooter', 0.07], ['sportbike', 0.02], ['auto', 0.17], ['hatch', 0.064], ['crossover', 0.06], ['sedan', 0.045], ['suv', 0.05], ['mpv', 0.035], ['classic', 0.015], ['luxury', 0.012], ['gt', 0.005], ['wedge', 0.003], ['bus', 0.035], ['tempo', 0.02], ['razor', 0.004], ['track', 0.004], ['hyper', 0.004], ['muscle', 0.004]];
const pickKind = (h) => { let a = 0; for (const [k, p] of MOVING) { a += p; if (h < a) return k; } return 'hatch'; };

// Who sits where on a moving vehicle. The people themselves are the footpath's scanned models in seated clips
// (src/people.js, pipeline/people/seated.mjs): this only lists them, every frame, through people.riders.
// o: offset from the vehicle's seat anchor (x to its left, y up, z forwards); pose: a clip fitted to that seat;
// p: how often the seat is taken; helmet: how often its occupant wears one; far: drawn coarse from close up.
// r: how far away they are still drawn; open: they sit in the open air, so also on the coarse far shape of the vehicle.
const SHADOW = 1, INSIDE = 2;
const SEATS = {
  scooter: { r: 130, open: true, list: [{ pose: 'scooter', helmet: 1, flags: SHADOW }, { o: [0, 0.022, -0.32], pose: 'pillion_s', p: 0.26, helmet: 0.5, flags: SHADOW }] },
  motorbike: { r: 130, open: true, list: [{ pose: 'moto', helmet: 1, flags: SHADOW }, { o: [0, 0.023, -0.38], pose: 'pillion', p: 0.24, helmet: 0.5, flags: SHADOW }] },
  auto: { r: 80, list: [{ pose: 'autodrv' }, { o: [0.27, 0.01, -0.94], pose: 'autopass', p: 0.55 }, { o: [-0.27, 0.01, -0.94], pose: 'autopass', p: 0.3 }] },
  hatch: { r: 50, list: [{ pose: 'drive', flags: INSIDE }] },
  sedan: { r: 50, list: [{ o: [0, -0.04, 0], pose: 'drive', flags: INSIDE }] }, // lower roof: the driver sits deeper
  suv: { r: 50, list: [{ pose: 'drive_suv', flags: INSIDE }] },
  tempo: { r: 55, list: [{ pose: 'drive_tempo', flags: INSIDE }] },
  bus: { r: 60, list: [{ pose: 'drive_bus', flags: INSIDE }] },
  wedge: { r: 45, list: [{ pose: 'drive', flags: INSIDE }] },
  gt: { r: 45, list: [{ pose: 'drive', flags: INSIDE }] },
  crossover: { r: 50, list: [{ pose: 'drive_suv', flags: INSIDE }] },
  classic: { r: 50, list: [{ pose: 'drive', flags: INSIDE }] },
  mpv: { r: 50, list: [{ pose: 'drive_suv', flags: INSIDE }] },
  luxury: { r: 50, list: [{ pose: 'drive', flags: INSIDE }] },
  police: { r: 60, list: [{ pose: 'drive_suv', flags: INSIDE, av: 1 }, { o: [0.74, 0, -0.02], pose: 'sit', flags: INSIDE, av: 1 }] }, // two officers
};
SEATS.sportbike = SEATS.commuter = SEATS.motorbike; SEATS.escooter = SEATS.scooter; SEATS.razor = SEATS.track = SEATS.hyper = SEATS.wedge; SEATS.muscle = SEATS.gt;
// the bus's double seats: rows 0.8 m apart either side of the aisle, none beside the middle door (see buildBus in vehicles.js)
for (let z = -5.1; z < 3.9; z += 0.8) for (const sd of [1, -1]) { if (sd > 0 && z > -1.7 && z < 0.25) continue; for (const dx of [0.2, -0.2]) SEATS.bus.list.push({ o: [sd * (0.74 + dx) + 0.72, -0.055, z + 0.165 - 4.55], pose: 'sit', p: 0.2, flags: INSIDE, far: true }); }

export function buildTraffic({ scene, roads, ground, city, W }) {
  // The road graph grows and shrinks with the city: roads arrive and leave tile by tile (addRoads / removeRoads below).
  let edges = []; const byRoad = new Map(), nodes = new Map(), nkey = (x, z) => Math.round(x * 100) + ',' + Math.round(z * 100);
  const node = (x, z) => { const k = nkey(x, z); let n = nodes.get(k); if (!n) nodes.set(k, (n = { k, x, z, out: [], ins: [], inside: [], t0: -1e9, want: -1e9, wantE: null, jn: false, rad: 0, tee: null, teeRad: 0 })); return n; };
  // Materials come with the models (see createVehicleMaterials). Three levels of detail per kind:
  // near (every part, within about 20 m of the eye), mid (reduced, to about 70 m) and far (one coarse
  // mesh). Each level is its own set of instanced meshes, filled every frame by distance.
  // Shadows are drawn from separate casters so the detailed meshes are never drawn twice: the
  // reduced shape for near vehicles, the coarse one for the rest. A caster has no instances
  // during the picture pass (so it costs no draw call) and gets them just for the shadow pass.
  const VM = createVehicleMaterials(); for (const k of ['paint', 'trim', 'glass', 'chrome', 'lights', 'interior', 'plate']) patchDents(VM[k], k); const casterMat = new THREE.MeshBasicMaterial();
  const NEAR_IN = 18, NEAR_OUT = 22, MID_IN = 68, MID_OUT = 78, SHADOW_R = 125;
  const NEAR_CAP = { hatch: 14, sedan: 10, suv: 10, auto: 14, bus: 4, scooter: 40, motorbike: 40, tempo: 6, wedge: 3, gt: 3, crossover: 10, classic: 6, mpv: 8, luxury: 5, police: 6, sportbike: 12, commuter: 30, escooter: 26, razor: 3, track: 3, hyper: 3, muscle: 3 };
  const group = new THREE.Group(); scene.add(group); const pools = {};
  const mk = (geo, mat, cap, colored, shadow = true) => { const im = new THREE.InstancedMesh(geo, mat, cap); im.count = 0; im.frustumCulled = false; im.castShadow = shadow; im.receiveShadow = true; if (colored) { im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); } group.add(im); return im; };
  const caster = (geo, cap) => { const im = new THREE.InstancedMesh(geo, casterMat, cap); im.count = 0; im.frustumCulled = false; im.castShadow = true; im.userData.n = 0; im.onBeforeShadow = function () { this.count = this.userData.n; }; im.onAfterShadow = function () { this.count = 0; }; group.add(im); return im; };
  const outline = (g) => { const arr = ['paint', 'trim', 'glass'].map((k) => g[k].attributes.position.array); const pos = new Float32Array(arr.reduce((a, b) => a + b.length, 0)); let o = 0; for (const a of arr) { pos.set(a, o); o += a.length; } const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); return out; };
  const dentA = (cap) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const level = (g, names, cap) => { const meshes = []; let paint = null; const can = !names.includes('far'), dA = can ? dentA(cap) : null, dB = can ? dentA(cap) : null, bu = can ? new THREE.InstancedBufferAttribute(new Float32Array(cap), 1) : null; for (const name of names) { const geo = g[name]; if (!geo || !geo.attributes.position.count) continue; if (can) { geo.setAttribute('aDentA', dA); geo.setAttribute('aDentB', dB); geo.setAttribute('aBurn', bu); } const im = mk(geo, VM[name], cap, name === 'paint' || name === 'far', false); if (name === 'glass') im.renderOrder = 2; if (im.instanceColor) paint = im; meshes.push(im); } return { n: 0, cap, meshes, paint, dA, dB, bu, bn: 0, dn: false, dnow: false }; };
  for (const [kind, def] of Object.entries(KIND)) { const g0 = buildVehicleGeometry(kind, 0), g1 = buildVehicleGeometry(kind, 1), g2 = buildVehicleGeometry(kind, 2), nc = NEAR_CAP[kind];
    pools[kind] = { def, g: g0, halfL: g0.length / 2, halfW: g0.width / 2, lv: [level(g0, ['paint', 'trim', 'glass', 'chrome', 'lights', 'interior', 'plate'], nc), level(g1, ['paint', 'trim', 'glass', 'lights'], def.cap), level(g2, ['far'], def.cap)], shNear: { n: 0, cap: nc, im: caster(outline(g1), nc) }, shFar: { n: 0, cap: def.cap, im: caster(g2.far, def.cap) } }; }
  // The riders list belongs to the people (W.people, built after the traffic): looked up when first needed, or handed in with setPeople.
  const lies = {}; for (const k of TWO) { const g = buildVehicleGeometry(k, 1); lies[k] = lieTable([g.paint, g.trim]); }
  let peopleRef = null, nRiders = 0; const riderList = () => { const p = peopleRef || (W && W.people) || null; return p && p.riders ? p.riders : null; };
  const Sv = new THREE.Vector3();
  // who sits on a two-wheeler and where, for the moment they come off it: the same people seatPeople() draws
  const sitting = (o) => { const S = SEATS[o.kind], an = pools[o.kind].g.anchors.seat, out = [], sa = Math.sin(o.a), ca = Math.cos(o.a); for (let i = 0; i < S.list.length; i++) { const st = S.list[i], sd = o.who * 64 + i; if ((st.p !== undefined && hash(sd * 5 + 11) >= st.p) || (o.out && o.out[sd])) continue; const of = st.o || [0, 0, 0], lz = an[2] + of[2], lx = an[0] + of[0];
    out.push({ x: o.x + sa * lz + ca * lx, z: o.z + ca * lz - sa * lx, y: o.y || 0, pose: st.pose, seed: sd, sy: an[1] + of[1], helmet: st.helmet && hash(sd * 7 + 3) < st.helmet ? 1 : 0, back: i > 0 }); } return out; };
  // everyone on the vehicle whose matrix is in M: the same people every frame, from the vehicle's own number
  const seatPeople = (rd, kind, a, lean, d, o) => { const S = SEATS[kind]; if (!S || d > S.r) return; const an = pools[kind].g.anchors.seat; if (!S.open && o.lod === 2) return; // the coarse far shape is not see-through
    for (let i = 0; i < S.list.length; i++) { const st = S.list[i], sd = o.who * 64 + i; if ((st.p !== undefined && hash(sd * 5 + 11) >= st.p) || (o.out && o.out[sd])) continue; const of = st.o, gone = o.deadS && o.deadS[sd];
      Sv.set(an[0] + (of ? of[0] : 0), an[1] + (of ? of[1] : 0), an[2] + (of ? of[2] : 0)).applyMatrix4(M);
      rd.add(Sv.x + orgX, Sv.y, Sv.z + orgZ /* M is counted from the group's own place near the rider, the list from the map's middle */, gone ? a + 0.25 : a, gone ? lean - 0.5 : lean, st.pose, sd, st.far ? d + 24 : d, st.helmet && hash(sd * 7 + 3) < st.helmet ? 1 : 0, st.flags || 0, st.av ? rd.uniform : -1, st.av ? -1 : -2); nRiders++; } };

  // ---------- parked vehicles, decided once ----------
  // A street gives up a strip by the kerb to parked vehicles only where the traffic still has room beside it: both
  // kerbs on a wide street, one on a middling one, none on a narrow one. Each vehicle is then tested against the
  // buildings, tree trunks, street furniture and the vehicles already placed, and left out if it would touch any.
  const solid = makeSolid(W), STRIP = 2.05; const parked = new Grid(64); let placed = null, park = null; const P = {}; let nParked = 0; const parkStats = { tried: 0, inWall: 0, onAnother: 0 };
  const apart = (a, b) => { // two rectangles: is there a line between them?
    for (const q of [a, b]) for (let k = 0; k < 2; k++) { const ang = q.a + k * Math.PI / 2, dx = Math.sin(ang), dz = Math.cos(ang); const d = Math.abs((b.x - a.x) * dx + (b.z - a.z) * dz); if (d > reach(a.a, a.hl, a.hw, dx, dz) + reach(b.a, b.hl, b.hw, dx, dz) + 0.06) return true; } return false; };
  const parkOne = (kind, x, z, ang, col, lean, row) => { const pl = pools[kind], it = { kind, x, z, a: ang, c: col, lean, hl: pl.halfL, hw: pl.halfW, row }; parkStats.tried++;
    if (!solid.boxFree(x, z, ang, it.hl, it.hw)) { parkStats.inWall++; return null; }
    for (const o of placed.near(x, z, 7)) if (o.row !== row && !apart(it, o)) { parkStats.onAnother++; return null; }
    parked.add(it, x, z, x, z); placed.add(it, x, z, x, z); nParked++; return it; };
  // one tile's kerbs: list = the tile's roads, inside(x, z) = is this spot in the tile itself. Run it once the tile's buildings,
  // trees and street furniture are there (they decide where a vehicle fits). Returns what it parked, for unpark() later.
  function* parkSteps(list, inside = null) { const mine = []; placed = new Grid(8); park = (kind, x, z, ang, col, lean, row) => { if (inside && !inside(x, z)) return; if (roads.decks && roads.decks.covers(x, z, 0.4, 0.3)) return; /* not on a flyover, nor under one */ const it = parkOne(kind, x, z, ang, col, lean, row); if (it) mine.push(it); };
  for (const r of list) { yield 'k1'; if (r.pkL === undefined) { r.pkL = 0; r.pkR = 0; } if (!(r.k === 2 || r.k === 3 || r.sett) || r.len < 25 || r.w < 5) continue; const need = r.ow ? 2.4 : 3.9, both = r.w - STRIP * 2 >= need, one = r.w - STRIP >= need; if (!one) continue;
      const sides = both ? [1, -1] : [hash(r.i * 17 + 5) < 0.5 ? 1 : -1]; for (const sd of sides) { if (sd > 0) r.pkL = STRIP; else r.pkR = STRIP; }
      const jd = []; for (let i = 0; i < r.j.length; i += 2) jd.push(r.cum[r.j[i]], r.j[i + 1] + 4); const clear = (s) => { for (let i = 0; i < jd.length; i += 2) if (Math.abs(s - jd[i]) < jd[i + 1]) return false; return s > 4 && s < r.len - 4; };
      for (const side of sides) { let s = 6 + hash(r.i * 11 + side) * 20; let n = 0; while (s < r.len - 6) { const hv = hash(r.i * 131 + Math.floor(s) * 7 + side * 3); const two = hv < 0.6, row = r.i * 4000 + (side > 0 ? 2000 : 0) + n;
        if (two) { const cnt = 2 + Math.floor(hash(r.i + s * 3) * 6); for (let c = 0; c < cnt; c++) { const ss = s + c * 0.78; if (!clear(ss)) continue; roads.at(r, ss, side * (r.w / 2 - 1.02), P); const kind = oneOf(hash(r.i * 7 + c + s), PARK2); const ang = Math.atan2(P.dx, P.dz) + side * 1.15 + (hash(c + s) - 0.5) * 0.25; park(kind, P.x, P.z, ang, KIND[kind].colors[Math.floor(hash(r.i + c * 13 + s) * KIND[kind].colors.length)], -0.16, row); } s += cnt * 0.78 + 5 + hash(s) * 22; }
        else { if (clear(s) && clear(s + 4)) { const kind = oneOf((hv - 0.6) / 0.4, PARK4); roads.at(r, s + 2, side * (r.w / 2 - 1.0), P); park(kind, P.x, P.z, Math.atan2(P.dx, P.dz) + (side < 0 ? Math.PI : 0), KIND[kind].colors[Math.floor(hash(r.i * 5 + s) * KIND[kind].colors.length)], 0, row); } s += 6 + hash(s * 3 + r.i) * 26; }
        if (++n > 400) break; } } }
    placed = null; return mine; }
  function unpark(mine) { const gone = new Set(mine); for (const it of mine) if (it.fall) { topple.clear(it); topple.down.splice(topple.down.indexOf(it), 1); } for (const it of mine) parked.remove(it, it.x, it.z, it.x, it.z); nParked -= mine.length; nearParked = nearParked.filter((p) => !gone.has(p)); }
  // roads that have just arrived become stretches of the graph; a road that has not been here before has no parked strips yet
  function addRoads(fresh) { const touched = new Set();
    for (const r of fresh) { if (r.pkL === undefined) { r.pkL = 0; r.pkR = 0; } if (r.k > 3 || r.len < 4 || byRoad.has(r)) continue; const n = r.p.length / 2, a = node(r.p[0], r.p[1]), b = node(r.p[n * 2 - 2], r.p[n * 2 - 1]);
      const lanes = r.ow ? Math.max(1, Math.min(3, r.lanes || Math.round(r.w / 3.4))) : 1; const fwd = { r, dir: 1, from: a, to: b, lanes, cars: [] }; a.out.push(fwd); b.ins.push(fwd); edges.push(fwd); const l = [fwd];
      if (!r.ow) { const back = { r, dir: -1, from: b, to: a, lanes, cars: [] }; b.out.push(back); a.ins.push(back); edges.push(back); fwd.twin = back; back.twin = fwd; l.push(back); } byRoad.set(r, l); touched.add(a); touched.add(b); }
    return touched; }
  function removeRoads(gone) { let any = false;
    for (const r of gone) { const l = byRoad.get(r); if (!l) continue; any = true; byRoad.delete(r); for (const e of l) { for (const c of e.cars.slice()) drop(c); e.dead = true; let i = e.from.out.indexOf(e); if (i >= 0) e.from.out.splice(i, 1); i = e.to.ins.indexOf(e); if (i >= 0) e.to.ins.splice(i, 1); } for (const e of l) for (const n of [e.from, e.to]) if (!n.out.length && !n.ins.length) nodes.delete(n.k); }
    if (!any) return; edges = edges.filter((e) => !e.dead); for (const c of cars) if (c.next && c.next.dead) c.next = undefined;
    for (const n of nodes.values()) if ((n.tee && n.tee.some((t) => t.e.dead)) || n.dirty) fixNode(n); for (const r of gone) { const n = r.p.length / 2; for (const q of [nodes.get(nkey(r.p[0], r.p[1])), nodes.get(nkey(r.p[n * 2 - 2], r.p[n * 2 - 1]))]) if (q) fixNode(q); } }
  // after a tile has come: its junctions are worked out again (a road that was only half known may now meet others), and
  // every stretch in it is asked again whether its lane is clear of buildings, now that the buildings are there
  function* settleSteps(list, rect, touched = null) { let i = 0; for (const r of list) { const l = byRoad.get(r); if (l) for (const e of l) e.ok = undefined; }
    for (const n of nodes.values()) { if ((i++ & 63) === 0) yield 'k2'; if ((touched && touched.has(n)) || !rect || (n.x > rect.x0 - 70 && n.x < rect.x1 + 70 && n.z > rect.z0 - 70 && n.z < rect.z1 + 70)) fixNode(n); } }

  // ---------- moving vehicles ----------
  const cars = []; const MAXN = 118; let spawnT = 0, seed = 1; const events = []; const topple = makeTopple({ solid, lies, seats: sitting, events, W }); const active = []; const tmp = [], tmpP = [];
  // where a vehicle is on its stretch: on the left of what the parked strips leave of the street
  const posOn = (e, s, lane, out) => { const r = e.r, U = r.w - r.pkL - r.pkR, c0 = (r.pkR - r.pkL) / 2;
    if (r.ow) { const L = Math.max(1, Math.min(e.lanes, Math.floor(U / 2.7))); out.lat = (U * (Math.min(lane, L - 1) + 0.5)) / L; roads.at(r, s, r.w / 2 - r.pkL - out.lat, out); return out; }
    const room = Math.max(0, U / 4 - 0.5), off = U / 4 + clamp(lane, -room, room); out.lat = off; if (e.dir > 0) roads.at(r, s, c0 + off, out); else { roads.at(r, r.len - s, c0 - off, out); out.dx = -out.dx; out.dz = -out.dz; out.sl = -out.sl; } return out; };
  // a stretch is driven only if its lane does not run through a building (the map has a few that overhang the street)
  const laneOk = (e) => { if (e.ok === undefined) { let bad = 0, n = 0; for (let q = 2; q < e.r.len; q += 5) { posOn(e, q, 0, P); n++; if (solid.inBuilding(P.x, P.z)) bad++; else if (!e.r.h && roads.decks && roads.decks.inside(P.x, P.z, 0, 0.6) > 0.6) bad += 2; /* nor through the side of a ramp or a pillar */ } e.ok = bad <= (n > 12 ? 1 : 0); if (!e.ok) badLanes++; } return e.ok; }; let badLanes = 0;
  // real junctions (three or more streets meet): one stream at a time goes through, the rest wait at a line drawn clear of the cross street
  let nTee = 0; const fixNode = (n) => { const rs = new Set(); let rad = 0; for (const e of n.out) { rs.add(e.r); rad = Math.max(rad, e.r.w / 2); } for (const e of n.ins) { rs.add(e.r); rad = Math.max(rad, e.r.w / 2); } n.jn = rs.size >= 3; n.rad = Math.min(9, rad); if (n.tee) nTee--; n.tee = null; n.dirty = false;
    // a street that ends on the side of another (the other is not cut there): its traffic joins that road part-way along, after giving way
    const hit = roads.nearest(n.x, n.z, 1.5, (r) => r.k <= 3 && r.len >= 4 && !rs.has(r)); if (!hit) return; const r = hit.r, i = hit.s / 2, at = r.cum[i] + hit.t * (r.cum[i + 1] - r.cum[i]); if (at < 6 || at > r.len - 6) return;
    n.tee = (byRoad.get(r) || []).map((e) => ({ e, s0: e.dir > 0 ? at : r.len - at })); n.teeRad = r.w / 2; if (n.tee.length) nTee++; else n.tee = null; };
  const pickNext = (c, e) => { const n = e.to, outs = n.out.filter((o) => o !== e.twin && o.r.k <= 3 && laneOk(o)); let k = outs.length; if (n.tee) for (const t of n.tee) if (laneOk(t.e)) k++; if (!k) { c.nextS0 = 0; return e.twin && laneOk(e.twin) ? e.twin : null; }
    let i = Math.floor(hash(seed++) * k); if (i < outs.length) { c.nextS0 = 0; return outs[i]; } i -= outs.length; for (const t of n.tee) if (laneOk(t.e) && i-- === 0) { c.nextS0 = t.s0; return t.e; } c.nextS0 = 0; return null; };
  let now = 0; const letGo = (c, i) => { const q = c.cl[i].nd, j = q.inside.indexOf(c); if (j >= 0) q.inside.splice(j, 1); c.cl.splice(i, 1); }, holds = (c, n) => { if (c.cl) for (const q of c.cl) if (q.nd === n) return true; return false; };
  function spawn(bike, cam) { const cand = roads.grid.near(bike.x, bike.z, 185, tmp); if (!cand.length) return; const own = roads.nearest(bike.x, bike.z, 30, (r) => r.k <= 3); const ownName = own && own.r && own.r.name; const same = ownName ? cand.filter((c) => c.r.name === ownName) : []; for (let tries = 0; tries < 24; tries++) { const it = same.length && hash(seed++) < 0.5 ? same[Math.floor(hash(seed++) * same.length)] : cand[Math.floor(hash(seed++) * cand.length)]; const rk = it.r.k; if (rk > 3 || hash(seed++) > (rk <= 1 ? 1 : rk === 2 ? 0.6 : 0.14)) continue; const es = byRoad.get(it.r); if (!es) continue; const e = es[Math.floor(hash(seed++) * es.length)]; if (!laneOk(e)) continue; const s = hash(seed++) * e.r.len; const kind = pickKind(hash(seed++)); const two = TWO.has(kind); const lane = e.r.ow ? Math.floor(hash(seed++) * e.lanes) : two ? (hash(seed++) - 0.3) * 1.4 : 0; posOn(e, s, lane, P);
      const d = Math.hypot(P.x - bike.x, P.z - bike.z); if (d < 48 || d > 240) continue; if ((e.to.jn && e.r.len - s < e.to.rad + 12) || (e.from.jn && s < e.from.rad + 8)) continue; if (e.cars.some((c) => Math.abs(c.s - s) < 12) || cars.some((c) => Math.abs(c.x - P.x) < 9 && Math.abs(c.z - P.z) < 9)) continue; if (e.r.k >= 3 && kind === 'bus') continue;
      const def = KIND[kind]; const c = { kind, e, s, lane, v: def.speed * 0.6, vmax: def.speed * (0.82 + hash(seed++) * 0.36) * (e.r.k >= 3 ? 0.72 : 1), x: P.x, z: P.z, y: P.y || 0, pitch: P.sl ? Math.atan(P.sl) : 0, lat: P.lat, latE: P.lat, a: Math.atan2(P.dx, P.dz), col: new THREE.Color(def.colors[Math.floor(hash(seed++) * def.colors.length)]), who: Math.floor(hash(seed++) * 1e6), honk: 2 + hash(seed++) * 8, halfL: pools[kind].halfL, halfW: pools[kind].halfW, wob: hash(seed++) * 6 }; cars.push(c); e.cars.push(c); return; } }
  const laneOn = (c, next) => next.r.ow ? Math.min(Math.floor(Math.abs(c.lane)), next.lanes - 1) : (TWO.has(c.kind) ? c.lane : 0); // the lane a vehicle takes when it turns into a stretch
  function drop(c) { if (c.fall) topple.clear(c); if (c.cl) for (let k = c.cl.length - 1; k >= 0; k--) letGo(c, k); const i = c.e.cars.indexOf(c); if (i >= 0) c.e.cars.splice(i, 1); const j = cars.indexOf(c); if (j >= 0) cars.splice(j, 1); }

  const M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), Ql = new THREE.Quaternion(), Ps = new THREE.Vector3(), One = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), fw = new THREE.Vector3(0, 0, 1), rt = new THREE.Vector3(1, 0, 0), colr = new THREE.Color(); let parkT = 0, nearParked = [];
  let eyeX = 0, eyeZ = 0, orgX = 0, orgZ = 0; // org: where the vehicles are counted from this frame, a spot near the eye (see Geo.build in core.js for why)
  // o keeps the level a vehicle was last drawn at, so it does not flicker at a boundary
  // a flat tyre: that corner comes down onto its rim (o.flat: 0 or 1 for each wheel, in the model's order). Turns Qt, gives how much lower it stands
  const sag = (o, W2) => { let L = 0, R = 0, F = 0, B = 0, tk = 0, wb = 0; for (let i = 0; i < W2.length; i++) { const w = W2[i], d = (o.flat[i] || 0) * w.radius * 0.2; tk = Math.max(tk, Math.abs(w.x) * 2); wb = Math.max(wb, Math.abs(w.z) * 2); if (w.x > 0.1) L = Math.max(L, d); else if (w.x < -0.1) R = Math.max(R, d); if (w.z > 0) F = Math.max(F, d); else B = Math.max(B, d); } if (tk > 0.5) Qt.multiply(Ql.setFromAxisAngle(fw, (0.6 * (R - L)) / tk)); Qt.multiply(Ql.setFromAxisAngle(rt, (0.6 * (F - B)) / (wb || 1.3))); return tk > 0.5 ? -0.27 * (L + R + F + B) * 0.9 : -0.45 * (F + B); };
  const put = (kind, x, y, z, a, lean, col, rd, o) => { const p = pools[kind]; const d = Math.hypot(x - eyeX, z - eyeZ); let lv = o.lod;
    if (lv === undefined) lv = d < NEAR_IN ? 0 : d < MID_IN ? 1 : 2; else if (lv === 0) { if (d > NEAR_OUT) lv = d > MID_OUT ? 2 : 1; } else if (lv === 1) { if (d < NEAR_IN) lv = 0; else if (d > MID_OUT) lv = 2; } else if (d < MID_IN) lv = d < NEAR_IN ? 0 : 1;
    o.lod = lv; let set = p.lv[lv]; if (set.n >= set.cap) { if (lv !== 0) return; lv = 1; set = p.lv[1]; if (set.n >= set.cap) return; }
    if (o.body) { const b = o.body; Qt.copy(b.q); Ps.set(0, -b.hh, 0).applyQuaternion(Qt).add(b.p); M.compose(Ps.set(Ps.x - orgX, Ps.y, Ps.z - orgZ), Qt, One); } else { Qt.setFromAxisAngle(up, a); if (o.flat) y += sag(o, p.g.wheels); if (o.pitch) { Ql.setFromAxisAngle(rt, -o.pitch); Qt.multiply(Ql); } if (lean) { Ql.setFromAxisAngle(fw, lean); Qt.multiply(Ql); } Ps.set(x - orgX, y, z - orgZ); M.compose(Ps, Qt, One); } const i = set.n++; if (set.bu && (o.burnt || set.bn > i)) { set.bu.array[i] = o.burnt || 0; if (o.burnt) set.bnow = i + 1; set.bu.needsUpdate = true; } for (const im of set.meshes) im.setMatrixAt(i, M); set.paint.setColorAt(i, col);
    if (set.dA) { const D = o.dents; if (D) { if (!set.dn && !set.dnow) { set.dA.array.fill(0); set.dB.array.fill(0); } set.dnow = true; } if (D || set.dn || set.dnow) for (let q = 0; q < 4; q++) { set.dA.array[i * 4 + q] = D ? D[q] : 0; set.dB.array[i * 4 + q] = D && D.length > 4 ? D[4 + q] : 0; } }
    if (d < SHADOW_R) { const sh = lv === 0 ? p.shNear : p.shFar; if (sh.n < sh.cap) sh.im.setMatrixAt(sh.n++, M); }
    if (rd) seatPeople(rd, kind, a, lean, d, o); };

  // how much clear road c has before o, if o (at ox, oz from c) is in the way c is heading; FREE if it is not
  const FREE = 1e6, inPath = (c, fx, fz, ox, oz, o) => { const ah = ox * fx + oz * fz; if (ah <= 0) return FREE; const eA = reach(o.a, o.halfL, o.halfW, fx, fz); if (ah > c.halfL + eA + 1.2 + c.v * 0.9) return FREE; if (Math.abs(ox * fz - oz * fx) > c.halfW + reach(o.a, o.halfL, o.halfW, fz, -fx) + 0.2) return FREE; return ah - c.halfL - eA; };
  // how far to its right a vehicle can pull out to pass the rider: 0 if the road is too narrow there or something is, or is about to be, in that space
  function passRoom(c, r, fx, fz, wide = 0) { const U = r.w - r.pkL - r.pkR, room = r.ow ? U - 0.2 - c.halfW - c.lat : c.lat - c.halfW + U / 2 - 0.3, want = Math.min(c.halfW + 1.25 + wide, room); if (want < c.halfW + 0.8 + wide) return 0;
    const qx = -fz, qz = fx; // to its right
    for (const o of cars) { if (o === c) continue; const ox = o.x - c.x, oz = o.z - c.z; if (ox > 60 || ox < -60 || oz > 60 || oz < -60) continue; if (Math.abs((o.y || 0) - (c.y || 0)) > 2.5) continue; const sd = ox * qx + oz * qz; if (sd < 0.3 || sd - want > c.halfW + reach(o.a, o.halfL, o.halfW, qx, qz) + 0.3) continue;
      const ah = ox * fx + oz * fz, along = Math.sin(o.a) * fx + Math.cos(o.a) * fz, closing = Math.max(0, c.v - o.v * along); if (ah > -(c.halfL + o.halfL + 2 + Math.max(0, o.v * along - c.v) * 2) && ah < c.halfL + o.halfL + 6 + closing * 3.2) return 0; }
    for (const q of nearParked) { if (q.left) continue; const ox = q.x - c.x, oz = q.z - c.z; if (ox > 20 || ox < -20 || oz > 20 || oz < -20) continue; const ah = ox * fx + oz * fz; if (ah < -c.halfL - q.hl || ah > c.halfL + q.hl + 14) continue; const sd = ox * qx + oz * qz; if (sd > 0.3 && sd - want < c.halfW + reach(q.a, q.hl, q.hw, qx, qz) + 0.25) return 0; }
    return want; }
  // where a vehicle that has slid off its line belongs on its stretch now, and how far to the side of it it is
  const relocate = (c, move) => { let best = 1e9, bs = c.s; for (let s = Math.max(0, c.s - 14); s <= Math.min(c.e.r.len, c.s + 22); s += 0.5) { posOn(c.e, s, c.lane, P); const d = (P.x - c.x) ** 2 + (P.z - c.z) ** 2; if (d < best) { best = d; bs = s; } } if (move) c.s = bs; posOn(c.e, bs, c.lane, P); c.latE = P.lat + (c.e.r.ow ? 1 : -1) * ((c.x - P.x) * -P.dz + (c.z - P.z) * P.dx); return Math.sqrt(best); };
  function update(dt, bike, cam) {
    now += dt;
    spawnT -= dt; if (spawnT <= 0 && cars.length < MAXN) { spawn(bike, cam); spawnT = cars.length < MAXN * 0.6 ? 0.03 : 0.25; }
    active.length = 0; const bfx = Math.sin(bike.h), bfz = -Math.cos(bike.h); const pp = peopleRef || (W && W.people) || null, walkers = pp && pp.spots ? pp.spots : null;
    for (let ci = cars.length - 1; ci >= 0; ci--) { const c = cars[ci]; const e = c.e, r = e.r;
      if (c.fall) { const f = c.fall; posOn(e, c.s, c.lane, P); const up = topple.tick(c, dt, bike, Math.atan2(P.dx, P.dz)); c.x = f.x; c.z = f.z; c.a = f.a; c.v = 0; c.turn = 0; if (f.still && !f.set) { f.set = true; relocate(c, true); } else if (!f.still) f.set = false;
        if (Math.hypot(bike.x - c.x, bike.z - c.z) > 255) { drop(c); continue; } if (up) { topple.clear(c); c.back = relocate(c, true) > 0.6; c.dodge = c.dodgeT = c.dv = 0; c.next = undefined; c.go = false; } active.push(c); continue; }
      if (c.push) { const q = c.push, sp = Math.hypot(q.x, q.z), nx = c.x + q.x * dt, nz = c.z + q.z * dt; if (solid.hit(nx, nz, c.halfW * 0.9) || sp < 0.15) { c.push = null; relocate(c, true); c.back = true; c.next = undefined; c.go = false; } else { c.x = nx; c.z = nz; c.a += q.w * dt; const k = Math.max(0, sp - 6.5 * dt) / sp; q.x *= k; q.z *= k; q.w *= Math.exp(-2.6 * dt); } c.v = 0; c.turn = 0; active.push(c); continue; }
      if (c.panic > 0) c.panic -= dt; let target = c.panic > 0 ? c.vmax * 1.55 : c.vmax; if (c.bail > 0) { c.bail -= dt; if (c.v > 3) c.bail = Math.max(c.bail, 0.05); target = 0; if (c.bail <= 0) evict(c, bike); } if (c.halt) { target = 0; c.honk = 9; c.dodgeT = 0; } else if (c.flatT !== undefined) { c.flatT += dt; target = Math.min(target, c.flatT > 7 ? 0 : 5.2); if (c.flatT > 7 && c.v < 0.3) { c.halt = true; if (hash(c.who) < 0.7) c.bail = 0.8; } } if (c.daze > 0) { c.daze -= dt; target = 0; } const left = r.len - c.s; if (left < 14) target = Math.min(target, c.vmax * 0.55 + left * 0.12);
      // near the end it settles where it goes next, and treats what is at the start of that stretch as traffic ahead
      if (left < 30 && c.next === undefined) { c.next = pickNext(c, e); c.go = false; if (c.next) { posOn(c.next, c.nextS0, laneOn(c, c.next), P); c.nextLat = P.lat; } }
      let gap = 1e9; const s0 = c.nextS0 || 0; if (c.next && left < 30) for (const o of c.next.cars) if (o.s > s0 - 1 && Math.abs(o.latE - c.nextLat) < o.halfW + c.halfW + 0.6) gap = Math.min(gap, left + o.s - s0 - o.halfL - c.halfL);
      // joining the side of a road: wait at its edge until nothing on it is about to pass
      if (s0 && c.next && !c.go) { const stop = e.to.teeRad + c.halfL + 0.6; if (left < stop + 3 + c.v * 1.6) { let clear = (c.force || 0) > 10 || left < stop - 1.5;
          if (!clear) { clear = true; for (const o of c.next.cars) { const rel = o.s - s0; if (rel > -(10 + o.v * 2.6) && rel < 8) { clear = false; break; } }
            const tw = c.next.twin; if (clear && tw) { const st = tw.r.len - s0; for (const o of tw.cars) { const rel = o.s - st; if (rel > -(10 + o.v * 2.6) && rel < 5) { clear = false; break; } } } }
          if (clear) { c.go = true; c.force = 0; } else { target = Math.min(target, Math.max(0, (left - stop) * 1.2)); if (c.v < 0.3) c.force = (c.force || 0) + dt; } } }
      // a junction ahead: take it if nobody from another street is in it and there is room to get out the far side, otherwise wait at the line
      if (c.cl) for (let k = c.cl.length - 1; k >= 0; k--) { const q = c.cl[k]; if (c.e !== q.from && Math.hypot(c.x - q.nd.x, c.z - q.nd.z) > q.nd.rad + c.halfL + 0.3) letGo(c, k); }
      const nd = e.to; if (nd.jn && c.next && !holds(c, nd)) { const stop = nd.rad + c.halfL + 0.6; if (left < stop + 3 + c.v * 1.6) {
          const idx = Math.sin(c.a), idz = Math.cos(c.a); posOn(c.next, Math.min(s0 + 1, c.next.r.len), 0, P); const pl = Math.hypot(P.dx, P.dz) || 1, straight = (idx * P.dx + idz * P.dz) / pl > 0.88;
          let ok = true, mine = left < stop - 1.5 || (c.force || 0) > 12; // already over the line, or waited long enough
          if (!mine) { for (const q of nd.inside) { const m = q.cl.find((u) => u.nd === nd); if (m.from === e || (straight && m.straight && idx * m.dx + idz * m.dz < -0.7)) continue; ok = false; break; }
            if (!ok) { nd.want = now; nd.wantE = e; } else if (now - nd.want < 0.7 && nd.wantE !== e && now - nd.t0 > 6) ok = false; // someone else has waited: this street's turn is over
            if (ok) for (const o of c.next.cars) if (o.v < 1 && Math.abs(o.latE - c.nextLat) < o.halfW + c.halfW + 0.6 && o.s > s0 - 1 && o.s - s0 - o.halfL < nd.rad + c.halfL * 2 + 1.5) { ok = false; break; } } // no room beyond it yet
          if (ok || mine) { if (!nd.inside.length) nd.t0 = now; nd.inside.push(c); (c.cl || (c.cl = [])).push({ nd, from: e, straight, dx: idx, dz: idz }); c.force = 0; }
          else { target = Math.min(target, Math.max(0, (left - stop) * 1.2)); if (c.v < 0.3) c.force = (c.force || 0) + dt; } } }
      // the vehicle ahead on this stretch
      for (const o of e.cars) if (o !== c && !(o.halt && o.v < 0.3) && (o.s > c.s || (o.s === c.s && o.who > c.who)) && Math.abs(o.latE - c.latE) < o.halfW + c.halfW + 0.15) gap = Math.min(gap, o.s - c.s - o.halfL - c.halfL); if (gap < 2 + c.v * 1.1) target = Math.min(target, Math.max(0, (gap - 1.2) * 1.2));
      // the rider: slow down behind the bicycle and sound the horn
      const fx = Math.sin(c.a), fz = Math.cos(c.a); const rx = bike.x - c.x + (Math.abs((c.y || 0) - (bike.y || 0)) > 2.5 ? 1e4 : 0) /* the rider is on another level: as good as far away */, rz = bike.z - c.z; /* the player may be a cycle, a motorbike or a car: what it adds to the cycle's size, along and across this vehicle's line */ const bc = Math.abs(bfx * fx + bfz * fz), bs = Math.sqrt(Math.max(0, 1 - bc * bc)), bL = (bike.halfL || 0.92) - 0.92, bW = (bike.halfW || 0.36) - 0.36, a0 = rx * fx + rz * fz; const ahead = a0 > 0 ? Math.max(0.01, a0 - bc * bL - bs * bW) : a0, side = Math.max(0, Math.abs(rx * fz - rz * fx) - bs * bL - bc * bW);
      if (ahead > 0 && ahead < c.halfL + 3 + c.v * 1.3 && side < c.halfW + 0.75) { const follow = Math.max(0, bike.v * (bfx * fx - bfz * -fz > 0 ? 0.9 : 0) - (ahead < c.halfL + 2.2 ? 3 : 0)), creep = c.dodgeT ? clamp((ahead - c.halfL - 1.7) * 0.9, 0, 1.6) : 0; target = Math.min(target, Math.max(follow, creep)); /* pulling out: it may edge forward while it steers round */ c.honk -= dt * 3; if (c.honk <= 0) { events.push({ t: 'honk', kind: c.kind, x: c.x, z: c.z }); c.honk = 2.5 + hash(seed++) * 4; } c.wait = (c.wait || 0) + dt; }
      else { c.wait = 0; if (c.dodgeT && (ahead < -c.halfL - 2.5 || rx * rx + rz * rz > 900)) c.dodgeT = 0; c.honk -= dt * 0.12; if (c.honk <= 0) { c.honk = 14 + hash(seed++) * 30; if (Math.hypot(bike.x - c.x, bike.z - c.z) < 90) events.push({ t: 'honk', kind: c.kind, x: c.x, z: c.z }); } }
      // going round the rider: pull out only if there is road and a gap to pull out into, and only by steering while moving (see below)
      if (c.kind !== 'bus') { const reachB = c.halfL + 9 + c.v * 2, inWay = ahead > 0 && ahead < reachB && side < c.halfW + 0.9, closing = c.v - bike.v * (bfx * fx + bfz * fz);
        if (inWay && (closing > 0.4 || c.wait > 0.7)) { const want = passRoom(c, r, fx, fz, bW); if (want) c.dodgeT = want; else if ((c.dodge || 0) < 0.6) c.dodgeT = 0; } }
      // give way: to a vehicle crossing or joining ahead (the one that arrived first goes), and to anyone on foot in the way.
      // After a long wait it edges forward regardless, so a junction never locks for good.
      let held = false; if (!(c.pushT > 0)) {
        for (const o of cars) { if (o === c || o.e === c.e) continue; const ox = o.x - c.x, oz = o.z - c.z; if (ox * ox + oz * oz > 500) continue; if (Math.abs((o.y || 0) - (c.y || 0)) > 2.5) continue; const ofx = Math.sin(o.a), ofz = Math.cos(o.a); if ((o.fall && o.fall.dead) || (o.halt && o.v < 0.3)) continue; /* dealt with as something left in the road, below */ if (!o.fall && fx * ofx + fz * ofz < -0.5) continue; // coming the other way: it passes
          if (o.e.to.jn && o.e.to !== e.to && holds(c, o.e.to) && !holds(o, o.e.to)) continue; if (nd.jn && o.e.to === nd && holds(c, nd) && !holds(o, nd)) continue; // it will wait at its line
          // is it in my way now, or about to be? and am I in its way?
          const mineNow = inPath(c, fx, fz, ox, oz, o), mineSoon = Math.min(inPath(c, fx, fz, ox + ofx * o.v * 0.7, oz + ofz * o.v * 0.7, o), inPath(c, fx, fz, ox + ofx * o.v * 1.5, oz + ofz * o.v * 1.5, o)); if (mineNow === FREE && mineSoon === FREE) continue;
          const itsNow = inPath(o, ofx, ofz, -ox, -oz, c), itsSoon = Math.min(inPath(o, ofx, ofz, -ox + fx * c.v * 0.7, -oz + fz * c.v * 0.7, c), inPath(o, ofx, ofz, -ox + fx * c.v * 1.5, -oz + fz * c.v * 1.5, c));
          if (mineNow >= 1.5) { if (itsNow < 1.5) continue; // I am already across its nose: it waits
            if ((itsNow !== FREE || itsSoon !== FREE) && (c.e.r.k < o.e.r.k || (c.e.r.k === o.e.r.k && c.who < o.who))) continue; } // both about to cross: the bigger road goes first
          else if (itsNow < 1.5 && c.who < o.who) continue; // nose to nose: one of the two has to move
          held = true; target = Math.min(target, Math.max(0, (Math.min(mineNow, mineSoon) - 0.9) * 1.2)); }
        if (walkers && !(c.y > 2) && rx * rx + rz * rz < 14400) { const S = walkers.d, n = walkers.n, who = walkers.w; for (let i = 0; i < n; i++) { if (who && who[i].hit && who[i].hit.dead) continue; /* nobody to wait for: driven round, below */ const px = S[i * 2] - c.x, pz = S[i * 2 + 1] - c.z; if (px > 14 || px < -14 || pz > 14 || pz < -14) continue; const ah = px * fx + pz * fz; if (ah < c.halfL * 0.5 || ah > c.halfL + 1.8 + c.v * 1.1 || Math.abs(px * fz - pz * fx) > c.halfW + 0.42) continue;
          held = true; target = Math.min(target, Math.max(0, (ah - c.halfL - 1.1) * 1.5)); c.honk -= dt * 1.5; if (c.honk <= 0) { events.push({ t: 'honk', kind: c.kind, x: c.x, z: c.z }); c.honk = 3 + hash(seed++) * 5; } } } }
      else c.pushT -= dt;
      // a parked two-wheeler that has been knocked into the road: wait behind it
      for (const o of topple.down) { const ox = o.fall.x - c.x, oz = o.fall.z - c.z, ah = ox * fx + oz * fz; if (ah > c.halfL * 0.5 && ah < c.halfL + 3 + c.v * 1.3 && Math.abs(ox * fz - oz * fx) < c.halfW + 0.7) target = Math.min(target, Math.max(0, (ah - c.halfL - 1.6) * 1.4)); }
      // a vehicle the player has left standing in the road: pull out round it if there is room, otherwise wait behind it
      if (c.round && c.round.dead && !c.round.of.fall && !c.round.of.halt) c.round = null; for (const o of blocks) { if (o.of === c || c.over === o) continue; const ox = o.x - c.x, oz = o.z - c.z; if (ox > 40 || ox < -40 || oz > 40 || oz < -40 || Math.abs((o.y || 0) - (c.y || 0)) > 2) continue; const ah = ox * fx + oz * fz, eA = reach(o.a, o.hl, o.hw, fx, fz), eS = reach(o.a, o.hl, o.hw, fz, -fx), rt = -(ox * fz - oz * fx) + (c.dodge || 0); /* how far to the right of its own line */ if (ah < -(c.halfL + eA + 1) || ah > c.halfL + eA + 7 + c.v * 1.8 || Math.abs(rt) > c.halfW + eS + 0.35) continue;
        const need = rt + eS + c.halfW + 0.2, have = c.dodge || 0; if (c.round !== o) { const w = c.kind !== 'bus' && ah > 0 ? passRoom(c, r, fx, fz, Math.max(0, eS - 0.36 + rt)) : 0; if (w >= need - 0.15) { c.round = o; c.roundT = Math.max(w, have); } }
        if (c.round === o) { c.dodgeT = Math.max(c.roundT, c.dodgeT || 0); if (ah > 0 && have < need - 0.1) { const gap = ah - c.halfL - eA; target = Math.min(target, Math.max(clamp((gap - 1.8) * 0.75, 0, 5.5), gap > 0.7 ? 0.6 : 0)); } }
        else if (ah > 0) { if (o.body && c.v < 0.3 && ah < c.halfL + eA + 3) { c.waitB = (c.waitB || 0) + dt; if (c.waitB > 5) { c.waitB = 0; c.over = o; c.pushT = 5; continue; } } /* no room to get past somebody lying there: it waits a little and then creeps on */ target = Math.min(target, Math.max(0, (ah - c.halfL - eA - 1.3) * 1.3)); c.honk -= dt * 1.5; if (c.honk <= 0) { events.push({ t: 'honk', kind: c.kind, x: c.x, z: c.z }); c.honk = 4 + hash(seed++) * 6; } } }
      if (c.round && (!blocks.includes(c.round) || Math.hypot(c.round.x - c.x, c.round.z - c.z) > 45 || (c.round.x - c.x) * fx + (c.round.z - c.z) * fz < -(c.halfL + c.round.hl + 1))) c.round = null;
      if (held && c.v < 0.4) { c.stuck = (c.stuck || 0) + dt; if (c.stuck > 7) { c.stuck = 0; c.pushT = 2; } } else if (!held) c.stuck = 0; if (c.pushT > 0) target = Math.min(target, 1.3);
      if (c.dodgeT) target = Math.min(target, 5.5); if (c.back) target = Math.min(target, 2.6); // back on after a fall: gently, until it is on its line again
      c.v = target > c.v ? Math.min(target, c.v + (c.panic > 0 ? 4.6 : 2.2) * dt) : Math.max(target, c.v - (c.halt ? 2.4 : 7) * dt); c.s += c.v * dt;
      // sideways only as fast as its wheels can take it there: nothing at a standstill, a lane change at speed
      { const lim = Math.min(1.7, c.v * (c.v < 3 ? 0.5 : 0.34)), wantR = clamp(((c.dodgeT || 0) - (c.dodge || 0)) * 1.5, -lim, lim); c.dv = clamp(damp(c.dv || 0, wantR, 5, dt), -lim, lim); c.dodge = (c.dodge || 0) + c.dv * dt; if (!c.dodgeT && Math.abs(c.dodge) < 0.01) { c.dodge = 0; c.dv = 0; } }
      if (c.s >= r.len) { let next = c.next; if (next === undefined) next = pickNext(c, e); c.next = undefined; c.go = false; if (!next) { drop(c); continue; } const i = e.cars.indexOf(c); if (i >= 0) e.cars.splice(i, 1); c.s += (c.nextS0 || 0) - r.len; c.nextS0 = 0; c.e = next; c.lane = laneOn(c, next); next.cars.push(c); }
      posOn(c.e, c.s, c.lane, P); c.y = P.y; c.pitch = P.sl ? Math.atan(P.sl) : 0; /* on a flyover: up on the deck, nose along the slope */ c.lat = P.lat; c.latE = P.lat + (c.e.r.ow ? 1 : -1) * (c.dodge || 0); if (c.dodge > 0.01) { P.x -= P.dz * c.dodge; P.z += P.dx * c.dodge; } /* The vehicle itself is steered at a point a little further along its line and moves only the way it faces, so a change of lane or of street is driven as a turn and never slid. */
      if (!(c.daze > 0)) { const ex = P.x - c.x, ez = P.z - c.z, el = Math.hypot(ex, ez);
        if (el < 1.2) c.back = false; if (el > (c.back ? 30 : 7)) { c.x = damp(c.x, P.x, 6, dt); c.z = damp(c.z, P.z, 6, dt); c.a = Math.atan2(P.dx, P.dz); c.turn = 0; } // lost its line altogether (a turn back at a dead end): put it back
        else { const L = 2.2 + c.v * 0.35; let da = Math.atan2(ex + P.dx * L, ez + P.dz * L) - c.a; while (da > Math.PI) da -= 6.2832; while (da < -Math.PI) da += 6.2832;
          const sp = Math.max(0, Math.min(c.v * 1.6 + 1.2, c.v + (ex * Math.sin(c.a) + ez * Math.cos(c.a)) * 2.5)), most = (sp / Math.min(6, Math.max(1.6, c.halfL * 1.6))) * dt; // its ground speed (its own, plus catching up with its place), and the tightest it can turn at that speed
          const a1 = c.a + clamp(da * (1 - Math.exp(-7 * dt)), -most, most), hx = Math.sin(a1), hz = Math.cos(a1), nx = c.x + hx * sp * dt, nz = c.z + hz * sp * dt, nose = c.halfL * 0.85;
          if (el > 0.6 && (solid.inBuilding(nx + hx * nose, nz + hz * nose) || solid.inBuilding(nx, nz)) && !solid.inBuilding(P.x, P.z)) { const k = el > 0.01 ? Math.min(1, (sp * dt) / el) : 0; c.x += ex * k; c.z += ez * k; let db = Math.atan2(P.dx, P.dz) - c.a; while (db > Math.PI) db -= 6.2832; while (db < -Math.PI) db += 6.2832; c.a += clamp(db, -most * 2, most * 2); c.turn = 0; } // that turn would clip a wall: go straight back to its line instead
          else { c.a = a1; c.x = nx; c.z = nz; c.turn = clamp(da, -0.6, 0.6); } } }
      if (roads.decks && roads.decks.count) { const D = roads.decks, up = Math.max(D.inside(c.x, c.z, c.y), D.inside(c.x + Math.sin(c.a) * c.halfL * 0.8, c.z + Math.cos(c.a) * c.halfL * 0.8, c.y)); c.up = c.up === undefined ? (up < 3 ? up : 0) : damp(c.up, up < 3 ? up : 0, 9, dt); if (c.up > 0.005) c.y += c.up; } /* where two decks overlap, or a ramp begins, it runs on the higher one */
      if (Math.hypot(bike.x - c.x, bike.z - c.z) > 255) { drop(c); continue; }
      active.push(c);
    }
    blocks.length = 0; blocks.push(...leftHere); for (const c of active) if (c.fall && c.fall.dead) { const f = c.fall, b = f.block || (f.block = { of: c, dead: true, hl: 1.25, hw: 1.0 }); b.x = f.x; b.z = f.z; b.a = f.a; b.y = f.y; blocks.push(b); } else if (c.halt && c.v < 0.3) { const b = c.block || (c.block = { of: c, dead: true, hl: c.halfL, hw: c.halfW }); b.x = c.x; b.z = c.z; b.a = c.a; b.y = c.y || 0; blocks.push(b); } if (walkers && walkers.w && pp.chest) for (let i = 0; i < walkers.n; i++) { const w = walkers.w[i], q = w.hit; if (!q || !q.dead || q.t < 1.2) continue; if (!q.block) { const c = pp.chest(w); q.block = { of: { fall: true }, dead: true, x: c.x, z: c.z, a: w.h, y: w.deck > 1 ? w.deck : 0, hl: 0.7, hw: 0.32, body: true }; } blocks.push(q.block); } // machines whose rider was shot lie there too, and so do the dead
    for (let i = leftHere.length - 1; i >= 0; i--) { const o = leftHere[i]; if (!o.own && Math.hypot(o.x - bike.x, o.z - bike.z) > 170) forget(o); }
    for (let i = sliding.length - 1; i >= 0; i--) { const o = sliding[i], q = o.push; if (!q || !nearParked.includes(o)) { o.push = null; sliding.splice(i, 1); continue; } const sp = Math.hypot(q.x, q.z), nx = o.x + q.x * dt, nz = o.z + q.z * dt; if (sp < 0.12 || solid.hit(nx, nz, o.hw * 0.9)) { o.push = null; sliding.splice(i, 1); continue; } shift(o, nx, nz); o.a += q.w * dt; const k = Math.max(0, sp - 6.5 * dt) / sp; q.x *= k; q.z *= k; q.w *= Math.exp(-2.6 * dt); }
    for (let i = flying.length - 1; i >= 0; i--) { const o = flying[i], b = o.body; b.step(dt); const h = b.hit; if (h > 2) { events.push({ t: 'clash', x: b.x, z: b.z, v: h * 1.6 }); if (W.debris) W.debris.sparks(b.x, b.y + 0.2, b.z, b.v.x, b.v.z, 10, 1.2); } if (nearParked.includes(o) || o.own) { if (o.own) { o.x = b.x; o.z = b.z; } else shift(o, b.x, b.z); } else { o.x = b.x; o.z = b.z; } o.a = b.a; o.y = b.y > 1 ? b.y : 0; if (o.own) carry(o); if (b.still) { flying.splice(i, 1); if (!o.left) leave(o); } }
    parkT -= dt; if (parkT <= 0) { parkT = 0.5; nearParked = parked.near(bike.x, bike.z, 170, tmpP).slice().sort((a, b) => (a.x - bike.x) ** 2 + (a.z - bike.z) ** 2 - (b.x - bike.x) ** 2 - (b.z - bike.z) ** 2).slice(0, 260); }
    for (const k in pools) { const p = pools[k]; for (const set of p.lv) { set.n = 0; set.bn = Math.max(set.bnow || 0, 0); set.bnow = 0; } p.shNear.n = 0; p.shFar.n = 0; } const rd = riderList(); nRiders = 0; if (rd) rd.begin();
    const eye = cam && cam.position ? cam.position : bike; eyeX = eye.x; eyeZ = eye.z; orgX = Math.round(eyeX / 64) * 64; orgZ = Math.round(eyeZ / 64) * 64; group.position.set(orgX, 0, orgZ);
    for (const c of active) { if (c.fall) { const f = c.fall; put(c.kind, f.x, f.y - topple.under(c.kind, f.L), f.z, f.a, f.L, c.col, null, c); continue; } const two = TWO.has(c.kind); put(c.kind, c.x, c.y || 0, c.z, c.a, two ? clamp(-c.turn * 0.8, -0.35, 0.35) : 0, c.col, rd, c); }
    for (const o of flying) if (!o.own && !o.left) { colr.set(o.c); put(o.kind, o.x, 0, o.z, o.a, 0, colr, null, o); }
    for (const p of topple.down.slice()) topple.tick(p, dt, bike);
    for (const p of nearParked) { colr.set(p.c); if (p.fall) { const f = p.fall; put(p.kind, f.x, f.y - topple.under(p.kind, f.L), f.z, f.a, f.L, colr, null, p); } else put(p.kind, p.x, p.y || 0, p.z, p.a, p.lean || 0, colr, p.crew ? rd : null, p); } // parked: nobody on them
    for (const k in pools) { const p = pools[k]; for (const set of p.lv) { for (const im of set.meshes) { im.count = set.n; im.visible = set.n > 0; if (set.n) im.instanceMatrix.needsUpdate = true; } if (set.n) set.paint.instanceColor.needsUpdate = true; if (set.dA && (set.dnow || set.dn)) { if (!set.dnow) { set.dA.array.fill(0); set.dB.array.fill(0); } set.dA.needsUpdate = set.dB.needsUpdate = true; } set.dn = set.dnow; set.dnow = false; }
      for (const sh of [p.shNear, p.shFar]) { sh.im.userData.n = sh.n; sh.im.visible = sh.n > 0; if (sh.n) sh.im.instanceMatrix.needsUpdate = true; } }
  }
  // ---------- vehicles that change hands ----------
  // leftHere: what the player got out of and left standing. A vehicle of the street joins the parked ones (o.kind is one of KIND); the player's own
  // cycle, motorbike and supercar are drawn by bike.js and are only kept in mind here, as something solid (o.own).
  const sliding = [], flying = [], shift = (o, x, z) => { parked.remove(o, o.x, o.z, o.x, o.z); o.x = x; o.z = z; parked.add(o, x, z, x, z); };
  const leftHere = [], blocks = [], mineAt = (x, z, y, rad) => { for (const o of leftHere) { if (!o.own || Math.abs((o.y || 0) - y) > 2.2) continue; const s = Math.sin(o.a), k = Math.cos(o.a), rx = x - o.x, rz = z - o.z; if (Math.abs(rx * s + rz * k) < o.hl + rad && Math.abs(rx * k - rz * s) < o.hw + rad) return o; } return null; };
  function leave(o) { o.left = true; if (!o.own) { const p = pools[o.kind]; o.hl = p.halfL; o.hw = p.halfW; o.lean = lies[o.kind] ? -0.16 : 0; parked.add(o, o.x, o.z, o.x, o.z); nParked++; nearParked.push(o); } leftHere.push(o); return o; }
  function forget(o) { /* burnt, stolen or out of sight */ const i = leftHere.indexOf(o); if (i >= 0) leftHere.splice(i, 1); if (o.own) return; if (o.fall) { topple.clear(o); const j = topple.down.indexOf(o); if (j >= 0) topple.down.splice(j, 1); } parked.remove(o, o.x, o.z, o.x, o.z); nParked--; const j = nearParked.indexOf(o); if (j >= 0) nearParked.splice(j, 1); }
  // ---------- what happens to vehicles ----------
  const HALF = new THREE.Quaternion().setFromAxisAngle(up, Math.PI), carry = (o) => { const b = o.body; o.group.quaternion.copy(b.q).multiply(HALF); o.group.position.set(0, -b.hh, 0).applyQuaternion(b.q).add(b.p); };
  // the tank goes: it is thrown up and comes down as a burnt-out wreck. Gives the wreck (one of those left standing, once it lies still)
  function explode(o) { const f = o.fall, x = f ? f.x : o.x, z = f ? f.z : o.z, y = (f ? f.y : o.y) || 0, a = f ? f.a : o.a, own = !!o.own, p = pools[o.kind], hl = own ? o.hl : p.halfL, hw = own ? o.hw : p.halfW, h = own ? o.high || 1.1 : HIGH[o.kind] || 1.4, big = hl > 3 ? 0.35 : 1; let w = o;
    if (!own) { if (f) { for (const q of f.people) { q.goal = null; q.lift = -1; q.free = true; } f.people.length = 0; } if (o.e) { drop(o); const i = active.indexOf(o); if (i >= 0) active.splice(i, 1); } else forget(o); w = { kind: o.kind, x, z, y, a, c: 0x0b0a09, dents: o.dents, lod: o.lod, shot: 99, lean: 0, hl, hw, flat: null }; }
    w.burnt = 1; const v = o.push || { x: 0, z: 0 }, s = o.v || 0, r1 = hash(seed++) * 2 - 1, r2 = hash(seed++) * 2 - 1; w.body = makeBody({ W, x, y, z, a, hl, hw, h, vx: Math.sin(a) * s * 0.7 + (v.x || 0) + r1 * 1.2, vz: Math.cos(a) * s * 0.7 + (v.z || 0) + r2 * 1.2, vy: (4.6 + hash(seed++) * 2.2) * big, w: [r1 * 2.2 * big, r2 * 0.8, (r2 > 0 ? 1 : -1) * (1.2 + hash(seed++) * 2.6) * big] }); if (own && o.char) o.char(true); flying.push(w); return w; }
  // whoever is still alive in it gets out and runs
  function evict(o, by) { const pw = peopleRef || (W && W.people); if (!pw || !pw.spill || lies[o.kind]) return 0; const sx = Math.cos(o.a), sz = -Math.sin(o.a); o.out = o.out || {}; let n = 0; for (const s of sitting(o)) { if ((o.deadS && o.deadS[s.seed]) || n > 3) continue; const sd = (s.x - o.x) * sx + (s.z - o.z) * sz > 0 ? 1 : -1, off = pools[o.kind].halfW + 0.35, al = (s.x - o.x) * Math.sin(o.a) + (s.z - o.z) * Math.cos(o.a) - n * 0.4; o.out[s.seed] = 1; n++;
      pw.spill({ ...s, x: o.x + sx * sd * off + Math.sin(o.a) * al, z: o.z + sz * sd * off + Math.cos(o.a) * al, y: o.y || 0, a: o.a, vx: sx * sd * 1.6, vz: sz * sd * 1.6, speed: 2, deck: o.y > 1 ? o.y : null, free: { x: by.x, z: by.z } }); } return n; }
  // somebody in it is shot: they slump where they sit. With nobody at the wheel it rolls to a stop, and the others get out
  function killSeat(o, sd) { if (o.deadS && o.deadS[sd]) return false; (o.deadS = o.deadS || {})[sd] = 1; if (o.e) { if (sd === o.who * 64) { o.halt = true; o.panic = 0; } if (sitting(o).some((s) => !o.deadS[s.seed])) o.bail = 0.9; } return true; }
  const wheelsOf = (o) => (pools[o.kind] && !o.own ? pools[o.kind].g.wheels : o.wheels || []);
  // which wheel is at that spot (-1: none)
  function wheelAt(o, x, y, z) { if (o.fall || o.body) return -1; const dx = x - o.x, dz = z - o.z, s = Math.sin(o.a), k = Math.cos(o.a), lx = dx * k - dz * s, lz = dx * s + dz * k, h = y - (o.y || 0), L = wheelsOf(o); for (let i = 0; i < L.length; i++) { const w = L[i]; if (Math.hypot(lz - w.z, h - w.radius) < w.radius + 0.04 && (Math.abs(w.x) < 0.25 || lx * w.x > 0)) return i; } return -1; }
  function puncture(o, i) { const L = wheelsOf(o); o.flat = o.flat || L.map(() => 0); if (o.flat[i]) return false; o.flat[i] = 1; if (o.own && o.onFlat) o.onFlat(i); events.push({ t: 'tyre', x: o.x, z: o.z }); if (o.e && !o.halt) { if (lies[o.kind]) { if (o.v > 4) { const sg = hash(seed++) < 0.5 ? 1 : -1; topple.knock(o, Math.cos(o.a) * sg * 1.6, -Math.sin(o.a) * sg * 1.6, { x: o.x - Math.sin(o.a), z: o.z - Math.cos(o.a), fx: Math.sin(o.a), fz: Math.cos(o.a) }, true); } else o.flatT = 5; } else { o.flatT = o.flatT || 0; o.panic = 0; } } return true; }
  const LIVES = { bus: 42, tempo: 28, suv: 20, scooter: 8, motorbike: 9, auto: 13, sportbike: 9, commuter: 9, escooter: 8, police: 24, mpv: 20 };
  const lifeOf = (o) => LIVES[o.kind] || (o.own ? (o.own === 'moto' ? 10 : o.own === 'heli' ? 22 : o.own === 'gunship' ? 44 : 18) : 17);
  const light = (o, wait, by) => { if (!W.blast || o.burnt || o.fire || o.own === 'cycle') return false; if (o.e && !lies[o.kind] && !o.bail) o.bail = 0.4; if (o.e && !o.fall) o.panic = 0; return W.blast.ignite(o, explode, wait, by); };
  // an explosion near by: two-wheelers go down, cars are shoved and dented, and what is close enough catches fire itself
  function blast(x, y, z, r, skip, by) { const all = new Set([...active, ...nearParked, ...leftHere]); for (const o of all) { if (o === skip) continue; const f = o.fall, px = f ? f.x : o.x, pz = f ? f.z : o.z, dx = px - x, dz = pz - z, hl = o.hl || o.halfL || 2; let d = Math.hypot(dx, dz); if (Math.abs((o.y || 0) - y) > 5) continue; const dir = d || 1; d = Math.max(0, d - hl * 0.6); const k = 1 - d / r; if (k <= 0) continue; const ux = dx / dir, uz = dz / dir;
      if (o.body) { if (!o.body.still || k > 0.3) { o.body.wake(ux * 4 * k, 2.5 * k, uz * 4 * k, k); if (!flying.includes(o)) flying.push(o); } continue; }
      if (lies[o.kind]) { topple.knock(o, ux * 9 * k, uz * 9 * k, { x, z, fx: ux, fz: uz, heavy: true, dead: k > 0.5 }, o.row === undefined && !!o.e); if (k > 0.55) light(o, 0.8 + hash(seed++) * 2.6, by); continue; }
      if (o.own) { o.shot = (o.shot || 0) + 18 * k; if (o.hurt) o.hurt(px - ux * hl, y + 0.6, pz - uz * hl); if (o.shot >= lifeOf(o) * 0.7) light(o, 1 + hash(seed++) * 3, by); continue; }
      dent(o, px - ux * hl, pz - uz * hl, 0.3 * k); const m = o.kind === 'bus' ? 0.2 : o.kind === 'tempo' ? 0.5 : 1; shove(o, ux * 8 * k * m, uz * 8 * k * m, px - ux * hl * 0.7, pz - uz * hl * 0.7); o.shot = (o.shot || 0) + 19 * k * m; if (o.shot >= lifeOf(o) * 0.75) light(o, 1 + hash(seed++) * 3.4, by); } }
  // the vehicle beside (x, z) that could be got into: { o, d, moving }. The nearest one's side within `most` metres
  function beside(x, z, y, most) { let best = null; const test = (o, hl, hw, moving) => { if (o.burnt || Math.abs(o.x - x) > 9 || Math.abs(o.z - z) > 9 || Math.abs((o.y || 0) - y) > 1.6) return; const f = o.fall, px = f ? f.x : o.x, pz = f ? f.z : o.z, a = f ? f.a : o.a, s = Math.sin(a), k = Math.cos(a), rx = x - px, rz = z - pz, d = Math.hypot(Math.max(0, Math.abs(rx * s + rz * k) - hl), Math.max(0, Math.abs(rx * k - rz * s) - hw)); if (d > most || (f && !f.still) || (moving && o.v > 5) || (best && d >= best.d)) return; best = { o, d, moving }; };
    for (const c of active) test(c, c.halfL, pools[c.kind].halfW, true); for (const p of nearParked) test(p, p.hl, p.hw, false); for (const o of leftHere) if (o.own) test(o, o.hl, o.hw, false); return best; }
  // the player takes it: it leaves the traffic. Whoever was at the wheel is put out on the road. Gives what is needed to draw and drive it: { kind, x, z, y, a, col, dents }
  function take(o, by) { const f = o.fall, moving = !!o.e, out = { kind: o.kind, own: o.own, x: f ? f.x : o.x, z: f ? f.z : o.z, y: o.y || 0, a: f ? f.a : o.a, v: moving && !f ? o.v : 0, col: o.col ? o.col.getHex() : o.c, dents: o.dents ? o.dents.slice() : [], shot: o.shot || 0, flat: o.flat ? o.flat.slice() : null, fire: o.fire || null };
    if (moving) { const pw = peopleRef || (W && W.people); if (f) { for (const p of f.people) { p.goal = null; p.lift = -1; p.free = true; } f.people.length = 0; } else if (pw && pw.spill && by) { const two = !!lies[o.kind], sx = Math.cos(o.a), sz = -Math.sin(o.a), who = sitting(o).slice(0, two || o.kind === 'auto' ? 3 : 1); who.forEach((s, i) => { /* pulled out on the side the player came from, clear of them */ const sd = (by.x - o.x) * sx + (by.z - o.z) * sz > 0 ? 1 : -1, off = pools[o.kind].halfW + 0.35, al = -0.9 - i * 0.7, fw = (s.x - o.x) * Math.sin(o.a) + (s.z - o.z) * Math.cos(o.a) + al; pw.spill({ ...s, x: o.x + sx * sd * off + Math.sin(o.a) * fw, z: o.z + sz * sd * off + Math.cos(o.a) * fw, y: o.y || 0, a: o.a, vx: sx * sd * 1.7 - Math.sin(o.a) * 0.8, vz: sz * sd * 1.7 - Math.cos(o.a) * 0.8, speed: 2, deck: o.y > 1 ? o.y : null, free: { x: by.x, z: by.z } }); }); } drop(o); const i = active.indexOf(o); if (i >= 0) active.splice(i, 1); }
    else forget(o); return out; }
  // does a circle at x,z touch a vehicle?
  let hitAny = null, hitCar = null; // hitAny: whatever vehicle the last hits() found; hitCar: the moving vehicle the last hits() found, if it was one
  function hits(x, z, rad, y = 0) { hitCar = hitAny = null; if (leftHere.length) { const o = mineAt(x, z, y, rad); if (o) { hitAny = o; return true; } } for (const c of active) { if (Math.abs((c.y || 0) - y) > 2.2) continue; /* one is on a flyover, the other under it */ if (c.fall) { if (topple.touch(c, x, z, rad)) { hitCar = hitAny = c; return true; } continue; } const fx = Math.sin(c.a), fz = Math.cos(c.a); const rx = x - c.x, rz = z - c.z; const al = rx * fx + rz * fz, sd = rx * fz - rz * fx; if (Math.abs(al) < c.halfL + rad && Math.abs(sd) < c.halfW + rad) { hitCar = hitAny = c; return true; } }
    if (y > 2.2) return false; for (const p of topple.down) if (topple.touch(p, x, z, rad)) { hitCar = hitAny = p; return true; } for (const p of nearParked) { if (p.fall || Math.abs(p.x - x) > 6 || Math.abs(p.z - z) > 6) continue; const fx = Math.sin(p.a), fz = Math.cos(p.a); const rx = x - p.x, rz = z - p.z; const al = rx * fx + rz * fz, sd = rx * fz - rz * fx; if (Math.abs(al) < p.hl + rad && Math.abs(sd) < p.hw + rad) { hitAny = hitCar = p; p.v = 0; return true; } } return false; }
  // a two-wheeler that is run into goes over: o is what hits() found, (dx, dz) the speed the blow gives it
  const knock = (o, dx, dz, from) => { if (!o || !lies[o.kind] || o.body || o.own) return false; topple.knock(o, dx, dz, from, o.row === undefined); return true; };
  // what was drawn last frame, for tuning: vehicles per level and the triangles they cost
  function stats() { const out = { near: 0, mid: 0, far: 0, shadowNear: 0, shadowFar: 0, riders: 0, tris: 0, shadowTris: 0, meshesDrawn: 0, castersDrawn: 0 }; const tri = (im) => (im.geometry.index ? im.geometry.index.count : im.geometry.attributes.position.count) / 3;
    for (const k in pools) { const p = pools[k]; ['near', 'mid', 'far'].forEach((nm, i) => { const set = p.lv[i]; out[nm] += set.n; if (set.n) for (const im of set.meshes) { out.tris += tri(im) * set.n; out.meshesDrawn++; } }); out.shadowNear += p.shNear.n; out.shadowFar += p.shFar.n; for (const sh of [p.shNear, p.shFar]) if (sh.n) { out.shadowTris += tri(sh.im) * sh.n; out.castersDrawn++; } }
    // riders: how many were listed this frame; their triangles are the people's (as drawn at the last people.update), counted apart
    const rd = riderList(); out.riders = nRiders; out.riderTris = rd ? rd.tris : 0; out.riderShadowTris = rd ? rd.shadowTris : 0; return out; }
  // everything at once (the old way, and the test pages): a city whose roads are all there from the start
  if (roads.list.length) { const t = addRoads(roads.list); run(parkSteps(roads.list)); run(settleSteps(roads.list, null, t)); }
  // a dent in the bodywork at (wx, wz), depth metres deep
  const dent = (o, wx, wz, depth, y = 0) => { const p = pools[o.kind]; if (!p) return false; const dx = wx - o.x, dz = wz - o.z, s = Math.sin(o.a), k = Math.cos(o.a); return addDent(o.dents || (o.dents = []), 2, dx * k - dz * s, dx * s + dz * k, y || (o.kind === 'bus' ? 0.85 : o.kind === 'tempo' ? 0.75 : 0.58), p.halfL, p.halfW, depth); };
  // a car that is hit is pushed the way of the blow, turns with it, and its driver stops for a moment before going on
  const shove = (c, dx, dz, wx, wz) => { const l = Math.hypot(dx, dz); if (l < 0.8 || c.fall || c.own) return; if (l > 7 && !c.burnt) { c.shot = (c.shot || 0) + (l - 6) * 0.9; if (c.shot >= lifeOf(c)) light(c, undefined, true); } if (c.body) { c.body.wake(dx * 0.9, 0.2 + l * 0.08, dz * 0.9, clamp(((wz - c.z) * dx - (wx - c.x) * dz) * 0.2, -2.5, 2.5)); if (!flying.includes(c)) flying.push(c); return; } const k = Math.min(1, 9 / l), tq = ((wz - c.z) * dx - (wx - c.x) * dz) / ((c.halfL || c.hl || 1.9) ** 2 + 0.6), v0 = c.v || 0; c.push = { x: dx * k + Math.sin(c.a) * v0 * 0.6, z: dz * k + Math.cos(c.a) * v0 * 0.6, w: clamp(tq * k * 0.8, -3, 3) }; c.v = 0; if (c.e) c.daze = 2 + Math.min(4, l * 0.5); else if (!sliding.includes(c)) sliding.push(c); };
  // ---------- gunfire ----------
  // the first vehicle a line meets between t0 and `most`: { t, o, rider } (rider: whoever sits on a two-wheeler, above the machine) or null
  const HIGH = { hatch: 1.45, sedan: 1.42, suv: 1.76, tempo: 2.1, bus: 3, auto: 1.72, scooter: 0.98, motorbike: 0.98, wedge: 1.12, gt: 1.28, crossover: 1.6, classic: 1.44, mpv: 1.77, luxury: 1.46, police: 1.82, sportbike: 0.98, commuter: 0.98, escooter: 0.98, razor: 1.12, track: 1.25, hyper: 1.2, muscle: 1.37 };
  function slab(o, x, y, z, a, hl, hw, y0, y1, ox, oy, oz, dx, dy, dz, t0, most) { const s = Math.sin(a), k = Math.cos(a), rx = ox - x, rz = oz - z; let lo = t0, hi = most; for (const [p, d, m, q] of [[rx * s + rz * k, dx * s + dz * k, -hl, hl], [rx * k - rz * s, dx * k - dz * s, -hw, hw], [oy, dy, y0, y1]]) { if (Math.abs(d) < 1e-6) { if (p < m || p > q) return -1; continue; } let u = (m - p) / d, v = (q - p) / d; if (u > v) { const w = u; u = v; v = w; } if (u > lo) lo = u; if (v < hi) hi = v; if (lo > hi) return -1; } return lo; }
  function ray(ox, oy, oz, dx, dy, dz, t0, most) { let best = null; const test = (o, hl, hw, moving) => { const ex = o.x - ox, ez = o.z - oz, al = ex * dx + ez * dz; if (al < -8 || al > most + 8 || ex * ex + ez * ez - al * al > 90) return; const y = o.y || 0, f = o.fall; let t; if (f) { t = slab(o, f.x, 0, f.z, f.a, 0.95, 0.6, y, y + 0.7, ox, oy, oz, dx, dy, dz, t0, best ? best.t : most); if (t >= 0) best = { t, o, rider: false }; return; }
      t = slab(o, o.x, 0, o.z, o.a, hl, hw, y + 0.02, y + (HIGH[o.kind] || o.high || 1.1), ox, oy, oz, dx, dy, dz, t0, best ? best.t : most); if (t > t0) best = { t, o, rider: false }; if (best && best.o === o && !best.rider && moving && !lies[o.kind]) { /* through a window (or into an auto, which has none): somebody in there may be in the way */ const e = best.t, h = oy + dy * e - y, top = HIGH[o.kind]; if (o.kind === 'auto' ? h > 0.55 : h > top * 0.56 && h < top * 0.97) for (const s of sitting(o)) { if (o.deadS && o.deadS[s.seed]) continue; const q = slab(o, s.x, 0, s.z, o.a, 0.26, 0.27, y + s.sy - 0.1, y + s.sy + 0.86, ox, oy, oz, dx, dy, dz, e, e + 4); if (q >= 0 && (!best.seat || q < best.t)) best = { t: q, o, rider: false, seat: s, at: e }; } }
      if (moving && lies[o.kind]) { t = slab(o, o.x - Math.sin(o.a) * 0.15, 0, o.z - Math.cos(o.a) * 0.15, o.a, 0.3, 0.27, y + 0.75, y + 1.66, ox, oy, oz, dx, dy, dz, t0, best ? best.t : most); if (t > t0) best = { t, o, rider: true }; } };
    for (const c of active) test(c, c.halfL, c.halfW, true); for (const p of nearParked) test(p, p.hl, p.hw, false); for (const p of leftHere) if (p.own) test(p, p.hl, p.hw, false); return best; }
  // a bullet in the bodywork or the glass. Fifteen of them stop a vehicle for good (well, for a minute)
  function shot(o, x, y, z) { if (o.burnt) return { glass: false, dead: false }; { const i = wheelAt(o, x, y, z); if (i >= 0) return { glass: false, dead: false, tyre: puncture(o, i) }; } if (o.fire) o.fire.wait -= 0.45;
    if (!pools[o.kind] || o.own) { if (o.hurt) o.hurt(x, y, z); if (o.own !== 'cycle') { o.shot = (o.shot || 0) + 1; if (o.shot >= lifeOf(o)) light(o, undefined, true); } return { glass: false, dead: false }; } o.shot = (o.shot || 0) + 1; const two = !!lies[o.kind], h = y - (o.y || 0), top = HIGH[o.kind], glass = !two && o.kind !== 'auto' && h > top * 0.6 && h < top * 0.95; if (!two) dent(o, x, z, glass ? 0.05 : 0.028 + 0.004 * Math.min(6, o.shot), h); if (o.shot >= lifeOf(o)) light(o, undefined, true); const dead = !two && o.shot >= lifeOf(o) - 5; if (o.e) { if (dead) { if (!o.stopped) { o.stopped = true; o.daze = 45; o.panic = 0; } else if (o.daze <= 0) { o.stopped = false; o.shot = 0; } } else o.panic = Math.max(o.panic || 0, 9); } return { glass, dead }; }
  // drivers who hear it put their foot down
  function alarm(x, z, r) { for (const c of active) { const d = Math.hypot(c.x - x, c.z - z); if (d > r || c.fall || c.push || c.daze > 0) continue; if (!(c.panic > 0)) { c.panic = 7 + hash(seed++) * 6; if (hash(seed++) < 0.45) c.honk = Math.min(c.honk, hash(seed++) * 0.5); } else c.panic = Math.max(c.panic, 6); } }
  return { update, shift, sitting, two: TWO, explode, evict, killSeat, puncture, blast, light, flying, lifeOf, leave, take, forget, beside, leftHere, hits, ray, shot, alarm, get hitAny() { return hitAny; }, dent, shove, knock, topple, events, cars, active, get parkedCount() { return nParked; }, parkStats, parked, get badLanes() { return badLanes; }, laneOk, get edges() { return edges; }, nodes, addRoads, removeRoads, parkSteps, unpark, settleSteps, get hitCar() { return hitCar; }, get tees() { return nTee; }, group, stats, get nearParked() { return nearParked; }, setPeople(p) { peopleRef = p; } };
}
