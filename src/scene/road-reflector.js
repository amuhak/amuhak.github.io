/**
 * @fileoverview Planar wet-asphalt road reflector across the 288m x 288m 6x6 cyberpunk city.
 * Combines a single horizontal Three.js r188 `Reflector` pass (`y = WORLD.ROAD_Y = 0.02`)
 * with realistic charcoal-slate wet tarmac albedo, grazing-angle twilight sky Fresnel,
 * 9-tap anisotropic vertically-streaked reflection blur (velvety wet-street light columns
 * rather than a sharp bathroom mirror), longitudinal tire-track water displacement,
 * tarmac-grained worn lane markings & zebra crosswalks, animated raindrop ripples,
 * and full 4-mode shader integration (`voltage`, `nocturne`, `phosphor`, `legacy`, 3D scan).
 */

import { Reflector } from "three/addons/objects/Reflector.js";
import {
  WORLD,
  WORLD_MODE_PRESETS,
  LEGACY_RAINBOW_HEX,
  createSharedUniforms,
} from "./contracts.js";

/**
 * Resolves numeric or named quality tier to a render-target resolution scale and pixel cap.
 *
 * @param {'high' | 'medium' | 'low' | number} scaleOrTier
 * @returns {{ scale: number, maxDim: number }}
 */
function resolveReflectorQuality(scaleOrTier) {
  if (scaleOrTier === "high") {
    return { scale: 0.5, maxDim: 1024 };
  }
  if (scaleOrTier === "medium") {
    return { scale: 0.35, maxDim: 768 };
  }
  if (scaleOrTier === "low") {
    return { scale: 0.25, maxDim: 512 };
  }
  const numeric = Number.isFinite(scaleOrTier) ? scaleOrTier : 0.5;
  const clamped = Math.min(1.0, Math.max(0.15, numeric));
  const maxDim = clamped >= 0.45 ? 1024 : clamped >= 0.31 ? 768 : 512;
  return { scale: clamped, maxDim };
}

/**
 * Computes safe clamped render-target width & height preserving viewport aspect ratio.
 *
 * @param {number} baseW
 * @param {number} baseH
 * @param {number} scale
 * @param {number} maxDim
 * @returns {{ width: number, height: number }}
 */
function computeTargetDimensions(baseW, baseH, scale, maxDim) {
  const safeW = Math.max(256, Number.isFinite(baseW) && baseW > 0 ? baseW : 1280);
  const safeH = Math.max(256, Number.isFinite(baseH) && baseH > 0 ? baseH : 720);

  let w = Math.round(safeW * scale);
  let h = Math.round(safeH * scale);

  const longest = Math.max(w, h);
  if (longest > maxDim) {
    const down = maxDim / longest;
    w = Math.round(w * down);
    h = Math.round(h * down);
  }

  const minDim = 256;
  if (Math.min(w, h) < minDim) {
    const up = minDim / Math.max(1, Math.min(w, h));
    w = Math.min(maxDim, Math.round(w * up));
    h = Math.min(maxDim, Math.round(h * up));
  }

  return {
    width: Math.max(128, w),
    height: Math.max(128, h),
  };
}

/**
 * Builds a tiny 2x2 fallback DataTexture when an optional texturePack slot is absent.
 *
 * @param {typeof import('three')} THREE
 * @param {number} r
 * @param {number} g
 * @param {number} b
 * @param {boolean} isSRGB
 * @returns {import('three').DataTexture}
 */
function createFallbackTexture(THREE, r, g, b, isSRGB) {
  const data = new Uint8Array([
    r, g, b, 255,
    r, g, b, 255,
    r, g, b, 255,
    r, g, b, 255,
  ]);
  const tex = new THREE.DataTexture(data, 2, 2, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const ROAD_REFLECTOR_VERTEX = /* glsl */ `
uniform mat4 textureMatrix;
varying vec4 vUv;
varying vec3 vWorldPos;

#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>

void main() {
  vUv = textureMatrix * vec4( position, 1.0 );

  vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
  vWorldPos = worldPosition.xyz;

  vec4 mvPosition = viewMatrix * worldPosition;
  gl_Position = projectionMatrix * mvPosition;

  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}
`;

const ROAD_REFLECTOR_FRAGMENT = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>

uniform vec3 color;
uniform sampler2D tDiffuse;
uniform sampler2D tRoadAlbedo;
uniform sampler2D tRoadRoughness;
uniform sampler2D tRoadBump;

uniform float uTime;
uniform float uModeIndex;
uniform float uPrevModeIndex;
uniform float uTransition;
uniform vec3 uScanOrigin;
uniform float uScanRadius;
uniform float uScanWidth;
uniform float uScanActive;
uniform float uWireframeMix;
uniform float uIridescentMix;
uniform float uWetness;
uniform vec3 uAccentPrimary;
uniform vec3 uAccentSecondary;
uniform float uBoostIntensity;

uniform float uRainIntensity;
uniform float uReflectivity;
uniform vec3 uRoadTint;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform float uCityHalfSize;
uniform vec3 uLegacyRainbow[ 12 ];

varying vec4 vUv;
varying vec3 vWorldPos;

// Fast deterministic 2D hashes for puddles, stone aggregate & raindrop cells
float hash21( vec2 p ) {
  p = fract( p * vec2( 123.34, 456.21 ) );
  p += dot( p, p + 45.32 );
  return fract( p.x * p.y );
}

vec2 hash22( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.xx + p3.yz ) * p3.zy );
}

float valueNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  float a = hash21( i );
  float b = hash21( i + vec2( 1.0, 0.0 ) );
  float c = hash21( i + vec2( 0.0, 1.0 ) );
  float d = hash21( i + vec2( 1.0, 1.0 ) );
  return mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y );
}

float puddleFbm( vec2 p ) {
  float sum = 0.0;
  float amp = 0.52;
  mat2 rot = mat2( 0.80, -0.60, 0.60, 0.80 );
  for ( int i = 0; i < 4; i ++ ) {
    sum += amp * valueNoise( p );
    p = rot * p * 2.03 + vec2( 11.7, 5.3 );
    amp *= 0.5;
  }
  return sum;
}

