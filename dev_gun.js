// Looking at how the player holds a gun: import('/dev_gun.js'), then gun(which, 'side' | 'left' | 'front' | 'back' | 'top' | 'play', yaw, pitch)
// The aim follows the game's camera, so the pose is worked out first and the picture is then drawn from another place without a step.
import '/dev_play.js';
const R = window.__ride, b = R.bike, G = R.guns, C = R.camera;
const VIEWS = { side: [-1.7, 1.35, 0.35], left: [1.7, 1.35, 0.35], front: [0.55, 1.5, 1.8], back: [-0.5, 1.6, -1.7], top: [0.01, 3.3, 0.3], hand: [-0.55, 1.5, 0.75], grip: [-0.5, 1.62, 0.5], gripL: [0.5, 1.5, 0.55], near: [-1.0, 1.46, 0.28], nearL: [1.0, 1.46, 0.28], nearT: [-0.5, 2.1, 0.1], face: [0.3, 1.64, 0.95], faceS: [-0.75, 1.62, 0.6], bust: [0.45, 1.45, 1.7], bustB: [-0.5, 1.5, -1.6] };
window.gun = (w, view = 'side', yaw = 0, pitch = -0.04, sec = 1.2, ty = 1.28) => { window.cam = null; if (b.ride.id !== 'foot') b.setRide('foot'); if (w < 0) { if (G.out) G.draw(false); } else { if (!G.out) G.draw(true); while (G.which !== w) G.swap(); } G.zoom = window.gunUp !== false && w >= 0; b.lookYaw = yaw; b.lookPitch = pitch; run(sec);
  window.gview = VIEWS[view] ? [view, ty] : null; run(0.05);
  return (w < 0 ? 'no gun' : G.GUNS[G.which].name) + ' ' + view; };
const place = G.place; G.place = function () { place.apply(G, arguments); const g = window.gview; if (!g) return; const v = VIEWS[g[0]], hd = g[0] === 'hand' || g[0] === 'grip' || g[0] === 'gripL' || g[0].startsWith('near'), h = b.camYaw === null ? b.h : b.camYaw, s = Math.sin(h), c = Math.cos(h), f = hd ? 0.42 : 0; C.position.set(b.x + s * v[2] - c * v[0], b.y + v[1], b.z - c * v[2] - s * v[0]); C.up.set(0, 1, 0); C.lookAt(b.x + s * f, b.y + g[1], b.z - c * f); C.fov = g[0].startsWith('face') ? 24 : g[0].startsWith('bust') ? 32 : hd ? 30 : 46; C.updateProjectionMatrix(); C.updateMatrixWorld(); };
export default 1;
