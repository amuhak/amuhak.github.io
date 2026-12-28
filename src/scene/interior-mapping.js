/**
 * @fileoverview Procedural 3D Parallax Interior Mapping System (`interior-mapping.js`).
 * Synthesizes an 8x8 (64-room) 1-point perspective cyberpunk interior atlas (`2048x2048` on
 * desktop, `1024x1024` on coarse-pointer mobile) across 8 distinct architectural archetypes
 * and injects single-pass tangent-space 3D box raycasting into `MeshStandardMaterial` /
 * `MeshPhysicalMaterial` skyscraper & shopfront facades (including `InstancedMesh`).
 *
 * Multiplicative per-window GLSL variation (horizontal mirroring -> 128 layouts, continuous
 * slatted Venetian blind drop heights, color-temperature & occupancy jitter, variable room
 * depth `0.42..0.85`, and subtle live CRT/TV flicker) turns 64 painted rooms into thousands
 * of non-repeating lived-in windows while chaining cleanly with `injectWorldModeShader`.
 */

import * as THREE_NS from "three";
import { createSharedUniforms } from "./contracts.js";

/** Number of room tiles per row/column in the square interior atlas (`8x8 = 64` rooms). */
export const ATLAS_GRID = 8;

/** Total unique procedural rooms painted in the atlas. */
export const ATLAS_ROOM_COUNT = ATLAS_GRID * ATLAS_GRID;

/**
 * Recommended `[cols, rows]` room grids matching the 4 facade variants in `textures.js`:
 * - Variant 0 (Shinjuku 16x32 curtain-wall): `[8, 32]` (2-pane wide suites x 32 spandrel floors)
 * - Variant 1 (Precast concrete 12x24 ribbons): `[6, 24]`
 * - Variant 2 (Tokyo residential 8x28 balconies): `[8, 28]`
 * - Variant 3 (Landmark / cylindrical glass): `[8, 32]`
 */
export const FACADE_ROOM_GRIDS = Object.freeze([
  Object.freeze([8, 32]),
  Object.freeze([6, 24]),
  Object.freeze([8, 28]),
  Object.freeze([8, 32]),
]);

// Normalized back-wall inset inside each 1-point perspective room tile:
// Back wall occupies [0.18, 0.82] x [0.18, 0.82] (scale = 0.64), matching GLSL `mix(1.0, 0.64, depthFrac)`.
const BACK_INSET = 0.18;
const BACK_SPAN = 1.0 - BACK_INSET * 2.0; // 0.64

// ============================================================================
// DETERMINISTIC PRNG & CANVAS HELPERS
// ============================================================================

/**
 * Mulberry32 deterministic PRNG in `[0, 1)`.
 * @param {number} seed
 * @returns {() => number}
 */
