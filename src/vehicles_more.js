// More kinds of vehicle for vehicles.js: two sports cars ('wedge', 'gt'), everyday cars ('crossover', 'classic', 'mpv',
// 'luxury'), a police SUV ('police') and three two-wheelers ('sportbike', 'commuter', 'escooter').
//
// moreVehicles(K) is given the drawing helpers of vehicles.js (K) and returns { kind: (S) => void, ... } for its BUILDERS,
// so everything written at the head of that file holds here too: metres, +Z forward, the vehicle's left on +X, parts by
// material, three levels of detail. All shapes are our own, in the general manner of each class; no maker's name or badge.
//
// The everyday cars are bodies of buildCar() with a face of their own: their lamps, grilles, bands and trims are `patch`es,
// pieces of surface laid a few millimetres proud of the body and following it round its corners.
// The two sports cars have a body builder of their own (lowBody), a net of lines running from nose to tail.

export function moreVehicles(K) {
  const { T, C, L, I, PAINT, GLASS, trim, metal, lamp, cabin, sg, sub, add3, mul, cross, dot, norm, dist, lerp, lerp3, clamp, sq, RAD, key, skey, ell, mk, flip, xf, move, mirrorX, rot,
    orientAway, orientDir, loft, box, rbox, lathe, tube, bend, pipe, circle, disc, quad, arcStrip, ringXY, ringXZ, ringZY, blobZ, slabX, carWheel, bikeWheel, stationList, archY, fullRing,
    liner, capGrid, buildCar, stalkMirror, forkSoup, wheelSoup, Soup } = K;
  let LOD = 0; // set for each build, see the end of this function

  const M = {
    bright: metal(0.74, 0.75, 0.77), grey: metal(0.34, 0.345, 0.36), darkFace: metal(0.10, 0.10, 0.11), spokeSide: metal(0.075, 0.075, 0.08), gun: metal(0.24, 0.24, 0.25), gold: metal(0.62, 0.44, 0.16), burnt: metal(0.42, 0.38, 0.40),
    satin: trim(0.035, 0.036, 0.039), mesh: trim(0.009, 0.009, 0.010), slat: trim(0.045, 0.046, 0.05), blue: trim(0.012, 0.05, 0.30), white: trim(0.72, 0.72, 0.70), red: trim(0.42, 0.012, 0.012), silver: trim(0.42, 0.43, 0.45), tyreLine: trim(0.02, 0.02, 0.021),
    lens: lamp(0.05, 0.052, 0.058), led: lamp(1.0, 0.98, 0.93), ledDim: lamp(0.62, 0.63, 0.64), beam: lamp(0.75, 0.76, 0.76), tail: lamp(0.55, 0.010, 0.010), tailHi: lamp(0.92, 0.025, 0.02), tailDark: lamp(0.16, 0.005, 0.006), blueLamp: lamp(0.02, 0.09, 0.85), redLamp: lamp(0.85, 0.012, 0.012), dish: lamp(0.46, 0.47, 0.48), lensLo: lamp(0.17, 0.175, 0.185),
    caliper: trim(0.55, 0.015, 0.012), caliperY: trim(0.70, 0.42, 0.01), orange: trim(0.80, 0.17, 0.02), orangeDk: trim(0.36, 0.07, 0.012), lime: trim(0.56, 0.74, 0.03),
    tan: cabin(0.22, 0.115, 0.055), cream: cabin(0.42, 0.36, 0.27), black: cabin(0.02, 0.02, 0.022), soft: cabin(0.032, 0.032, 0.035), wood: cabin(0.10, 0.042, 0.018), screen: lamp(0.012, 0.035, 0.06), needle: lamp(0.6, 0.6, 0.58), thread: cabin(0.30, 0.03, 0.02), khaki: cabin(0.14, 0.115, 0.075),
  };

  // ------------------------------------------------------------ laid-on pieces
  // A piece of surface following fn(a, b) -> [x, y, z] (the +X side of the body; negative a gives the other side of its centre line).
  // st: [[a, b0, b1], ...] the piece's outline as columns; o.proud: how far it stands off; o.bow: extra in the middle;
  // o.deep: how far its edges reach back in; o.nx, o.ny: steps between columns and up each column; o.raw: a is a plain coordinate, never mirrored.
  // fn.breaks: where the body's own mesh has its stations at reduced detail, so that a coarse piece bends where the body does.
  function patch(S, fn, sd, st, o) {
    if (LOD && fn.breaks) { const more = []; for (const v of fn.breaks) for (const a of v ? [v, -v] : [0]) for (let i = 1; i < st.length; i++) if (a > st[i - 1][0] + 0.03 && a < st[i][0] - 0.03) { const t = (a - st[i - 1][0]) / (st[i][0] - st[i - 1][0]); more.push([a, lerp(st[i - 1][1], st[i][1], t), lerp(st[i - 1][2], st[i][2], t)]); } if (more.length) st = [...st, ...more].sort((a, b) => a[0] - b[0]); }
    const nx = LOD ? 1 : o.nx || 2, ny = LOD ? (o.bow ? 2 : 1) : o.ny || 1, proud = LOD ? Math.max(o.proud || 0.003, 0.012) : o.proud || 0.003, deep = o.deep ?? 0.006, cols = [];
    for (let i = 0; i < st.length; i++) for (let j = 0; j < (i < st.length - 1 ? nx : 1); j++) { const q = st[i], w = st[i + 1] || q, t = j / nx; cols.push([lerp(q[0], w[0], t), lerp(q[1], w[1], t), lerp(q[2], w[2], t)]); }
    const f = (a, b) => { const p = fn(o.raw ? a : Math.abs(a), b); return a < 0 && !o.raw ? [-p[0], p[1], p[2]] : p; }, e = 0.004, cen = o.cen || [0, 0.55, 0];
    const top = [], low = [];
    for (const [a, b0, b1] of cols) {
      const A = [], B = [];
      for (let j = 0; j <= ny; j++) {
        const t = j / ny, b = lerp(b0, b1, t), p = f(a, b), du = sub(f(a + e, b), f(a - e, b)), dv = sub(f(a, b + e), f(a, b - e));
        let n = norm(cross(du, dv)); if (dot(n, [p[0] - cen[0], (p[1] - cen[1]) * 0.6, p[2] - cen[2]]) < 0) n = mul(n, -1);
        A.push(add3(p, mul(n, proud + (o.bow ? o.bow * 4 * t * (1 - t) : 0)))); B.push(add3(p, mul(n, -deep)));
      }
      top.push(A); low.push(B);
    }
    const out = [], nc = cols.length;
    const put = (a, b, c, d, dir, tag) => out.push(...orientDir([mk(a, b, c, tag), mk(a, c, d, tag)], dir));
    for (let i = 0; i < nc - 1; i++) for (let j = 0; j < ny; j++) put(top[i][j], top[i + 1][j], top[i + 1][j + 1], top[i][j + 1], sub(top[i][j], low[i][j]), o.tagAt ? o.tagAt(i / (nc - 1), j / ny) : o.tag);
    if (o.walls !== false && !(LOD && !o.keepWalls)) {
      const w = o.edge || o.tag;
      for (let i = 0; i < nc - 1; i++) { put(top[i][0], top[i + 1][0], low[i + 1][0], low[i][0], sub(top[i][0], top[i][ny]), w); put(top[i][ny], top[i + 1][ny], low[i + 1][ny], low[i][ny], sub(top[i][ny], top[i][0]), w); }
      for (let j = 0; j < ny; j++) { put(top[0][j], top[0][j + 1], low[0][j + 1], low[0][j], sub(top[0][j], top[1][j]), w); put(top[nc - 1][j], top[nc - 1][j + 1], low[nc - 1][j + 1], low[nc - 1][j], sub(top[nc - 1][j], top[nc - 2][j]), w); }
    }
    S.add(sd < 0 ? mirrorX(out) : out, o.crease || 40);
  }
  const both = (S, fn, st, o) => { for (const sd of [1, -1]) patch(S, fn, sd, st, o); };

  // The outside of a buildCar() body as functions of (a, y). front: a 0..1 from the middle of the nose to its edge, 1..2 round
  // the corner, then 2 + metres back along the flank; rear: the same from the tail. side(u, y): u metres back from the nose.
  function skinOf(sp, h) {
    const names = LOD ? ['lip', 'clad', 'crL', 'shS', 'belt', 'gM', 'fT'] : ['lip', 'lip2', 'mid', 'clad', 'cladT', 'crL', 'crH', 'shS', 'shM', 'belt', 'gB', 'gM', 'gT', 'fT'], memo = new Map();
    const poly = (u) => { const k = Math.round(u * 1e5); let q = memo.get(k); if (!q) { const P = h.at(u).P; q = names.map((n) => P[n]); memo.set(k, q); } return q; };
    const X = (u, y) => { const q = poly(u); if (y <= q[0][1]) return q[0][0]; for (let i = 1; i < q.length; i++) if (y <= q[i][1]) return lerp(q[i - 1][0], q[i][0], (y - q[i - 1][1]) / (q[i][1] - q[i - 1][1] || 1)); return q[q.length - 1][0]; };
    const end = (rear) => {
      const pl = rear ? sp.planR : sp.planF, bu = rear ? sp.bulgeR : sp.bulgeF, u0 = rear ? sp.Lb : 0, s = rear ? -1 : 1;
      const f = (a, y) => {
        if (a <= 1) return [a * X(u0, y), y, h.zOf(u0) + s * bu * (1 - a * a)];
        const d = a <= 2 ? pl.D * (1 - Math.cos((a - 1) * Math.PI / 2)) : pl.D + a - 2;
        return [X(rear ? sp.Lb - d : d, y), y, h.zOf(rear ? sp.Lb - d : d)];
      };
      f.breaks = [0, 0.56, 1, ...(rear ? [0.06, 0.16] : [0.06, 0.2]).filter((d) => d < pl.D).map((d) => 1 + Math.acos(1 - d / pl.D) * 2 / Math.PI), 2];
      return f;
    };
    const side = (u, y) => [X(u, y), y, h.zOf(u)]; side.breaks = h.us; return { X, front: end(false), rear: end(true), side };
  }

  // lettering out of plain strokes: each letter is a list of bars [x0, y0, x1, y1] in a box one wide and 1.5 high
  const LETTERS = { P: [[0, 0, 0.24, 1.5], [0.24, 1.26, 1, 1.5], [0.24, 0.6, 1, 0.84], [0.76, 0.84, 1, 1.26]], O: [[0, 0, 0.24, 1.5], [0.76, 0, 1, 1.5], [0.24, 1.26, 0.76, 1.5], [0.24, 0, 0.76, 0.24]], L: [[0, 0, 0.24, 1.5], [0.24, 0, 0.95, 0.24]],
    I: [[0.38, 0, 0.62, 1.5]], C: [[0, 0, 0.24, 1.5], [0.24, 1.26, 1, 1.5], [0.24, 0, 1, 0.24]], E: [[0, 0, 0.24, 1.5], [0.24, 1.26, 0.95, 1.5], [0.24, 0.64, 0.85, 0.86], [0.24, 0, 0.95, 0.24]] };
  // at(s, t) -> point on the body, s along the word as it is read, t up; w: a letter's width
  function letters(S, text, at, w, tag, dir) {
    const out = [], step = w * 1.28, x0 = -(text.length * step - step + w) / 2;
    [...text].forEach((ch, i) => { for (const [a, b, c, d] of LETTERS[ch]) { const P = (s, t) => at(x0 + i * step + s * w, t * w); out.push(...quad(P(a, b), P(c, b), P(c, d), P(a, d), tag, dir)); } });
    S.add(out, 30);
  }

  // ------------------------------------------------------------------ wheels
  // Cast wheel with faced spokes: bright on the front, dark at the sides. st: { rimFrac, n, w0, w1 (half widths at hub and rim),
  // fork (0..1: where each spoke splits in two), spread, face, side, dish, brake: { R, tag, at }, cap }
  function castWheel(S, x, z, r, w, side, st) {
    if (LOD) { carWheel(S, x, z, r, w, side, { rimFrac: st.rimFrac, color: st.loTag || M.grey }); return; }
    const n = st.segs || 26, o2 = w / 2, rimR = r * (st.rimFrac || 0.7), W = wheelSoup(S, x, r, z), face = st.face || M.bright, dark = st.side || M.spokeSide, deep = st.deep ?? 0.09, dish = st.dish ?? 0.03;
    const at = (rho, ph, a) => [x + side * a, r + rho * Math.sin(ph), z + rho * Math.cos(ph)];
    const prof = [[0, o2 - deep], [rimR - 0.028, o2 - deep], [rimR - 0.02, o2 - 0.03], [rimR - 0.006, o2 - 0.012], [rimR + 0.004, o2 - 0.004], [rimR + 0.012, o2 - 0.006], [lerp(rimR, r, 0.45), o2 + 0.004], [r - 0.02, o2 - 0.008], [r - 0.004, o2 - 0.026], [r, o2 - 0.05], [r, -o2 + 0.045], [r - 0.02, -o2 + 0.008], [0, -o2]];
    const lipT = st.lip || face, tg = [T.under, dark, dark, lipT, lipT, T.tyreWall, T.tyreWall, T.tyreWall, T.tyre, T.tyre, T.tyre, T.under];
    W.add(lathe(prof, x, r, z, side, n, (p) => tg[p]), 42);
    const ns = st.n || 5, rh = st.hubR || 0.05, ro = rimR - 0.012, w0 = st.w0 || 0.026, w1 = st.w1 || 0.018, out = [];
    // a spoke's front stands at depth af(rho): drawn in at the hub, out at the rim
    const af = (rho) => o2 - 0.016 - dish * sq(1 - clamp((rho - rh) / (ro - rh), 0, 1));
    const blade = (pts) => { // pts: [rho, angle, half width]
      const rings = pts.map(([rho, ph, hw], i) => {
        const c = at(rho, ph, 0), q = pts[Math.min(pts.length - 1, i + 1)], p = pts[Math.max(0, i - 1)], d = norm(sub(at(q[0], q[1], 0), at(p[0], p[1], 0))), t = [0, -d[2], d[1]], f = af(rho);
        const P = (s, a) => [c[0] + side * a, c[1] + t[1] * s, c[2] + t[2] * s];
        return [P(hw, f), P(-hw, f), P(-hw * 1.15, f - 0.012), P(-hw * 0.7, f - 0.04), P(hw * 0.7, f - 0.04), P(hw * 1.15, f - 0.012)];
      });
      out.push(...loft(rings, { tag: (s, i) => (i === 0 ? face : i === 3 ? null : dark) }));
    };
    for (let k = 0; k < ns; k++) {
      const ph = (2 * Math.PI * k) / ns + (st.phase ?? Math.PI / 2), tw = st.twist || 0;
      if (st.fork !== undefined) {
        const rm = lerp(rh, ro, st.fork), sp = (Math.PI / ns) * (st.spread || 0.55);
        if (st.fork > 0.05) blade([[rh * 0.8, ph, w0], [rm + 0.004, ph + tw * 0.5, w0 * 0.92]]);
        for (const s of [1, -1]) blade([[st.fork > 0.05 ? rm - 0.004 : rh * 0.8, ph + tw * 0.5 + s * (st.fork > 0.05 ? w0 * 0.45 / rm : sp * 0.7), w1 * 1.05], [ro, ph + tw + s * sp, w1]]);
      } else blade(tw ? [[rh * 0.8, ph, w0], [lerp(rh, ro, 0.5), ph + tw * 0.35, (w0 + w1) / 2], [ro, ph + tw, w1]] : [[rh * 0.8, ph, w0], [ro, ph, w1]]);
    }
    W.add(out, 28);
    const ah = af(rh);
    W.add(lathe([[0, ah + 0.006], [0.026, ah + 0.005], [0.03, ah + 0.001], [rh + 0.008, ah + 0.001], [rh + 0.014, ah - 0.03]], x, r, z, side, 10, (p) => (p === 0 ? st.cap || M.gun : p === 1 ? dark : face)), 35);
    const nn = st.nuts ?? 5; for (let k = 0; k < nn; k++) W.add(disc(at(0.041, (2 * Math.PI * (k + 0.5)) / nn + Math.PI / 2, ah + 0.0025), [side, 0, 0], 0.0065, 6, M.darkFace), 30);
    if (st.brake) {
      const bk = st.brake, a0 = o2 - deep + 0.008;
      W.add(lathe([[bk.R * 0.52, a0], [bk.R * 0.52, a0 + 0.014], [bk.R, a0 + 0.014], [bk.R, a0]], x, r, z, side, 18, (p) => (p === 3 || p === 0 ? null : C.disc), true), 30);
      const spl = K.split(), Hs = spl ? (spl.wheels[spl.wheels.length - 1].hub = new Soup()) : S, rings = [];
      for (let k = 0; k <= 3; k++) { const ph = ((z > 0 ? 180 : 0) - 30 + 20 * k) * RAD, e = k % 3 ? 0 : 0.012; rings.push([[bk.R * 0.56 + e, a0 - 0.01], [bk.R * 1.06 - e, a0 - 0.01], [bk.R * 1.08 - e, a0 + 0.028], [bk.R * 0.56 + e, a0 + 0.03]].map(([rho, a]) => at(rho, ph, a))); }
      Hs.add(loft(rings, { def: bk.tag || M.gun, capA: bk.tag || M.gun, capB: bk.tag || M.gun }), 45);
    }
    S.wheels.push({ x, y: r, z, radius: r, width: w });
  }
  // four of them for a buildCar() body (which is told to draw none of its own: axles: [])
  function carWheels(S, sp, h) {
    const wx = sp.hw - (sp.wheelIn ?? 0.02) - sp.tw / 2;
    for (const ax of sp.arches) for (const sd of [1, -1]) {
      if (sp.disc) carWheel(S, sd * wx, h.zOf(ax), sp.rT, sp.tw, sd, sp.disc); else castWheel(S, sd * wx, h.zOf(ax), sp.rT, sp.tw, sd, sp.cast);
      if (!LOD && sp.mud) S.add(box(sd * wx, sp.rT * 0.82, h.zOf(ax + sp.Ra - 0.006), sp.tw, sp.rT * 0.62, 0.008, T.flap), 30);
    }
  }

  // ------------------------------------------------------------------- cabin
  // Inside of a car: dashboard, screens, console, seats, steering wheel. sp.cab: { y: top of the driver's cushion, u: where it is,
  // wheel: [up, ahead] of the seat point (kept to what the seated people were posed for), rows: [[u, 2 | 1], ...], seat, dash: tags }
  function cabin2(S, sp, { at, zOf, yBelt }) {
    const c = sp.cab, seatTag = c.seat || I.seatGrey, dash = c.dash || I.dash, wIn = sp.W - 0.22, yD = yBelt(sp.cowl) - 0.015, xs = c.x || 0.225 * sp.W, u0 = sp.cowl, u1 = sp.cabinEnd;
    const yFl = c.y - 0.27, zS = zOf(c.u), wc = [-xs, c.y + c.wheel[0], zS + c.wheel[1]];
    S.add(box(0, yFl - 0.03, zOf((u0 + u1) / 2), wIn, 0.06, u1 - u0, I.floor, { faces: (f) => (f === 3 ? I.floor : null) }), 30);
    // dashboard: one profile pulled across the car, its rear edge just ahead of the steering wheel
    const zd = wc[2] + 0.17, zc = zOf(u0 + 0.03);
    const prof = LOD ? [[zc, yD - 0.05], [zd + 0.02, yD - 0.02], [zd + 0.03, yD - 0.24], [zc, yD - 0.24]] : [[zc, yD - 0.06], [zc - 0.12, yD - 0.02], [zd + 0.06, yD - 0.01], [zd + 0.015, yD - 0.025], [zd, yD - 0.06], [zd + 0.025, yD - 0.11], [zd + 0.02, yD - 0.17], [zd + 0.09, yD - 0.3], [zc, yD - 0.34]];
    S.add(slabX(prof, -wIn / 2, wIn / 2, dash), 40);
    if (!LOD) {
      if (c.trimTag) S.add(box(0, yD - 0.14, zd + 0.018, wIn - 0.06, 0.05, 0.012, c.trimTag), 30);
      S.add(rbox(-xs, yD + 0.012, zd + 0.05, 0.36, 0.05, 0.13, dash, { r: 0.05, bev: 0.02 }), 50); // hood over the instruments
      S.add(quad([-xs - 0.14, yD - 0.05, zd - 0.004], [-xs + 0.14, yD - 0.05, zd - 0.004], [-xs + 0.13, yD + 0.012, zd - 0.012], [-xs - 0.13, yD + 0.012, zd - 0.012], M.screen, [0, 0, -1]), 30);
      if (c.screen !== false) { S.add(rbox(0.02, yD + 0.025, zd + 0.02, 0.27, 0.012, 0.15, M.black, { rx: Math.PI / 2 - 0.15, r: 0.014, bev: 0.004 }), 40); S.add(rbox(0.02, yD + 0.026, zd + 0.0125, 0.25, 0.004, 0.13, M.screen, { rx: Math.PI / 2 - 0.15, r: 0.008, bev: 0.001 }), 40); }
      else for (const sd of [1, -1]) S.add(disc([-xs + sd * 0.07, yD - 0.018, zd - 0.014], [0, 0, -1], 0.028, 12, M.needle), 30);
      for (const x of [xs + 0.18, -xs - 0.18, 0.1, -0.1]) S.add(box(x, yD - 0.085, zd + 0.008, 0.1, 0.035, 0.02, M.black), 30);
      // console and selector
      S.add(rbox(0, yFl + 0.12, zOf(c.u) + 0.12, 0.2, 0.24, 0.95, M.soft, { r: 0.03, bev: 0.03 }), 45);
      S.add(tube([0, yFl + 0.24, zS + 0.36], [0, yFl + 0.33, zS + 0.35], 0.011, 0.02, 7, I.wheel), 45);
      S.add(rbox(0, yFl + 0.27, zS - 0.02, 0.17, 0.07, 0.3, seatTag, { r: 0.03, bev: 0.02 }), 50);
    }
    const seat = (x, u, w, bench) => {
      const y = c.y - 0.07 + (u > c.u + 0.3 ? c.rise || 0.015 : 0), z = zOf(u);
      S.add(rbox(x, y, z, w, 0.14, 0.5, seatTag, { r: 0.05, bev: 0.035 }), 55);
      S.add(rbox(x, y + (bench ? 0.31 : 0.33), z - 0.29, w, bench ? 0.56 : 0.6, 0.12, seatTag, { rx: bench ? -0.2 : -0.26, r: 0.045, bev: 0.05, top: [0.86, 1] }), 55);
      if (!LOD && !bench && c.side) for (const s of [1, -1]) S.add(rbox(x + s * (w / 2 - 0.045), y + 0.28, z - 0.24, 0.07, 0.42, 0.12, c.side, { rx: -0.26, r: 0.03, bev: 0.04 }), 55);
      if (!LOD || !bench) for (const hx of bench ? [-w * 0.32, w * 0.32] : [0]) S.add(rbox(x + hx, y + (bench ? 0.64 : 0.7), z - (bench ? 0.36 : 0.385), 0.25, bench ? 0.12 : 0.17, 0.1, seatTag, { rx: -0.2, r: 0.04, bev: 0.04 }), 55);
    };
    for (const [u, kind] of c.rows) { if (kind === 2) { seat(xs, u, 0.48, false); seat(-xs, u, 0.48, false); } else seat(0, u, wIn - 0.14, true); }
    if (!LOD) steering(S, wc, norm([0, 0.42, -1]), 0.175, c.rimTag || I.wheel, c.old);
    S.anchors.seat = [-xs, c.y, zS];
    S.anchors.eye = [-xs, Math.min(c.y + (c.eye || 0.72), key(sp.top, c.u) - 0.15), zS + 0.13];
  }
  // steering wheel facing along n, on its column; in the player's car it comes away so that it can turn
  function steering(S, c, n, R, tag, old) {
    const spl = K.split(), SW = spl ? (spl.steering = { S: new Soup(), pivot: c, axis: n }).S : S, uu = [1, 0, 0], vv = cross(n, uu), pt = (x, y, a) => add3(c, add3(mul(uu, x), add3(mul(vv, y), mul(n, a)))), up = vv[1] > 0 ? 1 : -1;
    SW.add(pipe(circle(c, uu, vv, R, 18), old ? 0.010 : 0.0145, 5, tag, { closed: true }), 60);
    const hub = (x0, y0, x1, y1, w) => { const d = norm([x1 - x0, y1 - y0, 0]), t = [-d[1] * w, d[0] * w]; SW.add(loft([[x0, y0, -0.012], [x1, y1, 0]].map(([x, y, a]) => [pt(x + t[0], (y + t[1]) * up, a + 0.008), pt(x - t[0], (y - t[1]) * up, a + 0.008), pt(x - t[0], (y - t[1]) * up, a - 0.008), pt(x + t[0], (y + t[1]) * up, a - 0.008)]), { def: old ? tag : M.black }), 30); };
    hub(0.03, 0, R - 0.004, 0.01, 0.016); hub(-0.03, 0, -R + 0.004, 0.01, 0.016); if (!old) hub(0, -0.03, 0, -R + 0.004, 0.014);
    SW.add(loft([[-0.03, 0.05], [0.004, 0.058], [0.014, 0.04]].map(([a, q]) => circle(pt(0, 0, a), uu, vv, q, 12)), { def: M.black, capA: M.black, capB: M.black }), 45);
    S.add(tube(add3(c, mul(n, -0.032)), add3(c, mul(n, -0.24)), 0.034, 0.045, 8, I.dark), 45);
    if (!old) for (const sd of [1, -1]) S.add(tube(add3(c, mul(n, -0.06)), add3(add3(c, mul(n, -0.065)), [sd * 0.13, 0.01, 0]), 0.008, 0.006, 5, M.black), 40);
  }

  // what every everyday car here has in common: no lamps, grille or wheels from buildCar() itself
  const plainFace = { grille: false, intake: false, fog: false, lamps: false };
  const noLamps = (sp) => (u, zone) => (zone === 'sho' && (u < sp.lampF.len || u > sp.Lb - sp.lampR.len) ? PAINT : null);
  // a row of light: projector lenses set into a dark housing under clear glass
  function eyes(S, fn, sd, list, tag = M.beam, d = 0.0045) { if (!LOD) for (const [a, y, R] of list) { const p = fn(a, y), q = fn(a + 0.01, y), t = norm(sub(q, p)), n = norm([-t[2], 0, t[0]]), nn = n[2] * Math.sign(p[2]) < 0 ? mul(n, -1) : n, c = add3(p, mul(nn, d)), m = (v) => [sd * v[0], v[1], v[2]]; S.add(disc(m(c), m(nn), R, 14, C.chrome), 30); S.add(disc(m(add3(c, mul(nn, 0.0015))), m(nn), R * 0.78, 14, tag), 30); } }

  // --------------------------------------------------------------- crossover
  // A small high-riding hatch: thin running lights up by the bonnet, the main lamps low in the corners, a black "floating" roof.
  const CROSSOVER = {
    Lb: 3.94, W: 1.78, rT: 0.335, tw: 0.215, bulgeF: 0.075, bulgeR: 0.045, bumpOut: 0, tumble: 0.29, archGap: 0.055, flare: 0.016, flareW: 0.07, cladding: true,
    arches: [0.80, 3.34], axles: [],
    floor: [[0, 0.33], [0.05, 0.295], [0.14, 0.26], [0.3, 0.235], [0.42, 0.22], [3.62, 0.22], [3.80, 0.27], [3.89, 0.32], [3.94, 0.38]],
    clad: [[0, 0.44], [0.3, 0.43], [0.46, 0.38], [3.5, 0.38], [3.72, 0.46], [3.94, 0.52]],
    crease: [[0, 0.69], [0.5, 0.75], [1.1, 0.78], [2.3, 0.80], [3.3, 0.90], [3.94, 0.86]],
    belt: [[0, 0.845], [0.03, 0.89], [0.08, 0.922], [0.18, 0.95], [0.55, 0.99], [1.04, 1.025], [2.4, 1.05], [3.1, 1.105], [3.56, 1.13], [3.80, 1.11], [3.89, 1.06], [3.94, 0.985]],
    top: [[0, 0.89], [0.03, 0.935], [0.08, 0.968], [0.18, 0.998], [0.55, 1.045], [1.04, 1.08], [1.70, 1.52], [2.25, 1.575], [2.9, 1.555], [3.24, 1.515], [3.78, 1.165], [3.89, 1.11], [3.94, 1.035]],
    crown: [[0, 0.02], [0.55, 0.035], [1.04, 0.035], [1.70, 0.035], [3.24, 0.03], [3.78, 0.02], [3.94, 0.012]],
    planF: { c: 0.27, D: 0.46 }, planR: { c: 0.18, D: 0.34 },
    cowl: 1.04, header: 1.70, rearScreen: [3.27, 3.76],
    panes: [[1.25, 2.12], [2.20, 2.90], [2.98, 3.26]], blackPillars: true,
    doors: [1.16, 2.16, 3.02], handles: [2.02, 2.84], bonnetLine: 0.10,
    lampF: { len: 0.24, h: 0.10 }, lampR: { len: 0.2, h: 0.15, tip: 0.10 }, bumpF: 0.26, bumpR: 0.2,
    cabinEnd: 3.84, rearWiper: true, mirrorTag: T.gloss, plateFdy: -0.02, plateRdy: -0.155, reflectors: false, exhaust: false, fill: 0.62,
    cab: { y: 0.63, u: 2.02, wheel: [0.415, 0.47], rows: [[2.02, 2], [2.82, 1]], seat: M.soft, trimTag: M.silver },
    cast: { n: 5, fork: 0.42, spread: 0.62, w0: 0.03, w1: 0.017, rimFrac: 0.71, brake: { R: 0.14 } },
  };
  function buildCrossover(S) {
    const sp = { ...CROSSOVER }, no = noLamps(sp);
    sp.front = { ...plainFace, tag: (zone) => (zone === 'under' ? T.under : zone === 'lip' || zone === 'low' || zone === 'cline' ? T.clad : PAINT) };
    sp.rearTag = (zone, name) => (zone === 'under' ? T.under : name === 'crL' || zone === 'sho' ? PAINT : null);
    sp.tagX = (u, zone) => no(u, zone) || ((zone === 'roof' || zone === 'rail' || zone === 'strip') && u > sp.header && u < sp.rearScreen[0] ? T.gloss : zone === 'rail' && u > sp.cowl && u < sp.rearScreen[1] ? T.gloss : null);
    sp.cabinFn = cabin2;
    const h = buildCar(S, sp), B = skinOf(sp, h), F = B.front, R = B.rear;
    carWheels(S, sp, h);
    // face: a gloss bar joining two thin running lights; lamps low in dark corners; mesh and a skid plate below
    patch(S, F, 1, [[-0.64, 0.775, 0.825], [-0.5, 0.745, 0.83], [0, 0.735, 0.832], [0.5, 0.745, 0.83], [0.64, 0.775, 0.825]], { tag: T.gloss, proud: 0.004, nx: 3 });
    both(S, F, [[0.62, 0.772, 0.832], [1.0, 0.79, 0.852], [1.5, 0.822, 0.895], [1.95, 0.862, 0.90]], { tag: T.gloss, proud: 0.0035, nx: 4 });
    both(S, F, [[0.64, 0.80, 0.822], [1.0, 0.815, 0.841], [1.5, 0.845, 0.877], [1.9, 0.872, 0.892]], { tag: L.headLo, proud: 0.008, nx: 4 });
    if (!LOD) for (const [a, b] of [[0.66, 0.92], [0.95, 1.25], [1.28, 1.62]]) both(S, F, [[a, lerp(0.805, 0.852, clamp((a - 0.64) / 1.2, 0, 1)), lerp(0.819, 0.875, clamp((a - 0.64) / 1.2, 0, 1))], [b, lerp(0.805, 0.852, clamp((b - 0.64) / 1.2, 0, 1)), lerp(0.819, 0.875, clamp((b - 0.64) / 1.2, 0, 1))]], { tag: M.led, proud: 0.0095, nx: 3, walls: false });
    both(S, F, [[0.66, 0.50, 0.66], [0.8, 0.485, 0.685], [1.2, 0.50, 0.70], [1.52, 0.56, 0.68]], { tag: T.gloss, proud: 0.006, nx: 4 });
    for (const sd of [1, -1]) eyes(S, F, sd, [[0.82, 0.60, 0.044], [1.05, 0.605, 0.044]]);
    both(S, F, [[0.72, 0.535, 0.665], [1.2, 0.54, 0.675]], { tag: LOD ? L.headLo : GLASS, proud: 0.013, nx: 4, walls: false });
    if (!LOD) both(S, F, [[1.24, 0.565, 0.655], [1.42, 0.585, 0.65]], { tag: L.amber, proud: 0.009, nx: 2 });
    patch(S, F, 1, [[-0.62, 0.47, 0.50], [-0.52, 0.44, 0.60], [0.52, 0.44, 0.60], [0.62, 0.47, 0.50]], { tag: M.mesh, proud: 0.004, nx: 6 });
    if (!LOD) for (const y of [0.475, 0.51, 0.545, 0.58]) patch(S, F, 1, [[-0.51, y - 0.004, y + 0.004], [0.51, y - 0.004, y + 0.004]], { tag: M.slat, proud: 0.010, nx: 8 });
    patch(S, F, 1, [[-0.58, 0.35, 0.385], [-0.45, 0.34, 0.41], [0.45, 0.34, 0.41], [0.58, 0.35, 0.385]], { tag: M.silver, proud: 0.014, nx: 4 });
    // tail: lamps joined by a dark bar, the hatch's shut lines, bumper with a silver plate
    patch(S, R, 1, [[-0.52, 0.905, 0.95], [0.52, 0.905, 0.95]], { tag: T.gloss, proud: 0.004, nx: 8 });
    both(S, R, [[0.5, 0.90, 0.955], [0.8, 0.885, 0.965], [1.0, 0.86, 0.975], [1.5, 0.87, 0.99], [1.95, 0.93, 0.985]], { tag: M.tailDark, proud: 0.006, nx: 4 });
    if (!LOD) {
      both(S, R, [[0.52, 0.92, 0.938], [1.0, 0.925, 0.947], [1.5, 0.935, 0.962], [1.85, 0.95, 0.972]], { tag: M.tailHi, proud: 0.0085, nx: 4 });
      both(S, R, [[0.84, 0.89, 0.912], [1.0, 0.875, 0.912], [1.35, 0.88, 0.92]], { tag: M.tail, proud: 0.0085, nx: 3 });
      both(S, R, [[0.66, 0.896, 0.912], [0.82, 0.89, 0.912]], { tag: L.white, proud: 0.0085, nx: 2 });
      patch(S, R, 1, [[-0.86, 0.625, 0.631], [0.86, 0.625, 0.631]], { tag: T.gap, proud: 0.0015, nx: 10, walls: false });
      both(S, R, [[0.78, 0.545, 0.575], [1.2, 0.55, 0.578]], { tag: L.reflector, proud: 0.006, nx: 3 });
      patch(S, R, 1, [[-0.3, 0.70, 0.755], [-0.27, 0.69, 0.865], [0.27, 0.69, 0.865], [0.3, 0.70, 0.755]], { tag: M.satin, proud: 0.002, nx: 4 });
    }
    patch(S, R, 1, [[-0.6, 0.40, 0.42], [-0.45, 0.39, 0.47], [0.45, 0.39, 0.47], [0.6, 0.40, 0.42]], { tag: M.silver, proud: 0.010, nx: 5 });
    // roof spoiler over the rear screen
    { const u = sp.rearScreen[0], q = h.at(u); S.add(loft([-1, -0.5, 0, 0.5, 1].map((f) => { const x = f * (q.xe - 0.02), y = q.roof(x), z = h.zOf(u); return [[x, y + 0.004, z + 0.10], [x, y + 0.016, z], [x, y - 0.012, z - 0.13 + 0.03 * f * f], [x, y - 0.026, z - 0.12 + 0.03 * f * f], [x, y - 0.03, z + 0.02]]; }), { def: T.gloss, capA: T.gloss, capB: T.gloss }), 40);
      if (!LOD) S.add(box(0, q.yT + 0.004, h.zOf(u) - 0.128, 0.22, 0.012, 0.012, L.tail), 30); }
    // roof rails
    if (!LOD) for (const sd of [1, -1]) { const pts = [1.86, 1.94, 2.4, 2.9, 3.12].map((u, i) => { const q = h.at(u); return [sd * (q.xe - 0.015), q.yT + (i === 0 || i === 4 ? 0 : 0.035), h.zOf(u)]; }); S.add(pipe(bend(pts, 0.04, 2), 0.011, 6, M.silver), 50); }
  }

  // ----------------------------------------------------------------- classic
  // The saloon of forty years ago: three square boxes, chrome bumpers, round lamps, thin pillars, narrow tyres on steel wheels.
  const CLASSIC = {
    Lb: 4.10, W: 1.62, rT: 0.295, tw: 0.155, bulgeF: 0.018, bulgeR: 0.014, bumpOut: 0, tumble: 0.20, archGap: 0.05, flare: 0.004, flareW: 0.03,
    arches: [0.80, 3.22], axles: [], wheelIn: 0.045,
    floor: [[0, 0.36], [0.05, 0.32], [0.14, 0.28], [0.3, 0.235], [0.42, 0.22], [3.6, 0.22], [3.86, 0.28], [4.05, 0.34], [4.10, 0.37]],
    clad: [[0, 0.46], [0.4, 0.40], [3.7, 0.40], [4.10, 0.46]],
    crease: [[0, 0.70], [0.4, 0.715], [3.6, 0.725], [4.10, 0.71]],
    belt: [[0, 0.795], [0.015, 0.822], [0.05, 0.838], [0.25, 0.85], [1.22, 0.885], [3.34, 0.90], [3.95, 0.885], [4.07, 0.868], [4.10, 0.835]],
    top: [[0, 0.82], [0.015, 0.85], [0.05, 0.866], [0.25, 0.88], [1.22, 0.925], [1.66, 1.35], [1.92, 1.405], [2.62, 1.415], [2.98, 1.365], [3.34, 0.945], [3.95, 0.918], [4.07, 0.90], [4.10, 0.865]],
    crown: [[0, 0.012], [0.4, 0.028], [1.22, 0.035], [1.66, 0.035], [2.98, 0.035], [3.34, 0.022], [4.10, 0.012]],
    planF: { c: 0.075, D: 0.16 }, planR: { c: 0.07, D: 0.16 },
    cowl: 1.22, header: 1.66, rearScreen: [3.00, 3.335],
    panes: [[1.40, 1.60], [1.63, 2.20], [2.27, 2.80], [2.83, 2.99]], blackPillars: false,
    doors: [1.33, 2.235, 2.96], handles: [2.10, 2.84], bonnetLine: 0.07, bootLine: 3.44,
    lampF: { len: 0.12, h: 0.03 }, lampR: { len: 0.12, h: 0.03, tip: 0.03 }, bumpF: 0.1, bumpR: 0.1,
    cabinEnd: 3.36, handleTag: C.chrome, mirrorTag: C.chrome, plateFdy: -0.235, plateRdy: -0.20, reflectors: false, fill: 0.62, aerial: false,
    cab: { y: 0.585, u: 2.04, wheel: [0.30, 0.50], rows: [[2.04, 2], [2.78, 1]], seat: M.tan, screen: false, old: true, rimTag: M.black, trimTag: M.wood },
    disc: { steel: { hub: 0.012, hubR: 0.095, dish: 0.034, holes: 8, holeR: 0.014, nuts: 0, capTag: C.chrome }, color: M.silver, rimFrac: 0.63 },
  };
  function buildClassic(S) {
    const sp = { ...CLASSIC }, no = noLamps(sp);
    sp.front = { ...plainFace, tag: (zone) => (zone === 'under' ? T.under : PAINT) };
    sp.rearTag = (zone, name) => (zone === 'under' ? T.under : zone === 'lip' || zone === 'low' || name === 'crL' || zone === 'sho' ? PAINT : null);
    sp.tagX = (u, zone) => no(u, zone) || (zone === 'low' || zone === 'lip' ? PAINT : !LOD && u > 1.36 && u < 3.02 && (zone === 'bframe' || zone === 'tframe') ? C.chrome : null);
    sp.cabinFn = cabin2;
    const h = buildCar(S, sp), B = skinOf(sp, h), F = B.front, R = B.rear;
    carWheels(S, sp, h);
    // full-width grille panel with a thin chrome frame, fine bars, twin round lamps in it
    patch(S, F, 1, [[-0.95, 0.60, 0.785], [0.95, 0.60, 0.785]], { tag: C.chrome, proud: 0.004, nx: 8 });
    patch(S, F, 1, [[-0.94, 0.609, 0.776], [0.94, 0.609, 0.776]], { tag: M.mesh, proud: 0.0065, nx: 8, walls: false });
    if (!LOD) for (const y of [0.632, 0.655, 0.678, 0.701, 0.724, 0.747]) patch(S, F, 1, [[-0.50, y - 0.0035, y + 0.0035], [0.50, y - 0.0035, y + 0.0035]], { tag: M.bright, proud: 0.012, nx: 4 });
    for (const sd of [1, -1]) for (const a of LOD ? [0.77] : [0.64, 0.86]) {
      const p = F(a, 0.692), R0 = LOD ? 0.075 : 0.071, z = p[2];
      if (LOD) { S.add(box(sd * p[0], p[1], z + 0.012, 0.26, 0.13, 0.02, L.headLo), 30); continue; }
      S.add(lathe([[R0 + 0.006, 0], [R0 + 0.006, 0.014], [R0, 0.022], [R0 - 0.008, 0.014], [0.042, 0.023], [0, 0.03]], 0, 0, 0, 1, 16, (q) => (q < 3 ? C.chrome : M.dish)).map((t) => { const f = (v) => [sd * p[0] + v[2], p[1] + v[1], z + v[0]]; return mk(f(t.a), f(t.c), f(t.b), t.t); }), 40);
    }
    both(S, F, [[1.15, 0.735, 0.79], [1.95, 0.735, 0.79]], { tag: L.amber, proud: 0.010, nx: 4 });
    // bumpers: a chrome blade standing off the body, wrapped round the corners, with a rubber strip and overriders
    for (const [fn, y] of [[F, 0.50], [R, 0.52]]) {
      patch(S, fn, 1, [[-2.18, y - 0.03, y + 0.03], [-2, y - 0.045, y + 0.045], [-1.5, y - 0.05, y + 0.05], [-1, y - 0.05, y + 0.05], [0, y - 0.05, y + 0.05], [1, y - 0.05, y + 0.05], [1.5, y - 0.05, y + 0.05], [2, y - 0.045, y + 0.045], [2.18, y - 0.03, y + 0.03]], { tag: C.chrome, proud: 0.05, deep: -0.03, bow: 0.014, nx: 2, ny: 3, keepWalls: true, crease: 50 });
      if (!LOD) { patch(S, fn, 1, [[-2.0, y - 0.012, y + 0.012], [-1, y - 0.012, y + 0.012], [1, y - 0.012, y + 0.012], [2.0, y - 0.012, y + 0.012]], { tag: T.rubber, proud: 0.069, nx: 5, deep: -0.05 }); for (const sd of [1, -1]) { const p = fn(0.46, y), s = fn === F ? 1 : -1; S.add(rbox(sd * p[0], y - 0.005, p[2] + s * 0.062, 0.045, 0.16, 0.05, T.rubber, { r: 0.018, bev: 0.02 }), 50); S.add(box(sd * p[0], y, p[2] + s * 0.012, 0.06, 0.05, 0.07, T.black), 30); } }
    }
    // tail: upright lamps in three colours either side of a trimmed panel
    both(S, R, [[0.74, 0.62, 0.79], [0.98, 0.62, 0.79]], { tag: LOD ? L.tail : C.chrome, proud: 0.006, nx: 2 });
    if (!LOD) for (const [a, b, t] of [[0.752, 0.805, L.white], [0.812, 0.90, M.tail], [0.907, 0.97, L.amber]]) both(S, R, [[a, 0.63, 0.78], [b, 0.63, 0.78]], { tag: t, proud: 0.014, nx: 2, ny: 2, bow: 0.006 });
    if (!LOD) {
      patch(S, R, 1, [[-0.72, 0.60, 0.606], [0.72, 0.60, 0.606]], { tag: T.gap, proud: 0.0015, nx: 5, walls: false });
      // waist strip of chrome along the flanks, drip rail, and a filler cap
      both(S, B.side, [[0.20, 0.617, 0.631], [0.40, 0.617, 0.631]], { tag: C.chrome, proud: 0.006, nx: 2 });
      both(S, B.side, [[1.19, 0.617, 0.631], [1.325, 0.617, 0.631]], { tag: C.chrome, proud: 0.006 });
      both(S, B.side, [[1.345, 0.617, 0.631], [2.228, 0.617, 0.631]], { tag: C.chrome, proud: 0.006, nx: 4 });
      both(S, B.side, [[2.25, 0.617, 0.631], [2.80, 0.617, 0.631]], { tag: C.chrome, proud: 0.006, nx: 3 });
      both(S, B.side, [[3.62, 0.617, 0.631], [3.94, 0.617, 0.631]], { tag: C.chrome, proud: 0.006, nx: 2 });
      for (const sd of [1, -1]) S.add(pipe([1.34, 1.66, 1.92, 2.3, 2.62, 2.98, 3.28].map((u) => { const P = h.at(u).P; return [sd * (P.fT[0] + 0.004), P.fT[1] + 0.012, h.zOf(u)]; }), 0.006, 5, C.chrome), 50);
    }
  }

  // --------------------------------------------------------------------- mpv
  // The tall seven-seater that waits outside every airport: short bonnet running into a steep screen, a long glasshouse, upright tail.
  const MPV = {
    Lb: 4.40, W: 1.78, rT: 0.32, tw: 0.205, bulgeF: 0.085, bulgeR: 0.035, bumpOut: 0, tumble: 0.215, archGap: 0.055, flare: 0.006, flareW: 0.05,
    arches: [0.82, 3.54], axles: [],
    floor: [[0, 0.27], [0.05, 0.235], [0.14, 0.21], [0.3, 0.20], [0.42, 0.195], [3.95, 0.195], [4.2, 0.23], [4.34, 0.28], [4.40, 0.33]],
    clad: [[0, 0.39], [0.3, 0.37], [0.46, 0.33], [3.9, 0.33], [4.15, 0.42], [4.40, 0.46]],
    crease: [[0, 0.62], [0.5, 0.72], [1.2, 0.77], [3.6, 0.83], [4.40, 0.80]],
    belt: [[0, 0.76], [0.03, 0.81], [0.08, 0.845], [0.18, 0.88], [0.5, 0.95], [0.92, 1.0], [2.6, 1.02], [4.05, 1.035], [4.30, 1.03], [4.37, 1.0], [4.40, 0.95]],
    top: [[0, 0.805], [0.03, 0.855], [0.08, 0.892], [0.18, 0.93], [0.5, 1.005], [0.92, 1.06], [1.72, 1.66], [2.3, 1.735], [3.3, 1.73], [4.02, 1.685], [4.28, 1.14], [4.37, 1.05], [4.40, 1.0]],
    crown: [[0, 0.02], [0.5, 0.035], [0.92, 0.04], [1.72, 0.035], [4.02, 0.03], [4.28, 0.02], [4.40, 0.012]],
    planF: { c: 0.27, D: 0.46 }, planR: { c: 0.12, D: 0.24 },
    cowl: 0.92, header: 1.72, rearScreen: [4.04, 4.27],
    panes: [[1.22, 1.42], [1.47, 2.22], [2.30, 3.13], [3.21, 3.95]], blackPillars: true,
    doors: [1.30, 2.26, 3.17], handles: [2.12, 3.02], bonnetLine: 0.10,
    lampF: { len: 0.2, h: 0.08 }, lampR: { len: 0.2, h: 0.06, tip: 0.06 }, bumpF: 0.26, bumpR: 0.2,
    cabinEnd: 4.30, rearWiper: true, plateFdy: -0.14, plateRdy: -0.10, reflectors: false, exhaust: false, fill: 0.62, handleTag: PAINT, mirrorU: 0.14,
    cab: { y: 0.68, u: 1.98, wheel: [0.415, 0.47], rows: [[1.98, 2], [2.88, 1], [3.64, 1]], seat: M.cream, dash: M.soft, trimTag: M.cream, rise: 0.05 },
    cast: { n: 9, w0: 0.018, w1: 0.02, rimFrac: 0.66, face: metal(0.60, 0.61, 0.62), side: metal(0.2, 0.2, 0.21), deep: 0.06, dish: 0.018, twist: 0.12 },
  };
  function buildMpv(S) {
    const sp = { ...MPV }, no = noLamps(sp);
    sp.front = { ...plainFace, tag: (zone, name, af) => (zone === 'under' ? T.under : zone === 'lip' ? T.bumper : PAINT) };
    sp.rearTag = (zone, name) => (zone === 'under' ? T.under : zone === 'lip' ? T.bumper : zone === 'low' || name === 'crL' || zone === 'sho' ? PAINT : null);
    sp.tagX = (u, zone) => no(u, zone) || (zone === 'low' ? PAINT : null);
    sp.cabinFn = cabin2;
    const h = buildCar(S, sp), B = skinOf(sp, h), F = B.front, R = B.rear;
    carWheels(S, sp, h);
    // face: wide grille with a chrome lintel running into swept-back lamps, a broad lower mouth
    patch(S, F, 1, [[-0.66, 0.665, 0.725], [-0.55, 0.60, 0.735], [0, 0.585, 0.742], [0.55, 0.60, 0.735], [0.66, 0.665, 0.725]], { tag: M.mesh, proud: 0.004, nx: 4 });
    patch(S, F, 1, [[-0.72, 0.716, 0.738], [0, 0.732, 0.754], [0.72, 0.716, 0.738]], { tag: C.chrome, proud: 0.012, nx: 6, ny: 2, bow: 0.005 });
    if (!LOD) for (const y of [0.62, 0.655, 0.69]) patch(S, F, 1, [[-0.54, y - 0.006, y + 0.006], [0.54, y - 0.006, y + 0.006]], { tag: M.grey, proud: 0.011, nx: 8 });
    const lampP = [[0.68, 0.655, 0.738], [0.9, 0.64, 0.752], [1.15, 0.655, 0.785], [1.5, 0.71, 0.845], [1.85, 0.795, 0.89], [2.03, 0.862, 0.90]], shrink = (k) => lampP.map(([a, b, c]) => [a, b + k, c - k]);
    both(S, F, lampP, { tag: LOD ? M.lensLo : M.lens, edge: T.gloss, proud: 0.007, nx: 3, ny: 4 });
    if (!LOD) {
      for (const sd of [1, -1]) eyes(S, F, sd, [[0.86, 0.697, 0.036], [1.12, 0.715, 0.036]], M.beam, 0.0075);
      both(S, F, [[1.35, 0.72, 0.775], [1.75, 0.79, 0.845]], { tag: L.amber, proud: 0.0095, nx: 3 });
      both(S, F, [[0.72, 0.661, 0.669], [0.95, 0.65, 0.659], [1.2, 0.668, 0.677], [1.5, 0.718, 0.727]], { tag: M.led, proud: 0.010, nx: 3 });
      both(S, F, shrink(0.004), { tag: GLASS, proud: 0.015, nx: 2, ny: 4, walls: false });
      both(S, F, [[0.70, 0.40, 0.49], [0.95, 0.395, 0.50], [1.18, 0.42, 0.47]], { tag: T.gloss, proud: 0.005, nx: 2 });
      for (const sd of [1, -1]) eyes(S, F, sd, [[0.84, 0.447, 0.032]]);
    }
    patch(S, F, 1, [[-0.62, 0.36, 0.40], [-0.54, 0.34, 0.475], [0.54, 0.34, 0.475], [0.62, 0.36, 0.40]], { tag: M.mesh, proud: 0.004, nx: 6 });
    if (!LOD) for (const y of [0.375, 0.41, 0.445]) patch(S, F, 1, [[-0.53, y - 0.005, y + 0.005], [0.53, y - 0.005, y + 0.005]], { tag: M.slat, proud: 0.009, nx: 8 });
    // tail: tall lamps climbing the corners beside the screen, chrome bar over the plate
    const TL = [[0.80, 0.80, 0.985], [0.92, 0.78, 1.015], [1.0, 0.775, 1.02], [1.4, 0.80, 1.022], [1.9, 0.90, 1.02]];
    both(S, R, TL, { tag: LOD ? L.tail : M.tailDark, proud: 0.008, nx: 3, ny: 4 });
    if (!LOD) {
      both(S, R, [[0.83, 0.90, 0.975], [1.0, 0.89, 1.0], [1.45, 0.91, 1.005], [1.75, 0.95, 1.0]], { tag: M.tailHi, proud: 0.0115, nx: 3, ny: 3 });
      both(S, R, [[0.84, 0.845, 0.888], [1.0, 0.835, 0.878], [1.35, 0.845, 0.895]], { tag: L.amber, proud: 0.0115, nx: 3 });
      both(S, R, [[0.84, 0.80, 0.838], [1.0, 0.79, 0.827], [1.2, 0.80, 0.832]], { tag: L.white, proud: 0.0115, nx: 3 });
      patch(S, R, 1, [[-0.5, 0.905, 0.928], [0.5, 0.905, 0.928]], { tag: C.chrome, proud: 0.012, nx: 6, ny: 2, bow: 0.004 });
      patch(S, R, 1, [[-0.95, 0.58, 0.586], [0.95, 0.58, 0.586]], { tag: T.gap, proud: 0.0015, nx: 8, walls: false });
      both(S, R, [[0.72, 0.42, 0.445], [1.1, 0.42, 0.445]], { tag: L.reflector, proud: 0.006, nx: 3 });
      // the sliding rear door's rail let into the flank, and a rubbing strip on each door
      both(S, B.side, [[3.19, 0.90, 0.908], [3.98, 0.905, 0.913]], { tag: T.gap, proud: 0.0015, nx: 4, walls: false });
      for (const [a, b] of [[1.33, 2.24], [2.285, 3.10]]) both(S, B.side, [[a, 0.505, 0.535], [b, 0.505, 0.535]], { tag: T.bumper, proud: 0.008, nx: 4 });
    }
    // roof spoiler
    { const u = sp.rearScreen[0], q = h.at(u); S.add(loft([-1, -0.5, 0, 0.5, 1].map((f) => { const x = f * (q.xe - 0.02), y = q.roof(x), z = h.zOf(u); return [[x, y + 0.004, z + 0.09], [x, y + 0.012, z], [x, y - 0.004, z - 0.10 + 0.02 * f * f], [x, y - 0.02, z - 0.10 + 0.02 * f * f], [x, y - 0.03, z + 0.01]]; }), { def: PAINT, capA: PAINT, capB: PAINT }), 40);
      if (!LOD) S.add(box(0, q.yT + 0.017, h.zOf(u) - 0.099, 0.26, 0.011, 0.01, L.tail), 30); }
  }

  // ------------------------------------------------------------------ luxury
  // A long saloon: bonnet, wheelbase and big wheels do the work; bright line round the glass, one thin lamp across the tail.
  const LUXURY = {
    Lb: 5.02, W: 1.90, rT: 0.362, tw: 0.245, bulgeF: 0.10, bulgeR: 0.055, bumpOut: 0, tumble: 0.40, archGap: 0.045, flare: 0.006, flareW: 0.045,
    arches: [0.86, 4.00], axles: [],
    floor: [[0, 0.24], [0.05, 0.205], [0.14, 0.18], [0.3, 0.165], [0.42, 0.16], [4.55, 0.16], [4.8, 0.19], [4.95, 0.24], [5.02, 0.29]],
    clad: [[0, 0.34], [0.3, 0.32], [0.48, 0.27], [4.5, 0.27], [4.8, 0.36], [5.02, 0.40]],
    crease: [[0, 0.60], [0.5, 0.71], [1.2, 0.77], [3.9, 0.825], [5.02, 0.80]],
    belt: [[0, 0.70], [0.03, 0.745], [0.08, 0.78], [0.18, 0.815], [0.6, 0.88], [1.36, 0.945], [3.3, 0.975], [4.2, 0.995], [4.82, 0.99], [4.95, 0.965], [5.02, 0.90]],
    top: [[0, 0.745], [0.03, 0.79], [0.08, 0.826], [0.18, 0.862], [0.6, 0.935], [1.36, 1.0], [2.16, 1.385], [2.75, 1.445], [3.3, 1.425], [3.72, 1.36], [4.50, 1.045], [4.82, 1.045], [4.95, 1.022], [5.02, 0.955]],
    crown: [[0, 0.02], [0.6, 0.035], [1.36, 0.035], [2.16, 0.03], [3.72, 0.03], [4.50, 0.022], [5.02, 0.012]],
    planF: { c: 0.32, D: 0.55 }, planR: { c: 0.24, D: 0.45 },
    shoulder: [[0, 0], [1.2, 0.0], [2.6, 0.01], [4.0, 0.045], [4.7, 0.02], [5.02, 0]],
    cowl: 1.36, header: 2.16, rearScreen: [3.72, 4.47],
    panes: [[1.68, 2.66], [2.74, 3.62], [3.67, 3.93]], blackPillars: true,
    doors: [1.54, 2.70, 3.70], handles: [2.54, 3.52], bonnetLine: 0.13, bootLine: 4.56,
    lampF: { len: 0.24, h: 0.05 }, lampR: { len: 0.24, h: 0.05, tip: 0.05 }, bumpF: 0.2, bumpR: 0.2,
    cabinEnd: 4.52, handleTag: PAINT, plateFdy: -0.165, plateRdy: -0.30, reflectors: false, exhaust: false, fill: 0.62,
    cab: { y: 0.555, u: 2.46, wheel: [0.30, 0.50], rows: [[2.46, 2], [3.48, 1]], seat: M.cream, side: M.cream, dash: M.soft, trimTag: M.wood, x: 0.42 },
    cast: { n: 8, fork: 0, spread: 0.36, w0: 0.02, w1: 0.013, rimFrac: 0.755, deep: 0.10, dish: 0.035, brake: { R: 0.18 }, hubR: 0.055 },
  };
  function buildLuxury(S) {
    const sp = { ...LUXURY }, no = noLamps(sp);
    sp.front = { ...plainFace, tag: (zone) => (zone === 'under' ? T.under : zone === 'lip' ? T.gloss : PAINT) };
    sp.rearTag = (zone, name) => (zone === 'under' ? T.under : zone === 'lip' || zone === 'low' ? T.gloss : name === 'crL' || zone === 'sho' ? PAINT : null);
    sp.tagX = (u, zone) => no(u, zone) || (zone === 'low' ? PAINT : zone === 'cline' ? PAINT : !LOD && (zone === 'bframe' || zone === 'tframe') && u > 1.60 && u < 3.98 ? C.chrome : zone === 'lip' ? T.gloss : null);
    sp.cabinFn = cabin2;
    const h = buildCar(S, sp), B = skinOf(sp, h), F = B.front, R = B.rear;
    carWheels(S, sp, h);
    // face: a low wide opening that reaches out to the lamps, fine level bars in it, a bright brow over it; slim lamps with a double line of light
    const G = [[-0.60, 0.585, 0.64], [-0.50, 0.475, 0.655], [0, 0.465, 0.67], [0.50, 0.475, 0.655], [0.60, 0.585, 0.64]], gb = (y) => key([[0.47, 0.49], [0.58, 0.585], [0.66, 0.58]], y);
    patch(S, F, 1, G, { tag: M.mesh, edge: T.gloss, proud: 0.005, nx: 3 });
    patch(S, F, 1, [[-0.605, 0.633, 0.650], [0, 0.660, 0.680], [0.605, 0.633, 0.650]], { tag: C.chrome, proud: 0.014, nx: 6, ny: 2, bow: 0.004 });
    if (!LOD) for (const y of [0.50, 0.53, 0.56, 0.59, 0.62]) patch(S, F, 1, [[-gb(y), y - 0.0045, y + 0.0045], [gb(y), y - 0.0045, y + 0.0045]], { tag: M.grey, proud: 0.013, nx: 6 });
    both(S, F, [[0.60, 0.605, 0.65], [0.85, 0.60, 0.675], [1.15, 0.62, 0.715], [1.55, 0.675, 0.775], [1.95, 0.765, 0.81]], { tag: LOD ? M.lensLo : M.lens, edge: T.gloss, proud: 0.004, nx: 3, ny: 2 });
    if (!LOD) {
      for (const sd of [1, -1]) eyes(S, F, sd, [[0.80, 0.635, 0.027], [1.02, 0.65, 0.027]]);
      both(S, F, [[0.62, 0.640, 0.647], [0.85, 0.661, 0.670], [1.15, 0.698, 0.708], [1.55, 0.755, 0.766], [1.85, 0.79, 0.799]], { tag: M.led, proud: 0.0075, nx: 3 });
      both(S, F, [[1.16, 0.632, 0.641], [1.55, 0.690, 0.70], [1.8, 0.74, 0.75]], { tag: M.led, proud: 0.0075, nx: 3 });
      both(S, F, [[0.61, 0.61, 0.646], [0.85, 0.605, 0.67], [1.15, 0.625, 0.71], [1.55, 0.68, 0.77], [1.9, 0.765, 0.805]], { tag: GLASS, proud: 0.012, nx: 3, ny: 2, walls: false });
      patch(S, F, 1, [[-0.5, 0.268, 0.33], [0.5, 0.268, 0.33]], { tag: M.mesh, proud: 0.004, nx: 6 });
      patch(S, F, 1, [[-0.95, 0.243, 0.252], [0.95, 0.243, 0.252]], { tag: C.chrome, proud: 0.010, nx: 10 });
    }
    both(S, F, [[0.64, 0.32, 0.42], [0.9, 0.30, 0.47], [1.25, 0.32, 0.46], [1.4, 0.36, 0.42]], { tag: M.mesh, proud: 0.004, nx: 3 });
    if (!LOD) both(S, F, [[0.64, 0.316, 0.324], [0.9, 0.296, 0.304], [1.25, 0.316, 0.324], [1.42, 0.36, 0.368]], { tag: C.chrome, proud: 0.010, nx: 3 });
    // tail
    both(S, R, [[0, 0.805, 0.845], [0.5, 0.80, 0.85], [0.75, 0.775, 0.86], [1, 0.765, 0.872], [1.45, 0.785, 0.895], [1.9, 0.84, 0.90]], { tag: LOD ? L.tail : M.tailDark, proud: 0.005, nx: 3 });
    if (!LOD) {
      both(S, R, [[0, 0.822, 0.832], [0.5, 0.822, 0.833], [1, 0.838, 0.852], [1.45, 0.857, 0.875], [1.82, 0.873, 0.89]], { tag: M.tailHi, proud: 0.008, nx: 4 });
      both(S, R, [[0.78, 0.785, 0.80], [1, 0.777, 0.793], [1.35, 0.79, 0.81]], { tag: M.tail, proud: 0.010, nx: 3 });
      patch(S, R, 1, [[-0.72, 0.60, 0.606], [0.72, 0.60, 0.606]], { tag: T.gap, proud: 0.0015, nx: 8, walls: false });
      both(S, R, [[0.70, 0.452, 0.462], [1.4, 0.462, 0.472]], { tag: L.reflector, proud: 0.006, nx: 5 });
      patch(S, R, 1, [[-0.9, 0.408, 0.418], [0.9, 0.408, 0.418]], { tag: C.chrome, proud: 0.008, nx: 10 });
      for (const sd of [1, -1]) { const p = R(0.60, 0.32); S.add(loft([[0.02, 1], [-0.03, 1], [-0.032, 0.86], [0.0, 0.86]].map(([d, k]) => ringXY(p[2] + d, 0.325 - 0.03 * k, 0.325 + 0.03 * k, 0.085 * k, 16, 5, sd * p[0])), { tag: (s) => (s === 2 ? T.gap : C.chrome), capB: T.gap }), 40); }
      // bright line along the sill
      both(S, B.side, [[1.36, 0.262, 0.272], [3.5, 0.262, 0.272]], { tag: C.chrome, proud: 0.006, nx: 6 });
    }
  }

  // ------------------------------------------------------------------ police
  // A tall square SUV in white: blue band along the flanks, POLICE in plain letters, light bar on the roof.
  const POLICE = {
    Lb: 4.30, W: 1.84, rT: 0.37, tw: 0.235, bulgeF: 0.05, bulgeR: 0.02, bumpOut: 0, tumble: 0.20, archGap: 0.06, flare: 0.02, flareW: 0.075, cladding: true,
    arches: [0.84, 3.54], axles: [],
    floor: [[0, 0.42], [0.05, 0.37], [0.14, 0.33], [0.3, 0.30], [0.42, 0.285], [3.95, 0.285], [4.14, 0.33], [4.24, 0.38], [4.30, 0.42]],
    clad: [[0, 0.58], [0.3, 0.54], [0.46, 0.43], [3.92, 0.43], [4.08, 0.55], [4.30, 0.58]],
    crease: [[0, 0.80], [0.5, 0.84], [3.8, 0.87], [4.30, 0.86]],
    belt: [[0, 1.00], [0.025, 1.035], [0.07, 1.055], [0.18, 1.07], [0.6, 1.085], [1.20, 1.10], [3.8, 1.125], [4.20, 1.12], [4.27, 1.10], [4.30, 1.06]],
    top: [[0, 1.04], [0.025, 1.08], [0.07, 1.102], [0.18, 1.12], [0.6, 1.135], [1.20, 1.15], [1.68, 1.715], [2.2, 1.775], [3.5, 1.775], [4.08, 1.745], [4.22, 1.18], [4.27, 1.15], [4.30, 1.11]],
    crown: [[0, 0.02], [0.6, 0.035], [1.20, 0.035], [1.68, 0.03], [4.08, 0.025], [4.22, 0.015], [4.30, 0.012]],
    planF: { c: 0.13, D: 0.28 }, planR: { c: 0.07, D: 0.16 },
    cowl: 1.20, header: 1.68, rearScreen: [4.09, 4.215],
    panes: [[1.40, 2.20], [2.28, 3.02], [3.10, 3.94]], blackPillars: true,
    doors: [1.30, 2.24, 3.06], handles: [2.10, 2.92], bonnetLine: 0.10,
    lampF: { len: 0.16, h: 0.05 }, lampR: { len: 0.12, h: 0.05, tip: 0.05 }, bumpF: 0.26, bumpR: 0.2,
    cabinEnd: 4.24, rearWiper: true, mirrorTag: T.black, handleTag: T.black, plateFdy: -0.27, plateRdy: -0.44, reflectors: false, fill: 0.62, aerial: false,
    cab: { y: 0.73, u: 2.06, wheel: [0.415, 0.47], rows: [[2.06, 2], [2.90, 1]], seat: M.khaki },
    cast: { n: 5, w0: 0.045, w1: 0.034, rimFrac: 0.60, face: metal(0.42, 0.42, 0.44), deep: 0.07, dish: 0.012, hubR: 0.07 },
  };
  function buildPolice(S) {
    const sp = { ...POLICE }, no = noLamps(sp);
    sp.front = { ...plainFace, tag: (zone, name) => (zone === 'under' ? T.under : zone === 'lip' || zone === 'low' || zone === 'cline' ? T.clad : PAINT) };
    sp.rearTag = (zone, name) => (zone === 'under' ? T.under : name === 'crL' || zone === 'sho' ? PAINT : null);
    sp.tagX = (u, zone) => no(u, zone);
    sp.cabinFn = cabin2;
    const h = buildCar(S, sp), B = skinOf(sp, h), F = B.front, R = B.rear;
    carWheels(S, { ...sp, mud: true }, h);
    // face: black grille with bold slats between square-cornered lamps, winch-style bumper, bull bar kept low
    patch(S, F, 1, [[-0.60, 0.80, 0.985], [0.60, 0.80, 0.985]], { tag: M.mesh, proud: 0.004, nx: 6 });
    if (!LOD) for (const y of [0.835, 0.893, 0.95]) patch(S, F, 1, [[-0.585, y - 0.014, y + 0.014], [0.585, y - 0.014, y + 0.014]], { tag: M.silver, proud: 0.016, nx: 6, ny: 2, bow: 0.004 });
    both(S, F, [[0.63, 0.80, 0.985], [1.0, 0.80, 0.988], [1.45, 0.82, 0.99]], { tag: LOD ? M.lensLo : M.lens, edge: T.gloss, proud: 0.005, nx: 3 });
    if (!LOD) {
      for (const sd of [1, -1]) eyes(S, F, sd, [[0.76, 0.893, 0.052], [0.93, 0.893, 0.052]]);
      both(S, F, [[1.02, 0.83, 0.965], [1.42, 0.845, 0.965]], { tag: L.amber, proud: 0.008, nx: 3 });
      both(S, F, [[0.64, 0.808, 0.978], [1.0, 0.808, 0.98], [1.43, 0.827, 0.982]], { tag: GLASS, proud: 0.015, nx: 3, walls: false });
      patch(S, F, 1, [[-0.55, 0.47, 0.55], [0.55, 0.47, 0.55]], { tag: M.mesh, proud: 0.004, nx: 4 });
      for (const sd of [1, -1]) eyes(S, F, sd, [[0.72, 0.51, 0.036]]);
      for (const sd of [1, -1]) { const p = F(0.72, 0.51); S.add(rbox(sd * p[0], 0.51, p[2] - 0.004, 0.12, 0.008, 0.1, T.gloss, { rx: Math.PI / 2, r: 0.02, bev: 0.002 }), 40); }
    }
    patch(S, F, 1, [[-0.5, 0.425, 0.45], [0.5, 0.425, 0.45]], { tag: M.silver, proud: 0.010, nx: 4 });
    // tail lamps, upright on the corners; tailgate handle and shut lines
    both(S, R, [[0.80, 0.80, 1.045], [1.0, 0.80, 1.045], [1.7, 0.805, 1.05]], { tag: LOD ? L.tail : M.tailDark, proud: 0.006, nx: 3 });
    if (!LOD) {
      for (const [a, b, t] of [[0.955, 1.035, M.tailHi], [0.885, 0.945, L.amber], [0.812, 0.875, L.white]]) both(S, R, [[0.82, a, b], [1.0, a, b], [1.6, a + 0.002, b]], { tag: t, proud: 0.010, nx: 3 });
      both(S, R, [[0.755, 0.625, 1.05], [0.76, 0.625, 1.05]], { tag: T.gap, proud: 0.0015, nx: 1, ny: 3, walls: false });
      patch(S, R, 1, [[-0.755, 0.622, 0.628], [0.755, 0.622, 0.628]], { tag: T.gap, proud: 0.0015, nx: 5, walls: false });
      patch(S, R, 1, [[-0.72, 0.905, 0.93], [-0.55, 0.905, 0.93]], { tag: T.black, proud: 0.022, nx: 2 });
      both(S, R, [[0.7, 0.50, 0.53], [0.95, 0.50, 0.53]], { tag: L.reflector, proud: 0.006, nx: 2 });
    }
    // blue band along the flanks, broken at the shut lines; the letters stand white in it
    const y0 = 0.90, y1 = 1.045, band = [[0.32, 1.292], [1.317, 2.232], [2.257, 3.052], [3.077, 4.13]];
    for (const [a, b] of LOD ? [[0.32, 4.13]] : band) both(S, B.side, [[a, y0 + 0.004 * a, y1 + 0.006 * a], [b, y0 + 0.004 * b, y1 + 0.006 * b]], { tag: M.blue, proud: 0.0045, nx: 4, ny: 3, walls: false });
    if (!LOD) {
      for (const sd of [1, -1]) letters(S, 'POLICE', (s, t) => { const u = 1.775 + sd * s, p = B.side(u, 0.665 + t); return [sd * (p[0] + 0.003), p[1], p[2]]; }, 0.095, M.blue, [sd, 0, 0]);
      letters(S, 'POLICE', (s, t) => { const u = 0.62 + t * 0.98, q = h.at(u); return [s, q.roof(s) + 0.004, h.zOf(u)]; }, 0.13, M.blue, [0, 1, 0]);
      letters(S, 'POLICE', (s, t) => { const p = R(Math.abs(s) / 0.86, 0.745 + t); return [-s, p[1], p[2] - 0.004]; }, 0.08, M.blue, [0, 0, -1]);
    }
    // side steps
    for (const sd of [1, -1]) S.add(LOD ? box(sd * 0.89, 0.335, h.zOf(2.19), 0.13, 0.03, 1.72, T.black) : rbox(sd * 0.89, 0.335, h.zOf(2.19), 0.14, 0.035, 1.74, M.satin, { r: 0.03, bev: 0.012 }), 45);
    // light bar: feet, a dark base, a red half (the car's right) and a blue half (its left), a white cap between
    const ub = 2.02, zb = h.zOf(ub), yb = h.at(ub).yT + 0.03, hb = 0.105, wb = 0.60;
    for (const sd of [1, -1]) S.add(box(sd * 0.50, yb + 0.008, zb, 0.05, 0.05, 0.16, T.black), 30);
    S.add(LOD ? box(0, yb + 0.045, zb, wb * 2, 0.03, 0.25, T.black) : rbox(0, yb + 0.045, zb, wb * 2, 0.034, 0.27, M.satin, { r: 0.05, bev: 0.01 }), 45);
    const dome = (x0, x1, tag) => { const rings = [[x0, 1], [lerp(x0, x1, 0.86), 1], [lerp(x0, x1, 0.96), 0.9], [x1, 0.66]].map(([x, k]) => [[-0.115, 0], [0.115, 0], [0.112, 0.045], [0.085, hb * 0.86], [0.045, hb], [-0.045, hb], [-0.085, hb * 0.86], [-0.112, 0.045]].map(([z, y]) => [x, yb + 0.06 + y * k, zb + z * k])); S.add(loft(rings, { def: tag, capA: tag, capB: tag }), 40); };
    dome(-0.12, -wb + 0.01, M.redLamp); dome(0.12, wb - 0.01, M.blueLamp);
    S.add(LOD ? box(0, yb + 0.095, zb, 0.22, 0.09, 0.2, T.black) : rbox(0, yb + 0.095, zb, 0.22, 0.09, 0.21, M.satin, { r: 0.03, bev: 0.02 }), 45);
    if (!LOD) for (const sd of [1, -1]) for (const x of [0.21, 0.35, 0.49]) S.add(box(sd * x, yb + 0.108, zb + 0.119, 0.1, 0.026, 0.006, sd > 0 ? lamp(0.16, 0.32, 1.0) : lamp(1.0, 0.14, 0.10)), 30);
    S.anchors.lampR = [-0.36, yb + 0.06 + hb * 0.55, zb]; S.anchors.lampB = [0.36, yb + 0.06 + hb * 0.55, zb];
    if (!LOD) S.add(tube([-0.55, h.at(3.9).yT, h.zOf(3.9)], [-0.56, h.at(3.9).yT + 0.42, h.zOf(4.05)], 0.004, 0.002, 5, T.black), 40);
  }

  // ------------------------------------------------------------- sports cars
  // A body as a net: rows run from the middle of the floor out under the sill, up the flank and in over the roof; stations run
  // from nose (u = 0) to tail. D gives, along u, the lines that shape it, each [u, x, y]: s0 sill, s1 lower and s2 upper line of
  // the flank, s3 the crest of the wing, u1 the foot of the glass (or the wing's inner edge), u3 the roof rail, and top: [u, y] the
  // middle. bow [low, high]: how far the flank swells between its lines. A line's key may repeat a place to make a step.
  const LOW_ROWS = ['c0', 'in', 'well', 'lip', 's0', 'a1', 's1', 'a2', 's2', 'a3', 's3', 'sh', 'u1', 'gB', 'gM', 'gT', 'u3', 'u4', 'st', 'r1', 'r2', 'top'];
  const LOW_ROWS_LO = ['c0', 'in', 'well', 'lip', 's0', 's1', 's2', 's3', 'u1', 'gM', 'u3', 'u4', 'r1', 'top'];
  function lowBody(S, D) {
    const z0 = D.z0, Lb = D.Lb, names = LOD ? LOW_ROWS_LO : LOW_ROWS, Rw = {}, V = {}, cv = D.linear ? key : skey;
    names.forEach((n, i) => { Rw[n] = i; });
    for (const n of ['s0', 's1', 's2', 's3', 'u1', 'u3']) V[n] = [D[n].map((q) => [q[0], q[1]]), D[n].map((q) => [q[0], q[2]])];
    const line = (n, u) => [cv(V[n][0], u), cv(V[n][1], u)];
    const bump = (u, a, b) => { const t = clamp((u - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const planAt = (u, x) => (u < D.nose[1] ? -D.nose[0] * Math.pow(Math.abs(x) / 0.9, D.nose[2] || 2) * sq(1 - u / D.nose[1]) : 0) + (Lb - u < D.tail[1] ? D.tail[0] * Math.pow(Math.abs(x) / 0.9, 2) * sq(1 - (Lb - u) / D.tail[1]) : 0);
    // the named points of the section at u: { name: [x, y, z] }
    const at = (u) => {
      const s0 = line('s0', u), s1 = line('s1', u), s2 = line('s2', u), s3 = line('s3', u), u1 = line('u1', u), u3 = line('u3', u), yT = cv(D.top, u), yF = s0[1] - 0.02;
      const ps = [s0, s1, s2, s3], bw = [0, D.bow[0], D.bow[1]];
      const X = (y) => { if (y <= s0[1]) return s0[0]; for (let i = 0; i < 3; i++) if (y <= ps[i + 1][1]) { const t = (y - ps[i][1]) / (ps[i + 1][1] - ps[i][1] || 1); return lerp(ps[i][0], ps[i + 1][0], t) + bw[i] * 4 * t * (1 - t); } return s3[0]; };
      let yA = yF;
      for (const [ax, r] of D.arch) yA = Math.max(yA, archY(u - ax, r + D.gap, r));
      yA = Math.min(yA, s3[1] - 0.05);
      const P = {}, side = ['s0', 'a1', 's1', 'a2', 's2', 'a3'], ys = [s0[1], (s0[1] + s1[1]) / 2, s1[1], (s1[1] + s2[1]) / 2, s2[1], lerp(s2[1], s3[1], 0.55)];
      side.forEach((n, i) => { const y = Math.min(Math.max(ys[i], yA + 0.008 * (i + 1)), s3[1] - 0.007 * (6 - i)); P[n] = [X(y), y]; });
      const fl = yA > yF + 1e-6 ? D.flare || 0 : 0; if (fl) for (const n of ['s0', 'a1']) P[n][0] += fl;
      const lx = X(yA) - 0.02 + fl, xi = D.in; P.c0 = [0, yF]; P.in = [xi, yF]; P.well = [xi, yA]; P.lip = [lx, yA]; P.s3 = s3;
      const rs = D.round ?? 0.02; P.sh = [lerp(s3[0], u1[0], rs / Math.max(0.03, s3[0] - u1[0])), Math.max(s3[1], u1[1]) * 0.25 + s3[1] * 0.75 + (D.lift ?? 0.004)];
      P.u1 = u1; const hg = u3[1] - u1[1], g = (t) => [lerp(u1[0], u3[0], t) + Math.min(0.02, 0.06 * Math.max(0, hg)) * 4 * t * (1 - t), lerp(u1[1], u3[1], t)], e = Math.min(0.12, 0.022 / Math.max(0.05, hg));
      P.gB = g(e); P.gM = g(0.5); P.gT = g(1 - e); P.u3 = u3;
      const x4 = u3[0] - (D.rail || 0.045), y4 = lerp(u3[1], yT, 0.12) + 0.012 * clamp(hg * 4, 0, 1), roof = (x) => yT + (y4 - yT) * sq(x / x4); P.u4 = [x4, y4];
      const xs = x4 - cv(D.pillar, u); P.st = [xs, roof(xs)]; P.r1 = [xs * 0.66, roof(xs * 0.66)]; P.r2 = [xs * 0.33, roof(xs * 0.33)]; P.top = [0, yT];
      // where it lies along the car: nose and tail rounded in plan, the foot of the screen bowed forward
      const wS = D.screenBow * bump(u, D.cowl - 0.7, D.cowl) * (1 - 0.75 * bump(u, D.cowl, D.header) - 0.25 * bump(u, D.header, D.header + 0.5));
      for (const n of Object.keys(P)) { const p = P[n], up = ['u4', 'st', 'r1', 'r2', 'top'].includes(n); P[n] = [p[0], p[1], z0 - u + planAt(u, p[0]) + (D.lean && u < 0.5 ? key(D.lean, p[1]) * sq(1 - u / 0.5) : 0) + (up ? wS * (1 - sq(p[0] / x4)) : 0)]; }
      P.roofY = roof; P.X = X; P.yA = yA; return P;
    };
    // stations
    const st = stationList(0, Lb); st.hard(0); st.hard(Lb);
    for (const u of D.hard) st.hard(u);
    if (!LOD) for (const d of D.doors) { st.hard(d); st.hard(d + 0.007); }
    for (const [ax, r] of D.arch) st.arch(ax, r + D.gap, LOD ? 4 : 12);
    if (!LOD) { for (const u of D.soft || []) st.soft(u, 0.03); st.fill(D.fill || 0.16); } else st.fill(0.6);
    const us = st.sorted(true), ns = us.length, Nn = names.length, pts = us.map(at), G = { 1: [], [-1]: [] }, uM = us.map((u, s) => (s < ns - 1 ? (u + us[s + 1]) / 2 : u));
    for (const sd of [1, -1]) for (let s = 0; s < ns; s++) G[sd].push(names.map((n) => { let p = pts[s][n]; if (D.push) p = D.push(us[s], n, p, LOD) || p; return [sd * p[0], p[1], p[2]]; }));
    // D.split: rows that are hard creases from end to end; the surfaces either side of one are shaded apart
    const cut = (D.split || []).map((n) => Rw[n]), sheets = [[]]; for (const _ of cut) sheets.push([]);
    for (const sd of [1, -1]) for (let s = 0; s < ns - 1; s++) for (let i = 0; i < Nn - 1; i++) {
      const tg = D.tag(uM[s], names[i], LOD), tris = sheets[cut.filter((c) => i >= c).length]; if (!tg) continue;
      const g = G[sd], a = g[s][i], b = g[s + 1][i], c = g[s + 1][i + 1], d = g[s][i + 1], bd = dist(b, d) < dist(a, c);
      if (sd > 0) { if (bd) tris.push(mk(a, d, b, tg), mk(d, c, b, tg)); else tris.push(mk(a, d, c, tg), mk(a, c, b, tg)); }
      else if (bd) tris.push(mk(a, b, d, tg), mk(d, b, c, tg)); else tris.push(mk(a, c, d, tg), mk(a, b, c, tg));
    }
    for (const tris of sheets) S.add(tris, D.crease);
    // lining of the cabin, its two end walls and the floor
    const si = (u) => { let b = 0; for (let s = 1; s < ns; s++) if (Math.abs(us[s] - u) < Math.abs(us[b] - u)) b = s; return b; };
    const cu = [...new Set([D.cowl, ...D.hard.filter((u) => u > D.cowl && u < D.cabinEnd), ...(LOD ? [] : [lerp(D.cowl, D.header, 0.5)]), D.cabinEnd].map(si))].sort((a, b) => a - b), rr = (LOD ? ['c0', 'lip', 's3', 'u1', 'u3', 'u4', 'top'] : ['c0', 'lip', 's1', 's3', 'gB', 'gT', 'u3', 'u4', 'st', 'r1', 'top']).map((n) => Rw[n]);
    liner(S, G, cu, rr, (sA, sB, iA, iB) => { const u = (us[sA] + us[sB]) / 2, seen = D.tag(u, names[LOD && iA === Rw.u1 ? iA : Math.floor((iA + iB) / 2)], LOD) === GLASS; return seen ? null : iB <= Rw.lip ? I.floor : iB <= Rw.s3 ? M.soft : iA >= Rw.u3 ? I.dark : M.soft; });
    const H3 = (s) => G[1][s].map((p) => [p[0], p[1], p[2]]);
    // a point of the nose's or tail's flat face: f from its middle (0) to its edge (1), at height y (the same bow as the cap's own)
    const capAt = (H, s, out) => { const xm = Math.max(...H.map((p) => p[0])), Q = H.slice(Rw.lip); return (f, y) => { let a = Q[0], t = 0; for (let k = 1; k < Q.length; k++) { if (Q[k][1] >= y) { t = clamp((y - Q[k - 1][1]) / (Q[k][1] - Q[k - 1][1] || 1), 0, 1); a = lerp3(Q[k - 1], Q[k], t); break; } a = Q[k]; } return [f * a[0], y, a[2] + s * out * (1 - f * f) * Math.min(1, a[0] / (0.6 * xm))]; }; };
    S.add([...capGrid(H3(si(D.cowl)), -1, { cols: [-1, 0, 1], tag: () => I.dark }), ...capGrid(H3(si(D.cabinEnd)), 1, { cols: [-1, 0, 1], tag: () => I.dark })], 30);
    // a point of the outside: by height on the flank, by x on top
    const P1 = (p, q, t) => lerp3(p, q, t), names2 = names.filter((n) => Rw[n] >= Rw.lip);
    const walk = (P, i, v) => { for (let k = 1; k < names2.length; k++) { const a = P[names2[k - 1]], b = P[names2[k]]; if (i ? a[0] >= v && b[0] <= v && Rw[names2[k]] > Rw.s3 : a[1] <= v && b[1] >= v && Rw[names2[k]] <= Rw.s3) return P1(a, b, clamp((v - a[i ? 0 : 1]) / ((b[i ? 0 : 1] - a[i ? 0 : 1]) || 1), 0, 1)); } return i ? P[names2[names2.length - 1]] : v < P.lip[1] ? P.lip : P.s3; };
    const memo = new Map(), sec = (u) => { const k = Math.round(u * 1e5); let q = memo.get(k); if (!q) { q = at(u); if (D.push) for (const n of names) q[n] = D.push(u, n, q[n], LOD) || q[n]; memo.set(k, q); } return q; };
    const side = (u, y) => walk(sec(u), 0, y), deck = (u, x) => walk(sec(u), 1, x), nose = capAt(H3(ns - 1), 1, D.noseOut), tail = capAt(H3(0), -1, D.tailOut); side.breaks = deck.breaks = us; nose.breaks = tail.breaks = [0];
    return { at: sec, us, G, si, H3, Rw, names, zOf: (u) => z0 - u, side, deck, noseH: H3(ns - 1), tailH: H3(0), nose, tail };
  }
  // End face of a lowBody: capGrid() between the sill and the wing's crest, then two strips joining its upper and lower edge to the
  // edge of the body, which runs ahead of it in the middle (the overhang of the nose and of the tail). o.tag gets (row's name, |f|).
  function endFace(S, h, H, s, o, crease) {
    const iU = h.Rw.s3, iD = h.Rw.lip, F = H.slice(iD, iU + 1), t = capGrid(F, s, { cols: o.cols, bulge: () => o.out, tag: (i, c, f) => o.tag(h.names[i + iD], Math.abs(f)) }), cols = o.cols;
    const edge = (p, f) => { let c = 1; while (c < cols.length - 1 && cols[c] < f) c++; const Z = (q) => p[2] + s * o.out * (1 - q * q) * Math.min(1, p[0] / (0.6 * Math.max(...F.map((v) => v[0])))); return [f * p[0], p[1], lerp(Z(cols[c - 1]), Z(cols[c]), (f - cols[c - 1]) / (cols[c] - cols[c - 1]))]; };
    const strip = (ring, p, up, tag) => { for (const sd of [1, -1]) for (let k = 0; k < ring.length - 1; k++) {
      const m = (v) => [sd * v[0], v[1], v[2]], B0 = m(ring[k]), B1 = m(ring[k + 1]), A0 = m(edge(p, Math.min(1, ring[k][0] / p[0]))), A1 = m(edge(p, Math.min(1, ring[k + 1][0] / p[0]))), w = [mk(A1, A0, B0, tag), mk(A1, B0, B1, tag)];
      t.push(...((sd * s > 0) === up ? w : flip(w))); } };
    strip(H.slice(iU), H[iU], true, o.top || PAINT); strip(H.slice(0, iD + 1).reverse(), H[iD], false, M.satin);
    S.add(t, crease);
  }
  // wheels of a sports car: x of the outer face, radius, width
  const lowWheels = (S, D) => { for (const [k, [ax, r]] of D.arch.entries()) for (const sd of [1, -1]) castWheel(S, sd * (D.face[k] - D.tyre[k] / 2), D.z0 - ax, r, D.tyre[k], sd, D.cast); };

  // Two seats low on the floor, a cockpit dashboard, high tunnel. c: { x, y, z of the seat point; wheel [up, ahead]; dashY, dashZ, W; tags }
  function lowCabin(S, c) {
    const st = c.seat, ac = c.accent || st, yF = c.floor, n = norm([0, 0.36, -1]);
    S.anchors.seat = [-c.x, c.y, c.z]; S.anchors.eye = [-c.x, c.y + c.eye[0], c.z + c.eye[1]];
    S.add(box(0, yF - 0.01, c.z + 0.2, 1.3, 0.02, 2.0, I.floor, { faces: (f) => (f === 3 ? I.floor : null) }), 30);
    const zD = c.dashZ, yD = c.dashY, W = c.W;
    S.add(slabX(LOD ? [[zD + 0.5, yD - 0.02], [zD, yD], [zD, yD - 0.2], [zD + 0.5, yD - 0.2]] : [[zD + 0.55, yD - 0.05], [zD + 0.4, yD], [zD + 0.06, yD + 0.005], [zD, yD - 0.03], [zD + 0.03, yD - 0.08], [zD + 0.02, yD - 0.13], [zD + 0.12, yD - 0.26], [zD + 0.55, yD - 0.26]], -W / 2, W / 2, M.soft), 40);
    for (const x of [c.x, -c.x]) {
      if (LOD) { S.add(box(x, c.y - 0.05, c.z, 0.44, 0.1, 0.48, st), 30); S.add(box(x, c.y + 0.22, c.z - 0.33, 0.42, 0.62, 0.1, st, { rx: -0.38 }), 30); continue; }
      const q = [x, c.y, c.z], B = (dx, dy, dz, w, h, d, t, o) => S.add(rbox(q[0] + dx, q[1] + dy, q[2] + dz, w, h, d, t, o), 55);
      B(0, -0.045, 0.02, 0.28, 0.09, 0.48, ac, { rx: -0.08, r: 0.04, bev: 0.03 });
      for (const s of [1, -1]) { B(s * 0.19, -0.02, 0.0, 0.09, 0.13, 0.46, st, { rx: -0.08, r: 0.035, bev: 0.04 }); B(s * 0.18, 0.25, -0.31, 0.09, 0.52, 0.15, st, { rx: -0.38, r: 0.035, bev: 0.05, top: [1, 0.7] }); }
      B(0, 0.25, -0.33, 0.28, 0.56, 0.09, ac, { rx: -0.38, r: 0.04, bev: 0.04 }); B(0, 0.585, -0.47, 0.24, 0.17, 0.09, st, { rx: -0.3, r: 0.04, bev: 0.04 });
    }
    S.add(LOD ? box(0, yF + 0.11, c.z + 0.2, 0.2, 0.22, 1.2, M.soft) : rbox(0, yF + 0.13, c.z + 0.24, 0.22, 0.26, 1.35, M.soft, { r: 0.04, bev: 0.04 }), 45);
    if (LOD) return;
    S.add(rbox(-c.x, yD + 0.012, zD + 0.04, 0.34, 0.05, 0.14, M.soft, { r: 0.05, bev: 0.02 }), 50);
    S.add(quad([-c.x - 0.13, yD - 0.06, zD - 0.002], [-c.x + 0.13, yD - 0.06, zD - 0.002], [-c.x + 0.12, yD + 0.008, zD - 0.012], [-c.x - 0.12, yD + 0.008, zD - 0.012], M.screen, [0, 0, -1]), 30);
    S.add(rbox(0.02, yD - 0.05, zD + 0.004, 0.2, 0.008, 0.11, M.screen, { rx: Math.PI / 2 - 0.1, r: 0.01, bev: 0.002 }), 40);
    S.add(rbox(0, yF + 0.27, c.z + 0.36, 0.05, 0.03, 0.09, C.alloy, { r: 0.014, bev: 0.01 }), 45);
    steering(S, [-c.x, c.y + c.wheel[0], c.z + c.wheel[1]], n, 0.168, M.black);
  }
  // door mirror of a sports car: a slim arm and a pod
  function wing(S, p, w = 0.2, tag = PAINT) {
    if (LOD) return;
    for (const sd of [1, -1]) {
      const t = [...pipe([[p[0] - 0.09, p[1] - 0.07, p[2] - 0.02], [p[0] + 0.02, p[1] - 0.03, p[2] - 0.005], [p[0] + 0.09, p[1] - 0.012, p[2]]], [0.018, 0.013, 0.012], 6, M.satin, { caps: false }),
        ...loft([[0, 0.032, 0.022], [0.04, 0.062, 0.042], [w * 0.6, 0.066, 0.046], [w * 0.93, 0.052, 0.036], [w, 0.03, 0.02]].map(([x, rz, ry]) => ringZY(p[0] + x, p[2] + 0.02 + (x / w) * -0.03, p[1], rz * 0.75, ry, 10, 2.5)), { def: tag, capA: tag, capB: tag }),
        ...quad([p[0] + 0.03, p[1] - 0.03, p[2] - 0.045], [p[0] + w * 0.9, p[1] - 0.026, p[2] - 0.057], [p[0] + w * 0.9, p[1] + 0.026, p[2] - 0.057], [p[0] + 0.03, p[1] + 0.03, p[2] - 0.045], C.mirror, [0, 0, -1])];
      S.add(sd > 0 ? t : mirrorX(t), 50);
    }
  }

  // ------------------------------------------------------------------- wedge
  // Mid-engined two-seater drawn with a ruler: bonnet and screen in one line, hard creases, a scallop in the flank that ends in the
  // engine's air intake, louvres between two buttresses, a black tail with a line of light.
  function buildWedge(S, o = {}) {
    const LbW = 4.42, intake = [2.62, 2.69], D = {
      z0: 2.28, Lb: LbW, linear: false, crease: 40, split: ['s1', 's2', 's3', 'u1'], bow: [0.004, 0.006], gap: 0.03, arch: [[0.95, 0.345], [3.62, 0.36]], in: 0.62, flare: 0.006, lift: 0.002, round: 0.012,
      nose: [0.30, 0.8, 2], tail: [0.10, 0.4], noseOut: 0.05, tailOut: 0.03, lean: [[0.13, -0.05], [0.30, -0.02], [0.42, 0.03], [0.475, 0.045]], cowl: 1.36, header: 2.10, screenBow: 0.20, cabinEnd: 2.58, rail: 0.05,
      s0: [[0, 0.80, 0.15], [0.45, 0.90, 0.135], [0.95, 0.955, 0.13], [1.4, 0.955, 0.125], [2.9, 0.965, 0.125], [3.6, 0.965, 0.14], [4.1, 0.92, 0.22], [LbW, 0.88, 0.30]],
      s1: [[0, 0.80, 0.30], [0.45, 0.91, 0.31], [0.95, 0.965, 0.32], [1.42, 0.935, 0.30], [2.0, 0.912, 0.31], [2.7, 0.955, 0.35], [3.6, 0.985, 0.42], [4.1, 0.96, 0.50], [LbW, 0.92, 0.56]],
      s2: [[0, 0.80, 0.42], [0.45, 0.905, 0.53], [0.95, 0.97, 0.66], [1.42, 0.965, 0.575], [2.0, 0.965, 0.60], [2.7, 0.985, 0.66], [3.6, 0.995, 0.76], [4.1, 0.965, 0.74], [LbW, 0.925, 0.72]],
      s3: [[0, 0.74, 0.475], [0.3, 0.815, 0.585], [0.65, 0.87, 0.69], [0.95, 0.885, 0.755], [1.4, 0.875, 0.765], [2.0, 0.875, 0.785], [2.6, 0.905, 0.85], [3.2, 0.935, 0.905], [3.7, 0.93, 0.915], [LbW, 0.87, 0.89]],
      u1: [[0, 0.56, 0.488], [0.5, 0.60, 0.60], [0.95, 0.63, 0.715], [1.36, 0.72, 0.762], [2.0, 0.755, 0.80], [2.6, 0.74, 0.87], [3.2, 0.72, 0.912], [LbW, 0.70, 0.90]],
      u3: [[0, 0.45, 0.492], [0.5, 0.49, 0.60], [0.95, 0.55, 0.705], [1.36, 0.695, 0.80], [2.10, 0.565, 1.085], [2.4, 0.55, 1.102], [2.75, 0.555, 1.075], [3.4, 0.60, 0.985], [4.0, 0.62, 0.915], [LbW, 0.62, 0.90]],
      top: [[0, 0.495], [0.5, 0.612], [0.95, 0.715], [1.36, 0.812], [2.10, 1.103], [2.38, 1.125], [2.68, 1.105], [2.78, 1.04], [3.4, 0.93], [4.0, 0.893], [LbW, 0.905]],
      pillar: [[1.2, 0.01], [1.36, 0.035], [2.1, 0.03], [2.2, 0.02], [2.7, 0.03], [4.42, 0.03]],
      hard: [0.06, 1.36, 1.40, 2.06, 2.10, 2.60, intake[0], intake[1], 2.70, 2.78, 3.95, 4.36], doors: [1.50, 2.49], soft: [0.14, 0.24, 0.36, 1.58, 1.68, 1.78, 1.88, 1.98, 2.08, 2.18, 2.28, 2.38], fill: 0.17,
      face: [0.955, 0.972], tyre: [0.245, 0.315],
      cast: { n: 5, fork: 0.30, spread: 0.6, w0: 0.03, w1: 0.013, rimFrac: 0.79, deep: 0.13, dish: 0.035, face: M.gun, side: M.darkFace, brake: { R: 0.185, tag: M.caliperY }, loTag: M.gun, cap: M.caliperY, segs: 34, ...(o.cast || {}) },
    };
    const GR = ['u1', 'gB', 'gM', 'gT'], RF = ['st', 'r1', 'r2'], LOWR = ['s0', 'a1'];
    // the scallop: the flank between its two lines sinks toward the intake and jumps out again behind it
    D.push = (u, n, p) => { const w = { a1: 0.12, s1: 0.5, a2: 1, s2: 0.72, a3: 0.2 }[n]; if (!w || u < 1.6 || u > intake[1] - 0.001) return null; const t = clamp((u - 1.6) / (intake[0] - 1.6), 0, 1); return [p[0] - 0.12 * w * t * t * (1.6 - 0.6 * t), p[1], p[2]]; };
    D.tag = (u, n, lo) => {
      if (['c0', 'in', 'well'].includes(n)) return T.under;
      if (n === 'lip') return M.satin;
      const door = !lo && D.doors.some((d) => u > d && u < d + 0.007);
      if (u > intake[0] && u < intake[1] && ['s1', 'a2', 's2', ...(lo ? [] : ['a1', 'a3'])].includes(n)) return M.mesh;
      if (n === 's0' && u > 1.36 && u < 3.2) return M.satin; // sill blade
      if (GR.includes(n) || (lo && n === 'u1')) {
        if (u > 1.36 && u < 2.60) { const edge = !lo && (u < 1.40 || u > 2.58 || n === 'u1' || n === 'gT'); return edge ? T.gloss : GLASS; }
        return door ? T.gap : u > 2.60 && u < 2.78 ? T.gloss : PAINT;
      }
      if (RF.includes(n) || (lo && n === 'u4')) {
        if (u > 1.36 && u < 2.10) return !lo && (u < 1.40 || u > 2.06) ? T.gloss : GLASS;
        if (u > 2.70 && u < 3.95) return M.mesh;
        return PAINT;
      }
      if (n === 'u4' && ((u > 1.36 && u < 2.10) || (u > 2.7 && u < 3.95))) return T.gloss;
      return door ? T.gap : PAINT;
    };
    const h = lowBody(S, D), z = h.zOf;
    lowWheels(S, D);
    // nose: body-coloured beak over two angular mouths, a keel between them, a blade underneath
    endFace(S, h, h.noseH, 1, { cols: LOD ? [-1, 0, 1] : [-1, -0.75, -0.4, 0, 0.4, 0.75, 1], out: D.noseOut, tag: (n) => (n === 'lip' ? M.satin : PAINT) }, 28);
    both(S, h.nose, [[0.13, 0.30, 0.325], [0.27, 0.185, 0.395], [0.80, 0.165, 0.425], [0.95, 0.20, 0.375]], { tag: M.mesh, proud: 0.004, nx: 3 });
    if (!LOD) {
      both(S, h.nose, [[0.235, 0.215, 0.222], [0.93, 0.222, 0.229]], { tag: M.slat, proud: 0.016, nx: 4 });
      both(S, h.nose, [[0.195, 0.262, 0.269], [0.93, 0.272, 0.279]], { tag: M.slat, proud: 0.016, nx: 4 });
      both(S, h.nose, [[0.17, 0.312, 0.319], [0.93, 0.325, 0.332]], { tag: M.slat, proud: 0.016, nx: 4 });
      both(S, h.nose, [[0.62, 0.165, 0.42], [0.66, 0.165, 0.42]], { tag: PAINT, proud: 0.03, nx: 1, deep: 0 }); // a fin across each mouth
      both(S, h.nose, [[0.13, 0.327, 0.334], [0.27, 0.397, 0.406], [0.80, 0.427, 0.437], [0.95, 0.377, 0.386]], { tag: T.gloss, proud: 0.006, nx: 3 });
    }
    const zN = (x) => z(0) - 0.30 * sq(x / 0.9) + 0.05 * (1 - sq(x / 0.8));
    { const xs = LOD ? [-0.86, 0, 0.86] : [-0.88, -0.7, -0.45, -0.2, 0, 0.2, 0.45, 0.7, 0.88]; S.add(loft(xs.map((x) => { const e = zN(x) + 0.045; return [[e, 0.098], [e - 0.02, 0.112], [e - 0.4, 0.125], [e - 0.4, 0.09], [e - 0.02, 0.09]].map(([zz, y]) => [x, y, zz]); }), { def: M.satin, capA: M.satin, capB: M.satin }), 35);
      if (!LOD) for (const sd of [1, -1]) S.add(slabX([[zN(0.88) + 0.04, 0.10], [zN(0.88) - 0.02, 0.21], [zN(0.88) - 0.3, 0.19], [zN(0.88) - 0.3, 0.10]], sd * 0.872, sd * 0.888, M.satin), 30); }
    // lamps: a dark arrowhead let into the wing, with a hooked line of light
    const wingAt = (u, f) => { const P = h.at(u), a = P.s2, b = P.s3, c = P.u1; return f < 0 ? lerp3(b, a, -f) : lerp3(b, c, f); }; wingAt.breaks = h.us;
    both(S, wingAt, [[0.05, -0.55, 0.42], [0.16, -0.50, 0.60], [0.34, -0.24, 0.56], [0.50, 0.12, 0.40], [0.62, 0.24, 0.30]], { tag: LOD ? M.lensLo : M.lens, edge: T.gloss, proud: 0.003, nx: 3, ny: 4, crease: 24, cen: [0, 0.3, 1.2] });
    if (!LOD) {
      both(S, wingAt, [[0.065, -0.42, -0.30], [0.16, -0.38, -0.26], [0.30, -0.18, -0.07], [0.44, 0.06, 0.13], [0.56, 0.215, 0.255]], { tag: M.led, proud: 0.006, nx: 3, cen: [0, 0.3, 1.2] });
      both(S, wingAt, [[0.085, -0.20, 0.36], [0.105, -0.20, 0.36]], { tag: M.led, proud: 0.006, nx: 1, ny: 4, cen: [0, 0.3, 1.2] });
      for (const [u, f] of [[0.17, 0.12], [0.26, 0.24]]) both(S, wingAt, [[u, f - 0.11, f + 0.11], [u + 0.055, f - 0.06, f + 0.13]], { tag: M.beam, edge: C.chrome, proud: 0.007, nx: 1, ny: 2, cen: [0, 0.3, 1.2] });
      // two outlets in the bonnet
      both(S, h.deck, [[0.78, 0.30, 0.42], [0.86, 0.28, 0.47], [0.93, 0.30, 0.50]], { tag: M.mesh, proud: 0.002, nx: 2, ny: 2 });
      // bonnet shut line
      patch(S, h.deck, 1, [[0.355, 0, 0.44], [0.361, 0, 0.44]], { tag: T.gap, proud: 0.0012, nx: 1, ny: 4, walls: false }); patch(S, h.deck, -1, [[0.355, 0, 0.44], [0.361, 0, 0.44]], { tag: T.gap, proud: 0.0012, nx: 1, ny: 4, walls: false });
      // wiper
      const w = (u, x) => { const p = h.deck(u, Math.abs(x)); return [Math.sign(x) * p[0], p[1] + 0.012, p[2]]; };
      S.add(pipe([w(1.39, -0.46), w(1.44, -0.15), w(1.45, 0.2)], 0.007, 4, T.black), 30); S.add(pipe([w(1.34, 0.02), w(1.44, -0.12)], 0.006, 4, T.black), 30);
      // door handles let in, badge-free lamp in the wing's side
      both(S, h.side, [[2.28, 0.665, 0.685], [2.44, 0.675, 0.697]], { tag: T.gap, proud: 0.002, nx: 2 });
      both(S, h.side, [[1.42, 0.60, 0.61], [1.485, 0.602, 0.612]], { tag: L.amber, proud: 0.003, nx: 1 });
    }
    // intake blade standing across the mouth
    if (!LOD) for (const sd of [1, -1]) { const p = h.side(intake[1] + 0.004, 0.52); S.add(slabX([[z(2.50), 0.505], [z(2.70), 0.525], [z(2.70), 0.535], [z(2.50), 0.515]], sd * (p[0] - 0.10), sd * (p[0] - 0.004), M.satin), 30); }
    // louvres over the engine, between the buttresses
    for (let k = 0; k < (LOD ? 3 : 7); k++) { const u = LOD ? 2.95 + k * 0.33 : 2.84 + k * 0.155, P = h.at(u), w = P.st[0] - 0.01, y = P.roofY(0) + 0.030; S.add(slabX([[z(u) + 0.06, y + 0.012], [z(u) + 0.05, y + 0.02], [z(u) - 0.075, y + 0.004], [z(u) - 0.07, y - 0.006]], -w, w, LOD ? M.satin : PAINT), 30); }
    // tail: black panel under an overhanging edge; a stepped line of light; two pairs of pipes high in the middle; tall fins
    const TC = LOD ? [-1, 0, 1] : [-1, -0.95, -0.6, -0.3, 0, 0.3, 0.6, 0.95, 1];
    endFace(S, h, h.tailH, -1, { cols: TC, out: D.tailOut, tag: (n, a) => { if (n === 'lip') return M.satin; if (['s0', 'a1', 's1', 'a2'].includes(n)) return a > 0.95 ? PAINT : LOD ? M.mesh : { tag: M.mesh, recess: 0.06, wall: M.satin }; if (['s2', 'a3'].includes(n)) return a > 0.95 ? PAINT : T.gloss; return PAINT; } }, 28);
    const zT = (x) => z(LbW) + 0.10 * sq(x / 0.9) - 0.03 * (1 - sq(x / 0.9));
    { const xs = LOD ? [-0.8, 0, 0.8] : [-0.86, -0.6, -0.3, 0, 0.3, 0.6, 0.86]; S.add(loft(xs.map((x) => { const e = zT(x), yb = lerp(0.918, 0.905, Math.abs(x)); return [[e + 0.14, yb - 0.012], [e - 0.045, yb + 0.018], [e - 0.05, yb + 0.008], [e + 0.02, yb - 0.045], [e + 0.14, yb - 0.045]].map(([zz, y]) => [x, y, zz]); }), { def: PAINT, capA: PAINT, capB: PAINT }), 30); }
    const tl = (pts, w, tag, d) => { for (const sd of [1, -1]) { const rings = pts.map(([x, y]) => { const e = zT(x) - 0.004; return [[sd * x, y - w, e], [sd * x, y + w, e], [sd * x, y + w, e - d], [sd * x, y - w, e - d]]; }); S.add(loft(rings, { def: tag, capA: tag, capB: tag }), 30); } };
    tl(LOD ? [[0.3, 0.80], [0.84, 0.80]] : [[0.0, 0.795], [0.34, 0.795], [0.44, 0.825], [0.66, 0.825], [0.74, 0.795], [0.86, 0.795]], LOD ? 0.02 : 0.008, LOD ? L.tail : M.tailHi, 0.012);
    if (!LOD) {
      tl([[0.50, 0.778], [0.70, 0.778]], 0.006, M.tail, 0.012);
      for (const sd of [1, -1]) for (const x of [0.075, 0.19]) { S.add(loft([[0.03, 1], [-0.055, 1], [-0.058, 0.84], [-0.01, 0.84]].map(([d, k]) => circle([sd * x, 0.665, zT(0) + d], [1, 0, 0], [0, 1, 0], 0.05 * k, 6).map((p) => p)), { tag: (s) => (s === 2 ? T.gap : M.burnt), capB: T.gap }), 28); }
      S.plate([0, 0.50, zT(0) + 0.012], [-1, 0, 0], [0, 1, 0], 0.46, 0.115); S.add(box(0, 0.50, zT(0) + 0.022, 0.49, 0.14, 0.014, T.black), 30);
      for (const x of [0.16, 0.38, 0.6]) for (const sd of [1, -1]) S.add(slabX([[z(4.05), 0.13], [z(4.44), 0.20], [z(4.45), 0.37], [z(4.36), 0.38]], sd * x - 0.006, sd * x + 0.006, M.satin), 30);
      S.add(box(0, 0.30, zT(0) + 0.0, 0.10, 0.022, 0.02, L.tail), 30);
    } else S.plate([0, 0.50, zT(0) - 0.005], [-1, 0, 0], [0, 1, 0], 0.46, 0.115);
    S.add(slabX([[z(3.95), 0.115], [z(4.42), 0.20], [z(4.42), 0.215], [z(3.95), 0.14]], -0.72, 0.72, M.satin), 30);
    { const y = 0.225, e = h.nose(0, y)[2] + 0.014; S.plate([0, y, e + 0.0085], [1, 0, 0], norm([0, 1, 0.24]), 0.36, 0.09); S.add(box(0, y, e, 0.38, 0.105, 0.012, T.black, { rx: 0.236 }), 30); }
    wing(S, [0.80, 0.905, z(1.62)], 0.19, o.mirror || T.gloss);
    lowCabin(S, { x: 0.33, y: 0.24, z: z(2.02), floor: 0.12, wheel: [0.36, 0.49], eye: [0.70, 0.02], dashY: 0.725, dashZ: z(1.44) - 0.10, W: 1.36, seat: M.black, accent: cabin(0.16, 0.10, 0.012) });
    if (o.extra) o.extra(S, h, z);
    S.bodyWidth = 1.99;
  }

  // ---------------------------------------------------------------------- gt
  // Front-engined coupe: a bonnet half the length of the car, the cabin set back over the rear wheels, round haunches, one long
  // curve from the screen's head to the tail.
  function buildGt(S) {
    const Lg = 4.60, D = {
      z0: 2.36, Lb: Lg, crease: 46, bow: [0.012, 0.018], gap: 0.032, arch: [[0.92, 0.355], [3.70, 0.365]], in: 0.62, flare: 0.004, lift: 0.006, round: 0.03,
      nose: [0.26, 0.75, 2.2], tail: [0.16, 0.55], noseOut: 0.07, tailOut: 0.05, lean: [[0.15, -0.05], [0.32, 0.0], [0.5, 0.03], [0.65, 0.0]], cowl: 1.86, header: 2.52, screenBow: 0.16, cabinEnd: 3.40, rail: 0.05,
      s0: [[0, 0.80, 0.17], [0.4, 0.90, 0.15], [0.92, 0.935, 0.145], [1.5, 0.935, 0.14], [3.1, 0.935, 0.14], [3.7, 0.95, 0.15], [4.2, 0.92, 0.21], [Lg, 0.84, 0.30]],
      s1: [[0, 0.81, 0.32], [0.4, 0.92, 0.33], [0.92, 0.955, 0.34], [1.5, 0.925, 0.30], [2.4, 0.905, 0.30], [3.1, 0.93, 0.34], [3.7, 0.972, 0.42], [4.2, 0.945, 0.46], [Lg, 0.86, 0.48]],
      s2: [[0, 0.79, 0.50], [0.4, 0.92, 0.60], [0.92, 0.965, 0.69], [1.5, 0.945, 0.67], [2.4, 0.93, 0.665], [3.1, 0.95, 0.70], [3.7, 0.985, 0.785], [4.2, 0.945, 0.77], [Lg, 0.84, 0.74]],
      s3: [[0, 0.70, 0.60], [0.3, 0.81, 0.70], [0.65, 0.862, 0.785], [0.95, 0.872, 0.825], [1.5, 0.855, 0.825], [2.2, 0.845, 0.835], [2.8, 0.85, 0.865], [3.4, 0.875, 0.92], [3.8, 0.87, 0.935], [4.3, 0.80, 0.915], [Lg, 0.72, 0.885]],
      u1: [[0, 0.52, 0.635], [0.5, 0.60, 0.745], [0.95, 0.64, 0.815], [1.5, 0.67, 0.852], [1.86, 0.70, 0.862], [2.4, 0.745, 0.875], [2.9, 0.735, 0.91], [3.4, 0.68, 0.965], [3.9, 0.63, 0.975], [Lg, 0.56, 0.93]],
      u3: [[0, 0.42, 0.645], [0.5, 0.49, 0.758], [0.95, 0.53, 0.83], [1.5, 0.58, 0.872], [1.86, 0.67, 0.905], [2.52, 0.57, 1.235], [2.8, 0.555, 1.262], [3.1, 0.545, 1.225], [3.5, 0.53, 1.10], [3.9, 0.53, 1.005], [4.3, 0.52, 0.965], [Lg, 0.50, 0.94]],
      top: [[0, 0.655], [0.5, 0.79], [0.95, 0.872], [1.5, 0.915], [1.86, 0.922], [2.52, 1.255], [2.85, 1.295], [3.1, 1.28], [3.5, 1.185], [4.0, 1.03], [4.3, 0.972], [Lg, 0.955]],
      pillar: [[1.7, 0.01], [1.86, 0.03], [2.52, 0.03], [2.62, 0.015], [3.0, 0.03], [4.05, 0.03], [4.2, 0.02]],
      hard: [0.05, 1.86, 1.90, 2.48, 2.52, 2.98, 3.02, 3.30, 3.40, 3.98, 4.02], doors: [1.74, 2.96], soft: [0.12, 0.22, 0.34], fill: 0.20,
      face: [0.945, 0.965], tyre: [0.255, 0.305],
      cast: { n: 7, fork: 0, spread: 0.42, w0: 0.02, w1: 0.013, rimFrac: 0.775, deep: 0.12, dish: 0.04, brake: { R: 0.185, tag: M.caliper }, segs: 34 },
    };
    const GR = ['u1', 'gB', 'gM', 'gT'], RF = ['st', 'r1', 'r2'];
    D.tag = (u, n, lo) => {
      if (['c0', 'in', 'well'].includes(n)) return T.under;
      if (n === 'lip') return M.satin;
      const door = !lo && D.doors.some((d) => u > d && u < d + 0.007);
      if (GR.includes(n)) {
        if (u > 1.90 && u < 3.30) { const edge = !lo && (u < 1.94 || u > 3.28 || (u > 2.94 && u < 2.98) || n === 'u1' || n === 'gT'); return edge ? T.gloss : GLASS; }
        return door ? T.gap : PAINT;
      }
      if (RF.includes(n) || (lo && n === 'u4')) {
        if (u > 1.86 && u < 2.52) return !lo && (u < 1.90 || u > 2.48) ? T.gloss : GLASS;
        if (u > 3.02 && u < 4.02) return !lo && u > 3.98 ? T.gloss : GLASS;
        return PAINT;
      }
      if (n === 'u4' && ((u > 1.86 && u < 2.52) || (u > 3.02 && u < 4.02))) return T.gloss;
      return door ? T.gap : PAINT;
    };
    const h = lowBody(S, D), z = h.zOf;
    lowWheels(S, D);
    // nose: one broad mouth low down with a mesh of bars, corner ducts, splitter
    endFace(S, h, h.noseH, 1, { cols: LOD ? [-1, 0, 1] : [-1, -0.75, -0.4, 0, 0.4, 0.75, 1], out: D.noseOut, tag: (n) => (n === 'lip' ? M.satin : PAINT) }, 46);
    const MO = [[0, 0.195, 0.52], [0.35, 0.197, 0.515], [0.5, 0.21, 0.495], [0.6, 0.245, 0.45], [0.645, 0.30, 0.38]], mouth = [...MO.slice(1).reverse().map(([a, p, q]) => [-a, p, q]), ...MO];
    if (!LOD) patch(S, h.nose, 1, mouth.map(([a, p, q]) => [a * 1.025, p - 0.009, q + 0.009]), { tag: T.gloss, proud: 0.007, nx: 2 });
    patch(S, h.nose, 1, mouth, { tag: M.mesh, proud: 0.0095, nx: 2, walls: false });
    if (!LOD) {
      for (const y of [0.235, 0.27, 0.305, 0.34, 0.43, 0.465, 0.495]) { const w = key([[0.21, 0.5], [0.245, 0.595], [0.33, 0.635], [0.41, 0.62], [0.45, 0.59], [0.5, 0.47]], y); patch(S, h.nose, 1, [[-w, y - 0.003, y + 0.003], [w, y - 0.003, y + 0.003]], { tag: M.slat, proud: 0.015, nx: 6 }); }
      patch(S, h.nose, 1, [[-0.635, 0.378, 0.390], [-0.45, 0.375, 0.402], [0.45, 0.375, 0.402], [0.635, 0.378, 0.390]], { tag: PAINT, proud: 0.022, nx: 3 }); // one bar in the body's colour across the mouth
      both(S, h.nose, [[0.74, 0.21, 0.30], [0.80, 0.20, 0.36], [0.92, 0.21, 0.40], [0.97, 0.24, 0.38]], { tag: M.mesh, proud: 0.005, nx: 2 });
      both(S, h.nose, [[0.74, 0.302, 0.309], [0.80, 0.362, 0.37], [0.92, 0.402, 0.41], [0.97, 0.382, 0.389]], { tag: L.amber, proud: 0.007, nx: 2 });
    }
    const zN = (x) => z(0) - 0.26 * Math.pow(Math.abs(x) / 0.9, 2.2) + 0.07 * (1 - sq(x / 0.8));
    { const xs = LOD ? [-0.82, 0, 0.82] : [-0.84, -0.6, -0.3, 0, 0.3, 0.6, 0.84]; S.add(loft(xs.map((x) => { const e = zN(x) + 0.03; return [[e, 0.122], [e - 0.02, 0.134], [e - 0.35, 0.14], [e - 0.35, 0.115], [e - 0.02, 0.115]].map(([zz, y]) => [x, y, zz]); }), { def: M.satin, capA: M.satin, capB: M.satin }), 35); }
    // lamps: a long almond on the wing's shoulder, two lenses, a line of light under them
    const wingAt = (u, f) => { const P = h.at(u), a = P.s2, b = P.s3, c = P.u1; return f < 0 ? lerp3(b, a, -f) : lerp3(b, c, f); }; wingAt.breaks = h.us;
    both(S, wingAt, [[0.06, -0.34, 0.12], [0.16, -0.52, 0.36], [0.34, -0.42, 0.38], [0.52, -0.14, 0.30], [0.66, 0.10, 0.16]], { tag: LOD ? M.lensLo : M.lens, edge: T.gloss, proud: 0.003, nx: 3, ny: 4, cen: [0, 0.4, 1.2] });
    if (!LOD) {
      both(S, wingAt, [[0.08, -0.33, -0.27], [0.18, -0.46, -0.38], [0.34, -0.35, -0.27], [0.50, -0.10, -0.02], [0.60, 0.07, 0.11]], { tag: M.led, proud: 0.006, nx: 3, cen: [0, 0.4, 1.2] });
      for (const [u, f] of [[0.165, -0.10], [0.30, 0.03]]) both(S, wingAt, [[u - 0.036, f - 0.08, f + 0.08], [u - 0.018, f - 0.15, f + 0.15], [u + 0.018, f - 0.15, f + 0.15], [u + 0.036, f - 0.08, f + 0.08]], { tag: M.beam, edge: C.chrome, proud: 0.007, bow: 0.006, nx: 1, ny: 4, cen: [0, 0.4, 1.2] });
      both(S, wingAt, [[0.075, -0.32, 0.10], [0.16, -0.50, 0.34], [0.34, -0.40, 0.36], [0.52, -0.12, 0.28], [0.64, 0.10, 0.16]], { tag: GLASS, proud: 0.016, nx: 3, ny: 4, walls: false, cen: [0, 0.4, 1.2] });
      // bonnet: shut line, two long gills
      for (const sd of [1, -1]) patch(S, h.deck, sd, [[0.30, 0, 0.5], [0.306, 0, 0.5]], { tag: T.gap, proud: 0.0012, nx: 1, ny: 5, walls: false });
      both(S, h.deck, [[0.31, 0.505, 0.511], [0.9, 0.60, 0.606], [1.5, 0.645, 0.651], [1.72, 0.665, 0.671]], { tag: T.gap, proud: 0.0012, nx: 4, walls: false });
      both(S, h.deck, [[1.16, 0.27, 0.30], [1.22, 0.255, 0.33], [1.46, 0.27, 0.335], [1.52, 0.29, 0.31]], { tag: M.mesh, proud: 0.002, nx: 2 });
      // outlet behind the front wheel with a bright blade in it
      both(S, h.side, [[1.36, 0.36, 0.60], [1.44, 0.385, 0.605], [1.62, 0.50, 0.59]], { tag: M.mesh, proud: 0.007, nx: 2, ny: 4 });
      both(S, h.side, [[1.37, 0.555, 0.572], [1.71, 0.572, 0.584]], { tag: C.alloy, proud: 0.013, nx: 3 });
      both(S, h.side, [[2.72, 0.735, 0.757], [2.90, 0.74, 0.762]], { tag: T.gap, proud: 0.002, nx: 2 });
      // chrome-free frame over the side glass, wipers
      const w = (u, x) => { const p = h.deck(u, Math.abs(x)); return [Math.sign(x) * p[0], p[1] + 0.012, p[2]]; };
      S.add(pipe([w(1.89, -0.52), w(1.945, -0.25), w(1.95, 0.02)], 0.007, 4, T.black), 30); S.add(pipe([w(1.84, -0.18), w(1.94, -0.28)], 0.006, 4, T.black), 30);
      S.add(pipe([w(1.88, -0.03), w(1.935, 0.25), w(1.94, 0.5)], 0.007, 4, T.black), 30); S.add(pipe([w(1.84, 0.3), w(1.935, 0.22)], 0.006, 4, T.black), 30);
    }
    both(S, h.side, [[1.36, 0.145, 0.185], [3.30, 0.145, 0.185]], { tag: M.satin, proud: 0.016, nx: 6 });
    // tail: smooth panel, slim lamps, dark lower half with four pipes and a small diffuser
    const TC = LOD ? [-1, 0, 1] : [-1, -0.92, -0.6, -0.3, 0, 0.3, 0.6, 0.92, 1];
    endFace(S, h, h.tailH, -1, { cols: TC, out: D.tailOut, tag: (n) => (['lip', 's0', 'a1'].includes(n) ? M.satin : PAINT) }, 46);
    const zT = (x) => z(Lg) + 0.16 * sq(x / 0.9) - 0.05 * (1 - sq(x / 0.82));
    const bar = (pts, w, tag, d, e0 = 0) => { for (const sd of [1, -1]) S.add(loft(pts.map(([x, y, k = 1]) => { const e = zT(x) + e0; return [[sd * x, y - w * k, e + 0.01], [sd * x, y + w * k, e + 0.01], [sd * x, y + w * k, e - d], [sd * x, y - w * k, e - d]]; }), { def: tag, capA: tag, capB: tag }), 30); };
    bar([[0.30, 0.79, 0.35], [0.45, 0.79], [0.62, 0.793], [0.78, 0.80, 0.8]], 0.030, LOD ? L.tail : M.tailDark, 0.010);
    if (!LOD) { bar([[0.33, 0.79], [0.45, 0.79], [0.62, 0.793], [0.77, 0.80]], 0.0065, M.tailHi, 0.014); bar([[0.47, 0.772], [0.62, 0.774], [0.74, 0.78]], 0.004, M.tail, 0.014); }
    { const xs = LOD ? [-0.66, 0, 0.66] : [-0.72, -0.5, -0.25, 0, 0.25, 0.5, 0.72]; S.add(loft(xs.map((x) => { const e = zT(x), y = 0.955 - 0.085 * sq(x / 0.72); return [[e + 0.26, y - 0.004], [e - 0.01, y + 0.022], [e - 0.016, y + 0.012], [e + 0.04, y - 0.05], [e + 0.26, y - 0.05]].map(([zz, yy]) => [x, yy, zz]); }), { def: PAINT, capA: PAINT, capB: PAINT }), 35); } // lip
    S.plate([0, 0.60, zT(0) - 0.012], [-1, 0, 0], [0, 1, 0], 0.46, 0.115); if (!LOD) S.add(box(0, 0.60, zT(0) - 0.002, 0.50, 0.14, 0.016, T.black), 30);
    if (!LOD) {
      for (const sd of [1, -1]) { for (const x of [0.48, 0.60]) S.add(loft([[0.08, 1], [-0.04, 1], [-0.044, 0.86], [0.02, 0.86]].map(([d, k]) => circle([sd * x, 0.345, zT(x) + d], [1, 0, 0], [0, 1, 0], 0.048 * k, 14)), { tag: (s) => (s === 2 ? T.gap : C.chrome), capB: T.gap }), 40); bar([[0.62, 0.45], [0.76, 0.462]], 0.008, L.reflector, 0.004); }
      for (const x of [-0.27, -0.09, 0.09, 0.27]) S.add(slabX([[z(4.2), 0.16], [zT(0) - 0.02, 0.24], [zT(0) + 0.02, 0.37], [z(4.4), 0.30]], x - 0.006, x + 0.006, M.satin), 30);
      S.add(slabX([[z(4.15), 0.155], [zT(0) + 0.0, 0.235], [zT(0) + 0.0, 0.25], [z(4.15), 0.17]], -0.62, 0.62, M.satin), 30);
    }
    { const e = h.nose(0, 0.27)[2] + 0.018; S.plate([0, 0.27, e + 0.012], [1, 0, 0], [0, 1, 0], 0.42, 0.105); S.add(box(0, 0.27, e + 0.003, 0.44, 0.12, 0.014, T.black), 30); }
    wing(S, [0.80, 0.955, z(2.05)], 0.19, PAINT);
    lowCabin(S, { x: 0.35, y: 0.38, z: z(2.70), floor: 0.155, wheel: [0.30, 0.50], eye: [0.70, 0.08], dashY: 0.86, dashZ: z(2.02) - 0.06, W: 1.34, seat: M.tan, accent: M.tan });
    // the shelf behind the seats, under the long rear screen
    S.add(box(0, 0.80, z(3.62), 1.10, 0.03, 0.75, M.soft, { rx: -0.05 }), 30);
    S.bodyWidth = 1.96;
  }

  // ------------------------------------------------- wings, lines and scoops
  // A wing across the tail: a plank of aerofoil section from o.x0 to o.x1 each side (x0 = 0: one plank from side to side), climbing
  // toward the back by o.rise, with end plates and uprights. o.z: its middle, o.y: its underside at the front; o.struts: [[x, zFront, zBack, yFoot]].
  function rearWing(S, o) {
    const c = o.chord / 2, zc = o.z, y = o.y, rise = o.rise ?? 0.045, xs = (LOD ? [0, 1] : [0, 0.34, 0.67, 1]).map((t) => lerp(o.x0, o.x1, t));
    const sect = (x) => [[zc + c, y + 0.012], [zc + c * 0.1, y + 0.036 + rise * 0.4], [zc - c, y + 0.014 + rise], [zc - c - 0.004, y + rise], [zc + c * 0.1, y + 0.008 + rise * 0.3], [zc + c, y + 0.002]].map(([zz, yy]) => [x, yy, zz]);
    const span = o.x0 > 0 ? xs : [...xs.slice(1).reverse().map((x) => -x), ...xs], plank = loft(span.map(sect), { def: o.tag, capA: o.tag, capB: o.tag });
    S.add(plank, 35); if (o.x0 > 0) S.add(mirrorX(plank), 35);
    for (const sd of [1, -1]) {
      const xe = sd * o.x1;
      S.add(slabX([[zc + c + 0.03, y - (o.drop ?? 0.06)], [zc + c + 0.03, y + 0.05], [zc - c - 0.05, y + rise + 0.07], [zc - c - 0.05, y - 0.02]], xe - 0.007, xe + 0.007, o.plate || o.tag), 30);
      for (const [x, zf, zb, yf] of o.struts) S.add(slabX([[zf, yf], [zc + c * 0.5, y + 0.008], [zc - c * 0.6, y + rise * 0.7], [zb, yf]], sd * x - 0.008, sd * x + 0.008, o.strut || M.satin), 30);
      if (o.edge && !LOD) S.add(box((sd * (o.x0 + o.x1)) / 2, y + rise + 0.024, zc - c + 0.002, o.x1 - o.x0, 0.016, 0.008, o.edge), 30);
    }
  }
  // thin lines of a second colour along a wedge's creases: down the bonnet, over the brow of the nose, along the sill and up the front of the intake
  const wedgeLines = (S, h, tag) => {
    if (LOD) return; const o = { tag, proud: 0.0025, nx: 3, walls: false };
    both(S, h.deck, [[0.10, 0.20, 0.214], [0.5, 0.42, 0.434], [0.95, 0.565, 0.579], [1.33, 0.62, 0.634]], o);
    both(S, h.nose, [[0.03, 0.445, 0.456], [0.5, 0.45, 0.461], [0.93, 0.454, 0.465]], o);
    both(S, h.side, [[1.42, 0.205, 0.218], [2.2, 0.21, 0.223], [3.15, 0.222, 0.235]], { ...o, nx: 5 });
    both(S, h.side, [[2.27, 0.23, 0.244], [2.45, 0.42, 0.434], [2.59, 0.60, 0.614]], o);
  };
  // an air box on the roof, its mouth over the screen's head
  const roofScoop = (S, h, z, tag) => {
    const y0 = h.at(2.3).top[1];
    S.add(rbox(0, y0 - 0.025, z(2.62), 0.25, 0.14, 0.95, tag, { rx: 0.16, r: 0.035, bev: 0.03 }), 45);
    if (!LOD) S.add(box(0, y0 + 0.052, z(2.62) + 0.474, 0.19, 0.08, 0.012, M.mesh, { rx: 0.16 }), 30);
  };
  // The wedge again in two more states of dress: for the road, with wheels and lines of one loud colour; and for the circuit, with a
  // wing the width of the car, an air box on the roof, dark wheels with a line of red round the rim.
  const buildRazor = (S) => buildWedge(S, { mirror: PAINT, cast: { face: M.orange, side: M.orangeDk, cap: M.orangeDk, loTag: M.orange, brake: { R: 0.185, tag: M.gun } }, extra: (S2, h) => wedgeLines(S2, h, M.orange) });
  const buildTrack = (S) => buildWedge(S, { cast: { fork: 0, spread: 0.5, w0: 0.02, w1: 0.014, face: M.darkFace, side: M.spokeSide, lip: M.red, cap: M.red, loTag: M.darkFace, brake: { R: 0.185, tag: M.caliper } }, extra: (S2, h, z) => {
    wedgeLines(S2, h, M.red); roofScoop(S2, h, z, PAINT);
    rearWing(S2, { z: z(4.30), y: 1.17, chord: 0.36, x0: 0, x1: 0.94, rise: 0.05, tag: T.gloss, edge: M.red, struts: [[0.50, z(3.80), z(4.25), 0.88]] });
    if (!LOD) for (const sd of [1, -1]) S2.add(box(sd * 0.75, 0.131, z(0) - 0.30, 0.10, 0.012, 0.22, M.red), 30);
  } });

  // ------------------------------------------------------------------- hyper
  // Mid-engined two-seater all in curves: wings standing high over a sunk bonnet, a pointed beak, a waist drawn far in between the
  // wheels, a teardrop cabin, the tail under two separate wings. Two colours: the paint above, gloss black below and down the middle.
  function buildHyper(S) {
    const Lh = 4.62, intake = [2.66, 2.74], BK = T.gloss, D = {
      z0: 2.36, Lb: Lh, linear: false, crease: 50, split: ['s3', 'u1'], bow: [0.014, 0.02], gap: 0.03, arch: [[0.95, 0.35], [3.66, 0.37]], in: 0.64, flare: 0.008, lift: 0.004, round: 0.03,
      nose: [0.46, 1.0, 1.6], tail: [0.14, 0.5], noseOut: 0.04, tailOut: 0.03, lean: [[0.12, -0.06], [0.26, -0.02], [0.36, 0.03], [0.41, 0.05]], cowl: 1.25, header: 1.95, screenBow: 0.24, cabinEnd: 2.56, rail: 0.05,
      s0: [[0, 0.74, 0.13], [0.45, 0.90, 0.125], [0.95, 0.985, 0.12], [1.4, 0.975, 0.12], [2.9, 0.985, 0.12], [3.6, 1.0, 0.135], [4.2, 0.95, 0.22], [Lh, 0.88, 0.32]],
      s1: [[0, 0.74, 0.27], [0.45, 0.92, 0.30], [0.95, 1.0, 0.33], [1.42, 0.93, 0.30], [2.0, 0.88, 0.31], [2.7, 0.95, 0.36], [3.6, 1.02, 0.44], [4.2, 0.98, 0.52], [Lh, 0.92, 0.58]],
      s2: [[0, 0.72, 0.36], [0.45, 0.915, 0.50], [0.95, 1.005, 0.66], [1.42, 0.95, 0.56], [2.0, 0.93, 0.58], [2.7, 0.99, 0.66], [3.6, 1.03, 0.78], [4.2, 0.985, 0.76], [Lh, 0.92, 0.72]],
      s3: [[0, 0.62, 0.40], [0.3, 0.80, 0.55], [0.65, 0.89, 0.70], [0.95, 0.915, 0.775], [1.4, 0.90, 0.74], [2.0, 0.89, 0.74], [2.6, 0.93, 0.84], [3.2, 0.97, 0.93], [3.7, 0.965, 0.95], [Lh, 0.88, 0.90]],
      u1: [[0, 0.40, 0.41], [0.5, 0.52, 0.56], [0.95, 0.62, 0.68], [1.25, 0.70, 0.735], [1.95, 0.75, 0.78], [2.56, 0.73, 0.86], [3.2, 0.70, 0.90], [Lh, 0.66, 0.87]],
      u3: [[0, 0.28, 0.414], [0.5, 0.40, 0.545], [0.95, 0.50, 0.655], [1.25, 0.66, 0.77], [1.95, 0.54, 1.06], [2.25, 0.52, 1.08], [2.6, 0.52, 1.05], [3.3, 0.54, 0.95], [4.0, 0.56, 0.875], [Lh, 0.56, 0.86]],
      top: [[0, 0.417], [0.5, 0.55], [0.95, 0.66], [1.25, 0.78], [1.95, 1.08], [2.25, 1.10], [2.6, 1.07], [2.75, 1.0], [3.4, 0.89], [4.0, 0.855], [Lh, 0.865]],
      pillar: [[1.1, 0.01], [1.25, 0.035], [1.95, 0.03], [2.05, 0.02], [2.7, 0.03], [4.62, 0.03]],
      hard: [0.06, 0.12, 1.21, 1.25, 1.29, 1.91, 1.95, 2.56, intake[0], intake[1], 2.80, 4.0, 4.56], doors: [1.42, 2.49], soft: [0.2, 0.3, 0.42, 1.5, 1.6, 1.7, 1.8, 2.05, 2.15, 2.25, 2.35], fill: 0.17,
      face: [0.985, 1.0], tyre: [0.245, 0.325],
      cast: { n: 5, twist: 0.5, w0: 0.034, w1: 0.02, rimFrac: 0.8, deep: 0.13, dish: 0.035, face: M.darkFace, side: M.spokeSide, lip: M.red, cap: M.red, brake: { R: 0.19, tag: M.caliper }, loTag: M.darkFace, segs: 34 },
    };
    const GR = ['u1', 'gB', 'gM', 'gT'], RF = ['st', 'r1', 'r2'], WAIST = { a1: 1.34, s1: 1.5, a2: 1.75 };
    D.push = (u, n, p) => { const w = { a1: 0.12, s1: 0.5, a2: 1, s2: 0.72, a3: 0.2 }[n]; if (!w || u < 1.5 || u > intake[1] - 0.001) return null; const t = clamp((u - 1.5) / (intake[0] - 1.5), 0, 1); return [p[0] - 0.15 * w * t * t * (1.6 - 0.6 * t), p[1], p[2]]; };
    D.tag = (u, n, lo) => {
      if (['c0', 'in', 'well'].includes(n)) return T.under;
      if (n === 'lip') return M.satin;
      const door = !lo && D.doors.some((d) => u > d && u < d + 0.007);
      if (u > intake[0] && u < intake[1] && ['s1', 'a2', 's2', ...(lo ? [] : ['a1', 'a3'])].includes(n)) return M.mesh;
      if (['s0', 'a1', 's1', 'a2'].includes(n)) return door ? T.gap : n === 's0' || (u > (lo ? 1.34 : WAIST[n]) && u < 3.25) ? BK : PAINT; // the dark waist, its front edge leaning back
      if (GR.includes(n)) { if (u > 1.25 && u < 2.56) { const edge = !lo && (u < 1.29 || u > 2.54 || n === 'u1' || n === 'gT'); return edge ? T.gloss : GLASS; } return door ? T.gap : PAINT; }
      if (RF.includes(n) || n === 'u4') {
        if (u < 1.21) return u > 0.12 ? BK : PAINT; // the bonnet's dark middle
        if (u > 1.25 && u < 1.95) return (n === 'u4' && !lo) || (!lo && (u < 1.29 || u > 1.91)) ? T.gloss : GLASS;
        if (u > 2.80 && u < 4.0) return n === 'u4' && !lo ? T.gloss : M.mesh;
        return PAINT;
      }
      return door ? T.gap : PAINT;
    };
    const h = lowBody(S, D), z = h.zOf;
    lowWheels(S, D);
    // nose: a beak in the body's colour between two dark mouths, a red blade in each, a red splitter with its ends turned up
    endFace(S, h, h.noseH, 1, { cols: LOD ? [-1, 0, 1] : [-1, -0.75, -0.4, 0, 0.4, 0.75, 1], out: D.noseOut, tag: (n) => (n === 'lip' ? M.satin : PAINT) }, 30);
    both(S, h.nose, [[0.16, 0.21, 0.255], [0.30, 0.17, 0.315], [0.80, 0.16, 0.345], [0.95, 0.19, 0.31]], { tag: M.mesh, proud: 0.004, nx: 3 });
    const zN = (x) => z(0) - 0.46 * Math.pow(Math.abs(x) / 0.9, 1.6) + 0.04 * (1 - sq(x / 0.8));
    { const xs = LOD ? [-0.84, 0, 0.84] : [-0.86, -0.7, -0.45, -0.2, 0, 0.2, 0.45, 0.7, 0.86]; S.add(loft(xs.map((x) => { const e = zN(x) + 0.05; return [[e, 0.092], [e - 0.02, 0.106], [e - 0.4, 0.118], [e - 0.4, 0.085], [e - 0.02, 0.085]].map(([zz, y]) => [x, y, zz]); }), { def: M.red, capA: M.red, capB: M.red }), 35); }
    const wingAt = (u, f) => { const P = h.at(u), a = P.s2, b = P.s3, c = P.u1; return f < 0 ? lerp3(b, a, -f) : lerp3(b, c, f); }; wingAt.breaks = h.us;
    both(S, wingAt, [[0.20, -0.50, -0.16], [0.36, -0.36, 0.02], [0.56, -0.16, 0.12], [0.72, -0.02, 0.10]], { tag: LOD ? M.lensLo : M.lens, edge: T.gloss, proud: 0.003, nx: 3, ny: 3, crease: 24, cen: [0, 0.3, 1.2] });
    if (!LOD) {
      both(S, h.nose, [[0.30, 0.232, 0.24], [0.93, 0.25, 0.258]], { tag: M.red, proud: 0.016, nx: 4 });
      for (const sd of [1, -1]) S.add(slabX([[zN(0.86) + 0.05, 0.09], [zN(0.86) - 0.02, 0.24], [zN(0.86) - 0.32, 0.20], [zN(0.86) - 0.32, 0.09]], sd * 0.86 - 0.008, sd * 0.86 + 0.008, M.red), 30);
      both(S, wingAt, [[0.22, -0.44, -0.39], [0.36, -0.30, -0.25], [0.56, -0.10, -0.05], [0.70, 0.02, 0.07]], { tag: M.led, proud: 0.006, nx: 3, cen: [0, 0.3, 1.2] });
      both(S, wingAt, [[0.40, -0.16, -0.06], [0.47, -0.10, 0.0]], { tag: M.beam, edge: C.chrome, proud: 0.007, nx: 1, ny: 2, cen: [0, 0.3, 1.2] });
      // red lines: the edge of the dark bonnet, the sill, the front of the intake
      const ln = { tag: M.red, proud: 0.0025, nx: 4, walls: false };
      both(S, h.side, [[1.42, 0.165, 0.174], [2.2, 0.165, 0.174], [3.2, 0.18, 0.189]], { ...ln, nx: 5 });
      both(S, h.side, [[2.30, 0.20, 0.21], [2.48, 0.40, 0.41], [2.63, 0.60, 0.61]], ln);
      const w = (u, x) => { const p = h.deck(u, Math.abs(x)); return [Math.sign(x) * p[0], p[1] + 0.012, p[2]]; };
      S.add(pipe([w(1.28, -0.40), w(1.33, -0.12), w(1.34, 0.2)], 0.007, 4, T.black), 30);
      both(S, h.side, [[2.24, 0.64, 0.66], [2.40, 0.655, 0.675]], { tag: T.gap, proud: 0.002, nx: 2 });
    }
    // two wings, each on its own upright
    rearWing(S, { z: z(4.38), y: 1.10, chord: 0.34, x0: 0.13, x1: 0.97, rise: 0.05, tag: BK, plate: M.red, edge: M.red, struts: [[0.52, z(3.95), z(4.36), 0.86]] });
    // tail: black panel under an overhanging edge, one line of light, the pipes in the middle, fins below
    const TC = LOD ? [-1, 0, 1] : [-1, -0.95, -0.6, -0.3, 0, 0.3, 0.6, 0.95, 1];
    endFace(S, h, h.tailH, -1, { cols: TC, out: D.tailOut, tag: (n, a) => { if (n === 'lip') return M.satin; if (['s0', 'a1', 's1', 'a2'].includes(n)) return a > 0.95 ? PAINT : LOD ? M.mesh : { tag: M.mesh, recess: 0.06, wall: M.satin }; if (['s2', 'a3'].includes(n)) return a > 0.95 ? PAINT : T.gloss; return PAINT; } }, 28);
    const zT = (x) => z(Lh) + 0.14 * sq(x / 0.9) - 0.03 * (1 - sq(x / 0.9));
    const tl = (pts, wd, tag, d) => { for (const sd of [1, -1]) { const rings = pts.map(([x, y]) => { const e = zT(x) - 0.004; return [[sd * x, y - wd, e], [sd * x, y + wd, e], [sd * x, y + wd, e - d], [sd * x, y - wd, e - d]]; }); S.add(loft(rings, { def: tag, capA: tag, capB: tag }), 30); } };
    tl(LOD ? [[0.25, 0.80], [0.86, 0.80]] : [[0.0, 0.80], [0.5, 0.80], [0.70, 0.815], [0.88, 0.84]], LOD ? 0.02 : 0.008, LOD ? L.tail : M.tailHi, 0.012);
    if (!LOD) {
      for (const sd of [1, -1]) S.add(loft([[0.03, 1], [-0.06, 1], [-0.063, 0.84], [-0.01, 0.84]].map(([d, k]) => circle([sd * 0.085, 0.60, zT(0) + d], [1, 0, 0], [0, 1, 0], 0.062 * k, 10)), { tag: (s) => (s === 2 ? T.gap : M.burnt), capB: T.gap }), 28);
      S.plate([0, 0.44, zT(0) + 0.012], [-1, 0, 0], [0, 1, 0], 0.46, 0.115); S.add(box(0, 0.44, zT(0) + 0.022, 0.49, 0.14, 0.014, T.black), 30);
      for (const x of [0.2, 0.42, 0.64]) for (const sd of [1, -1]) S.add(slabX([[z(4.2), 0.13], [z(4.64), 0.21], [z(4.65), 0.38], [z(4.56), 0.39]], sd * x - 0.006, sd * x + 0.006, M.red), 30);
    } else S.plate([0, 0.44, zT(0) - 0.005], [-1, 0, 0], [0, 1, 0], 0.46, 0.115);
    S.add(slabX([[z(4.15), 0.115], [z(4.62), 0.21], [z(4.62), 0.225], [z(4.15), 0.14]], -0.74, 0.74, M.satin), 30);
    { const y = 0.215, e = h.nose(0, y)[2] + 0.014; S.plate([0, y, e + 0.0085], [1, 0, 0], norm([0, 1, 0.24]), 0.36, 0.09); S.add(box(0, y, e, 0.38, 0.105, 0.012, T.black, { rx: 0.236 }), 30); }
    wing(S, [0.79, 0.875, z(1.50)], 0.19, PAINT);
    lowCabin(S, { x: 0.33, y: 0.24, z: z(1.91), floor: 0.12, wheel: [0.36, 0.49], eye: [0.70, 0.02], dashY: 0.70, dashZ: z(1.33) - 0.10, W: 1.30, seat: M.black, accent: cabin(0.30, 0.02, 0.02) });
    S.bodyWidth = 2.06;
  }

  // ------------------------------------------------------------------ muscle
  // Front-engined coupe with a square jaw: an upright nose with two wide grilles, a long flat bonnet with a rise down its middle,
  // a fastback roof ending in a kicked-up tail with a low wing over it. Trim lines, mirrors and brakes in one loud colour.
  function buildMuscle(S) {
    const Lm = 4.80, D = {
      z0: 2.42, Lb: Lm, crease: 44, bow: [0.01, 0.014], gap: 0.034, arch: [[0.93, 0.36], [3.74, 0.365]], in: 0.62, flare: 0.006, lift: 0.006, round: 0.03,
      nose: [0.17, 0.6, 2.4], tail: [0.12, 0.5], noseOut: 0.04, tailOut: 0.03, lean: [[0.2, -0.05], [0.4, -0.01], [0.6, 0.03], [0.74, 0.045]], cowl: 1.95, header: 2.58, screenBow: 0.15, cabinEnd: 3.55, rail: 0.05,
      s0: [[0, 0.84, 0.19], [0.4, 0.92, 0.165], [0.93, 0.945, 0.16], [1.5, 0.945, 0.155], [3.1, 0.945, 0.155], [3.74, 0.955, 0.165], [4.3, 0.93, 0.24], [Lm, 0.88, 0.33]],
      s1: [[0, 0.85, 0.36], [0.4, 0.935, 0.37], [0.93, 0.965, 0.38], [1.5, 0.94, 0.34], [2.4, 0.925, 0.34], [3.1, 0.94, 0.37], [3.74, 0.98, 0.45], [4.3, 0.955, 0.50], [Lm, 0.90, 0.52]],
      s2: [[0, 0.84, 0.58], [0.4, 0.935, 0.66], [0.93, 0.97, 0.73], [1.5, 0.955, 0.72], [2.4, 0.945, 0.72], [3.1, 0.96, 0.75], [3.74, 0.99, 0.82], [4.3, 0.955, 0.81], [Lm, 0.89, 0.79]],
      s3: [[0, 0.78, 0.70], [0.3, 0.85, 0.77], [0.65, 0.885, 0.83], [0.95, 0.89, 0.865], [1.5, 0.875, 0.875], [2.2, 0.865, 0.885], [2.8, 0.87, 0.90], [3.4, 0.895, 0.945], [3.8, 0.89, 0.955], [4.4, 0.84, 0.95], [Lm, 0.80, 0.935]],
      u1: [[0, 0.62, 0.725], [0.5, 0.68, 0.81], [0.95, 0.70, 0.865], [1.5, 0.715, 0.895], [1.95, 0.73, 0.905], [2.5, 0.76, 0.915], [3.0, 0.745, 0.94], [3.5, 0.70, 0.985], [4.0, 0.66, 0.995], [Lm, 0.62, 0.975]],
      u3: [[0, 0.50, 0.735], [0.5, 0.56, 0.825], [0.95, 0.60, 0.88], [1.5, 0.63, 0.915], [1.95, 0.69, 0.945], [2.58, 0.585, 1.30], [2.85, 0.57, 1.335], [3.2, 0.56, 1.30], [3.6, 0.55, 1.19], [4.0, 0.55, 1.08], [4.4, 0.55, 1.01], [Lm, 0.54, 0.985]],
      top: [[0, 0.745], [0.5, 0.855], [0.95, 0.915], [1.5, 0.955], [1.95, 0.965], [2.58, 1.325], [2.9, 1.37], [3.2, 1.355], [3.6, 1.26], [4.1, 1.10], [4.4, 1.025], [Lm, 1.0]],
      pillar: [[1.8, 0.01], [1.95, 0.03], [2.58, 0.03], [2.68, 0.015], [3.1, 0.03], [4.15, 0.03], [4.3, 0.02]],
      hard: [0.05, 1.95, 1.99, 2.54, 2.58, 3.08, 3.12, 3.42, 3.55, 4.08, 4.12], doors: [1.86, 3.06], soft: [0.12, 0.22, 0.34], fill: 0.20,
      face: [0.955, 0.972], tyre: [0.265, 0.305],
      cast: { n: 5, fork: 0, spread: 0.5, w0: 0.02, w1: 0.014, rimFrac: 0.78, deep: 0.12, dish: 0.04, face: M.darkFace, side: M.spokeSide, cap: M.lime, brake: { R: 0.185, tag: M.lime }, loTag: M.darkFace, segs: 34 },
    };
    const GR = ['u1', 'gB', 'gM', 'gT'], RF = ['st', 'r1', 'r2'];
    D.tag = (u, n, lo) => {
      if (['c0', 'in', 'well'].includes(n)) return T.under;
      if (n === 'lip') return M.satin;
      const door = !lo && D.doors.some((d) => u > d && u < d + 0.007);
      if (GR.includes(n)) {
        if (u > 1.99 && u < 3.42) { const edge = !lo && (u < 2.03 || u > 3.40 || (u > 3.04 && u < 3.08) || n === 'u1' || n === 'gT'); return edge ? T.gloss : GLASS; }
        return door ? T.gap : PAINT;
      }
      if (RF.includes(n) || (lo && n === 'u4')) {
        if (u > 1.95 && u < 2.58) return !lo && (u < 1.99 || u > 2.54) ? T.gloss : GLASS;
        if (u > 3.12 && u < 4.12) return !lo && u > 4.08 ? T.gloss : GLASS;
        return PAINT;
      }
      if (n === 'u4' && ((u > 1.95 && u < 2.58) || (u > 3.12 && u < 4.12))) return T.gloss;
      return door ? T.gap : PAINT;
    };
    const h = lowBody(S, D), z = h.zOf;
    lowWheels(S, D);
    // nose: a wide grille between the lamps, a wider mouth under it, corner ducts, a splitter with a bright front edge
    endFace(S, h, h.noseH, 1, { cols: LOD ? [-1, 0, 1] : [-1, -0.75, -0.4, 0, 0.4, 0.75, 1], out: D.noseOut, tag: (n) => (n === 'lip' ? M.satin : PAINT) }, 46);
    const sym = (A) => [...A.slice(1).reverse().map(([a, p, q]) => [-a, p, q]), ...A];
    for (const A of [[[0, 0.475, 0.625], [0.40, 0.475, 0.625], [0.56, 0.50, 0.615], [0.63, 0.545, 0.60]], [[0, 0.225, 0.405], [0.45, 0.225, 0.405], [0.62, 0.25, 0.395], [0.70, 0.30, 0.37]]]) {
      if (!LOD) patch(S, h.nose, 1, sym(A).map(([a, p, q]) => [a * 1.03, p - 0.01, q + 0.01]), { tag: T.gloss, proud: 0.006, nx: 2 });
      patch(S, h.nose, 1, sym(A), { tag: M.mesh, proud: 0.0085, nx: 2, walls: false });
    }
    both(S, h.nose, [[0.66, 0.535, 0.61], [0.80, 0.53, 0.625], [0.95, 0.56, 0.63]], { tag: LOD ? M.lensLo : M.lens, edge: T.gloss, proud: 0.004, nx: 2, ny: 2 });
    if (!LOD) {
      for (const y of [0.515, 0.55, 0.585]) patch(S, h.nose, 1, [[-0.55, y - 0.003, y + 0.003], [0.55, y - 0.003, y + 0.003]], { tag: M.slat, proud: 0.014, nx: 6 });
      for (const y of [0.27, 0.315, 0.36]) patch(S, h.nose, 1, [[-0.6, y - 0.003, y + 0.003], [0.6, y - 0.003, y + 0.003]], { tag: M.slat, proud: 0.014, nx: 6 });
      both(S, h.nose, [[0.67, 0.538, 0.548], [0.80, 0.534, 0.544], [0.95, 0.563, 0.573]], { tag: M.led, proud: 0.009, nx: 2 });
      both(S, h.nose, [[0.72, 0.562, 0.606], [0.80, 0.56, 0.612], [0.88, 0.572, 0.614]], { tag: M.beam, edge: C.chrome, proud: 0.008, nx: 1, ny: 2 });
      both(S, h.nose, [[0.76, 0.23, 0.36], [0.86, 0.225, 0.385], [0.96, 0.25, 0.37]], { tag: M.mesh, proud: 0.005, nx: 2 });
    }
    const zN = (x) => z(0) - 0.17 * Math.pow(Math.abs(x) / 0.9, 2.4) + 0.06 * (1 - sq(x / 0.85));
    { const xs = LOD ? [-0.86, 0, 0.86] : [-0.88, -0.62, -0.3, 0, 0.3, 0.62, 0.88]; S.add(loft(xs.map((x) => { const e = zN(x) + 0.03; return [[e, 0.132], [e - 0.02, 0.146], [e - 0.35, 0.152], [e - 0.35, 0.125], [e - 0.02, 0.125]].map(([zz, y]) => [x, y, zz]); }), { tag: (s, i) => (i === 0 || i === 4 ? M.lime : M.satin), capA: M.satin, capB: M.satin }), 35); }
    if (!LOD) {
      // bonnet: shut line, two outlets
      for (const sd of [1, -1]) patch(S, h.deck, sd, [[0.26, 0, 0.56], [0.266, 0, 0.56]], { tag: T.gap, proud: 0.0012, nx: 1, ny: 5, walls: false });
      both(S, h.deck, [[0.95, 0.20, 0.30], [1.02, 0.18, 0.34], [1.36, 0.20, 0.345], [1.43, 0.23, 0.32]], { tag: M.mesh, proud: 0.002, nx: 2 });
      // a scoop ahead of the rear wheel with a bright blade at its front, a bright line along the sill
      both(S, h.side, [[3.10, 0.50, 0.66], [3.20, 0.49, 0.70], [3.31, 0.50, 0.71]], { tag: M.mesh, proud: 0.004, nx: 2, ny: 2 });
      both(S, h.side, [[3.07, 0.49, 0.67], [3.10, 0.48, 0.71]], { tag: M.lime, proud: 0.012, nx: 1, ny: 2 });
      both(S, h.side, [[1.40, 0.20, 0.214], [3.28, 0.20, 0.214]], { tag: M.lime, proud: 0.017, nx: 6 });
      both(S, h.side, [[2.80, 0.775, 0.797], [2.98, 0.78, 0.802]], { tag: T.gap, proud: 0.002, nx: 2 });
      const w = (u, x) => { const p = h.deck(u, Math.abs(x)); return [Math.sign(x) * p[0], p[1] + 0.012, p[2]]; };
      S.add(pipe([w(1.98, -0.54), w(2.035, -0.26), w(2.04, 0.02)], 0.007, 4, T.black), 30); S.add(pipe([w(1.97, -0.03), w(2.025, 0.25), w(2.03, 0.52)], 0.007, 4, T.black), 30);
    }
    both(S, h.side, [[1.38, 0.16, 0.20], [3.30, 0.16, 0.20]], { tag: M.satin, proud: 0.016, nx: 6 });
    // tail: a black panel with the lamps in it, a kicked-up lip, a low wing, pipes at the corners
    const TC = LOD ? [-1, 0, 1] : [-1, -0.93, -0.6, -0.3, 0, 0.3, 0.6, 0.93, 1];
    endFace(S, h, h.tailH, -1, { cols: TC, out: D.tailOut, tag: (n, a) => (['lip', 's0', 'a1'].includes(n) ? M.satin : ['s2', 'a3'].includes(n) && a < 0.93 ? T.gloss : PAINT) }, 46);
    const zT = (x) => z(Lm) + 0.12 * sq(x / 0.9) - 0.03 * (1 - sq(x / 0.82));
    const bar = (pts, wd, tag, d, e0 = 0) => { for (const sd of [1, -1]) S.add(loft(pts.map(([x, y, k = 1]) => { const e = zT(x) + e0; return [[sd * x, y - wd * k, e + 0.01], [sd * x, y + wd * k, e + 0.01], [sd * x, y + wd * k, e - d], [sd * x, y - wd * k, e - d]]; }), { def: tag, capA: tag, capB: tag }), 30); };
    bar([[0.30, 0.865], [0.56, 0.866], [0.80, 0.868]], 0.032, LOD ? L.tail : M.tailDark, 0.010);
    if (!LOD) { bar([[0.32, 0.878], [0.56, 0.879], [0.79, 0.881]], 0.007, M.tailHi, 0.014); bar([[0.32, 0.852], [0.56, 0.853], [0.79, 0.855]], 0.007, M.tail, 0.014); }
    { const xs = LOD ? [-0.74, 0, 0.74] : [-0.78, -0.55, -0.28, 0, 0.28, 0.55, 0.78]; S.add(loft(xs.map((x) => { const e = zT(x), y = 1.012 - 0.07 * sq(x / 0.8); return [[e + 0.26, y - 0.004], [e - 0.02, y + 0.034], [e - 0.026, y + 0.024], [e + 0.04, y - 0.05], [e + 0.26, y - 0.05]].map(([zz, yy]) => [x, yy, zz]); }), { def: PAINT, capA: PAINT, capB: PAINT }), 35); }
    rearWing(S, { z: z(Lm) + 0.12, y: 1.12, chord: 0.26, x0: 0, x1: 0.86, rise: 0.035, drop: 0.04, tag: T.gloss, edge: M.lime, struts: [[0.46, z(Lm) + 0.27, z(Lm) + 0.05, 0.97]] });
    S.plate([0, 0.62, zT(0) - 0.012], [-1, 0, 0], [0, 1, 0], 0.46, 0.115); if (!LOD) S.add(box(0, 0.62, zT(0) - 0.002, 0.50, 0.14, 0.016, T.black), 30);
    if (!LOD) {
      for (const sd of [1, -1]) for (const x of [0.50, 0.63]) S.add(loft([[0.08, 1], [-0.04, 1], [-0.044, 0.86], [0.02, 0.86]].map(([d, k]) => circle([sd * x, 0.36, zT(x) + d], [1, 0, 0], [0, 1, 0], 0.05 * k, 14)), { tag: (s) => (s === 2 ? T.gap : M.gun), capB: T.gap }), 40);
      for (const x of [-0.27, -0.09, 0.09, 0.27]) S.add(slabX([[z(4.4), 0.17], [zT(0) - 0.02, 0.25], [zT(0) + 0.02, 0.38], [z(4.6), 0.31]], x - 0.006, x + 0.006, M.satin), 30);
    }
    { const e = h.nose(0, 0.43)[2] + 0.02; S.plate([0, 0.43, e + 0.012], [1, 0, 0], [0, 1, 0], 0.42, 0.105); S.add(box(0, 0.43, e + 0.003, 0.44, 0.12, 0.014, T.black), 30); }
    wing(S, [0.80, 0.99, z(2.12)], 0.19, M.lime);
    lowCabin(S, { x: 0.36, y: 0.42, z: z(2.80), floor: 0.165, wheel: [0.30, 0.50], eye: [0.72, 0.08], dashY: 0.90, dashZ: z(2.11) - 0.06, W: 1.36, seat: M.black, accent: cabin(0.05, 0.05, 0.055) });
    S.add(box(0, 0.88, z(3.78), 1.10, 0.03, 0.8, M.soft, { rx: -0.05 }), 30);
    S.bodyWidth = 1.98;
  }

  // ------------------------------------------------------------ two-wheelers
  // The bars, fork, front mudguard and lamp of each stand in forkSoup, so on the player's machine they turn about the steering head.
  // Seat, grips and pegs keep the distances of 'motorbike' (and 'scooter'), so the riders posed for those fit these.
  // closed body lofted along Z through hard-edged sections: K: [z, [[x, y], ...] half section from bottom middle to top middle]
  function facet(K, tag, o = {}) {
    const rings = K.map(([z, H]) => { const out = []; for (const p of H) out.push([p[0] + (o.cx || 0), p[1], z]); for (let i = H.length - 1; i >= 0; i--) if (H[i][0] > 1e-6) out.push([-H[i][0] + (o.cx || 0), H[i][1], z]); return out; });
    return loft(rings, { def: tag, tag: o.tag, capA: o.capA === undefined ? tag : o.capA, capB: o.capB === undefined ? tag : o.capB });
  }
  // a curved plate from a grid of points g[s][i], given thickness inward along X: a fairing side. tag(s, i) picks each cell's material
  function plate(g, th, tag, inner) {
    const out = [], ns = g.length, n = g[0].length, back = g.map((r) => r.map((p) => [p[0] - Math.sign(p[0]) * th, p[1], p[2]]));
    const q = (a, b, c, d, dir, t) => out.push(...orientDir([mk(a, b, c, t), mk(a, c, d, t)], dir)), sx = Math.sign(g[0][0][0]);
    for (let s = 0; s < ns - 1; s++) for (let i = 0; i < n - 1; i++) { q(g[s][i], g[s + 1][i], g[s + 1][i + 1], g[s][i + 1], [sx, 0, 0], tag(s, i)); q(back[s][i], back[s + 1][i], back[s + 1][i + 1], back[s][i + 1], [-sx, 0, 0], inner); }
    const mid = (r) => mul(r.reduce((a, p) => add3(a, p), [0, 0, 0]), 1 / r.length), edge = (A, B, A1, B1, ref) => { const m = mid([A, B]); q(A, B, B1, A1, sub(m, ref), inner); };
    for (let s = 0; s < ns - 1; s++) { edge(g[s][0], g[s + 1][0], back[s][0], back[s + 1][0], g[s][1]); edge(g[s][n - 1], g[s + 1][n - 1], back[s][n - 1], back[s + 1][n - 1], g[s][n - 2]); }
    for (let i = 0; i < n - 1; i++) { edge(g[0][i], g[0][i + 1], back[0][i], back[0][i + 1], g[1][i]); edge(g[ns - 1][i], g[ns - 1][i + 1], back[ns - 1][i], back[ns - 1][i + 1], g[ns - 2][i]); }
    return out;
  }
  const grips = (S, x, y, z, bk, L0 = 0.115) => { for (const sd of [1, -1]) { S.add(tube([sd * (x - L0 / 2), y, z + bk], [sd * (x + L0 / 2), y, z - bk], 0.0175, 0.0175, sg(8, 4), T.rubber), 50); if (!LOD) { S.add(pipe([[sd * (x - 0.08), y + 0.002, z + 0.05], [sd * (x + 0.02), y - 0.006, z + 0.058], [sd * (x + 0.055), y - 0.006, z + 0.045]], 0.005, 4, C.steel), 30); S.add(rbox(sd * (x - 0.09), y + 0.002, z + 0.012, 0.045, 0.04, 0.045, T.black, { r: 0.012, bev: 0.01 }), 45); } } };
  const winker = (S, sd, x, y, z, len = 0.05) => { S.add(tube([sd * (x - 0.05), y, z], [sd * x, y, z], 0.007, 0.007, 4, T.black, { caps: false }), 30); S.add(LOD ? box(sd * (x + len / 2), y, z, len, 0.03, 0.03, L.amber) : rbox(sd * (x + len / 2), y, z, len, 0.028, 0.035, L.amber, { r: 0.012, bev: 0.01 }), 45); };
  const steerAxis = (a, b) => norm(sub(b, a));

  // --------------------------------------------------------------- sportbike
  // Full fairing with hard edges, twin lamps under a bubble screen, a split seat climbing to a sharp tail, fat rear tyre.
  function buildSportbike(S) {
    const r = 0.30, zF = 0.70, zR = -0.66, seatZ = -0.24, pv = [0, 0.90, 0.415];
    const top = [0, 0.93, 0.40], ax = steerAxis([0, r, zF - 0.045], top), Fk = forkSoup(S, pv, ax);
    bikeWheel(S, zF, r, 0.11, { spokes: 5, color: M.gold, tyre: 0.075, hubR: 0.045, hubW: 0.035, disc: 1, discR: 0.145 });
    if (!LOD) { const W = K.split() ? K.split().wheels[0].S : S; W.add(lathe([[0.10, 0.002], [0.145, 0.002], [0.145, -0.002], [0.10, -0.002]], -0.05, r, zF, 1, 18, () => C.disc, true), 30); }
    bikeWheel(S, zR, r, 0.15, { spokes: 5, color: M.gold, tyre: 0.082, hubR: 0.055, hubW: 0.05, disc: -1, discR: 0.105 });
    const fk = (t) => [zF + (0.40 - zF) * t, r + (0.93 - r) * t];
    for (const sd of [1, -1]) {
      const P = (t) => { const [z, y] = fk(t); return [sd * 0.095, y, z]; };
      Fk.add(tube(P(-0.03), P(0.40), 0.020, 0.018, sg(10, 4), C.steel), 50); Fk.add(tube(P(0.38), P(1.02), 0.027, 0.027, sg(10, 4), M.gold), 50);
      if (!LOD) Fk.add(rbox(sd * 0.078, r + 0.085, zF - 0.14, 0.035, 0.11, 0.06, M.darkFace, { rx: -0.5, r: 0.012, bev: 0.012 }), 45);
    }
    Fk.add(arcStrip(r, zF, r + 0.018, 0.012, [0.06, 0.066], 48, 158, sg(10, 5), PAINT, 0, { lip: 0.035 }), 50);
    for (const t of [0.80, 1]) { const [z, y] = fk(t); Fk.add(rbox(0, y, z, 0.24, 0.028, 0.07, T.black, { rx: -0.44, r: 0.02, bev: 0.008 }), 45); }
    for (const sd of [1, -1]) Fk.add(tube([sd * 0.095, 0.955, 0.40], [sd * 0.25, 0.995, 0.41], 0.012, 0.012, sg(6, 4), T.black), 50);
    grips(Fk, 0.30, 1.0, 0.39, 0.014);

    // upper cowl: beak, twin lamps, bubble screen, mirrors on stalks
    const U = (z, yb, yt, w, wm, ym, wt) => [z, [[0, yb], [w * 0.55, yb], [wm, ym], [w, yt - 0.03], [wt, yt], [0, yt + 0.006]]];
    const UC = [U(0.40, 0.76, 0.985, 0.165, 0.185, 0.86, 0.12), U(0.50, 0.745, 0.985, 0.17, 0.19, 0.855, 0.12), U(0.62, 0.74, 0.955, 0.15, 0.165, 0.845, 0.10), U(0.72, 0.745, 0.905, 0.115, 0.125, 0.835, 0.075), U(0.80, 0.755, 0.855, 0.068, 0.075, 0.82, 0.04), U(0.835, 0.775, 0.83, 0.03, 0.034, 0.81, 0.018)];
    S.add(facet(UC, PAINT, { capA: T.black, tag: (s, i) => (i === 0 || i === 10 ? T.black : PAINT) }), 26);
    // fairing face as a function: along its nose (z) and up its side (0 low edge, 1 widest line, 2 shoulder)
    const face = (z, v) => { let i = 1; while (i < UC.length - 1 && UC[i][0] < z) i++; const t = (z - UC[i - 1][0]) / (UC[i][0] - UC[i - 1][0]), A = UC[i - 1][1], B = UC[i][1], k = Math.min(1, Math.floor(clamp(v, 0, 1.999))), f = v - k, p = (H) => [lerp(H[k + 1][0], H[k + 2][0], f), lerp(H[k + 1][1], H[k + 2][1], f)], a = p(A), b = p(B); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), z]; };
    const fo = { cen: [0, 0.83, 0.3], crease: 30 };
    both(S, face, [[0.585, 0.98, 1.30], [0.70, 0.55, 1.35], [0.795, 0.45, 1.05]], { ...fo, tag: LOD ? L.headLo : M.lens, edge: T.gloss, proud: 0.003, nx: 2, ny: 2 });
    if (!LOD) { both(S, face, [[0.60, 1.18, 1.26], [0.70, 1.18, 1.30], [0.79, 0.90, 1.01]], { ...fo, tag: M.led, proud: 0.006, nx: 2 }); both(S, face, [[0.69, 0.68, 1.02], [0.755, 0.58, 0.95]], { ...fo, tag: M.beam, edge: C.chrome, proud: 0.007, nx: 1, ny: 2 }); }
    S.add(box(0, 0.79, 0.838, 0.04, 0.03, 0.012, T.black), 30);
    { const SC = [[0.40, 0.985, 0.115, 1.10], [0.48, 0.985, 0.12, 1.075], [0.58, 0.965, 0.105, 1.025], [0.67, 0.93, 0.075, 0.955]], rows = SC.map(([z, y, w, yt]) => [-1, -0.6, 0, 0.6, 1].map((f) => [f * w, lerp(yt, y, f * f * 0.9 + 0.1 * Math.abs(f)), z])), g = []; for (let s = 0; s < 3; s++) for (let i = 0; i < 4; i++) g.push(...orientAway([mk(rows[s][i], rows[s + 1][i], rows[s + 1][i + 1], GLASS), mk(rows[s][i], rows[s + 1][i + 1], rows[s][i + 1], GLASS)], [0, 0.85, 0.3])); S.add(g, 60); }
    for (const sd of [1, -1]) { stalkMirror(S, sd, [sd * 0.13, 0.98, 0.56], [sd * 0.30, 1.135, 0.50], 0.13, 0.06); winker(S, sd, 0.225, 0.80, 0.42); }
    if (!LOD) S.add(rbox(0, 0.985, 0.445, 0.17, 0.10, 0.02, T.gloss, { rx: -0.5, r: 0.02, bev: 0.006 }), 45), S.add(rbox(0, 0.992, 0.433, 0.13, 0.066, 0.004, M.screen, { rx: -0.5, r: 0.01, bev: 0.001 }), 45);

    // side fairings: creased plates from behind the front wheel to the footpegs, with a black vent and the belly in black
    const col = (z, a) => a.map(([x, y]) => [x, y, z]);
    const FG = [col(0.50, [[0.10, 0.60], [0.155, 0.65], [0.165, 0.72], [0.178, 0.80], [0.17, 0.86]]), col(0.36, [[0.115, 0.36], [0.175, 0.50], [0.20, 0.64], [0.205, 0.755], [0.175, 0.86]]), col(0.22, [[0.10, 0.25], [0.18, 0.40], [0.215, 0.585], [0.215, 0.72], [0.165, 0.80]]), col(0.06, [[0.09, 0.215], [0.175, 0.34], [0.205, 0.51], [0.205, 0.64], [0.155, 0.70]]), col(-0.10, [[0.08, 0.215], [0.15, 0.30], [0.175, 0.40], [0.175, 0.50], [0.15, 0.56]]), col(-0.22, [[0.075, 0.235], [0.12, 0.275], [0.135, 0.31], [0.13, 0.34], [0.115, 0.36]])];
    for (const sd of [1, -1]) {
      S.add(plate(FG.map((c) => c.map((p) => [sd * p[0], p[1], p[2]])), 0.012, (s, i) => (i === 0 ? T.black : s === 2 && i === 2 ? T.black : PAINT), T.black), 24);
      if (!LOD) { for (const k of [0, 1, 2]) S.add(rbox(sd * (0.214 - k * 0.003), 0.60 - k * 0.028 + 0.03, 0.14 - k * 0.012, 0.008, 0.008, 0.12, M.satin, { rx: -0.35, r: 0.003, bev: 0.002 }), 30);
        S.add(slabX([[0.33, 0.665], [0.30, 0.70], [0.10, 0.62], [0.06, 0.59]], sd * 0.2, sd * 0.219, M.white), 30); }
    }
    S.add(blobZ([[-0.20, 0.215, 0.33, 0.07], [0.05, 0.19, 0.35, 0.10], [0.22, 0.225, 0.40, 0.095], [0.33, 0.33, 0.46, 0.06]], sg(10, 6), 3, T.black, { sub: 1 }), 45);
    // engine and frame seen behind and under the fairing
    S.add(rbox(0, 0.42, -0.06, 0.25, 0.24, 0.34, T.engine, { r: 0.05, bev: 0.04 }), 50); S.add(box(0, 0.55, 0.12, 0.24, 0.26, 0.26, T.under), 30);
    for (const sd of [1, -1]) {
      if (!LOD) { S.add(tube([sd * 0.12, 0.36, -0.07], [sd * 0.155, 0.36, -0.07], 0.075, 0.062, 14, M.gun), 45); S.add(disc([sd * 0.1555, 0.36, -0.07], [sd, 0, 0], 0.045, 12, T.steelDark), 30); }
      S.add(pipe([[sd * 0.09, 0.84, 0.32], [sd * 0.135, 0.71, 0.10], [sd * 0.13, 0.56, -0.18], [sd * 0.115, 0.34, -0.24]], [0.026, 0.034, 0.032, 0.026], sg(6, 4), M.silver, { caps: false }), 45);
      S.add(pipe([[sd * 0.085, 0.36, -0.20], [sd * 0.112, 0.345, -0.42], [sd * 0.105, r, zR]], [0.034, 0.030, 0.022], sg(6, 4), M.silver), 45);
      S.add(tube([sd * 0.12, 0.30, -0.17], [sd * 0.225, 0.30, -0.17], 0.012, 0.012, sg(6, 4), T.metal), 40);
      if (!LOD) { S.add(slabX([[-0.12, 0.28], [-0.12, 0.46], [-0.20, 0.44], [-0.21, 0.29]], sd * 0.128, sd * 0.136, M.gun), 30); S.add(tube([sd * 0.10, 0.44, -0.52], [sd * 0.20, 0.44, -0.54], 0.010, 0.010, 5, T.metal), 40); S.add(pipe([[sd * 0.09, 0.60, -0.36], [sd * 0.13, 0.44, -0.52]], 0.010, 5, T.black), 40); }
    }
    if (!LOD) { S.add(rbox(0.095, 0.335, -0.44, 0.016, 0.075, 0.46, T.black, { rx: -0.03, r: 0.006, bev: 0.01 }), 45); S.add(tube([0, 0.40, -0.36], [0, 0.63, -0.28], 0.032, 0.032, 10, M.red), 45); }
    // short exhaust low on the right
    S.add(pipe([[-0.06, 0.26, 0.10], [-0.10, 0.24, -0.12], [-0.15, 0.30, -0.32]], 0.022, sg(8, 4), C.pipe, { caps: false }), 50);
    S.add(loft([[-0.30, 0.026, 0.035], [-0.36, 0.044, 0.06], [-0.60, 0.046, 0.066], [-0.665, 0.036, 0.05]].map(([z, w, q]) => ringXY(z, 0.335 - (z + 0.36) * 0.22 - q, 0.335 - (z + 0.36) * 0.22 + q, w, sg(10, 6), 3, -0.17)), { tag: (s) => (s === 2 ? T.black : M.gun), capA: M.gun, capB: T.gap }), 40);

    // tank with knee recesses, rider's seat, raised pillion pad, sharp tail
    const Tk = [[-0.17, [[0, 0.70], [0.08, 0.71], [0.10, 0.77], [0.075, 0.82], [0, 0.835]]], [-0.08, [[0, 0.68], [0.09, 0.69], [0.115, 0.78], [0.10, 0.865], [0, 0.90]]], [0.06, [[0, 0.68], [0.12, 0.69], [0.165, 0.82], [0.13, 0.925], [0, 0.955]]], [0.20, [[0, 0.70], [0.14, 0.72], [0.185, 0.835], [0.13, 0.94], [0, 0.965]]], [0.32, [[0, 0.74], [0.12, 0.76], [0.155, 0.84], [0.10, 0.915], [0, 0.93]]], [0.38, [[0, 0.79], [0.08, 0.80], [0.10, 0.84], [0.06, 0.88], [0, 0.89]]]];
    S.add(facet(Tk, PAINT), 34);
    if (!LOD) { S.add(tube([0, 0.952, 0.15], [0, 0.968, 0.152], 0.04, 0.036, 16, M.gun), 45); }
    S.add(blobZ([[-0.44, 0.745, 0.80, 0.125], [-0.38, 0.73, 0.812, 0.145], [-0.24, 0.72, 0.808, 0.145], [-0.14, 0.725, 0.815, 0.11], [-0.08, 0.74, 0.815, 0.08]], sg(12, 6), 3, T.seat, { sub: 2, domeA: 0.02, domeB: 0.02 }), 55);
    const Ta = [[-0.98, [[0, 0.885], [0.03, 0.885], [0.045, 0.90], [0.03, 0.915], [0, 0.92]]], [-0.84, [[0, 0.80], [0.055, 0.805], [0.085, 0.865], [0.065, 0.905], [0, 0.915]]], [-0.62, [[0, 0.71], [0.085, 0.715], [0.13, 0.805], [0.10, 0.87], [0, 0.885]]], [-0.42, [[0, 0.64], [0.10, 0.65], [0.15, 0.745], [0.125, 0.795], [0, 0.80]]], [-0.22, [[0, 0.60], [0.09, 0.61], [0.125, 0.68], [0.115, 0.725], [0, 0.73]]]];
    S.add(facet(Ta, PAINT, { tag: (s, i) => (i === 0 || i === 7 || i === 8 ? T.black : PAINT) }), 26);
    S.add(blobZ([[-0.82, 0.895, 0.925, 0.05], [-0.74, 0.875, 0.922, 0.09], [-0.60, 0.85, 0.905, 0.11], [-0.50, 0.80, 0.875, 0.115], [-0.46, 0.79, 0.845, 0.10]], sg(10, 6), 3, T.seat, { sub: 2, domeA: 0.015, domeB: 0.015 }), 55);
    S.add(LOD ? box(0, 0.90, -0.985, 0.09, 0.03, 0.02, L.tail) : facet([[-0.992, [[0, 0.888], [0.028, 0.888], [0.043, 0.90], [0.028, 0.912], [0, 0.915]]], [-0.978, [[0, 0.886], [0.031, 0.886], [0.047, 0.90], [0.031, 0.915], [0, 0.918]]]], M.tailHi), 30);
    // hugger, plate holder hung under the tail
    S.add(arcStrip(r, zR, r + 0.018, 0.010, 0.08, 62, 128, sg(7, 3), T.black), 50);
    S.add(slabX([[-0.86, 0.80], [-0.98, 0.66], [-0.985, 0.50], [-0.965, 0.50], [-0.955, 0.65], [-0.76, 0.76]], -0.05, 0.05, T.black), 30);
    { const up = norm([0, 1, 0.05]); S.plate([0, 0.565, -0.995 - (LOD ? 0.012 : 0)], [-1, 0, 0], up, 0.20, 0.10, 'square'); S.add(box(0, 0.565, -0.986, 0.215, 0.115, 0.008, T.black), 30); }
    for (const sd of [1, -1]) winker(S, sd, 0.10, 0.665, -0.965, 0.045);
    if (!LOD) S.add(pipe([[0.10, 0.27, -0.12], [0.165, 0.19, -0.34]], 0.009, 5, T.black), 30);
    S.anchors.seat = [0, 0.805, seatZ]; S.anchors.gripL = [0.30, 1.0, 0.39]; S.anchors.gripR = [-0.30, 1.0, 0.39]; S.anchors.footL = [0.18, 0.314, -0.17]; S.anchors.footR = [-0.18, 0.314, -0.17]; S.anchors.eye = [0, 1.50, -0.06];
    S.bodyWidth = 0.72;
  }

  // ---------------------------------------------------------------- commuter
  // The motorcycle every second office-goer rides: small fairing round the headlamp, slim tank with a stripe, one long flat seat,
  // enclosed chain, twin shocks, carrier behind, sari guard and leg guard.
  function buildCommuter(S) {
    const r = 0.30, zF = 0.665, zR = -0.625, pv = [0, 0.86, 0.40], wt = { spokes: 6, twin: false, color: M.silver, tyre: 0.058, hubR: 0.058, hubW: 0.05 };
    const top = [0, 0.93, 0.375], ax = steerAxis([0, r, zF - 0.04], top), Fk = forkSoup(S, pv, ax), stripe = M.red;
    bikeWheel(S, zF, r, 0.07, wt); bikeWheel(S, zR, r, 0.08, { ...wt, hubR: 0.066 });
    const fk = (t) => [zF + (0.375 - zF) * t, r + (0.93 - r) * t];
    for (const sd of [1, -1]) { const P = (t) => { const [z, y] = fk(t); return [sd * 0.08, y, z]; }; Fk.add(tube(P(-0.02), P(0.42), 0.022, 0.024, sg(8, 4), M.silver), 50); Fk.add(tube(P(0.40), P(0.68), 0.0155, 0.0155, sg(8, 4), C.chrome, { caps: false }), 50); Fk.add(tube(P(0.67), P(1.0), 0.024, 0.024, sg(8, 4), T.black), 50); }
    // chromed front mudguard with stays
    Fk.add(arcStrip(r, zF, r + 0.020, 0.010, [0.044, 0.050], 28, 172, sg(14, 6), M.bright, 0, { lip: 0.014 }), 50);
    if (!LOD) for (const sd of [1, -1]) for (const a of [40, 166]) Fk.add(pipe([[sd * 0.062, r, zF], [sd * 0.052, r + (r + 0.018) * Math.sin(a * RAD), zF + (r + 0.018) * Math.cos(a * RAD)]], 0.004, 4, C.steel), 30);
    { const [z, y] = fk(1); Fk.add(rbox(0, y, z, 0.20, 0.026, 0.055, T.black, { rx: -0.42, r: 0.02, bev: 0.008 }), 45); }
    // bikini fairing: a shell round a round lamp, small tinted screen over the clocks
    const FC = [[0.40, 0.80, 1.0, 0.105], [0.46, 0.765, 1.03, 0.135], [0.54, 0.76, 1.02, 0.135], [0.60, 0.785, 0.985, 0.112], [0.625, 0.805, 0.96, 0.092]];
    Fk.add(blobZ(FC, sg(14, 8), 2.7, PAINT, { sub: 2, capA: T.black }), 50);
    { const c = [0, 0.882, 0.622], ring = (R, a, t, n = 18) => circle([c[0], c[1], c[2] + a], [1, 0, 0], [0, 1, 0], R, n);
      if (LOD) Fk.add(box(0, 0.882, 0.63, 0.14, 0.14, 0.02, L.headLo), 30);
      else Fk.add(loft([ring(0.082, -0.01), ring(0.083, 0.010), ring(0.075, 0.017), ring(0.071, 0.010), ring(0.05, 0.020), ring(0.022, 0.026)], { tag: (s) => (s < 3 ? C.chrome : M.dish), capB: M.beam }), 40); }
    { const rows = [[0.43, 1.105, 0.085, 1.0], [0.505, 1.06, 0.095, 1.0], [0.575, 1.005, 0.085, 0.985]].map(([z, yt, w, y0]) => [-1, -0.5, 0, 0.5, 1].map((f) => [f * w, lerp(yt, y0, f * f), z])), g = []; for (let s = 0; s < 2; s++) for (let i = 0; i < 4; i++) g.push(...orientAway([mk(rows[s][i], rows[s + 1][i], rows[s + 1][i + 1], GLASS), mk(rows[s][i], rows[s + 1][i + 1], rows[s][i + 1], GLASS)], [0, 0.9, 0.35])); Fk.add(g, 60); }
    if (!LOD) for (const sd of [1, -1]) { const n = norm([0, 0.75, -0.66]), c = [sd * 0.047, 1.005, 0.425]; Fk.add(tube(add3(c, mul(n, -0.035)), c, 0.036, 0.04, 14, T.black), 45); Fk.add(disc(add3(c, mul(n, 0.0015)), n, 0.034, 14, M.needle), 30); Fk.add(disc(add3(c, mul(n, 0.0025)), n, 0.029, 14, M.screen), 30); }
    for (const sd of [1, -1]) winker(Fk, sd, 0.165, 0.835, 0.50);
    { const hb = [[-0.36, 1.0, 0.375], [-0.21, 1.0, 0.405], [-0.09, 0.955, 0.395], [0.09, 0.955, 0.395], [0.21, 1.0, 0.405], [0.36, 1.0, 0.375]]; Fk.add(pipe(bend(hb, 0.035, 2), 0.011, sg(6, 4), C.chrome), 50); }
    grips(Fk, 0.30, 1.0, 0.387, 0.011);
    for (const sd of [1, -1]) stalkMirror(Fk, sd, [sd * 0.20, 1.0, 0.405], [sd * 0.30, 1.18, 0.37], 0.12, 0.07);
    { const up = norm([0, 1, -0.2]); Fk.plate([0, 0.72, 0.618 + (LOD ? 0.012 : 0)], [1, 0, 0], up, 0.18, 0.045); Fk.add(box(0, 0.72, 0.609, 0.19, 0.055, 0.008, T.black, { rx: 0.2 }), 30); }

    // slim tank with a stripe, side panels, one long flat seat, short tail
    const Tk = [[-0.18, 0.70, 0.80, 0.07], [-0.12, 0.665, 0.845, 0.105], [0.0, 0.645, 0.885, 0.128], [0.14, 0.65, 0.905, 0.135], [0.26, 0.68, 0.89, 0.115], [0.33, 0.73, 0.85, 0.07]];
    S.add(blobZ(Tk, sg(16, 8), 2.7, PAINT, { sub: 3, domeA: 0.02, domeB: 0.025 }), 55);
    if (!LOD) {
      S.add(tube([0, 0.893, 0.16], [0, 0.915, 0.162], 0.034, 0.030, 14, C.chrome), 45);
      const kk = (j) => Tk.map((q) => [q[0], q[j]]), yb = kk(1), yt = kk(2), kw = kk(3), tank = (z, y) => { const a = skey(yb, z), b = skey(yt, z), c = (a + b) / 2, t = Math.min(1, Math.abs(y - c) / ((b - a) / 2)); return [skey(kw, z) * Math.pow(1 - Math.pow(t, 2.7), 1 / 2.7), y, z]; };
      both(S, tank, [[-0.12, 0.735, 0.745], [0.0, 0.752, 0.772], [0.14, 0.775, 0.805], [0.27, 0.80, 0.825]], { tag: stripe, proud: 0.0025, nx: 4, walls: false, cen: [0, 0.77, 0.05], raw: true });
      both(S, tank, [[-0.10, 0.718, 0.723], [0.0, 0.73, 0.738], [0.14, 0.75, 0.76], [0.28, 0.78, 0.788]], { tag: M.silver, proud: 0.0025, nx: 4, walls: false, cen: [0, 0.77, 0.05], raw: true });
    }
    S.add(blobZ([[-0.86, 0.785, 0.83, 0.10], [-0.78, 0.765, 0.835, 0.13], [-0.55, 0.745, 0.818, 0.138], [-0.30, 0.735, 0.806, 0.135], [-0.16, 0.735, 0.806, 0.115], [-0.10, 0.74, 0.80, 0.08]], sg(12, 6), 3.6, T.seat, { sub: 2, domeA: 0.025, domeB: 0.02 }), 50);
    if (!LOD) for (const sd of [1, -1]) S.add(pipe([[sd * 0.134, 0.752, -0.20], [sd * 0.141, 0.762, -0.50], [sd * 0.134, 0.782, -0.78]], 0.004, 4, C.chrome), 30);
    S.add(blobZ([[-0.965, 0.735, 0.785, 0.055], [-0.88, 0.70, 0.79, 0.095], [-0.66, 0.665, 0.765, 0.12], [-0.46, 0.64, 0.75, 0.12]], sg(12, 6), 3, PAINT, { sub: 2, domeA: 0.015 }), 55);
    for (const sd of [1, -1]) {
      S.add(blobZ([[-0.44, 0.55, 0.69, 0.016], [-0.36, 0.49, 0.735, 0.028], [-0.20, 0.47, 0.735, 0.032], [-0.10, 0.51, 0.70, 0.018]], sg(10, 6), 3.4, PAINT, { sub: 1, cx: sd * 0.108, domeA: 0.01, domeB: 0.01 }), 50);
      if (!LOD) S.add(slabX([[-0.13, 0.625], [-0.14, 0.645], [-0.40, 0.63], [-0.38, 0.605]], sd * 0.137, sd * 0.1415, stripe), 30);
    }
    S.add(rbox(0, 0.762, -0.978, 0.10, 0.028, 0.06, L.tail, { rx: Math.PI / 2, r: 0.02, bev: 0.01 }), 50);
    for (const sd of [1, -1]) winker(S, sd, 0.145, 0.735, -0.915);
    // carrier over the tail
    S.add(pipe(bend([[0.125, 0.74, -0.52], [0.15, 0.85, -0.74], [0.11, 0.862, -1.0], [-0.11, 0.862, -1.0], [-0.15, 0.85, -0.74], [-0.125, 0.74, -0.52]], 0.05, 2), 0.009, sg(6, 4), C.chrome), 50);
    if (!LOD) { for (const x of [-0.05, 0.05]) S.add(pipe([[x, 0.858, -0.80], [x, 0.862, -0.998]], 0.006, 5, C.chrome), 40); S.add(pipe([[-0.135, 0.856, -0.82], [0.135, 0.856, -0.82]], 0.006, 5, C.chrome), 40); }
    // rear mudguard, plate, lamp bracket
    S.add(arcStrip(r, zR, r + 0.026, 0.010, 0.054, 88, 176, sg(9, 4), T.black), 50);
    { const up = norm([0, 1, 0.2]); S.plate([0, 0.50, -0.992 - (LOD ? 0.015 : 0)], [-1, 0, 0], up, 0.20, 0.10, 'square'); S.add(box(0, 0.515, -0.98, 0.215, 0.14, 0.012, T.black, { rx: 0.2 }), 30); S.add(slabX([[-0.90, 0.72], [-0.965, 0.72], [-0.985, 0.46], [-0.955, 0.46]], -0.045, 0.045, T.black), 30); }

    // engine: small upright-finned single, round side cases, chromed pipe on the right
    S.add(rbox(0, 0.36, -0.03, 0.17, 0.19, 0.36, T.engine, { r: 0.05, bev: 0.035 }), 50);
    const cyl = (t) => [0, 0.415 + 0.06 * t, 0.12 + 0.15 * t];
    { const c = cyl(0.55); S.add(box(c[0], c[1], c[2], 0.11, 0.11, 0.19, T.metal, { rx: -0.38 }), 30); }
    if (!LOD) {
      for (let k = 0; k < 6; k++) { const c = cyl(0.12 + k * 0.15); S.add(rbox(c[0], c[1], c[2], 0.155, 0.15, 0.009, M.silver, { rx: -0.38, r: 0.004, bev: 0.004 }), 40); }
      { const c = cyl(1.06); S.add(rbox(c[0], c[1], c[2], 0.13, 0.13, 0.05, M.silver, { rx: -0.38, r: 0.02, bev: 0.02 }), 45); }
      for (const sd of [1, -1]) { S.add(tube([sd * 0.08, 0.35, 0.05], [sd * 0.115, 0.35, 0.05], 0.088, 0.075, 16, M.silver), 45); S.add(tube([sd * 0.08, 0.36, -0.13], [sd * 0.105, 0.36, -0.13], 0.07, 0.058, 14, T.engine), 45); }
      S.add(rbox(0.02, 0.545, 0.08, 0.05, 0.07, 0.07, T.steelDark, { r: 0.015, bev: 0.012 }), 45); // carburettor
    }
    S.add(pipe(bend([[-0.03, 0.44, 0.30], [-0.06, 0.34, 0.32], [-0.125, 0.255, 0.20], [-0.14, 0.255, -0.16]], 0.07, LOD ? 1 : 3), 0.017, sg(8, 4), C.chrome, { caps: false }), 55);
    S.add(pipe([[-0.14, 0.255, -0.15], [-0.15, 0.262, -0.24], [-0.172, 0.315, -0.78], [-0.174, 0.32, -0.83]], [0.018, 0.042, 0.046, 0.032], sg(12, 6), C.chrome, { capB: T.under }), 50);
    if (!LOD) S.add(rbox(-0.212, 0.30, -0.48, 0.010, 0.05, 0.30, T.black, { rx: 0.1, r: 0.004, bev: 0.004 }), 45);
    // frame, swing arm, shocks with springs, chain case, pegs, guards
    S.add(pipe([[0, 0.84, 0.345], [0, 0.50, 0.26], [0, 0.29, 0.19]], 0.018, sg(6, 4), T.black, { caps: false }), 50); S.add(pipe([[0, 0.80, 0.33], [0, 0.66, -0.10], [0, 0.66, -0.50]], 0.022, sg(6, 4), T.black, { caps: false }), 50);
    for (const sd of [1, -1]) {
      S.add(pipe([[sd * 0.08, 0.36, -0.18], [sd * 0.10, r, zR]], 0.016, 4, T.black), 30); S.add(pipe([[sd * 0.09, 0.60, -0.14], [sd * 0.115, 0.71, -0.74]], 0.011, 4, T.black, { caps: false }), 30);
      if (LOD) S.add(pipe([[sd * 0.122, 0.33, -0.585], [sd * 0.122, 0.68, -0.44]], 0.022, 4, C.chrome), 50);
      else { S.add(pipe([[sd * 0.122, 0.33, -0.585], [sd * 0.122, 0.53, -0.502]], 0.013, 8, C.chrome), 50); S.add(tube([sd * 0.122, 0.53, -0.502], [sd * 0.122, 0.68, -0.44], 0.024, 0.024, 10, T.black), 50); for (let k = 0; k < 6; k++) { const t = k / 6; S.add(tube([sd * 0.122, 0.37 + 0.16 * t, -0.568 + 0.066 * t], [sd * 0.122, 0.382 + 0.16 * t, -0.563 + 0.066 * t], 0.023, 0.023, 8, C.chrome), 40); } }
      S.add(tube([sd * 0.10, 0.30, -0.14], [sd * 0.225, 0.30, -0.14], 0.013, 0.013, sg(6, 4), T.rubber), 40);
      if (!LOD) { S.add(tube([sd * 0.12, 0.41, -0.42], [sd * 0.205, 0.41, -0.42], 0.011, 0.011, 5, T.rubber), 40); S.add(pipe(bend([[0, 0.60, 0.292], [sd * 0.23, 0.535, 0.32], [sd * 0.24, 0.35, 0.29], [sd * 0.05, 0.285, 0.18]], 0.05, 2), 0.011, 6, C.chrome), 50); }
    }
    S.add(rbox(0.108, 0.335, -0.37, 0.022, 0.10, 0.56, T.black, { rx: -0.1, r: 0.01, bev: 0.02 }), 50);
    if (!LOD) {
      const sgd = [[0.17, 0.37, -0.42], [0.17, 0.62, -0.45], [0.17, 0.62, -0.82], [0.17, 0.37, -0.84]]; S.add(pipe(sgd, 0.0055, 4, C.chrome, { closed: true }), 30); for (const y of [0.42, 0.47, 0.52, 0.57]) S.add(pipe([[0.17, y, lerp(-0.42, -0.45, (y - 0.37) / 0.25)], [0.17, y, lerp(-0.84, -0.82, (y - 0.37) / 0.25)]], 0.004, 4, C.chrome, { caps: false }), 30);
      S.add(pipe([[0.10, 0.27, -0.10], [0.16, 0.19, -0.36]], 0.008, 4, T.black), 30);
      S.add(pipe([[-0.105, 0.31, 0.02], [-0.155, 0.30, 0.03], [-0.155, 0.37, 0.12]], 0.006, 5, C.steel), 40); // brake pedal
    }
    S.anchors.seat = [0, 0.805, -0.24]; S.anchors.gripL = [0.30, 1.0, 0.387]; S.anchors.gripR = [-0.30, 1.0, 0.387]; S.anchors.footL = [0.18, 0.313, -0.14]; S.anchors.footR = [-0.18, 0.313, -0.14]; S.anchors.eye = [0, 1.525, -0.10];
    S.bodyWidth = 0.72;
  }

  // ---------------------------------------------------------------- escooter
  // An electric scooter of flat planes: a folded front shield with a bar of light, a slab of a body with no engine under it, a motor
  // in the rear hub, one-sided swing arm, a screen instead of clocks.
  function buildEscooter(S) {
    const r = 0.22, zF = 0.65, zR = -0.63, pv = [0, 0.90, 0.36], ax = steerAxis([0, r, zF], [0, 0.95, 0.33]), Fk = forkSoup(S, pv, ax);
    bikeWheel(S, zF, r, 0.10, { spokes: 5, twin: true, color: C.alloyDark, tyre: 0.066, hubR: 0.04, hubW: 0.035, disc: -1, discR: 0.10 });
    bikeWheel(S, zR, r, 0.105, { spokes: 5, twin: false, color: C.alloyDark, tyre: 0.066, hubR: 0.095, hubW: 0.052 });
    // fork and front mudguard turn; the shield is fixed
    for (const sd of [1, -1]) Fk.add(tube([sd * 0.078, r - 0.01, zF], [sd * 0.078, 0.56, zF - 0.158], 0.021, 0.023, sg(8, 4), M.gun, { caps: false }), 45);
    Fk.add(arcStrip(r, zF, r + 0.018, 0.012, [0.056, 0.064], 34, 150, sg(10, 4), T.black, 0, { lip: 0.03 }), 45);

    // shield: hard-edged sections stacked up the steering column: [y, back z, half width, depth, width of its flat front]
    const SH = [[0.27, 0.30, 0.17, 0.05, 0.10], [0.36, 0.30, 0.20, 0.10, 0.11], [0.52, 0.29, 0.215, 0.225, 0.115], [0.66, 0.275, 0.205, 0.255, 0.105], [0.80, 0.255, 0.175, 0.215, 0.085], [0.905, 0.235, 0.125, 0.15, 0.06]];
    const ring = ([y, zb, w, d, f]) => [[-w, y, zb], [-w * 0.98, y, zb + d * 0.34], [-f, y, zb + d * 0.93], [0, y, zb + d], [f, y, zb + d * 0.93], [w * 0.98, y, zb + d * 0.34], [w, y, zb], [0, y, zb - 0.02]];
    S.add(loft(SH.map(ring), { tag: (s, i) => (i >= 6 ? T.bumper : s < 1 ? T.black : (i === 2 || i === 3) && s < 4 ? T.gloss : PAINT), capA: T.under, capB: PAINT }), 34);
    const front = (a, y) => { const q = SH[0].map((_, j) => key(SH.map((s) => [s[0], s[j]]), y)), R = ring(q); return a <= 1 ? lerp3(R[3], R[4], a) : lerp3(R[4], R[5], a - 1); };
    // light: an upright pair of lamps in the black panel under a wide thin bar that folds round the edges
    patch(S, front, 1, [[-1.75, 0.783, 0.795], [-1, 0.768, 0.787], [0, 0.764, 0.785], [1, 0.768, 0.787], [1.75, 0.783, 0.795]], { tag: LOD ? L.headLo : M.led, edge: T.gloss, proud: 0.006, nx: 2, cen: [0, 0.75, 0.2] });
    if (!LOD) { for (const y of [0.60, 0.68]) patch(S, front, 1, [[-0.62, y - 0.03, y + 0.03], [0.62, y - 0.03, y + 0.03]], { tag: M.lens, edge: C.alloyDark, proud: 0.004, nx: 4 }), both(S, front, [[0.10, y - 0.022, y + 0.022], [0.54, y - 0.022, y + 0.022]], { tag: M.beam, edge: C.chrome, proud: 0.007, nx: 2 }); both(S, front, [[1.12, 0.655, 0.668], [1.7, 0.69, 0.703]], { tag: L.amber, proud: 0.005, nx: 2 }); }
    else patch(S, front, 1, [[-0.7, 0.58, 0.70], [0.7, 0.58, 0.70]], { tag: L.headLo, proud: 0.008 });
    { const y = 0.853, p = front(0, y); S.plate([0, y + 0.004, p[2] + 0.010], [1, 0, 0], norm([0, 0.105, -0.085]), 0.17, 0.0425); S.add(box(0, y, p[2] + 0.003, 0.18, 0.05, 0.012, T.black, { rx: -0.68 }), 30); }
    // inner side: a storage pocket and a hook
    if (!LOD) { S.add(rbox(0, 0.66, 0.247, 0.24, 0.16, 0.02, T.black, { r: 0.008, bev: 0.006 }), 40); S.add(pipe([[0, 0.795, 0.24], [0, 0.785, 0.205], [0, 0.81, 0.195]], 0.007, 5, C.alloyDark), 45); }

    // bar: a flat blade with a screen standing on it
    const hy = 0.985, hz = 0.335;
    Fk.add(loft([[-0.20, 0.020, 0.020], [-0.13, 0.040, 0.030], [0, 0.055, 0.038], [0.13, 0.040, 0.030], [0.20, 0.020, 0.020]].map(([x, rz, ry]) => [[x, hy - ry, hz - rz * 0.6], [x, hy - ry * 0.7, hz + rz], [x, hy + ry * 0.5, hz + rz * 0.8], [x, hy + ry, hz - rz * 0.2], [x, hy + ry * 0.6, hz - rz], [x, hy - ry * 0.6, hz - rz]]), { def: PAINT, capA: PAINT, capB: PAINT }), 28);
    Fk.add(tube([0, 0.88, hz + 0.02], [0, hy - 0.02, hz + 0.004], 0.035, 0.03, sg(8, 4), T.black, { caps: false }), 45);
    Fk.add(rbox(0, hy + 0.075, hz + 0.01, 0.20, 0.014, 0.115, T.gloss, { rx: 0.95 - Math.PI / 2 + 1.35, r: 0.012, bev: 0.005 }), 40);
    if (!LOD) { Fk.add(move(rot(rbox(0, 0.009, 0, 0.18, 0.003, 0.096, M.screen, { r: 0.008, bev: 0.001 }), 'x', 0.73), 0, hy + 0.075, hz + 0.01), 40); }
    grips(Fk, 0.27, hy, hz, 0.006);
    for (const sd of [1, -1]) stalkMirror(Fk, sd, [sd * 0.15, hy + 0.02, hz], [sd * 0.275, hy + 0.20, hz - 0.02], 0.135, 0.062);

    // flat floor over the battery, mat, side rails
    S.add(facet([[-0.17, [[0, 0.17], [0.13, 0.17], [0.19, 0.22], [0.19, 0.315], [0, 0.322]]], [0.24, [[0, 0.17], [0.13, 0.17], [0.19, 0.22], [0.19, 0.315], [0, 0.322]]], [0.335, [[0, 0.24], [0.11, 0.24], [0.16, 0.26], [0.17, 0.31], [0, 0.322]]]], PAINT, { tag: (s, i) => (i === 0 || i === 1 || i === 6 || i === 7 || i === 8 ? T.black : PAINT) }), 24);
    S.add(box(0, 0.3255, 0.08, 0.31, 0.008, 0.40, T.mat), 30); if (!LOD) for (let k = -3; k <= 3; k++) S.add(box(k * 0.04, 0.3305, 0.08, 0.012, 0.004, 0.36, T.rubber), 30);

    // body under the seat: two flat planes folded along a rising line, a dark lower panel, thin lamp across the tail
    const BD = [[-0.90, [[0, 0.655], [0.05, 0.655], [0.09, 0.70], [0.075, 0.735], [0, 0.74]]], [-0.74, [[0, 0.545], [0.10, 0.55], [0.165, 0.665], [0.14, 0.735], [0, 0.74]]], [-0.46, [[0, 0.41], [0.14, 0.42], [0.215, 0.60], [0.175, 0.72], [0, 0.73]]], [-0.24, [[0, 0.30], [0.16, 0.31], [0.21, 0.53], [0.17, 0.71], [0, 0.72]]], [-0.13, [[0, 0.25], [0.17, 0.25], [0.19, 0.46], [0.15, 0.70], [0, 0.705]]]];
    S.add(facet(BD, PAINT, { capB: T.bumper, tag: (s, i) => (i === 0 || i === 8 || i === 7 ? T.black : PAINT) }), 24);
    if (!LOD) for (const sd of [1, -1]) { // dark insert in the lower plane, with a slim trim line
      const lo = (z, v) => { let i = 1; while (i < BD.length - 1 && BD[i][0] < z) i++; const t = (z - BD[i - 1][0]) / (BD[i][0] - BD[i - 1][0]), A = BD[i - 1][1], B = BD[i][1], a = [lerp(A[1][0], A[2][0], v), lerp(A[1][1], A[2][1], v)], b = [lerp(B[1][0], B[2][0], v), lerp(B[1][1], B[2][1], v)]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), z]; };
      patch(S, lo, sd, [[-0.62, 0.42, 0.52], [-0.44, 0.10, 0.72], [-0.17, 0.08, 0.80]], { tag: T.bumper, proud: 0.003, nx: 3, cen: [0, 0.5, -0.4], crease: 24, raw: true });
      patch(S, lo, sd, [[-0.60, 0.535, 0.56], [-0.44, 0.745, 0.775], [-0.17, 0.825, 0.85]], { tag: C.alloy, proud: 0.004, nx: 3, cen: [0, 0.5, -0.4], crease: 24, raw: true });
    }
    // two-level seat, grab handle, tail
    S.add(blobZ([[-0.55, 0.715, 0.775, 0.155], [-0.42, 0.705, 0.775, 0.165], [-0.26, 0.70, 0.768, 0.155], [-0.15, 0.695, 0.75, 0.125], [-0.10, 0.69, 0.735, 0.09]], sg(12, 6), 3.6, T.seat, { sub: 2, domeB: 0.02 }), 50);
    S.add(blobZ([[-0.84, 0.735, 0.80, 0.11], [-0.76, 0.73, 0.806, 0.14], [-0.60, 0.72, 0.80, 0.155], [-0.53, 0.715, 0.785, 0.155]], sg(12, 6), 3.6, T.seatBrown, { sub: 2, domeA: 0.02, domeB: 0.02 }), 50);
    S.add(pipe(bend([[0.15, 0.715, -0.62], [0.175, 0.75, -0.80], [0.11, 0.775, -0.935], [-0.11, 0.775, -0.935], [-0.175, 0.75, -0.80], [-0.15, 0.715, -0.62]], 0.04, 2), 0.011, sg(6, 4), C.alloyDark), 50);
    S.add(LOD ? box(0, 0.70, -0.905, 0.16, 0.02, 0.02, L.tail) : rbox(0, 0.703, -0.904, 0.165, 0.016, 0.014, M.tailHi, { r: 0.005, bev: 0.003 }), 40);
    for (const sd of [1, -1]) S.add(LOD ? box(sd * 0.10, 0.672, -0.895, 0.03, 0.02, 0.02, L.amber) : rbox(sd * 0.062, 0.677, -0.905, 0.05, 0.014, 0.012, L.amber, { r: 0.004, bev: 0.003 }), 40);
    S.add(slabX([[-0.80, 0.60], [-0.875, 0.66], [-0.93, 0.42], [-0.91, 0.40]], -0.05, 0.05, T.black), 30);
    { const up = norm([0, 1, 0.22]); S.plate([0, 0.485, -0.936 - (LOD ? 0.01 : 0)], [-1, 0, 0], up, 0.20, 0.10, 'square'); S.add(box(0, 0.485, -0.928, 0.215, 0.115, 0.010, T.black, { rx: 0.21 }), 30); }
    S.add(arcStrip(r, zR, r + 0.02, 0.010, 0.06, 118, 188, sg(6, 3), T.black), 45);
    // one-sided arm on the left, shock, motor cover, stand
    S.add(facet([[-0.70, [[0, 0.195], [0.018, 0.195], [0.022, 0.22], [0.018, 0.25], [0, 0.25]]], [-0.45, [[0, 0.215], [0.022, 0.215], [0.026, 0.255], [0.022, 0.30], [0, 0.30]]], [-0.14, [[0, 0.20], [0.028, 0.20], [0.032, 0.25], [0.028, 0.305], [0, 0.305]]]], M.gun, { cx: 0.108 }), 28);
    S.add(pipe([[0.125, 0.25, -0.60], [0.13, 0.52, -0.50]], 0.021, sg(8, 4), M.red), 50);
    if (!LOD) { S.add(tube([0.05, r, zR], [0.075, r, zR], 0.09, 0.08, 18, M.silver), 40); S.add(pipe([[0.10, 0.175, -0.04], [0.16, 0.13, -0.26]], 0.008, 4, T.black), 30); S.add(pipe([[-0.14, 0.12, -0.20], [-0.11, 0.18, -0.06], [0.11, 0.18, -0.06], [0.14, 0.12, -0.20]], 0.009, 4, T.black), 30); }
    S.anchors.seat = [0, 0.775, -0.31]; S.anchors.gripL = [0.27, hy, hz]; S.anchors.gripR = [-0.27, hy, hz]; S.anchors.eye = [0, 1.495, -0.17];
    S.bodyWidth = 0.68;
  }

  // every builder reads the level of detail that vehicles.js is building at
  const wrap = (f) => (S) => { LOD = K.lod(); f(S); };
  return { razor: wrap(buildRazor), track: wrap(buildTrack), hyper: wrap(buildHyper), muscle: wrap(buildMuscle), wedge: wrap(buildWedge), gt: wrap(buildGt), crossover: wrap(buildCrossover), classic: wrap(buildClassic), mpv: wrap(buildMpv), luxury: wrap(buildLuxury), police: wrap(buildPolice), sportbike: wrap(buildSportbike), commuter: wrap(buildCommuter), escooter: wrap(buildEscooter) };
}
