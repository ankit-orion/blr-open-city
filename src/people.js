import { TUNE } from './quality.js';
import { cast } from './early.js';
import { THREE, hash, clamp, damp, wrapPi } from './core.js';
import { makeSolid, reach } from './physics.js';
import { KERB } from './ground.js';
import { addReactions, LANDS, RUN_STRIDE } from './reactions.js';
import { addMoves } from './moves.js';
import { handTurn, elbow, reachOut, gunAt, turnTo, about, fingerJoints, FINGERS, THUMB } from './aimpose.js';

// People on the footpaths: scanned, motion-captured human models (Microsoft Rocketbox, MIT; see
// public/people/CREDITS.md), converted by pipeline/people/convert.mjs.
//
// Every avatar is drawn with instancing. Its clips are baked into one float texture of bone matrices
// (a row per frame, three texels per bone) and the vertex shader does the skinning, so a person costs
// no CPU beyond one matrix. Each walker follows a line along its street with a place, a heading and
// a speed of its own: it turns at the rate a person does and is only ever moved the way it faces, and
// its walk cycle advances with the ground it has actually covered, so feet stay planted (see step()).
//
// The same models, in seated clips fitted to each vehicle (pipeline/people/seated.mjs), are the riders, drivers and
// passengers of the traffic: src/traffic.js lists them every frame through people.riders, and they are drawn by the
// same instanced meshes and material as everyone else. A rider can be given a helmet, which is part of every model
// and folded away on everyone who has none.

const DIR = '/people/';
const LOD_NEAR = 8, LOD_MID = 34, SHADOW_R = 75;   // metres from the rider
const NORMAL = 1.5;        // strength of the cloth and skin relief; 1 is as Rocketbox made it (green up, as three.js expects)
const CAPS = [28, 56, 72], SHADOW_CAP = 110;
// What a person's clothes are multiplied by (skin, hair and faces are left alone). Mostly none; light clothes show it, dark ones barely.
const KHAKI = [0.8, 0.68, 0.44]; // tint -1: the uniform shirt of an auto driver, over a light shirt
const TINTS = [[1, 1, 1], [1, 1, 1], [1, 1, 1], [0.84, 0.91, 1], [1, 0.9, 0.82], [0.88, 1, 0.9], [1, 0.95, 0.78], [0.8, 0.8, 0.84], [0.96, 0.85, 0.96], [0.74, 0.8, 0.92], [1, 0.84, 0.86], [0.9, 0.86, 0.78]];

const VERT_HEAD = /* glsl */`
uniform highp sampler2D uAnim; uniform float uTime; uniform float uPropRow; uniform vec3 uHelmC; uniform vec3 uHelmR; uniform vec4 uHelmRim; uniform vec3 uFullC; uniform vec3 uFullR;
attribute vec4 aAnim; attribute vec4 aSkinI; attribute vec4 aSkinW; attribute float aOp; attribute vec4 aTint; varying float vOp; varying vec3 vTint; varying float vSkin; varying float vSuit; varying vec3 vBind;
// helmet shells: aTint.w picks one (0 is no helmet); 16 more than that and the person is in the riding suit (its full-face helmet takes the same colours)
const vec3 P_HELM[8] = vec3[8](vec3(0.025, 0.025, 0.028), vec3(0.025, 0.025, 0.028), vec3(0.78, 0.78, 0.76), vec3(0.42, 0.03, 0.03), vec3(0.03, 0.09, 0.3), vec3(0.3, 0.31, 0.33), vec3(0.72, 0.5, 0.03), vec3(0.06, 0.06, 0.07));
vec4 pR0, pR1, pR2;
void pBone(float b, float w, int f0, int f1, float t) {
  int x = int(b + 0.5) * 3;
  pR0 += w * mix(texelFetch(uAnim, ivec2(x, f0), 0), texelFetch(uAnim, ivec2(x, f1), 0), t);
  pR1 += w * mix(texelFetch(uAnim, ivec2(x + 1, f0), 0), texelFetch(uAnim, ivec2(x + 1, f1), 0), t);
  pR2 += w * mix(texelFetch(uAnim, ivec2(x + 2, f0), 0), texelFetch(uAnim, ivec2(x + 2, f1), 0), t);
}
void pSkin() {
  // aAnim: first row of the clip, its frame count, this person's offset in frames, frames per second
  float fr = mod(uTime * aAnim.w + aAnim.z, aAnim.y); float f = min(floor(fr), aAnim.y - 1.0); float t = clamp(fr - f, 0.0, 1.0);
  int f0 = int(aAnim.x + f + 0.5), f1 = int(aAnim.x + mod(f + 1.0, aAnim.y) + 0.5);
  pR0 = vec4(0.0); pR1 = vec4(0.0); pR2 = vec4(0.0);
  pBone(aSkinI.x, aSkinW.x, f0, f1, t);
  if (aSkinW.y > 0.0) pBone(aSkinI.y, aSkinW.y, f0, f1, t);
  if (aSkinW.z > 0.0) pBone(aSkinI.z, aSkinW.z, f0, f1, t);
  if (aSkinW.w > 0.0) pBone(aSkinI.w, aSkinW.w, f0, f1, t);
}
vec3 pPos(vec3 p) { vec4 q = vec4(p, 1.0); return vec3(dot(pR0, q), dot(pR1, q), dot(pR2, q)); }
vec3 pDir(vec3 n) { return vec3(dot(pR0.xyz, n), dot(pR1.xyz, n), dot(pR2.xyz, n)); }
// Where a vertex goes. The phone exists only in the texting clip, the helmet only on a rider who has one and the riding
// gear (full-face helmet, armour, cuffs, boots) only on a rider in the suit; under a helmet, hair, a cap or a scarf that
// would stand out through the shell is pulled inside it (the shell is an ellipsoid).
vec3 pPlace(vec3 p) {
  float suit = step(15.5, aTint.w);
  if (aOp < -0.93) return abs(aAnim.x - uPropRow) > 0.5 ? vec3(0.0) : pPos(p);
  if (aOp < -0.5) return suit < 0.5 ? vec3(0.0) : pPos(p);
  if (aOp < -0.2) return aTint.w < 0.5 || suit > 0.5 ? vec3(0.0) : pPos(p);
  if (suit > 0.5) { if ((aOp > 0.1 && aOp < 0.3) || aOp > 0.9) { vec3 q = (p - uFullC) / uFullR; float l = length(q); if (l > 0.84 && l < 2.4) p = uFullC + uFullR * q * (0.84 / l); } }
  else if (aTint.w > 0.5) { vec3 q = (p - uHelmC) / uHelmR; float l = length(q);
    if (l > 0.9 && l < 1.9) { float rim = mix(uHelmRim.y, uHelmRim.x, smoothstep(uHelmRim.z, uHelmRim.w, q.z / max(length(q.xz), 1e-4))); if (q.y / l > rim + 0.03) p = uHelmC + uHelmR * q * (0.9 / l); } }
  return pPos(p);
}
`;
// What the fragment shader adds to the standard material. FX (shared by every model) scales each part, so the test page can
// switch them off: x the normal map, y the roughness map, z the softer light on skin.
export const FX = { value: new THREE.Vector3(1, 1, 1) };
const FRAG_HEAD = 'varying float vOp; varying vec3 vTint; varying float vSkin; varying float vSuit; varying vec3 vBind; uniform vec3 uPeopleFx;\n';
// ---------- the riding suit ----------
// A rider in the suit (riders.add with the RIDER_SUIT flag) is the avatar that has the riding gear (pipeline/people/suit.mjs)
// with its own clothes drawn as black leather. Nothing here is a texture: the leather, its seams and the hardware are
// worked out per pixel from where the pixel is on the body in the bind pose (vBind) and the avatar's joints (uSJ: shoulder,
// elbow, wrist, knuckles, hip, knee, ankle, toe, neck, chest, pelvis, head; the left side, the right is its mirror image).
//   body      black leather over everything the body texture covers, so hands are gloves and shoes are boots (shinier,
//             with a dull rubber sole); the folds of the avatar's own clothes are kept as the folds of the leather
//   details   a metal zip down the front with a raised placket, a belt where jacket and trousers join, a stitched yoke
//             seam, ribbed stretch panels over the knees and the small of the back, two cream bands round each upper arm
//   head      everything the head texture covers is a black balaclava (only the neck shows under the helmet)
//   gear      vOp tells the kinds apart: helmet shell (gloss, in the helmet colour), visor (dark mirror), rubber trim,
//             leather-covered pads, cuffs and boot shafts, hard satin knee and shin armour
// The details are raised or sunk by pSuitH (metres), which bends the normal where the surface is lit.
const FRAG_SUIT = /* glsl */`
uniform vec3 uSJ[12];
float pSuitR = 0.5, pSuitM = 0.0, pSuitH = 0.0;
float pSeg(vec3 p, vec3 a, vec3 b, out float t) { vec3 ab = b - a; t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0); return length(p - a - ab * t); }
float pHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float pNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(pHash(i), pHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(pHash(i + vec3(0.0, 1.0, 0.0)), pHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y), mix(mix(pHash(i + vec3(0.0, 0.0, 1.0)), pHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(pHash(i + vec3(0.0, 1.0, 1.0)), pHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }
float pBand(float d, float w, float e) { return 1.0 - smoothstep(w - e, w, abs(d)); } // 1 within w of the line, gone e further in
void pSuit(inout vec3 col, vec2 uv) {
  vec3 p = vBind, q = vec3(abs(p.x), p.y, p.z); float lum = dot(col, vec3(0.3, 0.6, 0.1)), wear = pNoise(p * 38.0) * 0.6 + pNoise(p * 9.0) * 0.4, t, d;
  vec3 leather = vec3(0.021, 0.02, 0.02) * (0.85 + 0.6 * min(lum, 0.3)) * (0.88 + 0.26 * wear);
  pSuitM = 0.0; pSuitH = 0.0;
  if (vOp < -0.5) { // the gear
    if (vOp > -0.59) { col = vTint * 0.8; pSuitR = 0.13; } // helmet shell
    else if (vOp > -0.67) { col = vec3(0.085, 0.095, 0.115); pSuitR = 0.06; pSuitM = 1.0; } // visor
    else if (vOp > -0.75) { col = vec3(0.012); pSuitR = 0.75; } // rubber
    else if (vOp > -0.83) { col = leather; pSuitR = (q.y < uSJ[5].y ? 0.3 : 0.37) + 0.1 * wear; } // leather-covered: the boot shafts are polished
    else { col = vec3(0.017); pSuitR = 0.31; d = pSeg(q, uSJ[5], uSJ[6], t); pSuitH -= 0.0012 * pBand((t - 0.07) * length(uSJ[6] - uSJ[5]), 0.0025, 0.002); } // hard armour, with the joint between knee cup and shin plate
    return; }
  if (uv.x > 0.5) { col = vec3(0.011); pSuitR = 0.92; return; } // the head and neck: a balaclava
  col = leather; pSuitR = 0.38 + 0.12 * wear;
  if (q.y < uSJ[6].y + 0.03) { if (q.y < 0.03) { col *= 0.7; pSuitR = 0.85; } else pSuitR = 0.27 + 0.08 * wear; } // boots, and their soles
  d = pSeg(q, uSJ[0], uSJ[1], t); // two bands round the upper arm
  if (d < 0.1 && q.x > uSJ[0].x + 0.05) { float L = length(uSJ[1] - uSJ[0]), s = max(pBand((t - 0.6) * L, 0.0085, 0.002), pBand((t - 0.71) * L, 0.0085, 0.002)); col = mix(col, vec3(0.5, 0.47, 0.41) * (0.8 + 0.3 * wear), s); pSuitH += 0.0005 * s; }
  if (q.x < 0.24 && q.y > uSJ[10].y - 0.02 && q.y < uSJ[8].y) { // the trunk
    if (p.z > 0.0) { float z = pBand(p.x, 0.0045, 0.0015) * step(uSJ[10].y + 0.07, p.y) * step(p.y, uSJ[8].y - 0.03), teeth = mix(0.5, 0.5 + 0.5 * sin(p.y * 2200.0), clamp(1.0 - fwidth(p.y) * 700.0, 0.0, 1.0));
      col = mix(col, vec3(0.45, 0.44, 0.42) * (0.55 + 0.45 * teeth), z); pSuitM = z; pSuitR = mix(pSuitR, 0.32, z); pSuitH += 0.0012 * z + 0.0012 * pBand(p.x, 0.017, 0.004) * step(uSJ[10].y + 0.07, p.y); }
    float belt = pBand(p.y - (uSJ[10].y + 0.085), 0.019, 0.004); pSuitH += 0.0016 * belt; pSuitR = mix(pSuitR, 0.3, belt);
    pSuitH -= 0.001 * pBand(p.y - (uSJ[0].y - 0.05), 0.0024, 0.002); // yoke seam
    if (p.z < 0.0 && q.x < 0.15) { float y = p.y - uSJ[10].y; pSuitH += 0.0011 * smoothstep(0.125, 0.14, y) * (1.0 - smoothstep(0.24, 0.255, y)) * smoothstep(0.15, 0.13, q.x) * (0.5 + 0.5 * sin(y * 299.2)); } }
  d = pSeg(q, uSJ[4], uSJ[5], t); // ribs over the knee
  if (d < 0.13 && q.y < uSJ[4].y - 0.05) { float y = q.y - uSJ[5].y; pSuitH += 0.0012 * smoothstep(0.075, 0.09, y) * (1.0 - smoothstep(0.2, 0.215, y)) * smoothstep(0.0, 0.03, p.z - mix(uSJ[4].z, uSJ[5].z, t)) * (0.5 + 0.5 * sin(y * 314.2)); }
}
`;
// roughness: the blue channel of the normal atlas; without that atlas, two plain levels
const FRAG_ROUGH = `
float roughnessFactor = roughness;
#ifdef USE_NORMALMAP
  vec4 pNR = texture2D( normalMap, vNormalMapUv );
  roughnessFactor = mix( 0.82, pNR.b, uPeopleFx.y );
#else
  roughnessFactor = mix( 0.82, mix( 0.8, 0.56, vSkin ), uPeopleFx.y );
#endif
if ( vSuit > 0.5 ) roughnessFactor = pSuitR;
`;
// normal: x and y from the atlas, z rebuilt
const FRAG_NORMAL = `
float pCav = 1.0; // how far the relief leans here: folds and the hollows of a face take less of the sky
#ifdef USE_NORMALMAP_TANGENTSPACE
  vec3 mapN = vec3( pNR.xy * 2.0 - 1.0, 0.0 );
  mapN.xy *= normalScale * uPeopleFx.x * ( vSuit > 0.5 ? 0.75 : 1.0 );
  mapN.z = sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) );
  pCav = mix( 0.66, 1.0, smoothstep( 0.62, 0.985, mapN.z ) );
  normal = normalize( tbn * mapN );
#endif
if ( vSuit < 0.5 ) { // close to, cloth shows its weave and skin its pores; a little further off cloth is still not perfectly even. Each fades out before it is finer than a pixel
  vec3 pB = vBind; float pPx = max( fwidth( pB.x ), max( fwidth( pB.y ), fwidth( pB.z ) ) ), pCloth = step( 0.3, vOp ) * step( vOp, 0.45 );
  float pH = pCloth * 0.0008 * ( pNoise( pB * 55.0 ) - 0.5 ) * saturate( 1.0 - pPx * 70.0 )
    + pCloth * 0.00005 * saturate( 1.0 - pPx * 1500.0 ) * sin( pB.x * 7000.0 + pB.z * 3100.0 ) * sin( pB.y * 7000.0 )
    + vSkin * 0.00007 * ( pNoise( pB * 1100.0 ) - 0.5 ) * saturate( 1.0 - pPx * 950.0 );
  vec3 pSp = - vViewPosition, pSx = dFdx( pSp ), pSy = dFdy( pSp ), pR1 = cross( pSy, normal ), pR2 = cross( normal, pSx ); float pDet = dot( pSx, pR1 );
  normal = normalize( abs( pDet ) * normal - sign( pDet ) * ( dFdx( pH ) * pR1 + dFdy( pH ) * pR2 ) ); }
if ( vSuit > 0.5 ) { // the suit's raised and sunk details: the normal leans down the slope of pSuitH
  vec3 pSp = - vViewPosition, pSx = dFdx( pSp ), pSy = dFdy( pSp ), pR1 = cross( pSy, normal ), pR2 = cross( normal, pSx ); float pDet = dot( pSx, pR1 );
  normal = normalize( abs( pDet ) * normal - sign( pDet ) * ( dFdx( pSuitH ) * pR1 + dFdy( pSuitH ) * pR2 ) ); }
`;
// skin only: light from the sun reaches a little past the edge of the lit side, and reddens there, as it does through real skin
const FRAG_WRAP = `
		{ float pN = dot( geometryNormal, directLight.direction );
		  reflectedLight.directDiffuse += ( vSkin * uPeopleFx.z * 0.8 ) * directLight.color * max( saturate( ( pN + 0.4 ) / 1.4 ) / 1.4 - saturate( pN ), 0.0 ) * vec3( 1.0, 0.42, 0.3 ) * diffuseColor.rgb * RECIPROCAL_PI; }
`;
// skin only: a little more of the light from the sky and the street, slightly warm, so a face in shade does not go grey
const FRAG_FILL = `
  reflectedLight.indirectDiffuse *= ( 1.0 + ( vSkin * uPeopleFx.z ) * vec3( 0.2, 0.11, 0.05 ) ) * pCav; reflectedLight.directDiffuse *= mix( 1.0, pCav, 0.45 );
#if defined( RE_IndirectDiffuse )
  { // the edge turned away from the eye catches the sky: it is what lifts a figure off the street behind it
    float pRim = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 ) * ( 1.0 - vSuit );
    reflectedLight.indirectDiffuse += irradiance * ( diffuseColor.rgb * ( pRim * 1.1 ) + vec3( pRim * pRim * 0.035 ) ) * RECIPROCAL_PI; }
#endif
`;
// the riding suit: black leather under a deep blue sky reads as navy, so the sky it takes in and mirrors is made grey (the motorbike does the same, see knuckle.js)
const FRAG_BLACK = `#include <lights_fragment_maps>
  if ( vSuit > 0.5 ) { const vec3 pLW = vec3( 0.2126, 0.7152, 0.0722 ); radiance = mix( vec3( dot( radiance, pLW ) ), radiance, 0.08 ); irradiance = mix( vec3( dot( irradiance, pLW ) ), irradiance, 0.08 ); }
`;
function lightsChunk() {
  const c = THREE.ShaderChunk.lights_fragment_begin, call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const k = c.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), j = k < 0 ? -1 : c.indexOf(call, k);
  return j < 0 ? c : c.slice(0, j + call.length) + FRAG_WRAP + c.slice(j + call.length);
}
function patch(mat, uniforms, animTex, opacity, propRow, helmet, suit) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime; sh.uniforms.uAnim = { value: animTex }; sh.uniforms.uPropRow = { value: propRow }; sh.uniforms.uPeopleFx = FX;
    sh.uniforms.uHelmC = { value: new THREE.Vector3().fromArray(helmet ? helmet.c : [0, 99, 0]) }; sh.uniforms.uHelmR = { value: new THREE.Vector3().fromArray(helmet ? helmet.r : [1, 1, 1]) }; sh.uniforms.uHelmRim = { value: new THREE.Vector4().fromArray(helmet ? helmet.rim : [0, 0, 0, 1]) };
    sh.uniforms.uFullC = { value: new THREE.Vector3().fromArray(suit ? suit.helmet.c : [0, 99, 0]) }; sh.uniforms.uFullR = { value: new THREE.Vector3().fromArray(suit ? suit.helmet.r : [1, 1, 1]) }; sh.uniforms.uSJ = { value: Array.from({ length: 12 }, (_, i) => new THREE.Vector3().fromArray(suit && suit.joints[i] ? suit.joints[i] : [0, 0, 0])) };
    // aOp: 1 cut-out hair, -1 the phone, -0.39 the helmet, -0.55 to -0.87 riding gear (shell, visor, rubber, leather, armour), 0.39 clothing (takes the tint), 0.2 the head where it is not skin, 0 skin
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_HEAD).replace('void main() {', 'void main() {\n  pSkin(); vOp = aOp; vSuit = step(15.5, aTint.w); vBind = position; vTint = aOp < -0.2 && aOp > -0.93 ? P_HELM[int(aTint.w + 0.5) & 7] : mix(vec3(1.0), aTint.rgb, step(0.3, aOp) * step(aOp, 0.45)); vSkin = step(-0.05, aOp) * step(aOp, 0.1) * (1.0 - vSuit);')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal = pDir(objectNormal);').replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed = pPlace(transformed);');
    const lit = sh.fragmentShader.includes('#include <lights_fragment_begin>');
    // hair cards and lashes: their cut-out is stored a quarter of the atlas to the right of their colour
    if (sh.fragmentShader.includes('#include <map_fragment>')) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_HEAD + (lit ? FRAG_SUIT : ''))
      .replace('#include <map_fragment>', '#include <map_fragment>\n  ' + (lit ? 'if (vSuit > 0.5) pSuit(diffuseColor.rgb, vMapUv); else ' : '') + 'diffuseColor.rgb *= vTint; if ( vSkin > 0.5 ) { float pL = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ); diffuseColor.rgb = mix( vec3( pL ), diffuseColor.rgb, 0.84 ) * 0.95; }' + (opacity ? '\n  if (vOp > 0.5) diffuseColor.a = pow(texture2D(map, vMapUv + vec2(0.25, 0.0)).g, 0.4545);' : ''));
    if (lit) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', FRAG_ROUGH).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  if ( vSuit > 0.5 ) metalnessFactor = pSuitM;').replace('#include <normal_fragment_maps>', FRAG_NORMAL)
      .replace('#include <lights_fragment_begin>', lightsChunk()).replace('#include <lights_fragment_maps>', FRAG_BLACK).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + FRAG_FILL);
  };
  mat.customProgramCacheKey = () => 'people6' + (opacity ? 1 : 0) + (mat.normalMap ? 'n' : '');
  return mat;
}

