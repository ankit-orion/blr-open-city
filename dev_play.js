// for trying things out in the console of a local copy: import('/dev_play.js')
const R = window.__ride, b = R.bike, T = R.W.traffic;
document.getElementById('cover').style.display = 'none'; document.getElementById('focusNote').style.visibility = 'hidden';
const ac = b.applyCamera; window.cam = null; b.applyCamera = function (c, dt) { ac.call(b, c, dt); if (window.cam) { const [x, y, z, X, Y, Z] = window.cam; c.position.set(x, y, z); c.up.set(0, 1, 0); c.lookAt(X, Y, Z); c.fov = 50; c.updateProjectionMatrix(); c.updateMatrixWorld(); } };
window.at = (o, dx, dy, dz, ty = 0.8) => { const s = Math.sin(o.a), c = Math.cos(o.a), y = o.y || 0; window.cam = [o.x + s * dz + c * dx, y + dy, o.z + c * dz - s * dx, o.x, y + ty, o.z]; };
window.hudOff = (v = 0) => { document.getElementById('hud').style.opacity = v; };
window.run = (sec, hz = 60) => { const n = Math.round(sec * hz); for (let i = 0; i < n; i += 30) R.step(Math.min(30, n - i), 1 / hz); };
window.key = (k, sec) => { for (const c of k) b.keys[c] = true; run(sec); for (const c of k) b.keys[c] = false; };
window.near = (f, list = T.active) => list.filter(f).map((p) => [Math.hypot(p.x - b.x, p.z - b.z), p]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
if (b.view !== 'tpp') b.toggleView(); hudOff(); run(0.5); export default 1;
