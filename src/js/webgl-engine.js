import commonGlsl from "../shaders/common.glsl?raw";
import voltageFrag from "../shaders/voltage.frag.glsl?raw";
import nocturneFrag from "../shaders/nocturne.frag.glsl?raw";
import phosphorFrag from "../shaders/phosphor.frag.glsl?raw";
import legacyFrag from "../shaders/legacy.frag.glsl?raw";
import transitionFrag from "../shaders/transition.frag.glsl?raw";

const MODE_INDEX = {
  voltage: 0,
  nocturne: 1,
  phosphor: 2,
  legacy: 3,
};

const WORLD_SOURCES = [voltageFrag, nocturneFrag, phosphorFrag, legacyFrag];

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2(
    float((gl_VertexID << 1) & 2),
    float(gl_VertexID & 2)
  );
  vUv = pos;
  gl_Position = vec4(pos * 2.0 - 1.0, 0.0, 1.0);
}
`;

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

const resolveModeIndex = (mode) =>
  Object.prototype.hasOwnProperty.call(MODE_INDEX, mode) ? MODE_INDEX[mode] : 0;

export class WebGLEngine {
  constructor(canvas, initialMode = "voltage") {
    this.canvas = canvas;
    this.gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });

    if (!this.gl) {
      throw new Error("WebGL2 context could not be initialized.");
    }

    this.mode = resolveModeIndex(initialMode) >= 0 ? initialMode : "voltage";
    this.fromMode = null;
    this.txElapsed = 0;
    this.txDuration = 340;

    // Viewport & Adaptive Resolution Watchdog state
    this.cssWidth = 1;
    this.cssHeight = 1;
    this.renderWidth = 1;
    this.renderHeight = 1;
    this.maxScale = Math.min(window.devicePixelRatio || 1, 1.4);
    this.minScale = 0.75;
    this.scale = this.maxScale;
    this.emaFrameMs = 16.6;
    this.scaleCooldown = 0;
    this.fps = 60;

    // Timing & lifecycle
    this.rafId = null;
    this.lastTime = 0;
    this.elapsed = 0;
    this.isHidden = document.hidden;
    this.contextLost = false;
    this.destroyed = false;

    // Motion preference
    this.reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.reducedMotion = this.reducedMotionQuery.matches;

    // Smoothed pointer & scroll state (bottom-left UV origin 0..1)
    this.targetPointerX = 0.5;
    this.targetPointerY = 0.5;
    this.pointerX = 0.5;
    this.pointerY = 0.5;
    this.lastClientX = null;
    this.lastClientY = null;
    this.targetVelX = 0;
    this.targetVelY = 0;
    this.velX = 0;
    this.velY = 0;

    this.scrollNorm = this._computeScrollNorm();
    this.targetScrollNorm = this.scrollNorm;
    this.lastScrollY = window.scrollY || 0;
    this.targetScrollVel = 0;
    this.scrollVel = 0;

    // GPU resource holders
    this.vao = null;
    this.worldPrograms = [];
    this.worldUniforms = [];
    this.transitionProgram = null;
    this.txUniforms = null;
    this.fboA = null;
    this.fboB = null;

    this._initGL();
    this._bindEvents();
    this.resize();
    this._syncLoop();
  }

  _compileShader(type, source, label) {
    const gl = this.gl;
    const shader = gl.createShader(type);
    if (!shader) {
      throw new Error(`Failed to create shader object for ${label}.`);
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) || "No compiler log available.";
      gl.deleteShader(shader);
      console.error(`[WebGLEngine] Shader compile error (${label}):\n${log}`);
      throw new Error(`Shader compile error (${label}): ${log}`);
    }
    return shader;
  }

  _createProgram(fragBody, label) {
    const gl = this.gl;
    const vs = this._compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_SRC, `${label}:vert`);
    const fragSource = `#version 300 es\nprecision highp float;\nprecision highp int;\n${commonGlsl}\n${fragBody}`;
    const fs = this._compileShader(gl.FRAGMENT_SHADER, fragSource, `${label}:frag`);

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      throw new Error(`Failed to create WebGL2 program for ${label}.`);
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) || "No linker log available.";
      gl.deleteProgram(program);
      console.error(`[WebGLEngine] Program link error (${label}):\n${log}`);
      throw new Error(`Program link error (${label}): ${log}`);
    }
    return program;
  }

  _createFBO(width, height) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      width,
      height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);

    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(tex);
      throw new Error(`Offscreen RGBA8 FBO incomplete (status 0x${status.toString(16)}).`);
    }

    return { fbo, tex, width, height };
  }

  _deleteFBO(target) {
    if (!target) return;
    const gl = this.gl;
    if (target.fbo) gl.deleteFramebuffer(target.fbo);
    if (target.tex) gl.deleteTexture(target.tex);
  }

  _initGL() {
    const gl = this.gl;

    // Empty VAO for gl_VertexID full-screen triangle
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);

    const names = ["voltage", "nocturne", "phosphor", "legacy"];
    this.worldPrograms = [];
    this.worldUniforms = [];

    for (let i = 0; i < WORLD_SOURCES.length; i += 1) {
      const program = this._createProgram(WORLD_SOURCES[i], names[i]);
      this.worldPrograms.push(program);
      this.worldUniforms.push({
        uResolution: gl.getUniformLocation(program, "uResolution"),
        uTime: gl.getUniformLocation(program, "uTime"),
        uPointer: gl.getUniformLocation(program, "uPointer"),
        uPointerVel: gl.getUniformLocation(program, "uPointerVel"),
        uScroll: gl.getUniformLocation(program, "uScroll"),
        uScrollVel: gl.getUniformLocation(program, "uScrollVel"),
        uReducedMotion: gl.getUniformLocation(program, "uReducedMotion"),
      });
    }

    this.transitionProgram = this._createProgram(transitionFrag, "transition");
    this.txUniforms = {
      uTexA: gl.getUniformLocation(this.transitionProgram, "uTexA"),
      uTexB: gl.getUniformLocation(this.transitionProgram, "uTexB"),
      uFromMode: gl.getUniformLocation(this.transitionProgram, "uFromMode"),
      uToMode: gl.getUniformLocation(this.transitionProgram, "uToMode"),
      uProgress: gl.getUniformLocation(this.transitionProgram, "uProgress"),
      uResolution: gl.getUniformLocation(this.transitionProgram, "uResolution"),
      uTime: gl.getUniformLocation(this.transitionProgram, "uTime"),
    };

    gl.useProgram(this.transitionProgram);
    if (this.txUniforms.uTexA !== null) gl.uniform1i(this.txUniforms.uTexA, 0);
    if (this.txUniforms.uTexB !== null) gl.uniform1i(this.txUniforms.uTexB, 1);
    gl.useProgram(null);
  }

  _disposeGLResources() {
    const gl = this.gl;
    if (!gl) return;
    this._deleteFBO(this.fboA);
    this._deleteFBO(this.fboB);
    this.fboA = null;
    this.fboB = null;

    for (let i = 0; i < this.worldPrograms.length; i += 1) {
      if (this.worldPrograms[i]) gl.deleteProgram(this.worldPrograms[i]);
    }
    this.worldPrograms = [];
    this.worldUniforms = [];

    if (this.transitionProgram) {
      gl.deleteProgram(this.transitionProgram);
      this.transitionProgram = null;
    }
    this.txUniforms = null;

    if (this.vao) {
      gl.deleteVertexArray(this.vao);
      this.vao = null;
    }
  }

  _computeScrollNorm() {
    const doc = document.documentElement;
    const maxScroll = Math.max((doc.scrollHeight || 0) - (window.innerHeight || 0), 1);
    return clamp((window.scrollY || 0) / maxScroll, 0, 1);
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
      if (this.cssWidth <= 0 || this.cssHeight <= 0) return;
      const nx = clamp(e.clientX / this.cssWidth, 0, 1);
      const ny = clamp(1.0 - e.clientY / this.cssHeight, 0, 1);
      this.targetPointerX = nx;
      this.targetPointerY = ny;

      if (this.lastClientX !== null && this.lastClientY !== null) {
        const dx = (e.clientX - this.lastClientX) / Math.max(this.cssWidth, 1);
        const dy = -(e.clientY - this.lastClientY) / Math.max(this.cssHeight, 1);
        this.targetVelX = clamp(dx * 16.0, -1, 1);
        this.targetVelY = clamp(dy * 16.0, -1, 1);
      }
      this.lastClientX = e.clientX;
      this.lastClientY = e.clientY;
    };
    this._onPointerLeave = () => {
      this.targetPointerX = 0.5;
      this.targetPointerY = 0.5;
      this.lastClientX = null;
      this.lastClientY = null;
    };
    this._onScroll = () => {
      const currentY = window.scrollY || 0;
      const dy = Math.abs(currentY - this.lastScrollY);
      this.lastScrollY = currentY;
      this.targetScrollNorm = this._computeScrollNorm();
      this.targetScrollVel = clamp(this.targetScrollVel + dy / 180, 0, 1);
    };
    this._onContextLost = (e) => {
      e.preventDefault();
      this.contextLost = true;
      if (this.rafId !== null) {
        window.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    };
    this._onContextRestored = () => {
      if (this.destroyed) return;
      this.contextLost = false;
      this._initGL();
      this.resize();
      this._syncLoop();
    };

    window.addEventListener("resize", this._onResize, { passive: true });
    document.addEventListener("visibilitychange", this._onVisibility);
    this.reducedMotionQuery.addEventListener?.("change", this._onMotionChange);
    window.addEventListener("pointermove", this._onPointerMove, { passive: true });
    document.addEventListener("pointerleave", this._onPointerLeave, { passive: true });
    window.addEventListener("scroll", this._onScroll, { passive: true });
    this.canvas.addEventListener("webglcontextlost", this._onContextLost, false);
    this.canvas.addEventListener("webglcontextrestored", this._onContextRestored, false);
  }

  _allocateRenderTargets() {
    if (this.contextLost || this.destroyed) return;
    const w = Math.max(1, Math.floor(this.cssWidth * this.scale));
    const h = Math.max(1, Math.floor(this.cssHeight * this.scale));

    if (w === this.renderWidth && h === this.renderHeight && this.fboA && this.fboB) {
      return;
    }

    this.renderWidth = w;
    this.renderHeight = h;

    this.canvas.width = w;
    this.canvas.height = h;
    this.canvas.style.width = `${this.cssWidth}px`;
    this.canvas.style.height = `${this.cssHeight}px`;

    this._deleteFBO(this.fboA);
    this._deleteFBO(this.fboB);
    this.fboA = this._createFBO(w, h);
    this.fboB = this._createFBO(w, h);
  }

  resize() {
    if (this.destroyed) return;
    this.cssWidth = Math.max(1, window.innerWidth || 1);
    this.cssHeight = Math.max(1, window.innerHeight || 1);
    this.maxScale = Math.min(window.devicePixelRatio || 1, 1.4);
    this.scale = clamp(this.scale, this.minScale, this.maxScale);

    this._allocateRenderTargets();

    if (this.reducedMotion || this.isHidden) {
      this._renderFrame();
    }
  }

  setModeImmediate(mode) {
    if (this.destroyed) return;
    this.mode = Object.prototype.hasOwnProperty.call(MODE_INDEX, mode) ? mode : "voltage";
    this.fromMode = null;
    this.txElapsed = 0;
    if (this.reducedMotion || this.isHidden) {
      this._renderFrame();
    } else {
      this._syncLoop();
    }
  }

  transitionTo(nextMode, durationMs = 340) {
    if (this.destroyed) return;
    const validNext = Object.prototype.hasOwnProperty.call(MODE_INDEX, nextMode)
      ? nextMode
      : "voltage";
    if (validNext === this.mode && !this.fromMode) return;

    if (this.reducedMotion) {
      this.setModeImmediate(validNext);
      return;
    }

    this.fromMode = this.mode;
    this.mode = validNext;
    this.txElapsed = 0;
    this.txDuration = Math.max(120, durationMs);
    this.lastTime = 0;
    this._syncLoop();
  }

  _shouldAnimate() {
    return !this.destroyed && !this.contextLost && !this.reducedMotion && !this.isHidden;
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

    if (!this.contextLost && !this.destroyed) {
      this._renderFrame();
    }
  }

  _updateWatchdog(frameMs) {
    if (frameMs <= 0 || frameMs > 120) return;
    this.emaFrameMs = this.emaFrameMs * 0.90 + frameMs * 0.10;
    this.fps = clamp(Math.round(1000 / Math.max(this.emaFrameMs, 1)), 1, 240);

    if (this.scaleCooldown > 0) {
      this.scaleCooldown -= frameMs;
      return;
    }

    if (this.emaFrameMs > 22 && this.scale > this.minScale + 0.01) {
      this.scale = Math.max(this.minScale, Number((this.scale - 0.10).toFixed(2)));
      this._allocateRenderTargets();
      this.scaleCooldown = 750;
    } else if (this.emaFrameMs < 11 && this.scale < this.maxScale - 0.01) {
      this.scale = Math.min(this.maxScale, Number((this.scale + 0.08).toFixed(2)));
      this._allocateRenderTargets();
      this.scaleCooldown = 1400;
    }
  }

  _tick(ts) {
    if (!this._shouldAnimate()) {
      this.rafId = null;
      return;
    }

    if (this.lastTime === 0) {
      this.lastTime = ts;
    }
    const rawFrameMs = ts - this.lastTime;
    const dt = Math.min(Math.max(rawFrameMs / 1000, 0), 0.05);
    this.lastTime = ts;
    this.elapsed += dt;

    this._updateWatchdog(rawFrameMs);

    // Exponential pointer & scroll smoothing
    const pLerp = 1 - Math.exp(-dt * 9.5);
    this.pointerX += (this.targetPointerX - this.pointerX) * pLerp;
    this.pointerY += (this.targetPointerY - this.pointerY) * pLerp;

    const vLerp = 1 - Math.exp(-dt * 10.0);
    this.velX += (this.targetVelX - this.velX) * vLerp;
    this.velY += (this.targetVelY - this.velY) * vLerp;
    this.targetVelX *= Math.exp(-dt * 6.5);
    this.targetVelY *= Math.exp(-dt * 6.5);

    this.scrollNorm += (this.targetScrollNorm - this.scrollNorm) * (1 - Math.exp(-dt * 8.0));
    this.scrollVel += (this.targetScrollVel - this.scrollVel) * (1 - Math.exp(-dt * 10.0));
    this.targetScrollVel *= Math.exp(-dt * 4.2);

    if (this.fromMode) {
      this.txElapsed += rawFrameMs;
      if (this.txElapsed >= this.txDuration) {
        this.fromMode = null;
        this.txElapsed = 0;
      }
    }

    this._renderFrame();

    if (this._shouldAnimate()) {
      this.rafId = window.requestAnimationFrame((nextTs) => this._tick(nextTs));
    } else {
      this.rafId = null;
    }
  }

  _drawWorldPass(modeIdx, targetFbo) {
    const gl = this.gl;
    const program = this.worldPrograms[modeIdx];
    const loc = this.worldUniforms[modeIdx];
    if (!program || !loc) return;

    gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo);
    gl.viewport(0, 0, this.renderWidth, this.renderHeight);

    gl.useProgram(program);
    if (loc.uResolution !== null) gl.uniform2f(loc.uResolution, this.renderWidth, this.renderHeight);
    if (loc.uTime !== null) gl.uniform1f(loc.uTime, this.elapsed);
    if (loc.uPointer !== null) gl.uniform2f(loc.uPointer, this.pointerX, this.pointerY);
    if (loc.uPointerVel !== null) gl.uniform2f(loc.uPointerVel, this.velX, this.velY);
    if (loc.uScroll !== null) gl.uniform1f(loc.uScroll, this.scrollNorm);
    if (loc.uScrollVel !== null) gl.uniform1f(loc.uScrollVel, this.scrollVel);
    if (loc.uReducedMotion !== null) gl.uniform1f(loc.uReducedMotion, this.reducedMotion ? 1.0 : 0.0);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  _renderFrame() {
    if (this.contextLost || this.destroyed || !this.vao) return;
    const gl = this.gl;
    gl.bindVertexArray(this.vao);

    const toIdx = resolveModeIndex(this.mode);

    if (this.fromMode && this.fboA && this.fboB && this.transitionProgram) {
      const fromIdx = resolveModeIndex(this.fromMode);
      const progress = clamp(this.txElapsed / Math.max(this.txDuration, 1), 0, 1);

      // Unbind textures before rendering into them as FBO attachments
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, null);

      // Pass 1: Frame A
      this._drawWorldPass(fromIdx, this.fboA.fbo);
      // Pass 2: Frame B
      this._drawWorldPass(toIdx, this.fboB.fbo);

      // Pass 3: Paired GPU A -> B compositor straight to screen
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.renderWidth, this.renderHeight);
      gl.useProgram(this.transitionProgram);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.fboA.tex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.fboB.tex);

      const u = this.txUniforms;
      if (u.uFromMode !== null) gl.uniform1i(u.uFromMode, fromIdx);
      if (u.uToMode !== null) gl.uniform1i(u.uToMode, toIdx);
      if (u.uProgress !== null) gl.uniform1f(u.uProgress, progress);
      if (u.uResolution !== null) gl.uniform2f(u.uResolution, this.renderWidth, this.renderHeight);
      if (u.uTime !== null) gl.uniform1f(u.uTime, this.elapsed);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return;
    }

    // Steady-state: single-pass render directly to screen
    this._drawWorldPass(toIdx, null);
  }

  getTelemetry() {
    return {
      fps: this.reducedMotion ? 0 : this.fps,
      renderWidth: this.renderWidth,
      renderHeight: this.renderHeight,
      pointerX: Number(this.pointerX.toFixed(3)),
      pointerY: Number(this.pointerY.toFixed(3)),
      backend: "WEBGL2",
      scale: Number(this.scale.toFixed(2)),
    };
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    window.removeEventListener("resize", this._onResize);
    document.removeEventListener("visibilitychange", this._onVisibility);
    this.reducedMotionQuery.removeEventListener?.("change", this._onMotionChange);
    window.removeEventListener("pointermove", this._onPointerMove);
    document.removeEventListener("pointerleave", this._onPointerLeave);
    window.removeEventListener("scroll", this._onScroll);
    this.canvas.removeEventListener("webglcontextlost", this._onContextLost, false);
    this.canvas.removeEventListener("webglcontextrestored", this._onContextRestored, false);

    if (!this.contextLost) {
      this._disposeGLResources();
    }
  }
}
