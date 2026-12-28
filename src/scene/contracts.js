/**
 * @fileoverview Immutable Wave 0 3D World & Shader Architecture Contracts.
 * Single source of truth imported by all 3D subsystem modules:
 * - Wave 1A (`shader-optics`): procedural textures, weather/sky, post-processing pipeline
 * - Wave 1B (`city-architect`): 6x6 cyberpunk city grid, Eden Falls, billboards, road reflector
 * - Wave 1C (`vehicle-sim`): player cyber-coupe, arcade drift physics, AI traffic & spinners
 * - Wave 2 (`world-engine.js`): master Three.js orchestrator, mode transitions, scroll/drive camera
 */

import * as THREE from "three";

// ============================================================================
// 1. VERIFIED THREE.JS ADDON IMPORT PATHS (verified against three@0.188.0)
// ============================================================================

/**
 * Canonical verified ESM addon import paths in `node_modules/three` (`three@0.188.0`).
 * Downstream modules should import directly using these exact specifiers:
 * - `import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';`
 * - `import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';`
 * - `import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';`
 * - `import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';`
 * - `import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';`
 * - `import { Reflector } from 'three/addons/objects/Reflector.js';`
 * - `import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';`
 */
export const THREE_ADDON_PATHS = Object.freeze({
  EffectComposer: "three/addons/postprocessing/EffectComposer.js",
  RenderPass: "three/addons/postprocessing/RenderPass.js",
  UnrealBloomPass: "three/addons/postprocessing/UnrealBloomPass.js",
  ShaderPass: "three/addons/postprocessing/ShaderPass.js",
  OutputPass: "three/addons/postprocessing/OutputPass.js",
  Reflector: "three/addons/objects/Reflector.js",
  BufferGeometryUtils: "three/addons/utils/BufferGeometryUtils.js",
});

/**
 * Dynamically imports and verifies all required Three.js addon modules against
 * the installed `three` package. Safe to invoke in both Node ESM checks and browser diagnostics.
 *
 * @returns {Promise<{
 *   ok: boolean,
 *   revision: string,
 *   paths: Readonly<Record<string, string>>,
 *   loaded: Record<string, string[]>
 * }>}
 */
export async function verifyThreeAddons() {
  const [
    effectComposerMod,
    renderPassMod,
    unrealBloomPassMod,
    shaderPassMod,
    outputPassMod,
    reflectorMod,
    bufferGeometryUtilsMod,
  ] = await Promise.all([
    import("three/addons/postprocessing/EffectComposer.js"),
    import("three/addons/postprocessing/RenderPass.js"),
    import("three/addons/postprocessing/UnrealBloomPass.js"),
    import("three/addons/postprocessing/ShaderPass.js"),
    import("three/addons/postprocessing/OutputPass.js"),
    import("three/addons/objects/Reflector.js"),
    import("three/addons/utils/BufferGeometryUtils.js"),
  ]);

  const loaded = {
    EffectComposer: Object.keys(effectComposerMod),
    RenderPass: Object.keys(renderPassMod),
    UnrealBloomPass: Object.keys(unrealBloomPassMod),
    ShaderPass: Object.keys(shaderPassMod),
    OutputPass: Object.keys(outputPassMod),
    Reflector: Object.keys(reflectorMod),
    BufferGeometryUtils: Object.keys(bufferGeometryUtilsMod),
  };

  const ok =
    typeof effectComposerMod.EffectComposer === "function" &&
    typeof renderPassMod.RenderPass === "function" &&
    typeof unrealBloomPassMod.UnrealBloomPass === "function" &&
    typeof shaderPassMod.ShaderPass === "function" &&
    typeof outputPassMod.OutputPass === "function" &&
    typeof reflectorMod.Reflector === "function" &&
    typeof bufferGeometryUtilsMod.mergeGeometries === "function";

  return {
    ok,
    revision: THREE.REVISION,
    paths: THREE_ADDON_PATHS,
    loaded,
  };
}

// ============================================================================
// 2. WORLD METRIC CONSTANTS (1 unit = 1 meter)
// ============================================================================

/**
 * Canonical horizontal S-curve centerline for the main north-south boulevard (`X = 0` at `Z = 42`).
 * Shared across `road-reflector.js` (GLSL mirror), `city.js`, `traffic.js`, `weather.js`,
 * `world-engine.js`, and `drive-hud.js` so curbs, lanes, billboards, traffic, and minimap match exactly.
 *
 * @param {number} z
 * @returns {number}
 */
export function getBoulevardCenterX(z) {
  return Math.sin((z - 42.0) * 0.022) * 6.8;
}

/**
 * Exact analytical slope `dx/dz` of the main boulevard centerline curve.
 *
 * @param {number} z
 * @returns {number}
 */
export function getBoulevardSlope(z) {
  return Math.cos((z - 42.0) * 0.022) * 6.8 * 0.022;
}

/**
 * Two canonical elevated S-curved Shuto Expressway viaduct control-point arrays (`[x, y, z]`).
 * Shared across `city.js` (merged viaduct decks + road-clear piers), `traffic.js` (live elevated cars),
 * and `drive-hud.js` (minimap arcs).
 */
const VIADUCT_CURVES = Object.freeze({
  viaductA: Object.freeze([
    Object.freeze([-98, 14.5, 72]),
    Object.freeze([-42, 15.2, 38]),
    Object.freeze([-2, 16.4, 16]),
    Object.freeze([36, 17.6, -4]),
    Object.freeze([86, 18.4, -42]),
    Object.freeze([136, 17.2, -88]),
  ]),
  viaductB: Object.freeze([
    Object.freeze([-128, 22.0, -78]),
    Object.freeze([-58, 24.4, -64]),
    Object.freeze([-4, 25.2, -56]),
    Object.freeze([56, 23.6, -34]),
    Object.freeze([124, 21.5, 10]),
  ]),
});

/**
 * 5 concrete portfolio project billboard placements tracking the sweeping curved boulevard.
 * Alternating left/right facades, corner cantilever, and overhead Sector 04 skybridge
 * so both the scroll tour camera and free-drive player have unobstructed sightlines.
 */
