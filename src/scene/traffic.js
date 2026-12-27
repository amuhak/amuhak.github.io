/**
 * @fileoverview Instanced AI Ground Traffic (24 cyber-sedans) and Aerial Flying
 * Cyber-Spinners (18 high-altitude canyon/orbital craft) (`createTrafficAndSpinners`).
 * Zero per-frame GC allocation via pre-allocated matrix helpers and minimap position pool.
 */

import * as BufferGeometryUtils from "three/addons/utils/BufferGeometryUtils.js";
import { WORLD, injectWorldModeShader } from "./contracts.js";

const LANE_LIMIT = 136; // Wraps cleanly inside the 288m city perimeter (+/- 144m)
const LANE_SPAN = LANE_LIMIT * 2;
const MAX_DT = 0.05;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function wrapCoord(v) {
  let out = ((v + LANE_LIMIT) % LANE_SPAN + LANE_SPAN) % LANE_SPAN - LANE_LIMIT;
  if (out === -LANE_LIMIT && v > 0) out = LANE_LIMIT;
  return out;
}

/**
 * Safely merges multiple BufferGeometries by normalizing them to non-indexed
 * with consistent position/normal/uv attributes, then disposes source geometries.
 *
 * @param {import('three').BufferGeometry[]} list
 * @returns {import('three').BufferGeometry}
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
 * Builds a sleek low-poly cyber-sedan hull facing `-Z` (length ~4.25m, width ~1.84m, height ~1.16m).
 */
function buildTrafficSedanGeometry(THREE) {
  const shape = new THREE.Shape();
  shape.moveTo(-2.08, 0.22); // nose bottom
  shape.lineTo(-2.12, 0.42); // front bumper crest
  shape.lineTo(-1.18, 0.62); // hood line
  shape.lineTo(-0.52, 1.12); // raked windshield
  shape.lineTo(0.68, 1.13); // fastback roof
  shape.lineTo(1.56, 0.78); // rear deck
  shape.lineTo(2.08, 0.72); // tail upper edge
  shape.lineTo(2.12, 0.38); // rear bumper
  shape.lineTo(1.88, 0.20); // rear overhang
  shape.lineTo(-1.86, 0.18); // floor pan
  shape.closePath();

  const body = new THREE.ExtrudeGeometry(shape, {
    depth: 1.66,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 8,
  });
  body.translate(0, 0, -0.83);
  body.rotateY(-Math.PI * 0.5);

  // Taper roof & nose slightly so sedans look sculpted rather than slab-sided
  const pos = body.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const tumblehome = 1.0 - 0.18 * clamp((y - 0.62) / 0.54, 0, 1);
    const nosePinch = z < -1.3 ? 1.0 - 0.1 * clamp((-1.3 - z) / 0.9, 0, 1) : 1.0;
    pos.setX(i, x * tumblehome * nosePinch);
  }
  pos.needsUpdate = true;
  body.computeVertexNormals();
  return body;
}

/**
 * Builds twin cool-white headlight strip geometry facing `-Z`.
 */
function buildTrafficHeadlightsGeometry(THREE) {
  const left = new THREE.BoxGeometry(0.42, 0.10, 0.08);
  left.translate(-0.62, 0.45, -2.12);
  const right = new THREE.BoxGeometry(0.42, 0.10, 0.08);
  right.translate(0.62, 0.45, -2.12);
  return mergeNormalized([left, right]);
}

/**
 * Builds full-width rear crimson taillight bar geometry at `+Z`.
 */
