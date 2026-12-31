import { THREE, clamp, damp } from './core.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { makeGroundMaterials, surface, setAniso } from './materials.js';
import { Roads } from './roads.js';
import { makeGroundStore } from './ground.js';
import { makeFacadeTextures, makeFacadeMaterial } from './facades.js';
import { makePost } from './post.js';
import { PHONE } from './device.js';
import { TUNE, first } from './quality.js';
import { early } from './early.js';
import { splitShadows } from './shadows.js';
import { warm, makeFeeder } from './warm.js';

const Q = new URLSearchParams(location.search);
const canvas = document.getElementById('view');
// no 3D here (an old browser, or it is switched off): say so instead of a page that never gets ready
{ const c = document.createElement('canvas'); let ok = null; try { ok = c.getContext('webgl2'); } catch (e) { /* none */ } if (!ok) { document.getElementById('go').textContent = 'This browser cannot show 3D'; document.getElementById('coverSub').textContent = 'The ride needs WebGL 2. Try a newer Chrome, Edge, Firefox or Safari, and check that hardware acceleration is switched on in its settings.'; throw new Error('no WebGL 2'); } const x = ok.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.get('ao') === '0', /* otherwise the smoothing is done in post.js's own buffer */ powerPreference: 'high-performance' });
const DPR = Math.min(window.devicePixelRatio || 1, Q.has('dpr') ? +Q.get('dpr') : 1.5);
renderer.setPixelRatio(DPR); renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace; { const tm = Q.get('tm') || 'aces'; /* a film curve: deep shade, highlights that roll off, colour that thins as it brightens. The neutral curve kept every colour pure, which is what a drawing looks like */ renderer.toneMapping = tm === 'aces' ? THREE.ACESFilmicToneMapping : tm === 'agx' ? THREE.AgXToneMapping : THREE.NeutralToneMapping; renderer.toneMappingExposure = +(Q.get('exp') || (tm === 'aces' ? 0.95 : tm === 'agx' ? 1.25 : 0.98)); }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
const LIGHT = PHONE || first(renderer, Q)[1] === 'low'; early(LIGHT);
// the graphics card gave up (too little memory, or the computer slept): the next visit is a lighter one
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (document.getElementById('lost')) return; if (state.graphics) state.graphics.drop(); const n = document.createElement('div'); n.id = 'lost'; const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Load the ride again'; b.addEventListener('click', () => location.reload()); n.append('The graphics card stopped drawing.', b); document.body.append(n); });

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.08, 6000);
const HAZE = new THREE.Color(0xb9c6d2);
scene.fog = new THREE.FogExp2(HAZE, 0.0005);
scene.background = HAZE;

