import "../styles/reset.css";
import "../styles/tokens.css";
import "../styles/themes.css";
import "../styles/layout.css";
import "../styles/transitions.css";
import "../styles/command-deck.css";

import { AtmosphereEngine } from "./atmosphere.js";
import { CyberAudioEngine } from "./audio-synth.js";
import { CommandDeck } from "./command-deck.js";
import { DEFAULT_MODE, isValidMode } from "./modes.js";
import { renderProjects } from "./projects.js";
import { ThemeController } from "./theme-controller.js";
import { TransitionEngine } from "./transitions.js";
import { WebGLEngine } from "./webgl-engine.js";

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

const createRenderer = (canvas, startMode) => {
  try {
    const glEngine = new WebGLEngine(canvas, startMode);
    document.documentElement.dataset.backend = "webgl2";
    return { engine: glEngine, backend: "WEBGL2" };
  } catch (err) {
    console.warn("WebGL2 unavailable, falling back to Canvas2D:", err);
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

  const { engine: renderer, backend } = createRenderer(canvas, startMode);
  const transitions = new TransitionEngine();
  const audio = new CyberAudioEngine();

  const backendEl = document.querySelector("[data-hud-backend]");
  const pipelineEl = document.querySelector("[data-hud-pipeline]");
  const fpsEl = document.querySelector("[data-hud-fps]");
  const azimuthEl = document.querySelector("[data-hud-azimuth]");
  const depthEl = document.querySelector("[data-hud-depth]");
  const audioButtons = Array.from(document.querySelectorAll("[data-audio-toggle]"));
  const zenButtons = Array.from(document.querySelectorAll("[data-zen-toggle]"));
  const cmdOpenButtons = Array.from(document.querySelectorAll("[data-cmd-open]"));

  if (backendEl) backendEl.textContent = `GPU // ${backend}`;
  if (pipelineEl) pipelineEl.textContent = `${backend} // LIVE`;

  let zenEnabled = false;
  const setZen = (next) => {
    zenEnabled = Boolean(next);
    root.dataset.zen = String(zenEnabled);
    zenButtons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(zenEnabled));
    });
    audio.playTick();
  };

  const syncAudioButtons = (enabled) => {
    audioButtons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(enabled));
      btn.textContent = enabled ? "SFX: ON" : "SFX";
    });
  };

  const toggleAudio = () => {
    const enabled = audio.toggle();
    if (enabled) {
      audio.setMode(controller.currentMode);
      audio.playTick();
    }
    syncAudioButtons(enabled);
  };

  const controller = new ThemeController({
    renderer,
    transitions,
    onModeChange: (fromMode, nextMode) => {
      projectViz?.refreshColors?.();
      audio.setMode(nextMode);
      audio.playTransition(fromMode, nextMode);
    },
  });

  const deck = new CommandDeck({
    onSelectMode: (mode) => controller.setMode(mode, { manual: true }),
    onToggleZen: () => setZen(!zenEnabled),
    onToggleAudio: toggleAudio,
    onToggleAuto: () => controller.setAuto(!controller.autoEnabled),
    onNavigate: (hash) => {
      if (zenEnabled) setZen(false);
      const target = document.querySelector(hash);
      target?.scrollIntoView({ behavior: "smooth" });
    },
    getState: () => ({
      mode: controller.currentMode,
      zen: zenEnabled,
      audio: audio.enabled,
      auto: controller.autoEnabled,
    }),
    onTick: () => audio.playTick(),
  });

  audioButtons.forEach((btn) => btn.addEventListener("click", toggleAudio));
  zenButtons.forEach((btn) => btn.addEventListener("click", () => setZen(!zenEnabled)));
  cmdOpenButtons.forEach((btn) => btn.addEventListener("click", () => deck.open()));

  // Global keyboard shortcuts (ignore when typing or when Command Deck is open)
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (deck.isOpen()) return;
    const tag = e.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) {
      return;
    }

    if (e.key === "1") controller.setMode("voltage", { manual: true });
    else if (e.key === "2") controller.setMode("nocturne", { manual: true });
    else if (e.key === "3") controller.setMode("phosphor", { manual: true });
    else if (e.key === "0") controller.setMode("legacy", { manual: true });
    else if (e.key === "a" || e.key === "A") controller.setAuto(!controller.autoEnabled);
    else if (e.key === "h" || e.key === "H") setZen(!zenEnabled);
    else if (e.key === "m" || e.key === "M") toggleAudio();
  });

  // Live optical frame telemetry updater (~4Hz to keep DOM churn tiny)
  window.setInterval(() => {
    if (document.hidden) return;
    if (fpsEl) {
      const tel = renderer.getTelemetry?.();
      if (tel && Number.isFinite(tel.fps) && tel.fps > 0) {
        fpsEl.textContent = `${Math.round(tel.fps)} FPS`;
      } else {
        fpsEl.textContent = backend === "WEBGL2" ? "60 FPS" : "2D IDLE";
      }
      if (azimuthEl && tel && Number.isFinite(tel.pointerX)) {
        const azm = Math.round(((tel.pointerX % 1) + 1) % 1 * 360) % 360;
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