function buildTrafficTaillightsGeometry(THREE) {
  const bar = new THREE.BoxGeometry(1.68, 0.11, 0.08);
  bar.translate(0, 0.58, 2.12);
  return bar;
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
  const rearL = new THREE.BoxGeometry(0.36, 0.20, 0.24);
  rearL.translate(-0.92, 0.08, 1.36);
  const rearR = new THREE.BoxGeometry(0.36, 0.20, 0.24);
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
  // axis: 'z' moves along Z (heading 0 = -Z north, PI = +Z south)
  // axis: 'x' moves along X (heading -PI/2 = +X east, +PI/2 = -X west)
  const lanes = [
    // Main boulevard X = 0 (4 lanes, 10 cars total)
    // Inner northbound X = +3.4: cars at z = -22 and -106 (clear of player spawn at z = +42!)
    { axis: "z", fixed: 3.4, dir: -1, speed: 15.8, starts: [-22, -106] },
    // Outer northbound X = +7.6: 3 cars
    { axis: "z", fixed: 7.6, dir: -1, speed: 11.8, starts: [108, 14, -76] },
    // Inner southbound X = -3.4: 3 cars (oncoming cool-white headlights down the boulevard!)
    { axis: "z", fixed: -3.4, dir: 1, speed: 16.6, starts: [-104, -12, 78] },
    // Outer southbound X = -7.6: 2 cars
    { axis: "z", fixed: -7.6, dir: 1, speed: 11.2, starts: [-62, 68] },

    // Cross-streets Z = -48, 0, +48 (8 cars total)
    { axis: "x", fixed: -44.6, dir: 1, speed: 13.4, starts: [-88] }, // Z=-48 eastbound
    { axis: "x", fixed: -51.4, dir: -1, speed: 14.2, starts: [72] }, // Z=-48 westbound
    { axis: "x", fixed: 3.4, dir: 1, speed: 12.6, starts: [-110, 44] }, // Z=0 eastbound
    { axis: "x", fixed: -3.4, dir: -1, speed: 13.8, starts: [92] }, // Z=0 westbound
    { axis: "x", fixed: 51.4, dir: 1, speed: 11.4, starts: [-74] }, // Z=+48 eastbound
    { axis: "x", fixed: 44.6, dir: -1, speed: 14.8, starts: [106, -34] }, // Z=+48 westbound

    // Secondary avenues X = -64, +64 (6 cars total)
    { axis: "z", fixed: -60.8, dir: -1, speed: 12.8, starts: [84, -48] }, // X=-64 northbound
    { axis: "z", fixed: -67.2, dir: 1, speed: 10.6, starts: [-28] }, // X=-64 southbound
    { axis: "z", fixed: 67.2, dir: -1, speed: 13.2, starts: [52] }, // X=+64 northbound
    { axis: "z", fixed: 60.8, dir: 1, speed: 14.4, starts: [-96, 36] }, // X=+64 southbound
  ];

  const palette = [
    0x1d222c, // dark charcoal
    0x141f38, // midnight navy
    0x7c8799, // cyber silver
    0x5e1622, // deep crimson
    0x703516, // burnt amber
    0x272e3b, // gunmetal slate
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
      cars.push({
        axis: lane.axis,
        fixed: lane.fixed,
        dir: lane.dir,
        speed: lane.speed,
        along,
        heading,
        x: lane.axis === "x" ? along : lane.fixed,
        z: lane.axis === "z" ? along : lane.fixed,
        colorHex: palette[idx % palette.length],
        phase: idx * 1.13,
      });
      idx += 1;
    }
  }

  return cars;
}

/**
 * Defines 18 aerial flying cyber-spinners cruising high-altitude corridors & skyline orbits
 * (`Y = 26..68m`) above the city canyons.
 */
