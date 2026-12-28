import { THREE } from './core.js';

// The recorded run and brisk walk (public/people/moves.json, made by pipeline/people/moves.mjs), put onto one person's own bones and added
// as more rows to that person's table of baked frames. The recording says which way every bone points; the person's own joints say how long
// the bones are, so everybody runs on their own legs.
// meta, anim, pos, si, sw, op: that person's file as src/people.js reads it; skel: their entry in joints.json.
export function addMoves(meta, anim, pos, si, sw, op, skel, moves) {
  const fit = moves && moves.fit && moves.fit[meta.name], nb = meta.bones, W = nb * 12; if (!fit || !skel || skel.p.length !== nb) return anim;
  const from = THREE.DataUtils.fromHalfFloat, to = THREE.DataUtils.toHalfFloat, old = meta.clips.find((c) => c.kind === 'walk'); if (!old) return anim;
  const nameOf = new Array(nb).fill(null); nameOf[skel.root] = 'body'; for (const k in skel.j) nameOf[skel.j[k][0]] = k; for (const k in fit.toe) nameOf[fit.toe[k]] = k;
  const order = [], done = new Set(), visit = (b) => { if (done.has(b)) return; if (skel.p[b] >= 0) visit(skel.p[b]); done.add(b); order.push(b); }; for (let b = 0; b < nb; b++) visit(b);
  const hip = new THREE.Vector3(...[1, 2, 3].map((k) => (skel.j.LThigh[k] + skel.j.RThigh[k]) / 2)), own = new Array(nb).fill(null); for (const k in skel.j) own[skel.j[k][0]] = new THREE.Vector3(...skel.j[k].slice(1)); for (const k in fit.toe) { const f = skel.j[k[0] + 'Foot']; own[fit.toe[k]] = new THREE.Vector3(f[1], 0.03, f[3] + 0.13); } // the ball of the foot
  // what has no name of its own (fingers, the ends of things) stays to its parent as it is in the recorded walk
  const read = (b) => { const o = old.row * W + b * 12, v = []; for (let i = 0; i < 12; i++) v.push(from(anim[o + i])); return new THREE.Matrix4().set(...v, 0, 0, 0, 1); }, rel = new Array(nb).fill(null); for (let b = 0; b < nb; b++) if (!nameOf[b] && skel.p[b] >= 0) rel[b] = read(skel.p[b]).invert().multiply(read(b));
  const test = []; { const n = pos.length / 3, st = Math.max(1, Math.floor(n / 1500)); for (let v = 0; v < n; v += st) if (op[v * 4 + 3] >= 0 && pos[v * 3 + 1] < 0.3) test.push(v); } // the feet
  let row = meta.animSize[1], total = 0; for (const id in moves.clips) total += moves.clips[id].n; const out = new Uint16Array((row + total) * W); out.set(anim);
  const G = Array.from({ length: nb }, () => new THREE.Matrix4()), Q = new THREE.Quaternion(), C = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  for (const id in moves.clips) { const c = moves.clips[id], start = row, rows = []; let low = 1e9;
    for (let f = 0; f < c.n; f++) { const R = new Float32Array(W);
      for (const b of order) { const nm = nameOf[b], g = G[b], up = skel.p[b];
        if (nm && c.q[nm] && fit.c[nm]) { Q.fromArray(c.q[nm], f * 4).multiply(C.fromArray(fit.c[nm])).normalize(); const at = nm === 'body' ? hip : own[b]; if (nm === 'body') p.set(c.root[f * 3], c.root[f * 3 + 1], c.root[f * 3 + 2]).multiplyScalar(fit.leg); else p.copy(at).applyMatrix4(G[up]); g.compose(p.sub(at.clone().applyQuaternion(Q)), Q, one); }
        else if (rel[b]) g.copy(G[up]).multiply(rel[b]); else if (up >= 0) g.copy(G[up]); else g.identity();
        const e = g.elements, o = b * 12; R[o] = e[0]; R[o + 1] = e[4]; R[o + 2] = e[8]; R[o + 3] = e[12]; R[o + 4] = e[1]; R[o + 5] = e[5]; R[o + 6] = e[9]; R[o + 7] = e[13]; R[o + 8] = e[2]; R[o + 9] = e[6]; R[o + 10] = e[10]; R[o + 11] = e[14]; }
      for (const v of test) { let y = 0; for (let k = 0; k < 4; k++) { const w = sw[v * 4 + k]; if (!w) continue; const o = si[v * 4 + k] * 12 + 4; y += (w / 255) * (R[o] * pos[v * 3] + R[o + 1] * pos[v * 3 + 1] + R[o + 2] * pos[v * 3 + 2] + R[o + 3]); } if (y < low) low = y; } rows.push(R); }
    for (const R of rows) { for (let b = 0; b < nb; b++) R[b * 12 + 7] -= low; const o = row * W; for (let i = 0; i < W; i++) out[o + i] = to(R[i]); row++; } // its lowest step is on the ground
    const stride = c.stride * fit.leg; meta.clips.push({ id, kind: 'move', row: start, frames: c.n, fps: c.fps, len: c.n / c.fps, stride, speed: (stride * c.fps) / c.n }); }
  meta.animSize[1] = row; return out;
}
