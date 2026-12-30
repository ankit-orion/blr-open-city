import { THREE } from './core.js';

// The player's motorbike: a black 1940s American V-twin, drawn here by hand from photographs of the type. Rigid frame,
// springer fork, balloon tyres on wire wheels, deep skirted mudguards, a two-piece teardrop tank with a dash between its
// halves, hand gear change, a dished leather saddle. Nearly everything on it is black; the metal that shows is the rims and
// spokes, the right-hand side of the engine and gearbox, and small fittings. No maker's name or badge anywhere.
//
// knuckleBuilder(K) is given the drawing helpers of vehicles.js (K) and returns (S) => void for its BUILDERS.
// Frame: metres, +Z forward, the bike's left on +X. The rider's clip is fitted to S.anchors: seat, grips and boards stay where they are.
//
// All opaque parts but the paint go to the `trim` slot and carry their own finish: a tag is [1, rgb, [roughness, metalness, grain]],
// which finish() writes to the `fin` attribute (x roughness, y metalness, z grain, w how open the spot is to the sky), read by knuckleMaterials().
// grain: 0 smooth, 1 sand-cast metal, 2 leather, 3 ribbed rubber, 4 tyre wall, 5 tyre tread, 6 brushed metal.
const fin = (v, rough, metal = 0, grain = 0) => [1, Array.isArray(v) ? v : [v, v, v], [rough, metal, grain]];
const B = {
  frame: fin(0.0055, 0.34), satin: fin(0.0075, 0.46), cast: fin(0.010, 0.58, 0, 1), fins: fin(0.0085, 0.52, 0.2, 1), in: fin(0.004, 0.8),
  blackChrome: fin([0.075, 0.075, 0.078], 0.2, 1), pipe: fin([0.050, 0.050, 0.052], 0.27, 1, 6), oil: fin([0.13, 0.13, 0.134], 0.23, 1, 6),
  alu: fin([0.80, 0.80, 0.79], 0.42, 1, 1), aluHi: fin([0.86, 0.86, 0.85], 0.28, 1, 6), nickel: fin([0.84, 0.825, 0.80], 0.17, 1), rim: fin([0.80, 0.80, 0.795], 0.17, 1), steel: fin([0.36, 0.36, 0.36], 0.33, 1, 6), zinc: fin([0.70, 0.70, 0.69], 0.3, 1),
  spoke: fin([0.86, 0.86, 0.85], 0.3, 1), chain: fin([0.20, 0.195, 0.19], 0.42, 1), chainHi: fin([0.42, 0.415, 0.41], 0.34, 1),
  tread: fin(0.0135, 0.93, 0, 5), wall: fin(0.0125, 0.74, 0, 4), rubber: fin(0.0095, 0.82, 0, 3), hose: fin(0.0075, 0.6), leather: fin([0.0125, 0.0105, 0.0095], 0.5, 0, 2),
  line: fin([0.40, 0.40, 0.39], 0.4, 0.6), red: fin([0.34, 0.008, 0.007], 0.24), cream: fin([0.52, 0.48, 0.36], 0.5), dial: fin(0.012, 0.35), ink: fin(0.01, 0.6), china: fin(0.72, 0.25), mirror: fin([0.50, 0.50, 0.50], 0.16, 1), brass: fin([0.62, 0.44, 0.2], 0.3, 1),
};

