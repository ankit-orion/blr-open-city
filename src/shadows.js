import { THREE } from './core.js';

// Shadows in two pictures. The houses, bridges and everything else that stands still go into one that is only drawn again when the ride
// has moved on some metres; what moves (people, vehicles, the leaves of the trees) goes into a second, finer one every frame. To the
// materials the second is a light of its own that only lends its shadow to the first: the pieces of three.js that add up the lights are
// changed here, before any material is made, so that the sun is counted once and both shadows fall on it.
{ const C = THREE.ShaderChunk, k = 'lights_fragment_begin', s = C[k], a = s.indexOf('for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {'), b = s.indexOf('#pragma unroll_loop_end', a), open = s.indexOf('{', a) + 1, close = s.lastIndexOf('}', b); let body = s.slice(open, close);
  const at = body.indexOf('#endif'), second = `
		#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] ) : 1.0;
		#endif
`; if (a < 0 || at < 0) console.warn('shadows: the lights piece of three.js has changed'); else { body = body.slice(0, at + 6) + second + body.slice(at + 6); C[k] = s.slice(0, open) + '\n		#if ( UNROLLED_LOOP_INDEX == 0 )\n' + body + '\n		#endif\n	' + s.slice(close); } }

const STEP = 9, NEAR = 62; // metres gone before the still shadows are drawn again; half the width of the moving ones
export function splitShadows({ scene, renderer, sun, sunDir, state }) {
  const move = new THREE.DirectionalLight(0xffffff, 0.0001); move.castShadow = true; move.shadow.mapSize.set(3072, 3072); move.shadow.bias = -0.0002; move.shadow.normalBias = 0.05; scene.add(move, move.target);
  const right = new THREE.Vector3(), up = new THREE.Vector3(), want = new THREE.Vector3(), last = new THREE.Vector3(1e9, 0, 0); let lastHalf = 0, sig = '', age = 0, due = true; const info = { still: 0, moving: 0 };
  // puts a light over (x, z), in whole steps of its picture's own grain so that the edges of the shadows do not crawl
  const over = (L, x, z, dist) => { const g = (L.shadow.camera.right * 2) / L.shadow.mapSize.x; right.set(sunDir.z, 0, -sunDir.x).normalize(); up.crossVectors(sunDir, right); want.set(x, 0, z); const r = want.dot(right), u = want.dot(up); want.addScaledVector(right, Math.round(r / g) * g - r).addScaledVector(up, Math.round(u / g) * g - u); L.target.position.copy(want); L.position.copy(want).addScaledVector(sunDir, dist); L.updateMatrixWorld(); L.target.updateMatrixWorld(); };
  const box = (L, half) => { const c = L.shadow.camera; if (c.right === half) return; c.left = c.bottom = -half; c.right = c.top = half; c.near = 10; c.far = 1400; L.shadow.bias = half > 200 ? -0.0008 : -0.0002; L.shadow.normalBias = half > 200 ? 0.6 : 0.05; c.updateProjectionMatrix(); };
  function update(camera, dt) {
    const c = camera.position, e = camera.matrixWorld.elements, half = sun.shadow.camera.right, fl = Math.hypot(e[8], e[10]) || 1, fx = -e[8] / fl, fz = -e[10] / fl, fixed = sun.userData.cx !== undefined, near = half < 140, ah = near ? half * 0.42 : 0, x = fixed ? sun.userData.cx : c.x + fx * ah, z = fixed ? sun.userData.cz : c.z + fz * ah, dist = sun.userData.dist || 400;
    age += dt; let n = 0; for (const g of state.chunks) if (g.visible) n += 1 + (g.id % 97) * 0.001; const s = state.chunks.length + ':' + n.toFixed(3);
    if (Math.hypot(x - last.x, z - last.z) > (near ? STEP : half * 0.03) || half !== lastHalf || (s !== sig && age > 0.3) || age > 4) { last.set(x, 0, z); lastHalf = half; sig = s; age = 0; due = true; over(sun, x, z, dist); }
    box(move, near ? NEAR : Math.min(half, 420)); const am = near ? NEAR * 0.42 : 0; over(move, fixed ? x : c.x + fx * am, fixed ? z : c.z + fz * am, 600); }
  let listOf = null, listN = -1, stillSet = null; const base = renderer.shadowMap.render, off = [], isStill = (g) => g.name !== 'trees' && !g.userData.moving;
  renderer.shadowMap.render = function (lights, sc, camera) {
    if (sc !== scene || !lights.includes(move)) return base.call(this, lights, sc, camera); if (listOf !== state.chunks || listN !== state.chunks.length) { listOf = state.chunks; listN = listOf.length; stillSet = new Set(listOf.filter(isStill)); } const chunks = stillSet, hide = (still) => { for (const o of scene.children) { if (!o.visible) continue; const m = o.userData.mover; if (m) { for (const q of o.children) if (q.visible && (q !== m) === still) { q.visible = false; off.push(q); } } else if (chunks.has(o) === still) { o.visible = false; off.push(o); } } }, show = () => { for (const o of off) o.visible = true; off.length = 0; };
    if (due || !sun.shadow.map) { due = false; info.still++; hide(false); base.call(this, [sun], sc, camera); show(); }
    info.moving++; hide(true); base.call(this, [move], sc, camera); show(); };
  return { update, info, move, again() { due = true; } };
}
