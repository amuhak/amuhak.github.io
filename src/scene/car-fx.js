/**
 * @fileoverview Kinetic Vehicle FX (`createCarEffects`):
 * - Twin Akira-style world-space taillight light-ribbons at high speed, drift, or nitro boost
 * - Single InstancedMesh pool (96 particles) for rear-tire wet-asphalt spray & golden drift sparks
 * - High-beam xenon headlight flash cones triggered by the futuristic car horn (`H`)
 */

const TRAIL_SAMPLES = 26;
const PARTICLE_COUNT = 96;
const GRAVITY = 13.5;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/**
 * @param {typeof import('three')} THREE
 * @param {import('./contracts.js').SharedWorldUniforms} _sharedUniforms
 */
export function createCarEffects(THREE, _sharedUniforms) {
  const group = new THREE.Group();
  group.name = "player-car-fx";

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
  // A. TWIN AKIRA-STYLE TAILLIGHT RIBBONS (world-space, 0 per-frame GC)
  // =========================================================================
  const localEmitL = new THREE.Vector3(-0.68, 0.72, 2.22);
  const localEmitR = new THREE.Vector3(0.68, 0.72, 2.22);
  const worldEmitL = new THREE.Vector3();
  const worldEmitR = new THREE.Vector3();

  function createRibbon() {
    const vertCount = TRAIL_SAMPLES * 2;
    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const indices = [];

    for (let i = 0; i < TRAIL_SAMPLES - 1; i += 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }

    const geo = trackGeo(new THREE.BufferGeometry());
    const posAttr = new THREE.BufferAttribute(positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(colors, 3);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", posAttr);
    geo.setAttribute("color", colAttr);
    geo.setIndex(indices);

    const mat = trackMat(
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    group.add(mesh);

    const historyX = new Float32Array(TRAIL_SAMPLES);
    const historyY = new Float32Array(TRAIL_SAMPLES);
    const historyZ = new Float32Array(TRAIL_SAMPLES);

    return { geo, posAttr, colAttr, positions, colors, historyX, historyY, historyZ, mesh };
  }

  const ribbonL = createRibbon();
  const ribbonR = createRibbon();
  let trailInitialized = false;
  let trailStrength = 0;
  let trailBoostBlend = 0;
  let trailSampleTimer = 0;

  function collapseRibbon(rib, x, y, z) {
    for (let i = 0; i < TRAIL_SAMPLES; i += 1) {
      rib.historyX[i] = x;
      rib.historyY[i] = y;
      rib.historyZ[i] = z;
      const base = i * 6;
      rib.positions[base] = x;
      rib.positions[base + 1] = y;
      rib.positions[base + 2] = z;
      rib.positions[base + 3] = x;
      rib.positions[base + 4] = y;
      rib.positions[base + 5] = z;
      rib.colors[base] = 0;
      rib.colors[base + 1] = 0;
      rib.colors[base + 2] = 0;
      rib.colors[base + 3] = 0;
      rib.colors[base + 4] = 0;
      rib.colors[base + 5] = 0;
    }
    rib.posAttr.needsUpdate = true;
    rib.colAttr.needsUpdate = true;
  }

  function pushRibbonSample(rib, x, y, z) {
    for (let i = TRAIL_SAMPLES - 1; i > 0; i -= 1) {
      rib.historyX[i] = rib.historyX[i - 1];
      rib.historyY[i] = rib.historyY[i - 1];
      rib.historyZ[i] = rib.historyZ[i - 1];
    }
    rib.historyX[0] = x;
    rib.historyY[0] = y;
    rib.historyZ[0] = z;
  }

  function rebuildRibbonGeometry(rib, rCol, gCol, bCol, strength) {
    for (let i = 0; i < TRAIL_SAMPLES; i += 1) {
      const t = i / (TRAIL_SAMPLES - 1);
      const halfH = (0.07 * (1.0 - t) + 0.01 * t) * Math.max(0.05, strength);
      const fade = Math.pow(1.0 - t, 1.8) * strength;
      const x = rib.historyX[i];
      const y = rib.historyY[i];
      const z = rib.historyZ[i];

      const base = i * 6;
      rib.positions[base] = x;
      rib.positions[base + 1] = y - halfH;
      rib.positions[base + 2] = z;
      rib.positions[base + 3] = x;
      rib.positions[base + 4] = y + halfH;
      rib.positions[base + 5] = z;

      rib.colors[base] = rCol * fade;
      rib.colors[base + 1] = gCol * fade;
      rib.colors[base + 2] = bCol * fade;
      rib.colors[base + 3] = rCol * fade;
      rib.colors[base + 4] = gCol * fade;
      rib.colors[base + 5] = bCol * fade;
    }
    rib.posAttr.needsUpdate = true;
    rib.colAttr.needsUpdate = true;
  }

  // =========================================================================
  // B. INSTANCED WET-ASPHALT MIST SPRAY & SLEEK GOLDEN DRIFT SPARKS
  // =========================================================================
  const sprayTex = (() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, "rgba(215, 232, 248, 0.72)");
    grad.addColorStop(0.45, "rgba(170, 205, 230, 0.32)");
    grad.addColorStop(1, "rgba(150, 190, 220, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  })();

  const sprayGeo = trackGeo(new THREE.PlaneGeometry(0.95, 0.95));
  const sprayMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: sprayTex || null,
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const sprayMesh = new THREE.InstancedMesh(sprayGeo, sprayMat, PARTICLE_COUNT);
  sprayMesh.frustumCulled = false;
  sprayMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sprayMesh.renderOrder = 3;
  group.add(sprayMesh);

  const sparkGeo = trackGeo(new THREE.BoxGeometry(0.035, 0.035, 0.42));
  const sparkMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const particlesMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, PARTICLE_COUNT);
  particlesMesh.frustumCulled = false;
  particlesMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  particlesMesh.renderOrder = 4;
  group.add(particlesMesh);

  const particles = new Array(PARTICLE_COUNT);
  for (let i = 0; i < PARTICLE_COUNT; i += 1) {
    particles[i] = {
      active: false,
      age: 0,
      life: 0.5,
      x: 0,
      y: -10,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      kind: 0, // 0 = wet spray, 1 = drift spark
      size: 1.0,
    };
  }
  let particleCursor = 0;
  let sprayAccum = 0;
  let sparkAccum = 0;

  const dummyObj = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const tmpTireL = new THREE.Vector3(-0.805, 0.16, 1.48);
  const tmpTireR = new THREE.Vector3(0.805, 0.16, 1.48);
  const tmpCarFwd = new THREE.Vector3();
  const tmpCarRight = new THREE.Vector3();
  const tmpVelTarget = new THREE.Vector3();

  // Initialize hidden matrices and colors so setColorAt buffer exists
  dummyObj.scale.set(0, 0, 0);
  dummyObj.updateMatrix();
  tmpColor.setRGB(0, 0, 0);
  for (let i = 0; i < PARTICLE_COUNT; i += 1) {
    particlesMesh.setMatrixAt(i, dummyObj.matrix);
    particlesMesh.setColorAt(i, tmpColor);
    sprayMesh.setMatrixAt(i, dummyObj.matrix);
    sprayMesh.setColorAt(i, tmpColor);
  }
  particlesMesh.instanceMatrix.needsUpdate = true;
  if (particlesMesh.instanceColor) particlesMesh.instanceColor.needsUpdate = true;
  sprayMesh.instanceMatrix.needsUpdate = true;
  if (sprayMesh.instanceColor) sprayMesh.instanceColor.needsUpdate = true;

  function spawnParticle(wx, wy, wz, vx, vy, vz, kind, life, size) {
    const p = particles[particleCursor];
    particleCursor = (particleCursor + 1) % PARTICLE_COUNT;
    p.active = true;
    p.age = 0;
    p.life = life;
    p.x = wx;
    p.y = wy;
    p.z = wz;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.kind = kind;
    p.size = size;
  }

  // =========================================================================
  // C. HIGH-BEAM HEADLIGHT FLASH CONES (Horn H)
  // =========================================================================
  const hornGroup = new THREE.Group();
  hornGroup.visible = false;
  group.add(hornGroup);

  const beamConeGeo = trackGeo(new THREE.ConeGeometry(1.6, 11, 14, 1, true));
  beamConeGeo.rotateX(Math.PI * 0.5);
  beamConeGeo.translate(0, 0, -5.5);

  const beamConeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xd8f6ff,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  for (const side of [-1, 1]) {
    const cone = new THREE.Mesh(beamConeGeo, beamConeMat);
    cone.position.set(side * 0.68, 0.56, -2.25);
    hornGroup.add(cone);
  }

  let hornTimer = -1;
  let customTrailColor = null;

  function setCustomTrailColor(hexOrNull) {
    if (!hexOrNull) {
      customTrailColor = null;
      return;
    }
    customTrailColor = new THREE.Color(hexOrNull);
  }

  function triggerHornFlash() {
    hornTimer = 0;
    hornGroup.visible = true;
  }

  function reset() {
    trailInitialized = false;
    trailStrength = 0;
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      particles[i].active = false;
    }
    dummyObj.scale.set(0, 0, 0);
    dummyObj.updateMatrix();
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      particlesMesh.setMatrixAt(i, dummyObj.matrix);
      sprayMesh.setMatrixAt(i, dummyObj.matrix);
    }
    particlesMesh.instanceMatrix.needsUpdate = true;
    sprayMesh.instanceMatrix.needsUpdate = true;
    ribbonL.mesh.visible = false;
    ribbonR.mesh.visible = false;
  }

  /**
   * @param {number} dt
   * @param {number} _time
   * @param {import('./contracts.js').DriveTelemetry} carState
   * @param {THREE.Matrix4} carMatrixWorld
   */
  function update(dt, _time, carState, carMatrixWorld) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 0;
    if (!carMatrixWorld || !carState) return;

    const speedKmh = Number(carState.speedKmh) || 0;
    const drifting = Boolean(carState.drifting);
    const boosting = Boolean(carState.boosting);
    const active = Boolean(carState.active);
    const flightActive = Boolean(carState.flightActive);
    const altitude = Number(carState.altitude) || 0;
    const airborne = flightActive || altitude > 0.6;

    // 1. Update horn headlight flash cones (follows car matrix)
    if (hornTimer >= 0) {
      hornTimer += safeDt;
      if (hornTimer >= 0.38) {
        hornTimer = -1;
        hornGroup.visible = false;
      } else {
        hornGroup.visible = true;
        hornGroup.matrixAutoUpdate = false;
        hornGroup.matrix.copy(carMatrixWorld);
        // Snappy double-pulse flash (0..0.14s, gap, 0.19..0.38s)
        const p1 = hornTimer < 0.14 ? Math.sin((hornTimer / 0.14) * Math.PI) : 0;
        const p2 = hornTimer > 0.19 ? Math.sin(((hornTimer - 0.19) / 0.19) * Math.PI) : 0;
        beamConeMat.opacity = Math.max(p1, p2) * 0.24;
      }
    }

    // 2. Transform rear taillight emitters & tire contact points into world space
    worldEmitL.copy(localEmitL).applyMatrix4(carMatrixWorld);
    worldEmitR.copy(localEmitR).applyMatrix4(carMatrixWorld);

    if (!trailInitialized) {
      collapseRibbon(ribbonL, worldEmitL.x, worldEmitL.y, worldEmitL.z);
      collapseRibbon(ribbonR, worldEmitR.x, worldEmitR.y, worldEmitR.z);
      trailInitialized = true;
    }

    const targetTrail =
      active && (speedKmh > (flightActive ? 55 : 75) || drifting || boosting)
        ? clamp(
            Math.max(
              flightActive ? (speedKmh - 55) / 55 : (speedKmh - 75) / 60,
              drifting ? 0.72 : 0,
              boosting ? 1.0 : 0
            ),
            0,
            1
          )
        : 0;

    const fadeRate = targetTrail > trailStrength ? 8.0 : 4.5;
    trailStrength += (targetTrail - trailStrength) * (1 - Math.exp(-fadeRate * Math.max(safeDt, 0.001)));

    const boostTarget = boosting ? 1.0 : 0.0;
    trailBoostBlend += (boostTarget - trailBoostBlend) * (1 - Math.exp(-10 * Math.max(safeDt, 0.001)));

    // Push sample smoothly at ~60Hz cadence
    trailSampleTimer += safeDt;
    if (trailSampleTimer >= 0.015) {
      trailSampleTimer = 0;
      pushRibbonSample(ribbonL, worldEmitL.x, worldEmitL.y, worldEmitL.z);
      pushRibbonSample(ribbonR, worldEmitR.x, worldEmitR.y, worldEmitR.z);
    } else {
      // Keep head pinned to taillight between samples
      ribbonL.historyX[0] = worldEmitL.x;
      ribbonL.historyY[0] = worldEmitL.y;
      ribbonL.historyZ[0] = worldEmitL.z;
      ribbonR.historyX[0] = worldEmitR.x;
      ribbonR.historyY[0] = worldEmitR.y;
      ribbonR.historyZ[0] = worldEmitR.z;
    }

    if (trailStrength > 0.015) {
      ribbonL.mesh.visible = true;
      ribbonR.mesh.visible = true;
      // Blend custom underglow OR crimson-orange -> electric nitro cyan
      const baseR = customTrailColor ? customTrailColor.r : 0.95;
      const baseG = customTrailColor ? customTrailColor.g : 0.24;
      const baseB = customTrailColor ? customTrailColor.b : 0.08;
      const r = baseR + (0.12 - baseR) * trailBoostBlend;
      const g = baseG + (0.88 - baseG) * trailBoostBlend;
      const b = baseB + (1.00 - baseB) * trailBoostBlend;
      rebuildRibbonGeometry(ribbonL, r, g, b, trailStrength);
      rebuildRibbonGeometry(ribbonR, r, g, b, trailStrength);
    } else {
      ribbonL.mesh.visible = false;
      ribbonR.mesh.visible = false;
    }

    // 3. Emit wet-asphalt tire spray & golden drift sparks
    const m = carMatrixWorld.elements;
    // Car local +X (right) and -Z (forward) axes in world space
    tmpCarRight.set(m[0], m[1], m[2]).normalize();
    tmpCarFwd.set(-m[8], -m[9], -m[10]).normalize();

    if (active && safeDt > 0 && !airborne) {
      if (speedKmh > 28) {
        sprayAccum += safeDt * clamp((speedKmh - 20) * 0.55, 10, 48);
        while (sprayAccum >= 1) {
          sprayAccum -= 1;
          const side = Math.random() < 0.5 ? tmpTireL : tmpTireR;
          worldEmitL.copy(side).applyMatrix4(carMatrixWorld);
          const backSpd = 2.2 + speedKmh * 0.08 + Math.random() * 2.5;
          const lat = (Math.random() - 0.5) * 1.6;
          spawnParticle(
            worldEmitL.x + (Math.random() - 0.5) * 0.22,
            Math.max(0.08, worldEmitL.y),
            worldEmitL.z + (Math.random() - 0.5) * 0.22,
            -tmpCarFwd.x * backSpd + tmpCarRight.x * lat,
            0.9 + Math.random() * 1.5,
            -tmpCarFwd.z * backSpd + tmpCarRight.z * lat,
            0,
            0.34 + Math.random() * 0.24,
            0.75 + Math.random() * 0.75
          );
        }
      }

      if (drifting && speedKmh > 35) {
        sparkAccum += safeDt * 64;
        while (sparkAccum >= 1) {
          sparkAccum -= 1;
          const side = Math.random() < 0.5 ? tmpTireL : tmpTireR;
          worldEmitL.copy(side).applyMatrix4(carMatrixWorld);
          const backSpd = 5.5 + speedKmh * 0.14 + Math.random() * 4.5;
          const lat = (Math.random() - 0.5) * 4.4;
          spawnParticle(
            worldEmitL.x,
            0.09,
            worldEmitL.z,
            -tmpCarFwd.x * backSpd + tmpCarRight.x * lat,
            2.2 + Math.random() * 3.4,
            -tmpCarFwd.z * backSpd + tmpCarRight.z * lat,
            1,
            0.28 + Math.random() * 0.22,
            0.65 + Math.random() * 0.65
          );
        }
      }
    }

    // 4. Step instanced particle pool
    let anyChanged = false;
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const p = particles[i];
      if (!p.active) continue;
      anyChanged = true;

      p.age += safeDt;
      if (p.age >= p.life) {
        p.active = false;
        dummyObj.scale.set(0, 0, 0);
        dummyObj.updateMatrix();
        particlesMesh.setMatrixAt(i, dummyObj.matrix);
        sprayMesh.setMatrixAt(i, dummyObj.matrix);
        continue;
      }

      const lifeT = p.age / p.life;
      if (p.kind === 1) {
        // Sleek golden drift spark streak with gravity + asphalt bounce
        p.vy -= GRAVITY * safeDt;
        p.x += p.vx * safeDt;
        p.y += p.vy * safeDt;
        p.z += p.vz * safeDt;
        if (p.y < 0.05) {
          p.y = 0.05;
          p.vy = Math.abs(p.vy) * 0.42;
          p.vx *= 0.85;
          p.vz *= 0.85;
        }
        const s = p.size * (1.0 - lifeT * 0.65);
        dummyObj.position.set(p.x, p.y, p.z);
        tmpVelTarget.set(p.x + p.vx, p.y + p.vy, p.z + p.vz);
        dummyObj.lookAt(tmpVelTarget);
        dummyObj.scale.set(s * 0.8, s * 0.8, s * 1.45);
        dummyObj.updateMatrix();
        particlesMesh.setMatrixAt(i, dummyObj.matrix);

        // Hot amber-gold #ffb347 -> deep orange #ff6b1a
        const fade = 1.0 - lifeT;
        tmpColor.setRGB(
          fade * 1.05,
          (0.74 * (1 - lifeT) + 0.34 * lifeT) * fade * 1.05,
          (0.24 * (1 - lifeT) + 0.08 * lifeT) * fade * 1.05
        );
        particlesMesh.setColorAt(i, tmpColor);

        dummyObj.scale.set(0, 0, 0);
        dummyObj.updateMatrix();
        sprayMesh.setMatrixAt(i, dummyObj.matrix);
      } else {
        // Soft billowing radial wet-asphalt mist puff rising gently behind rear tires
        p.vy *= Math.exp(-3.2 * safeDt);
        p.x += p.vx * safeDt;
        p.y += p.vy * safeDt;
        p.z += p.vz * safeDt;
        const s = p.size * (0.6 + lifeT * 1.45);
        dummyObj.position.set(p.x, p.y, p.z);
        dummyObj.rotation.set(-Math.PI * 0.32, Math.atan2(p.vx, p.vz), 0);
        dummyObj.scale.set(s, s, s);
        dummyObj.updateMatrix();
        sprayMesh.setMatrixAt(i, dummyObj.matrix);

        const fade = (1.0 - lifeT) * 0.72;
        tmpColor.setRGB(0.68 * fade, 0.82 * fade, 0.94 * fade);
        sprayMesh.setColorAt(i, tmpColor);

        dummyObj.scale.set(0, 0, 0);
        dummyObj.updateMatrix();
        particlesMesh.setMatrixAt(i, dummyObj.matrix);
      }
    }

    if (anyChanged) {
      particlesMesh.instanceMatrix.needsUpdate = true;
      if (particlesMesh.instanceColor) particlesMesh.instanceColor.needsUpdate = true;
      sprayMesh.instanceMatrix.needsUpdate = true;
      if (sprayMesh.instanceColor) sprayMesh.instanceColor.needsUpdate = true;
    }
  }

  function dispose() {
    sprayTex?.dispose?.();
    for (let i = 0; i < geometries.length; i += 1) {
      geometries[i].dispose();
    }
    for (let i = 0; i < materials.length; i += 1) {
      materials[i].dispose();
    }
  }

  return {
    group,
    triggerHornFlash,
    setCustomTrailColor,
    reset,
    update,
    dispose,
  };
}
