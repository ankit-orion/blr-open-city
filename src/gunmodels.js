import { THREE } from './core.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The six guns as models. All are drawn here from scratch and are no maker's: a service pistol, a revolver, a machine pistol, a pump
// shotgun, a carbine and a bolt-action rifle with a scope. Each has its origin at the middle of the grip, +z the way it shoots, +y up.
// guns.js needs from each: userData { slide (the part that moves when it fires), throw (how far), muzzle, port, drum?, slow? }.
//
// What makes them read as real things and not as cut-outs:
//  - every part has its own section (a slide with its top corners cut, an eight-sided handguard), not one flat plate;
//  - the edges are worn: the faces of every bevel and chamfer are lighter than the flats (kept in the vertex colours);
//  - the finish has grain: a fine normal map and a blotchy roughness map on the steel, stipple on the grips, grain on the wood;
//  - the small things are there: sights with their dots, rail teeth, pins, levers, the port with the bright bolt in it.

// ---------- finishes, drawn once ----------
let TX = null;
const lcg = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const sheet = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
// a grey picture read as heights, turned into a normal map
function normalOf(src, strength) { const n = src.width, d = src.getContext('2d').getImageData(0, 0, n, n).data, c = sheet(n), g = c.getContext('2d'), im = g.createImageData(n, n), o = im.data, H = (x, y) => d[(((y + n) % n) * n + ((x + n) % n)) * 4] / 255;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let nx = (H(x - 1, y) - H(x + 1, y)) * strength, ny = (H(x, y + 1) - H(x, y - 1)) * strength; const k = 1 / Math.hypot(nx, ny, 1), i = (y * n + x) * 4; o[i] = (nx * k * 0.5 + 0.5) * 255; o[i + 1] = (ny * k * 0.5 + 0.5) * 255; o[i + 2] = (k * 0.5 + 0.5) * 255; o[i + 3] = 255; }
  g.putImageData(im, 0, 0); return c; }