function createRng(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexRgba(hex, alpha) {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function shouldUseMobileAtlasSize() {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches) {
    return true;
  }
  return (window.innerWidth || 1440) <= 768;
}

function createOffscreenCanvas(width, height) {
  if (typeof document !== "undefined" && typeof document.createElement === "function") {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    return c;
  }
  if (typeof OffscreenCanvas !== "undefined") {
    return /** @type {any} */ (new OffscreenCanvas(width, height));
  }
  return null;
}

function fillQuad(ctx, x0, y0, x1, y1, x2, y2, x3, y3, fillStyle) {
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.closePath();
  ctx.fill();
}

// ============================================================================
// 8x8 PROCEDURAL 1-POINT PERSPECTIVE CYBERPUNK ROOM COMPOSER
// ============================================================================

/**
 * Paints a single 1-point perspective 3D room cell at `(ox, oy)` of pixel dimension `S`.
 * Archetypes (`0..7`, 8 variations each = 64 rooms):
 * 0: Cozy Cyberpunk Apartments
 * 1: High-Rise Ramen & Izakaya Lounges
 * 2: Server Racks & Neural Data Labs
 * 3: Cyber-Cafes & Neon Retro Arcades
 * 4: Minimalist Shinjuku High-Rise Offices
 * 5: Botanical Solarium & Artist Lofts
 * 6: Neon Bio-Clinics & Cybernetics Studios
 * 7: Dim Moonlit / Standby Night Corridors
 */
function paintRoomCell(ctx, ox, oy, S, roomIndex) {
  const archetype = Math.floor(roomIndex / 8);
  const variant = roomIndex % 8;
  const rng = createRng(7919 + roomIndex * 6151 + archetype * 997);

  const bx0 = ox + S * BACK_INSET;
  const by0 = oy + S * BACK_INSET;
  const bx1 = ox + S * (1 - BACK_INSET);
  const by1 = oy + S * (1 - BACK_INSET);
  const bw = S * BACK_SPAN;
  const bh = S * BACK_SPAN;

  // Helper mapping normalized back-wall coords [0..1] to canvas pixels
  const bpx = (u) => bx0 + u * bw;
  const bpy = (v) => by0 + v * bh;

  // Palette per archetype
  const palettes = [
    // 0: Cozy Apartments
    {
      ceilA: "#2b1d17", ceilB: "#5c3b28",
      wallSideA: "#241814", wallSideB: "#6b432b",
      backTop: "#7a4c30", backBot: "#362118",
      floorA: "#3d261a", floorB: "#1e130e",
      lightMain: "#ffd394", lightAccent: pick(rng, ["#ff8a50", "#4ce8ff", "#ff5e9c", "#ffc86b"]),
    },
    // 1: Ramen / Izakaya Lounges
    {
      ceilA: "#26120d", ceilB: "#5e2918",
      wallSideA: "#2b150e", wallSideB: "#78371c",
      backTop: "#873e1e", backBot: "#3b1a0e",
      floorA: "#422114", floorB: "#1f0f0a",
      lightMain: "#ffb764", lightAccent: pick(rng, ["#ff4238", "#ffd54f", "#ff6e40", "#40e0d0"]),
    },
    // 2: Server & Data Labs
    {
      ceilA: "#0d1b28", ceilB: "#1c3b52",
      wallSideA: "#0a1622", wallSideB: "#19354a",
      backTop: "#1f425c", backBot: "#0c1c2b",
      floorA: "#152838", floorB: "#09131c",
      lightMain: "#b8f0ff", lightAccent: pick(rng, ["#00f0ff", "#00ff88", "#ffb300", "#38b6ff"]),
    },
    // 3: Cyber-Cafes & Arcades
    {
      ceilA: "#160c28", ceilB: "#331b59",
      wallSideA: "#140b24", wallSideB: "#3d1e66",
      backTop: "#452173", backBot: "#1a0d30",
      floorA: "#251442", floorB: "#10081f",
      lightMain: "#e0b8ff", lightAccent: pick(rng, ["#ff2a85", "#00f0ff", "#fcee09", "#b84dff"]),
    },
    // 4: Shinjuku High-Rise Offices
    {
      ceilA: "#24303f", ceilB: "#556c85",
      wallSideA: "#1d2734", wallSideB: "#4b6078",
      backTop: "#5c738c", backBot: "#2a3747",
      floorA: "#2c3847", floorB: "#18202a",
      lightMain: pick(rng, ["#eaf6ff", "#fff0d6", "#dceeff"]),
      lightAccent: pick(rng, ["#7ad7ff", "#ffd18c", "#98e2c6"]),
    },
    // 5: Botanical Solarium & Artist Lofts
    {
      ceilA: "#26281d", ceilB: "#5d6144",
      wallSideA: "#23251b", wallSideB: "#636649",
      backTop: "#757856", backBot: "#343828",
      floorA: "#4a3826", floorB: "#241b13",
      lightMain: "#ffe6b3", lightAccent: pick(rng, ["#7be068", "#ffb86b", "#5cd6a8"]),
    },
    // 6: Neon Bio-Clinics & Cyberware Studios
    {
      ceilA: "#0f262e", ceilB: "#2a6070",
      wallSideA: "#0d2129", wallSideB: "#285a69",
      backTop: "#327080", backBot: "#15333d",
      floorA: "#1c404a", floorB: "#0d2026",
      lightMain: "#d4fbff", lightAccent: pick(rng, ["#00f5d4", "#00d8ff", "#ff4d79"]),
    },
    // 7: Dim Moonlit / Standby Night Rooms
    {
      ceilA: "#090f1a", ceilB: "#142236",
      wallSideA: "#080d17", wallSideB: "#132033",
      backTop: "#182840", backBot: "#0b1320",
      floorA: "#101a29", floorB: "#070c14",
      lightMain: "#527396", lightAccent: pick(rng, ["#ff2a40", "#ff9e44", "#00d8ff"]),
    },
  ];

  const pal = palettes[archetype];

  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, S, S);
  ctx.clip();

  // 1. Paint 5 perspective room box planes (extends cleanly to full [0..S] edges to prevent mip bleed)
  const ceilGrad = ctx.createLinearGradient(ox, oy, ox, by0);
  ceilGrad.addColorStop(0, pal.ceilA);
  ceilGrad.addColorStop(1, pal.ceilB);
  fillQuad(ctx, ox, oy, ox + S, oy, bx1, by0, bx0, by0, ceilGrad);

  const floorGrad = ctx.createLinearGradient(ox, by1, ox, oy + S);
  floorGrad.addColorStop(0, pal.floorA);
  floorGrad.addColorStop(1, pal.floorB);
  fillQuad(ctx, bx0, by1, bx1, by1, ox + S, oy + S, ox, oy + S, floorGrad);

  const leftGrad = ctx.createLinearGradient(ox, oy, bx0, oy);
  leftGrad.addColorStop(0, pal.wallSideA);
  leftGrad.addColorStop(1, pal.wallSideB);
  fillQuad(ctx, ox, oy, bx0, by0, bx0, by1, ox, oy + S, leftGrad);

  const rightGrad = ctx.createLinearGradient(ox + S, oy, bx1, oy);
  rightGrad.addColorStop(0, pal.wallSideA);
  rightGrad.addColorStop(1, pal.wallSideB);
  fillQuad(ctx, bx1, by0, ox + S, oy, ox + S, oy + S, bx1, by1, rightGrad);

  const backGrad = ctx.createLinearGradient(bx0, by0, bx0, by1);
  backGrad.addColorStop(0, pal.backTop);
  backGrad.addColorStop(1, pal.backBot);
  ctx.fillStyle = backGrad;
  ctx.fillRect(bx0, by0, bw, bh);

  // Soft radial light pool on back wall so rooms glow organically from within
  const glowCx = bpx(0.28 + rng() * 0.44);
  const glowCy = bpy(0.22 + rng() * 0.28);
  const wallGlow = ctx.createRadialGradient(glowCx, glowCy, S * 0.02, glowCx, glowCy, S * 0.42);
  wallGlow.addColorStop(0, hexRgba(pal.lightMain, archetype === 7 ? 0.16 : 0.44));
  wallGlow.addColorStop(0.55, hexRgba(pal.lightAccent, archetype === 7 ? 0.06 : 0.16));
  wallGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = wallGlow;
  ctx.fillRect(ox, oy, S, S);

  // 2. Ceiling Light Fixtures (4 varied styles across variants, muted in archetype 7)
  if (archetype !== 7) {
    const ceilStyle = (variant + archetype) % 4;
    if (ceilStyle === 0) {
      // Twin perspective linear LED troffer strips running front-to-back
      for (const side of [-1, 1]) {
        const fxFront = ox + S * (0.5 + side * 0.22);
        const fxBack = ox + S * (0.5 + side * 0.14);
        const wFront = S * 0.045;
        const wBack = S * 0.028;
        fillQuad(
          ctx,
          fxFront - wFront, oy + S * 0.025,
          fxFront + wFront, oy + S * 0.025,
          fxBack + wBack, by0 - S * 0.018,
          fxBack - wBack, by0 - S * 0.018,
          pal.lightMain
        );
      }
    } else if (ceilStyle === 1) {
      // Suspended pendant lamp / warm glowing sphere on cord
      const px = bpx(0.32 + (variant % 3) * 0.18);
      const py = oy + S * (0.19 + (variant % 2) * 0.06);
      ctx.strokeStyle = "rgba(18, 18, 24, 0.85)";
      ctx.lineWidth = Math.max(1, S * 0.01);
      ctx.beginPath();
      ctx.moveTo(px, oy + S * 0.06);
      ctx.lineTo(px, py);
      ctx.stroke();

      const pGlow = ctx.createRadialGradient(px, py, S * 0.01, px, py, S * 0.11);
      pGlow.addColorStop(0, "#ffffff");
      pGlow.addColorStop(0.35, pal.lightMain);
      pGlow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = pGlow;
      ctx.fillRect(px - S * 0.11, py - S * 0.11, S * 0.22, S * 0.22);
    } else if (ceilStyle === 2) {
      // Neon perimeter ceiling cove light bar along top of back wall & side cornices
      ctx.fillStyle = pal.lightAccent;
      ctx.fillRect(bx0 + S * 0.02, by0 - S * 0.016, bw - S * 0.04, S * 0.024);
      ctx.fillStyle = hexRgba(pal.lightMain, 0.85);
      ctx.fillRect(bx0 + S * 0.08, by0 - S * 0.01, bw - S * 0.16, S * 0.012);
    } else {
      // Recessed grid of 3 warm/cool architectural downlight spots
      for (let s = 0; s < 3; s += 1) {
        const sx = ox + S * (0.28 + s * 0.22);
        const sy = oy + S * 0.1;
        const sg = ctx.createRadialGradient(sx, sy, S * 0.006, sx, sy, S * 0.055);
        sg.addColorStop(0, "#ffffff");
        sg.addColorStop(0.45, pal.lightMain);
        sg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = sg;
        ctx.fillRect(sx - S * 0.06, sy - S * 0.06, S * 0.12, S * 0.12);
      }
    }
  }

  // 3. Side-Wall Perspective Shelving / Partitions / Conduit Lines
  if (rng() < 0.65 && archetype !== 7) {
    const onLeft = rng() < 0.5;
    ctx.fillStyle = "rgba(14, 16, 24, 0.62)";
    for (let sh = 0; sh < 3; sh += 1) {
      const yFrac = 0.34 + sh * 0.16;
      const yOut = oy + S * yFrac;
      const yIn = by0 + bh * yFrac;
      if (onLeft) {
        fillQuad(ctx, ox + S * 0.02, yOut, bx0, yIn, bx0, yIn + S * 0.018, ox + S * 0.02, yOut + S * 0.024, "rgba(18, 16, 22, 0.7)");
      } else {
        fillQuad(ctx, bx1, yIn, ox + S * 0.98, yOut, ox + S * 0.98, yOut + S * 0.024, bx1, yIn + S * 0.018, "rgba(18, 16, 22, 0.7)");
      }
    }
  }

  // 4. Archetype-Specific Back-Wall & Midground Furniture / Props
  if (archetype === 0) {
    // COZY CYBERPUNK APARTMENT: Bookshelf, glowing TV/holo-poster, floor lamp, plant, sofa
    const shelfLeft = variant % 2 === 0;
    const sx = shelfLeft ? bpx(0.06) : bpx(0.66);
    const sw = bw * 0.28;
    const sy = bpy(0.24);
    const sh = bh * 0.74;
    ctx.fillStyle = "#18110e";
    ctx.fillRect(sx, sy, sw, sh);
    const bookColors = ["#d9534f", "#5bc0de", "#f0ad4e", "#e6e2d8", "#5cb85c", "#c77dff"];
    for (let row = 0; row < 4; row += 1) {
      const ry = sy + (row + 0.18) * (sh / 4);
      ctx.fillStyle = "#2e1f18";
      ctx.fillRect(sx, ry + sh * 0.17, sw, S * 0.012);
      let bxCur = sx + S * 0.012;
      while (bxCur < sx + sw - S * 0.022) {
        const bkW = S * (0.012 + rng() * 0.016);
        const bkH = sh * (0.11 + rng() * 0.06);
        ctx.fillStyle = pick(rng, bookColors);
        ctx.fillRect(bxCur, ry + sh * 0.17 - bkH, bkW, bkH);
        bxCur += bkW + S * 0.005;
      }
    }

    // Glowing wall widescreen TV or neon poster
    const tvX = shelfLeft ? bpx(0.42) : bpx(0.12);
    const tvY = bpy(0.28 + (variant % 3) * 0.05);
    const tvW = bw * 0.46;
    const tvH = bh * 0.30;
    ctx.fillStyle = "#0e121a";
    ctx.fillRect(tvX - S * 0.012, tvY - S * 0.012, tvW + S * 0.024, tvH + S * 0.024);
    const tvGrad = ctx.createLinearGradient(tvX, tvY, tvX + tvW, tvY + tvH);
    tvGrad.addColorStop(0, pal.lightAccent);
    tvGrad.addColorStop(1, pal.lightMain);
    ctx.fillStyle = tvGrad;
    ctx.fillRect(tvX, tvY, tvW, tvH);

    // Warm floor lamp cone + low couch silhouette
    const lx = shelfLeft ? bpx(0.9) : bpx(0.1);
    const lg = ctx.createRadialGradient(lx, bpy(0.48), S * 0.01, lx, bpy(0.48), S * 0.14);
    lg.addColorStop(0, "#fff6e0");
    lg.addColorStop(0.4, hexRgba("#ffb75e", 0.75));
    lg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = lg;
    ctx.fillRect(lx - S * 0.14, bpy(0.34), S * 0.28, S * 0.28);

    ctx.fillStyle = "#1c1412";
    ctx.fillRect(bpx(0.22), bpy(0.76), bw * 0.56, bh * 0.26);
  } else if (archetype === 1) {
    // HIGH-RISE RAMEN / IZAKAYA BAR: wooden slats, backlit bottle shelves, chochin lanterns, bar counter + stools
    ctx.fillStyle = "rgba(32, 14, 8, 0.48)";
    for (let sl = 0; sl < 14; sl += 1) {
      ctx.fillRect(bpx(sl / 14), by0, S * 0.01, bh);
    }

    // Backlit bottle shelves
    const shX = bpx(0.1);
    const shW = bw * 0.8;
    for (let r = 0; r < 2; r += 1) {
      const sy = bpy(0.26 + r * 0.22);
      ctx.fillStyle = hexRgba("#ffcc7a", 0.75);
      ctx.fillRect(shX, sy, shW, bh * 0.14);
      const bottleCols = ["#ff5252", "#40c4ff", "#ffd740", "#69f0ae", "#e040fb"];
      for (let b = 0; b < 9; b += 1) {
        const bx = shX + (b + 0.35) * (shW / 9.6);
        const bH = bh * (0.07 + rng() * 0.055);
        ctx.fillStyle = pick(rng, bottleCols);
        ctx.fillRect(bx, sy + bh * 0.14 - bH, S * 0.02, bH);
      }
      ctx.fillStyle = "#241008";
      ctx.fillRect(shX - S * 0.01, sy + bh * 0.14, shW + S * 0.02, S * 0.016);
    }

    // Hanging warm red/amber paper lanterns (chochin)
    const numLanterns = 2 + (variant % 2);
    for (let l = 0; l < numLanterns; l += 1) {
      const lx = bpx(0.24 + (l * 0.52) / Math.max(1, numLanterns - 1));
      const ly = bpy(0.13);
      ctx.fillStyle = l % 2 === 0 ? "#ff4e33" : "#ffaa33";
      ctx.beginPath();
      ctx.arc(lx, ly, S * 0.042, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff2cc";
      ctx.fillRect(lx - S * 0.016, ly - S * 0.016, S * 0.032, S * 0.032);
    }

    // Timber bar counter + stool silhouettes in foreground
    ctx.fillStyle = "#4d2414";
    ctx.fillRect(ox + S * 0.1, by1 - bh * 0.24, S * 0.8, S * 0.06);
    ctx.fillStyle = "#170b07";
    ctx.fillRect(ox + S * 0.1, by1 - bh * 0.18, S * 0.8, S * 0.32);
    for (let st = 0; st < 4; st += 1) {
      const stX = ox + S * (0.2 + st * 0.19);
      ctx.fillStyle = "#0d0705";
      ctx.fillRect(stX, by1 - bh * 0.14, S * 0.065, S * 0.03);
      ctx.fillRect(stX + S * 0.025, by1 - bh * 0.11, S * 0.016, S * 0.26);
    }
  } else if (archetype === 2) {
    // SERVER & AI DATA LAB: monolith racks + twinkling cyan/emerald/amber LED arrays + dual-monitor console
    const racks = 3 + (variant % 2);
    for (let rk = 0; rk < racks; rk += 1) {
      const rx = bpx(0.07 + rk * (0.88 / racks));
      const rw = (bw * 0.76) / racks;
      const ry = bpy(0.14);
      const rh = bh * 0.84;
      ctx.fillStyle = "#070e17";
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = "#1e3c54";
      ctx.lineWidth = Math.max(1, S * 0.006);
      ctx.strokeRect(rx, ry, rw, rh);

      for (let uRow = 0; uRow < 11; uRow += 1) {
        const uy = ry + S * 0.02 + uRow * ((rh - S * 0.04) / 11);
        if (rng() < 0.82) {
          const ledCol = rng() < 0.55 ? "#00f0ff" : rng() < 0.78 ? "#00ff88" : "#ffb300";
          ctx.fillStyle = ledCol;
          const segW = rw * (0.25 + rng() * 0.5);
          ctx.fillRect(rx + S * 0.014, uy, segW, S * 0.012);
        }
      }
    }

    // Foreground glowing terminal monitor desk
    ctx.fillStyle = "#00f0ff";
    ctx.fillRect(ox + S * 0.3, by1 - S * 0.08, S * 0.16, S * 0.075);
    ctx.fillStyle = "#00ff99";
    ctx.fillRect(ox + S * 0.5, by1 - S * 0.08, S * 0.16, S * 0.075);
    ctx.fillStyle = "#0b131d";
    ctx.fillRect(ox + S * 0.16, by1 - S * 0.005, S * 0.68, S * 0.14);
  } else if (archetype === 3) {
    // CYBER-CAFE & RETRO ARCADE: neon cove stripe, row of glowing CRT arcade cabinets / ultrawide pods
    ctx.fillStyle = pal.lightAccent;
    ctx.fillRect(bpx(0.08), bpy(0.1), bw * 0.84, S * 0.022);

    const cabs = 3;
    const screenCols = ["#ff2a85", "#00f0ff", "#fcee09", "#9d4edd"];
    for (let c = 0; c < cabs; c += 1) {
      const cx = bpx(0.08 + c * 0.3);
      const cw = bw * 0.24;
      const cy = bpy(0.28);
      const ch = bh * 0.7;
      ctx.fillStyle = "#10081c";
      ctx.fillRect(cx, cy, cw, ch);
      const sc = screenCols[(c + variant) % screenCols.length];
      ctx.fillStyle = sc;
      ctx.fillRect(cx + S * 0.014, cy + S * 0.015, cw - S * 0.028, S * 0.022); // marquee
      ctx.fillStyle = hexRgba(sc, 0.88);
      ctx.fillRect(cx + S * 0.016, cy + S * 0.055, cw - S * 0.032, ch * 0.36); // CRT screen
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(cx + S * 0.024, cy + S * 0.07, (cw - S * 0.048) * 0.55, S * 0.014);
    }
  } else if (archetype === 4) {
    // SHINJUKU CORPORATE OFFICE: back-wall schematic/presentation board, glass mullions, workstation monitors + chairs
    const boardX = bpx(0.16);
    const boardY = bpy(0.2);
    const boardW = bw * 0.68;
    const boardH = bh * 0.36;
    ctx.fillStyle = hexRgba("#e8f6ff", 0.72);
    ctx.fillRect(boardX, boardY, boardW, boardH);
    ctx.fillStyle = pal.lightAccent;
    ctx.fillRect(boardX + S * 0.025, boardY + S * 0.03, boardW * 0.38, S * 0.022);
    ctx.fillStyle = "#2b4257";
    ctx.fillRect(boardX + S * 0.025, boardY + S * 0.075, boardW * 0.75, S * 0.014);
    ctx.fillRect(boardX + S * 0.025, boardY + S * 0.11, boardW * 0.55, S * 0.014);

    // Dual office workstation monitors & chair backs
    for (let d = 0; d < 2; d += 1) {
      const dx = bpx(0.14 + d * 0.42);
      ctx.fillStyle = "#d8f2ff";
      ctx.fillRect(dx, bpy(0.62), bw * 0.28, bh * 0.15);
      ctx.fillStyle = "#16202b";
      ctx.fillRect(dx + bw * 0.06, bpy(0.70), bw * 0.16, bh * 0.3);
    }
    ctx.fillStyle = "#243140";
    ctx.fillRect(ox + S * 0.12, by1 - S * 0.02, S * 0.76, S * 0.045);
  } else if (archetype === 5) {
    // BOTANICAL SOLARIUM & LOFT: backlit shoji/warm panel, hanging vines, lush potted tropical leaves
    ctx.fillStyle = hexRgba("#fff0c4", 0.65);
    ctx.fillRect(bpx(0.18), bpy(0.16), bw * 0.64, bh * 0.56);
    ctx.strokeStyle = "#3d3526";
    ctx.lineWidth = Math.max(1, S * 0.008);
    ctx.strokeRect(bpx(0.18), bpy(0.16), bw * 0.64, bh * 0.56);
    ctx.strokeRect(bpx(0.5), bpy(0.16), 1, bh * 0.56);

    // Trailing ceiling vines
    const leafColors = ["#1e4024", "#2e5e32", "#477d42", "#152e1a"];
    for (let v = 0; v < 7; v += 1) {
      const vx = bpx(0.08 + v * 0.14);
      const vLen = bh * (0.24 + rng() * 0.34);
      ctx.fillStyle = pick(rng, leafColors);
      for (let lf = 0; lf < 5; lf += 1) {
        const ly = by0 + (lf / 5) * vLen;
        ctx.beginPath();
        ctx.arc(vx + (rng() - 0.5) * S * 0.03, ly, S * (0.018 + rng() * 0.014), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Large potted monstera / palm cluster silhouettes in foreground corners
    for (const pxFrac of [0.22, 0.78]) {
      const px = ox + S * pxFrac;
      const py = by1;
      ctx.fillStyle = "#5c3422";
      ctx.fillRect(px - S * 0.055, py - S * 0.04, S * 0.11, S * 0.13);
      for (let fr = 0; fr < 7; fr += 1) {
        const ang = -Math.PI * (0.15 + (fr / 6) * 0.7);
        const rad = S * (0.11 + rng() * 0.09);
        ctx.fillStyle = pick(rng, leafColors);
        ctx.beginPath();
        ctx.arc(px + Math.cos(ang) * rad * 0.7, py - S * 0.06 + Math.sin(ang) * rad, S * 0.046, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (archetype === 6) {
    // NEON BIO-CLINIC & CYBERWARE LAB: circular diagnostic holo-ring + waveform + clean exam bench
    const hcx = bpx(0.5);
    const hcy = bpy(0.42);
    ctx.strokeStyle = pal.lightAccent;
    ctx.lineWidth = Math.max(1.5, S * 0.016);
    ctx.beginPath();
    ctx.arc(hcx, hcy, S * 0.13, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(1, S * 0.009);
    ctx.beginPath();
    ctx.arc(hcx, hcy, S * 0.08, 0.4, Math.PI * 1.65);
    ctx.stroke();

    // Illuminated lab cabinetry & white examination pod
    ctx.fillStyle = hexRgba("#bff8ff", 0.75);
    ctx.fillRect(bpx(0.08), bpy(0.24), bw * 0.18, bh * 0.48);
    ctx.fillRect(bpx(0.74), bpy(0.24), bw * 0.18, bh * 0.48);
    ctx.fillStyle = "#dceef2";
    ctx.fillRect(ox + S * 0.24, by1 - S * 0.05, S * 0.52, S * 0.055);
    ctx.fillStyle = "#162d36";
    ctx.fillRect(ox + S * 0.32, by1 + S * 0.005, S * 0.36, S * 0.12);
  } else {
    // DIM MOONLIT / STANDBY CORRIDOR: dark room silhouette + crack of warm hallway door light + red EXIT/standby LED
    const doorX = bpx(0.28 + (variant % 3) * 0.16);
    const doorY = bpy(0.24);
    const doorW = bw * 0.26;
    const doorH = bh * 0.76;
    ctx.fillStyle = "#080e18";
    ctx.fillRect(doorX, doorY, doorW, doorH);

    // Warm golden hallway light sliver leaking past ajar door edge + floor wedge
    ctx.fillStyle = "#ffb25c";
    ctx.fillRect(doorX + doorW - S * 0.014, doorY + S * 0.01, S * 0.014, doorH - S * 0.01);
    fillQuad(
      ctx,
      doorX + doorW - S * 0.02, by1,
      doorX + doorW + S * 0.02, by1,
      doorX + doorW + S * 0.12, oy + S,
      doorX - S * 0.06, oy + S,
      "rgba(255, 176, 92, 0.24)"
    );

    // Glowing crimson EXIT sign or standby LED beacon
    ctx.fillStyle = pal.lightAccent;
    ctx.fillRect(doorX + doorW * 0.22, doorY - S * 0.045, doorW * 0.56, S * 0.026);
  }

  // 5. Crisp 3D Room Corner Crease Lines & Window Perimeter Vignette (enhances 3D box depth)
  ctx.strokeStyle = "rgba(0, 0, 0, 0.42)";
  ctx.lineWidth = Math.max(1, S * 0.008);
  ctx.strokeRect(bx0, by0, bw, bh);
  ctx.beginPath();
  ctx.moveTo(ox, oy);
  ctx.lineTo(bx0, by0);
  ctx.moveTo(ox + S, oy);
  ctx.lineTo(bx1, by0);
  ctx.moveTo(ox, oy + S);
  ctx.lineTo(bx0, by1);
  ctx.moveTo(ox + S, oy + S);
  ctx.lineTo(bx1, by1);
  ctx.stroke();

  ctx.restore();
}

/**
 * Generates the 8x8 (64-room) procedural cyberpunk interior `CanvasTexture`
 * (`2048x2048` on desktop, `1024x1024` on coarse-pointer mobile; pure-Node `DataTexture`
 * fallback when running headless SSR tests without a DOM/OffscreenCanvas).
 *
 * @param {typeof import('three')} [THREE=THREE_NS]
 * @param {{ size?: number, anisotropy?: number }} [options={}]
 * @returns {import('three').Texture}
 */
export function createInteriorAtlasTexture(THREE = THREE_NS, options = {}) {
  const targetSize =
    Number.isFinite(options.size) && options.size >= 256
      ? options.size
      : shouldUseMobileAtlasSize()
        ? 1024
        : 2048;

  const canvas = createOffscreenCanvas(targetSize, targetSize);
  if (!canvas) {
    // Headless Node / SSR fallback so unit & SSR tests execute cleanly without DOM
    const data = new Uint8Array(64 * 64 * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 180;
      data[i + 1] = 140;
      data[i + 2] = 95;
      data[i + 3] = 255;
    }
    const fallbackTex = new THREE.DataTexture(data, 64, 64, THREE.RGBAFormat);
    fallbackTex.colorSpace = THREE.SRGBColorSpace;
    fallbackTex.needsUpdate = true;
    return fallbackTex;
  }

  const ctx = canvas.getContext("2d");
  const cellSize = targetSize / ATLAS_GRID;

  ctx.fillStyle = "#0a0f18";
  ctx.fillRect(0, 0, targetSize, targetSize);

  for (let row = 0; row < ATLAS_GRID; row += 1) {
    for (let col = 0; col < ATLAS_GRID; col += 1) {
      const roomIndex = row * ATLAS_GRID + col;
      paintRoomCell(ctx, col * cellSize, row * cellSize, cellSize, roomIndex);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Number.isFinite(options.anisotropy) ? options.anisotropy : 8;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// GLSL 3D PARALLAX INTERIOR MAPPING SHADER CHUNKS
// ============================================================================

const INT_VERT_COMMON = /* glsl */ `
#include <common>
varying vec3 vIntWorldPos;
varying vec3 vIntWorldNormal;
varying vec2 vIntUv;
varying float vIntInstanceSeed;
`;

const INT_VERT_WORLDPOS = /* glsl */ `
#include <worldpos_vertex>
{
  vec4 intWp4 = vec4( transformed, 1.0 );
  vec3 intWn3 = normal;
  vec3 intOrigin = vec3( modelMatrix[ 3 ][ 0 ], modelMatrix[ 3 ][ 1 ], modelMatrix[ 3 ][ 2 ] );
  #ifdef USE_BATCHING
    intWp4 = batchingMatrix * intWp4;
    mat3 intBm = mat3( batchingMatrix );
    intWn3 /= max( vec3( dot( intBm[ 0 ], intBm[ 0 ] ), dot( intBm[ 1 ], intBm[ 1 ] ), dot( intBm[ 2 ], intBm[ 2 ] ) ), vec3( 1e-6 ) );
    intWn3 = intBm * intWn3;
  #endif
  #ifdef USE_INSTANCING
    intWp4 = instanceMatrix * intWp4;
    mat3 intIm = mat3( instanceMatrix );
    intWn3 /= max( vec3( dot( intIm[ 0 ], intIm[ 0 ] ), dot( intIm[ 1 ], intIm[ 1 ] ), dot( intIm[ 2 ], intIm[ 2 ] ) ), vec3( 1e-6 ) );
    intWn3 = intIm * intWn3;
    intOrigin += vec3( instanceMatrix[ 3 ][ 0 ], instanceMatrix[ 3 ][ 1 ], instanceMatrix[ 3 ][ 2 ] );
  #endif
  intWp4 = modelMatrix * intWp4;
  mat3 intMm = mat3( modelMatrix );
  intWn3 /= max( vec3( dot( intMm[ 0 ], intMm[ 0 ] ), dot( intMm[ 1 ], intMm[ 1 ] ), dot( intMm[ 2 ], intMm[ 2 ] ) ), vec3( 1e-6 ) );
  intWn3 = intMm * intWn3;

  vIntWorldPos = intWp4.xyz;
  vIntWorldNormal = length( intWn3 ) > 1e-5 ? normalize( intWn3 ) : vec3( 0.0, 0.0, 1.0 );

  #if defined( USE_EMISSIVEMAP )
    vIntUv = vEmissiveMapUv;
  #elif defined( USE_MAP )
    vIntUv = vMapUv;
  #else
    vIntUv = uv;
  #endif

  vIntInstanceSeed = fract( sin( dot( floor( intOrigin * 0.5 + 0.25 ), vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 );
}
`;

const INT_FRAG_COMMON = /* glsl */ `
#include <common>
varying vec3 vIntWorldPos;
varying vec3 vIntWorldNormal;
varying vec2 vIntUv;
varying float vIntInstanceSeed;

uniform sampler2D uIntAtlas;
uniform float uIntTime;
uniform float uIntWireframeMix;
uniform float uIntIridescentMix;
uniform vec2 uIntRoomsPerTile;
uniform float uIntDepthScale;
uniform float uIntStrength;
uniform float uIntLitRatio;
uniform float uIntGlassReflect;
uniform float uIntSeedOffset;

float intHash21( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.x + p3.y ) * p3.z );
}

vec3 intHash23( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) );
  p3 += dot( p3, p3.yxz + 33.33 );
  return fract( ( p3.xxy + p3.yzz ) * p3.zyx );
}
`;

const INT_FRAG_EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
{
  vec3 intN = length( vIntWorldNormal ) > 1e-4 ? normalize( vIntWorldNormal ) : vec3( 0.0, 0.0, 1.0 );
  // Reject horizontal roofs, terraces, and soffits
  float intWallMask = 1.0 - smoothstep( 0.42, 0.70, abs( intN.y ) );
  // Fade interior radiance cleanly as GHOST_TERM (uWireframeMix) rises
  float intModeVis = clamp( 1.0 - uIntWireframeMix * 0.94, 0.0, 1.0 );
  // Distance LOD fade beyond 165m where twilight fog dominates
  float intCamDist = distance( cameraPosition, vIntWorldPos );
  float intDistVis = 1.0 - smoothstep( 135.0, 185.0, intCamDist );

  if ( intWallMask * intModeVis * intDistVis > 0.01 ) {
    vec2 intGrid = vIntUv * uIntRoomsPerTile;
    vec2 intRoomCell = floor( intGrid );
    vec2 intCellUv = fract( intGrid );

    // Crisp dark architectural window casement border inside each room cell
    vec2 intCasement = smoothstep( vec2( 0.025, 0.04 ), vec2( 0.065, 0.09 ), intCellUv ) *
                       smoothstep( vec2( 0.025, 0.04 ), vec2( 0.065, 0.09 ), vec2( 1.0 ) - intCellUv );
    float intPaneFrame = intCasement.x * intCasement.y;

    // Mask out solid concrete spandrels, pilasters, mullions & mechanical louver floors
    float intGlassMask = intPaneFrame;
    #if defined( USE_ROUGHNESSMAP )
      // In textures.js, all glass panes (lit & unlit) have roughness green < 0.30, while concrete/steel > 0.60
      float intRoughGlass = 1.0 - smoothstep( 0.28, 0.50, texelRoughness.g );
      intGlassMask *= intRoughGlass;
    #elif defined( USE_EMISSIVEMAP )
      float intEmLuma = dot( emissiveColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
      intGlassMask *= smoothstep( 0.06, 0.30, intEmLuma );
    #endif

    float intActiveMask = intGlassMask * intWallMask * intDistVis;
    if ( intActiveMask > 0.01 ) {
      // Unique deterministic seed per building instance + facade orientation + room cell
      vec2 intFaceSalt = floor( intN.xz * 3.0 + 3.5 ) * 19.17;
      vec2 intSeedCoord = intRoomCell + intFaceSalt + vec2( vIntInstanceSeed * 137.0 + uIntSeedOffset, vIntInstanceSeed * 293.0 );
      vec3 intRngA = intHash23( intSeedCoord );
      vec3 intRngB = intHash23( intSeedCoord + vec2( 41.7, 17.3 ) );

      // Per-window variable virtual room depth (0.42 .. 0.85)
      float intRoomDepth = mix( 0.42, 0.85, intRngA.z ) * uIntDepthScale;

      // Build facade tangent frame (T = horizontal right along facade, B = vertical up, -N = inward)
      vec3 intUpRef = abs( intN.y ) > 0.92 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 0.0, 1.0, 0.0 );
      vec3 intT = normalize( cross( intUpRef, intN ) );
      vec3 intB = normalize( cross( intN, intT ) );

      vec3 intWorldRay = normalize( vIntWorldPos - cameraPosition );
      vec3 intRay = vec3(
        dot( intWorldRay, intT ),
        dot( intWorldRay, intB ),
        max( dot( intWorldRay, -intN ), 0.08 )
      );

      // Raycast from window pane entry p0 in [-1, 1]^2 x {0} into box [-1, 1]^2 x [0, intRoomDepth]
      vec3 intP0 = vec3( intCellUv * 2.0 - 1.0, 0.0 );
      float intTargetX = intRay.x >= 0.0 ? 1.0 : -1.0;
      float intTargetY = intRay.y >= 0.0 ? 1.0 : -1.0;
      float intSafeRx = abs( intRay.x ) < 1e-4 ? ( intRay.x >= 0.0 ? 1e-4 : -1e-4 ) : intRay.x;
      float intSafeRy = abs( intRay.y ) < 1e-4 ? ( intRay.y >= 0.0 ? 1e-4 : -1e-4 ) : intRay.y;

      float intTx = max( ( intTargetX - intP0.x ) / intSafeRx, 0.0 );
      float intTy = max( ( intTargetY - intP0.y ) / intSafeRy, 0.0 );
      float intTz = max( intRoomDepth / intRay.z, 0.0 );
      float intThit = min( min( intTx, intTy ), intTz );
      vec3 intHit = intP0 + intRay * intThit;

      // Continuous 1-point perspective cubemap-in-tile projection (back wall = central 64% square)
      float intDepthFrac = clamp( intHit.z / max( intRoomDepth, 0.01 ), 0.0, 1.0 );
      float intPerspScale = mix( 1.0, 0.64, intDepthFrac );
      vec2 intTileUv = clamp( intHit.xy * ( 0.5 * intPerspScale ) + 0.5, 0.0, 1.0 );

      // Random horizontal mirror flip (doubles 64 rooms -> 128 mirrored layouts)
      if ( intRngB.x > 0.5 ) {
        intTileUv.x = 1.0 - intTileUv.x;
      }

      // Inset 3% inside tile borders to prevent trilinear mip bleeding across neighboring atlas rooms
      vec2 intSafeTileUv = mix( vec2( 0.03 ), vec2( 0.97 ), intTileUv );

      // Occupancy rhythm: ~62% lit rooms (rows 0..6 = 56 rich rooms), ~38% dim/standby rooms (row 7 or dimmed)
      bool intIsLit = intRngA.x < uIntLitRatio;
      float intRoomIdx;
      if ( intIsLit ) {
        intRoomIdx = floor( intRngA.y * 56.0 ); // rooms 0..55 (7 lit archetypes x 8 variants)
      } else {
        intRoomIdx = intRngB.y < 0.65
          ? 56.0 + floor( intRngA.y * 8.0 )     // rooms 56..63 (dedicated moonlit/standby corridors)
          : floor( intRngA.y * 56.0 );          // dimmed silhouette of standard room
      }

      float intCol = mod( intRoomIdx, 8.0 );
      float intRow = floor( intRoomIdx / 8.0 );
      // CanvasTexture has flipY = true: row 0 is at top of texture (uv.y in [7/8..1])
      vec2 intAtlasUv = vec2( intCol + intSafeTileUv.x, ( 7.0 - intRow ) + intSafeTileUv.y ) / 8.0;
      vec3 intSample = texture2D( uIntAtlas, intAtlasUv ).rgb;

      // Per-window color temperature & brightness variation
      vec3 intTint = vec3( 1.0 );
      if ( intRngB.z < 0.28 ) {
        intTint = vec3( 1.10, 0.93, 0.76 ); // warm tungsten lamp
      } else if ( intRngB.z < 0.48 ) {
        intTint = vec3( 1.14, 0.85, 0.64 ); // golden sodium/amber lounge
      } else if ( intRngB.z < 0.70 ) {
        intTint = vec3( 0.92, 1.00, 1.10 ); // crisp daylight office
      } else if ( intRngB.z < 0.86 ) {
        intTint = vec3( 0.76, 1.05, 1.14 ); // cyan/teal cyber glow
      } else {
        intTint = vec3( 1.10, 0.84, 1.04 ); // soft rose/magenta neon
      }

      float intGain = intIsLit
        ? mix( 0.62, 1.18, fract( intRngA.x * 7.13 ) )
        : ( intRoomIdx >= 56.0 ? 0.52 : 0.11 );

      // Rare (~6% of lit rooms) subtle live CRT/TV screen flicker
      float intFlickerHash = fract( intRngB.x * 13.7 + intRngB.y * 5.3 );
      if ( intIsLit && intFlickerHash > 0.94 ) {
        float intTvWave =
          0.86 +
          0.10 * sin( uIntTime * 11.0 + intRngA.y * 40.0 ) +
          0.06 * sin( uIntTime * 27.0 + intRngB.z * 90.0 );
        intGain *= intTvWave;
        intTint = mix( intTint, vec3( 0.78, 0.96, 1.18 ), 0.28 );
      }

      // Continuous Venetian-blind / curtain drop height on ~45% of windows at glass plane (intCellUv.y)
      float intBlindShade = 1.0;
      if ( intRngB.y > 0.55 ) {
        float intBlindDrop = fract( intRngB.y * 4.37 ) * 0.62; // drops down 0%..62% from window top
        float intBlindBottom = 1.0 - intBlindDrop;
        float intInBlind = smoothstep( intBlindBottom - 0.015, intBlindBottom + 0.015, intCellUv.y );
        float intSlats = 0.5 + 0.5 * sin( intCellUv.y * 135.0 );
        float intLouverTransmit = mix( 0.16, 0.44, intSlats );
        intBlindShade = mix( 1.0, intLouverTransmit, intInBlind );
      }

      // Analytical 3D room corner ambient occlusion + window frame depth shadow
      float intCornerAO = 1.0 - 0.26 * pow( max( abs( intHit.x ), abs( intHit.y ) ), 2.6 ) * intDepthFrac;
      vec3 intRadiance = intSample * intTint * ( intGain * uIntStrength * intBlindShade * intCornerAO );

      // Exterior glass grazing-angle twilight Fresnel reflection layered ON TOP of recessed 3D room
      vec3 intViewDir = -intWorldRay;
      float intFresnel = pow( 1.0 - clamp( dot( intN, intViewDir ), 0.0, 1.0 ), 3.4 );
      vec3 intReflDir = reflect( intWorldRay, intN );
      vec3 intTwilightGlass = mix(
        vec3( 0.06, 0.09, 0.14 ),
        vec3( 0.26, 0.35, 0.46 ),
        clamp( intReflDir.y * 0.5 + 0.5, 0.0, 1.0 )
      ) * ( ( 0.18 + 0.82 * intFresnel ) * uIntGlassReflect );

      vec3 intComposite = intRadiance * ( 1.0 - intFresnel * 0.42 ) + intTwilightGlass;
      // Soft HDR shoulder so rooms stay rich and colorful below bloom washout threshold
      intComposite = intComposite / ( vec3( 1.0 ) + intComposite * 0.38 );

      float intBlend = intActiveMask * intModeVis;
      // Replace flat 2D painted window albedo/emissive with dark reflective glass + true 3D room radiance
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.03, 0.048, 0.072 ), intBlend * 0.82 );
      roughnessFactor = mix( roughnessFactor, 0.13, intBlend * 0.72 );
      totalEmissiveRadiance = mix( totalEmissiveRadiance, intComposite, intBlend );
    }
  }
}
`;

// ============================================================================
// MATERIAL SHADER INJECTION & PACK FACTORY
// ============================================================================

let sharedFallbackAtlas = null;

/**
 * Enhances a building facade `MeshStandardMaterial` / `MeshPhysicalMaterial` (supporting
 * regular `Mesh`, `InstancedMesh`, and `BatchedMesh`) with true 3D Parallax Interior Mapping.
 * Chains cleanly before or after `injectWorldModeShader` with zero uniform/varying collisions.
 *
 * @template {import('three').Material} T
 * @param {T} material - Target facade `MeshStandardMaterial` or `MeshPhysicalMaterial`.
 * @param {import('./contracts.js').SharedWorldUniforms} [sharedUniforms] - Shared world uniform bag.
 * @param {object} [options={}]
 * @param {import('three').Texture} [options.atlas] - Pre-generated 8x8 interior atlas texture.
 * @param {number} [options.variant] - Optional facade variant index (`0..3`) selecting `FACADE_ROOM_GRIDS[variant]`.
 * @param {[number, number]} [options.roomsPerTile] - Explicit `[cols, rows]` room count per UV tile.
 * @param {number} [options.roomDepth=1.0] - Multiplier on per-window virtual room depth (`0.42..0.85`).
 * @param {number} [options.strength=1.15] - Overall interior radiance multiplier.
 * @param {number} [options.litRatio=0.62] - Fraction of lit rooms (`~0.62` -> `38%` dim/standby rooms).
 * @param {number} [options.glassReflect=0.24] - Grazing-angle twilight glass Fresnel sheen strength.
 * @param {number} [options.seedOffset] - Optional per-material deterministic seed offset.
 * @returns {T} The enhanced `material`.
 */
export function applyToFacadeMaterial(material, sharedUniforms, options = {}) {
  if (!material || typeof material !== "object") {
    return material;
  }

  material.userData = material.userData || {};
  if (material.userData.__interiorMappingApplied) {
    return material;
  }

  const fallbackUniforms = createSharedUniforms();
  const uniforms = sharedUniforms || fallbackUniforms;

  const atlas =
    options.atlas ||
    (sharedFallbackAtlas || (sharedFallbackAtlas = createInteriorAtlasTexture(THREE_NS)));

  const defaultGrid =
    Number.isInteger(options.variant) && FACADE_ROOM_GRIDS[options.variant]
      ? FACADE_ROOM_GRIDS[options.variant]
      : [8, 28];
  const cols =
    Array.isArray(options.roomsPerTile) && Number.isFinite(options.roomsPerTile[0])
      ? options.roomsPerTile[0]
      : defaultGrid[0];
  const rows =
    Array.isArray(options.roomsPerTile) && Number.isFinite(options.roomsPerTile[1])
      ? options.roomsPerTile[1]
      : defaultGrid[1];

  const depthScale = Number.isFinite(options.roomDepth) ? options.roomDepth : 1.0;
  const strength = Number.isFinite(options.strength) ? options.strength : 1.15;
  const litRatio = Number.isFinite(options.litRatio) ? options.litRatio : 0.62;
  const glassReflect = Number.isFinite(options.glassReflect) ? options.glassReflect : 0.24;
  const seedOffset = Number.isFinite(options.seedOffset)
    ? options.seedOffset
    : Number.isInteger(options.variant)
      ? options.variant * 19.37
      : 0.0;

  const perMatUniforms = {
    uIntAtlas: { value: atlas },
    uIntRoomsPerTile: { value: new THREE_NS.Vector2(cols, rows) },
    uIntDepthScale: { value: depthScale },
    uIntStrength: { value: strength },
    uIntLitRatio: { value: litRatio },
    uIntGlassReflect: { value: glassReflect },
    uIntSeedOffset: { value: seedOffset },
  };

  const prevCompile = material.onBeforeCompile;
  const prevCacheKey =
    typeof material.customProgramCacheKey === "function"
      ? material.customProgramCacheKey.bind(material)
      : null;

  material.onBeforeCompile = function onInteriorMappingBeforeCompile(shader, renderer) {
    if (typeof prevCompile === "function") {
      prevCompile.call(this, shader, renderer);
    }

    const hasVertAnchors =
      shader.vertexShader.includes("#include <common>") &&
      shader.vertexShader.includes("#include <worldpos_vertex>");
    const hasFragAnchors =
      shader.fragmentShader.includes("#include <common>") &&
      shader.fragmentShader.includes("#include <emissivemap_fragment>");

    if (!hasVertAnchors || !hasFragAnchors) {
      return;
    }

    shader.uniforms.uIntAtlas = perMatUniforms.uIntAtlas;
    shader.uniforms.uIntTime = uniforms.uTime || fallbackUniforms.uTime;
    shader.uniforms.uIntWireframeMix = uniforms.uWireframeMix || fallbackUniforms.uWireframeMix;
    shader.uniforms.uIntIridescentMix = uniforms.uIridescentMix || fallbackUniforms.uIridescentMix;
    shader.uniforms.uIntRoomsPerTile = perMatUniforms.uIntRoomsPerTile;
    shader.uniforms.uIntDepthScale = perMatUniforms.uIntDepthScale;
    shader.uniforms.uIntStrength = perMatUniforms.uIntStrength;
    shader.uniforms.uIntLitRatio = perMatUniforms.uIntLitRatio;
    shader.uniforms.uIntGlassReflect = perMatUniforms.uIntGlassReflect;
    shader.uniforms.uIntSeedOffset = perMatUniforms.uIntSeedOffset;

    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", INT_VERT_COMMON)
      .replace("#include <worldpos_vertex>", INT_VERT_WORLDPOS);

    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", INT_FRAG_COMMON)
      .replace("#include <emissivemap_fragment>", INT_FRAG_EMISSIVE);
  };

  material.customProgramCacheKey = function interiorMappingProgramCacheKey() {
    const base = prevCacheKey ? prevCacheKey() : "";
    return `${base}|int-parallax-8x8-v1`;
  };

  material.userData.__interiorMappingApplied = true;
  material.userData.interiorMappingUniforms = perMatUniforms;
  material.needsUpdate = true;

  return material;
}

/**
 * Creates a self-contained 64-room procedural 3D interior mapping pack (`{ atlas, applyToFacadeMaterial, dispose }`).
 *
 * @param {typeof import('three')} [THREE=THREE_NS]
 * @param {{ size?: number, anisotropy?: number }} [options={}]
 * @returns {{
 *   atlas: import('three').Texture,
 *   applyToFacadeMaterial: <T extends import('three').Material>(
 *     material: T,
 *     sharedUniforms: import('./contracts.js').SharedWorldUniforms,
 *     opts?: {
 *       variant?: number,
 *       roomsPerTile?: [number, number],
 *       roomDepth?: number,
 *       strength?: number,
 *       litRatio?: number,
 *       glassReflect?: number,
 *       seedOffset?: number
 *     }
 *   ) => T,
 *   dispose: () => void
 * }}
 */
export function createInteriorMappingPack(THREE = THREE_NS, options = {}) {
  const atlas = createInteriorAtlasTexture(THREE, options);

  function boundApplyToFacadeMaterial(material, sharedUniforms, opts = {}) {
    return applyToFacadeMaterial(material, sharedUniforms, {
      ...opts,
      atlas: opts.atlas || atlas,
    });
  }

  function dispose() {
    if (atlas && typeof atlas.dispose === "function") {
      atlas.dispose();
    }
  }

  return {
    atlas,
    applyToFacadeMaterial: boundApplyToFacadeMaterial,
    dispose,
  };
}
