/**
 * @fileoverview Photorealistic procedural CanvasTexture pack for the SHUTO / EDENFALL
 * 3D cyberpunk metropolis. Synthesizes architectural glass/concrete facades, warm
 * street-level shopfronts, wet asphalt PBR maps, botanical alpha-cutout leafy foliage,
 * volumetric light halos, soft waterfall mist puffs, 5 Tokyo-style LED project billboards,
 * and architectural urban signage deterministically on boot with zero network fetches.
 */

import projectsData from "../data/projects.json";
import { WORLD } from "./contracts.js";

// ============================================================================
// DETERMINISTIC PRNG & NOISE HELPERS
// ============================================================================

/**
 * Mulberry32 deterministic PRNG in [0, 1).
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

/**
 * Deterministic 2D wrapped grid hash in [0, 1) for seamlessly tileable noise.
 */
function hash2DPeriodic(ix, iy, period, seed) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/**
 * Seamlessly tileable 2D value noise over normalized UV in [0, 1).
 */
function tileValueNoise(u, v, period, seed) {
  const gx = u * period;
  const gy = v * period;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2DPeriodic(x0, y0, period, seed);
  const n10 = hash2DPeriodic(x0 + 1, y0, period, seed);
  const n01 = hash2DPeriodic(x0, y0 + 1, period, seed);
  const n11 = hash2DPeriodic(x0 + 1, y0 + 1, period, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

/**
 * Multi-octave seamlessly tileable fBM in [0, 1].
 */
function tileFbm(u, v, basePeriod, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o += 1) {
    sum += tileValueNoise(u, v, period, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Creates an offscreen HTMLCanvasElement (with OffscreenCanvas fallback).
 */
function createCanvas(width, height) {
  if (typeof document !== "undefined" && typeof document.createElement === "function") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  if (typeof OffscreenCanvas !== "undefined") {
    return /** @type {any} */ (new OffscreenCanvas(width, height));
  }
  throw new Error("Canvas API unavailable in current environment.");
}

/**
 * Wraps a canvas into a properly configured Three.js CanvasTexture.
 */
function toTexture(THREE, canvas, opts = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.generateMipmaps = opts.mipmaps !== false;
  tex.minFilter = tex.generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = opts.anisotropy ?? 4;
  if (opts.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (opts.repeatX || opts.repeatY) {
      tex.repeat.set(opts.repeatX || 1, opts.repeatY || 1);
    }
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a hex color string like "#00f0ff" to an `rgba(...)` CSS string.
 */
function hexRgba(hex, alpha) {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// ============================================================================
// 1. PHOTOREALISTIC ARCHITECTURAL BUILDING FACADES (4 ARCHETYPES, 512x1024)
// ============================================================================

/**
 * Generates paired albedo, emissive, and roughness canvases tuned for twilight IBL.
 * Glass panes carry glossy low roughness (~0.12-0.22) and cool slate-blue reflectance,
 * while concrete/steel mullions stay matte (~0.65-0.86) and lit office interiors
 * feature realistic ceiling fixtures, blinds, and varied warm/cool color temperatures.
 *
 * @param {number} variant 0=Shinjuku curtain-wall, 1=modern concrete+ribbon, 2=Tokyo residential, 3=cylindrical/landmark glass
 */
function generateFacadeVariant(variant) {
  const W = 512;
  const H = 1024;
  const rng = createRng(10007 + variant * 4999);

  const albedoCanvas = createCanvas(W, H);
  const emissiveCanvas = createCanvas(W, H);
  const roughCanvas = createCanvas(W, H);

  const aCtx = albedoCanvas.getContext("2d");
  const eCtx = emissiveCanvas.getContext("2d");
  const rCtx = roughCanvas.getContext("2d");

  eCtx.fillStyle = "#000000";
  eCtx.fillRect(0, 0, W, H);

  if (variant === 0) {
    // ------------------------------------------------------------------
    // VARIANT 0: Shinjuku Corporate Curtain-Wall Glass Tower
    // ------------------------------------------------------------------
    aCtx.fillStyle = "#1d2a3a";
    aCtx.fillRect(0, 0, W, H);
    rCtx.fillStyle = "#303030"; // glossy curtain-wall glass (~0.19)
    rCtx.fillRect(0, 0, W, H);

    const cols = 16;
    const rows = 32;
    const cellW = W / cols;
    const cellH = H / rows;

    const warmOffice = ["#ffe2b0", "#ffd18c", "#ffedd0", "#ffc172"];
    const coolOffice = ["#d6f0ff", "#e8f7ff", "#b8e3fa", "#cceeff"];

    for (let row = 0; row < rows; row += 1) {
      const y = row * cellH;
      const isMechFloor = row === 0 || row === 15 || row === 16 || row === 31;
      const floorLitBias = isMechFloor ? 0.04 : 0.20 + rng() * 0.44;
      const floorCool = rng() < 0.56;

      // Reflective twilight sky tint across glass curtain wall
      const glassGrad = aCtx.createLinearGradient(0, y, 0, y + cellH);
      glassGrad.addColorStop(0, "#2b3e56");
      glassGrad.addColorStop(0.55, "#1c2a3c");
      glassGrad.addColorStop(1, "#152030");
      aCtx.fillStyle = glassGrad;
      aCtx.fillRect(0, y, W, cellH);

      if (isMechFloor) {
        aCtx.fillStyle = "#1a212c";
        aCtx.fillRect(0, y + 2, W, cellH - 4);
        rCtx.fillStyle = "#cccca8";
        rCtx.fillStyle = "#c8c8c8"; // matte metallic louvers
        rCtx.fillRect(0, y, W, cellH);
        for (let lv = 5; lv < cellH - 4; lv += 4) {
          aCtx.fillStyle = "#2b3444";
          aCtx.fillRect(0, y + lv, W, 1.5);
        }
        continue;
      }

      let suiteLit = rng() < floorLitBias;
      let suiteColor = floorCool
        ? coolOffice[Math.floor(rng() * coolOffice.length)]
        : warmOffice[Math.floor(rng() * warmOffice.length)];

      for (let col = 0; col < cols; col += 1) {
        if (rng() < 0.30) {
          suiteLit = rng() < floorLitBias;
          const useCool = rng() < (floorCool ? 0.80 : 0.25);
          suiteColor = useCool
            ? coolOffice[Math.floor(rng() * coolOffice.length)]
            : warmOffice[Math.floor(rng() * warmOffice.length)];
        }

        const x = col * cellW;
        const wx = x + 2.2;
        const wy = y + 3.0;
        const ww = cellW - 4.4;
        const wh = cellH - 8.0;

        if (suiteLit) {
          const brightness = 0.44 + rng() * 0.48;
          const litGrad = eCtx.createLinearGradient(wx, wy, wx, wy + wh);
          litGrad.addColorStop(0, hexRgba(suiteColor, brightness * 0.95));
          litGrad.addColorStop(0.45, hexRgba(suiteColor, brightness * 0.68));
          litGrad.addColorStop(1, hexRgba(suiteColor, brightness * 0.24));

          aCtx.fillStyle = litGrad;
          aCtx.fillRect(wx, wy, ww, wh);
          eCtx.fillStyle = litGrad;
          eCtx.fillRect(wx, wy, ww, wh);

          // Recessed fluorescent ceiling fixture line
          eCtx.fillStyle = hexRgba("#ffffff", brightness * 0.5);
          eCtx.fillRect(wx + 2, wy + 1.5, ww - 4, 2);

          // Realistic partial Venetian blinds or desk/column interior silhouettes
          if (rng() < 0.48) {
            const blindH = wh * (0.22 + rng() * 0.34);
            aCtx.fillStyle = "rgba(22, 32, 46, 0.56)";
            aCtx.fillRect(wx, wy, ww, blindH);
            eCtx.fillStyle = "rgba(0, 0, 0, 0.62)";
            eCtx.fillRect(wx, wy, ww, blindH);
          }
          if (rng() < 0.55) {
            const colX = wx + ww * (0.28 + rng() * 0.44);
            eCtx.fillStyle = "rgba(0, 0, 0, 0.48)";
            eCtx.fillRect(colX, wy + wh * 0.42, 2.5, wh * 0.58);
          }
          rCtx.fillStyle = "#2a2a2a";
          rCtx.fillRect(wx, wy, ww, wh);
        } else {
          // Unlit reflective twilight glass pane with subtle interior depth
          const shade = 26 + Math.floor(rng() * 18);
          aCtx.fillStyle = `rgb(${shade}, ${shade + 12}, ${shade + 26})`;
          aCtx.fillRect(wx, wy, ww, wh);
          rCtx.fillStyle = "#222222"; // mirror-gloss glass (~0.13)
          rCtx.fillRect(wx, wy, ww, wh);
        }
      }

      // Matte slate-metal horizontal spandrel panel
      aCtx.fillStyle = "#222b38";
      aCtx.fillRect(0, y + cellH - 5.5, W, 5.5);
      rCtx.fillStyle = "#b4b4b4"; // matte spandrel (~0.70)
      rCtx.fillRect(0, y + cellH - 5.5, W, 5.5);
    }

    // Crisp anodized steel vertical structural mullions
    for (let col = 0; col <= cols; col += 1) {
      const mx = Math.round(col * cellW);
      const isMajor = col % 4 === 0;
      const mw = isMajor ? 5 : 2.2;
      aCtx.fillStyle = isMajor ? "#2f3a4a" : "#1c2430";
      aCtx.fillRect(mx - mw * 0.5, 0, mw, H);
      eCtx.fillStyle = "#000000";
      eCtx.fillRect(mx - mw * 0.5, 0, mw, H);
      rCtx.fillStyle = isMajor ? "#c4c4c4" : "#9c9c9c";
      rCtx.fillRect(mx - mw * 0.5, 0, mw, H);
    }
  } else if (variant === 1) {
    // ------------------------------------------------------------------
    // VARIANT 1: Architectural Precast Concrete & Ribbon Windows
    // ------------------------------------------------------------------
    aCtx.fillStyle = "#2d333f";
    aCtx.fillRect(0, 0, W, H);
    rCtx.fillStyle = "#d8d8d8"; // matte architectural concrete (~0.85)
    rCtx.fillRect(0, 0, W, H);

    // Precast stone/concrete cladding slabs
    const panelRows = 16;
    const panelCols = 8;
    const pw = W / panelCols;
    const ph = H / panelRows;
    for (let r = 0; r < panelRows; r += 1) {
      for (let c = 0; c < panelCols; c += 1) {
        const tone = 42 + Math.floor(rng() * 18);
        aCtx.fillStyle = `rgb(${tone}, ${tone + 5}, ${tone + 12})`;
        aCtx.fillRect(c * pw + 1, r * ph + 1, pw - 2, ph - 2);
      }
      aCtx.fillStyle = "#1b2029";
      aCtx.fillRect(0, r * ph, W, 2);
    }

    // Subtle rain weathering vertical streaks
    for (let i = 0; i < 95; i += 1) {
      const sx = rng() * W;
      const sy = rng() * H;
      const sh = 45 + rng() * 160;
      aCtx.fillStyle = `rgba(14, 18, 25, ${0.12 + rng() * 0.2})`;
      aCtx.fillRect(sx, sy, 2 + rng() * 5, sh);
    }

    const bands = 24;
    const bandH = H / bands;
    for (let b = 0; b < bands; b += 1) {
      const y = b * bandH;
      const isArchitecturalLightBelt = b % 8 === 3;
      const isSolidBelt = b % 8 === 7;

      if (isArchitecturalLightBelt) {
        // Subtle recessed warm-amber architectural cornice wash (realistic Shinjuku office)
        const beltHex = b % 16 === 3 ? "#ffcf86" : "#a8e6ff";
        aCtx.fillStyle = "#171c25";
        aCtx.fillRect(0, y + 9, W, 14);
        aCtx.fillStyle = hexRgba(beltHex, 0.72);
        aCtx.fillRect(14, y + 14, W - 28, 4);
        eCtx.fillStyle = hexRgba(beltHex, 0.72);
        eCtx.fillRect(14, y + 14, W - 28, 4);
        rCtx.fillStyle = "#363636";
        rCtx.fillRect(0, y + 9, W, 14);
        continue;
      }

      if (isSolidBelt) {
        aCtx.fillStyle = "#353d4b";
        aCtx.fillRect(0, y + 4, W, bandH - 8);
        continue;
      }

      const slits = 12;
      const sw = W / slits;
      for (let s = 0; s < slits; s += 1) {
        const sx = s * sw + 4.5;
        const sy = y + 10;
        const rw = sw - 9;
        const rh = 16;

        aCtx.fillStyle = "#161b24";
        aCtx.fillRect(sx - 2, sy - 2, rw + 4, rh + 4);

        if (rng() < 0.36) {
          const c = rng() < 0.62 ? "#ffd596" : "#cdeeff";
          const alpha = 0.48 + rng() * 0.42;
          aCtx.fillStyle = hexRgba(c, alpha);
          aCtx.fillRect(sx, sy, rw, rh);
          eCtx.fillStyle = hexRgba(c, alpha * 0.85);
          eCtx.fillRect(sx, sy, rw, rh);
        } else {
          aCtx.fillStyle = "#1f2c3f";
          aCtx.fillRect(sx, sy, rw, rh);
        }
        rCtx.fillStyle = "#2a2a2a";
        rCtx.fillRect(sx, sy, rw, rh);
      }
    }

    // Vertical structural precast pilasters
    for (let rib = 0; rib < 4; rib += 1) {
      const rx = rib * 128;
      aCtx.fillStyle = "#38404f";
      aCtx.fillRect(rx, 0, 12, H);
      aCtx.fillStyle = "#1a202b";
      aCtx.fillRect(rx + 12, 0, 3, H);
      eCtx.fillStyle = "#000000";
      eCtx.fillRect(rx, 0, 14, H);
      rCtx.fillStyle = "#dcdcdc";
      rCtx.fillRect(rx, 0, 14, H);
    }
  } else if (variant === 2) {
    // ------------------------------------------------------------------
    // VARIANT 2: Tokyo High-Density Residential / Mixed-Use Tower
    // ------------------------------------------------------------------
    aCtx.fillStyle = "#262c38";
    aCtx.fillRect(0, 0, W, H);
    rCtx.fillStyle = "#c2c2c2";
    rCtx.fillRect(0, 0, W, H);

    const unitsX = 8;
    const floorsY = 28;
    const uw = W / unitsX;
    const fh = H / floorsY;

    const aptWarm = ["#ffd699", "#ffe7be", "#ffc178", "#ffdfaa"];
    const aptCool = ["#d6f0ff", "#e8f6ff", "#b8e0f5"];

    for (let f = 0; f < floorsY; f += 1) {
      const fy = f * fh;
      // Concrete balcony slab edge
      aCtx.fillStyle = "#363e4d";
      aCtx.fillRect(0, fy, W, 5.5);
      aCtx.fillStyle = "#191e27";
      aCtx.fillRect(0, fy + 5.5, W, 2.5);

      for (let u = 0; u < unitsX; u += 1) {
        const ux = u * uw;
        aCtx.fillStyle = "#181e29";
        aCtx.fillRect(ux + 4, fy + 8, uw - 8, fh - 10);

        const lit = rng() < 0.42;
        if (lit) {
          const isCool = rng() < 0.28;
          const col = isCool
            ? aptCool[Math.floor(rng() * aptCool.length)]
            : aptWarm[Math.floor(rng() * aptWarm.length)];
          const power = 0.48 + rng() * 0.42;

          const doorX = ux + 8;
          const doorW = uw - 18;
          const doorY = fy + 9;
          const doorH = fh - 13;

          const grad = eCtx.createLinearGradient(doorX, doorY, doorX, doorY + doorH);
          grad.addColorStop(0, hexRgba(col, power));
          grad.addColorStop(1, hexRgba(col, power * 0.34));
          aCtx.fillStyle = grad;
          aCtx.fillRect(doorX, doorY, doorW, doorH);
          eCtx.fillStyle = grad;
          eCtx.fillRect(doorX, doorY, doorW, doorH);

          aCtx.fillStyle = "#222936";
          aCtx.fillRect(doorX + doorW * 0.5 - 1, doorY, 2, doorH);
          eCtx.fillStyle = "#000000";
          eCtx.fillRect(doorX + doorW * 0.5 - 1, doorY, 2, doorH);

          rCtx.fillStyle = "#2d2d2d";
          rCtx.fillRect(doorX, doorY, doorW, doorH);
        } else {
          aCtx.fillStyle = "#202b3d";
          aCtx.fillRect(ux + 8, fy + 10, uw - 18, fh - 14);
          rCtx.fillStyle = "#262626";
          rCtx.fillRect(ux + 8, fy + 10, uw - 18, fh - 14);
        }

        // AC unit silhouette
        if (rng() < 0.6) {
          aCtx.fillStyle = "#343d4c";
          aCtx.fillRect(ux + uw - 14, fy + fh - 13, 9, 9);
          eCtx.fillStyle = "#000000";
          eCtx.fillRect(ux + uw - 14, fy + fh - 13, 9, 9);
        }

        // Frosted glass & metal balcony railing
        aCtx.fillStyle = "rgba(48, 60, 76, 0.72)";
        aCtx.fillRect(ux + 4, fy + fh - 9, uw - 8, 7);
        aCtx.fillStyle = "#222a38";
        aCtx.fillRect(ux + 4, fy + fh - 9, uw - 8, 2);
        eCtx.fillStyle = "rgba(0, 0, 0, 0.52)";
        eCtx.fillRect(ux + 4, fy + fh - 9, uw - 8, 7);
      }
    }

    // Subtle vertical service bay dividers
    for (const vx of [0, W * 0.5 - 3, W - 6]) {
      aCtx.fillStyle = "#2d3544";
      aCtx.fillRect(vx, 0, 6, H);
      eCtx.fillStyle = "#000000";
      eCtx.fillRect(vx, 0, 6, H);
    }
  } else {
    // ------------------------------------------------------------------
    // VARIANT 3: Sleek Cylindrical / Landmark Curtain-Wall Glass Skin
    // ------------------------------------------------------------------
    aCtx.fillStyle = "#1d2d40";
    aCtx.fillRect(0, 0, W, H);
    rCtx.fillStyle = "#242424"; // ultra-glossy twilight architectural glass (~0.14)
    rCtx.fillRect(0, 0, W, H);

    const cols = 16;
    const rows = 28;
    const cw = W / cols;
    const ch = H / rows;

    for (let r = 0; r < rows; r += 1) {
      const y = r * ch;
      const isAccentRing = r === 4 || r === 14 || r === 24;

      // Smooth reflective architectural blue-slate glass floor
      const g = aCtx.createLinearGradient(0, y, 0, y + ch);
      g.addColorStop(0, "#2f445c");
      g.addColorStop(0.6, "#1f3045");
      g.addColorStop(1, "#182536");
      aCtx.fillStyle = g;
      aCtx.fillRect(0, y, W, ch);

      if (isAccentRing) {
        // Iconic SHUTO-style warm architectural gold/amber observation belt
        const ringHex = r === 14 ? "#9ee8ff" : "#ffcb78";
        aCtx.fillStyle = "#16202e";
        aCtx.fillRect(0, y + 6, W, ch - 12);
        aCtx.fillStyle = hexRgba(ringHex, 0.78);
        aCtx.fillRect(0, y + ch * 0.5 - 3, W, 6);
        eCtx.fillStyle = hexRgba(ringHex, 0.78);
        eCtx.fillRect(0, y + ch * 0.5 - 3, W, 6);
        // Clean structural mullions across observation belt
        for (let c = 0; c < cols; c += 1) {
          aCtx.fillStyle = "#1b2432";
          aCtx.fillRect(c * cw, y, 3, ch);
          eCtx.fillStyle = "#000000";
          eCtx.fillRect(c * cw, y, 3, ch);
        }
        continue;
      }

      const floorLit = 0.24 + rng() * 0.36;
      const floorWarm = rng() < 0.58;
      for (let c = 0; c < cols; c += 1) {
        if (rng() < floorLit) {
          const colHex = floorWarm
            ? rng() < 0.7 ? "#ffda9e" : "#ffeccf"
            : rng() < 0.7 ? "#d4f0ff" : "#b5e5ff";
          const p = 0.42 + rng() * 0.44;
          const wx = c * cw + 2;
          const wy = y + 4;
          const ww = cw - 4;
          const wh = ch - 10;

          const wg = eCtx.createLinearGradient(wx, wy, wx, wy + wh);
          wg.addColorStop(0, hexRgba(colHex, p));
          wg.addColorStop(1, hexRgba(colHex, p * 0.28));
          aCtx.fillStyle = wg;
          aCtx.fillRect(wx, wy, ww, wh);
          eCtx.fillStyle = wg;
          eCtx.fillRect(wx, wy, ww, wh);
        }
      }

      // Brushed aluminum horizontal floor mullion
      aCtx.fillStyle = "#2b3748";
      aCtx.fillRect(0, y + ch - 4.5, W, 4.5);
      rCtx.fillStyle = "#8a8a8a";
      rCtx.fillRect(0, y + ch - 4.5, W, 4.5);
    }

    // Sleek vertical metallic glass seams
    for (let c = 0; c < cols; c += 1) {
      const mx = c * cw;
      aCtx.fillStyle = "#222f40";
      aCtx.fillRect(mx, 0, 2, H);
      eCtx.fillStyle = "#000000";
      eCtx.fillRect(mx, 0, 2, H);
    }
  }

  return { albedoCanvas, emissiveCanvas, roughCanvas };
}

// ============================================================================
// 1B. WARM STREET-LEVEL COMMERCIAL SHOPFRONTS & LOBBIES (512x256)
// ============================================================================

function generateShopfrontTextures() {
  const W = 512;
  const H = 256;
  const rng = createRng(40409);

  const albedoCanvas = createCanvas(W, H);
  const emissiveCanvas = createCanvas(W, H);
  const aCtx = albedoCanvas.getContext("2d");
  const eCtx = emissiveCanvas.getContext("2d");

  // Wet dark architectural granite facade base
  aCtx.fillStyle = "#242b36";
  aCtx.fillRect(0, 0, W, H);
  eCtx.fillStyle = "#000000";
  eCtx.fillRect(0, 0, W, H);

  // Upper structural canopy lintel & fascia bar
  aCtx.fillStyle = "#1c222c";
  aCtx.fillRect(0, 0, W, 44);
  aCtx.fillStyle = "#323b4a";
  aCtx.fillRect(0, 42, W, 6);

  // Subtle glowing frosted shopfront signage fascia bands (warm amber, crisp white, soft teal)
  const bays = 4;
  const bayW = W / bays;
  const awningTints = ["#ffe0a6", "#d8f4ff", "#ffd18c", "#ffebd0"];

  for (let b = 0; b < bays; b += 1) {
    const bx = b * bayW;
    const tint = awningTints[b % awningTints.length];

    // Frosted illuminated store header strip
    aCtx.fillStyle = hexRgba(tint, 0.72);
    aCtx.fillRect(bx + 10, 14, bayW - 20, 18);
    eCtx.fillStyle = hexRgba(tint, 0.62);
    eCtx.fillRect(bx + 10, 14, bayW - 20, 18);

    // Tall warm-lit glass storefront window (y = 56..218)
    const wx = bx + 8;
    const wy = 56;
    const ww = bayW - 16;
    const wh = 162;
    const lit = rng() < 0.85;

    if (lit) {
      const warmTop = b % 2 === 0 ? "#ffe5b4" : "#fff1d6";
      const warmBot = b % 2 === 0 ? "#cc7a38" : "#9c6d42";
      const g = eCtx.createLinearGradient(wx, wy, wx, wy + wh);
      g.addColorStop(0, warmTop);
      g.addColorStop(0.35, hexRgba(warmTop, 0.78));
      g.addColorStop(1, hexRgba(warmBot, 0.35));

      aCtx.fillStyle = g;
      aCtx.fillRect(wx, wy, ww, wh);
      eCtx.fillStyle = g;
      eCtx.fillRect(wx, wy, ww, wh);

      // Recessed ceiling downlights inside lobby/store
      for (let lx = wx + 14; lx < wx + ww - 14; lx += 28) {
        eCtx.fillStyle = "rgba(255, 252, 240, 0.88)";
        eCtx.fillRect(lx, wy + 5, 14, 4);
      }

      // Interior shelving / café counter / lobby silhouette depth
      aCtx.fillStyle = "rgba(20, 22, 28, 0.45)";
      aCtx.fillRect(wx, wy + wh * 0.62, ww, wh * 0.38);
      eCtx.fillStyle = "rgba(0, 0, 0, 0.46)";
      eCtx.fillRect(wx, wy + wh * 0.62, ww, wh * 0.38);
    } else {
      aCtx.fillStyle = "#1b2636";
      aCtx.fillRect(wx, wy, ww, wh);
    }

    // Crisp vertical dark steel window mullions
    for (let m = 1; m <= 2; m += 1) {
      const mx = wx + (ww / 3) * m;
      aCtx.fillStyle = "#181e28";
      aCtx.fillRect(mx - 2, wy, 4, wh);
      eCtx.fillStyle = "#000000";
      eCtx.fillRect(mx - 2, wy, 4, wh);
    }

    // Heavy structural stone pier between bays
    aCtx.fillStyle = "#2b3340";
    aCtx.fillRect(bx, 48, 8, H - 48);
    aCtx.fillRect(bx + bayW - 8, 48, 8, H - 48);
    eCtx.fillStyle = "#000000";
    eCtx.fillRect(bx, 48, 8, H - 48);
    eCtx.fillRect(bx + bayW - 8, 48, 8, H - 48);
  }

  // Wet dark stone plinth kickplate at sidewalk contact (y = 218..256)
  aCtx.fillStyle = "#212833";
  aCtx.fillRect(0, 218, W, H - 218);
  eCtx.fillStyle = "#000000";
  eCtx.fillRect(0, 218, W, H - 218);

  return { albedoCanvas, emissiveCanvas };
}

// ============================================================================
// 2. BOTANICAL LEAFY FOLIAGE ALPHA-CUTOUT, VOLUMETRIC HALO & MIST PUFF
// ============================================================================

/**
 * Generates a 512x512 RGBA botanical leafy branch cluster with woody twigs and
 * hundreds of individual overlapping leaves for realistic alpha-cutout foliage cards.
 */
function generateBotanicalFoliageCanvas() {
  const S = 512;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext("2d");
  const rng = createRng(88217);

  ctx.clearRect(0, 0, S, S);
  const cx = S * 0.5;
  const cy = S * 0.52;

  // Draw organic dark-wood central twigs radiating into the leafy bough
  ctx.lineCap = "round";
  const branches = [
    [cx, S * 0.84, cx - 12, cy - 10, cx - 95, cy - 110],
    [cx, S * 0.82, cx + 14, cy - 18, cx + 105, cy - 95],
    [cx, S * 0.72, cx - 40, cy + 12, cx - 145, cy - 10],
    [cx, S * 0.72, cx + 38, cy + 8, cx + 148, cy - 22],
    [cx, S * 0.76, cx + 4, cy - 40, cx + 12, cy - 165],
  ];
  for (let i = 0; i < branches.length; i += 1) {
    const [x0, y0, x1, y1, x2, y2] = branches[i];
    ctx.strokeStyle = "#292119";
    ctx.lineWidth = 7 - i * 0.6;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(x1, y1, x2, y2);
    ctx.stroke();
  }

  // Helper to paint one pointed botanical leaf blade with subtle midrib
  function drawLeaf(lx, ly, len, wid, angle, fillHex, rimHex) {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(angle);
    ctx.fillStyle = fillHex;
    ctx.beginPath();
    ctx.moveTo(-len * 0.5, 0);
    ctx.quadraticCurveTo(0, -wid, len * 0.5, 0);
    ctx.quadraticCurveTo(0, wid, -len * 0.5, 0);
    ctx.closePath();
    ctx.fill();

    if (rimHex) {
      ctx.strokeStyle = rimHex;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(-len * 0.42, 0);
      ctx.lineTo(len * 0.36, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3 depth passes: shaded interior -> mid leafy greens -> twilight-lit outer tips
  const passes = [
    { count: 140, radMax: 165, colors: ["#162b1c", "#1c3522", "#1f3c25"], rim: null, sizeMin: 26, sizeMax: 44 },
    { count: 155, radMax: 195, colors: ["#284d2f", "#325a38", "#2d5333", "#38633d"], rim: "rgba(20,38,24,0.45)", sizeMin: 22, sizeMax: 38 },
    { count: 95, radMax: 215, colors: ["#466f42", "#527a48", "#5d8750", "#3e693c"], rim: "rgba(130,175,112,0.32)", sizeMin: 18, sizeMax: 32 },
  ];

  for (let p = 0; p < passes.length; p += 1) {
    const pass = passes[p];
    for (let i = 0; i < pass.count; i += 1) {
      // Cluster leaves into natural irregular sub-lobes rather than a uniform circle
      const lobeIdx = i % 5;
      const lobeAngle = (lobeIdx / 5) * Math.PI * 2 + 0.35;
      const lobeDist = p === 0 ? 45 : 78;
      const lcx = cx + Math.cos(lobeAngle) * lobeDist;
      const lcy = cy - 12 + Math.sin(lobeAngle) * (lobeDist * 0.85);

      const a = rng() * Math.PI * 2;
      const r = Math.pow(rng(), 0.65) * (pass.radMax * 0.68);
      const lx = lcx + Math.cos(a) * r;
      const ly = lcy + Math.sin(a) * r;

      // Keep crisp organic margin inside canvas edges so alpha cutout never clips flat
      if (lx < 26 || lx > S - 26 || ly < 26 || ly > S - 26) continue;

      const len = pass.sizeMin + rng() * (pass.sizeMax - pass.sizeMin);
      const wid = len * (0.28 + rng() * 0.16);
      const outwardAngle = Math.atan2(ly - cy, lx - cx) + (rng() - 0.5) * 1.1;
      const col = pass.colors[Math.floor(rng() * pass.colors.length)];
      drawLeaf(lx, ly, len, wid, outwardAngle, col, pass.rim);
    }
  }

  return canvas;
}

/**
 * Generates a 256x256 physical Mie-scattering radial volumetric light halo texture.
 */
function generateLightHaloCanvas() {
  const S = 256;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(S, S);
  const data = img.data;

  for (let y = 0; y < S; y += 1) {
    const dy = (y + 0.5) / S * 2 - 1;
    for (let x = 0; x < S; x += 1) {
      const dx = (x + 0.5) / S * 2 - 1;
      const r = Math.hypot(dx, dy);
      const idx = (y * S + x) * 4;

      if (r >= 1.0) {
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
        continue;
      }

      // Smooth two-lobe atmospheric scatter: tight bright core + wide misty halo
      const core = Math.exp(-r * r * 26.0) * 0.88;
      const scatter = Math.exp(-r * 3.8) * 0.52 * Math.pow(1.0 - r, 1.4);
      const v = clamp01(core + scatter);
      const byte = Math.round(v * 255);
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = byte;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Generates a 256x256 organic billowing soft mist puff texture with zero hard borders.
 */
function generateMistPuffCanvas() {
  const S = 256;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(S, S);
  const data = img.data;

  for (let y = 0; y < S; y += 1) {
    const v = y / S;
    const dy = v * 2 - 1;
    for (let x = 0; x < S; x += 1) {
      const u = x / S;
      const dx = u * 2 - 1;
      const r = Math.hypot(dx, dy);
      const idx = (y * S + x) * 4;

      const radial = Math.pow(clamp01(1.0 - r), 1.85);
      const cloud = tileFbm(u, v, 4, 4, 613);
      const alpha = clamp01(radial * (0.35 + 0.85 * smoothstep(0.24, 0.78, cloud)));

      const shade = Math.round(228 + cloud * 27);
      data[idx] = shade;
      data[idx + 1] = Math.min(255, shade + 4);
      data[idx + 2] = Math.min(255, shade + 8);
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

// ============================================================================
// 3. SEAMLESS WET ASPHALT ROAD TEXTURES (ALBEDO, ROUGHNESS, BUMP — 512x512)
// ============================================================================

function generateRoadTextures() {
  const S = 512;
  const albedoCanvas = createCanvas(S, S);
  const roughCanvas = createCanvas(S, S);
  const bumpCanvas = createCanvas(S, S);

  const aCtx = albedoCanvas.getContext("2d");
  const rCtx = roughCanvas.getContext("2d");
  const bCtx = bumpCanvas.getContext("2d");

  const aImg = aCtx.createImageData(S, S);
  const rImg = rCtx.createImageData(S, S);
  const bImg = bCtx.createImageData(S, S);

  const aData = aImg.data;
  const rData = rImg.data;
  const bData = bImg.data;

  for (let y = 0; y < S; y += 1) {
    const v = y / S;
    for (let x = 0; x < S; x += 1) {
      const u = x / S;
      const idx = (y * S + x) * 4;

      const puddleField = tileFbm(u, v, 4, 4, 301);
      const puddleDetail = tileValueNoise(u, v, 32, 719);
      const puddleMask = smoothstep(0.51, 0.63, puddleField + (puddleDetail - 0.5) * 0.08);

      const tireWear =
        0.5 +
        0.5 * Math.sin(u * Math.PI * 4.0) * 0.55 +
        0.25 * Math.cos(u * Math.PI * 8.0 + 0.7);
      const tireTrack = smoothstep(0.55, 0.92, tireWear);

      const micro1 = hash2DPeriodic(x, y, S, 911);
      const micro2 = tileValueNoise(u, v, 64, 523);
      const aggregate = micro1 * 0.6 + micro2 * 0.4;

      const crackNoise = Math.abs(tileFbm(u, v, 8, 3, 829) - 0.5);
      const crack = 1.0 - smoothstep(0.0, 0.022, crackNoise);

      // Realistic mid-dark charcoal wet asphalt (never crushed black void)
      let baseVal = 34 + aggregate * 18 - tireTrack * 4 - puddleMask * 10 - crack * 9;
      baseVal = Math.max(14, Math.min(68, baseVal));
      aData[idx] = Math.round(baseVal * 0.95);
      aData[idx + 1] = Math.round(baseVal * 0.99);
      aData[idx + 2] = Math.round(baseVal * 1.1);
      aData[idx + 3] = 255;

      // Roughness: glossy puddles (0.09..0.19) vs damp coarse tarmac (0.58..0.85)
      const asphaltRough = 0.58 + aggregate * 0.25 - tireTrack * 0.09;
      const puddleRough = 0.09 + puddleDetail * 0.09;
      const roughNorm = clamp01(
        asphaltRough * (1.0 - puddleMask) + puddleRough * puddleMask + crack * 0.1
      );
      const roughByte = Math.round(roughNorm * 255);
      rData[idx] = roughByte;
      rData[idx + 1] = roughByte;
      rData[idx + 2] = roughByte;
      rData[idx + 3] = 255;

      // Micro-grain bump flattened smooth inside puddles
      const puddleRim = Math.sin(puddleMask * Math.PI) * 0.12;
      const bumpNorm = clamp01(
        0.5 + (aggregate - 0.5) * 0.72 * (1.0 - puddleMask * 0.85) - crack * 0.35 + puddleRim
      );
      const bumpByte = Math.round(bumpNorm * 255);
      bData[idx] = bumpByte;
      bData[idx + 1] = bumpByte;
      bData[idx + 2] = bumpByte;
      bData[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  return { albedoCanvas, roughCanvas, bumpCanvas };
}

// ============================================================================
// 4. 5 SLEEK TOKYO / SHIBUYA ARCHITECTURAL LED PROJECT BILLBOARDS (1024x512)
// ============================================================================

function drawProjectMotif(ctx, index, accent, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = "rgba(7, 12, 22, 0.72)";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = hexRgba(accent, 0.42);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);

  const cx = x + w * 0.5;
  const cy = y + h * 0.5;

  if (index === 0) {
    // Back Propagation: clean neural network topology
    const layers = [3, 5, 4, 2];
    const lxStep = (w - 56) / (layers.length - 1);
    const coords = [];
    for (let l = 0; l < layers.length; l += 1) {
      const count = layers[l];
      const col = [];
      const lyStep = (h - 60) / Math.max(count - 1, 1);
      for (let n = 0; n < count; n += 1) {
        col.push({ x: x + 28 + l * lxStep, y: count === 1 ? cy : y + 30 + n * lyStep });
      }
      coords.push(col);
    }
    ctx.lineWidth = 1.2;
    for (let l = 0; l < coords.length - 1; l += 1) {
      for (let a = 0; a < coords[l].length; a += 1) {
        for (let b = 0; b < coords[l + 1].length; b += 1) {
          ctx.strokeStyle = hexRgba(accent, 0.22 + ((a + b) % 3) * 0.14);
          ctx.beginPath();
          ctx.moveTo(coords[l][a].x, coords[l][a].y);
          ctx.lineTo(coords[l + 1][b].x, coords[l + 1][b].y);
          ctx.stroke();
        }
      }
    }
    for (let l = 0; l < coords.length; l += 1) {
      for (let n = 0; n < coords[l].length; n += 1) {
        const pt = coords[l][n];
        ctx.fillStyle = "#0a101c";
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (index === 1) {
    // Ray Tracing: optical sphere + specular rays
    const r = Math.min(w, h) * 0.27;
    const sphereGrad = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, 3, cx, cy, r);
    sphereGrad.addColorStop(0, "#ffffff");
    sphereGrad.addColorStop(0.38, hexRgba(accent, 0.8));
    sphereGrad.addColorStop(1, "rgba(8, 20, 34, 0.92)");
    ctx.fillStyle = sphereGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = hexRgba(accent, 0.75);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.lineWidth = 2;
    const rays = [
      [x + 18, y + 30, cx - r * 0.65, cy - r * 0.45, x + w - 18, y + 26],
      [x + 18, cy + 12, cx - r * 0.9, cy + 8, x + w - 22, y + h - 28],
      [x + 28, y + h - 24, cx - r * 0.35, cy + r * 0.78, x + w - 18, cy - 8],
    ];
    for (let i = 0; i < rays.length; i += 1) {
      const [x0, y0, hx, hy, x1, y1] = rays[i];
      ctx.strokeStyle = "rgba(255,255,255,0.72)";
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  } else if (index === 2) {
    // 1brc: clean throughput bars
    const bars = [0.22, 0.38, 0.56, 0.72, 0.88, 0.98];
    const bw = (w - 52) / bars.length;
    for (let i = 0; i < bars.length; i += 1) {
      const bh = (h - 76) * bars[i];
      const bx = x + 22 + i * bw;
      const by = y + h - 46 - bh;
      const g = ctx.createLinearGradient(bx, by, bx, by + bh);
      g.addColorStop(0, accent);
      g.addColorStop(1, hexRgba(accent, 0.16));
      ctx.fillStyle = g;
      ctx.fillRect(bx, by, bw - 8, bh);
    }
    ctx.fillStyle = "#e8f2fc";
    ctx.font = "700 20px 'Courier New', monospace";
    ctx.fillText("38X FASTER // <6S", x + 22, y + h - 16);
  } else if (index === 3) {
    // Learn Linear Algebra: clean basis vectors
    ctx.strokeStyle = hexRgba(accent, 0.22);
    ctx.lineWidth = 1;
    for (let i = -3; i <= 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 24 - 26, y + 22);
      ctx.lineTo(cx + i * 24 + 26, y + h - 22);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 18, cy + i * 20 + 12);
      ctx.lineTo(x + w - 18, cy + i * 20 - 12);
      ctx.stroke();
    }
    const drawArrow = (x1, y1, col) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(cx - 30, cy + 30);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x1, y1, 4.5, 0, Math.PI * 2);
      ctx.fill();
    };
    drawArrow(cx + 56, cy - 48, accent);
    drawArrow(cx + 12, cy - 60, "#70e8ff");
    drawArrow(cx + 72, cy + 16, "#ffe082");

    ctx.fillStyle = "#e8f2fc";
    ctx.font = "700 21px 'Courier New', monospace";
    ctx.fillText("A · v = λ · v", x + 22, y + h - 16);
  } else {
    // Tech Internships: live feed status cards
    const tags = ["SWE // LIVE", "CUDA // CORE", "SYSTEMS // 15M", "ML // VERIFIED"];
    for (let i = 0; i < tags.length; i += 1) {
      const ty = y + 24 + i * 46;
      ctx.fillStyle = hexRgba(accent, i === 0 ? 0.24 : 0.10);
      ctx.fillRect(x + 18, ty, w - 36, 34);
      ctx.strokeStyle = hexRgba(accent, i === 0 ? 0.8 : 0.36);
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x + 18, ty, w - 36, 34);
      ctx.fillStyle = i === 0 ? "#ffffff" : "#d8eef8";
      ctx.font = "700 17px 'Courier New', monospace";
      ctx.fillText(`> ${tags[i]}`, x + 30, ty + 22);
    }
  }

  ctx.restore();
}

function wrapTwoLines(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let cur = "";
  for (let i = 0; i < words.length; i += 1) {
    const test = cur ? `${cur} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = words[i];
      if (lines.length === 1) break;
    } else {
      cur = test;
    }
  }
  if (cur && lines.length < 2) {
    const usedCount = lines.join(" ").split(/\s+/).filter(Boolean).length;
    const rest = words.slice(usedCount).join(" ");
    let finalLine = rest || cur;
    while (ctx.measureText(finalLine).width > maxWidth && finalLine.length > 4) {
      finalLine = `${finalLine.slice(0, -4)}...`;
    }
    lines.push(finalLine);
  }
  return lines;
}

/**
 * Generates a refined Tokyo/Shibuya architectural LED media billboard (1024x512).
 */
function generateProjectBillboardCanvas(slot, project) {
  const W = 1024;
  const H = 512;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  const accent = slot.color || "#00f0ff";
  const indexStr = String(slot.index + 1).padStart(2, "0");
  const title = (project?.title || slot.title || slot.name).toUpperCase();
  const subtitle = slot.subtitle || "";
  const description = project?.description || "";
  const rawUrl = (project?.url || slot.url || "").replace(/^https?:\/\//i, "").toUpperCase();

  // Sleek dark architectural smoked-glass LED display backing
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#090f1a");
  bg.addColorStop(0.55, "#0e1726");
  bg.addColorStop(1, "#080e18");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Restrained studio spotlight glow in accent hue
  const glow = ctx.createRadialGradient(W * 0.24, H * 0.34, 16, W * 0.24, H * 0.34, 520);
  glow.addColorStop(0, hexRgba(accent, 0.18));
  glow.addColorStop(0.55, hexRgba(accent, 0.05));
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Subtle fine LED matrix lines
  ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
  for (let sy = 0; sy < H; sy += 4) {
    ctx.fillRect(0, sy, W, 1);
  }

  // Refined thin architectural hairline border + crisp minimal corner ticks
  ctx.strokeStyle = hexRgba(accent, 0.42);
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, W - 40, H - 40);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  const br = 28;
  ctx.beginPath();
  ctx.moveTo(20, 20 + br);
  ctx.lineTo(20, 20);
  ctx.lineTo(20 + br, 20);
  ctx.moveTo(W - 20 - br, 20);
  ctx.lineTo(W - 20, 20);
  ctx.lineTo(W - 20, 20 + br);
  ctx.moveTo(20, H - 20 - br);
  ctx.lineTo(20, H - 20);
  ctx.lineTo(20 + br, H - 20);
  ctx.moveTo(W - 20 - br, H - 20);
  ctx.lineTo(W - 20, H - 20);
  ctx.lineTo(W - 20, H - 20 - br);
  ctx.stroke();

  // Top editorial metadata header bar
  ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
  ctx.fillRect(40, 38, W - 80, 44);
  ctx.fillStyle = accent;
  ctx.fillRect(40, 38, 6, 44);

  ctx.font = "700 22px 'Courier New', monospace";
  ctx.fillStyle = accent;
  ctx.fillText(`PROJECT // ${indexStr}`, 60, 68);

  ctx.fillStyle = "rgba(218, 232, 248, 0.78)";
  ctx.font = "600 19px 'Courier New', monospace";
  ctx.textAlign = "right";
  ctx.fillText(rawUrl, W - 54, 67);
  ctx.textAlign = "left";

  // Left editorial typography column
  const leftX = 52;
  const leftMaxW = 602;

  let titleSize = 70;
  ctx.font = `800 ${titleSize}px 'Segoe UI', 'Arial Black', sans-serif`;
  while (ctx.measureText(title).width > leftMaxW && titleSize > 44) {
    titleSize -= 4;
    ctx.font = `800 ${titleSize}px 'Segoe UI', 'Arial Black', sans-serif`;
  }
  ctx.fillStyle = "#f4f8ff";
  ctx.fillText(title, leftX, 202);

  // Clean architectural rule
  ctx.fillStyle = accent;
  ctx.fillRect(leftX, 224, 132, 4);
  ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
  ctx.fillRect(leftX + 142, 225, leftMaxW - 142, 2);

  // Sleek subtitle badge
  ctx.fillStyle = hexRgba(accent, 0.14);
  ctx.fillRect(leftX, 248, leftMaxW, 44);
  ctx.fillStyle = accent;
  ctx.fillRect(leftX, 248, 4, 44);
  ctx.fillStyle = "#eaf4ff";
  ctx.font = "700 20px 'Courier New', monospace";
  ctx.fillText(subtitle, leftX + 18, 277);

  // Clean description text from projects.json
  ctx.fillStyle = "#cbd8e8";
  ctx.font = "500 24px 'Segoe UI', Arial, sans-serif";
  const descLines = wrapTwoLines(ctx, description, leftMaxW);
  for (let i = 0; i < descLines.length; i += 1) {
    ctx.fillText(descLines[i], leftX, 340 + i * 34);
  }

  // Bottom interactive action pill
  const pillW = 248;
  const pillLabel = project?.linkText
    ? `CLICK / [F] · ${project.linkText.toUpperCase()}`
    : "CLICK / [F] · OPEN";
  ctx.fillStyle = accent;
  ctx.fillRect(leftX, H - 74, pillW, 32);
  ctx.fillStyle = "#060b14";
  ctx.font = "800 16px 'Courier New', monospace";
  ctx.textAlign = "center";
  ctx.fillText(pillLabel, leftX + pillW * 0.5, H - 52);
  ctx.textAlign = "left";

  ctx.fillStyle = "rgba(186, 206, 228, 0.68)";
  ctx.font = "600 16px 'Courier New', monospace";
  ctx.fillText("AMUHAK // SHUTO PORTFOLIO", leftX + 266, H - 52);

  // Right technical schematic card
  drawProjectMotif(ctx, slot.index, accent, W - 322, 112, 270, 344);

  return canvas;
}

// ============================================================================
// 5. ARCHITECTURAL URBAN SIGNAGE (6 VERTICAL + 2 OVERHEAD GANTRY)
// ============================================================================

function generateSignageCanvases() {
  const verticalSpecs = [
    { title: "EDEN FALLS", sub: "水落 // CASCADE", code: "EF-01", primary: "#5ce8e8", secondary: "#a6ffe0", bg: "#0c1922" },
    { title: "SHUTO-09", sub: "首都九 // ARTERIAL", code: "S09", primary: "#ffd466", secondary: "#ff6b52", bg: "#1c150e" },
    { title: "SECTOR 04", sub: "四区 // SKYBRIDGE", code: "SEC-4", primary: "#ff6699", secondary: "#80e8ff", bg: "#1a1019" },
    { title: "NEO-GRID", sub: "新網 // MATRIX", code: "NG-88", primary: "#66ebb0", secondary: "#80e8ff", bg: "#0c1b15" },
    { title: "AMU-26", sub: "零式 // STUDIO", code: "A26", primary: "#ffbc66", secondary: "#ffe6a6", bg: "#1c140c" },
    { title: "CYBERNETICS", sub: "電脳 // CORE", code: "CYB", primary: "#ff5c77", secondary: "#e6eef8", bg: "#1c0f14" },
  ];

  const canvases = [];

  for (let i = 0; i < verticalSpecs.length; i += 1) {
    const spec = verticalSpecs[i];
    const W = 256;
    const H = 512;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = spec.bg;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = hexRgba(spec.primary, 0.72);
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, W - 28, H - 28);

    ctx.fillStyle = spec.primary;
    ctx.fillRect(32, 34, W - 64, 42);
    ctx.fillStyle = "#0b1018";
    ctx.font = "900 26px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText(spec.code, W * 0.5, 64);

    ctx.save();
    ctx.translate(W * 0.5 + 12, H * 0.52);
    ctx.rotate(-Math.PI * 0.5);
    ctx.fillStyle = "#f2f7ff";
    ctx.font = "800 42px 'Segoe UI', 'Arial Black', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(spec.title, 0, 0);
    ctx.restore();

    ctx.fillStyle = hexRgba(spec.secondary, 0.75);
    ctx.fillRect(36, 98, 6, H - 182);

    ctx.fillStyle = hexRgba(spec.secondary, 0.16);
    ctx.fillRect(28, H - 72, W - 56, 38);
    ctx.fillStyle = spec.secondary;
    ctx.font = "700 18px 'Meiryo', 'Yu Gothic', 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(spec.sub, W * 0.5, H - 46);

    canvases.push(canvas);
  }

  const wideSpecs = [
    { top: "EDEN FALLS // 水落", main: "CASCADE DISTRICT", primary: "#66e8f0", secondary: "#a8ffdf", bg: "#0d1b24" },
    { top: "SHUTO-09 // 首都高速", main: "SECTOR 04 EXPRESS", primary: "#ffd66b", secondary: "#ff7a66", bg: "#1a140e" },
  ];

  for (let i = 0; i < wideSpecs.length; i += 1) {
    const spec = wideSpecs[i];
    const W = 512;
    const H = 256;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = spec.bg;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = hexRgba(spec.primary, 0.72);
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, W - 28, H - 28);

    ctx.fillStyle = hexRgba(spec.secondary, 0.88);
    ctx.fillRect(28, 28, W - 56, 46);
    ctx.fillStyle = "#0a1018";
    ctx.font = "900 26px 'Meiryo', 'Yu Gothic', 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(spec.top, W * 0.5, 60);

    ctx.fillStyle = "#f4f8ff";
    ctx.font = "800 42px 'Segoe UI', 'Arial Black', sans-serif";
    ctx.fillText(spec.main, W * 0.5, 152);

    for (let c = 0; c < 12; c += 1) {
      ctx.fillStyle = c % 2 === 0 ? hexRgba(spec.primary, 0.75) : hexRgba(spec.secondary, 0.55);
      ctx.fillRect(36 + c * 37, H - 52, 24, 10);
    }

    canvases.push(canvas);
  }

  return canvases;
}

// ============================================================================
// PUBLIC EXPORT: createTexturePack(THREE)
// ============================================================================

/**
 * Synthesizes all procedural textures for architectural facades, warm shopfronts,
 * wet asphalt roads, botanical leafy alpha-cutout foliage, volumetric light halos,
 * soft mist puffs, 5 portfolio project billboards, and urban signage.
 *
 * @param {typeof import('three')} THREE
 */
export function createTexturePack(THREE) {
  const allTextures = [];

  // 1. 4 Photorealistic Building Facade Archetypes
  const facades = [];
  const facadeEmissives = [];
  const facadeRoughness = [];

  for (let v = 0; v < 4; v += 1) {
    const { albedoCanvas, emissiveCanvas, roughCanvas } = generateFacadeVariant(v);
    const albedoTex = toTexture(THREE, albedoCanvas, { srgb: true, repeat: true });
    const emissiveTex = toTexture(THREE, emissiveCanvas, { srgb: true, repeat: true });
    const roughTex = toTexture(THREE, roughCanvas, { srgb: false, repeat: true });

    facades.push(albedoTex);
    facadeEmissives.push(emissiveTex);
    facadeRoughness.push(roughTex);
    allTextures.push(albedoTex, emissiveTex, roughTex);
  }

  // 2. Warm Street-Level Commercial Shopfronts
  const shopfront = generateShopfrontTextures();
  const shopfrontAlbedo = toTexture(THREE, shopfront.albedoCanvas, { srgb: true, repeat: true });
  const shopfrontEmissive = toTexture(THREE, shopfront.emissiveCanvas, { srgb: true, repeat: true });
  allTextures.push(shopfrontAlbedo, shopfrontEmissive);

  // 3. Botanical Leafy Foliage Alpha-Cutout, Volumetric Light Halo & Soft Mist Puff
  const foliageAlbedo = toTexture(THREE, generateBotanicalFoliageCanvas(), {
    srgb: true,
    repeat: false,
    anisotropy: 4,
  });
  const lightHalo = toTexture(THREE, generateLightHaloCanvas(), {
    srgb: true,
    repeat: false,
    mipmaps: true,
    anisotropy: 1,
  });
  const mistPuff = toTexture(THREE, generateMistPuffCanvas(), {
    srgb: true,
    repeat: false,
    mipmaps: true,
    anisotropy: 1,
  });
  allTextures.push(foliageAlbedo, lightHalo, mistPuff);

  // 4. Seamless Wet Asphalt Road Maps
  const { albedoCanvas, roughCanvas, bumpCanvas } = generateRoadTextures();
  const roadAlbedo = toTexture(THREE, albedoCanvas, { srgb: true, repeat: true });
  const roadRoughness = toTexture(THREE, roughCanvas, { srgb: false, repeat: true });
  const roadBump = toTexture(THREE, bumpCanvas, { srgb: false, repeat: true });
  allTextures.push(roadAlbedo, roadRoughness, roadBump);

  // 5. 5 Tokyo-Style Architectural LED Project Billboards from static projects.json
  const projects = Array.isArray(projectsData?.projects) ? projectsData.projects : [];
  const projectBillboards = WORLD.PROJECT_BILLBOARD_SLOTS.map((slot, i) => {
    const matched =
      projects.find(
        (p) =>
          p &&
          typeof p.title === "string" &&
          p.title.toLowerCase() === (slot.title || slot.name).toLowerCase()
      ) || projects[i];
    const canvas = generateProjectBillboardCanvas(slot, matched);
    const tex = toTexture(THREE, canvas, { srgb: true, repeat: false });
    allTextures.push(tex);
    return tex;
  });

  // 6. 8 Urban District & Vertical Street Signs
  const signage = generateSignageCanvases().map((canvas) => {
    const tex = toTexture(THREE, canvas, { srgb: true, repeat: false });
    allTextures.push(tex);
    return tex;
  });

  function dispose() {
    for (let i = 0; i < allTextures.length; i += 1) {
      allTextures[i].dispose();
    }
  }

  return {
    facades,
    facadeEmissives,
    facadeRoughness,
    shopfrontAlbedo,
    shopfrontEmissive,
    foliageAlbedo,
    foliageAlpha: foliageAlbedo,
    lightHalo,
    mistPuff,
    roadAlbedo,
    roadRoughness,
    roadBump,
    projectBillboards,
    signage,
    dispose,
  };
}