function textures() { if (TX) return TX; const r = lcg(77), tex = (c, rep, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  // steel: fine grain and a few scratches for the normal; blotches of oil and handling, and the scratches again, for the roughness
  const n = 256, gr = sheet(n), g = gr.getContext('2d'); { const im = g.createImageData(n, n); for (let i = 0; i < n * n; i++) { const v = 128 + (r() - 0.5) * 70; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); }
  const ro = sheet(n), q = ro.getContext('2d'); q.fillStyle = 'rgb(0,118,0)'; q.fillRect(0, 0, n, n);
  for (let i = 0; i < 46; i++) { const x = r() * n, y = r() * n, rad = 14 + r() * 46, up = r() < 0.5, gd = q.createRadialGradient(x, y, 0, x, y, rad); gd.addColorStop(0, up ? 'rgba(0,190,0,0.42)' : 'rgba(0,60,0,0.42)'); gd.addColorStop(1, up ? 'rgba(0,190,0,0)' : 'rgba(0,60,0,0)'); q.fillStyle = gd; for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { q.setTransform(1, 0, 0, 1, ox, oy); q.fillRect(x - rad, y - rad, rad * 2, rad * 2); } } q.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 60; i++) { const x = r() * n, y = r() * n, a = (r() - 0.5) * 0.7 + (r() < 0.2 ? 1.2 : 0), l = 10 + r() * 60, w = 0.5 + r() * 0.7; for (const [c, col] of [[g, r() < 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.5)'], [q, 'rgba(0,215,0,0.55)']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); } }
  // the grips: rows of small raised dots
  const st = sheet(128), s = st.getContext('2d'); s.fillStyle = '#5a5a5a'; s.fillRect(0, 0, 128, 128); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const cx = x * 8 + 4 + (y % 2) * 4, cy = y * 8 + 4, gd = s.createRadialGradient(cx, cy, 0, cx, cy, 3.6); gd.addColorStop(0, '#f4f4f4'); gd.addColorStop(1, 'rgba(90,90,90,0)'); s.fillStyle = gd; s.fillRect(cx - 4, cy - 4, 8, 8); if (cx > 124) { s.setTransform(1, 0, 0, 1, -128, 0); s.fillRect(cx - 4, cy - 4, 8, 8); s.setTransform(1, 0, 0, 1, 0, 0); } }
  // walnut: long wavy lines of grain, a few darker bands, small pores
  const wd = sheet(n), w = wd.getContext('2d'); w.fillStyle = '#552f15'; w.fillRect(0, 0, n, n); for (let i = 0; i < 9; i++) { const y = r() * n, h = 8 + r() * 26; w.fillStyle = 'rgba(52,24,8,' + (0.16 + r() * 0.2) + ')'; w.fillRect(0, y, n, h); w.fillRect(0, y - n, n, h); }
  for (let i = 0; i < 150; i++) { const y0 = r() * n, amp = 1 + r() * 4, ph = r() * 6.3, k = 1 + Math.floor(r() * 2); w.strokeStyle = r() < 0.72 ? 'rgba(38,16,5,' + (0.22 + r() * 0.4) + ')' : 'rgba(150,92,46,' + (0.08 + r() * 0.14) + ')'; w.lineWidth = 0.5 + r() * 1.1; w.beginPath(); for (let x = 0; x <= n; x += 8) { const y = y0 + Math.sin((x / n) * Math.PI * 2 * k + ph) * amp; if (x) w.lineTo(x, y); else w.moveTo(x, y); } w.stroke(); }
  for (let i = 0; i < 500; i++) { w.fillStyle = 'rgba(30,12,4,0.35)'; w.fillRect(r() * n, r() * n, 2 + r() * 5, 0.7); }
  const wh = sheet(n), whg = wh.getContext('2d'); whg.filter = 'grayscale(1)'; whg.drawImage(wd, 0, 0);
  TX = { mN: tex(normalOf(gr, 1.5), [9, 9]), mR: tex(ro, [7, 7]), sN: tex(normalOf(st, 2.6), [26, 26]), wood: tex(wd, [6, 13], true), wN: tex(normalOf(wh, 1.1), [6, 13]) }; return TX; }

// how dark the flat faces are against the worn edges
const FLAT = { steel: 0.5, steelB: 0.62, frame: 0.72, fde: 0.8, poly: 0.8, bright: 0.86, wood: 0.9, check: 0.9, dark: 1, rubber: 0.85, sight: 1, lens: 1, brass: 0.9, dot: 1 };
export function gunMaterials() { const T = textures(), std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), v2 = (a) => new THREE.Vector2(a, a);
  return {
    steel: std({ color: 0x5b5e63, roughness: 0.92, metalness: 0.85, roughnessMap: T.mR, normalMap: T.mN, normalScale: v2(0.3), envMapIntensity: 1.9 }), // blued: near black on the flats, grey where it has worn
    steelB: std({ color: 0x6f7378, roughness: 0.86, metalness: 0.88, roughnessMap: T.mR, normalMap: T.mN, normalScale: v2(0.24), envMapIntensity: 1.9 }), // a lighter, harder finish: receivers, the revolver
    bright: std({ color: 0xb9bdc2, roughness: 0.62, metalness: 1, roughnessMap: T.mR, normalMap: T.mN, normalScale: v2(0.18), envMapIntensity: 1.4 }), // bare steel: the bolt, the barrel's hood
    frame: std({ color: 0x34363a, roughness: 0.52, metalness: 0.05, envMapIntensity: 1.5, normalMap: T.mN, normalScale: v2(0.22) }), // moulded plastic, smooth
    poly: std({ color: 0x242527, roughness: 0.86, metalness: 0, normalMap: T.sN, normalScale: v2(0.9) }), // the same, stippled for the hand
    wood: std({ color: 0xffffff, map: T.wood, roughness: 0.44, metalness: 0, normalMap: T.wN, normalScale: v2(0.5) }),
    check: std({ color: 0x4a2c16, roughness: 0.8, metalness: 0, normalMap: T.sN, normalScale: v2(1.3) }), // checkering cut into the wood
    fde: std({ color: 0x8a7654, roughness: 0.74, metalness: 0.02, normalMap: T.mN, normalScale: v2(0.3) }), // sand-coloured furniture: stock, handguard and grip of the rifle
    rubber: std({ color: 0x141414, roughness: 0.95, metalness: 0 }),
    dark: std({ color: 0x030303, roughness: 1, metalness: 0 }), // holes, slots, bores
    sight: std({ color: 0x1b1c1e, roughness: 0.7, metalness: 0.2 }),
    dot: std({ color: 0xf4f2e8, roughness: 0.5, metalness: 0, emissive: 0x77766f }),
    brass: std({ color: 0xc9a24a, roughness: 0.34, metalness: 1 }),
    lens: std({ color: 0x1c3a58, roughness: 0.05, metalness: 0.95, envMapIntensity: 2 }),
  }; }

// ---------- shapes ----------
const trace = (path, pts) => { pts.forEach((p, i) => { if (!i) path.moveTo(p[0], p[1]); else if (p.length === 4) path.quadraticCurveTo(p[0], p[1], p[2], p[3]); else path.lineTo(p[0], p[1]); }); return path; };
// a side view [along the barrel, up] given thickness w, with its edges broken; a point of four numbers is a curve [cx, cy, x, y]
function plateGeo(pts, w, o = {}) { const bevel = o.bevel === undefined ? 0.0014 : o.bevel, s = trace(new THREE.Shape(), pts); for (const h of o.holes || []) s.holes.push(trace(new THREE.Path(), h)); const d = Math.max(0.0002, w - bevel * 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: o.seg || 2, steps: 1, curveSegments: 6 }); g.translate(0, 0, -d / 2); g.rotateY(-Math.PI / 2); g.translate(o.x || 0, 0, 0); return g; }
// a length of bar from z0 to z1, y0 to y1 high and w wide, its top corners cut by ct and its bottom ones by cb
function barGeo(z0, z1, y0, y1, w, o = {}) { const h = w / 2, ct = Math.min(o.ct === undefined ? 0.0012 : o.ct, h - 0.0002, (y1 - y0) / 2 - 0.0001), cb = Math.min(o.cb === undefined ? 0.0008 : o.cb, h - 0.0002, (y1 - y0) / 2 - 0.0001), bevel = Math.min(o.bevel === undefined ? 0.0007 : o.bevel, (z1 - z0) / 2 - 0.0001);
  const ring = [[-h + cb, y0], [h - cb, y0], [h, y0 + cb], [h, y1 - ct], [h - ct, y1], [-h + ct, y1], [-h, y1 - ct], [-h, y0 + cb]].filter((p, i, L) => { const q = L[(i + L.length - 1) % L.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; }), s = trace(new THREE.Shape(), ring); /* a corner not cut is one point, not two */
  const g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0 - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, steps: 1 }); g.translate(o.x || 0, 0, z0 + bevel); return g; }
// a round: r at the back, r2 at the front, l long, its middle at (x, y, z); axis 'x' lies it across, 'y' stands it up
function tubeGeo(r, l, y, z, o = {}) { const r2 = o.r2 === undefined ? r : o.r2, g = new THREE.CylinderGeometry(r2, r, l, o.seg || 16, 1, !!o.open); { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6.283 * r, uv.getY(i) * l); }
  if (o.axis === 'x') g.rotateZ(Math.PI / 2); else if (o.axis !== 'y') g.rotateX(Math.PI / 2); g.translate(o.x || 0, y, z); return g; }
// which faces are edges: 0 a plate (the bevel leans to the side), 1 a bar (its cut corners and its ends), 2 none
function finish(g0, rule, flat) { const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position.array, n = p.length / 3, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) { const a = i * 3, ux = p[a + 3] - p[a], uy = p[a + 4] - p[a + 1], uz = p[a + 5] - p[a + 2], vx = p[a + 6] - p[a], vy = p[a + 7] - p[a + 1], vz = p[a + 8] - p[a + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx = Math.abs(nx / l); ny = Math.abs(ny / l); nz = Math.abs(nz / l);
    const worn = rule === 0 ? nx > 0.15 && nx < 0.97 : rule === 1 ? (nz > 0.15 && nz < 0.97) || (nx > 0.15 && ny > 0.15) : false, c = worn ? 1 : flat; for (let k = 0; k < 9; k++) col[a + k] = c; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'color') g.deleteAttribute(k); g.clearGroups(); return g; }

