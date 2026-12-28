import projectsData from "../data/projects.json";

const GROUP_ORDER = ["SIGNALS", "CONTROLS", "NAVIGATE", "PROJECTS", "PROFILES"];
const CLOSE_ANIM_MS = 170;

function isEditableElement(el) {
  if (!el || !(el instanceof Element)) return false;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (el.isContentEditable) return true;
  return false;
}

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function scoreMatch(query, haystack) {
  if (!query) return 1;
  const q = query.toLowerCase().trim();
  if (!q) return 1;
  const text = haystack.toLowerCase();

  const directIdx = text.indexOf(q);
  if (directIdx === 0) return 1000;
  if (directIdx !== -1) {
    const prev = text[directIdx - 1];
    const boundary = prev === " " || prev === "/" || prev === "-" || prev === "_";
    return boundary ? 820 - directIdx : 640 - Math.min(directIdx, 120);
  }

  // Fuzzy ordered subsequence match
  let qi = 0;
  let score = 0;
  let consecutive = 0;
  for (let i = 0; i < text.length && qi < q.length; i += 1) {
    if (text[i] === q[qi]) {
      qi += 1;
      consecutive += 1;
      score += 10 + consecutive * 6;
    } else {
      consecutive = 0;
    }
  }
  return qi === q.length ? score : 0;
}

function openExternal(url) {
  window.open(url, "_blank", "noopener,noreferrer");
}

export class CommandDeck {
  constructor({
    onSelectMode,
    onToggleZen,
    onToggleAudio,
    onToggleAuto,
    onToggleDrive,
    onRespawnCar,
    onToggleRadio,
    onCycleCamera,
    onToggleFlight,
    onToggleAutoDrive,
    onToggleRival,
    onTriggerEmp,
    onToggleGarage,
    onTogglePhoto,
    onTeleportEdenFalls,
    onTeleportSkybridge,
    onNavigate,
    getState,
    onTick,
  } = {}) {
    this.onSelectMode = onSelectMode;
    this.onToggleZen = onToggleZen;
    this.onToggleAudio = onToggleAudio;
    this.onToggleAuto = onToggleAuto;
    this.onToggleDrive = onToggleDrive;
    this.onRespawnCar = onRespawnCar;
    this.onToggleRadio = onToggleRadio;
    this.onCycleCamera = onCycleCamera;
    this.onToggleFlight = onToggleFlight;
    this.onToggleAutoDrive = onToggleAutoDrive;
    this.onToggleRival = onToggleRival;
    this.onTriggerEmp = onTriggerEmp;
    this.onToggleGarage = onToggleGarage;
    this.onTogglePhoto = onTogglePhoto;
    this.onTeleportEdenFalls = onTeleportEdenFalls;
    this.onTeleportSkybridge = onTeleportSkybridge;
    this.onNavigate = onNavigate;
    this.getState = getState;
    this.onTick = onTick;

    this._isOpen = false;
    this._activeIndex = 0;
    this._filtered = [];
    this._previousFocus = null;
    this._closeTimer = null;
    this._destroyed = false;

    this.items = this._buildItems();
    this._buildDom();

    this._onGlobalKeyDown = this._handleGlobalKeyDown.bind(this);
    this._onInput = this._handleInput.bind(this);
    this._onInputKeyDown = this._handleInputKeyDown.bind(this);
    this._onRootClick = this._handleRootClick.bind(this);
    this._onListClick = this._handleListClick.bind(this);
    this._onListPointerMove = this._handleListPointerMove.bind(this);

    document.addEventListener("keydown", this._onGlobalKeyDown);
    this.input.addEventListener("input", this._onInput);
    this.input.addEventListener("keydown", this._onInputKeyDown);
    this.root.addEventListener("click", this._onRootClick);
    this.list.addEventListener("click", this._onListClick);
    this.list.addEventListener("pointermove", this._onListPointerMove);
  }

  isOpen() {
    return this._isOpen;
  }