// Branch-friendly 12-stop April 2024 legacy gradient lookup
vec3 sampleLegacyRainbow( float t ) {
  float x = fract( t ) * 12.0;
  int idx = int( floor( x ) );
  float f = smoothstep( 0.0, 1.0, fract( x ) );
  vec3 c0;
  vec3 c1;
  if ( idx < 6 ) {
    if ( idx < 3 ) {
      if ( idx == 0 ) { c0 = uLegacyRainbow[ 0 ]; c1 = uLegacyRainbow[ 1 ]; }
      else if ( idx == 1 ) { c0 = uLegacyRainbow[ 1 ]; c1 = uLegacyRainbow[ 2 ]; }
      else { c0 = uLegacyRainbow[ 2 ]; c1 = uLegacyRainbow[ 3 ]; }
    } else {
      if ( idx == 3 ) { c0 = uLegacyRainbow[ 3 ]; c1 = uLegacyRainbow[ 4 ]; }
      else if ( idx == 4 ) { c0 = uLegacyRainbow[ 4 ]; c1 = uLegacyRainbow[ 5 ]; }
      else { c0 = uLegacyRainbow[ 5 ]; c1 = uLegacyRainbow[ 6 ]; }
    }
  } else {
    if ( idx < 9 ) {
      if ( idx == 6 ) { c0 = uLegacyRainbow[ 6 ]; c1 = uLegacyRainbow[ 7 ]; }
      else if ( idx == 7 ) { c0 = uLegacyRainbow[ 7 ]; c1 = uLegacyRainbow[ 8 ]; }
      else { c0 = uLegacyRainbow[ 8 ]; c1 = uLegacyRainbow[ 9 ]; }
    } else {
      if ( idx == 9 ) { c0 = uLegacyRainbow[ 9 ]; c1 = uLegacyRainbow[ 10 ]; }
      else if ( idx == 10 ) { c0 = uLegacyRainbow[ 10 ]; c1 = uLegacyRainbow[ 11 ]; }
      else { c0 = uLegacyRainbow[ 11 ]; c1 = uLegacyRainbow[ 0 ]; }
    }
  }
  return mix( c0, c1, f );
}

// Analytical 2D raindrop concentric ring normal perturbation for a given grid scale
vec2 rainRippleLayer( vec2 worldXZ, float scale, float timeSec, float seedShift ) {
  vec2 uv = worldXZ * scale + vec2( seedShift );
  vec2 cell = floor( uv );
  vec2 local = fract( uv );

  vec2 rnd = hash22( cell );
  vec2 dropCenter = 0.22 + 0.56 * rnd;
  float cycle = fract( timeSec * ( 0.72 + 0.36 * rnd.x ) + rnd.y * 6.13 );

  vec2 delta = local - dropCenter;
  float r = length( delta );
  float radius = cycle * 0.46;
  float ringEnv = exp( -abs( r - radius ) * 22.0 ) * ( 1.0 - cycle ) * smoothstep( 0.0, 0.08, cycle );
  float wave = cos( ( r - radius ) * 46.0 ) * ringEnv;

  vec2 dir = r > 1e-4 ? ( delta / r ) : vec2( 0.0 );
  return dir * wave;
}

// Anti-aliased line helper in world meters
float aaBand( float dist, float halfWidth ) {
  float fw = max( fwidth( dist ), 0.004 );
  return 1.0 - smoothstep( halfWidth - fw, halfWidth + fw, dist );
}

// Anti-aliased world-space grid helper for phosphor & scan wave
vec2 aaWorldGrid2D( vec2 xz, float freq, float widthPx ) {
  vec2 coord = xz * freq;
  vec2 fw = max( fwidth( coord ), vec2( 1e-4 ) );
  vec2 d = abs( fract( coord - 0.5 ) - 0.5 ) / fw;
  vec2 line = 1.0 - smoothstep( 0.0, widthPx, d );
  vec2 antiMoire = 1.0 - smoothstep( 0.28, 0.65, fw );
  return line * antiMoire;
}

// Canonical boulevard S-curve centerline (bit-identical to contracts.js getBoulevardCenterX)
float blvdCenterX( float wz ) {
  return sin( ( wz - 42.0 ) * 0.022 ) * 6.8;
}

// Evaluates zebra crosswalk mask across the curved main boulevard (|bwx| < 9.6m) around centerZ
float mainCrosswalkZebra( float bwx, float wz, float centerZ ) {
  float zDist = abs( wz - centerZ );
  float zMask = aaBand( zDist, 1.65 );
  float xBound = aaBand( abs( bwx ), 9.55 );
  if ( zMask * xBound < 0.001 ) {
    return 0.0;
  }
  // Crisp white crosswalk bars spaced every 1.2m across local boulevard X
  float barCoord = abs( fract( ( bwx + 0.6 ) / 1.2 ) - 0.5 ) * 1.2;
  float barMask = aaBand( barCoord, 0.31 );
  return zMask * xBound * barMask;
}

// Evaluates Shibuya-style +-45 degree diagonal scramble zebra crosswalk inside the Z = 0 intersection
float shibuyaScrambleZebra( float bwx, float wz ) {
  float inBox = aaBand( abs( bwx ), 10.5 ) * aaBand( abs( wz ), 7.8 );
  if ( inBox < 0.001 ) {
    return 0.0;
  }
  // Two orthogonal diagonal crossings at +-45 degrees
  float uDiag = ( bwx + wz ) * 0.70710678;
  float vDiag = ( bwx - wz ) * 0.70710678;

  float stripeA = aaBand( abs( uDiag ), 1.45 ) * aaBand( abs( fract( ( uDiag + 0.55 ) / 1.1 ) - 0.5 ) * 1.1, 0.28 );
  float stripeB = aaBand( abs( vDiag ), 1.45 ) * aaBand( abs( fract( ( vDiag + 0.55 ) / 1.1 ) - 0.5 ) * 1.1, 0.28 );
  // Only paint stripes inside the inner crossing corridor (cut outer corners cleanly)
  float lenA = aaBand( abs( vDiag ), 9.2 );
  float lenB = aaBand( abs( uDiag ), 9.2 );
  // Crosswise zebra bars along each diagonal corridor
  float barsA = aaBand( abs( uDiag ), 1.55 ) * aaBand( abs( fract( ( vDiag + 0.58 ) / 1.16 ) - 0.5 ) * 1.16, 0.30 ) * lenA;
  float barsB = aaBand( abs( vDiag ), 1.55 ) * aaBand( abs( fract( ( uDiag + 0.58 ) / 1.16 ) - 0.5 ) * 1.16, 0.30 ) * lenB;
  return max( max( barsA, barsB ), max( stripeA * lenA, stripeB * lenB ) * 0.0 ) * inBox;
}

