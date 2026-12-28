/**
 * @fileoverview Atmospheric misty dusk sky dome, low-lying drifting volumetric canyon mist layers,
 * street-level rising steam vents (18 curb/alley emitters, 1 instanced draw call),
 * high-altitude Blade Runner-style cyberpunk ad-dirigible / sky-cruiser with downward searchlight,
 * distant megastructure horizon silhouette ring, fine physically-grounded 3D GPU falling rain,
 * and volumetric Fresnel sky searchlights (`voltage`, `nocturne`, `phosphor`, `legacy`).
 */

import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  WORLD,
  WORLD_MODE_PRESETS,
  LEGACY_RAINBOW_HEX,
  getBoulevardCenterX,
  createSharedUniforms,
  injectWorldModeShader,
} from "./contracts.js";

// ============================================================================
// 1. MISTY TWILIGHT / CYBER SKY DOME SHADERS
// ============================================================================

const SKY_DOME_VERTEX = /* glsl */ `
varying vec3 vLocalDir;

void main() {
  vLocalDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}
`;

const SKY_DOME_FRAGMENT = /* glsl */ `
#include <common>

uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyBottom;
uniform vec3 uFogColor;
uniform float uTime;
uniform float uRainIntensity;
uniform float uDuskMix;
uniform float uWireframeMix;
uniform float uIridescentMix;
uniform vec3 uAccentPrimary;
uniform vec3 uAccentSecondary;
uniform vec3 uLegacyRainbow[ 12 ];

varying vec3 vLocalDir;

float skyHash( vec2 p ) {
  p = fract( p * vec2( 234.34, 435.345 ) );
  p += dot( p, p + 34.23 );
  return fract( p.x * p.y );
}

float skyNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix( skyHash( i ), skyHash( i + vec2( 1.0, 0.0 ) ), u.x ),
    mix( skyHash( i + vec2( 0.0, 1.0 ) ), skyHash( i + vec2( 1.0, 1.0 ) ), u.x ),
    u.y
  );
}

float skyFbm( vec2 p ) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2( 0.80, -0.60, 0.60, 0.80 );
  for ( int i = 0; i < 5; i ++ ) {
    v += a * skyNoise( p );
    p = rot * p * 2.03 + vec2( 7.3, 3.9 );
    a *= 0.5;
  }
  return v;
}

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

void main() {
  vec3 dir = normalize( vLocalDir );
  float h = dir.y;
  float az = atan( dir.z, dir.x );

  // Multi-band twilight aerial-perspective sky gradient
  float upperT = pow( clamp( h, 0.0, 1.0 ), 0.50 );
  float lowerT = pow( clamp( -h * 2.4, 0.0, 1.0 ), 0.72 );

  vec3 horizonHaze = mix( uSkyHorizon, uFogColor, 0.44 );
  vec3 skyCol = h >= 0.0
    ? mix( horizonHaze, uSkyTop, upperT )
    : mix( horizonHaze, uSkyBottom, lowerT );

  // Subtle warm golden-peach SHUTO dusk horizon glow (strongest looking north-northwest down boulevard)
  float duskAmt = clamp( uDuskMix, 0.0, 1.0 ) * ( 1.0 - clamp( uWireframeMix + uIridescentMix, 0.0, 1.0 ) );
  float northWestGlow = 0.55 + 0.45 * clamp( -dir.z * 0.85 - dir.x * 0.35, 0.0, 1.0 );
  float lowRim = exp( -abs( h - 0.045 ) * 8.5 );
  vec3 warmDuskCol = vec3( 0.72, 0.48, 0.34 );
  skyCol += warmDuskCol * lowRim * northWestGlow * ( 0.14 * duskAmt );

  // Subtle distant urban skyline light-scattering band
  vec3 cityGlow = mix( uAccentPrimary, uAccentSecondary, 0.5 + 0.5 * sin( az * 2.0 + 0.8 ) );
  skyCol += cityGlow * exp( -abs( h - 0.02 ) * 12.0 ) * ( 0.045 * ( 1.0 - duskAmt * 0.45 ) );

  // Two-deck volumetric twilight & storm clouds (low-mid stratus bank + high wispy cirrus)
  if ( h > -0.02 ) {
    float deckFade = smoothstep( -0.01, 0.14, h ) * ( 1.0 - smoothstep( 0.76, 0.99, h ) * 0.40 );
    vec2 cloudPlane = dir.xz / max( h + 0.17, 0.11 );

    // Deck A: soft billowing stratus clouds
    vec2 uvA = cloudPlane * 0.52 + vec2( uTime * 0.0065, -uTime * 0.0042 );
    vec2 uvB = cloudPlane * 1.18 - vec2( uTime * 0.0095, uTime * 0.0031 );
    float fbmA = skyFbm( uvA );
    float fbmB = skyFbm( uvB + fbmA * 0.58 );
    float stratus = smoothstep( 0.36 - uRainIntensity * 0.10, 0.80, fbmA * 0.60 + fbmB * 0.44 );

    // Cloud shading: cool slate-indigo cloud belly + misty silver-blue top + warm dusk horizon rim
    vec3 cloudShadow = mix( uSkyTop * 0.78, uFogColor * 0.82, 0.45 );
    vec3 cloudLit = mix( uSkyHorizon * 1.18, mix( uSkyHorizon, warmDuskCol, 0.38 * duskAmt ) * 1.24, smoothstep( 0.35, 0.02, h ) );
    vec3 stratusCol = mix( cloudShadow, cloudLit, smoothstep( 0.22, 0.84, fbmB ) );
    skyCol = mix( skyCol, stratusCol, stratus * deckFade * ( 0.46 + 0.24 * uRainIntensity ) );

    // Deck B: delicate high-altitude wispy twilight cirrus streaks
    float cirrusMask = smoothstep( 0.10, 0.34, h ) * ( 1.0 - smoothstep( 0.75, 0.98, h ) );
    vec2 cirrusUv = ( dir.xz / max( h + 0.28, 0.20 ) ) * vec2( 1.65, 0.68 ) + vec2( uTime * 0.004, 2.4 );
    float cirrusFbm = skyFbm( cirrusUv + vec2( fbmA * 0.8, 0.0 ) );
    float wisps = smoothstep( 0.54, 0.86, cirrusFbm ) * cirrusMask;
    vec3 wispCol = mix( uSkyHorizon * 1.15, warmDuskCol * 1.05 + uSkyHorizon * 0.45, duskAmt * 0.42 );
    skyCol = mix( skyCol, wispCol, wisps * 0.28 );
  }

  // Mode 03: GHOST_TERM (uWireframeMix) -> digital celestial meridian grid & crisp data starfield
  float wireAmt = clamp( uWireframeMix, 0.0, 1.0 );
  if ( wireAmt > 0.001 && h > -0.05 ) {
    float upperFade = smoothstep( -0.02, 0.18, h );
    float elevAngle = asin( clamp( h, -1.0, 1.0 ) );

    float azCoord = az * ( 12.0 / PI );
    float elCoord = elevAngle * ( 14.0 / PI );
    float fwAz = max( fwidth( azCoord ), 1e-3 );
    float fwEl = max( fwidth( elCoord ), 1e-3 );

    float azLine = ( 1.0 - smoothstep( 0.0, 1.10, abs( fract( azCoord - 0.5 ) - 0.5 ) / fwAz ) )
      * ( 1.0 - smoothstep( 0.15, 0.45, fwAz ) );
    float elLine = ( 1.0 - smoothstep( 0.0, 1.10, abs( fract( elCoord - 0.5 ) - 0.5 ) / fwEl ) )
      * ( 1.0 - smoothstep( 0.15, 0.45, fwEl ) );
    float domeGrid = max( azLine * ( 1.0 - smoothstep( 0.82, 0.96, h ) ), elLine );

    vec2 starUv = vec2( az * 28.0, elevAngle * 28.0 );
    vec2 starCell = floor( starUv );
    vec2 starLocal = fract( starUv ) - 0.5;
    float starSeed = skyHash( starCell );
    float starTwinkle = 0.55 + 0.45 * sin( uTime * 2.6 + starSeed * 31.4 );
    float starDot = step( 0.935, starSeed ) * smoothstep( 0.16, 0.03, length( starLocal ) ) * starTwinkle;

    float domeScan = exp( -abs( fract( elevAngle * 1.4 - uTime * 0.09 ) - 0.5 ) * 26.0 );

    vec3 emerald = mix( vec3( 0.0, 0.90, 0.36 ), uAccentPrimary, 0.5 );
    vec3 cyan = mix( vec3( 0.0, 0.85, 0.96 ), uAccentSecondary, 0.5 );
    vec3 matrixSky =
      emerald * ( domeGrid * 0.14 + domeScan * domeGrid * 0.28 ) +
      cyan * ( starDot * 0.48 );

    skyCol += matrixSky * wireAmt * upperFade;
  }

  // Mode 00: OG_2024 (uIridescentMix) -> sweeping luminous 12-stop April 2024 rainbow aurora dome
  float iriAmt = clamp( uIridescentMix, 0.0, 1.0 );
  if ( iriAmt > 0.001 ) {
    float domeMask = smoothstep( -0.02, 0.24, h );
    vec2 auroraPlane = dir.xz / max( abs( h ) + 0.26, 0.22 );
    float waveA = sin( auroraPlane.x * 1.35 + uTime * 0.16 + skyNoise( auroraPlane * 0.8 + uTime * 0.04 ) * 2.4 );
    float waveB = cos( auroraPlane.y * 1.15 - uTime * 0.13 + waveA * 0.65 );

    float ribbon1 = exp( -pow( ( waveA * 0.55 + waveB * 0.45 ), 2.0 ) * 2.8 );
    float ribbon2 = exp( -pow( sin( az * 2.0 - h * 3.4 + uTime * 0.18 ), 2.0 ) * 3.6 );

    float phase1 = az / ( 2.0 * PI ) + h * 0.48 + waveA * 0.09 - uTime * 0.045;
    float phase2 = az / ( 2.0 * PI ) * 1.5 - h * 0.32 + waveB * 0.11 + uTime * 0.035;

    vec3 rainbowA = sampleLegacyRainbow( phase1 );
    vec3 rainbowB = sampleLegacyRainbow( phase2 );

    vec3 chromeSheen = mix( rainbowA, rainbowB, 0.45 ) * ( 0.20 + 0.52 * ribbon1 + 0.32 * ribbon2 );
    skyCol = mix( skyCol, skyCol * 0.72 + chromeSheen, iriAmt * domeMask );
  }

  // Broad atmospheric mist belt merging seamlessly into FogExp2 (fogColor) at the horizon
  float fogBelt = exp( -pow( max( h + 0.01, -0.25 ) * 7.8, 2.0 ) ) * 0.74;
  float lowerFog = smoothstep( 0.04, -0.14, h ) * 0.68;
  skyCol = mix( skyCol, uFogColor, clamp( max( fogBelt, lowerFog ), 0.0, 0.88 ) );

  gl_FragColor = vec4( skyCol, 1.0 );

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ============================================================================
// 2. LOW-LYING VOLUMETRIC CANYON MIST LAYER SHADERS (INSTANCED, 1 DRAW CALL)
// ============================================================================

const CANYON_MIST_VERTEX = /* glsl */ `
attribute float aMistSeed;

