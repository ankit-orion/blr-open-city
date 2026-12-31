import { THREE } from './core.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Everything done to the picture after the city has been drawn. The scene is drawn once into an anti-aliased buffer with a depth
// texture. From the depth alone comes the occlusion that darkens creases and the ground under things (worked out and blurred at half
// size), the haze that lies between the eye and whatever is far off, warmer towards the sun, and the shafts of light round trees and
// roofs. Bright things bleed a little light into what is next to them. Last come the exposure curve, the colour and a light sharpening.
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const AO_FRAG = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uInvProj; uniform vec2 uPx; uniform vec2 uProj; uniform float uRadius, uIntensity;
// (always at the middle of a pixel of the depth picture, or flat ground comes out in steps)
vec3 viewPos(vec2 uv) { uv = (floor(uv / uPx) + 0.5) * uPx; float d = texture2D(tDepth, uv).x; vec4 p = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
void main() {
  vec2 uv0 = (floor(vUv / uPx - 0.25) + 0.5) * uPx; float d0 = texture2D(tDepth, uv0).x; if (d0 >= 0.99999) { gl_FragColor = vec4(1.0, 1e5, 0.0, 1.0); return; }
  vec3 p = viewPos(uv0); float dist = -p.z; if (dist > 260.0) { gl_FragColor = vec4(1.0, dist, 0.0, 1.0); return; }
  // normal from the nearer neighbour on each axis, so edges do not smear
  vec3 l = viewPos(uv0 - vec2(uPx.x, 0.0)), r = viewPos(uv0 + vec2(uPx.x, 0.0)), u = viewPos(uv0 + vec2(0.0, uPx.y)), dn = viewPos(uv0 - vec2(0.0, uPx.y));
  vec3 dx = abs(r.z - p.z) < abs(p.z - l.z) ? r - p : p - l; vec3 dy = abs(u.z - p.z) < abs(p.z - dn.z) ? u - p : p - dn; vec3 n = normalize(cross(dx, dy));
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); float ang = noise * 6.2831853;
  float R = min(uRadius, 0.18 * dist / uProj.y); /* near by it reaches less far, so that a wall beside the road keeps its colour */ vec2 rUv = R * uProj * 0.5 / dist; float r2 = R * R; float sum = 0.0; const int N = 11;
  for (int i = 0; i < N; i++) { float t = (float(i) + 0.5 + noise * 0.5) / float(N); float a = ang + float(i) * 2.3999632; vec2 o = vec2(cos(a), sin(a)) * t;
    vec3 q = viewPos(uv0 + o * rUv); vec3 v = q - p; float vv = dot(v, v); float vn = dot(v, n) - 0.012 * dist - 0.01; float f = max(r2 - vv, 0.0); sum += f * f * f * max(vn / (vv + 0.01), 0.0); }
  float ao = max(0.0, 1.0 - uIntensity * 5.0 * sum / (float(N) * r2 * r2 * r2));
  ao = mix(ao, 1.0, max(smoothstep(140.0, 260.0, dist), 1.0 - smoothstep(1.2, 2.8, dist))); // and none on what is right in front of the eye (a bonnet, the hands): it would take their own curves for creases
  gl_FragColor = vec4(ao, dist, 0.0, 1.0);
}`;
// the grain of the occlusion is smoothed over four by four of its own pixels, never across an edge
const BLUR_FRAG = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tAO; uniform vec2 uPx;
void main() { vec2 a0 = texture2D(tAO, vUv).xy; float ao = 0.0, w = 0.0;
  for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) { vec2 s = texture2D(tAO, vUv + (vec2(float(x), float(y)) + 0.5) * uPx).xy; float k = 1.0 / (0.02 + abs(s.y - a0.y) / (0.04 * a0.y + 0.02)); ao += s.x * k; w += k; }
  gl_FragColor = vec4(ao / w, a0.y, 0.0, 1.0); }`;