const PROJECT_BILLBOARD_SLOTS = Object.freeze([
  Object.freeze({
    index: 0,
    id: "back-propagation",
    name: "Back Propagation",
    title: "Back Propagation",
    subtitle: "CUDA // C++ MULTILAYER NEURAL KERNELS",
    url: "https://github.com/amuhak/BackPropagation",
    color: "#fcee09",
    side: "left",
    mount: "facade",
    x: Number((getBoulevardCenterX(24) - 16.8).toFixed(2)),
    y: 8.6,
    z: 24,
    rotationY: 0.28,
    width: 12.8,
    height: 7.2,
    anchorX: Number((getBoulevardCenterX(24) - 18.1).toFixed(2)),
    anchorZ: 24,
  }),
  Object.freeze({
    index: 1,
    id: "ray-tracing",
    name: "Ray Tracing",
    title: "Ray Tracing",
    subtitle: "C++ // REAL-TIME PATH OPTICS & GUI",
    url: "https://github.com/amuhak/RayTracing",
    color: "#00f0ff",
    side: "right",
    mount: "cantilever",
    x: Number((getBoulevardCenterX(6) + 16.6).toFixed(2)),
    y: 9.2,
    z: 6,
    rotationY: -0.28,
    width: 12.8,
    height: 7.2,
    anchorX: Number((getBoulevardCenterX(6) + 18.2).toFixed(2)),
    anchorZ: 13.5,
  }),
  Object.freeze({
    index: 2,
    id: "1brc",
    name: "1brc",
    title: "1brc",
    subtitle: "JAVA // 1B ROWS IN <6S (38X BASELINE)",
    url: "https://github.com/amuhak/1brc",
    color: "#ff2a85",
    side: "left",
    mount: "facade",
    x: Number((getBoulevardCenterX(-16) - 16.8).toFixed(2)),
    y: 8.8,
    z: -16,
    rotationY: 0.26,
    width: 12.8,
    height: 7.2,
    anchorX: Number((getBoulevardCenterX(-16) - 18.1).toFixed(2)),
    anchorZ: -16,
  }),
  Object.freeze({
    index: 3,
    id: "learn-linear-algebra",
    name: "Learn Linear Algebra",
    title: "Learn Linear Algebra",
    subtitle: "GEORGIA TECH // INTERACTIVE MATH 1554",
    url: "https://math1554.amuhak.com/",
    color: "#00ff66",
    side: "skybridge",
    mount: "skybridge",
    x: Number(getBoulevardCenterX(-42).toFixed(2)),
    y: 12.6,
    z: -42,
    rotationY: Number(Math.atan(getBoulevardSlope(-42)).toFixed(3)),
    width: 15.6,
    height: 6.4,
    anchorX: Number((getBoulevardCenterX(-42) + 18.8).toFixed(2)),
    anchorZ: -36.5,
  }),
  Object.freeze({
    index: 4,
    id: "tech-internships",
    name: "Tech Internships",
    title: "Tech Internships",
    subtitle: "LIVE 15-MIN AGGREGATOR & REQUIREMENTS PARSER",
    url: "https://jobs.amuhak.com/",
    color: "#30e1cf",
    side: "right",
    mount: "facade",
    x: Number((getBoulevardCenterX(-70) + 16.8).toFixed(2)),
    y: 8.8,
    z: -70,
    rotationY: -0.28,
    width: 12.8,
    height: 7.2,
    anchorX: Number((getBoulevardCenterX(-70) + 18.4).toFixed(2)),
    anchorZ: -70,
  }),
]);

/**
 * Named city districts ordered from most-specific inner zones to outer ring perimeter
 * so both first-match lookup and smallest-area lookup resolve identically across the
 * entire 288m x 288m open world (`X, Z in [-144..+144]`).
 */
const DISTRICTS = Object.freeze([
  Object.freeze({
    id: "eden-falls",
    name: "EDEN FALLS",
    sublabel: "CASCADE BOULEVARD",
    xMin: -2,
    xMax: 72,
    zMin: -36,
    zMax: 4,
  }),
  Object.freeze({
    id: "shuto-09-boulevard",
    name: "SHUTO-09 NEON BOULEVARD",
    sublabel: "CENTRAL ARTERIAL EXPRESS",
    xMin: -36,
    xMax: 36,
    zMin: -36,
    zMax: 52,
  }),
  Object.freeze({
    id: "sector-04-skybridge",
    name: "SECTOR 04 SKYBRIDGE ROW",
    sublabel: "OVERPASS GANTRY CORRIDOR",
    xMin: -48,
    xMax: 48,
    zMin: -108,
    zMax: -36,
  }),
  Object.freeze({
    id: "south-arcology",
    name: "SOUTH ARCOLOGY",
    sublabel: "LOWER HABITAT TERRACES",
    xMin: -96,
    xMax: 96,
    zMin: 52,
    zMax: 144,
  }),
  Object.freeze({
    id: "megastructure-perimeter",
    name: "MEGASTRUCTURE PERIMETER",
    sublabel: "OUTER RING EXPRESSWAY",
    xMin: -144,
    xMax: 144,
    zMin: -144,
    zMax: 144,
  }),
]);

/**
 * Master immutable metric world layout constants (`1 unit = 1 meter`).
 */
export const WORLD = Object.freeze({
  CITY_HALF_SIZE: 144,
  CITY_SIZE: 288,
  MAIN_ROAD_HALF_WIDTH: 11,
  MAIN_ROAD_WIDTH: 22,
  SECONDARY_VERTICAL_ROAD_WIDTH: 14,
  SECONDARY_VERTICAL_ROAD_HALF_WIDTH: 7,
  HORIZONTAL_ROAD_WIDTH: 16,
  HORIZONTAL_ROAD_HALF_WIDTH: 8,
  SIDEWALK_WIDTH: 4,
  VERTICAL_ROADS: Object.freeze([-128, -64, 0, 64, 128]),
  HORIZONTAL_ROADS: Object.freeze([-96, -48, 0, 48, 96]),
  ROAD_Y: 0.02,
  SIDEWALK_Y: 0.22,
  CAR_DIMS: Object.freeze({
    width: 1.95,
    height: 1.18,
    length: 4.45,
  }),
  CAR_SPAWN: Object.freeze({
    x: 3.4,
    y: 0.02,
    z: 42,
    heading: Number(Math.atan(getBoulevardSlope(42)).toFixed(4)),
  }),
  WATERFALL_ZONE: Object.freeze({
    x: 30,
    z: -20,
    width: 28,
    depth: 28,
    radius: 22,
    xMin: 16,
    xMax: 44,
    zMin: -34,
    zMax: -6,
  }),
  VIADUCT_CURVES,
  PROJECT_BILLBOARD_SLOTS,
  DISTRICTS,
});

/**
 * Returns the roadway half-width (excluding sidewalks) for a vertical road at `roadX`.
 * `X = 0` is the 22m 4-lane main boulevard (`half = 11`); all others are 14m (`half = 7`).
 *
 * @param {number} roadX
 * @returns {number}
 */
export function getVerticalRoadHalfWidth(roadX) {
  return Math.abs(roadX) < 0.5
    ? WORLD.MAIN_ROAD_HALF_WIDTH
    : WORLD.SECONDARY_VERTICAL_ROAD_HALF_WIDTH;
}

/**
 * Resolves a world `(x, z)` coordinate to its active district descriptor.
 *
 * @param {number} x
 * @param {number} z
 * @param {ReadonlyArray<DistrictBounds>} [districts=WORLD.DISTRICTS]
 * @returns {DistrictBounds}
 */
export function resolveDistrictAt(x, z, districts = WORLD.DISTRICTS) {
  for (let i = 0; i < districts.length; i += 1) {
    const d = districts[i];
    if (x >= d.xMin && x <= d.xMax && z >= d.zMin && z <= d.zMax) {
      return d;
    }
  }
  return districts[districts.length - 1] || WORLD.DISTRICTS[WORLD.DISTRICTS.length - 1];
}

// ============================================================================
// 3. LEGACY RAINBOW & 4 WORLD MODE PRESETS
// ============================================================================