// the parts of one rigid piece, joined into one mesh for each finish when it is done
function kit(M) { const by = new Map(), put = (key, g, rule) => { if (!M[key]) throw new Error('no finish ' + key); let a = by.get(key); if (!a) by.set(key, a = []); a.push(finish(g, rule, FLAT[key] === undefined ? 1 : FLAT[key])); return K; };
  const K = {
    plate: (pts, w, key, o) => put(key, plateGeo(pts, w, o), 0),
    bar: (z0, z1, y0, y1, w, key, o) => put(key, barGeo(z0, z1, y0, y1, w, o), 1),
    tube: (r, l, key, y, z, o) => put(key, tubeGeo(r, l, y, z, o), 2),
    pin: (y, z, r, w, key = 'steel') => put(key, tubeGeo(r, w, y, z, { axis: 'x', seg: 10 }), 2), // across, standing a little proud on both sides
    geo: (key, g) => put(key, g, 1),
    // a slotted rail for sights along the top, from z0 to z1 with its foot at y
    rail(z0, z1, y, key = 'steel', w = 0.0205) { K.bar(z0, z1, y, y + 0.0042, w * 0.76, key, { ct: 0, cb: 0 }); for (let z = z0 + 0.002; z + 0.0052 <= z1; z += 0.01) K.bar(z, z + 0.0052, y + 0.0038, y + 0.0078, w, key, { ct: 0.0018, cb: 0.0016, bevel: 0.0004 }); return K; },
    // a row of slots cut in both sides: the same dark outline, n times, step apart
    slots(pts, n, step, w, o) { for (let i = 0; i < n; i++) K.plate(pts.map((p) => [p[0] + i * step, p[1]]), w, 'dark', { bevel: 0.0003, ...o }); return K; },
    done(group = new THREE.Group()) { for (const [key, list] of by) { const m = new THREE.Mesh(list.length > 1 ? mergeGeometries(list, false) : list[0], M[key]); m.castShadow = true; group.add(m); } return group; },
  }; return K; }
// a trigger guard: a strap bent round, as a plate with the opening cut out of it
const strap = (K, outer, inner, w, key) => K.plate(outer, w, key, { holes: [inner], bevel: 0.0009 });
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- the pistol: a plastic frame under a steel slide ----------
function pistol(M) { const g = kit(M), s = kit(M);
  g.plate([[-0.046, 0.034], [-0.051, 0.028], [-0.04, 0.019], [-0.041, -0.006], [-0.047, -0.04], [-0.054, -0.066], [-0.012, -0.071], [-0.006, -0.04], [0.002, -0.013], [0.01, -0.019], [0.046, -0.0195], [0.0545, -0.012], [0.0565, 0.012], [0.059, 0.016], [0.118, 0.016], [0.121, 0.022], [0.121, 0.034]], 0.026, 'frame',
    { holes: [[[0.0065, 0.012], [0.0085, -0.0148], [0.0445, -0.0155], [0.0505, -0.0095], [0.0515, 0.012]]] }); // grip, trigger guard and the dust cover in one moulding
  g.plate([[-0.039, -0.002], [-0.045, -0.04], [-0.05, -0.061], [-0.015, -0.066], [-0.009, -0.04], [-0.002, -0.016], [-0.004, -0.002]], 0.0278, 'poly', { bevel: 0.0009 }); // the stippled panels
  g.plate([[-0.0405, 0.014], [-0.0425, -0.004], [-0.049, -0.04], [-0.056, -0.064], [-0.052, -0.066], [-0.045, -0.04], [-0.0385, -0.004], [-0.0375, 0.014]], 0.02, 'poly', { bevel: 0.0008 }); // the back strap
  g.plate([[-0.057, -0.066], [-0.056, -0.0755], [-0.008, -0.0815], [-0.006, -0.071]], 0.0285, 'frame', { bevel: 0.002 }); // floor of the magazine
  for (const z of [0.07, 0.084, 0.098]) g.bar(z, z + 0.0045, 0.0142, 0.0172, 0.0272, 'dark', { ct: 0, cb: 0 }); // the slots of the rail under the barrel
  g.pin(0.0245, 0.017, 0.0021, 0.0272).pin(0.027, -0.031, 0.002, 0.0272).pin(0.012, -0.0355, 0.0018, 0.0272); // trigger pin, rear pin, the pin of the back strap
  g.pin(0.0015, 0.002, 0.0042, 0.0288, 'poly'); // magazine release
  g.plate([[-0.022, 0.0262], [-0.022, 0.0325], [0.014, 0.0325], [0.019, 0.0298], [0.014, 0.0262]], 0.0022, 'steel', { x: 0.0138, bevel: 0.0005 }); // slide stop, on the left
  g.plate([[0.03, 0.0238], [0.03, 0.0298], [0.043, 0.0298], [0.043, 0.0238]], 0.0282, 'steel', { bevel: 0.0006 }); // takedown catch
  g.plate([[0.0235, 0.013], [0.0195, 0.001], [0.021, -0.008], [0.026, -0.0095], [0.0275, 0.0], [0.031, 0.013]], 0.007, 'steel', { bevel: 0.0012 }); // trigger
  g.tube(0.0068, 0.02, 'bright', 0.05, 0.124).tube(0.0044, 0.0206, 'dark', 0.05, 0.1245); // the barrel's end and its bore
  s.bar(-0.056, 0.13, 0.036, 0.0635, 0.0255, 'steel', { ct: 0.0048, cb: 0.0005, bevel: 0.0014 });
  s.slots([[-0.051, 0.0392], [-0.0484, 0.0392], [-0.0452, 0.0585], [-0.0478, 0.0585]], 7, 0.0061, 0.0261); s.slots([[0.09, 0.0392], [0.0926, 0.0392], [0.0958, 0.0585], [0.0932, 0.0585]], 4, 0.0061, 0.0261); // grasping grooves, back and front
  s.bar(0.031, 0.067, 0.0495, 0.0641, 0.0128, 'bright', { x: -0.0066, ct: 0.0046, cb: 0, bevel: 0.0003 }); // the port on its right, the barrel's hood bright inside it
  s.bar(0.0005, 0.031, 0.0515, 0.0548, 0.0262, 'steel', { ct: 0.0006, cb: 0.0006, x: -0.0002 }); // extractor
  s.bar(-0.0535, -0.0395, 0.0625, 0.0662, 0.021, 'sight', { ct: 0.0012 }); for (const x of [-0.0066, 0.0066]) { s.bar(-0.0525, -0.0415, 0.066, 0.0702, 0.0056, 'sight', { x, ct: 0.0007 }); s.tube(0.0011, 0.0006, 'dot', 0.068, -0.0527, { x, seg: 8 }); } // rear sight: two posts, a white dot on each
  s.bar(0.113, 0.1235, 0.0632, 0.0693, 0.0044, 'sight', { ct: 0.0009 }); s.tube(0.00115, 0.0006, 'dot', 0.0672, 0.1128, { seg: 8 }); // front sight and its dot
  s.tube(0.0031, 0.0012, 'dark', 0.0405, 0.1312, { seg: 10 }); // the end of the spring's rod
  const G = g.done(), S = s.done(); G.add(S); G.userData = { slide: S, throw: 0.03, muzzle: V3(0, 0.05, 0.14), port: V3(-0.016, 0.062, 0.05) }; return G; }

