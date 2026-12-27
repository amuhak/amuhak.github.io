/**
 * @fileoverview Sculpted 3D Cyber-Supercar Player Vehicle (`createPlayerCar`).
 * Coordinate convention: faces `-Z` locally (front nose at `z = -2.225`, rear tail at `z = +2.225`),
 * width `1.95m` (`x in [-0.975, +0.975]`), ground contact at `y = 0`, roof/wing peak `y <= 1.18m`.
 */

import { WORLD, injectWorldModeShader } from "./contracts.js";

const WHEEL_RADIUS = 0.34;
const FRONT_WHEEL_WIDTH = 0.26;
const REAR_WHEEL_WIDTH = 0.32;
const FRONT_AXLE_Z = -1.34;
const REAR_AXLE_Z = 1.3;
const FRONT_TRACK_X = 0.84;
const REAR_TRACK_X = 0.855;
const MAX_STEER_RAD = 0.44;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function expDamp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Extrudes a 2D side-profile shape `(u = z, v = y)` centered on `X = 0` facing `-Z`.
 * Optionally applies smooth 3D automotive sculpting (tumblehome narrowing toward roof
 * and nose/tail planform taper) and recomputes smooth vertex normals.
 *
 * @param {typeof import('three')} THREE
 * @param {THREE.Shape} shape
 * @param {object} extrudeOpts
 * @param {(x: number, y: number, z: number) => number} [xScaleFn]
 * @returns {THREE.BufferGeometry}
 */
