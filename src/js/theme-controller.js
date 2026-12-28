import {
  AUTO_CYCLE_MS,
  AUTO_CYCLE_ORDER,
  DEFAULT_MODE,
  MODES,
  TX_TIMING,
  isValidMode,
} from "./modes.js";

const STORAGE_THEME_KEY = "amuhak_theme";
const STORAGE_AUTO_KEY = "amuhak_auto";

export class ThemeController {
  constructor({ renderer, transitions, onModeChange }) {
    this.renderer = renderer;
    this.transitions = transitions;
    this.onModeChange = onModeChange;
    this.root = document.documentElement;
    this.reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    this.buttons = Array.from(document.querySelectorAll("[data-theme-btn]"));
    this.jumpButtons = Array.from(document.querySelectorAll("[data-theme-jump]"));
    this.autoButton = document.querySelector("[data-auto-toggle]");
    this.switcher = document.querySelector(".signal-switcher");

    this.tagEl = document.querySelector("[data-mode-tag]");
    this.bannerEl = document.querySelector("[data-mode-banner]");
    this.readoutEl = document.querySelector("[data-mode-readout]");
    this.codeEl = document.querySelector("[data-mode-code]");

    const initial = this.root.dataset.theme;
    this.currentMode = isValidMode(initial) ? initial : DEFAULT_MODE;

    this.autoEnabled = false;
    try {
      this.autoEnabled = localStorage.getItem(STORAGE_AUTO_KEY) === "1";
    } catch {
      this.autoEnabled = false;
    }
    if (this.reducedMotionQuery.matches) {
      this.autoEnabled = false;
    }

    this.autoElapsed = 0;
    this.autoLastTick = 0;
    this.autoRaf = null;
    this.autoPausedByHover = false;

    this._applyLabels(this.currentMode);
    this._syncButtons();
    this._bindEvents();
    this._syncAutoLoop();
  }

  _bindEvents() {
    this.buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.themeBtn;
        if (target) this.setMode(target, { manual: true });
      });
    });

    this.jumpButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.themeJump;
        if (target) this.setMode(target, { manual: true });
      });
    });

    this.autoButton?.addEventListener("click", () => {
      this.setAuto(!this.autoEnabled);
    });

    if (this.switcher) {
      this.switcher.addEventListener("pointerenter", () => {
        this.autoPausedByHover = true;
        this.autoLastTick = 0;
      });
      this.switcher.addEventListener("pointerleave", () => {
        this.autoPausedByHover = false;
        this.autoLastTick = 0;
      });
      this.switcher.addEventListener("focusin", () => {
        this.autoPausedByHover = true;
        this.autoLastTick = 0;
      });
      this.switcher.addEventListener("focusout", () => {
        this.autoPausedByHover = false;
        this.autoLastTick = 0;
      });
    }

    document.addEventListener("visibilitychange", () => {
      this.autoLastTick = 0;
    });

    this.reducedMotionQuery.addEventListener?.("change", (e) => {
      if (e.matches && this.autoEnabled) {
        this.setAuto(false);
      }
    });
  }

  _applyLabels(modeId) {
    const mode = MODES[modeId];
    if (!mode) return;
    if (this.tagEl) this.tagEl.textContent = mode.tag;
    if (this.bannerEl) this.bannerEl.textContent = mode.banner;
    if (this.readoutEl) this.readoutEl.textContent = mode.readout;
    if (this.codeEl) this.codeEl.textContent = `MODE_${mode.code}`;
  }

  _syncButtons() {
    this.buttons.forEach((btn) => {
      const active = btn.dataset.themeBtn === this.currentMode;
      btn.classList.toggle("is-active", active);
      btn.classList.toggle("is-auto-running", active && this.autoEnabled);
      btn.setAttribute("aria-pressed", String(active));
      if (!active) {
        btn.style.setProperty("--auto-progress", "0");
      }
    });

    if (this.autoButton) {
      this.autoButton.setAttribute("aria-pressed", String(this.autoEnabled));
      this.autoButton.textContent = this.autoEnabled ? "AUTO: ON" : "AUTO";
    }
  }

  setMode(nextMode, { manual = false } = {}) {
    if (!isValidMode(nextMode) || nextMode === this.currentMode) return;

    const fromMode = this.currentMode;
    this.currentMode = nextMode;
    this.autoElapsed = 0;
    this.autoLastTick = 0;

    if (manual && nextMode === "legacy" && this.autoEnabled) {
      this.setAuto(false);
    }

    try {
      localStorage.setItem(STORAGE_THEME_KEY, nextMode);
    } catch {
      // Ignore storage errors
    }

    this._syncButtons();
    const totalMs = TX_TIMING.outMs + TX_TIMING.inMs;
    if (typeof this.renderer?.startTransition === "function") {
      this.renderer.startTransition(fromMode, nextMode, 780);
    } else if (typeof this.renderer?.transitionTo === "function") {
      this.renderer.transitionTo(nextMode, totalMs);
    }

    this.transitions.run(fromMode, nextMode, {
      onSwap: () => {
        this.root.dataset.theme = nextMode;
        this._applyLabels(nextMode);
        this.onModeChange?.(fromMode, nextMode);
      },
    });
  }

  setAuto(enabled) {
    if (this.reducedMotionQuery.matches) {
      this.autoEnabled = false;
    } else {
      this.autoEnabled = Boolean(enabled);
    }

    this.autoElapsed = 0;
    this.autoLastTick = 0;

    try {
      localStorage.setItem(STORAGE_AUTO_KEY, this.autoEnabled ? "1" : "0");
    } catch {
      // Ignore storage errors
    }

    this._syncButtons();
    this._syncAutoLoop();
  }

  _syncAutoLoop() {
    if (this.autoEnabled) {
      if (this.autoRaf === null) {
        this.autoLastTick = 0;
        this.autoRaf = window.requestAnimationFrame((ts) => this._tickAuto(ts));
      }
      return;
    }

    if (this.autoRaf !== null) {
      window.cancelAnimationFrame(this.autoRaf);
      this.autoRaf = null;
    }
    this.buttons.forEach((btn) => btn.style.setProperty("--auto-progress", "0"));
  }

  _tickAuto(ts) {
    if (!this.autoEnabled) {
      this.autoRaf = null;
      return;
    }

    const driving = this.root.dataset.drive === "true";
    if (!document.hidden && !this.autoPausedByHover && !driving) {
      if (this.autoLastTick === 0) {
        this.autoLastTick = ts;
      }
      const dt = Math.min(ts - this.autoLastTick, 250);
      this.autoLastTick = ts;
      this.autoElapsed += dt;

      const progress = Math.min(this.autoElapsed / AUTO_CYCLE_MS, 1);
      this.buttons.forEach((btn) => {
        if (btn.dataset.themeBtn === this.currentMode) {
          btn.style.setProperty("--auto-progress", progress.toFixed(3));
        }
      });

      if (this.autoElapsed >= AUTO_CYCLE_MS) {
        const idx = AUTO_CYCLE_ORDER.indexOf(this.currentMode);
        const nextMode = AUTO_CYCLE_ORDER[(idx + 1) % AUTO_CYCLE_ORDER.length];
        this.setMode(nextMode);
      }
    } else {
      this.autoLastTick = 0;
    }

    this.autoRaf = window.requestAnimationFrame((nextTs) => this._tickAuto(nextTs));
  }
}