// ---------- the revolver: steel, walnut grips ----------
function revolver(M) { const g = kit(M), s = kit(M), d = kit(M);
  g.plate([[-0.03, 0.03], [-0.044, 0.004], [-0.062, -0.064], [-0.052, -0.078], [-0.018, -0.076], [-0.006, -0.03], [0.004, 0.012], [0.006, 0.03]], 0.029, 'wood', { bevel: 0.0045, seg: 3 });
  g.plate([[-0.034, 0.03], [-0.048, 0.004], [-0.066, -0.064], [-0.062, -0.066], [-0.044, 0.002], [-0.03, 0.028]], 0.012, 'steelB', { bevel: 0.001 }); // the back strap, steel between the two grips
  g.pin(-0.028, -0.036, 0.0034, 0.0296, 'bright').pin(-0.028, -0.036, 0.0012, 0.03, 'dark'); // the grip screw
  g.plate([[-0.036, 0.022], [-0.04, 0.056], [-0.026, 0.0695], [0.064, 0.0695], [0.064, 0.018], [0.0, 0.014]], 0.017, 'steelB', { bevel: 0.0022, holes: [[[0.0035, 0.0212], [0.0035, 0.0652], [0.0505, 0.0652], [0.0505, 0.0212]]] }); // the frame with the window the cylinder turns in
  g.tube(0.0084, 0.114, 'steelB', 0.056, 0.119, { seg: 18 }).tube(0.0046, 0.1146, 'dark', 0.056, 0.1195); g.tube(0.0098, 0.004, 'steelB', 0.056, 0.064, { seg: 18 }); // barrel, bore, its collar
  g.bar(0.064, 0.172, 0.0625, 0.0708, 0.0076, 'steelB', { ct: 0.0012 }).slots([[0.07, 0.0706], [0.0712, 0.0706], [0.0712, 0.0712], [0.07, 0.0712]], 20, 0.004, 0.0062, { bevel: 0.0002 }); // the rib along the top, lined so that it does not shine
  g.plate([[0.15, 0.0705], [0.157, 0.0815], [0.166, 0.0815], [0.168, 0.0705]], 0.0034, 'sight', { bevel: 0.0005 }); g.plate([[0.157, 0.076], [0.1574, 0.0812], [0.1596, 0.0812], [0.1592, 0.076]], 0.0036, 'dot', { bevel: 0.0002 }); // the ramp of the front sight
  g.plate([[0.064, 0.03], [0.064, 0.048], [0.156, 0.048], [0.148, 0.034]], 0.0096, 'steelB', { bevel: 0.0014 }); g.tube(0.0036, 0.07, 'bright', 0.04, 0.103, { seg: 10 }).tube(0.0046, 0.008, 'bright', 0.04, 0.141, { seg: 10 }); // the lug under the barrel, the ejector rod in it
  g.plate([[-0.03, 0.0705], [-0.03, 0.0745], [-0.018, 0.0745], [-0.016, 0.0705]], 0.0085, 'sight', { bevel: 0.0005 }); // rear sight notch
  strap(g, [[0.0, 0.016], [0.002, -0.014], [0.012, -0.0225], [0.036, -0.0225], [0.046, -0.012], [0.048, 0.019]], [[0.0045, 0.015], [0.0065, -0.012], [0.0138, -0.0185], [0.0342, -0.0185], [0.042, -0.0102], [0.0435, 0.015]], 0.0105, 'steelB');
  g.plate([[0.012, 0.016], [0.008, -0.006], [0.0105, -0.0125], [0.0155, -0.012], [0.02, 0.014]], 0.006, 'steelB', { bevel: 0.0011 }); // trigger
  g.plate([[-0.026, 0.047], [-0.026, 0.057], [-0.014, 0.057], [-0.01, 0.052], [-0.014, 0.047]], 0.0026, 'steelB', { x: 0.0093, bevel: 0.0006 }); g.pin(0.03, 0.02, 0.002, 0.0176, 'bright').pin(0.026, -0.022, 0.002, 0.0176, 'bright'); // the latch that frees the cylinder; side plate screws
  // the cylinder: six chambers bored through, a flute between each pair, the rims of the rounds at the back
  { const R = 0.0205, sh = new THREE.Shape(), N = 6; for (let i = 0; i < N; i++) { const a0 = (i / N) * Math.PI * 2; for (let k = 0; k <= 7; k++) { const a = a0 + (k / 7) * 0.62, x = Math.cos(a) * R, y = Math.sin(a) * R; if (!i && !k) sh.moveTo(x, y); else sh.lineTo(x, y); } for (let k = 1; k <= 4; k++) { const a = a0 + 0.62 + (k / 5) * (Math.PI * 2 / N - 0.62), dip = Math.sin((k / 5) * Math.PI) * 0.0034; sh.lineTo(Math.cos(a) * (R - dip), Math.sin(a) * (R - dip)); } }
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2 + 0.31, h = new THREE.Path(); h.absarc(Math.cos(a) * 0.013, Math.sin(a) * 0.013, 0.0049, 0, Math.PI * 2, true); sh.holes.push(h); }
    const cg = new THREE.ExtrudeGeometry(sh, { depth: 0.0444, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelOffset: -0.0008, bevelSegments: 1, curveSegments: 10 }); cg.translate(0, 0, -0.023); d.geo('steelB', cg);
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2 + 0.31; d.tube(0.0056, 0.0012, 'brass', Math.sin(a) * 0.013, -0.0236, { x: Math.cos(a) * 0.013, seg: 12 }); d.tube(0.0047, 0.03, 'dark', Math.sin(a) * 0.013, -0.006, { x: Math.cos(a) * 0.013, seg: 10 }); } }
  s.plate([[-0.043, 0.05], [-0.05, 0.062], [-0.061, 0.074], [-0.058, 0.08], [-0.048, 0.079], [-0.04, 0.07], [-0.034, 0.06]], 0.0078, 'steelB', { bevel: 0.0012 }); s.slots([[-0.06, 0.0752], [-0.0588, 0.0752], [-0.0572, 0.0798], [-0.0584, 0.0798]], 4, 0.0026, 0.0082, { bevel: 0.0002 }); // the hammer and the cuts on its spur
  const G = g.done(), S = s.done(), D = d.done(); D.position.set(0, 0.043, 0.027); D.rotation.z = Math.PI / 2 - 0.31; G.add(S, D); G.userData = { slide: S, drum: D, throw: 0.004, muzzle: V3(0, 0.056, 0.18), port: V3(-0.02, 0.05, 0.02) }; return G; }

