import * as THREE from 'three';
import { makeSolid } from './physics.js';

// The street dogs. One body, drawn once as tubes that are drawn out over a smooth shape (so legs, neck and trunk run into one another without a
// seam), hung on 33 bones and instanced. Where the bones are is worked out here for every dog and every frame: the feet are set down on the
// ground and stay where they are until they are lifted, the legs are bent to reach them, and the back, neck and tail go with the gait.
// Used the way people.js is: update(dt, bike, camera), strike(x, z, rad, vx, vz, mass), ray(...), shot(hit, dx, dz), blast(x, y, z, r), alarm(x, z, r).
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, TAU = Math.PI * 2, wrap = (a) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; }, smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, sat = (v) => clamp(v, 0, 1);
const rnd = Math.random, rs = () => rnd() * 2 - 1, pickOf = (a) => a[Math.floor(rnd() * a.length)];
const KERB = 0.15, CAP = 24, PAD = 0.03; // height of the footpath; most dogs at once; height of the paw's joint over the ground

// ---------- the bones: name, parent, where it starts in the standing dog (metres, z forward, x to its left) ----------
const BONES = [['pelvis', -1, 0, 0.49, -0.2], ['loin', 0, 0, 0.495, -0.11], ['chest', 1, 0, 0.49, 0], ['neck1', 2, 0, 0.505, 0.19], ['neck2', 3, 0, 0.6, 0.268], ['head', 4, 0, 0.672, 0.318],
  ['earL', 5, 0.033, 0.716, 0.322], ['earR', 5, -0.033, 0.716, 0.322], ['tipL', 6, 0.045, 0.744, 0.322], ['tipR', 7, -0.045, 0.744, 0.322],
  ['t1', 0, 0, 0.51, -0.3], ['t2', 10, 0, 0.5, -0.362], ['t3', 11, 0, 0.488, -0.424], ['t4', 12, 0, 0.475, -0.486], ['t5', 13, 0, 0.462, -0.548]];
const LEG = []; // four legs: left hind, left fore, right hind, right fore
for (const [side, sx] of [['L', 1], ['R', -1]]) {
  const h = BONES.length; BONES.push(['thigh' + side, 0, 0.05 * sx, 0.462, -0.232], ['shank' + side, h, 0.066 * sx, 0.318, -0.165], ['hock' + side, h + 1, 0.058 * sx, 0.16, -0.292], ['toeH' + side, h + 2, 0.057 * sx, PAD, -0.272]);
  const f = BONES.length; BONES.push(['scap' + side, 2, 0.042 * sx, 0.5, 0.185], ['arm' + side, f, 0.064 * sx, 0.392, 0.228], ['fore' + side, f + 1, 0.064 * sx, 0.288, 0.15], ['wrist' + side, f + 2, 0.058 * sx, 0.118, 0.158], ['toeF' + side, f + 3, 0.058 * sx, PAD, 0.178]);
  LEG.push({ hind: true, sx, b: [h, h + 1, h + 2, h + 3] }, { hind: false, sx, b: [f + 1, f + 2, f + 3, f + 4], scap: f }); }
const NB = BONES.length, REST = new Float32Array(NB * 3), PAR = BONES.map((b) => b[1]), IX = {}; BONES.forEach((b, i) => { REST.set([b[2], b[3], b[4]], i * 3); IX[b[0]] = i; });

// ---------- the shape ----------
// a limb or the trunk is a line of stations [x, y, z, half width, half depth on the upper/front side, on the lower/back side, place in the chain of bones]
const TORSO = { chain: ['pelvis', 'loin', 'chest'], sides: 16, st: [[0, 0.478, -0.31, 0.034, 0.03, 0.038, 0], [0, 0.472, -0.285, 0.055, 0.052, 0.062, 0], [0, 0.466, -0.235, 0.069, 0.068, 0.078, 0], [0, 0.466, -0.175, 0.066, 0.068, 0.068, 0.3], [0, 0.468, -0.11, 0.061, 0.064, 0.058, 0.8], [0, 0.464, -0.045, 0.067, 0.067, 0.066, 1.35], [0, 0.454, 0.02, 0.079, 0.077, 0.09, 1.8], [0, 0.446, 0.085, 0.086, 0.088, 0.117, 2], [0, 0.442, 0.15, 0.083, 0.097, 0.13, 2], [0, 0.443, 0.198, 0.071, 0.082, 0.112, 2], [0, 0.444, 0.228, 0.056, 0.052, 0.085, 2], [0, 0.443, 0.247, 0.037, 0.03, 0.056, 2], [0, 0.442, 0.257, 0.018, 0.014, 0.026, 2]] };
const NECK = { chain: ['chest', 'neck1', 'neck2', 'head'], sides: 12, st: [[0, 0.468, 0.12, 0.05, 0.05, 0.06, 0], [0, 0.505, 0.18, 0.062, 0.058, 0.086, 0.5], [0, 0.558, 0.232, 0.056, 0.05, 0.069, 1.1], [0, 0.614, 0.276, 0.05, 0.044, 0.054, 1.8], [0, 0.662, 0.314, 0.046, 0.039, 0.046, 2.5], [0, 0.69, 0.345, 0.04, 0.034, 0.04, 3]] };
const HEAD = { chain: ['head'], sides: 14, st: [[0, 0.69, 0.298, 0.028, 0.022, 0.028, 0], [0, 0.691, 0.318, 0.047, 0.036, 0.042, 0], [0, 0.691, 0.35, 0.0555, 0.0395, 0.05, 0], [0, 0.687, 0.382, 0.0525, 0.0385, 0.05, 0], [0, 0.677, 0.408, 0.042, 0.034, 0.045, 0], [0, 0.6675, 0.43, 0.034, 0.0275, 0.0385, 0], [0, 0.661, 0.455, 0.0295, 0.0245, 0.0325, 0], [0, 0.6565, 0.482, 0.0265, 0.0232, 0.0275, 0], [0, 0.6545, 0.502, 0.022, 0.0205, 0.0215, 0], [0, 0.6555, 0.513, 0.0135, 0.0145, 0.0135, 0]] };
const FORE = (s) => ({ chain: ['chest', 'scap' + (s > 0 ? 'L' : 'R'), 'arm' + (s > 0 ? 'L' : 'R'), 'fore' + (s > 0 ? 'L' : 'R'), 'wrist' + (s > 0 ? 'L' : 'R'), 'toeF' + (s > 0 ? 'L' : 'R')], sides: 8, st: [[0.04 * s, 0.505, 0.178, 0.018, 0.022, 0.03, 0.4], [0.053 * s, 0.45, 0.2, 0.026, 0.038, 0.048, 0.8], [0.062 * s, 0.39, 0.212, 0.029, 0.04, 0.05, 1.5], [0.066 * s, 0.335, 0.182, 0.026, 0.032, 0.042, 2], [0.065 * s, 0.288, 0.153, 0.0205, 0.022, 0.029, 2.5], [0.063 * s, 0.24, 0.153, 0.0185, 0.0195, 0.021, 3], [0.06 * s, 0.175, 0.156, 0.015, 0.0155, 0.0165, 3], [0.058 * s, 0.118, 0.16, 0.0152, 0.0155, 0.016, 3.5], [0.058 * s, 0.07, 0.169, 0.0132, 0.013, 0.0135, 4], [0.058 * s, 0.034, 0.184, 0.0185, 0.0175, 0.02, 4.6], [0.058 * s, 0.021, 0.206, 0.0205, 0.0175, 0.017, 5], [0.058 * s, 0.0155, 0.2235, 0.0135, 0.0115, 0.0125, 5]] });
const HIND = (s) => ({ chain: ['pelvis', 'thigh' + (s > 0 ? 'L' : 'R'), 'shank' + (s > 0 ? 'L' : 'R'), 'hock' + (s > 0 ? 'L' : 'R'), 'toeH' + (s > 0 ? 'L' : 'R')], sides: 8, st: [[0.036 * s, 0.5, -0.232, 0.026, 0.045, 0.045, 0.3], [0.05 * s, 0.445, -0.222, 0.034, 0.066, 0.062, 0.7], [0.06 * s, 0.385, -0.202, 0.033, 0.06, 0.062, 1], [0.065 * s, 0.33, -0.182, 0.027, 0.037, 0.052, 1.45], [0.064 * s, 0.277, -0.205, 0.0215, 0.026, 0.036, 1.9], [0.061 * s, 0.22, -0.246, 0.016, 0.0165, 0.0235, 2], [0.058 * s, 0.165, -0.287, 0.0142, 0.0145, 0.02, 2.5], [0.0575 * s, 0.115, -0.289, 0.0132, 0.0135, 0.0145, 3], [0.057 * s, 0.07, -0.281, 0.0128, 0.013, 0.0135, 3], [0.057 * s, 0.034, -0.266, 0.0175, 0.0165, 0.019, 3.6], [0.057 * s, 0.021, -0.244, 0.0195, 0.017, 0.0165, 4], [0.057 * s, 0.0155, -0.2275, 0.013, 0.0112, 0.0122, 4]] });
const TAIL = { chain: ['pelvis', 't1', 't2', 't3', 't4', 't5'], sides: 8, st: [[0, 0.502, -0.27, 0.022, 0.02, 0.024, 0], [0, 0.508, -0.302, 0.0175, 0.0165, 0.019, 0.5], [0, 0.5, -0.362, 0.0165, 0.0155, 0.0185, 1.5], [0, 0.488, -0.424, 0.0165, 0.015, 0.0195, 2.5], [0, 0.475, -0.486, 0.015, 0.0135, 0.018, 3.5], [0, 0.462, -0.548, 0.0115, 0.0105, 0.0135, 4.5], [0, 0.451, -0.6, 0.0055, 0.005, 0.0065, 5]] };

