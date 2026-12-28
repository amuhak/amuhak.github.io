/**
 * @fileoverview Living Street Life & Aerial Skyline Megastructure (`createStreetLife`):
 * - 48 instanced Blade Runner rain-umbrella pedestrians strolling both curved wet sidewalks
 * - 10 autonomous hovering patrol/courier drones sweeping building facades with scanner cones
 * - Giant counter-rotating holographic orbital monument floating above the 140m north spire
 */

import * as BufferGeometryUtils from "three/addons/utils/BufferGeometryUtils.js";
import { getBoulevardCenterX, getBoulevardSlope } from "./contracts.js";

const PED_COUNT = 48;
const DRONE_COUNT = 10;

const UMBRELLA_COLORS = [
  0x34d9ff, // cyan
  0xff9848, // warm ramen amber
  0xff4d8d, // neon rose
  0xc8e4ff, // pearl white
  0x38f59a, // emerald
];

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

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

function buildPedestrianBodyGeometry(THREE) {
  const skirt = new THREE.CylinderGeometry(0.16, 0.24, 0.78, 8);
  skirt.translate(0, 0.39, 0);

  const torso = new THREE.CylinderGeometry(0.21, 0.15, 0.56, 8);
  torso.translate(0, 1.02, 0);

  const shoulders = new THREE.BoxGeometry(0.42, 0.16, 0.20);
  shoulders.translate(0, 1.28, 0);

  const collar = new THREE.CylinderGeometry(0.14, 0.16, 0.12, 8);
  collar.translate(0, 1.38, 0);

  const head = new THREE.SphereGeometry(0.115, 8, 7);
  head.translate(0, 1.54, 0);

  return mergeNormalized([skirt, torso, shoulders, collar, head]);
}

function buildUmbrellaDomeGeometry(THREE) {
  const pts = [
    new THREE.Vector2(0.0, 0.34),
    new THREE.Vector2(0.14, 0.325),
    new THREE.Vector2(0.30, 0.28),
    new THREE.Vector2(0.44, 0.205),
    new THREE.Vector2(0.54, 0.115),
    new THREE.Vector2(0.61, 0.045),
    new THREE.Vector2(0.64, 0.0),
  ];
  const dome = new THREE.LatheGeometry(pts, 14);
  const stem = new THREE.CylinderGeometry(0.014, 0.014, 0.54, 6);
  stem.translate(0, -0.18, 0);

  const merged = mergeNormalized([dome, stem]);
  merged.translate(0, 1.76, 0);
  return merged;
}

/**
 * @param {typeof import('three')} THREE
 * @param {import('./contracts.js').SharedWorldUniforms} sharedUniforms
 */