async function loadAvatar(entry, uniforms, skel, moves) {
  // the normal and roughness atlas is optional: without it the person is drawn smooth
  const [buf, tex, ntex] = await Promise.all([fetch(DIR + entry.name + '.bin').then((r) => { if (!r.ok) throw new Error(r.status + ' ' + entry.name + '.bin'); return r.arrayBuffer(); }), new THREE.TextureLoader().loadAsync(DIR + entry.name + '.jpg'),
    new THREE.TextureLoader().loadAsync(DIR + entry.name + '_n.jpg').catch(() => { console.warn('people: no normal map for ' + entry.name); return null; })]);
  if (new TextDecoder().decode(new Uint8Array(buf, 0, 4)) !== 'PPL1') throw new Error(entry.name + '.bin is not a people file');
  const jl = new DataView(buf).getUint32(4, true); const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jl))); const base = 8 + jl;
  const sec = (k, T) => new T(buf, base + meta.sec[k][0], meta.sec[k][1]);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  if (ntex) { ntex.colorSpace = THREE.NoColorSpace; ntex.anisotropy = 4; ntex.wrapS = ntex.wrapT = THREE.ClampToEdgeWrapping; }
  const attrs = { position: new THREE.BufferAttribute(sec('pos', Float32Array), 3), uv: new THREE.BufferAttribute(sec('uv', Uint16Array), 2, true), aSkinI: new THREE.BufferAttribute(sec('si', Uint8Array), 4), aSkinW: new THREE.BufferAttribute(sec('sw', Uint8Array), 4, true) };
  const nb = new THREE.InterleavedBuffer(sec('nrm', Int8Array), 4); attrs.normal = new THREE.InterleavedBufferAttribute(nb, 3, 0, true); attrs.aOp = new THREE.InterleavedBufferAttribute(nb, 1, 3, true);
  if (skel && !skel.f) skel.f = fingerJoints(sec('pos', Float32Array), sec('si', Uint8Array), sec('sw', Uint8Array), skel); /* the knuckles, for a hand that closes round a grip */
  const body = [sec('pos', Float32Array), sec('si', Uint8Array), sec('sw', Uint8Array), sec('nrm', Int8Array), skel], frames = addReactions(meta, addMoves(meta, sec('anim', Uint16Array), ...body, moves), ...body); // with the recorded run and brisk walk of src/moves.js and the stumbles and falls of src/reactions.js behind the recorded clips
  const anim = new THREE.DataTexture(frames, meta.animSize[0], meta.animSize[1], THREE.RGBAFormat, THREE.HalfFloatType); anim.minFilter = anim.magFilter = THREE.NearestFilter; anim.generateMipmaps = false; anim.needsUpdate = true;
  const mat = patch(new THREE.MeshStandardMaterial({ map: tex, normalMap: ntex, normalScale: new THREE.Vector2(NORMAL, NORMAL), roughness: 0.82, metalness: 0, side: THREE.FrontSide, shadowSide: THREE.DoubleSide, alphaTest: meta.opacity ? 0.5 : 0, alphaToCoverage: !!meta.opacity }), uniforms, anim, meta.opacity, meta.propRow ?? -1, meta.helmet, meta.suit);
  const depth = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), uniforms, anim, false, meta.propRow ?? -1, meta.helmet, meta.suit);
  const mk = (lod, cap, shadowOnly) => {
    const g = new THREE.BufferGeometry(); for (const k in attrs) g.setAttribute(k, attrs[k]); g.setIndex(new THREE.BufferAttribute(sec('i' + lod, Uint16Array), 1));
    const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aAnim', a);
    const tc = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4).fill(1), 4); for (let i = 0; i < cap; i++) tc.array[i * 4 + 3] = 0; /* clothes tint, and which helmet (0: none) */ tc.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aTint', tc);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.3); g.boundingBox = new THREE.Box3(new THREE.Vector3(-0.9, 0, -0.9), new THREE.Vector3(0.9, 1.9, 0.9));
    const im = new THREE.InstancedMesh(g, mat, cap); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.frustumCulled = false; im.castShadow = shadowOnly; im.receiveShadow = !shadowOnly; im.customDepthMaterial = depth; im.name = entry.name + (shadowOnly ? ':shadow' : ':lod' + lod);
    const m = { im, a, tc, n: 0, cap };
    // the shadow copy is drawn into the shadow map only: it holds no instances while the picture itself is drawn
    if (shadowOnly) { im.onBeforeShadow = () => { im.count = m.n; }; im.onAfterShadow = () => { im.count = 0; }; }
    return m;
  };
  const clips = {}; for (const c of meta.clips) clips[c.id] = c;
  return { name: entry.name, sex: meta.sex, meta, clips, walks: meta.clips.filter((c) => c.kind === 'walk'), idles: meta.clips.filter((c) => c.kind === 'idle'), lods: [mk(0, CAPS[0], false), mk(1, CAPS[1], false), mk(2, CAPS[2], false)], shadow: mk(2, SHADOW_CAP, true), mat, depth, tex, ntex, anim, skel };
}

