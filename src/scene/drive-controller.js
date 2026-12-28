/**
 * @fileoverview Arcade Cyber-Coupe Physics, AABB Wall-Slide Collision Resolution,
 * Spring-Damped Chase Camera, and Keyboard/Touch Input Controller (`DriveController`).
 */

import * as THREE from "three";
import { WORLD, resolveDistrictAt } from "./contracts.js";

const WHEEL_RADIUS = 0.34;
const CAR_COLLISION_RADIUS = 1.18;
const MAX_DT = 0.05;
const CAMERA_MODES = ["chase", "bumper", "orbit"];

function isReducedMotionPreferred() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

// Speed limits in m/s (155 km/h normal, 195 km/h nitro boost, 42 km/h reverse)
const TOP_SPEED_NORMAL = 155 / 3.6; // ~43.06 m/s
const TOP_SPEED_BOOST = 195 / 3.6; // ~54.17 m/s
const TOP_SPEED_REVERSE = 42 / 3.6; // ~11.67 m/s

// 6-gear automatic shift bands (km/h) for punchy tachometer & audio synth sweeps
const GEAR_BANDS = [
  { min: 0, max: 32 }, // Gear 1
  { min: 24, max: 62 }, // Gear 2
  { min: 52, max: 94 }, // Gear 3
  { min: 82, max: 124 }, // Gear 4
  { min: 112, max: 150 }, // Gear 5
  { min: 138, max: 196 }, // Gear 6 (cruises cleanly at 155, redlines at 195 nitro)
];

