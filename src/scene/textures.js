/**
 * @fileoverview Procedural high-DPI CanvasTexture pack for the SHUTO / EDENFALL
 * 3D cyberpunk metropolis. Synthesizes all facade, wet-asphalt, project billboard,
 * and neon district signage textures deterministically on boot with zero network fetches.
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
 * @param {number} ix
 * @param {number} iy
 * @param {number} period
 * @param {number} seed
 * @returns {number}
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
 * @param {number} u
 * @param {number} v
 * @param {number} period
 * @param {number} seed
 * @returns {number}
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
 * @param {number} u
 * @param {number} v
 * @param {number} basePeriod
 * @param {number} octaves
 * @param {number} seed
 * @returns {number}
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
 * @param {number} width
 * @param {number} height
 * @returns {HTMLCanvasElement}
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
 * @param {typeof import('three')} THREE
 * @param {HTMLCanvasElement} canvas
 * @param {{ srgb?: boolean, repeat?: boolean, repeatX?: number, repeatY?: number }} [opts]
 * @returns {THREE.CanvasTexture}
 */
function toTexture(THREE, canvas, opts = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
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
 * @param {string} hex
 * @param {number} alpha
 * @returns {string}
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
// 1. BUILDING FACADE TEXTURE GENERATORS (4 ARCHITECTURAL ARCHETYPES, 512x1024)
// ============================================================================

/**
 * Generates paired albedo, emissive, and roughness canvases for a facade archetype.
 * @param {number} variant 0=corporate glass, 1=brutalist neon, 2=cyber apartment, 3=mega-arcology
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

  // Clear emissive to black
  eCtx.fillStyle = "#000000";
  eCtx.fillRect(0, 0, W, H);

  if (variant === 0) {
    // ------------------------------------------------------------------
    // VARIANT 0: Corporate Glass Curtain-Wall with Lit Office Interiors
    // ------------------------------------------------------------------
    aCtx.fillStyle = "#0b111e";
    aCtx.fillRect(0, 0, W, H);
    rCtx.fillStyle = "#484848"; // smooth curtain-wall glass (~0.28)
    rCtx.fillRect(0, 0, W, H);

    const cols = 16;
    const rows = 32;
    const cellW = W / cols;
    const cellH = H / rows;

    const warmPal = ["#ffd694", "#ffbc6b", "#ffe9bd", "#ff9e4a"];
    const coolPal = ["#b5f2ff", "#7ee0ff", "#d8f8ff", "#60c8f5"];

    // Per-floor occupancy & palette bias so realistic office suites light together
    for (let row = 0; row < rows; row += 1) {
      const y = row * cellH;
      const isMechFloor = row === 0 || row === 15 || row === 16 || row === 31;
      const floorLitBias = isMechFloor ? 0.05 : 0.22 + rng() * 0.42;
      const floorCool = rng() < 0.48;

      // Subtle dark glass reflection band per floor
      const glassGrad = aCtx.createLinearGradient(0, y, 0, y + cellH);
      glassGrad.addColorStop(0, "#121d33");
      glassGrad.addColorStop(0.65, "#0a1120");
      glassGrad.addColorStop(1, "#080d18");
      aCtx.fillStyle = glassGrad;
      aCtx.fillRect(0, y, W, cellH);

      if (isMechFloor) {
        // Louvered mechanical floor vents
        aCtx.fillStyle = "#090d16";
        aCtx.fillRect(0, y + 3, W, cellH - 6);
        rCtx.fillStyle = "#c0c0c0";
        rCtx.fillRect(0, y, W, cellH);
        for (let lv = 6; lv < cellH - 5; lv += 4) {
          aCtx.fillStyle = "#162033";
          aCtx.fillRect(0, y + lv, W, 1.5);
        }
        // Subtle safety amber beacon strips
        if (row === 15) {
          eCtx.fillStyle = "#1e7a99";
          eCtx.fillRect(0, y + cellH - 4, W, 2);
          aCtx.fillStyle = "#3ac8f0";
          aCtx.fillRect(0, y + cellH - 4, W, 2);
        }
        continue;
      }

      let suiteLit = rng() < floorLitBias;
      let suiteColor = floorCool
        ? coolPal[Math.floor(rng() * coolPal.length)]
        : warmPal[Math.floor(rng() * warmPal.length)];

      for (let col = 0; col < cols; col += 1) {
        if (rng() < 0.34) {
          suiteLit = rng() < floorLitBias;
          const useCool = rng() < (floorCool ? 0.78 : 0.25);
          suiteColor = useCool
            ? coolPal[Math.floor(rng() * coolPal.length)]
            : warmPal[Math.floor(rng() * warmPal.length)];
        }

        const x = col * cellW;
        const padX = 2.5;
        const padTop = 3.5;
        const padBot = 5.5;
        const wx = x + padX;
        const wy = y + padTop;
        const ww = cellW - padX * 2;
        const wh = cellH - padTop - padBot;

        if (suiteLit) {
          const brightness = 0.52 + rng() * 0.48;
          // Interior depth gradient (brighter ceiling fixtures, darker floor desk zone)
          const litGrad = eCtx.createLinearGradient(wx, wy, wx, wy + wh);
          litGrad.addColorStop(0, hexRgba(suiteColor, brightness));
          litGrad.addColorStop(0.55, hexRgba(suiteColor, brightness * 0.72));
          litGrad.addColorStop(1, hexRgba(suiteColor, brightness * 0.26));

          aCtx.fillStyle = litGrad;
          aCtx.fillRect(wx, wy, ww, wh);
          eCtx.fillStyle = litGrad;
          eCtx.fillRect(wx, wy, ww, wh);

          // Interior architectural silhouettes (pillars/blinds/monitors)
          if (rng() < 0.45) {
            const blindH = wh * (0.2 + rng() * 0.3);
            aCtx.fillStyle = "rgba(8, 13, 24, 0.52)";
            aCtx.fillRect(wx, wy, ww, blindH);
            eCtx.fillStyle = "rgba(0, 0, 0, 0.58)";
            eCtx.fillRect(wx, wy, ww, blindH);
          }
          if (rng() < 0.5) {
            const partX = wx + ww * (0.3 + rng() * 0.4);
            eCtx.fillStyle = "rgba(0, 0, 0, 0.45)";
            eCtx.fillRect(partX, wy + wh * 0.45, 2.5, wh * 0.55);
          }
          // Bright ceiling tube highlight
          eCtx.fillStyle = hexRgba("#ffffff", brightness * 0.45);
          eCtx.fillRect(wx + 2, wy + 1.5, ww - 4, 2);

          rCtx.fillStyle = "#343434";
          rCtx.fillRect(wx, wy, ww, wh);
        } else {
          // Unlit reflective window with subtle sky-sheen variation
          const shade = Math.floor(14 + rng() * 14);
          aCtx.fillStyle = `rgb(${shade}, ${shade + 7}, ${shade + 19})`;
          aCtx.fillRect(wx, wy, ww, wh);
          rCtx.fillStyle = "#2b2b2b"; // glossy dark glass
          rCtx.fillRect(wx, wy, ww, wh);
        }
      }

      // Horizontal dark steel spandrel beam
      aCtx.fillStyle = "#090d16";
      aCtx.fillRect(0, y + cellH - 5, W, 5);
      rCtx.fillStyle = "#b0b0b0";
      rCtx.fillRect(0, y + cellH - 5, W, 5);
    }

    // Crisp vertical structural mullions
    for (let col = 0; col <= cols; col += 1) {
      const mx = Math.round(col * cellW);
      const isMajor = col % 4 === 0;
      const mw = isMajor ? 5 : 2.5;
      aCtx.fillStyle = isMajor ? "#141b29" : "#0b101b";
      aCtx.fillRect(mx - mw * 0.5, 0, mw, H);
      eCtx.fillStyle = "#000000";
      eCtx.fillRect(mx - mw * 0.5, 0, mw, H);
      rCtx.fillStyle = isMajor ? "#c8c8c8" : "#969696";
      rCtx.fillRect(mx - mw * 0.5, 0, mw, H);
    }
  } else if (variant === 1) {
    // ------------------------------------------------------------------
    // VARIANT 1: Brutalist Dark Concrete + Recessed Horizontal Neon Bands
    // ------------------------------------------------------------------
    aCtx.fillStyle = "#171a24";
    aCtx.fillRect(0, 0, W, H);
    rCtx.fillStyle = "#d4d4d4"; // matte raw concrete (~0.83)
    rCtx.fillRect(0, 0, W, H);

    // Subtle concrete slab panels & vertical rain weathering streaks
    const panelRows = 16;
    const panelCols = 8;
    const pw = W / panelCols;
    const ph = H / panelRows;
    for (let r = 0; r < panelRows; r += 1) {
      for (let c = 0; c < panelCols; c += 1) {
        const tone = 20 + Math.floor(rng() * 14);
        aCtx.fillStyle = `rgb(${tone}, ${tone + 3}, ${tone + 10})`;
        aCtx.fillRect(c * pw + 1, r * ph + 1, pw - 2, ph - 2);
      }
      // Slab horizontal reveal line
      aCtx.fillStyle = "#0c0f16";
      aCtx.fillRect(0, r * ph, W, 2);
    }

    // Weathering vertical streaks
    for (let i = 0; i < 90; i += 1) {
      const sx = rng() * W;
      const sy = rng() * H;
      const sh = 40 + rng() * 140;
      aCtx.fillStyle = `rgba(6, 8, 14, ${0.12 + rng() * 0.22})`;
      aCtx.fillRect(sx, sy, 2 + rng() * 5, sh);
    }

    // Recessed horizontal window ribbons + periodic glowing neon accent troughs
    const bands = 24;
    const bandH = H / bands;
    const neonColors = ["#ffb830", "#00f0ff", "#ff2a55"];

    for (let b = 0; b < bands; b += 1) {
      const y = b * bandH;
      const isNeonBand = b % 6 === 2;
      const isDarkSlab = b % 6 === 5;

      if (isNeonBand) {
        const neonHex = neonColors[Math.floor(b / 6) % neonColors.length];
        // Deep shadow trough
        aCtx.fillStyle = "#080a10";
        aCtx.fillRect(0, y + 8, W, 16);
        // Glowing neon strip inside trough
        aCtx.fillStyle = neonHex;
        aCtx.fillRect(10, y + 13, W - 20, 6);
        eCtx.fillStyle = neonHex;
        eCtx.fillRect(10, y + 13, W - 20, 6);
        // Bright core
        eCtx.fillStyle = hexRgba("#ffffff", 0.55);
        eCtx.fillRect(14, y + 15, W - 28, 2);
        rCtx.fillStyle = "#303030";
        rCtx.fillRect(0, y + 8, W, 16);
        continue;
      }

      if (isDarkSlab) {
        // Heavy concrete structural belt
        aCtx.fillStyle = "#202534";
        aCtx.fillRect(0, y + 4, W, bandH - 8);
        continue;
      }

      // Recessed slit windows across the concrete face
      const slits = 12;
      const sw = W / slits;
      for (let s = 0; s < slits; s += 1) {
        const sx = s * sw + 5;
        const sy = y + 11;
        const rw = sw - 10;
        const rh = 15;

        // Concrete recess bezel
        aCtx.fillStyle = "#090c12";
        aCtx.fillRect(sx - 2, sy - 2, rw + 4, rh + 4);

        if (rng() < 0.34) {
          const c = rng() < 0.65 ? "#ffbe66" : rng() < 0.85 ? "#80e8ff" : "#ff5277";
          const alpha = 0.55 + rng() * 0.45;
          aCtx.fillStyle = hexRgba(c, alpha);
          aCtx.fillRect(sx, sy, rw, rh);
          eCtx.fillStyle = hexRgba(c, alpha * 0.9);
          eCtx.fillRect(sx, sy, rw, rh);
        } else {
          aCtx.fillStyle = "#111929";
          aCtx.fillRect(sx, sy, rw, rh);
        }
        rCtx.fillStyle = "#363636";
        rCtx.fillRect(sx, sy, rw, rh);
      }
    }

    // Heavy vertical brutalist concrete ribs
    for (let rib = 0; rib < 4; rib += 1) {
      const rx = rib * 128;
      aCtx.fillStyle = "#222736";
      aCtx.fillRect(rx, 0, 12, H);
      aCtx.fillStyle = "#0c0f17";
      aCtx.fillRect(rx + 12, 0, 4, H);
      eCtx.fillStyle = "#000000";
      eCtx.fillRect(rx, 0, 14, H);
      rCtx.fillStyle = "#dcdcdc";
      rCtx.fillRect(rx, 0, 14, H);
    }
  } else if (variant === 2) {
    // ------------------------------------------------------------------
    // VARIANT 2: High-Density Cyberpunk Apartment Tower with Balconies
    // ------------------------------------------------------------------
    aCtx.fillStyle = "#12151f";
    aCtx.fillRect(0, 0, W, H);
    rCtx.fillStyle = "#b8b8b8";
    rCtx.fillRect(0, 0, W, H);

    const unitsX = 8;
    const floorsY = 28;
    const uw = W / unitsX;
    const fh = H / floorsY;

    const aptWarm = ["#ffb966", "#ffe099", "#ff8d54", "#ffcf7d"];
    const aptNeon = ["#00e5ff", "#ff3b9a", "#66ffb2"];

    for (let f = 0; f < floorsY; f += 1) {
      const fy = f * fh;
      // Floor slab overhang
      aCtx.fillStyle = "#1c2130";
      aCtx.fillRect(0, fy, W, 5);
      aCtx.fillStyle = "#090b12";
      aCtx.fillRect(0, fy + 5, W, 3);

      for (let u = 0; u < unitsX; u += 1) {
        const ux = u * uw;
        // Deep balcony recess
        aCtx.fillStyle = "#0b0e16";
        aCtx.fillRect(ux + 4, fy + 8, uw - 8, fh - 10);

        const lit = rng() < 0.44;
        if (lit) {
          const isNeonApt = rng() < 0.22;
          const col = isNeonApt
            ? aptNeon[Math.floor(rng() * aptNeon.length)]
            : aptWarm[Math.floor(rng() * aptWarm.length)];
          const power = 0.55 + rng() * 0.45;

          // Sliding glass balcony door glow
          const doorX = ux + 8;
          const doorW = uw - 18;
          const doorY = fy + 9;
          const doorH = fh - 13;

          const grad = eCtx.createLinearGradient(doorX, doorY, doorX, doorY + doorH);
          grad.addColorStop(0, hexRgba(col, power));
          grad.addColorStop(1, hexRgba(col, power * 0.35));
          aCtx.fillStyle = grad;
          aCtx.fillRect(doorX, doorY, doorW, doorH);
          eCtx.fillStyle = grad;
          eCtx.fillRect(doorX, doorY, doorW, doorH);

          // Center glass mullion
          aCtx.fillStyle = "#111622";
          aCtx.fillRect(doorX + doorW * 0.5 - 1, doorY, 2, doorH);
          eCtx.fillStyle = "#000000";
          eCtx.fillRect(doorX + doorW * 0.5 - 1, doorY, 2, doorH);

          rCtx.fillStyle = "#3a3a3a";
          rCtx.fillRect(doorX, doorY, doorW, doorH);
        } else {
          aCtx.fillStyle = "#121826";
          aCtx.fillRect(ux + 8, fy + 10, uw - 18, fh - 14);
        }

        // AC outdoor condenser box silhouette on right corner of balcony
        if (rng() < 0.65) {
          aCtx.fillStyle = "#222938";
          aCtx.fillRect(ux + uw - 14, fy + fh - 13, 9, 9);
          eCtx.fillStyle = "#000000";
          eCtx.fillRect(ux + uw - 14, fy + fh - 13, 9, 9);
        }

        // Balcony safety railing bars
        aCtx.fillStyle = "#192030";
        aCtx.fillRect(ux + 4, fy + fh - 9, uw - 8, 2);
        eCtx.fillStyle = "rgba(0,0,0,0.65)";
        eCtx.fillRect(ux + 4, fy + fh - 9, uw - 8, 2);
        for (let bx = ux + 8; bx < ux + uw - 6; bx += 7) {
          aCtx.fillStyle = "rgba(18, 24, 38, 0.8)";
          aCtx.fillRect(bx, fy + fh - 8, 1.5, 7);
          eCtx.fillStyle = "rgba(0, 0, 0, 0.5)";
          eCtx.fillRect(bx, fy + fh - 8, 1.5, 7);
        }
      }
    }

    // Vertical utility risers & glowing neon edge accent piping
    const accentStrips = [
      { x: 2, color: "#00f0ff" },
      { x: W * 0.5 - 2, color: "#ff2a85" },
      { x: W - 6, color: "#fcee09" },
    ];
    for (let i = 0; i < accentStrips.length; i += 1) {
      const strip = accentStrips[i];
      aCtx.fillStyle = "#090c14";
      aCtx.fillRect(strip.x - 2, 0, 8, H);
      for (let sy = 16; sy < H; sy += 64) {
        aCtx.fillStyle = strip.color;
        aCtx.fillRect(strip.x, sy, 3.5, 44);
        eCtx.fillStyle = strip.color;
        eCtx.fillRect(strip.x, sy, 3.5, 44);
      }
    }
  } else {
    // ------------------------------------------------------------------
    // VARIANT 3: Tapered Mega-Arcology Cladding + Vertical Data Strips
    // ------------------------------------------------------------------
    aCtx.fillStyle = "#0d1220";
    aCtx.fillRect(0, 0, W, H);
    rCtx.fillStyle = "#666666"; // satin anodized titanium (~0.40)
    rCtx.fillRect(0, 0, W, H);

    // Metallic beveled cladding plates
    const cols = 8;
    const rows = 16;
    const cw = W / cols;
    const ch = H / rows;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const base = 15 + Math.floor(rng() * 14);
        const grad = aCtx.createLinearGradient(c * cw, r * ch, (c + 1) * cw, (r + 1) * ch);
        grad.addColorStop(0, `rgb(${base + 10}, ${base + 16}, ${base + 30})`);
        grad.addColorStop(1, `rgb(${base}, ${base + 4}, ${base + 14})`);
        aCtx.fillStyle = grad;
        aCtx.fillRect(c * cw + 2, r * ch + 2, cw - 4, ch - 4);
      }
    }

    // Diagonal megastructure exo-brace trusses
    aCtx.strokeStyle = "#080c16";
    aCtx.lineWidth = 10;
    rCtx.strokeStyle = "#909090";
    rCtx.lineWidth = 10;
    for (let y = 0; y < H; y += 256) {
      aCtx.beginPath();
      aCtx.moveTo(0, y);
      aCtx.lineTo(W, y + 256);
      aCtx.moveTo(W, y);
      aCtx.lineTo(0, y + 256);
      aCtx.stroke();

      rCtx.beginPath();
      rCtx.moveTo(0, y);
      rCtx.lineTo(W, y + 256);
      rCtx.moveTo(W, y);
      rCtx.lineTo(0, y + 256);
      rCtx.stroke();
    }

    // Glowing server-bay / observation slits
    for (let row = 0; row < 32; row += 1) {
      const y = row * 32 + 12;
      const isDeck = row % 8 === 3;
      if (isDeck) {
        // Panoramic glowing observation sky-deck
        const deckColor = row % 16 === 3 ? "#00f0ff" : "#fcee09";
        aCtx.fillStyle = "#070b14";
        aCtx.fillRect(0, y - 5, W, 16);
        aCtx.fillStyle = hexRgba(deckColor, 0.78);
        aCtx.fillRect(16, y - 1, W - 32, 8);
        eCtx.fillStyle = hexRgba(deckColor, 0.85);
        eCtx.fillRect(16, y - 1, W - 32, 8);
        // Mullion dividers across observation deck
        for (let mx = 32; mx < W - 32; mx += 28) {
          aCtx.fillStyle = "#090d17";
          aCtx.fillRect(mx, y - 4, 4, 14);
          eCtx.fillStyle = "#000000";
          eCtx.fillRect(mx, y - 4, 4, 14);
        }
        rCtx.fillStyle = "#262626";
        rCtx.fillRect(0, y - 5, W, 16);
      } else {
        for (let col = 0; col < 16; col += 1) {
          if (rng() < 0.36) {
            const sx = col * 32 + 6;
            const c = rng() < 0.55 ? "#5ce8ff" : rng() < 0.82 ? "#ffd480" : "#ff4d94";
            const p = 0.45 + rng() * 0.55;
            aCtx.fillStyle = hexRgba(c, p);
            aCtx.fillRect(sx, y, 20, 6);
            eCtx.fillStyle = hexRgba(c, p * 0.9);
            eCtx.fillRect(sx, y, 20, 6);
            rCtx.fillStyle = "#2a2a2a";
            rCtx.fillRect(sx, y, 20, 6);
          }
        }
      }
    }

    // Iconic glowing vertical arcology data conduits
    const conduits = [
      { x: 64, color: "#00f0ff" },
      { x: 256, color: "#fcee09" },
      { x: 448, color: "#ff2a85" },
    ];
    for (let i = 0; i < conduits.length; i += 1) {
      const cd = conduits[i];
      aCtx.fillStyle = "#060910";
      aCtx.fillRect(cd.x - 6, 0, 12, H);
      eCtx.fillStyle = "#000000";
      eCtx.fillRect(cd.x - 6, 0, 12, H);
      for (let seg = 0; seg < H; seg += 24) {
        const active = rng() < 0.78;
        if (!active) continue;
        const segH = 10 + Math.floor(rng() * 10);
        const alpha = 0.65 + rng() * 0.35;
        aCtx.fillStyle = hexRgba(cd.color, alpha);
        aCtx.fillRect(cd.x - 2, seg, 4, segH);
        eCtx.fillStyle = hexRgba(cd.color, alpha);
        eCtx.fillRect(cd.x - 2, seg, 4, segH);
      }
    }
  }

  return { albedoCanvas, emissiveCanvas, roughCanvas };
}

// ============================================================================
// 2. SEAMLESS WET ASPHALT ROAD TEXTURES (ALBEDO, ROUGHNESS, BUMP — 512x512)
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

      // Low-to-mid frequency organic puddle basins (seamlessly periodic)
      const puddleField = tileFbm(u, v, 4, 4, 301);
      const puddleDetail = tileValueNoise(u, v, 32, 719);
      const puddleMask = smoothstep(0.51, 0.63, puddleField + (puddleDetail - 0.5) * 0.08);

      // Subtle longitudinal tire wear bands along road travel axis (periodic in u)
      const tireWear =
        0.5 +
        0.5 * Math.sin(u * Math.PI * 4.0) * 0.55 +
        0.25 * Math.cos(u * Math.PI * 8.0 + 0.7);
      const tireTrack = smoothstep(0.55, 0.92, tireWear);

      // High-frequency mineral asphalt aggregate grain
      const micro1 = hash2DPeriodic(x, y, S, 911);
      const micro2 = tileValueNoise(u, v, 64, 523);
      const aggregate = micro1 * 0.6 + micro2 * 0.4;

      // Subtle dark asphalt cracks
      const crackNoise = Math.abs(tileFbm(u, v, 8, 3, 829) - 0.5);
      const crack = 1.0 - smoothstep(0.0, 0.022, crackNoise);

      // --- ALBEDO (clean dark damp asphalt, no painted lane markings) ---
      let baseVal = 24 + aggregate * 15 - tireTrack * 4 - puddleMask * 9 - crack * 8;
      baseVal = Math.max(8, Math.min(54, baseVal));
      aData[idx] = Math.round(baseVal * 0.94);
      aData[idx + 1] = Math.round(baseVal * 0.98);
      aData[idx + 2] = Math.round(baseVal * 1.12);
      aData[idx + 3] = 255;

      // --- ROUGHNESS (puddles 0.08..0.20 glossy mirror; damp asphalt 0.55..0.85) ---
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

      // --- BUMP (aggregate grain flattened flat inside standing water puddles) ---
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
// 3. 5 HOLOGRAPHIC 3D PROJECT BILLBOARDS (1024x512, FROM projects.json)
// ============================================================================

/**
 * Draws a bespoke vector technical motif on the right panel of each project billboard.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} index
 * @param {string} accent
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 */
function drawProjectMotif(ctx, index, accent, x, y, w, h) {
  ctx.save();
  ctx.strokeStyle = hexRgba(accent, 0.85);
  ctx.fillStyle = hexRgba(accent, 0.22);

  // Subtle schematic frame
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);

  const cx = x + w * 0.5;
  const cy = y + h * 0.5;

  if (index === 0) {
    // Back Propagation: 3-layer CUDA neural network topology + gradient flow
    const layers = [3, 5, 4, 2];
    const lxStep = (w - 56) / (layers.length - 1);
    const coords = [];
    for (let l = 0; l < layers.length; l += 1) {
      const count = layers[l];
      const col = [];
      const lyStep = (h - 56) / Math.max(count - 1, 1);
      for (let n = 0; n < count; n += 1) {
        const nx = x + 28 + l * lxStep;
        const ny = count === 1 ? cy : y + 28 + n * lyStep;
        col.push({ x: nx, y: ny });
      }
      coords.push(col);
    }
    ctx.lineWidth = 1.25;
    for (let l = 0; l < coords.length - 1; l += 1) {
      for (let a = 0; a < coords[l].length; a += 1) {
        for (let b = 0; b < coords[l + 1].length; b += 1) {
          ctx.strokeStyle = hexRgba(accent, 0.26 + ((a + b) % 3) * 0.16);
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
        ctx.fillStyle = "#080d18";
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (index === 1) {
    // Ray Tracing: reflective sphere + incident/reflected optical rays + caustic rings
    const r = Math.min(w, h) * 0.28;
    const sphereGrad = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, 4, cx, cy, r);
    sphereGrad.addColorStop(0, "#ffffff");
    sphereGrad.addColorStop(0.35, hexRgba(accent, 0.85));
    sphereGrad.addColorStop(1, "rgba(6, 18, 32, 0.9)");
    ctx.fillStyle = sphereGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Rays
    ctx.lineWidth = 2.2;
    const rays = [
      [x + 16, y + 26, cx - r * 0.65, cy - r * 0.45, x + w - 18, y + 22],
      [x + 16, cy + 12, cx - r * 0.9, cy + 8, x + w - 22, y + h - 26],
      [x + 28, y + h - 22, cx - r * 0.35, cy + r * 0.78, x + w - 16, cy - 8],
    ];
    for (let i = 0; i < rays.length; i += 1) {
      const [x0, y0, hx, hy, x1, y1] = rays[i];
      ctx.strokeStyle = hexRgba("#ffffff", 0.85);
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
    // 1brc: 38x parallel throughput bar chart + thread lanes
    const bars = [0.22, 0.38, 0.56, 0.72, 0.88, 0.98];
    const bw = (w - 52) / bars.length;
    for (let i = 0; i < bars.length; i += 1) {
      const bh = (h - 72) * bars[i];
      const bx = x + 22 + i * bw;
      const by = y + h - 42 - bh;
      const g = ctx.createLinearGradient(bx, by, bx, by + bh);
      g.addColorStop(0, accent);
      g.addColorStop(1, hexRgba(accent, 0.15));
      ctx.fillStyle = g;
      ctx.fillRect(bx, by, bw - 8, bh);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, by, bw - 8, bh);
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 22px 'Courier New', monospace";
    ctx.fillText("38X SPEEDUP // <6S", x + 20, y + h - 14);
  } else if (index === 3) {
    // Learn Linear Algebra: transformed basis vectors & eigenvector grid
    ctx.strokeStyle = hexRgba(accent, 0.25);
    ctx.lineWidth = 1;
    for (let i = -3; i <= 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 24 - 28, y + 20);
      ctx.lineTo(cx + i * 24 + 28, y + h - 20);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 18, cy + i * 20 + 14);
      ctx.lineTo(x + w - 18, cy + i * 20 - 14);
      ctx.stroke();
    }
    // Basis arrows
    const drawArrow = (x1, y1, col) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 32, cy + 32);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x1, y1, 5, 0, Math.PI * 2);
      ctx.fill();
    };
    drawArrow(cx + 58, cy - 48, accent);
    drawArrow(cx + 12, cy - 62, "#00f0ff");
    drawArrow(cx + 76, cy + 16, "#fcee09");

    ctx.fillStyle = "#ffffff";
    ctx.font = "700 22px 'Courier New', monospace";
    ctx.fillText("A · v = λ · v", x + 20, y + h - 14);
  } else {
    // Tech Internships: live 15-min aggregator radar + role cards
    const tags = ["SWE // LIVE", "CUDA // CORE", "SYSTEMS // 15M", "ML // VERIFIED"];
    for (let i = 0; i < tags.length; i += 1) {
      const ty = y + 22 + i * 44;
      ctx.fillStyle = hexRgba(accent, i === 0 ? 0.28 : 0.12);
      ctx.fillRect(x + 18, ty, w - 36, 32);
      ctx.strokeStyle = hexRgba(accent, i === 0 ? 0.95 : 0.55);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 18, ty, w - 36, 32);
      ctx.fillStyle = i === 0 ? "#ffffff" : hexRgba("#e8ffff", 0.88);
      ctx.font = "700 17px 'Courier New', monospace";
      ctx.fillText(`> ${tags[i]}`, x + 30, ty + 21);
    }
  }

  ctx.restore();
}

