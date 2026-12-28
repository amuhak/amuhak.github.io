const RAIN_COUNT = 72;
const BOKEH_COUNT = 8;
const HEX_COLUMNS = 10;
const HEX_CHARS = "0123456789ABCDEF";

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

export class AtmosphereEngine {
  constructor(canvas, initialMode = "voltage") {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = 0;
    this.height = 0;
    this.dpr = 1;

    this.mode = initialMode;
    this.fromMode = null;
    this.blend = 1;
    this.blendElapsed = 0;
    this.blendDuration = 320;

    this.rafId = null;
    this.lastTime = 0;
    this.elapsed = 0;
    this.isHidden = document.hidden;

    this.reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.reducedMotion = this.reducedMotionQuery.matches;

    // Interactive pointer & scroll state (smoothed with exponential damping)
    this.targetPointerX = 0;
    this.targetPointerY = 0;
    this.pointerX = 0;
    this.pointerY = 0;
    this.pointerActive = false;
    this.lastClientX = null;
    this.targetVelX = 0;
    this.velX = 0;
    this.reticleX = 0.5;
    this.reticleY = 0.5;
    this.lastScrollY = window.scrollY || 0;
    this.targetScrollSpeed = 0;
    this.scrollSpeed = 0;

    this.rainDrops = [];
    this.bokehOrbs = [];
    this.hexCols = [];

    this._initParticles();
    this._bindEvents();
    this.resize();
    this._syncLoop();
  }

  _initParticles() {
    this.rainDrops = Array.from({ length: RAIN_COUNT }, () => {
      const depth = 0.35 + Math.random() * 0.65;
      return {
        x: Math.random(),
        y: Math.random(),
        len: 14 + depth * 28,
        speed: 0.42 + depth * 0.58,
        depth,
        tint: Math.random() < 0.72 ? "cyan" : "magenta",
      };
    });

    const palette = [
      "rgba(0, 240, 255, 0.14)",
      "rgba(255, 42, 133, 0.12)",
      "rgba(255, 190, 92, 0.08)",
    ];
    this.bokehOrbs = Array.from({ length: BOKEH_COUNT }, (_, i) => ({
      x: (i + 0.5) / BOKEH_COUNT + (Math.random() - 0.5) * 0.08,
      y: 0.18 + Math.random() * 0.68,
      r: 70 + Math.random() * 110,
      speed: (Math.random() * 0.012 + 0.005) * (Math.random() < 0.5 ? 1 : -1),
      color: palette[i % palette.length],
    }));

    this.hexCols = Array.from({ length: HEX_COLUMNS }, (_, i) => ({
      x: (i + 0.5) / HEX_COLUMNS + (Math.random() - 0.5) * 0.04,
      y: Math.random(),
      speed: 0.025 + Math.random() * 0.035,
      seed: Array.from({ length: 6 }, () => HEX_CHARS[Math.floor(Math.random() * HEX_CHARS.length)]).join(""),
    }));
  }

  _bindEvents() {
    this._onResize = () => this.resize();
    this._onVisibility = () => {
      this.isHidden = document.hidden;
      if (!this.isHidden) {
        this.lastTime = 0;
      }
      this._syncLoop();
    };
    this._onMotionChange = (e) => {
      this.reducedMotion = e.matches;
      this._syncLoop();
    };
    this._onPointerMove = (e) => {
      if (this.width <= 0 || this.height <= 0) return;
      this.pointerActive = true;
      this.targetPointerX = clamp((e.clientX / this.width) * 2 - 1, -1, 1);
      this.targetPointerY = clamp((e.clientY / this.height) * 2 - 1, -1, 1);

      if (this.lastClientX !== null) {
        const dx = e.clientX - this.lastClientX;
        this.targetVelX = clamp(dx / 24, -1, 1);
      }
      this.lastClientX = e.clientX;
    };
    this._onPointerLeave = () => {
      this.pointerActive = false;
      this.targetPointerX = 0;
      this.targetPointerY = 0;
      this.lastClientX = null;
    };
    this._onScroll = () => {
      const currentY = window.scrollY || 0;
      const dy = Math.abs(currentY - this.lastScrollY);
      this.lastScrollY = currentY;
      this.targetScrollSpeed = clamp(this.targetScrollSpeed + dy / 160, 0, 1);
    };

    window.addEventListener("resize", this._onResize, { passive: true });
    document.addEventListener("visibilitychange", this._onVisibility);
    this.reducedMotionQuery.addEventListener?.("change", this._onMotionChange);
    window.addEventListener("pointermove", this._onPointerMove, { passive: true });
    document.addEventListener("pointerleave", this._onPointerLeave, { passive: true });
    window.addEventListener("scroll", this._onScroll, { passive: true });
  }

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.max(1, Math.floor(this.width * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(this.height * this.dpr));
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (this.reducedMotion || this.mode === "legacy") {
      this._renderFrame(0);
    }
  }

