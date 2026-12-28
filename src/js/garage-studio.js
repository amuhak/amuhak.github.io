/**
 * @fileoverview Interactive Cyber-Car Garage, Atmosphere Director (`G`)
 * & Freeze-Frame Cinematic Photo Studio (`P`) overlays.
 */

import { CAR_LIVERIES } from "../scene/car.js";

const UNDERGLOW_PRESETS = [
  { id: "auto", label: "AUTO", hex: null, swatch: "linear-gradient(135deg,#fcee09,#00f0ff)" },
  { id: "cyan", label: "CYAN", hex: "#00f0ff", swatch: "#00f0ff" },
  { id: "magenta", label: "PINK", hex: "#ff2a85", swatch: "#ff2a85" },
  { id: "gold", label: "GOLD", hex: "#fcee09", swatch: "#fcee09" },
  { id: "emerald", label: "MINT", hex: "#00ff88", swatch: "#00ff88" },
  { id: "crimson", label: "RED", hex: "#ff4422", swatch: "#ff4422" },
];

const SKY_MOODS = [
  { id: "default", label: "DEFAULT" },
  { id: "dawn", label: "GOLDEN DAWN" },
  { id: "storm", label: "MIDNIGHT STORM" },
  { id: "eclipse", label: "CYBER ECLIPSE" },
];

export class GarageStudio {
  constructor({
    onSelectLivery = null,
    onSelectUnderglow = null,
    onChangePlate = null,
    onChangeAtmosphere = null,
    onToggleFlight = null,
    onToggleAutoDrive = null,
    onToggleRival = null,
    onTriggerEmp = null,
    onTogglePhoto = null,
    onChangePhotoParams = null,
    onSnapPhoto = null,
    onCloseGarage = null,
  } = {}) {
    this.onSelectLivery = onSelectLivery;
    this.onSelectUnderglow = onSelectUnderglow;
    this.onChangePlate = onChangePlate;
    this.onChangeAtmosphere = onChangeAtmosphere;
    this.onToggleFlight = onToggleFlight;
    this.onToggleAutoDrive = onToggleAutoDrive;
    this.onToggleRival = onToggleRival;
    this.onTriggerEmp = onTriggerEmp;
    this.onTogglePhoto = onTogglePhoto;
    this.onChangePhotoParams = onChangePhotoParams;
    this.onSnapPhoto = onSnapPhoto;
    this.onCloseGarage = onCloseGarage;

    this.garageOpen = false;
    this.photoOpen = false;
    this.state = {
      livery: "sunset",
      underglow: null,
      plate: "AMU-26",
      skyMood: "default",
      rainOverride: 0.45,
      fov: 54,
      rollDeg: 0,
    };

    this._listeners = [];
    this._buildDom();
    this._bindEvents();
  }