// The models and the instanced meshes that draw them. Between begin() and end(), add() places one person.
export async function loadCrowd({ scene, uniforms }) {
  const group = new THREE.Group(); group.name = 'people'; scene.add(group);
  let index = null; try { const r = await fetch(DIR + 'index.json'); if (!r.ok) throw new Error(r.status + ' index.json'); index = await r.json(); } catch (e) { console.warn('people: no models (' + e.message + ')'); }
  const small = (f) => fetch(DIR + f).then((r) => (r.ok ? r.json() : {})).catch(() => ({})), [joints, moves] = await Promise.all([small('joints.json'), small('moves.json')]); // without it people cannot be knocked over: they stand like posts
  const avatars = (await Promise.all(cast(index ? index.avatars : []).map((e) => loadAvatar(e, uniforms, joints[e.name], moves).catch((err) => { console.warn('people: skipped ' + e.name + ' (' + err.message + ')'); return null; })))).filter(Boolean);
  for (const av of avatars) { for (const l of av.lods) group.add(l.im); group.add(av.shadow.im); }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), QL = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), FW = new THREE.Vector3(0, 0, 1), AX = new THREE.Vector3(), AM = new THREE.Matrix4();
  // one instance, at the matrix M: tint -1 is khaki, helm 0 is no helmet, minLod keeps the nearest level of detail away
  const put = (av, clip, phase, rate, dist, tint, helm, minLod, shadow) => {
    let li = dist < LOD_NEAR ? 0 : dist < LOD_MID ? 1 : 2; if (li < minLod) li = minLod; while (li < 2 && av.lods[li].n >= av.lods[li].cap) li++; const l = av.lods[li]; if (l.n >= l.cap) return -1;
    const i = l.n++; l.im.setMatrixAt(i, M); l.a.setXYZW(i, clip.row, clip.frames, phase * clip.fps, clip.fps * rate); const tn = tint < 0 ? KHAKI : TINTS[tint % TINTS.length]; l.tc.setXYZW(i, tn[0], tn[1], tn[2], helm);
    const sh = av.shadow; if (shadow && crowd.shadows && sh.n < sh.cap) { const j = sh.n++; sh.im.setMatrixAt(j, M); sh.a.setXYZW(j, clip.row, clip.frames, phase * clip.fps, clip.fps * rate); sh.tc.setW(j, helm); }
    crowd.count++; return li;
  };
  // Somebody seated who points a gun: the seated pose with the chest and head turned and one arm out along aim.dir, worked out here and
  // written into the avatar's spare row of frames. M is where they sit; aim.m comes back as where the gun is.
  const lv = { D: Array.from({ length: 11 }, () => new THREE.Matrix4()), inv: new THREE.Matrix4(), B: new THREE.Matrix4(), gun: new THREE.Matrix4(), left: new THREE.Vector3(), dir: new THREE.Vector3(), up: new THREE.Vector3(), dH: new THREE.Vector3(), dR: new THREE.Vector3(), lR: new THREE.Vector3(), uR: new THREE.Vector3(), O: new THREE.Vector3(), hF: new THREE.Vector3(), hN: new THREE.Vector3(), hT: new THREE.Vector3(), CM: new THREE.Matrix4(), R1: new THREE.Matrix4(), FM: Array.from({ length: 64 }, () => new THREE.Matrix4()), fs: new Uint8Array(64), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), I: new THREE.Quaternion(), v: Array.from({ length: 12 }, () => new THREE.Vector3()) };
  // one moment of a clip (t in seconds, going round), as numbers
  const frameOf = (av, clip, t, out) => { const W = av.meta.bones * 12, d = av.anim.image.data, f = THREE.DataUtils.fromHalfFloat, fr = (((t * clip.fps) % clip.frames) + clip.frames) % clip.frames, i = Math.min(clip.frames - 1, Math.floor(fr)), u = fr - i, a = (clip.row + i) * W, b = (clip.row + ((i + 1) % clip.frames)) * W; for (let k = 0; k < W; k++) { const p = f(d[a + k]); out[k] = u > 0.001 ? p + (f(d[b + k]) - p) * u : p; } return out; };
  const store = (av, src) => { const row = av.meta.liveRow, W = av.meta.bones * 12, o0 = row * W, data = av.anim.image.data, h = THREE.DataUtils.toHalfFloat; for (let k = 0; k < W; k++) data[o0 + k] = h(src[k]); if (av.anim.version > 0 && av.anim.addUpdateRange) { av.anim.clearUpdateRanges(); av.anim.addUpdateRange(o0, W); } av.anim.needsUpdate = true; return (av.liveClip || (av.liveClip = { row, frames: 1, fps: 1, len: 1 })); };
  // base (numbers, as frameOf gives them) with the chest and head turned and the arms raised as aim says, put into out
  const raised = (av, base, M, aim, out) => { const sk = av.skel, nb = av.meta.bones;
    if (!av.part) { const G = av.part = new Uint8Array(nb), of = { Spine2: 1, Neck: 2, Head: 2, LArm: 3, LFore: 4, LHand: 5, RArm: 6, RFore: 7, RHand: 8 }, own = {}; for (const k in of) own[sk.j[k][0]] = of[k]; for (let b = 0; b < nb; b++) { let p = b; while (p >= 0 && !own[p]) p = sk.p[p]; G[b] = p >= 0 ? own[p] : 0; } }
    const { D, inv, B, dir, up, q, q2, I, v, dR, lR, uR, O } = lv, st = aim.st || 0 /* on foot. 1: a handgun in both hands, 2: a long gun in the shoulder */;
    const mat = (k, m) => { const o = sk.j[k][0] * 12; return m.set(base[o], base[o + 1], base[o + 2], base[o + 3], base[o + 4], base[o + 5], base[o + 6], base[o + 7], base[o + 8], base[o + 9], base[o + 10], base[o + 11], 0, 0, 0, 1); }, at = (k, out) => out.set(sk.j[k][1], sk.j[k][2], sk.j[k][3]).applyMatrix4(mat(k, B));
    inv.copy(M).invert(); dir.copy(aim.dir).transformDirection(inv); up.set(0, 1, 0).transformDirection(inv); lv.left.crossVectors(up, dir).normalize(); at('Spine2', v[0]); q.setFromAxisAngle(up, -aim.twist); if (aim.st) q.premultiply(q2.setFromAxisAngle(lv.left, Math.max(-0.3, Math.min(0.42, -dir.dot(up) * 0.6)) * (aim.ready ?? 1))); /* the chest goes with the gun: forward to aim down, back to aim up, or the stock would cut through it */ if (aim.rock) q.premultiply(q2.setFromAxisAngle(lv.left, -aim.rock)); /* a shot rocks the chest back */ about(D[1], q, v[0], v[0]); at('Neck', v[0]); v[1].copy(v[0]).applyMatrix4(D[1]);
    q2.setFromAxisAngle(up, -aim.look).multiply(q); if (aim.cheek) q2.premultiply(I.setFromAxisAngle(dir, 0.2 * aim.cheek)).premultiply(I.setFromAxisAngle(lv.left, 0.1 * aim.cheek)); /* the head goes down to the stock */ about(D[2], q2, v[0], v[1]);
    if (st) { /* where the gun should be, before the hands: aimed (ready 1) or carried low (0) */ const r = aim.ready, dH = lv.dH.copy(dir).addScaledVector(up, -dir.dot(up)).normalize(), X = v[11];
      if (st === 2) dR.copy(dH).multiplyScalar(0.74).addScaledVector(up, -0.6).addScaledVector(lv.left, 0.3).normalize().lerp(dir, r).normalize(); else dR.copy(dH).multiplyScalar(0.9).addScaledVector(up, 0.42).normalize().lerp(dir, r).normalize();
      lR.crossVectors(up, dR).normalize(); uR.crossVectors(dR, lR);
      if (st === 2) { at('RArm', O).applyMatrix4(D[1]); const dn = Math.max(0, -dir.dot(up)) * r; /* aimed down, the butt stays in the pocket in front of the shoulder, not on top of it */ O.addScaledVector(lv.left, 0.05).addScaledVector(up, 0.03 - 0.06 * (1 - r) - 0.09 * dn).addScaledVector(dH, 0.035 + 0.1 * dn).addScaledVector(dR, -aim.butt[1]).addScaledVector(uR, -aim.butt[0]); /* the butt in the hollow of the shoulder */ }
      else { O.copy(v[1]).addScaledVector(dir, 0.5).addScaledVector(up, 0.045).addScaledVector(lv.left, -0.03); X.copy(v[1]).addScaledVector(dH, 0.27).addScaledVector(up, -0.17).addScaledVector(lv.left, -0.02); O.lerpVectors(X, O, r); }
      O.addScaledVector(dR, -aim.back); }
    for (let ii = 0; ii < 2; ii++) { const i = aim.two || st ? 1 - ii : ii, L = i ? 'R' : 'L', sd = i ? 1 : -1, sup = (aim.two || st) && !i /* the hand that is not on the trigger */, e = sup ? aim.k[1] * (st ? aim.sup : 1) : aim.k[i], [, , S, E, H, S1, E1, H1, T, pole, N, X] = v; at(L + 'Arm', S); at(L + 'Fore', E); at(L + 'Hand', H); S1.copy(S).applyMatrix4(D[1]); E1.copy(E).applyMatrix4(D[1]); H1.copy(H).applyMatrix4(D[1]); T.copy(H); q.identity(); pole.copy(E1).sub(X.addVectors(S1, H1).multiplyScalar(0.5)).normalize();
      if (e > 0 && st && !sup) { X.copy(O).addScaledVector(dR, -0.088).addScaledVector(lR, -0.022).addScaledVector(uR, -0.004); T.lerp(X, e); handTurn(q, mat('RHand', B), 1, dR, uR); q.copy(I.identity().slerp(q, e)); X.crossVectors(dir, up).normalize().multiplyScalar(st === 2 ? 0.8 : 0.42).addScaledVector(up, -1); pole.lerp(X, e).normalize(); }
      else if (e > 0 && st) { const G = lv.gun, hF = lv.hF.fromArray(aim.holdF).transformDirection(G), hN = lv.hN.fromArray(aim.holdN).transformDirection(G); hN.addScaledVector(hF, -hN.dot(hF)).normalize(); X.fromArray(aim.hold).applyMatrix4(G).addScaledVector(hF, -0.085).addScaledVector(hN, -0.02); T.lerp(X, e); handTurn(q, mat('LHand', B), -1, hF, lv.hT.crossVectors(hN, hF)); q.copy(I.identity().slerp(q, e)); X.crossVectors(dir, up).normalize().multiplyScalar(st === 2 ? -0.3 : -0.45).addScaledVector(up, -1); pole.lerp(X, e).normalize(); }
      else if (e > 0) { if (aim.at) { X.copy(aim.at).applyMatrix4(inv).addScaledVector(dir, -aim.back); } else if (sup) { X.set(0, -0.045, aim.two - 0.07).applyMatrix4(lv.gun); X.addScaledVector(lv.left, 0.03); } else { reachOut(X, S1, dir, sd, up, 1, aim.back); if (aim.two) X.addScaledVector(dir, -0.2).addScaledVector(up, -0.055).addScaledVector(lv.left.crossVectors(up, dir).normalize(), 0.05); } T.lerp(X, e); if (sup) handTurn(q, mat(L + 'Hand', B), sd, X.copy(dir).multiplyScalar(0.8).addScaledVector(lv.left, -0.55).addScaledVector(up, 0.3).normalize(), lv.left); else handTurn(q, mat(L + 'Hand', B), sd, dir, up); q.copy(I.identity().slerp(q, e)); X.crossVectors(dir, up).normalize().multiplyScalar(sd * 0.55).addScaledVector(up, -1); if (aim.at) X.set(-sd, -0.6, 0); pole.lerp(X, e).normalize(); }
      elbow(N, S1, E1, H1, T, pole); const o = 3 + i * 3; about(D[o], turnTo(q2, X.subVectors(E1, S1).clone(), pole.subVectors(N, S1).clone()), S1, S1).multiply(D[1]); about(D[o + 1], turnTo(q2, X.subVectors(H1, E1).clone(), pole.subVectors(T, N).clone()), E1, N).multiply(D[1]); about(D[o + 2], q, H, T);
      if (i === aim.hand) { if (st) { /* the gun sits in the hand whatever the arm is doing: barrel along the knuckles, top to the thumb */ lv.CM.multiplyMatrices(D[o + 2], mat(L + 'Hand', B)); gunAt(aim.m, T, X.copy(FINGERS[sd]).transformDirection(lv.CM), pole.copy(THUMB).transformDirection(lv.CM), sd, 1); } else { X.copy(dir); if (e < 1) X.set(0, -0.75, 0).addScaledVector(dir, 0.66).normalize().lerp(dir, e).normalize(); gunAt(aim.m, T, X, up, sd, 1); } lv.gun.copy(aim.m); aim.m.premultiply(M); aim.ok = true; } }
    const fs = lv.fs; fs.fill(0); if (st && sk.f) { /* fingers closed round the grip and under the barrel */ const FA = [1.35, 1.6, 0.9], TA = [0.45, 0.5, 0.6], X = v[11], pole = v[9];
      const curl = (F, part, amt, e) => { if (!F || !(e > 0.01)) return; for (let fi = 0; fi < F.length; fi++) { const f = F[fi], c = amt[Math.min(fi, 2)] * e, A = fi ? FA : TA; lv.CM.identity(); for (let k = 0; k < f.b.length; k++) { const bn = f.b[k], o = bn * 12; B.set(base[o], base[o + 1], base[o + 2], base[o + 3], base[o + 4], base[o + 5], base[o + 6], base[o + 7], base[o + 8], base[o + 9], base[o + 10], base[o + 11], 0, 0, 0, 1); X.fromArray(f.j[k]).applyMatrix4(B); pole.fromArray(f.ax).transformDirection(B); about(lv.R1, I.setFromAxisAngle(pole, A[k] * c), X, X); lv.CM.multiply(lv.R1); lv.FM[bn].multiplyMatrices(D[part], lv.CM); fs[bn] = 1; } } };
      curl(sk.f.R, 8, aim.curl[0], 1); curl(sk.f.L, 5, aim.curl[1], aim.k[1] * aim.sup); }
    for (let b = 0; b < nb; b++) { const o = b * 12; B.set(base[o], base[o + 1], base[o + 2], base[o + 3], base[o + 4], base[o + 5], base[o + 6], base[o + 7], base[o + 8], base[o + 9], base[o + 10], base[o + 11], 0, 0, 0, 1); if (fs[b]) B.premultiply(lv.FM[b]); else if (av.part[b]) B.premultiply(D[av.part[b]]); const e = B.elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out[o + r * 4 + c] = e[c * 4 + r]; } return out; };
  // base with the hips let down by c (0..1) and the knees bent so that the feet stay where the clip put them: crouching, still or on the move
  const cr = { DB: new THREE.Matrix4(), D: Array.from({ length: 7 }, () => new THREE.Matrix4()), B: new THREE.Matrix4(), q: new THREE.Quaternion(), v: Array.from({ length: 10 }, () => new THREE.Vector3()) };
  const crouched = (av, base, c, out) => { const sk = av.skel, nb = av.meta.bones, J = sk.j; if (!J.LThigh || !J.LCalf || !J.LFoot || !J.RThigh || !J.RCalf || !J.RFoot) return base;
    if (!av.legPart) { const G = av.legPart = new Uint8Array(nb), of = { LThigh: 1, LCalf: 2, LFoot: 3, RThigh: 4, RCalf: 5, RFoot: 6 }, own = {}; for (const k in of) own[J[k][0]] = of[k]; for (let b = 0; b < nb; b++) { let p = b, g = 0; while (p >= 0 && !own[p] && g++ < 40) p = sk.p[p]; G[b] = p >= 0 && own[p] ? own[p] : 0; } }
    const { DB, D, B, q, v } = cr, [S, E, W, S1, E1, W1, N, pole, X, Y] = v, G = av.legPart;
    const at = (k, o) => { const i = J[k][0] * 12; B.set(base[i], base[i + 1], base[i + 2], base[i + 3], base[i + 4], base[i + 5], base[i + 6], base[i + 7], base[i + 8], base[i + 9], base[i + 10], base[i + 11], 0, 0, 0, 1); return o.set(J[k][1], J[k][2], J[k][3]).applyMatrix4(B); };
    at('LThigh', S); at('RThigh', E); X.addVectors(S, E).multiplyScalar(0.5); Y.copy(X); Y.y -= 0.37 * c; Y.z -= 0.1 * c; q.setFromAxisAngle(pole.set(1, 0, 0), 0.36 * c); about(DB, q, X, Y); /* the body: down, a little back, leaning forward over the knees */ D[0].copy(DB);
    for (let s = 0; s < 2; s++) { const L = s ? 'R' : 'L', o = 1 + s * 3; at(L + 'Thigh', S); at(L + 'Calf', E); at(L + 'Foot', W); S1.copy(S).applyMatrix4(DB); E1.copy(E).applyMatrix4(DB); W1.copy(W).applyMatrix4(DB); X.copy(W); pole.set(s ? -0.24 : 0.24, 0, 1).normalize(); elbow(N, S1, E1, W1, X, pole);
      about(D[o], turnTo(q, Y.subVectors(E1, S1), pole.subVectors(N, S1)), S1, S1).multiply(DB); about(D[o + 1], turnTo(q, Y.subVectors(W1, E1), pole.subVectors(X, N)), E1, N).multiply(DB); D[o + 2].makeTranslation(X.x - W.x, X.y - W.y, X.z - W.z); }
    for (let b = 0; b < nb; b++) { const o = b * 12; B.set(base[o], base[o + 1], base[o + 2], base[o + 3], base[o + 4], base[o + 5], base[o + 6], base[o + 7], base[o + 8], base[o + 9], base[o + 10], base[o + 11], 0, 0, 0, 1); B.premultiply(D[G[b]]); const e = B.elements; for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) out[o + r * 4 + k] = e[k * 4 + r]; } return out; };
  const mix = [0, 1, 2, 3].map(() => new Float32Array(1200)), canPose = (av) => av.skel && av.meta.liveRow !== undefined;
  const crowd = {
    group, avatars, count: 0, ox: 0, oz: 0, shadows: true, fx: FX.value, suited: avatars.find((a) => a.meta.suit) || null, // suited: the avatar that has the riding gear
    // ox, oz: where the people are counted from this frame, a spot near the rider (see Geo.build in core.js for why)
    begin(ox = 0, oz = 0) { crowd.ox = ox; crowd.oz = oz; group.position.set(ox, 0, oz); crowd.count = 0; for (const av of avatars) { for (const l of av.lods) l.n = 0; av.shadow.n = 0; } },
    // dist: metres from the eye, which picks the level of detail. phase is in seconds of the clip.
    add(av, clip, x, y, z, angle, scale, wide, phase, rate, dist, tint = 0, helm = 0) {
      Q.setFromAxisAngle(UP, angle); P.set(x - crowd.ox, y, z - crowd.oz); S.set(scale * wide, scale, scale); M.compose(P, Q, S); return put(av, clip, phase, rate, dist, tint, helm, 0, dist < SHADOW_R) >= 0;
    },
    // Someone sitting on or in a vehicle. (x, y, z) is the seat point in the world (the top of the cushion under them), lean the
    // vehicle's roll about its direction of travel. The clip is one of the model's seated ones; the model's own seated size is applied.
    // Returns the level of detail used, or -1 when nothing was drawn.
    seat(av, clip, x, y, z, angle, lean, scale, phase, dist, tint = 0, helm = 0, minLod = 0, shadow = true, aim = null, body = null) {
      Q.setFromAxisAngle(UP, angle); if (lean) Q.multiply(QL.setFromAxisAngle(FW, lean)); const s = scale * (av.meta.seat ? av.meta.seat.scale : 0.92) * (clip.size || 1); /* clip.size: a pose fitted for a taller rider (the cruiser's) */ P.set(x - crowd.ox, y, z - crowd.oz); S.set(s, s, s); M.compose(P, Q, S); if ((aim || body) && canPose(av)) { AM.copy(M); AM.elements[12] += crowd.ox; AM.elements[14] += crowd.oz; let r = frameOf(av, clip, phase, mix[0]); if (aim) r = raised(av, r, AM, aim, mix[3]); if (body) { body(r, av, AM); return 0; } clip = store(av, r); phase = 0; } return put(av, clip, phase, 1, dist, tint, helm, minLod, shadow);
    },
    frameOf, posed: null,
    // The player on foot. parts: [[clip, seconds into it, weight], ...]; aim as above or null; body: drawn by that instead (the cyclist's own model)
    walk(av, parts, x, y, z, angle, scale, dist, tint, helm, aim, body, tilt) { if (!canPose(av)) return -1; Q.setFromAxisAngle(UP, angle); if (tilt) { const t = Math.hypot(tilt[0], tilt[1]); if (t > 1e-3) Q.premultiply(QL.setFromAxisAngle(AX.set(tilt[1] / t, 0, -tilt[0] / t), t)); } /* leaning that way (east, south) from the feet up */ P.set(x - crowd.ox, y, z - crowd.oz); S.set(scale, scale, scale); M.compose(P, Q, S); AM.copy(M); AM.elements[12] += crowd.ox; AM.elements[14] += crowd.oz; const W = av.meta.bones * 12; let r = mix[1], sum = 0;
      r.fill(0); for (const [clip, t, w] of parts) { if (!(w > 0.004)) continue; const f = frameOf(av, clip, t, mix[0]); for (let k = 0; k < W; k++) r[k] += f[k] * w; sum += w; } for (let k = 0; k < W; k++) r[k] /= sum || 1; if (crowd.crouch > 0.01) r = crouched(av, r, crowd.crouch, mix[2]); if (aim) r = raised(av, r, AM, aim, mix[3]); crowd.posed = r; if (body) { body(r, av, AM); return 0; } return put(av, store(av, r), 0, 1, dist, tint, helm, 0, true); },
    end() { for (const av of avatars) { for (const l of av.lods) { l.im.count = l.n; if (l.n) { l.im.instanceMatrix.needsUpdate = true; l.a.needsUpdate = true; l.tc.needsUpdate = true; } } const sh = av.shadow; sh.im.visible = sh.n > 0; if (sh.n) { sh.im.instanceMatrix.needsUpdate = true; sh.a.needsUpdate = true; sh.tc.needsUpdate = true; } } },
  };
  return crowd;
}