function sculpt(near) {
  const sub = near ? 2 : 1, parts = [TORSO, NECK, HEAD, FORE(1), FORE(-1), HIND(1), HIND(-1), TAIL].map((p) => { // stations put closer together along a soft curve, each with its direction
    const s = p.st, n = s.length, out = []; const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < sub; k++) { const t = k / sub, A = s[Math.max(0, i - 1)], B = s[i], C = s[i + 1], D = s[Math.min(n - 1, i + 2)]; out.push(B.map((_, j) => (j === 6 ? lerp(B[6], C[6], t) : cr(A[j], B[j], C[j], D[j], t)))); }
    out.push(s[n - 1].slice()); for (let i = 0; i < out.length; i++) { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)], l = Math.hypot(b[1] - a[1], b[2] - a[2]) || 1; out[i].ty = (b[1] - a[1]) / l; out[i].tz = (b[2] - a[2]) / l; } return { ...p, st: out }; });
  // how far (x, y, z) is from the surface of one tube
  const tube = (st, x, y, z) => { let best = 1e9; for (let i = 0; i + 1 < st.length; i++) { const a = st[i], b = st[i + 1], dy = b[1] - a[1], dz = b[2] - a[2], dx = b[0] - a[0], l2 = dx * dx + dy * dy + dz * dz; const raw = ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l2, t = clamp(raw, 0, 1); const L = Math.sqrt(l2), ty = dy / L, tz = dz / L, ex = x - a[0] - dx * t, ey = y - a[1] - dy * t, ez = z - a[2] - dz * t; const v = ey * tz - ez * ty, w = ey * ty + ez * tz; const rx = lerp(a[3], b[3], t), rv = v > 0 ? lerp(a[4], b[4], t) : lerp(a[5], b[5], t), rw = raw < 0 || raw > 1 ? Math.min(rx, rv) * 0.6 : 1e9; if (Math.abs(ex) + Math.abs(v) + Math.abs(w) > 0.35) { best = Math.min(best, 0.2); continue; }
      const k0 = Math.hypot(ex / rx, v / rv, w / rw), k1 = Math.hypot(ex / (rx * rx), v / (rv * rv), w / (rw * rw)); const d = k1 > 1e-6 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, rv); if (d < best) best = d; } return best; };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, SOFT = [0, 0.06, 0.035, 0.045, 0.045, 0.045, 0.045, 0.02];
  const field = (x, y, z) => { let d = tube(parts[0].st, x, y, z); for (let i = 1; i < 8; i++) { if ((i === 3 || i === 5) && x < -0.03) continue; if ((i === 4 || i === 6) && x > 0.03) continue; if (i === 7 && z > -0.2) continue; if (i < 3 && z < 0.05) continue; d = smin(d, tube(parts[i].st, x, y, z), SOFT[i]); } return d; };
  const G = [0, 0, 0], grad = (x, y, z, e = 0.0035) => { G[0] = field(x + e, y, z) - field(x - e, y, z); G[1] = field(x, y + e, z) - field(x, y - e, z); G[2] = field(x, y, z + e) - field(x, y, z - e); const l = Math.hypot(G[0], G[1], G[2]) || 1; G[0] /= l; G[1] /= l; G[2] /= l; return G; };
  const pos = [], nrm = [], si = [], sw = [], part = [], idx = [];
  const put = (x, y, z, n, chain, c, p) => { pos.push(x, y, z); nrm.push(n[0], n[1], n[2]); const i = Math.min(chain.length - 1, Math.floor(c)), j = Math.min(chain.length - 1, i + 1), f = chain[1] === 't1' ? c - i : smooth(c - i); si.push(IX[chain[i]], IX[chain[j]]); sw.push(1 - f, f); part.push(p); return pos.length / 3 - 1; };
  parts.forEach((p) => { const N = near ? p.sides : Math.max(5, Math.round(p.sides * 0.55)), st = p.st; let prev = -1;
    const ring = (s) => { const first = pos.length / 3; for (let k = 0; k < N; k++) { const a = (k / N) * TAU, cs = Math.cos(a), sn = Math.sin(a), v = sn * (sn > 0 ? s[4] : s[5]); let x = s[0] + cs * s[3], y = s[1] + v * s.tz, z = s[2] - v * s.ty; for (let q = 0; q < 4; q++) { const d = field(x, y, z); if (Math.abs(d) > 0.02 || Math.abs(d) < 0.0002) break; grad(x, y, z); x -= G[0] * d * 0.9; y -= G[1] * d * 0.9; z -= G[2] * d * 0.9; } y = Math.max(0.002, y); grad(x, y, z); put(x, y, z, G, p.chain, s[6], 0); } return first; };
    const cap = (s, dir, r) => { const e = Math.min(s[3], s[4]) * 0.55, c = put(s[0], Math.max(0.003, s[1] + s.ty * e * dir), s[2] + s.tz * e * dir, [0, s.ty * dir, s.tz * dir], p.chain, s[6], 0); for (let k = 0; k < N; k++) { const a = r + k, b = r + ((k + 1) % N); if (dir > 0) idx.push(a, b, c); else idx.push(b, a, c); } };
    st.forEach((s, i) => { const r = ring(s); if (i === 0) cap(s, -1, r); else for (let k = 0; k < N; k++) { const a = prev + k, b = prev + ((k + 1) % N), c = r + k, d = r + ((k + 1) % N); idx.push(a, b, c, b, d, c); } if (i === st.length - 1) cap(s, 1, r); prev = r; }); });
  const loose = idx.length;
  // the ears: a thin leaf, hollow to the front and the side, that can fold at half its height
  for (const s of [1, -1]) { const nu = near ? 4 : 2, nv = near ? 5 : 3, H = 0.082, bx = 0.036 * s, by = 0.704, bz = 0.325; const at = (u, v, back) => { const w = 0.034 * Math.pow(1 - v, 0.6) * (1 + 0.5 * v) + 0.0006, cup = (1 - u * u) * 0.012 * (1 - v * 0.7) + (back ? 0.0035 * (1 - v) : 0); /* the leaf faces forward and out */ const fx = 0.55 * s, fz = 0.835, rx = fz, rz = -fx; const px = u * w; return [bx + rx * px * 1 - fx * cup + 0.26 * s * v * H, by + v * H - u * u * 0.004, bz + rz * px - fz * cup - 0.1 * v * H]; };
    for (const back of [0, 1]) { const first = pos.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = (i / nu) * 2 - 1, v = j / nv, p = at(u, v, back), e = 0.02, a = at(u + e, v, back), b = at(u - e, v, back), c = at(u, Math.min(0.999, v + e), back), d = at(u, Math.max(0, v - e), back); const ax = a[0] - b[0], ay = a[1] - b[1], az = a[2] - b[2], cx = c[0] - d[0], cy = c[1] - d[1], cz = c[2] - d[2]; let nx = ay * cz - az * cy, ny = az * cx - ax * cz, nz = ax * cy - ay * cx; const l = Math.hypot(nx, ny, nz) || 1, g = (nz + nx * 0.6 * s > 0 ? 1 : -1) * (back ? -1 : 1); put(p[0], p[1], p[2], [(nx / l) * g, (ny / l) * g, (nz / l) * g], ['head', s > 0 ? 'earL' : 'earR', s > 0 ? 'tipL' : 'tipR'], v < 0.08 ? 0.4 : v < 0.35 ? 1 : v < 0.5 ? 1.5 : 2, back ? 0 : 3); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = first + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (!back) idx.push(a, b, c, b, d, c); else idx.push(b, a, c, d, b, c); } } }
  // the eyes and the nose
  const ball = (x, y, z, rx, ry, rz, nu, nv, p) => { const f = pos.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = (i / nu) * TAU, b = (j / nv) * Math.PI, n = [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)]; put(x + n[0] * rx, y + n[1] * ry, z + n[2] * rz, n, ['head'], 0, p); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = f + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, c, b, d, c); } };
  for (const s of [1, -1]) ball(0.0325 * s, 0.6935, 0.4055, 0.0088, 0.0078, 0.0088, near ? 8 : 5, near ? 5 : 3, 1);
  ball(0, 0.6635, 0.5115, 0.0135, 0.0105, 0.0095, near ? 9 : 5, near ? 5 : 3, 2);
  for (let i = loose; i < idx.length; i += 3) { const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2]; const d = (uy * vz - uz * vy) * (nrm[a] + nrm[b] + nrm[c]) + (uz * vx - ux * vz) * (nrm[a + 1] + nrm[b + 1] + nrm[c + 1]) + (ux * vy - uy * vx) * (nrm[a + 2] + nrm[b + 2] + nrm[c + 2]); if (d < 0) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } } // every face the way its normals point
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('aSI', new THREE.Float32BufferAttribute(si, 2)); g.setAttribute('aSW', new THREE.Float32BufferAttribute(sw, 2)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1)); g.setIndex(idx); return g;
}

