import { clamp } from './core.js';

// Damage to bodywork. A dent is four numbers in the vehicle's own frame (metres, x to its left, y up, z forwards): where it was hit,
// and how deep, with 1 or 2 added for the way it was pushed (nothing: along the length, 1: from the side, 2: a corner). The shaders push
// the metal in round that point, crumple it, scrape the paint to primer and bare metal, craze the glass and put out the lamps there.
// The traffic is drawn in instances and has two dents each (attributes aDentA and aDentB); the player's car has six (a uniform).
export const OWN = 6;
const HEAD = `
float dentF( vec3 p, vec4 h ) { float d = fract( h.w ); if ( d < 0.004 ) return 0.0; vec3 q = p - h.xyz; float r = 0.4 + d * 1.9; q.y *= 0.8; float f = 1.0 - dot( q, q ) / ( r * r ); return f > 0.0 ? f * f * d : 0.0; }
vec3 dentD( vec4 h ) { float k = floor( h.w ); return k < 0.5 ? vec3( 0.0, -0.12, -sign( h.z ) ) : k < 1.5 ? vec3( -sign( h.x ), -0.12, 0.0 ) : vec3( -sign( h.x ) * 0.6, -0.1, -sign( h.z ) * 0.8 ); }
float dentC( vec3 p ) { return 0.5 * sin( p.x * 17.0 + 1.7 * sin( p.z * 9.0 + p.y * 5.0 ) ) + 0.5 * sin( p.z * 14.0 + p.y * 12.0 + 1.5 * sin( p.x * 8.0 ) ); }
`;
const NOISE = `
float dentH( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float dentN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( dentH( i ), dentH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( dentH( i + vec2( 0.0, 1.0 ) ), dentH( i + 1.0 ), f.x ), f.y ); }
vec3 dentBump( vec3 pos, vec3 n, float h ) { vec3 sx = dFdx( pos ), sy = dFdy( pos ); vec3 r1 = cross( sy, n ), r2 = cross( n, sx ); float det = dot( sx, r1 ); vec3 g = sign( det ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 ); return normalize( abs( det ) * n - g ); }
`;
// part: which part of the vehicle the material is; own: the player's dents (a uniform { value: Vector4[OWN] }), or nothing for the traffic
export function patchDents(mat, part, own = null) {
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey ? mat.customProgramCacheKey.call(mat) : '', n = own ? OWN : 2;
  const each = (body) => { let s = ''; for (let i = 0; i < n; i++) s += body.replaceAll('DENT', own ? `uDent[${i}]` : i ? 'vDentB' : 'vDentA'); return s; };
  mat.onBeforeCompile = function (sh, r) { if (was) was.call(this, sh, r); if (own) { sh.uniforms.uDent = own; if (own.open) sh.uniforms.uDentOpen = own.open; }
    const vEach = (body) => { let s = ''; for (let i = 0; i < n; i++) s += body.replaceAll('DENT', own ? `uDent[${i}]` : i ? 'aDentB' : 'aDentA'); return s; };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDentP; varying vec3 vDentO;\n' + (own ? `uniform vec4 uDent[${OWN}];\n` : 'attribute vec4 aDentA; attribute vec4 aDentB; attribute float aBurn; flat varying vec4 vDentA; flat varying vec4 vDentB; flat varying float vBurn;\n') + HEAD)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vDentP = position; vDentO = normal;' + (own ? '' : ' vDentA = aDentA; vDentB = aDentB; vBurn = aBurn; if ( aBurn > 0.0 ) transformed += normal * dentC( position * 1.3 ) * 0.035 * aBurn;') + '\n  { float low = smoothstep( 0.12, 0.42, position.y ), c = 1.0 + 0.35 * dentC( position );\n' + vEach('  transformed += dentD( DENT ) * dentF( position, DENT ) * c * low;\n') + '  }');
    const mark = 'float dentM = 0.0, dentZ = 0.0, dentK = 0.0;\n  { float c = 1.0 + 0.35 * dentC( vDentP );\n' + each('  { float f = dentF( vDentP, DENT ); if ( f > 0.0 ) { dentZ += dot( dentD( DENT ), vDentO ) * f * c; dentM = max( dentM, smoothstep( 0.0, 0.085, f ) ); dentK = max( dentK, fract( DENT.w ) ); } }\n') + '  }\n';
    let look = '';
    if (part === 'paint' || part === 'trim' || part === 'chrome') look = `  float dentS = 0.0; if ( dentM > 0.0 ) { vec2 q = vec2( vDentP.x + vDentP.z, vDentP.y ); float streak = dentN( q * vec2( 7.0, 95.0 ) ) * 0.6 + dentN( q * vec2( 23.0, 210.0 ) ) * 0.4, patchy = dentN( q * 9.0 + 3.1 );
    float raw = smoothstep( 0.7 - 0.17 * dentM, 0.78 - 0.17 * dentM, streak * 0.6 + patchy * 0.4 ) * smoothstep( 0.1, 0.7, dentM ); float bare = raw * smoothstep( 0.62, 0.8, patchy * 0.55 + dentM * 0.4 );
    dentS = raw; ${part === 'paint' ? 'diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.075, 0.07, 0.066 ), raw * 0.8 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.2, 0.205, 0.21 ), bare );' : 'diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.11, 0.105, 0.1 ), raw * 0.6 );'} diffuseColor.rgb *= 1.0 - 0.45 * dentM * dentN( q * 5.0 ); }\n`;
    else if (part === 'glass') look = '  if ( dentM > 0.02 ) { vec2 q = vec2( vDentP.x + vDentP.z * 0.9, vDentP.y ) * 9.0; vec2 i = floor( q ); float d1 = 9.0, d2 = 9.0; for ( int y = -1; y <= 1; y++ ) for ( int x = -1; x <= 1; x++ ) { vec2 g = vec2( float( x ), float( y ) ); vec2 o = vec2( dentH( i + g ), dentH( i + g + 17.0 ) ); float d = length( g + o - fract( q ) ); if ( d < d1 ) { d2 = d1; d1 = d; } else if ( d < d2 ) d2 = d; } float line = 1.0 - smoothstep( 0.0, 0.07, d2 - d1 ); float a = line * smoothstep( 0.02, 0.4, dentM ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.85, 0.9, 0.92 ), a * 0.8 ); diffuseColor.a = max( diffuseColor.a, a * 0.75 ); }\n';
    else if (part === 'lights') look = '  float dentOff = smoothstep( 0.12, 0.45, dentM ); if ( dentOff > 0.0 ) { float s = dentN( ( vDentP.xy + vDentP.zz ) * 60.0 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.035 ) + 0.25 * step( 0.72, s ), dentOff ); }\n';
    else if (part === 'plate') look = '  diffuseColor.rgb *= 1.0 - 0.4 * dentM;\n';
    if (own && part === 'glass') look = '  if ( uDentOpen > 0.5 && vDentP.x < -0.2 && vDentP.z < 0.52 && abs( vDentO.x ) > 0.45 ) discard;\n' + look;
    // burnt out: soot, bare metal gone to rust, ash in the hollows; the glass has burst
    if (!own) look += part === 'glass' ? '  if ( vBurn > 0.4 ) discard;\n' : '  if ( vBurn > 0.0 ) { vec2 q = vec2( vDentP.x + vDentP.z * 0.9, vDentP.y + vDentP.x * 0.3 ); float a = dentN( q * 5.0 ) * 0.6 + dentN( q * 19.0 ) * 0.4, b = dentN( q * 11.0 + 7.0 ) * 0.55 + dentN( q * 47.0 ) * 0.45; vec3 ch = mix( vec3( 0.011, 0.0105, 0.01 ), vec3( 0.105, 0.048, 0.024 ), smoothstep( 0.52, 0.72, a ) * 0.8 ); ch = mix( ch, vec3( 0.17, 0.16, 0.15 ), smoothstep( 0.62, 0.82, b ) * 0.5 ); diffuseColor.rgb = mix( diffuseColor.rgb, ch, smoothstep( 0.0, 0.5, vBurn * 1.5 - a ) ); }\n';
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDentP; varying vec3 vDentO;\n' + (own ? `uniform vec4 uDent[${OWN}]; uniform float uDentOpen;\n` : 'flat varying vec4 vDentA; flat varying vec4 vDentB; flat varying float vBurn;\n') + HEAD + NOISE)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  ' + mark + look)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  if ( dentM > 0.0 ) normal = dentBump( - vViewPosition, normal, dentZ );');
    if (part === 'paint' || part === 'trim' || part === 'chrome') f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix( roughnessFactor, 0.62, dentS ); ').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor *= 1.0 - 0.5 * dentS;');
    if (part === 'paint') f = f.replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n  #ifdef USE_CLEARCOAT\n  if ( dentM > 0.0 ) clearcoatNormal = normal;\n  #endif').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n  #ifdef USE_CLEARCOAT\n  material.clearcoat *= 1.0 - dentS;\n  #endif');
    if (!own && part !== 'glass') f = f.replace('#include <lights_fragment_begin>', '  if ( vBurn > 0.3 ) { totalEmissiveRadiance = vec3( 0.0 ); material.roughness = 0.95; material.specularColor *= 0.25; material.diffuseColor = diffuseColor.rgb;\n  #ifdef USE_CLEARCOAT\n  material.clearcoat = 0.0;\n  #endif\n  }\n#include <lights_fragment_begin>');
    if (part === 'lights') f = f.replace('#include <lights_fragment_begin>', '  totalEmissiveRadiance *= 1.0 - dentOff;\n#include <lights_fragment_begin>');
    sh.fragmentShader = f; };
  mat.customProgramCacheKey = () => key + '|dents6' + part + (own ? 'own' : 'inst'); return mat;
}