  _buildDom() {
    const liveryButtons = Object.entries(CAR_LIVERIES)
      .map(
        ([id, cfg]) =>
          `<button type="button" class="gs-chip${id === this.state.livery ? " is-active" : ""}" data-livery="${id}" title="${cfg.name}">
            <span class="gs-swatch" style="background:${cfg.color}"></span>
            <span class="gs-chip-label">${cfg.name.split(" ")[0]}</span>
          </button>`
      )
      .join("");

    const glowButtons = UNDERGLOW_PRESETS.map(
      (g) =>
        `<button type="button" class="gs-chip${g.hex === null ? " is-active" : ""}" data-glow="${g.id}" data-hex="${g.hex || ""}" title="${g.label}">
          <span class="gs-swatch" style="background:${g.swatch}"></span>
          <span class="gs-chip-label">${g.label}</span>
        </button>`
    ).join("");

    const moodButtons = SKY_MOODS.map(
      (m) =>
        `<button type="button" class="gs-mood-btn${m.id === "default" ? " is-active" : ""}" data-mood="${m.id}">${m.label}</button>`
    ).join("");

    // 1. Garage & Atmosphere Director Drawer
    const garage = document.createElement("aside");
    garage.id = "garage-drawer";
    garage.className = "gs-drawer";
    garage.setAttribute("role", "dialog");
    garage.setAttribute("aria-label", "Cyber-Car Garage & Atmosphere Director");
    garage.setAttribute("aria-hidden", "true");
    garage.innerHTML = `
      <div class="gs-header">
        <div>
          <div class="gs-eyebrow">SHUTO-09 // BAY 04</div>
          <div class="gs-title">GARAGE &amp; SKY</div>
        </div>
        <button type="button" class="gs-close" data-action="close-garage" aria-label="Close Garage">✕</button>
      </div>

      <section class="gs-section">
        <div class="gs-label">CHASSIS LIVERY</div>
        <div class="gs-grid-3">${liveryButtons}</div>
      </section>

      <section class="gs-section">
        <div class="gs-label">NEON &amp; LIGHT TRAILS</div>
        <div class="gs-grid-3">${glowButtons}</div>
      </section>

      <section class="gs-section">
        <label class="gs-label" for="gs-plate-input">LICENSE PLATE (LIVE 3D)</label>
        <input id="gs-plate-input" class="gs-input" type="text" maxlength="7" value="AMU-26" autocomplete="off" spellcheck="false" />
      </section>

      <section class="gs-section">
        <div class="gs-label">CITY ATMOSPHERE</div>
        <div class="gs-grid-2">${moodButtons}</div>
        <div class="gs-slider-row">
          <label for="gs-rain-slider">RAIN</label>
          <input id="gs-rain-slider" type="range" min="0" max="100" value="45" />
          <span class="gs-val" data-ref="rainVal">AUTO</span>
        </div>
      </section>

      <div class="gs-actions">
        <button type="button" class="gs-cta gs-cta--cyan" data-action="flight">SPINNER FLIGHT <kbd>T</kbd></button>
        <button type="button" class="gs-cta" data-action="photo">PHOTO STUDIO <kbd>P</kbd></button>
        <button type="button" class="gs-cta" data-action="rival">CYBER RIVAL <kbd>B</kbd></button>
        <button type="button" class="gs-cta" data-action="emp">LIDAR SCAN <kbd>X</kbd></button>
        <button type="button" class="gs-cta" data-action="autodrive" style="grid-column: 1 / -1;">AUTO DRIVE CRUISE <kbd>U</kbd></button>
      </div>
    `;

    // 2. Freeze-Frame Photo Studio Bar
    const photoBar = document.createElement("div");
    photoBar.id = "photo-studio-bar";
    photoBar.className = "ps-bar";
    photoBar.setAttribute("role", "toolbar");
    photoBar.setAttribute("aria-label", "Freeze-Frame Photo Studio");
    photoBar.setAttribute("aria-hidden", "true");
    photoBar.innerHTML = `
      <div class="ps-hint">DRAG TO ORBIT · SCROLL TO ZOOM</div>
      <div class="ps-controls">
        <label class="ps-slider">
          <span>FOV</span>
          <input type="range" min="35" max="85" value="54" data-ref="fovSlider" />
          <strong data-ref="fovVal">54°</strong>
        </label>
        <label class="ps-slider">
          <span>ROLL</span>
          <input type="range" min="-15" max="15" value="0" data-ref="rollSlider" />
          <strong data-ref="rollVal">0°</strong>
        </label>
      </div>
      <div class="ps-btns">
        <button type="button" class="ps-btn ps-btn--snap" data-action="snap">SNAP PNG</button>
        <button type="button" class="ps-btn" data-action="resume">RESUME <kbd>P</kbd></button>
      </div>
    `;

    // Brief camera shutter flash overlay
    const flash = document.createElement("div");
    flash.className = "ps-flash";
    flash.setAttribute("aria-hidden", "true");

    document.body.append(garage, photoBar, flash);
    this.garageEl = garage;
    this.photoEl = photoBar;
    this.flashEl = flash;
    this.plateInput = garage.querySelector("#gs-plate-input");
    this.rainSlider = garage.querySelector("#gs-rain-slider");
    this.rainVal = garage.querySelector('[data-ref="rainVal"]');
    this.fovSlider = photoBar.querySelector('[data-ref="fovSlider"]');
    this.fovVal = photoBar.querySelector('[data-ref="fovVal"]');
    this.rollSlider = photoBar.querySelector('[data-ref="rollSlider"]');
    this.rollVal = photoBar.querySelector('[data-ref="rollVal"]');
  }

