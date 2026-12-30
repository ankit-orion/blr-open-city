// how evenly a ride and its camera move: import('/dev_smooth.js') on a local copy opened with ?fixed&ride=..., then await smooth()
const R = window.__ride, b = R.bike, C = R.camera, W3 = R.THREE;
document.getElementById('cover').style.display = 'none';
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// plan: [[seconds, [keys]], ...]; hz: pictures a second; shaky: uneven frame times, as on a busy computer
window.smooth = (plan, { hz = 60, shaky = 0, view = 'tpp' } = {}) => { if (b.view !== view) b.toggleView(); const rec = [], v = new W3.Vector3(), q = new W3.Euler(), T = []; let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (const [sec, keys] of plan) { b.keys = {}; for (const k of keys) b.keys[k] = true; let left = sec; while (left > 0) { const dt = (1 / hz) * (1 + (rnd() - 0.5) * 2 * shaky), t0 = performance.now(); R.step(1, dt); T.push(performance.now() - t0); left -= dt; C.updateMatrixWorld(); q.setFromQuaternion(C.quaternion, 'YXZ'); v.set(b.x, b.y + 0.8, b.z).project(C); rec.push({ dt, sx: v.x, sy: v.y, yaw: q.y, pitch: q.x, roll: q.z, d: Math.hypot(C.position.x - b.x, C.position.y - b.y, C.position.z - b.z), h: b.h, v: b.v, cy: C.position.y, lean: b.lean, x: b.x, z: b.z }); } } b.keys = {};
  // the sharpest change of speed of each (per second squared): what the eye takes for a jerk
  const acc = (k, ang) => { let m = 0, sum = 0, p = 0; for (let i = 1; i < rec.length; i++) { const dv = (ang ? wrap(rec[i][k] - rec[i - 1][k]) : rec[i][k] - rec[i - 1][k]) / rec[i].dt; if (i > 1) { const a = Math.abs(dv - p) / rec[i].dt; m = Math.max(m, a); sum += a; } p = dv; } return [+m.toFixed(1), +(sum / rec.length).toFixed(2)]; };
  T.sort((a, c) => a - c); const out = { head: acc('h', 1), camYaw: acc('yaw', 1), camPitch: acc('pitch', 1), camRoll: acc('roll', 1), camDist: acc('d'), camY: acc('cy'), onScreenX: acc('sx'), speed: acc('v'), top: Math.round(Math.max(...rec.map((r) => r.v)) * 3.6), ms: [T[T.length >> 1], T[Math.floor(T.length * 0.95)], T[T.length - 1]].map((x) => +x.toFixed(1)) }; window.rec = rec; return out; };
window.PLAN = [[3, ['KeyW']], [0.8, ['KeyW', 'KeyA']], [0.8, ['KeyW']], [0.8, ['KeyW', 'KeyD']], [0.8, ['KeyW']], [0.15, ['KeyW', 'KeyA']], [0.4, ['KeyW']], [1.6, ['KeyS']]];
export default 1;