varying vec2 vUv;
varying vec3 vWorldPos;
varying float vMistSeed;

void main() {
  vUv = uv;
  vMistSeed = aMistSeed;

  vec4 worldPosition = modelMatrix * instanceMatrix * vec4( position, 1.0 );
  vWorldPos = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const CANYON_MIST_FRAGMENT = /* glsl */ `
uniform vec3 uMistColor;
uniform vec3 uHorizonColor;
uniform float uMistOpacity;
uniform float uTime;
uniform float uWireframeMix;

varying vec2 vUv;
varying vec3 vWorldPos;
varying float vMistSeed;

float mistHash( vec2 p ) {
  p = fract( p * vec2( 127.1, 311.7 ) );
  p += dot( p, p + 34.17 );
  return fract( p.x * p.y );
}

float mistNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix( mistHash( i ), mistHash( i + vec2( 1.0, 0.0 ) ), u.x ),
    mix( mistHash( i + vec2( 0.0, 1.0 ) ), mistHash( i + vec2( 1.0, 1.0 ) ), u.x ),
    u.y
  );
}

float mistFbm( vec2 p ) {
  float v = 0.0;
  float a = 0.54;
  for ( int i = 0; i < 4; i ++ ) {
    v += a * mistNoise( p );
    p = p * 2.05 + vec2( 4.7, 2.3 );
    a *= 0.5;
  }
  return v;
}

void main() {
  // Smooth elliptical + vertical ground-hugging envelope -> zero rectangular plane edges
  vec2 centered = ( vUv - 0.5 ) * 2.0;
  float radial = 1.0 - smoothstep( 0.12, 0.98, length( centered * vec2( 0.95, 1.08 ) ) );
  float verticalFade = smoothstep( 0.0, 0.24, vUv.y ) * ( 1.0 - smoothstep( 0.36, 1.0, vUv.y ) );

  if ( radial * verticalFade < 0.004 ) {
    discard;
  }

  // Softly fade out mist plane as the camera drives close so bumper never clips a visible sheet
  float camDist = distance( cameraPosition, vWorldPos );
  float camProxFade = smoothstep( 10.0, 30.0, camDist );

  float driftDir = mod( floor( vMistSeed * 10.0 ), 2.0 ) > 0.5 ? 1.0 : -1.0;
  vec2 noiseUv =
    vUv * vec2( 3.2, 1.8 ) +
    vec2( vMistSeed * 13.7 + uTime * 0.018 * driftDir, -uTime * 0.006 );
  float billow = mistFbm( noiseUv );
  float wispMask = smoothstep( 0.26, 0.78, billow );

  // Attenuate volumetric mist in GHOST_TERM wireframe mode so hologram lines stay razor-sharp
  float modeGate = 1.0 - clamp( uWireframeMix, 0.0, 1.0 ) * 0.80;
  float alpha = radial * verticalFade * wispMask * camProxFade * uMistOpacity * modeGate;

  if ( alpha < 0.002 ) {
    discard;
  }

  vec3 mistCol = mix( uMistColor, uHorizonColor, smoothstep( 0.15, 0.85, vUv.y ) * 0.45 + billow * 0.20 );
  gl_FragColor = vec4( mistCol, alpha );

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ============================================================================
// 3. STREET-LEVEL RISING STEAM VENTS SHADERS (72 PUFFS IN 1 INSTANCED DRAW)
// ============================================================================

const STEAM_VENT_VERTEX = /* glsl */ `
attribute vec4 aSteamOrigin;
attribute vec4 aSteamParams;

uniform float uTime;
uniform vec2 uSteamWind;

varying vec2 vUv;
varying float vLife;
varying float vWarmth;
varying float vSeed;
varying float vProxFade;

void main() {
  vUv = uv;
  vWarmth = aSteamOrigin.w;
  vSeed = aSteamParams.w;

  // Endless staggered puff lifecycle (0 -> 1) rising from y = 0.2m up to ~5.8m
  float life = fract( uTime * aSteamParams.y + aSteamParams.x );
  vLife = life;

  float yRise = mix( 0.20, 5.80, pow( life, 0.86 ) );
  float spinSign = aSteamParams.w > 0.5 ? 1.0 : -1.0;

  // Gentle wind bend & turbulent thermal curl as the plume rises
  float bendX =
    uSteamWind.x * ( life * life * 3.2 ) +
    sin( life * 5.0 + aSteamParams.w * 15.7 + uTime * 0.85 ) * ( 0.30 * life );
  float bendZ =
    uSteamWind.y * ( life * life * 2.5 ) +
    cos( life * 4.4 + aSteamParams.w * 11.3 + uTime * 0.75 ) * ( 0.26 * life );

  vec3 puffCenter = vec3(
    aSteamOrigin.x + bendX,
    aSteamOrigin.y + yRise,
    aSteamOrigin.z + bendZ
  );

  // Expand smoothly from tight curb/pipe jet (~0.55m) into broad billowing cloud (~2.6m)
  float radius = aSteamParams.z * mix( 0.58, 2.75, smoothstep( 0.0, 1.0, life ) );

  // Camera-facing billboard rotated gently in 2D screen plane for organic billowing curl
  float rot = aSteamParams.w * 6.28318 + life * 1.45 * spinSign;
  float c = cos( rot );
  float s = sin( rot );
  vec2 rotatedQuad = vec2(
    position.x * c - position.y * s,
    position.x * s + position.y * c
  ) * radius;

  vec3 camRight = vec3( viewMatrix[ 0 ][ 0 ], viewMatrix[ 1 ][ 0 ], viewMatrix[ 2 ][ 0 ] );
  vec3 camUp = vec3( viewMatrix[ 0 ][ 1 ], viewMatrix[ 1 ][ 1 ], viewMatrix[ 2 ][ 1 ] );
  vec3 worldPos = puffCenter + camRight * rotatedQuad.x + camUp * rotatedQuad.y;

  // Near-camera fade (3..10m) & distance cull fade (125..165m)
  float camDist = distance( cameraPosition, puffCenter );
  vProxFade = smoothstep( 3.0, 10.0, camDist ) * ( 1.0 - smoothstep( 122.0, 165.0, camDist ) );

  gl_Position = projectionMatrix * viewMatrix * vec4( worldPos, 1.0 );
}
`;

const STEAM_VENT_FRAGMENT = /* glsl */ `
uniform sampler2D tSteamPuff;
uniform vec3 uMistColor;
uniform vec3 uHorizonColor;
uniform float uTime;
uniform float uWireframeMix;
uniform float uIridescentMix;
uniform float uModeIndex;
uniform vec3 uAccentPrimary;
uniform vec3 uAccentSecondary;

varying vec2 vUv;
varying float vLife;
varying float vWarmth;
varying float vSeed;
varying float vProxFade;

void main() {
  if ( vProxFade < 0.004 ) {
    discard;
  }

  // Sample procedural FBM radial puff texture + subtle secondary internal drift
  float puffTex = texture2D( tSteamPuff, vUv ).a;
  vec2 driftUv = clamp(
    vUv + vec2( sin( uTime * 0.35 + vSeed * 9.0 ), cos( uTime * 0.28 + vSeed * 7.0 ) ) * 0.08,
    vec2( 0.02 ),
    vec2( 0.98 )
  );
  float puffDetail = texture2D( tSteamPuff, driftUv ).r;
  float puffShape = puffTex * ( 0.68 + 0.44 * puffDetail );

  // Smooth birth ramp & soft upper dissipation as steam disperses into twilight air
  float lifeEnv = smoothstep( 0.0, 0.14, vLife ) * pow( clamp( 1.0 - vLife, 0.0, 1.0 ), 1.35 );

  // Dim cleanly in GHOST_TERM wireframe mode so vector lines stay unobstructed
  float wireGate = 1.0 - clamp( uWireframeMix, 0.0, 1.0 ) * 0.84;
  float alpha = puffShape * lifeEnv * vProxFade * wireGate * 0.22;

  if ( alpha < 0.003 ) {
    discard;
  }

  // Warm streetlamp / ramen-shop amber underglow near base -> cool blue-slate twilight mist aloft
  vec3 coolTwilightSteam = mix( uMistColor, uHorizonColor, 0.58 ) * 1.16 + vec3( 0.05, 0.06, 0.08 );
  vec3 warmShopGlow = mix( vec3( 0.82, 0.52, 0.30 ), uAccentPrimary * 0.75 + vec3( 0.32, 0.22, 0.14 ), 0.35 );
  float baseWarmMask = vWarmth * pow( clamp( 1.0 - vLife * 1.15, 0.0, 1.0 ), 1.5 );
  vec3 steamCol = mix( coolTwilightSteam, warmShopGlow, baseWarmMask * 0.68 );

  // Mode 03 (GHOST_TERM): faint holographic emerald tint
  steamCol = mix( steamCol, vec3( 0.04, 0.45, 0.24 ), clamp( uWireframeMix, 0.0, 1.0 ) * 0.7 );

  // Mode 00 (OG_2024 / uModeIndex == 3): subtle pearlescent pastel sheen
  float legacyFactor = max( clamp( uIridescentMix, 0.0, 1.0 ), step( 2.5, uModeIndex ) );
  if ( legacyFactor > 0.01 ) {
    vec3 pearl = 0.68 + 0.28 * cos( 6.28318 * ( vLife * 0.75 + vSeed - uTime * 0.08 + vec3( 0.0, 0.33, 0.67 ) ) );
    steamCol = mix( steamCol, mix( steamCol, pearl, 0.48 ), legacyFactor );
  }

  gl_FragColor = vec4( steamCol, alpha );

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ============================================================================
// 4. FINE PHYSICALLY-GROUNDED 3D FALLING RAIN SHADERS (1 DRAW CALL)
// ============================================================================

const RAIN_STREAK_VERTEX = /* glsl */ `
attribute vec4 aSeed;
attribute vec2 aCorner;

uniform vec3 uCamPos;
uniform vec3 uVolume;
uniform float uRainPhase;
uniform float uRainIntensity;
uniform vec2 uWindSlant;
uniform vec2 uWindOffset;

varying vec2 vCorner;
varying float vAlpha;
varying float vSpeedSeed;
varying vec3 vDropWorld;

void main() {
  vCorner = aCorner;
  vSpeedSeed = aSeed.w;

  // World-space trajectory wrapped seamlessly inside uVolume around uCamPos
  vec3 basePos = vec3(
    aSeed.x * uVolume.x + uWindOffset.x * aSeed.w,
    aSeed.y * uVolume.y - uRainPhase * aSeed.w,
    aSeed.z * uVolume.z + uWindOffset.y * aSeed.w
  );

  vec3 rel = mod( basePos - uCamPos + uVolume * 0.5, uVolume ) - uVolume * 0.5;
  vec3 dropCenter = uCamPos + rel;
  vDropWorld = dropCenter;

  // Velocity vector (downward + wind slant) for screen-facing streak filament orientation
  vec3 fallDir = normalize( vec3( uWindSlant.x, -1.0, uWindSlant.y ) );
  vec3 toCam = uCamPos - dropCenter;
  float camDist = length( toCam );
  vec3 viewDir = camDist > 1e-3 ? ( toCam / camDist ) : vec3( 0.0, 0.0, 1.0 );

  vec3 sideDir = cross( fallDir, viewDir );
  float sideLen = length( sideDir );
  sideDir = sideLen > 1e-4 ? ( sideDir / sideLen ) : vec3( 1.0, 0.0, 0.0 );

  // Hair-fine realistic motion-blurred raindrop filaments (never thick white scratches)
  float intensity = clamp( uRainIntensity, 0.0, 1.0 );
  float streakLength = mix( 0.24, 0.72, intensity ) * ( 0.75 + 0.40 * aSeed.w );
  float streakHalfWidth = mix( 0.0030, 0.0062, intensity );

  float activeScale = step( 0.01, intensity );
  vec3 worldVertex =
    dropCenter +
    ( sideDir * ( aCorner.x * streakHalfWidth ) + fallDir * ( ( aCorner.y - 0.5 ) * streakLength ) ) * activeScale;

  // Generous near-lens fade (2.8m..8.5m) prevents close drops from drawing thick lines across camera
  float nearFade = smoothstep( 2.8, 8.5, camDist );
  float farFade = 1.0 - smoothstep( uVolume.x * 0.30, uVolume.x * 0.48, max( abs( rel.x ), abs( rel.z ) ) );
  float topBottomFade =
    smoothstep( -uVolume.y * 0.48, -uVolume.y * 0.32, rel.y ) *
    ( 1.0 - smoothstep( uVolume.y * 0.32, uVolume.y * 0.48, rel.y ) );
  float groundClip = smoothstep( 0.05, 0.75, dropCenter.y );

  vAlpha = nearFade * farFade * topBottomFade * groundClip;

  gl_Position = projectionMatrix * viewMatrix * vec4( worldVertex, 1.0 );
}
`;

const RAIN_STREAK_FRAGMENT = /* glsl */ `
uniform float uRainIntensity;
uniform float uWireframeMix;
uniform float uIridescentMix;
uniform vec3 uSkyHorizon;
uniform vec3 uAccentPrimary;
uniform vec3 uAccentSecondary;
uniform float uTime;

varying vec2 vCorner;
varying float vAlpha;
varying float vSpeedSeed;
varying vec3 vDropWorld;

void main() {
  // Fine gaussian-like cross-section & tapered motion-blur ends
  float radial = exp( -pow( abs( vCorner.x ) * 2.1, 2.0 ) );
  float along = smoothstep( 0.0, 0.30, vCorner.y ) * ( 1.0 - smoothstep( 0.38, 1.0, vCorner.y ) );

  // Drops glint subtly where they pass near streetlamp corridors and stay faint in unlit air
  float lampGlint =
    0.48 +
    0.52 * smoothstep( -0.2, 0.9, sin( vDropWorld.z * 0.26 ) * cos( vDropWorld.x * 0.18 ) );
  float intensityCurve = smoothstep( 0.02, 1.0, uRainIntensity );
  float alpha = radial * along * vAlpha * lampGlint * mix( 0.08, 0.22, intensityCurve );

  if ( alpha < 0.003 ) {
    discard;
  }

  // Translucent misty slate-silver water glint catching ambient twilight & streetlamp tint
  vec3 waterTint = mix( uSkyHorizon * 1.15 + vec3( 0.18, 0.22, 0.28 ), uAccentPrimary, 0.14 );

  // Phosphor faint emerald digital drizzle
  vec3 phosphorRain = mix( vec3( 0.0, 0.85, 0.38 ), uAccentSecondary, 0.35 );
  waterTint = mix( waterTint, phosphorRain, clamp( uWireframeMix, 0.0, 1.0 ) );

  // Legacy subtle prismatic shimmer
  float prismT = fract( vSpeedSeed * 2.3 - uTime * 0.25 + vCorner.y * 0.4 );
  vec3 prismCol = 0.52 + 0.40 * cos( 6.28318 * ( prismT + vec3( 0.0, 0.33, 0.67 ) ) );
  waterTint = mix( waterTint, prismCol, clamp( uIridescentMix, 0.0, 1.0 ) * 0.65 );

  gl_FragColor = vec4( waterTint, alpha );

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ============================================================================
// 5. VOLUMETRIC FRESNEL SEARCHLIGHT CONE SHADERS
// ============================================================================

const SEARCHLIGHT_VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vUv = uv;
  vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
  vWorldPos = worldPosition.xyz;
  vWorldNormal = normalize( mat3( modelMatrix ) * normal );
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const SEARCHLIGHT_FRAGMENT = /* glsl */ `
uniform vec3 uBeamColor;
uniform float uOpacity;
uniform float uTime;
uniform float uPhaseOffset;
uniform float uIridescentMix;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  if ( uOpacity < 0.002 ) {
    discard;
  }

  vec3 toCam = cameraPosition - vWorldPos;
  float dist = length( toCam );
  vec3 viewDir = dist > 1e-4 ? ( toCam / dist ) : vec3( 0.0, 0.0, 1.0 );

  // Smooth Fresnel edge feathering -> zero hard polygonal cone silhouettes
  float ndv = abs( dot( normalize( vWorldNormal ), viewDir ) );
  float fresnelCore = pow( clamp( ndv, 0.0, 1.0 ), 2.35 );

  float baseFade = smoothstep( 0.0, 0.055, vUv.y );
  float tipFade = pow( clamp( 1.0 - vUv.y, 0.0, 1.0 ), 1.65 );
  float nearCamFade = smoothstep( 3.0, 16.0, dist );

  float mistWave =
    0.82 +
    0.18 * sin( vUv.y * 16.0 - uTime * 1.4 + uPhaseOffset ) *
           cos( vUv.x * 12.566 + uTime * 0.45 );

  float alpha = fresnelCore * baseFade * tipFade * nearCamFade * mistWave * uOpacity;
  if ( alpha < 0.0015 ) {
    discard;
  }

  vec3 col = uBeamColor;
  if ( uIridescentMix > 0.01 ) {
    vec3 iriShift = 0.58 + 0.42 * cos( 6.28318 * ( vUv.y * 0.55 - uTime * 0.08 + uPhaseOffset * 0.15 + vec3( 0.0, 0.33, 0.67 ) ) );
    col = mix( col, iriShift, uIridescentMix * 0.55 );
  }

  gl_FragColor = vec4( col * 1.25, alpha );

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ============================================================================
// 6. DETERMINISTIC PRNG & PROCEDURAL TEXTURE HELPERS
// ============================================================================

/**
 * Deterministic PRNG (Mulberry32) so silhouettes, vents, mist & rain match across reloads.
 *
 * @param {number} seed
 * @returns {() => number}
 */
function createSeededRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix, iy) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy);
  const b = hash2D(ix + 1, iy);
  const c = hash2D(ix, iy + 1);
  const d = hash2D(ix + 1, iy + 1);
  return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
}

