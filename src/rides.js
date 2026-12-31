import { THREE } from './core.js';
import * as V from './vehicles.js';
import { patchDents, addDent, OWN } from './dents.js';
import { makeHeliMotor } from './heli.js';
import { PHONE } from './device.js';

// What the player can ride: the cycle (built in bikemodel.js), a motorbike and a supercar (built in vehicles.js).
// Speeds in m/s, lengths in metres. `probes` are the circles the vehicle is to anything solid: [metres ahead of its
// middle, radius]. `eye` is the first-person eye in the vehicle's own frame: [to its right, up, behind its middle].
// `cam` is the view from behind: distance (plus dv per m/s), height of the point it circles, how far ahead it looks.
export const RIDES = {
  // steerIn / steerOut: how fast the bars or the wheel are turned and let go (full travel per second). Two wheels: rmin (the tightest turn,
  // metres), alat (the sideways grip, m/s2), leanMax (radians) on a spring of leanW, spot (turning on the spot, radians a second), barMax (how
  // far the bars are seen to turn: little on the motorbike, so the rider's hands stay on the grips). rearB: metres from its middle back to the
  // rear axle, about which it turns. wb: wheelbase. scrub: speed lost to cornering.
  cycle: {
    id: 'cycle', mass: 95, fall: 3.2, name: 'Cycle', by: 'by bicycle', top: 'up to 38 km/h',
    vmax: 7.3, sprint: 10.6, acc: 2.3, accSprint: 2.9, fade: 0.55, drag0: 0.16, drag2: 0.011, brake: 6.5, rev: 1.7, revAcc: 2.4,
    steerIn: 4.5, steerOut: 7, leanMax: 0.44, rmin: 1.9, alat: 7.5, tyreR: 0.02, leanW: 9, leanZ: 1, spot: 0.5, barMax: 0.6, rearB: 0.66, wb: 1.12, scrub: 0.012, pitchK: 0,
    probes: [[0.6, 0.26], [0.02, 0.3], [-0.62, 0.26]], halfL: 0.92, halfW: 0.36, front: 0.6,
    eye: [0, 1.56, 0.42], pitch: -0.25, fov: 70, gunCam: [2.25, 0.62, 1.62], cam: { d: 3.5, dv: 0.09, h: 1.22, look: 2.2, min: 0.9, fov: 58 },
    keys: '<b>W</b> pedal <b>S</b> brake, hold to go back <b>A</b><b>D</b> steer <b>Shift</b> sprint <b>Space</b> bell <b>V</b> view <b>drag</b> look <b>M</b> sound',
  },
  // Motors: gears (the speed at the top of each gear, m/s), shift (seconds without drive at a change up), acc (the most the tyres can push, m/s2),
  // power (watts per kilogram: the push at speed v is power / v), engBrake (extra slowing with the throttle shut), brake + brake2 * v * v.
  moto: {
    id: 'moto', mass: 330, fall: 4.5, name: 'Motorbike', by: 'by motorbike', top: 'up to 130 km/h', kind: 'cruiser', kindElse: 'motorbike', color: 0x0a0a0c, pose: 'cruiser', suit: 1, helmet: 1,
    gears: [11, 19, 28, 37], shift: 0.18, acc: 6.2, power: 120, drag0: 0.5, drag2: 0.00218, engBrake: 0.8, brake: 10.5, brake2: 0, rev: 1.2, revAcc: 2,
    steerIn: 4.5, steerOut: 7, leanMax: 0.36, rmin: 3.0, alat: 16, tyreR: 0.065, leanW: 8, leanZ: 1, spot: 0, barMax: 0.14, rearB: 0.75, wb: 1.5, scrub: 0.015, pitchK: 0.0016, pitchW: 8,
    probes: [[0.78, 0.32], [0.05, 0.36], [-0.72, 0.32]], halfL: 1.15, halfW: 0.42, front: 0.78,
    eye: [0, 1.46, 0.12], pitch: -0.14, fov: 72, gunCam: [2.7, 0.68, 1.6], cam: { d: 4.4, dv: 0.03, h: 1.15, look: 2.6, min: 1.3, fov: 58 },
    keys: '<b>W</b> throttle <b>S</b> brake, hold to go back <b>A</b><b>D</b> steer <b>Space</b> horn <b>V</b> view <b>drag</b> look <b>M</b> sound',
  },
  // The car: lock (the front wheels' most, radians), alat + aero * v * v up to alatMax (the sideways grip, m/s2: the wings press it down at speed),
  // roll (radians of body roll at 10 m/s2 sideways) on a spring of rollW, pitchK (radians of squat or dive per m/s2) on a spring of pitchW.
  car: {
    id: 'car', mass: 1450, slipDec: 9, spinMax: 5, name: 'Supercar', by: 'by supercar', top: 'up to 340 km/h', kind: 'supercar', color: 0x040405, pose: 'drive',
    gears: [17, 27, 38, 50, 63, 78, 97], shift: 0.13, acc: 12, power: 430, drag0: 0.7, drag2: 0.000424, engBrake: 1.0, brake: 15, brake2: 0.0012, rev: 6, revAcc: 4.5,
    steerIn: 3.8, steerOut: 5.5, wb: 2.75, lock: 0.456, alat: 24, aero: 0.003, alatMax: 38, roll: 0.034, rollW: 9, pitchK: 0.0014, pitchW: 9, rearB: 1.38, scrub: 0.02,
    probes: [[1.38, 0.92], [0.46, 0.95], [-0.46, 0.95], [-1.38, 0.92]], halfL: 2.23, halfW: 1.0, front: 1.6,
    eye: [0.36, 1.0, 0.1], pitch: -0.05, fov: 68, gunCam: [4.4, 1.15, 1.62], cam: { d: 6.0, dv: 0.022, h: 1.05, look: 3.4, min: 2.9, fov: 56 },
    keys: '<b>W</b> throttle <b>S</b> brake, hold to reverse <b>A</b><b>D</b> steer <b>Space</b> horn <b>V</b> view <b>drag</b> look <b>M</b> sound',
  },
};
// The helicopter flies by rules of its own (heli.js).
RIDES.heli = { id: 'heli', heli: true, kind: 'heli', mass: 1600, name: 'Light helicopter', by: 'by helicopter', top: 'up to 360 km/h', pose: 'drive', sound: 'heli', horn: 'none', color: 0xffffff, probes: [[1.4, 1.5], [-1.2, 1.3], [-4, 0.8], [-6, 0.9]], halfL: 3.2, halfW: 1.15, front: 1.6, out: 1.2 /* where he steps out, ahead of the mast */, eye: [0.42, 1.8, -1.3], pitch: -0.13, fov: 74, gunCam: [6, 1.6, 2], cam: { d: 13.5, dv: 0.05, h: 2.2, look: 5, min: 4.5, fov: 58 },
  keys: '<b>Space</b> up <b>Shift</b> down <b>W</b><b>S</b> fly forward and back <b>A</b><b>D</b> turn <b>Q</b><b>E</b> slide sideways <b>V</b> view <b>drag</b> look <b>M</b> sound' };
