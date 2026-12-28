import { MODE_ORDER, MODES } from "./modes.js";
import { WORLD, getBoulevardCenterX } from "../scene/contracts.js";

const KMH_TO_MPH = 0.621371;
const MINIMAP_SIZE = 184;
const MINIMAP_HALF = MINIMAP_SIZE / 2;
const MINIMAP_SCALE = 1.05; // pixels per world meter (~87m visible radius)

const TACH_CX = 110;
const TACH_CY = 108;
const TACH_R = 82;
const TACH_START_DEG = 150;
const TACH_SWEEP_DEG = 240;
const TACH_REDLINE_START = 0.78;
const TACH_ARC_LENGTH = 2 * Math.PI * TACH_R * (TACH_SWEEP_DEG / 360);

const DEFAULT_ROADS = {
  verticalXs: [-128, -64, 0, 64, 128],
  horizontalZs: [-96, -48, 0, 48, 96],
};

const TOUCH_CONTROLS = ["left", "right", "throttle", "brake", "drift", "boost"];

function clamp01(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

function polarToCartesian(cx, cy, r, deg) {
  const rad = degToRad(deg);
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx, cy, r, startDeg, endDeg) {
  const start = polarToCartesian(cx, cy, r, startDeg);
  const end = polarToCartesian(cx, cy, r, endDeg);
  const sweep = endDeg - startDeg;
  const largeArc = Math.abs(sweep) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function readThemePalette(el) {
  if (typeof window === "undefined" || !el) {
    return {
      accentPrimary: "#fcee09",
      accentSecondary: "#ff003c",
      surface: "rgba(9, 11, 18, 0.86)",
      textMuted: "#9393ad",
      textPrimary: "#f6f6fb",
    };
  }
  const styles = window.getComputedStyle(el);
  return {
    accentPrimary: styles.getPropertyValue("--accent-primary").trim() || "#fcee09",
    accentSecondary: styles.getPropertyValue("--accent-secondary").trim() || "#ff003c",
    surface: styles.getPropertyValue("--bg-base").trim() || "#07070c",
    textMuted: styles.getPropertyValue("--text-muted").trim() || "#9393ad",
    textPrimary: styles.getPropertyValue("--text-primary").trim() || "#f6f6fb",
  };
}

function headingToCompass(headingRad) {
  // heading 0 = -Z (north, 000°), positive heading rotates CCW toward -X (west, 270°)
  const deg = (((-headingRad * 180) / Math.PI) % 360 + 360) % 360;
  const labels = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const idx = Math.round(deg / 45) % 8;
  return { deg: Math.round(deg) % 360, label: labels[idx] };
}

function formatGear(gear) {
  if (gear === "R" || gear === -1 || gear === "r") return "R";
  if (gear === "N" || gear === 0 || gear === null || gear === undefined) return "N";
  const num = Math.round(Number(gear));
  if (!Number.isFinite(num) || num <= 0) return "N";
  return String(Math.min(6, num));
}

function buildTachTicks() {
  const parts = [];
  const totalTicks = 24;
  for (let i = 0; i <= totalTicks; i += 1) {
    const t = i / totalTicks;
    const deg = TACH_START_DEG + t * TACH_SWEEP_DEG;
    const isMajor = i % 4 === 0;
    const isRed = t >= TACH_REDLINE_START;
    const outer = polarToCartesian(TACH_CX, TACH_CY, TACH_R + 12, deg);
    const inner = polarToCartesian(TACH_CX, TACH_CY, TACH_R + (isMajor ? 4 : 8), deg);
    parts.push(
      `<line x1="${inner.x.toFixed(1)}" y1="${inner.y.toFixed(1)}" x2="${outer.x.toFixed(1)}" y2="${outer.y.toFixed(1)}" class="drive-hud__tach-tick${isMajor ? " is-major" : ""}${isRed ? " is-red" : ""}" />`
    );
  }
  return parts.join("");
}

export class DriveHud {
  constructor({
    container = null,
    onExitDrive = null,
    onSelectMode = null,
    onToggleAudio = null,
    onRespawn = null,
    onTouchControl = null,
    onOpenLandmark = null,
    onCycleCamera = null,
    onToggleRadio = null,
    onToggleFlight = null,
    onToggleGarage = null,
    onTogglePhoto = null,
    onToggleAutoDrive = null,
    onToggleRival = null,
    onTriggerEmp = null,
  } = {}) {
    this.container = container || null;
    this.onExitDrive = typeof onExitDrive === "function" ? onExitDrive : null;
    this.onSelectMode = typeof onSelectMode === "function" ? onSelectMode : null;
    this.onToggleAudio = typeof onToggleAudio === "function" ? onToggleAudio : null;
    this.onRespawn = typeof onRespawn === "function" ? onRespawn : null;
    this.onTouchControl = typeof onTouchControl === "function" ? onTouchControl : null;
    this.onOpenLandmark = typeof onOpenLandmark === "function" ? onOpenLandmark : null;
    this.onCycleCamera = typeof onCycleCamera === "function" ? onCycleCamera : null;
    this.onToggleRadio = typeof onToggleRadio === "function" ? onToggleRadio : null;
    this.onToggleFlight = typeof onToggleFlight === "function" ? onToggleFlight : null;
    this.onToggleGarage = typeof onToggleGarage === "function" ? onToggleGarage : null;
    this.onTogglePhoto = typeof onTogglePhoto === "function" ? onTogglePhoto : null;
    this.onToggleAutoDrive = typeof onToggleAutoDrive === "function" ? onToggleAutoDrive : null;
    this.onToggleRival = typeof onToggleRival === "function" ? onToggleRival : null;
    this.onTriggerEmp = typeof onTriggerEmp === "function" ? onTriggerEmp : null;

    this.active = false;
    this.mode = "voltage";
    this.audioEnabled = false;
    this.radioEnabled = false;
    this.cameraMode = "chase";
    this.flightActive = false;
    this._gateFlashUntil = 0;
    this._gateFlashText = "";
    this.speedUnit = "MPH";
    try {
      const savedUnit = typeof window !== "undefined" ? window.localStorage?.getItem("driveSpeedUnit") : null;
      if (savedUnit === "KM/H" || savedUnit === "MPH") this.speedUnit = savedUnit;
    } catch {
      // Ignore storage access errors
    }
    this._lastSpeedKmh = 0;
    this.disposed = false;

    this.root = null;
    this.ownsRoot = false;
    this.mountedNodes = [];
    this.canvas = null;
    this.ctx = null;
    this.canvasDpr = 1;
    this.palette = null;
    this.reducedMotion = false;

    this.modeButtons = new Map();
    this.touchButtons = [];
    this.activeTouchPointers = new Map();
    this.touchCounts = new Map();
    this.refs = {};

    // Dirty-check cache to prevent unnecessary DOM writes
    this.cache = {
      districtKey: "",
      weatherLabel: "",
      speedText: "",
      gearText: "",
      rpmDash: -1,
      rpmRedline: null,
      boostPct: -1,
      boosting: null,
      drifting: null,
      braking: null,
      compassText: "",
      coordsText: "",
      landmarkId: "",
      circuitText: "",
      driftText: "",
      altText: "",
      flightActive: null,
      autoDrive: null,
      rivalActive: null,
      rivalText: "",
    };

    this._nearbyLandmark = null;
    this._radarPhase = 0;
    this._lastFrameTime = 0;
    this._listeners = [];

    this._mediaMotion = null;
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      this._mediaMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
      this.reducedMotion = this._mediaMotion.matches;
      const onMotionChange = (ev) => {
        this.reducedMotion = Boolean(ev.matches);
      };
      this._mediaMotion.addEventListener?.("change", onMotionChange);
      this._listeners.push(() => this._mediaMotion?.removeEventListener?.("change", onMotionChange));
    }

    if (!this.container) return;

    this._buildDom();
    this._bindEvents();
    this._setupCanvas();
    this.setMode(this.mode);
    this.setAudioEnabled(this.audioEnabled);
    this.setActive(false);
  }

  _buildDom() {
    const trackPath = describeArc(TACH_CX, TACH_CY, TACH_R, TACH_START_DEG, TACH_START_DEG + TACH_SWEEP_DEG);
    const redlineStartDeg = TACH_START_DEG + TACH_SWEEP_DEG * TACH_REDLINE_START;
    const redlinePath = describeArc(TACH_CX, TACH_CY, TACH_R, redlineStartDeg, TACH_START_DEG + TACH_SWEEP_DEG);
    const ticksMarkup = buildTachTicks();

    const modeBtnsMarkup = MODE_ORDER.map((modeId) => {
      const m = MODES[modeId];
      if (!m) return "";
      return `<button type="button" class="drive-hud__mode-btn" data-drive-mode="${modeId}" aria-pressed="false" title="${m.label} (${m.shortcut})">${m.shortcut}</button>`;
    }).join("");

    const usesContainerAsRoot = Boolean(this.container.classList?.contains("drive-hud"));
    let root;
    if (usesContainerAsRoot) {
      root = this.container;
      root.innerHTML = "";
      this.ownsRoot = false;
    } else {
      root = document.createElement("div");
      root.className = "drive-hud";
      this.ownsRoot = true;
    }

    root.setAttribute("role", "region");
    root.setAttribute("aria-label", "Free Drive HUD Telemetry");
    root.setAttribute("aria-hidden", "true");

    root.innerHTML = `
      <div class="drive-hud__cluster drive-hud__tl">
        <div class="drive-hud__panel drive-hud__district">
          <div class="drive-hud__eyebrow">
            <span class="drive-hud__live-dot" aria-hidden="true"></span>
            <span class="drive-hud__eyebrow-text">SECTOR // FREE DRIVE</span>
          </div>
          <div class="drive-hud__district-name" data-ref="districtName">EDEN FALLS</div>
          <div class="drive-hud__district-sub" data-ref="districtSub">CASCADE BOULEVARD</div>
        </div>
        <div class="drive-hud__circuit" data-ref="circuitPill">
          <span class="drive-hud__circuit-gate" data-ref="circuitText">GATE 0/6</span>
          <span class="drive-hud__circuit-rival" data-ref="rivalBadge" hidden>RIVAL +00M</span>
          <span class="drive-hud__circuit-auto" data-ref="autoBadge" hidden>AUTOPILOT</span>
          <span class="drive-hud__circuit-alt" data-ref="altText" hidden>ALT 000M</span>
          <span class="drive-hud__circuit-drift" data-ref="driftText" hidden></span>
        </div>
        <div class="drive-hud__hints" data-ref="hintsBar" aria-label="Driving controls">
          <span><kbd>WASD</kbd> Drive</span>
          <span class="drive-hud__sep" aria-hidden="true">·</span>
          <span><kbd>U</kbd> Auto</span>
          <span class="drive-hud__sep" aria-hidden="true">·</span>
          <span><kbd>B</kbd> Rival</span>
          <span class="drive-hud__sep" aria-hidden="true">·</span>
          <span><kbd>X</kbd> Scan</span>
          <span class="drive-hud__sep" aria-hidden="true">·</span>
          <span><kbd>SPACE</kbd> Drift</span>
          <span class="drive-hud__sep" aria-hidden="true">·</span>
          <span><kbd>SHIFT</kbd> Boost</span>
          <span class="drive-hud__sep" aria-hidden="true">·</span>
          <span><kbd>T</kbd> Fly</span>
          <span class="drive-hud__sep" aria-hidden="true">·</span>
          <span><kbd>G</kbd> Garage</span>
          <span class="drive-hud__sep" aria-hidden="true">·</span>
          <span><kbd>P</kbd> Photo</span>
          <span class="drive-hud__sep" aria-hidden="true">·</span>
          <span><kbd>C</kbd> Cam</span>
          <span class="drive-hud__sep" aria-hidden="true">·</span>
          <span><kbd>V</kbd> Radio</span>
          <span class="drive-hud__sep" aria-hidden="true">·</span>
          <span><kbd>H</kbd> Horn</span>
        </div>
      </div>

      <button type="button" class="drive-hud__landmark-prompt" data-ref="landmarkPrompt" hidden>
        <kbd>F</kbd>
        <span class="drive-hud__landmark-action" data-ref="landmarkAction">OPEN LINK</span>
        <span class="drive-hud__sep" aria-hidden="true">·</span>
        <strong class="drive-hud__landmark-name" data-ref="landmarkName"></strong>
      </button>

      <div class="drive-hud__cluster drive-hud__tr">
        <div class="drive-hud__weather-pill">
          <span class="drive-hud__weather-dot" aria-hidden="true"></span>
          <span class="drive-hud__weather-text" data-ref="weatherLabel">FREE DRIVE // LIGHT RAIN</span>
        </div>
        <div class="drive-hud__actions">
          <div class="drive-hud__mode-group" role="group" aria-label="World mode">
            ${modeBtnsMarkup}
          </div>
          <button type="button" class="drive-hud__btn drive-hud__btn--autodrive" data-action="autodrive" aria-pressed="false" title="Toggle Auto-Drive City Cruise (U)">
            <span data-ref="autoLabel">AUTO DRIVE</span>
          </button>
          <button type="button" class="drive-hud__btn drive-hud__btn--rival" data-action="rival" aria-pressed="false" title="Toggle Cyber-Rival Ghost Race (B)">
            <span data-ref="rivalLabel">RIVAL</span>
          </button>
          <button type="button" class="drive-hud__btn drive-hud__btn--emp" data-action="emp" title="Trigger Tactical LiDAR Scan Pulse (X)">
            PING
          </button>
          <button type="button" class="drive-hud__btn drive-hud__btn--flight" data-action="flight" aria-pressed="false" title="Toggle Spinner VTOL Flight (T)">
            <span data-ref="flightLabel">FLIGHT</span>
          </button>
          <button type="button" class="drive-hud__btn drive-hud__btn--garage" data-action="garage" title="Open Garage & Atmosphere Studio (G)">
            GARAGE
          </button>
          <button type="button" class="drive-hud__btn drive-hud__btn--photo" data-action="photo" title="Freeze-Frame Photo Studio (P)">
            PHOTO
          </button>
          <button type="button" class="drive-hud__btn drive-hud__btn--cam" data-action="camera" title="Cycle camera view (C)">
            <span data-ref="cameraLabel">CAM: CHASE</span>
          </button>
          <button type="button" class="drive-hud__btn drive-hud__btn--radio" data-action="radio" aria-pressed="false" title="Toggle Synthwave Radio (V)">
            <span data-ref="radioLabel">RADIO</span>
          </button>
          <button type="button" class="drive-hud__btn drive-hud__btn--sfx" data-action="audio" aria-pressed="false" title="Toggle audio synthesis">
            <svg class="drive-hud__icon" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M2.5 6.2H5.2L8.6 3.2V12.8L5.2 9.8H2.5V6.2Z" fill="currentColor"></path>
              <path class="drive-hud__icon-wave" d="M10.8 5.2C11.9 6.1 11.9 9.9 10.8 10.8M12.6 3.4C14.7 5.2 14.7 10.8 12.6 12.6" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"></path>
              <path class="drive-hud__icon-mute" d="M10.6 5.6L14.2 10.4M14.2 5.6L10.6 10.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"></path>
            </svg>
            <span data-ref="audioLabel">SFX</span>
          </button>
          <button type="button" class="drive-hud__btn drive-hud__btn--respawn" data-action="respawn" title="Respawn vehicle (R)">
            RESPAWN <kbd>R</kbd>
          </button>
          <button type="button" class="drive-hud__btn drive-hud__btn--exit" data-action="exit" title="Exit Free Drive (E)">
            EXIT DRIVE <kbd>E</kbd>
          </button>
        </div>
      </div>

      <div class="drive-hud__cluster drive-hud__bl">
        <div class="drive-hud__minimap-wrap">
          <canvas class="drive-hud__minimap-canvas" width="${MINIMAP_SIZE}" height="${MINIMAP_SIZE}" aria-label="Live radar minimap"></canvas>
          <div class="drive-hud__minimap-ring" aria-hidden="true"></div>
          <div class="drive-hud__minimap-meta">
            <span class="drive-hud__compass" data-ref="compass">N 000°</span>
            <span class="drive-hud__coords" data-ref="coords">00, 00</span>
          </div>
        </div>
      </div>

      <div class="drive-hud__cluster drive-hud__br">
        <div class="drive-hud__panel drive-hud__tach" data-ref="tachPanel">
          <div class="drive-hud__status-row">
            <span class="drive-hud__status-pill drive-hud__status-pill--drift" data-ref="driftPill">DRIFT</span>
            <span class="drive-hud__status-pill drive-hud__status-pill--brake" data-ref="brakePill">BRK</span>
            <span class="drive-hud__status-pill drive-hud__status-pill--boost" data-ref="boostPill">NITRO</span>
          </div>
          <div class="drive-hud__gauge">
            <svg class="drive-hud__gauge-svg" viewBox="0 0 220 176" aria-hidden="true">
              <defs>
                <linearGradient id="driveHudRpmGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" style="stop-color: var(--accent-primary, #fcee09);"></stop>
                  <stop offset="76%" style="stop-color: var(--accent-primary, #fcee09);"></stop>
                  <stop offset="100%" style="stop-color: var(--accent-secondary, #ff003c);"></stop>
                </linearGradient>
              </defs>
              <g class="drive-hud__tach-ticks">${ticksMarkup}</g>
              <path d="${trackPath}" class="drive-hud__tach-track" fill="none" />
              <path d="${redlinePath}" class="drive-hud__tach-redline" fill="none" />
              <path d="${trackPath}" class="drive-hud__tach-arc" data-ref="rpmArc" fill="none" stroke="url(#driveHudRpmGrad)" stroke-dasharray="${TACH_ARC_LENGTH.toFixed(2)}" stroke-dashoffset="${TACH_ARC_LENGTH.toFixed(2)}" />
            </svg>
            <div class="drive-hud__readout">
              <div class="drive-hud__speed" data-ref="speed">000</div>
              <div class="drive-hud__unit-row">
                <button type="button" class="drive-hud__unit" data-action="unit" data-ref="speedUnit" title="Toggle MPH / KM/H" aria-label="Speed unit MPH, click to toggle">${this.speedUnit}</button>
                <span class="drive-hud__gear" data-ref="gear">1</span>
              </div>
            </div>
          </div>
          <div class="drive-hud__boost">
            <span class="drive-hud__boost-label">BOOST</span>
            <div class="drive-hud__boost-track">
              <div class="drive-hud__boost-fill" data-ref="boostFill" style="transform: scaleX(1);"></div>
            </div>
          </div>
        </div>
      </div>

      <div class="drive-hud__touch" aria-label="Touch driving controls">
        <div class="drive-hud__touch-group drive-hud__touch-group--left">
          <button type="button" class="drive-hud__touch-btn drive-hud__touch-btn--steer" data-touch="left" aria-label="Steer left">◀</button>
          <button type="button" class="drive-hud__touch-btn drive-hud__touch-btn--steer" data-touch="right" aria-label="Steer right">▶</button>
        </div>
        <div class="drive-hud__touch-group drive-hud__touch-group--right">
          <div class="drive-hud__touch-subrow">
            <button type="button" class="drive-hud__touch-btn drive-hud__touch-btn--aux" data-touch="drift" aria-label="Drift">DRIFT</button>
            <button type="button" class="drive-hud__touch-btn drive-hud__touch-btn--boost" data-touch="boost" aria-label="Nitro boost">NITRO</button>
          </div>
          <div class="drive-hud__touch-subrow">
            <button type="button" class="drive-hud__touch-btn drive-hud__touch-btn--brake" data-touch="brake" aria-label="Brake">BRK</button>
            <button type="button" class="drive-hud__touch-btn drive-hud__touch-btn--gas" data-touch="throttle" aria-label="Throttle">GAS</button>
          </div>
        </div>
      </div>
    `;

    if (this.ownsRoot) {
      this.container.appendChild(root);
      this.mountedNodes = [];
    } else {
      this.mountedNodes = Array.from(root.childNodes);
    }
    this.root = root;
    this.canvas = root.querySelector(".drive-hud__minimap-canvas");

    for (const el of root.querySelectorAll("[data-ref]")) {
      this.refs[el.dataset.ref] = el;
    }

    for (const btn of root.querySelectorAll("[data-drive-mode]")) {
      this.modeButtons.set(btn.dataset.driveMode, btn);
    }

    this.refs.exitBtn = root.querySelector('[data-action="exit"]');
    this.refs.audioBtn = root.querySelector('[data-action="audio"]');
    this.refs.autoBtn = root.querySelector('[data-action="autodrive"]');
    this.refs.rivalBtn = root.querySelector('[data-action="rival"]');
    this.refs.empBtn = root.querySelector('[data-action="emp"]');
    this.refs.flightBtn = root.querySelector('[data-action="flight"]');
    this.refs.garageBtn = root.querySelector('[data-action="garage"]');
    this.refs.photoBtn = root.querySelector('[data-action="photo"]');
    this.refs.cameraBtn = root.querySelector('[data-action="camera"]');
    this.refs.radioBtn = root.querySelector('[data-action="radio"]');
    this.refs.touchDriftBtn = root.querySelector('[data-touch="drift"]');
    this.refs.touchBrakeBtn = root.querySelector('[data-touch="brake"]');
    this.refs.respawnBtn = root.querySelector('[data-action="respawn"]');
    this.refs.speedUnitBtn = root.querySelector('[data-action="unit"]');
    this.refs.steerGroup = root.querySelector(".drive-hud__touch-group--left");
    this.refs.steerLeftBtn = root.querySelector('[data-touch="left"]');
    this.refs.steerRightBtn = root.querySelector('[data-touch="right"]');
    this.touchButtons = Array.from(root.querySelectorAll("[data-touch]"));
    this.palette = readThemePalette(this.root);
  }

  _bindEvents() {
    if (!this.root) return;

    const addListener = (target, type, handler, opts) => {
      if (!target) return;
      target.addEventListener(type, handler, opts);
      this._listeners.push(() => target.removeEventListener(type, handler, opts));
    };

    if (this.refs.exitBtn) {
      addListener(this.refs.exitBtn, "click", () => this.onExitDrive?.());
    }
    if (this.refs.audioBtn) {
      addListener(this.refs.audioBtn, "click", () => this.onToggleAudio?.());
    }
    if (this.refs.cameraBtn) {
      addListener(this.refs.cameraBtn, "click", () => this.onCycleCamera?.());
    }
    if (this.refs.flightBtn) {
      addListener(this.refs.flightBtn, "click", () => this.onToggleFlight?.());
    }
    if (this.refs.autoBtn) {
      addListener(this.refs.autoBtn, "click", () => this.onToggleAutoDrive?.());
    }
    if (this.refs.rivalBtn) {
      addListener(this.refs.rivalBtn, "click", () => this.onToggleRival?.());
    }
    if (this.refs.empBtn) {
      addListener(this.refs.empBtn, "click", () => this.onTriggerEmp?.());
    }
    if (this.refs.garageBtn) {
      addListener(this.refs.garageBtn, "click", () => this.onToggleGarage?.());
    }
    if (this.refs.photoBtn) {
      addListener(this.refs.photoBtn, "click", () => this.onTogglePhoto?.());
    }
    if (this.refs.radioBtn) {
      addListener(this.refs.radioBtn, "click", () => this.onToggleRadio?.());
    }
    if (this.refs.respawnBtn) {
      addListener(this.refs.respawnBtn, "click", () => this.onRespawn?.());
    }
    if (this.refs.speedUnitBtn) {
      addListener(this.refs.speedUnitBtn, "click", () => this.toggleSpeedUnit());
    }
    if (this.refs.landmarkPrompt) {
      addListener(this.refs.landmarkPrompt, "click", () => {
        const lm = this._nearbyLandmark;
        if (!lm) return;
        if (this.onOpenLandmark) {
          this.onOpenLandmark(lm);
        } else if (lm.url && /^https?:\/\//i.test(lm.url)) {
          window.open(lm.url, "_blank", "noopener,noreferrer");
        }
      });
    }

    for (const [modeId, btn] of this.modeButtons.entries()) {
      addListener(btn, "click", () => this.onSelectMode?.(modeId));
    }

    // Slide-steering on the left thumb pad pair so sliding Left <-> Right switches seamlessly
    const steerGroup = this.refs.steerGroup;
    const leftBtn = this.refs.steerLeftBtn;
    const rightBtn = this.refs.steerRightBtn;
    if (steerGroup && leftBtn && rightBtn) {
      const resolveSteer = (clientX) => {
        const leftRect = leftBtn.getBoundingClientRect();
        const rightRect = rightBtn.getBoundingClientRect();
        const midpoint = (leftRect.right + rightRect.left) * 0.5;
        return clientX < midpoint
          ? { control: "left", btn: leftBtn }
          : { control: "right", btn: rightBtn };
      };

      addListener(steerGroup, "pointerdown", (ev) => {
        ev.preventDefault();
        steerGroup.setPointerCapture?.(ev.pointerId);
        const target = resolveSteer(ev.clientX);
        this._pressTouchPointer(ev.pointerId, target.control, target.btn);
      });

      addListener(steerGroup, "pointermove", (ev) => {
        if (!this.activeTouchPointers.has(ev.pointerId)) return;
        ev.preventDefault();
        const target = resolveSteer(ev.clientX);
        this._switchTouchPointer(ev.pointerId, target.control, target.btn);
      });

      const releaseSteer = (ev) => {
        if (!this.activeTouchPointers.has(ev.pointerId)) return;
        this._releaseTouchPointer(ev.pointerId);
      };
      addListener(steerGroup, "pointerup", releaseSteer);
      addListener(steerGroup, "pointercancel", releaseSteer);
      addListener(steerGroup, "lostpointercapture", releaseSteer);
      addListener(steerGroup, "contextmenu", (ev) => ev.preventDefault());
    }

    // Independent multi-touch pads on the right (throttle, brake, drift, boost)
    for (const btn of this.touchButtons) {
      const control = btn.dataset.touch;
      if (!TOUCH_CONTROLS.includes(control) || control === "left" || control === "right") {
        continue;
      }

      addListener(btn, "pointerdown", (ev) => {
        ev.preventDefault();
        btn.setPointerCapture?.(ev.pointerId);
        this._pressTouchPointer(ev.pointerId, control, btn);
      });

      const release = (ev) => {
        this._releaseTouchPointer(ev.pointerId);
      };
      addListener(btn, "pointerup", release);
      addListener(btn, "pointercancel", release);
      addListener(btn, "lostpointercapture", release);
      addListener(btn, "contextmenu", (ev) => ev.preventDefault());
    }

    if (typeof window !== "undefined") {
      addListener(window, "resize", () => this._setupCanvas());
      addListener(window, "blur", () => this._releaseAllTouch());
    }
    if (typeof document !== "undefined") {
      addListener(document, "visibilitychange", () => {
        if (document.hidden) this._releaseAllTouch();
      });
    }
  }

  _pressTouchPointer(pointerId, control, btn) {
    if (this.activeTouchPointers.has(pointerId)) return;
    this.activeTouchPointers.set(pointerId, { control, btn });
    btn.classList.add("is-pressed");

    const prevCount = this.touchCounts.get(control) || 0;
    this.touchCounts.set(control, prevCount + 1);
    if (prevCount === 0) {
      this.onTouchControl?.(control, true);
    }
  }

  _switchTouchPointer(pointerId, nextControl, nextBtn) {
    const entry = this.activeTouchPointers.get(pointerId);
    if (!entry) {
      this._pressTouchPointer(pointerId, nextControl, nextBtn);
      return;
    }
    if (entry.control === nextControl) return;

    // Release previous control cleanly
    entry.btn.classList.remove("is-pressed");
    const oldCount = this.touchCounts.get(entry.control) || 0;
    const nextOldCount = Math.max(0, oldCount - 1);
    this.touchCounts.set(entry.control, nextOldCount);
    if (nextOldCount === 0) {
      this.onTouchControl?.(entry.control, false);
    }

    // Activate new control cleanly
    this.activeTouchPointers.set(pointerId, { control: nextControl, btn: nextBtn });
    nextBtn.classList.add("is-pressed");
    const newCount = this.touchCounts.get(nextControl) || 0;
    this.touchCounts.set(nextControl, newCount + 1);
    if (newCount === 0) {
      this.onTouchControl?.(nextControl, true);
    }
  }

  _releaseTouchPointer(pointerId) {
    const entry = this.activeTouchPointers.get(pointerId);
    if (!entry) return;
    this.activeTouchPointers.delete(pointerId);
    entry.btn.classList.remove("is-pressed");

    const prevCount = this.touchCounts.get(entry.control) || 0;
    const nextCount = Math.max(0, prevCount - 1);
    this.touchCounts.set(entry.control, nextCount);
    if (nextCount === 0) {
      this.onTouchControl?.(entry.control, false);
    }
  }

  _releaseAllTouch() {
    if (this.activeTouchPointers.size === 0 && this.touchCounts.size === 0) return;
    for (const btn of this.touchButtons) {
      btn.classList.remove("is-pressed");
    }
    this.activeTouchPointers.clear();
    for (const [control, count] of this.touchCounts.entries()) {
      if (count > 0) {
        this.onTouchControl?.(control, false);
      }
    }
    this.touchCounts.clear();
  }

  _setupCanvas() {
    if (!this.canvas) return;
    const dpr = Math.min(2, Math.max(1, (typeof window !== "undefined" && window.devicePixelRatio) || 1));
    this.canvasDpr = dpr;
    this.canvas.width = Math.round(MINIMAP_SIZE * dpr);
    this.canvas.height = Math.round(MINIMAP_SIZE * dpr);
    this.ctx = this.canvas.getContext("2d");
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  setActive(active) {
    if (this.disposed || !this.root) return;
    const next = Boolean(active);
    this.active = next;
    this.root.classList.toggle("is-active", next);
    this.root.setAttribute("aria-hidden", next ? "false" : "true");
    if (next) {
      this.palette = readThemePalette(this.root);
      this._lastFrameTime = 0;
    } else {
      this._releaseAllTouch();
      this._setNearbyLandmark(null);
    }
  }

  _setNearbyLandmark(lm) {
    const valid = lm && lm.id ? lm : null;
    const nextId = valid ? String(valid.id) : "";
    if (nextId === this.cache.landmarkId) return;

    this.cache.landmarkId = nextId;
    this._nearbyLandmark = valid;

    const btn = this.refs.landmarkPrompt;
    if (!btn) return;

    if (!valid) {
      btn.hidden = true;
      return;
    }

    const actionText = `OPEN ${String(valid.linkText || "LINK").toUpperCase()}`;
    const nameText = String(valid.name || valid.id);
    if (this.refs.landmarkAction) this.refs.landmarkAction.textContent = actionText;
    if (this.refs.landmarkName) this.refs.landmarkName.textContent = nameText;
    btn.style.setProperty("--landmark-color", valid.color || "var(--accent-primary, #fcee09)");
    btn.setAttribute("aria-label", `${actionText} — ${nameText}`);
    btn.hidden = false;
  }

  setMode(modeId) {
    if (this.disposed || !this.root) return;
    const nextMode = MODES[modeId] ? modeId : "voltage";
    this.mode = nextMode;
    this.root.dataset.mode = nextMode;

    for (const [id, btn] of this.modeButtons.entries()) {
      const isCurrent = id === nextMode;
      btn.classList.toggle("is-active", isCurrent);
      btn.setAttribute("aria-pressed", isCurrent ? "true" : "false");
    }

    // Re-sample CSS custom properties after theme transition tick
    this.palette = readThemePalette(this.root);
  }

  toggleSpeedUnit() {
    if (this.disposed) return this.speedUnit;
    this.speedUnit = this.speedUnit === "MPH" ? "KM/H" : "MPH";
    try {
      typeof window !== "undefined" && window.localStorage?.setItem("driveSpeedUnit", this.speedUnit);
    } catch {
      // Ignore storage access errors
    }
    if (this.refs.speedUnitBtn) {
      this.refs.speedUnitBtn.textContent = this.speedUnit;
      this.refs.speedUnitBtn.setAttribute(
        "aria-label",
        `Speed unit ${this.speedUnit}, click to toggle`
      );
    }
    this.cache.speedText = "";
    this._renderSpeed(this._lastSpeedKmh);
    return this.speedUnit;
  }

  _renderSpeed(speedKmh) {
    const raw = this.speedUnit === "MPH" ? speedKmh * KMH_TO_MPH : speedKmh;
    const speedVal = Math.max(0, Math.round(raw));
    const speedText = String(Math.min(999, speedVal)).padStart(3, "0");
    if (speedText !== this.cache.speedText) {
      this.cache.speedText = speedText;
      if (this.refs.speed) this.refs.speed.textContent = speedText;
    }
  }

  setAudioEnabled(enabled) {
    if (this.disposed || !this.root) return;
    const next = Boolean(enabled);
    this.audioEnabled = next;
    if (this.refs.audioBtn) {
      this.refs.audioBtn.classList.toggle("is-enabled", next);
      this.refs.audioBtn.setAttribute("aria-pressed", next ? "true" : "false");
    }
    if (this.refs.audioLabel) {
      this.refs.audioLabel.textContent = next ? "SFX ON" : "SFX";
    }
  }

  setRadioEnabled(enabled) {
    if (this.disposed || !this.root) return;
    const next = Boolean(enabled);
    this.radioEnabled = next;
    if (this.refs.radioBtn) {
      this.refs.radioBtn.classList.toggle("is-on", next);
      this.refs.radioBtn.setAttribute("aria-pressed", next ? "true" : "false");
    }
    if (this.refs.radioLabel) {
      this.refs.radioLabel.textContent = next ? "RADIO ON" : "RADIO";
    }
  }

  setCameraMode(mode) {
    if (this.disposed || !this.root) return;
    const clean = mode === "bumper" || mode === "orbit" ? mode : "chase";
    this.cameraMode = clean;
    if (this.refs.cameraLabel) {
      this.refs.cameraLabel.textContent = `CAM: ${clean.toUpperCase()}`;
    }
  }

  flashGatePass(ev) {
    if (this.disposed || !ev) return;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    this._gateFlashUntil = now + 1800;
    const prefix = ev.isAerial ? "SKY RING" : "GATE";
    this._gateFlashText = ev.lapCompleted
      ? `LAP ${Number(ev.bestLapSec || ev.lapTimeSec || 0).toFixed(1)}S · +NITRO`
      : `${prefix} ${ev.gatesCleared}/${ev.totalGates} · +NITRO`;
    this.refs.circuitPill?.classList.add("is-flash");
  }

  update(telemetry) {
    if (this.disposed || !this.root || !telemetry) return;

    if (typeof telemetry.active === "boolean" && telemetry.active !== this.active) {
      this.setActive(telemetry.active);
    }
    if (!this.active) return;

    if (telemetry.mode && telemetry.mode !== this.mode) {
      this.setMode(telemetry.mode);
    }

    // District & sublabel
    const district = telemetry.district;
    const dName = district?.name || "EDEN FALLS";
    const dSub = district?.sublabel || "CASCADE BOULEVARD";
    const dKey = `${dName}|${dSub}`;
    if (dKey !== this.cache.districtKey) {
      this.cache.districtKey = dKey;
      if (this.refs.districtName) this.refs.districtName.textContent = dName;
      if (this.refs.districtSub) this.refs.districtSub.textContent = dSub;
    }

    // Weather label
    if (telemetry.weatherLabel && telemetry.weatherLabel !== this.cache.weatherLabel) {
      this.cache.weatherLabel = telemetry.weatherLabel;
      if (this.refs.weatherLabel) this.refs.weatherLabel.textContent = telemetry.weatherLabel;
    }

    // Speed readout (defaults to MPH; toggleable to KM/H)
    this._lastSpeedKmh = Math.max(0, Number(telemetry.speedKmh) || 0);
    this._renderSpeed(this._lastSpeedKmh);

    // Gear badge
    const gearText = formatGear(telemetry.gear);
    if (gearText !== this.cache.gearText) {
      this.cache.gearText = gearText;
      if (this.refs.gear) {
        this.refs.gear.textContent = gearText;
        this.refs.gear.classList.toggle("is-reverse", gearText === "R");
      }
    }

    // Tachometer arc
    const rpmNorm = clamp01(telemetry.rpmNorm);
    const rpmDash = Math.round((TACH_ARC_LENGTH * (1 - rpmNorm)) * 10) / 10;
    if (rpmDash !== this.cache.rpmDash && this.refs.rpmArc) {
      this.cache.rpmDash = rpmDash;
      this.refs.rpmArc.style.strokeDashoffset = String(rpmDash);
    }

    const inRedline = rpmNorm >= TACH_REDLINE_START;
    if (inRedline !== this.cache.rpmRedline && this.refs.tachPanel) {
      this.cache.rpmRedline = inRedline;
      this.refs.tachPanel.classList.toggle("is-redline", inRedline);
    }

    // Boost bar
    const boostNorm = clamp01(telemetry.boost);
    const boostPct = Math.round(boostNorm * 1000) / 1000;
    if (boostPct !== this.cache.boostPct && this.refs.boostFill) {
      this.cache.boostPct = boostPct;
      this.refs.boostFill.style.transform = `scaleX(${boostPct})`;
    }

    // Status pills
    const boosting = Boolean(telemetry.boosting);
    if (boosting !== this.cache.boosting) {
      this.cache.boosting = boosting;
      this.refs.tachPanel?.classList.toggle("is-boosting", boosting);
      this.refs.boostPill?.classList.toggle("is-on", boosting);
    }

    const drifting = Boolean(telemetry.drifting);
    if (drifting !== this.cache.drifting) {
      this.cache.drifting = drifting;
      this.refs.driftPill?.classList.toggle("is-on", drifting);
    }

    const braking = Boolean(telemetry.braking);
    if (braking !== this.cache.braking) {
      this.cache.braking = braking;
      this.refs.brakePill?.classList.toggle("is-on", braking);
    }

    // Compass & coords
    const px = Number(telemetry.x) || 0;
    const pz = Number(telemetry.z) || 0;
    const heading = Number(telemetry.heading) || 0;
    const compass = headingToCompass(heading);
    const compassText = `${compass.label} ${String(compass.deg).padStart(3, "0")}°`;
    if (compassText !== this.cache.compassText) {
      this.cache.compassText = compassText;
      if (this.refs.compass) this.refs.compass.textContent = compassText;
    }

    const coordsText = `${Math.round(px)}, ${Math.round(pz)}`;
    if (coordsText !== this.cache.coordsText) {
      this.cache.coordsText = coordsText;
      if (this.refs.coords) this.refs.coords.textContent = coordsText;
    }

    // Proximity interactive billboard prompt
    this._setNearbyLandmark(telemetry.nearbyLandmark || null);

    // Sync camera label if changed externally
    if (telemetry.cameraMode && telemetry.cameraMode !== this.cameraMode) {
      this.setCameraMode(telemetry.cameraMode);
    }

    // Sync flight mode UI, altitude badge & mobile touch button labels
    const isFlight = Boolean(telemetry.flightActive);
    const altM = Math.max(0, Math.round(Number(telemetry.altitude) || 0));
    if (isFlight !== this.cache.flightActive) {
      this.cache.flightActive = isFlight;
      this.flightActive = isFlight;
      this.refs.flightBtn?.classList.toggle("is-flight", isFlight);
      this.refs.flightBtn?.setAttribute("aria-pressed", isFlight ? "true" : "false");
      if (this.refs.flightLabel) this.refs.flightLabel.textContent = isFlight ? "VTOL ON" : "FLIGHT";
      if (this.refs.touchDriftBtn) this.refs.touchDriftBtn.textContent = isFlight ? "UP ▲" : "DRIFT";
      if (this.refs.touchBrakeBtn) this.refs.touchBrakeBtn.textContent = isFlight ? "DN ▼" : "BRK";
      if (this.refs.hintsBar) {
        this.refs.hintsBar.innerHTML = isFlight
          ? `<span><kbd>WASD</kbd> Fly</span><span class="drive-hud__sep">·</span><span><kbd>U</kbd> Auto</span><span class="drive-hud__sep">·</span><span><kbd>X</kbd> Scan</span><span class="drive-hud__sep">·</span><span><kbd>SPACE</kbd> Climb</span><span class="drive-hud__sep">·</span><span><kbd>Q</kbd> Descend</span><span class="drive-hud__sep">·</span><span><kbd>SHIFT</kbd> Afterburner</span><span class="drive-hud__sep">·</span><span><kbd>T</kbd> Land</span><span class="drive-hud__sep">·</span><span><kbd>P</kbd> Photo</span>`
          : `<span><kbd>WASD</kbd> Drive</span><span class="drive-hud__sep">·</span><span><kbd>U</kbd> Auto</span><span class="drive-hud__sep">·</span><span><kbd>B</kbd> Rival</span><span class="drive-hud__sep">·</span><span><kbd>X</kbd> Scan</span><span class="drive-hud__sep">·</span><span><kbd>SPACE</kbd> Drift</span><span class="drive-hud__sep">·</span><span><kbd>SHIFT</kbd> Boost</span><span class="drive-hud__sep">·</span><span><kbd>T</kbd> Fly</span><span class="drive-hud__sep">·</span><span><kbd>G</kbd> Garage</span><span class="drive-hud__sep">·</span><span><kbd>P</kbd> Photo</span><span class="drive-hud__sep">·</span><span><kbd>C</kbd> Cam</span><span class="drive-hud__sep">·</span><span><kbd>V</kbd> Radio</span><span class="drive-hud__sep">·</span><span><kbd>H</kbd> Horn</span>`;
      }
    }
    const isAuto = Boolean(telemetry.autoDrive);
    if (isAuto !== this.cache.autoDrive) {
      this.cache.autoDrive = isAuto;
      this.refs.autoBtn?.classList.toggle("is-on", isAuto);
      this.refs.autoBtn?.setAttribute("aria-pressed", isAuto ? "true" : "false");
      if (this.refs.autoLabel) this.refs.autoLabel.textContent = isAuto ? "AUTO ON" : "AUTO DRIVE";
      if (this.refs.autoBadge) this.refs.autoBadge.hidden = !isAuto;
    }

    const rival = telemetry.rival;
    const isRival = Boolean(rival?.active);
    if (isRival !== this.cache.rivalActive) {
      this.cache.rivalActive = isRival;
      this.refs.rivalBtn?.classList.toggle("is-on", isRival);
      this.refs.rivalBtn?.setAttribute("aria-pressed", isRival ? "true" : "false");
      if (this.refs.rivalLabel) this.refs.rivalLabel.textContent = isRival ? "RIVAL ON" : "RIVAL";
      if (this.refs.rivalBadge) this.refs.rivalBadge.hidden = !isRival;
    }
    if (isRival && this.refs.rivalBadge) {
      const gap = Math.round(Number(rival?.gapMeters) || 0);
      const rText = gap >= 0 ? `RIVAL +${gap}M` : `LEAD +${Math.abs(gap)}M`;
      if (rText !== this.cache.rivalText) {
        this.cache.rivalText = rText;
        this.refs.rivalBadge.textContent = rText;
      }
    }
    if (this.refs.altText) {
      const showAlt = isFlight || altM > 0;
      const altText = showAlt ? `VTOL · ${String(altM).padStart(2, "0")}M` : "";
      if (altText !== this.cache.altText) {
        this.cache.altText = altText;
        this.refs.altText.textContent = altText;
        this.refs.altText.hidden = !showAlt;
      }
    }

    // Circuit & drift telemetry pill
    const circuit = telemetry.circuit;
    if (circuit && this.refs.circuitPill) {
      const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
      let gateText;
      if (nowMs < this._gateFlashUntil && this._gateFlashText) {
        gateText = this._gateFlashText;
      } else {
        this.refs.circuitPill.classList.remove("is-flash");
        const cleared = circuit.gatesCleared ?? 0;
        const total = circuit.totalGates ?? 6;
        const prefix = circuit.isAerial ? "SKY RING" : "GATE";
        if (circuit.activeRun) {
          gateText = `${prefix} ${cleared}/${total} · ${(circuit.lapTimeSec || 0).toFixed(1)}s`;
        } else if (circuit.bestLapSec !== null && circuit.bestLapSec !== undefined) {
          gateText = `BEST ${circuit.bestLapSec.toFixed(1)}s · ${prefix} ${cleared}/${total}`;
        } else {
          gateText = `${prefix} ${cleared}/${total} · ${circuit.activeGate?.name || "CIRCUIT"}`;
        }
      }
      if (gateText !== this.cache.circuitText) {
        this.cache.circuitText = gateText;
        if (this.refs.circuitText) this.refs.circuitText.textContent = gateText;
      }

      const liveDrift = circuit.currentDriftPts || 0;
      const totalDrift = circuit.totalDriftScore || 0;
      const driftText =
        liveDrift > 10
          ? `DRIFT +${liveDrift}`
          : totalDrift > 0
            ? `DRIFT ${totalDrift}`
            : "";
      if (driftText !== this.cache.driftText) {
        this.cache.driftText = driftText;
        if (this.refs.driftText) {
          this.refs.driftText.textContent = driftText;
          this.refs.driftText.hidden = !driftText;
        }
      }
    }

    this._drawMinimap(telemetry, px, pz, heading);
  }

  _drawMinimap(telemetry, px, pz, heading) {
    const ctx = this.ctx;
    if (!ctx) return;

    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const dt = this._lastFrameTime ? Math.min(0.05, (now - this._lastFrameTime) / 1000) : 0.016;
    this._lastFrameTime = now;
    if (!this.reducedMotion) {
      this._radarPhase = (this._radarPhase + dt * 1.15) % (Math.PI * 2);
    }

    const palette = this.palette || readThemePalette(this.root);
    const accent = palette.accentPrimary;
    const accent2 = palette.accentSecondary;

    const r = MINIMAP_HALF - 3;
    const cityHalf = Number(telemetry.cityHalfSize) || 144;
    const roads = telemetry.roads || DEFAULT_ROADS;
    const verticalXs = Array.isArray(roads.verticalXs) ? roads.verticalXs : DEFAULT_ROADS.verticalXs;
    const horizontalZs = Array.isArray(roads.horizontalZs) ? roads.horizontalZs : DEFAULT_ROADS.horizontalZs;

    // Heading-up rotation helper: heading 0 = -Z north points UP (-Y on canvas)
    const cosH = Math.cos(heading);
    const sinH = Math.sin(heading);
    const worldToMap = (wx, wz) => {
      const dx = wx - px;
      const dz = wz - pz;
      const localRight = dx * cosH - dz * sinH;
      const localFwd = -dx * sinH - dz * cosH;
      return {
        x: MINIMAP_HALF + localRight * MINIMAP_SCALE,
        y: MINIMAP_HALF - localFwd * MINIMAP_SCALE,
      };
    };

    ctx.clearRect(0, 0, MINIMAP_SIZE, MINIMAP_SIZE);

    ctx.save();
    ctx.beginPath();
    ctx.arc(MINIMAP_HALF, MINIMAP_HALF, r, 0, Math.PI * 2);
    ctx.clip();

    // Base radar fill
    const bgGrad = ctx.createRadialGradient(MINIMAP_HALF, MINIMAP_HALF, 8, MINIMAP_HALF, MINIMAP_HALF, r);
    bgGrad.addColorStop(0, "rgba(12, 16, 26, 0.9)");
    bgGrad.addColorStop(1, "rgba(4, 6, 12, 0.96)");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, MINIMAP_SIZE, MINIMAP_SIZE);

    // Subtle radar sweep cone (center-anchored, heading-up)
    if (!this.reducedMotion) {
      ctx.save();
      ctx.translate(MINIMAP_HALF, MINIMAP_HALF);
      ctx.rotate(this._radarPhase);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, -0.52, 0);
      ctx.closePath();
      const sweepGrad = ctx.createRadialGradient(0, 0, 6, 0, 0, r);
      sweepGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
      sweepGrad.addColorStop(1, "rgba(255, 255, 255, 0.08)");
      ctx.fillStyle = sweepGrad;
      ctx.fill();
      ctx.restore();
    }

    // World-space rotated layer for city grid, roads, waterfall, landmarks, traffic
    ctx.save();
    ctx.translate(MINIMAP_HALF, MINIMAP_HALF);
    ctx.scale(MINIMAP_SCALE, MINIMAP_SCALE);
    ctx.rotate(heading);
    ctx.translate(-px, -pz);

    // City perimeter fill
    ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
    ctx.fillRect(-cityHalf, -cityHalf, cityHalf * 2, cityHalf * 2);

    // Subtle block grid outline
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 1.2 / MINIMAP_SCALE;
    ctx.strokeRect(-cityHalf, -cityHalf, cityHalf * 2, cityHalf * 2);

    // Horizontal cross-streets
    ctx.fillStyle = "rgba(185, 204, 226, 0.22)";
    for (const rz of horizontalZs) {
      ctx.fillRect(-cityHalf, rz - 8, cityHalf * 2, 16);
    }

    // Vertical streets (X = 0 is the sweeping S-curved 22m wide main boulevard)
    for (const rx of verticalXs) {
      const isMain = Math.abs(rx) < 0.5;
      if (isMain) {
        ctx.save();
        ctx.beginPath();
        for (let z = -cityHalf; z <= cityHalf; z += 8) {
          const cx = getBoulevardCenterX(z);
          if (z === -cityHalf) ctx.moveTo(cx, z);
          else ctx.lineTo(cx, z);
        }
        ctx.strokeStyle = "rgba(220, 236, 255, 0.34)";
        ctx.lineWidth = 22;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.stroke();

        ctx.strokeStyle = accent;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.35 / MINIMAP_SCALE;
        ctx.setLineDash([7, 7]);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = "rgba(185, 204, 226, 0.22)";
        ctx.fillRect(rx - 7, -cityHalf, 14, cityHalf * 2);
      }
    }

    // Elevated S-curved Shuto Expressway viaduct arcs
    for (const pts of [WORLD.VIADUCT_CURVES.viaductA, WORLD.VIADUCT_CURVES.viaductB]) {
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 1) {
        if (i === 0) ctx.moveTo(pts[i][0], pts[i][2]);
        else ctx.lineTo(pts[i][0], pts[i][2]);
      }
      ctx.strokeStyle = "rgba(255, 198, 128, 0.26)";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.restore();
    }

    // Eden Falls glowing turquoise waterfall zone
    const wf = telemetry.waterfallZone;
    if (wf && Number.isFinite(wf.x) && Number.isFinite(wf.z)) {
      const wfR = Math.max(8, Number(wf.radius) || 20);
      const wfGrad = ctx.createRadialGradient(wf.x, wf.z, 2, wf.x, wf.z, wfR);
      wfGrad.addColorStop(0, "rgba(0, 240, 255, 0.62)");
      wfGrad.addColorStop(0.55, "rgba(0, 210, 235, 0.28)");
      wfGrad.addColorStop(1, "rgba(0, 210, 235, 0)");
      ctx.fillStyle = wfGrad;
      ctx.beginPath();
      ctx.arc(wf.x, wf.z, wfR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(0, 240, 255, 0.72)";
      ctx.lineWidth = 1.4 / MINIMAP_SCALE;
      ctx.beginPath();
      ctx.arc(wf.x, wf.z, wfR * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();

    // Concentric range rings (screen space)
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 1;
    for (const frac of [0.38, 0.7]) {
      ctx.beginPath();
      ctx.arc(MINIMAP_HALF, MINIMAP_HALF, r * frac, 0, Math.PI * 2);
      ctx.stroke();
    }

    // AI traffic live amber/red dots
    if (Array.isArray(telemetry.traffic)) {
      for (const car of telemetry.traffic) {
        if (!car || !Number.isFinite(car.x) || !Number.isFinite(car.z)) continue;
        const p = worldToMap(car.x, car.z);
        const dx = p.x - MINIMAP_HALF;
        const dy = p.y - MINIMAP_HALF;
        if (dx * dx + dy * dy > (r - 2) * (r - 2)) continue;
        ctx.fillStyle = "rgba(255, 118, 48, 0.92)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 224, 178, 0.65)";
        ctx.lineWidth = 0.75;
        ctx.stroke();
      }
    }

    // Project billboard landmark diamonds (clamped cleanly to radar rim when off-range)
    if (Array.isArray(telemetry.landmarks)) {
      for (const lm of telemetry.landmarks) {
        if (!lm || !Number.isFinite(lm.x) || !Number.isFinite(lm.z)) continue;
        const p = worldToMap(lm.x, lm.z);
        let mx = p.x;
        let my = p.y;
        const dx = mx - MINIMAP_HALF;
        const dy = my - MINIMAP_HALF;
        const dist = Math.hypot(dx, dy);
        const maxDist = r - 9;
        const clamped = dist > maxDist;
        if (clamped && dist > 0.001) {
          mx = MINIMAP_HALF + (dx / dist) * maxDist;
          my = MINIMAP_HALF + (dy / dist) * maxDist;
        }
        const color = lm.color || accent;
        const size = clamped ? 3.8 : 4.8;
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = color;
        ctx.globalAlpha = clamped ? 0.65 : 0.96;
        ctx.shadowColor = color;
        ctx.shadowBlur = clamped ? 4 : 8;
        ctx.fillRect(-size / 2, -size / 2, size, size);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(8, 10, 18, 0.9)";
        ctx.lineWidth = 1;
        ctx.strokeRect(-size / 2, -size / 2, size, size);
        ctx.restore();
      }
    }

    // Active next Speed Gate pulsing target ring (clamped to radar edge when far away)
    const ag = telemetry.circuit?.activeGate;
    if (ag && Number.isFinite(ag.x) && Number.isFinite(ag.z)) {
      const p = worldToMap(ag.x, ag.z);
      let gx = p.x;
      let gy = p.y;
      const dx = gx - MINIMAP_HALF;
      const dy = gy - MINIMAP_HALF;
      const dist = Math.hypot(dx, dy);
      const maxDist = r - 11;
      if (dist > maxDist && dist > 0.001) {
        gx = MINIMAP_HALF + (dx / dist) * maxDist;
        gy = MINIMAP_HALF + (dy / dist) * maxDist;
      }
      const pulse = this.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(this._radarPhase * 4.5);
      ctx.save();
      ctx.strokeStyle = "#38f4ff";
      ctx.lineWidth = 1.8;
      ctx.globalAlpha = 0.65 + 0.35 * pulse;
      ctx.beginPath();
      ctx.arc(gx, gy, 5.2 + pulse * 3.0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(gx, gy, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Cyber-Rival glowing magenta diamond blip (clamped cleanly to radar rim)
    const rv = telemetry.rival;
    if (rv && rv.active && Number.isFinite(rv.x) && Number.isFinite(rv.z)) {
      const p = worldToMap(rv.x, rv.z);
      let rx = p.x;
      let ry = p.y;
      const dx = rx - MINIMAP_HALF;
      const dy = ry - MINIMAP_HALF;
      const dist = Math.hypot(dx, dy);
      const maxDist = r - 10;
      if (dist > maxDist && dist > 0.001) {
        rx = MINIMAP_HALF + (dx / dist) * maxDist;
        ry = MINIMAP_HALF + (dy / dist) * maxDist;
      }
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(Math.PI / 4);
      ctx.shadowColor = "#ff2a85";
      ctx.shadowBlur = 9;
      ctx.fillStyle = "#ff2a85";
      ctx.fillRect(-4.2, -4.2, 8.4, 8.4);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.25;
      ctx.strokeRect(-4.2, -4.2, 8.4, 8.4);
      ctx.restore();
    }

    // Center player chevron (always pointing up)
    ctx.save();
    ctx.translate(MINIMAP_HALF, MINIMAP_HALF);
    ctx.shadowColor = accent;
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
    ctx.lineTo(6.2, 6.2);
    ctx.lineTo(0, 3.1);
    ctx.lineTo(-6.2, 6.2);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Crisp outer rim + rotating North tick
    ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(MINIMAP_HALF, MINIMAP_HALF, r, 0, Math.PI * 2);
    ctx.stroke();

    // Accent upper forward arc indicator
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(MINIMAP_HALF, MINIMAP_HALF, r, -Math.PI / 2 - 0.36, -Math.PI / 2 + 0.36);
    ctx.stroke();

    // North marker pinned on bezel rim
    const northAngle = -Math.PI / 2 + heading;
    const nx = MINIMAP_HALF + Math.cos(northAngle) * (r - 1);
    const ny = MINIMAP_HALF + Math.sin(northAngle) * (r - 1);
    ctx.save();
    ctx.fillStyle = accent2;
    ctx.beginPath();
    ctx.arc(nx, ny, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("N", nx, ny + 0.4);
    ctx.restore();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this._releaseAllTouch();
    for (const off of this._listeners) {
      try {
        off();
      } catch {
        // Ignore teardown errors
      }
    }
    this._listeners = [];
    if (this.root) {
      if (this.ownsRoot && this.root.parentNode) {
        this.root.parentNode.removeChild(this.root);
      } else {
        for (const node of this.mountedNodes) {
          if (node.parentNode === this.root) {
            this.root.removeChild(node);
          }
        }
        this.root.classList.remove("is-active");
        this.root.setAttribute("aria-hidden", "true");
        delete this.root.dataset.mode;
      }
    }
    this.mountedNodes = [];
    this.root = null;
    this.canvas = null;
    this.ctx = null;
    this.modeButtons.clear();
    this.touchButtons = [];
    this.refs = {};
  }
}