// map chunks that are switched off do not need their transforms walked every frame (there are thousands of them)
const baseUMW = THREE.Object3D.prototype.updateMatrixWorld; function skipHidden(force) { if (this.visible) baseUMW.call(this, force); }
// a pale veil over the sky photo: Bengaluru's sky is milky near the horizon, not deep blue
const skyHaze = new THREE.Mesh(new THREE.SphereGeometry(5200, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, uniforms: { uCol: { value: new THREE.Color(0xcfdcec) }, uA: { value: new THREE.Vector2(0.1, 0.0) } },
  vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec3 vDir; uniform vec3 uCol; uniform vec2 uA; void main() { float h = clamp(vDir.y, 0.0, 1.0); float a = mix(uA.x, uA.y, smoothstep(0.0, 0.55, h)); gl_FragColor = vec4(uCol * 1.3, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
skyHaze.frustumCulled = false; skyHaze.renderOrder = -10; scene.add(skyHaze);
const sun = new THREE.DirectionalLight(0xffdfb6, 6.8);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.06;
const SH = 88; Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 10, far: 900 }); sun.shadow.camera.updateProjectionMatrix();
scene.add(sun, sun.target);
const sunDir = new THREE.Vector3(0.45, 0.72, 0.35).normalize();

const state = { mode: 'intro', t: 0, world: null, chunks: [], view: 1500 };
const shadows = splitShadows({ scene, renderer, sun, sunDir, state }); state.shadows = shadows;
window.__ride = { scene, camera, renderer, state, THREE, sun, skyHaze };

const go = document.getElementById('go');
const say = (t) => { if (go.textContent !== t) marks.push([t, Math.round(performance.now())]); go.textContent = t; }, marks = window.__ride.marks = []; // what the opening was doing, and when it began it
const tick = () => new Promise((r) => setTimeout(r, 0));

async function loadSky() {
  const tex = await new HDRLoader().loadAsync('/sky/sky_2k.hdr'); tex.mapping = THREE.EquirectangularReflectionMapping;
  // find the sun in the picture so the light and the shadows agree with the sky
  const d = tex.image.data, w = tex.image.width, h = tex.image.height; let best = -1, bx = 0, by = 0; const half = tex.type === THREE.HalfFloatType;
  for (let y = 0; y < h / 2; y += 2) for (let x = 0; x < w; x += 2) { const i = (y * w + x) * 4; const v = half ? THREE.DataUtils.fromHalfFloat(d[i]) + THREE.DataUtils.fromHalfFloat(d[i + 1]) : d[i] + d[i + 1]; if (v > best) { best = v; bx = x; by = y; } }
  const u = (bx + 0.5) / w, v = (by + 0.5) / h; const phi = (u - 0.5) * Math.PI * 2, theta = v * Math.PI; // equirect: u=0.5 looks down -z? three maps u = atan2(z, x)/2pi + 0.5
  const dir = new THREE.Vector3(Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)); if (!tex.flipY) dir.y = Math.cos(theta);
  { let r = 0, g = 0, b = 0, n = 0; const yy = Math.floor(h * 0.485); for (let x = 0; x < w; x += 8) { const i = (yy * w + x) * 4; const f = (k) => (half ? THREE.DataUtils.fromHalfFloat(d[i + k]) : d[i + k]); r += Math.min(f(0), 4); g += Math.min(f(1), 4); b += Math.min(f(2), 4); n++; } HAZE.setRGB((r / n) * 0.9, (g / n) * 0.9, (b / n) * 0.9); scene.fog.color.copy(HAZE); window.__ride.haze = HAZE; }
  sunDir.copy(dir).normalize(); if (sunDir.y < 0.25) { sunDir.y = 0.45; sunDir.normalize(); }
  scene.background = tex; scene.environment = tex; scene.backgroundIntensity = 0.74; scene.environmentIntensity = 0.5; /* a deep blue sky and a hard sun: shade that is really dark next to walls that are really lit */ import('./vehicles.js').then((m) => m.setVehicleEnvironment(tex)); // sky fill kept well under the sun, so shade reads as shade
  window.__ride.sunDir = sunDir;
}

// The city comes in tiles (src/tiles.js). Here only the small index is read: where the tiles are, the names of the areas,
// the metro. The streets, buildings and the rest arrive tile by tile once world2 has set up the things that build them.
async function boot() {
  const t0 = performance.now(); say('Loading the map…'); const index = await (await fetch('/data/index.json')).json(); await tick();
  const [,] = await Promise.all([loadSky()]);
  const meta = index.meta, city = { meta, named: index.named || [], suburbs: index.suburbs || [], metro: index.metro || { lines: [], stations: [] }, extra: index.extra || [], landmarks: [], places: [] };
  const roads = new Roads(); const gm = makeGroundMaterials(); const store = makeGroundStore(meta), ground = { onRoad: store.onRoad, inWater: store.inWater, store };
  // far ground, so the horizon is not empty beyond the mapped area
  const far = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6f7468 })); far.position.y = -1.5; scene.add(far); state.farPlane = far;
  const ftex = makeFacadeTextures(Q.has('lowtex') || LIGHT ? 512 : 1024, Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const wallMat = makeFacadeMaterial(ftex); const roofMat = surface('concrete016', { size: 5, macroAmt: 0.4 }); roofMat.vertexColors = true;
  state.world = { city, roads, ground, index }; window.__ride.world = state.world; window.__ride.bootT0 = t0;
  const more = await import('./world2.js');
  await more.extend({ scene, camera, renderer, state, city, index, roads, ground, mats: { gm, wallMat, roofMat }, say, tick, sun, sunDir, Q, canvas });
  say('Almost ready…'); await tick(); if (Q.get('warm') !== '0') await warm({ renderer, scene, camera, post, light: PHONE });
  say('Play'); go.disabled = false; state.ready = true; window.__ride.bootMs = Math.round(performance.now() - t0);
}

// plain fly-about camera for looking at the city while it is being built (?fly)
const fly = { x: 0, y: 260, z: 520, yaw: 0, pitch: -0.5, keys: {} };
addEventListener('keydown', (e) => { fly.keys[e.code] = true; }); addEventListener('keyup', (e) => { fly.keys[e.code] = false; });
window.__ride.fly = fly;

