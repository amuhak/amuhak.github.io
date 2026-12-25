const MASTER_TARGET_GAIN = 0.22;
const MASTER_RAMP_TC = 0.05; // ~95% settled in ~150ms
const BED_CROSSFADE_TC = 0.16;

const BED_LEVELS = {
  voltage: 0.2,
  nocturne: 0.22,
  phosphor: 0.16,
  legacy: 0.18,
};

const PING_FREQS = [1320, 1567.98, 1760, 2093, 2349.32, 2637.02];

function clampMode(modeId) {
  if (
    modeId === "voltage" ||
    modeId === "nocturne" ||
    modeId === "phosphor" ||
    modeId === "legacy"
  ) {
    return modeId;
  }
  return "voltage";
}

function createNoiseBuffer(ctx, durationSec = 2.0) {
  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  // Softened pink-ish noise so rain/sweeps sound warm instead of harsh
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.95 * b2 + white * 0.048;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.35));
  }
  return buffer;
}

export class CyberAudioEngine {
  constructor(initialMode = "voltage") {
    this.enabled = false;
    this.mode = clampMode(initialMode);
    this.destroyed = false;

    this.ctx = null;
    this.masterGain = null;
    this.ambientBus = null;
    this.sfxBus = null;
    this.noiseBuffer = null;

    this.beds = null;
    this.bedNodes = [];
    this.pingTimer = null;
    this.suspendTimer = null;

    this._onVisibilityChange = this._handleVisibilityChange.bind(this);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this._onVisibilityChange);
    }
  }

  toggle() {
    return this.setEnabled(!this.enabled);
  }

  setEnabled(enabled) {
    if (this.destroyed) return false;
    const next = Boolean(enabled);
    this.enabled = next;

    if (next) {
      this._clearSuspendTimer();
      const ctx = this._ensureContext();
      if (!ctx) {
        this.enabled = false;
        return false;
      }

      if (!this._isDocumentHidden()) {
        this._resumeContext(ctx);
        this._rampMaster(MASTER_TARGET_GAIN);
        this._syncBeds();
        this._syncPingScheduler();
      } else {
        this._rampMaster(0);
        this._stopPingScheduler();
      }
    } else {
      this._stopPingScheduler();
      if (this.ctx) {
        this._rampMaster(0);
        this._scheduleSuspend(360);
      }
    }

    return this.enabled;
  }

  setMode(modeId) {
    if (this.destroyed) return;
    this.mode = clampMode(modeId);
    if (!this.ctx || !this.beds) return;
    this._syncBeds();
    this._syncPingScheduler();
  }

  playTransition(_fromMode, toMode) {
    if (this.destroyed || !this.enabled || this._isDocumentHidden()) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (ctx.state === "suspended") this._resumeContext(ctx);

    const target = clampMode(toMode || this.mode);
    const now = ctx.currentTime + 0.004;

    if (target === "voltage") {
      this._playVoltageCue(ctx, now);
    } else if (target === "nocturne") {
      this._playNocturneCue(ctx, now);
    } else if (target === "phosphor") {
      this._playPhosphorCue(ctx, now);
    } else {
      this._playLegacyCue(ctx, now);
    }
  }

  playTick() {
    if (this.destroyed || !this.enabled || this._isDocumentHidden()) return;
    if (!this.ctx || this.ctx.state !== "running" || !this.sfxBus) return;

    const now = this.ctx.currentTime + 0.001;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(1950, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.016);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);

    osc.connect(gain);
    gain.connect(this.sfxBus);

    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.022);
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.enabled = false;

    this._stopPingScheduler();
    this._clearSuspendTimer();

    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this._onVisibilityChange);
    }

    for (const node of this.bedNodes) {
      try {
        if (typeof node.stop === "function") node.stop();
      } catch {
        // Ignore already-stopped nodes
      }
      try {
        node.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
    this.bedNodes = [];
    this.beds = null;

    if (this.ctx) {
      try {
        this.ctx.close().catch(() => {});
      } catch {
        // Ignore close errors
      }
      this.ctx = null;
    }

    this.masterGain = null;
    this.ambientBus = null;
    this.sfxBus = null;
    this.noiseBuffer = null;
  }

  _isDocumentHidden() {
    return typeof document !== "undefined" && Boolean(document.hidden);
  }

  _handleVisibilityChange() {
    if (this.destroyed || !this.ctx) return;

    if (this._isDocumentHidden()) {
      this._stopPingScheduler();
      this._rampMaster(0, 0.035);
      this._scheduleSuspend(240);
    } else if (this.enabled) {
      this._clearSuspendTimer();
      this._resumeContext(this.ctx);
      this._rampMaster(MASTER_TARGET_GAIN, MASTER_RAMP_TC);
      this._syncBeds();
      this._syncPingScheduler();
    }
  }

  _scheduleSuspend(delayMs) {
    this._clearSuspendTimer();
    this.suspendTimer = window.setTimeout(() => {
      this.suspendTimer = null;
      if (!this.ctx || this.destroyed) return;
      if (!this.enabled || this._isDocumentHidden()) {
        try {
          if (this.ctx.state === "running") {
            this.ctx.suspend().catch(() => {});
          }
        } catch {
          // Ignore suspend errors
        }
      }
    }, delayMs);
  }

  _clearSuspendTimer() {
    if (this.suspendTimer !== null) {
      window.clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
  }

  _resumeContext(ctx) {
    try {
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore autoplay resume errors
    }
  }

  _ensureContext() {
    if (this.ctx) return this.ctx;
    if (typeof window === "undefined") return null;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    let ctx;
    try {
      ctx = new AudioCtx();
    } catch {
      return null;
    }

    this.ctx = ctx;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0, ctx.currentTime);
    masterGain.connect(ctx.destination);

    const ambientBus = ctx.createGain();
    ambientBus.gain.setValueAtTime(1, ctx.currentTime);
    ambientBus.connect(masterGain);

    const sfxBus = ctx.createGain();
    sfxBus.gain.setValueAtTime(0.85, ctx.currentTime);
    sfxBus.connect(masterGain);

    this.masterGain = masterGain;
    this.ambientBus = ambientBus;
    this.sfxBus = sfxBus;
    this.noiseBuffer = createNoiseBuffer(ctx, 2.2);

    this._buildAmbientBeds(ctx);
    return ctx;
  }

  _buildAmbientBeds(ctx) {
    this.beds = {
      voltage: this._createVoltageBed(ctx),
      nocturne: this._createNocturneBed(ctx),
      phosphor: this._createPhosphorBed(ctx),
      legacy: this._createLegacyBed(ctx),
    };
  }

  _createVoltageBed(ctx) {
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.connect(this.ambientBus);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(145, ctx.currentTime);
    filter.Q.setValueAtTime(2.0, ctx.currentTime);
    filter.connect(out);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(0.15, ctx.currentTime);
    lfoGain.gain.setValueAtTime(55, ctx.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(55, ctx.currentTime);
    subGain.gain.setValueAtTime(0.55, ctx.currentTime);
    sub.connect(subGain);
    subGain.connect(filter);

    const saw = ctx.createOscillator();
    const sawGain = ctx.createGain();
    saw.type = "sawtooth";
    saw.frequency.setValueAtTime(55.25, ctx.currentTime);
    sawGain.gain.setValueAtTime(0.26, ctx.currentTime);
    saw.connect(sawGain);
    sawGain.connect(filter);

    const fifth = ctx.createOscillator();
    const fifthGain = ctx.createGain();
    fifth.type = "triangle";
    fifth.frequency.setValueAtTime(82.41, ctx.currentTime);
    fifthGain.gain.setValueAtTime(0.14, ctx.currentTime);
    fifth.connect(fifthGain);
    fifthGain.connect(filter);

    sub.start();
    saw.start();
    fifth.start();
    lfo.start();

    this.bedNodes.push(out, filter, lfo, lfoGain, sub, subGain, saw, sawGain, fifth, fifthGain);
    return out;
  }

  _createNocturneBed(ctx) {
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.connect(this.ambientBus);

    // Soft rain bed
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;

    const rainBp = ctx.createBiquadFilter();
    rainBp.type = "bandpass";
    rainBp.frequency.setValueAtTime(980, ctx.currentTime);
    rainBp.Q.setValueAtTime(0.55, ctx.currentTime);

    const rainLp = ctx.createBiquadFilter();
    rainLp.type = "lowpass";
    rainLp.frequency.setValueAtTime(2200, ctx.currentTime);

    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.32, ctx.currentTime);

    rainSrc.connect(rainBp);
    rainBp.connect(rainLp);
    rainLp.connect(rainGain);
    rainGain.connect(out);

    // Warm distant minor-9th dark drone (D2, F2, C3, E3)
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = "lowpass";
    droneFilter.frequency.setValueAtTime(340, ctx.currentTime);
    droneFilter.Q.setValueAtTime(0.9, ctx.currentTime);
    droneFilter.connect(out);

    const droneLfo = ctx.createOscillator();
    const droneLfoGain = ctx.createGain();
    droneLfo.type = "sine";
    droneLfo.frequency.setValueAtTime(0.08, ctx.currentTime);
    droneLfoGain.gain.setValueAtTime(90, ctx.currentTime);
    droneLfo.connect(droneLfoGain);
    droneLfoGain.connect(droneFilter.frequency);

    const droneFreqs = [
      { f: 73.42, type: "sine", amp: 0.28 },
      { f: 87.31, type: "triangle", amp: 0.14 },
      { f: 130.81, type: "sine", amp: 0.12 },
      { f: 164.81, type: "sine", amp: 0.08 },
    ];

    const nodes = [
      out,
      rainSrc,
      rainBp,
      rainLp,
      rainGain,
      droneFilter,
      droneLfo,
      droneLfoGain,
    ];

    for (const part of droneFreqs) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = part.type;
      osc.frequency.setValueAtTime(part.f, ctx.currentTime);
      g.gain.setValueAtTime(part.amp, ctx.currentTime);
      osc.connect(g);
      g.connect(droneFilter);
      osc.start();
      nodes.push(osc, g);
    }

    rainSrc.start();
    droneLfo.start();
    this.bedNodes.push(...nodes);
    return out;
  }

  _createPhosphorBed(ctx) {
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.connect(this.ambientBus);

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(128, ctx.currentTime);
    filter.Q.setValueAtTime(1.4, ctx.currentTime);
    filter.connect(out);

    const hum60 = ctx.createOscillator();
    const g60 = ctx.createGain();
    hum60.type = "sine";
    hum60.frequency.setValueAtTime(60, ctx.currentTime);
    g60.gain.setValueAtTime(0.42, ctx.currentTime);
    hum60.connect(g60);
    g60.connect(out);

    const hum120 = ctx.createOscillator();
    const g120 = ctx.createGain();
    hum120.type = "triangle";
    hum120.frequency.setValueAtTime(120, ctx.currentTime);
    g120.gain.setValueAtTime(0.24, ctx.currentTime);
    hum120.connect(g120);
    g120.connect(filter);

    const hum240 = ctx.createOscillator();
    const g240 = ctx.createGain();
    hum240.type = "sine";
    hum240.frequency.setValueAtTime(240.4, ctx.currentTime);
    g240.gain.setValueAtTime(0.06, ctx.currentTime);
    hum240.connect(g240);
    g240.connect(out);

    // Subtle CRT air hiss
    const hiss = ctx.createBufferSource();
    hiss.buffer = this.noiseBuffer;
    hiss.loop = true;
    const hissBp = ctx.createBiquadFilter();
    hissBp.type = "bandpass";
    hissBp.frequency.setValueAtTime(3200, ctx.currentTime);
    hissBp.Q.setValueAtTime(2.2, ctx.currentTime);
    const hissGain = ctx.createGain();
    hissGain.gain.setValueAtTime(0.045, ctx.currentTime);
    hiss.connect(hissBp);
    hissBp.connect(hissGain);
    hissGain.connect(out);

    hum60.start();
    hum120.start();
    hum240.start();
    hiss.start();

    this.bedNodes.push(
      out,
      filter,
      hum60,
      g60,
      hum120,
      g120,
      hum240,
      g240,
      hiss,
      hissBp,
      hissGain
    );
    return out;
  }

  _createLegacyBed(ctx) {
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.connect(this.ambientBus);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(680, ctx.currentTime);
    filter.Q.setValueAtTime(0.7, ctx.currentTime);
    filter.connect(out);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(0.1, ctx.currentTime);
    lfoGain.gain.setValueAtTime(180, ctx.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    // Warm airy fifth chord pad (A2, E3, A3, E4)
    const voices = [
      { f: 110.0, detune: -3, type: "sine", amp: 0.28 },
      { f: 164.81, detune: 3, type: "triangle", amp: 0.14 },
      { f: 220.0, detune: -4, type: "triangle", amp: 0.1 },
      { f: 220.0, detune: 4, type: "sine", amp: 0.1 },
      { f: 329.63, detune: 2, type: "sine", amp: 0.06 },
    ];

    const nodes = [out, filter, lfo, lfoGain];
    for (const v of voices) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = v.type;
      osc.frequency.setValueAtTime(v.f, ctx.currentTime);
      osc.detune.setValueAtTime(v.detune, ctx.currentTime);
      g.gain.setValueAtTime(v.amp, ctx.currentTime);
      osc.connect(g);
      g.connect(filter);
      osc.start();
      nodes.push(osc, g);
    }

    lfo.start();
    this.bedNodes.push(...nodes);
    return out;
  }

  _rampMaster(target, timeConstant = MASTER_RAMP_TC) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const param = this.masterGain.gain;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(target, now, timeConstant);
  }

  _syncBeds() {
    if (!this.ctx || !this.beds) return;
    const now = this.ctx.currentTime;
    for (const [modeId, gainNode] of Object.entries(this.beds)) {
      const target = modeId === this.mode ? BED_LEVELS[modeId] || 0.18 : 0;
      const param = gainNode.gain;
      param.cancelScheduledValues(now);
      param.setTargetAtTime(target, now, BED_CROSSFADE_TC);
    }
  }

  _syncPingScheduler() {
    if (
      this.destroyed ||
      !this.enabled ||
      this.mode !== "phosphor" ||
      this._isDocumentHidden()
    ) {
      this._stopPingScheduler();
      return;
    }
    if (this.pingTimer !== null) return;

    const delayMs = 4200 + Math.random() * 5600;
    this.pingTimer = window.setTimeout(() => {
      this.pingTimer = null;
      if (
        this.destroyed ||
        !this.enabled ||
        this.mode !== "phosphor" ||
        this._isDocumentHidden()
      ) {
        return;
      }
      this._emitTelemetryPing();
      this._syncPingScheduler();
    }, delayMs);
  }

  _stopPingScheduler() {
    if (this.pingTimer !== null) {
      window.clearTimeout(this.pingTimer);
      this.pingTimer = null;
    }
  }

  _emitTelemetryPing() {
    if (!this.ctx || this.ctx.state !== "running" || !this.ambientBus) return;
    const now = this.ctx.currentTime + 0.005;
    const freq = PING_FREQS[Math.floor(Math.random() * PING_FREQS.length)];

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.032, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc.connect(gain);
    gain.connect(this.ambientBus);

    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.3);
  }

  _playVoltageCue(ctx, now) {
    // Mechanical HUD lock double-click + chirp
    const clicks = [
      { t: 0, f1: 720, f2: 1180, dur: 0.045, amp: 0.14 },
      { t: 0.068, f1: 980, f2: 1460, dur: 0.11, amp: 0.13 },
    ];
    for (const c of clicks) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = "square";
      osc.frequency.setValueAtTime(c.f1, now + c.t);
      osc.frequency.exponentialRampToValueAtTime(c.f2, now + c.t + c.dur * 0.65);

      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1600, now + c.t);
      filter.Q.setValueAtTime(1.8, now + c.t);

      gain.gain.setValueAtTime(0.0001, now + c.t);
      gain.gain.linearRampToValueAtTime(c.amp, now + c.t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + c.t + c.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxBus);

      osc.onended = () => {
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
      osc.start(now + c.t);
      osc.stop(now + c.t + c.dur + 0.015);
    }
  }

  _playNocturneCue(ctx, now) {
    // Wet lowpass noise sweep (~220ms)
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2800, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.22);
    filter.Q.setValueAtTime(3.2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.032);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);

    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    src.start(now, Math.random() * 0.5, 0.24);
  }

  _playPhosphorCue(ctx, now) {
    // CRT degauss sub-thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = "sine";
    thump.frequency.setValueAtTime(118, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.17);

    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.linearRampToValueAtTime(0.26, now + 0.008);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    thump.connect(thumpGain);
    thumpGain.connect(this.sfxBus);
    thump.onended = () => {
      thump.disconnect();
      thumpGain.disconnect();
    };
    thump.start(now);
    thump.stop(now + 0.2);

    // Clean high sine ping
    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = "sine";
    ping.frequency.setValueAtTime(1760, now + 0.05);

    pingGain.gain.setValueAtTime(0.0001, now + 0.05);
    pingGain.gain.linearRampToValueAtTime(0.11, now + 0.06);
    pingGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);

    ping.connect(pingGain);
    pingGain.connect(this.sfxBus);
    ping.onended = () => {
      ping.disconnect();
      pingGain.disconnect();
    };
    ping.start(now + 0.05);
    ping.stop(now + 0.24);
  }

  _playLegacyCue(ctx, now) {
    // Quick upward harmonic shimmer
    const notes = [440, 659.25, 880];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.042;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = idx === 1 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);

      osc.connect(gain);
      gain.connect(this.sfxBus);

      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }
}