  transitionTo(nextMode, durationMs = 320) {
    if (nextMode === this.mode && !this.fromMode) return;

    if (this.reducedMotion) {
      this.mode = nextMode;
      this.fromMode = null;
      this.blend = 1;
      this._renderFrame(0);
      this._syncLoop();
      return;
    }

    this.fromMode = this.mode;
    this.mode = nextMode;
    this.blend = 0;
    this.blendElapsed = 0;
    this.blendDuration = Math.max(100, durationMs);
    this.lastTime = 0;
    this._syncLoop();
  }

  _shouldAnimate() {
    if (this.reducedMotion || this.isHidden) return false;
    if (this.fromMode) return true;
    return this.mode !== "legacy";
  }

  _syncLoop() {
    if (this._shouldAnimate()) {
      if (this.rafId === null) {
        this.lastTime = 0;
        this.rafId = window.requestAnimationFrame((ts) => this._tick(ts));
      }
      return;
    }

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this._renderFrame(0);
  }

  _tick(ts) {
    if (!this._shouldAnimate()) {
      this.rafId = null;
      this._renderFrame(0);
      return;
    }

    if (this.lastTime === 0) {
      this.lastTime = ts;
    }
    const dt = Math.min((ts - this.lastTime) / 1000, 0.05);
    this.lastTime = ts;
    this.elapsed += dt;

    // Smooth pointer & scroll damping
    const lerp = 1 - Math.exp(-dt * 8);
    this.pointerX += (this.targetPointerX - this.pointerX) * lerp;
    this.pointerY += (this.targetPointerY - this.pointerY) * lerp;
    this.velX += (this.targetVelX - this.velX) * (1 - Math.exp(-dt * 10));
    this.targetVelX *= Math.exp(-dt * 6);
    this.scrollSpeed += (this.targetScrollSpeed - this.scrollSpeed) * (1 - Math.exp(-dt * 10));
    this.targetScrollSpeed *= Math.exp(-dt * 4.5);

    const targetReticleX = this.pointerActive ? (this.pointerX + 1) * 0.5 : 0.5;
    const targetReticleY = this.pointerActive ? (this.pointerY + 1) * 0.5 : 0.45;
    this.reticleX += (targetReticleX - this.reticleX) * (1 - Math.exp(-dt * 6.5));
    this.reticleY += (targetReticleY - this.reticleY) * (1 - Math.exp(-dt * 6.5));

    if (this.fromMode) {
      this.blendElapsed += dt * 1000;
      const t = clamp(this.blendElapsed / this.blendDuration, 0, 1);
      // Smoothstep easing
      this.blend = t * t * (3 - 2 * t);
      if (t >= 1) {
        this.fromMode = null;
        this.blend = 1;
      }
    }

    this._renderFrame(dt);

    if (this._shouldAnimate()) {
      this.rafId = window.requestAnimationFrame((nextTs) => this._tick(nextTs));
    } else {
      this.rafId = null;
      this._renderFrame(0);
    }
  }