RIDES.gunship = { ...RIDES.heli, id: 'gunship', kind: 'gunship', mass: 6800, name: 'Attack helicopter', top: 'up to 450 km/h', probes: [[4.4, 0.9], [2.6, 1.3], [0, 1.4], [-3.4, 0.6], [-7.6, 0.6]], halfL: 5.1, halfW: 1.25, front: 3, out: 4.4, eye: [0, 2.8, -1.44], cam: { d: 20, dv: 0.05, h: 3.1, look: 5, min: 7, fov: 58 } };
export const RIDE_IDS = ['cycle', 'moto', 'car', 'gunship']; // built at the start; the rest when first asked for
// ---------- on foot, and the vehicles of the street ----------
RIDES.foot = { id: 'foot', foot: true, mass: 75, name: 'On foot', by: 'on foot', probes: [[0, 0.28]], halfL: 0.3, halfW: 0.3, front: 0.1, eye: [0, 1.6, 0], pitch: 0, fov: 72, gunCam: [3.1, 0.55, 1.68], cam: { d: 3.4, dv: 0.05, h: 1.4, look: 2, min: 0.7, fov: 64 },
  walk: 3.9, run: 6.2, keys: '<b>W</b><b>A</b><b>S</b><b>D</b> move <b>Shift</b> sprint <b>Space</b> jump <b>C</b> crouch <b>Enter</b> get in <b>Q</b> next gun <b>click</b> fire <b>V</b> view <b>drag</b> look <b>M</b> sound' };