void main() {
  #include <logdepthbuf_fragment>

  float wx = vWorldPos.x;
  float wz = vWorldPos.z;
  vec3 viewVec = cameraPosition - vWorldPos;
  float viewDist = length( viewVec );
  vec3 viewDir = viewDist > 1e-4 ? ( viewVec / viewDist ) : vec3( 0.0, 1.0, 0.0 );

  // -------------------------------------------------------------------------
  // 1. TILED ASPHALT TEXTURES + TIRE-TRACK WEAR + ORGANIC PUDDLE BASINS
  // -------------------------------------------------------------------------
  vec2 tileUv = vWorldPos.xz / 14.0;
  vec3 texAlbedo = texture2D( tRoadAlbedo, tileUv ).rgb;
  float texRough = texture2D( tRoadRoughness, tileUv ).r;

  // Finite-difference micro-bump gradient from roadBump + fine procedural aggregate stone grain
  float bStep = 0.011;
  float bCenter = texture2D( tRoadBump, tileUv ).r;
  float bDx = texture2D( tRoadBump, tileUv + vec2( bStep, 0.0 ) ).r - bCenter;
  float bDz = texture2D( tRoadBump, tileUv + vec2( 0.0, bStep ) ).r - bCenter;

  // High-frequency crushed-stone tarmac grain (fades cleanly with distance to avoid aliasing)
  float stoneFine = valueNoise( vWorldPos.xz * 18.0 );
  float stoneMed = valueNoise( vWorldPos.xz * 5.2 + vec2( 8.1, -3.7 ) );
  vec2 stoneGrad = vec2(
    valueNoise( vWorldPos.xz * 22.0 + vec2( 0.35, 0.0 ) ) - stoneFine,
    valueNoise( vWorldPos.xz * 22.0 + vec2( 0.0, 0.35 ) ) - stoneFine
  );
  vec2 microGrain = vec2( bDx, bDz ) * 2.4 + stoneGrad * 1.15;

  // Non-repeating macro puddle basins across the 288m city
  float macroNoise = puddleFbm( vWorldPos.xz * 0.052 + vec2( 3.1, -7.4 ) );
  float midNoise = valueNoise( vWorldPos.xz * 0.19 - vec2( 12.4, 4.8 ) );
  float texPuddle = 1.0 - texRough;

  float bcx = blvdCenterX( wz );
  float bwx = wx - bcx;
  float distToMainBlvd = abs( bwx );
  float distToSecV = min( abs( abs( wx ) - 64.0 ), abs( abs( wx ) - 128.0 ) );
  float nearestV = wx >= 0.0
    ? ( abs( wx - 64.0 ) <= abs( wx - 128.0 ) ? 64.0 : 128.0 )
    : ( abs( wx + 64.0 ) <= abs( wx + 128.0 ) ? -64.0 : -128.0 );
  bool isMainBoulevard = distToMainBlvd < 26.0;
  float distToVRoad = isMainBoulevard ? distToMainBlvd : distToSecV;
  float vHalfWidth = isMainBoulevard ? 11.0 : 7.0;

  float nearestH = clamp( floor( ( wz + 24.0 ) / 48.0 ) * 48.0, -96.0, 96.0 );
  float distToHRoad = abs( wz - nearestH );

  // Longitudinal tire-track wear along active curved boulevard lanes (|bwx| ~= 2.45, 4.35, 6.65, 8.55)
  // where rolling tires thin out standing puddle water and polish damp tarmac
  float tireTrackMask = 0.0;
  float curbDrainPool = 0.0;
  if ( isMainBoulevard && distToVRoad < vHalfWidth ) {
    float ax = abs( bwx );
    float t1 = exp( -pow( ( ax - 2.45 ) / 0.44, 2.0 ) );
    float t2 = exp( -pow( ( ax - 4.35 ) / 0.44, 2.0 ) );
    float t3 = exp( -pow( ( ax - 6.65 ) / 0.44, 2.0 ) );
    float t4 = exp( -pow( ( ax - 8.55 ) / 0.44, 2.0 ) );
    float streakVar = 0.72 + 0.28 * valueNoise( vec2( bwx * 1.4, wz * 0.08 ) );
    tireTrackMask = clamp( ( t1 + t2 + t3 + t4 ) * streakVar, 0.0, 1.0 );

    // Standing water pools naturally near outer curb gutters (|bwx| ~= 9.5..10.8) & median crown
    curbDrainPool =
      0.22 * exp( -pow( ( ax - 9.8 ) / 1.15, 2.0 ) ) +
      0.10 * exp( -pow( ( ax - 5.5 ) / 0.85, 2.0 ) );
  } else if ( !isMainBoulevard && distToVRoad < vHalfWidth ) {
    float tSec =
      exp( -pow( ( distToVRoad - 2.3 ) / 0.44, 2.0 ) ) +
      exp( -pow( ( distToVRoad - 4.2 ) / 0.44, 2.0 ) );
    tireTrackMask = clamp( tSec * 0.85, 0.0, 1.0 );
    curbDrainPool = 0.16 * exp( -pow( ( distToVRoad - 5.9 ) / 0.9, 2.0 ) );
  }
  if ( distToHRoad < 8.0 ) {
    float tHoriz =
      exp( -pow( ( distToHRoad - 2.5 ) / 0.46, 2.0 ) ) +
      exp( -pow( ( distToHRoad - 4.6 ) / 0.46, 2.0 ) );
    tireTrackMask = max( tireTrackMask, clamp( tHoriz * 0.8, 0.0, 1.0 ) );
  }

  float wetness = clamp( uWetness, 0.0, 1.0 );
  float rawPuddle =
    texPuddle * 0.42 +
    macroNoise * 0.44 +
    midNoise * 0.14 +
    curbDrainPool -
    tireTrackMask * 0.24;

  float puddleLo = mix( 0.68, 0.38, wetness );
  float puddleHi = mix( 0.88, 0.62, wetness );
  float puddleMask = smoothstep( puddleLo, puddleHi, rawPuddle ) * smoothstep( 0.05, 0.30, wetness );
  puddleMask *= ( 1.0 - tireTrackMask * 0.42 );

  // Realistic wet-asphalt roughness: even puddles retain subtle water-film/stone micro-scatter (~0.17)
  // so reflections smear into soft wet-highway streaks rather than sharp mirror clones
  float dampRough = mix( 0.72, 0.38, wetness * ( 0.45 + 0.35 * tireTrackMask + 0.20 * texPuddle ) );
  float surfaceRoughness = mix( dampRough, 0.17, puddleMask );

  // -------------------------------------------------------------------------
  // 2. ANIMATED RAINDROP IMPACT RIPPLES
  // -------------------------------------------------------------------------
  float rippleDistFade = 1.0 / ( 1.0 + viewDist * 0.055 );
  float rainAmt = clamp( uRainIntensity, 0.0, 1.0 ) * rippleDistFade;
  vec2 rippleNrm = vec2( 0.0 );
  if ( rainAmt > 0.01 && puddleMask > 0.04 ) {
    vec2 r1 = rainRippleLayer( vWorldPos.xz, 1.35, uTime, 0.0 );
    vec2 r2 = rainRippleLayer( vWorldPos.xz, 2.15, uTime * 1.13 + 1.7, 19.3 );
    rippleNrm = ( r1 * 0.65 + r2 * 0.45 ) * rainAmt * ( 0.25 + 0.75 * puddleMask );
  }

  // Combine micro-asphalt stone slope (partially damped inside puddles) with raindrop ripple slope
  float grainAtten = ( 1.0 - puddleMask * 0.68 ) / ( 1.0 + viewDist * 0.045 );
  vec2 surfaceSlope = microGrain * grainAtten * 0.38 + rippleNrm * 0.52;

  // -------------------------------------------------------------------------
  // 3. WORLD-SPACE WORN ROAD MARKINGS & ZEBRA CROSSWALKS (ZERO Z-FIGHTING)
  // -------------------------------------------------------------------------
  bool inVRoad = distToVRoad <= vHalfWidth + 0.35;
  bool inHRoad = distToHRoad <= 8.35;

  float zebraMask = 0.0;
  float minCrosswalkDist = 999.0;

  if ( abs( bwx ) < 11.2 ) {
    minCrosswalkDist = min( minCrosswalkDist, abs( wz - 31.0 ) );
    minCrosswalkDist = min( minCrosswalkDist, abs( wz - 10.2 ) );
    minCrosswalkDist = min( minCrosswalkDist, abs( wz + 10.2 ) );
    minCrosswalkDist = min( minCrosswalkDist, abs( wz + 37.8 ) );
    minCrosswalkDist = min( minCrosswalkDist, abs( wz + 58.2 ) );
    minCrosswalkDist = min( minCrosswalkDist, abs( wz - 58.2 ) );
    minCrosswalkDist = min( minCrosswalkDist, abs( wz + 85.8 ) );
    minCrosswalkDist = min( minCrosswalkDist, abs( wz + 106.2 ) );

    zebraMask = max( zebraMask, mainCrosswalkZebra( bwx, wz, 31.0 ) );
    zebraMask = max( zebraMask, mainCrosswalkZebra( bwx, wz, 10.2 ) );
    zebraMask = max( zebraMask, mainCrosswalkZebra( bwx, wz, -10.2 ) );
    zebraMask = max( zebraMask, mainCrosswalkZebra( bwx, wz, -37.8 ) );
    zebraMask = max( zebraMask, mainCrosswalkZebra( bwx, wz, -58.2 ) );
    zebraMask = max( zebraMask, mainCrosswalkZebra( bwx, wz, 58.2 ) );
    zebraMask = max( zebraMask, mainCrosswalkZebra( bwx, wz, -85.8 ) );
    zebraMask = max( zebraMask, mainCrosswalkZebra( bwx, wz, -106.2 ) );
    // Shibuya Scramble diagonal +-45 deg crosswalks at Z = 0 intersection
    zebraMask = max( zebraMask, shibuyaScrambleZebra( bwx, wz ) );
  }

  if ( !isMainBoulevard && distToVRoad < 6.0 ) {
    float secCwDist = abs( distToHRoad - 9.8 );
    float secZMask = aaBand( secCwDist, 1.35 );
    float secBar = aaBand( abs( fract( ( ( wx - nearestV ) + 0.55 ) / 1.1 ) - 0.5 ) * 1.1, 0.28 );
    zebraMask = max( zebraMask, secZMask * secBar * aaBand( distToVRoad, 5.6 ) );
  }
  if ( distToHRoad < 6.6 ) {
    float hCwDist = abs( distToVRoad - ( vHalfWidth + 1.8 ) );
    float hXMask = aaBand( hCwDist, 1.35 );
    float hBar = aaBand( abs( fract( ( ( wz - nearestH ) + 0.55 ) / 1.1 ) - 0.5 ) * 1.1, 0.28 );
    zebraMask = max( zebraMask, hXMask * hBar * aaBand( distToHRoad, 6.4 ) );
  }

  float yellowPaint = 0.0;
  float whitePaint = 0.0;

  float clearOfHIntersection = smoothstep( 8.2, 8.7, distToHRoad );
  float clearOfMainCrosswalk = smoothstep( 2.35, 2.75, minCrosswalkDist );

  if ( isMainBoulevard && inVRoad ) {
    float mainBreak = clearOfHIntersection * clearOfMainCrosswalk;

    // Curved double-yellow center line at bwx = -0.19 and bwx = +0.19
    float centerTwin = aaBand( abs( abs( bwx ) - 0.19 ), 0.072 );
    yellowPaint = max( yellowPaint, centerTwin * mainBreak );

    // Curved dashed white lane dividers at bwx = +-5.5 (3.1m dash every 7.6m)
    float laneDist = abs( abs( bwx ) - 5.5 );
    float dashZ = aaBand( abs( fract( wz / 7.6 ) - 0.24 ) * 7.6, 1.55 );
    whitePaint = max( whitePaint, aaBand( laneDist, 0.072 ) * dashZ * mainBreak );

    // Curved solid white boulevard edge lines at bwx = +-10.2
    float edgeLine = aaBand( abs( abs( bwx ) - 10.2 ), 0.082 );
    whitePaint = max( whitePaint, edgeLine * smoothstep( 7.9, 8.3, distToHRoad ) );

    // Crisp horizontal stop bars 0.9m ahead of intersection crosswalks
    float stopBarDist = min(
      min( abs( wz - 12.45 ), abs( wz + 12.45 ) ),
      min( abs( wz - 33.25 ), min( abs( wz + 35.55 ), abs( wz + 60.45 ) ) )
    );
    whitePaint = max( whitePaint, aaBand( stopBarDist, 0.17 ) * aaBand( abs( bwx ), 9.9 ) * step( 0.45, abs( bwx ) ) );
  } else if ( !isMainBoulevard && inVRoad ) {
    float secBreak = smoothstep( 11.4, 11.9, distToHRoad );
    float dashSecV = aaBand( abs( fract( wz / 7.2 ) - 0.25 ) * 7.2, 1.45 );
    yellowPaint = max( yellowPaint, aaBand( distToVRoad, 0.072 ) * dashSecV * secBreak );

    float secEdge = aaBand( abs( distToVRoad - 6.3 ), 0.072 );
    whitePaint = max( whitePaint, secEdge * smoothstep( 7.9, 8.3, distToHRoad ) );
  }

  if ( inHRoad ) {
    float hBreak = smoothstep( vHalfWidth + 3.4, vHalfWidth + 3.9, distToVRoad );
    float dashH = aaBand( abs( fract( wx / 7.2 ) - 0.25 ) * 7.2, 1.45 );
    yellowPaint = max( yellowPaint, aaBand( distToHRoad, 0.072 ) * dashH * hBreak );

    float hEdge = aaBand( abs( distToHRoad - 7.2 ), 0.078 );
    whitePaint = max( whitePaint, hEdge * smoothstep( vHalfWidth + 0.1, vHalfWidth + 0.5, distToVRoad ) );
  }

  // Realistic tarmac aggregate grain & tire-scuff wear through road paint
  float paintGrain = 0.62 + 0.42 * bCenter + 0.18 * ( stoneFine - 0.5 );
  float tireScuff = 1.0 - tireTrackMask * ( 0.34 + 0.22 * ( 1.0 - stoneMed ) );
  float zebraWear = clamp( paintGrain * tireScuff * ( 0.84 + 0.22 * midNoise - 0.26 * puddleMask ), 0.22, 0.96 );
  float lineWear = clamp( paintGrain * ( 0.78 + 0.24 * midNoise ), 0.35, 0.98 );

  whitePaint = max( whitePaint * lineWear, zebraMask * zebraWear );
  yellowPaint *= lineWear;

  float totalPaint = clamp( whitePaint + yellowPaint, 0.0, 1.0 );
  float finalRoughness = mix( surfaceRoughness, mix( 0.46, 0.22, puddleMask ), totalPaint * 0.50 );

  // -------------------------------------------------------------------------
  // 4. 9-TAP ANISOTROPIC VERTICALLY-STREAKED WET-ASPHALT REFLECTION BLUR
  // -------------------------------------------------------------------------
  vec2 baseProjUv = vUv.xy / max( vUv.w, 1e-4 );

  // Micro-bump & raindrop ripple UV perturbation dissolves sharp text/edges naturally
  vec2 surfJitter = microGrain * ( 0.0042 * ( 1.0 - puddleMask * 0.55 ) ) + rippleNrm * 0.015;
  vec2 centerUv = baseProjUv + surfJitter;

  // Grazing highway geometry stretches wet-asphalt reflection lobes strongly along screen Y (dy >> dx)
  float distFactor = clamp( viewDist * 0.006, 0.0, 0.55 );
  float anisoRough = max( finalRoughness, 0.18 + 0.12 * distFactor );
  float dy = anisoRough * ( 0.052 + 0.030 * distFactor ) * mix( 1.0, 0.58, puddleMask );
  float dx = anisoRough * ( 0.011 + 0.008 * distFactor ) * mix( 1.0, 0.62, puddleMask );

  vec2 uvMin = vec2( 0.002 );
  vec2 uvMax = vec2( 0.998 );

  vec3 s0 = texture2D( tDiffuse, clamp( centerUv, uvMin, uvMax ) ).rgb;
  vec3 s1 = texture2D( tDiffuse, clamp( centerUv + vec2( dx * 0.32, dy * 0.36 ), uvMin, uvMax ) ).rgb;
  vec3 s2 = texture2D( tDiffuse, clamp( centerUv + vec2( -dx * 0.32, -dy * 0.36 ), uvMin, uvMax ) ).rgb;
  vec3 s3 = texture2D( tDiffuse, clamp( centerUv + vec2( -dx * 0.72, dy * 0.74 ), uvMin, uvMax ) ).rgb;
  vec3 s4 = texture2D( tDiffuse, clamp( centerUv + vec2( dx * 0.72, -dy * 0.74 ), uvMin, uvMax ) ).rgb;
  vec3 s5 = texture2D( tDiffuse, clamp( centerUv + vec2( dx * 0.42, dy * 1.16 ), uvMin, uvMax ) ).rgb;
  vec3 s6 = texture2D( tDiffuse, clamp( centerUv + vec2( -dx * 0.42, -dy * 1.16 ), uvMin, uvMax ) ).rgb;
  vec3 s7 = texture2D( tDiffuse, clamp( centerUv + vec2( dx * 1.05, -dy * 0.48 ), uvMin, uvMax ) ).rgb;
  vec3 s8 = texture2D( tDiffuse, clamp( centerUv + vec2( -dx * 1.05, dy * 0.48 ), uvMin, uvMax ) ).rgb;

  vec3 rawRefl =
    s0 * 0.18 +
    ( s1 + s2 ) * 0.15 +
    ( s3 + s4 ) * 0.12 +
    ( s5 + s6 ) * 0.08 +
    ( s7 + s8 ) * 0.06;

  // Hue-preserving soft Reinhard shoulder caps specular reflection peaks (<= 0.98..1.00)
  // so reflected headlights & shop spills stay rich, streaky, and saturated without ever crossing bloomThreshold
  float rawPeak = max( rawRefl.r, max( rawRefl.g, rawRefl.b ) );
  vec3 reflColor = rawRefl / ( vec3( 1.0 + 0.52 * rawPeak ) + 0.14 * rawRefl );
  reflColor = min( reflColor, vec3( 0.98 ) );

  // -------------------------------------------------------------------------
  // 5. REALISTIC CHARCOAL-SLATE TARMAC + TWILIGHT SKY FRESNEL + WET STREAKS
  // -------------------------------------------------------------------------
  vec3 N = normalize( vec3( surfaceSlope.x, 1.0, surfaceSlope.y ) );
  float NoV = clamp( dot( N, viewDir ), 0.0, 1.0 );
  float schlick = pow( 1.0 - NoV, 4.0 );

  // Mid-dark charcoal-slate wet tarmac base (never crushed pure black!)
  float stoneTex = 0.76 + 0.30 * stoneMed + 0.18 * ( stoneFine - 0.5 );
  vec3 tarmacTint = mix( uRoadTint * 0.92, texAlbedo * ( uRoadTint * 2.4 + vec3( 0.02 ) ), 0.52 );
  vec3 asphaltBase = tarmacTint * stoneTex;

  // Standing puddles absorb slightly more diffuse light while polished tire tracks lift subtle grey sheen
  asphaltBase *= mix( 1.0, 0.58, wetness * ( 0.30 + 0.70 * puddleMask ) );
  asphaltBase *= ( 1.0 + tireTrackMask * 0.11 * wetness );

  // Broad diffuse-specular sky dome bounce + grazing twilight sky Fresnel (SHUTO misty blue-slate road sheen!)
  vec3 reflRay = reflect( -viewDir, N );
  float skyElev = clamp( reflRay.y, 0.0, 1.0 );
  vec3 skyGrad = mix( uSkyHorizon, uSkyTop, pow( skyElev, 0.52 ) );
  asphaltBase += skyGrad * ( ( 0.065 + 0.16 * schlick ) * ( 0.35 + 0.65 * wetness ) * ( 1.0 - puddleMask * 0.35 ) );

  // Subtle wet aggregate micro-glint under streetlights
  float sparkle = smoothstep( 0.86, 0.995, hash21( floor( vWorldPos.xz * 24.0 ) ) ) * ( 1.0 - puddleMask ) * wetness;
  asphaltBase += ( uSkyHorizon * 0.4 + uAccentPrimary * 0.22 + vec3( 0.35 ) ) * sparkle * 0.020 / ( 1.0 + viewDist * 0.08 );

  // Worn road paint integrated with tarmac stone grain (non-emissive painted surface)
  float tarmacLumaMod = 0.80 + 0.28 * bCenter;
  vec3 yellowCol = vec3( 0.50, 0.24, 0.016 ) * tarmacLumaMod + skyGrad * 0.04;
  vec3 whiteCol = vec3( 0.38, 0.41, 0.46 ) * tarmacLumaMod + skyGrad * 0.05;

  vec3 paintedRoad = asphaltBase;
  paintedRoad = mix( paintedRoad, yellowCol, clamp( yellowPaint, 0.0, 1.0 ) * 0.84 );
  paintedRoad = mix( paintedRoad, whiteCol, clamp( whitePaint, 0.0, 1.0 ) * 0.80 );

  // Blend blurred planar reflection + twilight sky Fresnel smoothly
  vec3 envCompositeRefl = mix( reflColor * color, mix( reflColor * color, skyGrad * 0.82, 0.22 ), 1.0 - puddleMask );
  float baseF0 = mix( 0.09, 0.42, puddleMask ) * ( 0.38 + 0.62 * wetness );
  float fresnelRefl = ( baseF0 + ( 0.78 - baseF0 ) * schlick ) * clamp( uReflectivity, 0.0, 1.0 );
  fresnelRefl *= mix( 1.0, 0.44, totalPaint * ( 1.0 - puddleMask * 0.55 ) );

  // Velvety crimson taillight & neon streak punch on wet asphalt, strictly capped <= 1.00 (below bloomThreshold)
  float reflPeak = max( reflColor.r, max( reflColor.g, reflColor.b ) );
  float hdrSheenBoost = smoothstep( 0.36, 0.96, reflPeak ) * wetness * clamp( uReflectivity, 0.0, 1.0 );
  vec3 wetComposite = mix( paintedRoad, envCompositeRefl, clamp( fresnelRefl, 0.0, 0.80 ) );
  wetComposite += reflColor * hdrSheenBoost * mix( 0.04, 0.12, puddleMask + tireTrackMask * 0.20 );
  wetComposite = min( wetComposite, vec3( 1.00 ) );

  // -------------------------------------------------------------------------
  // 6. WORLD MODES: PHOSPHOR CYBER-GRID, LEGACY LIQUID-CHROME & 3D LIDAR SCAN
  // -------------------------------------------------------------------------

  // Mode 03: GHOST_TERM (uWireframeMix) -> deep obsidian-emerald surface with crisp thin cyber-grid & lane lines
  float wireAmt = clamp( uWireframeMix, 0.0, 1.0 );
  if ( wireAmt > 0.001 ) {
    vec2 fineGrid = aaWorldGrid2D( vWorldPos.xz, 0.5, 0.92 );
    vec2 majorGrid = aaWorldGrid2D( vWorldPos.xz, 0.125, 1.28 );
    float fineMask = max( fineGrid.x, fineGrid.y );
    float majorMask = max( majorGrid.x, majorGrid.y );

    vec3 emerald = mix( vec3( 0.0, 0.88, 0.34 ), uAccentPrimary, 0.45 );
    vec3 cyan = mix( vec3( 0.0, 0.82, 0.95 ), uAccentSecondary, 0.45 );

    float lanePulse = 0.5 + 0.5 * sin( wz * 0.32 + uTime * 6.5 );
    float holoMarkings = clamp( totalPaint, 0.0, 1.0 ) * ( 0.42 + 0.24 * lanePulse );

    float reflLuma = min( dot( reflColor, vec3( 0.299, 0.587, 0.114 ) ), 0.72 );
    vec3 holoRefl = mix( emerald, cyan, clamp( schlick * 0.7 + puddleMask * 0.3, 0.0, 1.0 ) ) * reflLuma * 0.42;

    vec3 holoRoad =
      vec3( 0.004, 0.018, 0.012 ) +
      holoRefl * ( 0.24 + 0.46 * puddleMask ) +
      emerald * ( fineMask * 0.12 + majorMask * 0.36 ) +
      cyan * ( holoMarkings * 0.48 + rippleNrm.x * 0.18 );

    holoRoad = min( holoRoad, vec3( 0.74 ) );
    wetComposite = mix( wetComposite, holoRoad, wireAmt );
  }

  // Mode 00: OG_2024 (uIridescentMix) -> dark wet obsidian asphalt with saturated 12-stop liquid-chrome puddles
  float iriAmt = clamp( uIridescentMix, 0.0, 1.0 );
  if ( iriAmt > 0.001 ) {
    float iriPhase =
      schlick * 0.65 +
      ( reflRay.x * 0.20 + reflRay.z * 0.18 ) +
      ( wx + wz ) * 0.0085 +
      macroNoise * 0.35 -
      uTime * 0.08;
    vec3 rainbow = sampleLegacyRainbow( iriPhase );

    vec3 darkObsidian = asphaltBase * 0.68 + vec3( 0.010, 0.007, 0.020 );
    vec3 iriPainted = mix( darkObsidian, whiteCol * 0.85 + rainbow * 0.08, clamp( totalPaint, 0.0, 1.0 ) * 0.76 );

    float puddleChrome = mix( 0.14, 0.78, puddleMask );
    vec3 tintedRefl = mix( reflColor * 0.78, reflColor * ( 0.45 + 0.75 * rainbow ) + rainbow * 0.24, 0.72 );
    vec3 iriRoad =
      mix( iriPainted, tintedRefl, puddleChrome * ( 0.48 + 0.34 * schlick ) ) +
      rainbow * ( ( 0.05 + 0.16 * schlick ) * puddleMask );

    iriRoad = min( iriRoad / ( vec3( 1.0 ) + 0.36 * iriRoad ), vec3( 0.78 ) );
    wetComposite = mix( wetComposite, iriRoad, iriAmt );
  }

  // Expanding 3D Spherical Lidar Scan-Wave Ring across the asphalt
  if ( uScanActive > 0.01 ) {
    float scanDist = distance( vWorldPos, uScanOrigin );
    float bandW = max( uScanWidth, 0.75 );
    float rimDist = abs( scanDist - uScanRadius );
    float rim = exp( -pow( rimDist / max( bandW * 0.14, 0.35 ), 2.0 ) );
    float trail =
      clamp( 1.0 - ( uScanRadius - scanDist ) / bandW, 0.0, 1.0 ) *
      step( scanDist, uScanRadius );
    float waveRipple = 0.65 + 0.35 * sin( ( uScanRadius - scanDist ) * 2.4 - uTime * 9.0 );
    vec2 scanGrid = aaWorldGrid2D( vWorldPos.xz, 0.75, 1.35 );
    float scanGridMask = max( scanGrid.x, scanGrid.y );

    vec3 rimCol = mix( uAccentPrimary, vec3( 1.0 ), 0.55 ) * ( rim * 1.65 );
    vec3 trailCol =
      mix( uAccentSecondary, uAccentPrimary, trail ) *
      ( trail * trail * ( 0.32 + 0.68 * scanGridMask * waveRipple ) );
    wetComposite += ( rimCol + trailCol ) * uScanActive;
  }

  gl_FragColor = vec4( wetComposite, 1.0 );

  // Smooth perimeter feather near outer city bounds (+-144m) into fog before distance fog
  #ifdef USE_FOG
    float edgeDist = max( abs( wx ), abs( wz ) );
    float perimeterFog = smoothstep( uCityHalfSize - 14.0, uCityHalfSize - 0.5, edgeDist );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, perimeterFog );
  #endif

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

