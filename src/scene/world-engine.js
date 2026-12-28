/**
 * @fileoverview Master Three.js r188 3D Open-World Cyberpunk City Engine (`WorldEngine`).
 * Orchestrates procedural textures, 6x6 neon metropolis + Eden Falls cascade, planar wet-road
 * reflections, playable cyber-coupe + arcade drift physics, AI ground/aerial traffic, dynamic
 * sky/rain/searchlights, HDR bloom + cyber post-processing, scroll-choreographed boulevard
 * camera tour, true 3D spherical lidar scan-wave mode transitions, and adaptive quality safeguards.
 */

import * as THREE from "three";
import {
  WORLD,
  getBoulevardCenterX,
  getModePreset,
  createSharedUniforms,
} from "./contracts.js";
import { createTexturePack } from "./textures.js";
import { createCity } from "./city.js";
import { createRoadReflector } from "./road-reflector.js";
import { createPlayerCar } from "./car.js";
import { DriveController } from "./drive-controller.js";
import { createTrafficAndSpinners } from "./traffic.js";
import { createWeatherAndSky } from "./weather.js";
import { createPostPipeline } from "./postprocessing.js";
import { createEnvironmentSystem } from "./env-map.js";
import { createCitySpectacle } from "./spectacle.js";
import { createCarEffects } from "./car-fx.js";
import { createSpeedGates } from "./gates.js";
import { createStreetLife } from "./street-life.js";
import { createCyberRival } from "./rival.js";

const SKY_MOOD_OVERRIDES = {
  dawn: {
    skyTop: "#3b4b72",
    skyHorizon: "#d48258",
    skyBottom: "#2a2030",
    fogColor: "#7c5e62",
    fogDensity: 0.0044,
    dirColor: "#ffd199",
    dirIntensity: 1.45,
    hemiSky: "#f2a988",
    hemiGround: "#312438",
    ambientColor: "#6e4e5c",
    ambientIntensity: 0.56,
  },
  storm: {
    skyTop: "#080d1a",
    skyHorizon: "#162642",
    skyBottom: "#060910",
    fogColor: "#0c1324",
    fogDensity: 0.0062,
    dirColor: "#8ec6ff",
    dirIntensity: 0.85,
    hemiSky: "#345c92",
    hemiGround: "#101622",
    ambientColor: "#1d2c4a",
    ambientIntensity: 0.42,
    rainIntensity: 0.95,
  },
  eclipse: {
    skyTop: "#1a0b1d",
    skyHorizon: "#6d1d3c",
    skyBottom: "#0e0610",
    fogColor: "#2a1126",
    fogDensity: 0.0052,
    dirColor: "#ff5578",
    dirIntensity: 1.22,
    hemiSky: "#99284f",
    hemiGround: "#1c0e1e",
    ambientColor: "#46182c",
    ambientIntensity: 0.46,
  },
};

const MAX_DT = 0.05;
const BASE_FOV = 58;
const CAMERA_EXIT_BLEND_SEC = 0.45;
const WATCHDOG_MIN_SECONDS = 6.0;
const WATCHDOG_MIN_FRAMES = 180;
const SCAN_MAX_RADIUS = 260;
const LANDMARK_PROXIMITY_METERS = 34;
const LANDMARK_PROXIMITY_SQ = LANDMARK_PROXIMITY_METERS * LANDMARK_PROXIMITY_METERS;