const TOUCH_CONTROL_SET = new Set(["throttle", "brake", "left", "right", "drift", "boost"]);

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function expDamp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function getPortraitChaseMetrics(camera) {
  const aspect =
    camera && Number.isFinite(camera.aspect) && camera.aspect > 0 ? camera.aspect : 16 / 9;
  const portraitFactor = Math.max(0, 1 - Math.min(1, aspect));
  const baseFov = aspect < 1.0 ? clamp(58 + (1 - aspect) * 28, 58, 72) : 58;
  return {
    baseFov,
    extraDist: portraitFactor * 2.1,
    extraHeight: portraitFactor * 0.35,
  };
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

function mapKeyToControl(event) {
  const code = event.code;
  const key = event.key ? event.key.toLowerCase() : "";

  if (code === "KeyW" || code === "ArrowUp" || key === "w" || key === "arrowup") return "throttle";
  if (code === "KeyS" || code === "ArrowDown" || key === "s" || key === "arrowdown") return "brake";
  if (code === "KeyA" || code === "ArrowLeft" || key === "a" || key === "arrowleft") return "left";
  if (code === "KeyD" || code === "ArrowRight" || key === "d" || key === "arrowright") return "right";
  if (code === "Space" || key === " ") return "drift";
  if (code === "ShiftLeft" || code === "ShiftRight" || key === "shift") return "boost";
  if (code === "KeyR" || key === "r") return "respawn";
  return null;
}

/**
 * @implements {import('./contracts.js').DriveControllerInterface}
 */
export class DriveController {
  /**
   * @param {object} config
   * @param {ReturnType<import('./contracts.js').CreatePlayerCarFn>} config.car
   * @param {ReadonlyArray<import('./contracts.js').ColliderBox>} [config.colliders]
   * @param {ReadonlyArray<import('./contracts.js').DistrictBounds>} [config.districts]
   * @param {THREE.PerspectiveCamera | null} [config.camera]
   * @param {HTMLElement | null} [config.domElement]
   */
  constructor({
    car = null,
    colliders = [],
    districts = WORLD.DISTRICTS,
    camera = null,
    domElement = null,
  } = {}) {
    this.car = car;
    this.colliders = Array.isArray(colliders) ? colliders : [];
    this.districts = Array.isArray(districts) && districts.length > 0 ? districts : WORLD.DISTRICTS;
    this.camera = camera || null;
    this.domElement = domElement || null;

    this.active = false;
    this.disposed = false;

    // Input state (separate keyboard and virtual touch layers)
    this._keys = {
      throttle: false,
      brake: false,
      left: false,
      right: false,
      drift: false,
      boost: false,
    };
    this._touch = {
      throttle: false,
      brake: false,
      left: false,
      right: false,
      drift: false,
      boost: false,
    };

    // Vehicle physical state
    this.x = WORLD.CAR_SPAWN.x;
    this.y = WORLD.CAR_SPAWN.y;
    this.z = WORLD.CAR_SPAWN.z;
    this.heading = WORLD.CAR_SPAWN.heading; // 0 = facing -Z north
    this.vx = 0;
    this.vz = 0;
    this.steer = 0; // normalized -1 (right) .. +1 (left)
    this.boost = 1.0;
    this._boostLockout = false;
    this.wheelRotation = 0;
    this.gear = 1;
    this.rpmNorm = 0.18;
    this.pitch = 0;
    this.roll = 0;
    this.slipAngle = 0;
    this._prevVFwd = 0;

    // Chase camera state (spring-damped in world space)
    this.cameraMode = "chase";
    this._orbitAngle = 0;
    this._shakeMag = 0;
    this._camPos = new THREE.Vector3();
    this._camLookAt = new THREE.Vector3();
    this._camDesiredPos = new THREE.Vector3();
    this._camDesiredLook = new THREE.Vector3();
    this._camInitialized = false;
    this._camDriftOffset = 0;

    // Pre-allocated visual state & telemetry objects for zero per-frame GC churn
    this._visualState = {
      speed: 0,
      speedKmh: 0,
      steer: 0,
      throttle: 0,
      brake: 0,
      braking: false,
      drifting: false,
      slipAngle: 0,
      boost: 1,
      boosting: false,
      rpmNorm: 0.18,
      gear: 1,
      wheelRotation: 0,
      pitch: 0,
      roll: 0,
    };

    this._roadsMeta = {
      verticalXs: WORLD.VERTICAL_ROADS,
      horizontalZs: WORLD.HORIZONTAL_ROADS,
    };

    this._telemetry = {
      active: false,
      speedKmh: 0,
      rpmNorm: 0.18,
      gear: 1,
      boost: 1,
      boosting: false,
      drifting: false,
      braking: false,
      x: this.x,
      z: this.z,
      heading: this.heading,
      cameraMode: this.cameraMode,
      district: resolveDistrictAt(this.x, this.z, this.districts),
      cityHalfSize: WORLD.CITY_HALF_SIZE,
      roads: this._roadsMeta,
    };

    // Place vehicle cleanly at spawn
    this.respawn();

    // Bind window/document listeners
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onBlur = this._clearAllInputs.bind(this);
    this._onVisibilityChange = () => {
      if (typeof document !== "undefined" && document.hidden) {
        this._clearAllInputs();
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("keydown", this._onKeyDown);
      window.addEventListener("keyup", this._onKeyUp);
      window.addEventListener("blur", this._onBlur);
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this._onVisibilityChange);
    }
  }

  /**
   * Enables or disables Free Drive input & chase camera ownership.
   *
   * @param {boolean} active
   */
  setActive(active) {
    const next = Boolean(active);
    if (next === this.active) return;
    this.active = next;

    if (!next) {
      this._clearAllInputs();
      this._camInitialized = false;
    } else if (this.camera) {
      // Seed chase camera from the current camera pose for a silky smooth entry
      this._camPos.copy(this.camera.position);
      const fwdX = -Math.sin(this.heading);
      const fwdZ = -Math.cos(this.heading);
      this._camLookAt.set(this.x + fwdX * 7.5, this.y + 1.45, this.z + fwdZ * 7.5);
      this._camInitialized = true;
    }
  }

  /**
   * Updates virtual touch control state (`'throttle'|'brake'|'left'|'right'|'drift'|'boost'`).
   *
   * @param {'throttle'|'brake'|'left'|'right'|'drift'|'boost'} control
   * @param {boolean} pressed
   */
  setTouchInput(control, pressed) {
    if (!TOUCH_CONTROL_SET.has(control)) return;
    this._touch[control] = Boolean(pressed);
  }

  /**
   * Cycles camera perspective: `chase` -> `bumper` -> `orbit` -> `chase`.
   *
   * @returns {'chase'|'bumper'|'orbit'}
   */
  cycleCameraMode() {
    const idx = CAMERA_MODES.indexOf(this.cameraMode);
    const next = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    this.setCameraMode(next);
    return this.cameraMode;
  }

  /**
   * Sets Free Drive camera mode (`'chase' | 'bumper' | 'orbit'`).
   *
   * @param {'chase'|'bumper'|'orbit'} mode
   */
  setCameraMode(mode) {
    if (!CAMERA_MODES.includes(mode)) return;
    this.cameraMode = mode;
    if (mode === "orbit") {
      this._orbitAngle = 0.65;
    }
    if (this.active && this.camera) {
      this._camInitialized = false;
    }
  }

  /**
   * Adds nitro boost reward (e.g. from passing a Speed Gate).
   *
   * @param {number} amount
   */
  addBoost(amount) {
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    this.boost = clamp(this.boost + amt, 0, 1);
    if (this.boost > 0.25) {
      this._boostLockout = false;
    }
  }

  /**
   * Triggers subtle camera micro-shake (disabled under `prefers-reduced-motion`).
   *
   * @param {number} amount
   */
  addCameraShake(amount) {
    if (isReducedMotionPreferred()) return;
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    this._shakeMag = Math.min(0.35, this._shakeMag + amt);
  }

  /**
   * Teleports vehicle cleanly to `(x, z)` with `heading` and zeroed velocity.
   *
   * @param {number} x
   * @param {number} z
   * @param {number} [heading=0]
   */
  teleportTo(x, z, heading = 0) {
    this.x = Number.isFinite(x) ? x : WORLD.CAR_SPAWN.x;
    this.y = WORLD.CAR_SPAWN.y;
    this.z = Number.isFinite(z) ? z : WORLD.CAR_SPAWN.z;
    this.heading = Number.isFinite(heading) ? heading : 0;
    this.vx = 0;
    this.vz = 0;
    this.steer = 0;
    this.pitch = 0;
    this.roll = 0;
    this.slipAngle = 0;
    this._prevVFwd = 0;
    this._camDriftOffset = 0;

    this._syncCarTransform();
    if (this.active && this.camera) {
      this._snapChaseCamera();
    }
  }

  /**
   * Resets vehicle cleanly back to `WORLD.CAR_SPAWN` with zero velocity and full boost.
   */
  respawn() {
    this.x = WORLD.CAR_SPAWN.x;
    this.y = WORLD.CAR_SPAWN.y;
    this.z = WORLD.CAR_SPAWN.z;
    this.heading = WORLD.CAR_SPAWN.heading;
    this.vx = 0;
    this.vz = 0;
    this.steer = 0;
    this.boost = 1.0;
    this._boostLockout = false;
    this.gear = 1;
    this.rpmNorm = 0.18;
    this.pitch = 0;
    this.roll = 0;
    this.slipAngle = 0;
    this._prevVFwd = 0;
    this._camDriftOffset = 0;

    this._syncCarTransform();

    if (this.active && this.camera) {
      this._snapChaseCamera();
    }
  }

  /**
   * Steps arcade physics, resolves AABB wall-slide collisions, updates car visuals
   * and chase camera, and returns live HUD telemetry.
   *
   * @param {number} dt - Frame delta in seconds.
   * @param {number} [time=0] - Elapsed world time in seconds.
   * @returns {import('./contracts.js').DriveTelemetry}
   */
  update(dt, time = 0) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0.016, 0, MAX_DT);

    let throttle = 0;
    let brake = 0;
    let braking = false;
    let drifting = false;
    let boosting = false;
    let vFwd = 0;
    let vLat = 0;

    if (this.active) {
      const inputThrottle = this._keys.throttle || this._touch.throttle;
      const inputBrake = this._keys.brake || this._touch.brake;
      const inputLeft = this._keys.left || this._touch.left;
      const inputRight = this._keys.right || this._touch.right;
      const inputDrift = this._keys.drift || this._touch.drift;
      const inputBoost = this._keys.boost || this._touch.boost;

      throttle = inputThrottle ? 1 : 0;
      brake = inputBrake ? 1 : 0;

      // Decompose velocity into car local forward (-Z) and right (+X) axes
      const fwdX = -Math.sin(this.heading);
      const fwdZ = -Math.cos(this.heading);
      const rightX = Math.cos(this.heading);
      const rightZ = -Math.sin(this.heading);

      vFwd = this.vx * fwdX + this.vz * fwdZ;
      vLat = this.vx * rightX + this.vz * rightZ;

      const absSpeed = Math.hypot(this.vx, this.vz);

      // Nitro boost reserve & hysteresis
      if (!inputBoost || this.boost <= 0.01) {
        if (this.boost <= 0.01) this._boostLockout = true;
      }
      if (this._boostLockout && this.boost >= 0.16) {
        this._boostLockout = false;
      }

      const canBoost =
        inputBoost && !this._boostLockout && this.boost > 0.01 && (inputThrottle || vFwd > 1.0);
      boosting = canBoost;

      if (boosting) {
        this.boost = clamp(this.boost - 0.27 * safeDt, 0, 1);
      } else {
        const driftBonus = Math.abs(vLat) > 2.5 ? 0.09 : 0.0;
        this.boost = clamp(this.boost + (0.16 + driftBonus) * safeDt, 0, 1);
      }

      // Smooth speed-sensitive steering (+1 = left CCW, -1 = right CW)
      const rawSteer = (inputLeft ? 1 : 0) - (inputRight ? 1 : 0);
      const speedNorm = clamp(absSpeed / TOP_SPEED_NORMAL, 0, 1.25);
      const steerSens = inputDrift ? 1.0 : 1.0 - 0.36 * clamp(speedNorm, 0, 1);
      const steerRate = rawSteer !== 0 ? 11.5 : 14.0;
      this.steer = expDamp(this.steer, rawSteer * steerSens, steerRate, safeDt);

      // Longitudinal acceleration / braking / reverse
      const targetTopSpeed = boosting ? TOP_SPEED_BOOST : TOP_SPEED_NORMAL;

      if (inputThrottle || boosting) {
        if (vFwd < -0.8) {
          // Braking out of reverse
          vFwd = Math.min(0, vFwd + 36 * safeDt);
          braking = true;
        } else if (vFwd < targetTopSpeed) {
          const ratio = clamp(vFwd / targetTopSpeed, 0, 1);
          // Punchy low-end arcade launch tapering cleanly to exact top speed (155 normal / 195 nitro)
          const baseAccel = boosting
            ? 32.0 * (1.0 - 0.65 * ratio) + 4.5
            : 22.5 * (1.0 - 0.78 * ratio) + 2.2;
          vFwd = Math.min(targetTopSpeed, vFwd + baseAccel * safeDt);
        }
      } else if (inputBrake) {
        if (vFwd > 1.0) {
          vFwd = Math.max(0, vFwd - 35.0 * safeDt);
          braking = true;
        } else {
          // Smooth reverse up to 42 km/h
          vFwd = Math.max(-TOP_SPEED_REVERSE, vFwd - 14.5 * safeDt);
          braking = vFwd > -0.4;
        }
      } else {
        // Natural rolling resistance + light aero drag
        const drag = (2.8 + 0.055 * Math.abs(vFwd)) * safeDt;
        if (Math.abs(vFwd) <= drag) {
          vFwd = 0;
        } else {
          vFwd -= Math.sign(vFwd) * drag;
        }
      }

      // Smoothly bleed speed down to 155 km/h after releasing nitro boost
      if (vFwd > targetTopSpeed) {
        vFwd = expDamp(vFwd, targetTopSpeed, 2.0, safeDt);
      }

      // Handbrake drift deceleration & flag
      const handbrakeActive = inputDrift && absSpeed > 3.5;
      if (handbrakeActive) {
        vFwd *= Math.exp(-0.55 * safeDt);
        braking = true;
      }

      // Yaw rate scales cleanly from stationary to full cornering authority
      const steerSign = vFwd >= -0.35 ? 1 : -1;
      const moveFactor = clamp(absSpeed / 6.5, 0, 1);
      const highSpeedCalm = 1.0 - 0.3 * clamp((absSpeed - 22) / 36, 0, 1);
      const driftTurnBoost = handbrakeActive ? 1.44 : 1.0;
      const yawRate = this.steer * steerSign * 2.15 * moveFactor * highSpeedCalm * driftTurnBoost;

      this.heading += yawRate * safeDt;

      // Normalize heading to [-PI, PI] for numerical tidiness
      if (this.heading > Math.PI) this.heading -= Math.PI * 2;
      else if (this.heading < -Math.PI) this.heading += Math.PI * 2;

      // Kick lateral slip outward slightly when initiating a handbrake drift
      if (handbrakeActive && Math.abs(this.steer) > 0.12 && vFwd > 5.0) {
        vLat += this.steer * vFwd * 0.62 * safeDt;
      }

      // Lateral tire grip (tight rails normally, loose cinematic slide during handbrake)
      const lateralGrip = handbrakeActive ? 2.15 : 9.8;
      vLat *= Math.exp(-lateralGrip * safeDt);

      // Cap extreme sideways velocity
      const maxLat = Math.max(4.0, Math.abs(vFwd) * 0.72);
      vLat = clamp(vLat, -maxLat, maxLat);

      // Recompute rotated forward/right axes and world velocity
      const nFwdX = -Math.sin(this.heading);
      const nFwdZ = -Math.cos(this.heading);
      const nRightX = Math.cos(this.heading);
      const nRightZ = -Math.sin(this.heading);

      this.vx = nFwdX * vFwd + nRightX * vLat;
      this.vz = nFwdZ * vFwd + nRightZ * vLat;

      // Integrate position & resolve smooth AABB wall-slide collisions
      this.x += this.vx * safeDt;
      this.z += this.vz * safeDt;
      this._resolveCollisions();

      // Re-project velocity post-collision so telemetry & pitch stay accurate
      vFwd = this.vx * nFwdX + this.vz * nFwdZ;
      vLat = this.vx * nRightX + this.vz * nRightZ;

      drifting =
        (handbrakeActive && Math.abs(vFwd) > 5.0 && (Math.abs(this.steer) > 0.1 || Math.abs(vLat) > 1.8)) ||
        (Math.abs(vLat) > 3.8 && Math.abs(vFwd) > 7.5);

      this.slipAngle = clamp(Math.atan2(vLat, Math.max(Math.abs(vFwd), 3.5)), -0.58, 0.58);
    } else {
      // Inactive: gracefully settle to parked showcase pose on the boulevard
      this.vx *= Math.exp(-8 * safeDt);
      this.vz *= Math.exp(-8 * safeDt);
      if (Math.hypot(this.vx, this.vz) < 0.05) {
        this.vx = 0;
        this.vz = 0;
      } else {
        this.x += this.vx * safeDt;
        this.z += this.vz * safeDt;
        this._resolveCollisions();
      }
      this.steer = expDamp(this.steer, 0, 8, safeDt);
      this.slipAngle = expDamp(this.slipAngle, 0, 8, safeDt);
      this.boost = clamp(this.boost + 0.25 * safeDt, 0, 1);

      const fwdX = -Math.sin(this.heading);
      const fwdZ = -Math.cos(this.heading);
      vFwd = this.vx * fwdX + this.vz * fwdZ;
    }

    // Update wheel spin, automatic transmission & RPM sweep, chassis squat/roll
    const speedMs = Math.hypot(this.vx, this.vz);
    const speedKmh = speedMs * 3.6;

    this.wheelRotation += (vFwd / WHEEL_RADIUS) * safeDt;
    this._updateTransmission(vFwd, speedKmh, throttle, boosting, time, safeDt);

    const accelFwd = safeDt > 1e-4 ? (vFwd - this._prevVFwd) / safeDt : 0;
    this._prevVFwd = vFwd;

    // Positive rotation.x raises nose (squat on accel), negative rotation.x dives nose (braking)
    const targetPitch = clamp(accelFwd * 0.0024 + (boosting ? 0.022 : 0), -0.065, 0.065);
    const cornerLoad = this.steer * clamp(speedMs / 24, 0, 1.15);
    const targetRoll = clamp(-cornerLoad * 0.055 - this.slipAngle * 0.045, -0.085, 0.085);

    this.pitch = expDamp(this.pitch, targetPitch, 10, safeDt);
    this.roll = expDamp(this.roll, targetRoll, 10, safeDt);

    // Sync car group transform & visual sub-rig
    this._syncCarTransform();

    const vs = this._visualState;
    vs.speed = vFwd;
    vs.speedKmh = speedKmh;
    vs.steer = this.steer;
    vs.throttle = throttle;
    vs.brake = brake;
    vs.braking = braking;
    vs.drifting = drifting;
    vs.slipAngle = this.slipAngle;
    vs.boost = this.boost;
    vs.boosting = boosting;
    vs.rpmNorm = this.rpmNorm;
    vs.gear = this.gear;
    vs.wheelRotation = this.wheelRotation;
    vs.pitch = this.pitch;
    vs.roll = this.roll;

    if (this.car && typeof this.car.updateVisuals === "function") {
      this.car.updateVisuals(vs, safeDt);
    }

    // Update spring-damped chase camera ONLY when Free Drive is active
    if (this.active && this.camera) {
      this._updateChaseCamera(safeDt, speedKmh, boosting, drifting);
    }

    // Populate telemetry return object
    const t = this._telemetry;
    t.active = this.active;
    t.speedKmh = speedKmh;
    t.rpmNorm = this.rpmNorm;
    t.gear = this.gear;
    t.boost = this.boost;
    t.boosting = boosting;
    t.drifting = drifting;
    t.braking = braking;
    t.x = this.x;
    t.z = this.z;
    t.heading = this.heading;
    t.cameraMode = this.cameraMode;
    t.district = resolveDistrictAt(this.x, this.z, this.districts);

    return t;
  }

  /**
   * Detaches all keyboard & window event listeners.
   */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.active = false;
    this._clearAllInputs();

    if (typeof window !== "undefined") {
      window.removeEventListener("keydown", this._onKeyDown);
      window.removeEventListener("keyup", this._onKeyUp);
      window.removeEventListener("blur", this._onBlur);
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this._onVisibilityChange);
    }
  }

  _syncCarTransform() {
    if (!this.car || !this.car.group) return;
    this.car.group.position.set(this.x, this.y, this.z);
    this.car.group.rotation.y = this.heading;
  }

  _updateTransmission(vFwd, speedKmh, throttle, boosting, time, dt) {
    const idleLope = 0.012 * Math.sin((time || 0) * 14);

    if (vFwd < -0.65) {
      this.gear = "R";
      const targetRpm = clamp(0.24 + (speedKmh / 42) * 0.68, 0.22, 0.94);
      this.rpmNorm = expDamp(this.rpmNorm, targetRpm, 11, dt);
      return;
    }

    let g = typeof this.gear === "number" ? this.gear : 1;
    // Upshift / downshift with natural hysteresis across GEAR_BANDS
    while (g < 6 && speedKmh > GEAR_BANDS[g - 1].max) {
      g += 1;
    }
    while (g > 1 && speedKmh < GEAR_BANDS[g - 1].min) {
      g -= 1;
    }
    this.gear = g;

    const band = GEAR_BANDS[g - 1];
    const span = Math.max(1, band.max - band.min);
    const bandFrac = clamp((speedKmh - band.min) / span, 0, 1);

    let targetRpm;
    if (speedKmh < 2.0 && !throttle && !boosting) {
      targetRpm = 0.18 + idleLope;
    } else {
      const floorRpm = g === 1 ? 0.22 : 0.44;
      targetRpm = floorRpm + bandFrac * (0.93 - floorRpm);
      if (throttle) targetRpm += 0.04;
      if (boosting) targetRpm += 0.06;
    }

    targetRpm = clamp(targetRpm, 0.18, 0.98);
    this.rpmNorm = expDamp(this.rpmNorm, targetRpm, 12, dt);
  }

  /**
   * 2-pass circle-vs-AABB collision solver with tangential wall sliding + outer city bounds.
   */
  _resolveCollisions() {
    const r = CAR_COLLISION_RADIUS;
    const rSq = r * r;
    const colliders = this.colliders;
    const limit = WORLD.CITY_HALF_SIZE - 4;

    for (let iter = 0; iter < 2; iter += 1) {
      for (let i = 0; i < colliders.length; i += 1) {
        const box = colliders[i];
        if (!box) continue;

        const cx = clamp(this.x, box.xMin, box.xMax);
        const cz = clamp(this.z, box.zMin, box.zMax);
        const dx = this.x - cx;
        const dz = this.z - cz;
        const distSq = dx * dx + dz * dz;

        if (distSq >= rSq) continue;

        let nx = 0;
        let nz = 0;
        let pen = 0;

        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          nx = dx / dist;
          nz = dz / dist;
          pen = r - dist;
        } else {
          // Center inside AABB: eject along minimum penetration axis
          const dLeft = Math.abs(this.x - box.xMin);
          const dRight = Math.abs(box.xMax - this.x);
          const dNorth = Math.abs(this.z - box.zMin);
          const dSouth = Math.abs(box.zMax - this.z);
          const minD = Math.min(dLeft, dRight, dNorth, dSouth);

          if (minD === dLeft) {
            nx = -1;
            pen = dLeft + r;
          } else if (minD === dRight) {
            nx = 1;
            pen = dRight + r;
          } else if (minD === dNorth) {
            nz = -1;
            pen = dNorth + r;
          } else {
            nz = 1;
            pen = dSouth + r;
          }
        }

        // Separate cleanly
        this.x += nx * pen;
        this.z += nz * pen;

        // Slide velocity tangentially along wall with gentle scrape damping
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          if (-vn > 10) {
            this.addCameraShake(0.08);
          }
          this.vx -= nx * vn * 1.1;
          this.vz -= nz * vn * 1.1;
          this.vx *= 0.94;
          this.vz *= 0.94;
        }
      }

      // Outer city perimeter boundary
      if (this.x < -limit) {
        this.x = -limit;
        if (this.vx < 0) this.vx *= -0.12;
      } else if (this.x > limit) {
        this.x = limit;
        if (this.vx > 0) this.vx *= -0.12;
      }

      if (this.z < -limit) {
        this.z = -limit;
        if (this.vz < 0) this.vz *= -0.12;
      } else if (this.z > limit) {
        this.z = limit;
        if (this.vz > 0) this.vz *= -0.12;
      }
    }
  }

  _snapChaseCamera() {
    if (!this.camera) return;
    const fwdX = -Math.sin(this.heading);
    const fwdZ = -Math.cos(this.heading);
    const { baseFov, extraDist, extraHeight } = getPortraitChaseMetrics(this.camera);

    this._camPos.set(
      this.x - fwdX * (6.4 + extraDist),
      this.y + 2.45 + extraHeight,
      this.z - fwdZ * (6.4 + extraDist)
    );
    this._camLookAt.set(
      this.x + fwdX * 7.8,
      this.y + 1.45,
      this.z + fwdZ * 7.8
    );
    this._camInitialized = true;

    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLookAt);
    if (Math.abs(this.camera.fov - baseFov) > 0.05) {
      this.camera.fov = baseFov;
      this.camera.updateProjectionMatrix();
    }
  }

  _updateChaseCamera(dt, speedKmh, boosting, drifting) {
    if (!this.camera) return;

    const fwdX = -Math.sin(this.heading);
    const fwdZ = -Math.cos(this.heading);
    const rightX = Math.cos(this.heading);
    const rightZ = -Math.sin(this.heading);
    const { baseFov, extraDist, extraHeight } = getPortraitChaseMetrics(this.camera);

    const speedFrac = clamp(speedKmh / 160, 0, 1.25);

    // Decay subtle camera shake (shockwave / impact / boost rumble)
    this._shakeMag = expDamp(this._shakeMag, 0, 9.0, dt);
    const reduced = isReducedMotionPreferred();
    const boostRumble = !reduced && boosting ? 0.025 : 0;
    const totalShake = reduced ? 0 : Math.min(0.06, this._shakeMag * 0.25 + boostRumble);
    const shakeX = totalShake > 0.001 ? (Math.random() - 0.5) * 2 * totalShake : 0;
    const shakeY = totalShake > 0.001 ? (Math.random() - 0.5) * 2 * totalShake : 0;

    let targetFov = baseFov + speedFrac * 5.2 + (boosting ? 6.5 : 0);

    if (this.cameraMode === "bumper") {
      // Thrilling low wet-asphalt hood/bumper cam
      this._camDesiredPos.set(
        this.x + fwdX * 1.35 + shakeX * 0.5,
        this.y + 0.92 + shakeY * 0.5,
        this.z + fwdZ * 1.35
      );
      this._camDesiredLook.set(
        this.x + fwdX * 22.0,
        this.y + 0.85,
        this.z + fwdZ * 22.0
      );
      this._camPos.copy(this._camDesiredPos);
      this._camLookAt.copy(this._camDesiredLook);
      this._camInitialized = true;
      targetFov += 4.0;
    } else if (this.cameraMode === "orbit") {
      // Smooth cinematic heli-tracking orbit around the cyber-coupe
      this._orbitAngle += dt * 0.28;
      const orbitHeading = this.heading + this._orbitAngle;
      const ox = Math.sin(orbitHeading) * 8.4;
      const oz = Math.cos(orbitHeading) * 8.4;
      this._camDesiredPos.set(
        this.x + ox + shakeX,
        this.y + 3.6 + shakeY,
        this.z + oz
      );
      this._camDesiredLook.set(
        this.x + fwdX * 2.2,
        this.y + 1.15,
        this.z + fwdZ * 2.2
      );
      if (!this._camInitialized) {
        this._camPos.copy(this._camDesiredPos);
        this._camLookAt.copy(this._camDesiredLook);
        this._camInitialized = true;
      } else {
        const posAlpha = 1 - Math.exp(-6.2 * dt);
        const lookAlpha = 1 - Math.exp(-9.0 * dt);
        this._camPos.lerp(this._camDesiredPos, posAlpha);
        this._camLookAt.lerp(this._camDesiredLook, lookAlpha);
      }
    } else {
      // Default rear-3/4 chase camera
      const driftSwingTarget = drifting ? -this.slipAngle * 2.1 : -this.slipAngle * 0.85;
      this._camDriftOffset = expDamp(this._camDriftOffset, driftSwingTarget, 5.5, dt);

      const followDist = 6.35 + extraDist + speedFrac * 0.35 + (boosting ? 0.55 : 0);
      const followHeight = 2.45 + extraHeight - (boosting ? 0.14 : 0);

      this._camDesiredPos.set(
        this.x - fwdX * followDist + rightX * this._camDriftOffset + shakeX,
        this.y + followHeight + shakeY,
        this.z - fwdZ * followDist + rightZ * this._camDriftOffset
      );

      this._camDesiredLook.set(
        this.x + fwdX * 8.2 + rightX * (this._camDriftOffset * 0.25),
        this.y + 1.45,
        this.z + fwdZ * 8.2 + rightZ * (this._camDriftOffset * 0.25)
      );

      if (!this._camInitialized) {
        this._camPos.copy(this._camDesiredPos);
        this._camLookAt.copy(this._camDesiredLook);
        this._camInitialized = true;
      } else {
        const posAlpha = 1 - Math.exp(-7.8 * dt);
        const lookAlpha = 1 - Math.exp(-10.5 * dt);
        this._camPos.lerp(this._camDesiredPos, posAlpha);
        this._camLookAt.lerp(this._camDesiredLook, lookAlpha);
      }
    }

    // Clamp camera height cleanly above asphalt
    if (this._camPos.y < this.y + 0.82) {
      this._camPos.y = this.y + 0.82;
    }

    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLookAt);

    // Dynamic FOV kick: baseFov idle -> +5.2 deg cruise -> +11.7 deg under nitro boost (+4 deg in bumper)
    const nextFov = expDamp(this.camera.fov, clamp(targetFov, baseFov, baseFov + 16.5), 5.5, dt);
    if (Math.abs(nextFov - this.camera.fov) > 0.02) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }

  _handleKeyDown(event) {
    if (this.disposed || !this.active) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (isEditableElement(document.activeElement) || isCommandDeckOpen()) return;

    const control = mapKeyToControl(event);
    if (!control) return;

    if (
      event.code === "Space" ||
      event.code === "ArrowUp" ||
      event.code === "ArrowDown" ||
      event.code === "ArrowLeft" ||
      event.code === "ArrowRight"
    ) {
      event.preventDefault();
    }

    if (control === "respawn") {
      if (!event.repeat) this.respawn();
      return;
    }

    this._keys[control] = true;
  }

  _handleKeyUp(event) {
    if (this.disposed) return;
    const control = mapKeyToControl(event);
    if (!control || control === "respawn") return;
    this._keys[control] = false;
  }

  _clearAllInputs() {
    this._keys.throttle = false;
    this._keys.brake = false;
    this._keys.left = false;
    this._keys.right = false;
    this._keys.drift = false;
    this._keys.boost = false;

    this._touch.throttle = false;
    this._touch.brake = false;
    this._touch.left = false;
    this._touch.right = false;
    this._touch.drift = false;
    this._touch.boost = false;
  }
}