/**
 * Creates the 288m x 288m wet-asphalt planar `Reflector` road plane (`y = WORLD.ROAD_Y = 0.02`)
 * with 9-tap anisotropic vertically-streaked reflection blur, twilight sky Fresnel,
 * tire-track water displacement, tarmac-grained road markings & crosswalks, and 4-mode shader integration.
 *
 * @type {import('./contracts.js').CreateRoadReflectorFn}
 */
export function createRoadReflector(THREE, texturePack, sharedUniforms, options = {}) {
  const shared = sharedUniforms || createSharedUniforms();
  const initialPreset = WORLD_MODE_PRESETS.voltage;

  const viewportW =
    Number.isFinite(options.textureWidth) && options.textureWidth > 0
      ? options.textureWidth
      : typeof window !== "undefined" && window.innerWidth > 0
        ? window.innerWidth
        : 1280;
  const viewportH =
    Number.isFinite(options.textureHeight) && options.textureHeight > 0
      ? options.textureHeight
      : typeof window !== "undefined" && window.innerHeight > 0
        ? window.innerHeight
        : 720;

  const initialQuality = resolveReflectorQuality(
    options.qualityScale !== undefined ? options.qualityScale : 0.5
  );
  const initialDims = computeTargetDimensions(
    viewportW,
    viewportH,
    initialQuality.scale,
    initialQuality.maxDim
  );

  const ownedTextures = [];
  const roadAlbedo =
    texturePack && texturePack.roadAlbedo
      ? texturePack.roadAlbedo
      : (() => {
          const t = createFallbackTexture(THREE, 46, 52, 64, true);
          ownedTextures.push(t);
          return t;
        })();

  const roadRoughness =
    texturePack && texturePack.roadRoughness
      ? texturePack.roadRoughness
      : (() => {
          const t = createFallbackTexture(THREE, 124, 124, 124, false);
          ownedTextures.push(t);
          return t;
        })();

  const roadBump =
    texturePack && texturePack.roadBump
      ? texturePack.roadBump
      : (() => {
          const t = createFallbackTexture(THREE, 128, 128, 128, false);
          ownedTextures.push(t);
          return t;
        })();

  roadAlbedo.wrapS = THREE.RepeatWrapping;
  roadAlbedo.wrapT = THREE.RepeatWrapping;
  roadRoughness.wrapS = THREE.RepeatWrapping;
  roadRoughness.wrapT = THREE.RepeatWrapping;
  roadBump.wrapS = THREE.RepeatWrapping;
  roadBump.wrapT = THREE.RepeatWrapping;

  const legacyRainbowColors = LEGACY_RAINBOW_HEX.map((hex) => new THREE.Color(hex));

  // Build custom Reflector shader compatible with Three.js r188 Reflector.js
  const reflectorShader = {
    name: "CyberWetRoadReflectorShader",
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        tRoadAlbedo: { value: null },
        tRoadRoughness: { value: null },
        tRoadBump: { value: null },
        uRainIntensity: { value: initialPreset.rainIntensity },
        uReflectivity: { value: initialPreset.reflectivity },
        uRoadTint: { value: new THREE.Color(initialPreset.roadTint) },
        uSkyTop: { value: new THREE.Color(initialPreset.skyTop) },
        uSkyHorizon: { value: new THREE.Color(initialPreset.skyHorizon) },
        uCityHalfSize: { value: WORLD.CITY_HALF_SIZE },
        uLegacyRainbow: { value: legacyRainbowColors },
      },
    ]),
    vertexShader: ROAD_REFLECTOR_VERTEX,
    fragmentShader: ROAD_REFLECTOR_FRAGMENT,
  };

  const geometry = new THREE.PlaneGeometry(WORLD.CITY_SIZE, WORLD.CITY_SIZE, 1, 1);

  const reflector = new Reflector(geometry, {
    clipBias: 0.003,
    textureWidth: initialDims.width,
    textureHeight: initialDims.height,
    color: 0xffffff,
    multisample: 0,
    shader: reflectorShader,
  });

  reflector.name = "wet-asphalt-reflector";
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.set(0, WORLD.ROAD_Y, 0);
  reflector.frustumCulled = false;
  reflector.receiveShadow = true;

  // Bind textures & shared uniforms directly by reference after UniformsUtils.clone inside Reflector
  const mat = reflector.material;
  mat.fog = true;

  const u = mat.uniforms;
  u.tRoadAlbedo.value = roadAlbedo;
  u.tRoadRoughness.value = roadRoughness;
  u.tRoadBump.value = roadBump;
  u.uLegacyRainbow.value = legacyRainbowColors;

  u.uTime = shared.uTime;
  u.uModeIndex = shared.uModeIndex;
  u.uPrevModeIndex = shared.uPrevModeIndex;
  u.uTransition = shared.uTransition;
  u.uScanOrigin = shared.uScanOrigin;
  u.uScanRadius = shared.uScanRadius;
  u.uScanWidth = shared.uScanWidth;
  u.uScanActive = shared.uScanActive;
  u.uWireframeMix = shared.uWireframeMix;
  u.uIridescentMix = shared.uIridescentMix;
  u.uWetness = shared.uWetness;
  u.uAccentPrimary = shared.uAccentPrimary;
  u.uAccentSecondary = shared.uAccentSecondary;
  u.uBoostIntensity = shared.uBoostIntensity;

  const group = new THREE.Group();
  group.name = "road-reflector-group";
  group.add(reflector);

  let activeQuality = initialQuality;
  const targetRoadTint = new THREE.Color(initialPreset.roadTint);
  const targetSkyTop = new THREE.Color(initialPreset.skyTop);
  const targetSkyHorizon = new THREE.Color(initialPreset.skyHorizon);

  /**
   * Dynamically scales the internal planar reflection render target (`512..1024` cap).
   *
   * @param {'high' | 'medium' | 'low' | number} scale
   */
  function setQuality(scale) {
    activeQuality = resolveReflectorQuality(scale);
    const curW =
      Number.isFinite(options.textureWidth) && options.textureWidth > 0
        ? options.textureWidth
        : typeof window !== "undefined" && window.innerWidth > 0
          ? window.innerWidth
          : 1280;
    const curH =
      Number.isFinite(options.textureHeight) && options.textureHeight > 0
        ? options.textureHeight
        : typeof window !== "undefined" && window.innerHeight > 0
          ? window.innerHeight
          : 720;

    const dims = computeTargetDimensions(curW, curH, activeQuality.scale, activeQuality.maxDim);
    const rt = reflector.getRenderTarget();
    if (rt && (rt.width !== dims.width || rt.height !== dims.height)) {
      rt.setSize(dims.width, dims.height);
    }
  }

  /**
   * Updates wet-road rain ripple intensity, reflectivity, twilight sky Fresnel colors, and asphalt tint.
   *
   * @param {number} dt
   * @param {number} time
   * @param {import('./contracts.js').WorldModePreset} [modePreset]
   */
  function update(dt, time, modePreset) {
    if (!sharedUniforms && Number.isFinite(time)) {
      shared.uTime.value = time;
    }

    const preset = modePreset || WORLD_MODE_PRESETS.voltage;
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0.016;
    const alpha = 1.0 - Math.exp(-5.5 * safeDt);

    const targetRain = Number.isFinite(preset.rainIntensity)
      ? preset.rainIntensity
      : initialPreset.rainIntensity;
    const targetRefl = Number.isFinite(preset.reflectivity)
      ? preset.reflectivity
      : initialPreset.reflectivity;

    u.uRainIntensity.value += (targetRain - u.uRainIntensity.value) * alpha;
    u.uReflectivity.value += (targetRefl - u.uReflectivity.value) * alpha;

    if (preset.roadTint) {
      targetRoadTint.set(preset.roadTint);
      u.uRoadTint.value.lerp(targetRoadTint, alpha);
    }
    if (preset.skyTop) {
      targetSkyTop.set(preset.skyTop);
      u.uSkyTop.value.lerp(targetSkyTop, alpha);
    }
    if (preset.skyHorizon) {
      targetSkyHorizon.set(preset.skyHorizon);
      u.uSkyHorizon.value.lerp(targetSkyHorizon, alpha);
    }
  }

  /**
   * Disposes the planar reflector render target, material, geometry, and any fallback textures.
   */
  function dispose() {
    reflector.dispose();
    geometry.dispose();
    for (let i = 0; i < ownedTextures.length; i += 1) {
      ownedTextures[i].dispose();
    }
    ownedTextures.length = 0;
  }

  return {
    group,
    reflector,
    setQuality,
    update,
    dispose,
  };
}