function createAerialSpinnerDefs() {
  const thrusterPalette = [0x00f0ff, 0xff2a85, 0x30e1cf, 0xffaa33, 0x00ff88, 0xcf30ff];

  // 10 straight skyscraper-canyon cruisers + 8 wide high-altitude skyline orbital cruisers = 18
  const defs = [
    // Main boulevard canyon cruisers (high visibility from chase & scroll camera!)
    { kind: "lane", axis: "z", fixed: -5.5, y: 28, dir: -1, speed: 16.5, along: -30, bobAmp: 0.7 },
    { kind: "lane", axis: "z", fixed: 5.5, y: 34, dir: 1, speed: 18.0, along: 64, bobAmp: 0.9 },
    { kind: "lane", axis: "z", fixed: -8.5, y: 46, dir: -1, speed: 20.5, along: 92, bobAmp: 0.8 },
    { kind: "lane", axis: "z", fixed: 8.5, y: 54, dir: 1, speed: 15.2, along: -82, bobAmp: 1.0 },
    // Cross-street aerial corridors
    { kind: "lane", axis: "x", fixed: -48, y: 31, dir: 1, speed: 17.4, along: -70, bobAmp: 0.8 },
    { kind: "lane", axis: "x", fixed: 0, y: 40, dir: -1, speed: 19.2, along: 55, bobAmp: 0.7 },
    { kind: "lane", axis: "x", fixed: 48, y: 36, dir: 1, speed: 16.0, along: 10, bobAmp: 0.9 },
    { kind: "lane", axis: "x", fixed: -20, y: 58, dir: -1, speed: 21.5, along: -18, bobAmp: 1.1 },
    // Secondary avenue canyon flights
    { kind: "lane", axis: "z", fixed: -64, y: 38, dir: 1, speed: 17.8, along: -42, bobAmp: 0.8 },
    { kind: "lane", axis: "z", fixed: 64, y: 44, dir: -1, speed: 18.6, along: 48, bobAmp: 0.9 },

    // 8 high-altitude graceful orbital loops sweeping across the skyline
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
 * Constructs instanced AI ground traffic (24 cars) and aerial flying cyber-spinners (18 craft).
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
  // 1. GROUND TRAFFIC INSTANCED MESHES (3 draw calls total for 24 cars)
  // =========================================================================

  const carBodyGeo = buildTrafficSedanGeometry(THREE);
  const carHeadlightGeo = buildTrafficHeadlightsGeometry(THREE);
  const carTaillightGeo = buildTrafficTaillightsGeometry(THREE);

  const carBodyMat = injectWorldModeShader(
    new THREE.MeshStandardMaterial({
      color: 0xffffff, // Tinted cleanly per-instance via setColorAt
      metalness: 0.8,
      roughness: 0.26,
    }),
    sharedUniforms,
    { gridScale: 1.35, interiorDim: 0.15 }
  );

  const carHeadlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe2f5ff,
    emissiveIntensity: 3.9,
    roughness: 0.15,
    metalness: 0.1,
  });

  const carTaillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2838,
    emissive: 0xff1428,
    emissiveIntensity: 4.4,
    roughness: 0.15,
    metalness: 0.1,
  });

  const trafficBodyMesh = new THREE.InstancedMesh(carBodyGeo, carBodyMat, groundCount);
  const trafficHeadlightMesh = new THREE.InstancedMesh(carHeadlightGeo, carHeadlightMat, groundCount);
  const trafficTaillightMesh = new THREE.InstancedMesh(carTaillightGeo, carTaillightMat, groundCount);

  trafficBodyMesh.frustumCulled = false;
  trafficHeadlightMesh.frustumCulled = false;
  trafficTaillightMesh.frustumCulled = false;

  const tmpColor = new THREE.Color();
  for (let i = 0; i < groundCount; i += 1) {
    tmpColor.setHex(groundDefs[i].colorHex);
    trafficBodyMesh.setColorAt(i, tmpColor);
  }
  if (trafficBodyMesh.instanceColor) {
    trafficBodyMesh.instanceColor.needsUpdate = true;
  }

  group.add(trafficBodyMesh, trafficHeadlightMesh, trafficTaillightMesh);

  // =========================================================================
  // 2. AERIAL SPINNERS INSTANCED MESHES (3 draw calls total for 18 craft)
  // =========================================================================

  const spinnerHullGeo = buildSpinnerHullGeometry(THREE);
  const spinnerThrusterGeo = buildSpinnerThrustersGeometry(THREE);
  const spinnerStrobeGeo = buildSpinnerStrobeGeometry(THREE);

  const spinnerHullMat = injectWorldModeShader(
    new THREE.MeshStandardMaterial({
      color: 0x171b26,
      metalness: 0.82,
      roughness: 0.28,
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
    emissiveIntensity: 4.5,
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
    tmpColor.setHex(spinnerDefs[i].thrusterHex).multiplyScalar(2.6);
    spinnerThrusterMesh.setColorAt(i, tmpColor);
  }
  if (spinnerThrusterMesh.instanceColor) {
    spinnerThrusterMesh.instanceColor.needsUpdate = true;
  }

  group.add(spinnerHullMesh, spinnerThrusterMesh, spinnerStrobeMesh);

  // =========================================================================
  // 3. ZERO-GC PRE-ALLOCATED BUFFERS & UPDATE LOOP
  // =========================================================================

  const dummy = new THREE.Object3D();
  const strobeDummy = new THREE.Object3D();

  // Pre-allocated minimap traffic positions array (zero GC churn per frame)
  const trafficPositions = new Array(groundCount);
  for (let i = 0; i < groundCount; i += 1) {
    trafficPositions[i] = {
      x: groundDefs[i].x,
      z: groundDefs[i].z,
      heading: groundDefs[i].heading,
    };
  }

  function syncInstances(dt, time, modePreset) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0.016, 0, MAX_DT);
    const t = Number.isFinite(time) ? time : 0;

    // 3A. Advance ground traffic along lanes
    for (let i = 0; i < groundCount; i += 1) {
      const car = groundDefs[i];
      car.along = wrapCoord(car.along + car.dir * car.speed * safeDt);

      if (car.axis === "z") {
        car.x = car.fixed;
        car.z = car.along;
      } else {
        car.x = car.along;
        car.z = car.fixed;
      }

      const hoverPitch = Math.sin(t * 6.0 + car.phase) * 0.004;
      dummy.position.set(car.x, WORLD.ROAD_Y, car.z);
      dummy.rotation.set(hoverPitch, car.heading, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();

      trafficBodyMesh.setMatrixAt(i, dummy.matrix);
      trafficHeadlightMesh.setMatrixAt(i, dummy.matrix);
      trafficTaillightMesh.setMatrixAt(i, dummy.matrix);

      // Update pre-allocated minimap slot in-place
      const slot = trafficPositions[i];
      slot.x = car.x;
      slot.z = car.z;
      slot.heading = car.heading;
    }

    trafficBodyMesh.instanceMatrix.needsUpdate = true;
    trafficHeadlightMesh.instanceMatrix.needsUpdate = true;
    trafficTaillightMesh.instanceMatrix.needsUpdate = true;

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

        // Tangent velocity vector for heading (-Z forward convention: fwd = (-sin(yaw), -cos(yaw)))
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

      // Rhythmic navigation strobe pulse via subtle per-instance scale modulation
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

    // Harmonize spinner strobe accent with active world mode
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
    carHeadlightGeo.dispose();
    carTaillightGeo.dispose();
    carBodyMat.dispose();
    carHeadlightMat.dispose();
    carTaillightMat.dispose();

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