const CARKEYS = '<b>W</b> throttle <b>S</b> brake, hold to reverse <b>A</b><b>D</b> steer <b>Space</b> horn <b>V</b> view <b>drag</b> look <b>M</b> sound';
// their sizes, wheelbase, seat and eye come from the model when it is first taken (fit() below)
const street = (id, name, o) => { RIDES[id] = { id, kind: id, street: true, name, by: 'by ' + name.toLowerCase(), color: 0xffffff, shift: 0.26, brake2: 0, pitchW: 8, keys: CARKEYS, probes: [[0, 1]], halfL: 2, halfW: 0.9, front: 1.2, eye: [0.36, 1.2, 0], pitch: -0.06, fov: 68, gunCam: [4, 1.1, 1.8], cam: { d: 5.6, dv: 0.03, h: 1.2, look: 3, min: 2.6, fov: 56 }, ...o }; };
const saloon = { car: true, slipDec: 9, spinMax: 4, drag0: 0.5, engBrake: 0.9, brake: 9, rev: 4, revAcc: 3, steerIn: 3.2, steerOut: 5, lock: 0.56, alat: 11, aero: 0, alatMax: 11, rollW: 8, pitchK: 0.0028, scrub: 0.03, sound: 'eng_car', horn: 'horn_car' };
street('hatch', 'Hatchback', { ...saloon, mass: 1050, gears: [9, 17, 26, 35, 43], acc: 4.8, power: 62, drag2: 0.0005, roll: 0.055, pose: 'drive' });
street('sedan', 'Sedan', { ...saloon, mass: 1300, gears: [10, 19, 29, 39, 49], acc: 5.2, power: 76, drag2: 0.00042, roll: 0.05, pose: 'drive', seatUp: -0.04 });
street('suv', 'SUV', { ...saloon, mass: 1900, gears: [9, 17, 26, 35, 44], acc: 4.8, power: 70, drag2: 0.0005, alat: 9.5, alatMax: 9.5, roll: 0.075, pose: 'drive_suv' });
street('auto', 'Auto', { ...saloon, mass: 400, gears: [5, 9, 13, 17], acc: 2.8, power: 21, drag2: 0.0022, alat: 7.5, alatMax: 7.5, lock: 0.7, roll: 0.07, rollW: 7, brake: 6.5, sound: 'eng_auto', horn: 'horn_auto', pose: 'autodrv' });
street('tempo', 'Tempo', { ...saloon, mass: 3500, gears: [6, 11, 17, 25], acc: 2.8, power: 28, drag2: 0.0008, alat: 7, alatMax: 7, roll: 0.06, rollW: 6, brake: 7, rev: 3, sound: 'eng_bus', horn: 'horn_bus', pose: 'drive_tempo' });
street('bus', 'Bus', { ...saloon, mass: 12000, gears: [5, 10, 15, 22], acc: 1.9, power: 19, drag2: 0.0007, alat: 5.5, alatMax: 5.5, lock: 0.78, roll: 0.05, rollW: 5, brake: 6.5, rev: 3, sound: 'eng_bus', horn: 'horn_bus', eyeAhead: 0.62, pose: 'drive_bus' });
const wheeler = { ...RIDES.moto, id: undefined, color: undefined, kindElse: undefined, suit: 0, keys: RIDES.moto.keys, helmet: 1, pitch: -0.12 };
street('scooter', 'Scooter', { ...wheeler, id: 'scooter', kind: 'scooter', name: 'Scooter', by: 'by scooter', mass: 170, gears: [26], acc: 3.7, power: 38, drag2: 0.0016, brake: 7.5, alat: 10, rmin: 2.3, pose: 'scooter', sound: 'eng_bike', horn: 'horn_auto' });
street('motorbike', 'Motorbike', { ...wheeler, id: 'motorbike', kind: 'motorbike', name: 'Motorbike', by: 'by motorbike', mass: 210, gears: [9, 16, 24, 32], acc: 5.4, power: 80, drag2: 0.0019, brake: 9, alat: 12, rmin: 2.7, pose: 'moto', horn: 'horn_auto' });
street('sportbike', 'Sports bike', { ...wheeler, id: 'sportbike', kind: 'sportbike', name: 'Sports bike', by: 'by sports bike', top: 'up to 190 km/h', mass: 200, gears: [17, 27, 37, 46, 54], shift: 0.1, acc: 8.4, power: 205, drag2: 0.0012, brake: 12, alat: 17, rmin: 2.9, leanMax: 0.42, pose: 'moto', suit: 1, horn: 'horn_auto' });
street('commuter', 'City bike', { ...wheeler, id: 'commuter', kind: 'commuter', name: 'City bike', by: 'by city bike', top: 'up to 100 km/h', mass: 150, gears: [8, 14, 21, 29], acc: 4.4, power: 64, drag2: 0.0023, brake: 8, alat: 11.5, rmin: 2.4, pose: 'moto', horn: 'horn_auto' });
street('escooter', 'Electric scooter', { ...wheeler, id: 'escooter', kind: 'escooter', name: 'Electric scooter', by: 'by electric scooter', top: 'up to 80 km/h', mass: 150, gears: [40], acc: 4.6, power: 42, drag2: 0.0026, brake: 8, alat: 10.5, rmin: 2.2, pose: 'scooter', sound: 'none', horn: 'horn_auto' });
street('wedge', 'Track car', { ...RIDES.car, id: 'wedge', kind: 'wedge', name: 'Track car', by: 'by track car', top: 'up to 320 km/h', color: undefined, mass: 1420, gears: [17, 27, 38, 50, 64, 90], acc: 11.5, power: 358, drag2: 0.00042, alat: 23, alatMax: 36, sound: 'car' });
street('gt', 'Grand tourer', { ...RIDES.car, id: 'gt', kind: 'gt', name: 'Grand tourer', by: 'by grand tourer', top: 'up to 300 km/h', color: undefined, mass: 1600, gears: [16, 26, 37, 49, 62, 84], acc: 10, power: 300, drag2: 0.00042, alat: 20, aero: 0.0015, alatMax: 28, roll: 0.042, sound: 'car' });
street('luxury', 'Luxury saloon', { ...saloon, mass: 1950, gears: [12, 21, 31, 42, 54, 68], shift: 0.16, acc: 6.8, power: 155, drag2: 0.0004, brake: 11, alat: 13, alatMax: 13, roll: 0.05, pose: 'drive', top: 'up to 240 km/h' });
street('crossover', 'Crossover', { ...saloon, mass: 1250, gears: [9, 17, 26, 35, 46], acc: 5, power: 70, drag2: 0.0005, roll: 0.06, pose: 'drive_suv', top: 'up to 160 km/h' });
street('classic', 'Old saloon', { ...saloon, mass: 1150, gears: [8, 14, 22, 33], shift: 0.38, acc: 3.4, power: 38, drag2: 0.00075, brake: 7, alat: 8.5, alatMax: 8.5, roll: 0.09, rollW: 6, pose: 'drive', top: 'up to 115 km/h' });
street('mpv', 'People carrier', { ...saloon, mass: 1550, gears: [9, 16, 25, 34, 43], acc: 4.4, power: 62, drag2: 0.00055, alat: 9.5, alatMax: 9.5, roll: 0.072, pose: 'drive_suv', top: 'up to 155 km/h' });
street('police', 'Police jeep', { ...saloon, mass: 1750, gears: [11, 20, 30, 41, 55], shift: 0.18, acc: 7, power: 112, drag2: 0.00042, brake: 10.5, alat: 12.5, alatMax: 12.5, roll: 0.06, pose: 'drive_suv', top: 'up to 195 km/h' });
street('razor', 'Street wedge', { ...RIDES.wedge, id: 'razor', kind: 'razor', name: 'Street wedge', by: 'by street wedge', top: 'up to 325 km/h', color: 0x174a58 });
street('track', 'Circuit car', { ...RIDES.wedge, id: 'track', kind: 'track', name: 'Circuit car', by: 'by circuit car', top: 'up to 310 km/h', color: 0x2a2c30, mass: 1380, gears: [17, 27, 38, 50, 64, 86], acc: 12, alat: 25, alatMax: 40 });
street('hyper', 'Hypercar', { ...RIDES.wedge, id: 'hyper', kind: 'hyper', name: 'Hypercar', by: 'by hypercar', top: 'up to 350 km/h', color: 0x8c100e, mass: 1300, gears: [18, 29, 41, 54, 69, 97], acc: 12.5, power: 400 });
street('muscle', 'Muscle coupe', { ...RIDES.gt, id: 'muscle', kind: 'muscle', name: 'Muscle coupe', by: 'by muscle coupe', top: 'up to 280 km/h', color: 0x5a5d62, mass: 1720, gears: [16, 26, 36, 47, 60, 78], acc: 10.5, power: 330 });
for (const [id, top] of [['hatch', 155], ['sedan', 175], ['suv', 160], ['motorbike', 115], ['scooter', 90]]) RIDES[id].top = 'up to ' + top + ' km/h';
// what 2 and 3 go through when pressed again
export const GARAGE = { moto: ['moto', 'sportbike', 'motorbike', 'commuter', 'scooter', 'escooter'], car: ['car', 'razor', 'hyper', 'track', 'wedge', 'muscle', 'gt', 'luxury', 'sedan', 'crossover', 'suv', 'mpv', 'hatch', 'classic'], heli: ['gunship', 'heli'] };
RIDES.car.car = true;
// what the model says about a vehicle of the street: how big it is, the circles it is to anything solid, where to look at it from
export function fit(R, mo) { if (!R.street || R.fitted) return R; R.fitted = true; const L = mo.length / 2, W = mo.width / 2, h = mo.height; R.halfL = L; R.halfW = W; R.wb = mo.wheelbase > 0.5 ? mo.wheelbase : R.wb; R.rearB = mo.rearB || R.rearB; if (!R.car) return R; const r = W * 0.97, end = L - r * 0.9, n = Math.max(2, Math.ceil((end * 2) / (r * 1.1)) + 1); R.probes = Array.from({ length: n }, (_, i) => [end - (i * 2 * end) / (n - 1), r]); R.front = L * 0.72; R.cam = { d: 2.2 + L * 1.75, dv: 0.03, h: 0.4 + h * 0.55, look: 2 + L * 0.6, min: L + 0.8, fov: 56 }; R.gunCam = [1.6 + L * 1.3, W + 0.2, h + 0.35]; return R; }