function buildSideProfileExtrusion(THREE, shape, extrudeOpts, xScaleFn = null) {
  const depth = extrudeOpts.depth || 1.0;
  const geo = new THREE.ExtrudeGeometry(shape, {
    curveSegments: 16,
    steps: 1,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.05,
    bevelSegments: 4,
    ...extrudeOpts,
  });

  // Center extrusion thickness along local Z, then rotate -90 deg around Y so:
  // shape u -> +Z (front = -2.22, rear = +2.22), shape v -> +Y, depth -> X
  geo.translate(0, 0, -depth * 0.5);
  geo.rotateY(-Math.PI * 0.5);

  if (typeof xScaleFn === "function") {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      pos.setX(i, x * xScaleFn(x, y, z));
    }
    pos.needsUpdate = true;
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates the illuminated rear license plate CanvasTexture (`AMU-26`).
 *
 * @param {typeof import('three')} THREE
 * @returns {THREE.CanvasTexture | null}
 */
function createLicensePlateTexture(THREE) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Brushed obsidian-warm plate background
  const bg = ctx.createLinearGradient(0, 0, 0, 64);
  bg.addColorStop(0, "#1c1714");
  bg.addColorStop(1, "#0b090d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 64);

  // Outer glowing amber border frame
  ctx.strokeStyle = "#ffb84d";
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, 122, 58);

  // Header accent bar
  ctx.fillStyle = "#ff5a1f";
  ctx.fillRect(6, 6, 116, 12);

  ctx.fillStyle = "#09080c";
  ctx.font = "700 8px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("SHUTO-09 // GT", 64, 12.5);

  // Crisp glowing AMU-26 lettering
  ctx.fillStyle = "#fff4e0";
  ctx.shadowColor = "#ff7a2e";
  ctx.shadowBlur = 2;
  ctx.font = "700 28px monospace";
  ctx.fillText("AMU-26", 64, 42);
  ctx.shadowBlur = 0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a soft radial glow texture for ground underglow and headlight road pools.
 *
 * @param {typeof import('three')} THREE
 * @returns {THREE.CanvasTexture | null}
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
  grad.addColorStop(0.32, "rgba(255, 255, 255, 0.55)");
  grad.addColorStop(0.7, "rgba(255, 255, 255, 0.14)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Constructs the playable 3D cyber-supercar matching `WORLD.CAR_DIMS`
 * (`1.95m w x 1.18m h x 4.45m l`, facing `-Z`).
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

  // Inner sprung chassis group for pitch/roll/heave & drift visual counter-yaw
  const chassisGroup = new THREE.Group();
  chassisGroup.name = "SupercarChassis";
  group.add(chassisGroup);

  // =========================================================================
  // 1. MATERIALS (with World-Mode Shader Injection for GHOST_TERM / OG_2024)
  // =========================================================================

  // Rich metallic burnt-amber / obsidian clearcoat body paint
  const bodyPaintMat = trackMat(
    injectWorldModeShader(
      new THREE.MeshPhysicalMaterial({
        color: 0x4a1d12,
        emissive: 0x0e0302,
        emissiveIntensity: 0.14,
        metalness: 0.72,
        roughness: 0.24,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        reflectivity: 1.0,
      }),
      sharedUniforms,
      { gridScale: 1.45, interiorDim: 0.12, iridescentStrength: 0.55 }
    )
  );

  // Satin obsidian metallic secondary panels (rear fascia, wing pylons, louvers)
  const obsidianTrimMat = trackMat(
    injectWorldModeShader(
      new THREE.MeshStandardMaterial({
        color: 0x14161e,
        metalness: 0.52,
        roughness: 0.48,
      }),
      sharedUniforms,
      { gridScale: 1.75, interiorDim: 0.1, iridescentStrength: 0.45 }
    )
  );

  // Matte-satin forged carbon aero (splitter, diffuser strakes, side skirts, GT wing)
  const carbonMat = trackMat(
    injectWorldModeShader(
      new THREE.MeshStandardMaterial({
        color: 0x14161e,
        metalness: 0.38,
        roughness: 0.52,
      }),
      sharedUniforms,
      { gridScale: 1.9, interiorDim: 0.08, iridescentStrength: 0.45 }
    )
  );

  // Sculpted dark obsidian cockpit glass canopy
  const canopyGlassMat = trackMat(
    injectWorldModeShader(
      new THREE.MeshPhysicalMaterial({
        color: 0x060914,
        emissive: 0x02040a,
        emissiveIntensity: 0.12,
        metalness: 0.25,
        roughness: 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
      }),
      sharedUniforms,
      { gridScale: 1.6, interiorDim: 0.08, iridescentStrength: 0.55 }
    )
  );

  // Brushed bronze-titanium alloy rims
  const rimMat = trackMat(
    injectWorldModeShader(
      new THREE.MeshStandardMaterial({
        color: 0x9c8b78,
        metalness: 0.9,
        roughness: 0.22,
      }),
      sharedUniforms,
      { gridScale: 2.4, iridescentStrength: 0.5 }
    )
  );

  // Dark performance rubber tires
  const tireMat = trackMat(
    injectWorldModeShader(
      new THREE.MeshStandardMaterial({
        color: 0x121318,
        metalness: 0.12,
        roughness: 0.84,
      }),
      sharedUniforms,
      { gridScale: 2.2, iridescentStrength: 0.25 }
    )
  );

  // Brake rotor steel
  const rotorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c6370,
      metalness: 0.86,
      roughness: 0.32,
    })
  );

  // Glowing crimson brake calipers
  const caliperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff1c34,
      emissive: 0xff1830,
      emissiveIntensity: 1.0,
      metalness: 0.5,
      roughness: 0.28,
    })
  );

  // Full-width crisp vivid crimson LED taillight bar (1.55 idle -> 2.9 brake/drift)
  const taillightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff1838,
      emissive: 0xff1838,
      emissiveIntensity: 1.55,
      roughness: 0.16,
      metalness: 0.1,
    })
  );

  // Crisp inner crimson-scarlet LED filament core
  const taillightCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff3b58,
      emissive: 0xff2042,
      emissiveIntensity: 1.85,
      roughness: 0.14,
      metalness: 0.05,
    })
  );

  // Twin cool-white front LED headlights
  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4fbff,
      emissive: 0xdff5ff,
      emissiveIntensity: 2.6,
      roughness: 0.14,
      metalness: 0.1,
    })
  );

  // Engine deck reactor accent strip (cyan/amber cyber pulse)
  const reactorStripMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x30f0ff,
      emissive: 0x00e5ff,
      emissiveIntensity: 1.35,
      roughness: 0.22,
      metalness: 0.2,
    })
  );

  // Quad exhaust glowing rings (1.35 idle -> 2.4 boost)
  const exhaustRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff5a2a,
      emissive: 0xff3814,
      emissiveIntensity: 1.35,
      roughness: 0.22,
      metalness: 0.5,
    })
  );

  // Exhaust titanium housing barrel
  const exhaustHousingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x222530,
      metalness: 0.88,
      roughness: 0.28,
    })
  );

  // Underbody neon strips (tinted live by sharedUniforms.uAccentPrimary)
  const underglowStripMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfcee09,
      emissive: 0xfcee09,
      emissiveIntensity: 1.35,
      roughness: 0.22,
    })
  );

  // Nitro flame outer & inner additive cones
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
  // 2. SCULPTED SUPERCAR BODYWORK (Wedge Fuselage + Wide Haunches + Canopy)
  // =========================================================================

  // 2A. Central low-slung wedge fuselage (z in [-2.18, +2.18], beveled to ~4.44m length)
  const mainBodyShape = new THREE.Shape();
  mainBodyShape.moveTo(-2.14, 0.22); // nose tip bottom
  mainBodyShape.lineTo(-2.18, 0.34); // razor nose crest
  mainBodyShape.quadraticCurveTo(-1.82, 0.52, -1.26, 0.62); // low sculpted hood
  mainBodyShape.lineTo(-0.80, 0.72); // cowl / windshield base
  mainBodyShape.lineTo(0.45, 0.88); // rear shoulder deck spine
  mainBodyShape.lineTo(1.76, 0.87); // long fastback engine cover
  mainBodyShape.lineTo(2.11, 0.85); // ducktail upper lip
  mainBodyShape.lineTo(2.16, 0.72); // taillight recess upper edge
  mainBodyShape.lineTo(2.13, 0.44); // rear fascia vertical drop
  mainBodyShape.lineTo(1.84, 0.24); // rear diffuser undercut
  mainBodyShape.lineTo(1.36, 0.17); // rear floor pan
  mainBodyShape.lineTo(-1.42, 0.16); // flat aero undertray
  mainBodyShape.lineTo(-2.02, 0.18); // front under-splitter ramp
  mainBodyShape.closePath();

  const mainBodyGeo = trackGeo(
    buildSideProfileExtrusion(
      THREE,
      mainBodyShape,
      {
        depth: 1.06,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.04,
        bevelSegments: 4,
      },
      (_x, y, z) => {
        // Keep central fuselage clear of steering wheel wells while widening smoothly at nose & rear tail
        const noseTaper = z < -1.35 ? 1.0 - 0.12 * clamp((-1.35 - z) / 0.9, 0, 1) : 1.0;
        const rearWide = z > 1.65 ? 1.0 + 0.34 * clamp((z - 1.65) / 0.45, 0, 1) : 1.0;
        const frontWide = z < -1.72 ? 1.0 + 0.24 * clamp((-1.72 - z) / 0.4, 0, 1) : 1.0;
        const tumblehome = 1.0 - 0.06 * clamp((y - 0.48) / 0.52, 0, 1);
        return noseTaper * rearWide * frontWide * tumblehome;
      }
    )
  );
  const mainBodyMesh = new THREE.Mesh(mainBodyGeo, bodyPaintMat);
  chassisGroup.add(mainBodyMesh);

  // 2B. Sculpted Widebody Left & Right Fender Haunches (flared arches & side-intake waist)
  const haunchShape = new THREE.Shape();
  haunchShape.moveTo(-2.08, 0.24);
  haunchShape.quadraticCurveTo(-1.74, 0.74, -1.32, 0.78); // front wheel arch peak
  haunchShape.quadraticCurveTo(-0.88, 0.75, -0.58, 0.65); // front fender drop into door
  haunchShape.lineTo(0.28, 0.70); // sculpted door beltline
  haunchShape.quadraticCurveTo(0.84, 0.89, 1.34, 0.91); // muscular rear supercar haunch
  haunchShape.quadraticCurveTo(1.88, 0.89, 2.13, 0.80); // rear quarter shoulder
  haunchShape.lineTo(2.15, 0.46); // outer taillight corner wrap
  haunchShape.lineTo(1.74, 0.30); // behind rear wheel
  // Rear wheel arch cutout (clears r=0.34m tire with suspension travel)
  haunchShape.quadraticCurveTo(1.68, 0.74, 1.30, 0.75);
  haunchShape.quadraticCurveTo(0.92, 0.74, 0.86, 0.26);
  // Lower sill between wheels
  haunchShape.lineTo(-0.90, 0.24);
  // Front wheel arch cutout (clears steered r=0.34m front tire)
  haunchShape.quadraticCurveTo(-0.96, 0.72, -1.34, 0.73);
  haunchShape.quadraticCurveTo(-1.72, 0.72, -1.78, 0.24);
  haunchShape.closePath();

  const haunchGeo = trackGeo(
    buildSideProfileExtrusion(
      THREE,
      haunchShape,
      {
        depth: 0.26,
        bevelEnabled: true,
        bevelThickness: 0.055,
        bevelSize: 0.032,
        bevelSegments: 3,
      },
      (_x, y, z) => {
        // Subtle aerodynamic coke-bottle waist narrowing near doors, flaring at rear haunch
        const waist = 1.0 - 0.14 * Math.exp(-Math.pow((z + 0.08) / 0.58, 2));
        const rearFlare = 1.0 + 0.06 * clamp((z - 0.45) / 1.1, 0, 1);
        const topTaper = 1.0 - 0.12 * clamp((y - 0.58) / 0.4, 0, 1);
        return waist * rearFlare * topTaper;
      }
    )
  );

  for (const side of [-1, 1]) {
    const haunch = new THREE.Mesh(haunchGeo, bodyPaintMat);
    haunch.position.x = side * 0.77;
    chassisGroup.add(haunch);
  }

  // 2C. Sculpted Dark Glass Cockpit Canopy (tapered teardrop greenhouse, roof peak ~1.15m)
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-0.92, 0.66); // sleek raked windshield base
  canopyShape.quadraticCurveTo(-0.44, 1.08, -0.02, 1.15); // windshield crest / roof peak
  canopyShape.quadraticCurveTo(0.42, 1.14, 0.82, 1.00); // fastback roofline
  canopyShape.lineTo(1.22, 0.84); // rear buttress blend
  canopyShape.lineTo(1.12, 0.72);
  canopyShape.lineTo(-0.88, 0.62);
  canopyShape.closePath();

  const canopyGeo = trackGeo(
    buildSideProfileExtrusion(
      THREE,
      canopyShape,
      {
        depth: 1.12,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.035,
        bevelSegments: 4,
      },
      (_x, y, z) => {
        // Realistic supercar cabin tumblehome (narrower at roof, teardrop taper aft)
        const heightT = clamp((y - 0.64) / 0.52, 0, 1);
        const tumblehome = 1.0 - 0.25 * heightT;
        const teardrop = 1.0 - 0.18 * clamp((z - 0.2) / 1.1, 0, 1);
        const frontPinch = 1.0 - 0.12 * clamp((-0.4 - z) / 0.6, 0, 1);
        return tumblehome * teardrop * frontPinch;
      }
    )
  );
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyGlassMat);
  chassisGroup.add(canopyMesh);

  // Subtle metallic roof spine / A-pillar accent ridge
  const roofSpineGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.03, 0.82));
  const roofSpine = new THREE.Mesh(roofSpineGeo, obsidianTrimMat);
  roofSpine.position.set(0, 1.155, 0.16);
  roofSpine.rotation.x = 0.08;
  chassisGroup.add(roofSpine);

  // Side intake scoops tucked cleanly ahead of rear haunches
  const intakeGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.28, 0.64));
  const intakeTrimGeo = trackGeo(new THREE.BoxGeometry(0.03, 0.035, 0.56));
  for (const side of [-1, 1]) {
    const scoop = new THREE.Mesh(intakeGeo, carbonMat);
    scoop.position.set(side * 0.88, 0.46, 0.44);
    scoop.rotation.y = side * -0.14;
    chassisGroup.add(scoop);

    const blade = new THREE.Mesh(intakeTrimGeo, reactorStripMat);
    blade.position.set(side * 0.93, 0.48, 0.44);
    blade.rotation.y = side * -0.14;
    chassisGroup.add(blade);
  }

  // Swept cyber side wing mirrors
  const mirrorStemGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.028, 0.08));
  const mirrorCapGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.055, 0.14));
  for (const side of [-1, 1]) {
    const stem = new THREE.Mesh(mirrorStemGeo, obsidianTrimMat);
    stem.position.set(side * 0.84, 0.74, -0.58);
    stem.rotation.z = side * 0.22;
    chassisGroup.add(stem);

    const cap = new THREE.Mesh(mirrorCapGeo, bodyPaintMat);
    cap.position.set(side * 0.89, 0.77, -0.56);
    cap.rotation.y = side * -0.18;
    chassisGroup.add(cap);
  }

  // =========================================================================
  // 3. VENTED REAR ENGINE DECK + GLOWING REACTOR CORE STRIPS
  // =========================================================================

  const deckRecessGeo = trackGeo(new THREE.BoxGeometry(0.84, 0.04, 1.12));
  const deckRecess = new THREE.Mesh(deckRecessGeo, carbonMat);
  deckRecess.position.set(0, 0.89, 1.24);
  deckRecess.rotation.x = 0.03;
  chassisGroup.add(deckRecess);

  // Twin glowing cyber core strips beneath the louvered engine deck
  const coreStripGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.025, 0.94));
  for (const side of [-1, 1]) {
    const strip = new THREE.Mesh(coreStripGeo, reactorStripMat);
    strip.position.set(side * 0.24, 0.905, 1.25);
    strip.rotation.x = 0.03;
    chassisGroup.add(strip);
  }

  // 6 angled obsidian engine deck louvers
  const louverGeo = trackGeo(new THREE.BoxGeometry(0.82, 0.026, 0.12));
  for (let i = 0; i < 6; i += 1) {
    const louver = new THREE.Mesh(louverGeo, obsidianTrimMat);
    louver.position.set(0, 0.925 - i * 0.006, 0.82 + i * 0.165);
    louver.rotation.x = -0.22;
    chassisGroup.add(louver);
  }

  // =========================================================================
  // 4. LOWER AERO: FRONT SPLITTER, SIDE SKIRTS, AGGRESSIVE REAR DIFFUSER
  // =========================================================================

  // Front carbon splitter + side canards
  const splitterGeo = trackGeo(new THREE.BoxGeometry(1.92, 0.045, 0.56));
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, 0.15, -1.97);
  chassisGroup.add(splitter);

  const canardGeo = trackGeo(new THREE.BoxGeometry(0.035, 0.11, 0.28));
  for (const side of [-1, 1]) {
    const canard = new THREE.Mesh(canardGeo, carbonMat);
    canard.position.set(side * 0.955, 0.21, -2.02);
    chassisGroup.add(canard);
  }

  // Front grille air dam
  const grilleGeo = trackGeo(new THREE.BoxGeometry(1.36, 0.16, 0.08));
  const grille = new THREE.Mesh(grilleGeo, carbonMat);
  grille.position.set(0, 0.25, -2.20);
  chassisGroup.add(grille);

  // Sculpted left & right side aero skirts
  const skirtGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.075, 2.02));
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(skirtGeo, carbonMat);
    skirt.position.set(side * 0.915, 0.165, -0.02);
    chassisGroup.add(skirt);
  }

  // Aggressive dark rear diffuser housing + 5 vertical aero strakes
  const rearFasciaGeo = trackGeo(new THREE.BoxGeometry(1.86, 0.34, 0.12));
  const rearFascia = new THREE.Mesh(rearFasciaGeo, obsidianTrimMat);
  rearFascia.position.set(0, 0.56, 2.155);
  chassisGroup.add(rearFascia);

  const diffuserBaseGeo = trackGeo(new THREE.BoxGeometry(1.88, 0.24, 0.36));
  const diffuserBase = new THREE.Mesh(diffuserBaseGeo, carbonMat);
  diffuserBase.position.set(0, 0.26, 2.04);
  diffuserBase.rotation.x = 0.14;
  chassisGroup.add(diffuserBase);

  const strakeGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.21, 0.34));
  const strakeXs = [-0.74, -0.18, 0.0, 0.18, 0.74];
  for (let i = 0; i < strakeXs.length; i += 1) {
    const strake = new THREE.Mesh(strakeGeo, carbonMat);
    strake.position.set(strakeXs[i], 0.23, 2.07);
    strake.rotation.x = 0.12;
    chassisGroup.add(strake);
  }

  // =========================================================================
  // 5. RAISED TWIN-PYLON GT REAR WING (peak y <= 1.18m, width 1.92m)
  // =========================================================================

  const wingGroup = new THREE.Group();
  chassisGroup.add(wingGroup);

  const pylonShape = new THREE.Shape();
  pylonShape.moveTo(0, 0);
  pylonShape.lineTo(0.24, 0);
  pylonShape.lineTo(0.32, 0.29);
  pylonShape.lineTo(0.16, 0.29);
  pylonShape.closePath();

  const pylonGeo = trackGeo(
    buildSideProfileExtrusion(THREE, pylonShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
    })
  );
  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(pylonGeo, obsidianTrimMat);
    pylon.position.set(side * 0.52, 0.84, 1.80);
    wingGroup.add(pylon);
  }

  // Swept airfoil main wing blade
  const wingBladeGeo = trackGeo(new THREE.BoxGeometry(1.90, 0.04, 0.28));
  const wingBlade = new THREE.Mesh(wingBladeGeo, carbonMat);
  wingBlade.position.set(0, 1.125, 2.02);
  wingBlade.rotation.x = 0.11; // aggressive downforce angle of attack
  wingGroup.add(wingBlade);

  // Subtle wing upper amber-obsidian accent trim
  const wingAccentGeo = trackGeo(new THREE.BoxGeometry(1.86, 0.014, 0.05));
  const wingAccent = new THREE.Mesh(wingAccentGeo, bodyPaintMat);
  wingAccent.position.set(0, 1.148, 1.92);
  wingAccent.rotation.x = 0.11;
  wingGroup.add(wingAccent);

  // Sharp vertical wing endplates + thin crimson rear edge LED markers
  const endplateGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.17, 0.36));
  const endplateLedGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.12, 0.025));
  for (const side of [-1, 1]) {
    const plate = new THREE.Mesh(endplateGeo, carbonMat);
    plate.position.set(side * 0.955, 1.09, 2.01);
    wingGroup.add(plate);

    const led = new THREE.Mesh(endplateLedGeo, taillightMat);
    led.position.set(side * 0.955, 1.09, 2.185);
    wingGroup.add(led);
  }

  // =========================================================================
  // 6. SIGNATURE LIGHTING RIG (Full-Width Taillight, Quad Exhaust, Plate, Headlights)
  // =========================================================================

  // 6A. Full-width sleek vivid crimson LED taillight blade + wrap-around corner segments
  const tailBarGeo = trackGeo(new THREE.BoxGeometry(1.82, 0.062, 0.05));
  const tailBar = new THREE.Mesh(tailBarGeo, taillightMat);
  tailBar.position.set(0, 0.72, 2.205);
  chassisGroup.add(tailBar);

  const tailCoreGeo = trackGeo(new THREE.BoxGeometry(1.74, 0.022, 0.058));
  const tailCore = new THREE.Mesh(tailCoreGeo, taillightCoreMat);
  tailCore.position.set(0, 0.72, 2.21);
  chassisGroup.add(tailCore);

  // Outer stepped boomerang taillight cheek segments
  const tailCheekGeo = trackGeo(new THREE.BoxGeometry(0.26, 0.036, 0.055));
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(tailCheekGeo, taillightMat);
    cheek.position.set(side * 0.78, 0.655, 2.195);
    cheek.rotation.z = side * 0.22;
    chassisGroup.add(cheek);
  }

  // Center high-mount LED third brake light strip beneath the rear wing
  const thirdBrakeGeo = trackGeo(new THREE.BoxGeometry(0.52, 0.02, 0.036));
  const thirdBrake = new THREE.Mesh(thirdBrakeGeo, taillightCoreMat);
  thirdBrake.position.set(0, 0.875, 2.135);
  chassisGroup.add(thirdBrake);

  // Deep crimson rear PointLight positioned low & aft to illuminate the wet asphalt without flooding the fascia
  const tailPointLight = new THREE.PointLight(0xff1838, 1.5, 9.5, 1.75);
  tailPointLight.position.set(0, 0.32, 2.95);
  chassisGroup.add(tailPointLight);

  // 6B. Quad Glowing Circular Exhaust Rings + Translucent Nitro Flame Cones
  const exhaustBarrelGeo = trackGeo(
    new THREE.CylinderGeometry(0.072, 0.076, 0.20, 18, 1, true)
  );
  exhaustBarrelGeo.rotateX(Math.PI * 0.5);

  const exhaustRingGeo = trackGeo(new THREE.TorusGeometry(0.064, 0.014, 10, 20));

  const flameOuterGeo = trackGeo(new THREE.ConeGeometry(0.062, 0.85, 14, 1, true));
  flameOuterGeo.rotateX(Math.PI * 0.5);
  flameOuterGeo.translate(0, 0, 0.425);

  const flameInnerGeo = trackGeo(new THREE.ConeGeometry(0.034, 0.58, 12, 1, true));
  flameInnerGeo.rotateX(Math.PI * 0.5);
  flameInnerGeo.translate(0, 0, 0.29);

  const exhaustXs = [-0.56, -0.37, 0.37, 0.56];
  const nitroOuterCones = [];
  const nitroInnerCones = [];

  for (let i = 0; i < exhaustXs.length; i += 1) {
    const ex = exhaustXs[i];
    const ey = 0.275;
    const ez = 2.165;

    const barrel = new THREE.Mesh(exhaustBarrelGeo, exhaustHousingMat);
    barrel.position.set(ex, ey, ez);
    chassisGroup.add(barrel);

    const ring = new THREE.Mesh(exhaustRingGeo, exhaustRingMat);
    ring.position.set(ex, ey, ez + 0.095);
    chassisGroup.add(ring);

    const outerCone = new THREE.Mesh(flameOuterGeo, nitroOuterMat);
    outerCone.position.set(ex, ey, ez + 0.07);
    outerCone.scale.set(0.7, 0.7, 0.001);
    outerCone.visible = false;
    chassisGroup.add(outerCone);
    nitroOuterCones.push(outerCone);

    const innerCone = new THREE.Mesh(flameInnerGeo, nitroInnerMat);
    innerCone.position.set(ex, ey, ez + 0.07);
    innerCone.scale.set(0.65, 0.65, 0.001);
    innerCone.visible = false;
    chassisGroup.add(innerCone);
    nitroInnerCones.push(innerCone);
  }

  // 6C. Illuminated Rear License Plate (`AMU-26`)
  const plateTex = trackTex(createLicensePlateTexture(THREE));
  const plateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: plateTex || null,
      emissive: 0xffe8cc,
      emissiveMap: plateTex || null,
      emissiveIntensity: 0.85,
      roughness: 0.42,
      metalness: 0.15,
    })
  );
  const plateGeo = trackGeo(new THREE.PlaneGeometry(0.46, 0.21));
  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  plateMesh.position.set(0, 0.495, 2.222);
  chassisGroup.add(plateMesh);

  // 6D. Twin Front Cool-White LED Headlights + Forward Road SpotLight + Light Pools
  const headlightMainGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.052, 0.08));
  const headlightDrlGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.022, 0.06));
  for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(headlightMainGeo, headlightMat);
    lamp.position.set(side * 0.66, 0.445, -2.145);
    lamp.rotation.y = side * -0.24;
    lamp.rotation.z = side * 0.1;
    chassisGroup.add(lamp);

    const drl = new THREE.Mesh(headlightDrlGeo, headlightMat);
    drl.position.set(side * 0.74, 0.49, -2.08);
    drl.rotation.y = side * -0.3;
    drl.rotation.z = side * 0.16;
    chassisGroup.add(drl);
  }

  // Forward SpotLight casting real cool-white illumination on the boulevard ahead
  const headlightSpot = new THREE.SpotLight(0xdff3ff, 14, 38, 0.56, 0.72, 1.35);
  headlightSpot.position.set(0, 0.56, -2.05);
  const headlightTarget = new THREE.Object3D();
  headlightTarget.position.set(0, 0.0, -15.5);
  chassisGroup.add(headlightSpot);
  chassisGroup.add(headlightTarget);
  headlightSpot.target = headlightTarget;

  // Soft additive ground glow texture for headlight pools + underglow apron
  const softGlowTex = trackTex(createSoftGlowTexture(THREE));

  const roadPoolMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xcbeeff,
      map: softGlowTex || null,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const roadPoolGeo = trackGeo(new THREE.PlaneGeometry(2.6, 8.2));
  roadPoolGeo.rotateX(-Math.PI * 0.5);
  for (const side of [-1, 1]) {
    const pool = new THREE.Mesh(roadPoolGeo, roadPoolMat);
    pool.position.set(side * 0.82, 0.032, -6.2);
    pool.rotation.y = side * -0.04;
    group.add(pool);
  }

  // 6E. Underbody Neon Underglow (tinted dynamically by sharedUniforms.uAccentPrimary)
  const underBarSideGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.025, 2.35));
  for (const side of [-1, 1]) {
    const bar = new THREE.Mesh(underBarSideGeo, underglowStripMat);
    bar.position.set(side * 0.80, 0.135, 0.0);
    chassisGroup.add(bar);
  }

  const underglowPoolMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfcee09,
      map: softGlowTex || null,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const underglowPoolGeo = trackGeo(new THREE.PlaneGeometry(3.2, 5.4));
  underglowPoolGeo.rotateX(-Math.PI * 0.5);
  const underglowPool = new THREE.Mesh(underglowPoolGeo, underglowPoolMat);
  underglowPool.position.set(0, 0.028, 0.05);
  group.add(underglowPool);

  // =========================================================================
  // 7. 4 ARTICULATED WHEELS (Steering Front Knuckles, Multi-Spoke Rims, Calipers)
  // =========================================================================

  const frontTireGeo = trackGeo(
    new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, FRONT_WHEEL_WIDTH, 28)
  );
  frontTireGeo.rotateZ(Math.PI * 0.5);

  const rearTireGeo = trackGeo(
    new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, REAR_WHEEL_WIDTH, 28)
  );
  rearTireGeo.rotateZ(Math.PI * 0.5);

  const sidewallRingGeo = trackGeo(new THREE.TorusGeometry(WHEEL_RADIUS - 0.05, 0.045, 10, 28));
  sidewallRingGeo.rotateY(Math.PI * 0.5);

  const rimBarrelGeo = trackGeo(
    new THREE.CylinderGeometry(WHEEL_RADIUS * 0.72, WHEEL_RADIUS * 0.72, 0.22, 24)
  );
  rimBarrelGeo.rotateZ(Math.PI * 0.5);

  const rimLipGeo = trackGeo(new THREE.TorusGeometry(WHEEL_RADIUS * 0.72, 0.016, 8, 24));
  rimLipGeo.rotateY(Math.PI * 0.5);

  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 0.26, 16));
  hubGeo.rotateZ(Math.PI * 0.5);

  const spokeGeo = trackGeo(new THREE.BoxGeometry(0.032, WHEEL_RADIUS * 0.68, 0.024));

  const rotorGeo = trackGeo(new THREE.CylinderGeometry(WHEEL_RADIUS * 0.58, WHEEL_RADIUS * 0.58, 0.026, 20));
  rotorGeo.rotateZ(Math.PI * 0.5);

  const caliperGeo = trackGeo(new THREE.BoxGeometry(0.085, 0.14, 0.085));

  const frontSteerPivots = [];
  const wheelSpinGroups = [];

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

    // Stationary glowing brake caliper (mounted on steering knuckle, faces inward/rearward)
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(side * 0.02, 0.03, isFront ? 0.14 : -0.14);
    knuckle.add(caliper);

    // Spinning tire + rim + rotor assembly
    const spinGroup = new THREE.Group();
    knuckle.add(spinGroup);
    wheelSpinGroups.push(spinGroup);

    const tire = new THREE.Mesh(isFront ? frontTireGeo : rearTireGeo, tireMat);
    spinGroup.add(tire);

    const outerOffset = side * (width * 0.5 - 0.018);

    const sidewall = new THREE.Mesh(sidewallRingGeo, tireMat);
    sidewall.position.x = side * (width * 0.5 - 0.032);
    spinGroup.add(sidewall);

    const barrel = new THREE.Mesh(rimBarrelGeo, obsidianTrimMat);
    spinGroup.add(barrel);

    const lip = new THREE.Mesh(rimLipGeo, rimMat);
    lip.position.x = outerOffset;
    spinGroup.add(lip);

    const hub = new THREE.Mesh(hubGeo, rimMat);
    spinGroup.add(hub);

    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.x = side * 0.02;
    spinGroup.add(rotor);

    // 5 split-Y cyber spokes on the outer wheel face
    const spokeCount = 5;
    for (let s = 0; s < spokeCount; s += 1) {
      const baseAngle = (s / spokeCount) * Math.PI * 2;
      for (const fork of [-0.14, 0.14]) {
        const ang = baseAngle + fork;
        const spoke = new THREE.Mesh(spokeGeo, rimMat);
        const rMid = WHEEL_RADIUS * 0.35;
        spoke.position.set(
          outerOffset - side * 0.015,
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
  buildWheel(false, -1); // Rear-Left
  buildWheel(false, 1); // Rear-Right

  // =========================================================================
  // 8. VISUAL UPDATE LOOP & CLEANUP
  // =========================================================================

  const anim = {
    pitch: 0,
    roll: 0,
    slipYaw: 0,
    steer: 0,
    brakeFlare: 0,
    boostFlare: 0,
    clock: 0,
  };

  const idleExhaustColor = new THREE.Color(0xff3b0a);
  const boostExhaustColor = new THREE.Color(0x00f0ff);
  const tempColor = new THREE.Color();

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

    // Subtle engine idle vibration + suspension heave
    const idleVib = Math.sin(anim.clock * (28 + rpmNorm * 42)) * 0.0018;
    const squatDrop = -Math.abs(anim.pitch) * 0.12;
    chassisGroup.position.y = squatDrop + idleVib;
    chassisGroup.rotation.x = anim.pitch;
    chassisGroup.rotation.z = anim.roll;
    chassisGroup.rotation.y = anim.slipYaw;

    // Articulated front steering + 4-wheel spin (forward = -Z -> negative X rotation)
    const steerAngle = anim.steer * MAX_STEER_RAD;
    for (let i = 0; i < frontSteerPivots.length; i += 1) {
      frontSteerPivots[i].rotation.y = steerAngle;
    }
    for (let i = 0; i < wheelSpinGroups.length; i += 1) {
      wheelSpinGroups[i].rotation.x = -wheelRotation;
    }

    // Brake & drift taillight flare (1.55 -> 2.9) + rear asphalt crimson PointLight (1.5 -> 2.8)
    const brakeTarget = braking || drifting ? 1.0 : 0.0;
    anim.brakeFlare = expDamp(anim.brakeFlare, brakeTarget, 18, safeDt);
    const brakePulse = brakeTarget > 0.5 ? 1.0 + 0.05 * Math.sin(anim.clock * 24) : 1.0;

    taillightMat.emissiveIntensity = (1.55 + anim.brakeFlare * 1.35) * brakePulse;
    taillightCoreMat.emissiveIntensity = (1.85 + anim.brakeFlare * 1.45) * brakePulse;
    caliperMat.emissiveIntensity = 1.0 + anim.brakeFlare * 1.3;
    tailPointLight.intensity = (1.5 + anim.brakeFlare * 1.3) * brakePulse;

    // Nitro exhaust plumes + quad exhaust ring heat/color shift (1.35 -> 2.4 on boost)
    const boostTarget = boosting ? 1.0 : 0.0;
    anim.boostFlare = expDamp(anim.boostFlare, boostTarget, 14, safeDt);

    tempColor.copy(idleExhaustColor).lerp(boostExhaustColor, anim.boostFlare * 0.85);
    exhaustRingMat.emissive.copy(tempColor);
    exhaustRingMat.emissiveIntensity = 1.25 + rpmNorm * 0.25 + anim.boostFlare * 1.0;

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

    // Engine deck cyber core pulse
    reactorStripMat.emissiveIntensity = 1.2 + rpmNorm * 0.7 + anim.boostFlare * 1.1;

    // Underbody neon underglow tinted by active world mode primary accent
    const accent = sharedUniforms?.uAccentPrimary?.value;
    if (accent) {
      underglowStripMat.color.copy(accent);
      underglowStripMat.emissive.copy(accent);
      underglowPoolMat.color.copy(accent);
    }
    const underPulse = 0.92 + 0.08 * Math.sin(anim.clock * 4.5);
    underglowStripMat.emissiveIntensity = (1.35 + anim.boostFlare * 1.05) * underPulse;
    underglowPoolMat.opacity = (0.16 + anim.boostFlare * 0.14) * underPulse;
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

  // Initialize car at spawn default elevation cleanly
  group.position.set(WORLD.CAR_SPAWN.x, WORLD.CAR_SPAWN.y, WORLD.CAR_SPAWN.z);
  group.rotation.y = WORLD.CAR_SPAWN.heading;

  return {
    group,
    updateVisuals,
    dispose,
  };
}