/**
 * Wraps a short description string into at most 2 lines on canvas.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} maxWidth
 * @returns {string[]}
 */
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
    // Append remaining words truncated if needed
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
 * Generates one crisp 1024x512 holographic project billboard canvas.
 * @param {typeof WORLD.PROJECT_BILLBOARD_SLOTS[number]} slot
 * @param {object} project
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

  // Deep cyber glass backdrop
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#050914");
  bg.addColorStop(0.55, "#091124");
  bg.addColorStop(1, "#060b18");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Ambient accent radial wash
  const glow = ctx.createRadialGradient(W * 0.25, H * 0.35, 20, W * 0.25, H * 0.35, 560);
  glow.addColorStop(0, hexRgba(accent, 0.26));
  glow.addColorStop(0.55, hexRgba(accent, 0.07));
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Subtle holographic micro-grid & scanlines
  ctx.strokeStyle = hexRgba(accent, 0.08);
  ctx.lineWidth = 1;
  for (let gx = 0; gx < W; gx += 48) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  for (let gy = 0; gy < H; gy += 48) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
  for (let sy = 0; sy < H; sy += 6) {
    ctx.fillRect(0, sy, W, 2);
  }

  // Outer glowing holographic frame + heavy corner brackets
  ctx.strokeStyle = hexRgba(accent, 0.72);
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, W - 36, H - 36);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 9;
  const br = 44;
  // Top-left
  ctx.beginPath();
  ctx.moveTo(14, 14 + br);
  ctx.lineTo(14, 14);
  ctx.lineTo(14 + br, 14);
  // Top-right
  ctx.moveTo(W - 14 - br, 14);
  ctx.lineTo(W - 14, 14);
  ctx.lineTo(W - 14, 14 + br);
  // Bottom-left
  ctx.moveTo(14, H - 14 - br);
  ctx.lineTo(14, H - 14);
  ctx.lineTo(14 + br, H - 14);
  // Bottom-right
  ctx.moveTo(W - 14 - br, H - 14);
  ctx.lineTo(W - 14, H - 14);
  ctx.lineTo(W - 14, H - 14 - br);
  ctx.stroke();

  // Top telemetry header bar
  ctx.fillStyle = hexRgba(accent, 0.16);
  ctx.fillRect(36, 36, W - 72, 48);
  ctx.fillStyle = accent;
  ctx.fillRect(36, 36, 12, 48);

  ctx.font = "700 24px 'Courier New', monospace";
  ctx.fillStyle = accent;
  ctx.fillText(`NODE // ${indexStr}`, 62, 68);

  ctx.fillStyle = "rgba(230, 245, 255, 0.82)";
  ctx.font = "700 20px 'Courier New', monospace";
  ctx.textAlign = "right";
  ctx.fillText(rawUrl, W - 52, 67);
  ctx.textAlign = "left";

  // Left main column: Index badge, bold readable title, subtitle pill, description
  const leftX = 52;
  const leftMaxW = 605;

  // Big ghost index watermark behind title
  ctx.fillStyle = hexRgba(accent, 0.12);
  ctx.font = "900 132px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(indexStr, leftX - 4, 212);

  // Crisp glowing bold project title (auto-fit font size so long titles never clip)
  let titleSize = 72;
  ctx.font = `900 ${titleSize}px 'Segoe UI', 'Arial Black', sans-serif`;
  while (ctx.measureText(title).width > leftMaxW && titleSize > 44) {
    titleSize -= 4;
    ctx.font = `900 ${titleSize}px 'Segoe UI', 'Arial Black', sans-serif`;
  }
  ctx.save();
  ctx.shadowColor = accent;
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(title, leftX, 206);
  ctx.restore();

  // Accent divider rule
  ctx.fillStyle = accent;
  ctx.fillRect(leftX, 228, 160, 5);
  ctx.fillStyle = hexRgba(accent, 0.32);
  ctx.fillRect(leftX + 168, 229, leftMaxW - 168, 3);

  // Tech badge / subtitle strip
  ctx.fillStyle = hexRgba(accent, 0.22);
  ctx.fillRect(leftX, 252, leftMaxW, 46);
  ctx.strokeStyle = hexRgba(accent, 0.78);
  ctx.lineWidth = 2;
  ctx.strokeRect(leftX, 252, leftMaxW, 46);
  ctx.fillStyle = accent;
  ctx.font = "700 21px 'Courier New', monospace";
  ctx.fillText(subtitle, leftX + 16, 282);

  // Real project description from projects.json
  ctx.fillStyle = "#dce9f8";
  ctx.font = "600 25px 'Segoe UI', Arial, sans-serif";
  const descLines = wrapTwoLines(ctx, description, leftMaxW);
  for (let i = 0; i < descLines.length; i += 1) {
    ctx.fillText(descLines[i], leftX, 344 + i * 34);
  }

  // Bottom status pills
  ctx.fillStyle = accent;
  ctx.fillRect(leftX, H - 76, 152, 34);
  ctx.fillStyle = "#050912";
  ctx.font = "900 18px 'Courier New', monospace";
  ctx.fillText(project?.linkText ? `OPEN ${project.linkText.toUpperCase()}` : "INSPECT", leftX + 18, H - 53);

  ctx.fillStyle = hexRgba("#d8f4ff", 0.75);
  ctx.font = "700 18px 'Courier New', monospace";
  ctx.fillText("AMUHAK // SHUTO PORTFOLIO GRID", leftX + 172, H - 53);

  // Right column: bespoke procedural schematic motif
  drawProjectMotif(ctx, slot.index, accent, W - 324, 114, 274, 342);

  return canvas;
}