// One set of materials for the player's motor vehicles (the traffic keeps its own).
let mats = null;
const materials = () => { if (!mats) { try { mats = V.createVehicleMaterials(); } catch (e) { const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d'); g.fillStyle = '#e8e8e4'; g.fillRect(0, 0, 8, 8); mats = V.createVehicleMaterials({ plateTexture: new THREE.CanvasTexture(c) }); } } return mats; };
const PARTS = ['paint', 'trim', 'glass', 'chrome', 'lights', 'interior', 'plate'];
function partGroup(parts, paint, M = materials()) {
  const g = new THREE.Group();
  for (const name of PARTS) { const geo = parts && parts[name]; if (!geo || !geo.attributes || !geo.attributes.position || !geo.attributes.position.count) continue;
    const m = new THREE.Mesh(geo, name === 'paint' ? paint : M[name]); m.castShadow = name !== 'glass'; m.receiveShadow = true; if (name === 'glass') { m.renderOrder = 2; m.userData.pane = true; } g.add(m); }
  return g;
}

let sootM = null;
export function charred(root, on) { root.traverse((m) => { if (!m.isMesh) return; if (on) { if (m.userData.was) return; if (!sootM) { sootM = new THREE.MeshStandardMaterial({ color: 0x0d0c0b, roughness: 0.95, metalness: 0.05, side: THREE.DoubleSide }); sootM.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSo;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSo = position; transformed += normal * 0.02 * ( sin( position.x * 19.0 + position.z * 7.0 ) + sin( position.z * 16.0 + position.y * 13.0 ) );');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSo; float soH( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); } float soN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( soH( i ), soH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( soH( i + vec2( 0.0, 1.0 ) ), soH( i + 1.0 ), f.x ), f.y ); }').replace('#include <color_fragment>', '#include <color_fragment>\n  { vec2 q = vec2( vSo.x + vSo.z * 0.9, vSo.y + vSo.x * 0.3 ); float a = soN( q * 5.0 ) * 0.6 + soN( q * 19.0 ) * 0.4, b = soN( q * 11.0 + 7.0 ) * 0.55 + soN( q * 47.0 ) * 0.45; diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.105, 0.048, 0.024 ), smoothstep( 0.52, 0.72, a ) * 0.8 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.17, 0.16, 0.15 ), smoothstep( 0.62, 0.82, b ) * 0.5 ); }'); }; }
      m.userData.was = [m.material, m.visible]; if (m.userData.pane || m.material.transparent) m.visible = false; else m.material = sootM; } else if (m.userData.was) { m.material = m.userData.was[0]; m.visible = m.userData.was[1]; m.userData.was = null; } }); }

// The motorbike or the supercar as a group that faces the way the cycle does (forward is -z, its right is +x),
// with wheels that can spin and, on the car, front wheels and a steering wheel that turn.
export function makeMotor(ride) {
  if (ride.heli) return makeHeliMotor(materials(), PHONE, ride.kind);
  if (!V.buildPlayerVehicle) throw new Error('no player vehicles in vehicles.js');
  let P; try { P = V.buildPlayerVehicle(ride.kind); } catch (e) { if (!ride.kindElse) throw e; console.warn(ride.kind + ' not built (' + e.message + '), using ' + ride.kindElse); P = V.buildPlayerVehicle(ride.kindElse); }
  const own = ride.kind === 'cruiser' && P.kind === 'cruiser', M = own ? V.knuckleMaterials(materials()) : materials(); if (own) V.reflects(M.paint, M.trim, M.glass);
  const paint = own ? M.paint : M.paint.clone(); if (!own) paint.color.setHex(ride.color === undefined ? 0xffffff : ride.color); if (ride.kind === 'supercar') { paint.roughness = 0.22; paint.metalness = 0.55; paint.clearcoat = 1; paint.clearcoatRoughness = 0.04; paint.envMapIntensity = 1.9; } else if (ride.kind === 'razor') { paint.roughness = 0.4; paint.metalness = 0.3; paint.clearcoat = 0.4; paint.clearcoatRoughness = 0.28; paint.envMapIntensity = 1.2; /* satin, not mirror */ } else if (['wedge', 'gt', 'luxury', 'sportbike', 'track', 'hyper', 'muscle'].includes(ride.kind)) { paint.roughness = 0.26; paint.metalness = 0.35; paint.clearcoat = 1; paint.clearcoatRoughness = 0.05; paint.envMapIntensity = 1.5; }
  const root = new THREE.Group(); root.name = ride.kind; const turn = new THREE.Group(); turn.rotation.y = Math.PI; root.add(turn); // vehicles.js faces +z with its left on +x
  // the body sits on its springs (it rolls and pitches a little about a point near axle height); the wheels stay on the road
  let clearWas = false; const paints = [], bodyG = new THREE.Group(); turn.add(bodyG); const dents = [], uDent = { value: Array.from({ length: OWN }, () => new THREE.Vector4()), open: { value: 0 } };
  // the car's body can be dented (its wheels, drawn with the same materials, cannot: the body has a set of its own)
  if (ride.car) { const B = {}; for (const k of PARTS) if (M[k]) { B[k] = (k === 'paint' ? paint : M[k]).clone(); /* a copy loses its shader changes: give them back (the paint's road dust too) */ B[k].onBeforeCompile = M[k].onBeforeCompile; B[k].customProgramCacheKey = M[k].customProgramCacheKey; B[k].userData = M[k].userData; patchDents(B[k], k, uDent); } paints.push(B.paint); bodyG.add(partGroup(P.body, B.paint, B)); }
  else bodyG.add(partGroup(P.body, paint, M));
  // a motorcycle's fork, bars, lamp and front mudguard turn together about the steering head, and carry the front wheel
  let fork = null;
  if (P.fork) { const f = P.fork, g = new THREE.Group(); g.position.set(f.pivot[0], f.pivot[1], f.pivot[2]); const inner = new THREE.Group(); inner.add(partGroup(f.parts, paint, M)); g.add(inner); bodyG.add(g); fork = { inner, pivot: f.pivot, axis: new THREE.Vector3(f.axis[0], f.axis[1], f.axis[2]).normalize() }; }
  const wheels = P.wheels.map((w) => { const pivot = new THREE.Group(); const spin = partGroup(w.parts, paint, M); pivot.add(spin); if (w.hub) pivot.add(partGroup(w.hub, paint)); /* the brake caliper turns with the steering but does not spin */
    if (fork && w.steer) { pivot.position.set(w.x - fork.pivot[0], w.y - fork.pivot[1], w.z - fork.pivot[2]); fork.inner.add(pivot); } else { pivot.position.set(w.x, w.y, w.z); turn.add(pivot); } return { pivot, spin, radius: w.radius, steer: !!w.steer, z: w.z }; });
  let hand = null;
  if (P.steeringWheel) { const s = P.steeringWheel, g = new THREE.Group(); g.position.set(s.pivot[0], s.pivot[1], s.pivot[2]); const inner = partGroup(s.parts, paint); g.add(inner); bodyG.add(g); hand = { inner, axis: new THREE.Vector3(s.axis[0], s.axis[1], s.axis[2]).normalize() }; }
  const A = P.anchors || {}, at = (a) => (a ? [-a[0], a[1], -a[2]] : null); // into the cycle's frame: right, up, behind
  let zf = 0, zr = 0, nf = 0, nr = 0; for (const w of P.wheels) { if (w.steer) { zf += w.z; nf++; } else { zr += w.z; nr++; } } zf /= nf || 1; zr /= nr || 1;
  const car = !!ride.car, HC = car ? 0.32 : 0.3;
  const show = () => { for (let i = 0; i < OWN; i++) uDent.value[i].fromArray(i * 4 < dents.length ? dents : [0, 0, 0, 0], i * 4 < dents.length ? i * 4 : 0); };
  const api = { root, turn, bodyG, wheels, hand, hp: 100, shot: 0, flat: P.wheels.map(() => 0), get flatN() { let n = 0; for (const f of api.flat) n += f; return n; },
    // burnt out: every part in soot and rust, the glass gone
    char(on) { charred(root, on); }, fork, anchors: A, length: P.length, width: P.width, height: P.height, wheelbase: zf - zr, rearB: -zr, seat: P.anchors && P.anchors.seat ? new THREE.Vector3(...P.anchors.seat) : null, eye: at(A.eye),
    // a blow at (right, ahead) of its middle, metres; depth: how far the metal is pushed in. mend(): as new
    dents, hurt(right, ahead, depth, y = 0.5) { if (!ride.car) return false; const ok = addDent(dents, OWN, -right, ahead, y, P.length / 2, P.width / 2, depth, 0.36); if (ok) show(); return ok; },
    // the colour and the dents a vehicle of the street already had when it was taken
    dress(col, list) { paint.color.set(col); for (const p of paints) p.color.set(col); dents.length = 0; dents.push(...list.slice(0, OWN * 4)); show(); },
    color: () => paint.color.getHex(),
    clear(on) { if (on === clearWas) return; clearWas = on; root.traverse((m) => { if (m.isMesh && m.userData.pane) m.visible = !on; }); }, // seen from the driver's seat: no tint on the glass
    window(on) { uDent.open.value = on ? 1 : 0; }, // the driver's side window, down while a gun is out
    mend() { api.hp = 100; api.shot = 0; api.flat.fill(0); charred(root, false); dents.length = 0; for (const v of uDent.value) v.set(0, 0, 0, 0); },
    // roll: metres travelled; delta: the front wheel's steering angle, radians, + to the right; pitch: + nose up; bodyRoll: + top to the right
    pose(roll, delta, pitch = 0, bodyRoll = 0) {
      for (const w of wheels) { w.spin.rotation.x = roll / w.radius; if (w.steer && car) w.pivot.rotation.y = -delta; }
      if (fork) fork.inner.setRotationFromAxisAngle(fork.axis, -delta);
      if (hand) hand.inner.setRotationFromAxisAngle(hand.axis, -delta * 9);
      let L = 0, Rt = 0, F = 0, B = 0; for (let i = 0; i < wheels.length; i++) { const w = wheels[i], pw = P.wheels[i], d = api.flat[i] * w.radius * 0.2; if (!(fork && w.steer)) w.pivot.position.y = pw.y - d; if (pw.x > 0.1) L = Math.max(L, d); else if (pw.x < -0.1) Rt = Math.max(Rt, d); if (pw.z > 0) F = Math.max(F, d); else B = Math.max(B, d); } const wb = Math.max(1, zf - zr), dr = car ? (0.6 * (Rt - L)) / P.width : 0, dp = (0.6 * (F - B)) / wb; /* a flat tyre lets that corner down */
      bodyG.rotation.set(-pitch + dp, 0, bodyRoll + dr); bodyG.position.set(HC * Math.sin(bodyRoll), -(L + Rt + F + B) * 0.24, HC * Math.sin(pitch));
    } };
  return api;
}

// Small pictures of the three rides for the choice on the opening screen, drawn once with a renderer of their own.
// `things` is [{ id, object, size, w, h (its length, width and height in metres) }]; an object is borrowed for the picture and handed back.
export function ridePictures(things, env, w = 480, h = 300) {
  const out = {}; let r = null;
  try {
    r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(w, h, false); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0; r.setClearColor(0x000000, 0);
    const scene = new THREE.Scene(); scene.environment = env || null; scene.environmentIntensity = 0.9; const sun = new THREE.DirectionalLight(0xfff1dc, 2.6); sun.position.set(-3, 6, -4); scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x444444, env ? 0.25 : 1.2));
    const cam = new THREE.PerspectiveCamera(26, w / h, 0.1, 100);
    for (const t of things) { const o = t.object; if (!o) continue; const parent = o.parent, vis = o.visible, px = o.position.clone(), rot = o.rotation.clone(); const hold = new THREE.Group(); scene.add(hold); hold.add(o); o.visible = true; o.position.set(0, 0, 0); o.rotation.set(0, 0, 0);
      const d = Math.max(t.h * 2.5, (t.size * 0.78 + (t.w || 0.6) * 0.62) * 1.36); cam.position.set(d * 0.62, t.h * 0.5 + d * 0.2, -d * 0.76); cam.lookAt(0, t.h * 0.47, 0); cam.updateMatrixWorld(); r.render(scene, cam);
      const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(r.domElement, 0, 0); out[t.id] = c.toDataURL('image/png');
      scene.remove(hold); o.visible = vis; o.position.copy(px); o.rotation.copy(rot); if (parent) parent.add(o); }
  } catch (e) { console.warn('ride pictures not made (' + e.message + ')'); }
  if (r) { r.dispose(); try { r.forceContextLoss(); } catch (e) { /* already gone */ } }
  return out;
}

