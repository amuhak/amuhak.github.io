/**
 * @fileoverview Instanced AI Ground Traffic (24 smooth-lofted clearcoat fastback sedans
 * with synced grounded contact shadows) and Aerial Flying Cyber-Spinners (18 craft)
 * (`createTrafficAndSpinners`). Zero per-frame GC allocation.
 */

import * as BufferGeometryUtils from "three/addons/utils/BufferGeometryUtils.js";
import {
  WORLD,
  getBoulevardCenterX,
  getBoulevardSlope,
  injectWorldModeShader,
} from "./contracts.js";

const LANE_LIMIT = 136; // Wraps cleanly inside the 288m city perimeter (+/- 144m)
const LANE_SPAN = LANE_LIMIT * 2;
const MAX_DT = 0.05;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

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

function wrapCoord(v) {
  let out = ((v + LANE_LIMIT) % LANE_SPAN + LANE_SPAN) % LANE_SPAN - LANE_LIMIT;
  if (out === -LANE_LIMIT && v > 0) out = LANE_LIMIT;
  return out;
}

/**
 * Safely merges multiple BufferGeometries by normalizing them to non-indexed
 * with consistent position/normal attributes, then disposes source geometries.
 */
function mergeNormalized(list) {
  const prepped = list.map((src) => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (g.attributes.uv) g.deleteAttribute("uv");
    return g;
  });
  const merged = BufferGeometryUtils.mergeGeometries(prepped, false);
  for (let i = 0; i < prepped.length; i += 1) prepped[i].dispose();
  for (let i = 0; i < list.length; i += 1) list[i].dispose();
  return merged;
}

/**
 * Builds a smooth-shaded multi-station lofted tapered fastback/sedan hull facing `-Z`
 * (`length ~4.30m`, `width ~1.84m`, `height ~1.22m`, angled windshield & curved roof)
 * so AI traffic catches realistic PMREM `scene.environment` sky reflections!
 */