/**
 * Exact 12-stop April 2024 legacy portfolio gradient palette (`00 // OG_2024`).
 */
export const LEGACY_RAINBOW_HEX = Object.freeze([
  "#ff7300",
  "#f0e130",
  "#30e130",
  "#30e1cf",
  "#3013e1",
  "#cf13e1",
  "#e13030",
  "#e1cf30",
  "#e130cf",
  "#cf30e1",
  "#30e1cf",
  "#30e130",
]);

/**
 * Ordered mode identifiers matching `src/js/modes.js`.
 */
export const MODE_IDS = Object.freeze(["voltage", "nocturne", "phosphor", "legacy"]);

/**
 * Complete 3D atmosphere, lighting, bloom, weather, road, and shader-mix presets
 * for all 4 interactive world modes.
 */
export const WORLD_MODE_PRESETS = Object.freeze({
  // 01 // NIGHT_CITY — SHUTO / EDENFALL misty blue-slate twilight
  voltage: Object.freeze({
    id: "voltage",
    code: "01",
    label: "NIGHT_CITY",
    index: 0,
    weatherLabel: "LIGHT RAIN",
    skyTop: "#243752",
    skyHorizon: "#70869c",
    skyBottom: "#1c2635",
    fogColor: "#4c6075",
    fogDensity: 0.0076,
    ambientColor: "#4d637d",
    ambientIntensity: 0.68,
    hemiSky: "#8faac8",
    hemiGround: "#3d302b",
    hemiIntensity: 1.05,
    dirColor: "#ffd4a3",
    dirIntensity: 1.15,
    accentPrimary: "#fcee09",
    accentSecondary: "#ff003c",
    bloomStrength: 0.28,
    bloomThreshold: 1.22,
    bloomRadius: 0.4,
    rainIntensity: 0.38,
    searchlights: false,
    wireframeMix: 0.0,
    iridescentMix: 0.0,
    wetness: 0.78,
    reflectivity: 0.62,
    roadTint: "#2a323f",
    envIntensity: 1.05,
  }),

  // 02 // NEO_TOKYO — Midnight indigo storm cyan #00f0ff / magenta #ff2a85 + searchlights
  nocturne: Object.freeze({
    id: "nocturne",
    code: "02",
    label: "NEO_TOKYO",
    index: 1,
    weatherLabel: "NEON STORM",
    skyTop: "#0d182e",
    skyHorizon: "#233b61",
    skyBottom: "#09101f",
    fogColor: "#162845",
    fogDensity: 0.008,
    ambientColor: "#253c63",
    ambientIntensity: 0.62,
    hemiSky: "#00c8ff",
    hemiGround: "#2b0d28",
    hemiIntensity: 0.98,
    dirColor: "#7ce8ff",
    dirIntensity: 1.05,
    accentPrimary: "#00f0ff",
    accentSecondary: "#ff2a85",
    bloomStrength: 0.34,
    bloomThreshold: 1.12,
    bloomRadius: 0.38,
    rainIntensity: 0.92,
    searchlights: true,
    wireframeMix: 0.0,
    iridescentMix: 0.0,
    wetness: 0.95,
    reflectivity: 0.86,
    roadTint: "#172235",
    envIntensity: 0.95,
  }),

  // 03 // GHOST_TERM — Emerald #00ff66 / cyan #00f0ff 3D lidar wireframe hologram city
  phosphor: Object.freeze({
    id: "phosphor",
    code: "03",
    label: "GHOST_TERM",
    index: 2,
    weatherLabel: "LIDAR MATRIX",
    skyTop: "#010805",
    skyHorizon: "#041f14",
    skyBottom: "#010503",
    fogColor: "#02120b",
    fogDensity: 0.0058,
    ambientColor: "#0a2e1c",
    ambientIntensity: 0.5,
    hemiSky: "#00ff66",
    hemiGround: "#021410",
    hemiIntensity: 0.75,
    dirColor: "#00f0ff",
    dirIntensity: 0.78,
    accentPrimary: "#00ff66",
    accentSecondary: "#00f0ff",
    bloomStrength: 0.4,
    bloomThreshold: 1.02,
    bloomRadius: 0.34,
    rainIntensity: 0.08,
    searchlights: false,
    wireframeMix: 1.0,
    iridescentMix: 0.0,
    wetness: 0.35,
    reflectivity: 0.45,
    roadTint: "#03120b",
    envIntensity: 0.62,
  }),

  // 00 // OG_2024 — Iridescent liquid-chrome 12-stop rainbow mirage
  legacy: Object.freeze({
    id: "legacy",
    code: "00",
    label: "OG_2024",
    index: 3,
    weatherLabel: "CHROME MIRAGE",
    skyTop: "#0d0722",
    skyHorizon: "#2a1245",
    skyBottom: "#090614",
    fogColor: "#160b28",
    fogDensity: 0.006,
    ambientColor: "#2e1f47",
    ambientIntensity: 0.75,
    hemiSky: "#30e1cf",
    hemiGround: "#cf13e1",
    hemiIntensity: 0.95,
    dirColor: "#fff0d6",
    dirIntensity: 1.0,
    accentPrimary: "#30e1cf",
    accentSecondary: "#cf13e1",
    bloomStrength: 0.3,
    bloomThreshold: 1.18,
    bloomRadius: 0.34,
    rainIntensity: 0.22,
    searchlights: true,
    wireframeMix: 0.0,
    iridescentMix: 1.0,
    wetness: 0.85,
    reflectivity: 0.92,
    roadTint: "#140d24",
    envIntensity: 1.1,
  }),
});

/**
 * Safely returns the `WORLD_MODE_PRESETS` entry for `modeId`, falling back to `voltage`.
 *
 * @param {string} modeId
 * @returns {WorldModePreset}
 */
export function getModePreset(modeId) {
  return Object.prototype.hasOwnProperty.call(WORLD_MODE_PRESETS, modeId)
    ? WORLD_MODE_PRESETS[modeId]
    : WORLD_MODE_PRESETS.voltage;
}

// ============================================================================
// 4. SHARED GPU UNIFORMS & WORLD-MODE SHADER INJECTION
// ============================================================================

/**
 * Creates a fresh shared Three.js uniform bag passed across all world materials
 * and post-processing shaders so mode transitions, lidar scan waves, wireframe
 * matrices, and nitro boost pulses update globally in O(1) JS mutations.
 *
 * @returns {SharedWorldUniforms}
 */
export function createSharedUniforms() {
  const initial = WORLD_MODE_PRESETS.voltage;
  return {
    uTime: { value: 0 },
    uModeIndex: { value: initial.index },
    uPrevModeIndex: { value: initial.index },
    uTransition: { value: 1 },
    uScanOrigin: { value: new THREE.Vector3(0, 0, 0) },
    uScanRadius: { value: 0 },
    uScanWidth: { value: 18.0 },
    uScanActive: { value: 0 },
    uWireframeMix: { value: initial.wireframeMix },
    uIridescentMix: { value: initial.iridescentMix },
    uWetness: { value: initial.wetness },
    uAccentPrimary: { value: new THREE.Color(initial.accentPrimary) },
    uAccentSecondary: { value: new THREE.Color(initial.accentSecondary) },
    uBoostIntensity: { value: 0 },
  };
}