// ---------- the coat ----------
const VERT = `
attribute vec2 aSI, aSW; attribute float aPart; attribute vec3 aDog; attribute vec4 aC1, aC2; uniform sampler2D uBones;
varying vec3 vRest; varying vec3 vRestN; varying float vPart; varying vec4 vC1, vC2;
vec3 dS0, dS1, dS2; vec3 dT;
void dSkin() { int y = int(aDog.x + 0.5); ivec2 a = ivec2(int(aSI.x + 0.5) * 3, y), b = ivec2(int(aSI.y + 0.5) * 3, y);
  vec4 r0 = texelFetch(uBones, a, 0) * aSW.x + texelFetch(uBones, b, 0) * aSW.y, r1 = texelFetch(uBones, a + ivec2(1, 0), 0) * aSW.x + texelFetch(uBones, b + ivec2(1, 0), 0) * aSW.y, r2 = texelFetch(uBones, a + ivec2(2, 0), 0) * aSW.x + texelFetch(uBones, b + ivec2(2, 0), 0) * aSW.y;
  dS0 = r0.xyz; dS1 = r1.xyz; dS2 = r2.xyz; dT = vec3(r0.w, r1.w, r2.w); }
vec3 dDir(vec3 v) { return vec3(dot(dS0, v), dot(dS1, v), dot(dS2, v)); }
`;
const FRAG = `
varying vec3 vRest; varying vec3 vRestN; varying float vPart; varying vec4 vC1, vC2; float dWet;
float dh(vec3 p) { p = fract(p * vec3(0.1031, 0.103, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float dn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(dh(i), dh(i + vec3(1,0,0)), f.x), mix(dh(i + vec3(0,1,0)), dh(i + vec3(1,1,0)), f.x), f.y), mix(mix(dh(i + vec3(0,0,1)), dh(i + vec3(1,0,1)), f.x), mix(dh(i + vec3(0,1,1)), dh(i + vec3(1,1,1)), f.x), f.y), f.z); }
void dCoat(inout vec3 c) {
  vec3 p = vRest, n = normalize(vRestN); float ty = vC1.w, sd = vC2.w * 57.0; dWet = 0.0;
  if (vPart > 0.5 && vPart < 1.5) { c = vec3(0.012, 0.007, 0.004); dWet = 1.0; return; }
  if (vPart > 1.5 && vPart < 2.5) { c = vec3(0.012, 0.011, 0.011); dWet = 0.7; return; }
  float edge = dn(p * 34.0 + sd) - 0.5, big = dn(p * vec3(9.0, 9.0, 7.0) + sd) * 0.65 + dn(p * 19.0 + sd) * 0.35;
  float head = smoothstep(0.3, 0.33, p.z) * smoothstep(0.6, 0.64, p.y), muz = smoothstep(0.415, 0.46, p.z + edge * 0.02) * step(0.55, p.y), trunk = 1.0 - smoothstep(0.24, 0.3, abs(p.z + 0.02)) * step(p.y, 0.4);
  float under = smoothstep(0.05, -0.7, n.y + edge * 0.35) * step(0.16, p.y) * smoothstep(-0.3, -0.22, p.z), low = smoothstep(0.17, 0.05, p.y + edge * 0.05), throat = smoothstep(0.1, -0.5, n.y - n.z * 0.35 + edge * 0.3) * smoothstep(0.16, 0.24, p.z) * smoothstep(0.31, 0.4, p.y);
  c = vC1.rgb; vec3 pale = mix(vC1.rgb, vec3(0.62, 0.52, 0.4), 0.62);
  if (ty < 0.5) { c = mix(c, pale, max(max(under, throat) * 0.8, low * 0.45)); c = mix(c, vC2.rgb, muz * 0.75); c *= 1.0 - 0.28 * smoothstep(0.49, 0.545, p.y + edge * 0.03) * (1.0 - head); }
  else if (ty < 1.5) { float sad = smoothstep(0.43, 0.49, p.y + edge * 0.05 + big * 0.05 - 0.02) * (1.0 - head) * smoothstep(0.33, 0.25, p.z) ; sad = max(sad, step(p.z, -0.3) * step(0.4, p.y)); c = mix(c, pale, max(max(under, throat) * 0.7, low * 0.3)); c = mix(c, vC2.rgb, max(sad * 0.92, muz * 0.6)); }
  else if (ty < 2.5) { float k = smoothstep(0.49, 0.53, big + edge * 0.06 + head * 0.12 - low * 0.35 - under * 0.12); float blaze = smoothstep(0.012, 0.006, abs(p.x) + edge * 0.008) * head; c = mix(vC2.rgb, c, k * (1.0 - max(muz * 0.8, blaze))); c = mix(c, vC2.rgb * vec3(0.93, 0.88, 0.8), under * 0.3); }
  else { float bib = smoothstep(0.35, 0.6, n.z - n.y * 0.5 + edge * 0.4) * smoothstep(0.19, 0.24, p.z) * smoothstep(0.55, 0.5, p.y + edge * 0.05) * smoothstep(0.32, 0.36, p.y) * smoothstep(0.055, 0.03, abs(p.x)); float toe = smoothstep(0.075, 0.045, p.y + edge * 0.03); c = mix(c, vC2.rgb, max(max(bib, toe), smoothstep(0.49, 0.505, p.z) * 0.0)); c = mix(c, c * 1.6 + vec3(0.012, 0.007, 0.003), under * 0.5); }
  if (vPart > 2.5) c = mix(c * 0.55, vec3(0.2, 0.1, 0.075), 0.55);
  // the lips, the rims of the eyes, the gaps between the toes, the elbows' worn patches
  float lip = smoothstep(0.0022, 0.0008, abs(p.y - (0.643 + 0.1 * (0.5 - p.z) * step(p.z, 0.5)))) * smoothstep(0.418, 0.432, p.z) * step(0.6, p.y) * step(abs(n.x) , 1.1); c = mix(c, vec3(0.014, 0.01, 0.009), lip * 0.9);
  float rim = smoothstep(0.0165, 0.0095, distance(vec3(abs(p.x), p.yz), vec3(0.0325, 0.6935, 0.4065))); c = mix(c, vec3(0.018, 0.012, 0.01), rim * 0.85);
  float tz = p.z > 0.0 ? p.z - 0.196 : p.z + 0.252; float toe = step(p.y, 0.034) * smoothstep(0.0, 0.012, tz); float gx = abs(fract((abs(p.x) - 0.058 + 0.0245) / 0.0098) - 0.5) * 2.0; c *= 1.0 - 0.72 * toe * smoothstep(0.7, 1.0, gx); 
  // short hair, lying back along the body
  float h1 = dn(p * vec3(420.0, 420.0, 90.0)), h2 = dn(p * vec3(130.0, 130.0, 36.0) + 7.0); c *= 0.8 + 0.24 * h1 + 0.2 * h2; c *= 0.93 + 0.14 * dn(p * 14.0 + sd);
  float dust = smoothstep(0.13, 0.0, p.y); c = mix(c, vec3(0.2, 0.15, 0.1), dust * 0.28);
  // light that does not reach under the belly, between the legs and into the ears
  c *= mix(1.0, 0.72, smoothstep(0.0, -0.8, n.y) * step(0.2, p.y)); c *= mix(1.0, 0.7, smoothstep(0.045, 0.02, abs(p.x)) * step(p.y, 0.36) * step(p.y, 0.99) * step(0.03, p.y));
}
`;
function coat(mat, bones, uTime, lit) {
  mat.onBeforeCompile = (sh) => { sh.uniforms.uBones = { value: bones }; sh.uniforms.uDogT = uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uDogT;' + VERT).replace('void main() {', 'void main() {\n  dSkin(); vRest = position; vRestN = normal; vPart = aPart; vC1 = aC1; vC2 = aC2;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal = dDir(objectNormal);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  { float br = aDog.z * sin(uDogT * 2.1 + aDog.y * 40.0) * smoothstep(0.17, 0.05, abs(position.z - 0.03)) * step(0.3, position.y); transformed += normal * br * vec3(1.0, 0.6, 0.0); }\n  transformed = dDir(transformed) + dT;');
    if (lit) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG).replace('#include <map_fragment>', '#include <map_fragment>\n  dCoat(diffuseColor.rgb);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(0.86, 0.22, dWet);'); };
  mat.customProgramCacheKey = () => 'dog1' + lit; return mat;
}
// base colour, second colour, kind of pattern (0 one colour with a pale belly and a dark muzzle, 1 a dark saddle, 2 patches on white, 3 black with a white bib and toes), how common. Linear light.
const COATS = [[[0.36, 0.19, 0.082], [0.07, 0.04, 0.025], 0, 5], [[0.27, 0.125, 0.05], [0.05, 0.028, 0.018], 0, 3], [[0.115, 0.055, 0.028], [0.03, 0.018, 0.012], 0, 2], [[0.018, 0.0155, 0.0145], [0.58, 0.54, 0.47], 3, 3], [[0.56, 0.44, 0.29], [0.3, 0.2, 0.12], 0, 3], [[0.3, 0.155, 0.065], [0.024, 0.018, 0.015], 1, 2], [[0.29, 0.14, 0.055], [0.62, 0.57, 0.49], 2, 4], [[0.024, 0.02, 0.018], [0.62, 0.58, 0.51], 2, 2]];
const COATBAG = COATS.flatMap((c, i) => new Array(c[3]).fill(i));

// ---------- the ways of holding itself ----------
// Q: 0 x, 1 y, 2 z of the pelvis; 3 its pitch (nose down is plus); 4 loin, 5 chest, 6 and 7 neck, 8 head (the head's own, against level); 9 bend of the back sideways, 10 of the neck, 11 of the head; 12 tilt of the head;
// 13 lift of the tail, 14 its curl, 15 its swing; 16 roll of the whole dog; 17 height of its middle; 18 ears back; 19 the ears' fold; from 20: for each leg (as in LEG) the paw's x (outward), y, z and the slant of the foot
const NQ = 36, MID = 0.42, HOMEZ = LEG.map((l) => (l.hind ? -0.272 : 0.178)), HOMEX = LEG.map((l) => (l.hind ? 0.057 : 0.058));
const pose = (o) => { const q = new Float32Array(NQ); q[1] = 0.49; q[2] = -0.2; q[13] = 0.9; q[14] = 0.5; q[17] = MID; for (let i = 0; i < 4; i++) q.set([HOMEX[i], PAD, HOMEZ[i], 0], 20 + i * 4); for (const k in o) if (k !== 'f') q[+k] = o[k]; if (o.f) o.f.forEach((f, i) => f && q.set(f, 20 + i * 4)); return q; };
const POSE = {
  stand: pose({ 6: 0.16, 7: 0.06 }),
  sit: pose({ 1: 0.135, 2: -0.17, 3: -1.0, 4: 0.06, 5: 0.12, 6: 0.42, 7: 0.3, 8: 0.05, 13: 0.75, 14: 0.12, 15: 0.25, f: [[0.1, PAD, 0.0, -1.42], [0.05, PAD, 0.165, 0.02], [0.1, PAD, 0.0, -1.42], [0.05, PAD, 0.155, 0.02]] }),
  lie: pose({ 1: 0.125, 2: -0.2, 3: -0.24, 4: 0.12, 5: 0.12, 6: 0.0, 7: 0.1, 8: 0.05, 13: 0.1, 14: 0.05, 15: 0.3, f: [[0.115, PAD, 0.0, -1.45], [0.06, PAD, 0.4, -1.3], [0.115, PAD, -0.01, -1.45], [0.055, PAD, 0.385, -1.3]] }),
  rest: pose({ 1: 0.115, 2: -0.2, 3: -0.2, 4: 0.1, 5: 0.14, 6: 1.35, 7: 0.75, 8: 0.1, 10: 0.12, 13: 0.0, 14: 0.05, 15: 0.35, 18: 0.4, f: [[0.115, PAD, 0.0, -1.45], [0.075, PAD, 0.4, -1.3], [0.115, PAD, -0.01, -1.45], [0.07, PAD, 0.385, -1.3]] }),
  curl: pose({ 1: 0.115, 2: -0.17, 3: -0.12, 4: 0.03, 5: 0.12, 6: 1.0, 7: 0.62, 8: 0.1, 9: 1.35, 10: 1.35, 11: 0.35, 12: 0.25, 13: -0.12, 14: 0.0, 15: -1.55, 18: 0.5, f: [[0.16, PAD, 0.02, -1.4], [0.17, PAD, 0.17, -1.0], [0.02, PAD, 0.02, -1.4], [-0.1, PAD, 0.2, -1.0]] }),
  side: pose({ 9: 0.12, 6: 0.25, 7: 0.15, 8: 0.12, 10: 0.1, 11: 0.12, 13: -0.25, 14: -0.05, 16: 1.5, 17: 0.098, 18: 0.3, f: [[0.0, 0.1, -0.2, 0.25], [0.0, 0.09, 0.29, 0.3], [0.075, 0.085, -0.14, 0.25], [0.075, 0.1, 0.36, 0.35]] }),
  sniff: pose({ 1: 0.485, 3: 0.12, 4: 0.03, 5: 0.05, 6: 1.05, 7: 0.55, 8: 0.75, 13: 0.55, 14: 0.35 }),
};

export function makeDogs({ scene, W }) {
  const group = new THREE.Group(); group.name = 'dogs'; group.userData.moving = true; scene.add(group);
  const TW = NB * 3, data = new Float32Array(TW * CAP * 4), bones = new THREE.DataTexture(data, TW, CAP, THREE.RGBAFormat, THREE.FloatType); bones.minFilter = bones.magFilter = THREE.NearestFilter; bones.generateMipmaps = false; bones.needsUpdate = true;
  const uTime = { value: 0 }, mat = coat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0 }), bones, uTime, true), depth = coat(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), bones, uTime, false);
  const mk = (near) => { const g = sculpt(near), A = { dog: new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3), c1: new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4), c2: new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4) }; for (const k in A) A[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute('aDog', A.dog); g.setAttribute('aC1', A.c1); g.setAttribute('aC2', A.c2); const im = new THREE.InstancedMesh(g, mat, CAP); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.customDepthMaterial = depth; im.name = near ? 'dogs' : 'dogs far'; im.userData.A = A; im.visible = false; group.add(im); return im; };
  const meshes = [mk(true), mk(false)];
  const solid = makeSolid(W), dogs = [], events = [], freeRows = []; for (let i = CAP - 1; i >= 0; i--) freeRows.push(i);
  const say = (t, d) => { if (events.length < 16) events.push({ t, x: d.x, z: d.z }); };
  const groundY = (x, z) => (W.ground && W.ground.onRoad(x, z) ? 0 : KERB), clear = (x, z, r = 0.2) => !solid.hit(x, z, r) && !(W.traffic && W.traffic.hits && W.traffic.hits(x, z, r + 0.1, 0));

  // ---------- bones ----------
  const R = new Float32Array(NB * 9), P = new Float32Array(NB * 3), tmp = new Float32Array(9);
  const rot = (o, rx, ry, rz) => { const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz); /* Ry Rx Rz */ o[0] = c * e + d * b * f; o[1] = -c * f + d * b * e; o[2] = d * a; o[3] = a * f; o[4] = a * e; o[5] = -b; o[6] = -d * e + c * b * f; o[7] = d * f + c * b * e; o[8] = c * a; return o; };
  const mul = (o, k, A, i, B) => { for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[k + r * 3 + c] = A[i + r * 3] * B[c] + A[i + r * 3 + 1] * B[3 + c] + A[i + r * 3 + 2] * B[6 + c]; };
  const head = (i) => { const p = PAR[i], k = p * 9, x = REST[i * 3] - REST[p * 3], y = REST[i * 3 + 1] - REST[p * 3 + 1], z = REST[i * 3 + 2] - REST[p * 3 + 2]; for (let r = 0; r < 3; r++) P[i * 3 + r] = P[p * 3 + r] + R[k + r * 3] * x + R[k + r * 3 + 1] * y + R[k + r * 3 + 2] * z; };
  const turn = (i, rx, ry = 0, rz = 0) => { head(i); mul(R, i * 9, R, PAR[i] * 9, rot(tmp, rx, ry, rz)); };
  // the frame of a bone that points along (x, y, z) with its side towards (sx, sy, sz)
  const frame = (o, k, x, y, z, sx, sy, sz) => { const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; const d = sx * x + sy * y + sz * z; sx -= x * d; sy -= y * d; sz -= z * d; const m = Math.hypot(sx, sy, sz) || 1; sx /= m; sy /= m; sz /= m; o[k] = sx; o[k + 3] = sy; o[k + 6] = sz; o[k + 1] = x; o[k + 4] = y; o[k + 7] = z; o[k + 2] = sy * z - sz * y; o[k + 5] = sz * x - sx * z; o[k + 8] = sx * y - sy * x; };
  const F0 = new Float32Array(NB * 9); for (const L of LEG) for (let i = 0; i < 3; i++) { const a = L.b[i] * 3, b = L.b[i + 1] * 3; frame(tmp, 0, REST[b] - REST[a], REST[b + 1] - REST[a + 1], REST[b + 2] - REST[a + 2], 1, 0, 0); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) F0[L.b[i] * 9 + r * 3 + c] = tmp[c * 3 + r]; /* turned over */ }
  const dist = (a, b) => Math.hypot(REST[a * 3] - REST[b * 3], REST[a * 3 + 1] - REST[b * 3 + 1], REST[a * 3 + 2] - REST[b * 3 + 2]); for (const L of LEG) { L.l = [dist(L.b[0], L.b[1]), dist(L.b[1], L.b[2]), dist(L.b[2], L.b[3])]; const a = L.b[2] * 3, b = L.b[3] * 3; L.ang = Math.atan2(REST[b + 2] - REST[a + 2], -(REST[b + 1] - REST[a + 1])); /* slant of the foot at rest */ }
  const F1 = new Float32Array(9), aim = (i, x, y, z, k) => { frame(F1, 0, x, y, z, R[k], R[k + 3], R[k + 6]); const o = i * 9; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) R[o + r * 3 + c] = F1[r * 3] * F0[o + c] + F1[r * 3 + 1] * F0[o + 3 + c] + F1[r * 3 + 2] * F0[o + 6 + c]; };
  // q: how the dog holds itself (as POSE); foot: per leg x, y, z (in the dog's own space), slant, pitch of the toes
  function solve(q, foot, row) {
    P[0] = q[0]; P[1] = q[1]; P[2] = q[2]; const sy = q[9]; rot(tmp, q[3], -sy * 0.5, 0); R.set(tmp, 0); turn(1, q[4], sy * 0.5); turn(2, q[5], sy * 0.5);
    turn(3, q[6], q[10] * 0.5); turn(4, q[7], q[10] * 0.5); head(5); /* the head is held against the level, not against the neck */ const yaw = q[10] + q[11] + sy * 0.5; rot(tmp, q[8], yaw, q[12]); R.set(tmp, 45);
    const bk = q[18], fo = q[19]; turn(6, -bk * 0.9 + fo * 0.1, bk * 0.5, -bk * 0.35 - fo * 0.16); turn(7, -bk * 0.9 + fo * 0.1, -bk * 0.5, bk * 0.35 + fo * 0.16); turn(8, fo, 0, 0); turn(9, fo, 0, 0);
    turn(10, q[13], q[15] * 0.6); for (let i = 11; i < 15; i++) turn(i, q[14], q[15] * 0.25);
    for (let n = 0; n < 4; n++) { const L = LEG[n], b = L.b, o = n * 5, base = L.hind ? 0 : 2, k = base * 9; let fx = foot[o], fy = foot[o + 1], fz = foot[o + 2]; const a = L.ang - foot[o + 3], ml = L.l[2], ux = R[k] , ex = 0; const my = -Math.cos(a), mz = Math.sin(a); let cx = fx - ex, cy = fy - my * ml, cz = fz - mz * ml;
      if (L.scap) { head(L.scap); const s = L.scap * 3, rx = cx - P[s], ry = cy - P[s + 1], rz = cz - P[s + 2], lz = rx * R[k + 2] + ry * R[k + 5] + rz * R[k + 8], ly = rx * R[k + 1] + ry * R[k + 4] + rz * R[k + 7]; const sw = clamp(Math.atan2(lz + 0.028, Math.max(0.12, -ly)) * 0.42, -0.42, 0.38); mul(R, L.scap * 9, R, k, rot(tmp, -sw, 0, 0)); head(b[0]); } else head(b[0]);
      const s = b[0] * 3, sx = P[s], syy = P[s + 1], sz = P[s + 2]; let dx = cx - sx, dy = cy - syy, dz = cz - sz, d = Math.hypot(dx, dy, dz) || 1e-4; const A = L.l[0], B = L.l[1], most = (A + B) * 0.995, least = Math.abs(A - B) + 0.03, dd = clamp(d, least, most); dx /= d; dy /= d; dz /= d; if (dd !== d) { cx = sx + dx * dd; cy = syy + dy * dd; cz = sz + dz * dd; }
      const g = L.hind ? 1 : -1; let px = R[k + 2] * g, py = R[k + 5] * g, pz = R[k + 8] * g; const pd = px * dx + py * dy + pz * dz; px -= dx * pd; py -= dy * pd; pz -= dz * pd; const pl = Math.hypot(px, py, pz) || 1, ca = clamp((A * A + dd * dd - B * B) / (2 * A * dd), -1, 1), sa = Math.sqrt(1 - ca * ca); const kx = sx + dx * A * ca + (px / pl) * A * sa, ky = syy + dy * A * ca + (py / pl) * A * sa, kz = sz + dz * A * ca + (pz / pl) * A * sa;
      aim(b[0], kx - sx, ky - syy, kz - sz, k); P[b[1] * 3] = kx; P[b[1] * 3 + 1] = ky; P[b[1] * 3 + 2] = kz; aim(b[1], cx - kx, cy - ky, cz - kz, k); P[b[2] * 3] = cx; P[b[2] * 3 + 1] = cy; P[b[2] * 3 + 2] = cz; aim(b[2], 0, my, mz, k); const t = b[3] * 3; P[t] = cx; P[t + 1] = cy + my * ml; P[t + 2] = cz + mz * ml; rot(tmp, foot[o + 4], Math.atan2(R[k + 2], R[k + 8]) * 0.6, 0); R.set(tmp, b[3] * 9); }
    let w = row * TW * 4; for (let i = 0; i < NB; i++) { const r = i * 9, x = REST[i * 3], y = REST[i * 3 + 1], z = REST[i * 3 + 2]; for (let c = 0; c < 3; c++) { const u = R[r + c * 3], v = R[r + c * 3 + 1], t = R[r + c * 3 + 2]; data[w++] = u; data[w++] = v; data[w++] = t; data[w++] = P[i * 3 + c] - u * x - v * y - t * z; } }
  }

  // ---------- one dog ----------
  const GAIT = { walk: [0, 0.25, 0.5, 0.75], trot: [0, 0.5, 0.5, 1], run: [0, 0.5, 0.13, 0.64] };
  function make(x, z, a, o = {}) {
    if (!freeRows.length) return null; const c = COATS[o.coat ?? pickOf(COATBAG)], v = 1 + rs() * 0.12, y = groundY(x, z);
    const d = { row: freeRows.pop(), x, y, z, a, v: 0, tv: 0, ta: a, om: 0, size: o.size || 0.92 + rnd() * 0.16, seed: rnd(), c1: [c[0][0] * v, c[0][1] * v, c[0][2] * v, c[2]], c2: [c[1][0], c[1][1], c[1][2], rnd()], fold: rnd() < 0.4 ? 0 : rnd() < 0.4 ? 0.7 + rnd() * 0.5 : 2 + rnd() * 0.5, curl: 0.25 + rnd() * 0.38, state: 'stand', t: 0, len: 3, pose: 'stand', pq: POSE.stand.slice(), g: 0, ph: 0, off: GAIT.walk.slice(), leg: LEG.map((_, i) => ({ x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0, up: 0, s: 0, s0: 0, m: 0, toe: 0, T: 0.2, i })), look: 0, lookP: 0, wag: 0, limp: -1, hx: 0, hz: 0, think: rnd() * 0.15, flip: rnd() < 0.5 ? -1 : 1, roll: 0, mid: MID, breath: 1, q: new Float32Array(NQ), foot: new Float32Array(20), pack: o.pack || null, bold: rnd(), jolt: 0, bark: 0, eye: 0 };
    home(d); dogs.push(d); set(d, o.state || 'stand', o.len); if (d.g && d.pose !== 'stand') { d.pq.set(POSE[d.pose]); mirror(d); } return d; }
  const mirror = (d) => {}; // (a dog that lies on its other side is mirrored in place(), see flip)
  function home(d) { const s = Math.sin(d.a), c = Math.cos(d.a); for (let i = 0; i < 4; i++) { const L = d.leg[i], lx = HOMEX[i] * LEG[i].sx * d.size, lz = HOMEZ[i] * d.size; L.x = d.x + c * lx + s * lz; L.z = d.z - s * lx + c * lz; L.y = groundY(L.x, L.z); L.up = 0; L.m = L.toe = 0; } }
  const POSES_OF = { sleep: ['curl', 'side', 'rest', 'curl'], lie: ['lie'], sit: ['sit'], scratch: ['sit'], stand: ['stand'], sniff: ['sniff'] };
  function set(d, st, len) { d.state = st; d.t = 0; d.len = len || { sleep: 60 + rnd() * 90, lie: 15 + rnd() * 25, sit: 6 + rnd() * 12, scratch: 2.5 + rnd() * 2, stand: 2 + rnd() * 6, sniff: 5 + rnd() * 8, go: 14 + rnd() * 25, follow: 4 + rnd() * 5, flee: 3 + rnd() * 2, hurt: 9 + rnd() * 5 }[st] || 5;
    const p = POSES_OF[st]; const was = d.pose; d.pose = p ? pickOf(p) : 'stand'; d.down = p && st !== 'stand' && st !== 'sniff'; if (was === 'side' && d.pose !== 'side') d.via = 0.45; if (d.down && !d.g) d.g = 0.001; if (st === 'stand' || st === 'sit' || st === 'lie') d.tv = 0; if (st !== 'go' && st !== 'sniff') d.road = null; }
  const gone = (i) => { freeRows.push(dogs[i].row); const l = dogs.pop(); if (i < dogs.length) dogs[i] = l; };

  // ---------- getting about ----------
  const PT = { x: 0, z: 0, dx: 0, dz: 0 };
  const onto = (d, r, s, dir) => { d.road = r; d.rs = s; d.dir = dir; d.side = d.side || (rnd() < 0.5 ? 1 : -1); d.lane = r.w / 2 + (r.sw > 0 ? r.sw * (0.25 + rnd() * 0.5) : -0.25 + rnd() * 0.7); };
  function route(d) { // the next point of its way along the side of the street
    let r = d.road; if (!r || r.gone) { const n = W.roads && W.roads.nearest(d.x, d.z, 30, (q) => q.k >= 2 && !q.h); if (!n) return false; const side = (d.x - n.px) * n.dz - (d.z - n.pz) * n.dx > 0 ? 1 : -1; d.side = side; onto(d, n.r, n.r.cum[n.s >> 1] + n.t * (n.r.cum[(n.s >> 1) + 1] - n.r.cum[n.s >> 1]), rnd() < 0.5 ? 1 : -1); r = d.road; }
    W.roads.at(r, d.rs, d.side * d.lane, PT); if ((PT.x - d.x) ** 2 + (PT.z - d.z) ** 2 < 2.2) { d.rs += d.dir * 2.2; if (d.rs < 1 || d.rs > r.len - 1) { const n = W.roads.nearest(d.x + Math.sin(d.a) * 3, d.z + Math.cos(d.a) * 3, 14, (q) => q !== r && q.k >= 2 && !q.h); if (n && rnd() < 0.8) { const f = Math.sin(d.a) * n.dx + Math.cos(d.a) * n.dz; d.side = (d.x - n.px) * n.dz - (d.z - n.pz) * n.dx > 0 ? 1 : -1; onto(d, n.r, n.r.cum[n.s >> 1] + n.t * (n.r.cum[(n.s >> 1) + 1] - n.r.cum[n.s >> 1]), Math.abs(f) < 0.3 ? (rnd() < 0.5 ? 1 : -1) : f > 0 ? 1 : -1); } else { d.dir = -d.dir; d.rs = clamp(d.rs, 1, Math.max(1, r.len - 1)); } } W.roads.at(d.road, d.rs, d.side * d.lane, PT); }
    d.ta = Math.atan2(PT.x - d.x, PT.z - d.z); return true; }
  const TRY = [0, 0.4, -0.4, 0.8, -0.8, 1.25, -1.25, 1.75, -1.75, 2.4, -2.4];
  function steer(d) { // the way it wants to go, or the nearest to it that is free
    const reach = clamp(d.v * 0.45, 0.45, 2), sg = d.flip; let best = null; for (const t of TRY) { const h = d.ta + t * sg, s = Math.sin(h), c = Math.cos(h); if (!clear(d.x + s * 0.45, d.z + c * 0.45, 0.16)) continue; if (best === null) best = h; if (clear(d.x + s * (0.45 + reach), d.z + c * (0.45 + reach), 0.2)) { best = h; d.stuck = 0; break; } }
    if (best === null) { d.stuck = (d.stuck || 0) + 1; best = d.a + Math.PI; } d.go = best; }
  function flee(d, x, z, len, h) { if (d.state === 'fly' || d.state === 'dead') return; const hurt = d.limp >= 0; if (d.state !== 'flee' && d.state !== 'hurt') { set(d, hurt ? 'hurt' : 'flee', len); if (rnd() < 0.2) d.bark = 0.4; } else d.len = Math.max(d.len, d.t + (len || 1)); d.ta = h ?? Math.atan2(d.x - x, d.z - z) + rs() * 0.4; d.tv = hurt ? 2.4 : 4.8 + rnd() * 2; steer(d); }

  let px = 0, pz = 0, pv = 0, pfoot = false, pfx = 0, pfz = 1, ph = 0; // the player
  function think(d, dt) {
    const dx = d.x - px, dz = d.z - pz, D = Math.hypot(dx, dz);
    // something fast is coming at it
    if (d.state !== 'flee' && d.state !== 'fly' && d.state !== 'dead') { const danger = (x, z, fx, fz, v, w) => { if (v < 3.2) return false; const ex = d.x - x, ez = d.z - z, al = ex * fx + ez * fz, la = ex * fz - ez * fx; if (al < -0.5 || al > v * (d.down ? 2.6 : 1.3) + 1.5 || Math.abs(la) > w + 0.75) return false; if (d.slow === undefined || d.slow <= 0) d.slow = (d.state === 'sleep' ? 0.5 : 0.12) + rnd() * 0.45; d.slow -= dt; if (d.slow > 0) { d.eye = 1; return true; } d.slow = 0; const s = la > 0 ? 1 : -1; flee(d, x, z, 0.9 + rnd() * 1.3, Math.atan2(fz * s + fx * 0.35, -fx * s + fz * 0.35)); return true; };
      let near = D < 45 && !pfoot && danger(px, pz, pfx, pfz, Math.abs(pv), 1); if (!near && W.traffic && W.traffic.active) for (const c of W.traffic.active) { if (c.y > 2 || Math.abs(c.x - d.x) > 16 || Math.abs(c.z - d.z) > 16) continue; if (danger(c.x, c.z, Math.sin(c.a), Math.cos(c.a), c.v, c.halfW || 0.9)) { near = true; break; } const ex = d.x - c.x, ez = d.z - c.z, s = Math.sin(c.a), k = Math.cos(c.a), la = ex * k - ez * s; if (c.v > 0.2 && Math.abs(ex * s + ez * k) < (c.halfL || 2) + 0.7 && Math.abs(la) < (c.halfW || 0.9) + 0.35) { const g = la > 0 ? 1 : -1; flee(d, c.x, c.z, 0.8, Math.atan2(k * g, -s * g)); near = true; break; } /* a slow one is upon it: out to the side */ } if (!near) d.slow = 0; }
    // it looks at who goes by
    if (D < 11 && d.state !== 'sleep' && d.state !== 'fly' && d.state !== 'dead' && d.state !== 'flee') d.eye = lerp(d.eye, 1, 0.5); else d.eye = lerp(d.eye, 0, 0.3); if (d.state === 'sleep' && D < 4 && (Math.abs(pv) > 1 || !pfoot) && rnd() < 0.12) set(d, d.pose === 'side' ? 'lie' : 'lie', 6 + rnd() * 6);
    const done = d.t > d.len, L = d.pack;
    switch (d.state) {
      case 'sleep': if (done) set(d, rnd() < 0.5 ? 'lie' : 'sit'); break;
      case 'lie': if (done) set(d, rnd() < 0.5 ? 'sleep' : 'sit'); break;
      case 'sit': if (done) set(d, rnd() < 0.35 ? 'scratch' : rnd() < 0.3 ? 'lie' : 'stand'); break;
      case 'scratch': if (done) set(d, 'sit'); break;
      case 'stand': d.tv = 0; if (D < 9 && Math.abs(pv) > 5 && d.bold > 0.62 && !d.bark && rnd() < 0.1) d.bark = 1.6; if (pfoot && D < 6.5 && D > 1.8 && Math.abs(pv) > 0.4 && Math.abs(pv) < 2.4 && d.bold > 0.45 && rnd() < 0.2) { set(d, 'follow'); break; } if (done) { const u = rnd(); set(d, u < 0.5 ? 'go' : u < 0.75 ? 'sniff' : u < 0.92 ? 'sit' : 'lie'); } break;
      case 'sniff': d.tv = Math.sin(d.t * 0.9 + d.seed * 9) > 0 ? 0.55 : 0; if (d.tv && !route(d)) d.tv = 0; if (done) set(d, rnd() < 0.5 ? 'go' : 'stand'); break;
      case 'go': { if (L && L !== d && L.state !== 'dead' && L.state !== 'fly') { const s = Math.sin(L.a), c = Math.cos(L.a), k = d.slot, tx = L.x - s * (0.9 + k * 0.7) + c * (k & 1 ? 0.6 : -0.6), tz = L.z - c * (0.9 + k * 0.7) - s * (k & 1 ? 0.6 : -0.6), e = Math.hypot(tx - d.x, tz - d.z); d.ta = Math.atan2(tx - d.x, tz - d.z); d.tv = clamp(L.v + (e - 0.5) * 0.9, 0, 3.2); if (d.tv < 0.35) d.tv = 0; if (L.state !== 'go' && e < 1.6) set(d, pickOf(['stand', 'sniff', 'sit'])); break; }
        if (!d.pace) d.pace = rnd() < 0.55 ? 0.95 + rnd() * 0.25 : 1.9 + rnd() * 0.5; d.tv = d.pace; if (!route(d)) { d.ta += rs() * 0.2; } if (done || d.stuck > 6) { d.pace = 0; d.stuck = 0; set(d, rnd() < 0.5 ? 'stand' : 'sniff'); } break; }
      case 'follow': { const e = D - 2.2; d.ta = Math.atan2(-dx, -dz); d.tv = e > 0.2 ? clamp(Math.abs(pv) + e * 0.4, 0.5, 2.4) : 0; d.wag = 1; if (done || D > 11) set(d, 'stand'); break; }
      case 'flee': case 'hurt': if (done) { d.tv = 0; set(d, 'stand', 1.5 + rnd() * 2); } else if (d.state === 'hurt') d.tv = 2.1; break;
    }
    if (d.tv > 0.05 && d.state !== 'fly') steer(d);
    // two dogs do not walk through one another
    for (const o of dogs) if (o !== d) { const ex = d.x - o.x, ez = d.z - o.z, e = Math.hypot(ex, ez); if (e < 0.55 && e > 1e-3 && d.v > 0.1) { d.go = Math.atan2(ex, ez); } }
  }

  // knocked over: it is carried along, turns over, slides and comes to rest on its side
  function fly(d, dt) {
    d.vy -= 9.81 * dt; d.x += d.vx * dt; d.z += d.vz * dt; d.h += d.vy * dt; const g = groundY(d.x, d.z), lo = g + lerp(0.1, 0.3, Math.abs(Math.cos(d.roll)) ** 2); d.a += d.wa * dt; d.roll += d.wr * dt;
    if (solid.hit(d.x, d.z, 0.16)) { d.x -= d.vx * dt; d.z -= d.vz * dt; d.vx *= -0.25; d.vz *= -0.25; }
    if (d.h < lo) { d.h = lerp(d.h, lo, 0.6); if (d.vy < -1) { d.vy *= -0.18; d.wr *= 0.6; } else d.vy = Math.max(0, d.vy); const s = Math.hypot(d.vx, d.vz), k = s > 0 ? Math.max(0, s - 6.2 * dt) / s : 0; d.vx *= k; d.vz *= k; d.wa *= Math.exp(-3 * dt); const to = Math.round((d.roll - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2, e = to - d.roll; if (s < 3 || Math.abs(d.wr) < 5) { d.wr += (e * 60 - d.wr * 11) * dt; } else d.wr *= Math.exp(-1.2 * dt); }
    d.t += dt; d.loose = clamp(Math.hypot(d.vx, d.vz) * 0.16 + Math.abs(d.vy) * 0.1, 0, 1); d.v = 0;
    if (d.t > 0.7 && Math.hypot(d.vx, d.vz) < 0.15 && Math.abs(d.wr) < 0.4) { d.roll = wrap(d.roll); if (d.kill) { d.state = 'dead'; d.breath = 0; d.t = 0; d.loose = 0; } else if (d.t > d.wait) { // up again, and away on three legs
        d.flip = d.roll > 0 ? 1 : -1; d.a = d.a; d.roll = 0; d.y = g; d.pose = 'side'; d.pq.set(POSE.side); d.g = 1; d.limp = Math.floor(rnd() * 4); home(d); d.state = 'hurt'; set(d, 'hurt'); d.via = 0.35; say('yelp', d); d.ta = Math.atan2(d.x - d.fx, d.z - d.fz); d.tv = 2.1; steer(d); } }
  }
  function knock(d, vx, vz, up, kill, fx, fz) { const s = Math.hypot(vx, vz) || 1; if (d.state === 'dead') return; d.h = d.y + (d.down && d.g > 0.5 ? 0.14 : d.mid * d.size); const side = Math.sin(d.a) * vz - Math.cos(d.a) * vx > 0 ? -1 : 1; d.roll = d.down && d.pose === 'side' && d.g > 0.5 ? d.flip * 1.5 : 0; d.state = 'fly'; d.t = 0; d.kill = kill; d.wait = 1.5 + rnd() * 1.4; d.vx = vx; d.vz = vz; d.vy = up; d.wr = side * clamp(s * 1.1, 2.5, 11) ; d.wa = rs() * clamp(s * 0.5, 0.5, 4); d.fx = fx; d.fz = fz; d.pose = 'stand'; d.g = 0; d.down = false; d.loose = 1; d.road = null; d.tv = 0; }

  // ---------- every frame: the feet, the back, the head ----------
  const M = new THREE.Matrix4(), RT = new Float32Array(9), Q = new Float32Array(NQ);
  function move(d, dt) {
    const flying = d.state === 'fly' || d.state === 'dead', up = d.g < 0.3, want = up && !flying ? d.tv : 0; const acc = d.state === 'flee' ? 9 : 3.2; d.v += clamp(want - d.v, -acc * 1.6 * dt, acc * dt); if (d.v < 0.02 && !want) d.v = 0;
    if (!flying) { const e = d.v > 0.05 || want ? wrap((d.go ?? d.ta) - d.a) : 0, most = d.v > 3 ? 5 : 2.6, o = clamp(e * 5, -most, most); d.om += (o - d.om) * Math.min(1, 10 * dt); if (up) d.a = wrap(d.a + d.om * dt); const k = Math.abs(e) > 1 ? 0.4 : 1, nx = d.x + Math.sin(d.a) * d.v * k * dt, nz = d.z + Math.cos(d.a) * d.v * k * dt; if (d.v > 0 && solid.hit(nx + Math.sin(d.a) * 0.22, nz + Math.cos(d.a) * 0.22, 0.12) && !solid.hit(d.x, d.z, 0.1)) { d.v *= 0.5; d.think = 0; } else { d.x = nx; d.z = nz; } d.vv = d.v * k; }
    // up or down
    const rate = d.state === 'flee' ? 3.4 : 1.25; if (d.via > 0) { d.via -= dt; blend(d, POSE.lie, dt, 6); } else { d.g = clamp(d.g + (d.down ? 1 : -1) * rate * dt, 0, 1); if (d.down || d.pose === 'sniff') blend(d, POSE[d.pose], dt, d.g < 0.05 ? 30 : 3); else if (d.pose === 'stand' && !d.g) blend(d, POSE.stand, dt, 5); }
    const v = d.vv || 0, S = d.size, sn = Math.sin(d.a), cs = Math.cos(d.a); const G = v < 1.45 ? GAIT.walk : v < 3.4 ? GAIT.trot : GAIT.run, run = smooth((v - 3) / 1.5), trot = smooth((v - 1.2) / 0.5) * (1 - run);
    const f = v < 0.03 ? 0 : (v < 1.45 ? 0.75 + v * 1.02 : v < 3.4 ? 1.72 + v * 0.45 : 2.45 + v * 0.17) / S ** 0.5, duty = v < 1.45 ? 0.64 - v * 0.03 : v < 3.4 ? 0.46 - (v - 1.45) * 0.035 : Math.max(0.19, 0.28 - (v - 3.4) * 0.024);
    if (f && !d.moving) { d.moving = true; d.ph = duty; d.off = GAIT.walk.slice(); } if (!f && d.moving) d.moving = false; d.ph = (d.ph + f * dt) % 1; for (let i = 0; i < 4; i++) { let e = G[i] - d.off[i]; e -= Math.round(e); d.off[i] += clamp(e, -1.8 * dt, 1.8 * dt); }
    let busy = 0; for (const L of d.leg) if (L.up) busy++; let gy = 0;
    for (let i = 0; i < 4; i++) { const L = d.leg[i], lx = HOMEX[i] * LEG[i].sx * S * (1 - run * 0.35), lz = (HOMEZ[i] + (LEG[i].hind ? 0.02 : 0.015)) * S; if (flying) break; const hind = LEG[i].hind;
      if (f) { const p = (((d.ph + d.off[i]) % 1) + 1) % 1; if (p < duty && L.up) { L.up = 0; L.x = L.cx; L.z = L.cz; L.y = groundY(L.x, L.z); } else if (p >= duty && !L.up) { L.up = 1; L.s0 = (p - duty) / (1 - duty); L.fx = L.x; L.fz = L.z; L.fy = L.y; L.ty = undefined; }
        if (L.up === 2) { L.up = 1; L.s0 = Math.min(0.8, (p - duty) / (1 - duty)); }
        if (L.up) { const u = (p - duty) / (1 - duty), s = clamp((u - L.s0) / Math.max(0.15, 1 - L.s0), 0, 1), T = ((1 - u) * (1 - duty)) / f, h = d.a + d.om * T * 0.8, ss = Math.sin(h), cc = Math.cos(h), am = d.a + d.om * T * 0.4, ahead = (v * duty) / (2 * f), z = lz + ahead; const tx = d.x + Math.sin(am) * v * T + cc * lx + ss * z, tz = d.z + Math.cos(am) * v * T - ss * lx + cc * z; if (L.ty === undefined || s > 0.75) L.ty = groundY(tx, tz); const e = smooth(s); L.cx = lerp(L.fx, tx, e); L.cz = lerp(L.fz, tz, e); const H = (0.035 + trot * 0.03 + run * 0.06) * (hind ? 0.75 : 1) * S; L.cy = lerp(L.fy, L.ty, smooth(s * 1.4)) + Math.sin(Math.PI * Math.pow(s, 0.8)) * (H + Math.abs(L.ty - L.fy) * 0.4); L.m = lerp(0.5, -0.12, smooth(s * 1.15)) + (hind ? 0.42 : 0.85 + run * 0.35) * Math.sin(Math.PI * Math.min(1, s * 1.08)) ** 1.3; L.toe = L.m * smooth(s * 6) * smooth((1 - s) * 3.5); }
        else { const w = p / duty; L.cx = L.x; L.cz = L.z; L.m = lerp(-0.12, 0.5, w * w * (0.4 + 0.6 * w)); L.cy = L.y + (w > 0.75 ? (w - 0.75) * 0.05 : 0); L.toe = L.m > 0 ? L.m * 0.55 * smooth((w - 0.7) * 3.3) : 0; } }
      else { const hx = d.x + cs * lx + sn * lz, hz = d.z - sn * lx + cs * lz; if (L.up === 1) { L.up = 2; L.s = 0; L.fx = L.cx; L.fz = L.cz; L.fy = L.cy; L.air = 1; L.T = 0.16; } else if (!L.up && d.g < 0.02 && busy < 1 && Math.hypot(L.x - hx, L.z - hz) > 0.055) { L.up = 2; L.s = 0; L.fx = L.x; L.fz = L.z; L.fy = L.y; L.air = 0; L.T = 0.24; busy++; }
        if (L.up === 2) { L.s += dt / L.T; const s = Math.min(1, L.s), e = smooth(s), y = groundY(hx, hz); L.cx = lerp(L.fx, hx, e); L.cz = lerp(L.fz, hz, e); L.cy = lerp(L.fy, y, e) + (L.air ? 0 : Math.sin(Math.PI * s) * 0.03); L.m += (0.35 * Math.sin(Math.PI * s) - L.m) * Math.min(1, 14 * dt); L.toe = L.m * 0.5; if (s >= 1) { L.up = 0; L.x = hx; L.z = hz; L.y = y; } } else { L.cx = L.x; L.cz = L.z; L.cy = L.y; L.m *= Math.exp(-12 * dt); L.toe *= Math.exp(-12 * dt); } }
      gy += L.up ? L.ty ?? L.y : L.y; }
    if (!flying) { gy = d.g > 0.5 ? groundY(d.x, d.z) : gy / 4; d.y += (gy - d.y) * Math.min(1, (d.g > 0.5 ? 6 : 12) * dt); }
    // how it holds itself
    const g = smooth(d.g), q = d.q, sp = POSE.sniff, ns = d.pose === 'sniff' || d.sn > 0.01 ? (d.sn = clamp((d.sn || 0) + (d.pose === 'sniff' ? 2 : -3) * dt, 0, 1)) : 0, sk = smooth(ns); for (let i = 0; i < 20; i++) q[i] = lerp(POSE.stand[i], sp[i], sk);
    const c1 = Math.cos(TAU * d.ph), s2 = Math.sin(TAU * 2 * d.ph), s1 = Math.sin(TAU * d.ph), wk = f ? 1 - trot - run : 0, bob = f ? wk * 0.005 * s2 + trot * 0.012 * Math.sin(TAU * 2 * d.ph - 0.6) + run * 0.022 * Math.sin(TAU * d.ph + 0.7) : 0; q[1] += bob - 0.008 * trot - 0.03 * run - 0.008 * wk; const fl = run * c1; q[3] += -0.2 * fl + run * 0.03; q[4] += 0.13 * fl; q[5] += 0.13 * fl; q[9] += wk * 0.05 * s1 - clamp(d.om * 0.09, -0.35, 0.35) * (f ? -1 : 0); const nk = wk * 0.3 + trot * 0.2 + run * 0.62; q[6] += nk + wk * 0.03 * s2; q[7] += nk * 0.45; q[8] += wk * 0.12 + run * 0.12; q[13] = lerp(q[13] + d.curl * 0.5, -0.35, run * 0.7 + (d.limp >= 0 ? 0.6 : 0) * (1 - run)); q[14] = lerp(q[14], d.curl + 0.05, 0.8) * (1 - run * 0.6) * (d.limp >= 0 ? 0.2 : 1); q[18] += run * 0.9 + (d.limp >= 0 ? 0.6 : 0);
    if (g > 0) { for (let i = 0; i < 20; i++) q[i] = lerp(q[i], d.pq[i], g); }
    d.wag = Math.max(0, d.wag - dt * 0.5); q[15] += d.wag * 0.55 * Math.sin(uTime.value * 17 + d.seed * 9) + 0.08 * Math.sin(uTime.value * 1.3 + d.seed * 20) * (1 - g * 0.8) + s1 * 0.12 * (f ? 1 : 0);
    // the head goes round to the player, or idly about
    { let y = 0, p = 0; if (d.eye > 0.3 && !flying) { y = clamp(wrap(Math.atan2(px - d.x, pz - d.z) - d.a) * d.flipq(), -1.35, 1.35); p = -0.08; } else if (!flying && d.state !== 'sleep' && !sk && !f) y = 0.7 * Math.sin(uTime.value * 0.37 + d.seed * 31) * Math.sin(uTime.value * 0.23 + d.seed * 11) * 1.2; const k = Math.min(1, 4.5 * dt); d.look += (y - d.look) * k; d.lookP += (p - d.lookP) * k; const w = (d.state === 'sleep' ? 1 - g : 1) * (1 - sk * 0.8); q[10] += d.look * 0.62 * w; q[11] += d.look * 0.38 * w; q[8] += d.lookP * w; }
    if (d.bark > 0) { d.bark -= dt; const b = (d.bark % 0.42) / 0.42; if (b > 0.9 && !d.bk) { d.bk = true; say('bark', d); } else if (b < 0.5) d.bk = false; const k = Math.max(0, Math.sin(b * Math.PI * 2)); q[6] -= k * 0.2; q[8] -= k * 0.3; q[1] += k * 0.008; if (d.bark < 0) d.bark = 0; }
    const F = d.foot, mid = lerp(MID, q[17], 1), roll = q[16]; let cy, rl; if (flying) { cy = d.h; rl = d.roll; } else { rl = roll * d.flip; cy = d.y + mid * S; }
    d.mid = mid; const cr = Math.cos(rl), sr = Math.sin(rl); // the whole dog: turned to its heading, rolled over about its middle
    const m = M.elements; m[0] = cs * cr * S; m[1] = sr * S; m[2] = -sn * cr * S; m[4] = -cs * sr * S; m[5] = cr * S; m[6] = sn * sr * S; m[8] = sn * S; m[9] = 0; m[10] = cs * S; m[3] = m[7] = m[11] = 0; m[15] = 1; m[12] = d.x - m[4] * MID; m[13] = cy - m[5] * MID; m[14] = d.z - m[6] * MID; const mx = d.flip; // a dog that is down lies the other way round when flip is -1
    if (!flying && mx < 0) for (const i of [0, 9, 10, 11, 12, 15]) { if (i === 10 || i === 11) continue; q[i] = lerp(q[i], -q[i], i === 15 || i === 12 || i === 9 || i === 0 ? (g > 0 ? g : 0) : 0); }
    if (!flying && mx < 0 && g > 0) { const a = d.pq[10] * g, b = d.pq[11] * g; q[10] -= 2 * a; q[11] -= 2 * b; }
    for (let i = 0; i < 4; i++) { const L = d.leg[i], o = i * 5; let x, y, z, mm = L.m, te = L.toe; if (flying) { const down = Math.sin(d.roll) > 0 ? -1 : 1, w = d.loose || 0, t = d.t * 13 + i * 1.7 + d.seed * 9, pf = 20 + (LEG[i].sx === down ? (LEG[i].hind ? 0 : 1) : LEG[i].hind ? 2 : 3) * 4, fr = smooth(d.t * 5); const rest = POSE.side, sx = LEG[i].sx === down ? HOMEX[i] * LEG[i].sx * 0.9 : down * (i & 1 ? 0.01 : 0.0); x = lerp(HOMEX[i] * LEG[i].sx, sx, fr); y = lerp(PAD, rest[pf + 1] + Math.sin(t) * 0.05 * w, fr); z = lerp(HOMEZ[i], rest[pf + 2] + Math.cos(t * 0.9) * 0.08 * w, fr); mm = rest[pf + 3]; te = 0.35; }
      else { const wx = L.cx - m[12], wy = L.cy - m[13], wz = L.cz - m[14], S2 = S * S; x = (wx * m[0] + wy * m[1] + wz * m[2]) / S2; y = (wx * m[4] + wy * m[5] + wz * m[6]) / S2 + PAD; z = (wx * m[8] + wy * m[9] + wz * m[10]) / S2;
        if (d.limp === i && d.g < 0.5) { x = HOMEX[i] * LEG[i].sx; y = PAD + 0.1 + 0.015 * s2; z = HOMEZ[i] + (LEG[i].hind ? 0.06 : 0.02) + 0.02 * s1; mm = LEG[i].hind ? 0.35 : 0.9; te = 0.7; }
        if (g > 0) { const j = mx > 0 ? i : (i + 2) % 4, k = 20 + j * 4, pq = d.pq; x = lerp(x, pq[k] * LEG[i].sx, g); y = lerp(y, pq[k + 1], g); z = lerp(z, pq[k + 2], g); mm = lerp(mm, pq[k + 3], g); te *= 1 - g; if (d.pose === 'side') { /* the paws hang down to the ground */ x = lerp(x, -d.flip * (LEG[i].sx === d.flip ? 0.005 : 0.062), g); te = 0.3 * g; }
          if (d.state === 'scratch' && LEG[i].hind && LEG[i].sx === d.flip) { const u = smooth(d.t * 2.5) * smooth((d.len - d.t) * 2.5), w = Math.sin(uTime.value * 46); x = lerp(x, 0.122 * d.flip, u); y = lerp(y, 0.485 + w * 0.02, u); z = lerp(z, 0.13 + w * 0.024, u); mm = lerp(mm, -2.15 + w * 0.12, u); te = -1.6 * u; q[12] -= 0.5 * u * d.flip; q[10] += 0.5 * u * d.flip; q[6] += 0.4 * u; q[7] += 0.25 * u; q[8] += 0.2 * u; q[16] = 0; q[1] += w * 0.0015 * u; } } }
      F[o] = x; F[o + 1] = y; F[o + 2] = z; F[o + 3] = mm; F[o + 4] = te; }
    if (flying) { const w = d.loose || 0, t = d.t * 11, dn = Math.sin(d.roll) > 0 ? -1 : 1, fr = smooth(d.t * 4); q.set(POSE.stand); q[6] = 0.3 * fr + 0.25 * w * Math.sin(t); q[7] = 0.2 * fr; q[8] = 0.15 + w * 0.4 * Math.sin(t * 0.8); q[10] = dn * 0.2 * fr; q[11] = dn * 0.1 * fr; q[9] = 0.2 * w * Math.sin(t * 0.7); q[13] = -0.3; q[14] = 0.05 + 0.2 * w * Math.sin(t); q[18] = 0.5; }
    q[19] = d.fold * (0.8 + 0.2 * c1 * (trot + run)) - (d.eye > 0.6 ? d.fold * 0.25 : 0); solve(q, F, d.row); d.t += flying ? 0 : dt; return m; }
  const blend = (d, to, dt, k) => { const e = 1 - Math.exp(-k * dt); for (let i = 0; i < NQ; i++) d.pq[i] += (to[i] - d.pq[i]) * e; };

  // ---------- who is about ----------
  let want = 12, wait = 0, lastX = 1e9, lastZ = 1e9, fresh = true; const near = [];
  function populate(cx, cz, fx, fz) {
    let n = 0; for (const d of dogs) if (Math.hypot(d.x - px, d.z - pz) < 95) n++; if (n >= want || dogs.length >= CAP - 4 || !W.roads) return; const ok = (x, z) => { const ex = x - px, ez = z - pz, D = Math.hypot(ex, ez); if (D > 90 || D < (fresh ? 7 : 16)) return false; if (!fresh && D < 50 && (x - cx) * fx + (z - cz) * fz > -2) return false; /* not out of nothing in front of the player */ for (const o of dogs) if (Math.hypot(o.x - x, o.z - z) < 5) return false; return clear(x, z, 0.3); };
    if (rnd() < 0.4 && W.clutter && W.clutter.dogSpots) { near.length = 0; for (const l of W.clutter.dogSpots) for (const s of l) if (Math.abs(s.x - px) < 90 && Math.abs(s.z - pz) < 90) near.push(s); if (near.length) { const s = pickOf(near); if (ok(s.x, s.z)) { make(s.x, s.z, s.ry, { state: rnd() < 0.65 ? 'sleep' : rnd() < 0.5 ? 'lie' : 'sit' }); return; } } }
    const it = W.roads.grid.near(px, pz, 80); if (!it || !it.length) return; const c = pickOf(it.length ? it : near), r = c.r; if (!r || r.h || r.k < 2 || (r.k === 2 && rnd() < 0.6)) return; const s = r.cum[c.s >> 1] + rnd() * (r.cum[(c.s >> 1) + 1] - r.cum[c.s >> 1]), sd = rnd() < 0.5 ? 1 : -1, off = r.w / 2 + (r.sw > 0 ? r.sw * (0.2 + rnd() * 0.6) : -0.2 + rnd() * 0.9); W.roads.at(r, s, off * sd, PT); const x = PT.x, z = PT.z, dir = rnd() < 0.5 ? 1 : -1, a = Math.atan2(PT.dx * dir, PT.dz * dir); if (!ok(x, z)) return;
    const u = rnd(); if (u < 0.3) { const L = make(x, z, a, { state: 'go' }); if (!L) return; L.side = sd; onto(L, r, s, dir); L.pack = L; const m = 1 + Math.floor(rnd() * 3); for (let k = 0; k < m; k++) { const ex = x - Math.sin(a) * (1 + k * 0.8) + (k & 1 ? 0.5 : -0.5) * Math.cos(a), ez = z - Math.cos(a) * (1 + k * 0.8) - (k & 1 ? 0.5 : -0.5) * Math.sin(a); if (!clear(ex, ez, 0.25)) continue; const f = make(ex, ez, a + rs() * 0.3, { state: 'go', pack: L }); if (f) f.slot = k; } }
    else { const d = make(x, z, u < 0.6 ? a : rnd() * TAU, { state: u < 0.6 ? 'go' : u < 0.72 ? 'sniff' : u < 0.86 ? 'stand' : 'sit' }); if (d && d.state === 'go') { d.side = sd; onto(d, r, s, dir); } }
  }
  const fl = function () { return 1; };
  function update(dt, bike, camera) {
    dt = Math.min(dt, 0.05); uTime.value += dt; const cp = camera ? camera.position : bike; if (bike) { px = bike.x; pz = bike.z; pv = bike.v || 0; ph = bike.h || 0; pfoot = !!(bike.ride && bike.ride.foot); pfx = Math.sin(ph) * (pv < 0 ? -1 : 1); pfz = -Math.cos(ph) * (pv < 0 ? -1 : 1); if (bike.y > 4) pv = 0; }
    if (Math.hypot(px - lastX, pz - lastZ) > 120) { fresh = true; wait = 0; for (let i = dogs.length - 1; i >= 0; i--) if (Math.hypot(dogs[i].x - px, dogs[i].z - pz) > 120) gone(i); } lastX = px; lastZ = pz;
    if (camera) { const e = camera.matrixWorld.elements; pfwx = -e[8]; pfwz = -e[10]; } wait -= dt; if (api.auto && wait <= 0) { if (fresh) { for (let k = 0; k < 60; k++) populate(cp.x, cp.z, pfwx, pfwz); fresh = dogs.length === 0; wait = 0.6; } else { populate(cp.x, cp.z, pfwx, pfwz); wait = 0.35; } }
    let n0 = 0, n1 = 0; const far2 = 24 * 24;
    for (let i = dogs.length - 1; i >= 0; i--) { const d = dogs[i], D = Math.hypot(d.x - px, d.z - pz); if (api.auto && D > 125) { gone(i); continue; } if (d.state === 'fly') fly(d, dt); d.flipq = fl; if (d.state !== 'fly' && d.state !== 'dead') { d.think -= dt; if (d.think <= 0) { const s = 0.12 + rnd() * 0.05; d.think = s; if (api.brain) think(d, s); } }
      const m = move(d, dt), ex = d.x - cp.x, ez = d.z - cp.z, e2 = ex * ex + ez * ez, k = e2 < far2 || api.lod === 0 ? 0 : 1, im = meshes[api.lod === 1 ? 1 : k], j = im === meshes[0] ? n0++ : n1++, A = im.userData.A; im.instanceMatrix.array.set(m, j * 16); A.dog.array.set([d.row, d.seed, d.breath * (d.state === 'sleep' ? 0.0035 : 0.0018)], j * 3); A.c1.array.set(d.c1, j * 4); A.c2.array.set(d.c2, j * 4); }
    [n0, n1].forEach((n, i) => { const im = meshes[i]; im.count = n; im.visible = n > 0; if (n) { im.instanceMatrix.needsUpdate = true; for (const k in im.userData.A) im.userData.A[k].needsUpdate = true; } }); if (dogs.length) bones.needsUpdate = true;
  }
  let pfwx = 0, pfwz = 1;

  // ---------- what is done to them ----------
  // a vehicle (or a runner) at (x, z) going (vx, vz): how many dogs it ran into. They are never a wall
  function strike(x, z, rad, vx, vz, mass = 100) { const sp = Math.hypot(vx, vz); let n = 0; if (sp < 0.3) return 0; for (const d of dogs) { if (d.state === 'fly' || d.state === 'dead') continue; const s = Math.sin(d.a), c = Math.cos(d.a), ex = x - d.x, ez = z - d.z, al = clamp(ex * s + ez * c, -0.3 * d.size, 0.4 * d.size), qx = ex - s * al, qz = ez - c * al, e = Math.hypot(qx, qz); if (e > rad + 0.12) continue; if (-(qx * vx + qz * vz) < -0.2 * sp && e > 0.3) continue; /* it is already behind */
      if (sp < 1.4) { flee(d, x, z, 1.2); continue; } n++; const heavy = clamp(mass / 300, 0.12, 1); if (mass < 90 && sp < 7) { say('yelp', d); flee(d, x, z, 3); d.jolt = 1; continue; } const kill = sp > (mass > 250 ? 7.5 : 12), out = 0.35 + 0.3 * heavy, ox = e > 1e-3 ? -qx / e : 0, oz = e > 1e-3 ? -qz / e : 0, push = 0.6 + sp * 0.16 * heavy; const kv = sp * out > 11 ? 11 / sp : out; if (!kill || rnd() < 0.5) say('yelp', d); knock(d, vx * kv + ox * push, vz * kv + oz * push, clamp(sp * 0.13, 0.5, 2.4), kill, x, z); } return n; }
  // the first dog a line of sight meets: { t, w } or null
  function ray(ox, oy, oz, dx, dy, dz, most = 200) { let best = null; for (const d of dogs) { const S = d.size, s = Math.sin(d.a), c = Math.cos(d.a), fl = d.state === 'fly' || d.state === 'dead', low = fl || (d.down && d.g > 0.5), y = fl ? d.h : d.y + (low ? 0.13 : 0.44) * S; for (const [l, h, r] of low ? [[-0.18, 0, 0.12], [0.08, 0, 0.13], [0.34, 0, 0.1]] : [[-0.2, 0, 0.12], [0, 0, 0.12], [0.16, -0.01, 0.135], [0.3, 0.13, 0.08], [0.42, 0.23, 0.075]]) { const x = d.x + s * l * S - ox, z = d.z + c * l * S - oz, yy = y + h * S - oy, t = x * dx + yy * dy + z * dz; if (t < 0 || t > most) continue; const e = x * x + yy * yy + z * z - t * t, rr = r * S; if (e < rr * rr) { const T = t - Math.sqrt(rr * rr - e); if (!best || T < best.t) best = { t: T, w: d }; } } } return best; }
  function shot(hit, dx, dz) { const d = hit && (hit.w || hit); if (!d || d.state === 'dead' || d.state === 'fly') return; say('yelp', d); knock(d, dx * 0.9, dz * 0.9, 0.4, true, d.x - dx, d.z - dz); }
  function blast(x, y, z, r) { let n = 0; for (const d of dogs) { const ex = d.x - x, ez = d.z - z, e = Math.hypot(ex, ez, d.y - y) || 0.1; if (e < r) { if (d.state === 'fly' || d.state === 'dead') continue; const p = 1 - e / r; knock(d, (ex / e) * (2 + p * 9), (ez / e) * (2 + p * 9), 1.5 + p * 3.5, e < r * 0.55, x, z); if (e >= r * 0.55) say('yelp', d); n++; } } alarm(x, z, Math.max(60, r * 5)); return n; }
  function alarm(x, z, r) { for (const d of dogs) if (d.state !== 'fly' && d.state !== 'dead' && Math.hypot(d.x - x, d.z - z) < r) flee(d, x, z, 3 + rnd() * 3); }

  // where a paw's joint is, in the dog's own space (for checking that a standing foot does not slide)
  const toe = (d, i) => { const b = LEG[i].b[3], o = (d.row * TW + b * 3) * 4, x = REST[b * 3], y = REST[b * 3 + 1], z = REST[b * 3 + 2], f = (k) => data[o + k] * x + data[o + k + 1] * y + data[o + k + 2] * z + data[o + k + 3]; return new THREE.Vector3(f(0), f(4), f(8)); };
  const api = { group, toe, update, strike, ray, shot, blast, alarm, events, dogs, auto: true, brain: true, lod: -1, make, set, clear() { while (dogs.length) gone(dogs.length - 1); fresh = true; }, get count() { return dogs.length; }, get want() { return want; }, set want(v) { want = clamp(v, 0, CAP - 4); }, meshes };
  return api;
}
