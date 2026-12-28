export const DEFAULT_MODE = "voltage";

export const MODE_ORDER = ["voltage", "nocturne", "phosphor", "legacy"];
export const AUTO_CYCLE_ORDER = ["voltage", "nocturne", "phosphor"];

export const TX_TIMING = {
  outMs: 155,
  inMs: 185,
};

export const AUTO_CYCLE_MS = 18000;

export const MODES = {
  voltage: {
    id: "voltage",
    index: 0,
    code: "01",
    label: "NIGHT_CITY",
    tag: "NIGHT_CITY",
    desc: "Megastructure HUD",
    banner: "SYS.MODE // NIGHT_CITY_HUD",
    readout: "01 // NIGHT_CITY",
    shortcut: "1",
    scramble: true,
  },
  nocturne: {
    id: "nocturne",
    index: 1,
    code: "02",
    label: "NEO_TOKYO",
    tag: "NEO_TOKYO",
    desc: "Refractive Rain Glass",
    banner: "SYS.MODE // NEO_TOKYO_RAIN",
    readout: "02 // NEO_TOKYO",
    shortcut: "2",
    scramble: false,
  },
  phosphor: {
    id: "phosphor",
    index: 2,
    code: "03",
    label: "GHOST_TERM",
    tag: "GHOST_TERM",
    desc: "3D Cyberspace Dive",
    banner: "SYS.MODE // GHOST_TERM_CRT",
    readout: "03 // GHOST_TERM",
    shortcut: "3",
    scramble: true,
  },
  legacy: {
    id: "legacy",
    index: 3,
    code: "00",
    label: "OG_2024",
    tag: "OG_2024",
    desc: "Iridescent Plasma Silk",
    banner: "SYS.MODE // OG_2024_BUFFER",
    readout: "00 // OG_2024",
    shortcut: "0",
    scramble: false,
  },
};

export const isValidMode = (mode) => Object.prototype.hasOwnProperty.call(MODES, mode);
