/**
 * @fileoverview Toggleable Holographic Cyber-Rival Ghost Racer (`createCyberRival`):
 * Translucent electric-cyan supercar with wireframe edges, magenta LEDs, floating
 * diamond chevron marker, and dual world-space magenta ribbon trails racing the
 * 18-waypoint curved city loop with smart rubber-banding.
 */

import { WORLD, getBoulevardCenterX } from "./contracts.js";

const TRAIL_POINTS = 24;
const TRAIL_HALF_WIDTH = 0.14;
const BASE_CRUISE_SPEED = 33.0; // ~74 MPH
const MIN_RIVAL_SPEED = 24.0;
const MAX_RIVAL_SPEED = 48.0;
const MS_TO_MPH = 2.236936;

// Matches AUTO_ROAD_LOOP in drive-controller.js
const RIVAL_LOOP = [
  { x: getBoulevardCenterX(48) + 3.4, z: 48 },
  { x: getBoulevardCenterX(32) + 3.4, z: 32 },
  { x: getBoulevardCenterX(16) + 3.4, z: 16 },
  { x: getBoulevardCenterX(0) + 3.4, z: 0 },
  { x: getBoulevardCenterX(-16) + 3.4, z: -16 },
  { x: getBoulevardCenterX(-32) + 3.4, z: -32 },
  { x: getBoulevardCenterX(-48) + 3.4, z: -48 },
  { x: getBoulevardCenterX(-48) + 12, z: -48 },
  { x: 24, z: -48 },
  { x: 46, z: -48 },
  { x: 64, z: -48 },
  { x: 64, z: -36 },
  { x: 64, z: -16 },
  { x: 64, z: 0 },
  { x: 64, z: 24 },
  { x: 64, z: 48 },
  { x: 46, z: 48 },
  { x: 24, z: 48 },
];

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function buildRivalHullGeometry(THREE) {
  const shape = new THREE.Shape();
  // Low-slung aerodynamic wedge silhouette in Z-Y profile facing -Z after rotateY
  shape.moveTo(-2.22, 0.16);
  shape.lineTo(-1.86, 0.44);
  shape.lineTo(-0.96, 0.66);
  shape.lineTo(-0.24, 1.12);
  shape.lineTo(0.68, 1.10);
  shape.lineTo(1.62, 0.78);
  shape.lineTo(2.22, 0.62);
  shape.lineTo(2.14, 0.16);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.76,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.88);
  geo.rotateY(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function createRibbonTrail(THREE, colorHex) {
  const vertexCount = TRAIL_POINTS * 2;
  const positions = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const indices = [];
  for (let i = 0; i < TRAIL_POINTS - 1; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);

  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;

  const baseColor = new THREE.Color(colorHex);
  const histX = new Float32Array(TRAIL_POINTS);
  const histY = new Float32Array(TRAIL_POINTS);
  const histZ = new Float32Array(TRAIL_POINTS);
  const histRX = new Float32Array(TRAIL_POINTS);
  const histRZ = new Float32Array(TRAIL_POINTS);

  function reset(x, y, z, rx, rz) {
    for (let i = 0; i < TRAIL_POINTS; i += 1) {
      histX[i] = x;
      histY[i] = y;
      histZ[i] = z;
      histRX[i] = rx;
      histRZ[i] = rz;
    }
    syncBuffers();
  }

  function push(x, y, z, rx, rz) {
    for (let i = TRAIL_POINTS - 1; i > 0; i -= 1) {
      histX[i] = histX[i - 1];
      histY[i] = histY[i - 1];
      histZ[i] = histZ[i - 1];
      histRX[i] = histRX[i - 1];
      histRZ[i] = histRZ[i - 1];
    }
    histX[0] = x;
    histY[0] = y;
    histZ[0] = z;
    histRX[0] = rx;
    histRZ[0] = rz;
    syncBuffers();
  }

  function syncBuffers() {
    for (let i = 0; i < TRAIL_POINTS; i += 1) {
      const fade = 1.0 - i / (TRAIL_POINTS - 1);
      const w = TRAIL_HALF_WIDTH * (0.35 + 0.65 * fade);
      const ox = histRX[i] * w;
      const oz = histRZ[i] * w;
      const vi = i * 2;
      const pi = vi * 3;

      positions[pi] = histX[i] - ox;
      positions[pi + 1] = histY[i];
      positions[pi + 2] = histZ[i] - oz;

      positions[pi + 3] = histX[i] + ox;
      positions[pi + 4] = histY[i];
      positions[pi + 5] = histZ[i] + oz;

      const intensity = fade * fade;
      colors[pi] = baseColor.r * intensity;
      colors[pi + 1] = baseColor.g * intensity;
      colors[pi + 2] = baseColor.b * intensity;
      colors[pi + 3] = baseColor.r * intensity;
      colors[pi + 4] = baseColor.g * intensity;
      colors[pi + 5] = baseColor.b * intensity;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
  }

  return { mesh, reset, push, dispose };
}

/**
 * @param {typeof import('three')} THREE
 * @param {import('./contracts.js').SharedWorldUniforms} _sharedUniforms
 */
export function createCyberRival(THREE, _sharedUniforms) {
  const group = new THREE.Group();
  group.name = "shuto-cyber-rival";
  group.visible = false;

  const carGroup = new THREE.Group();
  group.add(carGroup);

  // Translucent electric-cyan holographic wedge hull
  const hullGeo = buildRivalHullGeometry(THREE);
  const hullMat = new THREE.MeshBasicMaterial({
    color: 0x00f0ff,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.renderOrder = 4;
  carGroup.add(hullMesh);

  // Crisp holographic wireframe edge shell
  const edgeGeo = new THREE.EdgesGeometry(hullGeo, 20);
  const edgeMat = new THREE.LineBasicMaterial({
    color: 0x00f0ff,
    transparent: true,
    opacity: 0.75,
  });
  const edgeLines = new THREE.LineSegments(edgeGeo, edgeMat);
  edgeLines.renderOrder = 5;
  carGroup.add(edgeLines);

  // Twin magenta rear LED taillight bars
  const tailGeo = new THREE.BoxGeometry(0.68, 0.09, 0.09);
  const tailMat = new THREE.MeshBasicMaterial({
    color: 0xff2a85,
  });
  const tailL = new THREE.Mesh(tailGeo, tailMat);
  tailL.position.set(-0.56, 0.54, 2.2);
  const tailR = new THREE.Mesh(tailGeo, tailMat);
  tailR.position.set(0.56, 0.54, 2.2);
  carGroup.add(tailL, tailR);

  // Front cyan visor strip
  const visorGeo = new THREE.BoxGeometry(1.42, 0.07, 0.08);
  const visorMat = new THREE.MeshBasicMaterial({
    color: 0x55f6ff,
  });
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, 0.42, -2.06);
  carGroup.add(visor);

  // Floating spinning magenta diamond chevron marker above the car
  const markerGeo = new THREE.OctahedronGeometry(0.45, 0);
  const markerMat = new THREE.MeshBasicMaterial({
    color: 0xff2a85,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const markerMesh = new THREE.Mesh(markerGeo, markerMat);
  markerMesh.position.set(0, 2.45, 0);
  markerMesh.renderOrder = 6;
  carGroup.add(markerMesh);

  // Dual world-space magenta ribbon trails
  const trailL = createRibbonTrail(THREE, 0xff2a85);
  const trailR = createRibbonTrail(THREE, 0xff2a85);
  group.add(trailL.mesh, trailR.mesh);

  // Simulation state
  let active = false;
  let wpIndex = 1;
  let x = RIVAL_LOOP[1].x;
  let z = RIVAL_LOOP[1].z;
  let heading = 0;
  let speed = BASE_CRUISE_SPEED;
  let gapMeters = 16;

  // Pre-allocated state payload (0 per-frame GC)
  const statePayload = {
    active: false,
    x,
    z,
    heading,
    speedMph: 0,
    gapMeters: 0,
  };

  function resetTrailsAtCurrent() {
    const cosH = Math.cos(heading);
    const sinH = Math.sin(heading);
    const rx = cosH;
    const rz = -sinH;
    const backX = x + sinH * 2.22;
    const backZ = z + cosH * 2.22;
    const yTrail = WORLD.ROAD_Y + 0.54;
    trailL.reset(backX - rx * 0.62, yTrail, backZ - rz * 0.62, rx, rz);
    trailR.reset(backX + rx * 0.62, yTrail, backZ + rz * 0.62, rx, rz);
  }

  function findStartAheadOf(playerState) {
    if (!playerState || !Number.isFinite(playerState.x) || !Number.isFinite(playerState.z)) {
      return { index: 1, sx: getBoulevardCenterX(26) + 3.4, sz: 26 };
    }
    const px = playerState.x;
    const pz = playerState.z;
    const ph = Number.isFinite(playerState.heading) ? playerState.heading : 0;
    const fwdX = -Math.sin(ph);
    const fwdZ = -Math.cos(ph);
    const targetX = px + fwdX * 16;
    const targetZ = pz + fwdZ * 16;

    let bestIdx = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < RIVAL_LOOP.length; i += 1) {
      const wp = RIVAL_LOOP[i];
      const dx = wp.x - targetX;
      const dz = wp.z - targetZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
    const chosen = RIVAL_LOOP[bestIdx];
    return { index: (bestIdx + 1) % RIVAL_LOOP.length, sx: chosen.x, sz: chosen.z };
  }

  function setActive(nextActive, playerState) {
    const next = Boolean(nextActive);
    if (next === active) return active;
    active = next;

    if (active) {
      const start = findStartAheadOf(playerState);
      wpIndex = start.index;
      x = start.sx;
      z = start.sz;
      const nextWp = RIVAL_LOOP[wpIndex];
      heading = Math.atan2(-(nextWp.x - x), -(nextWp.z - z));
      speed = BASE_CRUISE_SPEED;
      gapMeters = 16;
      carGroup.position.set(x, WORLD.ROAD_Y, z);
      carGroup.rotation.set(0, heading, 0);
      resetTrailsAtCurrent();
      group.visible = true;
    } else {
      group.visible = false;
      resetTrailsAtCurrent();
    }
    syncState();
    return active;
  }

  function toggle(playerState) {
    return setActive(!active, playerState);
  }

  function isActive() {
    return active;
  }

  function syncState() {
    statePayload.active = active;
    statePayload.x = x;
    statePayload.z = z;
    statePayload.heading = heading;
    statePayload.speedMph = Math.round(speed * MS_TO_MPH);
    statePayload.gapMeters = Math.round(gapMeters);
  }

  function update(dt, time, playerState, driveActive) {
    if (!active || !driveActive) {
      group.visible = false;
      statePayload.active = false;
      return;
    }
    group.visible = true;

    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 0;

    // Smart rubber-banding relative to player car along rival forward axis
    if (playerState && Number.isFinite(playerState.x) && Number.isFinite(playerState.z)) {
      const dxP = x - playerState.x;
      const dzP = z - playerState.z;
      const fwdX = -Math.sin(heading);
      const fwdZ = -Math.cos(heading);
      gapMeters = dxP * fwdX + dzP * fwdZ;

      const targetSpeed = clamp(BASE_CRUISE_SPEED - gapMeters * 0.34, MIN_RIVAL_SPEED, MAX_RIVAL_SPEED);
      speed += (targetSpeed - speed) * Math.min(1, safeDt * 3.0);
    } else {
      gapMeters = 0;
      speed = BASE_CRUISE_SPEED;
    }

    // Steer toward current loop waypoint with smooth wrap
    let wp = RIVAL_LOOP[wpIndex];
    let dx = wp.x - x;
    let dz = wp.z - z;
    if (dx * dx + dz * dz < 11 * 11) {
      wpIndex = (wpIndex + 1) % RIVAL_LOOP.length;
      wp = RIVAL_LOOP[wpIndex];
      dx = wp.x - x;
      dz = wp.z - z;
    }

    const desiredHeading = Math.atan2(-dx, -dz);
    const diff = wrapAngle(desiredHeading - heading);
    heading = wrapAngle(heading + clamp(diff, -2.8 * safeDt, 2.8 * safeDt));

    x += -Math.sin(heading) * speed * safeDt;
    z += -Math.cos(heading) * speed * safeDt;

    carGroup.position.set(x, WORLD.ROAD_Y, z);
    carGroup.rotation.set(0, heading, 0);

    // Subtle floating diamond chevron animation
    markerMesh.position.y = 2.45 + Math.sin(time * 3.6) * 0.22;
    markerMesh.rotation.y = time * 2.2;

    // Subtle holographic pulse (capped opacity to prevent bloom whiteout)
    hullMat.opacity = 0.30 + 0.08 * Math.sin(time * 5.0);

    // Push dual magenta world-space ribbon trails
    if (safeDt > 0) {
      const cosH = Math.cos(heading);
      const sinH = Math.sin(heading);
      const rx = cosH;
      const rz = -sinH;
      const backX = x + sinH * 2.22;
      const backZ = z + cosH * 2.22;
      const yTrail = WORLD.ROAD_Y + 0.54;
      trailL.push(backX - rx * 0.62, yTrail, backZ - rz * 0.62, rx, rz);
      trailR.push(backX + rx * 0.62, yTrail, backZ + rz * 0.62, rx, rz);
    }

    syncState();
  }

  function getState() {
    return statePayload;
  }

  function dispose() {
    hullGeo.dispose();
    hullMat.dispose();
    edgeGeo.dispose();
    edgeMat.dispose();
    tailGeo.dispose();
    tailMat.dispose();
    visorGeo.dispose();
    visorMat.dispose();
    markerGeo.dispose();
    markerMat.dispose();
    trailL.dispose();
    trailR.dispose();
  }

  return {
    group,
    setActive,
    toggle,
    isActive,
    update,
    getState,
    dispose,
  };
}
