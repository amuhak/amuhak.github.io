/**
 * @fileoverview AAA Sculpted Curved Clearcoat Cyber-Supercar (`createPlayerCar`).
 * Smooth-shaded multi-station lofted widebody hull, glossy sunset-orange/burnt-amber
 * metallic clearcoat paint (`MeshPhysicalMaterial` reflecting PMREM `scene.environment`),
 * curved fastback glass + flying buttresses, swan-neck curved carbon GT wing, recessed
 * gloss-black rear fascia with curved multi-element crimson-orange LED optics, crisp
 * recessed `AMU-26` license plate, quad recessed titanium exhausts in a sculpted carbon
 * diffuser, wide visible rear tires (`0.34m`), and grounded contact shadow.
 *
 * Coordinate convention: faces `-Z` locally (`z in [-2.225, +2.225]`), width `1.95m`
 * (`x in [-0.975, +0.975]`), ground contact at local `y = 0`, peak height `y <= 1.18m`.
 */

import { WORLD, injectWorldModeShader } from "./contracts.js";

const WHEEL_RADIUS = 0.34;
const FRONT_WHEEL_WIDTH = 0.27;
const REAR_WHEEL_WIDTH = 0.34;
const FRONT_AXLE_Z = -1.34;
const REAR_AXLE_Z = 1.28;
const FRONT_TRACK_X = 0.835;
const REAR_TRACK_X = 0.805; // outer face at 0.805 + 0.17 = 0.975m (1.95m wide, planted & visible!)
const MAX_STEER_RAD = 0.44;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function expDamp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Piece-wise cubic-smooth interpolation across sorted `[z, value]` keyframes.
 */
function sampleCurve(keys, z) {
  if (z <= keys[0][0]) return keys[0][1];
  const last = keys.length - 1;
  if (z >= keys[last][0]) return keys[last][1];
  for (let i = 0; i < last; i += 1) {
    const z0 = keys[i][0];
    const z1 = keys[i + 1][0];
    if (z >= z0 && z <= z1) {
      const t = (z - z0) / (z1 - z0);
      const s = t * t * (3 - 2 * t);
      return lerp(keys[i][1], keys[i + 1][1], s);
    }
  }
  return keys[last][1];
}

/**
 * Builds a closed, smooth-shaded multi-station lofted BufferGeometry along Z
 * with verified outward CCW winding and optional front/rear end caps.
 *
 * @param {typeof import('three')} THREE
 * @param {number[]} zStations - Sorted ascending Z positions (front `-Z` -> rear `+Z`).
 * @param {number} ringSegments - Number of points around each cross-section ring.
 * @param {(z: number, theta: number, out: [number, number, number]) => void} evalPoint
 * @param {{ capFront?: boolean, capRear?: boolean }} [caps]
 * @returns {THREE.BufferGeometry}
 */