const VERT_COMMON_INJECT = /* glsl */ `
#include <common>
varying vec3 vWorldPos;
varying vec3 vWmWorldNormal;
`;

const VERT_WORLDPOS_INJECT = /* glsl */ `
#include <worldpos_vertex>
vec4 wmWorldPos4 = vec4( transformed, 1.0 );
vec3 wmWorldNrm3 = normal;
#ifdef USE_BATCHING
  wmWorldPos4 = batchingMatrix * wmWorldPos4;
  mat3 wmBm = mat3( batchingMatrix );
  wmWorldNrm3 /= max( vec3( dot( wmBm[ 0 ], wmBm[ 0 ] ), dot( wmBm[ 1 ], wmBm[ 1 ] ), dot( wmBm[ 2 ], wmBm[ 2 ] ) ), vec3( 1e-6 ) );
  wmWorldNrm3 = wmBm * wmWorldNrm3;
#endif
#ifdef USE_INSTANCING
  wmWorldPos4 = instanceMatrix * wmWorldPos4;
  mat3 wmIm = mat3( instanceMatrix );
  wmWorldNrm3 /= max( vec3( dot( wmIm[ 0 ], wmIm[ 0 ] ), dot( wmIm[ 1 ], wmIm[ 1 ] ), dot( wmIm[ 2 ], wmIm[ 2 ] ) ), vec3( 1e-6 ) );
  wmWorldNrm3 = wmIm * wmWorldNrm3;
#endif
wmWorldPos4 = modelMatrix * wmWorldPos4;
mat3 wmMm = mat3( modelMatrix );
wmWorldNrm3 /= max( vec3( dot( wmMm[ 0 ], wmMm[ 0 ] ), dot( wmMm[ 1 ], wmMm[ 1 ] ), dot( wmMm[ 2 ], wmMm[ 2 ] ) ), vec3( 1e-6 ) );
wmWorldNrm3 = wmMm * wmWorldNrm3;
vWorldPos = wmWorldPos4.xyz;
vWmWorldNormal = length( wmWorldNrm3 ) > 1e-5 ? normalize( wmWorldNrm3 ) : vec3( 0.0, 1.0, 0.0 );
`;

const FRAG_COMMON_INJECT = /* glsl */ `
#include <common>
varying vec3 vWorldPos;
varying vec3 vWmWorldNormal;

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

uniform float uWmGridScale;
uniform float uWmWireStrength;
uniform float uWmIriStrength;
uniform float uWmScanStrength;
uniform float uWmInteriorDim;

vec3 wmLegacyRainbow( float t ) {
  float x = fract( t ) * 12.0;
  int idx = int( floor( x ) );
  float f = fract( x );
  vec3 c0;
  vec3 c1;
  if ( idx == 0 ) { c0 = vec3( 1.000, 0.451, 0.000 ); c1 = vec3( 0.941, 0.882, 0.188 ); }
  else if ( idx == 1 ) { c0 = vec3( 0.941, 0.882, 0.188 ); c1 = vec3( 0.188, 0.882, 0.188 ); }
  else if ( idx == 2 ) { c0 = vec3( 0.188, 0.882, 0.188 ); c1 = vec3( 0.188, 0.882, 0.812 ); }
  else if ( idx == 3 ) { c0 = vec3( 0.188, 0.882, 0.812 ); c1 = vec3( 0.188, 0.075, 0.882 ); }
  else if ( idx == 4 ) { c0 = vec3( 0.188, 0.075, 0.882 ); c1 = vec3( 0.812, 0.075, 0.882 ); }
  else if ( idx == 5 ) { c0 = vec3( 0.812, 0.075, 0.882 ); c1 = vec3( 0.882, 0.188, 0.188 ); }
  else if ( idx == 6 ) { c0 = vec3( 0.882, 0.188, 0.188 ); c1 = vec3( 0.882, 0.812, 0.188 ); }
  else if ( idx == 7 ) { c0 = vec3( 0.882, 0.812, 0.188 ); c1 = vec3( 0.882, 0.188, 0.812 ); }
  else if ( idx == 8 ) { c0 = vec3( 0.882, 0.188, 0.812 ); c1 = vec3( 0.812, 0.188, 0.882 ); }
  else if ( idx == 9 ) { c0 = vec3( 0.812, 0.188, 0.882 ); c1 = vec3( 0.188, 0.882, 0.812 ); }
  else if ( idx == 10 ) { c0 = vec3( 0.188, 0.882, 0.812 ); c1 = vec3( 0.188, 0.882, 0.188 ); }
  else { c0 = vec3( 0.188, 0.882, 0.188 ); c1 = vec3( 1.000, 0.451, 0.000 ); }
  return mix( c0, c1, smoothstep( 0.0, 1.0, f ) );
}

vec3 wmTriplanarGrid( vec3 worldPos, vec3 worldNrm, float scale, float lineWidth ) {
  vec3 coord = worldPos * scale;
  vec3 fw = max( fwidth( coord ), vec3( 1e-4 ) );
  vec3 distToGrid = abs( fract( coord - 0.5 ) - 0.5 ) / fw;
  vec3 line = 1.0 - smoothstep( 0.0, lineWidth, distToGrid );
  vec3 planeMask = smoothstep( 0.05, 0.25, 1.0 - abs( worldNrm ) );
  vec3 antiMoire = 1.0 - smoothstep( 0.28, 0.65, fw );
  return line * planeMask * antiMoire;
}
`;