  _bindEvents() {
    const on = (el, type, fn) => {
      if (!el) return;
      el.addEventListener(type, fn);
      this._listeners.push(() => el.removeEventListener(type, fn));
    };

    on(this.garageEl.querySelector('[data-action="close-garage"]'), "click", () => {
      this.setGarageOpen(false);
      this.onCloseGarage?.();
    });

    on(this.garageEl.querySelector('[data-action="flight"]'), "click", () => {
      this.onToggleFlight?.();
    });

    on(this.garageEl.querySelector('[data-action="autodrive"]'), "click", () => {
      this.onToggleAutoDrive?.();
    });

    on(this.garageEl.querySelector('[data-action="rival"]'), "click", () => {
      this.onToggleRival?.();
    });

    on(this.garageEl.querySelector('[data-action="emp"]'), "click", () => {
      this.onTriggerEmp?.();
    });

    on(this.garageEl.querySelector('[data-action="photo"]'), "click", () => {
      this.setGarageOpen(false);
      this.onTogglePhoto?.(true);
    });

    for (const btn of this.garageEl.querySelectorAll("[data-livery]")) {
      on(btn, "click", () => {
        const id = btn.dataset.livery;
        this.state.livery = id;
        this.garageEl.querySelectorAll("[data-livery]").forEach((b) =>
          b.classList.toggle("is-active", b.dataset.livery === id)
        );
        this.onSelectLivery?.(id);
      });
    }

    for (const btn of this.garageEl.querySelectorAll("[data-glow]")) {
      on(btn, "click", () => {
        const hex = btn.dataset.hex || null;
        this.state.underglow = hex;
        this.garageEl.querySelectorAll("[data-glow]").forEach((b) =>
          b.classList.toggle("is-active", b === btn)
        );
        this.onSelectUnderglow?.(hex);
      });
    }

    on(this.plateInput, "input", () => {
      const clean = this.plateInput.value.toUpperCase().replace(/[^A-Z0-9\- ]/g, "").slice(0, 7);
      if (clean !== this.plateInput.value) this.plateInput.value = clean;
      this.state.plate = clean || "AMU-26";
      this.onChangePlate?.(this.state.plate);
    });

    for (const btn of this.garageEl.querySelectorAll("[data-mood]")) {
      on(btn, "click", () => {
        const mood = btn.dataset.mood;
        this.state.skyMood = mood;
        this.garageEl.querySelectorAll("[data-mood]").forEach((b) =>
          b.classList.toggle("is-active", b.dataset.mood === mood)
        );
        this.onChangeAtmosphere?.({ skyMood: mood });
      });
    }

    on(this.rainSlider, "input", () => {
      const val = Number(this.rainSlider.value) / 100;
      this.state.rainOverride = val;
      if (this.rainVal) this.rainVal.textContent = `${Math.round(val * 100)}%`;
      this.onChangeAtmosphere?.({ rainOverride: val });
    });

    // Photo studio controls
    on(this.fovSlider, "input", () => {
      const fov = Number(this.fovSlider.value);
      this.state.fov = fov;
      if (this.fovVal) this.fovVal.textContent = `${fov}°`;
      this.onChangePhotoParams?.({ fov });
    });

    on(this.rollSlider, "input", () => {
      const rollDeg = Number(this.rollSlider.value);
      this.state.rollDeg = rollDeg;
      if (this.rollVal) this.rollVal.textContent = `${rollDeg}°`;
      this.onChangePhotoParams?.({ rollDeg });
    });

    on(this.photoEl.querySelector('[data-action="snap"]'), "click", () => {
      this.triggerFlash();
      this.onSnapPhoto?.(this.state.plate);
    });

    on(this.photoEl.querySelector('[data-action="resume"]'), "click", () => {
      this.onTogglePhoto?.(false);
    });
  }

  triggerFlash() {
    if (!this.flashEl) return;
    this.flashEl.classList.remove("is-flashing");
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add("is-flashing");
  }

  setGarageOpen(open) {
    this.garageOpen = Boolean(open);
    this.garageEl.classList.toggle("is-open", this.garageOpen);
    this.garageEl.setAttribute("aria-hidden", this.garageOpen ? "false" : "true");
    document.documentElement.dataset.garage = String(this.garageOpen);
  }

  setPhotoOpen(open) {
    this.photoOpen = Boolean(open);
    this.photoEl.classList.toggle("is-open", this.photoOpen);
    this.photoEl.setAttribute("aria-hidden", this.photoOpen ? "false" : "true");
    document.documentElement.dataset.photo = String(this.photoOpen);
    if (this.photoOpen) {
      this.setGarageOpen(false);
    }
  }

  syncState({ livery, underglow, plate, skyMood, rainOverride } = {}) {
    if (livery && CAR_LIVERIES[livery]) {
      this.state.livery = livery;
      this.garageEl.querySelectorAll("[data-livery]").forEach((b) =>
        b.classList.toggle("is-active", b.dataset.livery === livery)
      );
    }
    if (underglow !== undefined) {
      this.state.underglow = underglow;
      this.garageEl.querySelectorAll("[data-glow]").forEach((b) =>
        b.classList.toggle("is-active", (b.dataset.hex || null) === underglow)
      );
    }
    if (typeof plate === "string" && this.plateInput) {
      this.state.plate = plate;
      this.plateInput.value = plate;
    }
    if (skyMood) {
      this.state.skyMood = skyMood;
      this.garageEl.querySelectorAll("[data-mood]").forEach((b) =>
        b.classList.toggle("is-active", b.dataset.mood === skyMood)
      );
    }
    if (typeof rainOverride === "number" && this.rainSlider && this.rainVal) {
      this.state.rainOverride = rainOverride;
      this.rainSlider.value = String(Math.round(rainOverride * 100));
      this.rainVal.textContent = `${Math.round(rainOverride * 100)}%`;
    }
  }

  dispose() {
    for (const off of this._listeners) off();
    this._listeners = [];
    this.garageEl?.remove();
    this.photoEl?.remove();
    this.flashEl?.remove();
  }
}
