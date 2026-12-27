/**
 * @fileoverview Atmospheric sky dome, distant megastructure horizon silhouette ring,
 * camera-wrapped 3D GPU falling rain volume, and volumetric Fresnel sky searchlights.
 * Integrates seamlessly with all 4 live world modes (`voltage`, `nocturne`, `phosphor`, `legacy`).
 */

import {
  WORLD,
  WORLD_MODE_PRESETS,
  LEGACY_RAINBOW_HEX,
  createSharedUniforms,
  injectWorldModeShader,
} from "./contracts.js";

// ============================================================================
// 1. PROCEDURAL SKY DOME SHADERS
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
  float a = 0.5;
  mat2 rot = mat2( 0.80, -0.60, 0.60, 0.80 );
  for ( int i = 0; i < 4; i ++ ) {
    v += a * skyNoise( p );
    p = rot * p * 2.04 + vec2( 7.3, 3.9 );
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

  // Smooth tri-band atmospheric gradient (bottom -> horizon haze -> zenith)
  float upperT = pow( clamp( h, 0.0, 1.0 ), 0.56 );
  float lowerT = pow( clamp( -h * 2.2, 0.0, 1.0 ), 0.72 );

  vec3 horizonBase = mix( uSkyHorizon, uFogColor, 0.36 );
  vec3 skyCol = h >= 0.0
    ? mix( horizonBase, uSkyTop, upperT )
    : mix( horizonBase, uSkyBottom, lowerT );

  // Distant urban neon light-pollution band hugging the skyline (stronger looking north -Z)
  float northBias = 0.65 + 0.35 * clamp( -dir.z, 0.0, 1.0 );
  float horizonBand = exp( -abs( h - 0.025 ) * 10.5 );
  vec3 cityGlow = mix( uAccentPrimary, uAccentSecondary, 0.5 + 0.5 * sin( az * 2.0 + 0.8 ) );
  skyCol += cityGlow * horizonBand * ( 0.085 * northBias );

  // Drifting high-altitude nocturnal storm clouds lit from below by city neon
  if ( h > -0.02 ) {
    float cloudMask = smoothstep( -0.01, 0.18, h ) * ( 1.0 - smoothstep( 0.72, 0.99, h ) * 0.35 );
    vec2 cloudUv = dir.xz / max( h + 0.16, 0.10 );
    vec2 drift1 = cloudUv * 0.62 + vec2( uTime * 0.0085, -uTime * 0.0055 );
    vec2 drift2 = cloudUv * 1.28 - vec2( uTime * 0.012, uTime * 0.004 );
    float c1 = skyFbm( drift1 );
    float c2 = skyFbm( drift2 + c1 * 0.65 );
    float cloudDensity = smoothstep( 0.38 - uRainIntensity * 0.12, 0.82, c1 * 0.62 + c2 * 0.44 );

    vec3 cloudUnderlight = mix( uSkyHorizon * 1.35, cityGlow * 0.55 + uSkyHorizon, 0.42 );
    vec3 cloudCore = mix( uSkyTop * 0.75, cloudUnderlight, smoothstep( 0.15, 0.88, c2 ) );
    skyCol = mix( skyCol, cloudCore, cloudDensity * cloudMask * ( 0.42 + 0.30 * uRainIntensity ) );
  }

  // Mode 03: GHOST_TERM (uWireframeMix) -> digital celestial meridian grid & crisp data starfield
  float wireAmt = clamp( uWireframeMix, 0.0, 1.0 );
  if ( wireAmt > 0.001 && h > -0.05 ) {
    float upperFade = smoothstep( -0.02, 0.18, h );
    float elevAngle = asin( clamp( h, -1.0, 1.0 ) );

    // Anti-aliased spherical azimuth / elevation dome lines
    float azCoord = az * ( 12.0 / PI );
    float elCoord = elevAngle * ( 14.0 / PI );
    float fwAz = max( fwidth( azCoord ), 1e-3 );
    float fwEl = max( fwidth( elCoord ), 1e-3 );

    float azLine = ( 1.0 - smoothstep( 0.0, 1.15, abs( fract( azCoord - 0.5 ) - 0.5 ) / fwAz ) )
      * ( 1.0 - smoothstep( 0.15, 0.45, fwAz ) );
    float elLine = ( 1.0 - smoothstep( 0.0, 1.15, abs( fract( elCoord - 0.5 ) - 0.5 ) / fwEl ) )
      * ( 1.0 - smoothstep( 0.15, 0.45, fwEl ) );
    float domeGrid = max( azLine * ( 1.0 - smoothstep( 0.82, 0.96, h ) ), elLine );

    // Crisp digital starfield nodes in upper sky
    vec2 starUv = vec2( az * 28.0, elevAngle * 28.0 );
    vec2 starCell = floor( starUv );
    vec2 starLocal = fract( starUv ) - 0.5;
    float starSeed = skyHash( starCell );
    float starTwinkle = 0.55 + 0.45 * sin( uTime * 2.6 + starSeed * 31.4 );
    float starDot = step( 0.935, starSeed ) * smoothstep( 0.16, 0.03, length( starLocal ) ) * starTwinkle;

    // Slow telemetry altitude scan ring sweeping up the dome
    float domeScan = exp( -abs( fract( elevAngle * 1.4 - uTime * 0.09 ) - 0.5 ) * 26.0 );

    vec3 emerald = mix( vec3( 0.0, 0.95, 0.38 ), uAccentPrimary, 0.5 );
    vec3 cyan = mix( vec3( 0.0, 0.90, 1.0 ), uAccentSecondary, 0.5 );
    vec3 matrixSky =
      emerald * ( domeGrid * 0.16 + domeScan * domeGrid * 0.34 ) +
      cyan * ( starDot * 0.55 );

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

    vec3 chromeSheen = mix( rainbowA, rainbowB, 0.45 ) * ( 0.22 + 0.58 * ribbon1 + 0.36 * ribbon2 );
    skyCol = mix( skyCol, skyCol * 0.72 + chromeSheen, iriAmt * domeMask );
  }

  // Anchor exact horizon line smoothly toward fogColor so distant buildings & road melt seamlessly
  float fogBelt = exp( -pow( h * 11.5, 2.0 ) ) * 0.58;
  skyCol = mix( skyCol, uFogColor, fogBelt );

  gl_FragColor = vec4( skyCol, 1.0 );

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ============================================================================
// 2. CAMERA-WRAPPED 3D FALLING RAIN SHADERS (1 DRAW CALL)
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

  // Velocity vector (downward + wind slant) for screen-facing streak ribbon orientation
  vec3 fallDir = normalize( vec3( uWindSlant.x, -1.0, uWindSlant.y ) );
  vec3 toCam = uCamPos - dropCenter;
  float camDist = length( toCam );
  vec3 viewDir = camDist > 1e-3 ? ( toCam / camDist ) : vec3( 0.0, 0.0, 1.0 );

  vec3 sideDir = cross( fallDir, viewDir );
  float sideLen = length( sideDir );
  sideDir = sideLen > 1e-4 ? ( sideDir / sideLen ) : vec3( 1.0, 0.0, 0.0 );

  float streakLength = mix( 0.42, 1.28, clamp( uRainIntensity, 0.0, 1.0 ) ) * ( 0.75 + 0.45 * aSeed.w );
  float streakHalfWidth = mix( 0.008, 0.015, clamp( uRainIntensity, 0.0, 1.0 ) );

  // Hide streaks cleanly when intensity is near zero
  float activeScale = step( 0.01, uRainIntensity );
  vec3 worldVertex =
    dropCenter +
    ( sideDir * ( aCorner.x * streakHalfWidth ) + fallDir * ( ( aCorner.y - 0.5 ) * streakLength ) ) * activeScale;

  // Soft fade near camera lens, near outer box boundary, and at ground impact (y <= 0.05)
  float nearFade = smoothstep( 1.3, 4.2, camDist );
  float farFade = 1.0 - smoothstep( uVolume.x * 0.34, uVolume.x * 0.49, max( abs( rel.x ), abs( rel.z ) ) );
  float topBottomFade =
    smoothstep( -uVolume.y * 0.49, -uVolume.y * 0.34, rel.y ) *
    ( 1.0 - smoothstep( uVolume.y * 0.35, uVolume.y * 0.49, rel.y ) );
  float groundClip = smoothstep( 0.03, 0.65, dropCenter.y );

  vAlpha = nearFade * farFade * topBottomFade * groundClip;

  gl_Position = projectionMatrix * viewMatrix * vec4( worldVertex, 1.0 );
}
`;

const RAIN_STREAK_FRAGMENT = /* glsl */ `
uniform float uRainIntensity;
uniform float uWireframeMix;
uniform float uIridescentMix;
uniform vec3 uAccentPrimary;
uniform vec3 uAccentSecondary;
uniform float uTime;