const FRAG_DITHERING_INJECT = /* glsl */ `
{
  vec3 wmGeoNrm = cross( dFdx( vWorldPos ), dFdy( vWorldPos ) );
  vec3 wmN = length( vWmWorldNormal ) > 0.25
    ? normalize( vWmWorldNormal )
    : ( length( wmGeoNrm ) > 1e-6 ? normalize( wmGeoNrm ) : vec3( 0.0, 1.0, 0.0 ) );
  vec3 wmViewVec = cameraPosition - vWorldPos;
  vec3 wmViewDir = length( wmViewVec ) > 1e-5 ? normalize( wmViewVec ) : vec3( 0.0, 0.0, 1.0 );
  float wmFresnel = pow( 1.0 - clamp( abs( dot( wmN, wmViewDir ) ), 0.0, 1.0 ), 2.2 );

  float wmFogAtten = 1.0;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float wmFogF = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    #else
      float wmFogF = smoothstep( fogNear, fogFar, vFogDepth );
    #endif
    wmFogAtten = clamp( 1.0 - wmFogF * 0.88, 0.0, 1.0 );
  #endif

  // 1. 3D Holographic Lidar Wireframe / Contour Mode (phosphor / GHOST_TERM)
  float wmWireAmt = clamp( uWireframeMix * uWmWireStrength, 0.0, 1.0 );
  if ( wmWireAmt > 0.001 ) {
    vec3 wmFine = wmTriplanarGrid( vWorldPos, wmN, 0.9 * uWmGridScale, 1.25 );
    vec3 wmMajor = wmTriplanarGrid( vWorldPos, wmN, 0.225 * uWmGridScale, 1.65 );
    float wmFineLine = max( wmFine.x, max( wmFine.y, wmFine.z ) );
    float wmMajorLine = max( wmMajor.x, max( wmMajor.y, wmMajor.z ) );

    float wmElevSweep = 0.5 + 0.5 * sin( vWorldPos.y * 0.35 - uTime * 2.2 );
    vec3 wmEmerald = vec3( 0.0, 1.0, 0.4 );
    vec3 wmCyan = vec3( 0.0, 0.941, 1.0 );
    vec3 wmHoloPrimary = mix( wmEmerald, uAccentPrimary, 0.5 );
    vec3 wmHoloSecondary = mix( wmCyan, uAccentSecondary, 0.5 );

    vec3 wmDarkInterior = gl_FragColor.rgb * uWmInteriorDim + vec3( 0.002, 0.012, 0.008 );
    vec3 wmGridGlow =
      wmHoloPrimary * ( wmFineLine * 0.28 + wmMajorLine * 0.68 ) +
      wmHoloSecondary * ( wmFresnel * 0.38 + wmMajor.y * wmElevSweep * 0.24 );
    vec3 wmHoloRaw = wmDarkInterior + wmGridGlow * wmFogAtten;
    vec3 wmHoloColor = wmHoloRaw / ( vec3( 1.0 ) + wmHoloRaw * 0.38 );
    #ifdef USE_FOG
      wmHoloColor = mix( fogColor, wmHoloColor, wmFogAtten );
    #endif
    gl_FragColor.rgb = mix( gl_FragColor.rgb, wmHoloColor, wmWireAmt );
  }

  // 2. Liquid-Chrome 12-Stop Fresnel Rainbow Sheen (legacy / OG_2024)
  float wmIriAmt = clamp( uIridescentMix * uWmIriStrength, 0.0, 1.0 );
  if ( wmIriAmt > 0.001 ) {
    vec3 wmRefl = reflect( -wmViewDir, wmN );
    float wmPhase =
      wmFresnel * 0.68 +
      ( wmRefl.x * 0.18 + wmRefl.y * 0.26 + wmRefl.z * 0.14 ) +
      ( vWorldPos.x + vWorldPos.y * 1.35 + vWorldPos.z ) * 0.0075 -
      uTime * 0.075;
    vec3 wmRainbow = wmLegacyRainbow( wmPhase );
    float wmLuma = dot( gl_FragColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
    float wmSkySpec = pow( clamp( wmRefl.y * 0.5 + 0.5, 0.0, 1.0 ), 3.0 );
    vec3 wmChromeBase = mix(
      vec3( 0.025, 0.018, 0.05 ),
      vec3( 0.34, 0.36, 0.48 ),
      clamp( wmLuma * 0.9 + wmSkySpec * 0.22, 0.0, 1.0 )
    );
    vec3 wmIriSurface =
      mix( wmChromeBase, wmRainbow, 0.28 + 0.52 * wmFresnel ) +
      wmRainbow * ( wmFresnel * 0.24 + wmSkySpec * 0.10 ) +
      vec3( 0.96, 0.94, 1.0 ) * pow( wmFresnel, 4.0 ) * 0.12;
    wmIriSurface = wmIriSurface / ( vec3( 1.0 ) + wmIriSurface * 0.28 );
    vec3 wmIriFinal = mix( gl_FragColor.rgb * 0.65, wmIriSurface, 0.86 );
    #ifdef USE_FOG
      wmIriFinal = mix( fogColor, wmIriFinal, wmFogAtten );
    #endif
    gl_FragColor.rgb = mix( gl_FragColor.rgb, wmIriFinal, wmIriAmt );
  }

  // 3. Expanding 3D Spherical Lidar Scan-Wave Ring
  if ( uScanActive > 0.01 ) {
    float wmScanDist = distance( vWorldPos, uScanOrigin );
    float wmBandWidth = max( uScanWidth, 0.75 );
    float wmRimDist = abs( wmScanDist - uScanRadius );
    float wmRim = exp( -pow( wmRimDist / max( wmBandWidth * 0.14, 0.35 ), 2.0 ) );
    float wmTrail =
      clamp( 1.0 - ( uScanRadius - wmScanDist ) / wmBandWidth, 0.0, 1.0 ) *
      step( wmScanDist, uScanRadius );
    float wmRipples = 0.65 + 0.35 * sin( ( uScanRadius - wmScanDist ) * 2.4 - uTime * 9.0 );
    vec3 wmScanGrid = wmTriplanarGrid( vWorldPos, wmN, 0.75 * uWmGridScale, 1.35 );
    float wmScanGridMask = max( wmScanGrid.x, max( wmScanGrid.y, wmScanGrid.z ) );

    vec3 wmRimCol = mix( uAccentPrimary, vec3( 1.0 ), 0.5 ) * ( wmRim * 1.15 );
    vec3 wmTrailCol =
      mix( uAccentSecondary, uAccentPrimary, wmTrail ) *
      ( wmTrail * wmTrail * ( 0.35 + 0.65 * wmScanGridMask * wmRipples ) );
    gl_FragColor.rgb += ( wmRimCol + wmTrailCol ) * ( uScanActive * uWmScanStrength * wmFogAtten );
  }
}
#include <dithering_fragment>
`;

/**
 * Injects world-space (`vWorldPos`) shader hooks into any built-in Three.js material
 * (`MeshStandardMaterial`, `MeshPhysicalMaterial`, `MeshLambertMaterial`, `MeshPhongMaterial`,
 * `MeshBasicMaterial`), supporting both regular `Mesh` and `InstancedMesh` (`instanceMatrix`)
 * as well as `BatchedMesh` (`batchingMatrix`), compatible across Three.js r160–r188+.
 *
 * Effects applied seamlessly via `sharedUniforms`:
 * 1. Expanding 3D spherical lidar scan-wave ring around `uScanOrigin` at `uScanRadius`.
 * 2. Smooth `uWireframeMix` transition into anti-aliased `fwidth` 3D holographic emerald/cyan
 *    grid & elevation contour lines with dark translucent-style interiors (`phosphor`).
 * 3. Smooth `uIridescentMix` liquid-chrome 12-stop Fresnel rainbow sheen (`legacy`).
 *
 * @template {THREE.Material} T
 * @param {T} material - Target Three.js material to enhance.
 * @param {SharedWorldUniforms} sharedUniforms - Shared uniform bag from `createSharedUniforms()`.
 * @param {object} [options={}]
 * @param {number} [options.gridScale=1.0] - Multiplier on world-space holographic grid frequency.
 * @param {number} [options.wireframeStrength=1.0] - Multiplier on `uWireframeMix` (`0` disables wireframe).
 * @param {number} [options.iridescentStrength=1.0] - Multiplier on `uIridescentMix` (`0` disables iridescence).
 * @param {number} [options.scanStrength=1.0] - Multiplier on `uScanActive` (`0` disables scan ring).
 * @param {number} [options.interiorDim=0.06] - Base albedo retention inside `phosphor` hologram interiors.
 * @param {boolean} [options.enableWireframe=true] - Convenience flag overriding `wireframeStrength` to `0` when false.
 * @param {boolean} [options.enableIridescence=true] - Convenience flag overriding `iridescentStrength` to `0` when false.
 * @param {boolean} [options.enableScan=true] - Convenience flag overriding `scanStrength` to `0` when false.
 * @returns {T} The mutated `material` (for chaining).
 */
