/**
 * @fileoverview 288m x 288m 6x6 SHUTO / EDENFALL cyberpunk metropolis (AAA Realism Pass).
 * Builds ~160+ architecturally varied skyscrapers (curtain-wall glass, precast concrete,
 * Tokyo residential, and cylindrical glass high-rises), warm street-level commercial
 * shopfronts, an iconic 140m north vanishing-point Tokyo broadcast spire, realistic wet
 * concrete sidewalks with beveled curbs & dark steel pedestrian bollards, overhanging
 * streetlamps with volumetric radial light halos, live cycling traffic-light gantries,
 * sleek steel-and-glass skybridges, 5 architectural LED project billboards, botanical
 * alpha-cutout leafy trees, and the misty, mossy-cliff Eden Falls Cascade District —
 * all under 35 total draw calls with full 4-mode shader & 3D lidar scan-wave support.
 */

import projectsData from "../data/projects.json";
import {
  WORLD,
  getBoulevardCenterX,
  getBoulevardSlope,
  getVerticalRoadHalfWidth,
  injectWorldModeShader,
} from "./contracts.js";
import { createInteriorMappingPack } from "./interior-mapping.js";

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
// CUSTOM ARCHITECTURAL, BOTANICAL & WATERFALL GEOMETRY BUILDERS
// ============================================================================

/**
 * Unit 1x1x1 BoxGeometry with roof/floor (+Y/-Y) UVs collapsed to a dark structural
 * corner pixel so skyscraper rooftops never display illuminated office windows.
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
 * Unit height/diameter cylindrical tower shaft with roof/floor UVs collapsed and
 * crisp cylindrical wraparound UVs for smooth twilight glass specular highlights.
 */
