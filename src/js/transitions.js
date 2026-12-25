import { MODES, TX_TIMING } from "./modes.js";

const GLYPHS = "0123456789ABCDEF/#_";

export class TransitionEngine {
  constructor() {
    this.root = document.documentElement;
    this.reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.outTimer = null;
    this.inTimer = null;
    this.scrambleRaf = null;
    this.scrambleTargets = [];
  }

  cancel() {
    if (this.outTimer !== null) {
      window.clearTimeout(this.outTimer);
      this.outTimer = null;
    }
    if (this.inTimer !== null) {
      window.clearTimeout(this.inTimer);
      this.inTimer = null;
    }
    if (this.scrambleRaf !== null) {
      window.cancelAnimationFrame(this.scrambleRaf);
      this.scrambleRaf = null;
    }
    this._restoreScrambleTargets();
    delete this.root.dataset.txPhase;
    delete this.root.dataset.txFrom;
    delete this.root.dataset.txTo;
  }

  _restoreScrambleTargets() {
    for (let i = 0; i < this.scrambleTargets.length; i += 1) {
      const { el, text } = this.scrambleTargets[i];
      if (el) el.textContent = text;
    }
    this.scrambleTargets = [];
  }

  _runScramble(durationMs = 150) {
    const els = Array.from(document.querySelectorAll("[data-scramble]"));
    if (!els.length) return;

    this.scrambleTargets = els.map((el) => ({
      el,
      text: el.textContent || "",
    }));

    const start = performance.now();
    const step = (now) => {
      const progress = Math.min((now - start) / durationMs, 1);
      for (let i = 0; i < this.scrambleTargets.length; i += 1) {
        const { el, text } = this.scrambleTargets[i];
        const lockedCount = Math.floor(text.length * progress);
        let out = "";
        for (let c = 0; c < text.length; c += 1) {
          const ch = text[c];
          if (c < lockedCount || ch === " " || ch === "/" || ch === ".") {
            out += ch;
          } else {
            out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
          }
        }
        el.textContent = out;
      }

      if (progress < 1) {
        this.scrambleRaf = window.requestAnimationFrame(step);
      } else {
        this.scrambleRaf = null;
        this._restoreScrambleTargets();
      }
    };

    this.scrambleRaf = window.requestAnimationFrame(step);
  }

  run(fromMode, toMode, { onSwap, onComplete } = {}) {
    if (fromMode === toMode) return;

    const wasActive = Boolean(this.root.dataset.txPhase);
    this.cancel();

    if (this.reducedMotionQuery.matches) {
      onSwap?.();
      onComplete?.();
      return;
    }

    if (wasActive) {
      // Force single reflow so CSS keyframe animations restart cleanly on rapid switching
      void this.root.offsetWidth;
    }

    this.root.dataset.txFrom = fromMode;
    this.root.dataset.txTo = toMode;
    this.root.dataset.txPhase = "out";

    this.outTimer = window.setTimeout(() => {
      this.outTimer = null;
      onSwap?.();

      this.root.dataset.txPhase = "in";
      void this.root.offsetWidth;

      if (MODES[toMode]?.scramble) {
        this._runScramble(150);
      }

      this.inTimer = window.setTimeout(() => {
        this.inTimer = null;
        delete this.root.dataset.txPhase;
        delete this.root.dataset.txFrom;
        delete this.root.dataset.txTo;
        onComplete?.();
      }, TX_TIMING.inMs);
    }, TX_TIMING.outMs);
  }
}