export function injectWorldModeShader(material, sharedUniforms, options = {}) {
  if (!material || typeof material !== "object") {
    return material;
  }

  material.userData = material.userData || {};
  if (material.userData.__worldModeInjected) {
    return material;
  }

  const fallback = createSharedUniforms();
  const uniforms = sharedUniforms || fallback;

  const gridScale = Number.isFinite(options.gridScale) ? options.gridScale : 1.0;
  const wireStrength =
    options.enableWireframe === false
      ? 0.0
      : Number.isFinite(options.wireframeStrength)
        ? options.wireframeStrength
        : 1.0;
  const iriStrength =
    options.enableIridescence === false
      ? 0.0
      : Number.isFinite(options.iridescentStrength)
        ? options.iridescentStrength
        : 1.0;
  const scanStrength =
    options.enableScan === false
      ? 0.0
      : Number.isFinite(options.scanStrength)
        ? options.scanStrength
        : 1.0;
  const interiorDim = Number.isFinite(options.interiorDim) ? options.interiorDim : 0.06;

  const perMaterialUniforms = {
    uWmGridScale: { value: gridScale },
    uWmWireStrength: { value: wireStrength },
    uWmIriStrength: { value: iriStrength },
    uWmScanStrength: { value: scanStrength },
    uWmInteriorDim: { value: interiorDim },
  };

  const prevOnBeforeCompile = material.onBeforeCompile;
  const prevCacheKey =
    typeof material.customProgramCacheKey === "function"
      ? material.customProgramCacheKey.bind(material)
      : null;

  material.onBeforeCompile = function onWorldModeBeforeCompile(shader, renderer) {
    if (typeof prevOnBeforeCompile === "function") {
      prevOnBeforeCompile.call(this, shader, renderer);
    }

    const hasVertAnchors =
      shader.vertexShader.includes("#include <common>") &&
      shader.vertexShader.includes("#include <worldpos_vertex>");
    const hasFragAnchors =
      shader.fragmentShader.includes("#include <common>") &&
      shader.fragmentShader.includes("#include <dithering_fragment>");

    if (!hasVertAnchors || !hasFragAnchors) {
      return;
    }

    // Bind shared uniforms by reference so external `.value` mutations propagate immediately
    shader.uniforms.uTime = uniforms.uTime || fallback.uTime;
    shader.uniforms.uModeIndex = uniforms.uModeIndex || fallback.uModeIndex;
    shader.uniforms.uPrevModeIndex = uniforms.uPrevModeIndex || fallback.uPrevModeIndex;
    shader.uniforms.uTransition = uniforms.uTransition || fallback.uTransition;
    shader.uniforms.uScanOrigin = uniforms.uScanOrigin || fallback.uScanOrigin;
    shader.uniforms.uScanRadius = uniforms.uScanRadius || fallback.uScanRadius;
    shader.uniforms.uScanWidth = uniforms.uScanWidth || fallback.uScanWidth;
    shader.uniforms.uScanActive = uniforms.uScanActive || fallback.uScanActive;
    shader.uniforms.uWireframeMix = uniforms.uWireframeMix || fallback.uWireframeMix;
    shader.uniforms.uIridescentMix = uniforms.uIridescentMix || fallback.uIridescentMix;
    shader.uniforms.uWetness = uniforms.uWetness || fallback.uWetness;
    shader.uniforms.uAccentPrimary = uniforms.uAccentPrimary || fallback.uAccentPrimary;
    shader.uniforms.uAccentSecondary = uniforms.uAccentSecondary || fallback.uAccentSecondary;
    shader.uniforms.uBoostIntensity = uniforms.uBoostIntensity || fallback.uBoostIntensity;

    // Bind per-material tuning uniforms (keeps a single shared WebGLProgram across materials!)
    shader.uniforms.uWmGridScale = perMaterialUniforms.uWmGridScale;
    shader.uniforms.uWmWireStrength = perMaterialUniforms.uWmWireStrength;
    shader.uniforms.uWmIriStrength = perMaterialUniforms.uWmIriStrength;
    shader.uniforms.uWmScanStrength = perMaterialUniforms.uWmScanStrength;
    shader.uniforms.uWmInteriorDim = perMaterialUniforms.uWmInteriorDim;

    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", VERT_COMMON_INJECT)
      .replace("#include <worldpos_vertex>", VERT_WORLDPOS_INJECT);

    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", FRAG_COMMON_INJECT)
      .replace("#include <dithering_fragment>", FRAG_DITHERING_INJECT);
  };

  material.customProgramCacheKey = function worldModeProgramCacheKey() {
    const base = prevCacheKey ? prevCacheKey() : "";
    return `${base}|wm-shader-v1`;
  };

  material.userData.__worldModeInjected = true;
  material.userData.worldModeUniforms = perMaterialUniforms;
  material.needsUpdate = true;

  return material;
}

// ============================================================================
// 5. SUBSYSTEM INTERFACE SPECIFICATIONS (JSDoc Contracts for Wave 1 & Wave 2)
// ============================================================================

/**
 * @typedef {object} WorldModePreset
 * @property {number} index - Mode numeric index (`0..3`).
 * @property {string} weatherLabel - Concise HUD weather readout (e.g. `'LIGHT RAIN'`).
 * @property {string} skyTop - Hex color at sky zenith.
 * @property {string} skyHorizon - Hex color at horizon band.
 * @property {string} skyBottom - Hex color below horizon / nadir.
 * @property {string} fogColor - Hex color for `THREE.FogExp2`.
 * @property {number} fogDensity - Exponential fog density (`~0.0055..0.0085`).
 * @property {string} ambientColor - Hex color for `THREE.AmbientLight`.
 * @property {number} ambientIntensity - Ambient light intensity.
 * @property {string} hemiSky - Hex sky color for `THREE.HemisphereLight`.
 * @property {string} hemiGround - Hex ground bounce color for `THREE.HemisphereLight`.
 * @property {number} hemiIntensity - Hemisphere light intensity.
 * @property {string} dirColor - Hex color for primary `THREE.DirectionalLight`.
 * @property {number} dirIntensity - Directional key/rim light intensity.
 * @property {string} accentPrimary - Primary mode neon hex color.
 * @property {string} accentSecondary - Secondary mode neon hex color.
 * @property {number} bloomStrength - `UnrealBloomPass` strength.
 * @property {number} bloomThreshold - `UnrealBloomPass` luminance threshold.
 * @property {number} bloomRadius - `UnrealBloomPass` blur radius.
 * @property {number} rainIntensity - Normalized precipitation intensity (`0..1`).
 * @property {boolean} searchlights - Whether volumetric sky searchlights are active.
 * @property {number} wireframeMix - Target `uWireframeMix` (`1` in `phosphor`, `0` otherwise).
 * @property {number} iridescentMix - Target `uIridescentMix` (`1` in `legacy`, `0` otherwise).
 * @property {number} wetness - Street wetness factor (`0..1`).
 * @property {number} reflectivity - Planar road reflector intensity (`0..1`).
 * @property {string} roadTint - Hex base tint for wet asphalt.
 * @property {number} envIntensity - Scene PMREM IBL environment intensity (`0.65..1.45`).
 */

