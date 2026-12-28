import "../styles/reset.css";
import "../styles/tokens.css";
import "../styles/themes.css";
import "../styles/layout.css";
import "../styles/transitions.css";
import "../styles/command-deck.css";
import "../styles/drive-hud.css";
import "../styles/garage-studio.css";

import { WorldEngine } from "../scene/world-engine.js";
import { getBoulevardCenterX, getBoulevardSlope } from "../scene/contracts.js";
import { AtmosphereEngine } from "./atmosphere.js";
import { CyberAudioEngine } from "./audio-synth.js";
import { CommandDeck } from "./command-deck.js";
import { DriveHud } from "./drive-hud.js";
import { GarageStudio } from "./garage-studio.js";
import { DEFAULT_MODE, isValidMode } from "./modes.js";
import { renderProjects } from "./projects.js";
import { ThemeController } from "./theme-controller.js";
import { TransitionEngine } from "./transitions.js";

const initClock = () => {
  const clockEl = document.querySelector("[data-hud-clock]");
  if (!clockEl) return;

  const update = () => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    clockEl.textContent = `${hh}:${mm}:${ss}`;
  };

  update();
  window.setInterval(update, 1000);
};

const initScrollSpy = () => {
  const navLinks = Array.from(document.querySelectorAll("[data-nav-link]"));
  const sections = ["home", "projects", "about"]
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  if (!navLinks.length || !sections.length || !("IntersectionObserver" in window)) {
    return;
  }

  const setActive = (id) => {
    navLinks.forEach((link) => {
      if (link.dataset.navLink === id) {
        link.setAttribute("aria-current", "true");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  };

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
      if (visible.length > 0) {
        setActive(visible[0].target.id);
      }
    },
    {
      rootMargin: "-35% 0px -45% 0px",
      threshold: [0.1, 0.35, 0.6],
    }
  );

  sections.forEach((section) => observer.observe(section));
};

const createRenderer = (canvas, startMode, options) => {
  try {
    const worldEngine = new WorldEngine(canvas, startMode, options);
    document.documentElement.dataset.backend = "webgl2";
    return { engine: worldEngine, backend: "THREE_WEBGL2" };
  } catch (err) {
    console.warn("Three.js WebGL2 unavailable, falling back to Canvas2D:", err);
    const fallback = new AtmosphereEngine(canvas, startMode);
    document.documentElement.dataset.backend = "canvas2d";
    return { engine: fallback, backend: "CANVAS2D" };
  }
};

const boot = () => {
  const root = document.documentElement;
  const projectViz = renderProjects();

  const canvas = document.getElementById("atmosphere-canvas");
  const initialTheme = root.dataset.theme;
  const startMode = isValidMode(initialTheme) ? initialTheme : DEFAULT_MODE;

  let driveActive = false;
  let driveHud = null;
  const audio = new CyberAudioEngine(startMode);
  const transitions = new TransitionEngine();

  const { engine: renderer, backend } = createRenderer(canvas, startMode, {
    onDriveTelemetry: (telemetry) => {
      if (!driveActive) return;
      driveHud?.update(telemetry);
      audio.updateDriveAudio?.(telemetry);
    },
    onGatePass: (gateEvent) => {
      audio.playGateChime?.(gateEvent.gatesCleared, gateEvent.lapCompleted);
      driveHud?.flashGatePass?.(gateEvent);
    },
  });

  const supportsDrive = typeof renderer.setDriveMode === "function";

  const backendEl = document.querySelector("[data-hud-backend]");
  const pipelineEl = document.querySelector("[data-hud-pipeline]");
  const fpsEl = document.querySelector("[data-hud-fps]");
  const azimuthEl = document.querySelector("[data-hud-azimuth]");
  const depthEl = document.querySelector("[data-hud-depth]");
  const audioButtons = Array.from(document.querySelectorAll("[data-audio-toggle]"));
  const zenButtons = Array.from(document.querySelectorAll("[data-zen-toggle]"));
  const driveButtons = Array.from(document.querySelectorAll("[data-drive-toggle]"));
  const cmdOpenButtons = Array.from(document.querySelectorAll("[data-cmd-open]"));
  const driveHudRoot = document.getElementById("drive-hud-root");

  if (backendEl) backendEl.textContent = `GPU // ${backend}`;
  if (pipelineEl) pipelineEl.textContent = `${backend} // LIVE`;

  if (!supportsDrive) {
    driveButtons.forEach((btn) => {
      btn.disabled = true;
      btn.setAttribute("aria-disabled", "true");
      btn.title = "Free Drive requires WebGL2 3D mode";
    });
  }

  let zenEnabled = false;
  const setZen = (next, { silent = false } = {}) => {
    zenEnabled = Boolean(next);
    root.dataset.zen = String(zenEnabled);
    zenButtons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(zenEnabled));
    });
    if (!silent) audio.playTick();
  };

  const syncAudioButtons = (enabled) => {
    audioButtons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(enabled));
      btn.textContent = enabled ? "SFX: ON" : "SFX";
    });
    driveHud?.setAudioEnabled(enabled);
    driveHud?.setRadioEnabled?.(audio.radioEnabled);
  };

  const toggleAudio = () => {
    const enabled = audio.toggle();
    if (enabled) {
      audio.setMode(controller.currentMode);
      audio.setDriveActive?.(driveActive);
      audio.playTick();
    }
    syncAudioButtons(enabled);
  };

  const toggleRadio = () => {
    const playing = audio.toggleRadio?.();
    if (playing) {
      audio.setMode(controller.currentMode);
      audio.setDriveActive?.(driveActive);
    }
    syncAudioButtons(audio.enabled);
    driveHud?.setRadioEnabled?.(Boolean(playing));
    return Boolean(playing);
  };

  const cycleCamera = () => {
    const next = renderer.cycleCameraMode?.() || "chase";
    driveHud?.setCameraMode?.(next);
    audio.playTick();
    return next;
  };

  const honkHorn = () => {
    const ok = Boolean(renderer.triggerHorn?.());
    audio.playHorn?.();
    return ok;
  };

  let garageStudio = null;

  const toggleFlight = () => {
    if (!supportsDrive) return false;
    if (!driveActive) setDrive(true);
    const active = Boolean(renderer.toggleFlightMode?.());
    audio.playFlightTransform?.(active);
    return active;
  };

  const setFlight = (val) => {
    if (!supportsDrive) return false;
    if (val && !driveActive) setDrive(true);
    const active = Boolean(renderer.setFlightMode?.(val));
    audio.playFlightTransform?.(active);
    return active;
  };

  const toggleAutoDrive = () => {
    if (!supportsDrive) return false;
    if (!driveActive) setDrive(true);
    const active = Boolean(renderer.toggleAutoDrive?.());
    audio.playTick();
    return active;
  };

  const setAutoDrive = (val) => {
    if (!supportsDrive) return false;
    if (val && !driveActive) setDrive(true);
    return Boolean(renderer.setAutoDrive?.(val));
  };

  const toggleRival = () => {
    if (!supportsDrive) return false;
    if (!driveActive) setDrive(true);
    const active = Boolean(renderer.toggleRival?.());
    audio.playTick();
    return active;
  };

  const setRival = (val) => {
    if (!supportsDrive) return false;
    if (val && !driveActive) setDrive(true);
    return Boolean(renderer.setRivalActive?.(val));
  };

  const triggerEmpPulse = () => {
    if (!supportsDrive) return false;
    const fired = Boolean(renderer.triggerEmpPulse?.());
    if (fired) {
      audio.playEmpPulse?.();
    }
    return fired;
  };

  const toggleGarage = (forceState) => {
    if (!supportsDrive) return false;
    const next = typeof forceState === "boolean" ? forceState : !garageStudio?.garageOpen;
    if (next && !driveActive) setDrive(true);
    if (next && renderer.photoActive) setPhotoMode(false);
    garageStudio?.setGarageOpen(next);
    audio.playTick();
    return next;
  };

  const setPhotoMode = (forceState) => {
    if (!supportsDrive) return false;
    const next = typeof forceState === "boolean" ? forceState : !renderer.photoActive;
    if (next && !driveActive) setDrive(true);
    if (next) garageStudio?.setGarageOpen(false);
    const active = Boolean(renderer.setPhotoMode?.(next));
    garageStudio?.setPhotoOpen(active);
    audio.playTick();
    return active;
  };

  const snapPhoto = (plate = "AMU-26") => {
    const url = renderer.capturePhotoDataUrl?.();
    if (!url) return false;
    const a = document.createElement("a");
    a.href = url;
    a.download = `shuto-09-${String(plate || "amu-26").toLowerCase().replace(/[^a-z0-9-]+/g, "")}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  };

  garageStudio = new GarageStudio({
    onSelectLivery: (id) => {
      renderer.setCarLivery?.(id);
      audio.playTick();
    },
    onSelectUnderglow: (hex) => {
      renderer.setCarUnderglow?.(hex);
      audio.playTick();
    },
    onChangePlate: (text) => renderer.setCarPlate?.(text),
    onChangeAtmosphere: (opts) => renderer.setAtmosphereOverride?.(opts),
    onToggleFlight: () => toggleFlight(),
    onToggleAutoDrive: () => toggleAutoDrive(),
    onToggleRival: () => toggleRival(),
    onTriggerEmp: () => triggerEmpPulse(),
    onTogglePhoto: (open) => setPhotoMode(open),
    onChangePhotoParams: (params) => renderer.setPhotoParams?.(params),
    onSnapPhoto: (plate) => snapPhoto(plate),
  });

  const setDrive = (next) => {
    if (!supportsDrive) return false;
    const target = Boolean(next);
    if (target === driveActive) return driveActive;

    driveActive = target;
    if (driveActive && zenEnabled) {
      setZen(false, { silent: true });
    }

    root.dataset.drive = String(driveActive);
    driveButtons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(driveActive));
    });

    driveHud?.setActive(driveActive);
    renderer.setDriveMode?.(driveActive);
    audio.setDriveActive?.(driveActive);
    audio.playTick();

    return driveActive;
  };

  const controller = new ThemeController({
    renderer,
    transitions,
    onModeChange: (fromMode, nextMode) => {
      projectViz?.refreshColors?.();
      audio.setMode(nextMode);
      audio.playTransition(fromMode, nextMode);
      driveHud?.setMode(nextMode);
    },
  });

  driveHud = new DriveHud({
    container: driveHudRoot,
    onExitDrive: () => setDrive(false),
    onSelectMode: (mode) => controller.setMode(mode, { manual: true }),
    onToggleAudio: toggleAudio,
    onRespawn: () => renderer.respawnCar?.(),
    onTouchControl: (control, pressed) => renderer.setTouchControl?.(control, pressed),
    onCycleCamera: cycleCamera,
    onToggleRadio: toggleRadio,
    onToggleFlight: toggleFlight,
    onToggleAutoDrive: toggleAutoDrive,
    onToggleRival: toggleRival,
    onTriggerEmp: triggerEmpPulse,
    onToggleGarage: () => toggleGarage(),
    onTogglePhoto: () => setPhotoMode(),
  });
  driveHud.setMode(controller.currentMode);
  driveHud.setAudioEnabled(audio.enabled);
  driveHud.setRadioEnabled?.(Boolean(audio.radioEnabled));
  driveHud.setCameraMode?.(renderer.getCameraMode?.() || "chase");

  const deck = new CommandDeck({
    onSelectMode: (mode) => controller.setMode(mode, { manual: true }),
    onToggleDrive: () => setDrive(!driveActive),
    onRespawnCar: () => renderer.respawnCar?.(),
    onToggleRadio: toggleRadio,
    onCycleCamera: cycleCamera,
    onToggleFlight: toggleFlight,
    onToggleAutoDrive: toggleAutoDrive,
    onToggleRival: toggleRival,
    onTriggerEmp: triggerEmpPulse,
    onToggleGarage: () => toggleGarage(true),
    onTogglePhoto: () => setPhotoMode(true),
    onTeleportEdenFalls: () => {
      if (!supportsDrive) return;
      if (!driveActive) setDrive(true);
      renderer.teleportCar?.(-1.5, 14, -0.62);
    },
    onTeleportSkybridge: () => {
      if (!supportsDrive) return;
      if (!driveActive) setDrive(true);
      renderer.teleportCar?.(getBoulevardCenterX(-18), -18, Math.atan(getBoulevardSlope(-18)));
    },
    onToggleZen: () => {
      if (driveActive) return;
      setZen(!zenEnabled);
    },
    onToggleAudio: toggleAudio,
    onToggleAuto: () => controller.setAuto(!controller.autoEnabled),
    onNavigate: (sectionId) => {
      if (driveActive) setDrive(false);
      if (zenEnabled) setZen(false, { silent: true });
      const cleanId = String(sectionId || "").replace(/^#/, "");
      const target =
        (cleanId && document.getElementById(cleanId)) ||
        (sectionId ? document.querySelector(sectionId) : null);
      target?.scrollIntoView({ behavior: "smooth" });
    },
    getState: () => ({
      mode: controller.currentMode,
      zen: zenEnabled,
      audio: audio.enabled,
      radio: Boolean(audio.radioEnabled),
      auto: controller.autoEnabled,
      drive: driveActive,
      rival: Boolean(renderer.isRivalActive?.()),
    }),
    onTick: () => audio.playTick(),
  });

  audioButtons.forEach((btn) => btn.addEventListener("click", toggleAudio));
  zenButtons.forEach((btn) =>
    btn.addEventListener("click", () => {
      if (driveActive) return;
      setZen(!zenEnabled);
    })
  );
  driveButtons.forEach((btn) =>
    btn.addEventListener("click", () => {
      if (!supportsDrive) return;
      setDrive(!driveActive);
    })
  );
  cmdOpenButtons.forEach((btn) => btn.addEventListener("click", () => deck.open()));

  // Global keyboard shortcuts (ignore when typing or when Command Deck is open)
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (deck.isOpen()) return;
    const tag = e.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) {
      return;
    }

    if (e.key === "Escape") {
      if (renderer.photoActive) {
        e.preventDefault();
        setPhotoMode(false);
      } else if (garageStudio?.garageOpen) {
        e.preventDefault();
        toggleGarage(false);
      } else if (driveActive) {
        e.preventDefault();
        setDrive(false);
      }
      return;
    }

    if (e.key === "1") controller.setMode("voltage", { manual: true });
    else if (e.key === "2") controller.setMode("nocturne", { manual: true });
    else if (e.key === "3") controller.setMode("phosphor", { manual: true });
    else if (e.key === "0") controller.setMode("legacy", { manual: true });
    else if (e.key === "e" || e.key === "E") {
      if (!e.repeat && supportsDrive) {
        e.preventDefault();
        if (renderer.photoActive) setPhotoMode(false);
        if (garageStudio?.garageOpen) toggleGarage(false);
        setDrive(!driveActive);
      }
    } else if (e.key === "t" || e.key === "T") {
      if (!e.repeat && supportsDrive) {
        e.preventDefault();
        toggleFlight();
      }
    } else if (e.key === "u" || e.key === "U") {
      if (!e.repeat && supportsDrive) {
        e.preventDefault();
        toggleAutoDrive();
      }
    } else if (e.key === "b" || e.key === "B") {
      if (!e.repeat && supportsDrive) {
        e.preventDefault();
        toggleRival();
      }
    } else if (e.key === "x" || e.key === "X") {
      if (!e.repeat && supportsDrive) {
        e.preventDefault();
        triggerEmpPulse();
      }
    } else if (e.key === "g" || e.key === "G") {
      if (!e.repeat && supportsDrive) {
        e.preventDefault();
        toggleGarage();
      }
    } else if (e.key === "p" || e.key === "P") {
      if (!e.repeat && supportsDrive && driveActive) {
        e.preventDefault();
        setPhotoMode();
      }
    } else if (e.key === "r" || e.key === "R") {
      if (driveActive && !e.repeat) {
        renderer.respawnCar?.();
      }
    } else if (e.key === "a" || e.key === "A") {
      if (!driveActive) controller.setAuto(!controller.autoEnabled);
    } else if (e.key === "c" || e.key === "C") {
      if (driveActive && !e.repeat) cycleCamera();
    } else if (e.key === "v" || e.key === "V") {
      if (!e.repeat) toggleRadio();
    } else if (e.key === "h" || e.key === "H") {
      if (driveActive) {
        if (!e.repeat) honkHorn();
      } else {
        setZen(!zenEnabled);
      }
    } else if (e.key === "m" || e.key === "M") {
      toggleAudio();
    }
  });

  // Expose lightweight diagnostics & control handle
  window.__AMUHAK_WORLD__ = {
    getTelemetry: () => renderer.getTelemetry?.(),
    setDrive: (v) => setDrive(v),
    setMode: (m) => controller.setMode(m, { manual: true }),
    respawnCar: () => renderer.respawnCar?.(),
    cycleCamera: () => cycleCamera(),
    toggleRadio: () => toggleRadio(),
    honkHorn: () => honkHorn(),
    teleportCar: (x, z, h) => renderer.teleportCar?.(x, z, h),
    toggleFlight: () => toggleFlight(),
    setFlight: (v) => setFlight(v),
    toggleAutoDrive: () => toggleAutoDrive(),
    setAutoDrive: (v) => setAutoDrive(v),
    toggleRival: () => toggleRival(),
    setRival: (v) => setRival(v),
    triggerEmpPulse: () => triggerEmpPulse(),
    setLivery: (id) => {
      const ok = Boolean(renderer.setCarLivery?.(id));
      garageStudio?.syncState({ livery: id });
      return ok;
    },
    setUnderglow: (hex) => {
      renderer.setCarUnderglow?.(hex);
      garageStudio?.syncState({ underglow: hex });
    },
    setPlate: (text) => {
      const plate = renderer.setCarPlate?.(text);
      garageStudio?.syncState({ plate });
      return plate;
    },
    setAtmosphere: (opts) => {
      renderer.setAtmosphereOverride?.(opts);
      garageStudio?.syncState(opts);
    },
    toggleGarage: (v) => toggleGarage(v),
    setPhotoMode: (v) => setPhotoMode(v),
    capturePhotoDataUrl: () => renderer.capturePhotoDataUrl?.() || "",
    isDriving: () => driveActive,
  };

  // Live optical frame telemetry updater (~4Hz to keep DOM churn tiny)
  window.setInterval(() => {
    if (document.hidden) return;
    if (fpsEl) {
      const tel = renderer.getTelemetry?.();
      if (tel && Number.isFinite(tel.fps) && tel.fps > 0) {
        fpsEl.textContent = `${Math.round(tel.fps)} FPS`;
      } else {
        fpsEl.textContent = backend === "THREE_WEBGL2" ? "60 FPS" : "2D IDLE";
      }
      if (azimuthEl && tel && Number.isFinite(tel.pointerX)) {
        const azm = Math.round((((tel.pointerX % 1) + 1) % 1) * 360) % 360;
        azimuthEl.textContent = `AZM ${String(azm).padStart(3, "0")}°`;
      }
    }
    if (depthEl) {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, Math.round((window.scrollY / maxScroll) * 100)));
      depthEl.textContent = `DEPTH ${String(pct).padStart(2, "0")}%`;
    }
  }, 250);

  initClock();
  initScrollSpy();
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