// Like roads.at (a point s metres along road r, shifted `off` to the left), but the direction turns gradually
// within SOFT metres of each bend, so someone walking an offset line rounds the corner instead of jumping across it.
const SOFT = 1.6;
function along(r, s, off, out) {
  const cum = r.cum, p = r.p, last = cum.length - 1; s = s < 0 ? 0 : s > r.len ? r.len : s; let i = 1; while (i < last && cum[i] < s) i++;
  const ax = p[i * 2 - 2], az = p[i * 2 - 1], bx = p[i * 2], bz = p[i * 2 + 1], l = cum[i] - cum[i - 1] || 1, t = (s - cum[i - 1]) / l; let dx = (bx - ax) / l, dz = (bz - az) / l;
  const m = Math.min(SOFT, l / 2), a = s - cum[i - 1], b = cum[i] - s;
  if (a < m && i > 1) { const l0 = cum[i - 1] - cum[i - 2] || 1, w = 0.5 - (0.5 * a) / m; dx += ((ax - p[i * 2 - 4]) / l0 - dx) * w; dz += ((az - p[i * 2 - 3]) / l0 - dz) * w; }
  else if (b < m && i < last) { const l1 = cum[i + 1] - cum[i] || 1, w = 0.5 - (0.5 * b) / m; dx += ((p[i * 2 + 2] - bx) / l1 - dx) * w; dz += ((p[i * 2 + 3] - bz) / l1 - dz) * w; }
  const n = Math.hypot(dx, dz) || 1; dx /= n; dz /= n;
  out.x = ax + (bx - ax) * t + dz * off; out.z = az + (bz - az) * t - dx * off; out.dx = dx; out.dz = dz; return out;
}

const NOBODY = { update() {}, total: 0, visible: 0, hits: () => false, strike: () => 0, crowd: null };

// ---------- people on and in vehicles ----------
// The seated clips (pipeline/people/seated.mjs): two-wheeler riders, the auto driver, car, SUV, tempo and bus drivers,
// a seated passenger, the auto's back bench, and a pillion on a motorbike and on a scooter.
// 'cruiser' is the player's 1940s V-twin: upright, hands on wide pulled-back bars, feet forward on the footboards. It is
// fitted by pipeline/people/seated.mjs (fitted(), CRUISER_FIT) to that model's own anchors (seat, gripL, footL), which
// convert.mjs reads from src/vehicles.js, and for a rider of 1.78 m (the clip's `size`: whoever sits in it is drawn that
// much larger than the usual 1.68 m). After the model's seat, bars or boards move: node pipeline/people/convert.mjs <source folder>
export const POSES = ['scooter', 'moto', 'autodrv', 'drive', 'drive_suv', 'drive_tempo', 'drive_bus', 'sit', 'autopass', 'pillion', 'pillion_s', 'cruiser'];
const POSE_MEN = [0.62, 0.93, 1, 0.8, 0.8, 1, 1, 0.5, 0.45, 0.45, 0.35, 1]; // the share of men in each seat
const HELMETS = 7;                       // shell colours in the shader, 1..HELMETS; black comes up most
export const RIDER_SHADOW = 1, RIDER_INSIDE = 2, RIDER_SUIT = 4, RIDER_CYCLIST = 8; // flags: casts a shadow; is behind glass (never the most detailed model); wears the riding suit
const RIDER_SHADOW_R = 55, STRIDE = 13;
// The list the traffic fills each frame. It can be used before the models have loaded (nothing is drawn until then).
//   riders.begin(); riders.add(x, y, z, heading, lean, pose, seed, dist, helmet, flags); ...      or      riders.set([{ x, y, z, heading, lean, pose, seed, dist, helmet, flags, avatar, tint, scale }, ...])
// (x, y, z): the seat point in the world, the top of the cushion under the person (vehicles.js `anchors.seat` for whoever steers).
// heading: as for people, 0 faces +z. lean: the vehicle's roll (radians). pose: a name from POSES. seed: any number that stays with
// the vehicle seat (a whole number): it decides who sits there (model, clothes tint, helmet colour), so nobody changes between frames.
// dist: metres from the eye. helmet: 0 none, 1 one whose colour comes from the seed, 2.. a given colour.
// flags: RIDER_SHADOW | RIDER_INSIDE | RIDER_SUIT, added together. RIDER_SUIT draws a motorcyclist in full riding gear: black
// leather jacket and trousers, gloves with gauntlet cuffs, boots, knee, elbow and shoulder armour and a full-face helmet with a
// dark visor (see FRAG_SUIT above and pipeline/people/suit.mjs). He is always the same man (the avatar converted with
// `suit: true`, Male_Adult_04), whatever the seed, `avatar` and `tint` say; `helmet` 2.. still picks the shell's colour
// (0 and 1: black). The player's rider:   riders.add(x, y, z, heading, lean, 'moto', 9001, dist, 1, RIDER_SHADOW | RIDER_SUIT)
function makeRiders() {
  let buf = new Float32Array(192 * STRIDE), n = 0; const ix = new Map(POSES.map((p, i) => [p, i]));
  const r = { me: null /* the player on foot: see seatRiders() */, body: null /* draws the cyclist's own model in a given pose */, aim: null /* the player's gun arm: see guns.js */, poses: POSES, count: 0, drawn: 0, tris: 0, shadowTris: 0, enabled: true,
    begin() { n = 0; },
    add(x, y, z, heading, lean, pose, seed, dist, helmet = 0, flags = RIDER_SHADOW, avatar = -1, tint = -2, scale = 1) {
      const p = ix.get(pose); if (p === undefined) return; if ((n + 1) * STRIDE > buf.length) { const b = new Float32Array(buf.length * 2); b.set(buf); buf = b; }
      const o = n++ * STRIDE; buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = heading; buf[o + 4] = lean; buf[o + 5] = p; buf[o + 6] = seed; buf[o + 7] = dist; buf[o + 8] = helmet; buf[o + 9] = flags; buf[o + 10] = avatar; buf[o + 11] = tint; buf[o + 12] = scale; },
    set(list) { n = 0; for (const e of list) r.add(e.x, e.y, e.z, e.heading || 0, e.lean || 0, e.pose, e.seed || 0, e.dist || 0, e.helmet || 0, e.flags ?? RIDER_SHADOW, e.avatar ?? -1, e.tint ?? -2, e.scale || 1); },
    get length() { return n; }, get data() { return buf; },
  };
  return r;
}
// who sits in a seat, from its seed: auto drivers are men in a light shirt that takes the khaki of the uniform
function seatPicker(avs) {
  const men = avs.filter((a) => a.sex === 'm'), women = avs.filter((a) => a.sex === 'f'), light = men.filter((a) => /Business_Male_06|Male_Adult_08|Male_Adult_14|Male_Adult_15/.test(a.name));
  return (pose, seed) => { const m = hash(seed * 7 + 1) < POSE_MEN[pose]; let pool = m ? men : women; if (pose === 2 && light.length) pool = light; if (!pool.length) pool = avs; return pool[Math.floor(hash(seed * 13 + 5) * pool.length) % pool.length]; };
}
const TURN_GAP = 0.4;       // a walker comes back along its street on a line this far beside the one it went out on
const LEAD = 1.2;           // metres ahead along its line that a walker heads for
const BODY = 0.27;         // how wide a person is to the bicycle

// buildPeople({ scene, roads, city, uniforms }) -> { update(dt, bike), hits(x, z, r), total, visible, crowd, ready }
// The result can be used at once (it draws nobody until the models have arrived) and it can be awaited:
// `await buildPeople(...)` resolves, with the same functions, when the models are in. It never rejects.
export function buildPeople(opts) {
  let live = NOBODY; const riders = makeRiders(); const stops = new Set(); /* the bus stops of the tiles that are there now */
  const api = { riders, addStops(bs, salt) { const h = { bs, salt, mine: live.addStops ? live.addStops(bs, salt) : null }; stops.add(h); return h; }, removeStops(h) { if (stops.delete(h) && h.mine && live.removeStops) live.removeStops(h.mine); }, update(dt, bike) { live.update(dt, bike); }, hits(x, z, r) { return live.hits(x, z, r); }, strike(x, z, r, vx, vz, heavy) { return live.strike(x, z, r, vx, vz, heavy); }, spill(s) { return live.spill ? live.spill(s) : null; }, alarm(x, z, r) { if (live.alarm) live.alarm(x, z, r); }, ray(...a) { return live.ray ? live.ray(...a) : null; }, shoot(w, dx, dz, from) { return live.shoot ? live.shoot(w, dx, dz, from) : false; }, kill(w) { if (live.kill) live.kill(w); }, burst(x, z, y, r) { return live.burst ? live.burst(x, z, y, r) : 0; }, get guests() { return live.guests || null; }, officer(id, sd) { return live.officer(id, sd); }, joint(w, c, t, n, o) { return live.joint(w, c, t, n, o); }, bodies: () => live.bodies, chest(w) { return live.chest ? live.chest(w) : w; }, get spilled() { return live.spilled; }, get thuds() { return live.thuds; }, get total() { return live.total; }, get visible() { return live.visible; }, get crowd() { return live.crowd; }, get spots() { return live.spots; }, get steered() { return live.steered; }, get lines() { return live.lines; } };
  const ready = start(opts, riders).then((l) => { live = l; if (l.addStops) for (const h of stops) h.mine = l.addStops(h.bs, h.salt); return api; }, (e) => { console.warn('people: not loaded (' + e.message + ')'); return api; });
  const handle = Object.create(api); handle.ready = ready; handle.then = (ok, no) => ready.then(ok, no); return handle;
}