function buildLoftedHull(THREE, zStations, ringSegments, evalPoint, caps = {}) {
  const S = zStations.length;
  const R = ringSegments;
  const positions = [];
  const uvs = [];
  const indices = [];
  const pt = [0, 0, 0];

  for (let i = 0; i < S; i += 1) {
    const z = zStations[i];
    const v = i / (S - 1);
    for (let j = 0; j < R; j += 1) {
      // theta goes -PI/2 (bottom) -> 0 (+X right) -> +PI/2 (top) -> PI (-X left) -> 3PI/2
      const u = j / R;
      const theta = -Math.PI * 0.5 + u * Math.PI * 2;
      evalPoint(z, theta, pt);
      positions.push(pt[0], pt[1], pt[2]);
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < S - 1; i += 1) {
    const row0 = i * R;
    const row1 = (i + 1) * R;
    for (let j = 0; j < R; j += 1) {
      const jNext = (j + 1) % R;
      const a = row0 + j;
      const b = row1 + j;
      const c = row1 + jNext;
      const d = row0 + jNext;
      // Verified outward CCW winding: (a, d, b) and (b, d, c)
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Optional clean front cap (-Z outward)
  if (caps.capFront !== false) {
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let j = 0; j < R; j += 1) {
      cx += positions[j * 3];
      cy += positions[j * 3 + 1];
      cz += positions[j * 3 + 2];
    }
    const centerIdx = positions.length / 3;
    positions.push(cx / R, cy / R, cz / R);
    uvs.push(0.5, 0);
    for (let j = 0; j < R; j += 1) {
      const jNext = (j + 1) % R;
      indices.push(centerIdx, jNext, j);
    }
  }

  // Optional clean rear cap (+Z outward)
  if (caps.capRear !== false) {
    const lastRow = (S - 1) * R;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let j = 0; j < R; j += 1) {
      const idx = (lastRow + j) * 3;
      cx += positions[idx];
      cy += positions[idx + 1];
      cz += positions[idx + 2];
    }
    const centerIdx = positions.length / 3;
    positions.push(cx / R, cy / R, cz / R);
    uvs.push(0.5, 1);
    for (let j = 0; j < R; j += 1) {
      const jNext = (j + 1) % R;
      indices.push(centerIdx, lastRow + j, lastRow + jNext);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export const CAR_LIVERIES = Object.freeze({
  sunset: { name: "SHUTO SUNSET", color: "#d96b1f", metalness: 0.62, roughness: 0.28, clearcoat: 1.0 },
  obsidian: { name: "MIDNIGHT CHROME", color: "#1d2430", metalness: 0.88, roughness: 0.19, clearcoat: 1.0 },
  crimson: { name: "AKIRA CRIMSON", color: "#b81d2c", metalness: 0.65, roughness: 0.24, clearcoat: 1.0 },
  sakura: { name: "SAKURA PEARL", color: "#d4729e", metalness: 0.56, roughness: 0.26, clearcoat: 1.0 },
  arctic: { name: "CYBER ARCTIC", color: "#cad6e4", metalness: 0.45, roughness: 0.22, clearcoat: 1.0 },
  arcology: { name: "GOLD ARCOLOGY", color: "#c99a3a", metalness: 0.82, roughness: 0.23, clearcoat: 1.0 },
});

/**
 * Generates a live-updatable rear license plate CanvasTexture (default `AMU-26`).
 */
function createLicensePlateTexture(THREE, initialText = "AMU-26") {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  function redraw(rawText = "AMU-26") {
    const text =
      String(rawText || "")
        .toUpperCase()
        .replace(/[^A-Z0-9\- ]/g, "")
        .trim()
        .slice(0, 7) || "AMU-26";

    // Crisp satin cool-grey plate face (never washes out into bloom)
    const bg = ctx.createLinearGradient(0, 0, 0, 128);
    bg.addColorStop(0, "#cbd2dc");
    bg.addColorStop(1, "#aeb7c4");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 128);

    // Dark metallic surround frame
    ctx.strokeStyle = "#161a24";
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 120);

    // Subtle top district header strip
    ctx.fillStyle = "#1c2230";
    ctx.fillRect(10, 10, 236, 22);
    ctx.fillStyle = "#ff8a3d";
    ctx.fillRect(10, 32, 236, 4);

    ctx.fillStyle = "#e6eef8";
    ctx.font = "700 13px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SHUTO-09  //  EDENFALL", 128, 21.5);

    // Crisp high-contrast custom plate characters
    ctx.fillStyle = "#10141d";
    const fontSize = text.length > 6 ? 48 : 56;
    ctx.font = `700 ${fontSize}px monospace`;
    ctx.fillText(text, 128, 84);

    // Subtle mounting bolts
    ctx.fillStyle = "#5c6678";
    ctx.beginPath();
    ctx.arc(30, 50, 4, 0, Math.PI * 2);
    ctx.arc(226, 50, 4, 0, Math.PI * 2);
    ctx.fill();

    tex.needsUpdate = true;
    return text;
  }

  redraw(initialText);
  return { texture: tex, redraw };
}

/**
 * Creates a soft dark radial-gradient Contact Shadow CanvasTexture so the supercar
 * looks 100% physically planted on the wet asphalt, with extra occlusion under tires.
 */
function createContactShadowTexture(THREE) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, 256, 512);

  // Wide soft ambient occlusion penumbra around entire vehicle footprint
  const outer = ctx.createRadialGradient(128, 256, 20, 128, 256, 124);
  outer.addColorStop(0, "rgba(2, 4, 9, 0.86)");
  outer.addColorStop(0.55, "rgba(2, 4, 9, 0.62)");
  outer.addColorStop(0.82, "rgba(2, 4, 9, 0.22)");
  outer.addColorStop(1, "rgba(2, 4, 9, 0.0)");

  ctx.save();
  ctx.translate(128, 256);
  ctx.scale(1.0, 1.95);
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.arc(0, 0, 124, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Tighter deep core shadow directly beneath the chassis floorpan
  const core = ctx.createRadialGradient(128, 256, 10, 128, 256, 86);
  core.addColorStop(0, "rgba(0, 2, 6, 0.94)");
  core.addColorStop(0.7, "rgba(0, 2, 6, 0.72)");
  core.addColorStop(1, "rgba(0, 2, 6, 0.0)");

  ctx.save();
  ctx.translate(128, 256);
  ctx.scale(1.0, 2.05);
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, 86, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Four dark planted tire contact-patch occlusion spots (front & wide rear tires)
  const patches = [
    { x: 52, y: 126, rx: 22, ry: 34 },
    { x: 204, y: 126, rx: 22, ry: 34 },
    { x: 52, y: 382, rx: 27, ry: 38 },
    { x: 204, y: 382, rx: 27, ry: 38 },
  ];
  for (let i = 0; i < patches.length; i += 1) {
    const p = patches[i];
    const tg = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.rx);
    tg.addColorStop(0, "rgba(0, 0, 0, 0.95)");
    tg.addColorStop(0.65, "rgba(0, 0, 0, 0.52)");
    tg.addColorStop(1, "rgba(0, 0, 0, 0.0)");
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1, p.ry / p.rx);
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.arc(0, 0, p.rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a soft radial glow texture for headlight pools, taillight ground spill, and underglow.
 */
function createSoftGlowTexture(THREE) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, "rgba(255, 255, 255, 1.0)");
  grad.addColorStop(0.32, "rgba(255, 255, 255, 0.52)");
  grad.addColorStop(0.68, "rgba(255, 255, 255, 0.14)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Constructs the playable sculpted 3D cyber-supercar matching `WORLD.CAR_DIMS`
 * (`1.95m w x 1.18m h x 4.45m l`, facing `-Z`, ground contact at `y = 0`).
 *
 * @param {typeof import('three')} THREE
 * @param {import('./contracts.js').SharedWorldUniforms} sharedUniforms
 * @returns {ReturnType<import('./contracts.js').CreatePlayerCarFn>}
 */
export function createPlayerCar(THREE, sharedUniforms) {
  const geometries = [];
  const materials = [];
  const textures = [];

  const trackGeo = (g) => {
    geometries.push(g);
    return g;
  };
  const trackMat = (m) => {
    materials.push(m);
    return m;
  };
  const trackTex = (t) => {
    if (t) textures.push(t);
    return t;
  };

  const group = new THREE.Group();
  group.name = "PlayerCyberSupercar";

  // Sprung chassis assembly for suspension pitch/roll/heave & drift counter-yaw
  const chassisGroup = new THREE.Group();
  chassisGroup.name = "SupercarChassis";
  group.add(chassisGroup);

  // =========================================================================
  // 1. PBR + CLEARCOAT + WORLD-MODE MATERIALS (tuned for HDR PMREM IBL!)
  // =========================================================================

  // Glossy clearcoat metallic sunset-orange / burnt-amber hero paint
  const bodyPaintMat = trackMat(
    injectWorldModeShader(
      new THREE.MeshPhysicalMaterial({
        color: "#d96b1f",
        metalness: 0.62,
        roughness: 0.28,
        clearcoat: 1.0,
        clearcoatRoughness: 0.16,
        envMapIntensity: 0.95,
      }),
      sharedUniforms,
      { gridScale: 1.45, interiorDim: 0.12, iridescentStrength: 0.55 }
    )
  );

  // Glossy piano-black rear fascia & trim accents
  const glossBlackMat = trackMat(
    injectWorldModeShader(
      new THREE.MeshPhysicalMaterial({
        color: "#0b0d14",
        metalness: 0.35,
        roughness: 0.2,
        clearcoat: 0.9,
        clearcoatRoughness: 0.14,
        envMapIntensity: 1.05,
      }),
      sharedUniforms,
      { gridScale: 1.75, interiorDim: 0.1, iridescentStrength: 0.45 }
    )
  );

  // Sculpted matte-satin forged carbon aero (splitter, diffuser, skirts, GT wing)
  const carbonMat = trackMat(
    injectWorldModeShader(
      new THREE.MeshStandardMaterial({
        color: "#141720",
        metalness: 0.35,
        roughness: 0.52,
        envMapIntensity: 1.05,
      }),
      sharedUniforms,
      { gridScale: 1.9, interiorDim: 0.08, iridescentStrength: 0.4 }
    )
  );

  // Curved dark-tinted cockpit & fastback glass reflecting twilight sky
  const canopyGlassMat = trackMat(
    injectWorldModeShader(
      new THREE.MeshPhysicalMaterial({
        color: "#070b15",
        metalness: 0.2,
        roughness: 0.11,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
        envMapIntensity: 0.95,
      }),
      sharedUniforms,
      { gridScale: 1.6, interiorDim: 0.08, iridescentStrength: 0.55 }
    )
  );

  // Machined metallic gunmetal-silver forged alloy rims
  const rimMat = trackMat(
    injectWorldModeShader(
      new THREE.MeshStandardMaterial({
        color: "#b4bcc8",
        metalness: 0.92,
        roughness: 0.22,
        envMapIntensity: 1.65,
      }),
      sharedUniforms,
      { gridScale: 2.4, iridescentStrength: 0.48 }
    )
  );

  // Dark performance rubber tires
  const tireMat = trackMat(
    injectWorldModeShader(
      new THREE.MeshStandardMaterial({
        color: "#15171e",
        metalness: 0.08,
        roughness: 0.86,
        envMapIntensity: 0.55,
      }),
      sharedUniforms,
      { gridScale: 2.2, iridescentStrength: 0.2 }
    )
  );

  // Steel brake discs
  const rotorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#6b7382",
      metalness: 0.86,
      roughness: 0.32,
      envMapIntensity: 1.2,
    })
  );

  // Crimson performance brake calipers
  const caliperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#e62438",
      emissive: "#d91628",
      emissiveIntensity: 0.85,
      metalness: 0.45,
      roughness: 0.28,
    })
  );

  // Curved wraparound crimson-orange LED taillight blade (1.7 idle -> 3.2 brake)
  const taillightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#ff2222",
      emissive: "#ff2222",
      emissiveIntensity: 1.7,
      roughness: 0.14,
      metalness: 0.1,
    })
  );

  // Segmented inner LED optic fins (#ff5511 warm crimson-orange accent)
  const taillightOpticMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#ff6622",
      emissive: "#ff5511",
      emissiveIntensity: 1.9,
      roughness: 0.14,
      metalness: 0.08,
    })
  );

  // Twin cool-white LED headlights
  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#f4fbff",
      emissive: "#dff4ff",
      emissiveIntensity: 1.55,
      roughness: 0.16,
      metalness: 0.1,
    })
  );

  // Subtle cyan/amber engine-bay core accents visible behind rear fastback louvers
  const engineCoreCyanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#38f2ff",
      emissive: "#00e5ff",
      emissiveIntensity: 1.3,
      roughness: 0.2,
    })
  );

  const engineCoreAmberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#ff9933",
      emissive: "#ff6614",
      emissiveIntensity: 1.2,
      roughness: 0.2,
    })
  );

  // Brushed titanium exhaust tips
  const exhaustTitaniumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#6b7385",
      metalness: 0.92,
      roughness: 0.24,
      envMapIntensity: 1.6,
    })
  );

  // Dark exhaust bore interior
  const exhaustBoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#090a0e",
      metalness: 0.3,
      roughness: 0.8,
    })
  );

  // Quad glowing inner exhaust rims (1.35 idle -> 2.5 boost)
  const exhaustRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#ff5e22",
      emissive: "#ff4412",
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.45,
    })
  );

  // Subtle underbody neon accent strips
  const underglowStripMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#fcee09",
      emissive: "#fcee09",
      emissiveIntensity: 1.25,
      roughness: 0.22,
    })
  );

  // Additive nitro exhaust flame cones
  const nitroOuterMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00e8ff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const nitroInnerMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffaa44,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  // =========================================================================
  // 2. MULTI-STATION SMOOTH-SHADED LOFTED CURVED SUPERCAR BODY HULL
  // =========================================================================

  // Longitudinal station curves (z from -2.22 nose tip to +2.16 curved rear tail)
  const widthKeys = [
    [-2.22, 0.48], // sculpted curved nose tip
    [-2.06, 0.78], // front bumper corner wrap
    [-1.78, 0.90], // ahead of front arch
    [-1.34, 0.955], // flared front fender peak
    [-0.84, 0.90], // front fender trail into door
    [-0.18, 0.855], // cinched coke-bottle side-intake waist
    [0.46, 0.905], // rear haunch rise
    [1.18, 0.972], // full muscular widebody rear hip!
    [1.64, 0.945], // curved rear quarter shoulder
    [1.96, 0.89], // rear quarter wrap inward
    [2.16, 0.82], // sleek curved rear fascia surround
  ];

  const deckHeightKeys = [
    [-2.22, 0.34], // low razor nose crest
    [-1.92, 0.50], // sloping nose hood
    [-1.34, 0.64], // front hood arch line
    [-0.82, 0.72], // windshield cowl
    [0.10, 0.77], // door shoulder line
    [0.90, 0.865], // sculpted rear haunch deck
    [1.58, 0.88], // rear fender crest
    [1.98, 0.845], // curved rear tail shoulder
    [2.16, 0.78], // rear ducktail bevel edge
  ];

  const sillHeightKeys = [
    [-2.22, 0.22], // front nose lip
    [-1.90, 0.17], // front splitter clearance
    [-1.34, 0.165],
    [0.0, 0.165], // flat side rocker
    [1.28, 0.175], // rear axle floor
    [1.76, 0.25], // upward rear diffuser undercut (reveals wide rear tires!)
    [2.04, 0.34], // rear bumper lower wrap
    [2.16, 0.41], // meets recessed rear diffuser top
  ];

  // Dense station grid along Z so wheel arches, waist, and curved rear hips shade silky smooth
  const bodyZStations = [
    -2.22, -2.16, -2.06, -1.92, -1.78, -1.68, -1.56, -1.45, -1.34, -1.23, -1.12, -1.0,
    -0.88, -0.72, -0.52, -0.32, -0.12, 0.08, 0.28, 0.48, 0.68, 0.86, 0.98, 1.1, 1.2,
    1.3, 1.4, 1.5, 1.62, 1.74, 1.86, 1.98, 2.08, 2.16,
  ];

  const bodyLoftGeo = trackGeo(
    buildLoftedHull(THREE, bodyZStations, 32, (z, theta, out) => {
      const halfW = sampleCurve(widthKeys, z);
      const yTop = sampleCurve(deckHeightKeys, z);
      const yBot = sampleCurve(sillHeightKeys, z);

      const sinT = Math.sin(theta); // -1 bottom, 0 mid-side, +1 top center
      const cosT = Math.cos(theta); // +1 right, -1 left
      const signX = cosT >= 0 ? 1 : -1;
      const absCos = Math.abs(cosT);
      const vNorm = 0.5 + 0.5 * sinT; // 0 at floor center, 0.5 at mid-body, 1 at top spine

      // Organic supercar super-ellipse cross-section:
      // wider muscular belly at mid-height, slight lower rocker tuck, curved tumblehome shoulder
      const xShape = Math.pow(absCos, 0.72);
      const lowerTuck = 1.0 - 0.12 * smoothstep(0.32, 0.0, vNorm);
      const upperCurve = 1.0 - 0.08 * smoothstep(0.62, 0.96, vNorm);
      const hipBulge = 1.0 + 0.03 * Math.exp(-Math.pow((vNorm - 0.56) / 0.18, 2));

      // Rear lower-corner inward taper behind rear tires (z > 1.56) so wide rear rubber shows cleanly!
      const rearTireReveal =
        smoothstep(1.56, 2.02, z) * smoothstep(0.55, 0.12, vNorm) * 0.14;

      let x = signX * halfW * xShape * lowerTuck * upperCurve * hipBulge * (1.0 - rearTireReveal);

      // Vertical dome profile with sculpted double-bubble fender shoulders & central hood/deck crown
      const yMid = (yBot + yTop) * 0.5;
      const yHalf = (yTop - yBot) * 0.5;
      const yShape = Math.sign(sinT) * Math.pow(Math.abs(sinT), 0.78);
      let y = yMid + yHalf * yShape;

      // Subtle sculpted fender shoulder crest over front & rear axles
      const shoulderMask = Math.exp(-Math.pow((vNorm - 0.84) / 0.12, 2)) * smoothstep(0.25, 0.65, absCos);
      const frontCrest = Math.exp(-Math.pow((z - FRONT_AXLE_Z) / 0.42, 2)) * 0.042;
      const rearCrest = Math.exp(-Math.pow((z - REAR_AXLE_Z) / 0.52, 2)) * 0.052;
      y += shoulderMask * (frontCrest + rearCrest);

      // Slight curved rear tail wrap in Z (automotive planform curvature so rear isn't a flat plane!)
      let zOut = z;
      if (z > 1.7) {
        const rearFrac = smoothstep(1.7, 2.16, z);
        zOut -= rearFrac * 0.11 * absCos * absCos;
      } else if (z < -1.75) {
        const frontFrac = smoothstep(-1.75, -2.22, z);
        zOut += frontFrac * 0.14 * absCos * absCos;
      }

      // Smooth carved wheel-arch wells & muscular outer fender-lip flare
      const fDx = (z - FRONT_AXLE_Z) / 0.42;
      const fDy = (y - WHEEL_RADIUS) / 0.41;
      const fDist = Math.hypot(fDx, fDy);
      if (fDist < 1.0 && y < 0.74) {
        const recess = smoothstep(1.0, 0.62, fDist);
        const absX = Math.abs(x);
        const targetWellX = Math.min(absX, 0.56);
        x = signX * lerp(absX, targetWellX, recess);
      } else if (fDist >= 0.94 && fDist < 1.38 && y > 0.46) {
        const flare = Math.sin(((fDist - 0.94) / 0.44) * Math.PI);
        x += signX * 0.025 * flare * smoothstep(0.35, 0.8, absCos);
      }

      const rDx = (z - REAR_AXLE_Z) / 0.44;
      const rDy = (y - WHEEL_RADIUS) / 0.42;
      const rDist = Math.hypot(rDx, rDy);
      if (rDist < 1.0 && y < 0.75) {
        const recess = smoothstep(1.0, 0.6, rDist);
        const absX = Math.abs(x);
        const targetWellX = Math.min(absX, 0.54);
        x = signX * lerp(absX, targetWellX, recess);
      } else if (rDist >= 0.94 && rDist < 1.42 && y > 0.48) {
        const flare = Math.sin(((rDist - 0.94) / 0.48) * Math.PI);
        x += signX * 0.032 * flare * smoothstep(0.35, 0.8, absCos);
      }

      out[0] = x;
      out[1] = y;
      out[2] = zOut;
    })
  );

  const bodyMesh = new THREE.Mesh(bodyLoftGeo, bodyPaintMat);
  chassisGroup.add(bodyMesh);

  // =========================================================================
  // 3. CURVED TEARDROP GLASS GREENHOUSE + PAINTED ROOF & FLYING BUTTRESSES
  // =========================================================================

  const canopyZStations = [
    -0.98, -0.84, -0.66, -0.46, -0.24, -0.02, 0.22, 0.48, 0.76, 1.04, 1.32, 1.56, 1.72,
  ];
  const canopyWidthKeys = [
    [-0.98, 0.72],
    [-0.66, 0.74],
    [-0.12, 0.72],
    [0.48, 0.67],
    [1.04, 0.58],
    [1.48, 0.48],
    [1.72, 0.40],
  ];
  const canopyHeightKeys = [
    [-0.98, 0.69],
    [-0.66, 0.92],
    [-0.26, 1.115],
    [0.08, 1.155], // smooth curved roof apex
    [0.48, 1.11], // fastback sweep
    [0.96, 0.995], // curved rear glass descent
    [1.42, 0.885],
    [1.72, 0.835],
  ];

  const canopyGeo = trackGeo(
    buildLoftedHull(THREE, canopyZStations, 24, (z, theta, out) => {
      const halfW = sampleCurve(canopyWidthKeys, z);
      const yTop = sampleCurve(canopyHeightKeys, z);
      const yBot = 0.65 + smoothstep(-0.98, 1.72, z) * 0.16;

      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const signX = cosT >= 0 ? 1 : -1;
      const absCos = Math.abs(cosT);
      const vNorm = 0.5 + 0.5 * sinT;

      // Strong automotive tumblehome narrowing smoothly toward the domed roof
      const tumblehome = 1.0 - 0.26 * Math.pow(vNorm, 1.15);
      const x = signX * halfW * Math.pow(absCos, 0.76) * tumblehome;
      const y = lerp(yBot, yTop, Math.pow(vNorm, 0.85));

      // Curved windshield & rear fastback glass wrap
      let zOut = z;
      if (z < -0.5) {
        zOut += smoothstep(-0.5, -0.98, z) * 0.1 * absCos * absCos;
      } else if (z > 0.9) {
        zOut -= smoothstep(0.9, 1.72, z) * 0.08 * absCos * absCos;
      }

      out[0] = x;
      out[1] = y;
      out[2] = zOut;
    })
  );
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyGlassMat);
  chassisGroup.add(canopyMesh);

  // Glossy painted curved roof cap seamlessly crowning the glass greenhouse
  const roofZStations = [-0.42, -0.22, 0.0, 0.24, 0.48, 0.68];
  const roofGeo = trackGeo(
    buildLoftedHull(THREE, roofZStations, 20, (z, theta, out) => {
      const w = lerp(0.56, 0.50, smoothstep(-0.42, 0.68, z));
      const yApex = sampleCurve(canopyHeightKeys, z) + 0.012;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const vNorm = 0.5 + 0.5 * sinT;
      const x = Math.sign(cosT) * w * Math.pow(Math.abs(cosT), 0.78) * (1.0 - 0.12 * vNorm);
      const y = lerp(yApex - 0.055, yApex, vNorm) - 0.018 * cosT * cosT;
      out[0] = x;
      out[1] = y;
      out[2] = z;
    })
  );
  const roofMesh = new THREE.Mesh(roofGeo, bodyPaintMat);
  chassisGroup.add(roofMesh);

  // Twin sculpted sunset-orange flying buttresses framing the curved rear fastback glass
  const buttressZ = [0.38, 0.64, 0.92, 1.24, 1.54, 1.82];
  for (const side of [-1, 1]) {
    const bGeo = trackGeo(
      buildLoftedHull(THREE, buttressZ, 12, (z, theta, out) => {
        const t = smoothstep(0.38, 1.82, z);
        const cx = side * lerp(0.51, 0.69, t);
        const cy = lerp(1.07, 0.855, Math.pow(t, 0.92));
        const rx = lerp(0.068, 0.085, t);
        const ry = lerp(0.048, 0.036, t);
        out[0] = cx + Math.cos(theta) * rx;
        out[1] = cy + Math.sin(theta) * ry;
        out[2] = z;
      })
    );
    const buttress = new THREE.Mesh(bGeo, bodyPaintMat);
    chassisGroup.add(buttress);
  }

  // Dark louvered rear engine-bay slats + subtle glowing cyan/amber core strips behind fastback glass
  const louverGeo = trackGeo(new THREE.BoxGeometry(0.68, 0.02, 0.11));
  for (let i = 0; i < 5; i += 1) {
    const t = i / 4;
    const louver = new THREE.Mesh(louverGeo, carbonMat);
    louver.position.set(0, lerp(1.01, 0.875, t), lerp(0.86, 1.54, t));
    louver.scale.x = lerp(1.0, 0.76, t);
    louver.rotation.x = -0.26;
    chassisGroup.add(louver);
  }

  const coreStripGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.02, 0.66));
  const coreCenterGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.018, 0.54));
  const coreCenter = new THREE.Mesh(coreCenterGeo, engineCoreAmberMat);
  coreCenter.position.set(0, 0.915, 1.2);
  coreCenter.rotation.x = 0.22;
  chassisGroup.add(coreCenter);

  for (const side of [-1, 1]) {
    const strip = new THREE.Mesh(coreStripGeo, engineCoreCyanMat);
    strip.position.set(side * 0.19, 0.92, 1.18);
    strip.rotation.x = 0.22;
    chassisGroup.add(strip);
  }

  // Sculpted side-intake scoops & aerodynamic wing mirrors
  const scoopGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.24, 0.64));
  const mirrorStemGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.024, 0.07));
  const mirrorCapGeo = trackGeo(new THREE.SphereGeometry(0.068, 12, 10));
  mirrorCapGeo.scale(1.25, 0.58, 1.35);

  for (const side of [-1, 1]) {
    const scoop = new THREE.Mesh(scoopGeo, carbonMat);
    scoop.position.set(side * 0.855, 0.45, 0.44);
    scoop.rotation.y = side * -0.14;
    chassisGroup.add(scoop);

    const stem = new THREE.Mesh(mirrorStemGeo, glossBlackMat);
    stem.position.set(side * 0.82, 0.745, -0.56);
    stem.rotation.z = side * 0.2;
    chassisGroup.add(stem);

    const cap = new THREE.Mesh(mirrorCapGeo, bodyPaintMat);
    cap.position.set(side * 0.895, 0.775, -0.54);
    cap.rotation.y = side * -0.2;
    chassisGroup.add(cap);
  }

  // =========================================================================
  // 4. FRONT CARBON SPLITTER, SIDE AERO SKIRTS & SCULPTED REAR DIFFUSER
  // =========================================================================

  // Curved front splitter lip + side canards
  const splitterGeo = trackGeo(new THREE.BoxGeometry(1.78, 0.036, 0.48));
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, 0.145, -1.96);
  chassisGroup.add(splitter);

  const canardGeo = trackGeo(new THREE.BoxGeometry(0.028, 0.09, 0.24));
  for (const side of [-1, 1]) {
    const canard = new THREE.Mesh(canardGeo, carbonMat);
    canard.position.set(side * 0.9, 0.2, -1.98);
    canard.rotation.y = side * 0.16;
    chassisGroup.add(canard);
  }

  // Front lower intake grille
  const frontGrilleGeo = trackGeo(new THREE.BoxGeometry(1.26, 0.13, 0.08));
  const frontGrille = new THREE.Mesh(frontGrilleGeo, glossBlackMat);
  frontGrille.position.set(0, 0.24, -2.14);
  chassisGroup.add(frontGrille);

  // Side aero skirts
  const skirtGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.055, 1.88));
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(skirtGeo, carbonMat);
    skirt.position.set(side * 0.875, 0.155, -0.02);
    chassisGroup.add(skirt);
  }

  // =========================================================================
  // 5. SLEEK CURVED CARBON GT REAR WING ON SCULPTED TWIN SWAN-NECK PYLONS
  // =========================================================================

  const wingGroup = new THREE.Group();
  chassisGroup.add(wingGroup);

  // Sculpted thin curved swan-neck pylons curving up and over the airfoil top surface
  const pylonShape = new THREE.Shape();
  pylonShape.moveTo(0.0, 0.0);
  pylonShape.lineTo(0.14, 0.0);
  pylonShape.quadraticCurveTo(0.24, 0.14, 0.26, 0.27);
  pylonShape.quadraticCurveTo(0.24, 0.30, 0.15, 0.29);
  pylonShape.quadraticCurveTo(0.12, 0.15, 0.0, 0.0);
  pylonShape.closePath();

  const pylonGeo = trackGeo(
    new THREE.ExtrudeGeometry(pylonShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
      curveSegments: 10,
    })
  );
  pylonGeo.translate(0, 0, -0.012);
  pylonGeo.rotateY(-Math.PI * 0.5);
  pylonGeo.computeVertexNormals();

  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(pylonGeo, carbonMat);
    pylon.position.set(side * 0.46, 0.855, 1.78);
    wingGroup.add(pylon);
  }

  // Curved cambered carbon airfoil blade (gentle aerodynamic arch & swept tips, y <= 1.16m)
  const wingBladeGeo = trackGeo(new THREE.BoxGeometry(1.86, 0.028, 0.24, 24, 2, 4));
  {
    const wp = wingBladeGeo.attributes.position;
    for (let i = 0; i < wp.count; i += 1) {
      const wx = wp.getX(i);
      const wy = wp.getY(i);
      const wz = wp.getZ(i);
      const xNorm = wx / 0.93; // -1..+1
      const chordNorm = (wz + 0.12) / 0.24; // 0 leading -> 1 trailing
      // Graceful subtle arch across span + swept back outer tips + airfoil camber
      const archY = -0.032 * xNorm * xNorm;
      const sweepZ = 0.065 * xNorm * xNorm;
      const camberY = Math.sin(chordNorm * Math.PI) * 0.012 + chordNorm * 0.028;
      const taperThick = 1.0 - 0.45 * Math.pow(chordNorm, 1.5);
      wp.setXYZ(i, wx, wy * taperThick + archY + camberY, wz + sweepZ);
    }
    wp.needsUpdate = true;
    wingBladeGeo.computeVertexNormals();
  }
  const wingBlade = new THREE.Mesh(wingBladeGeo, carbonMat);
  wingBlade.position.set(0, 1.115, 1.98);
  wingGroup.add(wingBlade);

  // Sleek thin sculpted wing endplates
  const endplateShape = new THREE.Shape();
  endplateShape.moveTo(-0.16, -0.04);
  endplateShape.lineTo(0.18, -0.02);
  endplateShape.lineTo(0.16, 0.09);
  endplateShape.lineTo(-0.12, 0.07);
  endplateShape.closePath();

  const endplateGeo = trackGeo(
    new THREE.ExtrudeGeometry(endplateShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    })
  );
  endplateGeo.translate(0, 0, -0.009);
  endplateGeo.rotateY(-Math.PI * 0.5);
  endplateGeo.computeVertexNormals();

  for (const side of [-1, 1]) {
    const plate = new THREE.Mesh(endplateGeo, carbonMat);
    plate.position.set(side * 0.935, 1.065, 2.04);
    wingGroup.add(plate);
  }

  // =========================================================================
  // 6. RECESSED GLOSS-BLACK REAR FASCIA, WRAPAROUND LED OPTICS, PLATE & DIFFUSER
  // =========================================================================

  // Helper returning the rear fascia Z curvature at any X
  const rearArcZ = (x) => 2.138 - 0.115 * Math.pow(x / 0.84, 2);

  // 6A. Curved recessed gloss-black rear grille fascia panel
  const fasciaGeo = trackGeo(new THREE.BoxGeometry(1.56, 0.31, 0.06, 18, 2, 1));
  {
    const fp = fasciaGeo.attributes.position;
    for (let i = 0; i < fp.count; i += 1) {
      const fx = fp.getX(i);
      const fz = fp.getZ(i);
      fp.setZ(i, fz + (rearArcZ(fx) - 2.138));
    }
    fp.needsUpdate = true;
    fasciaGeo.computeVertexNormals();
  }
  const rearFascia = new THREE.Mesh(fasciaGeo, glossBlackMat);
  rearFascia.position.set(0, 0.585, 2.105);
  chassisGroup.add(rearFascia);

  // 6B. Curved multi-element wraparound crimson-orange LED taillight strip
  const tailStripGeo = trackGeo(new THREE.BoxGeometry(1.56, 0.046, 0.036, 22, 1, 1));
  {
    const tp = tailStripGeo.attributes.position;
    for (let i = 0; i < tp.count; i += 1) {
      const tx = tp.getX(i);
      const tz = tp.getZ(i);
      tp.setZ(i, tz + (rearArcZ(tx) - 2.138));
    }
    tp.needsUpdate = true;
    tailStripGeo.computeVertexNormals();
  }
  const tailStrip = new THREE.Mesh(tailStripGeo, taillightMat);
  tailStrip.position.set(0, 0.695, 2.142);
  chassisGroup.add(tailStrip);

  // Lower subtle secondary crimson LED accent blade beneath the main bar
  const tailSubGeo = trackGeo(new THREE.BoxGeometry(1.48, 0.016, 0.032, 20, 1, 1));
  {
    const sp = tailSubGeo.attributes.position;
    for (let i = 0; i < sp.count; i += 1) {
      const sx = sp.getX(i);
      const sz = sp.getZ(i);
      sp.setZ(i, sz + (rearArcZ(sx) - 2.138));
    }
    sp.needsUpdate = true;
    tailSubGeo.computeVertexNormals();
  }
  const tailSub = new THREE.Mesh(tailSubGeo, taillightOpticMat);
  tailSub.position.set(0, 0.652, 2.142);
  chassisGroup.add(tailSub);

  // Segmented cyber-optic LED fins on left & right taillight flanks (10 sleek angled elements)
  const opticFinGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.068, 0.038));
  for (const side of [-1, 1]) {
    for (let k = 0; k < 5; k += 1) {
      const ox = side * (0.34 + k * 0.095);
      const fin = new THREE.Mesh(opticFinGeo, taillightOpticMat);
      fin.position.set(ox, 0.682, rearArcZ(ox) + 0.008);
      fin.rotation.z = side * -0.18;
      fin.rotation.y = side * -0.16;
      chassisGroup.add(fin);
    }
  }

  // Sleek integrated third brake LED strip under rear deck lip
  const thirdBrakeGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.016, 0.028));
  const thirdBrake = new THREE.Mesh(thirdBrakeGeo, taillightMat);
  thirdBrake.position.set(0, 0.858, 2.045);
  chassisGroup.add(thirdBrake);

  // 6C. Recessed white-lit AMU-26 license plate pocket
  const platePocketGeo = trackGeo(new THREE.BoxGeometry(0.5, 0.24, 0.04));
  const platePocket = new THREE.Mesh(platePocketGeo, carbonMat);
  platePocket.position.set(0, 0.515, 2.118);
  chassisGroup.add(platePocket);

  const plateObj = createLicensePlateTexture(THREE, "AMU-26");
  const plateTex = trackTex(plateObj ? plateObj.texture : null);
  const plateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#cbd2dc",
      map: plateTex || null,
      emissive: "#d8e2ee",
      emissiveMap: plateTex || null,
      emissiveIntensity: 0.35,
      roughness: 0.45,
      metalness: 0.08,
      envMapIntensity: 0.5,
    })
  );
  const plateGeo = trackGeo(new THREE.PlaneGeometry(0.44, 0.21));
  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  plateMesh.position.set(0, 0.515, 2.142);
  chassisGroup.add(plateMesh);

  // Subtle white LED plate-pocket lamp strip tucked above AMU-26
  const plateLampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#dce6f2",
      emissive: "#dce6f2",
      emissiveIntensity: 0.55,
      roughness: 0.25,
    })
  );
  const plateLampGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.012, 0.02));
  const plateLamp = new THREE.Mesh(plateLampGeo, plateLampMat);
  plateLamp.position.set(0, 0.625, 2.138);
  chassisGroup.add(plateLamp);

  // 6D. Sculpted Dark Matte-Carbon Rear Diffuser + Vertical Aero Fins + Quad Recessed Exhausts
  // Tucked cleanly up & inward inside the curved lower bumper so it integrates seamlessly!
  const diffuserMainGeo = trackGeo(new THREE.BoxGeometry(1.22, 0.20, 0.36));
  const diffuserMain = new THREE.Mesh(diffuserMainGeo, carbonMat);
  diffuserMain.position.set(0, 0.31, 1.90);
  diffuserMain.rotation.x = 0.14;
  chassisGroup.add(diffuserMain);

  // 6 crisp vertical diffuser strake fins
  const strakeGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.19, 0.32));
  const strakeXs = [-0.57, -0.22, -0.075, 0.075, 0.22, 0.57];
  for (let i = 0; i < strakeXs.length; i += 1) {
    const strake = new THREE.Mesh(strakeGeo, carbonMat);
    strake.position.set(strakeXs[i], 0.285, 1.93);
    strake.rotation.x = 0.12;
    chassisGroup.add(strake);
  }

  // Quad recessed titanium circular exhaust tips + glowing inner rims + nitro flame cones
  const exhaustBarrelGeo = trackGeo(
    new THREE.CylinderGeometry(0.058, 0.062, 0.18, 20, 1, true)
  );
  exhaustBarrelGeo.rotateX(Math.PI * 0.5);

  const exhaustBoreGeo = trackGeo(new THREE.CircleGeometry(0.052, 18));
  const exhaustRingGeo = trackGeo(new THREE.TorusGeometry(0.052, 0.01, 10, 22));

  const flameOuterGeo = trackGeo(new THREE.ConeGeometry(0.052, 0.82, 14, 1, true));
  flameOuterGeo.rotateX(Math.PI * 0.5);
  flameOuterGeo.translate(0, 0, 0.41);

  const flameInnerGeo = trackGeo(new THREE.ConeGeometry(0.028, 0.56, 12, 1, true));
  flameInnerGeo.rotateX(Math.PI * 0.5);
  flameInnerGeo.translate(0, 0, 0.28);

  const exhaustXs = [-0.47, -0.33, 0.33, 0.47];
  const nitroOuterCones = [];
  const nitroInnerCones = [];

  for (let i = 0; i < exhaustXs.length; i += 1) {
    const ex = exhaustXs[i];
    const ey = 0.305;
    const ez = 2.005;

    const barrel = new THREE.Mesh(exhaustBarrelGeo, exhaustTitaniumMat);
    barrel.position.set(ex, ey, ez);
    chassisGroup.add(barrel);

    const bore = new THREE.Mesh(exhaustBoreGeo, exhaustBoreMat);
    bore.position.set(ex, ey, ez + 0.045);
    chassisGroup.add(bore);

    const ring = new THREE.Mesh(exhaustRingGeo, exhaustRingMat);
    ring.position.set(ex, ey, ez + 0.082);
    chassisGroup.add(ring);

    const outerCone = new THREE.Mesh(flameOuterGeo, nitroOuterMat);
    outerCone.position.set(ex, ey, ez + 0.06);
    outerCone.scale.set(0.7, 0.7, 0.001);
    outerCone.visible = false;
    chassisGroup.add(outerCone);
    nitroOuterCones.push(outerCone);

    const innerCone = new THREE.Mesh(flameInnerGeo, nitroInnerMat);
    innerCone.position.set(ex, ey, ez + 0.06);
    innerCone.scale.set(0.65, 0.65, 0.001);
    innerCone.visible = false;
    chassisGroup.add(innerCone);
    nitroInnerCones.push(innerCone);
  }

  // 6E. Rear Crimson Ground-Spill PointLight (1.6 idle / 3.0 brake, distance 11)
  const tailPointLight = new THREE.PointLight(0xff2026, 1.6, 11, 1.7);
  tailPointLight.position.set(0, 0.34, 2.9);
  chassisGroup.add(tailPointLight);

  // 6F. Twin Front Cool-White LED Headlights + Forward Road SpotLight
  const headlightMainGeo = trackGeo(new THREE.BoxGeometry(0.4, 0.046, 0.075));
  const headlightDrlGeo = trackGeo(new THREE.BoxGeometry(0.3, 0.02, 0.055));
  for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(headlightMainGeo, headlightMat);
    lamp.position.set(side * 0.62, 0.455, -2.065);
    lamp.rotation.y = side * -0.28;
    lamp.rotation.z = side * 0.1;
    chassisGroup.add(lamp);

    const drl = new THREE.Mesh(headlightDrlGeo, headlightMat);
    drl.position.set(side * 0.7, 0.495, -2.0);
    drl.rotation.y = side * -0.34;
    drl.rotation.z = side * 0.15;
    chassisGroup.add(drl);
  }

  const headlightSpot = new THREE.SpotLight(0xdff3ff, 14, 38, 0.56, 0.72, 1.35);
  headlightSpot.position.set(0, 0.56, -2.02);
  const headlightTarget = new THREE.Object3D();
  headlightTarget.position.set(0, 0.0, -15.5);
  chassisGroup.add(headlightSpot);
  chassisGroup.add(headlightTarget);
  headlightSpot.target = headlightTarget;

  // =========================================================================
  // 7. GROUNDED CONTACT SHADOW + SUBTLE GROUND LIGHT POOLS
  // =========================================================================

  // Soft dark radial-gradient Contact Shadow plane right underneath chassis & tires
  const contactShadowTex = trackTex(createContactShadowTexture(THREE));
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex || null,
      color: 0x020408,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const contactShadowGeo = trackGeo(new THREE.PlaneGeometry(2.68, 5.18));
  contactShadowGeo.rotateX(-Math.PI * 0.5);
  const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  contactShadow.position.set(0, 0.012, 0.0);
  contactShadow.renderOrder = 2;
  group.add(contactShadow);

  const softGlowTex = trackTex(createSoftGlowTexture(THREE));

  // Subtle crimson taillight ground-spill glow behind diffuser
  const tailSpillMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff1e24,
      map: softGlowTex || null,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const tailSpillGeo = trackGeo(new THREE.PlaneGeometry(2.6, 2.8));
  tailSpillGeo.rotateX(-Math.PI * 0.5);
  const tailSpill = new THREE.Mesh(tailSpillGeo, tailSpillMat);
  tailSpill.position.set(0, 0.018, 2.95);
  tailSpill.renderOrder = 3;
  group.add(tailSpill);

  // Subtle forward headlight road pools
  const roadPoolMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xcbeeff,
      map: softGlowTex || null,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const roadPoolGeo = trackGeo(new THREE.PlaneGeometry(2.6, 8.2));
  roadPoolGeo.rotateX(-Math.PI * 0.5);
  for (const side of [-1, 1]) {
    const pool = new THREE.Mesh(roadPoolGeo, roadPoolMat);
    pool.position.set(side * 0.82, 0.02, -6.2);
    pool.rotation.y = side * -0.04;
    pool.renderOrder = 3;
    group.add(pool);
  }

  // Subtle side-sill neon underglow bars + faint ground apron tinted by uAccentPrimary
  const underBarSideGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.02, 2.1));
  for (const side of [-1, 1]) {
    const bar = new THREE.Mesh(underBarSideGeo, underglowStripMat);
    bar.position.set(side * 0.78, 0.135, 0.0);
    chassisGroup.add(bar);
  }

  const underglowPoolMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfcee09,
      map: softGlowTex || null,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const underglowPoolGeo = trackGeo(new THREE.PlaneGeometry(2.9, 5.0));
  underglowPoolGeo.rotateX(-Math.PI * 0.5);
  const underglowPool = new THREE.Mesh(underglowPoolGeo, underglowPoolMat);
  underglowPool.position.set(0, 0.016, 0.05);
  underglowPool.renderOrder = 3;
  group.add(underglowPool);

  // =========================================================================
  // 8. 4 WIDE ARTICULATED PERFORMANCE WHEELS (0.34m Wide Planted Rear Rubber!)
  // =========================================================================

  const frontTireGeo = trackGeo(
    new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, FRONT_WHEEL_WIDTH, 28)
  );
  frontTireGeo.rotateZ(Math.PI * 0.5);

  const rearTireGeo = trackGeo(
    new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, REAR_WHEEL_WIDTH, 28)
  );
  rearTireGeo.rotateZ(Math.PI * 0.5);

  // Rounded tire shoulders so the rubber silhouette looks meaty & curved from behind
  const tireShoulderGeo = trackGeo(new THREE.TorusGeometry(WHEEL_RADIUS - 0.042, 0.042, 10, 28));
  tireShoulderGeo.rotateY(Math.PI * 0.5);

  const rimBarrelGeo = trackGeo(
    new THREE.CylinderGeometry(WHEEL_RADIUS * 0.73, WHEEL_RADIUS * 0.73, 0.24, 24)
  );
  rimBarrelGeo.rotateZ(Math.PI * 0.5);

  const rimLipGeo = trackGeo(new THREE.TorusGeometry(WHEEL_RADIUS * 0.73, 0.016, 8, 24));
  rimLipGeo.rotateY(Math.PI * 0.5);

  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 0.26, 16));
  hubGeo.rotateZ(Math.PI * 0.5);

  const spokeGeo = trackGeo(new THREE.BoxGeometry(0.032, WHEEL_RADIUS * 0.68, 0.022));

  const rotorGeo = trackGeo(
    new THREE.CylinderGeometry(WHEEL_RADIUS * 0.59, WHEEL_RADIUS * 0.59, 0.026, 20)
  );
  rotorGeo.rotateZ(Math.PI * 0.5);

  const caliperGeo = trackGeo(new THREE.BoxGeometry(0.085, 0.145, 0.085));

  const frontSteerPivots = [];
  const wheelSpinGroups = [];
  const wheelFoldEntries = [];

  // Glowing cyan VTOL hover-thruster rings & downward plasma cones (revealed in Flight Mode)
  const vtolRingGeo = trackGeo(new THREE.TorusGeometry(0.24, 0.032, 8, 20));
  vtolRingGeo.rotateX(Math.PI * 0.5);
  const vtolRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38f4ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const vtolConeGeo = trackGeo(new THREE.ConeGeometry(0.26, 0.95, 12, 1, true));
  vtolConeGeo.rotateX(Math.PI); // Apex upward at thruster, flaring downward
  vtolConeGeo.translate(0, -0.48, 0);
  const vtolConeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x2de8ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  function buildWheel(isFront, side) {
    const axleZ = isFront ? FRONT_AXLE_Z : REAR_AXLE_Z;
    const trackX = side * (isFront ? FRONT_TRACK_X : REAR_TRACK_X);
    const width = isFront ? FRONT_WHEEL_WIDTH : REAR_WHEEL_WIDTH;

    const knuckle = new THREE.Group();
    knuckle.position.set(trackX, WHEEL_RADIUS, axleZ);
    group.add(knuckle);

    if (isFront) {
      frontSteerPivots.push(knuckle);
    }

    // Fold pivot rotates wheel 90° flat under chassis in Blade Runner Spinner Flight Mode
    const foldPivot = new THREE.Group();
    knuckle.add(foldPivot);

    // Stationary crimson brake caliper hugging the rotor
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(side * 0.02, 0.03, isFront ? 0.14 : -0.14);
    foldPivot.add(caliper);

    const spinGroup = new THREE.Group();
    foldPivot.add(spinGroup);
    wheelSpinGroups.push(spinGroup);

    const vtolRing = new THREE.Mesh(vtolRingGeo, vtolRingMat);
    vtolRing.position.set(0, -0.12, 0);
    vtolRing.visible = false;
    foldPivot.add(vtolRing);

    const vtolCone = new THREE.Mesh(vtolConeGeo, vtolConeMat);
    vtolCone.position.set(0, -0.14, 0);
    vtolCone.visible = false;
    knuckle.add(vtolCone);

    wheelFoldEntries.push({ foldPivot, side, vtolRing, vtolCone });

    const tire = new THREE.Mesh(isFront ? frontTireGeo : rearTireGeo, tireMat);
    spinGroup.add(tire);

    const outerFace = side * (width * 0.5 - 0.018);

    // Outer & inner rounded tire shoulders
    const outerShoulder = new THREE.Mesh(tireShoulderGeo, tireMat);
    outerShoulder.position.x = side * (width * 0.5 - 0.035);
    spinGroup.add(outerShoulder);

    const innerShoulder = new THREE.Mesh(tireShoulderGeo, tireMat);
    innerShoulder.position.x = -side * (width * 0.5 - 0.035);
    spinGroup.add(innerShoulder);

    const barrel = new THREE.Mesh(rimBarrelGeo, glossBlackMat);
    spinGroup.add(barrel);

    const lip = new THREE.Mesh(rimLipGeo, rimMat);
    lip.position.x = outerFace;
    spinGroup.add(lip);

    const hub = new THREE.Mesh(hubGeo, rimMat);
    spinGroup.add(hub);

    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.x = side * 0.02;
    spinGroup.add(rotor);

    // 5 concave split-Y forged metallic spokes
    const spokeCount = 5;
    for (let s = 0; s < spokeCount; s += 1) {
      const baseAngle = (s / spokeCount) * Math.PI * 2;
      for (const fork of [-0.14, 0.14]) {
        const ang = baseAngle + fork;
        const spoke = new THREE.Mesh(spokeGeo, rimMat);
        const rMid = WHEEL_RADIUS * 0.35;
        spoke.position.set(
          outerFace - side * 0.016,
          Math.cos(ang) * rMid,
          Math.sin(ang) * rMid
        );
        spoke.rotation.x = ang - fork * 0.45;
        spinGroup.add(spoke);
      }
    }
  }

  buildWheel(true, -1); // Front-Left
  buildWheel(true, 1); // Front-Right
  buildWheel(false, -1); // Rear-Left (0.34m wide!)
  buildWheel(false, 1); // Rear-Right (0.34m wide!)

  // =========================================================================
  // 9. VISUAL UPDATE LOOP & CLEANUP
  // =========================================================================

  const anim = {
    pitch: 0,
    roll: 0,
    slipYaw: 0,
    steer: 0,
    brakeFlare: 0,
    boostFlare: 0,
    hoverFactor: 0,
    clock: 0,
  };

  let activeLivery = "sunset";
  let activePlate = "AMU-26";
  let customUnderglowColor = null;

  const idleExhaustColor = new THREE.Color(0xff4412);
  const boostExhaustColor = new THREE.Color(0x00f0ff);
  const tempColor = new THREE.Color();

  function setLivery(liveryId) {
    const cfg = CAR_LIVERIES[liveryId];
    if (!cfg) return false;
    activeLivery = liveryId;
    bodyPaintMat.color.set(cfg.color);
    bodyPaintMat.metalness = cfg.metalness;
    bodyPaintMat.roughness = cfg.roughness;
    bodyPaintMat.clearcoat = cfg.clearcoat;
    return true;
  }

  function setUnderglowColor(hexOrNull) {
    if (!hexOrNull) {
      customUnderglowColor = null;
      return;
    }
    customUnderglowColor = new THREE.Color(hexOrNull);
  }

  function setLicensePlate(text) {
    if (!plateObj) return activePlate;
    activePlate = plateObj.redraw(text);
    return activePlate;
  }

  function getCustomization() {
    return {
      livery: activeLivery,
      underglow: customUnderglowColor ? `#${customUnderglowColor.getHexString()}` : null,
      plate: activePlate,
    };
  }

  /**
   * Updates animated car visuals from physics telemetry.
   *
   * @param {import('./contracts.js').CarVisualState} state
   * @param {number} dt
   */
  function updateVisuals(state = {}, dt = 0.016) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0.016, 0, 0.05);
    anim.clock += safeDt;

    const targetSteer = clamp(Number(state.steer) || 0, -1, 1);
    const targetPitch = clamp(Number(state.pitch) || 0, -0.09, 0.09);
    const targetRoll = clamp(Number(state.roll) || 0, -0.1, 0.1);
    const targetSlipYaw = clamp((Number(state.slipAngle) || 0) * 0.22, -0.16, 0.16);
    const braking = Boolean(state.braking);
    const drifting = Boolean(state.drifting);
    const boosting = Boolean(state.boosting);
    const rpmNorm = clamp(Number(state.rpmNorm) || 0.18, 0, 1);
    const wheelRotation = Number(state.wheelRotation) || 0;

    // Smooth sprung body dynamics
    anim.steer = expDamp(anim.steer, targetSteer, 16, safeDt);
    anim.pitch = expDamp(anim.pitch, targetPitch, 11, safeDt);
    anim.roll = expDamp(anim.roll, targetRoll, 10, safeDt);
    anim.slipYaw = expDamp(anim.slipYaw, targetSlipYaw, 9, safeDt);

    const idleVib = Math.sin(anim.clock * (28 + rpmNorm * 42)) * 0.0015;
    const squatDrop = -Math.abs(anim.pitch) * 0.12;
    chassisGroup.position.y = squatDrop + idleVib;
    chassisGroup.rotation.x = anim.pitch;
    chassisGroup.rotation.z = anim.roll;
    chassisGroup.rotation.y = anim.slipYaw;

    // Articulated front steering + 4-wheel spin (-Z forward -> negative X rotation)
    const steerAngle = anim.steer * MAX_STEER_RAD;
    for (let i = 0; i < frontSteerPivots.length; i += 1) {
      frontSteerPivots[i].rotation.y = steerAngle;
    }
    for (let i = 0; i < wheelSpinGroups.length; i += 1) {
      wheelSpinGroups[i].rotation.x = -wheelRotation;
    }

    // Curved LED taillight bar (1.7 idle -> 3.2 braking/drifting) + crimson PointLight (1.6 -> 3.0)
    const brakeTarget = braking || drifting ? 1.0 : 0.0;
    anim.brakeFlare = expDamp(anim.brakeFlare, brakeTarget, 18, safeDt);
    const brakePulse = brakeTarget > 0.5 ? 1.0 + 0.04 * Math.sin(anim.clock * 24) : 1.0;

    taillightMat.emissiveIntensity = (1.7 + anim.brakeFlare * 1.5) * brakePulse;
    taillightOpticMat.emissiveIntensity = (1.9 + anim.brakeFlare * 1.6) * brakePulse;
    caliperMat.emissiveIntensity = 0.85 + anim.brakeFlare * 1.3;
    tailPointLight.intensity = (1.6 + anim.brakeFlare * 1.4) * brakePulse;
    tailSpillMat.opacity = (0.16 + anim.brakeFlare * 0.16) * brakePulse;

    // Quad exhaust rims + additive nitro flame cones
    const boostTarget = boosting ? 1.0 : 0.0;
    anim.boostFlare = expDamp(anim.boostFlare, boostTarget, 14, safeDt);

    tempColor.copy(idleExhaustColor).lerp(boostExhaustColor, anim.boostFlare * 0.85);
    exhaustRingMat.emissive.copy(tempColor);
    exhaustRingMat.emissiveIntensity = 1.28 + rpmNorm * 0.22 + anim.boostFlare * 1.1;

    const showFlames = anim.boostFlare > 0.03;
    const flicker = 0.82 + 0.36 * Math.sin(anim.clock * 64) * Math.cos(anim.clock * 37);
    nitroOuterMat.opacity = clamp(anim.boostFlare * 0.72 * flicker, 0, 0.86);
    nitroInnerMat.opacity = clamp(anim.boostFlare * 0.88 * (0.9 + 0.1 * flicker), 0, 0.96);

    for (let i = 0; i < nitroOuterCones.length; i += 1) {
      const outer = nitroOuterCones[i];
      const inner = nitroInnerCones[i];
      outer.visible = showFlames;
      inner.visible = showFlames;
      if (showFlames) {
        const phase = 0.88 + 0.24 * Math.sin(anim.clock * 58 + i * 1.7);
        const lenScale = (0.35 + anim.boostFlare * 1.55) * phase;
        const radScale = 0.75 + anim.boostFlare * 0.45;
        outer.scale.set(radScale, radScale, lenScale);
        inner.scale.set(radScale * 0.85, radScale * 0.85, lenScale * 0.82);
      }
    }

    // Subtle rear engine-bay cyan/amber core breathing
    engineCoreCyanMat.emissiveIntensity = 1.15 + rpmNorm * 0.6 + anim.boostFlare * 0.9;
    engineCoreAmberMat.emissiveIntensity = 1.05 + rpmNorm * 0.65 + anim.boostFlare * 0.8;

    // Underbody neon accent tinted by custom Garage color or active world mode primary accent
    const accent = customUnderglowColor || sharedUniforms?.uAccentPrimary?.value;
    if (accent) {
      underglowStripMat.color.copy(accent);
      underglowStripMat.emissive.copy(accent);
      underglowPoolMat.color.copy(accent);
    }

    // Fade road contact shadows & ground pools smoothly when lifting off into Spinner Flight Mode
    const altitude = Math.max(0, Number(state.altitude) || 0);
    const groundFade = clamp(1.0 - altitude / 4.5, 0, 1);
    contactShadowMat.opacity = groundFade * 0.98;
    contactShadow.visible = groundFade > 0.02;
    tailSpill.visible = groundFade > 0.02;
    underglowPool.visible = groundFade > 0.02;

    const underPulse = 0.93 + 0.07 * Math.sin(anim.clock * 4.5);
    underglowStripMat.emissiveIntensity = (1.2 + anim.boostFlare * 1.0) * underPulse;
    underglowPoolMat.opacity = (0.11 + anim.boostFlare * 0.12) * underPulse * groundFade;

    // Blade Runner Spinner wheel hover-conversion & VTOL thruster cones
    const flightTarget = state.flightActive ? 1.0 : 0.0;
    anim.hoverFactor = expDamp(anim.hoverFactor, flightTarget, 6.5, safeDt);
    const showVtol = anim.hoverFactor > 0.04;
    const thrustBoost =
      (state.ascending ? 0.35 : 0) + anim.boostFlare * 0.35 + 0.06 * Math.sin(anim.clock * 46);
    vtolRingMat.opacity = clamp(anim.hoverFactor * (0.68 + thrustBoost * 0.25), 0, 0.85);
    vtolConeMat.opacity = clamp(anim.hoverFactor * (0.42 + thrustBoost * 0.32), 0, 0.72);

    for (let i = 0; i < wheelFoldEntries.length; i += 1) {
      const entry = wheelFoldEntries[i];
      entry.foldPivot.rotation.z = entry.side * anim.hoverFactor * (Math.PI * 0.48);
      entry.foldPivot.position.x = -entry.side * anim.hoverFactor * 0.14;
      entry.foldPivot.position.y = anim.hoverFactor * 0.05;
      entry.vtolRing.visible = showVtol;
      entry.vtolCone.visible = showVtol;
      if (showVtol) {
        const coneScaleY = (0.5 + anim.hoverFactor * 0.75) * (1.0 + thrustBoost * 0.6);
        entry.vtolCone.scale.set(
          0.7 + anim.hoverFactor * 0.35,
          coneScaleY,
          0.7 + anim.hoverFactor * 0.35
        );
      }
    }
  }

  function dispose() {
    for (let i = 0; i < geometries.length; i += 1) {
      geometries[i].dispose();
    }
    for (let i = 0; i < materials.length; i += 1) {
      materials[i].dispose();
    }
    for (let i = 0; i < textures.length; i += 1) {
      textures[i].dispose();
    }
  }

  // Initialize car at spawn default pose
  group.position.set(WORLD.CAR_SPAWN.x, WORLD.CAR_SPAWN.y, WORLD.CAR_SPAWN.z);
  group.rotation.y = WORLD.CAR_SPAWN.heading;

  return {
    group,
    updateVisuals,
    setLivery,
    setUnderglowColor,
    setLicensePlate,
    getCustomization,
    dispose,
  };
}