// ============================================================================
// 4. NEON CYBERPUNK DISTRICT & VERTICAL STREET SIGNAGE (8 SIGNS)
// ============================================================================

/**
 * Generates crisp glowing vertical (256x512) and overhead (512x256) neon signs.
 * @returns {HTMLCanvasElement[]}
 */
function generateSignageCanvases() {
  const verticalSpecs = [
    {
      title: "EDEN FALLS",
      sub: "水落 // CASCADE",
      code: "EF-01",
      primary: "#00f0ff",
      secondary: "#30ffaa",
      bg: "#04141d",
    },
    {
      title: "SHUTO-09",
      sub: "首都九 // ARTERIAL",
      code: "S09",
      primary: "#fcee09",
      secondary: "#ff003c",
      bg: "#171005",
    },
    {
      title: "SECTOR 04",
      sub: "四区 // SKYBRIDGE",
      code: "SEC-4",
      primary: "#ff2a85",
      secondary: "#00f0ff",
      bg: "#180614",
    },
    {
      title: "NEO-GRID",
      sub: "新網 // MATRIX",
      code: "NG-88",
      primary: "#00ff66",
      secondary: "#00f0ff",
      bg: "#04160d",
    },
    {
      title: "AMU-26",
      sub: "零式 // STUDIO",
      code: "A26",
      primary: "#ff9d2e",
      secondary: "#fcee09",
      bg: "#170c04",
    },
    {
      title: "CYBERNETICS",
      sub: "電脳 // CORE",
      code: "CYB",
      primary: "#ff003c",
      secondary: "#ffffff",
      bg: "#19050b",
    },
  ];

  const canvases = [];

  // 6 Vertical blade signs (256x512)
  for (let i = 0; i < verticalSpecs.length; i += 1) {
    const spec = verticalSpecs[i];
    const W = 256;
    const H = 512;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = spec.bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle vertical scan stripes
    ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
    for (let y = 0; y < H; y += 8) {
      ctx.fillRect(0, y, W, 3);
    }

    // Glowing double neon border
    ctx.save();
    ctx.shadowColor = spec.primary;
    ctx.shadowBlur = 16;
    ctx.strokeStyle = spec.primary;
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, W - 24, H - 24);
    ctx.restore();

    ctx.strokeStyle = hexRgba(spec.secondary, 0.8);
    ctx.lineWidth = 2;
    ctx.strokeRect(22, 22, W - 44, H - 44);

    // Top geometric katakana-inspired emblem box
    ctx.fillStyle = spec.primary;
    ctx.fillRect(34, 36, W - 68, 44);
    ctx.fillStyle = "#06080f";
    ctx.font = "900 28px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText(spec.code, W * 0.5, 68);

    // Rotated bold main vertical neon title
    ctx.save();
    ctx.translate(W * 0.5 + 14, H * 0.52);
    ctx.rotate(-Math.PI * 0.5);
    ctx.shadowColor = spec.primary;
    ctx.shadowBlur = 20;
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 44px 'Segoe UI', 'Arial Black', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(spec.title, 0, 0);
    ctx.restore();

    // Secondary accent vertical stripe + geometric cyber bars on left edge
    ctx.fillStyle = spec.secondary;
    ctx.fillRect(36, 98, 8, H - 180);
    for (let k = 0; k < 5; k += 1) {
      ctx.fillStyle = k % 2 === 0 ? spec.primary : spec.secondary;
      ctx.fillRect(54, 110 + k * 24, 18, 8);
    }

    // Bottom sub-label (Japanese + district tag)
    ctx.fillStyle = hexRgba(spec.secondary, 0.22);
    ctx.fillRect(30, H - 72, W - 60, 38);
    ctx.fillStyle = spec.secondary;
    ctx.font = "700 18px 'Meiryo', 'Yu Gothic', 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(spec.sub, W * 0.5, H - 46);

    canvases.push(canvas);
  }

  // 2 Wide overhead portal/gantry signs (512x256)
  const wideSpecs = [
    {
      top: "EDEN FALLS // 水落",
      main: "CASCADE DISTRICT",
      primary: "#00f0ff",
      secondary: "#00ff99",
      bg: "#04131c",
    },
    {
      top: "SHUTO-09 // 首都高速",
      main: "SECTOR 04 EXPRESS",
      primary: "#fcee09",
      secondary: "#ff2a85",
      bg: "#160d07",
    },
  ];

  for (let i = 0; i < wideSpecs.length; i += 1) {
    const spec = wideSpecs[i];
    const W = 512;
    const H = 256;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = spec.bg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.shadowColor = spec.primary;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = spec.primary;
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, W - 28, H - 28);
    ctx.restore();

    ctx.fillStyle = spec.secondary;
    ctx.fillRect(28, 28, W - 56, 48);
    ctx.fillStyle = "#060910";
    ctx.font = "900 28px 'Meiryo', 'Yu Gothic', 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(spec.top, W * 0.5, 62);

    ctx.save();
    ctx.shadowColor = spec.primary;
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 44px 'Segoe UI', 'Arial Black', sans-serif";
    ctx.fillText(spec.main, W * 0.5, 154);
    ctx.restore();

    // Glowing bottom chevron bar
    for (let c = 0; c < 12; c += 1) {
      ctx.fillStyle = c % 2 === 0 ? spec.primary : spec.secondary;
      ctx.fillRect(36 + c * 37, H - 54, 24, 14);
    }

    canvases.push(canvas);
  }

  return canvases;
}