  open() {
    if (this._destroyed || this._isOpen) return;

    if (this._closeTimer !== null) {
      window.clearTimeout(this._closeTimer);
      this._closeTimer = null;
    }

    this._previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    this._isOpen = true;
    this.root.hidden = false;
    this.root.setAttribute("aria-hidden", "false");
    this.input.value = "";
    this.input.setAttribute("aria-expanded", "true");

    this._renderList("");

    // Force style frame so CSS open transition runs cleanly
    window.requestAnimationFrame(() => {
      if (!this._isOpen || this._destroyed) return;
      this.root.classList.add("is-open");
      this.input.focus({ preventScroll: true });
    });
  }

  close() {
    if (this._destroyed || !this._isOpen) return;

    this._isOpen = false;
    this.root.classList.remove("is-open");
    this.root.setAttribute("aria-hidden", "true");
    this.input.setAttribute("aria-expanded", "false");
    this.input.removeAttribute("aria-activedescendant");

    const restoreFocus = this._previousFocus;
    this._previousFocus = null;
    if (restoreFocus && typeof restoreFocus.focus === "function" && restoreFocus.isConnected) {
      restoreFocus.focus({ preventScroll: true });
    }

    const delay = prefersReducedMotion() ? 0 : CLOSE_ANIM_MS;
    if (this._closeTimer !== null) window.clearTimeout(this._closeTimer);
    if (delay === 0) {
      this.root.hidden = true;
    } else {
      this._closeTimer = window.setTimeout(() => {
        this._closeTimer = null;
        if (!this._isOpen && !this._destroyed) {
          this.root.hidden = true;
        }
      }, delay);
    }
  }