// first step of the glow: a quarter of the size, only what is brighter than a sunlit wall, single hot pixels held back
const BRIGHT_FRAG = /* glsl */`
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uT;
vec3 tap(vec2 o) { vec3 c = min(texture2D(tSrc, vUv + o * uPx).rgb, vec3(24.0)); float l = max(c.r, max(c.g, c.b)); return c * (max(l - uT, 0.0) / max(l, 1e-4)) / (1.0 + l * 0.25); }
void main() { gl_FragColor = vec4((tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0))) * 0.25, 1.0); }`;
const DOWN_FRAG = /* glsl */`
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx;
void main() { vec3 c = texture2D(tSrc, vUv).rgb * 4.0; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0); c += texture2D(tSrc, vUv + o * uPx).rgb; } gl_FragColor = vec4(c / 8.0, 1.0); }`;
const UP_FRAG = /* glsl */`
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uK;
void main() { vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0); c += texture2D(tSrc, vUv + o * uPx).rgb * 2.0; } c += texture2D(tSrc, vUv + vec2(uPx.x * 2.0, 0.0)).rgb + texture2D(tSrc, vUv - vec2(uPx.x * 2.0, 0.0)).rgb + texture2D(tSrc, vUv + vec2(0.0, uPx.y * 2.0)).rgb + texture2D(tSrc, vUv - vec2(0.0, uPx.y * 2.0)).rgb; gl_FragColor = vec4(c / 12.0 * uK, 1.0); }`;
// shafts: the open sky round the sun, drawn out away from it
const SHAFT_FRAG = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tDepth; uniform vec2 uSunUv; uniform float uAspect;
void main() { vec2 d = (uSunUv - vUv) * 0.75 / 20.0; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec2 p = vUv + d * j; float s = 0.0, k = 1.0, w = 0.0;
  for (int i = 0; i < 20; i++) { vec2 e = (p - uSunUv) * vec2(uAspect, 1.0); float sky = step(0.99999, texture2D(tDepth, clamp(p, 0.001, 0.999)).x) * exp(-dot(e, e) * 5.0); s += sky * k; w += k; k *= 0.95; p += d; }
  gl_FragColor = vec4(vec3(s / w), 1.0); }`;
const OUT_FRAG = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tColor, tAO, tDepth, tBloom, tShaft; uniform vec2 uPx, uAoPx; uniform float uOn, uBloom, uShaft, uSharp, uHazeK; uniform vec3 uGrade, uSun, uSunCol, uHaze; uniform mat4 uInvProj, uCam;
void main() {
  vec3 c = texture2D(tColor, vUv).rgb;
  { vec3 a = texture2D(tColor, vUv + vec2(uPx.x, 0.0)).rgb, b = texture2D(tColor, vUv - vec2(uPx.x, 0.0)).rgb, e = texture2D(tColor, vUv + vec2(0.0, uPx.y)).rgb, f = texture2D(tColor, vUv - vec2(0.0, uPx.y)).rgb; vec3 mn = min(min(min(a, b), min(e, f)), c), mx = max(max(max(a, b), max(e, f)), c); c = clamp(c + (c - (a + b + e + f) * 0.25) * uSharp, mn, mx); }
  float dz = texture2D(tDepth, vUv).x; vec4 vp = uInvProj * vec4(vUv * 2.0 - 1.0, dz * 2.0 - 1.0, 1.0); vec3 p = vp.xyz / vp.w; float dist = length(p); vec3 dir = mat3(uCam) * (p / dist); bool sky = dz >= 0.99999;
  // occlusion: from the four nearest half-size pixels, those at the same depth counting most
  float ao = 1.0; if (!sky && uOn > 0.0) { vec2 g = vUv / uAoPx - 0.5, i = floor(g), f = g - i; float s = 0.0, w = 0.0; for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec2 q = texture2D(tAO, (i + vec2(float(x), float(y)) + 0.5) * uAoPx).xy; float k = (x == 0 ? 1.0 - f.x : f.x) * (y == 0 ? 1.0 - f.y : f.y); k = (k + 0.02) / (0.02 + abs(q.y + p.z) / (0.04 * -p.z + 0.02)); s += q.x * k; w += k; } ao = mix(1.0, s / w, uOn); }
  // occlusion bites hardest in shade and is nearly invisible in direct sun, as in life
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722)); ao = mix(ao, 1.0, smoothstep(0.6, 2.2, lum) * 0.6); c *= ao;
  // the air: thickest near the ground, pale, and lit up towards the sun
  float mu = max(dot(dir, uSun), 0.0), m2 = mu * mu, m8 = m2 * m2 * m2 * m2, m64 = pow(m8, 8.0);
  if (!sky) { float dy = dir.y * dist * 0.009, th = abs(dy) < 1e-3 ? 1.0 : (1.0 - exp(-dy)) / dy, od = uHazeK * max(dist - 12.0, 0.0) * th * exp(-max(uCam[3].y, 0.0) * 0.009); c = mix(c, uHaze + uSunCol * (m8 * 0.16 + m64 * 0.2), 1.0 - exp(-od)); }
  else c += uSunCol * (m8 * 0.035 + m64 * 0.22 + pow(m64, 14.0) * 1.6);
  c += texture2D(tBloom, vUv).rgb * uBloom; c += uSunCol * texture2D(tShaft, vUv).r * uShaft;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  { vec3 g = gl_FragColor.rgb; float l = dot(g, vec3(0.2126, 0.7152, 0.0722)); { float mx = max(g.r, max(g.g, g.b)), mn = min(g.r, min(g.g, g.b)), st = mx > 1e-3 ? (mx - mn) / mx : 0.0, warm = smoothstep(0.0, 0.22, (g.r - g.b) / max(mx, 1e-3)); g = mix(vec3(l), g, mix(uGrade.x, 1.0 + (uGrade.x - 1.0) * 0.2, warm * smoothstep(0.22, 0.55, st))); } /* more colour for sky, shade and grey things; skin, brick and bright paint, strong already, are nearly left alone */ g = mix(g, g * g * (3.0 - 2.0 * g), uGrade.y); g *= mix(vec3(0.955, 0.995, 1.06), vec3(1.04, 1.0, 0.94), smoothstep(0.03, 0.6, l)); vec2 q = vUv - 0.5; g *= 1.0 - uGrade.z * smoothstep(0.35, 0.95, dot(q, q) * 2.2); gl_FragColor.rgb = clamp(g, 0.0, 1.0); }
  #include <colorspace_fragment>
}`;

