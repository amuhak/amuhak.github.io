/**
 * @fileoverview 288m x 288m 6x6 SHUTO / EDENFALL cyberpunk metropolis.
 * Builds ~165+ multi-tier instanced skyscrapers, raised sidewalks with neon curb accents,
 * arched streetlamps, live cycling traffic-light gantries, 3 elevated neon skybridges,
 * 5 diegetic 3D portfolio project billboards, glowing vertical & overhead signage,
 * and the terraced basalt Eden Falls Cascade District with animated GLSL waterfall,
 * ripple splash pool, rising mist plumes, and illuminated roadside greenery — all under
 * 30 total draw calls with full 4-mode world shader & 3D lidar scan-wave integration.
 */

import projectsData from "../data/projects.json";
import { WORLD, getVerticalRoadHalfWidth, injectWorldModeShader } from "./contracts.js";

// ============================================================================
// DETERMINISTIC SEEDED PRNG
// ============================================================================

/**
 * Mulberry32 deterministic PRNG in [0, 1).
 * @param {number} seed
 * @returns {() => number}
 */
function createRng(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// CUSTOM GEOMETRY & SHADER BUILDERS
// ============================================================================

/**
 * Creates a unit 1x1x1 BoxGeometry whose +Y and -Y roof/floor UVs are collapsed
 * to a dark structural corner pixel so skyscraper rooftops never display lit windows.
 * @param {typeof import('three')} THREE
 * @returns {THREE.BoxGeometry}
 */
function createTowerShaftGeometry(THREE) {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const uv = geo.attributes.uv;
  const nrm = geo.attributes.normal;
  for (let i = 0; i < nrm.count; i += 1) {
    if (Math.abs(nrm.getY(i)) > 0.5) {
      uv.setXY(i, 0.01, 0.01);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Builds the curved, double-terraced waterfall curtain geometry facing -X toward
 * the main boulevard inside `WORLD.WATERFALL_ZONE`.
 * @param {typeof import('three')} THREE
 * @returns {THREE.BufferGeometry}
 */
function createWaterfallCurtainGeometry(THREE) {
  const segW = 34;
  const segH = 40;
  const widthZ = 17.0;
  const zCenter = -18.8;
  const yBottom = 0.34;
  const yTop = 31.2;

  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= segH; iy += 1) {
    const v = iy / segH; // 0 = splash pool bottom, 1 = cliff crest top
    const y = yBottom + v * (yTop - yBottom);
    const fallT = 1.0 - v;

    // Parabolic gravity throw westward (-X) + two dramatic basalt cascade terrace ledges
    const upperLedge = Math.exp(-Math.pow((v - 0.62) / 0.065, 2)) * 0.78;
    const lowerLedge = Math.exp(-Math.pow((v - 0.28) / 0.065, 2)) * 0.65;
    const fallOffsetX = -4.2 * Math.pow(fallT, 1.28) - upperLedge - lowerLedge;

    for (let ix = 0; ix <= segW; ix += 1) {
      const u = ix / segW;
      const z = zCenter + (u - 0.5) * widthZ;

      // Angle the cliff crest slightly toward the oncoming (+Z) boulevard camera:
      // North end (u=0, z=-27.3) sits closer to boulevard (x~24.4); south end (u=1, z=-10.3) at x~28.8
      const angledCrestX = 24.4 + u * 4.4;
      const bowlCurve = Math.pow((u - 0.5) * 2.0, 2) * 1.15;
      const scallop = Math.sin(u * Math.PI * 5.0) * 0.26 + Math.sin(u * Math.PI * 9.0) * 0.11;
      const x = angledCrestX + fallOffsetX + bowlCurve + scallop;

      positions.push(x, y, z);
      normals.push(-0.92, 0.22, 0.31);
      uvs.push(u, v);
    }
  }

  const stride = segW + 1;
  for (let iy = 0; iy < segH; iy += 1) {
    for (let ix = 0; ix < segW; ix += 1) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Shared GLSL utility snippet for 12-stop legacy rainbow & 2D noise inside custom city shaders.
 */
const GLSL_NOISE_AND_RAINBOW = /* glsl */ `
float cfHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float cfNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = cfHash(i);
  float b = cfHash(i + vec2(1.0, 0.0));
  float c = cfHash(i + vec2(0.0, 1.0));
  float d = cfHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float cfFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * cfNoise(p);
    p *= 2.04;
    a *= 0.5;
  }
  return v;
}

vec3 cfRainbow(float t) {
  vec3 a = vec3(0.55, 0.52, 0.62);
  vec3 b = vec3(0.45, 0.45, 0.42);
  vec3 c = vec3(1.0, 1.0, 1.0);
  vec3 d = vec3(0.00, 0.33, 0.67);
  return a + b * cos(6.28318 * (c * t + d));
}
`;

/**
 * Creates the custom animated GLSL ShaderMaterial for Eden Falls waterfall curtain.
 * Reacts smoothly to all 4 world modes (turquoise cascade, emerald Matrix data cascade,
 * prismatic liquid-rainbow cascade) and the 3D spherical lidar scan-wave.
 * @param {typeof import('three')} THREE
 * @param {import('./contracts.js').SharedWorldUniforms} sharedUniforms
 * @returns {THREE.ShaderMaterial}
 */
function createWaterfallShaderMaterial(THREE, sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uWireframeMix: sharedUniforms.uWireframeMix,
      uIridescentMix: sharedUniforms.uIridescentMix,
      uScanOrigin: sharedUniforms.uScanOrigin,
      uScanRadius: sharedUniforms.uScanRadius,
      uScanWidth: sharedUniforms.uScanWidth,
      uScanActive: sharedUniforms.uScanActive,
      uAccentPrimary: sharedUniforms.uAccentPrimary,
      uAccentSecondary: sharedUniforms.uAccentSecondary,
      uFogColor: { value: new THREE.Color("#151320") },
      uFogDensity: { value: 0.0062 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vFogDepth;
      uniform float uTime;

      void main() {
        vUv = uv;
        vec3 pos = position;
        // Subtle organic liquid ripple displacement along waterfall flow
        float ripple = sin(uv.y * 22.0 + uTime * 7.5 + uv.x * 11.0) * 0.11;
        pos.x += ripple * (1.0 - uv.y * 0.5);
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        vec4 mvPos = viewMatrix * worldPos;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vFogDepth;

      uniform float uTime;
      uniform float uWireframeMix;
      uniform float uIridescentMix;
      uniform vec3 uScanOrigin;
      uniform float uScanRadius;
      uniform float uScanWidth;
      uniform float uScanActive;
      uniform vec3 uAccentPrimary;
      uniform vec3 uAccentSecondary;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      ${GLSL_NOISE_AND_RAINBOW}

      void main() {
        float u = vUv.x;
        float v = vUv.y;

        // Multi-speed downward rushing flow coordinates
        vec2 flow1 = vec2(u * 10.5, v * 5.2 + uTime * 1.45);
        vec2 flow2 = vec2(u * 21.0 + 3.1, v * 9.5 + uTime * 2.35);
        vec2 flow3 = vec2(u * 42.0 - 1.7, v * 16.0 + uTime * 3.6);

        float n1 = cfFbm(flow1);
        float n2 = cfNoise(flow2);
        float n3 = cfNoise(flow3);

        // Luminous vertical water ribbons & foaming rapids
        float ribbons = smoothstep(0.28, 0.85, n1 * 0.62 + n2 * 0.38);
        float fineStreaks = smoothstep(0.45, 0.92, n3) * (0.45 + 0.55 * ribbons);

        // Crest plunge lip, double-terrace ledge rapids, and churning base splash zone
        float topFoam = smoothstep(0.86, 0.99, v) * (0.60 + 0.40 * n2);
        float upperLedgeFoam = exp(-pow((v - 0.62) / 0.06, 2.0)) * (0.72 + 0.28 * n2);
        float lowerLedgeFoam = exp(-pow((v - 0.28) / 0.06, 2.0)) * (0.75 + 0.25 * n3);
        float splashFoam = smoothstep(0.18, 0.0, v) * (0.78 + 0.22 * n1);
        float foam = clamp(fineStreaks * 0.72 + topFoam * 0.80 + upperLedgeFoam * 0.85 + lowerLedgeFoam * 0.85 + splashFoam * 1.05, 0.0, 1.0);

        // Base Eden Falls bioluminescent turquoise/aqua palette with crisp aerated white foam
        vec3 deepAqua = vec3(0.03, 0.34, 0.48);
        vec3 brightCyan = vec3(0.10, 0.90, 0.95);
        vec3 whiteFoam = vec3(0.94, 0.99, 1.00);
        vec3 waterCol = mix(deepAqua, brightCyan, ribbons);
        waterCol = mix(waterCol, whiteFoam, foam);
        // Controlled luminous lift on foam crests (vivid glow without whiteout clipping)
        waterCol *= 1.02 + foam * 0.36;

        // GHOST_TERM (phosphor): emerald digital data-cascade
        if (uWireframeMix > 0.001) {
          vec2 cell = vec2(floor(u * 38.0), floor(v * 32.0 + uTime * 6.5));
          float streamSeed = cfHash(vec2(cell.x, 1.0));
          float glyph = step(0.34, cfHash(cell + floor(uTime * 3.0))) * step(0.18, fract(v * 3.5 + uTime * (1.2 + streamSeed * 1.4) + streamSeed));
          vec3 matrixCol = mix(vec3(0.0, 0.14, 0.09), vec3(0.0, 0.92, 0.42), glyph) + vec3(0.0, 0.82, 0.92) * foam * 0.48;
          waterCol = mix(waterCol, matrixCol * 1.05, uWireframeMix);
        }

        // OG_2024 (legacy): prismatic liquid-rainbow cascade
        if (uIridescentMix > 0.001) {
          vec3 prism = cfRainbow(v * 0.85 + u * 0.45 + n1 * 0.25 + uTime * 0.22);
          vec3 legacyCol = mix(prism * 0.88, whiteFoam * 0.95, foam * 0.52);
          waterCol = mix(waterCol, legacyCol, uIridescentMix);
        }

        // 3D Spherical Lidar Scan-Wave Ring
        if (uScanActive > 0.01) {
          float dist = distance(vWorldPos, uScanOrigin);
          float rim = exp(-pow(abs(dist - uScanRadius) / max(uScanWidth * 0.15, 0.5), 2.0));
          waterCol += mix(uAccentPrimary, vec3(1.0), 0.5) * rim * uScanActive * 1.8;
        }

        // Feathered organic waterfall edges & strand break-up
        float edgeU = smoothstep(0.0, 0.11, u) * smoothstep(1.0, 0.89, u);
        float edgeV = smoothstep(0.0, 0.04, v) * smoothstep(1.0, 0.94, v);
        float strandAlpha = clamp(0.42 + ribbons * 0.45 + foam * 0.42, 0.0, 0.96);
        float alpha = edgeU * edgeV * strandAlpha;

        // Exponential fog match
        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        waterCol = mix(waterCol, uFogColor, clamp(fogF, 0.0, 0.92));

        gl_FragColor = vec4(waterCol, alpha);
      }
    `,
  });
}

/**
 * Creates the custom animated GLSL ShaderMaterial for Eden Falls splash pool.
 * @param {typeof import('three')} THREE
 * @param {import('./contracts.js').SharedWorldUniforms} sharedUniforms
 * @returns {THREE.ShaderMaterial}
 */
function createSplashPoolShaderMaterial(THREE, sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uWireframeMix: sharedUniforms.uWireframeMix,
      uIridescentMix: sharedUniforms.uIridescentMix,
      uScanOrigin: sharedUniforms.uScanOrigin,
      uScanRadius: sharedUniforms.uScanRadius,
      uScanWidth: sharedUniforms.uScanWidth,
      uScanActive: sharedUniforms.uScanActive,
      uAccentPrimary: sharedUniforms.uAccentPrimary,
      uFogColor: { value: new THREE.Color("#151320") },
      uFogDensity: { value: 0.0062 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vFogDepth;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vec4 mvPos = viewMatrix * worldPos;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vFogDepth;

      uniform float uTime;
      uniform float uWireframeMix;
      uniform float uIridescentMix;
      uniform vec3 uScanOrigin;
      uniform float uScanRadius;
      uniform float uScanWidth;
      uniform float uScanActive;
      uniform vec3 uAccentPrimary;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      ${GLSL_NOISE_AND_RAINBOW}

      void main() {
        // Impact line near east side of basin (vUv.x ~ 0.80)
        vec2 impactDelta = vec2((vUv.x - 0.80) * 1.2, (vUv.y - 0.5) * 1.35);
        float d = length(impactDelta);

        float rings = 0.5 + 0.5 * sin(d * 34.0 - uTime * 5.8);
        float caustic = cfFbm(vUv * vec2(8.0, 12.0) + vec2(-uTime * 0.45, uTime * 0.25));
        float splashCore = smoothstep(0.45, 0.0, abs(vUv.x - 0.80)) * (0.55 + 0.45 * caustic);

        vec3 basePool = vec3(0.02, 0.24, 0.34);
        vec3 glowCyan = vec3(0.10, 0.92, 0.95);
        vec3 foamWhite = vec3(0.88, 1.0, 1.0);

        vec3 col = mix(basePool, glowCyan, clamp(caustic * 0.72 + rings * 0.35 * (1.0 - d), 0.0, 1.0));
        col = mix(col, foamWhite, clamp(splashCore * 0.85, 0.0, 1.0));
        col *= 1.1 + splashCore * 0.45;

        if (uWireframeMix > 0.001) {
          vec3 grid = vec3(0.0, 1.0, 0.45) * (0.35 + 0.65 * rings) + vec3(0.0, 0.95, 1.0) * splashCore * 0.5;
          col = mix(col, grid, uWireframeMix);
        }
        if (uIridescentMix > 0.001) {
          vec3 iri = cfRainbow(d * 1.4 - uTime * 0.25 + caustic * 0.3);
          col = mix(col, mix(iri, foamWhite, splashCore * 0.5), uIridescentMix);
        }
        if (uScanActive > 0.01) {
          float sd = distance(vWorldPos, uScanOrigin);
          float rim = exp(-pow(abs(sd - uScanRadius) / max(uScanWidth * 0.15, 0.5), 2.0));
          col += uAccentPrimary * rim * uScanActive * 1.4;
        }

        // Soft basin silhouette mask
        vec2 edge = abs(vUv - 0.5) * 2.0;
        float mask = (1.0 - smoothstep(0.74, 1.0, edge.x)) * (1.0 - smoothstep(0.78, 1.0, edge.y));

        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogF, 0.0, 0.92));

        gl_FragColor = vec4(col, mask * 0.92);
      }
    `,
  });
}

/**
 * Creates the custom additive rising mist ShaderMaterial for Eden Falls splash plumes.
 * Uses instanced planes that gently billow & rise in the vertex shader.
 * @param {typeof import('three')} THREE
 * @param {import('./contracts.js').SharedWorldUniforms} sharedUniforms
 * @returns {THREE.ShaderMaterial}
 */
function createMistPlumeShaderMaterial(THREE, sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uWireframeMix: sharedUniforms.uWireframeMix,
      uIridescentMix: sharedUniforms.uIridescentMix,
      uAccentPrimary: sharedUniforms.uAccentPrimary,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vPhase;
      uniform float uTime;

      void main() {
        vUv = uv;
        vec4 instOrigin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float seed = fract(sin(dot(instOrigin.xz, vec2(12.9898, 78.233))) * 43758.5453);
        float cycle = fract(uTime * (0.14 + seed * 0.08) + seed);
        vPhase = cycle;

        // Billboard in view space so mist plumes always face camera cleanly
        vec3 instScale = vec3(
          length(instanceMatrix[0].xyz),
          length(instanceMatrix[1].xyz),
          length(instanceMatrix[2].xyz)
        );
        float grow = 0.72 + cycle * 0.65;
        vec3 worldCenter = instOrigin.xyz + vec3(
          sin(uTime * 0.6 + seed * 6.28) * 0.9 - cycle * 1.4,
          cycle * 4.2,
          cos(uTime * 0.5 + seed * 6.28) * 0.7
        );

        vec4 mvCenter = viewMatrix * modelMatrix * vec4(worldCenter, 1.0);
        mvCenter.xy += position.xy * instScale.xy * grow;
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying float vPhase;
      uniform float uTime;
      uniform float uWireframeMix;
      uniform float uIridescentMix;
      uniform vec3 uAccentPrimary;

      ${GLSL_NOISE_AND_RAINBOW}

      void main() {
        vec2 p = vUv - 0.5;
        float r = length(p) * 2.0;
        float radial = pow(max(1.0 - r, 0.0), 1.9);
        float cloud = cfNoise(vUv * 4.5 + vec2(uTime * 0.25, -uTime * 0.45));
        float lifeFade = sin(vPhase * 3.14159);
        float alpha = radial * (0.45 + 0.55 * cloud) * lifeFade * 0.24;
        if (alpha < 0.004) discard;

        vec3 mistCol = vec3(0.32, 0.92, 0.98);
        mistCol = mix(mistCol, vec3(0.05, 1.0, 0.52), uWireframeMix);
        mistCol = mix(mistCol, cfRainbow(vPhase + vUv.x * 0.4), uIridescentMix * 0.85);
        mistCol = mix(mistCol, uAccentPrimary, 0.18);

        gl_FragColor = vec4(mistCol, alpha);
      }
    `,
  });
}

// ============================================================================
// INSTANCE ACCUMULATOR HELPER
// ============================================================================

/**
 * Lightweight collector for instanced transforms + optional per-instance colors.
 */
function createInstanceBucket() {
  const entries = [];
  return {
    entries,
    push(x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, colorHex = 0xffffff) {
      entries.push({ x, y, z, sx, sy, sz, rx, ry, rz, colorHex });
    },
    get length() {
      return entries.length;
    },
  };
}

/**
 * Materializes a bucket into a `THREE.InstancedMesh` with bounding sphere & color support.
 * @param {typeof import('three')} THREE
 * @param {THREE.BufferGeometry} geometry
 * @param {THREE.Material} material
 * @param {ReturnType<typeof createInstanceBucket>} bucket
 * @param {{ useColor?: boolean, colorScale?: number, name?: string }} [opts]
 * @returns {THREE.InstancedMesh}
 */
function buildInstancedMesh(THREE, geometry, material, bucket, opts = {}) {
  const count = Math.max(bucket.entries.length, 1);
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = opts.name || "city-instanced";
  mesh.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const colorScale = opts.colorScale ?? 1.0;

  if (bucket.entries.length === 0) {
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(0, dummy.matrix);
  } else {
    for (let i = 0; i < bucket.entries.length; i += 1) {
      const e = bucket.entries[i];
      dummy.position.set(e.x, e.y, e.z);
      dummy.rotation.set(e.rx, e.ry, e.rz);
      dummy.scale.set(e.sx, e.sy, e.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (opts.useColor) {
        color.setHex(e.colorHex);
        if (colorScale !== 1.0) {
          color.multiplyScalar(colorScale);
        }
        mesh.setColorAt(i, color);
      }
    }
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
  }
  mesh.computeBoundingSphere();
  return mesh;
}

// ============================================================================
// PUBLIC EXPORT: createCity(THREE, texturePack, sharedUniforms)
// ============================================================================

/**
 * Constructs the full 288m x 288m cyberpunk city, Eden Falls waterfall plaza,
 * 5 holographic project billboards, street infrastructure, colliders, and landmarks.
 *
 * @param {typeof import('three')} THREE
 * @param {ReturnType<import('./textures.js').createTexturePack>} texturePack
 * @param {import('./contracts.js').SharedWorldUniforms} sharedUniforms
 */
export function createCity(THREE, texturePack, sharedUniforms) {
  const rng = createRng(20260420);
  const group = new THREE.Group();
  group.name = "shuto-edenfall-city";

  const geometriesToDispose = [];
  const materialsToDispose = [];
  const colliders = [];

  // Shared instance buckets (keeps entire metropolis strictly under 30 draw calls!)
  const facadeBuckets = [
    createInstanceBucket(),
    createInstanceBucket(),
    createInstanceBucket(),
    createInstanceBucket(),
  ];
  const podiumBucket = createInstanceBucket();
  const steelBucket = createInstanceBucket();
  const neonBucket = createInstanceBucket();
  const sidewalkBucket = createInstanceBucket();
  const skybridgeGlassBucket = createInstanceBucket();
  const basaltBucket = createInstanceBucket();
  const treeTrunkBucket = createInstanceBucket();
  const treeFoliageBucket = createInstanceBucket();
  const mistBucket = createInstanceBucket();

  // 5 vertical signage buckets (`signage[1..5]`) + 2 wide overhead gantry signs (`signage[6..7]`)
  const verticalSignBuckets = [
    createInstanceBucket(),
    createInstanceBucket(),
    createInstanceBucket(),
    createInstanceBucket(),
    createInstanceBucket(),
  ];
  const overheadSignBuckets = [createInstanceBucket(), createInstanceBucket()];

  // Dynamic traffic signal pods tracked for live red/amber/green cycling in update()
  /** @type {Array<{ x: number, y: number, z: number, axis: 'ns' | 'ew', phaseOffset: number, bulb: 'r' | 'a' | 'g' }>} */
  const trafficSignalSpecs = [];

  const NEON_PALETTE = [0x00f0ff, 0xfcee09, 0xff003c, 0xff2a85, 0x30e1cf, 0xffa62b];
  const PODIUM_COLORS = [0x1c2230, 0x222838, 0x181d29, 0x262c3d];

  // --------------------------------------------------------------------------
  // 1. ROAD-RESPECTING 6x6 CITY BLOCK GRID COMPUTATION
  // --------------------------------------------------------------------------
  const HALF = WORLD.CITY_HALF_SIZE; // 144
  const SW = WORLD.SIDEWALK_WIDTH; // 4
  const H_HALF = WORLD.HORIZONTAL_ROAD_HALF_WIDTH; // 8

  /** @type {Array<{ min: number, max: number, buildMin: number, buildMax: number, col: number, outer: boolean }>} */
  const xBlocks = [];
  const vRoads = WORLD.VERTICAL_ROADS; // [-128, -64, 0, 64, 128]
  for (let i = 0; i <= vRoads.length; i += 1) {
    const min = i === 0 ? -HALF : vRoads[i - 1] + getVerticalRoadHalfWidth(vRoads[i - 1]);
    const max = i === vRoads.length ? HALF : vRoads[i] - getVerticalRoadHalfWidth(vRoads[i]);
    const isWestOuter = i === 0;
    const isEastOuter = i === vRoads.length;
    const buildMin = isWestOuter ? min : min + SW;
    const buildMax = isEastOuter ? max : max - SW;
    xBlocks.push({ min, max, buildMin, buildMax, col: i, outer: isWestOuter || isEastOuter });
  }

  /** @type {Array<{ min: number, max: number, buildMin: number, buildMax: number, row: number, outer: boolean }>} */
  const zBlocks = [];
  const hRoads = WORLD.HORIZONTAL_ROADS; // [-96, -48, 0, 48, 96]
  for (let j = 0; j <= hRoads.length; j += 1) {
    const min = j === 0 ? -HALF : hRoads[j - 1] + H_HALF;
    const max = j === hRoads.length ? HALF : hRoads[j] - H_HALF;
    const isNorthOuter = j === 0;
    const isSouthOuter = j === hRoads.length;
    const buildMin = isNorthOuter ? min + 4 : min + SW;
    const buildMax = isSouthOuter ? max - 4 : max - SW;
    zBlocks.push({ min, max, buildMin, buildMax, row: j, outer: isNorthOuter || isSouthOuter });
  }

  // Project billboard exclusion boxes so skyscrapers NEVER clip angled billboards
  const billboardKeepouts = [
    { xMin: -25.5, xMax: -11.0, zMin: 19.0, zMax: 29.0 }, // Slot 0: Back Propagation
    { xMin: 10.5, xMax: 25.0, zMin: 2.0, zMax: 11.0 }, // Slot 1: Ray Tracing
    { xMin: -25.5, xMax: -11.0, zMin: -21.0, zMax: -11.0 }, // Slot 2: 1brc
    { xMin: 11.0, xMax: 25.5, zMin: -75.0, zMax: -65.0 }, // Slot 4: Tech Internships
  ];

  function overlapsRect(aMinX, aMaxX, aMinZ, aMaxZ, b) {
    return aMinX < b.xMax && aMaxX > b.xMin && aMinZ < b.zMax && aMaxZ > b.zMin;
  }

  function isClearOfBillboards(xMin, xMax, zMin, zMax) {
    for (let i = 0; i < billboardKeepouts.length; i += 1) {
      if (overlapsRect(xMin, xMax, zMin, zMax, billboardKeepouts[i])) {
        return false;
      }
    }
    return true;
  }

  // --------------------------------------------------------------------------
  // 2. MULTI-TIER SKYSCRAPER HELPER
  // --------------------------------------------------------------------------
  /**
   * Emits a detailed multi-tier skyscraper (podium + 1–2 stepped shafts + mechanical
   * rooftop penthouse + neon crown trim + optional rooftop spire & vertical neon sign).
   */
  function addSkyscraper({
    cx,
    cz,
    w,
    d,
    height,
    variant,
    accentHex,
    boulevardFacing = 0, // -1 = faces east (+X, west side of blvd), +1 = faces west (-X, east side of blvd), 0 = none
    addSign = false,
  }) {
    const podiumH = Math.min(5.5 + rng() * 3.5, height * 0.28);
    const podiumCol = PODIUM_COLORS[Math.floor(rng() * PODIUM_COLORS.length)];

    // Stepped ground podium base
    podiumBucket.push(cx, WORLD.SIDEWALK_Y + podiumH * 0.5, cz, w, podiumH, d, 0, 0, 0, podiumCol);

    // Lower/main tower shaft
    const hasUpperTier = height > 34 && w >= 10 && d >= 10;
    const lowerH = hasUpperTier ? height * (0.56 + rng() * 0.12) : height - podiumH;
    const lowerW = w * 0.92;
    const lowerD = d * 0.92;
    const lowerY0 = WORLD.SIDEWALK_Y + podiumH;

    facadeBuckets[variant].push(
      cx,
      lowerY0 + lowerH * 0.5,
      cz,
      lowerW,
      lowerH,
      lowerD,
      0,
      0,
      0,
      0xffffff
    );

    // Roof parapet cap above lower tier
    const capY = lowerY0 + lowerH;
    podiumBucket.push(cx, capY + 0.45, cz, lowerW + 0.35, 0.9, lowerD + 0.35, 0, 0, 0, 0x141926);

    let crownY = capY + 0.9;
    let crownW = lowerW;
    let crownD = lowerD;

    if (hasUpperTier) {
      const upperH = Math.max(12, height - podiumH - lowerH);
      const upperW = lowerW * (0.68 + rng() * 0.12);
      const upperD = lowerD * (0.68 + rng() * 0.12);
      const upperVariant = (variant + (rng() < 0.45 ? 1 : 0)) % 4;

      facadeBuckets[upperVariant].push(
        cx,
        crownY + upperH * 0.5,
        cz,
        upperW,
        upperH,
        upperD,
        0,
        0,
        0,
        0xffffff
      );

      crownY += upperH;
      crownW = upperW;
      crownD = upperD;

      // Upper parapet slab
      podiumBucket.push(cx, crownY + 0.4, cz, crownW + 0.3, 0.8, crownD + 0.3, 0, 0, 0, 0x161c2a);
      crownY += 0.8;

      // Mid-setback glowing neon ring accent
      neonBucket.push(cx, capY + 0.85, cz + lowerD * 0.5 + 0.08, lowerW * 0.88, 0.28, 0.16, 0, 0, 0, accentHex);
      neonBucket.push(cx, capY + 0.85, cz - lowerD * 0.5 - 0.08, lowerW * 0.88, 0.28, 0.16, 0, 0, 0, accentHex);
    }

    // Glowing neon crown bars framing the skyscraper roofline
    const crownThick = 0.32;
    neonBucket.push(cx, crownY + 0.22, cz + crownD * 0.5 + 0.08, crownW + 0.2, crownThick, 0.2, 0, 0, 0, accentHex);
    neonBucket.push(cx, crownY + 0.22, cz - crownD * 0.5 - 0.08, crownW + 0.2, crownThick, 0.2, 0, 0, 0, accentHex);
    neonBucket.push(cx + crownW * 0.5 + 0.08, crownY + 0.22, cz, 0.2, crownThick, crownD + 0.2, 0, 0, 0, accentHex);
    neonBucket.push(cx - crownW * 0.5 - 0.08, crownY + 0.22, cz, 0.2, crownThick, crownD + 0.2, 0, 0, 0, accentHex);

    // Rooftop mechanical penthouse + broadcast antenna spire on hero/tall towers
    if (height > 26) {
      const pentW = crownW * (0.42 + rng() * 0.2);
      const pentD = crownD * (0.42 + rng() * 0.2);
      const pentH = 2.6 + rng() * 3.8;
      podiumBucket.push(cx, crownY + pentH * 0.5, cz, pentW, pentH, pentD, 0, 0, 0, 0x121722);

      if (height > 44 || rng() < 0.45) {
        const spireH = 8 + rng() * 14;
        const spireBaseY = crownY + pentH;
        steelBucket.push(cx, spireBaseY + spireH * 0.5, cz, 0.28, spireH, 0.28, 0, 0, 0, 0x3b4559);
        // Crimson aviation warning beacon at spire tip
        neonBucket.push(cx, spireBaseY + spireH + 0.35, cz, 0.45, 0.45, 0.45, 0, 0, 0, 0xff1944);
      }
    }

    // Boulevard-facing vertical neon corner light blade & cyberpunk signage
    if (boulevardFacing !== 0) {
      const faceX = cx + (boulevardFacing < 0 ? lowerW * 0.5 + 0.14 : -lowerW * 0.5 - 0.14);
      const bladeH = Math.min(lowerH * 0.72, 24);
      const bladeY = lowerY0 + lowerH * 0.52;
      neonBucket.push(faceX, bladeY, cz + lowerD * 0.46, 0.22, bladeH, 0.22, 0, 0, 0, accentHex);

      if (addSign && lowerH > 16) {
        const signW = 2.7 + rng() * 0.8;
        const signH = signW * 2.0;
        const signY = lowerY0 + Math.min(lowerH * 0.55, 16.5);
        const outDir = boulevardFacing < 0 ? 1 : -1;
        // Projecting blade sign perpendicular to boulevard wall (readable driving north!)
        const signX = cx + outDir * (lowerW * 0.5 + signW * 0.5 + 0.65);
        if (isClearOfBillboards(signX - 2.2, signX + 2.2, cz - 2.5, cz + 2.5)) {
          const signIdx = Math.floor(rng() * verticalSignBuckets.length);
          verticalSignBuckets[signIdx].push(signX, signY, cz, signW, signH, 1, 0, 0, 0, 0xffffff);
          // Steel mounting brackets connecting blade sign to tower wall
          steelBucket.push(
            cx + outDir * (lowerW * 0.5 + 0.55),
            signY + signH * 0.34,
            cz,
            1.2,
            0.22,
            0.22,
            0,
            0,
            0,
            0x2d3546
          );
          steelBucket.push(
            cx + outDir * (lowerW * 0.5 + 0.55),
            signY - signH * 0.34,
            cz,
            1.2,
            0.22,
            0.22,
            0,
            0,
            0,
            0x2d3546
          );
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // 3. POPULATE ALL 6x6 CITY BLOCKS, SIDEWALKS, CURB NEON & COLLIDERS
  // --------------------------------------------------------------------------
  const EDEN_FALLS_COL = 3; // Inner-East: x in [11, 57]
  const EDEN_FALLS_ROW = 2; // North-Center: z in [-40, -8]

  for (let col = 0; col < xBlocks.length; col += 1) {
    const xb = xBlocks[col];
    for (let row = 0; row < zBlocks.length; row += 1) {
      const zb = zBlocks[row];

      const blockW = xb.max - xb.min;
      const blockD = zb.max - zb.min;
      const blockCX = (xb.min + xb.max) * 0.5;
      const blockCZ = (zb.min + zb.max) * 0.5;

      // Raised concrete sidewalk slab filling the entire block between roads
      sidewalkBucket.push(
        blockCX,
        WORLD.SIDEWALK_Y * 0.5,
        blockCZ,
        blockW,
        WORLD.SIDEWALK_Y,
        blockD,
        0,
        0,
        0,
        0x202634
      );

      // Subtle sleek architectural curb accent trim along the main boulevard edges (cols 2 & 3)
      if (col === 2 || col === 3) {
        const curbX = col === 2 ? xb.max - 0.10 : xb.min + 0.10;
        const isEdenBlock = col === EDEN_FALLS_COL && row === EDEN_FALLS_ROW;
        const curbColor = isEdenBlock ? 0x146c68 : row % 2 === 0 ? 0x145866 : 0x625216;
        neonBucket.push(curbX, WORLD.SIDEWALK_Y - 0.005, blockCZ, 0.08, 0.045, blockD - 1.6, 0, 0, 0, curbColor);
      }

      // Skip building gen on outer thin X perimeter strips here (handled in perimeter pass below)
      if (xb.outer) {
        continue;
      }

      const isEdenFallsBlock = col === EDEN_FALLS_COL && row === EDEN_FALLS_ROW;

      if (isEdenFallsBlock) {
        // Reserve Eden Falls Cascade District collider (inset 2.2m from curbs so roads stay 100% open)
        colliders.push({
          xMin: xb.min + 2.5,
          xMax: xb.max - 2.2,
          zMin: zb.min + 2.2,
          zMax: zb.max - 2.2,
          yMax: 28,
          tag: "waterfall",
        });

        // Dramatic backdrop skyscrapers rising behind the upper basalt cliff terrace (x >= 44)
        addSkyscraper({
          cx: 48.5,
          cz: -29.5,
          w: 9.2,
          d: 11.5,
          height: 62,
          variant: 0,
          accentHex: 0x00f0ff,
        });
        addSkyscraper({
          cx: 48.5,
          cz: -16.8,
          w: 9.2,
          d: 10.8,
          height: 50,
          variant: 3,
          accentHex: 0x30e1cf,
        });
        continue;
      }

      // Clean single block collider per buildable city block (inset 2.2m from road curbs:
      // keeps streetlamps/trees/buildings protected while giving generous road + shoulder clearance)
      const colInset = 2.2;
      colliders.push({
        xMin: xb.min + colInset,
        xMax: xb.max - colInset,
        zMin: zb.min + colInset,
        zMax: zb.max - colInset,
        yMax: 90,
        tag: "building",
      });

      // Subdivide each interior block into 2x2 or 3x2 building plots for dense metropolis massing
      const buildW = xb.buildMax - xb.buildMin;
      const buildD = zb.buildMax - zb.buildMin;
      const subCols = buildW >= 36 ? 3 : 2;
      const subRows = buildD >= 24 ? 2 : 1;
      const cellW = buildW / subCols;
      const cellD = buildD / subRows;

      const isMainBlvdWest = col === 2;
      const isMainBlvdEast = col === 3;
      const isFarNorth = row === 0;

      for (let sx = 0; sx < subCols; sx += 1) {
        for (let sz = 0; sz < subRows; sz += 1) {
          const px0 = xb.buildMin + sx * cellW;
          const pz0 = zb.buildMin + sz * cellD;
          const gap = 1.2;
          let bw = cellW - gap * 2;
          let bd = cellD - gap * 2;
          let cx = px0 + cellW * 0.5;
          let cz = pz0 + cellD * 0.5;

          const xMin = cx - bw * 0.5;
          const xMax = cx + bw * 0.5;
          const zMin = cz - bd * 0.5;
          const zMax = cz + bd * 0.5;

          // Respect project billboard clearance zones without leaving empty holes
          if (!isClearOfBillboards(xMin, xMax, zMin, zMax)) {
            if (isMainBlvdWest && sx === subCols - 1) {
              // Shift host tower slightly west so billboard mounts cleanly in front of it
              cx -= 5.8;
              bw = Math.max(8.5, bw - 2.0);
            } else if (isMainBlvdEast && sx === 0) {
              // Shift host tower slightly east
              cx += 5.8;
              bw = Math.max(8.5, bw - 2.0);
            } else {
              continue;
            }
          }

          // Height drama profile: tall iconic canyon walls flanking the boulevard,
          // soaring mega-spires at far north vanishing point (Z = -108..-140), rich skyline variation
          const touchesBlvd =
            (isMainBlvdWest && sx === subCols - 1) || (isMainBlvdEast && sx === 0);
          let baseHeight;
          if (isFarNorth && (col === 2 || col === 3)) {
            baseHeight = 68 + rng() * 52; // Hero north skyline towers (68..120m!)
          } else if (touchesBlvd) {
            baseHeight = 36 + rng() * 44; // Dramatic boulevard canyon walls (36..80m)
          } else if (col === 1 || col === 4) {
            baseHeight = 24 + rng() * 48; // Mid-city towers
          } else {
            baseHeight = 28 + rng() * 38;
          }

          // Slight organic setback variation
          bw *= 0.88 + rng() * 0.1;
          bd *= 0.88 + rng() * 0.1;

          const variant = (col * 3 + row * 2 + sx + sz + Math.floor(rng() * 2)) % 4;
          const accentHex = NEON_PALETTE[(col + row * 2 + sx + sz) % NEON_PALETTE.length];
          const blvdFacing = isMainBlvdWest && sx === subCols - 1 ? -1 : isMainBlvdEast && sx === 0 ? 1 : 0;

          addSkyscraper({
            cx,
            cz,
            w: bw,
            d: bd,
            height: baseHeight,
            variant,
            accentHex,
            boulevardFacing: blvdFacing,
            addSign: touchesBlvd && rng() < 0.88,
          });
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // 4. OUTER PERIMETER SKYLINE TOWERS & VANISHING-POINT NORTH CITADEL
  //    (Placed strictly outside the ±138m drivable grid so ZERO roads are blocked!)
  // --------------------------------------------------------------------------
  // Perimeter collision guardrails keeping player safely inside the 288m open world
  colliders.push(
    { xMin: -152, xMax: -137.5, zMin: -148, zMax: 148, yMax: 24, tag: "barrier" },
    { xMin: 137.5, xMax: 152, zMin: -148, zMax: 148, yMax: 24, tag: "barrier" },
    { xMin: -148, xMax: 148, zMin: -152, zMax: -138.0, yMax: 24, tag: "barrier" },
    { xMin: -148, xMax: 148, zMin: 138.0, zMax: 152, yMax: 24, tag: "barrier" }
  );

  // Iconic Far-North Vanishing-Point Arcology Citadel (Z = -156, strictly north of -144 grid!)
  addSkyscraper({
    cx: 0,
    cz: -158,
    w: 28,
    d: 22,
    height: 136,
    variant: 3,
    accentHex: 0x00f0ff,
  });
  addSkyscraper({
    cx: -26,
    cz: -156,
    w: 18,
    d: 18,
    height: 104,
    variant: 0,
    accentHex: 0xfcee09,
  });
  addSkyscraper({
    cx: 26,
    cz: -156,
    w: 18,
    d: 18,
    height: 108,
    variant: 1,
    accentHex: 0xff2a85,
  });

  // West & East outer rim silhouette towers (behind X = ±140)
  for (let z = -126; z <= 126; z += 36) {
    addSkyscraper({
      cx: -149,
      cz: z,
      w: 16,
      d: 22,
      height: 44 + rng() * 44,
      variant: Math.floor(rng() * 4),
      accentHex: NEON_PALETTE[Math.floor(rng() * NEON_PALETTE.length)],
    });
    addSkyscraper({
      cx: 149,
      cz: z,
      w: 16,
      d: 22,
      height: 44 + rng() * 44,
      variant: Math.floor(rng() * 4),
      accentHex: NEON_PALETTE[Math.floor(rng() * NEON_PALETTE.length)],
    });
  }

  // --------------------------------------------------------------------------
  // 5. OVERHANGING CYBERPUNK STREETLAMPS & TRAFFIC-LIGHT GANTRIES
  // --------------------------------------------------------------------------
  // Main boulevard streetlamps along X = ±13.2 (safely behind curb, head overhanging ±10.4)
  for (let z = -124; z <= 124; z += 16) {
    // Skip horizontal road intersections ([-104,-88], [-56,-40], [-8,8], [40,56], [88,104])
    const inCrossStreet = hRoads.some((rz) => Math.abs(z - rz) < H_HALF + 2.5);
    if (inCrossStreet) continue;

    for (const side of [-1, 1]) {
      const poleX = side * 13.2;
      const poleH = 6.8;
      // Vertical tapered steel pole
      steelBucket.push(poleX, WORLD.SIDEWALK_Y + poleH * 0.5, z, 0.24, poleH, 0.24, 0, 0, 0, 0x262e3f);
      // Angled cantilever overhang arm reaching out over the boulevard
      const armX = side * 11.75;
      steelBucket.push(armX, WORLD.SIDEWALK_Y + poleH + 0.15, z, 3.1, 0.18, 0.2, 0, 0, side * 0.12, 0x2f384c);
      // Glowing overhanging LED luminaire bar (warm amber & crisp cyan alternating)
      const isEdenNear = side === 1 && z >= -36 && z <= -10;
      const lampCol = isEdenNear ? 0x4dfcff : z % 32 === 0 ? 0x70f4ff : 0xffc470;
      neonBucket.push(side * 10.45, WORLD.SIDEWALK_Y + poleH + 0.18, z, 1.35, 0.14, 0.34, 0, 0, 0, lampCol);
    }
  }

  // Secondary avenue streetlamps along X = ±64
  for (const roadX of [-64, 64]) {
    for (let z = -76; z <= 76; z += 24) {
      if (hRoads.some((rz) => Math.abs(z - rz) < H_HALF + 3)) continue;
      for (const side of [-1, 1]) {
        const poleX = roadX + side * 9.0;
        steelBucket.push(poleX, WORLD.SIDEWALK_Y + 3.1, z, 0.2, 6.2, 0.2, 0, 0, 0, 0x252d3c);
        steelBucket.push(roadX + side * 7.8, WORLD.SIDEWALK_Y + 6.25, z, 2.4, 0.15, 0.18, 0, 0, 0, 0x2e3748);
        neonBucket.push(roadX + side * 6.8, WORLD.SIDEWALK_Y + 6.18, z, 1.0, 0.12, 0.28, 0, 0, 0, 0xffbe66);
      }
    }
  }

  // Overhead Traffic-Light Gantries at main boulevard intersections (Z = -48, 0, 48)
  const gantryIntersections = [-48, 0, 48];
  for (let gi = 0; gi < gantryIntersections.length; gi += 1) {
    const iz = gantryIntersections[gi];
    const gantryZ = iz + 9.2; // Just south of crosswalk so northbound driver sees gantry cleanly
    const gantryY = 6.9;

    // Twin steel support columns on sidewalk corners (X = ±12.8)
    steelBucket.push(-12.8, WORLD.SIDEWALK_Y + gantryY * 0.5, gantryZ, 0.42, gantryY, 0.42, 0, 0, 0, 0x232a3a);
    steelBucket.push(12.8, WORLD.SIDEWALK_Y + gantryY * 0.5, gantryZ, 0.42, gantryY, 0.42, 0, 0, 0, 0x232a3a);
    // Overhead truss crossbeam spanning X = [-12.8, +12.8]
    steelBucket.push(0, gantryY + 0.2, gantryZ, 26.2, 0.45, 0.42, 0, 0, 0, 0x2c3447);
    steelBucket.push(0, gantryY + 0.85, gantryZ, 26.2, 0.22, 0.36, 0, 0, 0, 0x242b3b);

    // 3 hanging signal housings across the boulevard lanes
    const laneXs = [-5.4, 0, 5.4];
    for (let li = 0; li < laneXs.length; li += 1) {
      const lx = laneXs[li];
      // Dark housing box
      podiumBucket.push(lx, gantryY - 0.55, gantryZ + 0.15, 0.52, 1.32, 0.38, 0, 0, 0, 0x10131c);
      // Red / Amber / Green signal pods facing south (+Z)
      trafficSignalSpecs.push(
        { x: lx, y: gantryY - 0.18, z: gantryZ + 0.38, axis: "ns", phaseOffset: gi * 4.5, bulb: "r" },
        { x: lx, y: gantryY - 0.55, z: gantryZ + 0.38, axis: "ns", phaseOffset: gi * 4.5, bulb: "a" },
        { x: lx, y: gantryY - 0.92, z: gantryZ + 0.38, axis: "ns", phaseOffset: gi * 4.5, bulb: "g" }
      );
    }

    // Mount iconic wide overhead highway sign on the Z = 0 gantry (SHUTO-09 EXPRESS)
    if (iz === 0) {
      overheadSignBuckets[1].push(0, gantryY + 1.85, gantryZ + 0.22, 7.6, 3.2, 1, 0, 0, 0, 0xffffff);
    }
  }

  // --------------------------------------------------------------------------
  // 6. ELEVATED NEON SKYBRIDGES SPANNING THE MAIN BOULEVARD
  // --------------------------------------------------------------------------
  const skybridges = [
    { z: -42, y: 12.6, height: 3.6, depth: 4.8, accent: 0x00ff66 }, // Sector 04 primary skybridge (carries Billboard #4!)
    { z: -84, y: 23.5, height: 3.8, depth: 5.2, accent: 0x00f0ff }, // Far-north upper canyon skybridge
    { z: 34, y: 19.2, height: 3.4, depth: 4.4, accent: 0xff2a85 }, // South framing skybridge
  ];

  for (let i = 0; i < skybridges.length; i += 1) {
    const sb = skybridges[i];
    const spanW = 34.0; // Anchors deeply into flanking towers at X = ±17
    // Bottom & top steel structural decks
    steelBucket.push(0, sb.y - sb.height * 0.5, sb.z, spanW, 0.72, sb.depth, 0, 0, 0, 0x1e2535);
    steelBucket.push(0, sb.y + sb.height * 0.5, sb.z, spanW, 0.62, sb.depth, 0, 0, 0, 0x1e2535);
    // Vertical diagonal truss ribs along south & north faces
    for (let rx = -14; rx <= 14; rx += 4) {
      steelBucket.push(rx, sb.y, sb.z + sb.depth * 0.5, 0.24, sb.height, 0.24, 0, 0, 0, 0x2c364b);
      steelBucket.push(rx, sb.y, sb.z - sb.depth * 0.5, 0.24, sb.height, 0.24, 0, 0, 0, 0x2c364b);
    }
    // Illuminated tinted glass pedestrian enclosure
    skybridgeGlassBucket.push(0, sb.y, sb.z, spanW - 1.0, sb.height - 0.7, sb.depth - 0.5, 0, 0, 0, sb.accent);
    // Glowing neon bottom & top edge light rails (casts vivid reflections onto wet boulevard!)
    neonBucket.push(0, sb.y - sb.height * 0.5 - 0.14, sb.z + sb.depth * 0.5 + 0.08, spanW - 2, 0.22, 0.18, 0, 0, 0, sb.accent);
    neonBucket.push(0, sb.y + sb.height * 0.5 + 0.14, sb.z + sb.depth * 0.5 + 0.08, spanW - 2, 0.22, 0.18, 0, 0, 0, sb.accent);
    neonBucket.push(0, sb.y - sb.height * 0.5 - 0.14, sb.z - sb.depth * 0.5 - 0.08, spanW - 2, 0.22, 0.18, 0, 0, 0, sb.accent);
  }

  // --------------------------------------------------------------------------
  // 7. 5 DIEGETIC 3D PORTFOLIO PROJECT BILLBOARDS (FROM WORLD.PROJECT_BILLBOARD_SLOTS)
  // --------------------------------------------------------------------------
  const projects = Array.isArray(projectsData?.projects) ? projectsData.projects : [];
  const billboardMeshes = [];
  const landmarks = [];

  for (let i = 0; i < WORLD.PROJECT_BILLBOARD_SLOTS.length; i += 1) {
    const slot = WORLD.PROJECT_BILLBOARD_SLOTS[i];
    const proj =
      projects.find(
        (p) =>
          p &&
          typeof p.title === "string" &&
          p.title.toLowerCase() === (slot.title || slot.name).toLowerCase()
      ) || projects[i];

    landmarks.push({
      id: slot.id,
      name: proj?.title || slot.name,
      title: proj?.title || slot.title || slot.name,
      x: slot.x,
      y: slot.y,
      z: slot.z,
      color: slot.color,
      url: proj?.url || slot.url,
    });

    const tex = texturePack.projectBillboards[i];
    const accentNum = parseInt(slot.color.replace("#", ""), 16);

    // Front glowing holographic billboard display surface (5 draw calls total)
    const panelGeo = new THREE.PlaneGeometry(slot.width, slot.height);
    geometriesToDispose.push(panelGeo);
    const panelMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x1c202a),
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.88,
      roughness: 0.34,
      metalness: 0.12,
      side: THREE.FrontSide,
    });
    injectWorldModeShader(panelMat, sharedUniforms, {
      gridScale: 0.85,
      wireframeStrength: 0.45,
      iridescentStrength: 0.45,
      interiorDim: 0.62,
    });
    materialsToDispose.push(panelMat);

    // Offset skybridge billboard slightly south of skybridge face so it never z-fights
    const faceZOffset = slot.mount === "skybridge" ? 2.68 : 0;
    const bx = slot.x;
    const by = slot.y;
    const bz = slot.z + faceZOffset;

    const panelMesh = new THREE.Mesh(panelGeo, panelMat);
    panelMesh.name = `project-billboard-${slot.id}`;
    panelMesh.position.set(bx, by, bz);
    panelMesh.rotation.y = slot.rotationY;
    panelMesh.userData = {
      baseY: by,
      phase: i * 1.35,
      slot,
    };
    group.add(panelMesh);
    billboardMeshes.push(panelMesh);

    // Instanced dark metallic housing back-plate + glowing top/bottom neon bezel bars
    const backOffsetX = -Math.sin(slot.rotationY) * 0.24;
    const backOffsetZ = -Math.cos(slot.rotationY) * 0.24;
    podiumBucket.push(
      bx + backOffsetX,
      by,
      bz + backOffsetZ,
      slot.width + 0.55,
      slot.height + 0.55,
      0.38,
      0,
      slot.rotationY,
      0,
      0x0e131e
    );
    neonBucket.push(
      bx + backOffsetX * 0.35,
      by + slot.height * 0.5 + 0.22,
      bz + backOffsetZ * 0.35,
      slot.width + 0.65,
      0.16,
      0.24,
      0,
      slot.rotationY,
      0,
      accentNum
    );
    neonBucket.push(
      bx + backOffsetX * 0.35,
      by - slot.height * 0.5 - 0.22,
      bz + backOffsetZ * 0.35,
      slot.width + 0.65,
      0.16,
      0.24,
      0,
      slot.rotationY,
      0,
      accentNum
    );

    // Structural mounting trusses connecting billboard to host tower or cantilever anchor
    if (slot.mount === "facade") {
      const dirToWall = slot.side === "left" ? -1 : 1;
      const strutMidX = bx + dirToWall * 4.5;
      steelBucket.push(strutMidX, by + 2.2, bz - 0.5, 9.0, 0.34, 0.34, 0, 0, 0, 0x262f42);
      steelBucket.push(strutMidX, by - 2.2, bz - 0.5, 9.0, 0.34, 0.34, 0, 0, 0, 0x262f42);
    } else if (slot.mount === "cantilever") {
      // Cantilever steel arm from SE corner tower (anchorX=18.8, anchorZ=13.5) to (17.2, 6)
      const dx = slot.anchorX - bx;
      const dz = slot.anchorZ - bz;
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      steelBucket.push(
        (bx + slot.anchorX) * 0.5,
        by + 2.1,
        (bz + slot.anchorZ) * 0.5,
        0.42,
        0.42,
        len,
        0,
        yaw,
        0,
        0x2a3347
      );
      steelBucket.push(
        (bx + slot.anchorX) * 0.5,
        by - 2.1,
        (bz + slot.anchorZ) * 0.5,
        0.42,
        0.42,
        len,
        0,
        yaw,
        0,
        0x2a3347
      );
      // Ground-anchored vertical steel mast at anchor corner
      steelBucket.push(slot.anchorX, by * 0.5 + 1.5, slot.anchorZ, 0.65, by + 3.0, 0.65, 0, 0, 0, 0x222938);
    }
  }

  // --------------------------------------------------------------------------
  // 8. EDEN FALLS CASCADE DISTRICT (WORLD.WATERFALL_ZONE: X in [16..44], Z in [-34..-6])
  // --------------------------------------------------------------------------
  // 8A. Towering Terraced Hexagonal Dark-Basalt Cliffside & Splash Basin Boulders
  const BASALT_SHADES = [0x151b24, 0x1a222d, 0x121820, 0x1f2835, 0x161f29];

  // Upper rear cliff massif rising 28..36m behind the angled waterfall face (Z = -34..-10)
  for (let iz = -34; iz <= -10; iz += 2.6) {
    const uApprox = Math.max(0, Math.min(1, (iz + 27.3) / 17.0));
    const distFromCenter = Math.abs(iz + 18.8);
    const cliffFaceX = 25.8 + uApprox * 4.4 + Math.pow(distFromCenter / 13.0, 2) * 2.2;

    // Main tall terraced basalt cliff columns
    for (let layer = 0; layer < 3; layer += 1) {
      const bx = cliffFaceX + layer * 3.2 + (rng() - 0.5) * 1.0;
      const bz = iz + (rng() - 0.5) * 0.9;
      const bh = 25.5 + layer * 3.4 + (1.0 - Math.min(distFromCenter / 15.0, 1.0)) * 5.2 + rng() * 3.2;
      const rad = 2.0 + rng() * 0.9;
      basaltBucket.push(
        bx,
        WORLD.SIDEWALK_Y + bh * 0.5,
        bz,
        rad,
        bh,
        rad,
        0,
        rng() * Math.PI,
        0,
        BASALT_SHADES[Math.floor(rng() * BASALT_SHADES.length)]
      );
    }
  }

  // Dramatic flanking canyon buttresses framing north (-29..-34) and south (-10.4..-12.2) sides
  // plus stepped wet basalt rock shelves behind the double-terraced waterfall plunge
  const buttressPts = [
    [21.8, -31.8, 16.5, 2.5],
    [24.2, -30.0, 24.5, 2.7],
    [19.5, -33.2, 8.8, 2.1],
    [24.4, -10.8, 16.0, 2.4],
    [27.4, -11.2, 23.5, 2.6],
    [21.6, -10.6, 7.6, 1.9],
    // Stepped wet basalt shelves supporting the upper & lower cascade kicks
    [24.4, -22.8, 18.8, 2.2],
    [25.6, -18.8, 18.4, 2.4],
    [26.8, -14.8, 18.8, 2.2],
    [23.2, -21.2, 8.6, 2.1],
    [24.6, -16.4, 8.4, 2.1],
  ];
  for (let i = 0; i < buttressPts.length; i += 1) {
    const [bx, bz, bh, rad] = buttressPts[i];
    basaltBucket.push(
      bx,
      WORLD.SIDEWALK_Y + bh * 0.5,
      bz,
      rad,
      bh,
      rad,
      0,
      i * 0.7,
      0,
      BASALT_SHADES[i % BASALT_SHADES.length]
    );
  }

  // Low stepped basalt rim stones bordering the turquoise splash pool edge
  for (let i = 0; i < 16; i += 1) {
    const t = i / 15;
    const bz = -27.8 + t * 17.2;
    const bx = 17.6 + t * 2.2 + Math.sin(t * Math.PI) * -0.9 + (rng() - 0.5) * 0.45;
    const bh = 0.65 + rng() * 0.85;
    const rad = 0.95 + rng() * 0.6;
    basaltBucket.push(
      bx,
      WORLD.SIDEWALK_Y + bh * 0.5,
      bz,
      rad,
      bh,
      rad,
      0,
      rng() * Math.PI,
      0,
      0x18212c
    );
  }

  // Glowing wide "EDEN FALLS // CASCADE DISTRICT" portal sign perched cleanly atop the cliff cornice
  overheadSignBuckets[0].push(26.2, 33.4, -18.8, 11.8, 4.6, 1, 0, -Math.PI * 0.5 + 0.24, 0, 0xffffff);
  steelBucket.push(27.2, 32.6, -22.6, 2.4, 0.35, 0.35, 0, 0, 0, 0x222c3c);
  steelBucket.push(28.0, 32.6, -15.0, 2.4, 0.35, 0.35, 0, 0, 0, 0x222c3c);

  // 8B. Animated GLSL Waterfall Curtain Mesh (1 draw call)
  const waterfallGeo = createWaterfallCurtainGeometry(THREE);
  geometriesToDispose.push(waterfallGeo);
  const waterfallMat = createWaterfallShaderMaterial(THREE, sharedUniforms);
  materialsToDispose.push(waterfallMat);
  const waterfallMesh = new THREE.Mesh(waterfallGeo, waterfallMat);
  waterfallMesh.name = "eden-falls-waterfall-curtain";
  group.add(waterfallMesh);

  // 8C. Animated Illuminated Turquoise Splash Pool Mesh (1 draw call)
  const poolGeo = new THREE.PlaneGeometry(10.8, 19.2);
  poolGeo.rotateX(-Math.PI * 0.5);
  geometriesToDispose.push(poolGeo);
  const poolMat = createSplashPoolShaderMaterial(THREE, sharedUniforms);
  materialsToDispose.push(poolMat);
  const poolMesh = new THREE.Mesh(poolGeo, poolMat);
  poolMesh.name = "eden-falls-splash-pool";
  poolMesh.position.set(21.6, WORLD.SIDEWALK_Y + 0.16, -18.8);
  poolMesh.rotation.y = 0.24;
  group.add(poolMesh);

  // 8D. Rising Mist & Spray Plume Billboards at Splash Pool Base (1 InstancedMesh)
  for (let i = 0; i < 28; i += 1) {
    const u = i / 27;
    const mz = -26.8 + u * 16.0 + (rng() - 0.5) * 1.0;
    const mx = 20.0 + u * 3.8 + (rng() - 0.5) * 2.6;
    const my = WORLD.SIDEWALK_Y + 0.9 + rng() * 2.1;
    const ms = 4.4 + rng() * 3.4;
    mistBucket.push(mx, my, mz, ms, ms * 0.85, 1, 0, 0, 0, 0xffffff);
  }

  // 8E. Refined Sculpted Multi-Tiered Dark-Emerald Trees flanking Eden Falls (sightline-clear!)
  const FOLIAGE_GREENS = [0x0f4d30, 0x16633d, 0x1c7849, 0x0d3f28, 0x24824f, 0x196c42];

  function addStylizedTree(tx, tz, scale) {
    const trunkH = (3.0 + rng() * 1.6) * scale;
    const leanX = (rng() - 0.5) * 0.1;
    const leanZ = (rng() - 0.5) * 0.1;
    treeTrunkBucket.push(
      tx,
      WORLD.SIDEWALK_Y + trunkH * 0.5,
      tz,
      scale * 0.92,
      trunkH,
      scale * 0.92,
      leanX,
      rng() * Math.PI,
      leanZ,
      0x29211c
    );

    // 5 graceful tapering horizontal cedar/bonsai cloud-canopy tiers (smooth organic silhouettes!)
    const crownBaseY = WORLD.SIDEWALK_Y + trunkH * 0.72;
    const tiers = [
      { ox: 0.0, oy: 0.45, oz: 0.0, rx: 1.78, ry: 0.52, rz: 1.72 },
      { ox: 0.55, oy: 0.98, oz: 0.35, rx: 1.48, ry: 0.46, rz: 1.42 },
      { ox: -0.52, oy: 1.38, oz: -0.32, rx: 1.34, ry: 0.44, rz: 1.28 },
      { ox: 0.2, oy: 1.85, oz: -0.15, rx: 1.08, ry: 0.40, rz: 1.05 },
      { ox: -0.05, oy: 2.28, oz: 0.08, rx: 0.74, ry: 0.34, rz: 0.72 },
    ];
    for (let p = 0; p < tiers.length; p += 1) {
      const pf = tiers[p];
      treeFoliageBucket.push(
        tx + pf.ox * scale,
        crownBaseY + pf.oy * scale,
        tz + pf.oz * scale,
        pf.rx * scale,
        pf.ry * scale,
        pf.rz * scale,
        (rng() - 0.5) * 0.16,
        rng() * Math.PI,
        (rng() - 0.5) * 0.16,
        FOLIAGE_GREENS[(p + Math.floor(rng() * FOLIAGE_GREENS.length)) % FOLIAGE_GREENS.length]
      );
    }

    // Subtle recessed tree-well uplight collar at base
    neonBucket.push(tx, WORLD.SIDEWALK_Y + 0.04, tz, 0.58 * scale, 0.05, 0.58 * scale, 0, 0, 0, 0x14523b);
  }

  // Position tall trees strictly FLANKING the south (Z=-10.6..-13.2) and north (Z=-27.2..-35.2)
  // edges of Eden Falls so the center boulevard sightline to the 31m waterfall stays 100% open!
  const edenTreeCoords = [
    // South flanking grove (frames the right foreground as you approach from south!)
    [15.8, -10.8, 1.18],
    [18.8, -10.6, 1.28],
    [16.2, -13.0, 0.96],
    [22.0, -10.8, 1.12],
    // North flanking grove (frames the far side of the cascade!)
    [15.8, -27.4, 1.24],
    [16.4, -30.8, 1.32],
    [15.9, -34.4, 1.14],
    [19.4, -29.2, 1.26],
    [19.6, -33.2, 1.34],
    [22.4, -32.4, 1.15],
    // Low manicured dark-emerald ground shrubs bordering the splash pool (never block sightline!)
    [15.6, -15.6, 0.62],
    [15.8, -18.8, 0.58],
    [15.6, -22.2, 0.62],
    [16.0, -25.0, 0.65],
    // Dramatic cliff-top hanging cedar clusters perched on the 25..31m basalt crown!
    [25.2, -29.4, 1.15],
    [29.4, -11.4, 1.12],
    [30.5, -24.2, 1.25],
    [32.2, -15.4, 1.2],
  ];
  for (let i = 0; i < edenTreeCoords.length; i += 1) {
    const [tx, tz, sc] = edenTreeCoords[i];
    if (sc >= 0.9) {
      if (tx > 24.5) {
        const ledgeY = tx > 29.8 ? 29.5 : 23.8;
        treeFoliageBucket.push(tx, ledgeY, tz, 2.3 * sc, 0.72 * sc, 2.3 * sc, 0, i, 0, FOLIAGE_GREENS[i % FOLIAGE_GREENS.length]);
        treeFoliageBucket.push(tx - 0.7, ledgeY + 0.65, tz + 0.5, 1.65 * sc, 0.55 * sc, 1.65 * sc, 0, i + 1, 0, FOLIAGE_GREENS[(i + 2) % FOLIAGE_GREENS.length]);
      } else {
        addStylizedTree(tx, tz, sc);
      }
    } else {
      // Low organic dark-emerald shrub clusters along curb/pool rim
      treeFoliageBucket.push(
        tx,
        WORLD.SIDEWALK_Y + 0.42,
        tz,
        1.45 * sc,
        0.58 * sc,
        1.55 * sc,
        0,
        i * 0.8,
        0,
        FOLIAGE_GREENS[i % FOLIAGE_GREENS.length]
      );
      treeFoliageBucket.push(
        tx + 0.45,
        WORLD.SIDEWALK_Y + 0.32,
        tz + 0.35,
        1.05 * sc,
        0.44 * sc,
        1.05 * sc,
        0,
        i * 1.1,
        0,
        FOLIAGE_GREENS[(i + 2) % FOLIAGE_GREENS.length]
      );
    }
  }

  // Curated roadside boulevard accent trees at key plaza corners (adds organic warmth down boulevard)
  const plazaTrees = [
    [-14.2, 13.5, 0.92],
    [-14.2, 34.5, 0.95],
    [14.2, 14.5, 0.9],
    [14.2, 34.0, 0.95],
    [-14.2, -35.0, 0.92],
    [14.2, -59.5, 0.95],
  ];
  for (let i = 0; i < plazaTrees.length; i += 1) {
    addStylizedTree(plazaTrees[i][0], plazaTrees[i][1], plazaTrees[i][2]);
  }

  // Local point lights illuminating Eden Falls waterfall, basalt cliffs, and glowing foliage (0 draw calls!)
  const waterfallLight = new THREE.PointLight(0x18f5ff, 30, 48, 1.2);
  waterfallLight.position.set(20.5, 11.5, -18.8);
  group.add(waterfallLight);

  const foliageLight = new THREE.PointLight(0xffbe68, 14, 24, 1.35);
  foliageLight.position.set(16.8, 3.6, -12.5);
  group.add(foliageLight);

  // --------------------------------------------------------------------------
  // 9. MATERIALIZE ALL INSTANCED MESHES (STRICTLY < 30 DRAW CALLS TOTAL!)
  // --------------------------------------------------------------------------

  // 9.1 — 4 Skyscraper Facade InstancedMeshes (4 draw calls)
  const towerGeo = createTowerShaftGeometry(THREE);
  geometriesToDispose.push(towerGeo);
  const facadeMaterials = [];

  for (let v = 0; v < 4; v += 1) {
    const mapTex = texturePack.facades[v];
    const emTex =
      texturePack.facadeEmissives && texturePack.facadeEmissives[v]
        ? texturePack.facadeEmissives[v]
        : mapTex;
    const roughTex =
      texturePack.facadeRoughness && texturePack.facadeRoughness[v]
        ? texturePack.facadeRoughness[v]
        : null;

    const mat = new THREE.MeshStandardMaterial({
      map: mapTex,
      emissiveMap: emTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 1.35,
      roughnessMap: roughTex,
      roughness: roughTex ? 1.0 : 0.45,
      metalness: v === 3 ? 0.55 : v === 0 ? 0.35 : 0.15,
    });
    injectWorldModeShader(mat, sharedUniforms, {
      gridScale: 0.72,
      interiorDim: 0.12,
    });
    materialsToDispose.push(mat);
    facadeMaterials.push(mat);

    const mesh = buildInstancedMesh(THREE, towerGeo, mat, facadeBuckets[v], {
      name: `skyscrapers-variant-${v}`,
    });
    group.add(mesh);
  }

  // Shared unit BoxGeometry for podiums, steel trusses, neon trims, sidewalks, skybridges
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  geometriesToDispose.push(unitBoxGeo);

  // 9.2 — Podiums & Mechanical Penthouses (1 draw call -> total 5)
  const podiumMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.74,
    metalness: 0.28,
  });
  injectWorldModeShader(podiumMat, sharedUniforms, { gridScale: 0.9 });
  materialsToDispose.push(podiumMat);
  group.add(
    buildInstancedMesh(THREE, unitBoxGeo, podiumMat, podiumBucket, {
      useColor: true,
      name: "city-podiums-penthouses",
    })
  );

  // 9.3 — Structural Steel Spires, Poles, Gantries, Trusses (1 draw call -> total 6)
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.36,
    metalness: 0.78,
  });
  injectWorldModeShader(steelMat, sharedUniforms, { gridScale: 1.1 });
  materialsToDispose.push(steelMat);
  group.add(
    buildInstancedMesh(THREE, unitBoxGeo, steelMat, steelBucket, {
      useColor: true,
      name: "city-structural-steel",
    })
  );

  // 9.4 — Glowing HDR Neon Crowns, Blades, Subtle Curbs & Streetlamp Heads (1 draw call -> total 7)
  const neonMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.42, 1.42, 1.42),
    toneMapped: false,
  });
  injectWorldModeShader(neonMat, sharedUniforms, {
    gridScale: 1.0,
    wireframeStrength: 0.42,
    iridescentStrength: 0.48,
  });
  materialsToDispose.push(neonMat);
  group.add(
    buildInstancedMesh(THREE, unitBoxGeo, neonMat, neonBucket, {
      useColor: true,
      name: "city-neon-accents",
    })
  );

  // 9.5 — Live Cycling Traffic Light Signal Pods (1 draw call -> total 8)
  const signalGeo = new THREE.SphereGeometry(0.14, 8, 6);
  geometriesToDispose.push(signalGeo);
  const signalMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.2, 2.2, 2.2),
    toneMapped: false,
  });
  materialsToDispose.push(signalMat);

  const signalBucket = createInstanceBucket();
  for (let i = 0; i < trafficSignalSpecs.length; i += 1) {
    const s = trafficSignalSpecs[i];
    signalBucket.push(s.x, s.y, s.z, 1, 1, 1, 0, 0, 0, 0x222222);
  }
  const trafficSignalMesh = buildInstancedMesh(THREE, signalGeo, signalMat, signalBucket, {
    useColor: true,
    name: "traffic-signal-pods",
  });
  group.add(trafficSignalMesh);

  // 9.6 — Raised Concrete Sidewalk Blocks (1 draw call -> total 9)
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughnessMap: texturePack.roadRoughness,
    bumpMap: texturePack.roadBump,
    bumpScale: 0.04,
    roughness: 0.72,
    metalness: 0.14,
  });
  injectWorldModeShader(sidewalkMat, sharedUniforms, { gridScale: 0.65 });
  materialsToDispose.push(sidewalkMat);
  group.add(
    buildInstancedMesh(THREE, unitBoxGeo, sidewalkMat, sidewalkBucket, {
      useColor: true,
      name: "city-sidewalks",
    })
  );

  // 9.7 — Elevated Neon Skybridge Glazed Walkways (1 draw call -> total 10)
  const skybridgeGlassMat = new THREE.MeshStandardMaterial({
    color: 0x162436,
    emissive: new THREE.Color(0x0d2838),
    emissiveIntensity: 0.9,
    roughness: 0.16,
    metalness: 0.52,
    transparent: true,
    opacity: 0.78,
  });
  injectWorldModeShader(skybridgeGlassMat, sharedUniforms, { gridScale: 0.85 });
  materialsToDispose.push(skybridgeGlassMat);
  group.add(
    buildInstancedMesh(THREE, unitBoxGeo, skybridgeGlassMat, skybridgeGlassBucket, {
      useColor: true,
      name: "skybridges-glass",
    })
  );

  // 9.8 — 5 Vertical Blade Signage InstancedMeshes (`signage[1..5]`) + 2 Wide Overhead (`signage[6..7]`)
  // (7 draw calls -> running total with 5 project billboards = 22)
  const unitPlaneGeo = new THREE.PlaneGeometry(1, 1);
  geometriesToDispose.push(unitPlaneGeo);
  const signageMaterials = [];

  for (let i = 0; i < verticalSignBuckets.length; i += 1) {
    const tex = texturePack.signage[i + 1] || texturePack.signage[0];
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: new THREE.Color(1.02, 1.02, 1.02),
      side: THREE.DoubleSide,
      toneMapped: true,
    });
    injectWorldModeShader(mat, sharedUniforms, {
      gridScale: 1.0,
      wireframeStrength: 0.45,
      iridescentStrength: 0.45,
      interiorDim: 0.52,
    });
    materialsToDispose.push(mat);
    signageMaterials.push(mat);

    group.add(
      buildInstancedMesh(THREE, unitPlaneGeo, mat, verticalSignBuckets[i], {
        name: `vertical-neon-sign-${i}`,
      })
    );
  }

  for (let i = 0; i < overheadSignBuckets.length; i += 1) {
    const tex = texturePack.signage[6 + i] || texturePack.signage[0];
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: new THREE.Color(0.9, 0.9, 0.9),
      side: THREE.DoubleSide,
      toneMapped: true,
    });
    injectWorldModeShader(mat, sharedUniforms, {
      gridScale: 0.9,
      wireframeStrength: 0.42,
      iridescentStrength: 0.42,
      interiorDim: 0.58,
    });
    materialsToDispose.push(mat);
    signageMaterials.push(mat);

    group.add(
      buildInstancedMesh(THREE, unitPlaneGeo, mat, overheadSignBuckets[i], {
        name: `overhead-neon-sign-${i}`,
      })
    );
  }

  // 9.9 — Eden Falls Hexagonal Dark-Basalt Cliffside (1 draw call -> total with waterfall+pool = 25)
  const basaltGeo = new THREE.CylinderGeometry(0.92, 1.0, 1, 6);
  geometriesToDispose.push(basaltGeo);
  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.44,
    metalness: 0.16,
    bumpMap: texturePack.roadBump,
    bumpScale: 0.12,
  });
  injectWorldModeShader(basaltMat, sharedUniforms, { gridScale: 0.8 });
  materialsToDispose.push(basaltMat);
  group.add(
    buildInstancedMesh(THREE, basaltGeo, basaltMat, basaltBucket, {
      useColor: true,
      name: "eden-falls-basalt-cliff",
    })
  );

  // 9.10 — Eden Falls Rising Mist Plumes (1 draw call -> total 26)
  const mistMat = createMistPlumeShaderMaterial(THREE, sharedUniforms);
  materialsToDispose.push(mistMat);
  group.add(
    buildInstancedMesh(THREE, unitPlaneGeo, mistMat, mistBucket, {
      name: "eden-falls-rising-mist",
    })
  );

  // 9.11 — Illuminated Roadside Trees: Trunks + Layered Foliage (2 draw calls -> total 28 < 30!)
  const trunkGeo = new THREE.CylinderGeometry(0.13, 0.24, 1, 6);
  geometriesToDispose.push(trunkGeo);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.05,
  });
  injectWorldModeShader(trunkMat, sharedUniforms, { gridScale: 1.2 });
  materialsToDispose.push(trunkMat);
  group.add(
    buildInstancedMesh(THREE, trunkGeo, trunkMat, treeTrunkBucket, {
      useColor: true,
      name: "eden-falls-tree-trunks",
    })
  );

  const foliageGeo = new THREE.SphereGeometry(1, 12, 9);
  geometriesToDispose.push(foliageGeo);
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0x072414),
    emissiveIntensity: 0.34,
    roughness: 0.74,
    metalness: 0.02,
    flatShading: false,
  });
  injectWorldModeShader(foliageMat, sharedUniforms, {
    gridScale: 1.15,
    wireframeStrength: 0.72,
    iridescentStrength: 0.35,
  });
  materialsToDispose.push(foliageMat);
  group.add(
    buildInstancedMesh(THREE, foliageGeo, foliageMat, treeFoliageBucket, {
      useColor: true,
      name: "eden-falls-tree-foliage",
    })
  );

  // --------------------------------------------------------------------------
  // 10. ANIMATION LOOP (`update`) & CLEANUP (`dispose`)
  // --------------------------------------------------------------------------
  const tmpColor = new THREE.Color();
  const targetPrimary = new THREE.Color();
  const targetSecondary = new THREE.Color();
  const sigRedOn = new THREE.Color(0xff1438);
  const sigAmberOn = new THREE.Color(0xffb800);
  const sigGreenOn = new THREE.Color(0x00ff78);
  const sigOff = new THREE.Color(0x141720);

  let lastSignalBucket = -1;

  /**
   * Per-frame animation for Eden Falls waterfall/fog sync, subtle holographic billboard
   * pulse, mode-reactive neon & uplight tinting, and intersection traffic signal cycles.
   *
   * @param {number} dt
   * @param {number} time
   * @param {import('./contracts.js').WorldModePreset} [modePreset]
   */
  function update(dt, time, modePreset) {
    const t = Number.isFinite(time) ? time : 0;

    // 1. Sync Eden Falls custom shader fog & local point-light atmosphere with modePreset
    if (modePreset) {
      if (modePreset.fogColor) {
        waterfallMat.uniforms.uFogColor.value.set(modePreset.fogColor);
        poolMat.uniforms.uFogColor.value.set(modePreset.fogColor);
      }
      if (Number.isFinite(modePreset.fogDensity)) {
        waterfallMat.uniforms.uFogDensity.value = modePreset.fogDensity;
        poolMat.uniforms.uFogDensity.value = modePreset.fogDensity;
      }

      targetPrimary.set(modePreset.accentPrimary || "#00f0ff");
      targetSecondary.set(modePreset.accentSecondary || "#ff2a85");

      // Shift Eden Falls lighting gracefully across modes
      if (modePreset.id === "phosphor") {
        waterfallLight.color.setHex(0x00ff77);
        foliageLight.color.setHex(0x00f0ff);
        foliageMat.emissive.setHex(0x043b20);
      } else if (modePreset.id === "legacy") {
        waterfallLight.color.setHSL((t * 0.08) % 1, 0.85, 0.58);
        foliageLight.color.setHSL((t * 0.08 + 0.35) % 1, 0.85, 0.58);
        foliageMat.emissive.setHex(0x182a38);
      } else if (modePreset.id === "nocturne") {
        waterfallLight.color.setHex(0x00f0ff);
        foliageLight.color.setHex(0x40ffd0);
        foliageMat.emissive.setHex(0x093424);
      } else {
        // voltage (NIGHT_CITY): glowing turquoise falls + warm amber foliage contrast
        waterfallLight.color.setHex(0x18f5ff);
        foliageLight.color.setHex(0xffbe68);
        foliageMat.emissive.setHex(0x0f321c);
      }

      // Subtle skybridge glass emissive tint follows active mode accent
      skybridgeGlassMat.emissive.lerp(targetPrimary, Math.min(1, (dt || 0.016) * 3.0));
      skybridgeGlassMat.emissiveIntensity = modePreset.id === "phosphor" ? 0.55 : 0.42;
    }

    // Subtle organic shimmer on Eden Falls waterfall light
    waterfallLight.intensity = 28 + Math.sin(t * 4.2) * 2.4 + Math.sin(t * 9.1) * 1.1;

    // 2. Gentle holographic shimmer & floating pulse on the 5 project billboards
    for (let i = 0; i < billboardMeshes.length; i += 1) {
      const bm = billboardMeshes[i];
      const phase = bm.userData.phase;
      bm.position.y = bm.userData.baseY + Math.sin(t * 1.45 + phase) * 0.07;
      bm.material.emissiveIntensity = 0.87 + 0.05 * Math.sin(t * 2.6 + phase);
    }

    // 3. Cycle traffic lights at main boulevard intersections (updates ~2x/sec, near-zero CPU cost)
    const cycleBucket = Math.floor(t * 2.0);
    if (cycleBucket !== lastSignalBucket && trafficSignalSpecs.length > 0) {
      lastSignalBucket = cycleBucket;
      for (let i = 0; i < trafficSignalSpecs.length; i += 1) {
        const s = trafficSignalSpecs[i];
        const phase = (t + s.phaseOffset) % 14.0;
        let lit = false;
        if (s.bulb === "g") lit = phase < 7.0;
        else if (s.bulb === "a") lit = phase >= 7.0 && phase < 9.0;
        else lit = phase >= 9.0;

        if (!lit) {
          tmpColor.copy(sigOff);
        } else if (s.bulb === "r") {
          tmpColor.copy(sigRedOn);
        } else if (s.bulb === "a") {
          tmpColor.copy(sigAmberOn);
        } else {
          tmpColor.copy(sigGreenOn);
        }
        trafficSignalMesh.setColorAt(i, tmpColor);
      }
      if (trafficSignalMesh.instanceColor) {
        trafficSignalMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  function dispose() {
    for (let i = 0; i < geometriesToDispose.length; i += 1) {
      geometriesToDispose[i].dispose();
    }
    for (let i = 0; i < materialsToDispose.length; i += 1) {
      materialsToDispose[i].dispose();
    }
  }

  return {
    group,
    colliders,
    districts: WORLD.DISTRICTS,
    landmarks,
    waterfallZone: WORLD.WATERFALL_ZONE,
    update,
    dispose,
  };
}