export function knuckleBuilder(K) {
  const { L, PAINT, GLASS, sg, sub, add3, mul, cross, dot, norm, lerp, lerp3, clamp, sq, RAD, key, skey, mk, flip, move, rot, loft, box, rbox, lathe, tube, bend, pipe, circle, blobZ, turned, ball, coil, capsule, valance, forkSoup, wheelSoup } = K;
  let LOD = 0;

  // ------------------------------------------------------------ small pieces
  const X1 = [1, 0, 0], X_ = [-1, 0, 0], Y1 = [0, 1, 0], Z1 = [0, 0, 1];
  const bolt = (S, c, ax, r = 0.006, h = r * 0.8, tag = B.zinc) => { if (!LOD) S.add(turned(c, ax, [[r * 1.35, 0], [r * 1.35, h * 0.25], [r, h * 0.25], [r, h * 0.9], [r * 0.8, h]], 6, () => tag, null, tag), 25); };
  const torus = (c, ax, R, r, n, tag) => { const u = norm(cross(Math.abs(ax[1]) < 0.9 ? Y1 : X1, ax)), v = cross(ax, u); return pipe(circle(c, u, v, R, n), r, 5, tag, { closed: true }); };
  // a closed outline [[z, y], ...] with its corners rounded
  function soften(P, r, k = 3) {
    const out = [], n = P.length;
    for (let i = 0; i < n; i++) {
      const p = P[i], a = P[(i + n - 1) % n], b = P[(i + 1) % n], la = Math.hypot(p[0] - a[0], p[1] - a[1]), lb = Math.hypot(p[0] - b[0], p[1] - b[1]), ra = Math.min(r, la * 0.46) / la, rb = Math.min(r, lb * 0.46) / lb;
      const A = [lerp(p[0], a[0], ra), lerp(p[1], a[1], ra)], C = [lerp(p[0], b[0], rb), lerp(p[1], b[1], rb)];
      for (let j = 0; j <= k; j++) { const t = j / k, s = 1 - t; out.push([s * s * A[0] + 2 * s * t * p[0] + t * t * C[0], s * s * A[1] + 2 * s * t * p[1] + t * t * C[1]]); }
    }
    return out;
  }
  const inset = (P, d) => { let area = 0; const n = P.length; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; } const s = area > 0 ? 1 : -1;
    return P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], tz = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tz, ty) || 1; return [p[0] - (s * ty * d) / l, p[1] + (s * tz * d) / l]; }); };
  // a cast cover: an outline in the ZY plane pushed out from x0 to x1, its outer edge rounded over `bev`; o.lip: a flange round its foot
  function cover(P, x0, x1, bev, tag, o = {}) {
    const d = Math.sign(x1 - x0), at = (x, q) => q.map(([z, y]) => [x, y, z]), R = [];
    if (o.lip) R.push(at(x0, inset(P, -o.lip)), at(x0 + d * (o.lipH || 0.006), inset(P, -o.lip)), at(x0 + d * (o.lipH || 0.006) * 1.2, P)); else R.push(at(x0, P));
    R.push(at(x1 - d * bev, P), at(x1 - d * bev * 0.62, inset(P, bev * 0.08)), at(x1 - d * bev * 0.29, inset(P, bev * 0.3)), at(x1 - d * bev * 0.07, inset(P, bev * 0.62)), at(x1, inset(P, bev)));
    return loft(R, { def: tag, capA: tag, capB: tag });
  }
  const along = (P, n) => { const L0 = [0]; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; L0.push(L0[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); } const out = []; for (let k = 0; k < n; k++) { const s = (L0[P.length] * (k + 0.5)) / n; let i = 0; while (L0[i + 1] < s) i++; const t = (s - L0[i]) / (L0[i + 1] - L0[i]), a = P[i], b = P[(i + 1) % P.length]; out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); } return out; };

  // ------------------------------------------------------------ wire wheel
  // balloon tyre with raised tread blocks, narrow polished rim, forty laced spokes with their nipples, hub, brake drum on the left
  function wheel(S, z, r, w, st) {
    const W = wheelSoup(S, 0, r, z), o2 = w / 2, rimR = 0.222;
    S.wheels.push({ x: 0, y: r, z, radius: r, width: w });
    if (LOD) {
      W.add(lathe([[rimR, -o2 * 0.8], [r - 0.02, -o2], [r, -o2 * 0.4], [r, o2 * 0.4], [r - 0.02, o2], [rimR, o2 * 0.8]], 0, r, z, 1, 12, () => B.tread, true), 50);
      W.add(lathe([[0, 0.02], [rimR, 0.014], [rimR, -0.014], [0, -0.02]], 0, r, z, 1, 12, (p) => (p === 1 ? null : B.rim)), 30);
      return;
    }
    const at = (rho, ph, a) => [a, r + rho * Math.sin(ph), z + rho * Math.cos(ph)];
    // the carcass, from bead to bead
    const crown = (a) => r - 0.0075 - 5.2 * a * a, half = [[rimR + 0.003, 0.60], [rimR + 0.012, 0.78], [rimR + 0.028, 0.94], [rimR + 0.046, 1.0], [rimR + 0.062, 0.985], [r - 0.031, 0.93], [crown(o2 * 0.8), 0.8], [crown(o2 * 0.55), 0.55], [crown(o2 * 0.25), 0.25]];
    const sec = [...half.map(([q, a]) => [q, -a * o2]), [crown(0), 0], ...half.slice().reverse().map(([q, a]) => [q, a * o2])], nS = sec.length;
    W.add(lathe(sec, 0, r, z, 1, 72, (p) => (p === nS - 1 ? null : p < 5 || p > nS - 7 ? B.wall : B.tread), true), 60);
    // tread: a rib of diamonds down the middle, a row of slanted blocks either side of it, square shoulder blocks hanging over the edge
    const tr = [], nB = 58, da = (2 * Math.PI) / nB;
    const block = (ph, P, h) => { // P: [[across, round], ...] corners
      const top = P.map(([a, f]) => at(crown(a) + h, ph + f * da, a)), low = P.map(([a, f]) => at(crown(a) - 0.002, ph + f * da * 1.1, a * 1.03)), m = P.length;
      const c = at(crown(P.reduce((s, q) => s + q[0], 0) / m) + h, ph, P.reduce((s, q) => s + q[0], 0) / m), n = sub(c, at(0, 0, c[0]));
      for (let i = 0; i < m; i++) { const j = (i + 1) % m; for (const t of [mk(c, top[i], top[j], B.tread), mk(top[i], low[i], low[j], B.tread), mk(top[i], low[j], top[j], B.tread)]) { const q = cross(sub(t.b, t.a), sub(t.c, t.a)), g = mul(add3(add3(t.a, t.b), t.c), 1 / 3); if (dot(q, add3(sub(g, c), mul(n, 0.02))) < 0) { const b = t.b; t.b = t.c; t.c = b; } tr.push(t); } }
    };
    for (let k = 0; k < nB; k++) {
      const ph = k * da;
      block(ph, [[-0.0115, 0], [0, -0.44], [0.0115, 0], [0, 0.44]], 0.0075);
      for (const s of [1, -1]) {
        block(ph + da * 0.5, [[s * 0.004, 0], [s * 0.016, -0.42], [s * 0.0285, -0.18], [s * 0.0285, 0.18], [s * 0.016, 0.42]], 0.0072);
        block(ph, [[s * 0.021, 0], [s * 0.031, -0.36], [s * 0.0465, -0.30], [s * 0.0465, 0.30], [s * 0.031, 0.36]], 0.0068);
        block(ph + da * 0.5, [[s * 0.041, -0.10], [s * 0.050, -0.36], [s * 0.0625, -0.34], [s * 0.0625, 0.34], [s * 0.050, 0.36], [s * 0.041, 0.10]], 0.0062);
      }
    }
    W.add(tr, 20);
    // rim: rolled edges, a well between them
    const R = [[rimR + 0.013, -0.0425], [rimR + 0.0125, -0.0465], [rimR + 0.008, -0.0485], [rimR + 0.001, -0.0465], [rimR - 0.004, -0.040], [rimR - 0.0065, -0.030], [rimR - 0.015, -0.020], [rimR - 0.0165, 0], [rimR - 0.015, 0.020], [rimR - 0.0065, 0.030], [rimR - 0.004, 0.040], [rimR + 0.001, 0.0465], [rimR + 0.008, 0.0485], [rimR + 0.0125, 0.0465], [rimR + 0.013, 0.0425]];
    W.add(lathe(R, 0, r, z, 1, 72, (p) => (p === R.length - 1 ? null : B.rim), true), 50);
    // hub, the flange of the right-hand spokes, the brake drum
    const dR = st.drum, H = [[0, -0.072], [0.013, -0.072], [0.016, -0.066], [0.016, -0.056], [0.027, -0.053], [0.052, -0.051], [0.053, -0.045], [0.034, -0.040], [0.027, -0.030], [0.026, 0.012], [0.040, 0.022], [dR - 0.008, 0.026], [dR, 0.031], [dR, 0.040], [dR + 0.004, 0.041], [dR + 0.004, 0.045], [dR, 0.046], [dR, 0.060], [0, 0.060]];
    W.add(lathe(H, 0, r, z, 1, 40, (p) => (p < 4 ? B.zinc : B.satin)), 35);
    for (let k = 0; k < 5; k++) { const a = (2 * Math.PI * k) / 5; bolt(W, at(0.037, a, -0.0515), X_, 0.0055, 0.005); }
    const nsp = 20, cr = 3 * ((2 * Math.PI) / nsp), rr = rimR - 0.0145, sp = [];
    for (const sd of [1, -1]) {
      const hubR = sd > 0 ? dR - 0.004 : 0.048, hubA = sd > 0 ? 0.0285 : -0.048, off = sd > 0 ? 0 : Math.PI / nsp;
      for (let j = 0; j < nsp; j++) {
        const h = (2 * Math.PI * j) / nsp + off, q = h + (j & 1 ? -cr : cr) * (sd > 0 ? 0.72 : 1), p0 = at(hubR, h, hubA + (j & 1 ? 0.0045 : -0.0045)), p1 = at(rr, q, sd * 0.011);
        sp.push(...tube(p0, p1, 0.0019, 0.0019, 5, B.spoke, { caps: false }), ...tube(lerp3(p1, p0, 0.085), p1, 0.003, 0.0036, 5, B.zinc, { caps: false }));
      }
    }
    W.add(sp, 75);
    W.add(tube(at(rimR - 0.012, 1.1, 0), at(rimR - 0.052, 1.1, 0), 0.0035, 0.003, 6, B.brass), 40); // valve
    if (st.sprocket) {
      const nt = 46, q = st.sprocket, ring = (a, d = 0) => { const o = []; for (let k = 0; k < nt * 2; k++) o.push(at(q - (k & 1 ? 0.0085 : 0) - d, (Math.PI * k) / nt, a)); return o; };
      W.add(loft([ring(0.0755), ring(0.0805)], { def: B.steel, capA: B.steel, capB: B.steel }), 25);
      W.add(lathe([[0.058, 0.060], [0.058, 0.083], [0.052, 0.086], [0, 0.086]], 0, r, z, 1, 24, () => B.satin), 35);
      for (let k = 0; k < 10; k++) { const a = (Math.PI * 2 * k) / 10; bolt(W, at(0.080, a, 0.0805), X1, 0.0045, 0.004); }
    }
  }

  // ------------------------------------------------------------ the whole bike
  return function buildKnuckle(S) {
    LOD = K.lod();
    const first = S.parts.length, r = 0.33, zF = 0.75, zR = -0.755, tw = 0.14;
    // steering: the head is at PV, raked 26 degrees. fk(x, up along the steering axis, ahead of it).
    const rake = 26 * RAD, PV = [0, 0.88, 0.40], AX = [0, Math.cos(rake), -Math.sin(rake)], FW = [0, Math.sin(rake), Math.cos(rake)];
    const fk = (x, s, t) => [x, PV[1] + s * AX[1] + t * FW[1], PV[2] + s * AX[2] + t * FW[2]];
    const sA = dot([0, r - PV[1], zF - PV[2]], AX), tA = dot([0, r - PV[1], zF - PV[2]], FW);
    wheel(S, zF, r, tw, { drum: 0.092 });
    wheel(S, zR, r, tw, { drum: 0.100, sprocket: 0.112 });
    const F = forkSoup(S, PV.slice(), AX.slice());
    const n6 = sg(6, 4), n8 = sg(8, 4), n10 = sg(10, 4), n12 = sg(12, 6);

    // ------------------------------------------------ springer fork (turns with the bars)
    const tC = 0.086, rf = [sA + 0.006, -0.030], ff = [sA + 0.004, 0.024]; // where the rigid leg and the spring leg end
    for (const sd of [1, -1]) {
      F.add(pipe(bend([fk(sd * 0.078, 0.062, 0.004), fk(sd * 0.084, -0.06, 0.004), fk(sd * 0.113, -0.22, -0.002), fk(sd * 0.117, rf[0], rf[1])], 0.05, 3), LOD ? 0.013 : [0.0125, 0.0130, 0.0138, 0.0142, 0.0142, 0.0142, 0.0140, 0.0138, 0.0135, 0.0105].slice(0, 10), n10, B.frame), 55);
      F.add(pipe(bend([fk(sd * 0.058, -0.205, tC), fk(sd * 0.098, -0.236, tC - 0.004), fk(sd * 0.113, -0.32, tC - 0.012), fk(sd * 0.117, ff[0], ff[1])], 0.03, 3), 0.0112, n10, B.frame), 55);
      // the rocker between their feet, carrying the axle
      F.add(pipe([fk(sd * 0.134, rf[0], rf[1]), fk(sd * 0.134, (rf[0] + ff[0]) / 2 - 0.003, (rf[1] + ff[1]) / 2), fk(sd * 0.134, ff[0], ff[1]), fk(sd * 0.134, sA, tA)], LOD ? 0.013 : [0.0125, 0.0115, 0.0125, 0.0155], n8, B.satin), 50);
      if (!LOD) for (const [s, t, q] of [[rf[0], rf[1], 0.0085], [ff[0], ff[1], 0.0085], [sA, tA, 0.0115]]) { F.add(tube(fk(sd * 0.105, s, t), fk(sd * 0.146, s, t), q * 0.8, q * 0.8, 8, B.zinc), 40); bolt(F, fk(sd * 0.146, s, t), [sd, 0, 0], q, q * 0.95, B.nickel); }
      // spring rods: a long spring above the lower bracket, a short one below, bright caps
      F.add(tube(fk(sd * 0.044, -0.215, tC), fk(sd * 0.044, 0.095, tC), 0.0075, 0.0075, n6, B.steel, { caps: false }), 50);
      F.add(coil(fk(sd * 0.044, -0.118, tC), fk(sd * 0.044, 0.082, tC), 0.0205, 0.0044, 13, B.satin), 70);
      F.add(coil(fk(sd * 0.044, -0.200, tC), fk(sd * 0.044, -0.136, tC), 0.0185, 0.0042, 5, B.satin), 70);
      F.add(turned(fk(sd * 0.044, 0.080, tC), AX, [[0.0235, 0], [0.0245, 0.003], [0.0245, 0.010], [0.019, 0.015], [0.0135, 0.0165], [0.0135, 0.027], [0.009, 0.0325], [0, 0.0335]], sg(14, 5), () => B.nickel, B.nickel, null), 40);
      if (!LOD) for (const s of [-0.128, -0.206]) F.add(turned(fk(sd * 0.044, s - 0.004, tC), AX, [[0.0235, 0], [0.0235, 0.008]], 14, () => B.satin, B.satin, B.satin), 40);
      F.add(turned(fk(sd * 0.078, 0.060, 0.004), AX, [[0.0185, 0], [0.0185, 0.012], [0.013, 0.017], [0.013, 0.027], [0.008, 0.031], [0, 0.032]], sg(12, 5), () => B.nickel), 40);
    }
    F.add(pipe([fk(-0.060, -0.205, tC), fk(0, -0.212, tC + 0.004), fk(0.060, -0.205, tC)], 0.0125, n8, B.frame), 50);
    { const a = fk(0, 0.052, 0.040), b = fk(0, -0.128, 0.040); // brackets at the top and bottom of the steering head
      F.add(rbox(a[0], a[1], a[2], 0.196, 0.022, 0.118, B.satin, { rx: -rake, r: 0.026, bev: 0.007 }), 50);
      F.add(rbox(b[0], b[1], b[2], 0.200, 0.024, 0.124, B.satin, { rx: -rake, r: 0.026, bev: 0.007 }), 50);
      F.add(turned(fk(0, 0.062, 0), AX, [[0.024, 0], [0.024, 0.010], [0.016, 0.014], [0.016, 0.024], [0.010, 0.028], [0, 0.029]], sg(12, 5), () => B.nickel), 40); }
    F.add(tube([-0.128, r, zF], [0.128, r, zF], 0.0085, 0.0085, 8, B.zinc), 40); // axle
    // the front brake's backing plate on the left: it does not turn with the wheel. Its lever and cable.
    if (!LOD) {
      F.add(turned([0.060, r, zF], X1, [[0.099, 0], [0.101, 0.003], [0.101, 0.009], [0.096, 0.013], [0.080, 0.016], [0.076, 0.020], [0.040, 0.024], [0.036, 0.030], [0.021, 0.032], [0.021, 0.044], [0, 0.044]], 40, () => B.satin, B.satin), 32);
      for (let k = 0; k < 6; k++) { const a = (Math.PI * 2 * k) / 6 + 0.4; bolt(F, [0.0755, r + 0.088 * Math.sin(a), zF + 0.088 * Math.cos(a)], X1, 0.0045, 0.004); }
      const c = [0.082, r - 0.066, zF - 0.012];
      F.add(turned(c, X1, [[0.011, -0.004], [0.011, 0.012], [0.007, 0.016], [0, 0.0165]], 10, () => B.nickel), 40);
      F.add(pipe([add3(c, [0.009, 0, 0]), add3(c, [0.010, -0.008, 0.028]), add3(c, [0.010, -0.010, 0.060])], [0.0075, 0.0055, 0.0065], 6, B.nickel), 50);
      F.add(pipe(bend([add3(c, [0.013, -0.008, 0.058]), [0.104, r + 0.02, zF + 0.055], [0.119, r + 0.15, zF - 0.02], fk(0.130, -0.28, 0.02), fk(0.116, -0.12, 0.03), fk(0.13, 0.03, 0.02), [0.235, 1.034, 0.285]], 0.09, 5), 0.0032, 5, B.hose), 60);
    }
    // handlebars: black, wide, pulled back to the rider; ribbed grips, polished levers
    const hb = [[0.052, 0.955, 0.372], [0.085, 1.0, 0.348], [0.19, 1.045, 0.318], [0.275, 1.045, 0.24], [0.40, 1.008, 0.09]];
    const hbAll = [...hb.slice().reverse().map((p) => [-p[0], p[1], p[2]]), ...hb];
    F.add(pipe(bend(hbAll, 0.06, 4), 0.0118, n10, B.frame), 60);
    const g0 = lerp3(hb[3], hb[4], 0.37), g1 = hb[4], gd = norm(sub(g1, g0));
    for (const sd of [1, -1]) {
      const mx = (p) => [sd * p[0], p[1], p[2]];
      F.add(rbox(sd * 0.060, 0.957, 0.369, 0.034, 0.036, 0.036, B.satin, { rx: -rake, r: 0.01, bev: 0.006 }), 50); // clamp
      if (LOD) { F.add(tube(mx(g0), mx(g1), 0.0175, 0.0175, 5, B.rubber), 50); continue; }
      const len = Math.hypot(...sub(g1, g0)), P = [[0.0195, 0], [0.0215, 0.002], [0.0215, 0.006], [0.0165, 0.008]]; for (let k = 0; k < 13; k++) { const a = 0.011 + (k * (len - 0.02)) / 13, e = (len - 0.02) / 13, q = 0.0172 + 0.0012 * Math.sin((Math.PI * k) / 12); P.push([q, a], [q, a + e * 0.62], [q - 0.0016, a + e * 0.68], [q - 0.0016, a + e * 0.95]); } P.push([0.0190, len - 0.008], [0.0195, len - 0.002], [0.016, len + 0.004], [0, len + 0.005]);
      F.add(turned(mx(g0), mx(gd), P, 16, () => B.rubber, B.rubber), 28);
      bolt(F, [sd * 0.060, 0.976, 0.361], AX, 0.005, 0.005);
      const l0 = add3(g0, [-0.030, 0.004, 0.018]);
      F.add(turned(mx(add3(g0, mul(gd, -0.040))), mx(gd), [[0.0155, 0], [0.0160, 0.003], [0.0160, 0.017], [0.0155, 0.020]], 12, () => B.nickel, B.nickel, B.nickel), 40);
      F.add(tube(mx(add3(g0, mul(gd, -0.03))), mx(l0), 0.008, 0.0065, 8, B.nickel), 40);
      { const A = [l0, add3(g0, [0.0, -0.001, 0.046]), add3(g0, [0.045, -0.006, 0.058]), add3(g1, [-0.012, -0.007, 0.052]), add3(g1, [0.004, -0.006, 0.046])]; F.add(pipe(bend(A, 0.02, 2).map(mx), 0.0052, 7, B.nickel), 60); F.add(ball(mx(A[4]), 0.0085, 10, B.nickel), 70); }
      F.add(pipe(bend([mx(add3(l0, [-0.004, 0, 0.004])), [sd * 0.235, 1.040, 0.306], [sd * 0.12, 0.985, 0.392], [sd * 0.05, 0.90, 0.420], [sd * 0.035, 0.83, 0.405]], 0.09, 5), 0.0032, 5, B.hose), 60);
    }
    // headlamp: deep black shell, thin bright ring, a silvered bowl and a bulb behind ribbed glass
    { const c = [0, 0.965, 0.628];
      F.add(turned(c, Z1, [[0, -0.146], [0.018, -0.1445], [0.040, -0.136], [0.060, -0.119], [0.0755, -0.094], [0.0855, -0.064], [0.0905, -0.032], [0.092, -0.008]], sg(40, 10), () => PAINT), 45);
      F.add(turned(c, Z1, [[0.092, -0.010], [0.0958, -0.009], [0.0972, -0.004], [0.0972, 0.002], [0.0945, 0.0065], [0.0895, 0.0075], [0.0885, 0.004], [0.0885, -0.004]], sg(44, 10), () => B.nickel), 45);
      if (LOD) F.add(turned(c, Z1, [[0.089, 0.004], [0, 0.016]], 10, () => L.headDim), 40);
      else {
        F.add(flip(turned(c, Z1, [[0.0885, -0.002], [0.080, -0.020], [0.066, -0.037], [0.046, -0.050], [0.024, -0.0575], [0, -0.060]], 40, () => B.mirror, B.mirror)).filter((t) => !(Math.abs(t.a[2] - t.b[2]) < 1e-6 && Math.abs(t.b[2] - t.c[2]) < 1e-6 && t.a[2] > c[2] - 0.01)), 60);
        F.add(ball([0, c[1], c[2] - 0.034], 0.011, 12, L.headLo), 70);
        F.add(turned(c, Z1, [[0.0886, 0.003], [0.075, 0.0088], [0.057, 0.0135], [0.036, 0.0168], [0.016, 0.0183], [0, 0.0185]], 40, () => GLASS), 70);
      }
      F.add(pipe(bend([fk(0, 0.050, 0.085), [0, 0.925, 0.500], [0, 0.915, 0.560], [0, 0.885, 0.585]], 0.03, 2), 0.0095, n6, B.satin), 50);
      F.add(tube([0, 0.868, 0.590], [0, 0.888, 0.590], 0.020, 0.013, n8, B.satin), 40);
      // horn under it: black case, bright ring, a grille of rings
      const h = [0, 0.782, 0.626];
      F.add(turned(h, Z1, [[0.018, -0.052], [0.030, -0.046], [0.045, -0.034], [0.051, -0.012], [0.052, 0]], sg(24, 8), () => B.satin, B.satin), 40);
      F.add(turned(h, Z1, [[0.0515, -0.003], [0.0540, 0], [0.0540, 0.004], [0.0505, 0.0075], [0.0470, 0.006]], sg(28, 8), () => B.nickel), 45);
      F.add(turned(h, Z1, [[0.0475, 0.002], [0, 0.0015]], sg(20, 8), () => B.in), 40);
      if (!LOD) {
        for (const q of [0.022, 0.034]) F.add(torus([0, h[1], h[2] + 0.0065], Z1, q, 0.0023, 24, B.nickel), 60);
        F.add(turned([0, h[1], h[2] + 0.004], Z1, [[0.0125, 0], [0.0125, 0.004], [0.008, 0.007], [0, 0.008]], 16, () => B.nickel), 40);
        for (let k = 0; k < 4; k++) { const a = (Math.PI / 2) * k + Math.PI / 4, q = [Math.cos(a), Math.sin(a)]; F.add(tube([q[0] * 0.012, h[1] + q[1] * 0.012, h[2] + 0.006], [q[0] * 0.049, h[1] + q[1] * 0.049, h[2] + 0.006], 0.0026, 0.0026, 5, B.nickel, { caps: false }), 40); }
      }
      F.add(pipe([fk(0, -0.208, tC), [0, 0.752, 0.588], [0, 0.772, 0.586]], 0.0075, n6, B.satin), 50); }
    // front mudguard: deep skirts, a thin silver line, a small bright lamp on top, stays to the fork feet
    const fFr = (a) => [key([[38, 0.392], [60, 0.400], [100, 0.402], [150, 0.375], [198, 0.360]], a) + (a < 48 ? 0.010 * sq((48 - a) / 10) : 0), 0.095 - (a < 62 ? 0.018 * sq((62 - a) / 24) : 0), key([[38, 0.054], [52, 0.082], [72, 0.108], [110, 0.118], [150, 0.135], [184, 0.142], [198, 0.118]], a)];
    F.add(valance(r, zF, 38, 198, sg(48, 10), fFr, PAINT, B.in, null), 40);
    const line = (Sx, cy, cz, f, a0, a1, d) => { if (LOD) return; for (const sd of [1, -1]) { const P = [], n = 44; for (let k = 0; k <= n; k++) { const a = lerp(a0, a1, k / n), [q, w] = f(a), rr = q - d; P.push([sd * (w + 0.0004), cy + rr * Math.sin(a * RAD), cz + rr * Math.cos(a * RAD)]); } Sx.add(pipe(P, 0.0019, 4, B.line), 80); } };
    line(F, r, zF, fFr, 41, 196, 0.048);
    if (!LOD) {
      const aL = 74, q = fFr(aL)[0], c = [0, r + (q - 0.004) * Math.sin(aL * RAD), zF + (q - 0.004) * Math.cos(aL * RAD)], tilt = (90 - aL) * RAD;
      const lampG = [...blobZ([[-0.062, -0.002, 0.004, 0.004], [-0.035, -0.004, 0.014, 0.012], [0.0, -0.005, 0.026, 0.020], [0.026, -0.005, 0.0325, 0.0235], [0.036, -0.004, 0.032, 0.0225]], 14, 2.1, B.nickel, { sub: 3, domeA: 0.004 })];
      F.add(rot(move(lampG, ...c), 'x', tilt, c), 60);
      F.add(rot(move(blobZ([[0.034, -0.002, 0.029, 0.020], [0.043, 0.001, 0.025, 0.0165], [0.048, 0.006, 0.019, 0.010]], 14, 2.1, L.headDim, { sub: 2, domeB: 0.002 }), ...c), 'x', tilt, c), 60);
      for (const sd of [1, -1]) for (const ad of [186, 56]) {
        const aa = ad * RAD, [fq, fw, fd] = fFr(ad), qq = fq - fd + 0.022, p1 = [sd * (fw + 0.003), r + qq * Math.sin(aa), zF + qq * Math.cos(aa)], p0 = ad > 90 ? fk(sd * 0.119, rf[0] + 0.03, rf[1] - 0.006) : [sd * 0.119, r + 0.012, zF + 0.012];
        F.add(tube(p0, p1, 0.0048, 0.0042, 6, B.satin), 40); bolt(F, add3(p1, [sd * 0.002, 0, 0]), [sd, 0, 0], 0.0055, 0.004);
      }
    }

    // ------------------------------------------------ frame: steering head, backbone, twin down tubes into a cradle, rigid rear triangle, with their lugs
    S.add(turned(fk(0, -0.108, 0), AX, [[0.031, 0], [0.033, 0.004], [0.033, 0.022], [0.0275, 0.030], [0.0275, 0.126], [0.033, 0.134], [0.033, 0.150], [0.031, 0.154]], sg(20, 6), () => B.frame, B.frame, B.frame), 40);
    S.add(pipe(bend([fk(0, 0.020, -0.02), [0, 0.745, 0.10], [0, 0.612, -0.170]], 0.10, 4), 0.019, n10, B.frame, { caps: false }), 55);
    S.add(tube([0, 0.625, -0.172], [0, 0.140, -0.115], 0.0175, 0.0175, n10, B.frame), 50);
    S.add(tube([-0.112, 0.592, -0.172], [0.112, 0.592, -0.172], 0.0155, 0.0155, n8, B.frame), 50);
    for (const z of [0.205, -0.33]) S.add(tube([-0.095, 0.130, z], [0.095, 0.130, z], 0.013, 0.013, n6, B.frame, { caps: false }), 50);
    for (const sd of [1, -1]) {
      S.add(pipe(bend([fk(sd * 0.026, -0.080, -0.010), [sd * 0.094, 0.225, 0.272], [sd * 0.095, 0.130, 0.195], [sd * 0.095, 0.130, -0.345], [sd * 0.124, r - 0.012, zR + 0.01]], 0.07, 4), 0.0165, n10, B.frame), 60);
      S.add(tube([sd * 0.112, 0.594, -0.165], [sd * 0.124, r + 0.010, zR + 0.01], 0.0145, 0.0145, n10, B.frame), 50);
      // axle plates
      S.add(cover(soften([[zR - 0.062, r - 0.022], [zR - 0.062, r + 0.018], [zR + 0.050, r + 0.052], [zR + 0.078, r + 0.030], [zR + 0.078, r - 0.032], [zR + 0.050, r - 0.048]], 0.016, 2), sd * 0.116, sd * 0.131, 0.003, B.frame), 40);
      if (LOD) continue;
      S.add(turned([sd * 0.112, 0.594, -0.165], norm(sub([sd * 0.124, r, zR], [sd * 0.112, 0.594, -0.165])), [[0.012, -0.026], [0.0195, -0.020], [0.0195, 0.026], [0.0150, 0.038]], 12, () => B.frame, B.frame, B.frame), 40);
      S.add(turned(fk(sd * 0.030, -0.094, -0.012), norm(sub([sd * 0.094, 0.225, 0.272], fk(sd * 0.026, -0.080, -0.010))), [[0.0215, 0], [0.0215, 0.024], [0.0170, 0.036]], 12, () => B.frame), 40);
      S.add(tube([sd * 0.131, r, zR], [sd * 0.150, r, zR], 0.0085, 0.0085, 8, B.zinc), 40); bolt(S, [sd * 0.131, r, zR], [sd, 0, 0], 0.0165, 0.011, B.nickel);
      bolt(S, [sd * 0.131, r + 0.022, zR + 0.050], [sd, 0, 0], 0.007, 0.006); bolt(S, [sd * 0.131, r - 0.018, zR + 0.052], [sd, 0, 0], 0.007, 0.006);
      S.add(tube([sd * 0.124, r + 0.002, zR - 0.055], [sd * 0.124, r + 0.002, zR - 0.090], 0.0042, 0.0042, 6, B.zinc), 40); // chain adjuster
    }
    S.add(tube([-0.116, r, zR], [0.116, r, zR], 0.0085, 0.0085, 6, B.zinc, { caps: false }), 40);

    // ------------------------------------------------ tank: two teardrop halves, the dash with its speedometer between them
    const TK = [[-0.180, 0.590, 0.612, 0.016], [-0.150, 0.582, 0.637, 0.036], [-0.08, 0.576, 0.680, 0.064], [0.0, 0.572, 0.722, 0.085], [0.10, 0.570, 0.764, 0.098], [0.20, 0.571, 0.789, 0.102], [0.285, 0.576, 0.797, 0.097], [0.335, 0.592, 0.784, 0.080], [0.362, 0.622, 0.757, 0.052]];
    const tkX = 0.077, tkP = 2.5, tkK = (j) => TK.map((k) => [k[0], k[j]]), tkB = tkK(1), tkT = tkK(2), tkW = tkK(3), tkTop = (z) => skey(tkT, z);
    for (const sd of [1, -1]) S.add(blobZ(TK, sg(32, 8), tkP, PAINT, { sub: 4, cx: sd * tkX, domeA: 0.012, domeB: 0.022 }), 60);
    const tkSide = (z, y) => { const yb = skey(tkB, z), yt = skey(tkT, z), v = clamp((y - (yb + yt) / 2) / ((yt - yb) / 2), -0.98, 0.98); return tkX + skey(tkW, z) * Math.pow(1 - Math.pow(Math.abs(v), tkP), 1 / tkP); };
    S.add(blobZ([[-0.05, 0.62, 0.706, 0.010], [0.03, 0.65, 0.750, 0.024], [0.11, 0.70, 0.800, 0.038], [0.18, 0.72, 0.840, 0.050], [0.245, 0.74, 0.872, 0.056], [0.290, 0.75, 0.878, 0.054], [0.316, 0.75, 0.862, 0.046]], sg(22, 6), 3.0, PAINT, { sub: 3, domeA: 0.006, domeB: 0.012 }), 50);
    if (!LOD) {
      const n = norm([0, 1, -0.52]), up = norm(cross(X_, n)), c = [0, 0.8685, 0.238], dl = (q, a, d) => add3(add3(c, mul(n, d)), add3([-q * Math.sin(a), 0, 0], mul(up, q * Math.cos(a)))); // a: clockwise from 12 as the rider sees it
      S.add(turned(c, n, [[0.0475, -0.014], [0.0475, 0.004], [0.0455, 0.0075], [0.0425, 0.0085], [0.0405, 0.006], [0.0405, 0.003]], 40, () => B.nickel), 45);
      S.add(turned(c, n, [[0.0410, 0.0030], [0.0275, 0.0030]], 40, () => B.cream), 30);
      S.add(turned(c, n, [[0.0277, 0.0034], [0, 0.0034]], 32, () => B.dial), 30);
      for (let k = 0; k <= 24; k++) { const a = (-130 + (260 * k) / 24) * RAD, big = !(k & 3); S.add(tube(dl(big ? 0.031 : 0.0345, a, 0.0033), dl(0.0385, a, 0.0033), big ? 0.0011 : 0.0006, big ? 0.0011 : 0.0006, 4, B.ink, { caps: false }), 40); }
      S.add(tube(dl(-0.008, -118 * RAD, 0.0048), dl(0.0335, -118 * RAD, 0.0048), 0.0013, 0.0005, 5, B.red), 40);
      S.add(turned(add3(c, mul(n, 0.003)), n, [[0.0042, 0], [0.0042, 0.003], [0, 0.0035]], 12, () => B.nickel), 40);
      const c2 = [0, 0.8185, 0.140]; // the switch and two small lamps behind it
      S.add(turned(c2, n, [[0.0135, -0.006], [0.0135, 0.002], [0.0100, 0.005], [0, 0.0055]], 18, () => B.nickel), 40); S.add(rbox(0, c2[1] + 0.0085, c2[2] - 0.004, 0.005, 0.009, 0.020, B.nickel, { rx: -0.48, r: 0.002, bev: 0.001 }), 40);
      for (const sd of [1, -1]) S.add(turned([sd * 0.021, 0.8330, 0.168], n, [[0.0068, -0.004], [0.0068, 0.002], [0.0050, 0.0045], [0, 0.0055]], 12, (s) => (s < 1 ? B.nickel : sd > 0 ? L.reflector : L.housing)), 45);
      // filler caps
      for (const sd of [1, -1]) { const z = 0.262, y = tkTop(z) - 0.006, x = sd * 0.092; S.add(turned([x, y, z], Y1, [[0.034, 0], [0.034, 0.005], [0.0275, 0.007], [0.0275, 0.012], [0.0290, 0.014], [0.0290, 0.0235], [0.0265, 0.0265], [0.012, 0.0285], [0, 0.029]], 28, (s) => (s < 2 ? B.satin : B.nickel)), 40); for (let k = 0; k < 18; k++) { const a = (Math.PI * 2 * k) / 18; S.add(box(x + 0.0290 * Math.cos(a), y + 0.0187, z + 0.0290 * Math.sin(a), 0.0024, 0.0085, 0.0024, B.nickel), 20); } }
      // on each side of the tank a plain bright strip that starts from a red enamel button (no lettering)
      for (const sd of [1, -1]) {
        const yb = 0.698, R = [], up2 = [0, 1, 0];
        for (let k = 0; k <= 12; k++) { const z = 0.012 + (0.200 * k) / 12, h = 0.0125 * Math.min(1, 0.35 + k / 5), y = yb - 0.0, o = (yy, d) => [sd * (tkSide(z, yy) + d), yy, z]; R.push([o(y - h, -0.002), o(y - h, 0.0022), o(y - h * 0.8, 0.0034), o(y + h * 0.8, 0.0034), o(y + h, 0.0022), o(y + h, -0.002)]); }
        S.add(loft(R, { def: B.aluHi, capA: B.aluHi, capB: B.aluHi }), 40);
        const z = 0.222, p = [sd * (tkSide(z, yb) - 0.0015), yb, z], p2 = [sd * tkSide(z + 0.02, yb), yb, z + 0.02], p3 = [sd * tkSide(z, yb + 0.02), yb + 0.02, z]; let nn = norm(cross(sub(p2, p), sub(p3, p))); if (nn[0] * sd < 0) nn = mul(nn, -1);
        S.add(turned(p, nn, [[0.0225, -0.003], [0.0225, 0.0045], [0.0205, 0.0062], [0.0190, 0.0058]], 28, () => B.nickel), 40); S.add(turned(p, nn, [[0.0192, 0.0055], [0.013, 0.0072], [0, 0.0080]], 24, () => B.red), 60);
      }
      // hand gear change on the left: gate, knob, bent lever, the long rod back to the gearbox
      const lx = 0.1895;
      S.add(box(lx - 0.006, 0.757, 0.262, 0.005, 0.012, 0.110, B.nickel), 30); for (const z of [0.212, 0.312]) { S.add(tube([lx - 0.030, 0.752, z], [lx - 0.006, 0.757, z], 0.004, 0.004, 6, B.nickel), 40); bolt(S, [lx - 0.0035, 0.757, z], X1, 0.0045, 0.004); }
      S.add(pipe(bend([[lx + 0.003, 0.806, 0.262], [lx + 0.002, 0.745, 0.264], [lx + 0.002, 0.640, 0.272], [0.158, 0.540, 0.288], [0.156, 0.522, 0.290]], 0.03, 3), [0.0042, 0.0042, 0.0042, 0.0048, 0.0048, 0.0048, 0.0048, 0.0050, 0.0050, 0.0050, 0.0050, 0.0050, 0.0052, 0.0052].slice(0, 14), 7, B.nickel), 60);
      S.add(ball([lx + 0.003, 0.816, 0.262], 0.0145, 16, B.dial), 70);
      S.add(turned([0.148, 0.528, 0.289], X1, [[0.009, 0], [0.009, 0.014], [0.006, 0.017], [0, 0.0175]], 12, () => B.nickel), 40);
      S.add(tube([0.163, 0.528, 0.289], [0.150, 0.396, -0.158], 0.0036, 0.0036, 7, B.nickel), 50);
      S.add(pipe([[0.152, 0.398, -0.160], [0.140, 0.372, -0.163], [0.110, 0.345, -0.172]], [0.0055, 0.0065, 0.008], 8, B.nickel), 50);
    }

    // ------------------------------------------------ saddle: a dished leather seat on its post and springs
    { const SE = [[-0.482, 0.772, 0.002, 0.090, 0.012], [-0.468, 0.768, 0.008, 0.140, 0.022], [-0.435, 0.754, 0.020, 0.178, 0.030], [-0.385, 0.742, 0.027, 0.194, 0.034], [-0.33, 0.736, 0.025, 0.188, 0.036], [-0.275, 0.734, 0.016, 0.162, 0.036], [-0.22, 0.732, 0.003, 0.118, 0.034], [-0.17, 0.726, -0.004, 0.078, 0.030], [-0.13, 0.717, -0.007, 0.052, 0.025], [-0.106, 0.706, -0.007, 0.034, 0.016]];
      const at = (z) => [1, 2, 3, 4].map((j) => skey(SE.map((q) => [q[0], q[j]]), z)), rings = [], edge = [[], []], nz = LOD ? 6 : 34;
      const xs = LOD ? [-1, -0.5, 0, 0.5, 1] : [-1, -0.93, -0.78, -0.58, -0.36, -0.14, 0.14, 0.36, 0.58, 0.78, 0.93, 1];
      for (let k = 0; k <= nz; k++) {
        const z = lerp(-0.482, -0.106, k / nz), [y, rise, w, th] = at(z), top = xs.map((u) => [u * w, y + rise * Math.pow(Math.abs(u), 2.4) - (Math.abs(u) > 0.9 ? th * (Math.abs(u) > 0.99 ? 0.30 : 0.07) : 0), z]), low = xs.slice().reverse().map((u) => [u * w * 0.95, y + rise * u * u * 0.8 - th * (Math.abs(u) > 0.99 ? 0.75 : 1), z]);
        rings.push([...top, ...low]); edge[0].push([-w * 0.985, y + rise - th * 0.32, z]); edge[1].push([w * 0.985, y + rise - th * 0.32, z]);
      }
      S.add(loft(rings, { def: B.leather, capA: B.leather, capB: B.leather, stripCaps: true }), 60);
      if (!LOD) {
        S.add(pipe([...edge[0].slice().reverse(), ...edge[1]], 0.0038, 6, B.leather), 80); // piping round the edge
      }
      S.add(tube([0, 0.705, -0.225], [0, 0.600, -0.172], 0.0115, 0.0115, n8, B.steel), 50);
      S.add(rbox(0, 0.690, -0.30, 0.060, 0.010, 0.24, B.satin, { rx: 0.05, r: 0.02, bev: 0.003 }), 45);
      if (!LOD) {
        S.add(tube([0, 0.692, -0.135], [0, 0.635, -0.120], 0.009, 0.009, 8, B.satin), 50); S.add(tube([-0.030, 0.690, -0.133], [0.030, 0.690, -0.133], 0.0075, 0.0075, 8, B.satin), 50);
        S.add(tube([-0.140, 0.590, -0.415], [0.140, 0.590, -0.415], 0.0085, 0.0085, 8, B.satin), 50);
        for (const sd of [1, -1]) {
          S.add(coil([sd * 0.118, 0.703, -0.418], [sd * 0.118, 0.600, -0.415], 0.0225, 0.0042, 6.5, B.blackChrome), 70); S.add(tube([sd * 0.118, 0.705, -0.418], [sd * 0.118, 0.590, -0.415], 0.0055, 0.0055, 6, B.steel), 50);
          S.add(tube([sd * 0.118, 0.703, -0.418], [sd * 0.118, 0.708, -0.418], 0.026, 0.026, 16, B.satin), 40); S.add(tube([sd * 0.132, 0.590, -0.415], [sd * 0.119, 0.466, -0.415], 0.0072, 0.0072, 7, B.frame, { caps: false }), 50);
        }
      }
    }
    // under it the oil tank: a round-backed can, dark and shiny, with its straps, cap and lines
    { const ring = (y, a, b) => { const o = [], n = sg(32, 8); for (let k = 0; k < n; k++) { const t = (Math.PI * 2 * k) / n, c = Math.cos(t), s = Math.sin(t), p = 2 / 3.2; o.push([a * Math.sign(c) * Math.pow(Math.abs(c), p), y, -0.303 + b * Math.sign(s) * Math.pow(Math.abs(s), p)]); } return o; };
      S.add(loft([[0.330, 0.090, 0.064], [0.334, 0.098, 0.073], [0.342, 0.102, 0.078], [0.440, 0.102, 0.078], [0.536, 0.102, 0.078], [0.545, 0.098, 0.073], [0.549, 0.090, 0.064]].map((q) => ring(...q)), { def: B.oil, capA: B.oil, capB: B.satin }), 50);
      if (!LOD) {
        for (const y of [0.366, 0.514]) S.add(loft([y - 0.006, y - 0.0055, y + 0.0055, y + 0.006].map((q, i) => ring(q, i === 1 || i === 2 ? 0.1040 : 0.1015, i === 1 || i === 2 ? 0.0800 : 0.0775)), { def: B.satin }), 40);
        S.add(turned([0.055, 0.548, -0.300], Y1, [[0.021, 0], [0.021, 0.004], [0.0165, 0.005], [0.0165, 0.013], [0.012, 0.016], [0, 0.017]], 18, () => B.nickel), 40);
        S.add(cover(soften([[-0.226, 0.366], [-0.226, 0.500], [-0.206, 0.500], [-0.206, 0.366]], 0.006, 2), 0.082, 0.112, 0.004, B.satin), 40); bolt(S, [0.112, 0.484, -0.216], X1, 0.005); bolt(S, [0.112, 0.382, -0.216], X1, 0.005); // cut-out box
        S.add(pipe(bend([[-0.050, 0.335, -0.262], [-0.062, 0.300, -0.200], [-0.090, 0.262, -0.118], [-0.098, 0.236, -0.092]], 0.03, 3), 0.0055, 7, B.hose), 60); S.add(pipe(bend([[-0.030, 0.335, -0.262], [-0.040, 0.310, -0.180], [-0.082, 0.285, -0.110], [-0.092, 0.266, -0.088]], 0.03, 3), 0.0055, 7, B.hose), 60);
      } }

    // ------------------------------------------------ engine: 45-degree V-twin
    const EY = 0.212, EZ = 0.07;
    const cyl = (sgn, d, off = 0, x = 0) => { const a = sgn * 22.5 * RAD; return [x, EY + d * Math.cos(a) - off * Math.sin(a), EZ + d * Math.sin(a) + off * Math.cos(a)]; };
    // case: two round halves with a joint, the sump under them
    S.add(turned([-0.075, EY + 0.012, EZ], X1, [[0.070, 0], [0.096, 0.006], [0.104, 0.018], [0.104, 0.068], [0.1085, 0.070], [0.1085, 0.080], [0.104, 0.082], [0.104, 0.128], [0.094, 0.142], [0.058, 0.150], [0.050, 0.164]], sg(40, 8), () => B.alu, B.alu, B.alu), 40);
    S.add(rbox(0, 0.140, EZ - 0.01, 0.130, 0.060, 0.200, B.alu, { r: 0.03, bev: 0.014 }), 50);
    if (!LOD) for (let k = 0; k < 11; k++) { const a = (-40 + k * 26) * RAD; bolt(S, [0.005, EY + 0.012 + 0.113 * Math.sin(a), EZ + 0.113 * Math.cos(a)], X1, 0.0055, 0.008); S.add(tube([-0.008, EY + 0.012 + 0.113 * Math.sin(a), EZ + 0.113 * Math.cos(a)], [0.007, EY + 0.012 + 0.113 * Math.sin(a), EZ + 0.113 * Math.cos(a)], 0.009, 0.009, 8, B.alu), 40); }
    const oval = (sgn, d, x, a, b, p, n) => { const o = []; for (let k = 0; k < n; k++) { const t = (Math.PI * 2 * k) / n, c = Math.cos(t), s = Math.sin(t); o.push(cyl(sgn, d, b * Math.sign(s) * Math.pow(Math.abs(s), 2 / p), x + a * Math.sign(c) * Math.pow(Math.abs(c), 2 / p))); } return o; };
    for (const sgn of [1, -1]) {
      const an = sgn * 22.5 * RAD, ax = [0, Math.cos(an), Math.sin(an)];
      S.add(turned(cyl(sgn, 0.085), ax, [[0.058, 0], [0.058, 0.030], [0.062, 0.031], [0.062, 0.040], [0.046, 0.041], [0.046, 0.235]], sg(28, 6), (s) => (s < 1 ? B.alu : B.fins)), 45);
      if (LOD) { S.add(turned(cyl(sgn, 0.13), ax, [[0.074, 0], [0.080, 0.17]], 6, () => B.fins, B.fins, B.fins), 30); S.add(loft([oval(sgn, 0.305, -0.066, 0.050, 0.064, 4, 6), oval(sgn, 0.372, -0.066, 0.050, 0.064, 4, 6)], { def: B.alu, capA: B.alu, capB: B.alu }), 40); continue; }
      const nf = 36;
      for (let k = 0; k < 10; k++) { const d = 0.134 + k * 0.0108, q = 0.0765 - (k < 2 ? 0.004 * (2 - k) : 0); S.add(turned(cyl(sgn, d), ax, [[0.044, 0], [q - 0.001, 0.0008], [q, 0.0018], [q - 0.001, 0.0028], [0.044, 0.0040]], nf, () => B.fins), 30); }
      for (let k = 0; k < 6; k++) { const d = 0.2465 + k * 0.0112, a = 0.083 + 0.004 * Math.min(k, 3), b = 0.079 + 0.002 * Math.min(k, 3); S.add(loft([oval(sgn, d, 0.004, 0.044, 0.044, 2, nf), oval(sgn, d + 0.0006, 0.004, a - 0.001, b - 0.001, 3, nf), oval(sgn, d + 0.0018, 0.004, a, b, 3, nf), oval(sgn, d + 0.0030, 0.004, a - 0.001, b - 0.001, 3, nf), oval(sgn, d + 0.0045, 0.004, 0.044, 0.044, 2, nf)], { def: B.fins }), 30); }
      S.add(loft([oval(sgn, 0.300, 0.012, 0.066, 0.060, 3, nf), oval(sgn, 0.334, 0.012, 0.064, 0.058, 3, nf), oval(sgn, 0.341, 0.012, 0.056, 0.050, 3, nf)], { def: B.fins, capB: B.fins }), 40);
      // rocker housing on the right: the bright cast box each pair of pushrods runs up into, with its nuts
      const RX = -0.066;
      S.add(loft([oval(sgn, 0.3035, RX, 0.049, 0.062, 5, nf), oval(sgn, 0.3045, RX, 0.054, 0.067, 5, nf), oval(sgn, 0.3115, RX, 0.054, 0.067, 5, nf), oval(sgn, 0.3130, RX, 0.049, 0.062, 5, nf), oval(sgn, 0.3480, RX, 0.049, 0.062, 5, nf), oval(sgn, 0.3490, RX, 0.0525, 0.0655, 5, nf), oval(sgn, 0.3550, RX, 0.0525, 0.0655, 5, nf), oval(sgn, 0.3590, RX, 0.0500, 0.0630, 5, nf), oval(sgn, 0.3730, RX, 0.0470, 0.0600, 5, nf), oval(sgn, 0.3790, RX, 0.0380, 0.0510, 4.5, nf)], { def: B.alu, capA: B.alu, capB: B.alu }), 40);
      for (const o of [-0.030, 0.030]) { S.add(turned(cyl(sgn, 0.3320, o, RX - 0.047), X_, [[0.0165, 0], [0.0165, 0.005], [0.0120, 0.007], [0.0120, 0.012], [0, 0.0125]], 6, () => B.nickel), 25); }
      for (const [o, x] of [[-0.058, RX - 0.040], [0.058, RX - 0.040], [-0.058, RX + 0.040], [0.058, RX + 0.040]]) bolt(S, cyl(sgn, 0.3550, o * 0.96, x), ax, 0.0050, 0.006);
      // pushrod tubes: a wide lower sleeve, a collar, a slim upper tube
      for (const o of [-1, 1]) {
        const p0 = [-0.098, 0.350, EZ + sgn * 0.036 + o * 0.0155], p1 = cyl(sgn, 0.306, o * 0.024, -0.090), d = norm(sub(p1, p0)), len = Math.hypot(...sub(p1, p0));
        S.add(turned(p0, d, [[0.0145, -0.014], [0.0145, 0.004], [0.0120, 0.006], [0.0105, 0.010], [0.0105, len * 0.46], [0.0130, len * 0.47], [0.0130, len * 0.53], [0.0085, len * 0.55], [0.0080, len * 0.90], [0.0110, len * 0.92], [0.0110, len]], 14, () => B.nickel), 40);
        S.add(turned([p0[0], p0[1] - 0.030, p0[2] - d[2] * 0.02], d, [[0.0165, 0], [0.0165, 0.016], [0.0185, 0.018], [0.0185, 0.025], [0.012, 0.027]], 6, () => B.alu), 25);
      }
      // spark plug on the left with its lead
      const g = cyl(sgn, 0.292, sgn * 0.028, 0.062), gv = norm([0.86, 0.34, sgn * 0.38]);
      S.add(turned(g, gv, [[0.0095, 0], [0.0095, 0.016], [0.0065, 0.018], [0.0062, 0.036], [0.0035, 0.038], [0.0035, 0.044], [0, 0.045]], 10, (s) => (s < 2 ? B.zinc : s < 4 ? B.china : B.brass)), 40);
      S.add(pipe(bend([add3(g, mul(gv, 0.042)), add3(g, add3(mul(gv, 0.072), [0, 0.006, 0])), [0.098, 0.548, EZ + sgn * 0.05], [0.060, 0.560, EZ - 0.10], [0.030, 0.520, -0.140]], 0.03, 3), 0.0034, 6, B.hose), 70);
    }
    if (!LOD) {
      // timing cover on the right, ribbed, screwed on all round; the tappet shelf above it
      const TC = soften([[-0.082, 0.302], [-0.012, 0.334], [0.140, 0.340], [0.212, 0.316], [0.242, 0.262], [0.222, 0.200], [0.146, 0.150], [-0.028, 0.150], [-0.082, 0.186]], 0.042, 5);
      S.add(cover(TC, -0.060, -0.119, 0.013, B.alu, { lip: 0.006, lipH: 0.022 }), 38);
      for (const p of along(inset(TC, 0.0075), 13)) bolt(S, [-0.1172, p[1], p[0]], X_, 0.0048, 0.0045);
      for (let k = 0; k < 5; k++) { const y = 0.182 + k * 0.0205, a = [-0.052, -0.058, -0.058, -0.052, -0.040][k], b = [0.150, 0.184, 0.203, 0.205, 0.196][k]; S.add(tube([-0.1188, y, a], [-0.1188, y, b], 0.0034, 0.0034, 6, B.aluHi), 50); }
      S.add(rbox(-0.084, 0.330, EZ, 0.056, 0.030, 0.150, B.alu, { r: 0.018, bev: 0.007 }), 45);
      // ignition timer, oil pump, breather
      const td = norm([-0.25, 1, 0.35]), tc = [-0.082, 0.318, 0.168]; S.add(turned(tc, td, [[0.020, 0], [0.020, 0.018], [0.027, 0.021], [0.028, 0.026], [0.028, 0.047], [0.024, 0.053], [0.010, 0.056], [0, 0.0565]], 22, (s) => (s < 2 ? B.alu : B.nickel)), 40);
      S.add(pipe(bend([add3(tc, mul(td, 0.050)), add3(tc, [-0.004, 0.090, 0.02]), [-0.050, 0.470, 0.150], [0.0, 0.540, 0.06]], 0.03, 3), 0.0030, 5, B.hose), 60);
      S.add(cover(soften([[-0.108, 0.196], [-0.108, 0.288], [-0.070, 0.288], [-0.070, 0.196]], 0.010, 2), -0.050, -0.104, 0.006, B.alu), 40); for (const [z, y] of [[-0.099, 0.207], [-0.099, 0.242], [-0.099, 0.277]]) bolt(S, [-0.104, y, z], X_, 0.0052, 0.005); S.add(turned([-0.090, 0.286, -0.090], Y1, [[0.0105, 0], [0.0105, 0.012], [0.0065, 0.014], [0.0065, 0.022], [0, 0.0225]], 6, () => B.zinc), 25);
      // round black air cleaner between the cylinders, its throat, the bright mixer body on the left
      S.add(pipe(bend([[0.044, 0.512, EZ - 0.008], [-0.020, 0.512, EZ - 0.008], [-0.092, 0.482, EZ - 0.012]], 0.04, 3), 0.020, 14, B.alu, { caps: false }), 55);
      S.add(turned([-0.090, 0.480, EZ - 0.012], X_, [[0.034, 0], [0.047, 0.003], [0.051, 0.007], [0.051, 0.030], [0.048, 0.036], [0.040, 0.0395], [0.038, 0.0385], [0.020, 0.0395], [0.018, 0.0425], [0, 0.043]], 40, () => B.satin, B.satin), 35); bolt(S, [-0.133, 0.480, EZ - 0.012], X_, 0.0062, 0.005, B.nickel);
      S.add(turned([0.058, 0.520, EZ - 0.066], Z1, [[0.013, 0], [0.013, 0.008], [0.021, 0.010], [0.021, 0.016], [0.0165, 0.019], [0.0175, 0.034], [0.0250, 0.042], [0.0250, 0.080], [0.0175, 0.088], [0.0165, 0.103], [0.021, 0.106], [0.021, 0.112], [0.013, 0.114], [0.013, 0.122]], 24, () => B.nickel, B.nickel, B.nickel), 40);
      S.add(turned([0.060, 0.502, EZ - 0.005], [0, -1, 0], [[0.0225, 0], [0.0225, 0.006], [0.0200, 0.008], [0.0200, 0.034], [0.0150, 0.040], [0.0060, 0.042], [0.0060, 0.048], [0, 0.0485]], 20, () => B.alu), 40); S.add(turned([0.060, 0.542, EZ - 0.005], Y1, [[0.0085, 0], [0.0085, 0.010], [0.0035, 0.012], [0.0035, 0.020]], 10, () => B.brass, null, B.brass), 40);
      S.add(pipe(bend([[0.060, 0.470, EZ + 0.010], [0.075, 0.470, EZ + 0.06], [0.070, 0.540, 0.20], [0.060, 0.582, 0.22]], 0.03, 3), 0.0036, 6, B.brass), 60);
      // engine plates to the frame
      for (const sd of [1, -1]) { S.add(cover(soften([[0.196, 0.128], [0.236, 0.150], [0.262, 0.196], [0.232, 0.212], [0.166, 0.176], [0.166, 0.128]], 0.008, 2), sd * 0.076, sd * 0.086, 0.002, B.satin), 40); bolt(S, [sd * 0.086, 0.158, 0.206], [sd, 0, 0], 0.0065); bolt(S, [sd * 0.086, 0.190, 0.236], [sd, 0, 0], 0.0065); }
      S.add(cover(soften([[-0.008, 0.545], [0.148, 0.545], [0.108, 0.596], [0.032, 0.596]], 0.012, 2), 0.004, -0.004, 0.002, B.satin), 40);
    }
    // generator across the front of the case; its strap and end cap; the clutch spring in front of the chain case
    S.add(turned([-0.050, 0.292, 0.196], X1, [[0.040, 0], [0.044, 0.004], [0.044, 0.026], [0.046, 0.027], [0.046, 0.036], [0.044, 0.037], [0.044, 0.112], [0.046, 0.113], [0.046, 0.122], [0.040, 0.134], [0.018, 0.140], [0, 0.141]], sg(32, 8), (s) => (s < 2 || s > 6 ? B.aluHi : B.satin), B.alu), 40);
    if (!LOD) {
      for (let k = 0; k < 3; k++) { const a = (Math.PI * 2 * k) / 3 + 0.5; bolt(S, [0.085, 0.292 + 0.028 * Math.sin(a), 0.196 + 0.028 * Math.cos(a)], X1, 0.004, 0.004); }
      S.add(coil([0.118, 0.268, 0.222], [0.118, 0.348, 0.094], 0.0110, 0.0023, 13, B.zinc), 70); S.add(tube([0.118, 0.252, 0.246], [0.118, 0.268, 0.222], 0.0035, 0.0035, 6, B.zinc), 40); S.add(tube([0.118, 0.348, 0.094], [0.112, 0.364, 0.068], 0.0035, 0.0035, 6, B.zinc), 40); S.add(ball([0.118, 0.250, 0.249], 0.0085, 10, B.satin), 70);
    }
    // primary chain case on the left: one long black pressing with its round covers and a raised diamond
    { const c0 = [0.028, 0.243, 0.080], c1 = [-0.276, 0.250, 0.092], n = sg(20, 4), cap = (x, g) => capsule(x, c0, c1, n, g);
      S.add(loft([cap(0.090, 0.005), cap(0.102, 0.005), cap(0.103, 0), cap(0.136, 0), cap(0.1435, -0.0022), cap(0.1485, -0.0080), cap(0.1500, -0.0160)], { def: B.satin, capA: B.satin, capB: B.satin }), 32);
      if (!LOD) {
        S.add(turned([0.150, 0.243, 0.030], X1, [[0.050, -0.002], [0.050, 0.004], [0.046, 0.0105], [0.036, 0.0140], [0.018, 0.0155], [0, 0.016]], 36, () => B.satin), 50);
        S.add(turned([0.150, 0.250, -0.277], X1, [[0.077, -0.002], [0.077, 0.0100], [0.0745, 0.0135], [0.0540, 0.0145], [0.0520, 0.0165], [0.0500, 0.0220], [0.0440, 0.0255], [0.0220, 0.0280], [0, 0.0285]], 44, () => B.satin), 35);
        for (let k = 0; k < 8; k++) { const a = (Math.PI * 2 * k) / 8 + 0.2; bolt(S, [0.1635, 0.250 + 0.0645 * Math.sin(a), -0.277 + 0.0645 * Math.cos(a)], X1, 0.0046, 0.0045, B.nickel); }
        const dz = -0.108, dy = 0.246, D = [[dz + 0.066, dy], [dz, dy + 0.066], [dz - 0.066, dy], [dz, dy - 0.066]]; for (let k = 0; k < 4; k++) S.add(tube([0.1498, D[k][1], D[k][0]], [0.1498, D[(k + 1) % 4][1], D[(k + 1) % 4][0]], 0.0024, 0.0024, 6, B.satin), 50); S.add(turned([0.1495, dy, dz], X1, [[0.0165, 0], [0.0165, 0.0030], [0.0130, 0.0045], [0, 0.0050]], 20, () => B.satin), 45); bolt(S, [0.1540, dy, dz], X1, 0.0062, 0.005);
        for (const p of along([...capsule(0, c0, c1, 12, 0.0005)].map((q) => [q[2], q[1]]), 14)) bolt(S, [0.102, p[1], p[0]], X1, 0.0040, 0.004, B.satin);
      } }
    // gearbox on the right: bright cast cover, a round boss, the kick starter
    S.add(rbox(0.005, 0.262, -0.222, 0.150, 0.150, 0.170, B.alu, { r: 0.03, bev: 0.016 }), 50);
    if (!LOD) {
      const GC = soften([[-0.306, 0.236], [-0.292, 0.302], [-0.238, 0.338], [-0.162, 0.330], [-0.138, 0.286], [-0.142, 0.208], [-0.196, 0.182], [-0.284, 0.190]], 0.026, 4);
      S.add(cover(GC, -0.066, -0.108, 0.011, B.alu, { lip: 0.005, lipH: 0.018 }), 38); for (const p of along(inset(GC, 0.006), 9)) bolt(S, [-0.1065, p[1], p[0]], X_, 0.0050, 0.005);
      S.add(turned([-0.106, 0.243, -0.196], X_, [[0.046, 0], [0.046, 0.008], [0.040, 0.013], [0.024, 0.015], [0.021, 0.028], [0.015, 0.031]], 30, () => B.aluHi, null, B.aluHi), 38); S.add(turned([-0.106, 0.300, -0.246], X_, [[0.018, 0], [0.018, 0.006], [0.013, 0.010], [0, 0.0105]], 20, () => B.aluHi), 40);
      S.add(pipe(bend([[-0.136, 0.243, -0.196], [-0.146, 0.262, -0.206], [-0.168, 0.330, -0.262], [-0.186, 0.452, -0.330]], 0.04, 3), [0.0125, 0.0105, 0.0100, 0.0095, 0.0090, 0.0085, 0.0082, 0.0080, 0.0080, 0.0080].slice(0, 10), 9, B.steel), 60);
      S.add(tube([-0.182, 0.452, -0.330], [-0.206, 0.452, -0.330], 0.0075, 0.0075, 8, B.steel), 40); S.add(turned([-0.202, 0.452, -0.330], X_, [[0.0125, 0], [0.0145, 0.004], [0.0125, 0.010], [0.0145, 0.018], [0.0125, 0.026], [0.0145, 0.034], [0.0125, 0.042], [0.0145, 0.050], [0.0145, 0.064], [0.011, 0.068], [0, 0.069]], 14, () => B.rubber), 40);
      S.add(coil([-0.112, 0.206, -0.196], [-0.126, 0.206, -0.196], 0.016, 0.0022, 2.5, B.zinc), 60);
    }

    // ------------------------------------------------ exhaust: black, two pipes into one, the silencer with its fishtail
    { const e = LOD ? 1 : 5, nn = sg(14, 5);
      const exF = bend([cyl(1, 0.276, 0.066, -0.050), cyl(1, 0.268, 0.108, -0.082), [-0.112, 0.372, 0.300], [-0.140, 0.180, 0.246], [-0.150, 0.140, 0.120], [-0.158, 0.136, -0.10], [-0.170, 0.136, -0.40]], 0.075, e); S.add(pipe(exF, 0.0185, nn, B.pipe, { caps: false }), 60);
      const exR = bend([cyl(-1, 0.276, -0.066, -0.050), cyl(-1, 0.262, -0.104, -0.080), [-0.118, 0.372, -0.156], [-0.140, 0.262, -0.116], [-0.158, 0.186, -0.134], [-0.164, 0.138, -0.215]], 0.055, e); S.add(pipe(exR, 0.0180, nn, B.pipe, { caps: false }), 60);
      if (!LOD) {
        for (const [p, d] of [[cyl(1, 0.276, 0.060, -0.050), norm(sub(cyl(1, 0.268, 0.108, -0.082), cyl(1, 0.276, 0.066, -0.050)))], [cyl(-1, 0.276, -0.060, -0.050), norm(sub(cyl(-1, 0.262, -0.104, -0.080), cyl(-1, 0.276, -0.066, -0.050)))]]) S.add(turned(p, d, [[0.026, 0], [0.026, 0.012], [0.023, 0.015], [0.023, 0.026], [0.0185, 0.028]], 18, () => B.satin), 40);
        S.add(turned([-0.1595, 0.136, -0.135], norm([-0.04, 0, -1]), [[0.0205, 0], [0.0230, 0.002], [0.0230, 0.018], [0.0205, 0.020]], 18, () => B.steel), 40); S.add(turned([-0.163, 0.136, -0.205], norm([-0.04, 0, -1]), [[0.0215, -0.016], [0.0225, 0], [0.0225, 0.040], [0.0190, 0.050]], 18, () => B.pipe), 45);
      }
      const ns = sg(24, 6), ring = (z, y, rx, ry, x = -0.176) => { const o = []; for (let k = 0; k < ns; k++) { const a = (2 * Math.PI * k) / ns; o.push([x + rx * Math.cos(a), y + ry * Math.sin(a), z]); } return o; };
      const M = [[-0.385, 0.136, 0.019, 0.019, -0.169], [-0.392, 0.136, 0.0235, 0.0235, -0.170], [-0.405, 0.136, 0.0235, 0.0235, -0.171], [-0.430, 0.137, 0.0305, 0.0305], [-0.445, 0.138, 0.0320, 0.0320], [-0.600, 0.143, 0.0320, 0.0320], [-0.604, 0.143, 0.0340, 0.0340], [-0.616, 0.143, 0.0340, 0.0340], [-0.620, 0.144, 0.0320, 0.0320], [-0.790, 0.149, 0.0320, 0.0320], [-0.815, 0.150, 0.0270, 0.0300], [-0.850, 0.152, 0.0200, 0.0310], [-0.900, 0.155, 0.0135, 0.0410], [-0.950, 0.158, 0.0095, 0.0540], [-0.956, 0.158, 0.0110, 0.0560], [-0.962, 0.158, 0.0095, 0.0550]];
      S.add(loft(M.map((m) => ring(...m)), { def: B.pipe, capA: B.pipe, capB: B.in }), 50);
      if (!LOD) for (const [z, y] of [[-0.610, 0.143], [-0.42, 0.137]]) { S.add(tube([-0.176, y + 0.030, z], [-0.128, y + 0.075 + (z < -0.5 ? 0.075 : -0.03), z - (z < -0.5 ? 0.09 : 0)], 0.0065, 0.0065, 6, B.satin), 40); bolt(S, [-0.176, y + 0.034, z], Y1, 0.0055); } }

    // ------------------------------------------------ footboards, pedals, stands
    for (const sd of [1, -1]) {
      const c = [sd * 0.24, 0.150, 0.135];
      S.add(rbox(c[0], c[1] - 0.004, c[2], 0.106, 0.008, 0.280, B.satin, { rx: -0.035, r: 0.034, bev: 0.0025 }), 45); S.add(rbox(c[0], c[1] + 0.005, c[2], 0.094, 0.012, 0.264, B.rubber, { rx: -0.035, r: 0.029, bev: 0.004 }), 45);
      if (LOD) continue;
      for (let k = 0; k < 7; k++) S.add(box(c[0] + sd * (k - 3) * 0.0115, c[1] + 0.0118, c[2], 0.0062, 0.0036, 0.236 - Math.abs(k - 3) * 0.008, B.rubber, { rx: -0.035, top: [0.7, 0.99] }), 30);
      for (const z of [0.055, 0.215]) { S.add(tube([sd * 0.095, 0.130, z], [sd * 0.198, 0.141, z], 0.0080, 0.0080, 8, B.satin, { caps: false }), 40); S.add(rbox(sd * 0.198, 0.139, z, 0.024, 0.012, 0.026, B.satin, { r: 0.005, bev: 0.003 }), 40); S.add(turned([sd * 0.095, 0.130, z], [sd, 0, 0], [[0.0225, -0.018], [0.0225, 0.010], [0.012, 0.018]], 12, () => B.frame), 40); }
      // brake pedal on the right, clutch rocker on the left
      S.add(pipe(bend([[sd * 0.180, 0.142, 0.235], [sd * 0.192, 0.170, 0.300], [sd * 0.240, 0.205, 0.320]], 0.03, 3), 0.0068, 8, B.steel), 60);
      S.add(rbox(sd * 0.245, 0.2125, 0.324, 0.066, 0.012, 0.044, B.rubber, { rx: -0.5, r: 0.012, bev: 0.004 }), 45); S.add(rbox(sd * 0.245, 0.2055, 0.3205, 0.070, 0.004, 0.048, B.steel, { rx: -0.5, r: 0.013, bev: 0.001 }), 45);
      S.add(turned([sd * 0.172, 0.141, 0.232], [sd, 0, 0], [[0.013, 0], [0.013, 0.018], [0, 0.0185]], 12, () => B.steel), 40);
      S.add(tube([sd * 0.170, 0.128, 0.222], [sd * 0.112, sd > 0 ? 0.156 : 0.134, sd > 0 ? -0.36 : -0.30], 0.0034, 0.0034, 6, B.zinc, { caps: false }), 40); // rod back to the rear brake or the clutch
    }
    if (!LOD) { S.add(pipe(bend([[0.095, 0.130, 0.120], [0.150, 0.112, 0.100], [0.205, 0.102, -0.170]], 0.03, 3), 0.0085, 8, B.satin), 60); S.add(rbox(0.208, 0.100, -0.182, 0.030, 0.009, 0.050, B.satin, { r: 0.010, bev: 0.003 }), 45); S.add(coil([0.118, 0.122, 0.112], [0.112, 0.132, 0.020], 0.0065, 0.0016, 12, B.zinc), 70); }
    // rear stand, folded up and clipped under the tail
    S.add(pipe(bend([[0.146, r - 0.026, zR + 0.012], [0.150, 0.283, -1.192], [-0.150, 0.283, -1.192], [-0.146, r - 0.026, zR + 0.012]], 0.035, 4), 0.0092, n8, B.satin), 60);

    // ------------------------------------------------ final drive on the left: gearbox sprocket, roller chain, the brake's backing plate and lever
    if (!LOD) {
      const cx = 0.078, gz = -0.240, gy = 0.252, gr = 0.036, sr = 0.1075, dz = gz - zR, dy = gy - r, D = Math.hypot(dz, dy), th = Math.atan2(dy, dz), ph = Math.acos((sr - gr) / D);
      const P = (c, q, a) => [cx, c[1] + q * Math.sin(a), c[0] + q * Math.cos(a)], path = [], push = (p) => path.push(p);
      const big = [zR, r], sm = [gz, gy]; // round the big sprocket the long way, then along, round the small one and back
      for (let k = 0; k <= 26; k++) push(P(big, sr, th + ph + ((2 * Math.PI - 2 * ph) * k) / 26));
      for (let k = 0; k <= 8; k++) push(P(sm, gr, th - ph + (2 * ph * k) / 8));
      const Ls = [0]; for (let i = 0; i < path.length; i++) Ls.push(Ls[i] + Math.hypot(...sub(path[(i + 1) % path.length], path[i])));
      const total = Ls[path.length], nl = 2 * Math.round(total / 0.0159 / 2), on = (s) => { s = ((s % total) + total) % total; let i = 0; while (Ls[i + 1] < s) i++; return lerp3(path[i], path[(i + 1) % path.length], (s - Ls[i]) / (Ls[i + 1] - Ls[i])); }, links = [];
      for (let k = 0; k < nl; k++) {
        const a = on((total * k) / nl), b = on((total * (k + 1)) / nl), out = k & 1, h = 0.0062, d = norm(sub(b, a)), up = [0, d[2], -d[1]];
        for (const sd of [1, -1]) { const x = sd * (out ? 0.0082 : 0.0058), R = (s) => [add3(add3(a, mul(d, -h * 0.6)), mul(up, -h * 0.72)), add3(add3(a, mul(d, -h * 0.6)), mul(up, h * 0.72)), add3(add3(b, mul(d, h * 0.6)), mul(up, h * 0.72)), add3(add3(b, mul(d, h * 0.6)), mul(up, -h * 0.72))].map((p) => [p[0] + x + s, p[1], p[2]]); links.push(...loft([R(0), R(sd * 0.0022)], { def: out ? B.chainHi : B.chain, capB: out ? B.chainHi : B.chain })); }
        links.push(...tube([a[0] - 0.006, a[1], a[2]], [a[0] + 0.006, a[1], a[2]], 0.0046, 0.0046, 5, B.chain, { caps: false }));
      }
      S.add(links, 25);
      S.add(turned([cx - 0.004, gy, gz], X1, [[gr, 0], [gr, 0.008]], 18, () => B.steel, B.steel, B.steel), 30);
      S.add(turned([0.0890, r, zR], X1, [[0.094, 0], [0.096, 0.002], [0.096, 0.007], [0.090, 0.010], [0.040, 0.014], [0.036, 0.020], [0.020, 0.022], [0.020, 0.028]], 36, () => B.satin, B.satin, B.satin), 32);
      const c = [0.100, r - 0.066, zR + 0.004]; S.add(turned(c, X1, [[0.0105, -0.004], [0.0105, 0.012], [0.006, 0.016], [0, 0.0165]], 10, () => B.nickel), 40); S.add(pipe([add3(c, [0.010, 0, 0]), add3(c, [0.011, 0.028, -0.010]), add3(c, [0.011, 0.056, -0.016])], [0.0068, 0.0055, 0.0065], 7, B.nickel), 50); S.add(pipe([add3(c, [0.013, 0.056, -0.016]), [0.112, 0.225, -0.60], [0.112, 0.156, -0.36]], 0.0034, 6, B.nickel), 60);
      // tool box on the right, with ribs and a lock
      const TB = soften([[-0.664, 0.270], [-0.676, 0.314], [-0.580, 0.366], [-0.462, 0.398], [-0.440, 0.380], [-0.440, 0.270]], 0.020, 4); S.add(cover(TB, -0.140, -0.186, 0.010, B.satin, { lip: 0.003, lipH: 0.018 }), 38);
      for (let k = 0; k < 3; k++) { const y = 0.293 + k * 0.022; S.add(tube([-0.1862, y, [-0.648, -0.640, -0.606][k]], [-0.1862, y, -0.460], 0.0028, 0.0028, 6, B.satin), 50); } S.add(turned([-0.186, 0.360, -0.505], X_, [[0.0095, 0], [0.0095, 0.004], [0.006, 0.006], [0, 0.0062]], 14, () => B.nickel), 40);
    }

    // ------------------------------------------------ rear mudguard: long, deep, flared tail; tail lamp and plate
    const fRr = (a) => [0.352 + (a > 150 ? 0.124 * Math.pow((a - 150) / 34, 1.7) : 0), 0.095 + (a > 150 ? (0.016 * (a - 150)) / 34 : 0), key([[10, 0.060], [26, 0.092], [45, 0.106], [140, 0.108], [165, 0.090], [184, 0.052]], a)];
    S.add(valance(r, zR, 10, 184, sg(56, 10), fRr, PAINT, B.in, null), 40); line(S, r, zR, fRr, 13, 181, 0.045);
    if (!LOD) for (const sd of [1, -1]) for (const [ad, z1] of [[92, 0], [168, 0]]) { const aa = ad * RAD, [q, w, d] = fRr(ad), qq = q - d + 0.018, p1 = [sd * (w + 0.003), r + qq * Math.sin(aa), zR + qq * Math.cos(aa)], p0 = ad < 100 ? [sd * 0.122, r + 0.046, zR + 0.024] : [sd * 0.126, r + 0.006, zR - 0.050]; S.add(tube(p0, p1, 0.0050, 0.0046, 7, B.satin), 40); bolt(S, add3(p1, [sd * 0.003, 0, 0]), [sd, 0, 0], 0.0055, 0.004); }
    S.add(turned([0, 0.470, -1.096], [0, 0, -1], [[0.030, -0.06], [0.031, 0.020], [0.0335, 0.022], [0.0335, 0.030], [0.030, 0.032], [0.027, 0.038], [0.016, 0.0425], [0, 0.044]], sg(24, 8), (s) => (s < 1 ? B.satin : s < 4 ? B.nickel : L.tail)), 45);
    { const up = norm([0, 1, 0.2]), pc = [0, 0.565, -1.072];
      S.plate([pc[0], pc[1], pc[2] - (LOD ? 0.02 : 0.006)], [-1, 0, 0], up, 0.19, 0.095, 'square');
      S.add(box(pc[0], pc[1], pc[2], 0.20, 0.105, 0.008, B.satin, { rx: 0.2 }), 30);
      if (!LOD) { for (const sd of [1, -1]) { S.add(tube([sd * 0.05, 0.595, -1.060], [sd * 0.05, 0.560, -0.99], 0.005, 0.005, 6, B.satin, { caps: false }), 40); bolt(S, [sd * 0.082, 0.565 + 0.036, -1.072 + 0.001], [0, 0.2, -1], 0.0042, 0.010); } } }

    S.anchors.seat = [0, 0.74, -0.30];
    S.anchors.gripL = [0.36, 1.021, 0.137]; S.anchors.gripR = [-0.36, 1.021, 0.137];
    S.anchors.footL = [0.24, 0.166, 0.135]; S.anchors.footR = [-0.24, 0.166, 0.135];
    S.anchors.eye = [0, 0.74 + 0.72, -0.30 + 0.10];
    S.bodyWidth = 0.82;
    if (!LOD && K.split()) shade(S.parts.slice(first), F.parts, K.split().wheels.map((w) => w.S.parts)); // only the pieces the player rides are drawn close up
  };

  // ------------------------------------------------------------ how much sky each corner sees
  // The bike is dropped into a grid of 15 mm cells; from every corner a few feelers go out up to 22 cm. The wheels turn, so
  // they are shaded by themselves only. Written to t.o = [a, b, c] (1 open, 0 shut in); finish() copies it to fin.w.
  function shade(body, fork, wheels) {
    const all = [...body, ...fork], H = 0.015, nx = 72, ny = 84, nz = 176, ox = -nx * H / 2, oy = -0.03, oz = -nz * H / 2, REACH = 14;
    const dirs = []; for (let k = 0; k < 26; k++) { const y = 1 - (2 * (k + 0.5)) / 26, q = Math.sqrt(1 - y * y), a = k * 2.399963; dirs.push([q * Math.cos(a), y, q * Math.sin(a)]); }
    const run = (parts, extra) => {
      const g = new Uint8Array(nx * ny * nz), put = (x, y, z) => { const i = Math.floor((x - ox) / H), j = Math.floor((y - oy) / H), k = Math.floor((z - oz) / H); if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) g[(k * ny + j) * nx + i] = 1; };
      for (const p of [...parts, ...extra]) for (const { a, b, c } of p.tris) { const m = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2])), n = Math.max(1, Math.ceil(m / 0.012)); for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v; put(a[0] * w + b[0] * u + c[0] * v, a[1] * w + b[1] * u + c[1] * v, a[2] * w + b[2] * u + c[2] * v); } }
      const seen = new Map();
      for (const p of parts) for (const t of p.tris) {
        const n = norm(cross(sub(t.b, t.a), sub(t.c, t.a))), o = [0, 0, 0], nk = (Math.round(n[0] * 2) + 2) * 25 + (Math.round(n[1] * 2) + 2) * 5 + Math.round(n[2] * 2) + 2;
        for (let q = 0; q < 3; q++) {
          const v = q === 0 ? t.a : q === 1 ? t.b : t.c, id = ((Math.round((v[0] + 1) * 160) * 400 + Math.round((v[1] + 0.2) * 160)) * 800 + Math.round((v[2] + 2) * 160)) * 125 + nk; let s = seen.get(id);
          if (s === undefined) {
            let shut = 0, sum = 0; const px = (v[0] + n[0] * 0.021 - ox) / H, py = (v[1] + n[1] * 0.021 - oy) / H, pz = (v[2] + n[2] * 0.021 - oz) / H;
            for (const d of dirs) { const w = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (w < 0.12) continue; sum += w; for (let e = 1; e <= REACH; e++) { const i = Math.floor(px + d[0] * e), j = Math.floor(py + d[1] * e), k = Math.floor(pz + d[2] * e); if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) break; if (g[(k * ny + j) * nx + i]) { shut += w * (1 - (e - 1) / REACH); break; } } }
            s = 1 - shut / (sum || 1); seen.set(id, s);
          }
          o[q] = s;
        }
        t.o = t.t === B.spoke ? [1, 1, 1] : o;
      }
    };
    run(all, []); for (const w of wheels) run(w, []);
  }
}

