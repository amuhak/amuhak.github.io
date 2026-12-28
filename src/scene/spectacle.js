/**
 * @fileoverview Living Cyberpunk Spectacle (`createCitySpectacle`):
 * - Giant vertex-animated Holographic Koi School swimming gracefully over the Eden Falls lagoon
 * - Articulated 5-car High-Speed Shuto-09 Elevated Maglev Express gliding on a curved upper canyon guideway
 * - Subtle distant cloud-sheet storm lightning strictly during `NEO_TOKYO` (`nocturne`) rainstorms
 */

import { injectWorldModeShader } from "./contracts.js";

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

// ============================================================================
// 1. HOLOGRAPHIC KOI SHADERS & SCULPTED GEOMETRY
// ============================================================================

const KOI_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uPhase;

varying vec3 vLocalPos;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vec3 pos = position;

  // Tail weight: 0 at snout (z = -2.4), 1 at caudal tail fork (z = +2.4)
  float tailT = clamp((pos.z + 2.4) / 4.8, 0.0, 1.0);
  float swimWave = sin(uTime * 3.1 - pos.z * 1.4 + uPhase);
  float lateralAmp = pow(tailT, 1.65) * 0.42;

  // Subtle counter-sway near head for natural swimming silhouette
  float headSway = sin(uTime * 3.1 - 0.5 + uPhase) * (1.0 - tailT) * 0.055;
  pos.x += swimWave * lateralAmp + headSway;

  // Gentle vertical pectoral flutter on wide side fins
  float finMask = smoothstep(0.32, 0.85, abs(position.x)) * (1.0 - smoothstep(0.05, 0.9, abs(position.z + 0.65)));
  pos.y += sin(uTime * 4.4 + uPhase + pos.z * 1.2) * finMask * 0.09;

  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  vLocalPos = position;
  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const KOI_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uPhase;
uniform float uWireframeMix;
uniform float uIridescentMix;
uniform vec3 uAccentPrimary;
uniform vec3 uAccentSecondary;