// adds a blow at (x, z) of a vehicle hl by hw (half length, half width) to its list of dents [x, y, z, w, ...]: moved out to the bodywork,
// joined to a dent that is already there (which gets deeper), and at most `max` of them
export function addDent(list, max, x, z, y, hl, hw, depth, most = 0.42) {
  if (!(depth > 0.012)) return false; const u = Math.abs(x) / hw, v = Math.abs(z) / hl, sx = x < 0 ? -1 : 1, sz = z < 0 ? -1 : 1; let k = v >= u ? 0 : 1; if (u > 0.72 && v > 0.8) k = 2;
  x = k === 0 ? clamp(x, -hw * 0.85, hw * 0.85) : sx * hw * 0.93; z = k === 1 ? clamp(z, -hl * 0.85, hl * 0.85) : sz * hl * 0.96; let near = -1, best = 1e9, low = -1, least = 9;
  for (let i = 0; i < list.length; i += 4) { const d = Math.hypot(list[i] - x, list[i + 2] - z), w = list[i + 3] % 1; if (d < best) { best = d; near = i; } if (w < least) { least = w; low = i; } }
  if (near >= 0 && best < 0.55) { const w = list[near + 3], o = w % 1; list[near + 3] = Math.floor(w) + Math.min(most, Math.hypot(o, depth) + 0.01); list[near] += (x - list[near]) * 0.3; list[near + 2] += (z - list[near + 2]) * 0.3; return true; }
  if (list.length < max * 4) { list.push(x, y, z, k + Math.min(most, depth)); return true; }
  if (depth > least) { list[low] = x; list[low + 1] = y; list[low + 2] = z; list[low + 3] = k + Math.min(most, depth); return true; }
  const w = list[near + 3]; list[near + 3] = Math.floor(w) + Math.min(most, (w % 1) + depth * 0.4); return true;
}