  toggle() {
    if (this._isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._isOpen = false;

    if (this._closeTimer !== null) {
      window.clearTimeout(this._closeTimer);
      this._closeTimer = null;
    }

    document.removeEventListener("keydown", this._onGlobalKeyDown);
    this.input.removeEventListener("input", this._onInput);
    this.input.removeEventListener("keydown", this._onInputKeyDown);
    this.root.removeEventListener("click", this._onRootClick);
    this.list.removeEventListener("click", this._onListClick);
    this.list.removeEventListener("pointermove", this._onListPointerMove);

    this.root.remove();
  }

  _readState() {
    try {
      const s = this.getState?.() || {};
      return {
        mode: s.mode || "voltage",
        zen: Boolean(s.zen),
        audio: Boolean(s.audio),
        auto: Boolean(s.auto),
        drive: Boolean(s.drive),
        rival: Boolean(s.rival),
      };
    } catch {
      return { mode: "voltage", zen: false, audio: false, auto: false, drive: false, rival: false };
    }
  }

  _buildItems() {
    const signals = [
      {
        id: "mode-voltage",
        group: "SIGNALS",
        title: "01 // NIGHT_CITY",
        subtitle: "Megastructure HUD shader",
        keywords: "voltage cyber yellow 2077 world theme signal",
        key: "1",
        badge: (state) => (state.mode === "voltage" ? { text: "ACTIVE", tone: "active" } : null),
        run: () => this.onSelectMode?.("voltage"),
      },
      {
        id: "mode-nocturne",
        group: "SIGNALS",
        title: "02 // NEO_TOKYO",
        subtitle: "Refractive rain glass shader",
        keywords: "nocturne cyan pink blade runner akira rain world theme signal",
        key: "2",
        badge: (state) => (state.mode === "nocturne" ? { text: "ACTIVE", tone: "active" } : null),
        run: () => this.onSelectMode?.("nocturne"),
      },
      {
        id: "mode-phosphor",
        group: "SIGNALS",
        title: "03 // GHOST_TERM",
        subtitle: "3D cyberspace dive CRT shader",
        keywords: "phosphor green terminal crt ghost shell world theme signal",
        key: "3",
        badge: (state) => (state.mode === "phosphor" ? { text: "ACTIVE", tone: "active" } : null),
        run: () => this.onSelectMode?.("phosphor"),
      },
      {
        id: "mode-legacy",
        group: "SIGNALS",
        title: "00 // OG_2024",
        subtitle: "Iridescent plasma silk archive",
        keywords: "legacy original 2024 gradient archive world theme signal",
        key: "0",
        badge: (state) => (state.mode === "legacy" ? { text: "ACTIVE", tone: "active" } : null),
        run: () => this.onSelectMode?.("legacy"),
      },
    ];

    const controls = [
      {
        id: "ctrl-drive",
        group: "CONTROLS",
        title: "Toggle Free Drive (3D Cyber-Coupe)",
        subtitle: "Drive the cyber-coupe through the live 3D city",
        keywords: "drive car coupe vehicle free explore 3d street road boulevard",
        key: "E",
        badge: (state) =>
          state.drive
            ? { text: "ACTIVE", tone: "active" }
            : { text: "STANDBY", tone: "off" },
        run: () => this.onToggleDrive?.(),
      },
      {
        id: "ctrl-respawn",
        group: "CONTROLS",
        title: "Respawn Cyber-Coupe on Boulevard",
        subtitle: "Reset vehicle position and heading to the main avenue",
        keywords: "respawn reset car coupe boulevard spawn position unstuck",
        key: "R",
        run: () => this.onRespawnCar?.(),
      },
      {
        id: "ctrl-radio",
        group: "CONTROLS",
        title: "Toggle Synthwave Radio",
        subtitle: "108 BPM procedural outrun radio (auto-enables audio)",
        keywords: "radio music synthwave outrun beat song audio v",
        key: "V",
        badge: (state) =>
          state.radio ? { text: "ON", tone: "on" } : { text: "OFF", tone: "off" },
        run: () => this.onToggleRadio?.(),
      },
      {
        id: "ctrl-camera",
        group: "CONTROLS",
        title: "Cycle Free Drive Camera",
        subtitle: "Switch between Chase, Bumper, and Orbit tracking cams",
        keywords: "camera view chase bumper orbit angle c",
        key: "C",
        run: () => this.onCycleCamera?.(),
      },
      {
        id: "ctrl-autodrive",
        group: "CONTROLS",
        title: "Toggle Auto-Drive City Cruise",
        subtitle: "Autonomously cruise the curved boulevard, Eden Falls & sky canyon",
        keywords: "auto drive autopilot cruise self driving tour autonomous u",
        key: "U",
        run: () => this.onToggleAutoDrive?.(),
      },
      {
        id: "ctrl-rival",
        group: "CONTROLS",
        title: "Toggle Cyber-Rival Ghost Race",
        subtitle: "Spawn a holographic rival supercar racing the boulevard loop",
        keywords: "rival ghost race duel opponent holographic b",
        key: "B",
        badge: (state) =>
          state.rival ? { text: "ON", tone: "on" } : { text: "OFF", tone: "off" },
        run: () => this.onToggleRival?.(),
      },
      {
        id: "ctrl-emp",
        group: "CONTROLS",
        title: "Fire Tactical LiDAR Scan Pulse",
        subtitle: "Sweep a 3D holographic scan wave across the city +25% Nitro",
        keywords: "emp lidar scan pulse ping wave nitro x",
        key: "X",
        run: () => this.onTriggerEmp?.(),
      },
      {
        id: "ctrl-flight",
        group: "CONTROLS",
        title: "Toggle Spinner VTOL Flight Mode",
        subtitle: "Fold wheels flat & fly freely through the skyscraper canyon",
        keywords: "flight fly hover vtol spinner blade runner sky canyon t",
        key: "T",
        run: () => this.onToggleFlight?.(),
      },
      {
        id: "ctrl-garage",
        group: "CONTROLS",
        title: "Open Cyber-Car Garage & Sky Studio",
        subtitle: "Swap clearcoat paint, underglow, 3D plate, sky mood & rain",
        keywords: "garage paint livery plate custom sky weather dawn storm g",
        key: "G",
        run: () => this.onToggleGarage?.(),
      },
      {
        id: "ctrl-photo",
        group: "CONTROLS",
        title: "Open Freeze-Frame Photo Studio",
        subtitle: "Freeze time mid-drift or mid-flight, orbit, roll & snap PNG",
        keywords: "photo camera freeze screenshot png orbit studio p",
        key: "P",
        run: () => this.onTogglePhoto?.(),
      },
      {
        id: "tp-eden-falls",
        group: "NAVIGATE",
        title: "Teleport: Eden Falls & Holo-Koi",
        subtitle: "Jump directly in front of the cascade & swimming holographic koi",
        keywords: "teleport eden falls waterfall koi fish lagoon holo jump",
        run: () => this.onTeleportEdenFalls?.(),
      },
      {
        id: "tp-skybridge",
        group: "NAVIGATE",
        title: "Teleport: Sector 04 Skybridge",
        subtitle: "Jump to the curved northern corridor beneath the maglev & skybridge",
        keywords: "teleport sector 04 skybridge linear algebra maglev jump",
        run: () => this.onTeleportSkybridge?.(),
      },
      {
        id: "ctrl-zen",
        group: "CONTROLS",
        title: "Toggle Free-Look Zen Mode",
        subtitle: "Hide UI chrome and explore the 3D city world",
        keywords: "zen hide chrome fullscreen explore camera look",
        key: "H",
        badge: (state) =>
          state.zen ? { text: "ON", tone: "on" } : { text: "OFF", tone: "off" },
        run: () => this.onToggleZen?.(),
      },
      {
        id: "ctrl-audio",
        group: "CONTROLS",
        title: "Toggle Procedural Audio Synth",
        subtitle: "Web Audio API atmospheric beds & cues",
        keywords: "audio sound sfx synth mute unmute music ambient",
        key: "M",
        badge: (state) =>
          state.audio ? { text: "ON", tone: "on" } : { text: "OFF", tone: "off" },
        run: () => this.onToggleAudio?.(),
      },
      {
        id: "ctrl-auto",
        group: "CONTROLS",
        title: "Toggle Auto-Cycle Signal",
        subtitle: "Automatically rotate through 3D city lighting modes",
        keywords: "auto cycle rotate slideshow signal timer",
        key: "A",
        badge: (state) =>
          state.auto ? { text: "ON", tone: "on" } : { text: "OFF", tone: "off" },
        run: () => this.onToggleAuto?.(),
      },
    ];

    const navigate = [
      {
        id: "nav-home",
        group: "NAVIGATE",
        title: "Jump to Home",
        subtitle: "Hero overview & signal deck",
        keywords: "home top start hero",
        run: () => this._navigateSection("home"),
      },
      {
        id: "nav-projects",
        group: "NAVIGATE",
        title: "Jump to Projects",
        subtitle: "Selected engineering & systems work",
        keywords: "projects work portfolio code",
        run: () => this._navigateSection("projects"),
      },
      {
        id: "nav-about",
        group: "NAVIGATE",
        title: "Jump to About",
        subtitle: "Dossier, links & archive notes",
        keywords: "about dossier bio info contact",
        run: () => this._navigateSection("about"),
      },
    ];

    const projects = (Array.isArray(projectsData?.projects) ? projectsData.projects : []).map(
      (proj, idx) => ({
        id: `proj-${idx}`,
        group: "PROJECTS",
        title: proj.title,
        subtitle: proj.description,
        keywords: `${proj.linkText || ""} ${proj.url || ""} project launch`,
        key: "↗",
        badge: () =>
          proj.linkText ? { text: proj.linkText.toUpperCase(), tone: "meta" } : null,
        run: () => {
          if (proj.url) openExternal(proj.url);
        },
      })
    );

    const profiles = [
      {
        id: "prof-github",
        group: "PROFILES",
        title: "GitHub Profile",
        subtitle: "github.com/amuhak",
        keywords: "github git code repos social profile",
        key: "↗",
        run: () => openExternal("https://github.com/amuhak"),
      },
      {
        id: "prof-linkedin",
        group: "PROFILES",
        title: "LinkedIn Profile",
        subtitle: "linkedin.com/in/amuhak",
        keywords: "linkedin network resume social profile",
        key: "↗",
        run: () => openExternal("https://www.linkedin.com/in/amuhak"),
      },
    ];

    return [...signals, ...controls, ...navigate, ...projects, ...profiles];
  }

  _navigateSection(sectionId) {
    if (typeof this.onNavigate === "function") {
      this.onNavigate(sectionId);
      return;
    }
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
    } else {
      window.location.hash = `#${sectionId}`;
    }
  }