function createCylindricalTowerGeometry(THREE) {
  const geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 20, 1, false);
  const uv = geo.attributes.uv;
  const nrm = geo.attributes.normal;
  for (let i = 0; i < nrm.count; i += 1) {
    if (Math.abs(nrm.getY(i)) > 0.5) {
      uv.setXY(i, 0.01, 0.01);
    } else {
      uv.setX(i, uv.getX(i) * 2.0);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Tapered Brutalist Arcology Ziggurat (Tyrell/Arasaka-style sloped megastructure).
 * Unit height, bottom span ~1x1, top span ~0.66x0.66 with roof UVs collapsed.
 */
function createZigguratTowerGeometry(THREE) {
  const radBottom = Math.SQRT1_2; // 4-sided cylinder rotated 45deg -> 1.0 x 1.0 square base
  const radTop = radBottom * 0.66;
  const geo = new THREE.CylinderGeometry(radTop, radBottom, 1, 4, 1, false);
  geo.rotateY(Math.PI * 0.25);
  const uv = geo.attributes.uv;
  const nrm = geo.attributes.normal;
  for (let i = 0; i < nrm.count; i += 1) {
    if (Math.abs(nrm.getY(i)) > 0.72) {
      uv.setXY(i, 0.01, 0.01);
    } else {
      uv.setX(i, uv.getX(i) * 4.0);
    }
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Chamfered Octagonal Glass Spire with dramatic diagonal slanted crown roofline.
 */
function createOctagonalSpireGeometry(THREE) {
  const geo = new THREE.CylinderGeometry(0.47, 0.54, 1, 8, 1, false);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const nrm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    if (y > 0.35) {
      const x = pos.getX(i);
      pos.setY(i, y + x * 0.22);
    }
    if (Math.abs(nrm.getY(i)) > 0.6) {
      uv.setXY(i, 0.01, 0.01);
    } else {
      uv.setX(i, uv.getX(i) * 2.0);
    }
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Concave parabolic rooftop satellite dish built via LatheGeometry.
 */
function createSatelliteDishGeometry(THREE) {
  const pts = [
    new THREE.Vector2(0.02, 0.0),
    new THREE.Vector2(0.35, 0.05),
    new THREE.Vector2(0.68, 0.18),
    new THREE.Vector2(0.95, 0.38),
    new THREE.Vector2(1.0, 0.44),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Unit vending machine cabinet where +Z face displays the illuminated drink front
 * and all other faces map to the dark brushed-metal cabinet corner.
 */
function createVendingMachineGeometry(THREE) {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const uv = geo.attributes.uv;
  const nrm = geo.attributes.normal;
  for (let i = 0; i < nrm.count; i += 1) {
    if (nrm.getZ(i) < 0.5) {
      uv.setXY(i, 0.02, 0.02);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Builds a single merged BufferGeometry containing ~84 sagging parabolic catenary
 * overhead power & fiber-optic cables criss-crossing the boulevard, streetlamp masts,
 * and cross-street alleys strictly above y = 6.8m (zero road/traffic clearance issues).
 */
function createOverheadCableWebGeometry(THREE, rng) {
  const positions = [];
  const normals = [];
  const indices = [];
  let vertOffset = 0;

  function appendCatenary(ax, ay, az, bx, by, bz, sag, radius) {
    const segs = 10;
    const sides = 3;
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const horizLen = Math.hypot(dx, dz) || 1;
    // Perpendicular horizontal basis vector for thin 3-sided wire extrusion
    const px = -dz / horizLen;
    const pz = dx / horizLen;

    for (let s = 0; s <= segs; s += 1) {
      const t = s / segs;
      const sagDrop = 4.0 * sag * t * (1.0 - t);
      const cx = ax + dx * t;
      const cy = ay + dy * t - sagDrop;
      const cz = az + dz * t;

      for (let k = 0; k < sides; k += 1) {
        const ang = (k / sides) * Math.PI * 2;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const nx = px * ca;
        const ny = sa;
        const nz = pz * ca;
        positions.push(cx + nx * radius, cy + ny * radius, cz + nz * radius);
        normals.push(nx, ny, nz);
      }
    }

    for (let s = 0; s < segs; s += 1) {
      const r0 = vertOffset + s * sides;
      const r1 = r0 + sides;
      for (let k = 0; k < sides; k += 1) {
        const kn = (k + 1) % sides;
        indices.push(r0 + k, r1 + k, r0 + kn);
        indices.push(r0 + kn, r1 + k, r1 + kn);
      }
    }
    vertOffset += (segs + 1) * sides;
  }

  // 1. Messy multi-strand overhead bundles spanning across the curved main boulevard
  //    Chosen Z zones avoid skybridges (-42, -84, 34) and project billboards (24, 6, -16, -42, -70)
  const boulevardSpans = [
    { zA: 58, zB: 62, y: 11.4, count: 4 },
    { zA: 41, zB: 45, y: 13.8, count: 3 },
    { zA: 15, zB: 19, y: 12.2, count: 4 },
    { zA: -5, zB: -1, y: 14.5, count: 3 },
    { zA: -28, zB: -33, y: 15.8, count: 3 },
    { zA: -57, zB: -62, y: 12.4, count: 4 },
    { zA: -76, zB: -79, y: 14.2, count: 3 },
    { zA: -98, zB: -103, y: 13.5, count: 3 },
  ];

  for (let i = 0; i < boulevardSpans.length; i += 1) {
    const sp = boulevardSpans[i];
    for (let c = 0; c < sp.count; c += 1) {
      const yOff = (c - sp.count * 0.5) * 0.55 + (rng() - 0.5) * 0.4;
      const zOffA = (rng() - 0.5) * 3.0;
      const zOffB = (rng() - 0.5) * 4.5;
      const za = sp.zA + zOffA;
      const zb = sp.zB + zOffB;
      const sag = 1.1 + rng() * 1.65;
      const radius = 0.036 + rng() * 0.026;
      appendCatenary(
        getBoulevardCenterX(za) - 15.4,
        sp.y + yOff,
        za,
        getBoulevardCenterX(zb) + 15.4,
        sp.y + yOff + (rng() - 0.5) * 1.4,
        zb,
        sag,
        radius
      );
    }
  }

  // 2. Dense sidewalk utility drops & longitudinal power lines linking streetlamp masts to shopfronts
  const sidewalkZones = [
    { z0: 14, z1: 36 },
    { z0: -36, z1: -12 },
    { z0: -82, z1: -60 },
    { z0: 60, z1: 82 },
  ];
  for (let i = 0; i < sidewalkZones.length; i += 1) {
    const zone = sidewalkZones[i];
    for (const side of [-1, 1]) {
      // Keep Eden Falls waterfall plaza front open (side===1, z in [-36..-12])
      if (side === 1 && zone.z0 === -36) continue;
      // 3 longitudinal sagging power lines along the curved sidewalk eaves
      for (let strand = 0; strand < 3; strand += 1) {
        const yBase = 7.4 + strand * 0.55;
        appendCatenary(
          getBoulevardCenterX(zone.z0) + side * 13.1,
          yBase,
          zone.z0,
          getBoulevardCenterX(zone.z1) + side * 14.9,
          yBase + 0.5 + (rng() - 0.5) * 0.6,
          zone.z1,
          0.7 + rng() * 0.85,
          0.032 + rng() * 0.018
        );
      }
      // Diagonal drop wires connecting streetlamp top (blvdX+13.0, 7.1) to building facade
      for (let z = zone.z0 + 4; z <= zone.z1 - 4; z += 11) {
        const zEnd = z + (rng() - 0.5) * 5.0;
        appendCatenary(
          getBoulevardCenterX(z) + side * 13.0,
          7.1,
          z,
          getBoulevardCenterX(zEnd) + side * 15.5,
          8.4 + rng() * 1.5,
          zEnd,
          0.35 + rng() * 0.4,
          0.03
        );
      }
    }
  }

  // 3. Cross-street & side-alley diagonal wire webs at Z = -48, 0, +48 (west & east approaches)
  for (const rz of [-48, 0, 48]) {
    for (const side of [-1, 1]) {
      const xStart = side * 19;
      const xEnd = side * 46;
      for (let k = 0; k < 3; k += 1) {
        const y = 9.2 + k * 1.4 + rng() * 1.2;
        appendCatenary(
          xStart + rng() * 4,
          y,
          rz - 9.5,
          xEnd - rng() * 4,
          y + (rng() - 0.5) * 1.6,
          rz + 9.5,
          0.9 + rng() * 1.1,
          0.038 + rng() * 0.02
        );
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Sculpted natural craggy rock chunk (`DodecahedronGeometry(1, 1)` deterministically
 * perturbed in vertex space) for realistic stepped mossy dark-basalt waterfall cliffs.
 */
function createNaturalRockGeometry(THREE) {
  const geo = new THREE.DodecahedronGeometry(1, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const crag =
      1.0 +
      0.16 * Math.sin(x * 3.7 + y * 2.3) +
      0.12 * Math.cos(z * 4.1 - y * 3.1) +
      0.08 * Math.sin((x + z) * 5.2);
    // Slightly flatten top terraces to create natural basalt rock ledges
    const terraceY = y > 0.45 ? y * 0.86 : y;
    pos.setXYZ(i, x * crag, terraceY * (0.94 + crag * 0.08), z * crag);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Botanical foliage branch card with upward-biased hemisphere vertex normals so
 * intersecting `DoubleSide` alpha-cutout leaf cards catch soft twilight sky light
 * organically without harsh flat-card lighting seams.
 */
function createFoliageCardGeometry(THREE) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const nrm = geo.attributes.normal;
  const pos = geo.attributes.position;
  for (let i = 0; i < nrm.count; i += 1) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const nx = px * 0.35;
    const ny = 0.78 + py * 0.22;
    const nz = 0.52;
    const invLen = 1 / Math.hypot(nx, ny, nz);
    nrm.setXYZ(i, nx * invLen, ny * invLen, nz * invLen);
  }
  nrm.needsUpdate = true;
  return geo;
}

/**
 * Builds the broad curved, double-terraced waterfall curtain facing southwest toward
 * the oncoming main boulevard inside `WORLD.WATERFALL_ZONE`.
 */
function createWaterfallCurtainGeometry(THREE) {
  const segW = 36;
  const segH = 42;
  const widthZ = 17.4;
  const zCenter = -18.8;
  const yBottom = 0.34;
  const yTop = 30.8;

  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= segH; iy += 1) {
    const v = iy / segH;
    const y = yBottom + v * (yTop - yBottom);
    const fallT = 1.0 - v;

    // Parabolic gravity throw + two natural rock terrace ledges creating foaming steps
    const upperLedge = Math.exp(-Math.pow((v - 0.62) / 0.065, 2)) * 0.82;
    const lowerLedge = Math.exp(-Math.pow((v - 0.28) / 0.065, 2)) * 0.68;
    const fallOffsetX = -4.3 * Math.pow(fallT, 1.26) - upperLedge - lowerLedge;

    for (let ix = 0; ix <= segW; ix += 1) {
      const u = ix / segW;
      const z = zCenter + (u - 0.5) * widthZ;

      // Angled toward the oncoming (+Z) boulevard camera for iconic sightline
      const angledCrestX = 24.4 + u * 4.4;
      const bowlCurve = Math.pow((u - 0.5) * 2.0, 2) * 1.1;
      const scallop = Math.sin(u * Math.PI * 5.0) * 0.28 + Math.sin(u * Math.PI * 9.0) * 0.12;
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

// ============================================================================
// CUSTOM GLSL SHADERS (WATERFALL, SPLASH POOL, MIST CLOUDS, VOLUMETRIC HALOS)
// ============================================================================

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
 * Natural frothy translucent twilight waterfall shader with mode transitions
 * (natural emerald-turquoise & aerated white mist in voltage/nocturne, emerald
 * data-cascade in phosphor, prismatic liquid-rainbow in legacy) + 3D scan-wave.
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
      uFogColor: { value: new THREE.Color("#4c6075") },
      uFogDensity: { value: 0.0076 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vFogDepth;
      uniform float uTime;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float ripple = sin(uv.y * 22.0 + uTime * 7.2 + uv.x * 11.0) * 0.11;
        pos.x += ripple * (1.0 - uv.y * 0.45);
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

        // Multi-speed vertical rushing curtain streams
        vec2 flow1 = vec2(u * 9.5, v * 4.8 + uTime * 1.35);
        vec2 flow2 = vec2(u * 20.0 + 3.1, v * 9.2 + uTime * 2.25);
        vec2 flow3 = vec2(u * 40.0 - 1.7, v * 15.5 + uTime * 3.4);

        float n1 = cfFbm(flow1);
        float n2 = cfNoise(flow2);
        float n3 = cfNoise(flow3);

        // Natural broken water ribbons & aerated white mist streaks
        float ribbons = smoothstep(0.24, 0.84, n1 * 0.62 + n2 * 0.38);
        float fineStreaks = smoothstep(0.40, 0.90, n3) * (0.45 + 0.55 * ribbons);

        float topFoam = smoothstep(0.86, 0.99, v) * (0.62 + 0.38 * n2);
        float upperLedgeFoam = exp(-pow((v - 0.62) / 0.065, 2.0)) * (0.76 + 0.24 * n2);
        float lowerLedgeFoam = exp(-pow((v - 0.28) / 0.065, 2.0)) * (0.78 + 0.22 * n3);
        float splashFoam = smoothstep(0.22, 0.0, v) * (0.82 + 0.18 * n1);
        float foam = clamp(
          fineStreaks * 0.72 + topFoam * 0.78 + upperLedgeFoam * 0.86 + lowerLedgeFoam * 0.86 + splashFoam * 1.05,
          0.0,
          1.0
        );

        // Lush natural twilight waterfall tones: deep glacial teal -> sunlit misty foam white
        vec3 deepWater = vec3(0.08, 0.28, 0.36);
        vec3 midTurquoise = vec3(0.28, 0.68, 0.74);
        vec3 mistyWhite = vec3(0.92, 0.97, 0.99);
        vec3 waterCol = mix(deepWater, midTurquoise, ribbons);
        waterCol = mix(waterCol, mistyWhite, foam * 0.92);
        // Gentle aerated highlight lift (natural luminosity without harsh neon clipping)
        waterCol *= 0.96 + foam * 0.28;

        // GHOST_TERM (phosphor): emerald digital data-cascade
        if (uWireframeMix > 0.001) {
          vec2 cell = vec2(floor(u * 38.0), floor(v * 32.0 + uTime * 6.5));
          float streamSeed = cfHash(vec2(cell.x, 1.0));
          float glyph = step(0.34, cfHash(cell + floor(uTime * 3.0))) * step(0.18, fract(v * 3.5 + uTime * (1.2 + streamSeed * 1.4) + streamSeed));
          vec3 matrixCol = mix(vec3(0.0, 0.14, 0.09), vec3(0.0, 0.92, 0.42), glyph) + vec3(0.0, 0.82, 0.92) * foam * 0.45;
          waterCol = mix(waterCol, matrixCol, uWireframeMix);
        }

        // OG_2024 (legacy): prismatic liquid-rainbow cascade
        if (uIridescentMix > 0.001) {
          vec3 prism = cfRainbow(v * 0.85 + u * 0.45 + n1 * 0.25 + uTime * 0.22);
          vec3 legacyCol = mix(prism * 0.85, mistyWhite * 0.95, foam * 0.55);
          waterCol = mix(waterCol, legacyCol, uIridescentMix);
        }

        if (uScanActive > 0.01) {
          float dist = distance(vWorldPos, uScanOrigin);
          float rim = exp(-pow(abs(dist - uScanRadius) / max(uScanWidth * 0.15, 0.5), 2.0));
          waterCol += mix(uAccentPrimary, vec3(1.0), 0.5) * rim * uScanActive * 1.4;
        }

        // Soft feathered edges & organic translucent strand breaks
        float edgeU = smoothstep(0.0, 0.14, u) * smoothstep(1.0, 0.86, u);
        float edgeV = smoothstep(0.0, 0.05, v) * smoothstep(1.0, 0.92, v);
        float strandAlpha = clamp(0.36 + ribbons * 0.42 + foam * 0.42, 0.0, 0.92);
        float alpha = edgeU * edgeV * strandAlpha;

        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        waterCol = mix(waterCol, uFogColor, clamp(fogF, 0.0, 0.9));

        gl_FragColor = vec4(waterCol, alpha);
      }
    `,
  });
}

/**
 * Animated Eden Falls splash pool with concentric ripples, foamy impact turbulence,
 * and natural twilight reflection tones.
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
      uFogColor: { value: new THREE.Color("#4c6075") },
      uFogDensity: { value: 0.0076 },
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
        vec2 impactDelta = vec2((vUv.x - 0.78) * 1.2, (vUv.y - 0.5) * 1.35);
        float d = length(impactDelta);

        float rings = 0.5 + 0.5 * sin(d * 32.0 - uTime * 5.2);
        float caustic = cfFbm(vUv * vec2(8.0, 12.0) + vec2(-uTime * 0.4, uTime * 0.22));
        float splashCore = smoothstep(0.48, 0.0, abs(vUv.x - 0.78)) * (0.55 + 0.45 * caustic);

        vec3 basePool = vec3(0.08, 0.22, 0.28);
        vec3 tealSurface = vec3(0.24, 0.58, 0.65);
        vec3 foamWhite = vec3(0.88, 0.95, 0.97);

        vec3 col = mix(basePool, tealSurface, clamp(caustic * 0.68 + rings * 0.30 * (1.0 - d), 0.0, 1.0));
        col = mix(col, foamWhite, clamp(splashCore * 0.85, 0.0, 1.0));

        if (uWireframeMix > 0.001) {
          vec3 grid = vec3(0.0, 0.85, 0.4) * (0.3 + 0.65 * rings) + vec3(0.0, 0.85, 0.95) * splashCore * 0.45;
          col = mix(col, grid, uWireframeMix);
        }
        if (uIridescentMix > 0.001) {
          vec3 iri = cfRainbow(d * 1.4 - uTime * 0.25 + caustic * 0.3);
          col = mix(col, mix(iri * 0.85, foamWhite, splashCore * 0.45), uIridescentMix);
        }
        if (uScanActive > 0.01) {
          float sd = distance(vWorldPos, uScanOrigin);
          float rim = exp(-pow(abs(sd - uScanRadius) / max(uScanWidth * 0.15, 0.5), 2.0));
          col += uAccentPrimary * rim * uScanActive * 1.2;
        }

        vec2 edge = abs(vUv - 0.5) * 2.0;
        float mask = (1.0 - smoothstep(0.72, 1.0, edge.x)) * (1.0 - smoothstep(0.76, 1.0, edge.y));

        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogF, 0.0, 0.9));

        gl_FragColor = vec4(col, mask * 0.88);
      }
    `,
  });
}

/**
 * Billowing layered soft mist cloud billboards sampling `texturePack.mistPuff`.
 * Uses normal alpha blending so misty white spray reads realistically against
 * both dark basalt cliffs and bright twilight fog without neon blowout.
 */
function createMistCloudShaderMaterial(THREE, mistTexture, sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uMistMap: { value: mistTexture },
      uTime: sharedUniforms.uTime,
      uWireframeMix: sharedUniforms.uWireframeMix,
      uIridescentMix: sharedUniforms.uIridescentMix,
      uMistColor: { value: new THREE.Color("#c8dce6") },
      uFogDensity: { value: 0.0076 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vPhase;
      varying float vFogDepth;
      uniform float uTime;

      void main() {
        vUv = uv;
        vec4 instOrigin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float seed = fract(sin(dot(instOrigin.xz, vec2(12.9898, 78.233))) * 43758.5453);
        float cycle = fract(uTime * (0.09 + seed * 0.06) + seed);
        vPhase = cycle;

        vec3 instScale = vec3(
          length(instanceMatrix[0].xyz),
          length(instanceMatrix[1].xyz),
          length(instanceMatrix[2].xyz)
        );
        float grow = 0.78 + cycle * 0.72;
        vec3 worldCenter = instOrigin.xyz + vec3(
          sin(uTime * 0.45 + seed * 6.28) * 1.1 - cycle * 2.2,
          cycle * 4.8,
          cos(uTime * 0.38 + seed * 6.28) * 0.9
        );

        vec4 mvCenter = viewMatrix * modelMatrix * vec4(worldCenter, 1.0);
        vFogDepth = -mvCenter.z;
        // Subtle slow billboard rotation for organic billowing motion
        float ang = (seed - 0.5) * 3.14 + uTime * (seed > 0.5 ? 0.08 : -0.08);
        float ca = cos(ang);
        float sa = sin(ang);
        vec2 rotXY = vec2(position.x * ca - position.y * sa, position.x * sa + position.y * ca);
        mvCenter.xy += rotXY * instScale.xy * grow;
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying float vPhase;
      varying float vFogDepth;

      uniform sampler2D uMistMap;
      uniform float uWireframeMix;
      uniform float uIridescentMix;
      uniform vec3 uMistColor;
      uniform float uFogDensity;

      void main() {
        vec4 tex = texture2D(uMistMap, vUv);
        float lifeFade = sin(vPhase * 3.14159);
        float fogFade = exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth * 0.35);
        float alpha = tex.a * lifeFade * 0.34 * clamp(fogFade, 0.25, 1.0);
        if (alpha < 0.005) discard;

        vec3 col = tex.rgb * uMistColor;
        col = mix(col, vec3(0.08, 0.85, 0.52), uWireframeMix * 0.85);
        col = mix(col, vec3(0.75, 0.65, 0.95), uIridescentMix * 0.5);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Soft volumetric radial light halo billboards (`texturePack.lightHalo`) for
 * overhanging streetlamps, traffic signals, and broadcast spire aviation beacons.
 */
function createLightHaloShaderMaterial(THREE, haloTexture, sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uHaloMap: { value: haloTexture },
      uTime: sharedUniforms.uTime,
      uWireframeMix: sharedUniforms.uWireframeMix,
      uHaloIntensity: { value: 0.42 },
      uFogDensity: { value: 0.0076 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vFogDepth;

      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(1.0, 0.88, 0.7);
        #endif

        vec4 instOrigin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec3 instScale = vec3(
          length(instanceMatrix[0].xyz),
          length(instanceMatrix[1].xyz),
          length(instanceMatrix[2].xyz)
        );
        vec4 mvCenter = viewMatrix * modelMatrix * instOrigin;
        vFogDepth = -mvCenter.z;
        mvCenter.xy += position.xy * instScale.xy;
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vFogDepth;

      uniform sampler2D uHaloMap;
      uniform float uWireframeMix;
      uniform float uHaloIntensity;
      uniform float uFogDensity;

      void main() {
        vec4 tex = texture2D(uHaloMap, vUv);
        if (tex.a < 0.004) discard;

        // Atmospheric distance attenuation so distant streetlamps softly haze out
        float atten = exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth * 0.45);
        vec3 col = mix(vColor, vec3(0.08, 0.95, 0.55), uWireframeMix * 0.72);
        float alpha = tex.a * uHaloIntensity * clamp(atten, 0.08, 1.0);
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
  });
}

// ============================================================================
// INSTANCE ACCUMULATOR HELPER
// ============================================================================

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
 * Constructs the full 288m x 288m photorealistic cyberpunk city, Eden Falls
 * waterfall plaza, 5 architectural LED project billboards, botanical foliage,
 * volumetric light halos, colliders, and landmarks.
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

  // Instanced geometry buckets (total draw calls ~45, well under <= 52 budget!)
  const facadeBuckets = [
    createInstanceBucket(),
    createInstanceBucket(),
    createInstanceBucket(),
    createInstanceBucket(),
  ];
  const cylinderTowerBucket = createInstanceBucket();
  const zigguratTowerBucket = createInstanceBucket();
  const octagonalSpireBucket = createInstanceBucket();
  const waterTankBucket = createInstanceBucket();
  const satelliteDishBucket = createInstanceBucket();
  const pipeBucket = createInstanceBucket();
  const shopfrontBucket = createInstanceBucket();
  const awningBucket = createInstanceBucket();
  const lanternBucket = createInstanceBucket();
  const vendingBucket = createInstanceBucket();
  const shopSpillBucket = createInstanceBucket();
  const podiumBucket = createInstanceBucket();
  const steelBucket = createInstanceBucket();
  const accentLightBucket = createInstanceBucket();
  const lightHaloBucket = createInstanceBucket();
  const sidewalkBucket = createInstanceBucket();
  const skybridgeGlassBucket = createInstanceBucket();
  const basaltBucket = createInstanceBucket();
  const treeTrunkBucket = createInstanceBucket();
  const foliageCardBucket = createInstanceBucket();
  const mistBucket = createInstanceBucket();

  // 7 vertical blade sign buckets (`signage[1..5, 8..9]`) + 4 overhanging horizontal sign buckets (`signage[6..7, 10..11]`)
  const verticalSignBuckets = [
    createInstanceBucket(),
    createInstanceBucket(),
    createInstanceBucket(),
    createInstanceBucket(),
    createInstanceBucket(),
    createInstanceBucket(),
    createInstanceBucket(),
  ];
  const overheadSignBuckets = [
    createInstanceBucket(),
    createInstanceBucket(),
    createInstanceBucket(),
    createInstanceBucket(),
  ];

  /** @type {Array<{ x: number, y: number, z: number, axis: 'ns' | 'ew', phaseOffset: number, bulb: 'r' | 'a' | 'g' }>} */
  const trafficSignalSpecs = [];

  // Restrained architectural twilight light palette (warm amber, crisp ivory, subtle cyan/crimson)
  const CROWN_ACCENTS = [0xffcf7d, 0x8ce8ff, 0xffe4b5, 0xff5a6e, 0x70d8ff, 0xffb866];
  const PODIUM_COLORS = [0x2a3240, 0x313a48, 0x242c38, 0x36404e];

  // --------------------------------------------------------------------------
  // 1. ROAD-RESPECTING 6x6 CITY BLOCK GRID COMPUTATION
  // --------------------------------------------------------------------------
  const HALF = WORLD.CITY_HALF_SIZE; // 144
  const SW = WORLD.SIDEWALK_WIDTH; // 4
  const H_HALF = WORLD.HORIZONTAL_ROAD_HALF_WIDTH; // 8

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

  // Project billboard clearance boxes tracking the curved boulevard so skyscrapers NEVER clip billboards
  const billboardKeepouts = WORLD.PROJECT_BILLBOARD_SLOTS.filter((s) => s.mount !== "skybridge").map((s) => ({
    xMin: s.x - 8.2,
    xMax: s.x + 8.2,
    zMin: s.z - 5.2,
    zMax: s.z + 5.2,
  }));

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
  // 2. ARCHITECTURALLY VARIED SKYSCRAPER HELPER (SHAPES, CANTILEVERS, PIPES, SHOPS & CLUTTER)
  // --------------------------------------------------------------------------
  const AC_SHADES = [0x646e7c, 0x555f6d, 0x707a88, 0x4b5461];
  const LANTERN_COLORS = [0xff5226, 0xff7830, 0xff9e38, 0xff3b24];
  const CRATE_COLORS = [0x2a4538, 0x4b3d2e, 0x333c4a, 0x5c3228];

  /**
   * Emits rooftop industrial silhouette detail (water tank on stilts, HVAC fan boxes,
   * satellite dishes, or communications mast with red aviation beacon).
   */
  function addRooftopDetails(cx, cz, crownY, crownW, crownD, height) {
    if (height <= 22) return;
    const pentW = crownW * (0.38 + rng() * 0.22);
    const pentD = crownD * (0.38 + rng() * 0.22);
    const pentH = 2.4 + rng() * 3.6;
    podiumBucket.push(cx, crownY + pentH * 0.5, cz, pentW, pentH, pentD, 0, 0, 0, 0x212936);

    // Boxy rooftop HVAC fan housings beside mechanical penthouse
    if (crownW > 9 && rng() < 0.68) {
      const hx = cx + (rng() > 0.5 ? 1 : -1) * crownW * 0.26;
      const hz = cz + (rng() > 0.5 ? 1 : -1) * crownD * 0.24;
      podiumBucket.push(hx, crownY + 0.9, hz, 2.2, 1.8, 1.8, 0, 0, 0, 0x3a4352);
      steelBucket.push(hx, crownY + 1.85, hz, 1.5, 0.14, 1.5, 0, 0, 0, 0x1a202b);
    }

    // Cylindrical rooftop water tank propped on 4 thin steel stilts (classic Tokyo skyline!)
    if (height < 64 && crownW > 8.5 && rng() < 0.42) {
      const tx = cx - crownW * 0.24;
      const tz = cz + crownD * 0.22;
      const tankR = 1.15 + rng() * 0.45;
      const tankH = 2.4 + rng() * 1.1;
      const stiltH = 1.65;
      for (const [sx, sz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) {
        steelBucket.push(tx + sx * tankR, crownY + stiltH * 0.5, tz + sz * tankR, 0.14, stiltH, 0.14, 0, 0, 0, 0x394354);
      }
      waterTankBucket.push(tx, crownY + stiltH + tankH * 0.5, tz, tankR * 2, tankH, tankR * 2, 0, 0, 0, 0x626c7a);
      podiumBucket.push(tx, crownY + stiltH + tankH + 0.12, tz, tankR * 2.1, 0.24, tankR * 2.1, 0, 0, 0, 0x3b4452);
    }

    // Tilted parabolic rooftop satellite dish
    if (crownW > 8 && rng() < 0.34) {
      const dx = cx + crownW * 0.28;
      const dz = cz - crownD * 0.26;
      const dishScale = 1.2 + rng() * 0.65;
      steelBucket.push(dx, crownY + 0.85, dz, 0.18, 1.7, 0.18, 0, 0, 0, 0x455064);
      satelliteDishBucket.push(dx, crownY + 1.75, dz, dishScale, dishScale, dishScale, 0.72, rng() * Math.PI * 2, 0, 0x7c8796);
    }

    // Tall communications mast + red aviation beacon
    if (height > 46 || rng() < 0.36) {
      const spireH = 8 + rng() * 14;
      const spireBaseY = crownY + pentH;
      steelBucket.push(cx, spireBaseY + spireH * 0.5, cz, 0.26, spireH, 0.26, 0, 0, 0, 0x455064);
      accentLightBucket.push(cx, spireBaseY + spireH + 0.32, cz, 0.42, 0.42, 0.42, 0, 0, 0, 0xff2942);
      lightHaloBucket.push(cx, spireBaseY + spireH + 0.32, cz, 3.4, 3.4, 1, 0, 0, 0, 0xff2942);
    }
  }

  /**
   * Appends a single smooth continuous curved sidewalk slab + inner curb riser face
   * hugging `getBoulevardCenterX(z)` with zero stair-stepping at bends.
   */
  const swPos = [];
  const swNrm = [];
  const swUv = [];
  const swIdx = [];

  function appendCurvedSidewalkRibbon(zMin, zMax, isWest, outerX, topY, segs = 16) {
    const innerOffset = isWest ? -11.15 : 11.15;
    const baseTop = swPos.length / 3;

    // Top horizontal surface vertices (pair of inner edge + outer edge per Z sample)
    for (let s = 0; s <= segs; s += 1) {
      const z = zMin + (zMax - zMin) * (s / segs);
      const innerX = getBoulevardCenterX(z) + innerOffset;
      const xLeft = isWest ? outerX : innerX;
      const xRight = isWest ? innerX : outerX;
      const vCoord = z / 14.0;
      swPos.push(xLeft, topY, z);
      swNrm.push(0, 1, 0);
      swUv.push(xLeft / 14.0, vCoord);
      swPos.push(xRight, topY, z);
      swNrm.push(0, 1, 0);
      swUv.push(xRight / 14.0, vCoord);
    }
    for (let s = 0; s < segs; s += 1) {
      const r0 = baseTop + s * 2;
      const r1 = r0 + 2;
      // CCW winding when viewed from +Y
      swIdx.push(r0, r1, r0 + 1);
      swIdx.push(r0 + 1, r1, r1 + 1);
    }

    // Inner curved vertical curb face (y = 0 -> topY, facing road!)
    const baseWall = swPos.length / 3;
    const nxSign = isWest ? 1 : -1;
    for (let s = 0; s <= segs; s += 1) {
      const z = zMin + (zMax - zMin) * (s / segs);
      const innerX = getBoulevardCenterX(z) + innerOffset;
      const slope = getBoulevardSlope(z);
      const nLen = Math.hypot(1, slope);
      const nx = nxSign / nLen;
      const nz = (-nxSign * slope) / nLen;
      const vCoord = z / 14.0;
      swPos.push(innerX, 0, z);
      swNrm.push(nx, 0, nz);
      swUv.push(vCoord, 0);
      swPos.push(innerX, topY, z);
      swNrm.push(nx, 0, nz);
      swUv.push(vCoord, 0.1);
    }
    for (let s = 0; s < segs; s += 1) {
      const r0 = baseWall + s * 2;
      const r1 = r0 + 2;
      if (isWest) {
        swIdx.push(r0, r0 + 1, r1);
        swIdx.push(r0 + 1, r1 + 1, r1);
      } else {
        swIdx.push(r0, r1, r0 + 1);
        swIdx.push(r0 + 1, r1, r1 + 1);
      }
    }
  }

  /**
   * Adds lived-in Tokyo street-level cyberpunk clutter rotated flush with the shopfront `rotY`.
   */
  function addBoulevardStreetMess(cx, cz, w, d, lowerW, lowerH, lowerY0, boulevardFacing, rotY = 0) {
    const outDir = boulevardFacing < 0 ? 1 : -1; // +1 on West side (facing east), -1 on East side (facing west)
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const toWorld = (lx, lz) => [cx + lx * cosR + lz * sinR, cz - lx * sinR + lz * cosR];

    const wallLX = outDir * (w * 0.5);
    const [wallWX, wallWZ] = toWorld(wallLX, 0);

    // Compute safe clearance from the closest curb bollard edge along the curve
    const sideWalkEdgeX = getBoulevardCenterX(wallWZ) + (outDir > 0 ? -12.6 : 12.6);
    const distToBollards = Math.abs(wallWX - sideWalkEdgeX);

    // 1. Slanted corrugated metal shop awning projecting over sidewalk (y = 3.9..4.3m)
    if (distToBollards >= 1.4 && isClearOfBillboards(wallWX - 2, wallWX + 2, wallWZ - d * 0.45, wallWZ + d * 0.45)) {
      const awningDepth = Math.min(2.3, distToBollards - 0.15);
      const awningLen = d * 0.84;
      const awningY = 4.05;
      const [ax, az] = toWorld(wallLX + outDir * (awningDepth * 0.5), 0);
      awningBucket.push(ax, awningY, az, awningDepth, 0.14, awningLen, 0, rotY, -outDir * 0.26, 0xffffff);
      // Diagonal steel awning tie-rods anchored into rotated wall
      for (const ltz of [-awningLen * 0.38, awningLen * 0.38]) {
        const [rx, rz] = toWorld(wallLX + outDir * (awningDepth * 0.45), ltz);
        steelBucket.push(rx, awningY + 0.55, rz, awningDepth * 0.9, 0.06, 0.06, 0, rotY, -outDir * 0.48, 0x303846);
      }

      // 2. Strings of warm red/orange paper lanterns (chochin) hanging under the rotated awning!
      const lanternLX = wallLX + outDir * (awningDepth * 0.78);
      const lanternCount = 4 + Math.floor(rng() * 3);
      for (let l = 0; l < lanternCount; l += 1) {
        const frac = lanternCount === 1 ? 0.5 : l / (lanternCount - 1);
        const ltz = (frac - 0.5) * (awningLen * 0.8);
        const [lx, lz] = toWorld(lanternLX, ltz);
        const ly = 3.36 + Math.sin(frac * Math.PI) * -0.14;
        const lCol = LANTERN_COLORS[(l + Math.floor(rng() * LANTERN_COLORS.length)) % LANTERN_COLORS.length];
        lanternBucket.push(lx, ly, lz, 0.24, 0.36, 0.24, 0, rotY, 0, lCol);
        if (l % 2 === 0) {
          lightHaloBucket.push(lx, ly, lz, 2.0, 2.0, 1, 0, 0, 0, lCol);
        }
      }

      // 3. Warm amber/coral light-spill pool onto the wet concrete sidewalk outside the shop
      const [spillX, spillZ] = toWorld(wallLX + outDir * Math.min(1.6, distToBollards * 0.8), 0);
      shopSpillBucket.push(
        spillX,
        WORLD.SIDEWALK_Y + 0.014,
        spillZ,
        3.2,
        d * 0.78,
        1,
        -Math.PI * 0.5,
        0,
        rotY,
        rng() < 0.65 ? 0xffb35c : 0xff7088
      );
    }

    // 4. Street-side 24H glowing Japanese vending machine alcoves tucked flush against rotated wall
    if (distToBollards >= 1.1 && rng() < 0.78) {
      const vmCount = rng() < 0.5 ? 2 : 3;
      const vmZStart = (rng() > 0.5 ? 1 : -1) * (d * 0.26);
      const vmLX = wallLX + outDir * 0.44;
      const vmYaw = (outDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) + rotY;
      for (let v = 0; v < vmCount; v += 1) {
        const ltz = vmZStart + (v - (vmCount - 1) * 0.5) * 1.05;
        const [vx, vz] = toWorld(vmLX, ltz);
        vendingBucket.push(vx, WORLD.SIDEWALK_Y + 0.98, vz, 0.95, 1.95, 0.72, 0, vmYaw, 0, 0xffffff);
      }
      const [hx, hz] = toWorld(vmLX + outDir * 0.5, vmZStart);
      lightHaloBucket.push(hx, WORLD.SIDEWALK_Y + 1.35, hz, 3.0, 3.0, 1, 0, 0, 0, 0x9ceeff);
    }

    // 5. Stacked sidewalk crates, utility electrical junction boxes & trash bins flush against pier
    if (distToBollards >= 1.0) {
      const clutterLZ = rng() > 0.5 ? -d * 0.42 : d * 0.42;
      const clutterLX = wallLX + outDir * 0.48;
      const [cabX, cabZ] = toWorld(clutterLX, clutterLZ);
      podiumBucket.push(cabX, WORLD.SIDEWALK_Y + 0.68, cabZ, 0.65, 1.36, 0.85, 0, rotY, 0, 0x2c363e);
      const cCol = CRATE_COLORS[Math.floor(rng() * CRATE_COLORS.length)];
      const [cr1X, cr1Z] = toWorld(clutterLX + outDir * 0.12, clutterLZ + 0.78);
      const [cr2X, cr2Z] = toWorld(clutterLX + outDir * 0.08, clutterLZ + 0.76);
      podiumBucket.push(cr1X, WORLD.SIDEWALK_Y + 0.24, cr1Z, 0.54, 0.48, 0.64, 0, rotY + 0.14, 0, cCol);
      podiumBucket.push(cr2X, WORLD.SIDEWALK_Y + 0.72, cr2Z, 0.5, 0.46, 0.6, 0, rotY - 0.18, 0, 0x454f5e);
    }

    // 6. Exterior industrial vertical exhaust pipes & corrugated ducts bolted to lower tower corners
    const pipeLX = outDir * (lowerW * 0.5 + 0.26);
    for (const endSign of [-1, 1]) {
      if (rng() < 0.72) {
        const pipeH = Math.min(lowerH * 0.85, 12 + rng() * 12);
        const pipeR = 0.19 + rng() * 0.14;
        const pipeLZ = endSign * (d * 0.42);
        const [px, pz] = toWorld(pipeLX, pipeLZ);
        const [bx, bz] = toWorld(pipeLX - outDir * 0.15, pipeLZ);
        pipeBucket.push(px, WORLD.SIDEWALK_Y + pipeH * 0.5 + 0.4, pz, pipeR * 2, pipeH, pipeR * 2, 0, rotY, 0, 0x4a5564);
        steelBucket.push(bx, WORLD.SIDEWALK_Y + pipeH * 0.35, bz, 0.45, 0.12, 0.45, 0, rotY, 0, 0x28303d);
        steelBucket.push(bx, WORLD.SIDEWALK_Y + pipeH * 0.72, bz, 0.45, 0.12, 0.45, 0, rotY, 0, 0x28303d);
      }
    }

    // 7. Wall-mounted exterior AC condenser unit clusters & steel maintenance balcony catwalks
    const acLX = outDir * (lowerW * 0.5 + 0.28);
    const acClusters = 3 + Math.floor(rng() * 4);
    for (let a = 0; a < acClusters; a += 1) {
      const ay = lowerY0 + 1.8 + rng() * Math.min(lowerH - 3.5, 17.5);
      const alz = (rng() - 0.5) * (d * 0.76);
      const [ax, az] = toWorld(acLX, alz);
      if (!isClearOfBillboards(ax - 1.2, ax + 1.2, az - 1.2, az + 1.2)) continue;
      const [abx, abz] = toWorld(acLX - outDir * 0.12, alz);
      podiumBucket.push(ax, ay, az, 0.48, 0.64, 0.88, 0, rotY, 0, AC_SHADES[a % AC_SHADES.length]);
      steelBucket.push(abx, ay - 0.36, abz, 0.56, 0.08, 0.78, 0, rotY, 0, 0x2a3240);
    }

    // Exterior dark-steel maintenance catwalk / balcony railing running along lower rotated facade
    if (lowerH > 12 && rng() < 0.58) {
      const catY = lowerY0 + 3.2 + (rng() < 0.5 ? 0 : 4.8);
      const catLen = d * 0.65;
      const catLX = outDir * (lowerW * 0.5 + 0.55);
      const [catX, catZ] = toWorld(catLX, 0);
      if (isClearOfBillboards(catX - 1.5, catX + 1.5, catZ - catLen * 0.5, catZ + catLen * 0.5)) {
        const [railX, railZ] = toWorld(catLX + outDir * 0.48, 0);
        steelBucket.push(catX, catY, catZ, 1.05, 0.12, catLen, 0, rotY, 0, 0x2a3342);
        steelBucket.push(railX, catY + 0.92, railZ, 0.07, 0.07, catLen, 0, rotY, 0, 0x3b4658);
        for (let rz = -catLen * 0.45; rz <= catLen * 0.45; rz += 2.2) {
          const [px, pz] = toWorld(catLX + outDir * 0.48, rz);
          steelBucket.push(px, catY + 0.48, pz, 0.06, 0.92, 0.06, 0, rotY, 0, 0x323b4c);
        }
      }
    }

    // 8. Chunky overhanging horizontal Tokyo shop sign (24H IZAKAYA / SYNTH-TECH) at y = 5.2..7.8m
    if (rng() < 0.56) {
      const hSignIdx = rng() < 0.5 ? 2 : 3;
      const hsY = 5.6 + rng() * 2.4;
      const hsW = 3.2 + rng() * 0.8;
      const hsH = hsW * 0.5;
      const hsLX = wallLX + outDir * (hsW * 0.5 + 0.45);
      const hsLZ = (rng() - 0.5) * (d * 0.35);
      const [hsX, hsZ] = toWorld(hsLX, hsLZ);
      if (isClearOfBillboards(hsX - 2.2, hsX + 2.2, hsZ - 2.2, hsZ + 2.2)) {
        const [brX, brZ] = toWorld(wallLX + outDir * 0.4, hsLZ);
        overheadSignBuckets[hSignIdx].push(hsX, hsY, hsZ, hsW, hsH, 1, 0, rotY, 0, 0xffffff);
        steelBucket.push(brX, hsY + hsH * 0.36, brZ, 0.9, 0.14, 0.14, 0, rotY, 0, 0x2f3848);
        steelBucket.push(brX, hsY - hsH * 0.36, brZ, 0.9, 0.14, 0.14, 0, rotY, 0, 0x2f3848);
      }
    }
  }

  function addSkyscraper({
    cx,
    cz,
    w,
    d,
    height,
    variant,
    accentHex,
    boulevardFacing = 0,
    addSign = false,
    shape = "rect", // 'rect' | 'cylindrical' | 'ziggurat' | 'octagonal'
    addShopfront = false,
    rotY = 0,
  }) {
    const podiumH = addShopfront ? 5.2 : Math.min(5.2 + rng() * 3.0, height * 0.26);
    const podiumCol = PODIUM_COLORS[Math.floor(rng() * PODIUM_COLORS.length)];

    if (addShopfront) {
      shopfrontBucket.push(cx, WORLD.SIDEWALK_Y + podiumH * 0.5, cz, w, podiumH, d, 0, rotY, 0, 0xffffff);
      podiumBucket.push(cx, WORLD.SIDEWALK_Y + podiumH + 0.24, cz, w + 0.5, 0.48, d + 0.5, 0, rotY, 0, 0x222935);
    } else {
      podiumBucket.push(cx, WORLD.SIDEWALK_Y + podiumH * 0.5, cz, w, podiumH, d, 0, rotY, 0, podiumCol);
    }

    const lowerY0 = WORLD.SIDEWALK_Y + podiumH;

    // Street-level lived-in cyberpunk mess rotated flush with the shopfront!
    if (boulevardFacing !== 0 && addShopfront) {
      addBoulevardStreetMess(cx, cz, w, d, w * 0.92, Math.max(16, height - podiumH), lowerY0, boulevardFacing, rotY);
    }

    if (shape === "cylindrical") {
      const diam = Math.min(w, d) * 0.9;
      const shaftH = Math.max(18, height - podiumH);
      cylinderTowerBucket.push(cx, lowerY0 + shaftH * 0.5, cz, diam, shaftH, diam, 0, rng() * Math.PI, 0, 0xffffff);

      const crownY = lowerY0 + shaftH;
      podiumBucket.push(cx, crownY + 0.55, cz, diam * 0.72, 1.1, diam * 0.72, 0, rotY, 0, 0x262f3d);
      accentLightBucket.push(cx, crownY + 0.12, cz + diam * 0.44, diam * 0.62, 0.24, 0.16, 0, rotY, 0, accentHex);
      accentLightBucket.push(cx, crownY + 0.12, cz - diam * 0.44, diam * 0.62, 0.24, 0.16, 0, rotY, 0, accentHex);
      addRooftopDetails(cx, cz, crownY + 1.1, diam * 0.7, diam * 0.7, height);
      return;
    }

    if (shape === "ziggurat") {
      // Iconic tapered brutalist arcology ziggurat with stepped sloped shoulders!
      const lowerH = (height - podiumH) * 0.66;
      const upperH = Math.max(12, height - podiumH - lowerH);
      zigguratTowerBucket.push(cx, lowerY0 + lowerH * 0.5, cz, w * 0.96, lowerH, d * 0.96, 0, rotY, 0, 0xffffff);

      const midY = lowerY0 + lowerH;
      const midW = w * 0.66;
      const midD = d * 0.66;
      // Recessed dark mechanical collar band between sloped arcology tiers
      podiumBucket.push(cx, midY + 0.9, cz, midW * 1.03, 1.8, midD * 1.03, 0, rotY, 0, 0x1b222e);
      accentLightBucket.push(cx, midY + 1.0, cz + midD * 0.52, midW * 0.85, 0.22, 0.14, 0, rotY, 0, accentHex);

      // Upper tapered ziggurat crown
      zigguratTowerBucket.push(cx, midY + 1.8 + upperH * 0.5, cz, midW, upperH, midD, 0, rotY, 0, 0xffffff);
      const crownY = midY + 1.8 + upperH;
      addRooftopDetails(cx, cz, crownY, midW * 0.68, midD * 0.68, height);
      return;
    }

    if (shape === "octagonal") {
      // Chamfered octagonal glass spire with slanted diagonal roof cut & twin steel crown fins!
      const diam = Math.min(w, d) * 0.92;
      const shaftH = Math.max(22, height - podiumH);
      const yaw = rotY !== 0 ? rotY : rng() < 0.5 ? 0 : Math.PI * 0.5;
      octagonalSpireBucket.push(cx, lowerY0 + shaftH * 0.5, cz, diam, shaftH, diam, 0, yaw, 0, 0xffffff);

      const crownY = lowerY0 + shaftH;
      // Twin vertical steel crown fins + antenna cradle framing the slanted spire roof
      steelBucket.push(cx - diam * 0.24, crownY + 2.8, cz, 0.34, 7.6, diam * 0.62, 0, yaw, 0, 0x3b475a);
      steelBucket.push(cx + diam * 0.24, crownY + 2.2, cz, 0.34, 6.4, diam * 0.62, 0, yaw, 0, 0x3b475a);
      accentLightBucket.push(cx, crownY + 1.2, cz + diam * 0.44, diam * 0.58, 0.22, 0.16, 0, yaw, 0, accentHex);
      addRooftopDetails(cx, cz, crownY + 1.4, diam * 0.55, diam * 0.55, height);
      return;
    }

    // Multi-tier stepped rectangular skyscraper with cantilevered sky-pods & recessed HVAC floors
    const hasUpperTier = height > 34 && w >= 10 && d >= 10;
    const lowerH = hasUpperTier ? height * (0.56 + rng() * 0.12) : height - podiumH;
    const lowerW = w * 0.92;
    const lowerD = d * 0.92;

    facadeBuckets[variant].push(cx, lowerY0 + lowerH * 0.5, cz, lowerW, lowerH, lowerD, 0, rotY, 0, 0xffffff);

    // Recessed dark mechanical HVAC louver band mid-shaft on tall towers
    const capY = lowerY0 + lowerH;
    podiumBucket.push(cx, capY + 0.85, cz, lowerW * 0.88, 1.7, lowerD * 0.88, 0, rotY, 0, 0x1b222e);

    // Asymmetrical jutting cantilevered glass/concrete sky-pod protruding toward street/alley!
    if (height > 32 && rng() < 0.42) {
      const jutDir = boulevardFacing !== 0 ? (boulevardFacing < 0 ? 1 : -1) : rng() > 0.5 ? 1 : -1;
      const podY = lowerY0 + Math.min(lowerH * 0.65, 14 + rng() * 14);
      const podH = 4.6 + rng() * 3.4;
      const podProtrude = 2.4 + rng() * 1.4;
      const podD = lowerD * (0.52 + rng() * 0.24);
      const podX = cx + jutDir * (lowerW * 0.5 + podProtrude * 0.42);
      const podZ = cz + (rng() - 0.5) * (lowerD * 0.28);
      if (isClearOfBillboards(podX - podProtrude, podX + podProtrude, podZ - podD * 0.5, podZ + podD * 0.5)) {
        facadeBuckets[(variant + 3) % 4].push(podX, podY, podZ, podProtrude + 1.2, podH, podD, 0, rotY, 0, 0xffffff);
        podiumBucket.push(podX, podY - podH * 0.5 - 0.22, podZ, podProtrude + 1.4, 0.44, podD + 0.3, 0, rotY, 0, 0x222a38);
        // Angled steel knee-brace struts supporting the overhanging cantilever pod
        steelBucket.push(cx + jutDir * (lowerW * 0.5 + podProtrude * 0.4), podY - podH * 0.5 - 1.5, podZ - podD * 0.35, 0.28, 3.2, 0.28, 0, rotY, -jutDir * 0.55, 0x354052);
        steelBucket.push(cx + jutDir * (lowerW * 0.5 + podProtrude * 0.4), podY - podH * 0.5 - 1.5, podZ + podD * 0.35, 0.28, 3.2, 0.28, 0, rotY, -jutDir * 0.55, 0x354052);
      }
    }

    let crownY = capY + 1.7;
    let crownW = lowerW;
    let crownD = lowerD;

    if (hasUpperTier) {
      const upperH = Math.max(12, height - podiumH - lowerH);
      const upperW = lowerW * (0.64 + rng() * 0.14);
      const upperD = lowerD * (0.64 + rng() * 0.14);
      // Slight asymmetrical upper setback offset for organic Neo-Tokyo massing
      const offX = (rng() - 0.5) * (lowerW - upperW) * 0.45;
      const offZ = (rng() - 0.5) * (lowerD - upperD) * 0.45;
      const upperVariant = (variant + (rng() < 0.45 ? 1 : 0)) % 4;
      const upperYaw = Math.abs(rotY) > 0.05 ? rotY : (rng() < 0.32 ? (rng() - 0.5) * 0.48 : 0);

      facadeBuckets[upperVariant].push(
        cx + offX,
        crownY + upperH * 0.5,
        cz + offZ,
        upperW,
        upperH,
        upperD,
        0,
        upperYaw,
        0,
        0xffffff
      );

      crownY += upperH;
      crownW = upperW;
      crownD = upperD;

      podiumBucket.push(cx + offX, crownY + 0.4, cz + offZ, crownW + 0.3, 0.8, crownD + 0.3, 0, upperYaw, 0, 0x262f3e);
      crownY += 0.8;
    }

    if (height > 42 || boulevardFacing !== 0) {
      const crownThick = 0.22;
      accentLightBucket.push(cx, crownY + 0.15, cz + crownD * 0.5 + 0.06, crownW * 0.9, crownThick, 0.14, 0, rotY, 0, accentHex);
      accentLightBucket.push(cx, crownY + 0.15, cz - crownD * 0.5 - 0.06, crownW * 0.9, crownThick, 0.14, 0, rotY, 0, accentHex);
    }

    addRooftopDetails(cx, cz, crownY, crownW, crownD, height);

    // Denser varied vertical cyberpunk blade signage on boulevard towers (including RAMEN & CYBER-CLINIC!)
    if (boulevardFacing !== 0 && addSign && lowerH > 14) {
      const outDir = boulevardFacing < 0 ? 1 : -1;
      const bladeCount = lowerH > 24 && rng() < 0.55 ? 2 : 1;
      for (let b = 0; b < bladeCount; b += 1) {
        const signW = 2.1 + rng() * 0.9;
        const signH = signW * (2.0 + rng() * 0.4);
        const signY = lowerY0 + (b === 0 ? 6.5 + rng() * 6.5 : 15.0 + rng() * 6.0);
        const signZ = cz + (b === 0 ? -d * 0.2 : d * 0.22);
        const signX = cx + outDir * (lowerW * 0.5 + signW * 0.5 + 0.55);
        if (isClearOfBillboards(signX - 2.2, signX + 2.2, signZ - 2.5, signZ + 2.5)) {
          const signIdx = Math.floor(rng() * verticalSignBuckets.length);
          verticalSignBuckets[signIdx].push(signX, signY, signZ, signW, signH, 1, 0, rotY, 0, 0xffffff);
          steelBucket.push(cx + outDir * (lowerW * 0.5 + 0.5), signY + signH * 0.34, signZ, 1.1, 0.18, 0.18, 0, rotY, 0, 0x353f52);
          steelBucket.push(cx + outDir * (lowerW * 0.5 + 0.5), signY - signH * 0.34, signZ, 1.1, 0.18, 0.18, 0, rotY, 0, 0x353f52);
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // 3. POPULATE 6x6 CITY BLOCKS: CURVED MAIN BOULEVARD SIDEWALKS, SUB-SLICE COLLIDERS,
  //    STAGGERED SETBACKS, DIAGONAL ROTATED TOWERS & SHOPFRONTS
  // --------------------------------------------------------------------------
  const EDEN_FALLS_COL = 3;
  const EDEN_FALLS_ROW = 2;

  for (let col = 0; col < xBlocks.length; col += 1) {
    const xb = xBlocks[col];
    for (let row = 0; row < zBlocks.length; row += 1) {
      const zb = zBlocks[row];

      const blockW = xb.max - xb.min;
      const blockD = zb.max - zb.min;
      const blockCX = (xb.min + xb.max) * 0.5;
      const blockCZ = (zb.min + zb.max) * 0.5;

      const isBlvdWest = col === 2;
      const isBlvdEast = col === 3;

      if (isBlvdWest || isBlvdEast) {
        // Single smooth continuous curved concrete sidewalk ribbon (zero stair-stepping!)
        appendCurvedSidewalkRibbon(zb.min, zb.max, isBlvdWest, isBlvdWest ? xb.min : xb.max, WORLD.SIDEWALK_Y, 16);

        // Dense tangent granite curb coping stones hugging the curved edge seamlessly
        const sliceCount = 14;
        const sliceD = blockD / sliceCount;
        for (let si = 0; si < sliceCount; si += 1) {
          const zMid = zb.min + (si + 0.5) * sliceD;
          const bcxMid = getBoulevardCenterX(zMid);
          const innerEdge = isBlvdWest ? bcxMid - 11.15 : bcxMid + 11.15;
          const curbSlope = getBoulevardSlope(zMid);
          const curbYaw = Math.atan(curbSlope);
          const segLen = Math.hypot(sliceD, sliceD * curbSlope) + 0.14;
          const curbX = isBlvdWest ? innerEdge - 0.14 : innerEdge + 0.14;
          podiumBucket.push(curbX, WORLD.SIDEWALK_Y - 0.02, zMid, 0.28, 0.24, segLen, 0, curbYaw, 0, 0x2c3442);
        }

        const innerDir = isBlvdWest ? -1 : 1;
        // Recessed dark cast-iron storm drain grates hugging the curved gutter
        for (let gz = zb.min + 6; gz <= zb.max - 6; gz += 12) {
          const bcx = getBoulevardCenterX(gz);
          const yaw = Math.atan(getBoulevardSlope(gz));
          const curbX = bcx + innerDir * 11.29;
          steelBucket.push(curbX - innerDir * 0.22, WORLD.ROAD_Y + 0.015, gz, 0.34, 0.03, 0.72, 0, yaw, 0, 0x1c222c);
        }

        // Dark brushed-steel pedestrian bollards & corner guardrails following the curve
        for (let bz = zb.min + 2.0; bz <= zb.max - 2.0; bz += 6.5) {
          const bcx = getBoulevardCenterX(bz);
          const bollardX = bcx + innerDir * 11.81;
          steelBucket.push(bollardX, WORLD.SIDEWALK_Y + 0.44, bz, 0.12, 0.88, 0.12, 0, 0, 0, 0x2b3340);
          podiumBucket.push(bollardX, WORLD.SIDEWALK_Y + 0.84, bz, 0.13, 0.07, 0.13, 0, 0, 0, 0x7b8696);
        }
        for (const endZ of [zb.min + 2.8, zb.max - 2.8]) {
          const bcx = getBoulevardCenterX(endZ);
          const yaw = Math.atan(getBoulevardSlope(endZ));
          const railX = bcx + innerDir * 11.81;
          steelBucket.push(railX, WORLD.SIDEWALK_Y + 0.76, endZ, 0.07, 0.07, 3.8, 0, yaw, 0, 0x343e4e);
          steelBucket.push(railX, WORLD.SIDEWALK_Y + 0.42, endZ, 0.05, 0.05, 3.8, 0, yaw, 0, 0x343e4e);
        }
      } else {
        // Straight outer block sidewalks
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
          0xffffff
        );
      }

      if (xb.outer) {
        continue;
      }

      const isEdenFallsBlock = col === EDEN_FALLS_COL && row === EDEN_FALLS_ROW;

      if (isEdenFallsBlock) {
        colliders.push({
          xMin: 14.5,
          xMax: xb.max - 2.2,
          zMin: zb.min + 2.2,
          zMax: zb.max - 2.2,
          yMax: 34,
          tag: "waterfall",
        });

        // Dramatic glass backdrop towers rising behind Eden Falls mossy basalt cliff (x >= 44)
        addSkyscraper({
          cx: 48.2,
          cz: -29.5,
          w: 9.6,
          d: 11.5,
          height: 68,
          variant: 0,
          accentHex: 0x8ce8ff,
          shape: "cylindrical",
        });
        addSkyscraper({
          cx: 48.5,
          cz: -16.8,
          w: 9.2,
          d: 10.8,
          height: 54,
          variant: 3,
          accentHex: 0xffcf7d,
          shape: "octagonal",
          rotY: -0.35,
        });
        continue;
      }

      // Collision-safe AABBs: split boulevard-flanking blocks into 3 Z-slices tracking the S-curve
      // so the player car glides smoothly around every bend with zero invisible wall snags!
      const colInset = 2.2;
      if (isBlvdWest || isBlvdEast) {
        const cSlices = 3;
        const cDz = (zb.max - zb.min) / cSlices;
        for (let ci = 0; ci < cSlices; ci += 1) {
          const z0 = zb.min + ci * cDz + (ci === 0 ? colInset : 0);
          const z1 = zb.min + (ci + 1) * cDz - (ci === cSlices - 1 ? colInset : 0);
          let minB = Infinity;
          let maxB = -Infinity;
          for (let k = 0; k <= 4; k += 1) {
            const bx = getBoulevardCenterX(z0 + (z1 - z0) * (k / 4));
            if (bx < minB) minB = bx;
            if (bx > maxB) maxB = bx;
          }
          if (isBlvdWest) {
            colliders.push({
              xMin: xb.min + colInset,
              xMax: minB - 12.6,
              zMin: z0,
              zMax: z1,
              yMax: 95,
              tag: "building",
            });
          } else {
            colliders.push({
              xMin: maxB + 12.6,
              xMax: xb.max - colInset,
              zMin: z0,
              zMax: z1,
              yMax: 95,
              tag: "building",
            });
          }
        }
      } else {
        colliders.push({
          xMin: xb.min + colInset,
          xMax: xb.max - colInset,
          zMin: zb.min + colInset,
          zMax: zb.max - colInset,
          yMax: 95,
          tag: "building",
        });
      }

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

          const touchesBlvd =
            (isMainBlvdWest && sx === subCols - 1) || (isMainBlvdEast && sx === 0);

          // Align boulevard-adjacent buildings smoothly along the curved frontage with organic setbacks!
          let rotY = 0;
          if (touchesBlvd) {
            const bcxAtZ = getBoulevardCenterX(cz);
            const setback = rng() < 0.35 ? 1.5 + rng() * 3.8 : 0.4 + rng() * 1.4;
            const frontX = isMainBlvdWest
              ? bcxAtZ - 14.2 - setback
              : bcxAtZ + 14.2 + setback;
            cx = isMainBlvdWest ? frontX - bw * 0.5 : frontX + bw * 0.5;
            rotY = Math.atan(getBoulevardSlope(cz)) * 0.85;
          }

          const xMin = cx - bw * 0.5;
          const xMax = cx + bw * 0.5;
          const zMin = cz - bd * 0.5;
          const zMax = cz + bd * 0.5;

          if (!isClearOfBillboards(xMin, xMax, zMin, zMax)) {
            if (isMainBlvdWest && sx === subCols - 1) {
              cx -= 5.8;
              bw = Math.max(8.5, bw - 2.0);
            } else if (isMainBlvdEast && sx === 0) {
              cx += 5.8;
              bw = Math.max(8.5, bw - 2.0);
            } else {
              continue;
            }
          }

          let baseHeight;
          if (isFarNorth && (col === 2 || col === 3)) {
            baseHeight = 68 + rng() * 52;
          } else if (touchesBlvd) {
            baseHeight = 36 + rng() * 44;
          } else if (col === 1 || col === 4) {
            baseHeight = 24 + rng() * 48;
          } else {
            baseHeight = 28 + rng() * 38;
          }

          bw *= 0.88 + rng() * 0.1;
          bd *= 0.88 + rng() * 0.1;

          const variant = (col * 3 + row * 2 + sx + sz + Math.floor(rng() * 2)) % 4;
          const accentHex = CROWN_ACCENTS[(col + row * 2 + sx + sz) % CROWN_ACCENTS.length];
          const blvdFacing = isMainBlvdWest && sx === subCols - 1 ? -1 : isMainBlvdEast && sx === 0 ? 1 : 0;

          // Architectural silhouette variety: tapered ziggurats, slanted octagonal spires,
          // cylindrical glass high-rises, and stepped cantilevered rectangular towers!
          let shape = "rect";
          if (baseHeight > 44 && Math.min(bw, bd) >= 9.0) {
            if (
              (col === 2 && row === 1 && sx === subCols - 1 && sz === 0) ||
              (col === 3 && row === 3 && sx === 0 && sz === 1) ||
              (col === 3 && row === 0 && sx === 1 && sz === 0)
            ) {
              shape = "cylindrical";
            } else if (
              (col === 2 && row === 0 && sx === 1 && sz === 1) ||
              (col === 3 && row === 1 && sx === 1 && sz === 1) ||
              (col === 2 && row === 3 && sx === 1 && sz === 0) ||
              (!touchesBlvd && rng() < 0.24)
            ) {
              shape = "ziggurat";
            } else if (
              (col === 2 && row === 2 && sx === 1 && sz === 0) ||
              (col === 3 && row === 4 && sx === 0 && sz === 0) ||
              (col === 2 && row === 1 && sx === 0 && sz === 1) ||
              (!touchesBlvd && rng() < 0.24)
            ) {
              shape = "octagonal";
            }
          }

          // Bold diagonal yaw rotations on ~35% of non-shopfront towers to shatter the 90° box grid!
          const useShopfront = touchesBlvd && row >= 1 && row <= 4;
          if (!useShopfront && (shape === "ziggurat" || shape === "octagonal" || rng() < 0.34)) {
            const sign = rng() < 0.5 ? -1 : 1;
            rotY = sign * (0.28 + rng() * 0.48); // 16°..44° diagonal orientation
          }

          addSkyscraper({
            cx,
            cz,
            w: bw,
            d: bd,
            height: baseHeight,
            variant,
            accentHex,
            boulevardFacing: blvdFacing,
            addSign: touchesBlvd && shape === "rect" && rng() < 0.85,
            shape,
            addShopfront: useShopfront,
            rotY,
          });
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // 4. OUTER PERIMETER GUARDRAILS + ICONIC 140m TOKYO BROADCAST SPIRE SKYLINE
  //    (Strictly outside ±144m road grid so ZERO road/traffic collisions!)
  // --------------------------------------------------------------------------
  colliders.push(
    { xMin: -152, xMax: -137.5, zMin: -148, zMax: 148, yMax: 24, tag: "barrier" },
    { xMin: 137.5, xMax: 152, zMin: -148, zMax: 148, yMax: 24, tag: "barrier" },
    { xMin: -148, xMax: 148, zMin: -152, zMax: -138.0, yMax: 24, tag: "barrier" },
    { xMin: -148, xMax: 148, zMin: 138.0, zMax: 152, yMax: 24, tag: "barrier" }
  );

  // Iconic Tokyo-style Tapered Broadcast Spire / Observation Tower at (X=3.5, Z=-146.5, H=140m)
  const spireX = 3.5;
  const spireZ = -146.5;
  // Base concrete pedestal & 4 angled tapered steel lattice buttress legs (y = 0..56m)
  podiumBucket.push(spireX, 4.0, spireZ, 18.0, 8.0, 18.0, 0, 0, 0, 0x262f3d);
  const legOffsets = [
    [-6.2, -6.2, 0.14, -0.14],
    [6.2, -6.2, 0.14, 0.14],
    [-6.2, 6.2, -0.14, -0.14],
    [6.2, 6.2, -0.14, 0.14],
  ];
  for (let i = 0; i < legOffsets.length; i += 1) {
    const [ox, oz, rx, rz] = legOffsets[i];
    steelBucket.push(spireX + ox * 0.62, 32.0, spireZ + oz * 0.62, 1.8, 54.0, 1.8, rx, 0, rz, 0x3b4658);
  }
  // Central tapered cylindrical core & observation decks
  cylinderTowerBucket.push(spireX, 44.0, spireZ, 6.4, 72.0, 6.4, 0, 0, 0, 0xffffff);
  // Lower main observation gallery (Y = 66m, glowing warm-gold panoramic ring)
  podiumBucket.push(spireX, 66.0, spireZ, 14.5, 5.2, 14.5, 0, Math.PI * 0.25, 0, 0x2b3646);
  accentLightBucket.push(spireX, 66.0, spireZ + 7.4, 10.6, 0.55, 0.25, 0, 0, 0, 0xffd280);
  accentLightBucket.push(spireX, 66.0, spireZ - 7.4, 10.6, 0.55, 0.25, 0, 0, 0, 0xffd280);
  // Upper tapered truss shaft (Y = 70..102m)
  steelBucket.push(spireX, 85.0, spireZ, 3.6, 34.0, 3.6, 0, Math.PI * 0.25, 0, 0x424e62);
  // Upper sky-deck pod (Y = 98m, soft cyan/white beacon ring)
  podiumBucket.push(spireX, 98.5, spireZ, 9.6, 4.0, 9.6, 0, Math.PI * 0.25, 0, 0x2a3545);
  accentLightBucket.push(spireX, 98.5, spireZ + 4.9, 7.2, 0.45, 0.22, 0, 0, 0, 0x9ceeff);
  // Tall tapering broadcast antenna needle (Y = 100..140m) + pulsing crimson aviation beacons
  steelBucket.push(spireX, 114.0, spireZ, 1.6, 28.0, 1.6, 0, 0, 0, 0x525f75);
  steelBucket.push(spireX, 132.0, spireZ, 0.55, 18.0, 0.55, 0, 0, 0, 0x62708a);
  for (const beaconY of [118, 130, 141.2]) {
    accentLightBucket.push(spireX, beaconY, spireZ, 0.72, 0.72, 0.72, 0, 0, 0, 0xff2640);
    lightHaloBucket.push(spireX, beaconY, spireZ, 7.2, 7.2, 1, 0, 0, 0, 0xff2640);
  }

  // Flanking far-north misty skyline towers behind the perimeter (ziggurat + cylindrical spire)
  addSkyscraper({ cx: -28, cz: -158, w: 20, d: 18, height: 112, variant: 1, accentHex: 0xffcf7d, shape: "ziggurat" });
  addSkyscraper({ cx: 30, cz: -158, w: 18, d: 18, height: 102, variant: 3, accentHex: 0x8ce8ff, shape: "octagonal" });

  // West & East outer rim silhouette towers
  for (let z = -126; z <= 126; z += 36) {
    addSkyscraper({
      cx: -149,
      cz: z,
      w: 16,
      d: 22,
      height: 44 + rng() * 44,
      variant: Math.floor(rng() * 4),
      accentHex: CROWN_ACCENTS[Math.floor(rng() * CROWN_ACCENTS.length)],
    });
    addSkyscraper({
      cx: 149,
      cz: z,
      w: 16,
      d: 22,
      height: 44 + rng() * 44,
      variant: Math.floor(rng() * 4),
      accentHex: CROWN_ACCENTS[Math.floor(rng() * CROWN_ACCENTS.length)],
    });
  }

  // --------------------------------------------------------------------------
  // 5. CURVED-BOULEVARD STREETLAMPS, VOLUMETRIC HALOS & TRAFFIC-LIGHT GANTRIES
  // --------------------------------------------------------------------------
  for (let z = -124; z <= 124; z += 16) {
    const inCrossStreet = hRoads.some((rz) => Math.abs(z - rz) < H_HALF + 2.5);
    if (inCrossStreet) continue;

    const bcx = getBoulevardCenterX(z);
    const yaw = Math.atan(getBoulevardSlope(z));
    for (const side of [-1, 1]) {
      const poleX = bcx + side * 13.0;
      const poleH = 6.9;
      steelBucket.push(poleX, WORLD.SIDEWALK_Y + poleH * 0.5, z, 0.22, poleH, 0.22, 0, yaw, 0, 0x303948);
      const armX = bcx + side * 11.65;
      steelBucket.push(armX, WORLD.SIDEWALK_Y + poleH + 0.14, z, 2.9, 0.15, 0.18, 0, yaw, side * 0.12, 0x394354);

      const lampX = bcx + side * 10.4;
      const lampY = WORLD.SIDEWALK_Y + poleH + 0.16;
      const isEdenNear = side === 1 && z >= -34 && z <= -10;
      const lampCol = isEdenNear ? 0xd8f4ff : 0xffe2b0;
      accentLightBucket.push(lampX, lampY, z, 1.15, 0.12, 0.28, 0, yaw, 0, lampCol);
      lightHaloBucket.push(lampX, lampY - 0.12, z, 4.6, 4.6, 1, 0, 0, 0, lampCol);
    }
  }

  // Secondary avenue streetlamps along X = ±64
  for (const roadX of [-64, 64]) {
    for (let z = -76; z <= 76; z += 24) {
      if (hRoads.some((rz) => Math.abs(z - rz) < H_HALF + 3)) continue;
      for (const side of [-1, 1]) {
        const poleX = roadX + side * 9.0;
        steelBucket.push(poleX, WORLD.SIDEWALK_Y + 3.1, z, 0.18, 6.2, 0.18, 0, 0, 0, 0x2e3746);
        steelBucket.push(roadX + side * 7.8, WORLD.SIDEWALK_Y + 6.25, z, 2.4, 0.14, 0.16, 0, 0, 0, 0x364050);
        const lx = roadX + side * 6.8;
        const ly = WORLD.SIDEWALK_Y + 6.18;
        accentLightBucket.push(lx, ly, z, 0.92, 0.1, 0.24, 0, 0, 0, 0xffe0a8);
        lightHaloBucket.push(lx, ly - 0.08, z, 3.8, 3.8, 1, 0, 0, 0, 0xffe0a8);
      }
    }
  }

  // Overhead Traffic-Light Gantries curving with the main boulevard intersections (Z = -48, 0, 48)
  const gantryIntersections = [-48, 0, 48];
  for (let gi = 0; gi < gantryIntersections.length; gi += 1) {
    const iz = gantryIntersections[gi];
    const gantryZ = iz + 9.2;
    const gantryY = 6.9;
    const bcx = getBoulevardCenterX(gantryZ);
    const yaw = Math.atan(getBoulevardSlope(gantryZ));
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    steelBucket.push(bcx - 12.8 * cosY, WORLD.SIDEWALK_Y + gantryY * 0.5, gantryZ + 12.8 * sinY, 0.42, gantryY, 0.42, 0, yaw, 0, 0x2c3442);
    steelBucket.push(bcx + 12.8 * cosY, WORLD.SIDEWALK_Y + gantryY * 0.5, gantryZ - 12.8 * sinY, 0.42, gantryY, 0.42, 0, yaw, 0, 0x2c3442);
    steelBucket.push(bcx, gantryY + 0.2, gantryZ, 26.2, 0.42, 0.38, 0, yaw, 0, 0x343e4f);
    steelBucket.push(bcx, gantryY + 0.82, gantryZ, 26.2, 0.2, 0.34, 0, yaw, 0, 0x2c3544);

    const laneXs = [-5.4, 0, 5.4];
    for (let li = 0; li < laneXs.length; li += 1) {
      const lxOff = laneXs[li];
      const lx = bcx + lxOff * cosY;
      const lz = gantryZ - lxOff * sinY;
      podiumBucket.push(lx, gantryY - 0.55, lz + 0.15, 0.52, 1.32, 0.38, 0, yaw, 0, 0x161b24);
      trafficSignalSpecs.push(
        { x: lx, y: gantryY - 0.18, z: lz + 0.38, axis: "ns", phaseOffset: gi * 4.5, bulb: "r" },
        { x: lx, y: gantryY - 0.55, z: lz + 0.38, axis: "ns", phaseOffset: gi * 4.5, bulb: "a" },
        { x: lx, y: gantryY - 0.92, z: lz + 0.38, axis: "ns", phaseOffset: gi * 4.5, bulb: "g" }
      );
      lightHaloBucket.push(lx, gantryY - 0.55, lz + 0.52, 2.2, 2.2, 1, 0, 0, 0, gi === 1 ? 0xff4444 : 0x55ff99);
    }

    if (iz === 0) {
      overheadSignBuckets[1].push(bcx, gantryY + 1.85, gantryZ + 0.22, 7.6, 3.2, 1, 0, yaw, 0, 0xffffff);
    }
  }

  // --------------------------------------------------------------------------
  // 6. SLEEK ARCHITECTURAL STEEL-AND-GLASS ELEVATED SKYBRIDGES (CURVE-ALIGNED & SKEWED)
  // --------------------------------------------------------------------------
  const skybridges = [
    { z: -42, y: 12.6, height: 3.6, depth: 4.8, accent: 0xffe2b0, rotY: Math.atan(getBoulevardSlope(-42)) },
    { z: -84, y: 23.5, height: 3.8, depth: 5.2, accent: 0x9ce8ff, rotY: -0.2 },
    { z: 34, y: 19.2, height: 3.4, depth: 4.4, accent: 0xffd296, rotY: 0.16 },
  ];

  for (let i = 0; i < skybridges.length; i += 1) {
    const sb = skybridges[i];
    const spanW = 35.0;
    const bcx = getBoulevardCenterX(sb.z);
    const cosY = Math.cos(sb.rotY);
    const sinY = Math.sin(sb.rotY);
    steelBucket.push(bcx, sb.y - sb.height * 0.5, sb.z, spanW, 0.72, sb.depth, 0, sb.rotY, 0, 0x2a3342);
    steelBucket.push(bcx, sb.y + sb.height * 0.5, sb.z, spanW, 0.62, sb.depth, 0, sb.rotY, 0, 0x2a3342);
    for (let rx = -14; rx <= 14; rx += 4) {
      const fz = sb.depth * 0.5;
      steelBucket.push(bcx + rx * cosY + fz * sinY, sb.y, sb.z - rx * sinY + fz * cosY, 0.22, sb.height, 0.22, 0, sb.rotY, 0, 0x394456);
      steelBucket.push(bcx + rx * cosY - fz * sinY, sb.y, sb.z - rx * sinY - fz * cosY, 0.22, sb.height, 0.22, 0, sb.rotY, 0, 0x394456);
    }
    skybridgeGlassBucket.push(bcx, sb.y, sb.z, spanW - 1.0, sb.height - 0.7, sb.depth - 0.5, 0, sb.rotY, 0, sb.accent);
    accentLightBucket.push(
      bcx + (sb.depth * 0.5) * sinY,
      sb.y - sb.height * 0.5 - 0.08,
      sb.z + (sb.depth * 0.5) * cosY,
      spanW - 3,
      0.1,
      0.1,
      0,
      sb.rotY,
      0,
      sb.accent
    );
  }

  // --------------------------------------------------------------------------
  // 6B. SWEEPING S-CURVED ELEVATED SHUTO EXPRESSWAY VIADUCTS (MERGED, +3 DRAW CALLS)
  // --------------------------------------------------------------------------
  const viaductDeckGeos = [];
  const viaductLightGeos = [];
  const viaductEntries = [
    { pts: WORLD.VIADUCT_CURVES.viaductA, accentHex: 0xffb35c },
    { pts: WORLD.VIADUCT_CURVES.viaductB, accentHex: 0x6ae8ff },
  ];

  function buildViaductRibbon(controlPoints, deckWidth = 9.2, deckThick = 1.15, parapetH = 1.05, segs = 44) {
    const curvePts = controlPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const curve = new THREE.CatmullRomCurve3(curvePts, false, "catmullrom", 0.5);
    const up = new THREE.Vector3(0, 1, 0);
    const halfW = deckWidth * 0.5;
    const pThick = 0.42;

    const dPos = [];
    const dNrm = [];
    const dIdx = [];
    const lPos = [];
    const lNrm = [];
    const lIdx = [];

    function pushBoxSlice(targetPos, targetNrm, targetIdx, p0, p1, right0, right1, x0, x1, y0, y1) {
      const base = targetPos.length / 3;
      const c = [
        [p0.x + right0.x * x0, p0.y + y0, p0.z + right0.z * x0],
        [p0.x + right0.x * x1, p0.y + y0, p0.z + right0.z * x1],
        [p0.x + right0.x * x1, p0.y + y1, p0.z + right0.z * x1],
        [p0.x + right0.x * x0, p0.y + y1, p0.z + right0.z * x0],
        [p1.x + right1.x * x0, p1.y + y0, p1.z + right1.z * x0],
        [p1.x + right1.x * x1, p1.y + y0, p1.z + right1.z * x1],
        [p1.x + right1.x * x1, p1.y + y1, p1.z + right1.z * x1],
        [p1.x + right1.x * x0, p1.y + y1, p1.z + right1.z * x0],
      ];
      for (let k = 0; k < 8; k += 1) {
        targetPos.push(c[k][0], c[k][1], c[k][2]);
        targetNrm.push(0, k % 4 >= 2 ? 1 : -1, 0);
      }
      const faces = [
        [3, 2, 6], [3, 6, 7],
        [0, 5, 1], [0, 4, 5],
        [0, 3, 7], [0, 7, 4],
        [1, 6, 2], [1, 5, 6],
      ];
      for (let f = 0; f < faces.length; f += 1) {
        targetIdx.push(base + faces[f][0], base + faces[f][1], base + faces[f][2]);
      }
    }

    const pts = [];
    const rights = [];
    for (let s = 0; s <= segs; s += 1) {
      const t = s / segs;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      const r = new THREE.Vector3().crossVectors(tan, up);
      if (r.lengthSq() < 1e-5) r.set(1, 0, 0);
      else r.normalize();
      pts.push(p);
      rights.push(r);
    }

    for (let s = 0; s < segs; s += 1) {
      const p0 = pts[s];
      const p1 = pts[s + 1];
      const r0 = rights[s];
      const r1 = rights[s + 1];
      pushBoxSlice(dPos, dNrm, dIdx, p0, p1, r0, r1, -halfW, halfW, -deckThick, 0);
      pushBoxSlice(dPos, dNrm, dIdx, p0, p1, r0, r1, -halfW, -halfW + pThick, 0, parapetH);
      pushBoxSlice(dPos, dNrm, dIdx, p0, p1, r0, r1, halfW - pThick, halfW, 0, parapetH);
      pushBoxSlice(lPos, lNrm, lIdx, p0, p1, r0, r1, -halfW - 0.08, -halfW + 0.02, parapetH * 0.46, parapetH * 0.66);
      pushBoxSlice(lPos, lNrm, lIdx, p0, p1, r0, r1, halfW - 0.02, halfW + 0.08, parapetH * 0.46, parapetH * 0.66);
    }

    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute("position", new THREE.Float32BufferAttribute(dPos, 3));
    deckGeo.setAttribute("normal", new THREE.Float32BufferAttribute(dNrm, 3));
    deckGeo.setIndex(dIdx);
    deckGeo.computeVertexNormals();

    const lightGeo = new THREE.BufferGeometry();
    lightGeo.setAttribute("position", new THREE.Float32BufferAttribute(lPos, 3));
    lightGeo.setAttribute("normal", new THREE.Float32BufferAttribute(lNrm, 3));
    lightGeo.setIndex(lIdx);
    lightGeo.computeVertexNormals();

    const totalLen = curve.getLength();
    const pierCount = Math.max(4, Math.floor(totalLen / 26));
    for (let pi = 1; pi < pierCount; pi += 1) {
      const t = pi / pierCount;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const yaw = Math.atan2(tan.x, tan.z);

      const clearMain = Math.abs(p.x - getBoulevardCenterX(p.z)) > 14.2;
      const clearSec = Math.abs(Math.abs(p.x) - 64) > 10.5;
      const clearH = hRoads.every((rz) => Math.abs(p.z - rz) > 11.0);
      if (clearMain && clearSec && clearH) {
        const pierH = Math.max(4, p.y - deckThick);
        podiumBucket.push(p.x, pierH * 0.5, p.z, 2.2, pierH, 2.2, 0, yaw, 0, 0x262e3c);
        steelBucket.push(p.x, p.y - deckThick - 0.55, p.z, deckWidth + 0.3, 1.1, 2.8, 0, yaw, 0, 0x303a4b);
      }
    }

    return { deckGeo, lightGeo };
  }

  for (let vi = 0; vi < viaductEntries.length; vi += 1) {
    const entry = viaductEntries[vi];
    const { deckGeo, lightGeo } = buildViaductRibbon(entry.pts);
    geometriesToDispose.push(deckGeo, lightGeo);
    viaductDeckGeos.push(deckGeo);
    viaductLightGeos.push({ geo: lightGeo, color: entry.accentHex });
  }

  const viaductDeckMat = new THREE.MeshStandardMaterial({
    color: 0x252d3a,
    roughness: 0.72,
    metalness: 0.16,
    envMapIntensity: 0.65,
  });
  injectWorldModeShader(viaductDeckMat, sharedUniforms, { gridScale: 0.55, interiorDim: 0.18 });
  materialsToDispose.push(viaductDeckMat);
  for (let vi = 0; vi < viaductDeckGeos.length; vi += 1) {
    const mesh = new THREE.Mesh(viaductDeckGeos[vi], viaductDeckMat);
    mesh.name = `shuto-viaduct-deck-${vi}`;
    group.add(mesh);
  }
  for (let vi = 0; vi < viaductLightGeos.length; vi += 1) {
    const lightMat = new THREE.MeshStandardMaterial({
      color: viaductLightGeos[vi].color,
      emissive: new THREE.Color(viaductLightGeos[vi].color),
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.1,
    });
    injectWorldModeShader(lightMat, sharedUniforms, { gridScale: 0.9 });
    materialsToDispose.push(lightMat);
    const lMesh = new THREE.Mesh(viaductLightGeos[vi].geo, lightMat);
    lMesh.name = `shuto-viaduct-rail-${vi}`;
    group.add(lMesh);
  }

  // --------------------------------------------------------------------------
  // 7. 5 ARCHITECTURAL LED MEDIA PROJECT BILLBOARDS (FROM WORLD.PROJECT_BILLBOARD_SLOTS)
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

    const resolvedName = proj?.title || slot.name;
    const resolvedUrl = proj?.url || proj?.link || slot.url;
    const resolvedLinkText = proj?.linkText || "Code";

    landmarks.push({
      id: slot.id,
      name: resolvedName,
      title: proj?.title || slot.title || slot.name,
      x: slot.x,
      y: slot.y,
      z: slot.z,
      color: slot.color,
      url: resolvedUrl,
      linkText: resolvedLinkText,
    });

    const tex = texturePack.projectBillboards[i];

    const panelGeo = new THREE.PlaneGeometry(slot.width, slot.height);
    geometriesToDispose.push(panelGeo);
    const panelMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x1a1f28),
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.88,
      roughness: 0.22,
      metalness: 0.14,
      envMapIntensity: 0.85,
      side: THREE.FrontSide,
    });
    injectWorldModeShader(panelMat, sharedUniforms, {
      gridScale: 0.85,
      wireframeStrength: 0.45,
      iridescentStrength: 0.45,
      interiorDim: 0.62,
    });
    materialsToDispose.push(panelMat);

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
      id: slot.id,
      name: resolvedName,
      url: resolvedUrl,
      linkText: resolvedLinkText,
      color: slot.color,
      hovered: false,
    };
    group.add(panelMesh);
    billboardMeshes.push(panelMesh);

    // Sleek dark anodized-aluminum architectural LED cabinet housing (no loud neon outer frame!)
    const backOffsetX = -Math.sin(slot.rotationY) * 0.28;
    const backOffsetZ = -Math.cos(slot.rotationY) * 0.28;
    podiumBucket.push(
      bx + backOffsetX,
      by,
      bz + backOffsetZ,
      slot.width + 0.65,
      slot.height + 0.65,
      0.48,
      0,
      slot.rotationY,
      0,
      0x1a202b
    );
    // Top/bottom brushed dark-steel fascia hood bezels
    steelBucket.push(
      bx + backOffsetX * 0.15,
      by + slot.height * 0.5 + 0.24,
      bz + backOffsetZ * 0.15,
      slot.width + 0.72,
      0.22,
      0.56,
      0,
      slot.rotationY,
      0,
      0x2b3444
    );
    steelBucket.push(
      bx + backOffsetX * 0.15,
      by - slot.height * 0.5 - 0.24,
      bz + backOffsetZ * 0.15,
      slot.width + 0.72,
      0.22,
      0.56,
      0,
      slot.rotationY,
      0,
      0x2b3444
    );

    // Structural steel mounting trusses anchoring billboard cleanly into host tower/mast
    if (slot.mount === "facade") {
      const dirToWall = slot.side === "left" ? -1 : 1;
      const strutMidX = bx + dirToWall * 4.5;
      steelBucket.push(strutMidX, by + 2.2, bz - 0.5, 9.0, 0.34, 0.34, 0, 0, 0, 0x2c3648);
      steelBucket.push(strutMidX, by - 2.2, bz - 0.5, 9.0, 0.34, 0.34, 0, 0, 0, 0x2c3648);
    } else if (slot.mount === "cantilever") {
      const dx = slot.anchorX - bx;
      const dz = slot.anchorZ - bz;
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      steelBucket.push((bx + slot.anchorX) * 0.5, by + 2.1, (bz + slot.anchorZ) * 0.5, 0.42, 0.42, len, 0, yaw, 0, 0x303a4d);
      steelBucket.push((bx + slot.anchorX) * 0.5, by - 2.1, (bz + slot.anchorZ) * 0.5, 0.42, 0.42, len, 0, yaw, 0, 0x303a4d);
      steelBucket.push(slot.anchorX, by * 0.5 + 1.5, slot.anchorZ, 0.65, by + 3.0, 0.65, 0, 0, 0, 0x293242);
    }
  }

  // --------------------------------------------------------------------------
  // 8. LUSH MISTY EDEN FALLS CASCADE DISTRICT (WORLD.WATERFALL_ZONE)
  // --------------------------------------------------------------------------
  // 8A. Natural Sculpted Stepped Mossy Dark-Basalt Rock Cliffs
  const MOSSY_ROCK_SHADES = [0x1f282e, 0x253033, 0x1d2b26, 0x2c363d, 0x222f2a];

  // Layered stepped cliff massif rising 26..35m behind the angled waterfall face
  for (let iz = -34; iz <= -10; iz += 2.6) {
    const uApprox = Math.max(0, Math.min(1, (iz + 27.3) / 17.0));
    const distFromCenter = Math.abs(iz + 18.8);
    const cliffFaceX = 25.6 + uApprox * 4.4 + Math.pow(distFromCenter / 13.0, 2) * 2.2;

    for (let layer = 0; layer < 3; layer += 1) {
      const bx = cliffFaceX + layer * 3.2 + (rng() - 0.5) * 1.1;
      const bz = iz + (rng() - 0.5) * 1.0;
      const topH = 24.0 + layer * 3.8 + (1.0 - Math.min(distFromCenter / 15.0, 1.0)) * 5.2 + rng() * 3.0;
      // Stack 2-3 organic craggy basalt boulders vertically for natural stratified cliff walls
      for (let tier = 0; tier < 3; tier += 1) {
        const tierFrac = (tier + 0.5) / 3;
        const ty = WORLD.SIDEWALK_Y + topH * tierFrac;
        const rx = (2.8 + rng() * 1.1) * (1.15 - tier * 0.14);
        const ry = (topH / 3) * (0.76 + rng() * 0.24);
        const rz = (2.6 + rng() * 1.0) * (1.1 - tier * 0.12);
        basaltBucket.push(
          bx + (rng() - 0.5) * 0.8,
          ty,
          bz + (rng() - 0.5) * 0.8,
          rx,
          ry,
          rz,
          (rng() - 0.5) * 0.28,
          rng() * Math.PI,
          (rng() - 0.5) * 0.28,
          MOSSY_ROCK_SHADES[Math.floor(rng() * MOSSY_ROCK_SHADES.length)]
        );
      }
    }
  }

  // Flanking mossy canyon rock shoulders & wet mid-cascade ledges
  const rockFeatures = [
    [21.4, -31.2, 8.5, 3.2, 9.2, 3.0],
    [23.8, -29.8, 13.5, 3.4, 13.8, 3.2],
    [19.2, -33.0, 4.2, 2.8, 4.6, 2.8],
    [24.2, -10.8, 8.2, 3.1, 8.8, 2.8],
    [27.2, -11.2, 13.2, 3.2, 13.2, 3.0],
    [21.4, -10.6, 3.8, 2.5, 4.0, 2.4],
    // Stepped mossy shelves behind the double waterfall kick
    [24.4, -22.5, 18.2, 2.4, 2.4, 3.2],
    [25.6, -18.8, 17.8, 2.6, 2.6, 3.4],
    [26.8, -14.8, 18.2, 2.4, 2.4, 3.2],
    [23.0, -21.0, 8.2, 2.2, 2.2, 3.0],
    [24.6, -16.4, 8.0, 2.2, 2.2, 3.0],
  ];
  for (let i = 0; i < rockFeatures.length; i += 1) {
    const [rx, rz, ry, sx, sy, sz] = rockFeatures[i];
    basaltBucket.push(rx, ry, rz, sx, sy, sz, 0.1, i * 0.9, -0.1, MOSSY_ROCK_SHADES[i % MOSSY_ROCK_SHADES.length]);
  }

  // Natural mossy boulders bordering the curved splash pool rim extending into Eden Falls shore
  for (let i = 0; i < 22; i += 1) {
    const t = i / 21;
    const bz = -29.0 + t * 19.6;
    const bx = 14.5 + t * 2.2 + Math.sin(t * Math.PI) * -1.4 + (rng() - 0.5) * 0.5;
    const rad = 0.85 + rng() * 0.72;
    basaltBucket.push(
      bx,
      WORLD.SIDEWALK_Y + rad * 0.52,
      bz,
      rad * 1.38,
      rad * 0.82,
      rad * 1.28,
      rng() * 0.4,
      rng() * Math.PI,
      rng() * 0.4,
      MOSSY_ROCK_SHADES[i % MOSSY_ROCK_SHADES.length]
    );
  }

  // Eden Falls upper cliff signage perched cleanly on cliff cornice
  overheadSignBuckets[0].push(26.2, 33.4, -18.8, 11.4, 4.4, 1, 0, -Math.PI * 0.5 + 0.24, 0, 0xffffff);
  steelBucket.push(27.2, 32.6, -22.6, 2.4, 0.32, 0.32, 0, 0, 0, 0x2c3646);
  steelBucket.push(28.0, 32.6, -15.0, 2.4, 0.32, 0.32, 0, 0, 0, 0x2c3646);

  // 8B. Broad Foamy Translucent Waterfall Curtain Mesh (1 draw call)
  const waterfallGeo = createWaterfallCurtainGeometry(THREE);
  geometriesToDispose.push(waterfallGeo);
  const waterfallMat = createWaterfallShaderMaterial(THREE, sharedUniforms);
  materialsToDispose.push(waterfallMat);
  const waterfallMesh = new THREE.Mesh(waterfallGeo, waterfallMat);
  waterfallMesh.name = "eden-falls-waterfall-curtain";
  group.add(waterfallMesh);

  // Expanded curved lagoon splash pool mesh (1 draw call)
  const poolGeo = new THREE.PlaneGeometry(14.5, 20.8);
  poolGeo.rotateX(-Math.PI * 0.5);
  geometriesToDispose.push(poolGeo);
  const poolMat = createSplashPoolShaderMaterial(THREE, sharedUniforms);
  materialsToDispose.push(poolMat);
  const poolMesh = new THREE.Mesh(poolGeo, poolMat);
  poolMesh.name = "eden-falls-splash-pool";
  poolMesh.position.set(19.6, WORLD.SIDEWALK_Y + 0.16, -18.8);
  poolMesh.rotation.y = 0.24;
  group.add(poolMesh);

  // 8D. Billowing Layered Soft Mist Clouds rolling off the splash pool (1 InstancedMesh)
  for (let i = 0; i < 38; i += 1) {
    const u = i / 37;
    const mz = -27.2 + u * 16.8 + (rng() - 0.5) * 1.4;
    const mx = 19.4 + u * 3.8 + (rng() - 0.5) * 3.4;
    const my = WORLD.SIDEWALK_Y + 1.0 + rng() * 3.2;
    const ms = 5.4 + rng() * 4.4;
    mistBucket.push(mx, my, mz, ms, ms * 0.88, 1, 0, 0, 0, 0xffffff);
  }

  // 8E. Realistic Botanical Alpha-Cutout Leafy Trees (multi-plane cross-cards!)
  const FOLIAGE_TINTS = [0xd8e8d2, 0xc2d8bc, 0xe4eed6, 0xb5ceaf, 0xcde0c4, 0xd4e2c2];

  /**
   * Emits a cluster of 4 intersecting angled alpha-cutout leafy branch cards at (cx, cy, cz).
   */
  function addLeafCluster(cx, cy, cz, size) {
    const yawBase = rng() * Math.PI;
    for (let k = 0; k < 4; k += 1) {
      const yaw = yawBase + (k * Math.PI) / 4 + (rng() - 0.5) * 0.28;
      const pitch = (rng() - 0.5) * 0.42;
      const roll = (rng() - 0.5) * 0.35;
      const ox = (rng() - 0.5) * size * 0.22;
      const oy = (rng() - 0.5) * size * 0.18;
      const oz = (rng() - 0.5) * size * 0.22;
      const s = size * (0.86 + rng() * 0.28);
      foliageCardBucket.push(
        cx + ox,
        cy + oy,
        cz + oz,
        s,
        s * (0.9 + rng() * 0.2),
        1,
        pitch,
        yaw,
        roll,
        FOLIAGE_TINTS[Math.floor(rng() * FOLIAGE_TINTS.length)]
      );
    }
  }

  function addBotanicalTree(tx, tz, scale) {
    const trunkH = (3.2 + rng() * 1.8) * scale;
    const leanX = (rng() - 0.5) * 0.12;
    const leanZ = (rng() - 0.5) * 0.12;
    treeTrunkBucket.push(
      tx,
      WORLD.SIDEWALK_Y + trunkH * 0.5,
      tz,
      scale * 0.9,
      trunkH,
      scale * 0.9,
      leanX,
      rng() * Math.PI,
      leanZ,
      0x2d241e
    );

    // 4-5 staggered multi-card botanical bough clusters creating natural irregular tree crown
    const topY = WORLD.SIDEWALK_Y + trunkH;
    addLeafCluster(tx, topY + 0.9 * scale, tz, 3.2 * scale);
    addLeafCluster(tx + 0.95 * scale, topY + 0.15 * scale, tz + 0.55 * scale, 2.7 * scale);
    addLeafCluster(tx - 0.9 * scale, topY + 0.25 * scale, tz - 0.5 * scale, 2.75 * scale);
    addLeafCluster(tx + 0.2 * scale, topY + 1.85 * scale, tz - 0.25 * scale, 2.35 * scale);
    addLeafCluster(tx - 0.35 * scale, topY - 0.35 * scale, tz + 0.85 * scale, 2.4 * scale);
  }

  // Trees flanking north/south Eden Falls shoulders + overhanging cliff crest + low rim ferns
  // (Center boulevard sightline Z in [-26.5, -13.5] stays completely open to the 31m waterfall!)
  const edenTrees = [
    [15.6, -10.8, 1.18],
    [18.8, -10.6, 1.28],
    [16.2, -13.0, 0.95],
    [22.0, -10.8, 1.12],
    [15.8, -27.4, 1.24],
    [16.4, -30.8, 1.32],
    [15.8, -34.4, 1.15],
    [19.4, -29.2, 1.26],
    [19.6, -33.2, 1.34],
    [22.4, -32.4, 1.15],
  ];
  for (let i = 0; i < edenTrees.length; i += 1) {
    addBotanicalTree(edenTrees[i][0], edenTrees[i][1], edenTrees[i][2]);
  }

  // Low leafy fern/shrub clusters bordering the splash pool edge (never obscure waterfall view)
  const rimShrubs = [
    [15.6, -15.4, 1.6],
    [15.8, -18.8, 1.5],
    [15.6, -22.2, 1.65],
    [16.0, -24.8, 1.6],
  ];
  for (let i = 0; i < rimShrubs.length; i += 1) {
    addLeafCluster(rimShrubs[i][0], WORLD.SIDEWALK_Y + 0.72, rimShrubs[i][1], rimShrubs[i][2]);
  }

  // Overhanging leafy foliage draping along the upper mossy basalt waterfall crest & ledges!
  const cliffFoliage = [
    [24.2, 24.0, -28.8, 4.2],
    [25.2, 29.5, -26.5, 4.6],
    [26.8, 30.8, -22.0, 4.4],
    [28.0, 30.6, -16.2, 4.4],
    [29.2, 29.2, -12.0, 4.6],
    [28.4, 22.8, -11.4, 3.8],
    [23.4, 16.5, -29.8, 3.6],
  ];
  for (let i = 0; i < cliffFoliage.length; i += 1) {
    addLeafCluster(cliffFoliage[i][0], cliffFoliage[i][1], cliffFoliage[i][2], cliffFoliage[i][3]);
  }

  // Curated sidewalk planter trees lining key boulevard corners
  const plazaTrees = [
    [-14.0, 13.5, 0.96],
    [-14.0, 34.5, 0.98],
    [14.0, 14.5, 0.94],
    [14.0, 34.0, 0.98],
    [-14.0, -35.0, 0.95],
    [14.0, -59.5, 0.98],
  ];
  for (let i = 0; i < plazaTrees.length; i += 1) {
    addBotanicalTree(plazaTrees[i][0], plazaTrees[i][1], plazaTrees[i][2]);
  }

  // Natural twilight accent lights illuminating Eden Falls splash mist & warm roadside foliage
  const waterfallLight = new THREE.PointLight(0x7be4f0, 22, 46, 1.25);
  waterfallLight.position.set(20.5, 11.5, -18.8);
  group.add(waterfallLight);

  const foliageLight = new THREE.PointLight(0xffcf8a, 14, 26, 1.3);
  foliageLight.position.set(16.8, 3.8, -12.2);
  group.add(foliageLight);

  // --------------------------------------------------------------------------
  // 9. MATERIALIZE ALL INSTANCED MESHES (~45 DRAW CALLS TOTAL, <= 52 BUDGET!)
  // --------------------------------------------------------------------------
  const interiorPack = createInteriorMappingPack(THREE);
  const facadeMaterials = [];

  // 9.1 — 4 Rectangular Skyscraper Facade InstancedMeshes (4 draw calls)
  const towerGeo = createTowerShaftGeometry(THREE);
  geometriesToDispose.push(towerGeo);

  for (let v = 0; v < 4; v += 1) {
    const mapTex = texturePack.facades[v];
    const emTex = texturePack.facadeEmissives?.[v] || mapTex;
    const roughTex = texturePack.facadeRoughness?.[v] || null;

    const mat = new THREE.MeshStandardMaterial({
      map: mapTex,
      emissiveMap: emTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 1.12,
      roughnessMap: roughTex,
      roughness: roughTex ? 0.92 : 0.34,
      metalness: v === 0 || v === 3 ? 0.44 : v === 1 ? 0.18 : 0.26,
      envMapIntensity: v === 0 || v === 3 ? 1.32 : 0.95,
    });
    injectWorldModeShader(mat, sharedUniforms, { gridScale: 0.72, interiorDim: 0.1 });
    interiorPack.applyToFacadeMaterial(mat, sharedUniforms, { variant: v });
    materialsToDispose.push(mat);
    facadeMaterials.push(mat);

    group.add(
      buildInstancedMesh(THREE, towerGeo, mat, facadeBuckets[v], {
        name: `skyscrapers-variant-${v}`,
      })
    );
  }

  // 9.2 — Cylindrical Glass High-Rises (1 draw call)
  const cylTowerGeo = createCylindricalTowerGeometry(THREE);
  geometriesToDispose.push(cylTowerGeo);
  const cylTowerMat = new THREE.MeshStandardMaterial({
    map: texturePack.facades[3],
    emissiveMap: texturePack.facadeEmissives?.[3] || texturePack.facades[3],
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 1.15,
    roughnessMap: texturePack.facadeRoughness?.[3] || null,
    roughness: 0.85,
    metalness: 0.48,
    envMapIntensity: 1.45,
  });
  injectWorldModeShader(cylTowerMat, sharedUniforms, { gridScale: 0.72, interiorDim: 0.1 });
  interiorPack.applyToFacadeMaterial(cylTowerMat, sharedUniforms, { variant: 3 });
  materialsToDispose.push(cylTowerMat);
  facadeMaterials.push(cylTowerMat);
  group.add(
    buildInstancedMesh(THREE, cylTowerGeo, cylTowerMat, cylinderTowerBucket, {
      name: "skyscrapers-cylindrical-glass",
    })
  );

  // 9.2B — Tapered Brutalist Arcology Ziggurats (1 draw call)
  const zigguratGeo = createZigguratTowerGeometry(THREE);
  geometriesToDispose.push(zigguratGeo);
  const zigguratMat = new THREE.MeshStandardMaterial({
    map: texturePack.facades[1],
    emissiveMap: texturePack.facadeEmissives?.[1] || texturePack.facades[1],
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 1.08,
    roughnessMap: texturePack.facadeRoughness?.[1] || null,
    roughness: 0.9,
    metalness: 0.24,
    envMapIntensity: 1.05,
  });
  injectWorldModeShader(zigguratMat, sharedUniforms, { gridScale: 0.72, interiorDim: 0.1 });
  interiorPack.applyToFacadeMaterial(zigguratMat, sharedUniforms, { variant: 1 });
  materialsToDispose.push(zigguratMat);
  facadeMaterials.push(zigguratMat);
  group.add(
    buildInstancedMesh(THREE, zigguratGeo, zigguratMat, zigguratTowerBucket, {
      name: "skyscrapers-ziggurat-arcology",
    })
  );

  // 9.2C — Chamfered Octagonal Slant-Crown Glass Spires (1 draw call)
  const octagonalGeo = createOctagonalSpireGeometry(THREE);
  geometriesToDispose.push(octagonalGeo);
  const octagonalMat = new THREE.MeshStandardMaterial({
    map: texturePack.facades[0],
    emissiveMap: texturePack.facadeEmissives?.[0] || texturePack.facades[0],
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 1.15,
    roughnessMap: texturePack.facadeRoughness?.[0] || null,
    roughness: 0.86,
    metalness: 0.46,
    envMapIntensity: 1.38,
  });
  injectWorldModeShader(octagonalMat, sharedUniforms, { gridScale: 0.72, interiorDim: 0.1 });
  interiorPack.applyToFacadeMaterial(octagonalMat, sharedUniforms, { variant: 0 });
  materialsToDispose.push(octagonalMat);
  facadeMaterials.push(octagonalMat);
  group.add(
    buildInstancedMesh(THREE, octagonalGeo, octagonalMat, octagonalSpireBucket, {
      name: "skyscrapers-octagonal-spire",
    })
  );

  // 9.2D — Rooftop Water Tanks, Satellite Dishes & Exterior Industrial Pipes/Ducts (3 draw calls)
  const waterTankGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
  geometriesToDispose.push(waterTankGeo);
  const waterTankMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.54,
    metalness: 0.48,
    envMapIntensity: 0.95,
  });
  injectWorldModeShader(waterTankMat, sharedUniforms, { gridScale: 1.2 });
  materialsToDispose.push(waterTankMat);
  group.add(
    buildInstancedMesh(THREE, waterTankGeo, waterTankMat, waterTankBucket, {
      useColor: true,
      name: "rooftop-water-tanks",
    })
  );

  const satDishGeo = createSatelliteDishGeometry(THREE);
  geometriesToDispose.push(satDishGeo);
  const satDishMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.46,
    metalness: 0.55,
    envMapIntensity: 1.05,
    side: THREE.DoubleSide,
  });
  injectWorldModeShader(satDishMat, sharedUniforms, { gridScale: 1.2 });
  materialsToDispose.push(satDishMat);
  group.add(
    buildInstancedMesh(THREE, satDishGeo, satDishMat, satelliteDishBucket, {
      useColor: true,
      name: "rooftop-satellite-dishes",
    })
  );

  const pipeGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
  geometriesToDispose.push(pipeGeo);
  const pipeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.46,
    metalness: 0.68,
    envMapIntensity: 1.05,
  });
  injectWorldModeShader(pipeMat, sharedUniforms, { gridScale: 1.2 });
  materialsToDispose.push(pipeMat);
  group.add(
    buildInstancedMesh(THREE, pipeGeo, pipeMat, pipeBucket, {
      useColor: true,
      name: "exterior-pipes-ducts",
    })
  );

  // 9.2E — Merged Web of 76+ Sagging Overhead Power & Fiber Cables (1 single draw call!)
  const cableWebGeo = createOverheadCableWebGeometry(THREE, rng);
  geometriesToDispose.push(cableWebGeo);
  const cableWebMat = new THREE.MeshStandardMaterial({
    color: 0x141820,
    roughness: 0.86,
    metalness: 0.12,
  });
  injectWorldModeShader(cableWebMat, sharedUniforms, { gridScale: 1.2, wireframeStrength: 0.85 });
  materialsToDispose.push(cableWebMat);
  const cableWebMesh = new THREE.Mesh(cableWebGeo, cableWebMat);
  cableWebMesh.name = "overhead-cable-web";
  group.add(cableWebMesh);

  // Shared unit BoxGeometry
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  geometriesToDispose.push(unitBoxGeo);

  // 9.3 — Warm Lived-In Tokyo Cyberpunk Street-Level Shopfronts (1 draw call)
  const shopfrontMat = new THREE.MeshStandardMaterial({
    map: texturePack.shopfrontAlbedo || texturePack.facades[0],
    emissiveMap: texturePack.shopfrontEmissive || texturePack.shopfrontAlbedo || texturePack.facades[0],
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.58,
    roughness: 0.22,
    metalness: 0.25,
    envMapIntensity: 1.25,
  });
  injectWorldModeShader(shopfrontMat, sharedUniforms, { gridScale: 0.9, interiorDim: 0.14 });
  materialsToDispose.push(shopfrontMat);
  group.add(
    buildInstancedMesh(THREE, towerGeo, shopfrontMat, shopfrontBucket, {
      name: "street-level-shopfronts",
    })
  );

  // 9.3B — Slanted Corrugated Metal Shop Awnings, Glowing Paper Lanterns, 24H Vending Machines & Sidewalk Spill (4 draw calls)
  const awningMat = new THREE.MeshStandardMaterial({
    map: texturePack.awningAlbedo || null,
    color: 0xffffff,
    roughness: 0.68,
    metalness: 0.34,
    envMapIntensity: 0.8,
  });
  injectWorldModeShader(awningMat, sharedUniforms, { gridScale: 1.1 });
  materialsToDispose.push(awningMat);
  group.add(
    buildInstancedMesh(THREE, unitBoxGeo, awningMat, awningBucket, {
      name: "shop-corrugated-awnings",
    })
  );

  const lanternGeo = new THREE.SphereGeometry(0.5, 10, 8);
  geometriesToDispose.push(lanternGeo);
  const lanternMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.32, 1.32, 1.32),
    toneMapped: false,
  });
  injectWorldModeShader(lanternMat, sharedUniforms, {
    gridScale: 1.2,
    wireframeStrength: 0.45,
    iridescentStrength: 0.45,
  });
  materialsToDispose.push(lanternMat);
  group.add(
    buildInstancedMesh(THREE, lanternGeo, lanternMat, lanternBucket, {
      useColor: true,
      name: "shop-paper-lanterns",
    })
  );

  const vendingGeo = createVendingMachineGeometry(THREE);
  geometriesToDispose.push(vendingGeo);
  const vendingMat = new THREE.MeshStandardMaterial({
    map: texturePack.vendingAlbedo || texturePack.shopfrontAlbedo,
    emissiveMap: texturePack.vendingEmissive || texturePack.vendingAlbedo,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.66,
    roughness: 0.28,
    metalness: 0.42,
    envMapIntensity: 0.95,
  });
  injectWorldModeShader(vendingMat, sharedUniforms, {
    gridScale: 1.2,
    wireframeStrength: 0.5,
    iridescentStrength: 0.4,
    interiorDim: 0.45,
  });
  materialsToDispose.push(vendingMat);
  group.add(
    buildInstancedMesh(THREE, vendingGeo, vendingMat, vendingBucket, {
      name: "street-vending-machines",
    })
  );

  const spillPlaneGeo = new THREE.PlaneGeometry(1, 1);
  geometriesToDispose.push(spillPlaneGeo);
  const shopSpillMat = new THREE.MeshBasicMaterial({
    map: texturePack.shopSpill || texturePack.lightHalo,
    color: 0xffb46e,
    transparent: true,
    opacity: 0.095,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  materialsToDispose.push(shopSpillMat);
  group.add(
    buildInstancedMesh(THREE, spillPlaneGeo, shopSpillMat, shopSpillBucket, {
      useColor: true,
      name: "sidewalk-light-spills",
    })
  );

  // 9.4 — Podiums, Beveled Curbs, Mechanical Penthouses & Media Cabinets (1 draw call -> total 7)
  const podiumMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.66,
    metalness: 0.18,
    envMapIntensity: 0.65,
  });
  injectWorldModeShader(podiumMat, sharedUniforms, { gridScale: 0.9 });
  materialsToDispose.push(podiumMat);
  group.add(
    buildInstancedMesh(THREE, unitBoxGeo, podiumMat, podiumBucket, {
      useColor: true,
      name: "city-podiums-curbs-penthouses",
    })
  );

  // 9.5 — Structural Steel (Broadcast Spire, Streetlamps, Bollards, Gantries, Trusses) (1 draw call -> total 8)
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.78,
    envMapIntensity: 1.25,
  });
  injectWorldModeShader(steelMat, sharedUniforms, { gridScale: 1.1 });
  materialsToDispose.push(steelMat);
  group.add(
    buildInstancedMesh(THREE, unitBoxGeo, steelMat, steelBucket, {
      useColor: true,
      name: "city-structural-steel",
    })
  );

  // 9.6 — Architectural Light Accents (Lamp Fixtures, Spire Beacons, Crown Rings) (1 draw call -> total 9)
  const accentLightMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.22, 1.22, 1.22),
    toneMapped: false,
  });
  injectWorldModeShader(accentLightMat, sharedUniforms, {
    gridScale: 1.0,
    wireframeStrength: 0.42,
    iridescentStrength: 0.45,
  });
  materialsToDispose.push(accentLightMat);
  group.add(
    buildInstancedMesh(THREE, unitBoxGeo, accentLightMat, accentLightBucket, {
      useColor: true,
      name: "city-architectural-lights",
    })
  );

  // 9.7 — Volumetric Radial Streetlamp & Beacon Light Halos (1 draw call -> total 10)
  const unitPlaneGeo = new THREE.PlaneGeometry(1, 1);
  geometriesToDispose.push(unitPlaneGeo);
  const haloMat = createLightHaloShaderMaterial(THREE, texturePack.lightHalo, sharedUniforms);
  materialsToDispose.push(haloMat);
  group.add(
    buildInstancedMesh(THREE, unitPlaneGeo, haloMat, lightHaloBucket, {
      useColor: true,
      name: "volumetric-light-halos",
    })
  );

  // 9.8 — Live Cycling Traffic Light Signal Pods (1 draw call -> total 11)
  const signalGeo = new THREE.SphereGeometry(0.14, 8, 6);
  geometriesToDispose.push(signalGeo);
  const signalMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.9, 1.9, 1.9),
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

  // 9.9 — Realistic Dark Rain-Dampened Concrete Sidewalk Blocks (1 draw call -> total 12)
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0x222833,
    roughnessMap: texturePack.roadRoughness,
    bumpMap: texturePack.roadBump,
    bumpScale: 0.045,
    roughness: 0.62,
    metalness: 0.08,
    envMapIntensity: 0.45,
  });
  injectWorldModeShader(sidewalkMat, sharedUniforms, { gridScale: 0.65 });
  materialsToDispose.push(sidewalkMat);
  group.add(
    buildInstancedMesh(THREE, unitBoxGeo, sidewalkMat, sidewalkBucket, {
      useColor: true,
      name: "city-sidewalks",
    })
  );

  if (swPos.length > 0) {
    const curvedSwGeo = new THREE.BufferGeometry();
    curvedSwGeo.setAttribute("position", new THREE.Float32BufferAttribute(swPos, 3));
    curvedSwGeo.setAttribute("normal", new THREE.Float32BufferAttribute(swNrm, 3));
    curvedSwGeo.setAttribute("uv", new THREE.Float32BufferAttribute(swUv, 2));
    curvedSwGeo.setIndex(swIdx);
    geometriesToDispose.push(curvedSwGeo);
    const curvedSwMesh = new THREE.Mesh(curvedSwGeo, sidewalkMat);
    curvedSwMesh.name = "curved-boulevard-sidewalks";
    group.add(curvedSwMesh);
  }

  // 9.10 — Elevated Steel-and-Glass Skybridge Enclosures (1 draw call -> total 13)
  const skybridgeGlassMat = new THREE.MeshStandardMaterial({
    color: 0x26384c,
    emissive: new THREE.Color(0x2e261a),
    emissiveIntensity: 0.55,
    roughness: 0.16,
    metalness: 0.55,
    envMapIntensity: 1.45,
    transparent: true,
    opacity: 0.82,
  });
  injectWorldModeShader(skybridgeGlassMat, sharedUniforms, { gridScale: 0.85 });
  materialsToDispose.push(skybridgeGlassMat);
  group.add(
    buildInstancedMesh(THREE, unitBoxGeo, skybridgeGlassMat, skybridgeGlassBucket, {
      useColor: true,
      name: "skybridges-glass",
    })
  );

  // 9.11 — Urban Signage: 7 Vertical (`signage[1..5, 8..9]`) + 4 Overhead (`signage[6..7, 10..11]`)
  const verticalSignTexIndices = [1, 2, 3, 4, 5, 8, 9];
  for (let i = 0; i < verticalSignBuckets.length; i += 1) {
    const tex = texturePack.signage[verticalSignTexIndices[i]] || texturePack.signage[0];
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: new THREE.Color(0.96, 0.96, 0.96),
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
    group.add(
      buildInstancedMesh(THREE, unitPlaneGeo, mat, verticalSignBuckets[i], {
        name: `vertical-neon-sign-${i}`,
      })
    );
  }

  const overheadSignTexIndices = [6, 7, 10, 11];
  for (let i = 0; i < overheadSignBuckets.length; i += 1) {
    const tex = texturePack.signage[overheadSignTexIndices[i]] || texturePack.signage[0];
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: new THREE.Color(0.88, 0.88, 0.88),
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
    group.add(
      buildInstancedMesh(THREE, unitPlaneGeo, mat, overheadSignBuckets[i], {
        name: `overhead-neon-sign-${i}`,
      })
    );
  }

  // 9.12 — Eden Falls Natural Sculpted Mossy Basalt Cliffs (1 draw call -> total with waterfall+pool = 28)
  const basaltGeo = createNaturalRockGeometry(THREE);
  geometriesToDispose.push(basaltGeo);
  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.08,
    envMapIntensity: 0.85,
    bumpMap: texturePack.roadBump,
    bumpScale: 0.16,
  });
  injectWorldModeShader(basaltMat, sharedUniforms, { gridScale: 0.8 });
  materialsToDispose.push(basaltMat);
  group.add(
    buildInstancedMesh(THREE, basaltGeo, basaltMat, basaltBucket, {
      useColor: true,
      name: "eden-falls-basalt-cliff",
    })
  );

  // 9.13 — Eden Falls Billowing Soft Mist Clouds (1 draw call -> total 29)
  const mistMat = createMistCloudShaderMaterial(THREE, texturePack.mistPuff, sharedUniforms);
  materialsToDispose.push(mistMat);
  group.add(
    buildInstancedMesh(THREE, unitPlaneGeo, mistMat, mistBucket, {
      name: "eden-falls-rising-mist",
    })
  );

  // 9.14 — Botanical Trees: Dark-Bark Trunks + Alpha-Cutout Leafy Branch Cards (2 draw calls -> total 31 < 40!)
  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.24, 1, 7);
  geometriesToDispose.push(trunkGeo);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.55,
  });
  injectWorldModeShader(trunkMat, sharedUniforms, { gridScale: 1.2 });
  materialsToDispose.push(trunkMat);
  group.add(
    buildInstancedMesh(THREE, trunkGeo, trunkMat, treeTrunkBucket, {
      useColor: true,
      name: "eden-falls-tree-trunks",
    })
  );

  const foliageCardGeo = createFoliageCardGeometry(THREE);
  geometriesToDispose.push(foliageCardGeo);
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texturePack.foliageAlbedo || texturePack.foliageAlpha,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.65,
  });
  injectWorldModeShader(foliageMat, sharedUniforms, {
    gridScale: 1.15,
    wireframeStrength: 0.72,
    iridescentStrength: 0.25,
  });
  materialsToDispose.push(foliageMat);
  group.add(
    buildInstancedMesh(THREE, foliageCardGeo, foliageMat, foliageCardBucket, {
      useColor: true,
      name: "eden-falls-botanical-foliage",
    })
  );

  // --------------------------------------------------------------------------
  // 10. ANIMATION LOOP (`update`) & CLEANUP (`dispose`)
  // --------------------------------------------------------------------------
  const tmpColor = new THREE.Color();
  const targetPrimary = new THREE.Color();
  const sigRedOn = new THREE.Color(0xff1838);
  const sigAmberOn = new THREE.Color(0xffb800);
  const sigGreenOn = new THREE.Color(0x00ff78);
  const sigOff = new THREE.Color(0x161b24);

  let lastSignalBucket = -1;

  /**
   * Per-frame animation syncing twilight fog/mist shaders, volumetric halos,
   * billboard shimmer, and live intersection traffic lights.
   */
  function update(dt, time, modePreset) {
    const t = Number.isFinite(time) ? time : 0;

    if (modePreset) {
      if (modePreset.fogColor) {
        waterfallMat.uniforms.uFogColor.value.set(modePreset.fogColor);
        poolMat.uniforms.uFogColor.value.set(modePreset.fogColor);
      }
      if (Number.isFinite(modePreset.fogDensity)) {
        waterfallMat.uniforms.uFogDensity.value = modePreset.fogDensity;
        poolMat.uniforms.uFogDensity.value = modePreset.fogDensity;
        mistMat.uniforms.uFogDensity.value = modePreset.fogDensity;
        haloMat.uniforms.uFogDensity.value = modePreset.fogDensity;
      }

      targetPrimary.set(modePreset.accentPrimary || "#ffe2b0");

      if (modePreset.id === "phosphor") {
        waterfallLight.color.setHex(0x00ff77);
        foliageLight.color.setHex(0x00f0ff);
        mistMat.uniforms.uMistColor.value.setHex(0x40e89a);
        haloMat.uniforms.uHaloIntensity.value = 0.28;
      } else if (modePreset.id === "legacy") {
        waterfallLight.color.setHSL((t * 0.08) % 1, 0.78, 0.62);
        foliageLight.color.setHSL((t * 0.08 + 0.35) % 1, 0.78, 0.62);
        mistMat.uniforms.uMistColor.value.setHex(0xc8c0ea);
        haloMat.uniforms.uHaloIntensity.value = 0.36;
      } else if (modePreset.id === "nocturne") {
        waterfallLight.color.setHex(0x3ce0ff);
        foliageLight.color.setHex(0x70ffd6);
        mistMat.uniforms.uMistColor.value.setHex(0x88b8d6);
        haloMat.uniforms.uHaloIntensity.value = 0.46;
      } else {
        // voltage (NIGHT_CITY — SHUTO / EDENFALL misty twilight)
        waterfallLight.color.setHex(0x88e6f2);
        foliageLight.color.setHex(0xffcf8a);
        mistMat.uniforms.uMistColor.value.setHex(0xcde0ea);
        haloMat.uniforms.uHaloIntensity.value = 0.42;
      }

      skybridgeGlassMat.emissive.lerp(
        modePreset.id === "voltage" ? tmpColor.setHex(0x3a3022) : targetPrimary,
        Math.min(1, (dt || 0.016) * 3.0)
      );
      skybridgeGlassMat.emissiveIntensity = modePreset.id === "phosphor" ? 0.52 : 0.36;
    }

    waterfallLight.intensity = 22 + Math.sin(t * 3.8) * 1.8 + Math.sin(t * 8.4) * 0.8;

    // Gentle stable illumination on the 5 architectural LED project billboards (with hover boost)
    for (let i = 0; i < billboardMeshes.length; i += 1) {
      const bm = billboardMeshes[i];
      const phase = bm.userData.phase;
      const baseEmissive = bm.userData.hovered ? 1.12 : 0.87;
      bm.material.emissiveIntensity = baseEmissive + 0.03 * Math.sin(t * 2.1 + phase);
    }

    // Live traffic light signal cycle (~2Hz update)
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

        if (!lit) tmpColor.copy(sigOff);
        else if (s.bulb === "r") tmpColor.copy(sigRedOn);
        else if (s.bulb === "a") tmpColor.copy(sigAmberOn);
        else tmpColor.copy(sigGreenOn);
        trafficSignalMesh.setColorAt(i, tmpColor);
      }
      if (trafficSignalMesh.instanceColor) {
        trafficSignalMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  function dispose() {
    interiorPack.dispose();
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
    billboardMeshes,
    waterfallZone: WORLD.WATERFALL_ZONE,
    update,
    dispose,
  };
}
