const MASTER_TARGET_GAIN = 0.22;
const MASTER_RAMP_TC = 0.05; // ~95% settled in ~150ms
const BED_CROSSFADE_TC = 0.16;
const DRIVE_BUS_TARGET_GAIN = 0.42;
const DRIVE_AMBIENT_DUCK_GAIN = 0.58;
const DRIVE_RAMP_TC = 0.12;

const BED_LEVELS = {
  voltage: 0.2,
  nocturne: 0.22,
  phosphor: 0.16,
  legacy: 0.18,
};

const PING_FREQS = [1320, 1567.98, 1760, 2093, 2349.32, 2637.02];

const RADIO_STEP_MS = (60 / 108 / 4) * 1000; // 108 BPM 16th-note step (~138.9ms)
const RADIO_SCALES = {
  voltage: {
    bass: [73.42, 87.31, 98.0, 116.54], // D2, F2, G2, Bb2 (Outrun D minor)
    arp: [293.66, 349.23, 440.0, 523.25, 587.33, 440.0],
    bassType: "sawtooth",
    arpType: "triangle",
  },
  nocturne: {
    bass: [87.31, 103.83, 116.54, 130.81], // F2, Ab2, Bb2, C3 (Rainy synthwave)
    arp: [349.23, 415.3, 523.25, 622.25, 698.46, 523.25],
    bassType: "sawtooth",
    arpType: "sine",
  },
  phosphor: {
    bass: [82.41, 98.0, 110.0, 123.47], // E2, G2, A2, B2 (Terminal pulse)
    arp: [329.63, 392.0, 493.88, 587.33, 659.25, 493.88],
    bassType: "square",
    arpType: "triangle",
  },
  legacy: {
    bass: [110.0, 130.81, 146.83, 164.81], // A2, C3, D3, E3 (Retro arpeggio)
    arp: [440.0, 523.25, 659.25, 783.99, 880.0, 659.25],
    bassType: "sawtooth",
    arpType: "triangle",
  },
};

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

    this.driveActive = false;
    this.driveRig = null;
    this.driveNodes = [];
    this._lastDriveGear = null;
    this._lastDriveShiftAt = 0;
    this._driveShiftDipUntil = 0;

    this.radioEnabled = false;
    this.radioBus = null;
    this.radioFilter = null;
    this.radioTimer = null;
    this._radioStep = 0;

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
        this._syncDriveBus();
      } else {
        this._rampMaster(0);
        this._stopPingScheduler();
        this._syncDriveBus(true);
      }
    } else {
      this._stopPingScheduler();
      this._stopRadioScheduler();
      if (this.ctx) {
        this._syncDriveBus(true);
        this._rampMaster(0);
        this._scheduleSuspend(360);
      }
    }

    return this.enabled;
  }

  toggleRadio() {
    return this.setRadioEnabled(!this.radioEnabled);
  }

  setRadioEnabled(enabled) {
    if (this.destroyed) return false;
    const next = Boolean(enabled);
    this.radioEnabled = next;

    if (next) {
      if (!this.enabled) {
        this.setEnabled(true);
      }
      if (this.enabled && !this._isDocumentHidden()) {
        const ctx = this._ensureContext();
        if (ctx) {
          this._resumeContext(ctx);
          this._ensureRadioBus(ctx);
          this._startRadioScheduler();
        }
      }
    } else {
      this._stopRadioScheduler();
    }

    return this.radioEnabled;
  }

  playGateChime(combo = 1, lapCompleted = false) {
    if (this.destroyed || !this.enabled || this._isDocumentHidden()) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (ctx.state === "suspended") this._resumeContext(ctx);

    const now = ctx.currentTime + 0.004;
    const pitchMult = 1 + Math.min(5, Math.max(0, (Number(combo) || 1) - 1)) * 0.035;
    const notes = [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((f, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(f * pitchMult, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.009);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);

      osc.connect(gain);
      gain.connect(this.sfxBus);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(t);
      osc.stop(t + 0.26);
    });

    if (lapCompleted) {
      const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      chord.forEach((f) => {
        const t = now + 0.24;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, t);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.075, t + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);

        osc.connect(gain);
        gain.connect(this.sfxBus);
        osc.onended = () => {
          osc.disconnect();
          gain.disconnect();
        };
        osc.start(t);
        osc.stop(t + 0.68);
      });
    }
  }

  playHorn() {
    if (this.destroyed || !this.enabled || this._isDocumentHidden()) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (ctx.state === "suspended") this._resumeContext(ctx);

    const now = ctx.currentTime + 0.003;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1100, now);
    filter.Q.setValueAtTime(1.4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.016);
    gain.gain.setValueAtTime(0.22, now + 0.19);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

    const oscA = ctx.createOscillator();
    oscA.type = "sawtooth";
    oscA.frequency.setValueAtTime(370, now);

    const oscB = ctx.createOscillator();
    oscB.type = "triangle";
    oscB.frequency.setValueAtTime(466.16, now);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);

    const cleanup = () => {
      try {
        oscA.disconnect();
        oscB.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // Ignore
      }
    };
    oscA.onended = cleanup;

    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + 0.28);
    oscB.stop(now + 0.28);
  }

  playFlightTransform(entering = true) {
    if (this.destroyed || !this.enabled || this._isDocumentHidden()) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (ctx.state === "suspended") this._resumeContext(ctx);

    const now = ctx.currentTime + 0.004;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(entering ? 120 : 480, now);
    osc.frequency.exponentialRampToValueAtTime(entering ? 520 : 95, now + 0.42);

    filter.type = "bandpass";
    filter.frequency.setValueAtTime(entering ? 380 : 1400, now);
    filter.frequency.exponentialRampToValueAtTime(entering ? 1850 : 280, now + 0.42);
    filter.Q.setValueAtTime(2.6, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    osc.onended = () => {
      osc.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.48);
  }

  playEmpPulse() {
    if (this.destroyed || !this.enabled || this._isDocumentHidden()) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (ctx.state === "suspended") this._resumeContext(ctx);

    const now = ctx.currentTime + 0.004;

    // 1. Sub-bass sine drop (115 Hz -> 34 Hz)
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = "sine";
    subOsc.frequency.setValueAtTime(115, now);
    subOsc.frequency.exponentialRampToValueAtTime(34, now + 0.42);

    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.28, now + 0.014);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);

    subOsc.connect(subGain);
    subGain.connect(this.sfxBus);
    subOsc.onended = () => {
      subOsc.disconnect();
      subGain.disconnect();
    };
    subOsc.start(now);
    subOsc.stop(now + 0.46);

    // 2. Resonant crystalline LiDAR sonar sweep (420 -> 1680 -> 980 Hz)
    const pingOsc = ctx.createOscillator();
    const pingFilter = ctx.createBiquadFilter();
    const pingGain = ctx.createGain();

    pingOsc.type = "triangle";
    pingOsc.frequency.setValueAtTime(420, now);
    pingOsc.frequency.exponentialRampToValueAtTime(1680, now + 0.22);
    pingOsc.frequency.exponentialRampToValueAtTime(980, now + 0.55);

    pingFilter.type = "bandpass";
    pingFilter.frequency.setValueAtTime(1100, now);
    pingFilter.Q.setValueAtTime(4.5, now);

    pingGain.gain.setValueAtTime(0.0001, now);
    pingGain.gain.linearRampToValueAtTime(0.15, now + 0.02);
    pingGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);

    pingOsc.connect(pingFilter);
    pingFilter.connect(pingGain);
    pingGain.connect(this.sfxBus);
    pingOsc.onended = () => {
      pingOsc.disconnect();
      pingFilter.disconnect();
      pingGain.disconnect();
    };
    pingOsc.start(now);
    pingOsc.stop(now + 0.58);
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

  setDriveActive(active) {
    if (this.destroyed) return;
    const next = Boolean(active);
    if (next === this.driveActive) return;
    this.driveActive = next;
    this._lastDriveGear = null;
    this._driveShiftDipUntil = 0;

    if (next && this.enabled && !this._isDocumentHidden()) {
      const ctx = this._ensureContext();
      if (ctx) {
        this._clearSuspendTimer();
        this._resumeContext(ctx);
        this._ensureDriveRig(ctx);
        this._syncDriveBus();
      }
    } else {
      this._syncDriveBus(!next);
    }
  }

  updateDriveAudio({
    speedKmh = 0,
    rpmNorm = 0,
    gear = 1,
    boosting = false,
    drifting = false,
    flightActive = false,
  } = {}) {
    if (
      this.destroyed ||
      !this.enabled ||
      !this.driveActive ||
      this._isDocumentHidden()
    ) {
      return;
    }

    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;

    const rig = this._ensureDriveRig(ctx);
    if (!rig) return;

    const now = ctx.currentTime;
    const rpmRaw = Number(rpmNorm);
    const rpm = Number.isFinite(rpmRaw) ? Math.max(0, Math.min(1, rpmRaw)) : 0;
    const spdRaw = Number(speedKmh);
    const spd = Number.isFinite(spdRaw) ? Math.max(0, spdRaw) : 0;
    const isBoost = Boolean(boosting);
    const isDrift = Boolean(drifting);
    const isFlight = Boolean(flightActive);

    // Gear upshift harmonic pitch-dip blip
    const gearNum =
      gear === "R" || gear === "N" || gear === null || gear === undefined
        ? 0
        : Math.max(0, Math.round(Number(gear) || 0));

    if (
      this._lastDriveGear !== null &&
      this._lastDriveGear > 0 &&
      gearNum > this._lastDriveGear &&
      now - this._lastDriveShiftAt > 0.18
    ) {
      this._lastDriveShiftAt = now;
      this._driveShiftDipUntil = now + 0.13;
      this._triggerShiftBlip(ctx, rig, now);
    }
    this._lastDriveGear = gearNum;

    // Engine dual detuned sawtooth/triangle + sub oscillator tracking rpmNorm (55Hz -> 210Hz)
    let baseFreq = 55 + rpm * 155;
    if (now < this._driveShiftDipUntil) {
      baseFreq *= 0.84;
    }
    const freqTc = now < this._driveShiftDipUntil ? 0.025 : 0.045;

    rig.oscSaw.frequency.setTargetAtTime(baseFreq, now, freqTc);
    rig.oscTri.frequency.setTargetAtTime(baseFreq, now, freqTc);
    rig.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, freqTc);

    const filterFreq = 160 + rpm * 620 + (isBoost ? 340 : 0) + (isFlight ? 420 : 0);
    rig.engineFilter.frequency.setTargetAtTime(filterFreq, now, 0.055);
    rig.engineFilter.Q.setTargetAtTime(isBoost ? 3.1 : isFlight ? 2.8 : 2.3, now, 0.06);

    const engineLevel = 0.42 + rpm * 0.42 + (isBoost ? 0.14 : 0);
    if (now >= this._driveShiftDipUntil) {
      rig.engineGain.gain.setTargetAtTime(engineLevel, now, 0.06);
    }

    // Tire-screech filtered noise whisper when drifting on ground
    const screechTarget =
      !isFlight && isDrift && spd > 25 ? Math.min(0.24, 0.05 + ((spd - 25) / 140) * 0.19) : 0;
    rig.screechFilter.frequency.setTargetAtTime(
      1600 + Math.min(spd, 220) * 3.8,
      now,
      0.06
    );
    rig.screechGain.gain.setTargetAtTime(screechTarget, now, isDrift ? 0.05 : 0.09);

    // Resonant high-pass turbine whoosh + whine when boosting OR hovering in Spinner Flight Mode
    rig.boostFilter.frequency.setTargetAtTime(640 + rpm * 980, now, 0.05);
    rig.boostOsc.frequency.setTargetAtTime(310 + rpm * 540, now, 0.055);
    rig.boostGain.gain.setTargetAtTime(isBoost ? 0.22 : isFlight ? 0.11 : 0, now, isBoost ? 0.05 : 0.12);
    rig.boostWhineGain.gain.setTargetAtTime(
      isBoost ? 0.068 : isFlight ? 0.036 : 0,
      now,
      isBoost ? 0.06 : 0.14
    );
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.enabled = false;

    this._stopPingScheduler();
    this._stopRadioScheduler();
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

    for (const node of this.driveNodes) {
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
    this.driveNodes = [];
    this.driveRig = null;
    this.driveActive = false;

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
    this.radioBus = null;
    this.radioFilter = null;
    this.noiseBuffer = null;
  }

  _ensureRadioBus(ctx) {
    if (this.radioBus) return this.radioBus;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2400, ctx.currentTime);
    filter.Q.setValueAtTime(1.1, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, ctx.currentTime);

    filter.connect(gain);
    gain.connect(this.masterGain);

    this.radioFilter = filter;
    this.radioBus = gain;
    return gain;
  }

  _startRadioScheduler() {
    if (this.radioTimer !== null || this.destroyed) return;
    this._radioStep = 0;
    this.radioTimer = window.setInterval(() => {
      if (
        this.destroyed ||
        !this.enabled ||
        !this.radioEnabled ||
        this._isDocumentHidden()
      ) {
        return;
      }
      this._triggerRadioStep();
    }, RADIO_STEP_MS);
  }

  _stopRadioScheduler() {
    if (this.radioTimer !== null) {
      window.clearInterval(this.radioTimer);
      this.radioTimer = null;
    }
  }

  _triggerRadioStep() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const bus = this._ensureRadioBus(ctx);
    const scale = RADIO_SCALES[this.mode] || RADIO_SCALES.voltage;
    const step = this._radioStep % 64;
    const beatInBar = step % 16;
    const bar = Math.floor(step / 16) % scale.bass.length;
    const now = ctx.currentTime + 0.005;

    // 1. Soft punchy synthwave kick on beats 0, 4, 8, 12
    if (beatInBar % 4 === 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.42, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

      osc.connect(gain);
      gain.connect(bus);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(now);
      osc.stop(now + 0.24);
    }

    // 2. Syncopated driving bassline (8th/16th pulse)
    if (beatInBar % 2 === 0 || beatInBar === 11 || beatInBar === 15) {
      const bassFreq = scale.bass[bar] * (beatInBar === 14 ? 2 : 1);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = scale.bassType;
      osc.frequency.setValueAtTime(bassFreq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

      osc.connect(gain);
      gain.connect(bus);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(now);
      osc.stop(now + 0.2);
    }

    // 3. Shimmering arpeggio synth voice
    const arpFreq = scale.arp[(step + bar) % scale.arp.length];
    if (beatInBar % 2 === 1 || beatInBar % 4 === 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = scale.arpType;
      osc.frequency.setValueAtTime(arpFreq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

      osc.connect(gain);
      gain.connect(bus);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(now);
      osc.stop(now + 0.24);
    }

    // 4. Airy offbeat hi-hat tick
    if (beatInBar % 2 === 1 && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(6400, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(beatInBar % 4 === 2 ? 0.11 : 0.065, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

      src.connect(hp);
      hp.connect(gain);
      gain.connect(bus);
      src.onended = () => {
        src.disconnect();
        hp.disconnect();
        gain.disconnect();
      };
      src.start(now, Math.random() * 0.8, 0.05);
    }

    this._radioStep = (this._radioStep + 1) % 64;
  }

  _isDocumentHidden() {
    return typeof document !== "undefined" && Boolean(document.hidden);
  }

  _handleVisibilityChange() {
    if (this.destroyed || !this.ctx) return;

    if (this._isDocumentHidden()) {
      this._stopPingScheduler();
      this._stopRadioScheduler();
      this._syncDriveBus(true);
      this._rampMaster(0, 0.035);
      this._scheduleSuspend(240);
    } else if (this.enabled) {
      this._clearSuspendTimer();
      this._resumeContext(this.ctx);
      this._rampMaster(MASTER_TARGET_GAIN, MASTER_RAMP_TC);
      this._syncBeds();
      this._syncPingScheduler();
      this._syncDriveBus();
      if (this.radioEnabled) {
        this._startRadioScheduler();
      }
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

  _ensureDriveRig(ctx) {
    if (this.driveRig) return this.driveRig;
    if (!ctx || !this.masterGain || !this.noiseBuffer) return null;

    const now = ctx.currentTime;

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0, now);
    bus.connect(this.masterGain);

    // Engine bus: dual detuned sawtooth/triangle + sub sine through low-pass filter
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.setValueAtTime(180, now);
    engineFilter.Q.setValueAtTime(2.3, now);

    const engineGain = ctx.createGain();
    engineGain.gain.setValueAtTime(0.42, now);

    engineFilter.connect(engineGain);
    engineGain.connect(bus);

    const oscSaw = ctx.createOscillator();
    const sawGain = ctx.createGain();
    oscSaw.type = "sawtooth";
    oscSaw.frequency.setValueAtTime(55, now);
    oscSaw.detune.setValueAtTime(-7, now);
    sawGain.gain.setValueAtTime(0.24, now);
    oscSaw.connect(sawGain);
    sawGain.connect(engineFilter);

    const oscTri = ctx.createOscillator();
    const triGain = ctx.createGain();
    oscTri.type = "triangle";
    oscTri.frequency.setValueAtTime(55, now);
    oscTri.detune.setValueAtTime(7, now);
    triGain.gain.setValueAtTime(0.36, now);
    oscTri.connect(triGain);
    triGain.connect(engineFilter);

    const oscSub = ctx.createOscillator();
    const subGain = ctx.createGain();
    oscSub.type = "sine";
    oscSub.frequency.setValueAtTime(27.5, now);
    subGain.gain.setValueAtTime(0.32, now);
    oscSub.connect(subGain);
    subGain.connect(engineFilter);

    // Filtered noise tire-screech layer
    const screechSrc = ctx.createBufferSource();
    screechSrc.buffer = this.noiseBuffer;
    screechSrc.loop = true;

    const screechFilter = ctx.createBiquadFilter();
    screechFilter.type = "bandpass";
    screechFilter.frequency.setValueAtTime(1850, now);
    screechFilter.Q.setValueAtTime(4.8, now);

    const screechGain = ctx.createGain();
    screechGain.gain.setValueAtTime(0, now);

    screechSrc.connect(screechFilter);
    screechFilter.connect(screechGain);
    screechGain.connect(bus);

    // Resonant high-pass boost turbine whoosh + subtle sine whine
    const boostSrc = ctx.createBufferSource();
    boostSrc.buffer = this.noiseBuffer;
    boostSrc.loop = true;

    const boostFilter = ctx.createBiquadFilter();
    boostFilter.type = "highpass";
    boostFilter.frequency.setValueAtTime(720, now);
    boostFilter.Q.setValueAtTime(3.6, now);

    const boostGain = ctx.createGain();
    boostGain.gain.setValueAtTime(0, now);

    boostSrc.connect(boostFilter);
    boostFilter.connect(boostGain);
    boostGain.connect(bus);

    const boostOsc = ctx.createOscillator();
    const boostWhineGain = ctx.createGain();
    boostOsc.type = "sine";
    boostOsc.frequency.setValueAtTime(360, now);
    boostWhineGain.gain.setValueAtTime(0, now);
    boostOsc.connect(boostWhineGain);
    boostWhineGain.connect(bus);

    oscSaw.start(now);
    oscTri.start(now);
    oscSub.start(now);
    screechSrc.start(now);
    boostSrc.start(now);
    boostOsc.start(now);

    this.driveNodes.push(
      bus,
      engineFilter,
      engineGain,
      oscSaw,
      sawGain,
      oscTri,
      triGain,
      oscSub,
      subGain,
      screechSrc,
      screechFilter,
      screechGain,
      boostSrc,
      boostFilter,
      boostGain,
      boostOsc,
      boostWhineGain
    );

    this.driveRig = {
      bus,
      engineFilter,
      engineGain,
      oscSaw,
      oscTri,
      oscSub,
      screechFilter,
      screechGain,
      boostFilter,
      boostGain,
      boostOsc,
      boostWhineGain,
    };
    return this.driveRig;
  }

  _syncDriveBus(forceOff = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const shouldPlay =
      !forceOff &&
      this.enabled &&
      this.driveActive &&
      !this._isDocumentHidden() &&
      !this.destroyed;

    if (this.driveRig) {
      const busParam = this.driveRig.bus.gain;
      busParam.cancelScheduledValues(now);
      busParam.setTargetAtTime(shouldPlay ? DRIVE_BUS_TARGET_GAIN : 0, now, DRIVE_RAMP_TC);

      if (!shouldPlay) {
        this.driveRig.screechGain.gain.cancelScheduledValues(now);
        this.driveRig.screechGain.gain.setTargetAtTime(0, now, 0.06);
        this.driveRig.boostGain.gain.cancelScheduledValues(now);
        this.driveRig.boostGain.gain.setTargetAtTime(0, now, 0.08);
        this.driveRig.boostWhineGain.gain.cancelScheduledValues(now);
        this.driveRig.boostWhineGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }

    if (this.ambientBus) {
      const ambParam = this.ambientBus.gain;
      ambParam.cancelScheduledValues(now);
      ambParam.setTargetAtTime(shouldPlay ? DRIVE_AMBIENT_DUCK_GAIN : 1, now, 0.18);
    }
  }

  _triggerShiftBlip(ctx, rig, now) {
    // Brief dip in engine gain + subtle turbo flutter harmonic
    const eg = rig.engineGain.gain;
    eg.cancelScheduledValues(now);
    eg.setValueAtTime(Math.max(0.18, eg.value), now);
    eg.linearRampToValueAtTime(0.24, now + 0.032);
    eg.setTargetAtTime(0.62, now + 0.045, 0.065);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(195, now + 0.085);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

    osc.connect(gain);
    gain.connect(rig.bus);

    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.105);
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
