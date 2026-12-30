import { THREE } from './core.js';

// Everything the ride may show is made ready for the graphics card before the ride starts: the programs that draw each material, and
// the pictures they use. Left to itself the browser does this at the moment a thing first comes into view, and the picture stands still
// for a tenth of a second or more each time (longest on Windows, where a program is compiled twice over).
export async function warm({ renderer, scene, camera, post, light = false }) {
  // the programs first, all asked for at once, so that the browser can compile several side by side
  renderer.setRenderTarget(post ? post.target : null); let done = null; try { done = renderer.compileAsync(scene, camera); } catch (e) { console.warn('warm:', e.message); }
  renderer.setRenderTarget(null); if (done) await Promise.race([done.catch(() => {}), new Promise((r) => setTimeout(r, 9000))]);
  if (light || !post) return;
  // then one picture, behind the opening screen, in which one mesh of every material is drawn wherever it stands
  const seen = new Set(), undo = []; scene.traverse((o) => { if (!(o.isMesh || o.isSprite) || !o.material || Array.isArray(o.material) || seen.has(o.material) || (o.isInstancedMesh && !o.count)) return; seen.add(o.material);
    if (o.frustumCulled) { o.frustumCulled = false; undo.push(() => { o.frustumCulled = true; }); } for (let p = o; p && p !== scene; p = p.parent) if (!p.visible) { p.visible = true; undo.push(() => { p.visible = false; }); } });
  try { scene.updateMatrixWorld(); post.render(); } finally { for (const u of undo.reverse()) u(); }
}

// A piece of the city is handed to the graphics card when it is first drawn, and turning round used to bring hundreds of them into view in
// one frame. Here each piece that has come within sight is drawn once wherever it lies, a few a frame, so that all are there beforehand.
export function makeFeeder(limit = 1.5e6) {
  const sent = new WeakSet(), now = []; const api = { waiting: 0 };
  const size = (g) => { let n = 0; g.traverse((o) => { const G = o.geometry; if (!G) return; for (const k in G.attributes) { const a = G.attributes[k].array; if (a) n += a.byteLength; } if (G.index && G.index.array) n += G.index.array.byteLength; }); return n; };
  api.before = (chunks, all) => { let left = all ? 3e7 : limit; api.waiting = 0; for (const g of chunks) { if (!g.visible || sent.has(g)) continue; if (left <= 0) { api.waiting++; continue; } sent.add(g); left -= size(g) + 2e4; g.traverse((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; now.push(o); } }); } };
  api.after = () => { for (const o of now) o.frustumCulled = true; now.length = 0; };
  return api;
}