  _buildDom() {
    const existing = document.getElementById("command-deck");
    if (existing) existing.remove();

    const root = document.createElement("div");
    root.id = "command-deck";
    root.className = "cmd-backdrop";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", "Cyber command deck");
    root.setAttribute("aria-hidden", "true");
    root.hidden = true;

    const panel = document.createElement("div");
    panel.className = "cmd-panel";

    const header = document.createElement("div");
    header.className = "cmd-header";

    const prompt = document.createElement("span");
    prompt.className = "cmd-prompt";
    prompt.setAttribute("aria-hidden", "true");
    prompt.textContent = "CMD // >";

    const input = document.createElement("input");
    input.type = "text";
    input.className = "cmd-input";
    input.placeholder = "Type a signal, command, or project...";
    input.setAttribute("aria-label", "Search commands");
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-controls", "cmd-results-list");
    input.autocomplete = "off";
    input.spellcheck = false;

    const escPill = document.createElement("kbd");
    escPill.className = "cmd-esc-hint";
    escPill.textContent = "ESC";

    header.append(prompt, input, escPill);

    const list = document.createElement("div");
    list.id = "cmd-results-list";
    list.className = "cmd-results";
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", "Available commands");

    const footer = document.createElement("div");
    footer.className = "cmd-footer";

    const footerHints = [
      { key: "↑↓", label: "NAVIGATE" },
      { key: "↵", label: "RUN" },
      { key: "ESC", label: "CLOSE" },
    ];
    footerHints.forEach((hint, idx) => {
      if (idx > 0) {
        const sep = document.createElement("span");
        sep.className = "cmd-footer-sep";
        sep.setAttribute("aria-hidden", "true");
        sep.textContent = "·";
        footer.appendChild(sep);
      }
      const wrap = document.createElement("span");
      wrap.className = "cmd-hint";
      const kbd = document.createElement("kbd");
      kbd.textContent = hint.key;
      wrap.append(kbd, document.createTextNode(` ${hint.label}`));
      footer.appendChild(wrap);
    });

    panel.append(header, list, footer);
    root.appendChild(panel);
    document.body.appendChild(root);

    this.root = root;
    this.panel = panel;
    this.input = input;
    this.list = list;
  }