/* The big picture of the first screen: the chosen ride from low in front, dark, with a red light behind it.
   Drawn once into the given 2D canvas by a renderer of its own, which is then let go. */
export function heroPicture(t, env, canvas) {
  let r = null; const w = canvas.width, h = canvas.height, o = t && t.object; if (!o) return false; let ok = false;
  const parent = o.parent, vis = o.visible, px = o.position.clone(), rot = o.rotation.clone(), hold = new THREE.Group();
  try {
    r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(w, h, false); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.05; r.setClearColor(0x000000, 0);
    const scene = new THREE.Scene(); scene.environment = env || null; scene.environmentIntensity = 0.3;
    const key = new THREE.DirectionalLight(0xdfe8ff, 1.7); key.position.set(3.5, 5, -5); const rimA = new THREE.DirectionalLight(0xff2436, 14); rimA.position.set(-6, 2.2, 3.5); const rimB = new THREE.DirectionalLight(0xff2436, 9); rimB.position.set(6, 4, 5);
    scene.add(key, rimA, rimB, new THREE.HemisphereLight(0x8fa4c8, 0x1a0508, env ? 0.35 : 1.2), hold);
    hold.add(o); o.visible = true; o.position.set(0, 0, 0); o.rotation.set(0, 0, 0);
    const fov = 30, cam = new THREE.PerspectiveCamera(fov, w / h, 0.1, 200), tall = t.h > t.size * 0.8;
    const half = Math.max(t.h * 0.54, (t.size * (tall ? 0.46 : 0.36) + (t.w || 0.6) * 0.46) / (w / h)), d = half / Math.tan(fov * Math.PI / 360) * 0.94;
    cam.position.set(d * (tall ? 0.5 : 0.42), t.h * 0.3, -d * 0.9); cam.lookAt(0, half * 0.84, 0); /* stood on the bottom edge of the picture */ cam.updateMatrixWorld(); r.render(scene, cam);
    const g = canvas.getContext('2d'); g.clearRect(0, 0, w, h); g.drawImage(r.domElement, 0, 0); ok = true;
  } catch (e) { console.warn('hero picture not made (' + e.message + ')'); }
  hold.remove(o); o.visible = vis; o.position.copy(px); o.rotation.copy(rot); if (parent) parent.add(o);
  if (r) { r.dispose(); try { r.forceContextLoss(); } catch (e) { /* already gone */ } }
  return ok;
}