async function start({ scene, roads, city, uniforms, W }, riders) {
  const crowd = await loadCrowd({ scene, uniforms }); const avs = crowd.avatars; if (!avs.length) return NOBODY;
  // who a given id is: model, height, build. Men and women alternate through the hash so the street is mixed.
  const men = avs.filter((a) => a.sex === 'm'), women = avs.filter((a) => a.sex === 'f');
  const who = (id) => { const pool = (hash(id * 29 + 7) < 0.5 ? men : women); const l = pool.length ? pool : avs; const av = l[Math.floor(hash(id * 53 + 3) * l.length) % l.length]; return { av, scale: (av.sex === 'm' ? 0.92 : 0.9) * (0.93 + hash(id * 31) * 0.13), wide: 0.965 + hash(id * 41) * 0.08, tint: Math.floor(hash(id * 43 + 11) * TINTS.length) }; }; // the models stand 1.80 m (men) and 1.74 m (women); this brings them to about 1.54-1.77 m and 1.45-1.66 m
  const slowWalk = (av) => av.walks.reduce((a, b) => (b.speed < a.speed ? b : a), av.walks[0]);
  const idleOf = (av, id) => { const h = hash(id * 61 + 5); return av.clips[h < 0.4 ? 'phone' : h < 0.7 ? 'look' : 'idle'] || av.idles[0] || av.meta.clips[0]; };

  // walkers per street. A line along a street is used only if it clears every building; one that does not is moved in towards the kerb, and dropped if nothing clears.
  const solid = W ? makeSolid(W) : null, Q = {}, clearMemo = new Map(); let moved = 0, dropped = 0;
  const buried = (x, z) => !!roads.decks && roads.decks.inside(x, z, KERB, 0.5) > 0; /* in the side of a flyover's ramp, or a pillar */
  const spotClear = (r, s, off) => { if (!solid) return true; roads.at(r, s, off, Q); return !buried(Q.x, Q.z) && !solid.inBuilding(Q.x, Q.z) && !solid.inBuilding(Q.x + Q.dz * 0.3 * Math.sign(off || 1), Q.z - Q.dx * 0.3 * Math.sign(off || 1)); };
  const lineClear = (r, off) => { if (!solid) return true; const k = r.i * 64 + Math.round(off * 4) + 32; let v = clearMemo.get(k); if (v === undefined) { v = true; for (let q = 2; q < r.len - 1; q += 3) if (!spotClear(r, q, off)) { v = false; break; } clearMemo.set(k, v); } return v; };
  /* a street's walkers are worked out the first time the rider comes near it (the city arrives in tiles, so there is no list of every street) */
  const byRoad = new WeakMap(); let total = 0;
  const walkersOf = (r) => { let l = byRoad.get(r); if (l !== undefined) return l; byRoad.set(r, null); if (r.h) return null; /* nobody walks on a flyover */ const ped = r.k === 6 || r.sett; if (!ped && !(r.sw > 0.9 && r.k <= 3)) return null; if (r.len < 20) return null; const per100 = ped ? 16 : r.k <= 1 ? 5 : r.k === 2 ? 3 : 1.3; const n = Math.floor((r.len / 100) * per100 + hash(r.i * 5 + 1)); if (!n) return null; l = [];
    for (let i = 0; i < n; i++) { const id = r.i * 37 + i; const h = hash(id * 3 + 2); const side = hash(id) < 0.5 ? 1 : -1; const inStreet = ped && hash(id * 7) < 0.45 && !(h < 0.14 && r.k <= 3); /* nobody stands still in a street that carries cars */ let off = inStreet ? (hash(id * 11) - 0.5) * (r.w - 1.2) : side * (r.w / 2 + Math.max(0.7, Math.min(r.sw, 3) * (0.3 + hash(id * 13) * 0.45))); const standing = h < 0.14;
      { const s0 = hash(id * 5 + 3) * r.len, sg = Math.sign(off) || 1, tries = inStreet ? [off, off * 0.5, 0] : [off, sg * (r.w / 2 + 0.7), sg * (r.w / 2 + 0.35), sg * (r.w / 2 - 0.6)]; let pick = null; for (const t of tries) if (standing ? spotClear(r, s0, t) : lineClear(r, t)) { pick = t; break; } if (pick === null) { dropped++; continue; } if (pick !== off) { moved++; off = pick; } }
      const p = who(id); const w = { id, off, av: p.av, scale: p.scale, wide: p.wide, tint: p.tint, turn: hash(id * 23) * 6.28, ph: hash(id * 47) * 60 };
      w.idle = idleOf(p.av, id);
      if (standing) { w.sp = 0; w.clip = idleOf(p.av, id); w.rate = 0.9 + hash(id * 67) * 0.2; w.s0 = hash(id * 5 + 3) * r.len; w.walk = slowWalk(p.av); w.wsp = Math.min(1.05, w.walk.speed * w.scale); } // the walk is for stepping out of the way
      else { const walks = p.av.walks; w.clip = walks[Math.floor(hash(id * 17) * walks.length) % walks.length]; w.rate = 0.92 + hash(id * 19) * 0.16; w.sp = w.clip.speed * w.rate * w.scale; // metres a second: what the clip covers, at this playback rate and body size
        w.walk = w.clip; w.f0 = hash(id * 5 + 3); // where round its loop it starts. It comes back on a line TURN_GAP nearer the middle of the footpath (or either way in a walking street)
        w.bend = inStreet ? (hash(id * 71) < 0.5 ? 1 : -1) : (Math.abs(off) - r.w / 2 > 0.95 ? -Math.sign(off) : Math.sign(off)); }
      l.push(w); } byRoad.set(r, l); total += l.length; return l; };
  // a few people waiting at each bus stop, turned towards the road
  let waiting = []; const addStops = (bs, salt = 0) => { const mine = []; for (let i = 0; i < bs.length; i += 2) { const n = 1 + Math.floor(hash(i * 3 + 9 + salt) * 4); const near = roads.nearest(bs[i], bs[i + 1], 30, (r) => r.k <= 3);
    for (let j = 0; j < n; j++) { const id = 900000 + (salt % 9973) * 640 + i * 5 + j; let x = bs[i] + (hash(i + j * 7) - 0.5) * 4.5, z = bs[i + 1] + (hash(i + j * 11) - 0.5) * 2.2; if (solid && solid.hit(x, z, 0.3)) { let ok = false; if (near) for (let q = 1; q <= 8 && !ok; q++) { const d = Math.hypot(near.px - x, near.pz - z) || 1, nx = x + ((near.px - x) / d) * 0.6, nz = z + ((near.pz - z) / d) * 0.6; x = nx; z = nz; ok = !solid.hit(x, z, 0.3); } if (!ok) { dropped++; continue; } moved++; } const p = who(id); const a = near ? Math.atan2(near.px - x, near.pz - z) + (hash(i + j * 13) - 0.5) * 1.5 : hash(i + j * 13) * 6.28; const walk = slowWalk(p.av); mine.push({ hx: x, hz: z, hdx: Math.sin(a), hdz: Math.cos(a), turn: a, off: 0, sp: 0, id, av: p.av, scale: p.scale, wide: p.wide, tint: p.tint, clip: idleOf(p.av, id), rate: 0.9 + hash(id * 67) * 0.2, ph: hash(id * 47) * 60, walk, wsp: Math.min(1.05, walk.speed * p.scale) }); } } for (const w of mine) waiting.push(w); return mine; };
  const removeStops = (mine) => { const gone = new Set(mine); waiting = waiting.filter((w) => !gone.has(w)); };
  addStops((city && city.things && city.things.busstop) || []);

  const P = { x: 0, z: 0, dx: 0, dz: 0, i: 0 }, tmp = [], seen = new Set(); let R = TUNE.people; let spots = new Float32Array(512), nSpots = 0; const spotW = [];
  const place = (w, clip, x, y, z, a, d2, phase, rate) => { if (!crowd.add(w.av, clip, x, y, z, a, w.scale, w.wide, phase, rate, Math.sqrt(d2), w.tint, w.helm)) return; if (nSpots * 2 + 2 > spots.length) { const s = new Float32Array(spots.length * 2); s.set(spots); spots = s; } spots[nSpots * 2] = x; spots[nSpots * 2 + 1] = z; spotW[nSpots] = w; nSpots++; };
  // ---------- being run into ----------
  // strike() (below) is told by whoever runs into somebody. The person is carried along by the blow and slows on the ground, turning
  // to face it or away from it, whichever is nearer, while the stumble or the fall plays (src/reactions.js). Back on their feet they look round
  // at whoever did it, and then go on: a walker back to its line, someone who was standing back to their spot. People near by stop and look too.
  const thuds = []; // bodies that landed this frame: { x, z, v }
  const TURN = (w, to, rate, dt) => { const e = wrapPi(to - w.h), s = rate * dt; w.h = wrapPi(w.h + clamp(e, -s, s)); return Math.abs(e); };
  // returns false when it is over and the person is their own again
  function react(w, road, d2, dt) {
    const q = w.hit; if (q.run) return flee(w, q, road, d2, dt); q.t += dt * (q.rate || 1); if (q.dead && q.t > q.lieAt) q.t = q.lieAt; /* shot: down for good */ w.seen = frame; w.v = 0; w.om = 0; const gy = w.deck !== undefined && w.deck !== null ? w.deck : W && W.ground && W.ground.onRoad(w.x, w.z) ? road : KERB; w.yy = w.yy === undefined ? gy : damp(w.yy, gy, 12, dt);
    if (q.clip && q.t < q.clip.len) { const sp = Math.hypot(q.vx, q.vz); let up = 0;
      if (q.vy || q.h0) { up = (q.h0 || 0) + q.vy * q.t - 4.9 * q.t * q.t; if (up <= 0) { up = 0; q.vy = q.h0 = 0; } }
      if (sp > 0.01) { const nx = w.x + q.vx * dt, nz = w.z + q.vz * dt; if (solid && solid.hit(nx, nz, 0.25)) q.vx = q.vz = 0; else { w.x = nx; w.z = nz; const k = Math.max(0, sp - (q.down ? 6 : 4.2) * dt * (up ? 0.15 : 1)) / sp; q.vx *= k; q.vz *= k; } }
      if (q.t < 0.6) TURN(w, q.face, 9, dt); if (q.land && q.t > q.land) { q.land = 0; q.landed = true; thuds.push({ x: w.x, z: w.z, v: q.speed }); }
      place(w, w.av.clips[q.clip.id], w.x, w.yy + up, w.z, w.h, d2, Math.min(q.t, q.clip.len - 0.002), 0); return true; }
    // on their feet: turn to the rider with a few small steps, and watch
    if (w.cop && q.after) { w.hit = null; return false; } if (q.after) { startle(w, q.from, 0); return react(w, road, d2, dt); } const at = q.t - (q.clip ? q.clip.len : 0); if (at > q.look) { w.hit = null; w.still = 9; w.wait = 0; w.fresh = 0; return false; }
    const e = at < 0.15 ? 0 : TURN(w, Math.atan2(bikeX - w.x, bikeZ - w.z), 2.6, dt); if (e > 0.12) w.cyc = ((w.cyc || 0) + dt * 0.45) % (w.walk.frames / w.walk.fps); const std = w.av.clips.idle || w.idle; place(w, e > 0.12 ? w.walk : std, w.x, w.yy, w.z, w.h, d2, e > 0.12 ? w.cyc : at, 0); return true;
  }
  // ---------- gunfire ----------
  // Most people run from it, along their own street and away from whoever is shooting; some drop to their haunches and cover their heads.
  // More shots keep them at it; ten seconds or so after the last one they stop, and go back to what they were doing.
  const startle = (w, from, wait) => { if (w.cop) { w.hit = null; return; } const id = w.id * 7 + frame, duck = !w.av.clips.run || hash(id) < 0.24; w.hit = { t: -wait, run: true, clip: null, duck, len: duck ? 4 + hash(id + 1) * 4 : 6.5 + hash(id + 2) * 4, from, sp: 3.3 + hash(id + 3) * 0.9, sg: 0 }; };
  function alarm(x, z, r) { const from = { x, z }; for (let i = 0; i < nSpots; i++) { const w = spotW[i], d = Math.hypot(spots[i * 2] - x, spots[i * 2 + 1] - z); if (d > r) continue; const q = w.hit; if (q && q.run) { if (q.t > 0) { q.len = Math.max(q.len, q.t + 4.5); q.from = from; } continue; } if ((q && q.clip) || w.cop) continue; startle(w, from, 0.08 + d / 90 + hash(w.id + frame) * 0.4); } }
  function flee(w, q, road, d2, dt) {
    q.t += dt; w.seen = frame; const C = w.av.clips, gy = w.deck !== undefined && w.deck !== null ? w.deck : W && W.ground && W.ground.onRoad(w.x, w.z) ? road : KERB; w.yy = w.yy === undefined ? gy : damp(w.yy, gy, 12, dt);
    if (q.t < 0) { w.v = damp(w.v || 0, 0, 9, dt); place(w, C.idle || w.idle, w.x, w.yy, w.z, w.h, d2, frame / 60, 0); return true; }
    if (q.duck) { w.v = 0; const c = C.cower, down = 0.4, up = c.len - 1, end = q.len - up; const ph = q.t < down ? q.t : q.t < end ? down + ((q.t - down) % 0.6) : Math.min(c.len - 0.01, 1 + q.t - end); if (q.t >= q.len) { w.hit = null; w.still = 9; return false; } place(w, c, w.x, w.yy, w.z, w.h, d2, ph, 0); return true; }
    if (q.t > q.len) { w.hit = null; w.v = Math.min(w.v, w.sp || 1); w.fresh = 0; w.wait = 0; w.cyc = 0; return false; }
    // which way: the walker's own line (kept clear of walls), or for someone who was standing the run of the street they are on
    const ax = w.x - q.from.x, az = w.z - q.from.z; let tx = q.tx, tz = q.tz, pull = 0;
    if (w.path) { for (let k = 0; k < 6; k++) { onPath(w.path, w.c, w.ci, P); w.ci = P.i; const g = (w.x - P.x) * P.dx + (w.z - P.z) * P.dz; w.c += clamp(g, -2, 2); if (Math.abs(g) < 0.05) break; } tx = P.dx; tz = P.dz; pull = (P.x - w.x) * tz - (P.z - w.z) * tx; }
    else if (tx === undefined) { const n = roads.nearest(w.x, w.z, 30); if (n) { const l = Math.hypot(n.px - w.x, n.pz - w.z) || 1; q.tx = (n.pz - w.z) / l; q.tz = -(n.px - w.x) / l; } else { const l = Math.hypot(ax, az) || 1; q.tx = ax / l; q.tz = az / l; } tx = q.tx; tz = q.tz; }
    const sd = ax * tx + az * tz; if (!q.sg) q.sg = sd < 0 ? -1 : 1; else if (sd * q.sg < -6) { q.duck = true; q.len = 4 + hash(w.id + frame) * 3; q.t = 0; } // the street has turned back towards it: nowhere to run
    tx *= q.sg; tz *= q.sg; let to = Math.atan2(tx, tz) + clamp(pull * q.sg, -0.6, 0.6); // back towards its line, a little to one side
    q.look = (q.look || 0) - dt; if (q.look <= 0) { q.look = 0.12; q.off = 0; const T = W && W.traffic, shut = (h) => { for (const d of [0.7, 1.5]) { const x = w.x + Math.sin(h) * d, z = w.z + Math.cos(h) * d; if (solid && solid.hit(x, z, 0.25)) return true; if (T && T.hits && T.hits(x, z, 0.28)) return true; } return false; }; if (shut(to)) { q.off = null; for (const o of [0.6, -0.6, 1.15, -1.15]) if (!shut(to + o)) { q.off = o; break; } if (q.off === null) { q.shut = (q.shut || 0) + 1; q.off = 0; if (q.shut > 5) { q.duck = true; q.t = 0; q.len = 4 + hash(w.id + frame) * 3; } } } else q.shut = 0; }
    to += q.off || 0; const e = TURN(w, to, 6.5, dt), want = q.shut ? 0 : q.sp * w.scale * (e > 1.2 ? 0.3 : 1); w.v += clamp(want - w.v, -9 * dt, 5.5 * dt); const dx = Math.sin(w.h) * w.v * dt, dz = Math.cos(w.h) * w.v * dt; if (!(solid && solid.inBuilding(w.x + dx * 4, w.z + dz * 4))) { w.x += dx; w.z += dz; } else q.shut = 1;
    const c = C.run; w.cyc = ((w.cyc || 0) + (Math.max(w.v, 0.5) * dt * c.len) / ((c.stride || RUN_STRIDE) * w.scale)) % c.len; place(w, c, w.x, w.yy, w.z, w.h, d2, w.cyc, 0); return true;
  }
  // the first person a line from (ox, oy, oz) along (dx, dy, dz) meets within `most` metres: { t, w } or null
  function ray(ox, oy, oz, dx, dy, dz, most) { let best = null; const hh = dx * dx + dz * dz; if (hh < 1e-6) return null;
    for (let i = 0; i < nSpots; i++) { const w = spotW[i], x = spots[i * 2] - ox, z = spots[i * 2 + 1] - oz, u = (x * dx + z * dz) / hh; if (u < 0 || u > most + 1) continue; const lo = w.hit && w.hit.down && w.hit.clip && w.hit.t > 0.3 && (w.hit.dead || w.hit.t < w.hit.clip.len - 1.2), rr = lo ? 0.5 : 0.25, ex = x - dx * u, ez = z - dz * u, e2 = ex * ex + ez * ez; if (e2 > rr * rr) continue; const t = u - Math.sqrt((rr * rr - e2) / hh), y = oy + dy * t; if (t < 0 || t > most || y < w.yy - 0.02 || y > w.yy + (lo ? 0.4 : w.hit && w.hit.duck ? 1.05 : 1.78 * w.scale)) continue; if (!best || t < best.t) best = { t, w }; } return best; }
  // hit by a bullet that was going (dx, dz): down, for a while; then up and away
  // Somebody is shot: they go down where they stand and do not get up. (They are cleared away once the player is well off, and that street has its people again.)
  function kill(w) { const q = w.hit; if (!q || !q.clip) return; q.dead = true; q.lieAt = Math.max(1.25, Math.min(q.t, 2)); q.after = false; w.goal = null; w.lift = -1; }
  // where the chest of someone lying down is
  function chest(w) { const q = w.hit; if (!q || !q.clip) return { x: w.x, z: w.z }; const c = w.av.clips[q.clip.id], j = w.av.skel.j.Spine2, f = crowd.frameOf(w.av, c, Math.min(q.t, c.len - 0.01), chestRow), o = j[0] * 12, X = (f[o] * j[1] + f[o + 1] * j[2] + f[o + 2] * j[3] + f[o + 3]) * w.scale, Z = (f[o + 8] * j[1] + f[o + 9] * j[2] + f[o + 10] * j[3] + f[o + 11]) * w.scale, s = Math.sin(w.h), k = Math.cos(w.h); return { x: w.x + X * k + Z * s, z: w.z - X * s + Z * k }; }
  const chestRow = new Float32Array(1200);
  function shoot(w, dx, dz, from) { if (w.hit && w.hit.dead) return false; if (w.hit && w.hit.down && w.hit.clip && w.hit.t < 2.2) { kill(w); return true; } const l = Math.hypot(dx, dz) || 1, dir = Math.atan2(dx, dz), front = Math.cos(wrapPi(w.h - dir)) < 0, clip = w.av.clips[front ? 'fall_b' : 'fall_f']; if (!clip) return false; const k = hash(w.id + frame);
    w.hit = { t: 0.04, clip, down: true, speed: 4, vx: (dx / l) * (1 + k), vz: (dz / l) * (1 + k), vy: 0, face: front ? wrapPi(dir + Math.PI) : dir, land: LANDS[clip.id], look: 0, dead: true, lieAt: 1.25 }; return true; }
  // Something of radius r at (x, z), going (vx, vz), runs into whoever is there. Below a brisk walk nobody is moved (0 comes back and
  // they are simply in the way); otherwise they stumble, or go down if it is fast or heavy (1 is a bicycle, more a car). Returns how many were hit.
  function strike(x, z, r, vx, vz, heavy = 1) {
    const sp = Math.hypot(vx, vz); if (sp < 1.1) return 0; const rr = (r + BODY) * (r + BODY); let n = 0;
    for (let i = 0; i < nSpots; i++) { const dx = spots[i * 2] - x, dz = spots[i * 2 + 1] - z, w = spotW[i]; if (dx * dx + dz * dz >= rr || (w.hit && w.hit.clip) || dx * vx + dz * vz <= 0) continue; // not someone it is already past
      const down = sp > (heavy > 3 ? 2.6 : 4.4), lat = (dz * vx - dx * vz) / sp, sd = (Math.abs(lat) > 0.04 ? Math.sign(lat) : hash(w.id * 11 + frame) < 0.5 ? 1 : -1) * (heavy > 3 ? 1.3 : down ? 0.85 : 0.7); let ux = (vx - vz * sd) / sp, uz = (vz + vx * sd) / sp; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul; // along the blow and off to the side it caught them on, so they do not end up under the wheels
      const dir = Math.atan2(ux, uz), front = Math.cos(wrapPi(w.h - dir)) < 0, clip = w.av.clips[(down ? 'fall_' : 'trip_') + (front ? 'b' : 'f')]; if (!clip) continue;
      const go = down ? Math.min(7.5, 2 + sp * (heavy > 3 ? 0.42 : 0.45)) : Math.min(3, 1.2 + sp * 0.4);
      w.hit = { t: 0, clip, down, speed: sp, vx: ux * go, vz: uz * go, vy: down && sp > 8 ? Math.min(3, (sp - 6) * 0.22) : 0, face: front ? wrapPi(dir + Math.PI) : dir, land: LANDS[clip.id] || 0, look: 1.6 + hash(w.id * 3 + frame) * 1.4 }; n++; }
    if (n) for (let i = 0; i < nSpots; i++) { const w = spotW[i], d = Math.hypot(spots[i * 2] - x, spots[i * 2 + 1] - z); if (!w.hit && d < 11 && w.v < 2) w.hit = { t: -0.15 - hash(w.id + 5) * 0.45, clip: null, look: 2.2 + hash(w.id * 7 + frame) * 2.4 }; }
    return n;
  }
  // People somebody else moves (src/police.js): they are drawn, shot at and run over like the rest
  const guests = []; const copAv = avs.find((a) => a.name === 'Male_Adult_14') || men[0]; /* a shirt tucked into khaki trousers */ riders.uniform = avs.indexOf(copAv);
  const officer = (id, sd) => { const av = copAv; return { id, cop: true, av, scale: sd > 0 ? 0.98 : 0.94, wide: sd > 0 ? 1 : 1.07, tint: -1, helm: 0, walk: av.walks[0], idle: av.clips.idle || av.idles[0], x: 0, z: 0, h: 0, yy: 0, hit: null, side: sd }; };
  const jRow = new Float32Array(1200), joint = (w, clip, t, name, out) => { const j = w.av.skel.j[name], f = crowd.frameOf(w.av, clip, t, jRow), o = j[0] * 12, g = (r) => (f[o + r * 4] * j[1] + f[o + r * 4 + 1] * j[2] + f[o + r * 4 + 2] * j[3] + f[o + r * 4 + 3]) * w.scale, X = g(0), Y = g(1), Z = g(2), s = Math.sin(w.h), k = Math.cos(w.h); return out.set(w.x + X * k + Z * s, w.yy + Y, w.z - X * s + Z * k); };
  // An explosion at (x, z), felt as far as r: thrown away from it, and near the middle nobody gets up again. Returns how many died.
  function burst(x, z, y, r) { let dead = 0; for (let i = 0; i < nSpots; i++) { const w = spotW[i], dx = spots[i * 2] - x, dz = spots[i * 2 + 1] - z, d = Math.hypot(dx, dz) || 0.1; if (d > r || Math.abs(w.yy - y) > 4 || (w.hit && w.hit.dead)) continue; if (w.hit && w.hit.clip) { if (d < r * 0.6) { kill(w); dead++; } continue; }
      const k = 1 - d / r, dir = Math.atan2(dx, dz), front = Math.cos(wrapPi(w.h - dir)) < 0, clip = w.av.clips[front ? 'fall_b' : 'fall_f']; if (!clip) continue; const die = d < r * 0.62, go = 2.2 + 9 * k; w.hit = { t: 0.04, clip, down: true, speed: 6 + 10 * k, vx: (dx / d) * go, vz: (dz / d) * go, vy: 1.2 + 4.2 * k, face: front ? wrapPi(dir + Math.PI) : dir, land: LANDS[clip.id], look: 1.6, dead: die, lieAt: 1.25 }; if (die) dead++; } return dead; }
  // Whoever comes off a scooter or a motorbike (src/topple.js): the same person, in the same clothes and helmet, who was drawn on its seat.
  // s: { x, y, z (the seat), a (heading), pose, seed, helmet, vx, vz, speed, deck }. The person falls and gets up like anybody else who is hit, then goes to
  // `goal` { x, z, h } when it is set (`there` once arrived), bends down to lift while `lift` runs (seconds), and is taken away when `gone` is set.
  const spilled = [];
  function spill(s) { const pose = POSES.indexOf(s.pose), av = sitter(pose, s.seed), clip = av.clips.spill; if (!clip) return null; const dir = Math.atan2(s.vx, s.vz), front = Math.abs(wrapPi(dir - s.a)) > 2.2, back = s.pose !== 'scooter' && s.pose !== 'moto';
    const w = { id: 700000 + s.seed, av, x: s.x, z: s.z, h: s.a, yy: s.y, deck: s.deck, scale: av.meta.seat ? av.meta.seat.scale : 0.92, wide: 1, tint: Math.floor(hash(s.seed * 17 + 3) * TINTS.length), helm: helmetOf(s.helmet, s.seed), walk: slowWalk(av), idle: av.clips.idle || av.idles[0], cyc: 0, goal: null, there: false, lift: -1, gone: false, free: !!s.free,
      hit: { t: 0, rate: back ? 0.84 : 1, clip: front ? av.clips.fall_b : clip, down: true, speed: Math.max(3, s.speed), vx: s.vx, vz: s.vz, vy: clamp(0.9 + s.speed * 0.1, 1, 2.4), h0: 0.36, face: front ? wrapPi(dir + Math.PI) : dir, land: LANDS.spill, look: 0.7 + hash(s.seed) * 0.8, after: !!s.free, from: s.free ? { x: s.free.x, z: s.free.z } : null } }; spilled.push(w);
    for (let i = 0; i < nSpots; i++) { const o = spotW[i], d = Math.hypot(spots[i * 2] - s.x, spots[i * 2 + 1] - s.z); if (!o.hit && d < 14 && o.v < 2) o.hit = { t: -0.15 - hash(o.id + 5) * 0.45, clip: null, look: 2.2 + hash(o.id * 7 + frame) * 2.4 }; } return w; }
  function updateSpilled(dt) { for (let i = spilled.length - 1; i >= 0; i--) { const w = spilled[i]; if (w.gone) { spilled.splice(i, 1); continue; } const ex = w.x - bikeX, ez = w.z - bikeZ, d2 = ex * ex + ez * ez; if (d2 > R * R) { if (w.free) w.gone = true; continue; }
      if (w.hit && react(w, 0, d2, dt)) { w.there = false; continue; } const g = w.goal; let clip = w.idle, ph = frame / 60;
      if (g && w.lift >= 0) { const L = w.av.clips.lift; w.x = damp(w.x, g.x, 8, dt); w.z = damp(w.z, g.z, 8, dt); TURN(w, g.h, 4, dt); clip = L; ph = Math.min(w.lift, L.len - 0.01); }
      else if (g) { const gx = g.x - w.x, gz = g.z - w.z, gd = Math.hypot(gx, gz); if (gd > (w.there ? 0.4 : 0.09)) { w.there = false; let to = Math.atan2(gx, gz); if (d2 < 2.6 && gx * -ex + gz * -ez > 0) to += (ex * gz - ez * gx > 0 ? -1 : 1) * 1.2; /* round the rider's own machine */ const e = TURN(w, to, 5, dt), k = w.walk.speed * w.scale, sp = Math.min(k * 1.25, gd * 3) * (e > 1 ? 0.15 : 1); w.x += Math.sin(w.h) * Math.min(gd, sp * dt); w.z += Math.cos(w.h) * Math.min(gd, sp * dt); w.cyc = ((w.cyc || 0) + (Math.max(sp, 0.35) * dt) / k) % (w.walk.frames / w.walk.fps); clip = w.walk; ph = w.cyc; }
        else if (TURN(w, g.h, 4, dt) < 0.1) w.there = true; }
      const gy = w.deck !== null && w.deck !== undefined ? w.deck : W && W.ground && W.ground.onRoad(w.x, w.z) ? 0 : KERB; w.yy = damp(w.yy, gy, 12, dt); w.v = 0; place(w, clip, w.x, w.yy, w.z, w.h, d2, ph, 0); } }
  // ---------- the line a walker keeps to ----------
  // Out along the street on its own line and back on one TURN_GAP beside it, as one closed loop of points with the distance
  // round it. The points follow along(), so the line rounds each bend of the street; where the street bends towards the
  // walker's side the offset line would double back on itself, and those points are left out (the corner is then walked as
  // an arc by step()). Made the first time the walker is needed and dropped again when its street has been out of range a while.
  const lineOf = (r, o, out) => { const cum = r.cum, last = cum.length - 1, s0 = 2, s1 = Math.max(3, r.len - 2), n0 = out.length; let px = 0, pz = 0;
    const put = (s) => { if (s < s0 || s > s1) return; along(r, s, o, P); if (out.length > n0 && (P.x - px) * P.dx + (P.z - pz) * P.dz < 0.05) return; out.push(P.x, P.z); px = P.x; pz = P.z; };
    put(s0); for (let i = 1; i <= last; i++) { const a = cum[i - 1], b = cum[i], m = Math.min(SOFT, (b - a) / 2); put(a + m / 3); put(a + (m * 2) / 3); put(a + m); put(b - m); put(b - (m * 2) / 3); put(b - m / 3); put(b); } put(s1); };
  const pathed = [];
  const pathOf = (r, w) => { const a = [], b = []; lineOf(r, w.off, a); lineOf(r, w.off + w.bend * TURN_GAP, b); const n = (a.length + b.length) / 2, p = new Float32Array(n * 2), cum = new Float32Array(n + 1); p.set(a); for (let i = b.length - 2, j = a.length; i >= 0; i -= 2, j += 2) { p[j] = b[i]; p[j + 1] = b[i + 1]; }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; cum[i + 1] = cum[i] + Math.hypot(p[j * 2] - p[i * 2], p[j * 2 + 1] - p[i * 2 + 1]); } pathed.push(w); return { p, cum, n, out: cum[a.length / 2 - 1], lap: cum[n] || 1 }; };
  // the point u metres round the loop and the way the line runs there; i: a guess at which stretch it is on
  const onPath = (pa, u, i, o) => { const c = pa.cum, n = pa.n, p = pa.p; u %= pa.lap; if (u < 0) u += pa.lap; if (!(i >= 0 && i < n)) i = 0; while (i < n - 1 && c[i + 1] <= u) i++; while (i > 0 && c[i] > u) i--;
    const j = (i + 1) % n, ax = p[i * 2], az = p[i * 2 + 1], dx = p[j * 2] - ax, dz = p[j * 2 + 1] - az, dl = Math.hypot(dx, dz) || 1, t = (u - c[i]) / (c[i + 1] - c[i] || 1); o.x = ax + dx * t; o.z = az + dz * t; o.dx = dx / dl; o.dz = dz / dl; o.i = i; return o; };

  // ---------- what is in the way ----------
  // Whatever is in the next few steps (parked and moving vehicles, the player, poles, carts, tree trunks) is reduced to
  // boxes in the walker's own frame: `f` metres along its line from the point beside it, `l` metres to its left. sense()
  // fills them and returns how far to the side of its line the walker should be to get past (0: on its line). It does not
  // move anybody: step() walks there. Only those near enough to be seen clearly do this.
  const LOOK = 2.5, ROOM = 0.31, EDGE = 0.05, TOL = 0.09, MAXI = 40, NEAR = 85, SIDE = 2.1;
  const iLo = new Float32Array(MAXI), iHi = new Float32Array(MAXI), iF = new Float32Array(MAXI), iB = new Float32Array(MAXI); let nI = 0, frame = 0, nSteered = 0, nHeld = 0;
  let sx = 0, sz = 0, sfx = 0, sfz = 0, slx = 0, slz = 0, look = LOOK;
  const span = (f, l, ef, el) => { if (f + ef < -0.3 || f - ef > look || nI >= MAXI) return; iLo[nI] = l - el - ROOM; iHi[nI] = l + el + ROOM; iF[nI] = f - ef; iB[nI] = f + ef; nI++; };
  const box = (x, z, a, hl, hw, v) => { let dx = x - sx, dz = z - sz; if (dx > 10 || dx < -10 || dz > 10 || dz < -10) return; if (v > 0.3) { const e = Math.min(5, v * 0.9); dx += Math.sin(a) * e; dz += Math.cos(a) * e; hl += e; } // a moving one also takes the ground it is about to cover
    span(dx * sfx + dz * sfz, dx * slx + dz * slz, reach(a, hl, hw, sfx, sfz), reach(a, hl, hw, slx, slz)); };
  const blockedAt = (v) => { for (let i = 0; i < nI; i++) if (v > iLo[i] && v < iHi[i]) return i; return -1; };
  const within = (a, l) => { for (let i = 0; i < nI; i++) if (l > iLo[i] + TOL && l < iHi[i] - TOL && a > iF[i] && a < iB[i]) return true; return false; }; // standing in something (in the frame sense() set up)
  // Someone who has only just come into view, or is a long way off, and turns out to be standing in a parked car (their
  // line runs through it and nothing was known of the car until now) is put beside it at once; close by and in view they
  // would turn and walk out of it instead.
  const FRESH = 0.7, FAR2 = 45 * 45;
  const walled = (v) => solid && (solid.inBuilding(sx + slx * v, sz + slz * v) || solid.inBuilding(sx + slx * v + sfx * 0.8, sz + slz * v + sfz * 0.8));
  // (x, z): the point on the walker's line beside it; (fx, fz): the way the line runs; lat: how far to the left of that point the walker is now
  function sense(w, x, z, fx, fz, lat, reachAhead, dt, bike) {
    sx = x; sz = z; sfx = fx; sfz = fz; slx = fz; slz = -fx; look = reachAhead; nI = 0;
    if (w.ghost > 0) { w.ghost -= dt; return 0; } // walking on regardless, back to its own line
    const T = W && W.traffic; if (T) { for (const c of T.active) box(c.x, c.z, c.a, c.halfL, c.halfW, c.v); for (const q of T.nearParked) box(q.x, q.z, q.a, q.hl, q.hw, 0); }
    if (bike && bike.h !== undefined) box(bike.x, bike.z, Math.PI - bike.h, bike.halfL || 0.92, bike.halfW || 0.36, Math.max(0, bike.v));
    if (W && W.clutter) for (const o of W.clutter.solids.at(x + fx * 0.8, z + fz * 0.8)) { if (o.ax === undefined) span((o.x - x) * fx + (o.z - z) * fz, (o.x - x) * slx + (o.z - z) * slz, o.r, o.r); else { const a = Math.atan2(o.bx - o.ax, o.bz - o.az), hl = Math.hypot(o.bx - o.ax, o.bz - o.az) / 2 + o.r, cx = (o.ax + o.bx) / 2 - x, cz = (o.az + o.bz) / 2 - z; span(cx * fx + cz * fz, cx * slx + cz * slz, reach(a, hl, o.r, fx, fz), reach(a, hl, o.r, slx, slz)); } }
    if (W && W.trees) for (const t of W.trees.grid.at(x, z)) span((t.x - x) * fx + (t.z - z) * fz, (t.x - x) * slx + (t.z - z) * slz, t.r, t.r);
    let target = 0;
    if (nI && blockedAt(0) >= 0) { let hi = 0, lo = 0, i; for (let k = 0; k < 8 && (i = blockedAt(hi)) >= 0; k++) hi = iHi[i] + EDGE; for (let k = 0; k < 8 && (i = blockedAt(lo)) >= 0; k++) lo = iLo[i] - EDGE;
      const okH = hi < SIDE && blockedAt(hi) < 0 && !walled(hi), okL = lo > -SIDE && blockedAt(lo) < 0 && !walled(lo);
      if (okH && okL) target = Math.abs(lat) > 0.08 ? (lat > 0 ? hi : lo) : (hi < -lo ? hi : lo); else target = okH ? hi : okL ? lo : lat; }
    if (Math.abs(lat) > 0.45 && walled(lat)) { w.ghost = 3; nI = 0; return 0; } // the way round has closed (a wall): go back to its own line
    if (nI) nSteered++; return target;
  }

  // ---------- one step ----------
  // Everyone on foot has a place (w.x, w.z), a heading w.h and a speed w.v of their own, and is only ever moved the way
  // they face. Each frame the body turns towards where it wants to be, no faster than a person turns while walking
  // (about 125 to 170 degrees a second, less the faster it walks, eased in and out), and then steps forward. So a change
  // of direction is walked as an arc, a step to the side is a turn and a few steps, and the body never faces one way while
  // going another. It slows into a sharp turn, slows down for what is in front of it and stands, and picks up speed
  // again gradually. The walk cycle (w.cyc, seconds into the clip) advances with the ground actually covered, plus a
  // little for turning on the spot, so the feet do not skate at any speed.
  // (fx, fz): the way its line runs; (a, l): where it is in the frame sense() set up; (af, al): where it wants to be in
  // that frame; vmax: its walking speed; arrive: it is going to that point to stand there. Returns true while it is being kept waiting.
  const ACC = 1.6, DEC = 3.4;
  function step(w, fx, fz, a, l, af, al, vmax, arrive, dt) {
    const hf = Math.atan2(fx, fz), th = wrapPi(w.h - hf), c = Math.cos(th), s = Math.sin(th); let gf = af - a; const gl = al - l, dist = Math.hypot(gf, gl); let vd = vmax, want = w.h, held = false;
    if (arrive && dist < (w.v > 0.05 ? 0.1 : 0.15)) vd = 0; // there: stand
    else { if (!arrive && nI) { let near = 9; for (let i = 0; i < nI; i++) if (l > iLo[i] && l < iHi[i] && iB[i] > a - 0.1 && iF[i] < near) near = iF[i]; if (near < 9) gf = clamp(near - a - 0.35, 0.15, gf); } // close behind something: more to the side than forward
      want = hf + Math.atan2(gl, gf); }
    const err = wrapPi(want - w.h), ae = Math.abs(err);
    if (vd) { vd *= clamp(1.25 - ae * 0.7, 0.4, 1); if (arrive) vd = Math.min(vd, Math.sqrt(DEC * dist), ae > 1 ? dist * 1.2 : 9);
      // how far it can go the way it faces before it touches something
      let free = 9, inside = false;
      for (let i = 0; i < nI; i++) { const lo = iLo[i] + TOL, hi = iHi[i] - TOL, f0 = iF[i], f1 = iB[i];
        if (l > lo && l < hi && a > f0 && a < f1) { if (!((al > l ? s : -s) > 0.45)) inside = true; continue; } // touching it already: only a step that leads out is taken
        let t0 = 0, t1 = 9;
        if (Math.abs(c) < 1e-3) { if (a <= f0 || a >= f1) continue; } else { let ta = (f0 - a) / c, tb = (f1 - a) / c; if (ta > tb) { const q = ta; ta = tb; tb = q; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; }
        if (Math.abs(s) < 1e-3) { if (l <= lo || l >= hi) continue; } else { let ta = (lo - l) / s, tb = (hi - l) / s; if (ta > tb) { const q = ta; ta = tb; tb = q; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; }
        if (t0 <= t1 && t0 < free) free = t0; }
      if (inside) vd = 0; else if (free < 9) vd = Math.min(vd, Math.sqrt(1.6 * DEC * Math.max(0, free - 0.4)));
      held = vd < 0.05; }
    w.v += clamp(vd - w.v, -DEC * dt, ACC * dt); if (w.v < 0.02 && vd === 0) w.v = 0;
    const wmax = clamp(3.4 - 0.6 * w.v, 2.2, 3.0); w.om = clamp(damp(w.om || 0, clamp(err * 6, -wmax, wmax), 14, dt), -wmax, wmax); if (ae < 0.002 && Math.abs(w.om) < 0.01) w.om = 0; w.h = wrapPi(w.h + w.om * dt);
    const d = w.v * dt, nx = w.x + Math.sin(w.h) * d, nz = w.z + Math.cos(w.h) * d; let moved = d;
    // never into a wall: it stands and keeps turning towards its line (and if its own line is what runs through the wall, it is let through after a moment)
    if (w.pass > 0) w.pass -= dt; if (d > 0 && solid && !(w.pass > 0) && solid.inBuilding(nx, nz)) { w.v = 0; moved = 0; if ((w.stuck = (w.stuck || 0) + dt) > 1.5) { w.stuck = 0; w.pass = 3; } } else { w.x = nx; w.z = nz; }
    const k = w.walk.speed * w.scale || 1; w.cyc = ((w.cyc || 0) + (moved + (w.v < 0.9 ? Math.abs(w.om) * dt * 0.12 * (1 - w.v / 0.9) : 0)) / k) % (w.walk.frames / w.walk.fps);
    w.still = w.v < 0.03 && Math.abs(w.om) < 0.3 ? (w.still || 0) + dt : 0;
    return held;
  }
  // someone who stands in one spot (w.hx, w.hz), the street running (dx, dz) past them: they step aside for a vehicle and come back
  function stand(w, dx, dz, half, road, dt, bike, sensing) {
    const fresh = w.seen !== frame - 1; if (fresh) { w.x = w.hx; w.z = w.hz; w.h = w.turn; w.v = 0; w.om = 0; w.goal = 0; w.calm = 0; w.still = 9; w.ghost = 0; w.pass = 0; w.yy = undefined; w.fresh = FRESH; w.hit = null; }
    const ex = w.x - bikeX, ez = w.z - bikeZ, d2 = ex * ex + ez * ez; if (d2 > R * R) { w.hit = null; return; } if (w.hit && react(w, road, d2, dt)) return; w.seen = frame; const lx = dz, lz = -dx, rx = w.x - w.hx, rz = w.z - w.hz, a = rx * dx + rz * dz; let l = rx * lx + rz * lz, busy = false;
    if (d2 < NEAR * NEAR && sensing) { const tg = sense(w, w.hx, w.hz, dx, dz, l, 0.45, dt, bike);
      if (nI && (w.fresh > 0 || d2 > FAR2) && tg !== l && within(a, l) && !within(a, tg)) { w.x += lx * (tg - l); w.z += lz * (tg - l); l = tg; }
      if (tg !== 0) { w.goal = tg; w.calm = 0; } else if (w.goal !== 0 && (w.calm += dt) > 1.5) w.goal = 0; // back to their spot once it has been clear for a moment
      if (w.v > 0 || Math.hypot(a, w.goal - l) > 0.15) { busy = true; if (step(w, dx, dz, a, l, 0, w.goal, w.wsp, true, dt)) nHeld++; } }
    if (!busy) w.still = (w.still || 0) + dt; if (w.fresh > 0) w.fresh -= dt;
    const y = Math.abs(w.off + l) < half ? road : KERB; w.yy = w.yy === undefined ? y : damp(w.yy, y, 12, dt); const idle = w.still > 0.4; place(w, idle ? w.clip : w.walk, w.x, w.yy, w.z, w.h, d2, idle ? w.ph : w.cyc, idle ? w.rate : 0);
  }
  const spotsRef = { d: spots, n: 0, w: spotW }, steered = { n: 0, held: 0 }; let bikeX = 0, bikeZ = 0;
  function update(dt, bike) {
    crowd.begin(Math.round(bike.x / 64) * 64, Math.round(bike.z / 64) * 64); nSpots = 0; thuds.length = 0; R = TUNE.people; const t = uniforms.uTime.value; seen.clear(); frame++; nSteered = 0; nHeld = 0; const N2 = NEAR * NEAR, R2 = R * R, sensing = !steered.off; bikeX = bike.x; bikeZ = bike.z;
    for (const it of roads.grid.near(bike.x, bike.z, R, tmp)) { const r = it.r; if (seen.has(r)) continue; seen.add(r); const l = walkersOf(r); if (!l) continue; const half = r.w / 2, road = r.sett ? 0.012 : 0;
      for (const w of l) {
        if (!w.sp) { if (w.hx === undefined) { along(r, w.s0, w.off, P); w.hx = P.x; w.hz = P.z; w.hdx = P.dx; w.hdz = P.dz; } stand(w, w.hdx, w.hdz, half, road, dt, bike, sensing); continue; }
        // a walker: the point it heads for runs round its loop, and is kept LEAD metres ahead of wherever the walker has got to
        const pa = w.path || (w.path = pathOf(r, w)), ref = w.f0 * pa.lap + w.sp * t + LEAD; w.used = frame; let d2;
        if (w.seen !== frame - 1) { // not on screen a moment ago: where its clock puts it (less whatever it lost waiting when last seen)
          w.c = ref - (w.du || 0); onPath(pa, w.c - LEAD, w.ci, P); const ex = P.x - bike.x, ez = P.z - bike.z; d2 = ex * ex + ez * ez; if (d2 > R2) continue;
          w.x = P.x; w.z = P.z; w.h = Math.atan2(P.dx, P.dz); w.v = w.sp; w.om = 0; w.still = 0; w.wait = 0; w.ghost = 0; w.stuck = 0; w.pass = 0; w.yy = undefined; w.fresh = FRESH; w.hit = null; }
        else { const ex = w.x - bike.x, ez = w.z - bike.z; d2 = ex * ex + ez * ez; if (d2 > R2) continue; }
        if (w.hit && react(w, road, d2, dt)) continue;
        w.seen = frame; let gap = 0;
        for (let k = 0; k < 48; k++) { onPath(pa, w.c, w.ci, P); w.ci = P.i; gap = (P.x - w.x) * P.dx + (P.z - w.z) * P.dz; if (gap >= LEAD - 0.005) break; w.c += clamp(LEAD - gap, 0.03, 0.3); }
        w.du = ref - w.c;
        const lx = P.dz, lz = -P.dx; let lat = (w.x - P.x) * lx + (w.z - P.z) * lz, tg = 0; nI = 0;
        if (d2 < N2 && sensing) { tg = sense(w, w.x - lx * lat, w.z - lz * lat, P.dx, P.dz, lat, LOOK, dt, bike);
          if (nI && (w.fresh > 0 || d2 > FAR2) && tg !== lat && within(0, lat) && !within(0, tg)) { w.x += lx * (tg - lat); w.z += lz * (tg - lat); lat = tg; } }
        if (w.fresh > 0) w.fresh -= dt;
        const held = step(w, P.dx, P.dz, 0, lat, clamp(gap, 0.3, LEAD), tg, w.sp, false, dt);
        // kept waiting: after a long wait it walks on, so nobody is left standing for good
        if (held) { nHeld++; w.wait = (w.wait || 0) + dt; if (w.wait > 5) { w.wait = 0; w.ghost = 4; } } else w.wait = 0;
        const c = ((w.c % pa.lap) + pa.lap) % pa.lap, off = c > pa.out ? w.off + w.bend * TURN_GAP - lat : w.off + lat, y = Math.abs(off) < half ? road : KERB; w.yy = w.yy === undefined ? y : damp(w.yy, y, 12, dt);
        const idle = w.still > 0.5; place(w, idle ? w.idle : w.clip, w.x, w.yy, w.z, w.h, d2, idle ? w.ph : w.cyc, idle ? w.rate : 0);
      } }
    for (const w of waiting) { if (w.bad === undefined && Math.abs(w.hx - bike.x) < R && Math.abs(w.hz - bike.z) < R) w.bad = buried(w.hx, w.hz); if (!w.bad) stand(w, w.hdx, w.hdz, 0, 0, dt, bike, sensing); }
    // the lines of walkers whose streets have been out of range for half a minute are dropped
    if (frame % 600 === 0 && pathed.length > 400) { let n = 0; for (const w of pathed) { if (w.used > frame - 900) pathed[n++] = w; else w.path = null; } pathed.length = n; }
    for (const w of guests) { const d2 = (w.x - bike.x) ** 2 + (w.z - bike.z) ** 2; if (d2 > 150 * 150) continue; if (w.hit) { if (w.yy > 1) w.deck = w.yy; else w.deck = null; if (react(w, 0, d2, dt)) continue; } place(w, w.clip || w.idle, w.x, w.yy, w.z, w.h, d2, w.t || 0, 0); }
    updateSpilled(dt); seatRiders(); drawMe(dt);
    crowd.end(); spotsRef.d = spots; spotsRef.n = nSpots; steered.n = nSteered; steered.held = nHeld;
  }
  // whoever the traffic listed this frame, through the same meshes
  const sitter = seatPicker(avs), helmetOf = (n, seed) => { if (n !== 1) return n; const h = hash(seed * 3 + 9); return h < 0.5 ? 1 : 2 + Math.floor((h - 0.5) * 2 * (HELMETS - 1)); };
  // The player is one of these people too, whatever they get into: the man in the riding suit, a man in ordinary clothes, or the cyclist (whose
  // own model takes the poses worked out here: the skeleton is the same).
  const plain = avs.find((a) => a.name === 'Male_Adult_08') || sitter(POSES.indexOf('drive'), 9001), mine = (body) => (body ? crowd.suited || plain : plain), meT = Math.floor(hash(9001 * 17 + 3) * TINTS.length); const leg = { u: 0, i: 1, w: 0, r: 0, t: 0 };
  // which way round the run goes: the moment in it that its left foot is furthest back, against the same moment of the walk, so that one passes into the other in step
  const footZ = (av, clip, t, k) => { const f = crowd.frameOf(av, clip, t, probe), j = av.skel.j[k], o = j[0] * 12 + 8; return f[o] * j[1] + f[o + 1] * j[2] + f[o + 2] * j[3] + f[o + 3]; }, footY = (f, av, k) => { const j = av.skel.j[k], o = j[0] * 12 + 4; return f[o] * j[1] + f[o + 1] * j[2] + f[o + 2] * j[3] + f[o + 3]; }, probe = new Float32Array(1200);
  const inStep = (av, walk, run) => { if (av.runOff !== undefined) return av.runOff; const back = (c, len) => { let b = 1e9, at = 0; for (let i = 0; i < 48; i++) { const z = footZ(av, c, (i / 48) * len, 'LFoot') - footZ(av, c, (i / 48) * len, 'RFoot'); if (z < b) { b = z; at = i / 48; } } return at; }; return (av.runOff = back(run, runLen(run)) - back(walk, walk.frames / walk.fps)); }, runLen = (c) => (c.kind === 'react' ? c.len : c.frames / c.fps);
  const fastWalk = (av) => av.walks.reduce((a, b) => (b.speed > a.speed ? b : a), av.walks[0]), feet = { LFoot: false, RFoot: false, rest: 0, av: null };
  function drawMe(dt) { const p = riders.me; if (!p || !p.on) return; const body = p.outfit === 'cyclist' && riders.body ? riders.body : null, suit = p.outfit === 'suit' && crowd.suited, av = suit || mine(body), C = av.clips, k = 0.97, walk = C.brisk || fastWalk(av), av0 = Math.abs(p.v), run = C.run || walk, off = C.run ? inStep(av, walk, run) : 0;
    const ease = (a, b, x) => { const q = clamp((x - a) / (b - a), 0, 1); return q * q * (3 - 2 * q); }, air = p.air > 0.02, wr = air ? 1 : ease(1.8, 3.2, av0), act = p.act && C[p.act.clip] ? p.act : null, wi = air ? 0 : 1 - ease(0.05, 0.75, av0); /* the walk grows out of standing and the run out of the walk as he gets faster */ leg.r = damp(leg.r, wr, 14, dt); leg.i = damp(leg.i, wi, 14, dt); leg.w = Math.max(0, 1 - leg.r - leg.i); leg.t += dt; const L = walk.speed * (walk.frames / walk.fps) * k * (1 - leg.r) + (run.stride || RUN_STRIDE) * k * leg.r * clamp(0.62 + av0 * 0.11, 1, 1.3); /* flat out the steps get longer, not only quicker */ if (air) { /* off the ground: the legs hold the open stride nearest to where they were */ const JUMP_U = window.__jumpU ?? 0.2, to = Math.round((leg.u - JUMP_U) * 2) / 2 + JUMP_U; leg.u = (((leg.u + (to - leg.u) * Math.min(1, 12 * dt)) % 1) + 1) % 1; } else leg.u = (((leg.u + (p.v * dt) / (L || 1)) % 1) + 1) % 1;
    if (act) { const c = C[act.clip], u = Math.min(act.t, act.hold !== undefined ? act.hold : 1e9), at = act.loop ? act.loop[0] + (u > act.loop[1] ? (u - act.loop[0]) % (act.loop[1] - act.loop[0]) : u - act.loop[0]) : Math.min(u, c.len - 0.01), e = clamp(act.w === undefined ? Math.min(1, act.t * 8) : act.w, 0, 1); crowd.walk(av, [[c, at, e], [C.idle || av.idles[0], leg.t, 1 - e]], p.x, p.y, p.z, p.a, k, p.dist, suit ? 0 : meT, suit && !act.bare ? 17 : 0, null, body); if (act.after) act.after(av, crowd); return; }
    crowd.crouch = p.crouch || 0; crowd.walk(av, [[C.idle || av.idles[0], leg.t, leg.i], [walk, leg.u * (walk.frames / walk.fps), leg.w], [run, (leg.u + off + 1) * runLen(run), leg.r]], p.x, p.y, p.z, p.a, k, p.dist, suit ? 0 : meT, suit ? 17 : 0, p.aim && p.aim.on ? p.aim : null, body, p.tilt); crowd.crouch = 0;
    // a foot has landed when it is down after having been well up (heights are of the ankle, against the lowest it gets)
    const row = crowd.posed; if (feet.av !== av) { feet.av = av; feet.rest = 1e9; const f = crowd.frameOf(av, C.idle || av.idles[0], 0, probe); feet.rest = (footY(f, av, 'LFoot') + footY(f, av, 'RFoot')) / 2; }
    if (row) for (const s of ['LFoot', 'RFoot']) { const y = footY(row, av, s) - feet.rest; if (y > 0.055) feet[s] = true; else if (feet[s] && y < 0.03) { feet[s] = false; if (av0 > 0.4 && p.step) p.step(); } } }
  function seatRiders() {
    const b = riders.data, n = riders.enabled ? riders.length : 0; let drawn = 0, tris = 0, sh = 0; riders.count = n;
    for (let i = 0; i < n; i++) { const o = i * STRIDE, pose = b[o + 5], seed = b[o + 6], dist = b[o + 7], flags = b[o + 9], suit = (flags & RIDER_SUIT) !== 0 && crowd.suited; const me = seed === 9001, body = me && (flags & RIDER_CYCLIST) && riders.body ? riders.body : null; const av = suit || (me ? mine(body) : null) || (b[o + 10] >= 0 ? avs[b[o + 10] % avs.length] : sitter(pose, seed)), clip = av.clips[POSES[pose]]; if (!clip) continue;
      const tint = b[o + 11], scale = b[o + 12] || 1; let helm = b[o + 8]; if (suit) helm = 16 + (helm >= 2 ? helm : 1); else helm = helmetOf(helm, seed);
      const shadow = (flags & RIDER_SHADOW) !== 0 && dist < RIDER_SHADOW_R;
      const li = crowd.seat(av, clip, b[o], b[o + 1], b[o + 2], b[o + 3], b[o + 4], scale, hash(seed * 19 + 2) * 20, dist, pose === 2 ? -1 : tint < -1.5 ? Math.floor(hash(seed * 17 + 3) * TINTS.length) : tint, helm, flags & RIDER_INSIDE ? 1 : 0, shadow, me && riders.aim && riders.aim.on ? riders.aim : null, body);
      if (li >= 0) { drawn++; tris += av.meta.tris[li]; if (shadow && crowd.shadows) sh += av.meta.tris[2]; } }
    riders.drawn = drawn; riders.tris = tris; riders.shadowTris = sh;
  }
  // true when a circle of radius r at (x, z) touches someone who is on screen now
  // (nobody who has just been knocked aside: they are out of the way)
  const hits = (x, z, r) => { const rr = (r + BODY) * (r + BODY); for (let i = 0; i < nSpots; i++) { if (spotW[i].hit && spotW[i].hit.clip) continue; const dx = spots[i * 2] - x, dz = spots[i * 2 + 1] - z; if (dx * dx + dz * dz < rr) return true; } return false; };
  return { update, get total() { return total + waiting.length; }, addStops, removeStops, hits, strike, alarm, ray, shoot, kill, burst, guests, officer, joint, bodies: { get avs() { return avs; }, get suited() { return crowd.suited; }, frameOf: (...a) => crowd.frameOf(...a) }, chest, spill, spilled, thuds, crowd, spots: spotsRef, steered, lines: { moved, dropped }, get visible() { return nSpots; } };
}