function fbm2D(x, y) {
  let sum = 0;
  let amp = 0.52;
  let px = x;
  let py = y;
  for (let i = 0; i < 4; i += 1) {
    sum += amp * valueNoise2D(px, py);
    const nx = px * 1.62 - py * 1.21 + 5.7;
    const ny = px * 1.21 + py * 1.62 + 3.1;
    px = nx;
    py = ny;
    amp *= 0.5;
  }
  return sum;
}

/**
 * Generates a soft billowing FBM radial steam-puff texture (`128x128`).
 * Uses `<canvas>` in browser (`CanvasTexture`) with an identical `DataTexture` fallback in Node ESM.
 *
 * @param {typeof import('three')} THREE
 * @returns {import('three').Texture}
 */
function createSteamPuffTexture(THREE) {
  const size = 128;
  const pixels = new Uint8ClampedArray(size * size * 4);

  for (let y = 0; y < size; y += 1) {
    const ny = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x += 1) {
      const nx = (x / (size - 1)) * 2 - 1;
      const r = Math.hypot(nx, ny);
      const radial = Math.max(0, 1 - r);
      const softEnvelope = radial * radial * (3 - 2 * radial);

      const n1 = fbm2D((nx + 1.5) * 3.1, (ny + 1.5) * 3.1);
      const n2 = fbm2D((nx + 4.2) * 6.4, (ny - 2.1) * 6.4);
      const wisp = Math.min(1, Math.max(0, (n1 * 0.68 + n2 * 0.36 - 0.16) * 1.45));
      const alpha = Math.min(1, Math.max(0, softEnvelope * (0.45 + 0.72 * wisp)));
      const detail = Math.min(1, Math.max(0, 0.55 + 0.45 * n2));

      const idx = (y * size + x) * 4;
      const lum = Math.round(detail * 255);
      pixels[idx] = lum;
      pixels[idx + 1] = lum;
      pixels[idx + 2] = lum;
      pixels[idx + 3] = Math.round(alpha * 255);
    }
  }

  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const imgData = new ImageData(pixels, size, size);
      ctx.putImageData(imgData, 0, 0);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.NoColorSpace;
      tex.needsUpdate = true;
      return tex;
    }
  }

  const tex = new THREE.DataTexture(new Uint8Array(pixels.buffer), size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a glowing Blade Runner-style holo-ad panel texture (`256x64`) for the sky-cruiser flanks.
 *
 * @param {typeof import('three')} THREE
 * @returns {import('three').Texture}
 */
function createDirigibleHoloTexture(THREE) {
  const width = 256;
  const height = 64;

  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#08101c";
      ctx.fillRect(0, 0, width, height);

      const grad = ctx.createLinearGradient(0, 0, width, 0);
      grad.addColorStop(0.0, "rgba(255, 207, 125, 0.20)");
      grad.addColorStop(0.45, "rgba(255, 168, 76, 0.42)");
      grad.addColorStop(0.55, "rgba(0, 229, 255, 0.42)");
      grad.addColorStop(1.0, "rgba(0, 229, 255, 0.18)");
      ctx.fillStyle = grad;
      ctx.fillRect(4, 4, width - 8, height - 8);

      // Crisp amber + cyan holographic borders & telemetry bars
      ctx.strokeStyle = "#ffcf7d";
      ctx.lineWidth = 2.5;
      ctx.strokeRect(5, 5, 118, height - 10);

      ctx.strokeStyle = "#00e5ff";
      ctx.strokeRect(131, 5, 120, height - 10);

      ctx.fillStyle = "#ffcf7d";
      ctx.font = "bold 17px monospace";
      ctx.fillText("OFF-WORLD", 14, 28);
      ctx.font = "bold 12px monospace";
      ctx.fillStyle = "#ffe6b8";
      ctx.fillText("SHUTO // 新世界", 14, 47);

      ctx.fillStyle = "#00e5ff";
      ctx.font = "bold 16px monospace";
      ctx.fillText("EDEN-CORP", 142, 28);
      for (let b = 0; b < 7; b += 1) {
        const bh = 6 + ((b * 5) % 11);
        ctx.fillRect(142 + b * 14, 49 - bh, 9, bh);
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    }
  }

  // Headless Node ESM DataTexture fallback with warm-amber & cyan holographic bands
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const borderY = y < 5 || y >= height - 5;
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const isRight = x >= 128;
      const stripe = (x % 18) < 11 && y > 16 && y < 48;
      if (borderY || stripe) {
        data[idx] = isRight ? 0 : 255;
        data[idx + 1] = isRight ? 229 : 207;
        data[idx + 2] = isRight ? 255 : 125;
        data[idx + 3] = 255;
      } else {
        data[idx] = 14;
        data[idx + 1] = 24;
        data[idx + 2] = 38;
        data[idx + 3] = 255;
      }
    }
  }
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the procedural misty dusk sky dome, 9 drifting volumetric canyon mist layers,
 * 18 street-level rising steam vents (72 instanced puffs), a cruising high-altitude
 * Blade Runner-style cyberpunk ad-dirigible, distant megastructure horizon silhouette ring,
 * fine 3D falling rain volume (~1,080 streaks), and volumetric sweeping sky searchlights.
 *
 * @type {import('./contracts.js').CreateWeatherAndSkyFn}
 */
