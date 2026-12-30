import { THREE, hash, clamp, damp } from './core.js';
import { standY } from './heli.js';

// Fire, smoke and explosions. Every billow is a card that faces the eye, but what is on it is worked out in the shader: ragged noise that
// rolls upwards, hot in the middle and cooling to soot at the edge, its colour the colour of something that hot, its smoke lit by the sun
// from one side. A burning vehicle flames from the engine first and then all over; when the tank goes it is thrown, and burns out where it lands.
const VERT = /* glsl */`
attribute vec4 iPos, iA, iB; varying vec2 vP; varying vec4 vA, vB; varying float vY; uniform float uTime;
void main() { vP = position.xy; vA = iA; vB = iB; float c = cos(iA.x), s = sin(iA.x); vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * iPos.w;
  vec4 mv = modelViewMatrix * vec4(iPos.xyz, 1.0); vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); mv.xy += q; vY = iPos.y + dot(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * q.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * q.y, vec3(0.0, 1.0, 0.0)) * 1.0; gl_Position = projectionMatrix * mv; }`;
const FRAG = /* glsl */`
varying vec2 vP; varying vec4 vA, vB; varying float vY; uniform sampler2D uN; uniform float uTime; uniform vec2 uSun; uniform float uLit;
void main() {
  float r = length(vP); if (r > 1.0) discard; float c = cos(-vA.x), s = sin(-vA.x);
  vec2 up = vec2(vP.x * cos(vA.x) - vP.y * sin(vA.x), vP.x * sin(vA.x) + vP.y * cos(vA.x)); // upright again: what burns rises
  vec2 q = up * 0.21 + vec2(vA.y, vA.y * 1.7); float t = uTime * (0.05 + 0.22 * clamp(vA.z, 0.0, 1.0));
  float n1 = texture2D(uN, q - vec2(0.0, t)).r, n2 = texture2D(uN, q * 1.9 + vec2(n1 * 0.16, -t * 2.1)).g, n = n1 * 0.62 + n2 * 0.38;
  float d = (1.0 - r) + (n - 0.55) * 1.35; float dens = smoothstep(0.1, 0.55, d) * smoothstep(1.0, 0.8, r) * smoothstep(vB.a - 0.05, vB.a + 0.45, vY); if (dens < 0.004) discard;
  float k = vA.z * (0.5 + d * 0.75 + (n2 - 0.5) * 1.5); float fire = smoothstep(0.24, 0.5, k);
  vec3 hot = mix(vec3(0.55, 0.045, 0.004), vec3(3.0, 0.62, 0.045), smoothstep(0.3, 0.66, k)); hot = mix(hot, vec3(6.0, 2.35, 0.42), smoothstep(0.66, 1.35, k)); hot = mix(hot, vec3(13.0, 9.5, 5.0), smoothstep(1.45, 2.1, k));
  float n3 = texture2D(uN, q - vec2(0.0, t) + uSun * 0.045).r, side = dot(up, uSun); float lit = clamp(0.5 + (n1 - n3) * 3.4 + side * 0.4 - (1.0 - r) * 0.12, 0.0, 1.5);
  vec3 smoke = vB.rgb * (vec3(0.42, 0.47, 0.55) + vec3(1.75, 1.5, 1.2) * lit * uLit);
  float a = dens * vA.w; vec3 col = mix(smoke, hot, fire) * a; gl_FragColor = vec4(col, a * mix(1.0, 0.5, fire));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function noiseTexture() { const S = 128, d = new Uint8Array(S * S * 4), lay = (cell, seed) => { const g = S / cell, v = new Float32Array(g * g).map((_, i) => hash(i * 7 + seed)); return (x, y) => { const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy); let u = fx - ix, w = fy - iy; u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w); const at = (i, j) => v[((j + g) % g) * g + ((i + g) % g)]; return (at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - w) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * w; }; };
  const A = [[32, 0.45], [16, 0.27], [8, 0.17], [4, 0.11]].map(([c, k], i) => [lay(c, i * 991 + 3), k]), B = [[16, 0.42], [8, 0.3], [4, 0.18], [2, 0.1]].map(([c, k], i) => [lay(c, i * 773 + 91), k]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let a = 0, b = 0; for (const [f, k] of A) a += f(x, y) * k; for (const [f, k] of B) b += Math.abs(f(x, y) * 2 - 1) * k; const o = (y * S + x) * 4; d[o] = clamp((a - 0.5) * 1.75 + 0.5, 0, 1) * 255; d[o + 1] = clamp((0.42 - b) * 1.7 + 0.45, 0, 1) * 255; d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }

const SOOT = [0.022, 0.021, 0.02], GREY = [0.085, 0.082, 0.08], DUST = [0.36, 0.31, 0.25], PALE = [0.42, 0.42, 0.42];
export function makeBlast({ scene, W, sunDir, small }) {
  const CAP = small ? 200 : 420, ps = []; let sd = 5, warm = 3; const rnd = () => hash(sd++), rs = () => rnd() * 2 - 1;
  const g = new THREE.InstancedBufferGeometry(); { const pl = new THREE.PlaneGeometry(2, 2); g.index = pl.index; g.setAttribute('position', pl.attributes.position); } const att = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }, aP = att('iPos'), aA = att('iA'), aB = att('iB');
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uN: { value: noiseTexture() }, uTime: { value: 0 }, uSun: { value: new THREE.Vector2(0.5, 0.7) }, uLit: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'fire'; mesh.frustumCulled = false; mesh.renderOrder = 6; g.instanceCount = 0; scene.add(mesh);
  // what a fire leaves on the road
  const sc = document.createElement('canvas'); sc.width = sc.height = 256; { const c = sc.getContext('2d'); c.translate(128, 128); const gr = c.createRadialGradient(0, 0, 10, 0, 0, 118); gr.addColorStop(0, 'rgba(6,5,5,0.94)'); gr.addColorStop(0.45, 'rgba(9,8,7,0.8)'); gr.addColorStop(1, 'rgba(14,12,10,0)'); c.fillStyle = gr; c.fillRect(-128, -128, 256, 256); for (let i = 0; i < 90; i++) { const a = hash(i) * 6.283, l = 60 + hash(i + 200) * 66, w = 0.02 + hash(i + 400) * 0.06; c.fillStyle = 'rgba(8,7,6,' + (0.1 + hash(i + 600) * 0.3) + ')'; c.beginPath(); c.moveTo(Math.cos(a - w * 2) * 20, Math.sin(a - w * 2) * 20); c.lineTo(Math.cos(a) * l, Math.sin(a) * l); c.lineTo(Math.cos(a + w * 2) * 20, Math.sin(a + w * 2) * 20); c.fill(); } }
  const SM = 14, scT = new THREE.CanvasTexture(sc); scT.colorSpace = THREE.SRGBColorSpace; scT.anisotropy = 4; const scorch = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: scT, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), SM); scorch.count = 0; scorch.frustumCulled = false; scorch.receiveShadow = true; scorch.renderOrder = 1; scene.add(scorch); let nS = 0, sx0 = 0, sz0 = 0;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), R = new THREE.Vector3();
  function scorchAt(x, y, z, size) { if (!nS || Math.hypot(x - sx0, z - sz0) > 500) { sx0 = Math.round(x); sz0 = Math.round(z); scorch.position.set(sx0, 0, sz0); nS = 0; } Q.setFromAxisAngle(UP, rnd() * 6.28); M.compose(P.set(x - sx0, y + 0.012, z - sz0), Q, S.set(size, 1, size * (0.8 + rnd() * 0.3))); scorch.setMatrixAt(nS++ % SM, M); scorch.count = Math.min(SM, nS); scorch.instanceMatrix.needsUpdate = true; }
  // one billow. heat: 0 soot, 1 flame, 1.5 white hot; cool: the part of its life after which it no longer glows
  const add = (o) => { if (ps.length >= CAP) { let w = 0, b = -1; for (let i = 0; i < ps.length; i++) { const u = ps[i].t / ps[i].life; if (u > b) { b = u; w = i; } } ps[w] = ps[ps.length - 1]; ps.pop(); } ps.push({ t: 0, vx: 0, vy: 0, vz: 0, s0: 0.4, s1: 1.4, life: 1, heat: 1, cool: 0.6, a: 1, col: SOOT, lift: 0, drag: 1, fall: 0, floor: -99, r: rnd() * 6.283, w: rs() * 0.7, sd: rnd() * 9, ...o }); };
  const fires = [], chunks = [], wind = [0.9, 0.35], api = { group: mesh, events: [], fires, shake: 0, count: () => ps.length, add, smoke: null };
  // a little smoke from under a bonnet
  api.smoke = (x, y, z, k = 1, dark = 0) => add({ x: x + rs() * 0.25, y, z: z + rs() * 0.25, vx: wind[0] * 0.4 + rs() * 0.2, vy: 1 + rnd() * 0.6, vz: wind[1] * 0.4 + rs() * 0.2, s0: 0.22, s1: 1.1 + rnd() * 0.7, life: 2 + rnd() * 1.4, heat: 0, a: 0.34 * k, col: dark ? GREY : PALE, drag: 0.35 });
  // the big one. k: its size (1: a car)
  api.burst = (x, y, z, k = 1, floor = y) => { const n = small ? 0.6 : 1, N = (q) => Math.round(q * n);
    add({ x, y: y + 1.2 * k, z, s0: 3.6 * k, s1: 5.4 * k, life: 0.13, heat: 2.3, cool: 9, a: 1, floor });
    for (let i = 0; i < N(26); i++) { const a = rnd() * 6.283, e = rnd() * 1.35, sp = (5 + rnd() * 9) * k; add({ x: x + rs() * 0.7 * k, y: y + (0.5 + rnd() * 0.8) * k, z: z + rs() * 0.7 * k, vx: Math.cos(a) * Math.cos(e) * sp, vz: Math.sin(a) * Math.cos(e) * sp, vy: Math.sin(e) * sp * 0.9 + 1.5, s0: 0.7 * k, s1: (2 + rnd() * 1.5) * k, life: 0.75 + rnd() * 0.8, heat: 1.1 + rnd() * 0.35, cool: 0.62, drag: 3.6, lift: 2.4, floor }); }
    for (let i = 0; i < N(20); i++) { const a = rnd() * 6.283, sp = rnd() * 3 * k; add({ t: -0.1 - rnd() * 0.55, x: x + rs() * k, y: y + (0.8 + rnd() * 1.4) * k, z: z + rs() * k, vx: Math.cos(a) * sp + wind[0], vz: Math.sin(a) * sp + wind[1], vy: (2.6 + rnd() * 3.6) * k, s0: 1.2 * k, s1: (3.6 + rnd() * 2.6) * k, life: 3.6 + rnd() * 3.4, heat: 1.05, cool: 0.16 + rnd() * 0.1, col: i % 3 ? SOOT : GREY, a: 0.86, drag: 0.55, lift: 0.5, floor }); }
    for (let i = 0; i < N(18); i++) { const a = (i / N(18)) * 6.283 + rs() * 0.2, sp = (9 + rnd() * 5) * k; add({ x: x + Math.cos(a) * k, y: y + 0.3, z: z + Math.sin(a) * k, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 0.4 + rnd() * 0.5, s0: 0.5 * k, s1: (2 + rnd()) * k, life: 1.3 + rnd() * 1.1, heat: 0, col: DUST, a: 0.42, drag: 2.7, floor }); }
    for (let i = 0; i < N(34); i++) { const a = rnd() * 6.283, sp = 4 + rnd() * 11; add({ x, y: y + 1, z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 4 + rnd() * 9, s0: 0.05 + rnd() * 0.05, s1: 0.02, life: 0.9 + rnd() * 1.3, heat: 1.9, cool: 1.3, fall: 9.8, drag: 0.4, floor: -99, g: floor }); }
    for (let i = 0; i < (small ? 3 : 7); i++) { const a = rnd() * 6.283, sp = 6 + rnd() * 8; chunks.push({ x, y: y + 1, z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 7 + rnd() * 6, t: 0, g: floor, e: 0 }); }
    if (W.debris) { W.debris.shards(x, y + 1, z, 0, 0, 46); for (let i = 0; i < 26; i++) { const a = rnd() * 6.283, sp = 5 + rnd() * 9; W.debris.shards(x, y + 1 + rnd(), z, Math.cos(a) * sp, Math.sin(a) * sp, 1, [0.02, 0.02, 0.02], 0.05 + rnd() * 0.13); } }
    scorchAt(x, floor, z, 5.6 * k); };
  // ---------- damage: what the explosion does to everything round it ----------
  // by: true when the player had a hand in it
  api.explode = (x, y, z, k = 1, by = true, skip = null) => { const floor = Math.max(0, standY(W, x, z, y + 0.5)); api.burst(x, y, z, k, floor); const rad = 8.5 * k, B = W.bike, d = Math.hypot(B.x - x, B.z - z, (B.y || 0) - y);
    api.shake = Math.max(api.shake, clamp(1.7 - d / 34, 0, 1.6)); api.events.push({ t: 'boom', x, z, k, d }); let dead = 0;
    if (W.people && W.people.burst) dead = W.people.burst(x, z, y, rad); if (W.traffic && W.traffic.blast) W.traffic.blast(x, y, z, rad, skip, by); if (W.clutter && W.clutter.blast) W.clutter.blast(x, y, z, rad * 0.75); if (W.dogs && W.dogs.blast) W.dogs.blast(x, y, z, rad);
    if (W.people && W.people.alarm) W.people.alarm(x, z, 95); if (W.traffic && W.traffic.alarm) W.traffic.alarm(x, z, 110); if (W.life && d < rad * 1.15 && skip !== 'me') W.life.hurt(125 * (1 - d / (rad * 1.15)) + 6, x, z, 'blast', d < rad * 0.6 ? 1 : 0);
    if (by && W.police) { W.police.crime('blast', x, z); for (let i = 0; i < dead; i++) W.police.crime('kill', x, z); } };
  // ---------- vehicles on fire ----------
  // o: anything with x, z, a (and y, fall or body). It burns for a few seconds, then the tank goes: boom(o) must give what is left of it.
  api.ignite = (o, boom, wait = 4.5 + rnd() * 3.5, by = true) => { if (!o || o.fire || o.burnt) return false; const f = { o, boom, t: 0, wait, e: 0, s: 0, by, done: false }; o.fire = f; fires.push(f); api.events.push({ t: 'fire', x: o.x, z: o.z }); return true; };
  api.out = (o) => { const i = fires.findIndex((f) => f.o === o); if (i >= 0) fires.splice(i, 1); if (o) o.fire = null; };
  api.clear = () => { for (const f of fires) f.o.fire = null; fires.length = 0; ps.length = 0; chunks.length = 0; api.shake = 0; };
  const place = (o) => { const b = o.body, f = o.fall; return b ? [b.p.x, b.p.y - b.hh * 0.6, b.p.z, b.a] : f ? [f.x, (f.y || 0) + 0.2, f.z, f.a] : [o.x, o.y || 0, o.z, o.a]; };
  function burn(f, dt, eye) { const o = f.o; f.t += dt; const [x, y, z, a] = place(o), dd = Math.hypot(x - eye.x, z - eye.z); if (dd > 260 || (o.gone && o.gone())) { o.fire = null; return false; }
    const hl = o.hl || o.halfL || 1.8, hw = o.hw || o.halfW || 0.8, sh = Math.sin(a), ch = Math.cos(a), two = hw < 0.5, h = two ? 0.6 : Math.min(1.5, hl * 0.45);
    if (!f.done && f.boom && f.t > f.wait) { f.done = true; f.t = 0; const w = f.boom(o); if (!w) { o.fire = null; return false; } if (w !== o) { o.fire = null; f.o = w; w.fire = f; } w.burnt = 1; f.life = two ? 14 : 26; api.explode(x, y + 0.2, z, two ? 0.62 : clamp(hl / 2, 0.85, 1.6), f.by, w); return true; }
    const grow = f.done ? clamp(1.15 - f.t / f.life, 0, 1) : clamp(0.25 + f.t / f.wait, 0, 1), far = dd > 110 ? 0.4 : 1;
    f.x = x; f.z = z; f.g = grow; /* for the sound of it */ if (f.done && f.t > f.life + 40) { o.fire = null; return false; }
    f.e += dt * far * (small ? 0.6 : 1) * (two ? 10 : 24) * grow * (grow > 0.02 ? 1 : 0); while (f.e > 1) { f.e -= 1; const all = f.done || f.t > f.wait * 0.55, l = all ? rs() * hl * 0.8 : hl * (0.45 + rnd() * 0.45), w = rs() * hw * 0.75, s = 0.55 + grow * 0.55; add({ x: x + sh * l + ch * w, y: y + h * (f.done && rnd() < 0.3 ? 0.2 : 0.75 + rnd() * 0.25), z: z + ch * l - sh * w, vx: wind[0] * 0.5 + rs() * 0.3, vy: 1.3 + rnd() * 1.5, vz: wind[1] * 0.5 + rs() * 0.3, s0: 0.3 * s, s1: (0.75 + rnd() * 0.55) * s, life: 0.45 + rnd() * 0.45, heat: 0.95 + rnd() * 0.3, cool: 1, a: 0.95, drag: 0.3, lift: 1.6 }); if (rnd() < 0.18) add({ x: x + sh * l, y: y + h, z: z + ch * l, vx: wind[0] + rs(), vy: 2.5 + rnd() * 2, vz: wind[1] + rs(), s0: 0.025, s1: 0.012, life: 0.9 + rnd(), heat: 1.7, cool: 1.4, lift: 0.8, drag: 0.6 }); }
    f.s += dt * far * (small ? 0.6 : 1) * (f.done ? (grow > 0.02 ? 5.5 : 2.2) : 2 + grow * 5); while (f.s > 1) { f.s -= 1; const l = rs() * hl * 0.5, hotB = grow > 0.3; add({ x: x + sh * l, y: y + h + 0.5, z: z + ch * l, vx: wind[0] * 0.8 + rs() * 0.4, vy: 1.9 + rnd() * 1.4 + grow, vz: wind[1] * 0.8 + rs() * 0.4, s0: 0.5, s1: (2 + rnd() * 1.7) * (two ? 0.6 : 1), life: 3.4 + rnd() * 2.6, heat: hotB ? 0.5 : 0, cool: 0.08, a: f.done && grow <= 0.02 ? 0.35 * clamp(1 - (f.t - f.life) / 40, 0, 1) : 0.72, col: grow > 0.02 ? SOOT : GREY, drag: 0.25, lift: 0.25 }); }
    // whoever stands in it burns
    if (W.life && grow > 0.3 && Math.hypot(W.bike.x - x, W.bike.z - z) < hl * 0.6 + 0.7 && W.bike.ride && W.bike.ride.foot && Math.abs(W.bike.y - y) < 1.5) W.life.hurt(14 * dt, x, z, 'fire');
    return true; }
  // ---------- each frame ----------
  api.update = (dt, cam) => { mat.uniforms.uTime.value += dt; const eye = cam.position; api.shake = Math.max(0, api.shake - dt * (0.9 + api.shake * 1.6));
    for (let i = fires.length - 1; i >= 0; i--) if (!burn(fires[i], dt, eye)) fires.splice(i, 1);
    for (let i = chunks.length - 1; i >= 0; i--) { const c = chunks[i]; c.t += dt; c.vy -= 9.8 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; if (c.y < c.g || c.t > 3) { chunks.splice(i, 1); continue; } c.e += dt * 26; while (c.e > 1) { c.e -= 1; add({ x: c.x, y: c.y, z: c.z, vx: c.vx * 0.12, vy: 0.5, vz: c.vz * 0.12, s0: 0.16, s1: 0.75, life: 0.9 + rnd() * 0.8, heat: 1.15, cool: 0.22, a: 0.6, col: GREY, drag: 1 }); } }
    if (!ps.length && warm <= 0) { g.instanceCount = 0; return; } const ox = Math.round(eye.x / 32) * 32, oz = Math.round(eye.z / 32) * 32; mesh.position.set(ox, 0, oz); if (warm > 0) { warm--; } // drawn once, unseen, at the start: the graphics card has it ready when it is needed
    if (sunDir) { V.copy(sunDir).transformDirection(cam.matrixWorldInverse); mat.uniforms.uSun.value.set(V.x, V.y).normalize(); }
    cam.getWorldDirection(R); for (let i = ps.length - 1; i >= 0; i--) { const p = ps[i]; p.t += dt; if (p.t > p.life) { ps[i] = ps[ps.length - 1]; ps.pop(); continue; } if (p.t < 0) { p.z0 = -1e9; continue; } const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k + (p.lift - p.fall) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.g !== undefined && p.y < p.g + 0.02) { p.y = p.g + 0.02; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; } p.z0 = (p.x - eye.x) * R.x + (p.y - eye.y) * R.y + (p.z - eye.z) * R.z; }
    ps.sort((a, b) => b.z0 - a.z0); let n = 0; for (const p of ps) { if (p.t < 0 || p.z0 < -8) continue; const u = p.t / p.life, s = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) ** 2.2), h = p.heat * Math.max(0, 1 - u / p.cool), o = n * 4, near = clamp((p.z0 - 0.4 - s * 0.35) / Math.max(0.8, s * 1.3), 0, 1); /* it thins out as the eye goes into it */
      aP.array[o] = p.x - ox; aP.array[o + 1] = p.y; aP.array[o + 2] = p.z - oz; aP.array[o + 3] = s; aA.array[o] = p.r + p.w * p.t; aA.array[o + 1] = p.sd; aA.array[o + 2] = h; aA.array[o + 3] = p.a * near * Math.min(1, u * 14 + 0.2) * (h > 0.4 ? Math.min(1, (1 - u) * 4) : (1 - u) ** 1.25); aB.array[o] = p.col[0]; aB.array[o + 1] = p.col[1]; aB.array[o + 2] = p.col[2]; aB.array[o + 3] = p.floor; n++; }
    if (!n) { aP.array.set([0, -500, 0, 0.001]); aA.array.fill(0, 0, 4); n = 1; } g.instanceCount = n; for (const a of [aP, aA, aB]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } };
  // the picture shakes: put onto the camera after it has been placed
  let sh = 0; api.quake = (cam, dt) => { sh += dt * 31; const k = api.shake * api.shake * 0.045 + api.shake * 0.012; if (k < 0.0005) return; cam.rotateX(Math.sin(sh * 1.3) * k); cam.rotateY(Math.sin(sh * 1.71 + 2) * k); cam.rotateZ(Math.sin(sh * 0.93 + 4) * k * 0.7); };
  return api;
}