function openSafeExternalUrl(url) {
  if (typeof window === "undefined" || typeof url !== "string") return false;
  if (!/^https?:\/\//i.test(url)) return false;
  window.open(url, "_blank", "noopener,noreferrer");
  return true;
}

function isEditableElement(el) {
  if (!el || typeof el !== "object") return false;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (el.isContentEditable) return true;
  return false;
}

function isCommandDeckOpen() {
  if (typeof document === "undefined") return false;
  const deck = document.getElementById("command-deck");
  if (!deck) return false;
  return !deck.hidden || deck.classList.contains("is-open");
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t) {
  const inv = 1 - clamp(t, 0, 1);
  return 1 - inv * inv * inv;
}

function getDprCapForTier(tier) {
  if (tier === "low") return 1.0;
  if (tier === "medium") return 1.5;
  return 2.0;
}

function computeBaseFov(aspect) {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9;
  return a < 1.0 ? clamp(BASE_FOV + (1 - a) * 28, BASE_FOV, 72) : BASE_FOV;
}

function isMobileDevice() {
  if (typeof window === "undefined") return false;
  const minDim = Math.min(window.innerWidth || 1280, window.innerHeight || 720);
  if (minDim > 768) return false;
  const coarse =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  const uaMobile =
    typeof navigator !== "undefined" &&
    /Mobi|Android|iPhone/i.test(navigator.userAgent || "");
  return Boolean(coarse || uaMobile);
}

function isQualityLockedHigh() {
  if (typeof navigator !== "undefined" && navigator.webdriver === true) {
    return true;
  }
  if (typeof document !== "undefined" && document.documentElement?.dataset?.quality === "high") {
    return true;
  }
  return false;
}

export class WorldEngine {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {string} [initialMode='voltage']
   * @param {{ onDriveTelemetry?: (telemetry: import('./contracts.js').DriveTelemetry) => void }} [options={}]
   */
  constructor(canvas, initialMode = "voltage", options = {}) {
    if (!canvas) {
      throw new Error("WorldEngine requires a valid HTMLCanvasElement.");
    }

    this.canvas = canvas;
    this.options = options || {};
    this.onDriveTelemetry =
      typeof this.options.onDriveTelemetry === "function"
        ? this.options.onDriveTelemetry
        : null;
    this.onGatePass =
      typeof this.options.onGatePass === "function"
        ? this.options.onGatePass
        : null;

    this.disposed = false;
    this.driveActive = false;
    this.qualityLockedHigh = isQualityLockedHigh();
    this.qualityTier = !this.qualityLockedHigh && isMobileDevice() ? "medium" : "high";

    const initialPreset = getModePreset(initialMode);
    this.mode = initialPreset.id;
    this.activePreset = initialPreset;

    this.width = Math.max(1, window.innerWidth || canvas.clientWidth || 1280);
    this.height = Math.max(1, window.innerHeight || canvas.clientHeight || 720);
    this.dpr = Math.min(window.devicePixelRatio || 1, getDprCapForTier(this.qualityTier));
    this.baseFov = computeBaseFov(this.width / Math.max(1, this.height));

    // 1. WebGL2 Three.js Renderer (single-pass ACES Filmic + sRGB handled by OutputPass)
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: "high-performance",
    });

    if (!this.renderer.capabilities?.isWebGL2) {
      this.renderer.dispose();
      throw new Error("WebGL2 is required for WorldEngine.");
    }

    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.width, this.height, false);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;

    // 2. Scene, HDR PMREM Environment IBL, FogExp2, PerspectiveCamera & 3-Point Atmospheric Lighting
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(initialPreset.fogColor);
    this.fog = new THREE.FogExp2(initialPreset.fogColor, initialPreset.fogDensity);
    this.scene.fog = this.fog;

    this.envSystem = createEnvironmentSystem(THREE, this.renderer);
    this.envSystem.applyMode(this.scene, initialPreset.id, initialPreset.envIntensity);

    this.camera = new THREE.PerspectiveCamera(
      this.baseFov,
      this.width / Math.max(1, this.height),
      0.25,
      650
    );

    this.ambientLight = new THREE.AmbientLight(
      initialPreset.ambientColor,
      initialPreset.ambientIntensity
    );
    this.hemiLight = new THREE.HemisphereLight(
      initialPreset.hemiSky,
      initialPreset.hemiGround,
      initialPreset.hemiIntensity
    );
    this.dirLight = new THREE.DirectionalLight(
      initialPreset.dirColor,
      initialPreset.dirIntensity
    );
    this.dirLight.position.set(48, 62, -75);

    this.scene.add(this.ambientLight, this.hemiLight, this.dirLight);

    // 3. Shared GPU Uniforms initialized to initialMode
    this.sharedUniforms = createSharedUniforms();
    this._applySharedPresetImmediate(initialPreset);

    // 4. Wave 1 3D Subsystems
    this.texturePack = createTexturePack(THREE);
    this.city = createCity(THREE, this.texturePack, this.sharedUniforms);
    this.roadReflector = createRoadReflector(THREE, this.texturePack, this.sharedUniforms, {
      qualityScale: this.qualityTier === "medium" ? 0.38 : 0.5,
    });
    this.playerCar = createPlayerCar(THREE, this.sharedUniforms);
    this.driveController = new DriveController({
      car: this.playerCar,
      colliders: this.city.colliders,
      districts: this.city.districts,
      camera: this.camera,
      domElement: this.canvas,
    });
    this.traffic = createTrafficAndSpinners(THREE, this.sharedUniforms);
    this.weather = createWeatherAndSky(THREE, this.sharedUniforms);
    this.spectacle = createCitySpectacle(THREE, this.sharedUniforms);
    this.carFx = createCarEffects(THREE, this.sharedUniforms);
    this.speedGates = createSpeedGates(THREE, this.sharedUniforms);
    this.streetLife = createStreetLife(THREE, this.sharedUniforms);
    this.rival = createCyberRival(THREE, this.sharedUniforms);

    this.scene.add(
      this.weather.group,
      this.roadReflector.group,
      this.city.group,
      this.streetLife.group,
      this.spectacle.group,
      this.speedGates.group,
      this.rival.group,
      this.playerCar.group,
      this.carFx.group,
      this.traffic.group
    );

    // Tactical EMP / LiDAR scan pulse state
    this._empPulse = {
      active: false,
      elapsedMs: 0,
      durationMs: 900,
      cooldownUntil: 0,
    };

    // Atmosphere Director & Freeze-Frame Photo Studio state
    this._atmosphereOverride = { skyMood: "default", rainOverride: null };
    this._effectivePreset = { ...initialPreset };
    this.photoActive = false;
    this._photoOrbit = { yaw: 0.65, pitch: 0.24, dist: 7.2, fov: 54, rollDeg: 0 };
    this._photoDrag = { active: false, lastX: 0, lastY: 0 };

    this.postPipeline = createPostPipeline(
      THREE,
      this.renderer,
      this.scene,
      this.camera,
      this.sharedUniforms
    );
    this.postPipeline.setQuality(this.qualityTier);
    this.postPipeline.setSize(this.width, this.height, this.dpr);

    // 5. Scroll-Choreographed Curved Boulevard Tour Camera Splines
    //    Scroll 0.0 (#home): dramatic low-mid hero framing behind/offset from cyber-coupe
    //    Scroll ~0.45 (#projects): glides cleanly along S-curve under gantries, viaducts & skybridge
    //    Scroll 1.0 (#about): emerges past z=-42 skybridge into open vista of the 140m northern broadcast spire
    this._tourPosCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(getBoulevardCenterX(51.5) - 2.6, 3.4, 51.5),
        new THREE.Vector3(getBoulevardCenterX(24.0) - 3.6, 3.9, 24.0),
        new THREE.Vector3(getBoulevardCenterX(-4.0) - 4.4, 4.1, -4.0),
        new THREE.Vector3(getBoulevardCenterX(-32.0) - 4.6, 4.5, -32.0),
        new THREE.Vector3(getBoulevardCenterX(-62.0) - 3.2, 6.4, -62.0),
      ],
      false,
      "catmullrom",
      0.45
    );

    this._tourLookCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(getBoulevardCenterX(-22.0) + 2.8, 4.4, -22.0),
        new THREE.Vector3(getBoulevardCenterX(-24.0) + 3.8, 5.2, -24.0),
        new THREE.Vector3(getBoulevardCenterX(-28.0) + 8.5, 6.8, -28.0),
        new THREE.Vector3(getBoulevardCenterX(-78.0) + 4.5, 7.6, -78.0),
        new THREE.Vector3(3.5, 16.5, -146.5),
      ],
      false,
      "catmullrom",
      0.45
    );

    // Scratch vectors, colors & billboard raycaster for zero per-frame GC allocation
    this._tmpTourPos = new THREE.Vector3();
    this._tmpTourLook = new THREE.Vector3();
    this._tmpForward = new THREE.Vector3();
    this._tmpCamBlendPos = new THREE.Vector3();
    this._tmpCamBlendLook = new THREE.Vector3();
    this._tmpColorA = new THREE.Color();
    this._tmpColorB = new THREE.Color();
    this._raycaster = new THREE.Raycaster();
    this._rayNdc = new THREE.Vector2();
    this._hoveredBillboard = null;
    this._lastRaycastMs = 0;
    this._nearbyLandmarkBuf = {
      id: "",
      name: "",
      url: "",
      linkText: "",
      color: "",
      distance: 0,
    };

    // Smooth camera exit blend (Free Drive -> Scroll Tour)
    this._exitBlendElapsed = CAMERA_EXIT_BLEND_SEC;
    this._exitFromPos = new THREE.Vector3();
    this._exitFromLook = new THREE.Vector3();
    this._exitFromFov = BASE_FOV;

    // Interactive pointer & scroll state
    this.pointerX = 0;
    this.pointerY = 0;
    this.targetPointerX = 0;
    this.targetPointerY = 0;
    this.scrollRatio = this._readScrollRatio();
    this.smoothedScroll = this.scrollRatio;

    // 3D Mode Transition & Spherical Lidar Scan-Wave State
    this._tx = {
      active: false,
      elapsedMs: 0,
      durationMs: 780,
      fromPreset: initialPreset,
      toPreset: initialPreset,
      envSwapped: true,
      startEnvIntensity: Number.isFinite(initialPreset.envIntensity) ? initialPreset.envIntensity : 1.0,
      startFogColor: new THREE.Color(initialPreset.fogColor),
      startFogDensity: initialPreset.fogDensity,
      startAmbientColor: new THREE.Color(initialPreset.ambientColor),
      startAmbientIntensity: initialPreset.ambientIntensity,
      startHemiSky: new THREE.Color(initialPreset.hemiSky),
      startHemiGround: new THREE.Color(initialPreset.hemiGround),
      startHemiIntensity: initialPreset.hemiIntensity,
      startDirColor: new THREE.Color(initialPreset.dirColor),
      startDirIntensity: initialPreset.dirIntensity,
      startWireframeMix: initialPreset.wireframeMix,
      startIridescentMix: initialPreset.iridescentMix,
      startWetness: initialPreset.wetness,
      startAccentPrimary: new THREE.Color(initialPreset.accentPrimary),
      startAccentSecondary: new THREE.Color(initialPreset.accentSecondary),
      targetFogColor: new THREE.Color(initialPreset.fogColor),
      targetAmbientColor: new THREE.Color(initialPreset.ambientColor),
      targetHemiSky: new THREE.Color(initialPreset.hemiSky),
      targetHemiGround: new THREE.Color(initialPreset.hemiGround),
      targetDirColor: new THREE.Color(initialPreset.dirColor),
      targetAccentPrimary: new THREE.Color(initialPreset.accentPrimary),
      targetAccentSecondary: new THREE.Color(initialPreset.accentSecondary),
    };

    // Frame timing, reduced-motion, visibility & FPS watchdog state
    this.reducedMotionQuery =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    this.reducedMotion = Boolean(this.reducedMotionQuery?.matches);
    this.isHidden = typeof document !== "undefined" ? Boolean(document.hidden) : false;

    this.rafId = null;
    this._staticRafId = null;
    this.lastTimestamp = 0;
    this.elapsed = 0;
    this.fps = 60;
    this._watchdogElapsed = 0;
    this._watchdogFrames = 0;
    this._watchdogFpsAvg = 60;

    // Pre-allocated enriched telemetry payload forwarded to DriveHud & CyberAudioEngine
    this._hudTelemetry = {
      active: false,
      mode: this.mode,
      speedKmh: 0,
      rpmNorm: 0.18,
      gear: 1,
      boost: 1,
      boosting: false,
      drifting: false,
      braking: false,
      x: WORLD.CAR_SPAWN.x,
      z: WORLD.CAR_SPAWN.z,
      heading: WORLD.CAR_SPAWN.heading,
      cameraMode: this.driveController.cameraMode,
      circuit: this.speedGates.getState(),
      rival: this.rival.getState(),
      district: this.city.districts[1] || WORLD.DISTRICTS[0],
      weatherLabel: `FREE DRIVE // ${initialPreset.weatherLabel}`,
      cityHalfSize: WORLD.CITY_HALF_SIZE,
      roads: {
        verticalXs: WORLD.VERTICAL_ROADS,
        horizontalZs: WORLD.HORIZONTAL_ROADS,
      },
      landmarks: this.city.landmarks,
      waterfallZone: this.city.waterfallZone,
      traffic: this.traffic.getTrafficPositions(),
      nearbyLandmark: null,
    };

    this._bindEvents();

    // Position initial hero camera and settle subsystems cleanly to initialMode for crisp frame 0
    this._updateTourCamera(0, true);
    this._snapSubsystemsToPreset(initialPreset);
    this._stepAndRender(0);
    this._syncLoop();
  }

  // ==========================================================================
  // PUBLIC API
  // ==========================================================================

  /**
   * Immediately sets the active 3D world mode without a scan-wave sweep.
   *
   * @param {string} modeId
   */
  setMode(modeId) {
    if (this.disposed) return;
    const preset = getModePreset(modeId);
    this.mode = preset.id;
    this.activePreset = preset;

    this._tx.active = false;
    this._tx.fromPreset = preset;
    this._tx.toPreset = preset;

    this._applyLightingAndFogImmediate(preset);
    this._applySharedPresetImmediate(preset);
    this.envSystem?.applyMode(this.scene, preset.id, preset.envIntensity);
    this.sharedUniforms.uScanActive.value = 0;
    this.sharedUniforms.uScanRadius.value = 0;
    this.sharedUniforms.uTransition.value = 1;

    this._snapSubsystemsToPreset(preset);

    if (!this._shouldAnimate()) {
      this._scheduleStaticRender();
    }
  }

  /**
   * Launches a true 3D spherical lidar scan-wave transition between world modes,
   * sweeping `uScanRadius` from 0 to 260m while smoothly lerping atmosphere, lighting,
   * wireframe/iridescent mixes, and bloom/optic post pulses.
   *
   * @param {string} fromMode
   * @param {string} toMode
   * @param {number} [durationMs=780]
   */
  startTransition(fromMode, toMode, durationMs = 780) {
    if (this.disposed) return;
    const targetPreset = getModePreset(toMode);
    const sourcePreset = getModePreset(fromMode || this.mode);

    if (this.reducedMotion && !this.driveActive) {
      this.setMode(targetPreset.id);
      return;
    }

    const tx = this._tx;
    tx.active = true;
    tx.elapsedMs = 0;
    tx.durationMs = Math.max(180, Number.isFinite(durationMs) ? durationMs : 780);
    tx.fromPreset = sourcePreset;
    tx.toPreset = targetPreset;
    tx.envSwapped = false;
    tx.startEnvIntensity = Number.isFinite(this.scene.environmentIntensity)
      ? this.scene.environmentIntensity
      : Number.isFinite(sourcePreset.envIntensity)
        ? sourcePreset.envIntensity
        : 1.0;

    // Snapshot current live values so rapid mid-transition switches never pop
    tx.startFogColor.copy(this.fog.color);
    tx.startFogDensity = this.fog.density;
    tx.startAmbientColor.copy(this.ambientLight.color);
    tx.startAmbientIntensity = this.ambientLight.intensity;
    tx.startHemiSky.copy(this.hemiLight.color);
    tx.startHemiGround.copy(this.hemiLight.groundColor);
    tx.startHemiIntensity = this.hemiLight.intensity;
    tx.startDirColor.copy(this.dirLight.color);
    tx.startDirIntensity = this.dirLight.intensity;
    tx.startWireframeMix = this.sharedUniforms.uWireframeMix.value;
    tx.startIridescentMix = this.sharedUniforms.uIridescentMix.value;
    tx.startWetness = this.sharedUniforms.uWetness.value;
    tx.startAccentPrimary.copy(this.sharedUniforms.uAccentPrimary.value);
    tx.startAccentSecondary.copy(this.sharedUniforms.uAccentSecondary.value);

    tx.targetFogColor.set(targetPreset.fogColor);
    tx.targetAmbientColor.set(targetPreset.ambientColor);
    tx.targetHemiSky.set(targetPreset.hemiSky);
    tx.targetHemiGround.set(targetPreset.hemiGround);
    tx.targetDirColor.set(targetPreset.dirColor);
    tx.targetAccentPrimary.set(targetPreset.accentPrimary);
    tx.targetAccentSecondary.set(targetPreset.accentSecondary);

    this.mode = targetPreset.id;
    this.activePreset = targetPreset;

    this.sharedUniforms.uPrevModeIndex.value = sourcePreset.index;
    this.sharedUniforms.uModeIndex.value = targetPreset.index;
    this.sharedUniforms.uTransition.value = 0;

    // Anchor expanding spherical lidar wave at player car or camera boulevard focus
    if (this.driveActive || this.smoothedScroll < 0.22) {
      this.sharedUniforms.uScanOrigin.value.set(
        this.driveController.x,
        this.driveController.y + 1.1,
        this.driveController.z
      );
    } else {
      this.camera.getWorldDirection(this._tmpForward);
      this.sharedUniforms.uScanOrigin.value
        .copy(this.camera.position)
        .addScaledVector(this._tmpForward, 18);
      this.sharedUniforms.uScanOrigin.value.y = Math.max(1.2, this.sharedUniforms.uScanOrigin.value.y * 0.45);
    }

    this.sharedUniforms.uScanRadius.value = 0;
    this.sharedUniforms.uScanActive.value = 0.05;

    this._syncLoop();
  }

  /**
   * Compatibility alias for `ThemeController` / fallback interfaces.
   *
   * @param {string} nextMode
   * @param {number} [durationMs=780]
   */
  transitionTo(nextMode, durationMs = 780) {
    this.startTransition(this.mode, nextMode, durationMs);
  }

  /**
   * Toggles between the scroll-choreographed boulevard camera tour and interactive
   * Free Drive cyber-coupe gameplay, blending camera pose smoothly (~0.45s).
   *
   * @param {boolean} active
   * @returns {boolean}
   */
  setDriveMode(active) {
    if (this.disposed) return false;
    const next = Boolean(active);
    if (next === this.driveActive) return this.driveActive;

    this.driveActive = next;

    if (next) {
      this._exitBlendElapsed = CAMERA_EXIT_BLEND_SEC;
      this.driveController.setActive(true);
      this._hudTelemetry.active = true;
      this._hudTelemetry.mode = this.mode;
      this._hudTelemetry.weatherLabel = `FREE DRIVE // ${this.activePreset.weatherLabel}`;
      this._hudTelemetry.traffic = this.traffic.getTrafficPositions();
      this._hudTelemetry.nearbyLandmark = this._updateNearbyLandmark(
        this.driveController.x,
        this.driveController.z
      );
      this.onDriveTelemetry?.(this._hudTelemetry);
      this._syncLoop();
    } else {
      // Capture current chase-camera pose & look target for silky 0.45s blend back to boulevard tour
      this._exitFromPos.copy(this.camera.position);
      this.camera.getWorldDirection(this._tmpForward);
      this._exitFromLook.copy(this.camera.position).addScaledVector(this._tmpForward, 24);
      this._exitFromFov = this.camera.fov;
      this._exitBlendElapsed = 0;

      this.sharedUniforms.uBoostIntensity.value = 0;
      this._hudTelemetry.nearbyLandmark = null;
      this.driveController.setActive(false);

      this.scrollRatio = this._readScrollRatio();
      this.smoothedScroll = this.scrollRatio;

      if (!this._shouldAnimate()) {
        this._exitBlendElapsed = CAMERA_EXIT_BLEND_SEC;
        this._scheduleStaticRender();
      } else {
        this._syncLoop();
      }
    }

    return this.driveActive;
  }

  /**
   * Forwards mobile/touch driving button presses into `DriveController`.
   *
   * @param {'throttle'|'brake'|'left'|'right'|'drift'|'boost'} control
   * @param {boolean} pressed
   */
  setTouchControl(control, pressed) {
    if (this.disposed) return;
    this.driveController.setTouchInput(control, pressed);
  }

  /**
   * Resets the cyber-coupe cleanly back to `WORLD.CAR_SPAWN` on the main boulevard.
   */
  respawnCar() {
    if (this.disposed) return;
    this.driveController.respawn();
    this.carFx?.reset?.();
    if (!this._shouldAnimate()) {
      this._scheduleStaticRender();
    }
  }

  /**
   * Cycles Free Drive camera view (`chase` -> `bumper` -> `orbit`).
   *
   * @returns {'chase'|'bumper'|'orbit'}
   */
  cycleCameraMode() {
    if (this.disposed) return "chase";
    return this.driveController.cycleCameraMode();
  }

  /**
   * Returns active Free Drive camera mode.
   *
   * @returns {'chase'|'bumper'|'orbit'}
   */
  getCameraMode() {
    return this.driveController.cameraMode;
  }

  /**
   * Triggers futuristic high-beam headlight flash linked to cyber-coupe horn (`H`).
   */
  triggerHorn() {
    if (this.disposed) return false;
    this.carFx?.triggerHornFlash?.();
    return true;
  }

  /**
   * Teleports player car cleanly to `(x, z)` with `heading` and collapses FX trails.
   *
   * @param {number} x
   * @param {number} z
   * @param {number} [heading=0]
   */
  teleportCar(x, z, heading = 0) {
    if (this.disposed) return;
    this.driveController.teleportTo(x, z, heading);
    this.carFx?.reset?.();
    if (!this._shouldAnimate()) {
      this._scheduleStaticRender();
    }
  }

  /**
   * Toggles Blade Runner Spinner VTOL Flight Mode (`T`).
   */
  toggleFlightMode() {
    if (this.disposed) return false;
    return this.driveController.toggleFlightMode();
  }

  setFlightMode(active) {
    if (this.disposed) return false;
    return this.driveController.setFlightMode(active);
  }

  isFlightActive() {
    return Boolean(this.driveController.flightActive);
  }

  toggleAutoDrive() {
    if (this.disposed) return false;
    return this.driveController.toggleAutoDrive();
  }

  setAutoDrive(active) {
    if (this.disposed) return false;
    return this.driveController.setAutoDrive(active);
  }

  isAutoDriveActive() {
    return Boolean(this.driveController.autoDrive);
  }

  triggerEmpPulse() {
    if (this.disposed) return false;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (now < this._empPulse.cooldownUntil) return false;

    this._empPulse.active = true;
    this._empPulse.elapsedMs = 0;
    this._empPulse.cooldownUntil = now + 1100;

    if (!this._tx.active) {
      this.sharedUniforms.uScanOrigin.value.set(
        this.driveController.x,
        this.driveController.y + 1.0,
        this.driveController.z
      );
      this.sharedUniforms.uScanRadius.value = 0;
      this.sharedUniforms.uScanActive.value = 0.05;
    }

    this.driveController.addCameraShake(0.14);
    if (this.driveActive) {
      this.driveController.addBoost(0.25);
    }
    this._syncLoop();
    return true;
  }

  toggleRival() {
    if (this.disposed) return false;
    return this.rival.toggle({
      x: this.driveController.x,
      z: this.driveController.z,
      heading: this.driveController.heading,
    });
  }

  setRivalActive(active) {
    if (this.disposed) return false;
    return this.rival.setActive(active, {
      x: this.driveController.x,
      z: this.driveController.z,
      heading: this.driveController.heading,
    });
  }

  isRivalActive() {
    return Boolean(this.rival?.isActive());
  }

  setCarLivery(liveryId) {
    if (this.disposed) return false;
    return this.playerCar.setLivery(liveryId);
  }

  setCarUnderglow(hexOrNull) {
    if (this.disposed) return;
    this.playerCar.setUnderglowColor(hexOrNull);
    this.carFx.setCustomTrailColor(hexOrNull);
  }

  setCarPlate(text) {
    if (this.disposed) return "AMU-26";
    return this.playerCar.setLicensePlate(text);
  }

  setAtmosphereOverride({ skyMood, rainOverride } = {}) {
    if (this.disposed) return;
    if (skyMood !== undefined) {
      this._atmosphereOverride.skyMood = skyMood || "default";
    }
    if (rainOverride !== undefined) {
      this._atmosphereOverride.rainOverride =
        rainOverride === null || !Number.isFinite(rainOverride)
          ? null
          : clamp(rainOverride, 0, 1);
    }
    const eff = this._computeEffectivePreset(this.activePreset);
    if (!this._tx.active) {
      this._applyLightingAndFogImmediate(eff);
    }
  }

  setPhotoMode(active) {
    if (this.disposed) return false;
    const next = Boolean(active);
    if (next === this.photoActive) return this.photoActive;
    this.photoActive = next;
    if (next) {
      this._photoOrbit.yaw = this.driveController.heading + 0.65;
      this._photoOrbit.pitch = 0.22;
      this._photoOrbit.dist = 7.4;
      this._photoOrbit.fov = 54;
      this._photoOrbit.rollDeg = 0;
    } else {
      this._photoDrag.active = false;
      this.camera.fov = this.baseFov;
      this.camera.updateProjectionMatrix();
    }
    this._syncLoop();
    return this.photoActive;
  }

  setPhotoParams({ fov, rollDeg } = {}) {
    if (Number.isFinite(fov)) this._photoOrbit.fov = clamp(fov, 35, 85);
    if (Number.isFinite(rollDeg)) this._photoOrbit.rollDeg = clamp(rollDeg, -15, 15);
    if (this.photoActive) {
      this._updatePhotoCamera();
      this.postPipeline.render();
    }
  }

  capturePhotoDataUrl() {
    if (this.disposed) return "";
    if (this.photoActive) {
      this._updatePhotoCamera();
    }
    this.postPipeline.render();
    return this.canvas.toDataURL("image/png");
  }

  _computeEffectivePreset(basePreset) {
    const mood = this._atmosphereOverride.skyMood;
    const override = mood && mood !== "default" ? SKY_MOOD_OVERRIDES[mood] : null;
    const eff = this._effectivePreset;
    Object.assign(eff, basePreset);
    if (override) {
      Object.assign(eff, override);
    }
    if (this._atmosphereOverride.rainOverride !== null) {
      eff.rainIntensity = this._atmosphereOverride.rainOverride;
    }
    return eff;
  }

  _updatePhotoCamera() {
    const o = this._photoOrbit;
    const tx = this.driveController.x;
    const ty = this.driveController.y + 0.95;
    const tz = this.driveController.z;
    const cp = Math.cos(o.pitch);
    const sp = Math.sin(o.pitch);
    this.camera.position.set(
      tx + Math.sin(o.yaw) * cp * o.dist,
      Math.max(0.55, ty + sp * o.dist),
      tz + Math.cos(o.yaw) * cp * o.dist
    );
    this.camera.lookAt(tx, ty, tz);
    if (Math.abs(o.rollDeg) > 0.05) {
      this.camera.rotation.z += (o.rollDeg * Math.PI) / 180;
    }
    if (Math.abs(this.camera.fov - o.fov) > 0.05) {
      this.camera.fov = o.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /**
   * Returns lightweight runtime diagnostics & live vehicle state for HUD and verification.
   */
  getTelemetry() {
    return {
      fps: Math.round(this.fps),
      pointerX: this.pointerX,
      pointerY: this.pointerY,
      backend: "THREE_WEBGL2",
      qualityTier: this.qualityTier,
      driveActive: this.driveActive,
      flightActive: Boolean(this.driveController.flightActive),
      autoDrive: Boolean(this.driveController.autoDrive),
      rivalActive: this.isRivalActive(),
      rivalGap: this.rival ? this.rival.getState().gapMeters : 0,
      altitude: Number(Math.max(0, this.driveController.y - WORLD.CAR_SPAWN.y).toFixed(1)),
      photoActive: this.photoActive,
      speedKmh: Math.round(this._hudTelemetry.speedKmh || 0),
      district: this._hudTelemetry.district?.name || "SHUTO-09 NEON BOULEVARD",
      carX: Number((this._hudTelemetry.x ?? WORLD.CAR_SPAWN.x).toFixed(2)),
      carZ: Number((this._hudTelemetry.z ?? WORLD.CAR_SPAWN.z).toFixed(2)),
    };
  }

  /**
   * Resizes renderer, camera, post-processing composer, and road reflector cleanly.
   */
  resize() {
    if (this.disposed) return;
    this.width = Math.max(1, window.innerWidth || this.canvas.clientWidth || 1280);
    this.height = Math.max(1, window.innerHeight || this.canvas.clientHeight || 720);
    this.dpr = Math.min(window.devicePixelRatio || 1, getDprCapForTier(this.qualityTier));

    this.camera.aspect = this.width / Math.max(1, this.height);
    this.baseFov = computeBaseFov(this.camera.aspect);
    if (!this.driveActive) {
      this.camera.fov = this.baseFov;
    }
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.width, this.height, false);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;

    this.postPipeline.setSize(this.width, this.height, this.dpr);
    this.roadReflector.setQuality(this.qualityTier);

    if (!this._shouldAnimate()) {
      this._scheduleStaticRender();
    }
  }

  /**
   * Frees all Three.js GPU resources, geometries, materials, textures, and DOM listeners.
   */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this._staticRafId !== null) {
      window.cancelAnimationFrame(this._staticRafId);
      this._staticRafId = null;
    }

    this._setHoveredBillboard(null);
    this._unbindEvents();

    this.driveController?.dispose?.();
    this.postPipeline?.dispose?.();
    this.rival?.dispose?.();
    this.speedGates?.dispose?.();
    this.carFx?.dispose?.();
    this.spectacle?.dispose?.();
    this.streetLife?.dispose?.();
    this.weather?.dispose?.();
    this.traffic?.dispose?.();
    this.playerCar?.dispose?.();
    this.roadReflector?.dispose?.();
    this.city?.dispose?.();
    this.texturePack?.dispose?.();
    this.envSystem?.dispose?.();
    this.renderer?.dispose?.();
  }

  destroy() {
    this.dispose();
  }

  // ==========================================================================
  // INTERNAL LIFECYCLE, CAMERA, TRANSITIONS & QUALITY WATCHDOG
  // ==========================================================================

  _bindEvents() {
    this._onResize = () => this.resize();
    this._onVisibility = () => {
      this.isHidden = Boolean(document.hidden);
      if (!this.isHidden) {
        this.lastTimestamp = 0;
      }
      this._syncLoop();
    };
    this._onMotionChange = (ev) => {
      this.reducedMotion = Boolean(ev.matches);
      if (this.reducedMotion && !this.driveActive) {
        this._tx.active = false;
        this.setMode(this.mode);
      }
      this._syncLoop();
    };
    this._onPointerMove = (ev) => {
      if (this.width <= 0 || this.height <= 0) return;
      this.targetPointerX = clamp((ev.clientX / this.width) * 2 - 1, -1, 1);
      this.targetPointerY = clamp((ev.clientY / this.height) * 2 - 1, -1, 1);
    };
    this._onPointerLeave = () => {
      this.targetPointerX = 0;
      this.targetPointerY = 0;
      this._setHoveredBillboard(null);
    };
    this._onCanvasPointerMove = (ev) => {
      if (this.disposed) return;
      if (this.photoActive && this._photoDrag.active) {
        const dx = ev.clientX - this._photoDrag.lastX;
        const dy = ev.clientY - this._photoDrag.lastY;
        this._photoDrag.lastX = ev.clientX;
        this._photoDrag.lastY = ev.clientY;
        this._photoOrbit.yaw -= dx * 0.008;
        this._photoOrbit.pitch = clamp(this._photoOrbit.pitch + dy * 0.006, 0.04, 1.15);
        return;
      }
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      if (now - this._lastRaycastMs < 32) return;
      this._lastRaycastMs = now;
      const hit = this._raycastBillboards(ev.clientX, ev.clientY);
      this._setHoveredBillboard(hit);
    };
    this._onCanvasPointerDown = (ev) => {
      if (!this.photoActive) return;
      this._photoDrag.active = true;
      this._photoDrag.lastX = ev.clientX;
      this._photoDrag.lastY = ev.clientY;
    };
    this._onCanvasPointerUp = () => {
      this._photoDrag.active = false;
    };
    this._onCanvasWheel = (ev) => {
      if (!this.photoActive) return;
      ev.preventDefault();
      this._photoOrbit.dist = clamp(this._photoOrbit.dist + ev.deltaY * 0.012, 3.2, 22.0);
    };
    this._onCanvasPointerLeave = () => {
      this._setHoveredBillboard(null);
    };
    this._onCanvasClick = (ev) => {
      if (this.disposed) return;
      const hit = this._raycastBillboards(ev.clientX, ev.clientY);
      const url = hit?.userData?.url;
      if (url) {
        openSafeExternalUrl(url);
      }
    };
    this._onKeyDown = (ev) => {
      if (this.disposed || !this.driveActive) return;
      if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat) return;
      if (ev.code !== "KeyF" && ev.key !== "f" && ev.key !== "F") return;
      if (isEditableElement(document.activeElement) || isCommandDeckOpen()) return;
      const url = this._hudTelemetry.nearbyLandmark?.url;
      if (url) {
        ev.preventDefault();
        openSafeExternalUrl(url);
      }
    };
    this._onScroll = () => {
      this.scrollRatio = this._readScrollRatio();
      if (!this._shouldAnimate()) {
        this.smoothedScroll = this.scrollRatio;
        this._scheduleStaticRender();
      }
    };
    this._onContextLost = (ev) => {
      ev.preventDefault();
      if (this.rafId !== null) {
        window.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    };
    this._onContextRestored = () => {
      this.lastTimestamp = 0;
      this._syncLoop();
    };

    window.addEventListener("resize", this._onResize, { passive: true });
    document.addEventListener("visibilitychange", this._onVisibility);
    this.reducedMotionQuery?.addEventListener?.("change", this._onMotionChange);
    window.addEventListener("pointermove", this._onPointerMove, { passive: true });
    document.addEventListener("pointerleave", this._onPointerLeave, { passive: true });
    window.addEventListener("scroll", this._onScroll, { passive: true });
    window.addEventListener("keydown", this._onKeyDown);
    this.canvas.addEventListener("pointermove", this._onCanvasPointerMove, { passive: true });
    this.canvas.addEventListener("pointerdown", this._onCanvasPointerDown, { passive: true });
    window.addEventListener("pointerup", this._onCanvasPointerUp, { passive: true });
    this.canvas.addEventListener("wheel", this._onCanvasWheel, { passive: false });
    this.canvas.addEventListener("pointerleave", this._onCanvasPointerLeave, { passive: true });
    this.canvas.addEventListener("click", this._onCanvasClick);
    this.canvas.addEventListener("webglcontextlost", this._onContextLost, false);
    this.canvas.addEventListener("webglcontextrestored", this._onContextRestored, false);
  }

  _unbindEvents() {
    window.removeEventListener("resize", this._onResize);
    document.removeEventListener("visibilitychange", this._onVisibility);
    this.reducedMotionQuery?.removeEventListener?.("change", this._onMotionChange);
    window.removeEventListener("pointermove", this._onPointerMove);
    document.removeEventListener("pointerleave", this._onPointerLeave);
    window.removeEventListener("scroll", this._onScroll);
    window.removeEventListener("keydown", this._onKeyDown);
    this.canvas.removeEventListener("pointermove", this._onCanvasPointerMove);
    this.canvas.removeEventListener("pointerdown", this._onCanvasPointerDown);
    window.removeEventListener("pointerup", this._onCanvasPointerUp);
    this.canvas.removeEventListener("wheel", this._onCanvasWheel);
    this.canvas.removeEventListener("pointerleave", this._onCanvasPointerLeave);
    this.canvas.removeEventListener("click", this._onCanvasClick);
    this.canvas.removeEventListener("webglcontextlost", this._onContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this._onContextRestored);
  }

  _raycastBillboards(clientX, clientY) {
    const meshes = this.city?.billboardMeshes;
    if (!Array.isArray(meshes) || meshes.length === 0) return null;
    const rect = this.canvas.getBoundingClientRect();
    const w = rect.width > 0 ? rect.width : this.width;
    const h = rect.height > 0 ? rect.height : this.height;
    if (w <= 0 || h <= 0) return null;

    this._rayNdc.x = ((clientX - rect.left) / w) * 2 - 1;
    this._rayNdc.y = -((clientY - rect.top) / h) * 2 + 1;
    this._raycaster.setFromCamera(this._rayNdc, this.camera);
    const hits = this._raycaster.intersectObjects(meshes, false);
    return hits.length > 0 ? hits[0].object : null;
  }

  _setHoveredBillboard(mesh) {
    const next = mesh || null;
    if (next === this._hoveredBillboard) return;
    if (this._hoveredBillboard?.userData) {
      this._hoveredBillboard.userData.hovered = false;
    }
    this._hoveredBillboard = next;
    if (this._hoveredBillboard?.userData) {
      this._hoveredBillboard.userData.hovered = true;
    }
    if (this.canvas) {
      this.canvas.style.cursor = this._hoveredBillboard ? "pointer" : "";
    }
  }

  _updateNearbyLandmark(carX, carZ) {
    const landmarks = this.city?.landmarks;
    if (!Array.isArray(landmarks) || landmarks.length === 0) return null;

    let closest = null;
    let bestDistSq = LANDMARK_PROXIMITY_SQ;

    for (let i = 0; i < landmarks.length; i += 1) {
      const lm = landmarks[i];
      if (!lm || !Number.isFinite(lm.x) || !Number.isFinite(lm.z)) continue;
      const dx = lm.x - carX;
      const dz = lm.z - carZ;
      const dSq = dx * dx + dz * dz;
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        closest = lm;
      }
    }

    if (!closest) return null;

    const buf = this._nearbyLandmarkBuf;
    buf.id = closest.id || "";
    buf.name = closest.name || closest.title || "";
    buf.url = closest.url || "";
    buf.linkText = closest.linkText || "Code";
    buf.color = closest.color || "#fcee09";
    buf.distance = Math.sqrt(bestDistSq);
    return buf;
  }

  _readScrollRatio() {
    if (typeof window === "undefined" || typeof document === "undefined") return 0;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    return clamp((window.scrollY || 0) / maxScroll, 0, 1);
  }

  _shouldAnimate() {
    if (this.disposed || this.isHidden) return false;
    if (this.photoActive) return true;
    if (this.driveActive) return true;
    if (this.reducedMotion) return false;
    return true;
  }

  _syncLoop() {
    if (this._shouldAnimate()) {
      if (this.rafId === null) {
        this.lastTimestamp = 0;
        this.rafId = window.requestAnimationFrame((ts) => this._tick(ts));
      }
      return;
    }

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    if (!this.isHidden && !this.disposed) {
      this._scheduleStaticRender();
    }
  }

  _scheduleStaticRender() {
    if (this.disposed || this.isHidden || this._staticRafId !== null) return;
    this._staticRafId = window.requestAnimationFrame(() => {
      this._staticRafId = null;
      if (this.disposed || this.isHidden) return;
      this._stepAndRender(0);
    });
  }

  _applyLightingAndFogImmediate(preset) {
    this.scene.background.set(preset.fogColor);
    this.fog.color.set(preset.fogColor);
    this.fog.density = preset.fogDensity;

    this.ambientLight.color.set(preset.ambientColor);
    this.ambientLight.intensity = preset.ambientIntensity;

    this.hemiLight.color.set(preset.hemiSky);
    this.hemiLight.groundColor.set(preset.hemiGround);
    this.hemiLight.intensity = preset.hemiIntensity;

    this.dirLight.color.set(preset.dirColor);
    this.dirLight.intensity = preset.dirIntensity;
  }

  _applySharedPresetImmediate(preset) {
    const u = this.sharedUniforms;
    u.uModeIndex.value = preset.index;
    u.uPrevModeIndex.value = preset.index;
    u.uTransition.value = 1;
    u.uWireframeMix.value = preset.wireframeMix;
    u.uIridescentMix.value = preset.iridescentMix;
    u.uWetness.value = preset.wetness;
    u.uAccentPrimary.value.set(preset.accentPrimary);
    u.uAccentSecondary.value.set(preset.accentSecondary);
  }

  _snapSubsystemsToPreset(preset) {
    // Run several lightweight convergence ticks so exponentially-damped subsystem uniforms
    // settle cleanly to the initial/snapped mode even on static reduced-motion frames.
    for (let i = 0; i < 10; i += 1) {
      this.city.update(0.1, this.elapsed, preset);
      this.roadReflector.update(0.1, this.elapsed, preset);
      this.weather.update(0.1, this.elapsed, preset, this.camera.position);
      this.postPipeline.update(0.1, this.elapsed, preset, 0, 0);
    }
  }

  _updateTransition(dt) {
    const tx = this._tx;
    if (!tx.active) {
      return 0;
    }

    tx.elapsedMs += dt * 1000;
    const rawT = clamp(tx.elapsedMs / tx.durationMs, 0, 1);
    const eased = smoothstep(0, 1, rawT);
    const target = tx.toPreset;

    this.fog.color.copy(tx.startFogColor).lerp(tx.targetFogColor, eased);
    this.scene.background.copy(this.fog.color);
    this.fog.density = tx.startFogDensity + (target.fogDensity - tx.startFogDensity) * eased;

    this.ambientLight.color.copy(tx.startAmbientColor).lerp(tx.targetAmbientColor, eased);
    this.ambientLight.intensity =
      tx.startAmbientIntensity + (target.ambientIntensity - tx.startAmbientIntensity) * eased;

    this.hemiLight.color.copy(tx.startHemiSky).lerp(tx.targetHemiSky, eased);
    this.hemiLight.groundColor.copy(tx.startHemiGround).lerp(tx.targetHemiGround, eased);
    this.hemiLight.intensity =
      tx.startHemiIntensity + (target.hemiIntensity - tx.startHemiIntensity) * eased;

    this.dirLight.color.copy(tx.startDirColor).lerp(tx.targetDirColor, eased);
    this.dirLight.intensity =
      tx.startDirIntensity + (target.dirIntensity - tx.startDirIntensity) * eased;

    const targetEnvIntensity = Number.isFinite(target.envIntensity) ? target.envIntensity : 1.0;
    const currentEnvIntensity =
      tx.startEnvIntensity + (targetEnvIntensity - tx.startEnvIntensity) * eased;
    if (!tx.envSwapped && rawT >= 0.35) {
      tx.envSwapped = true;
      this.envSystem?.applyMode(this.scene, target.id, currentEnvIntensity);
    } else if ("environmentIntensity" in this.scene) {
      this.scene.environmentIntensity = currentEnvIntensity;
    }

    const u = this.sharedUniforms;
    u.uTransition.value = eased;
    u.uWireframeMix.value =
      tx.startWireframeMix + (target.wireframeMix - tx.startWireframeMix) * eased;
    u.uIridescentMix.value =
      tx.startIridescentMix + (target.iridescentMix - tx.startIridescentMix) * eased;
    u.uWetness.value = tx.startWetness + (target.wetness - tx.startWetness) * eased;
    u.uAccentPrimary.value.copy(tx.startAccentPrimary).lerp(tx.targetAccentPrimary, eased);
    u.uAccentSecondary.value.copy(tx.startAccentSecondary).lerp(tx.targetAccentSecondary, eased);

    // Expanding 3D spherical lidar scan wave: 0 -> 260m with smooth 0 -> 1 -> 0 envelope
    u.uScanRadius.value = rawT * SCAN_MAX_RADIUS;
    const attack = smoothstep(0.0, 0.08, rawT);
    const decay = 1.0 - smoothstep(0.72, 1.0, rawT);
    u.uScanActive.value = attack * decay;

    const txPulse = Math.sin(Math.PI * rawT) * 0.92;

    if (rawT >= 1) {
      tx.active = false;
      u.uScanActive.value = 0;
      u.uScanRadius.value = 0;
      u.uTransition.value = 1;
      u.uPrevModeIndex.value = target.index;
      this._applyLightingAndFogImmediate(target);
      this._applySharedPresetImmediate(target);
      this.envSystem?.applyMode(this.scene, target.id, targetEnvIntensity);
      return 0;
    }

    return txPulse;
  }

  _updateTourCamera(dt, snap = false) {
    const pointerAlpha = snap ? 1 : 1 - Math.exp(-6.5 * dt);
    const scrollAlpha = snap ? 1 : 1 - Math.exp(-7.5 * dt);

    this.pointerX += (this.targetPointerX - this.pointerX) * pointerAlpha;
    this.pointerY += (this.targetPointerY - this.pointerY) * pointerAlpha;
    this.smoothedScroll += (this.scrollRatio - this.smoothedScroll) * scrollAlpha;

    const s = clamp(this.smoothedScroll, 0, 1);
    this._tourPosCurve.getPoint(s, this._tmpTourPos);
    this._tourLookCurve.getPoint(s, this._tmpTourLook);

    // Subtle organic breathing sway + damped pointer parallax
    const swayX = this.reducedMotion ? 0 : Math.sin(this.elapsed * 0.42) * 0.16;
    const swayY = this.reducedMotion ? 0 : Math.cos(this.elapsed * 0.34) * 0.08;

    this._tmpTourPos.x += this.pointerX * 1.45 + swayX;
    this._tmpTourPos.y += -this.pointerY * 0.62 + swayY;

    this._tmpTourLook.x += this.pointerX * 3.8;
    this._tmpTourLook.y += -this.pointerY * 1.85;

    // Smooth ~0.45s blend when transitioning back from Free Drive chase cam to Scroll Tour
    if (!snap && this._exitBlendElapsed < CAMERA_EXIT_BLEND_SEC) {
      this._exitBlendElapsed = Math.min(CAMERA_EXIT_BLEND_SEC, this._exitBlendElapsed + dt);
      const t = easeOutCubic(this._exitBlendElapsed / CAMERA_EXIT_BLEND_SEC);

      this._tmpCamBlendPos.lerpVectors(this._exitFromPos, this._tmpTourPos, t);
      this._tmpCamBlendLook.lerpVectors(this._exitFromLook, this._tmpTourLook, t);
      this.camera.position.copy(this._tmpCamBlendPos);
      this.camera.lookAt(this._tmpCamBlendLook);

      const nextFov = this._exitFromFov + (this.baseFov - this._exitFromFov) * t;
      if (Math.abs(nextFov - this.camera.fov) > 0.02) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    this.camera.position.copy(this._tmpTourPos);
    this.camera.lookAt(this._tmpTourLook);

    if (Math.abs(this.camera.fov - this.baseFov) > 0.02) {
      this.camera.fov = this.baseFov;
      this.camera.updateProjectionMatrix();
    }
  }

  _updateQualityWatchdog(rawDtSec) {
    if (rawDtSec <= 0 || rawDtSec > 0.5) return;

    const instFps = 1 / rawDtSec;
    this.fps = this.fps * 0.9 + instFps * 0.1;

    if (this.qualityLockedHigh || this.qualityTier === "low") {
      return;
    }
    if (isQualityLockedHigh()) {
      this.qualityLockedHigh = true;
      return;
    }

    this._watchdogElapsed += rawDtSec;
    this._watchdogFrames += 1;
    this._watchdogFpsAvg = this._watchdogFpsAvg * 0.94 + instFps * 0.06;

    if (
      this._watchdogElapsed < WATCHDOG_MIN_SECONDS ||
      this._watchdogFrames < WATCHDOG_MIN_FRAMES
    ) {
      return;
    }

    if (this.qualityTier === "high" && this._watchdogFpsAvg < 34) {
      this._applyQualityTier("medium");
    } else if (this.qualityTier === "medium" && this._watchdogFpsAvg < 24) {
      this._applyQualityTier("low");
    }
  }

  _applyQualityTier(nextTier) {
    if (nextTier === this.qualityTier) return;
    this.qualityTier = nextTier;
    this._watchdogElapsed = 0;
    this._watchdogFrames = 0;
    this._watchdogFpsAvg = 60;

    this.dpr = Math.min(window.devicePixelRatio || 1, getDprCapForTier(nextTier));
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.width, this.height, false);
    this.postPipeline.setQuality(nextTier);
    this.postPipeline.setSize(this.width, this.height, this.dpr);
    this.roadReflector.setQuality(nextTier);
  }

  _stepAndRender(dt) {
    // Freeze-frame Photo Studio: hold simulation world time at 0 while keeping 360° orbit camera live
    if (this.photoActive) {
      this._updatePhotoCamera();
      this.postPipeline.render();
      return;
    }

    this.elapsed += dt;
    this.sharedUniforms.uTime.value = this.elapsed;

    // 1. Update 3D mode transition & spherical scan-wave
    const txPulse = this._updateTransition(dt);

    // 1B. Update tactical EMP / LiDAR scan wave (mode transitions always take priority!)
    let empTxPulse = 0;
    if (this._empPulse.active) {
      this._empPulse.elapsedMs += dt * 1000;
      const rawT = clamp(this._empPulse.elapsedMs / this._empPulse.durationMs, 0, 1);
      if (!this._tx.active) {
        this.sharedUniforms.uScanOrigin.value.set(
          this.driveController.x,
          this.driveController.y + 1.0,
          this.driveController.z
        );
        this.sharedUniforms.uScanRadius.value = rawT * SCAN_MAX_RADIUS;
        const attack = smoothstep(0.0, 0.08, rawT);
        const decay = 1.0 - smoothstep(0.72, 1.0, rawT);
        this.sharedUniforms.uScanActive.value = attack * decay;
      }
      empTxPulse = Math.sin(Math.PI * rawT) * 0.45;
      if (rawT >= 1) {
        this._empPulse.active = false;
        if (!this._tx.active) {
          this.sharedUniforms.uScanActive.value = 0;
          this.sharedUniforms.uScanRadius.value = 0;
        }
      }
    }

    // 2. Step vehicle physics & camera (Free Drive owns camera; Scroll Tour owns camera otherwise)
    const driveTel = this.driveController.update(dt, this.elapsed);
    driveTel.y = this.driveController.y;

    if (!this.driveActive) {
      this._updateTourCamera(dt, dt === 0);
    }

    const boostAmount = this.driveActive && driveTel.boosting ? 1.0 : 0.0;
    this.sharedUniforms.uBoostIntensity.value +=
      (boostAmount - this.sharedUniforms.uBoostIntensity.value) * (dt > 0 ? Math.min(1, dt * 10) : 1);

    // 3. Update city, street life, spectacle, wet road reflector, traffic/spinners, weather/sky, car FX, gates & HDR post pipeline
    const preset = this._computeEffectivePreset(this.activePreset);
    this.city.update(dt, this.elapsed, preset);
    this.streetLife.update(dt, this.elapsed, preset);
    this.spectacle.update(dt, this.elapsed, preset);
    this.roadReflector.update(dt, this.elapsed, preset);
    this.traffic.update(dt, this.elapsed, preset);
    this.weather.update(dt, this.elapsed, preset, this.camera.position);

    // Subtle distant storm sheet-lightning lift strictly in `nocturne` (0 in other modes)
    const lightningFlash = this.spectacle.getLightningFlash();
    if (!this._tx.active && lightningFlash > 0.001) {
      this.hemiLight.intensity = preset.hemiIntensity + lightningFlash;
    } else if (!this._tx.active) {
      this.hemiLight.intensity = preset.hemiIntensity;
    }

    // Update car world-space FX (taillight ribbons, spray/sparks, horn flash)
    this.playerCar.group.updateMatrixWorld(true);
    this.carFx.update(dt, this.elapsed, driveTel, this.playerCar.group.matrixWorld);

    // Update interactive Speed Gates / Aerial Sky-Rings circuit & drift scoring
    const gateEvent = this.speedGates.update(
      dt,
      this.elapsed,
      preset,
      driveTel,
      this.driveActive
    );
    if (gateEvent && gateEvent.gatePassed) {
      this.driveController.addBoost(gateEvent.boostReward);
      this.driveController.addCameraShake(0.16);
      this.onGatePass?.(gateEvent);
    }

    // Update holographic Cyber-Rival ghost racer
    this.rival.update(dt, this.elapsed, driveTel, this.driveActive);

    const speedNorm = this.driveActive
      ? clamp(
          ((driveTel.speedKmh * 0.621371 - 85) / 110) +
            this.sharedUniforms.uBoostIntensity.value * 0.55,
          0,
          1
        )
      : 0;

    this.postPipeline.update(
      dt,
      this.elapsed,
      preset,
      this.sharedUniforms.uBoostIntensity.value,
      Math.max(txPulse, empTxPulse),
      speedNorm
    );

    // 4. Populate & forward live Free Drive HUD + Audio telemetry
    const ht = this._hudTelemetry;
    ht.active = this.driveActive;
    ht.mode = this.mode;
    ht.speedKmh = driveTel.speedKmh;
    ht.rpmNorm = driveTel.rpmNorm;
    ht.gear = driveTel.gear;
    ht.boost = driveTel.boost;
    ht.boosting = driveTel.boosting;
    ht.drifting = driveTel.drifting;
    ht.braking = driveTel.braking;
    ht.x = driveTel.x;
    ht.z = driveTel.z;
    ht.heading = driveTel.heading;
    ht.cameraMode = driveTel.cameraMode;
    ht.flightActive = Boolean(driveTel.flightActive);
    ht.autoDrive = Boolean(driveTel.autoDrive);
    ht.altitude = driveTel.altitude || 0;
    ht.photoActive = this.photoActive;
    ht.circuit = this.speedGates.getState();
    ht.rival = this.rival.getState();
    ht.district = driveTel.district;
    ht.weatherLabel = `FREE DRIVE // ${preset.weatherLabel}`;
    ht.traffic = this.traffic.getTrafficPositions();
    ht.nearbyLandmark = this.driveActive
      ? this._updateNearbyLandmark(driveTel.x, driveTel.z)
      : null;

    if (this.driveActive && this.onDriveTelemetry) {
      this.onDriveTelemetry(ht);
    }

    // 5. Render full HDR post-processed frame
    this.postPipeline.render();
  }

  _tick(ts) {
    if (!this._shouldAnimate()) {
      this.rafId = null;
      return;
    }

    if (this.lastTimestamp === 0) {
      this.lastTimestamp = ts;
    }

    const rawDt = Math.max(0, (ts - this.lastTimestamp) / 1000);
    this.lastTimestamp = ts;

    this._updateQualityWatchdog(rawDt);

    const dt = Math.min(rawDt, MAX_DT);
    this._stepAndRender(dt);

    if (this._shouldAnimate()) {
      this.rafId = window.requestAnimationFrame((nextTs) => this._tick(nextTs));
    } else {
      this.rafId = null;
    }
  }
}