  _renderFrame(dt) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    if (this.fromMode && this.blend < 1) {
      this._drawMode(this.fromMode, 1 - this.blend, dt);
      this._drawMode(this.mode, this.blend, dt);
    } else {
      this._drawMode(this.mode, 1, dt);
    }
  }

  _drawMode(mode, alpha, dt) {
    if (alpha <= 0.004 || mode === "legacy") return;
    if (mode === "voltage") {
      this._drawVoltage(alpha);
    } else if (mode === "nocturne") {
      this._drawNocturne(alpha, dt);
    } else if (mode === "phosphor") {
      this._drawPhosphor(alpha, dt);
    }
  }

  _drawVoltage(alpha) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const vx = w * 0.5 + this.pointerX * 34;
    const horizonY = h * 0.56 + this.pointerY * 14;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Perspective tactical ground grid
    ctx.strokeStyle = "rgba(252, 238, 9, 0.12)";
    ctx.lineWidth = 1;
    const cols = 12;
    for (let i = -cols; i <= cols; i += 1) {
      const topX = vx + i * (w * 0.018);
      const bottomX = vx + i * (w * 0.14);
      ctx.beginPath();
      ctx.moveTo(topX, horizonY);
      ctx.lineTo(bottomX, h);
      ctx.stroke();
    }

    const rows = 9;
    const scrollPhase = (this.elapsed * 0.28) % 1;
    for (let r = 0; r < rows; r += 1) {
      const p = (r + scrollPhase) / rows;
      const y = horizonY + p * p * (h - horizonY);
      ctx.strokeStyle = `rgba(252, 238, 9, ${(0.04 + p * 0.14).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Horizon accent line
    ctx.strokeStyle = "rgba(255, 0, 60, 0.28)";
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(w, horizonY);
    ctx.stroke();

    // Subtle radar sweep in upper-right quadrant
    const radarX = w * 0.82 - this.pointerX * 14;
    const radarY = h * 0.26 - this.pointerY * 8;
    const radarR = Math.min(w, h) * 0.16;
    ctx.strokeStyle = "rgba(252, 238, 9, 0.08)";
    ctx.beginPath();
    ctx.arc(radarX, radarY, radarR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(radarX, radarY, radarR * 0.6, 0, Math.PI * 2);
    ctx.stroke();

    const angle = this.elapsed * 0.7;
    ctx.strokeStyle = "rgba(252, 238, 9, 0.24)";
    ctx.beginPath();
    ctx.moveTo(radarX, radarY);
    ctx.lineTo(radarX + Math.cos(angle) * radarR, radarY + Math.sin(angle) * radarR);
    ctx.stroke();

    // Subtle cursor-tracking reticle
    if (!this.reducedMotion) {
      const rx = this.reticleX * w;
      const ry = this.reticleY * h;
      const size = 14;
      ctx.strokeStyle = this.pointerActive
        ? "rgba(252, 238, 9, 0.24)"
        : "rgba(252, 238, 9, 0.11)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rx - size, ry);
      ctx.lineTo(rx - 5, ry);
      ctx.moveTo(rx + 5, ry);
      ctx.lineTo(rx + size, ry);
      ctx.moveTo(rx, ry - size);
      ctx.lineTo(rx, ry - 5);
      ctx.moveTo(rx, ry + 5);
      ctx.lineTo(rx, ry + size);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawNocturne(alpha, dt) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Soft drifting neon bokeh orbs
    for (let i = 0; i < this.bokehOrbs.length; i += 1) {
      const orb = this.bokehOrbs[i];
      if (dt > 0) {
        orb.x += orb.speed * dt;
        if (orb.x < -0.15) orb.x = 1.15;
        if (orb.x > 1.15) orb.x = -0.15;
      }
      const ox = orb.x * w - this.pointerX * 22;
      const oy = orb.y * h - this.pointerY * 12;
      const grad = ctx.createRadialGradient(ox, oy, 0, ox, oy, orb.r);
      grad.addColorStop(0, orb.color);
      grad.addColorStop(1, "rgba(6, 9, 20, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ox, oy, orb.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Diagonal rain streaks bending gently with horizontal pointer velocity
    const slant = -0.14 + this.velX * 0.24;
    ctx.lineCap = "round";
    for (let i = 0; i < this.rainDrops.length; i += 1) {
      const drop = this.rainDrops[i];
      if (dt > 0) {
        drop.y += drop.speed * dt * 0.85;
        drop.x += slant * drop.speed * dt * 0.45;
        if (drop.y > 1.08) {
          drop.y = -0.06;
          drop.x = Math.random();
        }
        if (drop.x < -0.05) drop.x = 1.05;
        if (drop.x > 1.05) drop.x = -0.05;
      }

      const x = drop.x * w;
      const y = drop.y * h;
      const dx = slant * drop.len;
      const dy = drop.len;
      const op = (0.1 + drop.depth * 0.22).toFixed(3);
      ctx.strokeStyle =
        drop.tint === "cyan"
          ? `rgba(0, 240, 255, ${op})`
          : `rgba(255, 42, 133, ${op})`;
      ctx.lineWidth = drop.depth > 0.72 ? 1.4 : 0.9;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawPhosphor(alpha, dt) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Sparse drifting hex telemetry columns
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.fillStyle = "rgba(0, 255, 156, 0.1)";
    for (let i = 0; i < this.hexCols.length; i += 1) {
      const col = this.hexCols[i];
      if (dt > 0) {
        col.y += col.speed * dt;
        if (col.y > 1.15) col.y = -0.15;
      }
      const x = col.x * w;
      const baseY = col.y * h;
      for (let c = 0; c < col.seed.length; c += 1) {
        ctx.fillText(col.seed[c], x, baseY + c * 15);
      }
    }

    // Oscilloscope wireframe waves reacting to scroll speed & pointer Y
    const ampBoost = 1 + this.scrollSpeed * 1.15;
    const freqScale = 0.0055 + (this.pointerY + 1) * 0.0022;
    const speed = 1.15 + this.scrollSpeed * 2.2;
    const centerY = h * 0.52 + this.pointerY * 22;

    const layers = [
      { offset: -22, amp: 26, color: "rgba(0, 255, 156, 0.12)", phase: 0 },
      { offset: 0, amp: 34, color: "rgba(0, 255, 156, 0.24)", phase: 1.4 },
      { offset: 22, amp: 20, color: "rgba(255, 184, 0, 0.1)", phase: 2.7 },
    ];

    for (let l = 0; l < layers.length; l += 1) {
      const layer = layers[l];
      ctx.strokeStyle = layer.color;
      ctx.lineWidth = l === 1 ? 1.4 : 1;
      ctx.beginPath();
      const step = 16;
      for (let x = 0; x <= w + step; x += step) {
        const y =
          centerY +
          layer.offset +
          Math.sin(x * freqScale + this.elapsed * speed + layer.phase) *
            layer.amp *
            ampBoost +
          Math.sin(x * freqScale * 2.1 - this.elapsed * 0.7) * 7;
        if (x === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    }

    ctx.restore();
  }
}
