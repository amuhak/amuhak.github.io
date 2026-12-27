/**
 * @fileoverview Planar wet-asphalt road reflector across the 288m x 288m 6x6 cyberpunk city.
 * Combines a single horizontal Three.js r188 `Reflector` pass (`y = WORLD.ROAD_Y = 0.02`)
 * with procedural & texture-driven organic puddles, animated raindrop impact ripples,
 * anisotropic damp-asphalt taillight streaks, zero-z-fighting world-space lane markings
 * and zebra crosswalks, plus full 4-mode shader integration (`voltage`, `nocturne`,
 * `phosphor` holographic cyber-grid, `legacy` 12-stop liquid-chrome sheen, and 3D scan ring).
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
uniform float uCityHalfSize;
uniform vec3 uLegacyRainbow[ 12 ];

varying vec4 vUv;
varying vec3 vWorldPos;

// Fast deterministic 2D hashes for puddles, aggregate sparkle & raindrop cells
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

// Evaluates zebra crosswalk mask across the main boulevard (|x| < 9.6m) around centerZ
float mainCrosswalkZebra( float wx, float wz, float centerZ ) {
  float zDist = abs( wz - centerZ );
  float zMask = aaBand( zDist, 1.65 );
  float xBound = aaBand( abs( wx ), 9.55 );
  if ( zMask * xBound < 0.001 ) {
    return 0.0;
  }
  // Crisp white crosswalk bars spaced every 1.2m across X
  float barCoord = abs( fract( ( wx + 0.6 ) / 1.2 ) - 0.5 ) * 1.2;
  float barMask = aaBand( barCoord, 0.31 );
  return zMask * xBound * barMask;
}

void main() {
  #include <logdepthbuf_fragment>

  float wx = vWorldPos.x;
  float wz = vWorldPos.z;
  vec3 viewVec = cameraPosition - vWorldPos;
  float viewDist = length( viewVec );
  vec3 viewDir = viewDist > 1e-4 ? ( viewVec / viewDist ) : vec3( 0.0, 1.0, 0.0 );

  // -------------------------------------------------------------------------
  // 1. TILED ASPHALT TEXTURES + MACRO ORGANIC PUDDLE FIELD
  // -------------------------------------------------------------------------
  vec2 tileUv = vWorldPos.xz / 16.0;
  vec3 texAlbedo = texture2D( tRoadAlbedo, tileUv ).rgb;
  float texRough = texture2D( tRoadRoughness, tileUv ).r;

  // Finite-difference micro-bump gradient from roadBump + fine aggregate hash
  float bStep = 0.012;
  float bCenter = texture2D( tRoadBump, tileUv ).r;
  float bDx = texture2D( tRoadBump, tileUv + vec2( bStep, 0.0 ) ).r - bCenter;
  float bDz = texture2D( tRoadBump, tileUv + vec2( 0.0, bStep ) ).r - bCenter;
  vec2 microGrain = vec2( bDx, bDz ) * 2.2;

  // Non-repeating macro puddle basins across the 288m city + subtle curb drainage pooling
  float macroNoise = puddleFbm( vWorldPos.xz * 0.055 + vec2( 3.1, -7.4 ) );
  float midNoise = valueNoise( vWorldPos.xz * 0.19 - vec2( 12.4, 4.8 ) );
  float texPuddle = 1.0 - texRough;

  float nearestV = clamp( floor( ( wx + 32.0 ) / 64.0 ) * 64.0, -128.0, 128.0 );
  float distToVRoad = abs( wx - nearestV );
  bool isMainBoulevard = abs( nearestV ) < 1.0;
  float vHalfWidth = isMainBoulevard ? 11.0 : 7.0;

  float nearestH = clamp( floor( ( wz + 24.0 ) / 48.0 ) * 48.0, -96.0, 96.0 );
  float distToHRoad = abs( wz - nearestH );

  // Subtle gutter/wheel-rut pooling along active traffic lanes & curb edges
  float laneRut = 0.0;
  if ( distToVRoad < vHalfWidth ) {
    laneRut = isMainBoulevard
      ? 0.14 * exp( -pow( abs( abs( wx ) - 8.2 ) * 0.65, 2.0 ) ) +
        0.10 * exp( -pow( abs( abs( wx ) - 3.3 ) * 0.55, 2.0 ) )
      : 0.12 * exp( -pow( abs( distToVRoad - 4.8 ) * 0.7, 2.0 ) );
  }

  float wetness = clamp( uWetness, 0.0, 1.0 );
  float rawPuddle = texPuddle * 0.46 + macroNoise * 0.42 + midNoise * 0.12 + laneRut;
  float puddleLo = mix( 0.66, 0.34, wetness );
  float puddleHi = mix( 0.86, 0.56, wetness );
  float puddleMask = smoothstep( puddleLo, puddleHi, rawPuddle ) * smoothstep( 0.05, 0.32, wetness );

  // Surface effective roughness: mirror-smooth inside puddles (~0.04), damp asphalt outside (~0.42..0.72)
  float surfaceRoughness = mix(
    mix( 0.74, 0.38, wetness * ( 0.5 + 0.5 * texPuddle ) ),
    0.035,
    puddleMask
  );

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

  // Combine micro-asphalt bump (attenuated inside flat water puddles) with ripple normal
  float grainAtten = ( 1.0 - puddleMask * 0.90 ) / ( 1.0 + viewDist * 0.04 );
  vec2 surfaceSlope = microGrain * grainAtten * 0.32 + rippleNrm * 0.55;

  // -------------------------------------------------------------------------
  // 3. WORLD-SPACE ROAD MARKINGS & ZEBRA CROSSWALKS (ZERO Z-FIGHTING)
  // -------------------------------------------------------------------------
  bool inVRoad = distToVRoad <= vHalfWidth + 0.35;
  bool inHRoad = distToHRoad <= 8.35;

  // Closest distance to any main-boulevard crosswalk center
  // Hero boulevard crosswalks at Z = 31, 10.2, -10.2, -37.8, -58.2 plus outer intersections
  float zebraMask = 0.0;
  float minCrosswalkDist = 999.0;

  if ( abs( wx ) < 11.2 ) {
    minCrosswalkDist = min( minCrosswalkDist, abs( wz - 31.0 ) );
    minCrosswalkDist = min( minCrosswalkDist, abs( wz - 10.2 ) );
    minCrosswalkDist = min( minCrosswalkDist, abs( wz + 10.2 ) );
    minCrosswalkDist = min( minCrosswalkDist, abs( wz + 37.8 ) );
    minCrosswalkDist = min( minCrosswalkDist, abs( wz + 58.2 ) );
    minCrosswalkDist = min( minCrosswalkDist, abs( wz - 58.2 ) );
    minCrosswalkDist = min( minCrosswalkDist, abs( wz + 85.8 ) );
    minCrosswalkDist = min( minCrosswalkDist, abs( wz + 106.2 ) );

    zebraMask = max( zebraMask, mainCrosswalkZebra( wx, wz, 31.0 ) );
    zebraMask = max( zebraMask, mainCrosswalkZebra( wx, wz, 10.2 ) );
    zebraMask = max( zebraMask, mainCrosswalkZebra( wx, wz, -10.2 ) );
    zebraMask = max( zebraMask, mainCrosswalkZebra( wx, wz, -37.8 ) );
    zebraMask = max( zebraMask, mainCrosswalkZebra( wx, wz, -58.2 ) );
    zebraMask = max( zebraMask, mainCrosswalkZebra( wx, wz, 58.2 ) );
    zebraMask = max( zebraMask, mainCrosswalkZebra( wx, wz, -85.8 ) );
    zebraMask = max( zebraMask, mainCrosswalkZebra( wx, wz, -106.2 ) );
  }

  // Secondary vertical avenue crosswalks & horizontal street intersection crosswalks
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

  // Longitudinal lane lines break cleanly inside horizontal cross-street intersections & crosswalks
  float clearOfHIntersection = smoothstep( 8.2, 8.7, distToHRoad );
  float clearOfMainCrosswalk = smoothstep( 2.35, 2.75, minCrosswalkDist );

  if ( isMainBoulevard && inVRoad ) {
    float mainBreak = clearOfHIntersection * clearOfMainCrosswalk;

    // Double-yellow center line at X = -0.19 and X = +0.19
    float centerTwin = aaBand( abs( abs( wx ) - 0.19 ), 0.075 );
    yellowPaint = max( yellowPaint, centerTwin * mainBreak );

    // Dashed white lane dividers at X = +-5.5 (3.1m dash every 7.6m)
    float laneDist = abs( abs( wx ) - 5.5 );
    float dashZ = aaBand( abs( fract( wz / 7.6 ) - 0.24 ) * 7.6, 1.55 );
    whitePaint = max( whitePaint, aaBand( laneDist, 0.075 ) * dashZ * mainBreak );

    // Solid white boulevard edge lines at X = +-10.2
    float edgeLine = aaBand( abs( abs( wx ) - 10.2 ), 0.085 );
    whitePaint = max( whitePaint, edgeLine * smoothstep( 7.9, 8.3, distToHRoad ) );

    // Crisp horizontal stop bars 0.9m ahead of intersection crosswalks
    float stopBarDist = min(
      min( abs( wz - 12.45 ), abs( wz + 12.45 ) ),
      min( abs( wz - 33.25 ), min( abs( wz + 35.55 ), abs( wz + 60.45 ) ) )
    );
    whitePaint = max( whitePaint, aaBand( stopBarDist, 0.18 ) * aaBand( abs( wx ), 9.9 ) * step( 0.45, abs( wx ) ) );
  } else if ( !isMainBoulevard && inVRoad ) {
    // Dashed centerline & solid edge lines on secondary vertical avenues (X = +-64, +-128)
    float secBreak = smoothstep( 11.4, 11.9, distToHRoad );
    float dashSecV = aaBand( abs( fract( wz / 7.2 ) - 0.25 ) * 7.2, 1.45 );
    yellowPaint = max( yellowPaint, aaBand( distToVRoad, 0.075 ) * dashSecV * secBreak );

    float secEdge = aaBand( abs( distToVRoad - 6.3 ), 0.075 );
    whitePaint = max( whitePaint, secEdge * smoothstep( 7.9, 8.3, distToHRoad ) );
  }

  // Horizontal cross-streets (Z = -96, -48, 0, 48, 96)
  if ( inHRoad ) {
    float hBreak = smoothstep( vHalfWidth + 3.4, vHalfWidth + 3.9, distToVRoad );
    float dashH = aaBand( abs( fract( wx / 7.2 ) - 0.25 ) * 7.2, 1.45 );
    yellowPaint = max( yellowPaint, aaBand( distToHRoad, 0.075 ) * dashH * hBreak );

    float hEdge = aaBand( abs( distToHRoad - 7.2 ), 0.08 );
    whitePaint = max( whitePaint, hEdge * smoothstep( vHalfWidth + 0.1, vHalfWidth + 0.5, distToVRoad ) );
  }

  // Apply realistic wet-wear & aggregate break-up so puddles glint across crosswalk paint
  float paintWear = clamp( 0.72 + 0.34 * midNoise - 0.24 * puddleMask, 0.38, 1.0 );
  whitePaint = max( whitePaint * ( 0.82 + 0.18 * midNoise ), zebraMask * paintWear );
  yellowPaint *= ( 0.84 + 0.16 * midNoise );

  float totalPaint = clamp( whitePaint + yellowPaint, 0.0, 1.0 );

  // Road paint slightly raises roughness where thick/dry, but wet film over worn paint still reflects
  float finalRoughness = mix( surfaceRoughness, mix( 0.34, 0.10, puddleMask ), totalPaint * 0.55 );

  // -------------------------------------------------------------------------
  // 4. PLANAR REFLECTION SAMPLING WITH 5-TAP SMOOTHING & SOFT HDR SHOULDER
  // -------------------------------------------------------------------------
  vec2 baseProjUv = vUv.xy / max( vUv.w, 1e-4 );

  // Puddles distort smoothly by raindrop ripples; damp asphalt uses a wider 5-tap anisotropic filter
  // to eliminate blocky single-texel window highlights in distant street reflections
  vec2 puddleUvOffset = rippleNrm * 0.014 + microGrain * ( 1.0 - puddleMask ) * 0.0028;
  float distBlur = clamp( viewDist * 0.0045, 0.0, 0.45 );
  float filterRough = max( finalRoughness, 0.08 + 0.14 * distBlur );
  float spreadY = filterRough * ( 0.018 + 0.014 * distBlur );
  float spreadX = filterRough * ( 0.006 + 0.005 * distBlur );

  vec2 uvCenter = clamp( baseProjUv + puddleUvOffset, vec2( 0.002 ), vec2( 0.998 ) );
  vec2 uvUp = clamp( baseProjUv + puddleUvOffset + vec2( 0.0, spreadY ), vec2( 0.002 ), vec2( 0.998 ) );
  vec2 uvDown = clamp( baseProjUv + puddleUvOffset - vec2( 0.0, spreadY ), vec2( 0.002 ), vec2( 0.998 ) );
  vec2 uvDiagA = clamp(
    baseProjUv + puddleUvOffset + vec2( spreadX, spreadY * 0.48 ),
    vec2( 0.002 ),
    vec2( 0.998 )
  );
  vec2 uvDiagB = clamp(
    baseProjUv + puddleUvOffset - vec2( spreadX, spreadY * 0.48 ),
    vec2( 0.002 ),
    vec2( 0.998 )
  );

  vec3 refl0 = texture2D( tDiffuse, uvCenter ).rgb;
  vec3 reflU = texture2D( tDiffuse, uvUp ).rgb;
  vec3 reflD = texture2D( tDiffuse, uvDown ).rgb;
  vec3 reflA = texture2D( tDiffuse, uvDiagA ).rgb;
  vec3 reflB = texture2D( tDiffuse, uvDiagB ).rgb;

  vec3 smoothBlurred = refl0 * 0.28 + ( reflU + reflD ) * 0.22 + ( reflA + reflB ) * 0.14;
  vec3 puddleFiltered = refl0 * 0.62 + ( reflU + reflD ) * 0.13 + ( reflA + reflB ) * 0.06;

  vec3 rawRefl = mix(
    smoothBlurred,
    puddleFiltered,
    smoothstep( 0.15, 0.85, puddleMask ) * ( 1.0 - distBlur * 0.55 )
  );

  // Soft Reinhard shoulder prevents reflected billboards/windows from clipping or blooming into blocks
  vec3 reflColor = min( rawRefl / ( vec3( 1.0 ) + 0.38 * rawRefl ), vec3( 1.45 ) );

  // -------------------------------------------------------------------------
  // 5. ASPHALT BASE ALBEDO + SCHLICK FRESNEL + CONTROLLED SPECULAR GLOW
  // -------------------------------------------------------------------------
  vec3 N = normalize( vec3( surfaceSlope.x, 1.0, surfaceSlope.y ) );
  float NoV = clamp( dot( N, viewDir ), 0.0, 1.0 );
  float schlick = pow( 1.0 - NoV, 4.2 );

  // Dark damp obsidian asphalt tinted by mode roadTint; puddles absorb diffuse scatter deeply
  vec3 asphaltBase = mix( uRoadTint, texAlbedo * uRoadTint * 2.8, 0.48 );
  asphaltBase *= mix( 1.0, 0.32, wetness * ( 0.45 + 0.55 * puddleMask ) );

  // Subtle wet aggregate micro-glint under streetlights
  float sparkle = smoothstep( 0.84, 0.99, hash21( floor( vWorldPos.xz * 24.0 ) ) ) * ( 1.0 - puddleMask ) * wetness;
  asphaltBase += ( uAccentPrimary * 0.30 + vec3( 0.45 ) ) * sparkle * 0.024 / ( 1.0 + viewDist * 0.08 );

  // Crisp road paint calibrated (~0.72 sRGB white) so crosswalks stay bright & sharp without blooming
  vec3 yellowCol = vec3( 0.56, 0.27, 0.015 );
  vec3 whiteCol = vec3( 0.44, 0.47, 0.52 );
  vec3 paintedRoad = asphaltBase;
  paintedRoad = mix( paintedRoad, yellowCol, clamp( yellowPaint, 0.0, 1.0 ) * 0.85 );
  paintedRoad = mix( paintedRoad, whiteCol, clamp( whitePaint, 0.0, 1.0 ) * 0.82 );

  // Reflection factor: vivid in puddles behind the car, restrained at horizon to preserve rich contrast
  float baseF0 = mix( 0.10, 0.50, puddleMask ) * ( 0.35 + 0.65 * wetness );
  float fresnelRefl = ( baseF0 + ( 0.86 - baseF0 ) * schlick ) * clamp( uReflectivity, 0.0, 1.0 );
  fresnelRefl *= mix( 1.0, 0.48, totalPaint * ( 1.0 - puddleMask * 0.60 ) );

  // Subtle crimson/neon reflection sheen in puddles without pushing asphalt above bloomThreshold
  float reflPeak = max( reflColor.r, max( reflColor.g, reflColor.b ) );
  float hdrSheenBoost = smoothstep( 0.45, 1.35, reflPeak ) * wetness * clamp( uReflectivity, 0.0, 1.0 );
  vec3 wetComposite = mix( paintedRoad, reflColor * color, clamp( fresnelRefl, 0.0, 0.88 ) );
  wetComposite += reflColor * hdrSheenBoost * mix( 0.06, 0.18, puddleMask );
  wetComposite = min( wetComposite, vec3( 1.15 ) );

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

    // Crisp restrained telemetry pulses along road markings & crosswalks (never washing out to white)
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
    vec3 reflDir = reflect( -viewDir, N );
    float iriPhase =
      schlick * 0.65 +
      ( reflDir.x * 0.20 + reflDir.z * 0.18 ) +
      ( wx + wz ) * 0.0085 +
      macroNoise * 0.35 -
      uTime * 0.08;
    vec3 rainbow = sampleLegacyRainbow( iriPhase );

    // Keep base asphalt deep dark wet obsidian; focus liquid-chrome rainbow inside puddles
    vec3 darkObsidian = asphaltBase * 0.72 + vec3( 0.010, 0.007, 0.020 );
    vec3 iriPainted = mix( darkObsidian, whiteCol * 0.85 + rainbow * 0.08, clamp( totalPaint, 0.0, 1.0 ) * 0.76 );

    float puddleChrome = mix( 0.14, 0.78, puddleMask );
    vec3 tintedRefl = mix( reflColor * 0.78, reflColor * ( 0.45 + 0.75 * rainbow ) + rainbow * 0.24, 0.72 );
    vec3 iriRoad =
      mix( iriPainted, tintedRefl, puddleChrome * ( 0.48 + 0.34 * schlick ) ) +
      rainbow * ( ( 0.05 + 0.16 * schlick ) * puddleMask );

    // Soft-cap brightness cleanly below bloomThreshold (0.90) so road & crosswalks never clip to white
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

    vec3 rimCol = mix( uAccentPrimary, vec3( 1.0 ), 0.55 ) * ( rim * 1.75 );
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
 * with procedural puddles, animated raindrop ripples, world-space road markings & crosswalks,
 * 4-mode shader integration, and dynamic render-target quality scaling.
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
          const t = createFallbackTexture(THREE, 26, 29, 38, true);
          ownedTextures.push(t);
          return t;
        })();

  const roadRoughness =
    texturePack && texturePack.roadRoughness
      ? texturePack.roadRoughness
      : (() => {
          const t = createFallbackTexture(THREE, 118, 118, 118, false);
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
   * Updates wet-road rain ripple intensity, reflectivity, and asphalt tint smoothly per mode.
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