// ---------- the machine pistol: a box of a receiver, the magazine up through the grip, a wire stock folded over the top ----------
function smg(M) { const g = kit(M), s = kit(M);
  g.plate([[-0.026, 0.024], [-0.034, -0.02], [-0.04, -0.07], [0.0, -0.074], [0.006, -0.02], [0.012, 0.024]], 0.03, 'poly', { bevel: 0.003 }); // grip
  g.plate([[-0.03, -0.07], [-0.036, -0.165], [-0.006, -0.168], [-0.002, -0.07]], 0.022, 'steel', { bevel: 0.0012 }).plate([[-0.038, -0.163], [-0.039, -0.17], [-0.004, -0.173], [-0.004, -0.166]], 0.0245, 'steel', { bevel: 0.001 }); // the long magazine and its floor
  for (let i = 0; i < 4; i++) g.plate([[-0.0335 - i * 0.001, -0.09 - i * 0.018], [-0.0337 - i * 0.001, -0.0925 - i * 0.018], [-0.0055 - i * 0.001, -0.0945 - i * 0.018], [-0.0053 - i * 0.001, -0.092 - i * 0.018]], 0.0228, 'dark', { bevel: 0.0003 }); // its ribs
  g.bar(-0.1, 0.158, 0.022, 0.078, 0.036, 'steelB', { ct: 0.007, cb: 0.004, bevel: 0.002 }); // receiver
  g.rail(-0.09, 0.13, 0.0775);
  g.bar(0.05, 0.15, 0.003, 0.024, 0.032, 'frame', { ct: 0, cb: 0.006, bevel: 0.002 }).plate([[0.128, 0.004], [0.134, -0.016], [0.146, -0.016], [0.15, 0.004]], 0.024, 'frame', { bevel: 0.003 }); // fore-end, with a stop for the hand
  g.slots([[0.07, 0.042], [0.07, 0.06], [0.077, 0.06], [0.077, 0.042]], 5, 0.016, 0.0368); // cooling slots
  g.tube(0.0095, 0.05, 'steel', 0.05, 0.18, { r2: 0.0085 }).tube(0.0112, 0.008, 'steel', 0.05, 0.201, { seg: 12 }).tube(0.005, 0.0505, 'dark', 0.05, 0.1805);
  strap(g, [[0.008, 0.023], [0.01, -0.016], [0.018, -0.024], [0.044, -0.024], [0.052, -0.016], [0.054, 0.006]], [[0.0125, 0.021], [0.0142, -0.014], [0.0196, -0.0198], [0.0424, -0.0198], [0.0478, -0.0144], [0.0495, 0.021]], 0.012, 'steelB');
  g.plate([[0.021, 0.02], [0.018, -0.004], [0.02, -0.0105], [0.025, -0.0105], [0.029, 0.02]], 0.006, 'steel', { bevel: 0.0011 });
  for (const sd of [-1, 1]) g.plate([[-0.104, 0.06], [-0.104, 0.066], [0.02, 0.0885], [0.02, 0.0825]], 0.005, 'steel', { x: sd * 0.0165, bevel: 0.0012 }); g.plate([[-0.113, 0.02], [-0.113, 0.072], [-0.102, 0.072], [-0.102, 0.02]], 0.04, 'steel', { bevel: 0.002 }); // the wire stock, folded forward over the top
  g.pin(0.03, -0.07, 0.0026, 0.0372).pin(0.03, 0.03, 0.0026, 0.0372).pin(0.034, 0.12, 0.0026, 0.0372); g.plate([[-0.02, 0.03], [-0.02, 0.036], [0.004, 0.037], [0.006, 0.033], [0.004, 0.03]], 0.0024, 'steel', { x: 0.0188, bevel: 0.0005 }); // pins and the selector
  g.plate([[0.139, 0.0775], [0.142, 0.094], [0.1455, 0.094], [0.1475, 0.0775]], 0.0036, 'sight', { bevel: 0.0005 }); for (const x of [-0.0075, 0.0075]) g.plate([[0.134, 0.0775], [0.138, 0.097], [0.15, 0.097], [0.152, 0.0775]], 0.0022, 'steel', { x, bevel: 0.0005 }); // front sight between its ears
  s.plate([[0.02, 0.05], [0.02, 0.066], [0.062, 0.066], [0.062, 0.05]], 0.003, 'bright', { x: -0.0172, bevel: 0.0005 }); s.plate([[0.016, 0.047], [0.016, 0.069], [0.066, 0.069], [0.066, 0.047]], 0.002, 'dark', { x: -0.0171, bevel: 0.0003 }); // the bolt, seen through the port on its right
  s.tube(0.0048, 0.014, 'steel', 0.06, 0.04, { axis: 'x', x: 0.0235, seg: 10 }); // the cocking knob on its left
  const G = g.done(), S = s.done(); G.add(S); G.userData = { slide: S, throw: 0.022, muzzle: V3(0, 0.05, 0.21), port: V3(-0.022, 0.06, 0.04) }; return G; }