/**
 * @typedef {object} SharedWorldUniforms
 * @property {{ value: number }} uTime - Elapsed clock time in seconds.
 * @property {{ value: number }} uModeIndex - Active target mode index (`0..3`).
 * @property {{ value: number }} uPrevModeIndex - Previous mode index during transitions.
 * @property {{ value: number }} uTransition - Normalized mode transition progress (`0..1`).
 * @property {{ value: THREE.Vector3 }} uScanOrigin - World-space origin of 3D lidar scan wave.
 * @property {{ value: number }} uScanRadius - Current expanding spherical radius in meters.
 * @property {{ value: number }} uScanWidth - Trailing width of scan wave in meters.
 * @property {{ value: number }} uScanActive - Scan wave visibility envelope (`0..1`).
 * @property {{ value: number }} uWireframeMix - 3D holographic wireframe blend (`0..1`).
 * @property {{ value: number }} uIridescentMix - 12-stop liquid-chrome Fresnel blend (`0..1`).
 * @property {{ value: number }} uWetness - Surface wetness factor (`0..1`).
 * @property {{ value: THREE.Color }} uAccentPrimary - Primary neon accent color.
 * @property {{ value: THREE.Color }} uAccentSecondary - Secondary neon accent color.
 * @property {{ value: number }} uBoostIntensity - Player nitro boost intensity (`0..1`).
 */

/**
 * @typedef {object} ColliderBox
 * @property {number} xMin - Minimum world X bound in meters.
 * @property {number} xMax - Maximum world X bound in meters.
 * @property {number} zMin - Minimum world Z bound in meters.
 * @property {number} zMax - Maximum world Z bound in meters.
 * @property {number} [yMax] - Optional height in meters.
 * @property {string} [tag] - Optional collider classification (`'building' | 'waterfall' | 'pylon' | 'barrier'`).
 */

/**
 * @typedef {object} DistrictBounds
 * @property {string} id - Stable slug identifier.
 * @property {string} name - Uppercase HUD district title (e.g. `'EDEN FALLS'`).
 * @property {string} sublabel - Uppercase HUD route sublabel (e.g. `'CASCADE BOULEVARD'`).
 * @property {number} xMin - West bound in meters.
 * @property {number} xMax - East bound in meters.
 * @property {number} zMin - North bound in meters (`-Z` is north).
 * @property {number} zMax - South bound in meters (`+Z` is south).
 */

/**
 * @typedef {object} LandmarkMarker
 * @property {string} id - Project slug identifier.
 * @property {string} name - Project display name (used on minimap & HUD).
 * @property {string} [title] - Alias for `name`.
 * @property {number} x - World X position in meters.
 * @property {number} [y] - World Y elevation in meters.
 * @property {number} z - World Z position in meters.
 * @property {string} color - Hex marker accent color.
 * @property {string} [url] - External project URL.
 */

/**
 * @typedef {object} WaterfallZoneSpec
 * @property {number} x - Center X (`30`).
 * @property {number} z - Center Z (`-20`).
 * @property {number} width - X span (`28`).
 * @property {number} depth - Z span (`28`).
 * @property {number} radius - Approximate minimap & mist influence radius (`22`).
 * @property {number} [xMin] - West edge (`16`).
 * @property {number} [xMax] - East edge (`44`).
 * @property {number} [zMin] - North edge (`-34`).
 * @property {number} [zMax] - South edge (`-6`).
 */

/**
 * @callback CreateTexturePackFn
 * Procedurally synthesizes all high-DPI CanvasTextures for building window facades,
 * wet asphalt albedo/roughness/bump maps, 5 portfolio project billboards, and cyber signage.
 *
 * Signature: `createTexturePack(THREE)`
 *
 * @param {typeof import('three')} THREE - Three.js namespace.
 * @returns {{
 *   facades: THREE.Texture[],
 *   roadAlbedo: THREE.Texture,
 *   roadRoughness: THREE.Texture,
 *   roadBump: THREE.Texture,
 *   projectBillboards: THREE.Texture[],
 *   signage: THREE.Texture[],
 *   dispose: () => void
 * }}
 */

/**
 * @callback CreateCityFn
 * Builds the 288m x 288m 6x6 cyberpunk city grid, road network, sidewalks, crosswalks,
 * 5 elevated/skybridge portfolio project billboards (`WORLD.PROJECT_BILLBOARD_SLOTS`),
 * and the glowing Eden Falls terraced waterfall plaza (`WORLD.WATERFALL_ZONE`).
 *
 * Signature: `createCity(THREE, texturePack, sharedUniforms)`
 *
 * @param {typeof import('three')} THREE - Three.js namespace.
 * @param {ReturnType<CreateTexturePackFn>} texturePack - Procedural texture pack.
 * @param {SharedWorldUniforms} sharedUniforms - Shared world uniform bag.
 * @returns {{
 *   group: THREE.Group,
 *   colliders: ColliderBox[],
 *   districts: ReadonlyArray<DistrictBounds>,
 *   landmarks: LandmarkMarker[],
 *   waterfallZone: WaterfallZoneSpec,
 *   update: (dt: number, time: number, modePreset: WorldModePreset) => void,
 *   dispose: () => void
 * }}
 */

/**
 * @callback CreateRoadReflectorFn
 * Creates the wet-asphalt planar `Reflector` + puddle roughness overlay along the
 * boulevard and arterial intersections with dynamic resolution scaling.
 *
 * Signature: `createRoadReflector(THREE, texturePack, sharedUniforms, options)`
 *
 * @param {typeof import('three')} THREE - Three.js namespace.
 * @param {ReturnType<CreateTexturePackFn>} texturePack - Procedural texture pack.
 * @param {SharedWorldUniforms} sharedUniforms - Shared world uniform bag.
 * @param {{ textureWidth?: number, textureHeight?: number, qualityScale?: number }} [options]
 * @returns {{
 *   group: THREE.Group,
 *   reflector: import('three/addons/objects/Reflector.js').Reflector,
 *   setQuality: (scale: number) => void,
 *   update: (dt: number, time: number, modePreset: WorldModePreset) => void,
 *   dispose: () => void
 * }}
 */