export function createStreetLife(THREE, sharedUniforms) {
  const group = new THREE.Group();
  group.name = "shuto-street-life";

  const rng = createRng(90210);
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

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const emeraldColor = new THREE.Color(0x00e676);

  // =========================================================================
  // A. 48 CYBERPUNK RAIN-UMBRELLA PEDESTRIANS (2 InstancedMesh draw calls)
  // =========================================================================
  const pedBodyGeo = trackGeo(buildPedestrianBodyGeometry(THREE));

  const pedBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x141926,
      roughness: 0.78,
      metalness: 0.14,
    })
  );

  const pedBodyMesh = new THREE.InstancedMesh(pedBodyGeo, pedBodyMat, PED_COUNT);
  pedBodyMesh.frustumCulled = false;
  pedBodyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(pedBodyMesh);

  const pedUmbrellaGeo = trackGeo(buildUmbrellaDomeGeometry(THREE));

  const pedUmbrellaMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    })
  );

  const pedUmbrellaMesh = new THREE.InstancedMesh(pedUmbrellaGeo, pedUmbrellaMat, PED_COUNT);
  pedUmbrellaMesh.frustumCulled = false;
  pedUmbrellaMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(pedUmbrellaMesh);

  const pedestrians = [];
  for (let i = 0; i < PED_COUNT; i += 1) {
    let side = i % 2 === 0 ? -1 : 1;
    let z = -112 + rng() * 224;
    // Keep east Eden Falls waterfall zone clear on boot
    if (side === 1 && z > -36 && z < -4) {
      side = -1;
    }
    const baseHex = UMBRELLA_COLORS[Math.floor(rng() * UMBRELLA_COLORS.length)];
    pedestrians.push({
      side,
      lateral: 12.2 + rng() * 2.2,
      z,
      dir: rng() < 0.5 ? 1 : -1,
      speed: 1.3 + rng() * 0.8,
      phase: rng() * Math.PI * 2,
      scaleY: 0.92 + rng() * 0.16,
      baseColor: new THREE.Color(baseHex),
      curColor: new THREE.Color(baseHex),
    });
    pedUmbrellaMesh.setColorAt(i, pedestrians[i].baseColor);
  }
  if (pedUmbrellaMesh.instanceColor) pedUmbrellaMesh.instanceColor.needsUpdate = true;

  // =========================================================================
  // B. 10 AUTONOMOUS PATROL / COURIER DRONES (3 InstancedMesh draw calls)
  // =========================================================================
  const droneHullGeo = trackGeo(new THREE.CylinderGeometry(0.55, 0.42, 0.28, 6));
  const droneHullMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2536,
      roughness: 0.36,
      metalness: 0.78,
    })
  );
  const droneHullMesh = new THREE.InstancedMesh(droneHullGeo, droneHullMat, DRONE_COUNT);
  droneHullMesh.frustumCulled = false;
  droneHullMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(droneHullMesh);

  const droneRingGeo = trackGeo(new THREE.TorusGeometry(0.60, 0.045, 6, 14));
  droneRingGeo.rotateX(Math.PI * 0.5);
  const droneRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38f4ff,
    })
  );
  const droneRingMesh = new THREE.InstancedMesh(droneRingGeo, droneRingMat, DRONE_COUNT);
  droneRingMesh.frustumCulled = false;
  droneRingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(droneRingMesh);

  const droneConeGeo = trackGeo(new THREE.ConeGeometry(1.4, 5.5, 10, 1, true));
  droneConeGeo.translate(0, -2.75, 0);
  const droneConeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38f4ff,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const droneConeMesh = new THREE.InstancedMesh(droneConeGeo, droneConeMat, DRONE_COUNT);
  droneConeMesh.frustumCulled = false;
  droneConeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  droneConeMesh.renderOrder = 4;
  group.add(droneConeMesh);

  const drones = [];
  for (let i = 0; i < DRONE_COUNT; i += 1) {
    const isOrbit = i % 2 === 0;
    const baseZ = -88 + i * 16;
    const baseX = getBoulevardCenterX(baseZ) + (i % 2 === 0 ? -13.5 : 13.5);
    const isCyan = i % 3 !== 0;
    drones.push({
      isOrbit,
      cx: isOrbit ? baseX * 0.45 : baseX,
      cz: baseZ,
      y: 8.5 + (i % 5) * 3.6,
      rx: 12 + rng() * 8,
      rz: 14 + rng() * 12,
      speed: 0.24 + rng() * 0.22,
      phase: rng() * Math.PI * 2,
      tint: new THREE.Color(isCyan ? 0x38f4ff : 0xffa042),
    });
    droneRingMesh.setColorAt(i, drones[i].tint);
    droneConeMesh.setColorAt(i, drones[i].tint);
  }
  if (droneRingMesh.instanceColor) droneRingMesh.instanceColor.needsUpdate = true;
  if (droneConeMesh.instanceColor) droneConeMesh.instanceColor.needsUpdate = true;

  // =========================================================================
  // C. GIANT FLOATING ORBITAL HOLOGRAM MONUMENT (above 140m north spire)
  // =========================================================================
  const holoGroup = new THREE.Group();
  holoGroup.name = "north-spire-orbital-hologram";
  holoGroup.position.set(3.5, 76, -146.5);
  group.add(holoGroup);

  const outerRingGeo = trackGeo(new THREE.TorusGeometry(16.0, 0.16, 10, 64));
  const outerRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfcee09,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
  outerRing.renderOrder = 5;
  holoGroup.add(outerRing);

  const innerRingGeo = trackGeo(new THREE.TorusGeometry(11.5, 0.14, 10, 56));
  const innerRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
  innerRing.renderOrder = 5;
  holoGroup.add(innerRing);

  const coreGeo = trackGeo(new THREE.OctahedronGeometry(5.2, 0));
  const coreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      wireframe: true,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.renderOrder = 5;
  holoGroup.add(coreMesh);

  let lastWireMix = -1;

  /**
   * @param {number} dt
   * @param {number} time
   * @param {import('./contracts.js').WorldModePreset} _preset
   */
  function update(dt, time, _preset) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 0;
    const wireMix = sharedUniforms?.uWireframeMix?.value ?? 0;
    const recolorUmbrellas = Math.abs(wireMix - lastWireMix) > 0.01;
    if (recolorUmbrellas) lastWireMix = wireMix;

    // 1. Update 48 strolling rain-umbrella pedestrians along curved sidewalks
    for (let i = 0; i < pedestrians.length; i += 1) {
      const p = pedestrians[i];
      p.z += p.dir * p.speed * safeDt;

      // Wrap smoothly inside boulevard length [-112..+112]
      if (p.z > 112) p.z = -112;
      else if (p.z < -112) p.z = 112;

      // Dodge Eden Falls waterfall plaza on east sidewalk (z ∈ [-36..-4])
      if (p.side === 1 && p.z > -36 && p.z < -4) {
        p.z = p.dir > 0 ? -4 : -36;
      }

      const cx = getBoulevardCenterX(p.z);
      const slope = getBoulevardSlope(p.z);
      const wx = cx + p.side * p.lateral;
      const yaw = Math.atan(slope) + (p.dir < 0 ? 0 : Math.PI);
      const bob = Math.abs(Math.sin(time * p.speed * 4.5 + p.phase)) * 0.055;

      dummy.position.set(wx, 0.16 + bob, p.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, p.scaleY, 1);
      dummy.updateMatrix();
      pedBodyMesh.setMatrixAt(i, dummy.matrix);

      // Slight umbrella tilt into the breeze
      dummy.rotation.set(0.06 * Math.sin(time * 0.9 + p.phase), yaw, 0.05 * p.side);
      dummy.updateMatrix();
      pedUmbrellaMesh.setMatrixAt(i, dummy.matrix);

      if (recolorUmbrellas) {
        tmpColor.copy(p.baseColor).lerp(emeraldColor, wireMix);
        pedUmbrellaMesh.setColorAt(i, tmpColor);
      }
    }
    pedBodyMesh.instanceMatrix.needsUpdate = true;
    pedUmbrellaMesh.instanceMatrix.needsUpdate = true;
    if (recolorUmbrellas && pedUmbrellaMesh.instanceColor) {
      pedUmbrellaMesh.instanceColor.needsUpdate = true;
    }

    // 2. Update 10 autonomous hovering patrol drones + sweeping scanner cones
    for (let i = 0; i < drones.length; i += 1) {
      const d = drones[i];
      const a = time * d.speed + d.phase;
      let dx;
      let dz;
      let vx;
      let vz;
      if (d.isOrbit) {
        dx = d.cx + Math.cos(a) * d.rx;
        dz = d.cz + Math.sin(a) * d.rz;
        vx = -Math.sin(a) * d.rx;
        vz = Math.cos(a) * d.rz;
      } else {
        dx = d.cx + Math.sin(a * 0.5) * 4.5;
        dz = d.cz + Math.sin(a) * 28.0;
        vx = Math.cos(a * 0.5) * 2.2;
        vz = Math.cos(a) * 28.0;
      }
      const dy = d.y + Math.sin(time * 1.4 + d.phase) * 0.85;
      const yaw = Math.atan2(vx, vz);

      dummy.position.set(dx, dy, dz);
      dummy.rotation.set(0.08, yaw, Math.sin(a) * 0.06);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      droneHullMesh.setMatrixAt(i, dummy.matrix);
      droneRingMesh.setMatrixAt(i, dummy.matrix);

      // Gentle sweeping downward scanner cone
      dummy.rotation.set(Math.sin(time * 1.2 + d.phase) * 0.24, yaw, Math.cos(time * 0.9 + d.phase) * 0.2);
      dummy.updateMatrix();
      droneConeMesh.setMatrixAt(i, dummy.matrix);
    }
    droneHullMesh.instanceMatrix.needsUpdate = true;
    droneRingMesh.instanceMatrix.needsUpdate = true;
    droneConeMesh.instanceMatrix.needsUpdate = true;

    // 3. Counter-rotating skyline orbital hologram monument
    outerRing.rotation.x = Math.PI * 0.32 + Math.sin(time * 0.18) * 0.14;
    outerRing.rotation.y = time * 0.22;

    innerRing.rotation.x = -Math.PI * 0.28 + Math.cos(time * 0.22) * 0.18;
    innerRing.rotation.y = -time * 0.36;

    coreMesh.rotation.y = time * 0.42;
    coreMesh.rotation.x = time * 0.26;
    holoGroup.position.y = 76 + Math.sin(time * 0.65) * 1.8;

    const accentP = sharedUniforms?.uAccentPrimary?.value;
    const accentS = sharedUniforms?.uAccentSecondary?.value;
    if (accentP) outerRingMat.color.copy(accentP);
    if (accentS) {
      innerRingMat.color.copy(accentS);
      coreMat.color.copy(accentS);
    }
  }

  function dispose() {
    for (let i = 0; i < geometries.length; i += 1) {
      geometries[i].dispose();
    }
    for (let i = 0; i < materials.length; i += 1) {
      materials[i].dispose();
    }
  }

  // Initial placement frame
  update(0, 0, null);

  return {
    group,
    update,
    dispose,
  };
}