// ---------- the pump shotgun ----------
function shotgun(M) { const g = kit(M), s = kit(M);
  g.plate([[0.0, 0.03], [-0.03, 0.036], [-0.09, 0.012], [-0.3, -0.03], [-0.31, -0.13], [-0.28, -0.13], [-0.09, -0.05], [-0.05, -0.052], [-0.02, -0.04], [0.02, 0.005]], 0.034, 'wood', { bevel: 0.0065, seg: 3 });
  g.plate([[-0.309, -0.028], [-0.319, -0.031], [-0.329, -0.13], [-0.318, -0.134], [-0.31, -0.132]], 0.035, 'rubber', { bevel: 0.003 }); g.plate([[-0.3045, -0.027], [-0.3145, -0.131], [-0.3105, -0.132], [-0.3005, -0.028]], 0.0348, 'dark', { bevel: 0.0005 }); // the pad on the end of the stock, and its spacer
  g.plate([[-0.074, -0.04], [-0.084, -0.008], [-0.05, 0.012], [-0.03, -0.004], [-0.034, -0.034]], 0.0352, 'check', { bevel: 0.0006 }); // checkering where the hand holds the stock
  g.plate([[-0.02, 0.008], [-0.028, 0.05], [-0.01, 0.066], [0.18, 0.066], [0.18, 0.012], [0.05, 0.002]], 0.036, 'steelB', { bevel: 0.0042, seg: 3 }); // receiver
  g.plate([[0.058, 0.038], [0.058, 0.058], [0.132, 0.058], [0.132, 0.038]], 0.0024, 'dark', { x: -0.0172, bevel: 0.0004 }); // the port the fired shell leaves by
  g.bar(0.06, 0.16, 0.0005, 0.012, 0.02, 'dark', { ct: 0, cb: 0.002 }); // and the one the shells go in by, underneath
  g.pin(0.03, 0.03, 0.0026, 0.0366, 'steel').pin(0.026, 0.085, 0.0026, 0.0366, 'steel').pin(0.016, -0.004, 0.0036, 0.0372, 'steel'); // two pins, and the safety behind the trigger
  g.tube(0.0115, 0.46, 'steel', 0.052, 0.41, { seg: 18 }).tube(0.0088, 0.461, 'dark', 0.052, 0.4105).tube(0.0125, 0.36, 'steel', 0.026, 0.36, { seg: 18 }).tube(0.0138, 0.02, 'steelB', 0.026, 0.545, { seg: 18 }); // barrel over the magazine tube and its cap
  for (const z of [0.2, 0.52]) g.bar(z, z + 0.014, 0.012, 0.066, 0.03, 'steelB', { ct: 0.008, cb: 0.008 }); // the bands that hold the two together
  g.tube(0.0022, 0.004, 'brass', 0.0655, 0.632, { axis: 'y', seg: 8 }); // bead
  strap(g, [[0.01, 0.01], [0.012, -0.02], [0.02, -0.027], [0.052, -0.027], [0.06, -0.018], [0.062, 0.006]], [[0.0145, 0.009], [0.0162, -0.018], [0.0216, -0.0228], [0.0504, -0.0228], [0.0558, -0.0164], [0.0575, 0.009]], 0.012, 'steelB');
  g.plate([[0.03, 0.008], [0.026, -0.01], [0.0285, -0.0155], [0.0335, -0.015], [0.038, 0.008]], 0.006, 'steel', { bevel: 0.0011 });
  s.plate([[0.3, 0.008], [0.3, 0.043], [0.46, 0.043], [0.46, 0.008]], 0.04, 'wood', { bevel: 0.0085, seg: 3 }); s.slots([[0.316, 0.012], [0.316, 0.039], [0.3215, 0.039], [0.3215, 0.012]], 7, 0.02, 0.0412); // the pump
  for (const x of [-0.0145, 0.0145]) s.bar(0.17, 0.305, 0.021, 0.0265, 0.0026, 'steel', { x, ct: 0.0005, cb: 0.0005 }); // the bars that work the action
  s.plate([[0.062, 0.041], [0.062, 0.055], [0.1, 0.055], [0.1, 0.041]], 0.0026, 'bright', { x: -0.0176, bevel: 0.0004 }); // the bolt, in the port
  const G = g.done(), S = s.done(); G.add(S); G.userData = { slide: S, throw: 0.09, slow: true, muzzle: V3(0, 0.052, 0.65), port: V3(-0.024, 0.045, 0.1) }; return G; }