const ACC_FRAG = /* glsl */`
varying vec2 vUv; uniform sampler2D tCur, tHist; uniform vec2 uPx; uniform float uK;
void main() {
  vec3 c = texture2D(tCur, vUv).rgb; vec3 mn = c, mx = c;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 s = texture2D(tCur, vUv + vec2(float(x), float(y)) * uPx).rgb; mn = min(mn, s); mx = max(mx, s); }
  vec3 h = clamp(texture2D(tHist, vUv).rgb, mn, mx);
  gl_FragColor = vec4(mix(c, h, uK), 1.0);
}`;

export function makePost(renderer, scene, camera, { sunDir, haze } = {}) {
  const full = new THREE.Vector2(), size = new THREE.Vector2(), aoSize = new THREE.Vector2(); let scale = 1;
  const measure = () => { renderer.getDrawingBufferSize(full); size.set(Math.max(2, Math.round(full.x * scale)), Math.max(2, Math.round(full.y * scale))); aoSize.set(Math.ceil(size.x / 2), Math.ceil(size.y / 2)); }; measure();
  const HF = THREE.HalfFloatType, flat = (o = {}) => new THREE.WebGLRenderTarget(2, 2, { type: HF, depthBuffer: false, ...o }), nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RGFormat };
  const small = renderer.extensions.has('EXT_color_buffer_float'), rt = new THREE.WebGLRenderTarget(size.x, size.y, { ...(!small ? { type: HF } : { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat }) /* three small floats in the room of one: no less to see, half the memory to move */, samples: 4, depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType) });
  const aoRT = flat(nearest), aoRT2 = flat(nearest), shaftRT = flat(), LV = 5, dn = Array.from({ length: LV }, () => flat());
  const U = (o) => { const u = {}; for (const k in o) u[k] = { value: o[k] }; return u; }, V2 = () => new THREE.Vector2(), mat = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, uniforms: U(uniforms), ...extra });
  const aoMat = mat(AO_FRAG, { tDepth: rt.depthTexture, uInvProj: new THREE.Matrix4(), uPx: V2(), uProj: V2(), uRadius: 0.9, uIntensity: 1.15 }), blurMat = mat(BLUR_FRAG, { tAO: aoRT.texture, uPx: V2() });
  const brightMat = mat(BRIGHT_FRAG, { tSrc: rt.texture, uPx: V2(), uT: 1.15 }), downMat = mat(DOWN_FRAG, { tSrc: null, uPx: V2() }), upMat = mat(UP_FRAG, { tSrc: null, uPx: V2(), uK: 0.9 }, { blending: THREE.AdditiveBlending, transparent: true });
  const shaftMat = mat(SHAFT_FRAG, { tDepth: rt.depthTexture, uSunUv: V2(), uAspect: 1 });
  const outMat = mat(OUT_FRAG, { tColor: rt.texture, tAO: aoRT2.texture, tDepth: rt.depthTexture, tBloom: dn[0].texture, tShaft: shaftRT.texture, uPx: V2(), uAoPx: V2(), uOn: 1, uBloom: 0.05, uShaft: 0, uSharp: 0.85, uHazeK: 0.0013, uGrade: new THREE.Vector3(1.36, 0.22, 0.22), uSun: sunDir || new THREE.Vector3(0, 1, 0), uSunCol: new THREE.Color(1.0, 0.76, 0.48), uHaze: haze || new THREE.Color(0.6, 0.65, 0.7), uInvProj: new THREE.Matrix4(), uCam: new THREE.Matrix4() }, { toneMapped: true });
  // temporal smoothing, used only in the slow aerial opening: steadies sub-pixel shimmer on distant windows and roofs
  let accA = null, accB = null, hasHist = false; const accMat = mat(ACC_FRAG, { tCur: rt.texture, tHist: null, uPx: V2(), uK: 0 });
  const fit = () => { rt.setSize(size.x, size.y); aoRT.setSize(aoSize.x, aoSize.y); aoRT2.setSize(aoSize.x, aoSize.y); shaftRT.setSize(Math.ceil(size.x / 4), Math.ceil(size.y / 4)); dn.forEach((d, i) => d.setSize(Math.max(2, Math.round(size.x / (4 << i))), Math.max(2, Math.round(size.y / (4 << i))))); if (accA) { accA.setSize(size.x, size.y); accB.setSize(size.x, size.y); } hasHist = false; }; fit();
  const quad = new FullScreenQuad(aoMat), draw = (m, to) => { quad.material = m; renderer.setRenderTarget(to); quad.render(renderer); }, S = new THREE.Vector3(), F = new THREE.Vector3();
  const api = { enabled: true, smooth: 0, shafts: 0.14, ao: aoMat.uniforms, out: outMat.uniforms, bright: brightMat.uniforms, get scale() { return scale; }, get target() { return rt; }, setSamples(n) { if (rt.samples === n) return; rt.samples = n; rt.dispose(); },
    setSize() { measure(); fit(); }, setScale(k) { if (k === scale) return; scale = k; measure(); fit(); },
    render() {
      if (!api.enabled) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
      const auto = renderer.autoClear, O = outMat.uniforms, A = aoMat.uniforms; renderer.setRenderTarget(rt); renderer.render(scene, camera); let src = rt.texture;
      A.uInvProj.value.copy(camera.projectionMatrixInverse); A.uPx.value.set(1 / size.x, 1 / size.y); A.uProj.value.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]);
      if (O.uOn.value > 0) { draw(aoMat, aoRT); blurMat.uniforms.uPx.value.set(1 / aoSize.x, 1 / aoSize.y); draw(blurMat, aoRT2); }
      if (api.smooth > 0.01) { if (!accA) { accA = flat(); accB = flat(); accA.setSize(size.x, size.y); accB.setSize(size.x, size.y); } accMat.uniforms.tHist.value = accB.texture; accMat.uniforms.uK.value = hasHist ? api.smooth : 0; accMat.uniforms.uPx.value.set(1 / size.x, 1 / size.y); draw(accMat, accA); src = accA.texture; const t = accA; accA = accB; accB = t; hasHist = true; }
      else { hasHist = false; if (accA) { accA.dispose(); accB.dispose(); accA = accB = null; } }
      // the glow, down five steps and up again
      brightMat.uniforms.tSrc.value = src; brightMat.uniforms.uPx.value.set(1 / size.x, 1 / size.y); draw(brightMat, dn[0]); for (let i = 1; i < LV; i++) { downMat.uniforms.tSrc.value = dn[i - 1].texture; downMat.uniforms.uPx.value.set(1 / dn[i - 1].width, 1 / dn[i - 1].height); draw(downMat, dn[i]); }
      renderer.autoClear = false; for (let i = LV - 1; i > 0; i--) { upMat.uniforms.tSrc.value = dn[i].texture; upMat.uniforms.uPx.value.set(1 / dn[i].width, 1 / dn[i].height); draw(upMat, dn[i - 1]); } renderer.autoClear = auto;
      // shafts, while the sun is in the picture or just outside it
      camera.getWorldDirection(F); const face = F.dot(O.uSun.value); let k = 0; if (face > 0.2) { S.copy(camera.position).addScaledVector(O.uSun.value, 1000).project(camera); const off = Math.max(Math.abs(S.x), Math.abs(S.y)); k = Math.max(0, Math.min(1, (1.7 - off) / 0.7)) * Math.min(1, (face - 0.2) * 3); if (k > 0) { shaftMat.uniforms.uSunUv.value.set(S.x * 0.5 + 0.5, S.y * 0.5 + 0.5); shaftMat.uniforms.uAspect.value = size.x / size.y; draw(shaftMat, shaftRT); } } O.uShaft.value = k * api.shafts;
      O.tColor.value = src; O.uPx.value.set(1 / size.x, 1 / size.y); O.uAoPx.value.set(1 / aoSize.x, 1 / aoSize.y); O.uInvProj.value.copy(camera.projectionMatrixInverse); O.uCam.value.copy(camera.matrixWorld); draw(outMat, null);
    } };
  return api;
}