varying vec3 vLocalPos;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  vec3 norm = normalize(vWorldNormal);
  float ndv = abs(dot(norm, viewDir));
  float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 2.1);

  // Subtle horizontal holographic scanlines scrolling upward
  float scan = 0.80 + 0.20 * sin(vWorldPos.y * 18.0 - uTime * 4.5);
  float fineGrid = 0.92 + 0.08 * sin(vLocalPos.z * 14.0 - uTime * 2.2);

  // Organic calico koi patches (warm orange-gold #ff7a2e + pearl cyan #38f4ff)
  float p1 = sin(vLocalPos.z * 2.15 + uPhase * 0.7) * cos(vLocalPos.y * 3.1 - vLocalPos.x * 1.9);
  float p2 = sin(vLocalPos.z * 3.4 - vLocalPos.x * 2.7 + 1.3);
  float patchMask = smoothstep(-0.15, 0.42, p1 * 0.68 + p2 * 0.32);

  vec3 koiOrange = vec3(0.98, 0.46, 0.16);
  vec3 koiPearlCyan = vec3(0.22, 0.92, 1.0);
  vec3 baseCol = mix(koiPearlCyan * 0.72, koiOrange, patchMask);

  // Subtle fin tip fade & iridescence
  float tailT = clamp((vLocalPos.z + 2.4) / 4.8, 0.0, 1.0);
  float finGlow = smoothstep(0.68, 1.0, tailT) * 0.18;
  baseCol = mix(baseCol, koiPearlCyan, finGlow);

  // Mode 03: GHOST_TERM emerald wireframe/scan hologram
  float wireAmt = clamp(uWireframeMix, 0.0, 1.0);
  if (wireAmt > 0.001) {
    float wireZ = smoothstep(0.84, 0.98, abs(sin(vLocalPos.z * 9.5)));
    float wireY = smoothstep(0.84, 0.98, abs(sin(vLocalPos.y * 11.5)));
    vec3 emerald = mix(vec3(0.0, 0.88, 0.40), uAccentPrimary, 0.45);
    vec3 wireCol = emerald * (0.35 + 0.65 * max(wireZ, wireY) + fresnel * 0.5);
    baseCol = mix(baseCol, wireCol, wireAmt);
  }

  // Mode 00: OG_2024 12-stop prismatic rainbow shimmer
  float iriAmt = clamp(uIridescentMix, 0.0, 1.0);
  if (iriAmt > 0.001) {
    float hueT = vLocalPos.z * 0.25 + vLocalPos.y * 0.4 + uTime * 0.28 + uPhase * 0.1;
    vec3 rainbow = 0.55 + 0.42 * cos(6.28318 * (hueT + vec3(0.0, 0.33, 0.67)));
    baseCol = mix(baseCol, rainbow * (0.65 + 0.35 * fresnel), iriAmt);
  }

  // Blend slightly with active accent rim so koi harmonizes with every world mode
  vec3 rimTint = mix(koiPearlCyan, uAccentSecondary, 0.25);
  vec3 col = (baseCol * (0.42 + 0.46 * fresnel) + rimTint * (0.28 * fresnel)) * scan * fineGrid;

  // Keep peak fragment RGB <= 1.05 to avoid bloom washout
  col = min(col, vec3(1.04));

  float alpha = clamp((0.36 + 0.60 * fresnel + patchMask * 0.14) * scan, 0.0, 0.90);
  // Soften snout/tail tip alpha slightly
  alpha *= smoothstep(0.0, 0.06, tailT) * (1.0 - smoothstep(0.96, 1.0, tailT) * 0.25);

  gl_FragColor = vec4(col, alpha);
}
`;

/**
 * Builds a smooth sculpted koi BufferGeometry oriented facing `-Z`
 * (`z ∈ [-2.4, +2.4]`), complete with dorsal crest, pectoral fins, and forked caudal tail.
 * (~360 vertices total)
 *
 * @param {typeof import('three')} THREE
 */
function buildKoiGeometry(THREE) {
  const positions = [];
  const indices = [];

  // Body tube: 16 stations x 14 ring verts = 224 verts + 2 caps = 226 verts
  const stations = 16;
  const ringSegs = 14;

  for (let i = 0; i < stations; i += 1) {
    const t = i / (stations - 1); // 0 = snout (-2.4), 1 = tail base (+1.75)
    const z = -2.4 + t * 4.15;

    // Teardrop koi silhouette: rounded blunt snout -> broad shoulders -> slender peduncle
    let rX = 0.08;
    let rY = 0.08;
    if (t < 0.3) {
      const s = t / 0.3;
      const profile = Math.sin(s * Math.PI * 0.5);
      rX = 0.04 + profile * 0.46;
      rY = 0.04 + profile * 0.54;
    } else {
      const s = (t - 0.3) / 0.7;
      const taper = Math.pow(1.0 - s, 1.25);
      rX = 0.075 + taper * 0.425;
      rY = 0.13 + taper * 0.45;
    }

    // Slight graceful dorsal arch
    const yArch = Math.sin(t * Math.PI) * 0.12;

    for (let j = 0; j < ringSegs; j += 1) {
      const theta = (j / ringSegs) * Math.PI * 2;
      const cx = Math.cos(theta);
      const sy = Math.sin(theta);
      // Slightly flatten belly
      const bellyScale = sy < 0 ? 0.78 : 1.05;
      const x = cx * rX;
      const y = sy * rY * bellyScale + yArch;
      positions.push(x, y, z);
    }
  }

  for (let i = 0; i < stations - 1; i += 1) {
    const row0 = i * ringSegs;
    const row1 = (i + 1) * ringSegs;
    for (let j = 0; j < ringSegs; j += 1) {
      const jn = (j + 1) % ringSegs;
      const a = row0 + j;
      const b = row1 + j;
      const c = row1 + jn;
      const d = row0 + jn;
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Snout cap
  const snoutIdx = positions.length / 3;
  positions.push(0, 0.02, -2.44);
  for (let j = 0; j < ringSegs; j += 1) {
    const jn = (j + 1) % ringSegs;
    indices.push(snoutIdx, jn, j);
  }

  // Tail peduncle cap
  const lastRow = (stations - 1) * ringSegs;
  const tailCapIdx = positions.length / 3;
  positions.push(0, 0.0, 1.78);
  for (let j = 0; j < ringSegs; j += 1) {
    const jn = (j + 1) % ringSegs;
    indices.push(tailCapIdx, lastRow + j, lastRow + jn);
  }

  function addQuad(p0, p1, p2, p3) {
    const base = positions.length / 3;
    positions.push(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2],
      p3[0], p3[1], p3[2]
    );
    indices.push(base, base + 1, base + 2);
    indices.push(base, base + 2, base + 3);
  }

  function addTri(p0, p1, p2) {
    const base = positions.length / 3;
    positions.push(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2]
    );
    indices.push(base, base + 1, base + 2);
  }

  // Flowing dorsal fin crest along back
  addQuad([0, 0.62, -0.78], [0, 1.04, -0.25], [0, 0.92, 0.52], [0, 0.34, 0.96]);
  addQuad([0, 0.62, -0.78], [0, 0.34, 0.96], [0, 0.48, 0.12], [0, 0.54, -0.42]);

  // Curved left & right pectoral fins (graceful swept fans)
  for (const side of [-1, 1]) {
    addQuad(
      [side * 0.42, -0.10, -1.18],
      [side * 1.18, -0.28, -0.68],
      [side * 1.06, -0.22, 0.08],
      [side * 0.44, -0.12, -0.32]
    );
    addTri(
      [side * 1.18, -0.28, -0.68],
      [side * 1.32, -0.31, -0.25],
      [side * 1.06, -0.22, 0.08]
    );

    // Smaller pelvic fins
    addTri(
      [side * 0.24, -0.34, 0.12],
      [side * 0.62, -0.48, 0.56],
      [side * 0.18, -0.28, 0.68]
    );
  }

  // Wide flared forked caudal tail fin (z ∈ [1.65, 2.40])
  // Upper lobe
  addQuad([0, 0.12, 1.62], [0, 0.86, 2.38], [0.06, 0.46, 2.22], [0, 0.02, 1.72]);
  addTri([0, 0.86, 2.38], [0, 0.34, 2.10], [0.06, 0.46, 2.22]);
  // Lower lobe
  addQuad([0, -0.02, 1.72], [-0.06, -0.42, 2.20], [0, -0.78, 2.36], [0, -0.12, 1.62]);
  addTri([0, -0.78, 2.36], [-0.06, -0.42, 2.20], [0, -0.28, 2.08]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an articulated aerodynamic maglev coach body.
 */
function buildMaglevNoseGeo(THREE, length, width, height, taperDir) {
  const geo = new THREE.BoxGeometry(width, height, length, 1, 2, 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Normalize along nose direction (0 at cabin join, 1 at tip)
    const along = taperDir > 0
      ? (z + length * 0.5) / length
      : (length * 0.5 - z) / length;
    if (along > 0.35) {
      const t = (along - 0.35) / 0.65;
      const sx = 1.0 - t * 0.42;
      const sy = y > 0 ? 1.0 - t * 0.58 : 1.0 - t * 0.14;
      const drop = y > 0 ? -t * height * 0.22 : 0;
      pos.setXYZ(i, x * sx, y * sy + drop, z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// 2. MASTER SPECTACLE FACTORY
// ============================================================================

/**
 * @param {typeof import('three')} THREE
 * @param {import('./contracts.js').SharedWorldUniforms} sharedUniforms
 */
export function createCitySpectacle(THREE, sharedUniforms) {
  const group = new THREE.Group();
  group.name = "city-spectacle";

  const geometries = [];
  const materials = [];
  const trackGeo = (g) => {
    geometries.push(g);
    return g;
  };
  const trackMat = (m) => {
    materials.push(m);
    return m;
  };

  // =========================================================================
  // A. GIANT HOLOGRAPHIC KOI SCHOOL OVER EDEN FALLS
  // =========================================================================
  const koiGroup = new THREE.Group();
  koiGroup.name = "eden-falls-holo-koi";
  group.add(koiGroup);

  const koiGeo = trackGeo(buildKoiGeometry(THREE));

  const koiConfigs = [
    {
      // Hero giant koi (~9.6m long) swimming wide elevated figure-8 right in front of Eden Falls
      scale: 2.0,
      cx: 17.5,
      cy: 11.4,
      cz: -13.5,
      rx: 6.4,
      rz: 7.2,
      ry: 2.1,
      speed: 0.24,
      phase: 0.0,
      figure8: true,
    },
    {
      // Companion koi 1
      scale: 1.15,
      cx: 18.8,
      cy: 9.0,
      cz: -12.0,
      rx: 5.2,
      rz: 5.8,
      ry: 1.4,
      speed: 0.30,
      phase: 2.1,
      figure8: false,
    },
    {
      // Companion koi 2
      scale: 0.95,
      cx: 16.0,
      cy: 13.6,
      cz: -14.8,
      rx: 4.8,
      rz: 5.5,
      ry: 1.25,
      speed: 0.27,
      phase: 4.2,
      figure8: false,
    },
  ];

  const koiEntries = koiConfigs.map((cfg) => {
    const mat = trackMat(
      new THREE.ShaderMaterial({
        vertexShader: KOI_VERTEX,
        fragmentShader: KOI_FRAGMENT,
        uniforms: {
          uTime: sharedUniforms.uTime,
          uPhase: { value: cfg.phase },
          uWireframeMix: sharedUniforms.uWireframeMix,
          uIridescentMix: sharedUniforms.uIridescentMix,
          uAccentPrimary: sharedUniforms.uAccentPrimary,
          uAccentSecondary: sharedUniforms.uAccentSecondary,
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    const mesh = new THREE.Mesh(koiGeo, mat);
    mesh.scale.setScalar(cfg.scale);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    koiGroup.add(mesh);
    return { mesh, cfg };
  });

  // =========================================================================
  // B. ELEVATED SHUTO-09 HIGH-SPEED MAGLEV EXPRESS TRAIN
  // =========================================================================
  const maglevGroup = new THREE.Group();
  maglevGroup.name = "shuto-maglev-express";
  group.add(maglevGroup);

  const maglevCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-142, 27.2, -32),
      new THREE.Vector3(-72, 28.4, -25),
      new THREE.Vector3(0, 29.0, -21),
      new THREE.Vector3(72, 28.2, -19),
      new THREE.Vector3(142, 26.8, -24),
    ],
    false,
    "catmullrom",
    0.5
  );

  // Twin-rail dark-gunmetal guideway beam
  const railMat = trackMat(
    injectWorldModeShader(
      new THREE.MeshStandardMaterial({
        color: 0x222938,
        roughness: 0.42,
        metalness: 0.72,
      }),
      sharedUniforms,
      { edgeStrength: 0.9 }
    )
  );

  const railStripMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x164452,
      emissive: 0x00d9ff,
      emissiveIntensity: 0.92,
      roughness: 0.25,
      metalness: 0.5,
    })
  );

  const pylonMat = trackMat(
    injectWorldModeShader(
      new THREE.MeshStandardMaterial({
        color: 0x2a3140,
        roughness: 0.68,
        metalness: 0.28,
      }),
      sharedUniforms,
      { edgeStrength: 0.7 }
    )
  );

  // Sleek rectangular-extruded guideway spine + thin cyan levitation strip underneath
  const railShape = new THREE.Shape();
  railShape.moveTo(-1.35, -0.58);
  railShape.lineTo(1.35, -0.58);
  railShape.lineTo(1.55, 0.08);
  railShape.lineTo(1.1, 0.34);
  railShape.lineTo(-1.1, 0.34);
  railShape.lineTo(-1.55, 0.08);
  railShape.closePath();

  const guidewayGeo = trackGeo(
    new THREE.ExtrudeGeometry(railShape, {
      steps: 56,
      bevelEnabled: false,
      extrudePath: maglevCurve,
    })
  );
  const guidewayMesh = new THREE.Mesh(guidewayGeo, railMat);
  maglevGroup.add(guidewayMesh);

  // Twin thin cyan levitation strips flanking the guideway underside
  const stripGeo = trackGeo(new THREE.TubeGeometry(maglevCurve, 56, 0.09, 6, false));
  const stripMesh = new THREE.Mesh(stripGeo, railStripMat);
  stripMesh.position.y = -0.62;
  maglevGroup.add(stripMesh);

  // 4 slender concrete pylons strictly outside road clearances (x = -96, -34, +38, +98)
  const pylonXs = [-96, -34, 38, 98];
  const tmpPt = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpLook = new THREE.Vector3();

  for (const targetX of pylonXs) {
    // Solve curve t matching targetX cleanly
    const t = clamp((targetX + 142) / 284, 0.05, 0.95);
    maglevCurve.getPointAt(t, tmpPt);
    const height = Math.max(10, tmpPt.y - 0.5);
    const colGeo = trackGeo(new THREE.CylinderGeometry(0.72, 1.05, height, 8));
    const col = new THREE.Mesh(colGeo, pylonMat);
    col.position.set(tmpPt.x, height * 0.5, tmpPt.z);
    maglevGroup.add(col);

    // Flared capital yoke holding the guideway
    const yokeGeo = trackGeo(new THREE.BoxGeometry(3.6, 0.9, 1.9));
    const yoke = new THREE.Mesh(yokeGeo, railMat);
    yoke.position.set(tmpPt.x, tmpPt.y - 0.85, tmpPt.z);
    maglevGroup.add(yoke);
  }

  // 5 Articulated Maglev Express Coaches
  const coachHullMat = trackMat(
    injectWorldModeShader(
      new THREE.MeshStandardMaterial({
        color: 0x1e2534,
        roughness: 0.32,
        metalness: 0.78,
      }),
      sharedUniforms,
      { edgeStrength: 1.0 }
    )
  );

  const coachWindowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b3528,
      emissive: 0xffc878,
      emissiveIntensity: 1.05,
      roughness: 0.18,
      metalness: 0.25,
    })
  );

  const coachUnderStripMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x2de5ff,
    })
  );

  const coachBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xc8f4ff,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const coachLength = 8.6;
  const coachWidth = 2.3;
  const coachHeight = 2.4;

  const midCoachGeo = trackGeo(new THREE.BoxGeometry(coachWidth, coachHeight, coachLength));
  const noseCoachGeo = trackGeo(buildMaglevNoseGeo(THREE, coachLength, coachWidth, coachHeight, 1));
  const tailCoachGeo = trackGeo(buildMaglevNoseGeo(THREE, coachLength, coachWidth, coachHeight, -1));
  const windowBandGeo = trackGeo(new THREE.BoxGeometry(coachWidth + 0.06, 0.56, coachLength * 0.86));
  const noseWindowGeo = trackGeo(new THREE.BoxGeometry(coachWidth + 0.06, 0.50, coachLength * 0.58));
  const underStripGeo = trackGeo(new THREE.BoxGeometry(coachWidth * 0.88, 0.14, coachLength * 0.90));
  const beamGeo = trackGeo(new THREE.ConeGeometry(2.6, 16, 16, 1, true));
  beamGeo.rotateX(Math.PI * 0.5);
  beamGeo.translate(0, -0.2, 12.2);

  const coaches = [];
  for (let i = 0; i < 5; i += 1) {
    const coach = new THREE.Group();
    const isNose = i === 0;
    const isTail = i === 4;

    const hull = new THREE.Mesh(
      isNose ? noseCoachGeo : isTail ? tailCoachGeo : midCoachGeo,
      coachHullMat
    );
    hull.position.y = 1.68;
    coach.add(hull);

    const winBand = new THREE.Mesh(isNose || isTail ? noseWindowGeo : windowBandGeo, coachWindowMat);
    winBand.position.set(0, 1.92, isNose ? -0.9 : isTail ? 0.9 : 0);
    coach.add(winBand);

    const under = new THREE.Mesh(underStripGeo, coachUnderStripMat);
    under.position.y = 0.48;
    coach.add(under);

    if (isNose) {
      const beam = new THREE.Mesh(beamGeo, coachBeamMat);
      beam.position.set(0, 1.15, 0);
      coach.add(beam);
    }

    maglevGroup.add(coach);
    coaches.push(coach);
  }

  // Approximate total arc length of curve for accurate coach spacing
  const curveLength = maglevCurve.getLength();
  const coachSpacingU = (coachLength + 0.55) / Math.max(1, curveLength);
  let trainClock = 2.6; // Start partially visible in the canyon shortly after boot!
  const trainCycleSec = 16.0;
  const trainRunSec = 8.8;

  // =========================================================================
  // C. SUBTLE DISTANT STORM SHEET-LIGHTNING (`nocturne` only)
  // =========================================================================
  let lightningTimer = 11.5;
  let lightningAge = 99;
  let lightningFlash = 0;

  function evalKoiPos(cfg, t, out) {
    const a = t * cfg.speed + cfg.phase;
    if (cfg.figure8) {
      out.set(
        cfg.cx + Math.sin(a) * cfg.rx,
        cfg.cy + Math.sin(a * 2.0) * cfg.ry,
        cfg.cz + Math.sin(a * 2.0) * (cfg.rz * 0.52)
      );
    } else {
      out.set(
        cfg.cx + Math.cos(a) * cfg.rx,
        cfg.cy + Math.sin(a * 1.35 + cfg.phase) * cfg.ry,
        cfg.cz + Math.sin(a) * cfg.rz
      );
    }
  }

  const koiPosNow = new THREE.Vector3();
  const koiPosNext = new THREE.Vector3();

  /**
   * Per-frame animation update.
   *
   * @param {number} dt
   * @param {number} time
   * @param {import('./contracts.js').WorldModePreset} preset
   */
  function update(dt, time, preset) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 0;

    // 1. Holographic koi smooth orbital motion + tangent orientation
    for (let i = 0; i < koiEntries.length; i += 1) {
      const { mesh, cfg } = koiEntries[i];
      evalKoiPos(cfg, time, koiPosNow);
      evalKoiPos(cfg, time + 0.06, koiPosNext);

      const vx = koiPosNext.x - koiPosNow.x;
      const vy = koiPosNext.y - koiPosNow.y;
      const vz = koiPosNext.z - koiPosNow.z;
      const horiz = Math.max(1e-4, Math.hypot(vx, vz));

      mesh.position.copy(koiPosNow);
      // Koi geometry faces -Z locally
      mesh.rotation.y = Math.atan2(-vx, -vz);
      mesh.rotation.x = clamp(Math.atan2(vy, horiz), -0.35, 0.35);
      mesh.rotation.z = Math.sin(time * cfg.speed + cfg.phase) * 0.14;
    }

    // 2. Maglev express glide across canyon (alternates direction cleanly each cycle)
    trainClock += safeDt;
    const cycleIndex = Math.floor(trainClock / trainCycleSec);
    const cyclePos = trainClock % trainCycleSec;
    const goingEast = cycleIndex % 2 === 0;

    if (cyclePos <= trainRunSec) {
      const norm = cyclePos / trainRunSec;
      // Head traverses slightly past ends so train glides in/out smoothly
      const headU = goingEast
        ? -0.04 + norm * 1.24
        : 1.04 - norm * 1.24;

      for (let i = 0; i < coaches.length; i += 1) {
        const coach = coaches[i];
        const u = goingEast ? headU - i * coachSpacingU : headU + i * coachSpacingU;
        if (u < 0.0 || u > 1.0) {
          coach.visible = false;
          continue;
        }
        coach.visible = true;
        maglevCurve.getPointAt(u, tmpPt);
        maglevCurve.getTangentAt(u, tmpTan);
        coach.position.copy(tmpPt);
        tmpLook.copy(tmpPt);
        if (goingEast) {
          tmpLook.add(tmpTan);
        } else {
          tmpLook.sub(tmpTan);
        }
        coach.lookAt(tmpLook);
      }
    } else {
      for (let i = 0; i < coaches.length; i += 1) {
        coaches[i].visible = false;
      }
    }

    // Keep levitation strip subtly tinted by mode accent
    if (sharedUniforms?.uAccentSecondary?.value) {
      railStripMat.emissive.copy(sharedUniforms.uAccentSecondary.value);
    }

    // 3. Soft distant storm sheet-lightning strictly in `nocturne` (NEO_TOKYO)
    if (preset?.id === "nocturne" && safeDt > 0) {
      lightningTimer -= safeDt;
      if (lightningTimer <= 0) {
        lightningAge = 0;
        lightningTimer = 11.0 + Math.random() * 6.0;
      }
      if (lightningAge < 0.5) {
        lightningAge += safeDt;
        const p1 = Math.exp(-Math.pow((lightningAge - 0.06) / 0.045, 2));
        const p2 = Math.exp(-Math.pow((lightningAge - 0.21) / 0.065, 2)) * 0.72;
        lightningFlash = clamp((p1 + p2) * 0.35, 0, 0.35);
      } else {
        lightningFlash = 0;
      }
    } else {
      lightningFlash = 0;
    }
  }

  function getLightningFlash() {
    return lightningFlash;
  }

  function dispose() {
    for (let i = 0; i < geometries.length; i += 1) {
      geometries[i].dispose();
    }
    for (let i = 0; i < materials.length; i += 1) {
      materials[i].dispose();
    }
  }

  // Run one initial placement frame at t = 0
  update(0, 0, null);

  return {
    group,
    update,
    getLightningFlash,
    dispose,
  };
}