/**
 * @typedef {object} CarVisualState
 * @property {number} [speed] - Signed forward speed in m/s.
 * @property {number} [speedKmh] - Absolute speed in km/h.
 * @property {number} [steer] - Normalized steering angle (`-1..+1`).
 * @property {number} [throttle] - Throttle input (`0..1`).
 * @property {number} [brake] - Brake input (`0..1`).
 * @property {boolean} [braking] - True when brake lights should illuminate brightly.
 * @property {boolean} [drifting] - True when lateral slip / handbrake drift is active.
 * @property {number} [slipAngle] - Lateral slip angle in radians for chassis visual counter-yaw.
 * @property {number} [boost] - Remaining boost charge (`0..1`).
 * @property {boolean} [boosting] - True when nitro thrusters & tail trails are firing.
 * @property {number} [rpmNorm] - Normalized engine RPM (`0..1`).
 * @property {number|string} [gear] - Active gear (`1..6` or `'R'`).
 * @property {number} [wheelRotation] - Cumulative wheel spin angle in radians.
 * @property {number} [pitch] - Chassis squat/dive pitch angle in radians.
 * @property {number} [roll] - Chassis cornering body-roll angle in radians.
 */

/**
 * @callback CreatePlayerCarFn
 * Constructs the playable 3D sleek cyber-coupe matching `WORLD.CAR_DIMS`
 * (`1.95m x 1.18m x 4.45m`) with articulated front steering wheels, spinning rims,
 * full-width LED tail light bar, dual headlights, underglow, and nitro exhaust plumes.
 *
 * Signature: `createPlayerCar(THREE, sharedUniforms)`
 *
 * @param {typeof import('three')} THREE - Three.js namespace.
 * @param {SharedWorldUniforms} sharedUniforms - Shared world uniform bag.
 * @returns {{
 *   group: THREE.Group,
 *   updateVisuals: (state: CarVisualState, dt: number) => void,
 *   dispose: () => void
 * }}
 */

/**
 * @typedef {object} DriveTelemetry
 * @property {boolean} active - Whether Free Drive mode is currently engaged.
 * @property {string} [mode] - Active world mode id (`'voltage' | 'nocturne' | 'phosphor' | 'legacy'`).
 * @property {number} speedKmh - Current speed in km/h (`>= 0`).
 * @property {number} rpmNorm - Normalized tachometer RPM (`0..1`).
 * @property {number|string} gear - Current transmission gear (`1..6` or `'R'`).
 * @property {number} boost - Current nitro reserve (`0..1`).
 * @property {boolean} boosting - Whether nitro boost is actively firing.
 * @property {boolean} drifting - Whether handbrake/drift state is active.
 * @property {boolean} braking - Whether brakes are engaged.
 * @property {number} x - Player car world X in meters.
 * @property {number} z - Player car world Z in meters.
 * @property {number} heading - Player yaw heading in radians (`0` = facing `-Z` north).
 * @property {DistrictBounds} district - Current resolved city district (`{ id, name, sublabel }`).
 * @property {string} [weatherLabel] - Active mode weather readout.
 * @property {number} [cityHalfSize] - Half-size of city grid (`WORLD.CITY_HALF_SIZE`).
 * @property {{ verticalXs: ReadonlyArray<number>, horizontalZs: ReadonlyArray<number> }} [roads]
 * @property {ReadonlyArray<LandmarkMarker>} [landmarks] - 5 project billboard coordinates.
 * @property {{ x: number, z: number, radius: number }} [waterfallZone] - Eden Falls minimap zone.
 * @property {Array<{ x: number, z: number, heading: number }>} [traffic] - Live AI traffic positions.
 */

/**
 * @typedef {object} DriveControllerInterface
 * Arcade cyber-coupe physics, AABB collision sliding against `colliders`, spring-damped
 * chase camera with speed FOV kick, keyboard (`WASD`/Arrows, `Space` drift, `Shift` boost,
 * `R` respawn) & mobile touch input (`'throttle'|'brake'|'left'|'right'|'drift'|'boost'`).
 *
 * Constructor: `new DriveController({ car, colliders, districts, camera, domElement })`
 *
 * @property {(active: boolean) => void} setActive - Enables/disables driving input & chase cam control.
 * @property {(control: 'throttle'|'brake'|'left'|'right'|'drift'|'boost', pressed: boolean) => void} setTouchInput - Updates virtual touch control state.
 * @property {() => void} respawn - Resets vehicle cleanly to `WORLD.CAR_SPAWN`.
 * @property {(dt: number, time: number) => DriveTelemetry} update - Steps physics, updates car visuals & chase camera, and returns HUD telemetry.
 * @property {() => void} dispose - Detaches keyboard/window event listeners.
 */

/**
 * @callback CreateTrafficAndSpinnersFn
 * Builds instanced ground traffic vehicles cruising the boulevard/cross-streets and
 * overhead flying cyber-spinners with navigation strobes & light trails.
 *
 * Signature: `createTrafficAndSpinners(THREE, sharedUniforms)`
 *
 * @param {typeof import('three')} THREE - Three.js namespace.
 * @param {SharedWorldUniforms} sharedUniforms - Shared world uniform bag.
 * @returns {{
 *   group: THREE.Group,
 *   getTrafficPositions: () => Array<{ x: number, z: number, heading: number }>,
 *   update: (dt: number, time: number, modePreset: WorldModePreset) => void,
 *   dispose: () => void
 * }}
 */

/**
 * @callback CreateWeatherAndSkyFn
 * Builds the procedural gradient sky dome, distant silhouette horizon skyline,
 * camera-locked falling rain streaks, and `nocturne`/`legacy` sweeping sky searchlights.
 *
 * Signature: `createWeatherAndSky(THREE, sharedUniforms)`
 *
 * @param {typeof import('three')} THREE - Three.js namespace.
 * @param {SharedWorldUniforms} sharedUniforms - Shared world uniform bag.
 * @returns {{
 *   group: THREE.Group,
 *   update: (dt: number, time: number, modePreset: WorldModePreset, cameraPos: THREE.Vector3) => void,
 *   dispose: () => void
 * }}
 */

/**
 * @callback CreatePostPipelineFn
 * Configures the Three.js `EffectComposer` post-processing chain (`RenderPass` ->
 * `UnrealBloomPass` -> custom cyber `ShaderPass` for subtle chromatic aberration on
 * nitro boost / mode transition pulse + ACES/output grading) with quality tier scaling.
 *
 * Signature: `createPostPipeline(THREE, renderer, scene, camera, sharedUniforms)`
 *
 * @param {typeof import('three')} THREE - Three.js namespace.
 * @param {THREE.WebGLRenderer} renderer - Active WebGL2 renderer.
 * @param {THREE.Scene} scene - Active 3D world scene.
 * @param {THREE.PerspectiveCamera} camera - Active world camera.
 * @param {SharedWorldUniforms} sharedUniforms - Shared world uniform bag.
 * @returns {{
 *   composer: import('three/addons/postprocessing/EffectComposer.js').EffectComposer,
 *   bloomPass: import('three/addons/postprocessing/UnrealBloomPass.js').UnrealBloomPass,
 *   cyberPass: import('three/addons/postprocessing/ShaderPass.js').ShaderPass,
 *   setSize: (w: number, h: number, pr: number) => void,
 *   setQuality: (tier: 'high' | 'medium' | 'low' | number) => void,
 *   update: (dt: number, time: number, modePreset: WorldModePreset, boostAmount: number, txPulse: number) => void,
 *   render: () => void,
 *   dispose: () => void
 * }}
 */