// ---------- the carbine ----------
function rifle(M) { const g = kit(M), s = kit(M);
  g.plate([[-0.022, 0.022], [-0.032, -0.012], [-0.05, -0.066], [-0.014, -0.072], [-0.002, -0.02], [0.012, 0.022]], 0.026, 'fde', { bevel: 0.0032, seg: 3 }); // grip
  g.plate([[-0.06, 0.02], [-0.06, 0.052], [0.17, 0.052], [0.17, 0.03], [0.138, 0.01], [0.066, 0.01], [0.058, 0.02]], 0.03, 'steelB', { bevel: 0.0026 }); // lower receiver, deep at the front for the magazine
  g.bar(-0.06, 0.17, 0.05, 0.076, 0.034, 'steelB', { ct: 0.0075, cb: 0.0006, bevel: 0.0016 }); // upper receiver
  g.rail(-0.05, 0.41, 0.0755);
  g.plate([[0.043, 0.0525], [0.043, 0.0675], [0.107, 0.0675], [0.107, 0.0525]], 0.0024, 'dark', { x: -0.0162, bevel: 0.0004 }); g.plate([[0.02, 0.052], [0.027, 0.0665], [0.04, 0.0665], [0.04, 0.052]], 0.005, 'steelB', { x: -0.0168, bevel: 0.0012 }); // the port, and the bump behind it that turns the brass away
  g.bar(-0.078, -0.056, 0.0655, 0.0745, 0.042, 'steel', { ct: 0.002, cb: 0.002 }); // the handle that draws the bolt back
  g.pin(0.03, -0.045, 0.0032, 0.0308, 'steel').pin(0.03, 0.152, 0.0032, 0.0308, 'steel').pin(0.024, 0.093, 0.0042, 0.0316, 'steel'); // the two pins that hold the halves together; magazine catch
  g.plate([[-0.03, 0.03], [-0.03, 0.036], [-0.008, 0.038], [-0.004, 0.033], [-0.008, 0.03]], 0.0024, 'steel', { x: 0.0158, bevel: 0.0005 }); g.plate([[0.062, 0.03], [0.062, 0.05], [0.074, 0.05], [0.074, 0.03]], 0.0024, 'steel', { x: 0.0158, bevel: 0.0005 }); // selector, bolt catch
  g.plate([[0.07, 0.02], [0.084, -0.06], [0.112, -0.13], [0.158, -0.118], [0.132, -0.05], [0.124, 0.02]], 0.022, 'frame', { bevel: 0.002 }); // the curved magazine
  g.plate([[0.109, -0.128], [0.112, -0.136], [0.162, -0.123], [0.159, -0.115]], 0.0245, 'frame', { bevel: 0.0014 }); // and its floor
  g.plate([[0.008, -0.017], [0.066, -0.011], [0.066, -0.0072], [0.008, -0.0132]], 0.012, 'steelB', { bevel: 0.0009 }); g.plate([[0.026, 0.016], [0.022, -0.002], [0.0245, -0.008], [0.029, -0.0075], [0.034, 0.016]], 0.006, 'steel', { bevel: 0.0011 }); // trigger guard, trigger
  g.tube(0.0128, 0.16, 'steel', 0.05, -0.138, { seg: 16 }).tube(0.0145, 0.008, 'steel', 0.05, -0.064, { seg: 16 }); // the tube the stock slides on
  g.plate([[-0.098, 0.07], [-0.262, 0.072], [-0.272, 0.064], [-0.272, -0.04], [-0.256, -0.046], [-0.2, -0.008], [-0.102, 0.028]], 0.03, 'fde', { bevel: 0.004, seg: 3, holes: [[[-0.135, 0.03], [-0.232, 0.03], [-0.246, -0.016], [-0.215, -0.003]]] }); // the stock, with its open middle
  g.plate([[-0.271, 0.068], [-0.2815, 0.062], [-0.2815, -0.04], [-0.271, -0.046]], 0.032, 'rubber', { bevel: 0.0028 }); // its pad
  g.plate([[-0.2, 0.012], [-0.2, 0.019], [-0.16, 0.026], [-0.16, 0.019]], 0.0312, 'steel', { bevel: 0.0008 }); // the lever that lets it slide
  g.bar(0.17, 0.42, 0.026, 0.0762, 0.04, 'fde', { ct: 0.0115, cb: 0.0115, bevel: 0.002 }); g.tube(0.0215, 0.012, 'steelB', 0.052, 0.173, { seg: 18 }); // handguard, eight-sided, and the nut that holds it
  g.slots([[0.192, 0.0455], [0.192, 0.0565], [0.216, 0.0565], [0.216, 0.0455]], 6, 0.036, 0.0408); for (let i = 0; i < 6; i++) g.bar(0.192 + i * 0.036, 0.216 + i * 0.036, 0.0255, 0.0272, 0.012, 'dark', { ct: 0, cb: 0 }); // slots along its sides and underneath
  g.tube(0.0078, 0.19, 'steel', 0.052, 0.5, { seg: 14 }).tube(0.011, 0.05, 'steel', 0.052, 0.6, { seg: 14 }).tube(0.0055, 0.0506, 'dark', 0.052, 0.6005); for (let i = 0; i < 3; i++) g.bar(0.584 + i * 0.012, 0.59 + i * 0.012, 0.047, 0.057, 0.0226, 'dark', { ct: 0.002, cb: 0.002 }); // barrel, and the slotted piece on its end
  for (const x of [-0.0062, 0.0062]) g.plate([[-0.036, 0.083], [-0.036, 0.106], [-0.03, 0.11], [-0.022, 0.106], [-0.02, 0.083]], 0.0026, 'sight', { x, bevel: 0.0005 }); g.bar(-0.038, -0.018, 0.083, 0.0905, 0.018, 'sight', { ct: 0.001 }); // rear sight
  for (const x of [-0.0058, 0.0058]) g.plate([[0.378, 0.083], [0.382, 0.108], [0.392, 0.108], [0.398, 0.083]], 0.0024, 'sight', { x, bevel: 0.0005 }); g.bar(0.376, 0.4, 0.083, 0.0905, 0.018, 'sight', { ct: 0.001 }); g.tube(0.0011, 0.016, 'sight', 0.0985, 0.388, { axis: 'y', seg: 6 }); // front sight: a post between two ears
  s.plate([[0.047, 0.0545], [0.047, 0.0655], [0.103, 0.0655], [0.103, 0.0545]], 0.0026, 'bright', { x: -0.0166, bevel: 0.0004 }); // the bolt carrier, in the port
  const G = g.done(), S = s.done(); G.add(S); G.userData = { slide: S, throw: 0.028, muzzle: V3(0, 0.052, 0.63), port: V3(-0.024, 0.058, 0.075) }; return G; }