// ============================================================================
// PUBLIC EXPORT: createTexturePack(THREE)
// ============================================================================

/**
 * Synthesizes all procedural textures for facades, wet asphalt roads,
 * 5 portfolio project billboards, and cyberpunk street signage.
 *
 * @param {typeof import('three')} THREE
 * @returns {{
 *   facades: THREE.Texture[],
 *   facadeEmissives: THREE.Texture[],
 *   facadeRoughness: THREE.Texture[],
 *   roadAlbedo: THREE.Texture,
 *   roadRoughness: THREE.Texture,
 *   roadBump: THREE.Texture,
 *   projectBillboards: THREE.Texture[],
 *   signage: THREE.Texture[],
 *   dispose: () => void
 * }}
 */
export function createTexturePack(THREE) {
  const allTextures = [];

  // 1. 4 Building Facade Archetypes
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

  // 2. Seamless Wet Asphalt Road Maps
  const { albedoCanvas, roughCanvas, bumpCanvas } = generateRoadTextures();
  const roadAlbedo = toTexture(THREE, albedoCanvas, { srgb: true, repeat: true });
  const roadRoughness = toTexture(THREE, roughCanvas, { srgb: false, repeat: true });
  const roadBump = toTexture(THREE, bumpCanvas, { srgb: false, repeat: true });
  allTextures.push(roadAlbedo, roadRoughness, roadBump);

  // 3. 5 Project Billboards from static projects.json + WORLD.PROJECT_BILLBOARD_SLOTS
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

  // 4. 8 Neon District & Vertical Street Signs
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
    roadAlbedo,
    roadRoughness,
    roadBump,
    projectBillboards,
    signage,
    dispose,
  };
}
