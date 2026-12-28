/**
 * @fileoverview Interactive Shuto-09 Neon Speed Gates & Drift Circuit (`createSpeedGates`):
 * 6 pass-through holographic checkpoints forming a scenic loop along the curved boulevard
 * and Eden Falls. Refills Nitro (`+38%`), spawns an expanding holographic shockwave ring,
 * tracks lap time + live drift score + top speed, and exposes next-gate coordinates for the minimap.
 */

import { WORLD, getBoulevardCenterX, getBoulevardSlope } from "./contracts.js";

const KMH_TO_MPH = 0.621371;
const GATE_TRIGGER_RADIUS = 8.8;
const GATE_TRIGGER_RADIUS_SQ = GATE_TRIGGER_RADIUS * GATE_TRIGGER_RADIUS;
const SKY_TRIGGER_RADIUS = 10.5;
const SKY_TRIGGER_RADIUS_SQ = SKY_TRIGGER_RADIUS * SKY_TRIGGER_RADIUS;
const GATE_COOLDOWN_SEC = 1.0;

const GATE_DEFS = [
  { id: 1, name: "BOULEVARD ENTRY", x: getBoulevardCenterX(20), z: 20, yaw: Math.atan(getBoulevardSlope(20)) },
  { id: 2, name: "SHIBUYA SCRAMBLE", x: getBoulevardCenterX(-12), z: -12, yaw: Math.atan(getBoulevardSlope(-12)) },
  { id: 3, name: "SECTOR 04 PASS", x: getBoulevardCenterX(-54), z: -54, yaw: Math.atan(getBoulevardSlope(-54)) },
  { id: 4, name: "NORTH EXPRESS TURN", x: 32, z: -48, yaw: -Math.PI * 0.5 },
  { id: 5, name: "EDEN FALLS OVERLOOK", x: 64, z: -14, yaw: Math.PI },
  { id: 6, name: "SOUTH RETURN CHICANE", x: 32, z: 48, yaw: Math.PI * 0.5 },
];

const SKY_GATE_DEFS = [
  { id: 1, name: "NORTH CANYON ENTRY", x: getBoulevardCenterX(-6), y: 26, z: -6, yaw: Math.atan(getBoulevardSlope(-6)) },
  { id: 2, name: "SKYBRIDGE OVERFLY", x: getBoulevardCenterX(-52), y: 34, z: -52, yaw: Math.atan(getBoulevardSlope(-52)) },
  { id: 3, name: "SPIRE APEX RING", x: 16, y: 48, z: -108, yaw: -Math.PI * 0.35 },
  { id: 4, name: "HIGHWAY EXPRESS SKY", x: 52, y: 40, z: -56, yaw: Math.PI * 0.92 },
  { id: 5, name: "EDEN FALLS CREST", x: 44, y: 28, z: -8, yaw: Math.PI },
  { id: 6, name: "BOULEVARD RETURN", x: 14, y: 24, z: 38, yaw: Math.PI * 0.45 },
];

/**
 * @param {typeof import('three')} THREE
 * @param {import('./contracts.js').SharedWorldUniforms} sharedUniforms
 */