// ---------- the bolt-action rifle with a scope ----------
function hunter(M) { const g = kit(M), s = kit(M);
  g.plate([[0.02, 0.03], [-0.03, 0.03], [-0.08, 0.004], [-0.13, 0.016], [-0.32, 0.004], [-0.33, -0.104], [-0.3, -0.108], [-0.12, -0.05], [-0.05, -0.054], [-0.02, -0.036], [0.03, -0.004], [0.36, 0.008], [0.4, 0.024], [0.4, 0.036], [0.02, 0.04]], 0.036, 'wood', { bevel: 0.0075, seg: 3 });
  g.plate([[-0.329, 0.004], [-0.3405, 0.0], [-0.351, -0.104], [-0.339, -0.109], [-0.329, -0.106]], 0.037, 'rubber', { bevel: 0.003 }); g.plate([[-0.3245, 0.005], [-0.3345, -0.105], [-0.3305, -0.106], [-0.3205, 0.004]], 0.0368, 'dark', { bevel: 0.0005 });
  g.plate([[-0.07, -0.044], [-0.084, -0.006], [-0.05, 0.012], [-0.03, -0.006], [-0.034, -0.036]], 0.0372, 'check', { bevel: 0.0006 }).plate([[0.1, 0.004], [0.1, 0.028], [0.27, 0.03], [0.27, 0.01]], 0.0372, 'check', { bevel: 0.0006 }); // checkering at the grip and under the barrel
  g.plate([[0.395, 0.02], [0.395, 0.037], [0.412, 0.035], [0.412, 0.024]], 0.03, 'dark', { bevel: 0.004 }); // the dark tip of the stock
  g.tube(0.0145, 0.2, 'steel', 0.048, 0.08, { seg: 18 }).tube(0.0092, 0.52, 'steel', 0.048, 0.44, { r2: 0.0076, seg: 16 }).tube(0.0045, 0.521, 'dark', 0.048, 0.4405); // action and barrel
  g.plate([[0.006, 0.047], [0.006, 0.058], [0.066, 0.058], [0.066, 0.047]], 0.0024, 'dark', { x: -0.0136, bevel: 0.0004 }); // the port
  strap(g, [[0.008, 0.002], [0.01, -0.022], [0.018, -0.029], [0.05, -0.029], [0.058, -0.02], [0.06, -0.002]], [[0.0125, 0.001], [0.0142, -0.02], [0.0196, -0.0248], [0.0484, -0.0248], [0.0538, -0.0184], [0.0555, 0.001]], 0.012, 'steel');
  g.plate([[0.06, -0.003], [0.06, 0.002], [0.15, 0.007], [0.15, 0.002]], 0.022, 'steel', { bevel: 0.0012 }); g.plate([[0.032, 0.008], [0.028, -0.008], [0.0305, -0.0135], [0.0355, -0.013], [0.04, 0.008]], 0.006, 'steel', { bevel: 0.0011 }); // the plate under the magazine; trigger
  g.tube(0.003, 0.012, 'bright', -0.094, -0.22, { axis: 'y', seg: 8 }).tube(0.003, 0.012, 'bright', 0.002, 0.33, { axis: 'y', seg: 8 }); // studs for a sling
  // the scope: tube, the bell at the front, the eyepiece, two turrets, two rings, glass at both ends
  g.tube(0.0135, 0.2, 'steel', 0.103, 0.07, { seg: 18 }).tube(0.0205, 0.07, 'steel', 0.103, 0.19, { r2: 0.0225, seg: 20 }).tube(0.0232, 0.012, 'steel', 0.103, 0.229, { seg: 20 }).tube(0.0135, 0.02, 'steel', 0.103, -0.02, { r2: 0.0135, seg: 18 }).tube(0.018, 0.05, 'steel', 0.103, -0.055, { seg: 20 }).tube(0.0192, 0.012, 'rubber', 0.103, -0.082, { seg: 20 });
  g.tube(0.02, 0.002, 'lens', 0.103, 0.2335, { seg: 20 }).tube(0.0158, 0.002, 'lens', 0.103, -0.0875, { seg: 20 });
  g.tube(0.0088, 0.018, 'steel', 0.124, 0.07, { axis: 'y', seg: 14 }).tube(0.0094, 0.004, 'steelB', 0.134, 0.07, { axis: 'y', seg: 14 }).tube(0.0088, 0.016, 'steel', 0.103, 0.07, { axis: 'x', x: -0.02, seg: 14 }).tube(0.0094, 0.004, 'steelB', 0.103, 0.07, { axis: 'x', x: -0.029, seg: 14 });
  for (const z of [0.012, 0.128]) { g.tube(0.0162, 0.014, 'steelB', 0.103, z, { seg: 18 }); g.bar(z - 0.007, z + 0.007, 0.058, 0.092, 0.014, 'steelB', { ct: 0.001, cb: 0.001 }); g.pin(0.119, z, 0.0018, 0.03, 'bright'); }
  s.tube(0.0085, 0.09, 'bright', 0.05, -0.03, { seg: 14 }); s.tube(0.004, 0.045, 'bright', 0.036, -0.052, { axis: 'x', x: -0.026, seg: 8 }); { const kn = new THREE.SphereGeometry(0.0088, 14, 10); kn.translate(-0.049, 0.032, -0.052); s.geo('steel', kn); } // the bolt, its handle and knob
  const G = g.done(), S = s.done(); G.add(S); G.userData = { slide: S, throw: 0.075, slow: true, muzzle: V3(0, 0.048, 0.71), port: V3(-0.02, 0.055, 0.04) }; return G; }

export function makeGunModels(M = gunMaterials()) { return [pistol(M), revolver(M), smg(M), shotgun(M), rifle(M), hunter(M)]; }