export function createWeatherAndSky(THREE, sharedUniforms) {
  const shared = sharedUniforms || createSharedUniforms();
  const initial = WORLD_MODE_PRESETS.voltage;
  const rng = createSeededRandom(0x53485554); // "SHUT"

  const group = new THREE.Group();
  group.name = "weather-and-sky-group";

  const disposableGeometries = [];
  const disposableMaterials = [];
  const disposableTextures = [];

  // -------------------------------------------------------------------------
  // 1. PROCEDURAL MISTY TWILIGHT SKY DOME (BackSide SphereGeometry, r=420m)
  // -------------------------------------------------------------------------
  const legacyRainbowColors = LEGACY_RAINBOW_HEX.map((hex) => new THREE.Color(hex));

  const skyGeo = new THREE.SphereGeometry(420, 48, 32);
  disposableGeometries.push(skyGeo);

  const skyUniforms = {
    uSkyTop: { value: new THREE.Color(initial.skyTop) },
    uSkyHorizon: { value: new THREE.Color(initial.skyHorizon) },
    uSkyBottom: { value: new THREE.Color(initial.skyBottom) },
    uFogColor: { value: new THREE.Color(initial.fogColor) },
    uRainIntensity: { value: initial.rainIntensity },
    uDuskMix: { value: 1.0 },
    uLegacyRainbow: { value: legacyRainbowColors },
    uTime: shared.uTime,
    uWireframeMix: shared.uWireframeMix,
    uIridescentMix: shared.uIridescentMix,
    uAccentPrimary: shared.uAccentPrimary,
    uAccentSecondary: shared.uAccentSecondary,
  };

  const skyMat = new THREE.ShaderMaterial({
    name: "CyberSkyDomeMaterial",
    uniforms: skyUniforms,
    vertexShader: SKY_DOME_VERTEX,
    fragmentShader: SKY_DOME_FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  disposableMaterials.push(skyMat);

  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.name = "procedural-sky-dome";
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -100;
  group.add(skyDome);

  // -------------------------------------------------------------------------
  // 2. DISTANT ATMOSPHERIC SKYLINE RING (Super-ellipse outside +-144m city)
  // -------------------------------------------------------------------------
  const skylineCount = 96;
  const towerUnitGeo = new THREE.BoxGeometry(1, 1, 1);
  towerUnitGeo.translate(0, 0.5, 0);
  disposableGeometries.push(towerUnitGeo);

  const skylineMat = new THREE.MeshLambertMaterial({
    color: new THREE.Color(initial.fogColor).multiplyScalar(0.68),
    emissive: new THREE.Color(initial.skyHorizon).multiplyScalar(0.28),
    emissiveIntensity: 0.4,
    fog: true,
  });
  injectWorldModeShader(skylineMat, shared, {
    gridScale: 0.45,
    wireframeStrength: 0.55,
    iridescentStrength: 0.5,
    scanStrength: 0.35,
    interiorDim: 0.08,
  });
  disposableMaterials.push(skylineMat);

  const skylineMesh = new THREE.InstancedMesh(towerUnitGeo, skylineMat, skylineCount);
  skylineMesh.name = "distant-skyline-ring";
  skylineMesh.frustumCulled = false;
  skylineMesh.castShadow = false;
  skylineMesh.receiveShadow = false;

  const dummy = new THREE.Object3D();
  const instanceTint = new THREE.Color();

  for (let i = 0; i < skylineCount; i += 1) {
    const angle = (i / skylineCount) * Math.PI * 2 + (rng() - 0.5) * 0.035;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    const cornerBoost = Math.pow(Math.abs(cosA * sinA) * 2.0, 1.35) * 38.0;
    const radius = 178.0 + rng() * 48.0 + cornerBoost;
    const x = cosA * radius;
    const z = sinA * radius;

    const northHero = z < -120 ? 1.28 : 1.0;
    const width = 16.0 + rng() * 24.0;
    const depth = 14.0 + rng() * 20.0;
    const height = (36.0 + Math.pow(rng(), 1.35) * 102.0) * northHero;

    dummy.position.set(x, -0.5, z);
    dummy.rotation.set(0, -angle + (rng() - 0.5) * 0.35, 0);
    dummy.scale.set(width, height, depth);
    dummy.updateMatrix();
    skylineMesh.setMatrixAt(i, dummy.matrix);

    const shade = 0.76 + rng() * 0.42;
    instanceTint.setRGB(0.88 * shade, 0.94 * shade, 1.05 * shade);
    skylineMesh.setColorAt(i, instanceTint);
  }
  skylineMesh.instanceMatrix.needsUpdate = true;
  if (skylineMesh.instanceColor) {
    skylineMesh.instanceColor.needsUpdate = true;
  }
  group.add(skylineMesh);

  // -------------------------------------------------------------------------
  // 3. LOW-LYING ATMOSPHERIC CANYON MIST LAYERS (9 PLANES IN 1 INSTANCED DRAW)
  // -------------------------------------------------------------------------
  const mistLayerSpecs = [
    { x: 0, y: 17.5, z: -126, w: 128, h: 36, rotY: 0.03, driftAmp: 6.5, driftFreq: 0.07, seed: 0.13 },
    { x: -16, y: 14.5, z: -108, w: 108, h: 30, rotY: -0.08, driftAmp: 5.5, driftFreq: 0.09, seed: 0.27 },
    { x: 18, y: 13.0, z: -92, w: 102, h: 28, rotY: 0.07, driftAmp: 6.0, driftFreq: 0.08, seed: 0.41 },
    { x: -10, y: 11.5, z: -76, w: 92, h: 24, rotY: -0.05, driftAmp: 4.8, driftFreq: 0.10, seed: 0.56 },
    { x: 14, y: 10.0, z: -60, w: 86, h: 22, rotY: 0.09, driftAmp: 5.2, driftFreq: 0.085, seed: 0.68 },
    { x: -12, y: 8.8, z: -46, w: 78, h: 20, rotY: -0.06, driftAmp: 4.2, driftFreq: 0.11, seed: 0.79 },
    { x: 24, y: 8.2, z: -26, w: 66, h: 18, rotY: -0.22, driftAmp: 3.6, driftFreq: 0.12, seed: 0.88 },
    { x: -20, y: 9.5, z: -32, w: 70, h: 19, rotY: 0.14, driftAmp: 4.0, driftFreq: 0.095, seed: 0.94 },
    { x: 0, y: 16.0, z: 108, w: 122, h: 34, rotY: 0.02, driftAmp: 6.0, driftFreq: 0.075, seed: 0.33 },
  ];

  const mistGeo = new THREE.PlaneGeometry(1, 1, 1, 1);
  const mistSeeds = new Float32Array(mistLayerSpecs.length);
  for (let i = 0; i < mistLayerSpecs.length; i += 1) {
    mistSeeds[i] = mistLayerSpecs[i].seed;
  }
  mistGeo.setAttribute("aMistSeed", new THREE.InstancedBufferAttribute(mistSeeds, 1));
  disposableGeometries.push(mistGeo);

  const mistUniforms = {
    uMistColor: { value: new THREE.Color(initial.fogColor) },
    uHorizonColor: { value: new THREE.Color(initial.skyHorizon) },
    uMistOpacity: { value: 0.13 },
    uTime: shared.uTime,
    uWireframeMix: shared.uWireframeMix,
  };

  const mistMat = new THREE.ShaderMaterial({
    name: "CyberVolumetricCanyonMistMaterial",
    uniforms: mistUniforms,
    vertexShader: CANYON_MIST_VERTEX,
    fragmentShader: CANYON_MIST_FRAGMENT,
    transparent: true,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  disposableMaterials.push(mistMat);

  const mistMesh = new THREE.InstancedMesh(mistGeo, mistMat, mistLayerSpecs.length);
  mistMesh.name = "low-lying-canyon-mist";
  mistMesh.frustumCulled = false;
  mistMesh.renderOrder = 12;

  for (let i = 0; i < mistLayerSpecs.length; i += 1) {
    const spec = mistLayerSpecs[i];
    dummy.position.set(spec.x, spec.y, spec.z);
    dummy.rotation.set(0, spec.rotY, 0);
    dummy.scale.set(spec.w, spec.h, 1);
    dummy.updateMatrix();
    mistMesh.setMatrixAt(i, dummy.matrix);
  }
  mistMesh.instanceMatrix.needsUpdate = true;
  group.add(mistMesh);

  // -------------------------------------------------------------------------
  // 4. STREET-LEVEL RISING STEAM VENTS (18 EMITTERS x 4 PUFFS = 72 INSTANCES, 1 DRAW)
  // -------------------------------------------------------------------------
  // Strictly outside all vertical roads (|x| >= 11.3m) and horizontal cross-streets (|z - nearestH| >= 9m)
  const steamEmitterSpecs = [
    { x: -11.4, z: 37.5, warm: 0.78 },
    { x: 11.5, z: 34.0, warm: 0.65 },
    { x: 11.4, z: 29.0, warm: 0.72 },
    { x: -13.6, z: 26.5, warm: 0.96 },
    { x: 13.5, z: 19.5, warm: 0.88 },
    { x: -11.3, z: 11.5, warm: 0.58 },
    { x: 11.4, z: -11.6, warm: 0.60 },
    { x: -13.8, z: -14.5, warm: 0.95 },
    { x: -11.5, z: -24.0, warm: 0.52 },
    { x: -13.7, z: -34.5, warm: 0.90 },
    { x: 11.4, z: -36.5, warm: 0.65 },
    { x: -11.3, z: -59.5, warm: 0.56 },
    { x: 13.6, z: -63.0, warm: 0.92 },
    { x: -13.8, z: -74.0, warm: 0.84 },
    { x: 11.5, z: -83.5, warm: 0.58 },
    { x: -11.4, z: -86.5, warm: 0.62 },
    { x: 13.5, z: -106.5, warm: 0.88 },
    { x: -13.4, z: 58.5, warm: 0.82 },
  ].map((s) => ({ x: getBoulevardCenterX(s.z) + s.x, z: s.z, warm: s.warm }));

  const puffsPerVent = 4;
  const totalSteamPuffs = steamEmitterSpecs.length * puffsPerVent;

  const steamPuffTex = createSteamPuffTexture(THREE);
  disposableTextures.push(steamPuffTex);

  const steamGeo = new THREE.PlaneGeometry(1, 1, 1, 1);
  const steamOrigins = new Float32Array(totalSteamPuffs * 4);
  const steamParams = new Float32Array(totalSteamPuffs * 4);

  for (let v = 0; v < steamEmitterSpecs.length; v += 1) {
    const emitter = steamEmitterSpecs[v];
    const ventSpeed = 0.20 + rng() * 0.11;
    const ventRadius = 0.62 + rng() * 0.26;

    for (let p = 0; p < puffsPerVent; p += 1) {
      const idx = v * puffsPerVent + p;
      const oBase = idx * 4;

      steamOrigins[oBase] = emitter.x + (rng() - 0.5) * 0.22;
      steamOrigins[oBase + 1] = WORLD.SIDEWALK_Y;
      steamOrigins[oBase + 2] = emitter.z + (rng() - 0.5) * 0.22;
      steamOrigins[oBase + 3] = emitter.warm;

      steamParams[oBase] = (p / puffsPerVent + rng() * 0.08) % 1.0;
      steamParams[oBase + 1] = ventSpeed * (0.92 + rng() * 0.16);
      steamParams[oBase + 2] = ventRadius * (0.90 + rng() * 0.22);
      steamParams[oBase + 3] = rng();
    }
  }

  steamGeo.setAttribute("aSteamOrigin", new THREE.InstancedBufferAttribute(steamOrigins, 4));
  steamGeo.setAttribute("aSteamParams", new THREE.InstancedBufferAttribute(steamParams, 4));
  disposableGeometries.push(steamGeo);

  const steamUniforms = {
    tSteamPuff: { value: steamPuffTex },
    uMistColor: mistUniforms.uMistColor,
    uHorizonColor: mistUniforms.uHorizonColor,
    uSteamWind: { value: new THREE.Vector2(0.32, -0.18) },
    uTime: shared.uTime,
    uWireframeMix: shared.uWireframeMix,
    uIridescentMix: shared.uIridescentMix,
    uModeIndex: shared.uModeIndex,
    uAccentPrimary: shared.uAccentPrimary,
    uAccentSecondary: shared.uAccentSecondary,
  };

  const steamMat = new THREE.ShaderMaterial({
    name: "CyberStreetSteamVentMaterial",
    uniforms: steamUniforms,
    vertexShader: STEAM_VENT_VERTEX,
    fragmentShader: STEAM_VENT_FRAGMENT,
    transparent: true,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  disposableMaterials.push(steamMat);

  const steamMesh = new THREE.InstancedMesh(steamGeo, steamMat, totalSteamPuffs);
  steamMesh.name = "street-steam-vents";
  steamMesh.frustumCulled = false;
  steamMesh.renderOrder = 16;

  dummy.position.set(0, 0, 0);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);
  dummy.updateMatrix();
  for (let i = 0; i < totalSteamPuffs; i += 1) {
    steamMesh.setMatrixAt(i, dummy.matrix);
  }
  steamMesh.instanceMatrix.needsUpdate = true;
  group.add(steamMesh);

  // -------------------------------------------------------------------------
  // 5. HIGH-ALTITUDE DRIFTING CYBERPUNK AD-DIRIGIBLE / SKY-CRUISER (4 MESHES)
  // -------------------------------------------------------------------------
  const dirigibleGroup = new THREE.Group();
  dirigibleGroup.name = "cyberpunk-ad-dirigible";

  // 5a. Armored faceted Zeppelin hull + ventral command gondola + 4 tail fins + twin aft nacelles (1 merged mesh)
  const hullProfile = [];
  const hullSteps = 16;
  const hullHalfLen = 13.5;
  for (let i = 0; i <= hullSteps; i += 1) {
    const u = i / hullSteps; // 0 = aft tail, 1 = forward nose
    const zCoord = (u - 0.5) * (hullHalfLen * 2.0);
    // Streamlined tear-drop airship envelope (blunter forward bow, tapered aft tail)
    const bowShape = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.78)), 0.72);
    const radius = Math.max(0.08, 3.55 * bowShape);
    hullProfile.push(new THREE.Vector2(radius, zCoord));
  }
  const envelopeGeo = new THREE.LatheGeometry(hullProfile, 16);
  envelopeGeo.rotateX(Math.PI * 0.5); // Align longitudinal axis with +Z (nose) / -Z (tail)
  envelopeGeo.scale(0.94, 0.86, 1.0);

  const gondolaGeo = new THREE.BoxGeometry(2.3, 1.45, 8.6);
  gondolaGeo.translate(0, -3.15, 1.1);

  const nacellePortGeo = new THREE.CylinderGeometry(0.62, 0.78, 4.2, 12);
  nacellePortGeo.rotateX(Math.PI * 0.5);
  nacellePortGeo.translate(-3.35, -0.85, -6.2);

  const nacelleStbdGeo = new THREE.CylinderGeometry(0.62, 0.78, 4.2, 12);
  nacelleStbdGeo.rotateX(Math.PI * 0.5);
  nacelleStbdGeo.translate(3.35, -0.85, -6.2);

  const vFinGeo = new THREE.BoxGeometry(0.24, 5.4, 4.6);
  vFinGeo.translate(0, 0.8, -10.2);

  const hFinGeo = new THREE.BoxGeometry(7.2, 0.24, 4.2);
  hFinGeo.translate(0, 0.0, -10.2);

  const hullParts = [envelopeGeo, gondolaGeo, nacellePortGeo, nacelleStbdGeo, vFinGeo, hFinGeo];
  const dirigibleHullGeo = mergeGeometries(hullParts, false);
  for (let i = 0; i < hullParts.length; i += 1) {
    hullParts[i].dispose();
  }
  disposableGeometries.push(dirigibleHullGeo);

  const dirigibleHullMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#1b2433"),
    roughness: 0.38,
    metalness: 0.62,
    emissive: new THREE.Color("#0c1422"),
    emissiveIntensity: 0.35,
    fog: true,
  });
  injectWorldModeShader(dirigibleHullMat, shared, {
    gridScale: 0.65,
    wireframeStrength: 0.9,
    iridescentStrength: 0.65,
    scanStrength: 0.85,
  });
  disposableMaterials.push(dirigibleHullMat);

  const dirigibleHullMesh = new THREE.Mesh(dirigibleHullGeo, dirigibleHullMat);
  dirigibleHullMesh.name = "dirigible-armored-hull";
  dirigibleGroup.add(dirigibleHullMesh);

  // 5b. Glowing flank holo-screen panels + twin aft thruster cores (1 merged mesh)
  const dirigibleHoloTex = createDirigibleHoloTexture(THREE);
  disposableTextures.push(dirigibleHoloTex);

  const portScreenGeo = new THREE.PlaneGeometry(11.6, 2.55, 6, 1);
  portScreenGeo.rotateY(-Math.PI * 0.5);
  portScreenGeo.rotateZ(0.08);
  portScreenGeo.translate(-3.42, 0.12, 0.8);

  const stbdScreenGeo = new THREE.PlaneGeometry(11.6, 2.55, 6, 1);
  stbdScreenGeo.rotateY(Math.PI * 0.5);
  stbdScreenGeo.rotateZ(-0.08);
  stbdScreenGeo.translate(3.42, 0.12, 0.8);

  const portThrusterGeo = new THREE.CylinderGeometry(0.50, 0.38, 0.45, 12);
  portThrusterGeo.rotateX(Math.PI * 0.5);
  portThrusterGeo.translate(-3.35, -0.85, -8.35);

  const stbdThrusterGeo = new THREE.CylinderGeometry(0.50, 0.38, 0.45, 12);
  stbdThrusterGeo.rotateX(Math.PI * 0.5);
  stbdThrusterGeo.translate(3.35, -0.85, -8.35);

  const holoParts = [portScreenGeo, stbdScreenGeo, portThrusterGeo, stbdThrusterGeo];
  const dirigibleHoloGeo = mergeGeometries(holoParts, false);
  for (let i = 0; i < holoParts.length; i += 1) {
    holoParts[i].dispose();
  }
  disposableGeometries.push(dirigibleHoloGeo);

  const dirigibleHoloMat = new THREE.MeshBasicMaterial({
    map: dirigibleHoloTex,
    color: new THREE.Color("#ffffff"),
    side: THREE.DoubleSide,
    fog: true,
  });
  disposableMaterials.push(dirigibleHoloMat);

  const dirigibleHoloMesh = new THREE.Mesh(dirigibleHoloGeo, dirigibleHoloMat);
  dirigibleHoloMesh.name = "dirigible-holo-screens";
  dirigibleGroup.add(dirigibleHoloMesh);

  // 5c. Blinking crimson/amber wingtip & dorsal navigation beacons (1 merged mesh)
  const beaconOffsets = [
    [-3.7, 0.0, -10.4],
    [3.7, 0.0, -10.4],
    [0.0, 3.6, -10.6],
    [0.0, -3.95, 3.8],
  ];
  const beaconParts = [];
  for (let i = 0; i < beaconOffsets.length; i += 1) {
    const bGeo = new THREE.SphereGeometry(0.32, 8, 6);
    bGeo.translate(beaconOffsets[i][0], beaconOffsets[i][1], beaconOffsets[i][2]);
    beaconParts.push(bGeo);
  }
  const dirigibleBeaconGeo = mergeGeometries(beaconParts, false);
  for (let i = 0; i < beaconParts.length; i += 1) {
    beaconParts[i].dispose();
  }
  disposableGeometries.push(dirigibleBeaconGeo);

  const dirigibleBeaconMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#ff2a3c"),
    fog: false,
  });
  disposableMaterials.push(dirigibleBeaconMat);

  const dirigibleBeaconMesh = new THREE.Mesh(dirigibleBeaconGeo, dirigibleBeaconMat);
  dirigibleBeaconMesh.name = "dirigible-nav-beacons";
  dirigibleGroup.add(dirigibleBeaconMesh);

  // 5d. Soft volumetric downward conical searchlight beam slicing through twilight mist
  const blimpBeamLen = 50.0;
  // Narrow emitter (0.45m) at y=0 flaring downward to 10.5m at y=-50m; flip V so vUv.y=0 at emitter, 1 at bottom tip
  const blimpBeamGeo = new THREE.CylinderGeometry(0.45, 10.5, blimpBeamLen, 24, 1, true);
  blimpBeamGeo.translate(0, -blimpBeamLen * 0.5, 0);
  const blimpUv = blimpBeamGeo.attributes.uv;
  for (let i = 0; i < blimpUv.count; i += 1) {
    blimpUv.setY(i, 1.0 - blimpUv.getY(i));
  }
  disposableGeometries.push(blimpBeamGeo);

  const dirigibleBeamMat = new THREE.ShaderMaterial({
    name: "CyberDirigibleSearchlightMaterial",
    uniforms: {
      uBeamColor: { value: new THREE.Color("#ffd9a0") },
      uOpacity: { value: 0.19 },
      uPhaseOffset: { value: 1.85 },
      uTime: shared.uTime,
      uIridescentMix: shared.uIridescentMix,
    },
    vertexShader: SEARCHLIGHT_VERTEX,
    fragmentShader: SEARCHLIGHT_FRAGMENT,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
    fog: false,
  });
  disposableMaterials.push(dirigibleBeamMat);

  const dirigibleBeamMesh = new THREE.Mesh(blimpBeamGeo, dirigibleBeamMat);
  dirigibleBeamMesh.name = "dirigible-downward-searchlight";
  dirigibleBeamMesh.position.set(0, -3.75, 2.8);
  dirigibleBeamMesh.renderOrder = 19;
  dirigibleGroup.add(dirigibleBeamMesh);

  // Set initial high-altitude downtown canyon position before first update
  dirigibleGroup.position.set(-12.3, 66.5, -88.0);
  group.add(dirigibleGroup);

  // -------------------------------------------------------------------------
  // 6. FINE 3D FALLING RAIN (~1,080 GPU-WRAPPED CAMERA-FOLLOWING FILAMENTS)
  // -------------------------------------------------------------------------
  const streakCount = 1080;
  const vertCount = streakCount * 4;
  const indexCount = streakCount * 6;

  const positions = new Float32Array(vertCount * 3);
  const seeds = new Float32Array(vertCount * 4);
  const corners = new Float32Array(vertCount * 2);
  const indices = new Uint16Array(indexCount);

  const cornerTemplate = [
    [-1, 0],
    [1, 0],
    [1, 1],
    [-1, 1],
  ];

  for (let i = 0; i < streakCount; i += 1) {
    const sx = rng() - 0.5;
    const sy = rng() - 0.5;
    const sz = rng() - 0.5;
    const speedScale = 0.80 + rng() * 0.48;

    const vBase = i * 4;
    for (let c = 0; c < 4; c += 1) {
      const sIdx = (vBase + c) * 4;
      seeds[sIdx] = sx;
      seeds[sIdx + 1] = sy;
      seeds[sIdx + 2] = sz;
      seeds[sIdx + 3] = speedScale;

      const cIdx = (vBase + c) * 2;
      corners[cIdx] = cornerTemplate[c][0];
      corners[cIdx + 1] = cornerTemplate[c][1];
    }

    const iBase = i * 6;
    indices[iBase] = vBase;
    indices[iBase + 1] = vBase + 1;
    indices[iBase + 2] = vBase + 2;
    indices[iBase + 3] = vBase;
    indices[iBase + 4] = vBase + 2;
    indices[iBase + 5] = vBase + 3;
  }

  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  rainGeo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
  rainGeo.setAttribute("aCorner", new THREE.BufferAttribute(corners, 2));
  rainGeo.setIndex(new THREE.BufferAttribute(indices, 1));
  disposableGeometries.push(rainGeo);

  const rainUniforms = {
    uCamPos: { value: new THREE.Vector3(WORLD.CAR_SPAWN.x, 2.5, WORLD.CAR_SPAWN.z) },
    uVolume: { value: new THREE.Vector3(70.0, 36.0, 70.0) },
    uRainPhase: { value: 0 },
    uRainIntensity: { value: initial.rainIntensity },
    uWindSlant: { value: new THREE.Vector2(0.04, 0.025) },
    uWindOffset: { value: new THREE.Vector2(0, 0) },
    uSkyHorizon: skyUniforms.uSkyHorizon,
    uTime: shared.uTime,
    uWireframeMix: shared.uWireframeMix,
    uIridescentMix: shared.uIridescentMix,
    uAccentPrimary: shared.uAccentPrimary,
    uAccentSecondary: shared.uAccentSecondary,
  };

  const rainMat = new THREE.ShaderMaterial({
    name: "CyberFallingRainMaterial",
    uniforms: rainUniforms,
    vertexShader: RAIN_STREAK_VERTEX,
    fragmentShader: RAIN_STREAK_FRAGMENT,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  disposableMaterials.push(rainMat);

  const rainMesh = new THREE.Mesh(rainGeo, rainMat);
  rainMesh.name = "camera-wrapped-rain";
  rainMesh.frustumCulled = false;
  rainMesh.renderOrder = 25;
  group.add(rainMesh);

  // -------------------------------------------------------------------------
  // 7. VOLUMETRIC SWEEPING SKY SEARCHLIGHTS (nocturne & legacy)
  // -------------------------------------------------------------------------
  const beamHeight = 165.0;
  const beamGeo = new THREE.CylinderGeometry(14.0, 0.55, beamHeight, 28, 1, true);
  beamGeo.translate(0, beamHeight * 0.5, 0);
  disposableGeometries.push(beamGeo);

  const searchlightConfigs = [
    { x: -32, y: 34, z: -78, speedX: 0.27, speedZ: 0.19, ampX: 0.34, ampZ: 0.38, phase: 0.4, secondary: false },
    { x: 34, y: 38, z: -86, speedX: 0.23, speedZ: 0.29, ampX: 0.36, ampZ: 0.32, phase: 2.1, secondary: true },
    { x: -46, y: 28, z: -26, speedX: 0.31, speedZ: 0.22, ampX: 0.28, ampZ: 0.36, phase: 3.7, secondary: true },
    { x: 48, y: 32, z: -44, speedX: 0.25, speedZ: 0.24, ampX: 0.32, ampZ: 0.30, phase: 1.3, secondary: false },
    { x: -28, y: 42, z: -118, speedX: 0.21, speedZ: 0.26, ampX: 0.38, ampZ: 0.28, phase: 4.9, secondary: false },
    { x: 30, y: 30, z: 16, speedX: 0.28, speedZ: 0.20, ampX: 0.26, ampZ: 0.34, phase: 5.6, secondary: true },
  ];

  const searchlights = [];
  const searchlightGroup = new THREE.Group();
  searchlightGroup.name = "volumetric-searchlights";

  for (let i = 0; i < searchlightConfigs.length; i += 1) {
    const cfg = searchlightConfigs[i];
    const mat = new THREE.ShaderMaterial({
      name: `CyberSearchlightMaterial_${i}`,
      uniforms: {
        uBeamColor: {
          value: new THREE.Color(cfg.secondary ? initial.accentSecondary : initial.accentPrimary),
        },
        uOpacity: { value: initial.searchlights ? 0.22 : 0.0 },
        uPhaseOffset: { value: cfg.phase },
        uTime: shared.uTime,
        uIridescentMix: shared.uIridescentMix,
      },
      vertexShader: SEARCHLIGHT_VERTEX,
      fragmentShader: SEARCHLIGHT_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
      fog: false,
    });
    disposableMaterials.push(mat);

    const mesh = new THREE.Mesh(beamGeo, mat);
    mesh.position.set(cfg.x, cfg.y, cfg.z);
    mesh.visible = Boolean(initial.searchlights);
    mesh.renderOrder = 18;
    searchlightGroup.add(mesh);

    searchlights.push({ mesh, mat, cfg });
  }
  group.add(searchlightGroup);

  // Reusable scratch colors for zero-allocation updates
  const targetSkyTop = new THREE.Color(initial.skyTop);
  const targetSkyHorizon = new THREE.Color(initial.skyHorizon);
  const targetSkyBottom = new THREE.Color(initial.skyBottom);
  const targetFogColor = new THREE.Color(initial.fogColor);
  const targetPrimary = new THREE.Color(initial.accentPrimary);
  const targetSecondary = new THREE.Color(initial.accentSecondary);
  const targetSkylineColor = new THREE.Color(initial.fogColor);
  const targetSkylineEmissive = new THREE.Color(initial.skyHorizon);
  const targetDirigibleBeamCol = new THREE.Color("#ffd9a0");
  const warmDirigibleSpotlight = new THREE.Color("#ffd9a0");
  const beaconCrimson = new THREE.Color("#ff1f38");
  const beaconAmber = new THREE.Color("#ff9d1c");
  const beaconDim = new THREE.Color("#3a0b12");

  let smoothedRain = initial.rainIntensity;
  let searchlightEnvelope = initial.searchlights ? 1.0 : 0.0;

  /**
   * Steps sky palette transitions, drifting canyon mist banks, street steam vents,
   * cruising high-altitude ad-dirigible, camera-locked rain, and sky searchlights.
   *
   * @param {number} dt
   * @param {number} time
   * @param {import('./contracts.js').WorldModePreset} [modePreset]
   * @param {import('three').Vector3} [cameraPos]
   */
  function update(dt, time, modePreset, cameraPos) {
    if (!sharedUniforms && Number.isFinite(time)) {
      shared.uTime.value = time;
    }

    const preset = modePreset || WORLD_MODE_PRESETS.voltage;
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0.016;
    const t = Number.isFinite(time) ? time : shared.uTime.value;
    const lerpAlpha = 1.0 - Math.exp(-4.5 * safeDt);

    if (cameraPos && Number.isFinite(cameraPos.x) && Number.isFinite(cameraPos.z)) {
      skyDome.position.set(cameraPos.x, 0, cameraPos.z);
      rainUniforms.uCamPos.value.copy(cameraPos);
    }

    // Smoothly interpolate sky colors, dusk rim warmth, canyon mist tint, and distant skyline haze
    const isVoltage = preset.id === "voltage" || preset.index === 0;
    const isPhosphor = preset.id === "phosphor" || preset.index === 2;
    const targetDusk = isVoltage ? 1.0 : 0.25;
    skyUniforms.uDuskMix.value += (targetDusk - skyUniforms.uDuskMix.value) * lerpAlpha;

    if (preset.skyTop) {
      targetSkyTop.set(preset.skyTop);
      skyUniforms.uSkyTop.value.lerp(targetSkyTop, lerpAlpha);
    }
    if (preset.skyHorizon) {
      targetSkyHorizon.set(preset.skyHorizon);
      skyUniforms.uSkyHorizon.value.lerp(targetSkyHorizon, lerpAlpha);
      mistUniforms.uHorizonColor.value.lerp(targetSkyHorizon, lerpAlpha);
    }
    if (preset.skyBottom) {
      targetSkyBottom.set(preset.skyBottom);
      skyUniforms.uSkyBottom.value.lerp(targetSkyBottom, lerpAlpha);
    }
    if (preset.fogColor) {
      targetFogColor.set(preset.fogColor);
      skyUniforms.uFogColor.value.lerp(targetFogColor, lerpAlpha);
      mistUniforms.uMistColor.value.lerp(targetFogColor, lerpAlpha);

      targetSkylineColor.copy(targetFogColor).multiplyScalar(0.66);
      skylineMat.color.lerp(targetSkylineColor, lerpAlpha);
      targetSkylineEmissive.copy(targetSkyHorizon).multiplyScalar(0.28);
      skylineMat.emissive.lerp(targetSkylineEmissive, lerpAlpha);
    }

    if (preset.accentPrimary) {
      targetPrimary.set(preset.accentPrimary);
    }
    if (preset.accentSecondary) {
      targetSecondary.set(preset.accentSecondary);
    }

    // Gentle lateral drift on the 9 low-lying canyon mist layers
    const targetMistOpacity = isVoltage
      ? 0.135
      : preset.id === "nocturne" || preset.index === 1
        ? 0.115
        : preset.id === "legacy" || preset.index === 3
          ? 0.095
          : 0.03;
    mistUniforms.uMistOpacity.value +=
      (targetMistOpacity - mistUniforms.uMistOpacity.value) * lerpAlpha;

    for (let i = 0; i < mistLayerSpecs.length; i += 1) {
      const spec = mistLayerSpecs[i];
      const swayX = Math.sin(t * spec.driftFreq + spec.seed * 12.0) * spec.driftAmp;
      const swayY = Math.cos(t * spec.driftFreq * 0.7 + spec.seed * 7.0) * 0.65;
      dummy.position.set(spec.x + swayX, spec.y + swayY, spec.z);
      dummy.rotation.set(0, spec.rotY, 0);
      dummy.scale.set(spec.w, spec.h, 1);
      dummy.updateMatrix();
      mistMesh.setMatrixAt(i, dummy.matrix);
    }
    mistMesh.instanceMatrix.needsUpdate = true;

    // Fine realistic rain speed, wind slant & street-steam breeze coupling
    const targetRain = Number.isFinite(preset.rainIntensity)
      ? preset.rainIntensity
      : initial.rainIntensity;
    smoothedRain += (targetRain - smoothedRain) * lerpAlpha;

    skyUniforms.uRainIntensity.value = smoothedRain;
    rainUniforms.uRainIntensity.value = smoothedRain;

    const fallSpeed = 17.5 + smoothedRain * 20.0;
    const slantX = (0.03 + smoothedRain * 0.17) + Math.sin(t * 0.42) * 0.025 * smoothedRain;
    const slantZ = 0.02 + smoothedRain * 0.11;

    steamUniforms.uSteamWind.value.set(
      0.24 + slantX * 1.65 + Math.sin(t * 0.31) * 0.08,
      -0.14 + slantZ * 1.35 + Math.cos(t * 0.27) * 0.06
    );

    rainUniforms.uRainPhase.value = (rainUniforms.uRainPhase.value + safeDt * fallSpeed) % 36000.0;
    rainUniforms.uWindSlant.value.set(slantX, slantZ);
    rainUniforms.uWindOffset.value.x =
      (rainUniforms.uWindOffset.value.x + safeDt * fallSpeed * slantX) % 7000.0;
    rainUniforms.uWindOffset.value.y =
      (rainUniforms.uWindOffset.value.y + safeDt * fallSpeed * slantZ) % 7000.0;

    rainMesh.visible = smoothedRain > 0.008;

    // High-altitude Blade Runner ad-dirigible figure-8 canyon patrol (y = 64..73m, x = +-40m, z = -108..-22m)
    const uCruise = 1.92 + t * 0.042;
    const bx = 40.0 * Math.cos(uCruise);
    const bz = -65.0 + 42.0 * Math.sin(2.0 * uCruise);
    const by = 68.0 + 3.8 * Math.sin(uCruise * 1.6);

    // Analytical tangent velocity -> smooth non-zero forward heading (+Z nose) & gentle turn bank
    const vx = -40.0 * Math.sin(uCruise);
    const vz = 84.0 * Math.cos(2.0 * uCruise);
    const headingYaw = Math.atan2(vx, vz);
    const turnCurvature = Math.sin(2.0 * uCruise);

    dirigibleGroup.position.set(bx, by, bz);
    dirigibleGroup.rotation.set(
      Math.cos(uCruise * 1.6) * 0.035,
      headingYaw,
      -turnCurvature * 0.075
    );

    // Aviation double-strobe navigation beacons (crimson/amber flash cycle)
    const strobeCycle = (t * 0.85) % 1.0;
    const flashA = strobeCycle < 0.08;
    const flashB = strobeCycle > 0.16 && strobeCycle < 0.23;
    if (flashA) {
      dirigibleBeaconMat.color.copy(beaconCrimson);
    } else if (flashB) {
      dirigibleBeaconMat.color.copy(beaconAmber);
    } else {
      dirigibleBeaconMat.color.copy(beaconDim);
    }

    // Sweeping downward dirigible searchlight beam slicing through twilight canyon mist
    dirigibleBeamMesh.rotation.z = Math.sin(t * 0.48 + 0.7) * 0.28;
    dirigibleBeamMesh.rotation.x = 0.12 + Math.cos(t * 0.37) * 0.18;

    targetDirigibleBeamCol.copy(isVoltage ? warmDirigibleSpotlight : targetPrimary);
    dirigibleBeamMat.uniforms.uBeamColor.value.lerp(targetDirigibleBeamCol, lerpAlpha);
    const targetBlimpBeamOpacity = isPhosphor ? 0.07 : 0.19;
    dirigibleBeamMat.uniforms.uOpacity.value +=
      (targetBlimpBeamOpacity - dirigibleBeamMat.uniforms.uOpacity.value) * lerpAlpha;

    // Volumetric sky searchlight sweep & smooth fade
    const targetSearch = preset.searchlights ? 1.0 : 0.0;
    searchlightEnvelope += (targetSearch - searchlightEnvelope) * (1.0 - Math.exp(-3.6 * safeDt));

    const beamsVisible = searchlightEnvelope > 0.004;
    searchlightGroup.visible = beamsVisible;

    if (beamsVisible) {
      for (let i = 0; i < searchlights.length; i += 1) {
        const item = searchlights[i];
        const cfg = item.cfg;
        item.mesh.visible = true;

        item.mesh.rotation.x = Math.sin(t * cfg.speedX + cfg.phase) * cfg.ampX;
        item.mesh.rotation.z = Math.cos(t * cfg.speedZ + cfg.phase * 1.3) * cfg.ampZ;

        const desiredColor = cfg.secondary ? targetSecondary : targetPrimary;
        item.mat.uniforms.uBeamColor.value.lerp(desiredColor, lerpAlpha);
        item.mat.uniforms.uOpacity.value = searchlightEnvelope * (cfg.secondary ? 0.19 : 0.23);
      }
    }
  }

  /**
   * Disposes all weather/sky geometries, materials, and procedural textures cleanly.
   */
  function dispose() {
    for (let i = 0; i < disposableGeometries.length; i += 1) {
      disposableGeometries[i].dispose();
    }
    for (let i = 0; i < disposableMaterials.length; i += 1) {
      disposableMaterials[i].dispose();
    }
    for (let i = 0; i < disposableTextures.length; i += 1) {
      disposableTextures[i].dispose();
    }
    disposableGeometries.length = 0;
    disposableMaterials.length = 0;
    disposableTextures.length = 0;
  }

  return {
    group,
    update,
    dispose,
  };
}