export function createSpeedGates(THREE, sharedUniforms) {
  const group = new THREE.Group();
  group.name = "shuto-speed-gates";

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

  // Shared lightweight sleek gate geometries
  const postGeo = trackGeo(new THREE.BoxGeometry(0.32, 7.6, 0.32));
  const postTrimGeo = trackGeo(new THREE.BoxGeometry(0.08, 7.1, 0.36));
  const archBarGeo = trackGeo(new THREE.BoxGeometry(19.0, 0.16, 0.26));
  const chevronGeo = trackGeo(new THREE.OctahedronGeometry(0.42, 0));
  chevronGeo.scale(1.15, 0.68, 0.24);
  const curtainGeo = trackGeo(new THREE.PlaneGeometry(18.4, 6.8));

  const postMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a2030,
      roughness: 0.48,
      metalness: 0.72,
    })
  );

  const gates = GATE_DEFS.map((def, index) => {
    const g = new THREE.Group();
    g.position.set(def.x, 0, def.z);
    g.rotation.y = def.yaw;
    group.add(g);

    const trimMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfcee09,
        transparent: true,
        opacity: 0.32,
      })
    );
    const curtainMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfcee09,
        transparent: true,
        opacity: 0.04,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );

    // Two slender dark emitter posts strictly outside road curb edge (x = ±9.4m)
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(side * 9.4, 3.8, 0);
      g.add(post);

      const trim = new THREE.Mesh(postTrimGeo, trimMat);
      trim.position.set(side * 9.22, 3.7, 0);
      g.add(trim);
    }

    // Sleek floating holographic arch bar (y = 7.2m)
    const arch = new THREE.Mesh(archBarGeo, trimMat);
    arch.position.set(0, 7.2, 0);
    g.add(arch);

    // 3 sleek floating holographic chevron diamonds
    const chevrons = [];
    for (const cx of [-3.4, 0, 3.4]) {
      const chev = new THREE.Mesh(chevronGeo, trimMat);
      chev.position.set(cx, 8.3, 0);
      g.add(chev);
      chevrons.push(chev);
    }

    // Subtle translucent vertical scan-curtain
    const curtain = new THREE.Mesh(curtainGeo, curtainMat);
    curtain.position.set(0, 3.45, 0);
    curtain.renderOrder = 4;
    g.add(curtain);

    return { def, index, group: g, trimMat, curtainMat, chevrons };
  });

  // Aerial Holographic Sky-Rings (shown strictly during Spinner VTOL Flight Mode)
  const skyOuterGeo = trackGeo(new THREE.TorusGeometry(8.4, 0.24, 8, 28));
  const skyInnerGeo = trackGeo(new THREE.TorusGeometry(7.5, 0.09, 6, 24));
  const skyTickGeo = trackGeo(new THREE.BoxGeometry(0.32, 1.5, 0.32));

  const skyGates = SKY_GATE_DEFS.map((def, index) => {
    const g = new THREE.Group();
    g.position.set(def.x, def.y, def.z);
    g.rotation.y = def.yaw;
    g.visible = false;
    group.add(g);

    const outerMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38f4ff,
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const innerMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfcee09,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    const outerRing = new THREE.Mesh(skyOuterGeo, outerMat);
    outerRing.renderOrder = 5;
    g.add(outerRing);

    const innerRing = new THREE.Mesh(skyInnerGeo, innerMat);
    innerRing.renderOrder = 5;
    g.add(innerRing);

    // 4 cardinal corner ticks
    for (let k = 0; k < 4; k += 1) {
      const ang = k * (Math.PI * 0.5);
      const tick = new THREE.Mesh(skyTickGeo, outerMat);
      tick.position.set(Math.cos(ang) * 9.0, Math.sin(ang) * 9.0, 0);
      tick.rotation.z = ang + Math.PI * 0.5;
      g.add(tick);
    }

    return { def, index, group: g, outerRing, innerRing, outerMat, innerMat };
  });

  // Reusable expanding holographic shockwave torus ring
  const shockGeo = trackGeo(new THREE.TorusGeometry(1.0, 0.08, 10, 42));
  const shockMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const shockRing = new THREE.Mesh(shockGeo, shockMat);
  shockRing.visible = false;
  shockRing.renderOrder = 6;
  group.add(shockRing);

  // Ground circuit & drift state
  let activeGateIndex = 0;
  let gatesCleared = 0;
  let activeRun = false;
  let lapTimeSec = 0;
  let bestLapSec = null;

  // Separate aerial Sky-Ring course state
  let aerialGateIndex = 0;
  let aerialCleared = 0;
  let aerialRun = false;
  let aerialLapSec = 0;
  let aerialBestLapSec = null;
  let isAerialMode = false;

  let cooldownSec = 0;
  let shockAge = 99;
  let currentDriftPts = 0;
  let totalDriftScore = 0;
  let bestDrift = 0;
  let topSpeedMph = 0;

  // Pre-allocated state payload returned by getState() (0 per-frame GC)
  const activeGateInfo = {
    x: GATE_DEFS[0].x,
    y: 0,
    z: GATE_DEFS[0].z,
    index: 0,
    name: GATE_DEFS[0].name,
  };
  const statePayload = {
    activeGate: activeGateInfo,
    gatesCleared: 0,
    totalGates: GATE_DEFS.length,
    lapTimeSec: 0,
    bestLapSec: null,
    currentDriftPts: 0,
    totalDriftScore: 0,
    bestDrift: 0,
    topSpeedMph: 0,
    activeRun: false,
    isAerial: false,
  };

  // Pre-allocated pass event payload
  const passEvent = {
    gatePassed: true,
    gateIndex: 0,
    gateName: "",
    gatesCleared: 0,
    totalGates: GATE_DEFS.length,
    lapTimeSec: 0,
    bestLapSec: null,
    lapCompleted: false,
    boostReward: 0.38,
    isAerial: false,
  };

  function reset() {
    activeGateIndex = 0;
    gatesCleared = 0;
    activeRun = false;
    lapTimeSec = 0;
    aerialGateIndex = 0;
    aerialCleared = 0;
    aerialRun = false;
    aerialLapSec = 0;
    cooldownSec = 0;
    currentDriftPts = 0;
    shockAge = 99;
    shockRing.visible = false;
  }

  function getState() {
    if (isAerialMode) {
      const def = SKY_GATE_DEFS[aerialGateIndex];
      activeGateInfo.x = def.x;
      activeGateInfo.y = def.y;
      activeGateInfo.z = def.z;
      activeGateInfo.index = aerialGateIndex;
      activeGateInfo.name = def.name;

      statePayload.gatesCleared = aerialCleared;
      statePayload.totalGates = SKY_GATE_DEFS.length;
      statePayload.lapTimeSec = aerialLapSec;
      statePayload.bestLapSec = aerialBestLapSec;
      statePayload.activeRun = aerialRun;
      statePayload.isAerial = true;
    } else {
      const def = GATE_DEFS[activeGateIndex];
      activeGateInfo.x = def.x;
      activeGateInfo.y = 0;
      activeGateInfo.z = def.z;
      activeGateInfo.index = activeGateIndex;
      activeGateInfo.name = def.name;

      statePayload.gatesCleared = gatesCleared;
      statePayload.totalGates = GATE_DEFS.length;
      statePayload.lapTimeSec = lapTimeSec;
      statePayload.bestLapSec = bestLapSec;
      statePayload.activeRun = activeRun;
      statePayload.isAerial = false;
    }

    statePayload.currentDriftPts = Math.round(currentDriftPts);
    statePayload.totalDriftScore = Math.round(totalDriftScore);
    statePayload.bestDrift = Math.round(bestDrift);
    statePayload.topSpeedMph = Math.round(topSpeedMph);
    return statePayload;
  }

  /**
   * @param {number} dt
   * @param {number} time
   * @param {import('./contracts.js').WorldModePreset} _preset
   * @param {import('./contracts.js').DriveTelemetry} carState
   * @param {boolean} driveActive
   * @returns {typeof passEvent | null}
   */
  function update(dt, time, _preset, carState, driveActive) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 0;
    const accentPrimary = sharedUniforms?.uAccentPrimary?.value;
    const accentSecondary = sharedUniforms?.uAccentSecondary?.value;

    const isFlight = Boolean(driveActive && carState?.flightActive);
    isAerialMode = isFlight;

    // 1A. Ground speed gates visible strictly in ground Free Drive
    const showGround = Boolean(driveActive && !isFlight);
    for (let i = 0; i < gates.length; i += 1) {
      const gate = gates[i];
      gate.group.visible = showGround;
      if (!showGround) continue;

      const isNext = i === activeGateIndex;

      if (accentPrimary) {
        gate.trimMat.color.copy(accentPrimary);
        gate.curtainMat.color.copy(accentPrimary);
      }

      if (isNext) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);
        gate.trimMat.opacity = 0.58 + 0.28 * pulse;
        gate.curtainMat.opacity = 0.055 + 0.03 * pulse;
        const bob = Math.sin(time * 3.8) * 0.28;
        const s = 1.0 + 0.08 * pulse;
        for (let c = 0; c < gate.chevrons.length; c += 1) {
          gate.chevrons[c].position.y = 8.4 + bob + (c === 1 ? 0.42 : 0);
          gate.chevrons[c].rotation.y = time * 1.4 + c * 0.6;
          gate.chevrons[c].scale.setScalar(s);
          gate.chevrons[c].visible = true;
        }
      } else {
        gate.trimMat.opacity = 0.16;
        gate.curtainMat.opacity = 0.015;
        for (let c = 0; c < gate.chevrons.length; c += 1) {
          gate.chevrons[c].visible = false;
        }
      }
    }

    // 1B. Aerial Sky-Rings visible strictly during Spinner VTOL Flight Mode
    for (let i = 0; i < skyGates.length; i += 1) {
      const ring = skyGates[i];
      ring.group.visible = isFlight;
      if (!isFlight) continue;

      const isNext = i === aerialGateIndex;
      if (accentSecondary) ring.outerMat.color.copy(accentSecondary);
      if (accentPrimary) ring.innerMat.color.copy(accentPrimary);

      if (isNext) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 4.5);
        ring.outerMat.opacity = 0.48 + 0.2 * pulse; // capped <= 0.68 to avoid bloom whiteout
        ring.innerMat.opacity = 0.36 + 0.18 * pulse;
        ring.innerRing.rotation.z = time * 0.9;
        ring.outerRing.rotation.z = -time * 0.28;
      } else {
        ring.outerMat.opacity = 0.18;
        ring.innerMat.opacity = 0.1;
      }
    }

    // 2. Expanding shockwave ring animation
    if (shockAge < 0.65) {
      shockAge += safeDt;
      const t = Math.min(1, shockAge / 0.65);
      const radius = 2.0 + t * 16.0;
      shockRing.visible = true;
      shockRing.scale.setScalar(radius);
      shockMat.opacity = (1.0 - t) * 0.72;
      if (accentSecondary) shockMat.color.copy(accentSecondary);
    } else {
      shockRing.visible = false;
    }

    if (!driveActive || !carState) {
      return null;
    }

    // 3. Track lap timers, top speed, and drift score
    if (!isFlight && activeRun) {
      lapTimeSec += safeDt;
    }
    if (isFlight && aerialRun) {
      aerialLapSec += safeDt;
    }
    if (cooldownSec > 0) {
      cooldownSec = Math.max(0, cooldownSec - safeDt);
    }

    const speedKmh = Number(carState.speedKmh) || 0;
    const speedMph = speedKmh * KMH_TO_MPH;
    if (speedMph > topSpeedMph) {
      topSpeedMph = speedMph;
    }

    if (!isFlight && carState.drifting && speedKmh > 32) {
      currentDriftPts += safeDt * speedKmh * 2.4;
    } else if (currentDriftPts > 0) {
      if (currentDriftPts >= 40) {
        totalDriftScore += currentDriftPts;
        if (currentDriftPts > bestDrift) {
          bestDrift = currentDriftPts;
        }
      }
      currentDriftPts = 0;
    }

    // 4. Pass-through detection against active ground gate or 3D aerial Sky-Ring
    if (cooldownSec <= 0) {
      if (isFlight) {
        const def = SKY_GATE_DEFS[aerialGateIndex];
        const carY = Number.isFinite(carState.y)
          ? carState.y
          : WORLD.CAR_SPAWN.y + (Number(carState.altitude) || 0);
        const dx = carState.x - def.x;
        const dy = carY - def.y;
        const dz = carState.z - def.z;
        if (dx * dx + dy * dy + dz * dz <= SKY_TRIGGER_RADIUS_SQ) {
          const passedIndex = aerialGateIndex;
          const passedName = def.name;
          let lapCompleted = false;

          if (!aerialRun) {
            aerialRun = true;
            aerialLapSec = 0;
            aerialCleared = 1;
          } else {
            aerialCleared += 1;
            if (aerialCleared >= SKY_GATE_DEFS.length) {
              lapCompleted = true;
              if (aerialBestLapSec === null || aerialLapSec < aerialBestLapSec) {
                aerialBestLapSec = aerialLapSec;
              }
              aerialLapSec = 0;
              aerialCleared = 0;
            }
          }

          shockRing.position.set(def.x, def.y, def.z);
          shockRing.rotation.set(0, def.yaw, 0);
          shockAge = 0;

          aerialGateIndex = (aerialGateIndex + 1) % SKY_GATE_DEFS.length;
          cooldownSec = GATE_COOLDOWN_SEC;

          passEvent.gateIndex = passedIndex;
          passEvent.gateName = passedName;
          passEvent.gatesCleared = aerialCleared;
          passEvent.totalGates = SKY_GATE_DEFS.length;
          passEvent.lapTimeSec = aerialLapSec;
          passEvent.bestLapSec = aerialBestLapSec;
          passEvent.lapCompleted = lapCompleted;
          passEvent.boostReward = 0.4;
          passEvent.isAerial = true;
          return passEvent;
        }
      } else {
        const def = GATE_DEFS[activeGateIndex];
        const dx = carState.x - def.x;
        const dz = carState.z - def.z;
        if (dx * dx + dz * dz <= GATE_TRIGGER_RADIUS_SQ) {
          const passedIndex = activeGateIndex;
          const passedName = def.name;
          let lapCompleted = false;

          if (!activeRun && passedIndex === 0) {
            activeRun = true;
            lapTimeSec = 0;
            gatesCleared = 1;
          } else {
            if (!activeRun) {
              activeRun = true;
              lapTimeSec = 0;
            }
            gatesCleared += 1;
            if (gatesCleared >= GATE_DEFS.length) {
              lapCompleted = true;
              if (bestLapSec === null || lapTimeSec < bestLapSec) {
                bestLapSec = lapTimeSec;
              }
              lapTimeSec = 0;
              gatesCleared = 0;
            }
          }

          // Fire expanding holographic shockwave at the passed gate
          shockRing.position.set(def.x, 3.6, def.z);
          shockRing.rotation.set(0, def.yaw, 0);
          shockAge = 0;

          activeGateIndex = (activeGateIndex + 1) % GATE_DEFS.length;
          cooldownSec = GATE_COOLDOWN_SEC;

          passEvent.gateIndex = passedIndex;
          passEvent.gateName = passedName;
          passEvent.gatesCleared = gatesCleared;
          passEvent.totalGates = GATE_DEFS.length;
          passEvent.lapTimeSec = lapTimeSec;
          passEvent.bestLapSec = bestLapSec;
          passEvent.lapCompleted = lapCompleted;
          passEvent.boostReward = 0.38;
          passEvent.isAerial = false;
          return passEvent;
        }
      }
    }

    return null;
  }

  function dispose() {
    for (let i = 0; i < geometries.length; i += 1) {
      geometries[i].dispose();
    }
    for (let i = 0; i < materials.length; i += 1) {
      materials[i].dispose();
    }
  }

  return {
    group,
    update,
    reset,
    getState,
    dispose,
  };
}