function buildTrafficSedanGeometry(THREE) {
  const zStations = [
    -2.14, -2.02, -1.78, -1.42, -1.04, -0.64, -0.22, 0.24, 0.68, 1.12, 1.56, 1.9, 2.12,
  ];
  const widthKeys = [
    [-2.14, 0.54],
    [-1.94, 0.80],
    [-1.42, 0.90],
    [-0.22, 0.88],
    [1.12, 0.92],
    [1.86, 0.85],
    [2.12, 0.72],
  ];
  const topHeightKeys = [
    [-2.14, 0.36],
    [-1.88, 0.54],
    [-1.12, 0.66], // hood cowl
    [-0.52, 1.14], // angled windshield crest
    [0.24, 1.22], // curved roof crown
    [0.92, 1.12], // smooth fastback slope
    [1.62, 0.84], // rear deck
    [2.02, 0.76], // trunk lip
    [2.12, 0.56], // curved rear fascia
  ];
  const botHeightKeys = [
    [-2.14, 0.20],
    [-1.78, 0.16],
    [1.42, 0.16],
    [1.92, 0.24],
    [2.12, 0.34],
  ];

  const S = zStations.length;
  const R = 20;
  const positions = [];
  const indices = [];

  for (let i = 0; i < S; i += 1) {
    const z = zStations[i];
    const halfW = sampleCurve(widthKeys, z);
    const yTop = sampleCurve(topHeightKeys, z);
    const yBot = sampleCurve(botHeightKeys, z);

    // Stronger greenhouse tumblehome where the cabin rises above beltline
    const cabinRatio = clamp((yTop - 0.72) / 0.5, 0, 1);

    for (let j = 0; j < R; j += 1) {
      const theta = -Math.PI * 0.5 + (j / R) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const signX = cosT >= 0 ? 1 : -1;
      const absCos = Math.abs(cosT);
      const vNorm = 0.5 + 0.5 * sinT;

      const lowerTuck = 1.0 - 0.12 * smoothstep(0.28, 0.0, vNorm);
      const cabinPinch = 1.0 - (0.14 + 0.24 * cabinRatio) * smoothstep(0.54, 0.98, vNorm);
      const x = signX * halfW * Math.pow(absCos, 0.74) * lowerTuck * cabinPinch;

      const yMid = (yBot + yTop) * 0.5;
      const yHalf = (yTop - yBot) * 0.5;
      const y = yMid + yHalf * Math.sign(sinT) * Math.pow(Math.abs(sinT), 0.78);

      let zOut = z;
      if (z > 1.75) {
        zOut -= smoothstep(1.75, 2.12, z) * 0.08 * absCos * absCos;
      } else if (z < -1.75) {
        zOut += smoothstep(-1.75, -2.14, z) * 0.10 * absCos * absCos;
      }

      positions.push(x, y, zOut);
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
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Front cap (-Z)
  const fCenter = positions.length / 3;
  positions.push(0, 0.28, -2.14);
  for (let j = 0; j < R; j += 1) {
    indices.push(fCenter, (j + 1) % R, j);
  }

  // Rear cap (+Z)
  const lastRow = (S - 1) * R;
  const rCenter = positions.length / 3;
  positions.push(0, 0.45, 2.12);
  for (let j = 0; j < R; j += 1) {
    indices.push(rCenter, lastRow + j, lastRow + ((j + 1) % R));
  }

  const body = new THREE.BufferGeometry();
  body.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  body.setIndex(indices);
  body.computeVertexNormals();
  return body;
}

/**
 * Builds 4 crisp recessed window quads (sloped windshield, rear fastback backlight,
 * left/right side window strips) so AI sedans keep their clearcoat metallic roof & pillars.
 */
function buildTrafficGlassGeometry(THREE) {
  const windshield = new THREE.BoxGeometry(1.14, 0.035, 0.62);
  windshield.rotateX(0.56);
  windshield.translate(0, 0.92, -0.78);

  const rearGlass = new THREE.BoxGeometry(1.12, 0.035, 0.70);
  rearGlass.rotateX(-0.43);
  rearGlass.translate(0, 0.95, 1.10);

  const sideL = new THREE.BoxGeometry(0.035, 0.26, 1.42);
  sideL.rotateZ(-0.34);
  sideL.translate(-0.62, 0.91, 0.14);

  const sideR = new THREE.BoxGeometry(0.035, 0.26, 1.42);
  sideR.rotateZ(0.34);
  sideR.translate(0.62, 0.91, 0.14);

  return mergeNormalized([windshield, rearGlass, sideL, sideR]);
}

/**
 * Builds glowing amber rooftop TAXI cap sign positioned cleanly on the sedan roof.
 */
function buildTaxiCapGeometry(THREE) {
  const cap = new THREE.BoxGeometry(0.46, 0.14, 0.22);
  cap.translate(0, 1.29, 0.08);
  return cap;
}

/**
 * Builds twin cool-white headlight strip geometry facing `-Z`.
 */
function buildTrafficHeadlightsGeometry(THREE) {
  const left = new THREE.BoxGeometry(0.38, 0.08, 0.07);
  left.translate(-0.56, 0.44, -2.06);
  const right = new THREE.BoxGeometry(0.38, 0.08, 0.07);
  right.translate(0.56, 0.44, -2.06);
  return mergeNormalized([left, right]);
}

/**
 * Builds sleek rear crimson LED taillight bar geometry at `+Z`.
 */
function buildTrafficTaillightsGeometry(THREE) {
  const bar = new THREE.BoxGeometry(1.48, 0.085, 0.07);
  bar.translate(0, 0.62, 2.08);
  return bar;
}

/**
 * Builds sleek dark wheel cylinders tucked cleanly beneath the sedan arches.
 */
function buildTrafficWheelsGeometry(THREE) {
  const wheels = [];
  const positions = [
    [-0.82, 0.30, -1.28],
    [0.82, 0.30, -1.28],
    [-0.83, 0.30, 1.24],
    [0.83, 0.30, 1.24],
  ];
  for (let i = 0; i < positions.length; i += 1) {
    const w = new THREE.CylinderGeometry(0.30, 0.30, 0.24, 14);
    w.rotateZ(Math.PI * 0.5);
    w.translate(positions[i][0], positions[i][1], positions[i][2]);
    wheels.push(w);
  }
  return mergeNormalized(wheels);
}

/**
 * Creates a soft elliptical radial-gradient Contact Shadow CanvasTexture for AI traffic.
 */
function createTrafficShadowTexture(THREE) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, 128, 256);

  const grad = ctx.createRadialGradient(64, 128, 8, 64, 128, 62);
  grad.addColorStop(0, "rgba(2, 4, 9, 0.90)");
  grad.addColorStop(0.55, "rgba(2, 4, 9, 0.62)");
  grad.addColorStop(0.84, "rgba(2, 4, 9, 0.18)");
  grad.addColorStop(1, "rgba(2, 4, 9, 0.0)");

  ctx.save();
  ctx.translate(64, 128);
  ctx.scale(1.0, 1.95);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds sleek wedge flying cyber-spinner fuselage + twin side thruster pods facing `-Z`.
 */
function buildSpinnerHullGeometry(THREE) {
  const shape = new THREE.Shape();
  shape.moveTo(-2.05, 0.12);
  shape.lineTo(-1.75, 0.36);
  shape.lineTo(-0.45, 0.78);
  shape.lineTo(0.95, 0.72);
  shape.lineTo(1.95, 0.34);
  shape.lineTo(1.85, -0.05);
  shape.lineTo(-1.75, -0.08);
  shape.closePath();

  const core = new THREE.ExtrudeGeometry(shape, {
    depth: 1.15,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  core.translate(0, 0, -0.575);
  core.rotateY(-Math.PI * 0.5);

  const podLeft = new THREE.BoxGeometry(0.46, 0.34, 2.35);
  podLeft.translate(-0.92, 0.08, 0.12);
  const podRight = new THREE.BoxGeometry(0.46, 0.34, 2.35);
  podRight.translate(0.92, 0.08, 0.12);

  return mergeNormalized([core, podLeft, podRight]);
}

/**
 * Builds glowing quad rear thrusters + belly hover glow strips for aerial spinners.
 */
function buildSpinnerThrustersGeometry(THREE) {
  const rearL = new THREE.BoxGeometry(0.36, 0.2, 0.24);
  rearL.translate(-0.92, 0.08, 1.36);
  const rearR = new THREE.BoxGeometry(0.36, 0.2, 0.24);
  rearR.translate(0.92, 0.08, 1.36);
  const bellyL = new THREE.BoxGeometry(0.18, 0.06, 1.45);
  bellyL.translate(-0.92, -0.12, 0.08);
  const bellyR = new THREE.BoxGeometry(0.18, 0.06, 1.45);
  bellyR.translate(0.92, -0.12, 0.08);
  return mergeNormalized([rearL, rearR, bellyL, bellyR]);
}

/**
 * Builds nose headlight & dorsal navigation strobe pod for aerial spinners.
 */
function buildSpinnerStrobeGeometry(THREE) {
  const nose = new THREE.BoxGeometry(0.76, 0.12, 0.14);
  nose.translate(0, 0.22, -2.06);
  const dorsal = new THREE.BoxGeometry(0.22, 0.12, 0.22);
  dorsal.translate(0, 0.86, 0.28);
  return mergeNormalized([nose, dorsal]);
}

/**
 * Defines 24 non-overlapping ground traffic vehicles across the main boulevard,
 * cross-streets (`Z = -48, 0, +48`), and secondary avenues (`X = -64, +64`).
 * Leaves the player spawn zone (`X = 3.4, Z = 42`) completely clear on boot!
 */
function createGroundTrafficDefs() {
  const lanes = [
    // Main curved boulevard X = getBoulevardCenterX(z) (4 lanes, 10 cars total)
    { axis: "z", fixed: 3.4, dir: -1, speed: 15.8, starts: [-22, -106], isMainBlvd: true },
    { axis: "z", fixed: 7.6, dir: -1, speed: 11.8, starts: [108, 14, -76], isMainBlvd: true },
    { axis: "z", fixed: -3.4, dir: 1, speed: 16.6, starts: [-104, -12, 78], isMainBlvd: true },
    { axis: "z", fixed: -7.6, dir: 1, speed: 11.2, starts: [-62, 68], isMainBlvd: true },

    // Cross-streets Z = -48, 0, +48 (8 cars total)
    { axis: "x", fixed: -44.6, dir: 1, speed: 13.4, starts: [-88] },
    { axis: "x", fixed: -51.4, dir: -1, speed: 14.2, starts: [72] },
    { axis: "x", fixed: 3.4, dir: 1, speed: 12.6, starts: [-110, 44] },
    { axis: "x", fixed: -3.4, dir: -1, speed: 13.8, starts: [92] },
    { axis: "x", fixed: 51.4, dir: 1, speed: 11.4, starts: [-74] },
    { axis: "x", fixed: 44.6, dir: -1, speed: 14.8, starts: [106, -34] },

    // Secondary avenues X = -64, +64 (6 cars total)
    { axis: "z", fixed: -60.8, dir: -1, speed: 12.8, starts: [84, -48] },
    { axis: "z", fixed: -67.2, dir: 1, speed: 10.6, starts: [-28] },
    { axis: "z", fixed: 67.2, dir: -1, speed: 13.2, starts: [52] },
    { axis: "z", fixed: 60.8, dir: 1, speed: 14.4, starts: [-96, 36] },
  ];

  // Realistic clearcoat automotive finishes catching twilight IBL reflections
  const palette = [
    0x2c3340, // metallic charcoal graphite
    0x1e2f52, // midnight cobalt metallic
    0x9aa4b5, // liquid titanium silver
    0x7a1e2e, // deep crimson metallic
    0x8f451d, // burnt bronze copper
    0x444f61, // pearl steel slate
  ];

  const cars = [];
  let idx = 0;

  for (let l = 0; l < lanes.length; l += 1) {
    const lane = lanes[l];
    const heading =
      lane.axis === "z"
        ? lane.dir < 0
          ? 0
          : Math.PI
        : lane.dir > 0
          ? -Math.PI * 0.5
          : Math.PI * 0.5;

    for (let s = 0; s < lane.starts.length; s += 1) {
      const along = lane.starts[s];
      const isMainBlvd = Boolean(lane.isMainBlvd);
      const startZ = lane.axis === "z" ? along : lane.fixed;
      const startX = lane.axis === "x" ? along : isMainBlvd ? getBoulevardCenterX(startZ) + lane.fixed : lane.fixed;
      const startHeading = isMainBlvd ? heading + Math.atan(getBoulevardSlope(startZ)) : heading;
      cars.push({
        kind: "ground",
        axis: lane.axis,
        fixed: lane.fixed,
        isMainBlvd,
        dir: lane.dir,
        speed: lane.speed,
        along,
        heading: startHeading,
        baseHeading: heading,
        x: startX,
        y: WORLD.ROAD_Y,
        z: startZ,
        pitch: 0,
        colorHex: palette[idx % palette.length],
        phase: idx * 1.13,
      });
      idx += 1;
    }
  }

  // 8 Elevated Shuto Expressway viaduct cars (4 per curve, opposite directions, zero extra draw calls!)
  const viaductSpecs = [
    { viaductIndex: 0, t: 0.14, speed: 0.055, dir: 1, laneOffset: 2.2 },
    { viaductIndex: 0, t: 0.62, speed: 0.052, dir: 1, laneOffset: 2.2 },
    { viaductIndex: 0, t: 0.36, speed: 0.058, dir: -1, laneOffset: -2.2 },
    { viaductIndex: 0, t: 0.84, speed: 0.05, dir: -1, laneOffset: -2.2 },
    { viaductIndex: 1, t: 0.18, speed: 0.05, dir: 1, laneOffset: 2.2 },
    { viaductIndex: 1, t: 0.66, speed: 0.054, dir: 1, laneOffset: 2.2 },
    { viaductIndex: 1, t: 0.38, speed: 0.052, dir: -1, laneOffset: -2.2 },
    { viaductIndex: 1, t: 0.86, speed: 0.048, dir: -1, laneOffset: -2.2 },
  ];
  for (let v = 0; v < viaductSpecs.length; v += 1) {
    const spec = viaductSpecs[v];
    cars.push({
      kind: "viaduct",
      viaductIndex: spec.viaductIndex,
      t: spec.t,
      speed: spec.speed,
      dir: spec.dir,
      laneOffset: spec.laneOffset,
      heading: 0,
      x: 0,
      y: 16,
      z: 0,
      pitch: 0,
      colorHex: palette[idx % palette.length],
      phase: idx * 1.13,
    });
    idx += 1;
  }

  return cars;
}

/**
 * Defines 18 aerial flying cyber-spinners cruising high-altitude corridors & skyline orbits
 * (`Y = 26..68m`) above the city canyons.
 */
function createAerialSpinnerDefs() {
  const thrusterPalette = [0x00f0ff, 0xff2a85, 0x30e1cf, 0xffaa33, 0x00ff88, 0xcf30ff];

  const defs = [
    { kind: "lane", axis: "z", fixed: -5.5, y: 28, dir: -1, speed: 16.5, along: -30, bobAmp: 0.7 },
    { kind: "lane", axis: "z", fixed: 5.5, y: 34, dir: 1, speed: 18.0, along: 64, bobAmp: 0.9 },
    { kind: "lane", axis: "z", fixed: -8.5, y: 46, dir: -1, speed: 20.5, along: 92, bobAmp: 0.8 },
    { kind: "lane", axis: "z", fixed: 8.5, y: 54, dir: 1, speed: 15.2, along: -82, bobAmp: 1.0 },
    { kind: "lane", axis: "x", fixed: -48, y: 31, dir: 1, speed: 17.4, along: -70, bobAmp: 0.8 },
    { kind: "lane", axis: "x", fixed: 0, y: 40, dir: -1, speed: 19.2, along: 55, bobAmp: 0.7 },
    { kind: "lane", axis: "x", fixed: 48, y: 36, dir: 1, speed: 16.0, along: 10, bobAmp: 0.9 },
    { kind: "lane", axis: "x", fixed: -20, y: 58, dir: -1, speed: 21.5, along: -18, bobAmp: 1.1 },
    { kind: "lane", axis: "z", fixed: -64, y: 38, dir: 1, speed: 17.8, along: -42, bobAmp: 0.8 },
    { kind: "lane", axis: "z", fixed: 64, y: 44, dir: -1, speed: 18.6, along: 48, bobAmp: 0.9 },

    { kind: "orbit", cx: 0, cz: -18, rx: 52, rz: 44, y: 30, omega: 0.19, angle: 0.4, bobAmp: 1.1 },
    { kind: "orbit", cx: 8, cz: -10, rx: 68, rz: 58, y: 37, omega: -0.15, angle: 2.1, bobAmp: 1.3 },
    { kind: "orbit", cx: -12, cz: 6, rx: 84, rz: 72, y: 45, omega: 0.13, angle: 3.9, bobAmp: 1.4 },
    { kind: "orbit", cx: 24, cz: -24, rx: 46, rz: 38, y: 50, omega: -0.21, angle: 5.2, bobAmp: 1.0 },
    { kind: "orbit", cx: 0, cz: 0, rx: 98, rz: 86, y: 56, omega: 0.11, angle: 1.3, bobAmp: 1.5 },
    { kind: "orbit", cx: -18, cz: -22, rx: 76, rz: 66, y: 61, omega: -0.14, angle: 4.5, bobAmp: 1.2 },
    { kind: "orbit", cx: 14, cz: 14, rx: 108, rz: 92, y: 64, omega: 0.1, angle: 2.8, bobAmp: 1.6 },
    { kind: "orbit", cx: 0, cz: -32, rx: 62, rz: 54, y: 68, omega: -0.17, angle: 0.9, bobAmp: 1.2 },
  ];

  return defs.map((d, i) => ({
    ...d,
    thrusterHex: thrusterPalette[i % thrusterPalette.length],
    phase: i * 1.37,
    strobeFreq: 2.2 + (i % 5) * 0.45,
  }));
}

/**
 * Constructs instanced AI ground traffic (24 clearcoat fastback sedans + grounded
 * contact shadows) and aerial flying cyber-spinners (18 craft).
 *
 * @param {typeof import('three')} THREE
 * @param {import('./contracts.js').SharedWorldUniforms} sharedUniforms
 * @returns {ReturnType<import('./contracts.js').CreateTrafficAndSpinnersFn>}
 */
export function createTrafficAndSpinners(THREE, sharedUniforms) {
  const group = new THREE.Group();
  group.name = "TrafficAndSpinners";

  const groundDefs = createGroundTrafficDefs();
  const spinnerDefs = createAerialSpinnerDefs();
  const groundCount = groundDefs.length;
  const spinnerCount = spinnerDefs.length;

  // =========================================================================
  // 1. GROUND TRAFFIC INSTANCED MESHES (7 draw calls for 32 cars + glass + taxis + shadows)
  // =========================================================================

  const carBodyGeo = buildTrafficSedanGeometry(THREE);
  const carGlassGeo = buildTrafficGlassGeometry(THREE);
  const taxiCapGeo = buildTaxiCapGeometry(THREE);
  const carWheelsGeo = buildTrafficWheelsGeometry(THREE);
  const carHeadlightGeo = buildTrafficHeadlightsGeometry(THREE);
  const carTaillightGeo = buildTrafficTaillightsGeometry(THREE);
  const carShadowGeo = new THREE.PlaneGeometry(2.48, 4.96);
  carShadowGeo.rotateX(-Math.PI * 0.5);

  const carBodyMat = injectWorldModeShader(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff, // Tinted per-instance via setColorAt
      metalness: 0.65,
      roughness: 0.3,
      clearcoat: 1.0,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.92,
    }),
    sharedUniforms,
    { gridScale: 1.35, interiorDim: 0.14, iridescentStrength: 0.55 }
  );

  const carGlassMat = new THREE.MeshStandardMaterial({
    color: 0x060b14,
    metalness: 0.28,
    roughness: 0.12,
    envMapIntensity: 1.25,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const taxiCapMat = new THREE.MeshStandardMaterial({
    color: 0xffc844,
    emissive: 0xffaa22,
    emissiveIntensity: 1.15,
    roughness: 0.22,
    metalness: 0.1,
  });

  const carWheelMat = injectWorldModeShader(
    new THREE.MeshStandardMaterial({
      color: 0x14171f,
      metalness: 0.18,
      roughness: 0.84,
      envMapIntensity: 0.6,
    }),
    sharedUniforms,
    { gridScale: 2.0, iridescentStrength: 0.2 }
  );

  const carHeadlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe2f5ff,
    emissiveIntensity: 1.4,
    roughness: 0.18,
    metalness: 0.1,
  });

  const carTaillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2228,
    emissive: 0xff1e24,
    emissiveIntensity: 2.4,
    roughness: 0.15,
    metalness: 0.1,
  });

  const shadowTex = createTrafficShadowTexture(THREE);
  const carShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex || null,
    color: 0x020408,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const taxiIndices = groundDefs.reduce(
    (acc, d, idx) => (d.kind === "ground" && idx % 3 === 0 ? [...acc, idx] : acc),
    []
  );

  const trafficBodyMesh = new THREE.InstancedMesh(carBodyGeo, carBodyMat, groundCount);
  const trafficGlassMesh = new THREE.InstancedMesh(carGlassGeo, carGlassMat, groundCount);
  const trafficTaxiMesh = new THREE.InstancedMesh(taxiCapGeo, taxiCapMat, taxiIndices.length);
  const trafficWheelsMesh = new THREE.InstancedMesh(carWheelsGeo, carWheelMat, groundCount);
  const trafficHeadlightMesh = new THREE.InstancedMesh(carHeadlightGeo, carHeadlightMat, groundCount);
  const trafficTaillightMesh = new THREE.InstancedMesh(carTaillightGeo, carTaillightMat, groundCount);
  const trafficShadowMesh = new THREE.InstancedMesh(carShadowGeo, carShadowMat, groundCount);

  trafficBodyMesh.frustumCulled = false;
  trafficGlassMesh.frustumCulled = false;
  trafficTaxiMesh.frustumCulled = false;
  trafficWheelsMesh.frustumCulled = false;
  trafficHeadlightMesh.frustumCulled = false;
  trafficTaillightMesh.frustumCulled = false;
  trafficShadowMesh.frustumCulled = false;
  trafficShadowMesh.renderOrder = 2;

  const tmpColor = new THREE.Color();
  for (let i = 0; i < groundCount; i += 1) {
    tmpColor.setHex(groundDefs[i].colorHex);
    trafficBodyMesh.setColorAt(i, tmpColor);
  }
  if (trafficBodyMesh.instanceColor) {
    trafficBodyMesh.instanceColor.needsUpdate = true;
  }

  group.add(
    trafficShadowMesh,
    trafficBodyMesh,
    trafficGlassMesh,
    trafficTaxiMesh,
    trafficWheelsMesh,
    trafficHeadlightMesh,
    trafficTaillightMesh
  );

  // =========================================================================
  // 2. AERIAL SPINNERS INSTANCED MESHES (3 draw calls total for 18 craft)
  // =========================================================================

  const spinnerHullGeo = buildSpinnerHullGeometry(THREE);
  const spinnerThrusterGeo = buildSpinnerThrustersGeometry(THREE);
  const spinnerStrobeGeo = buildSpinnerStrobeGeometry(THREE);

  const spinnerHullMat = injectWorldModeShader(
    new THREE.MeshStandardMaterial({
      color: 0x1e2533,
      metalness: 0.78,
      roughness: 0.28,
      envMapIntensity: 1.4,
    }),
    sharedUniforms,
    { gridScale: 1.1, interiorDim: 0.14 }
  );

  const spinnerThrusterMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, // Tinted to HDR cyan/magenta/amber per-spinner via setColorAt
  });

  const spinnerStrobeMat = new THREE.MeshStandardMaterial({
    color: 0xfff6e5,
    emissive: 0x00f0ff,
    emissiveIntensity: 3.2,
    roughness: 0.15,
  });

  const spinnerHullMesh = new THREE.InstancedMesh(spinnerHullGeo, spinnerHullMat, spinnerCount);
  const spinnerThrusterMesh = new THREE.InstancedMesh(
    spinnerThrusterGeo,
    spinnerThrusterMat,
    spinnerCount
  );
  const spinnerStrobeMesh = new THREE.InstancedMesh(
    spinnerStrobeGeo,
    spinnerStrobeMat,
    spinnerCount
  );

  spinnerHullMesh.frustumCulled = false;
  spinnerThrusterMesh.frustumCulled = false;
  spinnerStrobeMesh.frustumCulled = false;

  for (let i = 0; i < spinnerCount; i += 1) {
    tmpColor.setHex(spinnerDefs[i].thrusterHex).multiplyScalar(2.4);
    spinnerThrusterMesh.setColorAt(i, tmpColor);
  }
  if (spinnerThrusterMesh.instanceColor) {
    spinnerThrusterMesh.instanceColor.needsUpdate = true;
  }

  group.add(spinnerHullMesh, spinnerThrusterMesh, spinnerStrobeMesh);

  // =========================================================================
  // 3. ZERO-GC PRE-ALLOCATED BUFFERS & UPDATE LOOP
  // =========================================================================

  // Canonical elevated Shuto Expressway curves shared with city.js
  const viaductCurves = [
    new THREE.CatmullRomCurve3(
      WORLD.VIADUCT_CURVES.viaductA.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      false,
      "catmullrom",
      0.5
    ),
    new THREE.CatmullRomCurve3(
      WORLD.VIADUCT_CURVES.viaductB.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      false,
      "catmullrom",
      0.5
    ),
  ];
  const tmpPt = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);

  const dummy = new THREE.Object3D();
  const shadowDummy = new THREE.Object3D();
  const strobeDummy = new THREE.Object3D();

  const trafficPositions = [];
  const streetCount = groundDefs.filter((c) => c.kind === "ground").length;
  for (let i = 0; i < streetCount; i += 1) {
    trafficPositions.push({
      x: groundDefs[i].x,
      z: groundDefs[i].z,
      heading: groundDefs[i].heading,
    });
  }

  function syncInstances(dt, time, modePreset) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0.016, 0, MAX_DT);
    const t = Number.isFinite(time) ? time : 0;

    // 3A. Advance curved-boulevard + street + elevated viaduct traffic
    let posIdx = 0;
    let taxiIdx = 0;
    for (let i = 0; i < groundCount; i += 1) {
      const car = groundDefs[i];
      let carY = WORLD.ROAD_Y;
      let pitch = Math.sin(t * 6.0 + car.phase) * 0.0035;

      if (car.kind === "viaduct") {
        car.t = (car.t + car.dir * car.speed * safeDt + 1.0) % 1.0;
        const curve = viaductCurves[car.viaductIndex];
        curve.getPointAt(car.t, tmpPt);
        curve.getTangentAt(car.t, tmpTan).normalize();
        tmpRight.crossVectors(tmpTan, worldUp);
        if (tmpRight.lengthSq() > 1e-5) tmpRight.normalize();
        else tmpRight.set(1, 0, 0);

        car.x = tmpPt.x + tmpRight.x * car.laneOffset;
        car.z = tmpPt.z + tmpRight.z * car.laneOffset;
        carY = tmpPt.y + 0.02;

        const dirX = tmpTan.x * car.dir;
        const dirZ = tmpTan.z * car.dir;
        const dirY = tmpTan.y * car.dir;
        car.heading = Math.atan2(-dirX, -dirZ);
        pitch = Math.asin(clamp(dirY, -0.35, 0.35));
      } else {
        car.along = wrapCoord(car.along + car.dir * car.speed * safeDt);

        if (car.axis === "z") {
          car.z = car.along;
          if (car.isMainBlvd) {
            car.x = getBoulevardCenterX(car.z) + car.fixed;
            car.heading = car.baseHeading + Math.atan(getBoulevardSlope(car.z));
          } else {
            car.x = car.fixed;
            car.heading = car.baseHeading;
          }
        } else {
          car.x = car.along;
          car.z = car.fixed;
          car.heading = car.baseHeading;
        }
      }

      dummy.position.set(car.x, carY, car.z);
      dummy.rotation.set(pitch, car.heading, 0, "YXZ");
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();

      trafficBodyMesh.setMatrixAt(i, dummy.matrix);
      trafficGlassMesh.setMatrixAt(i, dummy.matrix);
      trafficWheelsMesh.setMatrixAt(i, dummy.matrix);
      trafficHeadlightMesh.setMatrixAt(i, dummy.matrix);
      trafficTaillightMesh.setMatrixAt(i, dummy.matrix);

      if (taxiIdx < taxiIndices.length && taxiIndices[taxiIdx] === i) {
        trafficTaxiMesh.setMatrixAt(taxiIdx, dummy.matrix);
        taxiIdx += 1;
      }

      // Grounded contact shadow sits flat 1.2cm above deck/road surface
      shadowDummy.position.set(car.x, carY + 0.014, car.z);
      shadowDummy.rotation.set(pitch, car.heading, 0, "YXZ");
      shadowDummy.scale.set(1, 1, 1);
      shadowDummy.updateMatrix();
      trafficShadowMesh.setMatrixAt(i, shadowDummy.matrix);

      if (car.kind === "ground" && posIdx < trafficPositions.length) {
        const slot = trafficPositions[posIdx];
        slot.x = car.x;
        slot.z = car.z;
        slot.heading = car.heading;
        posIdx += 1;
      }
    }

    trafficBodyMesh.instanceMatrix.needsUpdate = true;
    trafficGlassMesh.instanceMatrix.needsUpdate = true;
    trafficTaxiMesh.instanceMatrix.needsUpdate = true;
    trafficWheelsMesh.instanceMatrix.needsUpdate = true;
    trafficHeadlightMesh.instanceMatrix.needsUpdate = true;
    trafficTaillightMesh.instanceMatrix.needsUpdate = true;
    trafficShadowMesh.instanceMatrix.needsUpdate = true;

    // 3B. Advance high-altitude flying cyber-spinners
    for (let i = 0; i < spinnerCount; i += 1) {
      const sp = spinnerDefs[i];
      let sx = 0;
      let sy = sp.y + Math.sin(t * 1.4 + sp.phase) * sp.bobAmp;
      let sz = 0;
      let yaw = 0;
      let bankRoll = 0;
      let pitch = 0;

      if (sp.kind === "lane") {
        sp.along = wrapCoord(sp.along + sp.dir * sp.speed * safeDt);
        if (sp.axis === "z") {
          sx = sp.fixed + Math.sin(t * 0.65 + sp.phase) * 0.9;
          sz = sp.along;
          yaw = sp.dir < 0 ? 0 : Math.PI;
        } else {
          sx = sp.along;
          sz = sp.fixed + Math.sin(t * 0.65 + sp.phase) * 0.9;
          yaw = sp.dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        }
        bankRoll = Math.cos(t * 0.65 + sp.phase) * 0.08;
        pitch = -0.04;
      } else {
        sp.angle += sp.omega * safeDt;
        const cosA = Math.cos(sp.angle);
        const sinA = Math.sin(sp.angle);
        sx = sp.cx + cosA * sp.rx;
        sz = sp.cz + sinA * sp.rz;

        const vx = -sinA * sp.rx * sp.omega;
        const vz = cosA * sp.rz * sp.omega;
        yaw = Math.atan2(-vx, -vz);
        bankRoll = clamp(sp.omega * 1.45, -0.32, 0.32);
        pitch = -0.05;
      }

      dummy.position.set(sx, sy, sz);
      dummy.rotation.set(pitch, yaw, bankRoll, "YXZ");
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();

      spinnerHullMesh.setMatrixAt(i, dummy.matrix);
      spinnerThrusterMesh.setMatrixAt(i, dummy.matrix);

      const blink = Math.sin(t * sp.strobeFreq * Math.PI + sp.phase) > 0.35 ? 1.18 : 0.72;
      strobeDummy.position.set(sx, sy, sz);
      strobeDummy.rotation.set(pitch, yaw, bankRoll, "YXZ");
      strobeDummy.scale.set(blink, blink, blink);
      strobeDummy.updateMatrix();
      spinnerStrobeMesh.setMatrixAt(i, strobeDummy.matrix);
    }

    spinnerHullMesh.instanceMatrix.needsUpdate = true;
    spinnerThrusterMesh.instanceMatrix.needsUpdate = true;
    spinnerStrobeMesh.instanceMatrix.needsUpdate = true;

    if (modePreset && modePreset.accentPrimary) {
      spinnerStrobeMat.emissive.set(modePreset.accentPrimary);
    }
  }

  // Seed initial matrices immediately so frame 0 renders cleanly
  syncInstances(0, 0, null);

  function getTrafficPositions() {
    return trafficPositions;
  }

  function update(dt, time, modePreset) {
    syncInstances(dt, time, modePreset);
  }

  function dispose() {
    carBodyGeo.dispose();
    carGlassGeo.dispose();
    taxiCapGeo.dispose();
    carWheelsGeo.dispose();
    carHeadlightGeo.dispose();
    carTaillightGeo.dispose();
    carShadowGeo.dispose();
    carBodyMat.dispose();
    carGlassMat.dispose();
    taxiCapMat.dispose();
    carWheelMat.dispose();
    carHeadlightMat.dispose();
    carTaillightMat.dispose();
    carShadowMat.dispose();
    if (shadowTex) shadowTex.dispose();

    spinnerHullGeo.dispose();
    spinnerThrusterGeo.dispose();
    spinnerStrobeGeo.dispose();
    spinnerHullMat.dispose();
    spinnerThrusterMat.dispose();
    spinnerStrobeMat.dispose();
  }

  return {
    group,
    getTrafficPositions,
    update,
    dispose,
  };
}