// ---------------------------------------------------------------- materials
// Made from the common set (M: createVehicleMaterials()): lamps and number plate are shared with it. The sky's colour is taken
// out of the reflections almost completely: black paint and bright metal under a deep blue sky otherwise read as navy.
export function knuckleMaterials(M) {
  const NOISE = `
varying vec4 vFin; varying vec3 vOb;
float knH( vec3 p ) { p = fract( p * 0.3183099 + vec3( 0.71, 0.113, 0.419 ) ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float knN( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( knH( i ), knH( i + vec3( 1, 0, 0 ) ), f.x ), mix( knH( i + vec3( 0, 1, 0 ) ), knH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( knH( i + vec3( 0, 0, 1 ) ), knH( i + vec3( 1, 0, 1 ) ), f.x ), mix( knH( i + vec3( 0, 1, 1 ) ), knH( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
vec3 knB( vec3 N, float h ) { vec3 P = - vViewPosition, dx = dFdx( P ), dy = dFdy( P ), r1 = cross( dy, N ), r2 = cross( N, dx ); float det = dot( dx, r1 ); vec3 g = sign( det ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 ); return normalize( abs( det ) * N - g ); }`;
  const grey = `#include <lights_fragment_maps>
  { const vec3 LW = vec3( 0.2126, 0.7152, 0.0722 ); radiance = mix( vec3( dot( radiance, LW ) ), radiance, 0.03 ); irradiance = mix( vec3( dot( irradiance, LW ) ), irradiance, 0.03 );
  #ifdef USE_CLEARCOAT
    clearcoatRadiance = mix( vec3( dot( clearcoatRadiance, LW ) ), clearcoatRadiance, 0.03 );
  #endif
  }`;
  const open = `#include <lights_fragment_end>
  { float kO = clamp( vFin.w, 0.0, 1.0 ); reflectedLight.indirectDiffuse *= kO; reflectedLight.indirectSpecular *= smoothstep( 0.0, 0.62, kO );
  #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect *= smoothstep( 0.0, 0.62, kO );
  #endif
  }`;
  const vert = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fin; varying vec4 vFin; varying vec3 vOb;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFin = fin; vOb = position;'); };
  // black enamel under a clear coat
  const paint = M.paint.clone(); paint.color.setHex(0x090909); paint.metalness = 0; paint.roughness = 0.5; paint.clearcoat = 1; paint.clearcoatRoughness = 0.09; paint.envMapIntensity = 0.8;
  paint.onBeforeCompile = (sh) => { vert(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE).replace('#include <lights_fragment_maps>', grey).replace('#include <lights_fragment_end>', open); };
  paint.customProgramCacheKey = () => 'knucklePaint';
  // everything else that is not lamp or glass
  const trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1 });
  trim.onBeforeCompile = (sh) => { vert(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE)
    .replace('#include <roughnessmap_fragment>', `float knG = floor( vFin.z + 0.5 ), knF = length( fwidth( vOb ) ), knA = knN( vOb * 38.0 ), knR = length( vOb.yz );
  float roughnessFactor = clamp( vFin.x * ( 0.82 + 0.36 * knA ) + ( knG == 1.0 ? 0.05 * knN( vOb * 420.0 ) : 0.0 ), 0.05, 1.0 );
  if ( knG == 5.0 ) diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.075, 0.066, 0.055 ), 0.42 * smoothstep( 0.35, 0.8, knN( vOb * 21.0 ) ) );
  if ( knG == 4.0 ) diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.06, 0.053, 0.045 ), 0.30 * smoothstep( 0.28, 0.33, knR ) * knA );
  if ( knG == 1.0 && vFin.y > 0.5 ) diffuseColor.rgb *= 0.90 + 0.12 * knN( vOb * 45.0 );`)
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFin.y;')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if ( knG == 1.0 ) { float k = 1.0 - smoothstep( 0.0010, 0.0030, knF ); if ( k > 0.0 ) normal = knB( normal, 0.00007 * k * ( knN( vOb * 620.0 ) + 0.5 * knN( vOb * 1300.0 ) ) ); }
  else if ( knG == 2.0 ) { float k = 1.0 - smoothstep( 0.0012, 0.0036, knF ); if ( k > 0.0 ) normal = knB( normal, 0.00075 * k * ( abs( knN( vOb * 300.0 ) - 0.5 ) + 0.5 * abs( knN( vOb * 620.0 ) - 0.5 ) ) ); }
  else if ( knG == 4.0 ) { float k = 1.0 - smoothstep( 0.0005, 0.0012, knF ); if ( k > 0.0 ) { float w = step( 0.262, knR ) * step( knR, 0.292 ), v = step( knR, 0.25 ); normal = knB( normal, k * ( 0.00022 * w * abs( sin( knR * 780.0 ) ) + 0.0006 * v * smoothstep( 0.3, 0.7, sin( knR * 900.0 ) ) ) ); } }`)
    .replace('#include <lights_fragment_maps>', grey).replace('#include <lights_fragment_end>', open); };
  trim.customProgramCacheKey = () => 'knuckleTrim';
  // the headlamp's glass: clear, moulded in flutes and bands (its middle is 85 mm above the steering head, about which the fork is drawn)
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x9a9fa2, roughness: 0.07, metalness: 0, ior: 1.52, envMapIntensity: 0.9, transparent: true, opacity: 0.26, premultipliedAlpha: true, depthWrite: false });
  glass.onBeforeCompile = (sh) => { sh.uniforms.uGlow = M.lights.userData.glow; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vOb = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow; float knL;\n' + NOISE.replace('varying vec4 vFin; ', '')).replace('#include <premultiplied_alpha_fragment>', '')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec2 q = vec2( vOb.x, vOb.y - 0.085 ); float band = floor( q.y / 0.021 + 0.5 ), f = abs( sin( q.x * ( mod( band, 2.0 ) < 0.5 ? 390.0 : 560.0 ) ) ), e = abs( fract( q.y / 0.021 + 0.5 ) - 0.5 ), k = 1.0 - smoothstep( 0.0010, 0.0032, length( fwidth( vOb ) ) ); knL = mix( 0.6, f, k ); normal = knB( normal, k * ( 0.0016 * f + 0.0010 * smoothstep( 0.40, 0.5, e ) ) ); diffuseColor.rgb *= 0.55 + 0.45 * knL; }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>').replace('#include <lights_fragment_maps>', grey)
      .replace('#include <opaque_fragment>', 'outgoingLight += vec3( 1.0, 0.93, 0.78 ) * uGlow * ( 0.10 + 0.30 * knL ) * exp( - 90.0 * dot( vOb.xy - vec2( 0.0, 0.085 ), vOb.xy - vec2( 0.0, 0.085 ) ) );\n#include <opaque_fragment>'); };
  glass.customProgramCacheKey = () => 'knuckleGlass';
  return { ...M, paint, trim, glass };
}