varying vec2 vCorner;
varying float vAlpha;
varying float vSpeedSeed;

void main() {
  // Soft tapered streak cross-section & head-to-tail trail fade
  float radial = 1.0 - smoothstep( 0.0, 1.0, abs( vCorner.x ) );
  float along = smoothstep( 0.0, 0.25, vCorner.y ) * ( 1.0 - smoothstep( 0.45, 1.0, vCorner.y ) * 0.72 );
  float alpha = radial * along * vAlpha * smoothstep( 0.01, 0.95, uRainIntensity ) * 0.46;

  if ( alpha < 0.004 ) {
    discard;
  }

  vec3 baseRain = mix( vec3( 0.56, 0.68, 0.86 ), mix( uAccentPrimary, uAccentSecondary, fract( vSpeedSeed * 3.7 ) ), 0.32 );

  // Phosphor digital emerald drizzle
  vec3 phosphorRain = mix( vec3( 0.0, 1.0, 0.45 ), uAccentSecondary, 0.35 ) * 1.25;
  baseRain = mix( baseRain, phosphorRain, clamp( uWireframeMix, 0.0, 1.0 ) );

  // Legacy prismatic shimmer
  float prismT = fract( vSpeedSeed * 2.3 - uTime * 0.25 + vCorner.y * 0.4 );
  vec3 prismCol = 0.55 + 0.45 * cos( 6.28318 * ( prismT + vec3( 0.0, 0.33, 0.67 ) ) );
  baseRain = mix( baseRain, prismCol * 1.15, clamp( uIridescentMix, 0.0, 1.0 ) * 0.75 );

  gl_FragColor = vec4( baseRain, alpha );

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ============================================================================
// 3. VOLUMETRIC FRESNEL SEARCHLIGHT CONE SHADERS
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

  // Smooth emitter base ramp + high-altitude cloud dispersion fade
  float baseFade = smoothstep( 0.0, 0.055, vUv.y );
  float tipFade = pow( clamp( 1.0 - vUv.y, 0.0, 1.0 ), 1.65 );
  float nearCamFade = smoothstep( 3.0, 16.0, dist );

  // Subtle atmospheric dust/mist shimmer drifting up the light beam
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

  gl_FragColor = vec4( col * 1.35, alpha );

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Deterministic PRNG (Mulberry32) so skyline silhouettes & rain distribution are identical across reloads.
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

/**
 * Builds the procedural sky dome, distant megastructure horizon silhouette ring,
 * camera-locked 3D falling rain volume (~1,080 GPU-wrapped streaks), and volumetric
 * sweeping sky searchlights (`nocturne` & `legacy`).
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

  // -------------------------------------------------------------------------
  // 1. PROCEDURAL SKY DOME (BackSide SphereGeometry, radius 420m, fog: false)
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
    color: new THREE.Color("#0b0f1b"),
    emissive: new THREE.Color("#101a2e"),
    emissiveIntensity: 0.45,
    fog: true,
  });
  injectWorldModeShader(skylineMat, shared, {
    gridScale: 0.45,
    wireframeStrength: 0.6,
    iridescentStrength: 0.55,
    scanStrength: 0.35,
    interiorDim: 0.1,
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

    // Super-ellipse contour keeps cardinal horizon towers at ~175..228m while clearing 203.6m corners
    const cornerBoost = Math.pow(Math.abs(cosA * sinA) * 2.0, 1.35) * 38.0;
    const radius = 176.0 + rng() * 48.0 + cornerBoost;
    const x = cosA * radius;
    const z = sinA * radius;

    // Monumental brutalist arcologies taller along the northern (-Z) vanishing-point horizon
    const northHero = z < -120 ? 1.32 : 1.0;
    const width = 16.0 + rng() * 24.0;
    const depth = 14.0 + rng() * 20.0;
    const height = (38.0 + Math.pow(rng(), 1.35) * 108.0) * northHero;

    dummy.position.set(x, -0.5, z);
    dummy.rotation.set(0, -angle + (rng() - 0.5) * 0.35, 0);
    dummy.scale.set(width, height, depth);
    dummy.updateMatrix();
    skylineMesh.setMatrixAt(i, dummy.matrix);

    const shade = 0.72 + rng() * 0.5;
    instanceTint.setRGB(0.85 * shade, 0.92 * shade, 1.08 * shade);
    skylineMesh.setColorAt(i, instanceTint);
  }
  skylineMesh.instanceMatrix.needsUpdate = true;
  if (skylineMesh.instanceColor) {
    skylineMesh.instanceColor.needsUpdate = true;
  }
  group.add(skylineMesh);

  // -------------------------------------------------------------------------
  // 3. 3D FALLING RAIN (~1,080 GPU-WRAPPED CAMERA-FOLLOWING STREAKS)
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
    const speedScale = 0.78 + rng() * 0.52;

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
    uWindSlant: { value: new THREE.Vector2(0.05, 0.03) },
    uWindOffset: { value: new THREE.Vector2(0, 0) },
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
  // 4. VOLUMETRIC SWEEPING SKY SEARCHLIGHTS (nocturne & legacy)
  // -------------------------------------------------------------------------
  const beamHeight = 165.0;
  // Open-ended cylinder translated so narrow tip (0.55m) pivots at origin and flares to 14m aloft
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
        uOpacity: { value: initial.searchlights ? 0.24 : 0.0 },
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
  const targetSkylineEmissive = new THREE.Color("#101a2e");

  let smoothedRain = initial.rainIntensity;
  let searchlightEnvelope = initial.searchlights ? 1.0 : 0.0;

  /**
   * Steps sky palette transitions, camera-locked rain volume, and volumetric searchlight sweeps.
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

    // Keep sky dome horizontally centered on camera so horizon distance is constant everywhere
    if (cameraPos && Number.isFinite(cameraPos.x) && Number.isFinite(cameraPos.z)) {
      skyDome.position.set(cameraPos.x, 0, cameraPos.z);
      rainUniforms.uCamPos.value.copy(cameraPos);
    }

    // Smoothly interpolate sky colors & distant megastructure horizon tint
    if (preset.skyTop) {
      targetSkyTop.set(preset.skyTop);
      skyUniforms.uSkyTop.value.lerp(targetSkyTop, lerpAlpha);
    }
    if (preset.skyHorizon) {
      targetSkyHorizon.set(preset.skyHorizon);
      skyUniforms.uSkyHorizon.value.lerp(targetSkyHorizon, lerpAlpha);
    }
    if (preset.skyBottom) {
      targetSkyBottom.set(preset.skyBottom);
      skyUniforms.uSkyBottom.value.lerp(targetSkyBottom, lerpAlpha);
    }
    if (preset.fogColor) {
      targetFogColor.set(preset.fogColor);
      skyUniforms.uFogColor.value.lerp(targetFogColor, lerpAlpha);

      skylineMat.color.lerp(targetFogColor, lerpAlpha * 0.65);
      targetSkylineEmissive.copy(targetSkyHorizon).multiplyScalar(0.55);
      skylineMat.emissive.lerp(targetSkylineEmissive, lerpAlpha);
    }

    // Dynamic rain speed, wind slant & visibility
    const targetRain = Number.isFinite(preset.rainIntensity)
      ? preset.rainIntensity
      : initial.rainIntensity;
    smoothedRain += (targetRain - smoothedRain) * lerpAlpha;

    skyUniforms.uRainIntensity.value = smoothedRain;
    rainUniforms.uRainIntensity.value = smoothedRain;

    const fallSpeed = 16.0 + smoothedRain * 22.0;
    const slantX = (0.04 + smoothedRain * 0.21) + Math.sin(t * 0.45) * 0.03 * smoothedRain;
    const slantZ = 0.03 + smoothedRain * 0.14;

    rainUniforms.uRainPhase.value = (rainUniforms.uRainPhase.value + safeDt * fallSpeed) % 36000.0;
    rainUniforms.uWindSlant.value.set(slantX, slantZ);
    rainUniforms.uWindOffset.value.x =
      (rainUniforms.uWindOffset.value.x + safeDt * fallSpeed * slantX) % 7000.0;
    rainUniforms.uWindOffset.value.y =
      (rainUniforms.uWindOffset.value.y + safeDt * fallSpeed * slantZ) % 7000.0;

    rainMesh.visible = smoothedRain > 0.008;

    // Volumetric sky searchlight sweep & smooth fade when modePreset.searchlights toggles
    const targetSearch = preset.searchlights ? 1.0 : 0.0;
    searchlightEnvelope += (targetSearch - searchlightEnvelope) * (1.0 - Math.exp(-3.6 * safeDt));

    if (preset.accentPrimary) {
      targetPrimary.set(preset.accentPrimary);
    }
    if (preset.accentSecondary) {
      targetSecondary.set(preset.accentSecondary);
    }

    const beamsVisible = searchlightEnvelope > 0.004;
    searchlightGroup.visible = beamsVisible;

    if (beamsVisible) {
      for (let i = 0; i < searchlights.length; i += 1) {
        const item = searchlights[i];
        const cfg = item.cfg;
        item.mesh.visible = true;

        // Slow majestic figure-8 searchlight sweeps across the night clouds
        item.mesh.rotation.x = Math.sin(t * cfg.speedX + cfg.phase) * cfg.ampX;
        item.mesh.rotation.z = Math.cos(t * cfg.speedZ + cfg.phase * 1.3) * cfg.ampZ;

        const desiredColor = cfg.secondary ? targetSecondary : targetPrimary;
        item.mat.uniforms.uBeamColor.value.lerp(desiredColor, lerpAlpha);
        item.mat.uniforms.uOpacity.value = searchlightEnvelope * (cfg.secondary ? 0.21 : 0.25);
      }
    }
  }

  /**
   * Disposes all weather/sky geometries and materials cleanly.
   */
  function dispose() {
    for (let i = 0; i < disposableGeometries.length; i += 1) {
      disposableGeometries[i].dispose();
    }
    for (let i = 0; i < disposableMaterials.length; i += 1) {
      disposableMaterials[i].dispose();
    }
    disposableGeometries.length = 0;
    disposableMaterials.length = 0;
  }

  return {
    group,
    update,
    dispose,
  };
}
