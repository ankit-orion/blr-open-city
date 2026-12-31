import { PHONE } from './device.js';

// How much is drawn. High is everything there is. Medium and Low are for computers and phones that cannot keep that up: fewer pixels, smaller
// shadow pictures, a shorter reach for railings, window bars and leaves. The game picks one by itself (what graphics card it finds, and then
// how it really runs); the Graphics button sets one by hand, and that choice is kept.
const LEVELS = {
  high: { far: 1, dpr: 1.75, samples: 4, ao: 1, shafts: 0.14, still: 4096, move: 3072, view: 1, parts: 1, people: 115, haze: 0.00045, trees: {} },
  medium: { far: 0.75, dpr: 1.25, samples: 4, ao: 1, shafts: 0.14, still: 2048, move: 2048, view: 0.85, parts: 0.75, people: 95, haze: 0.0007, trees: { r0: 26, r1: 86, max0: 6, tri0: 130000, tri1: 190000, maxShadowOnly: 24 } },
  low: { far: 0.5, dpr: 1, samples: 2, ao: 0, shafts: 0, still: 2048, move: 1024, view: 0.65, parts: 0.5, people: 70, haze: 0.0013, trees: { r0: 16, r1: 58, max0: 3, tri0: 60000, tri1: 100000, shadowNear: 26, maxShadowOnly: 12 } },
};
export const NAMES = ['low', 'medium', 'high'];
// what is in force now; read every frame by the pieces it concerns
export const TUNE = { level: 'high', ...LEVELS.high };

// a first guess from the name of the graphics card (some browsers do not tell)
export function guess(renderer) {
  let gpu = ''; try { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch (e) { /* not told */ }
  const cores = navigator.hardwareConcurrency || 8, mem = navigator.deviceMemory || 8;
  if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(gpu)) return 'low';
  if (/Mali-(4|T|G3|G5[0-7])|Adreno[^0-9]*([345]\d\d|6[01]\d)\b|PowerVR|Intel[^,]*\b(HD|GMA)\b|GeForce (GT |[2-8]\d\dM|9[1-4]0M)|Radeon(\(TM\))? R[2-5]\b/i.test(gpu)) return 'low';
  if (PHONE || /Mali|Adreno|Xclipse|UHD|Iris|Vega|Radeon(\(TM\))? Graphics|GeForce (MX|9[5-9]0M)/i.test(gpu) || cores <= 4 || mem <= 4) return 'medium';
  return 'high';
}

const KEY = 'ride.graphics', AUTO = 'ride.graphics.auto', read = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private window */ } };
// the level a visit starts with, and whether it was set by hand: from the address (?graphics=low), the last choice, or what was found out before
export function first(renderer, Q) { const q = Q.get('graphics'), m = read(KEY), a = read(AUTO); if (LEVELS[q]) return [q, q]; if (Q.has('fixed')) return ['high', 'high']; if (LEVELS[m]) return [m, m]; return ['auto', LEVELS[a] ? a : guess(renderer)]; }

export function makeQuality({ renderer, sun, state, post, trees, Q }) {
  let mode = 'auto', found = 'high', base = null; const shown = new Set();
  function apply(name) { const L = LEVELS[name]; Object.assign(TUNE, L, { level: name });
    const dpr = Math.min(window.devicePixelRatio || 1, Q.has('dpr') ? +Q.get('dpr') : PHONE && name === 'medium' ? 1.5 /* a small screen: few pixels as it is */ : L.dpr); if (renderer.getPixelRatio() !== dpr) { renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight); }
    if (post) { post.setSamples(L.samples); post.out.uOn.value = L.ao; post.shafts = L.shafts; post.out.uHazeK.value = L.haze; post.setSize(); }
    for (const [light, n] of [[sun, L.still], [state.shadows.move, L.move]]) if (light.shadow.mapSize.x !== n) { light.shadow.mapSize.set(n, n); if (light.shadow.map) { light.shadow.map.dispose(); light.shadow.map = null; } } state.shadows.again();
    const t = trees(); if (t) { if (!base) base = { ...t }; Object.assign(t, base, L.trees); } for (const f of shown) f(); }
  const api = { get level() { return TUNE.level; }, get mode() { return mode; }, get label() { const n = TUNE.level[0].toUpperCase() + TUNE.level.slice(1); return mode === 'auto' ? 'Auto (' + n.toLowerCase() + ')' : n; }, onShow(f) { shown.add(f); f(); },
    // set by hand: 'auto', 'high', 'medium' or 'low'
    set(m) { mode = LEVELS[m] ? m : 'auto'; keep(KEY, mode); if (mode === 'auto') { found = guess(renderer); keep(AUTO, ''); } apply(mode === 'auto' ? found : mode); if (api.onSet) api.onSet(); },
    next() { const all = ['auto', 'high', 'medium', 'low']; api.set(all[(all.indexOf(mode) + 1) % all.length]); },
    // it does not keep up: one step down, if the game is the one that chooses. Kept for the next visit
    drop() { const i = NAMES.indexOf(TUNE.level); if (mode !== 'auto' || i < 1) return false; found = NAMES[i - 1]; keep(AUTO, found); apply(found); return true; },
    again() { apply(TUNE.level); } };
  [mode, found] = first(renderer, Q); apply(found);
  return api;
}