const post = Q.get('ao') === '0' ? null : makePost(renderer, scene, camera, { sunDir, haze: HAZE }); window.__ride.post = post;
const feeder = makeFeeder(PHONE ? 8e5 : 1.5e6); window.__ride.feeder = feeder;
// When a computer cannot keep up, the city is drawn a little smaller and enlarged again (the writing on the screen stays sharp); with time to
// spare it goes back up. Some screens only show 30 pictures a second whatever is drawn (a laptop saving its battery): if drawing smaller has
// not made it any quicker, the full picture comes back and stays for a while.
// Smaller steps first; if two of them are not enough, less is drawn (quality.js) and the picture gets its sharpness back.
const STEPS = [1, 0.85, 0.72, 0.6]; let level = 0, avg = 16, slow = 0, calm = 0, patience = 6, settle = 2, before = 0, up = 99, hold = 0, rest = 60, busy = 5; state.quality = () => STEPS[level];
function pace(ms, dt) {
  if (!post || Q.has('fixed') || document.hidden || ms > 250) return; avg += (Math.min(ms, 90) - avg) * 0.06; if (state.mode !== 'ride') { settle = 2; return; }
  up += dt; if (hold > 0) { hold -= dt; return; } if (settle > 0) { settle -= dt; return; } const to = (l) => { level = l; post.setScale(STEPS[l]); settle = 1.5; slow = calm = 0; }, less = () => { if (!state.graphics || !state.graphics.drop()) return false; before = avg; to(Math.min(level, 1)); settle = 3; return true; };
  if (avg > 23) { calm = 0; slow += dt; if (slow < 1) return;
    if (level < 2) { if (!level) before = avg; if (up < 5) patience = Math.min(120, patience * 3); up = 99; to(level + 1); }
    else if (avg > before * 0.9 && busy < 12) { to(0); hold = rest; rest = Math.min(900, rest * 3); } /* the screen's own limit: drawing less is no help */
    else if (less()) return; else if (level < STEPS.length - 1) to(level + 1); }
  else { slow = 0; if (avg < 18.2) { calm += dt; if (level && calm > patience) { to(level - 1); up = 0; } } else calm = Math.max(0, calm - dt); } }
// The time between two pictures is taken from the screen's own clock and rounded to its beat: measured by the program it comes out a little
// long or short each time, and a ride that moves by that trembles although every picture is on time.
let last = 0, owe = 0, beat = 1000 / 60, beatN = 0; const gaps = [];
function even(d) { if (d > 4 && d < 60) { gaps.push(d); if (gaps.length > 90) gaps.shift(); if (++beatN % 30 === 0 && gaps.length > 40) beat = gaps.slice().sort((p, q) => p - q)[Math.floor(gaps.length * 0.25)]; }
  const n = Math.max(1, Math.round(d / beat)), to = n * beat; if (n > 6 || Math.abs(d - to) > beat * 0.35) return d; owe = Math.max(-beat, Math.min(beat, owe + d - to)); const back = owe * 0.05; owe -= back; return to + back; }
function frame(now) { requestAnimationFrame(frame); const d = last ? Math.max(0, now - last) : 16; last = now; pace(d, d / 1000); const t0 = performance.now(); tickOnce(Math.min(0.07, even(d) / 1000)); busy += (performance.now() - t0 - busy) * 0.06; }
renderer.info.autoReset = false;
function tickOnce(dt) {
  renderer.info.reset(); state.t += dt;
  if (state.onFrame) state.onFrame(dt);
  if (state.update) state.update(dt);
  else {
    const k = fly.keys, sp = (k.ShiftLeft ? 240 : 60) * dt; if (k.KeyW) { fly.x += Math.sin(fly.yaw) * sp; fly.z -= Math.cos(fly.yaw) * sp; } if (k.KeyS) { fly.x -= Math.sin(fly.yaw) * sp; fly.z += Math.cos(fly.yaw) * sp; } if (k.KeyA) fly.yaw -= dt * 1.4; if (k.KeyD) fly.yaw += dt * 1.4; if (k.KeyQ) fly.y -= sp; if (k.KeyE) fly.y += sp; if (k.ArrowUp) fly.pitch += dt; if (k.ArrowDown) fly.pitch -= dt;
    camera.position.set(fly.x, fly.y, fly.z); camera.rotation.set(fly.pitch, -fly.yaw, 0, 'YXZ');
  }
  skyHaze.position.copy(camera.position); if (state.farPlane) { state.farPlane.position.x = camera.position.x; state.farPlane.position.z = camera.position.z; }
  { const hy = Math.min(1, Math.max(0, (camera.position.y - 15) / 250)); const f0 = state.fog0 ?? 0.00026; scene.fog.density = f0 + (Math.min(f0, 0.0002) - f0) * hy; /* clear air: the far city stays sharp, only the horizon pales */ }
  // shadow box follows the eye
  const c = camera.position; shadows.update(camera, dt);
  // show only chunks near enough to matter
  const view = state.view; for (const g of state.chunks) { if (!g.userData.lazyM) { g.userData.lazyM = 1; if (!Object.hasOwn(g, 'updateMatrixWorld')) g.updateMatrixWorld = skipHidden; /* the trees have one of their own: it picks the ones near by to be drawn in full */ } const d = Math.hypot(g.userData.x - c.x, g.userData.z - c.z); g.visible = d < (g.isLOD ? g.userData.range * TUNE.parts : g.userData.range ? (g.userData.range < 1e5 ? Math.min(g.userData.range, view) : g.userData.range) : view) && d >= (g.userData.minRange || 0); }
  feeder.before(state.chunks, state.mode !== 'ride'); if (post) post.render(); else renderer.render(scene, camera); feeder.after();
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); if (post) post.setSize(); });
window.__ride.step = (n = 1, dt = 1 / 30) => { for (let i = 0; i < n; i++) tickOnce(dt); };
boot().catch((e) => { console.error(e); say('Could not load: ' + e.message); });
requestAnimationFrame(frame);