  _handleGlobalKeyDown(event) {
    if (this._destroyed) return;

    const key = event.key;
    if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === "k") {
      event.preventDefault();
      if (!event.repeat) this.toggle();
      return;
    }

    if (this._isOpen) {
      if (key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.close();
      }
      return;
    }

    if (
      key === "/" &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !isEditableElement(document.activeElement)
    ) {
      event.preventDefault();
      this.open();
    }
  }

  _handleInput() {
    this._renderList(this.input.value);
  }

  _handleInputKeyDown(event) {
    const len = this._filtered.length;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (len > 0) this._setActiveIndex((this._activeIndex + 1) % len, true);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (len > 0) this._setActiveIndex((this._activeIndex - 1 + len) % len, true);
    } else if (event.key === "Home") {
      if (len > 0) {
        event.preventDefault();
        this._setActiveIndex(0, true);
      }
    } else if (event.key === "End") {
      if (len > 0) {
        event.preventDefault();
        this._setActiveIndex(len - 1, true);
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (len > 0) this._executeIndex(this._activeIndex);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      this.close();
    }
  }

  _handleRootClick(event) {
    if (event.target === this.root) {
      this.close();
    }
  }

  _handleListClick(event) {
    const row = event.target.closest?.(".cmd-item");
    if (!row) return;
    const idx = Number(row.dataset.index);
    if (Number.isInteger(idx) && idx >= 0 && idx < this._filtered.length) {
      this._executeIndex(idx);
    }
  }

  _handleListPointerMove(event) {
    const row = event.target.closest?.(".cmd-item");
    if (!row) return;
    const idx = Number(row.dataset.index);
    if (Number.isInteger(idx) && idx !== this._activeIndex) {
      this._setActiveIndex(idx, false);
    }
  }

  _executeIndex(index) {
    const item = this._filtered[index];
    if (!item) return;
    this.onTick?.();
    this.close();
    item.run?.();
  }

  _setActiveIndex(index, scroll) {
    const prev = this.list.querySelector(`.cmd-item[data-index="${this._activeIndex}"]`);
    if (prev) {
      prev.classList.remove("is-active");
      prev.setAttribute("aria-selected", "false");
    }

    this._activeIndex = index;
    const next = this.list.querySelector(`.cmd-item[data-index="${index}"]`);
    if (next) {
      next.classList.add("is-active");
      next.setAttribute("aria-selected", "true");
      this.input.setAttribute("aria-activedescendant", next.id);
      if (scroll) {
        next.scrollIntoView({ block: "nearest" });
      }
    } else {
      this.input.removeAttribute("aria-activedescendant");
    }
  }

  _renderList(query) {
    const state = this._readState();
    const trimmed = (query || "").trim();

    const matched = [];
    for (const item of this.items) {
      const haystack = `${item.title} ${item.subtitle || ""} ${item.group} ${item.keywords || ""}`;
      const score = scoreMatch(trimmed, haystack);
      if (score > 0) {
        matched.push({ item, score });
      }
    }

    const grouped = new Map();
    for (const group of GROUP_ORDER) grouped.set(group, []);
    for (const entry of matched) {
      const bucket = grouped.get(entry.item.group) || [];
      bucket.push(entry);
      grouped.set(entry.item.group, bucket);
    }

    this._filtered = [];
    this.list.textContent = "";

    const fragment = document.createDocumentFragment();

    for (const groupName of GROUP_ORDER) {
      const entries = grouped.get(groupName);
      if (!entries || entries.length === 0) continue;

      if (trimmed) {
        entries.sort((a, b) => b.score - a.score);
      }

      const groupLabel = document.createElement("div");
      groupLabel.className = "cmd-group-label";
      groupLabel.setAttribute("role", "presentation");
      groupLabel.textContent = groupName;
      fragment.appendChild(groupLabel);

      for (const { item } of entries) {
        const index = this._filtered.length;
        this._filtered.push(item);

        const row = document.createElement("button");
        row.type = "button";
        row.id = `cmd-opt-${item.id}`;
        row.className = "cmd-item";
        row.dataset.index = String(index);
        row.setAttribute("role", "option");
        row.setAttribute("aria-selected", "false");

        const textWrap = document.createElement("span");
        textWrap.className = "cmd-item-text";

        const titleEl = document.createElement("span");
        titleEl.className = "cmd-item-title";
        titleEl.textContent = item.title;
        textWrap.appendChild(titleEl);

        if (item.subtitle) {
          const subEl = document.createElement("span");
          subEl.className = "cmd-item-sub";
          subEl.textContent = item.subtitle;
          textWrap.appendChild(subEl);
        }

        const metaWrap = document.createElement("span");
        metaWrap.className = "cmd-item-meta";

        const badgeInfo = typeof item.badge === "function" ? item.badge(state) : null;
        if (badgeInfo) {
          const badgeEl = document.createElement("span");
          badgeEl.className = `cmd-badge cmd-badge--${badgeInfo.tone}`;
          badgeEl.textContent = badgeInfo.text;
          metaWrap.appendChild(badgeEl);
        }

        if (item.key) {
          const kbd = document.createElement("kbd");
          kbd.className = "cmd-item-key";
          kbd.textContent = item.key;
          metaWrap.appendChild(kbd);
        }

        row.append(textWrap, metaWrap);
        fragment.appendChild(row);
      }
    }

    if (this._filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "cmd-empty";
      empty.textContent = `NO SIGNAL MATCH // "${trimmed}"`;
      fragment.appendChild(empty);
      this._activeIndex = 0;
      this.input.removeAttribute("aria-activedescendant");
    }

    this.list.appendChild(fragment);

    if (this._filtered.length > 0) {
      this._activeIndex = 0;
      this._setActiveIndex(0, false);
      this.list.scrollTop = 0;
    }
  }
}
