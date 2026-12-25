const MONO_FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const TAU = Math.PI * 2;
const DEFAULT_COLORS = {
  primary: { r: 252, g: 238, b: 9, a: 1 },
  secondary: { r: 255, g: 0, b: 60, a: 1 },
  muted: { r: 139, g: 139, b: 164, a: 1 },
  text: { r: 199, g: 199, b: 216, a: 1 },
  bg: { r: 9, g: 9, b: 13, a: 1 },
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
};

const parseColor = (raw, fallback) => {
  if (!raw) return { ...fallback };
  const s = raw.trim();
  if (s.startsWith("#")) {
    const hex = s.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
      if ([r, g, b, a].every(Number.isFinite)) return { r, g, b, a };
    } else if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      if ([r, g, b, a].every(Number.isFinite)) return { r, g, b, a };
    }
    return { ...fallback };
  }

  const rgbMatch = s.match(/^rgba?\(([^)]+)\)$/i);
  if (rgbMatch) {
    const parts = rgbMatch[1]
      .replace(/\//g, " ")
      .split(/[\s,]+/)
      .filter(Boolean);
    if (parts.length >= 3) {
      const parseChannel = (token) => {
        if (token.endsWith("%")) {
          return clamp((parseFloat(token) / 100) * 255, 0, 255);
        }
        return clamp(parseFloat(token), 0, 255);
      };
      const r = parseChannel(parts[0]);
      const g = parseChannel(parts[1]);
      const b = parseChannel(parts[2]);
      let a = 1;
      if (parts[3] !== undefined) {
        a = parts[3].endsWith("%")
          ? clamp(parseFloat(parts[3]) / 100, 0, 1)
          : clamp(parseFloat(parts[3]), 0, 1);
      }
      if ([r, g, b, a].every(Number.isFinite)) return { r, g, b, a };
    }
  }

  return { ...fallback };
};

const rgba = (c, alpha = 1) =>
  `rgba(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}, ${clamp(alpha, 0, 1).toFixed(3)})`;

const mixColor = (a, b, t) => ({
  r: lerp(a.r, b.r, t),
  g: lerp(a.g, b.g, t),
  b: lerp(a.b, b.b, t),
  a: lerp(a.a, b.a, t),
});

const readPalette = () => {
  const styles = getComputedStyle(document.documentElement);
  return {
    primary: parseColor(styles.getPropertyValue("--accent-primary"), DEFAULT_COLORS.primary),
    secondary: parseColor(styles.getPropertyValue("--accent-secondary"), DEFAULT_COLORS.secondary),
    muted: parseColor(styles.getPropertyValue("--text-muted"), DEFAULT_COLORS.muted),
    text: parseColor(styles.getPropertyValue("--text-secondary"), DEFAULT_COLORS.text),
    bg: parseColor(styles.getPropertyValue("--bg-base"), DEFAULT_COLORS.bg),
  };
};

const drawBackdrop = (ctx, w, h, palette) => {
  // Ground the visualizer slightly darker than bg-base for legibility in all themes (incl. legacy)
  const darkBase = mixColor(palette.bg, { r: 2, g: 3, b: 6, a: 1 }, 0.35);
  ctx.fillStyle = rgba(darkBase, 0.96);
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.48, 4, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
  glow.addColorStop(0, rgba(palette.primary, 0.055));
  glow.addColorStop(0.65, rgba(palette.secondary, 0.018));
  glow.addColorStop(1, "rgba(0, 0, 0, 0.28)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Subtle corner frame ticks
  ctx.strokeStyle = rgba(palette.muted, 0.16);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h - 0.5);
  ctx.lineTo(w, h - 0.5);
  ctx.stroke();
};

const seeded = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
};

/* ==========================================================================
   01 // Back Propagation (C++ / CUDA Neural Network)
   ========================================================================== */
const createBackpropState = () => {
  const layers = [4, 6, 5, 3];
  const edges = [];
  let idx = 0;
  for (let l = 0; l < layers.length - 1; l += 1) {
    for (let i = 0; i < layers[l]; i += 1) {
      for (let j = 0; j < layers[l + 1]; j += 1) {
        idx += 1;
        edges.push({
          l,
          i,
          j,
          weight: 0.25 + seeded(idx) * 0.75,
          phase: seeded(idx + 97) * TAU,
          freq: 0.5 + seeded(idx + 193) * 0.9,
        });
      }
    }
  }
  return { layers, edges };
};

const drawBackprop = (ctx, w, h, state, palette, item) => {
  const t = item.time;
  drawBackdrop(ctx, w, h, palette);

  const padX = Math.max(28, w * 0.12);
  const padTop = 22;
  const padBottom = 26;
  const usableW = Math.max(1, w - padX * 2);
  const usableH = Math.max(1, h - padTop - padBottom);

  // Subtle CUDA grid ticks along top & bottom
  const tickCount = 16;
  ctx.strokeStyle = rgba(palette.muted, 0.2);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= tickCount; i += 1) {
    const x = padX * 0.4 + ((w - padX * 0.8) * i) / tickCount;
    const major = i % 4 === 0;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, major ? 7 : 4);
    ctx.moveTo(x, h);
    ctx.lineTo(x, h - (major ? 6 : 3));
  }
  ctx.stroke();

  // Compute neuron positions
  const nodes = state.layers.map((count, l) => {
    const x = padX + (usableW * l) / (state.layers.length - 1);
    const step = count > 1 ? usableH / (count - 1) : 0;
    const spanFactor = count === 6 ? 1 : count === 5 ? 0.88 : count === 4 ? 0.72 : 0.54;
    const startY = padTop + (usableH * (1 - spanFactor)) / 2;
    const layerStep = count > 1 ? (usableH * spanFactor) / (count - 1) : 0;
    return Array.from({ length: count }, (_, i) => ({
      x,
      y: count > 1 ? startY + layerStep * i : padTop + usableH * 0.5,
      l,
      i,
      step,
    }));
  });

  // Wave cycle: forward (0..0.5), backward (0.5..1.0)
  const cyclePeriod = 4.6;
  const phase = (t / cyclePeriod) % 1;
  const isForward = phase < 0.5;
  const wavePos = isForward
    ? (phase / 0.5) * (state.layers.length - 1)
    : (1 - (phase - 0.5) / 0.5) * (state.layers.length - 1);
  const waveColor = isForward ? palette.primary : palette.secondary;

  // Hover nearest neuron detection
  let focusNode = null;
  if (item.hoverMix > 0.04) {
    const hx = item.px * w;
    const hy = item.py * h;
    let bestDist = 48;
    for (let l = 0; l < nodes.length; l += 1) {
      for (let i = 0; i < nodes[l].length; i += 1) {
        const n = nodes[l][i];
        const d = Math.hypot(n.x - hx, n.y - hy);
        if (d < bestDist) {
          bestDist = d;
          focusNode = n;
        }
      }
    }
  }

  // Draw synaptic connections
  for (let k = 0; k < state.edges.length; k += 1) {
    const e = state.edges[k];
    const from = nodes[e.l][e.i];
    const to = nodes[e.l + 1][e.j];
    const dynamicW = clamp(e.weight + Math.sin(t * e.freq + e.phase) * 0.16, 0.12, 1);

    const isFocusedEdge =
      focusNode &&
      ((focusNode.l === e.l && focusNode.i === e.i) ||
        (focusNode.l === e.l + 1 && focusNode.i === e.j));

    const dimScale = focusNode ? (isFocusedEdge ? 1 : 0.28) : 1;

    // Determine pulse position along this edge
    const edgeWaveT = isForward ? wavePos - e.l : e.l + 1 - wavePos;
    const pulseActive = edgeWaveT >= -0.05 && edgeWaveT <= 1.05;

    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.lineWidth = isFocusedEdge ? 1.35 : 0.65 + dynamicW * 0.5;
    ctx.strokeStyle = isFocusedEdge
      ? rgba(waveColor, 0.52 + dynamicW * 0.35)
      : rgba(palette.muted, (0.09 + dynamicW * 0.22) * dimScale);
    ctx.stroke();

    if (pulseActive && (dynamicW > 0.32 || isFocusedEdge)) {
      const p = clamp(edgeWaveT, 0, 1);
      const sx = isForward ? lerp(from.x, to.x, p) : lerp(to.x, from.x, p);
      const sy = isForward ? lerp(from.y, to.y, p) : lerp(to.y, from.y, p);
      const intensity = Math.sin(p * Math.PI);

      // Trailing glow segment
      const tailP = clamp(p - 0.22, 0, 1);
      const tx = isForward ? lerp(from.x, to.x, tailP) : lerp(to.x, from.x, tailP);
      const ty = isForward ? lerp(from.y, to.y, tailP) : lerp(to.y, from.y, tailP);

      const segGrad = ctx.createLinearGradient(tx, ty, sx, sy);
      segGrad.addColorStop(0, rgba(waveColor, 0));
      segGrad.addColorStop(1, rgba(waveColor, (0.45 + dynamicW * 0.45) * intensity * dimScale));
      ctx.strokeStyle = segGrad;
      ctx.lineWidth = isFocusedEdge ? 2.1 : 1.35;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(sx, sy);
      ctx.stroke();

      ctx.fillStyle = rgba(waveColor, (0.6 + dynamicW * 0.4) * intensity * dimScale);
      ctx.beginPath();
      ctx.arc(sx, sy, isFocusedEdge ? 2.2 : 1.45, 0, TAU);
      ctx.fill();
    }
  }

  // Draw neurons
  for (let l = 0; l < nodes.length; l += 1) {
    const layerDist = Math.abs(wavePos - l);
    const layerEnergy = clamp(1 - layerDist * 1.1, 0, 1);

    for (let i = 0; i < nodes[l].length; i += 1) {
      const n = nodes[l][i];
      const isFocus = focusNode && focusNode.l === l && focusNode.i === i;
      const r = isFocus ? 5.2 : 3.4 + layerEnergy * 1.25;

      if (layerEnergy > 0.1 || isFocus) {
        const haloR = isFocus ? 14 : 9 + layerEnergy * 4;
        const halo = ctx.createRadialGradient(n.x, n.y, 1, n.x, n.y, haloR);
        halo.addColorStop(0, rgba(waveColor, isFocus ? 0.45 : layerEnergy * 0.3));
        halo.addColorStop(1, rgba(waveColor, 0));
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(n.x, n.y, haloR, 0, TAU);
        ctx.fill();
      }

      if (isFocus) {
        ctx.strokeStyle = rgba(waveColor, 0.8);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(n.x, n.y, 8.5, 0, TAU);
        ctx.stroke();
      }

      ctx.fillStyle = rgba(palette.bg, 0.96);
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, TAU);
      ctx.fill();

      ctx.strokeStyle =
        layerEnergy > 0.18 || isFocus
          ? rgba(waveColor, isFocus ? 1 : 0.45 + layerEnergy * 0.55)
          : rgba(palette.text, 0.45);
      ctx.lineWidth = isFocus ? 1.8 : 1.15;
      ctx.stroke();

      ctx.fillStyle = rgba(waveColor, 0.25 + layerEnergy * 0.7);
      ctx.beginPath();
      ctx.arc(n.x, n.y, 1.4, 0, TAU);
      ctx.fill();
    }
  }

  // Telemetry readout
  const epochProgress = t * 0.42;
  const loss = Math.max(0.0007, 0.0085 * Math.exp(-(epochProgress % 8) * 0.34) + 0.0005 * Math.sin(t * 2.1));
  ctx.font = `600 9.5px ${MONO_FONT}`;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = rgba(palette.text, 0.82);
  ctx.fillText(`LOSS ${loss.toFixed(4)}`, 10, h - 8);

  ctx.fillStyle = rgba(waveColor, 0.9);
  ctx.fillText(isForward ? "FWD >>" : "<< BWD", 94, h - 8);

  ctx.textAlign = "right";
  ctx.fillStyle = rgba(palette.muted, 0.7);
  ctx.fillText("4-6-5-3", w - 10, h - 8);
  ctx.textAlign = "left";
};

/* ==========================================================================
   02 // Ray Tracing (2D Analytical Ray-Sphere Intersection & Specular Bounces)
   ========================================================================== */
const intersectCircle = (ox, oy, dx, dy, cx, cy, r) => {
  const lx = ox - cx;
  const ly = oy - cy;
  const b = lx * dx + ly * dy;
  const c = lx * lx + ly * ly - r * r;
  const disc = b * b - c;
  if (disc < 0) return null;
  const sqrtD = Math.sqrt(disc);
  const t1 = -b - sqrtD;
  if (t1 > 0.5) return t1;
  const t2 = -b + sqrtD;
  if (t2 > 0.5) return t2;
  return null;
};

const drawRaytracing = (ctx, w, h, _state, palette, item) => {
  const t = item.time;
  drawBackdrop(ctx, w, h, palette);

  const floorY = h - 18;
  const spheres = [
    { x: w * 0.56, y: h * 0.44 + Math.sin(t * 0.7) * 3, r: Math.min(h * 0.25, w * 0.095) },
    { x: w * 0.79, y: h * 0.62 + Math.cos(t * 0.55) * 2.5, r: Math.min(h * 0.2, w * 0.075) },
  ];

  // Floor horizon line
  ctx.strokeStyle = rgba(palette.muted, 0.22);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, floorY);
  ctx.lineTo(w, floorY);
  ctx.stroke();

  // Subtle floor grid ticks
  ctx.strokeStyle = rgba(palette.muted, 0.12);
  ctx.beginPath();
  for (let x = 14; x < w; x += 22) {
    ctx.moveTo(x, floorY);
    ctx.lineTo(x - 10, h);
  }
  ctx.stroke();

  // Light source origin: gentle drift when idle, cursor-tracked on hover
  const idleX = w * 0.14 + Math.sin(t * 0.75) * (w * 0.035);
  const idleY = h * 0.34 + Math.cos(t * 0.55) * (h * 0.16);
  let lightX = lerp(idleX, clamp(item.px * w, 12, w - 12), item.hoverMix);
  let lightY = lerp(idleY, clamp(item.py * h, 14, floorY - 6), item.hoverMix);

  // Push emitter outside spheres if hovered directly inside
  for (const s of spheres) {
    const vx = lightX - s.x;
    const vy = lightY - s.y;
    const d = Math.hypot(vx, vy);
    if (d < s.r + 6) {
      const nx = d > 0.001 ? vx / d : -1;
      const ny = d > 0.001 ? vy / d : 0;
      lightX = s.x + nx * (s.r + 6);
      lightY = s.y + ny * (s.r + 6);
    }
  }

  // Aim fan center toward the midpoint of spheres
  const aimX = (spheres[0].x + spheres[1].x) * 0.46;
  const aimY = (spheres[0].y + spheres[1].y) * 0.5;
  const baseAngle = Math.atan2(aimY - lightY, aimX - lightX);
  const rayCount = 21;
  const spread = 1.08;
  const maxDist = Math.hypot(w, h) * 1.15;

  const castRay = (ox, oy, dx, dy) => {
    let bestT = maxDist;
    let hitType = null;
    let hitSphere = null;
    let nx = 0;
    let ny = 0;

    for (let i = 0; i < spheres.length; i += 1) {
      const s = spheres[i];
      const hitT = intersectCircle(ox, oy, dx, dy, s.x, s.y, s.r);
      if (hitT !== null && hitT < bestT) {
        bestT = hitT;
        hitType = "sphere";
        hitSphere = s;
        const hx = ox + dx * hitT;
        const hy = oy + dy * hitT;
        nx = (hx - s.x) / s.r;
        ny = (hy - s.y) / s.r;
      }
    }

    if (dy > 0.0001) {
      const floorT = (floorY - oy) / dy;
      if (floorT > 0.5 && floorT < bestT) {
        bestT = floorT;
        hitType = "floor";
        hitSphere = null;
        nx = 0;
        ny = -1;
      }
    }

    return {
      hx: ox + dx * bestT,
      hy: oy + dy * bestT,
      t: bestT,
      hitType,
      hitSphere,
      nx,
      ny,
    };
  };

  // Ambient soft emitter aura
  const aura = ctx.createRadialGradient(lightX, lightY, 1, lightX, lightY, 34);
  aura.addColorStop(0, rgba(palette.primary, 0.34));
  aura.addColorStop(0.5, rgba(palette.primary, 0.09));
  aura.addColorStop(1, rgba(palette.primary, 0));
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(lightX, lightY, 34, 0, TAU);
  ctx.fill();

  const bounceHits = [];

  // Trace rays with 2 specular bounces
  for (let i = 0; i < rayCount; i += 1) {
    const u = i / (rayCount - 1) - 0.5;
    const angle = baseAngle + u * spread;
    let ox = lightX;
    let oy = lightY;
    let dx = Math.cos(angle);
    let dy = Math.sin(angle);

    for (let b = 0; b < 3; b += 1) {
      const hit = castRay(ox, oy, dx, dy);
      const rayColor =
        b === 0 ? palette.primary : b === 1 ? mixColor(palette.primary, palette.secondary, 0.6) : palette.secondary;
      const alpha = b === 0 ? 0.52 : b === 1 ? 0.38 : 0.2;

      const grad = ctx.createLinearGradient(ox, oy, hit.hx, hit.hy);
      grad.addColorStop(0, rgba(rayColor, alpha));
      grad.addColorStop(1, rgba(rayColor, alpha * (hit.hitType ? 0.85 : 0.08)));
      ctx.strokeStyle = grad;
      ctx.lineWidth = b === 0 ? 1.05 : b === 1 ? 0.9 : 0.7;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(hit.hx, hit.hy);
      ctx.stroke();

      if (!hit.hitType) break;

      if (hit.hitType === "sphere" && b === 0) {
        bounceHits.push(hit);
        // Subtle surface normal tick
        ctx.strokeStyle = rgba(palette.text, 0.28);
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(hit.hx, hit.hy);
        ctx.lineTo(hit.hx + hit.nx * 7, hit.hy + hit.ny * 7);
        ctx.stroke();
      }

      if (hit.hitType === "sphere" && b <= 1) {
        ctx.fillStyle = rgba(b === 0 ? palette.primary : palette.secondary, b === 0 ? 0.9 : 0.7);
        ctx.beginPath();
        ctx.arc(hit.hx, hit.hy, b === 0 ? 1.9 : 1.35, 0, TAU);
        ctx.fill();
      }

      // Specular reflection R = D - 2(D·N)N
      const dot = dx * hit.nx + dy * hit.ny;
      dx -= 2 * dot * hit.nx;
      dy -= 2 * dot * hit.ny;
      ox = hit.hx + hit.nx * 0.6;
      oy = hit.hy + hit.ny * 0.6;
    }
  }

  // Render shaded glossy spheres with rim highlight tracking the light source
  for (let i = 0; i < spheres.length; i += 1) {
    const s = spheres[i];
    const lvx = lightX - s.x;
    const lvy = lightY - s.y;
    const lLen = Math.hypot(lvx, lvy) || 1;
    const lnx = lvx / lLen;
    const lny = lvy / lLen;

    const sx = s.x + lnx * s.r * 0.42;
    const sy = s.y + lny * s.r * 0.42;

    const sphereGrad = ctx.createRadialGradient(sx, sy, s.r * 0.08, s.x, s.y, s.r);
    sphereGrad.addColorStop(0, rgba(mixColor(i === 0 ? palette.primary : palette.secondary, palette.text, 0.35), 0.38));
    sphereGrad.addColorStop(0.45, rgba(palette.bg, 0.88));
    sphereGrad.addColorStop(1, rgba(mixColor(palette.bg, { r: 0, g: 0, b: 0, a: 1 }, 0.6), 0.96));

    ctx.fillStyle = sphereGrad;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, TAU);
    ctx.fill();

    // Crisp rim outline
    const rimGrad = ctx.createLinearGradient(
      s.x + lnx * s.r,
      s.y + lny * s.r,
      s.x - lnx * s.r,
      s.y - lny * s.r
    );
    rimGrad.addColorStop(0, rgba(palette.primary, 0.92));
    rimGrad.addColorStop(0.5, rgba(palette.muted, 0.32));
    rimGrad.addColorStop(1, rgba(palette.secondary, 0.55));
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, TAU);
    ctx.stroke();

    // Glossy specular crescent dot
    ctx.fillStyle = rgba(palette.text, 0.72);
    ctx.beginPath();
    ctx.arc(s.x + lnx * s.r * 0.52, s.y + lny * s.r * 0.52, Math.max(2, s.r * 0.085), 0, TAU);
    ctx.fill();

    // Faint inner floor shadow reflection
    const shadow = ctx.createRadialGradient(s.x, floorY + 1, 2, s.x, floorY + 1, s.r * 1.1);
    shadow.addColorStop(0, rgba(i === 0 ? palette.primary : palette.secondary, 0.14));
    shadow.addColorStop(1, rgba(palette.bg, 0));
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(s.x, floorY, s.r * 1.05, 4.5, 0, 0, TAU);
    ctx.fill();
  }

  // Light source reticle
  ctx.fillStyle = rgba(palette.primary, 1);
  ctx.beginPath();
  ctx.arc(lightX, lightY, 3, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = rgba(palette.primary, 0.65);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(lightX, lightY, 6.5, 0, TAU);
  ctx.stroke();

  // Telemetry
  ctx.font = `600 9.5px ${MONO_FONT}`;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = rgba(palette.text, 0.8);
  ctx.fillText(`RAYS ${rayCount} // HITS ${String(bounceHits.length).padStart(2, "0")}`, 10, h - 5);
  ctx.textAlign = "right";
  ctx.fillStyle = rgba(palette.muted, 0.72);
  ctx.fillText(item.hoverMix > 0.15 ? "LOCKED" : "BOUNCES 2", w - 10, h - 5);
  ctx.textAlign = "left";
};

/* ==========================================================================
   03 // 1brc (Java 8-Worker Parallel Streaming Parser)
   ========================================================================== */
const create1brcState = () => {
  const laneCount = 8;
  const lanes = Array.from({ length: laneCount }, (_, idx) => {
    const blocks = Array.from({ length: 10 }, (_, b) => ({
      offset: b * 0.115 + seeded(idx * 19 + b * 7) * 0.04,
      len: 0.032 + seeded(idx * 31 + b * 11) * 0.062,
      kind: seeded(idx * 13 + b * 23) > 0.7 ? "secondary" : seeded(idx * 5 + b * 3) > 0.28 ? "primary" : "muted",
    }));
    return {
      idx,
      speed: 0.26 + seeded(idx * 17 + 4) * 0.19,
      phase: seeded(idx * 41 + 9),
      blocks,
    };
  });
  return { lanes };
};

const draw1brc = (ctx, w, h, state, palette, item) => {
  const t = item.time;
  drawBackdrop(ctx, w, h, palette);

  const labelW = 24;
  const padX = 10;
  const trackX = padX + labelW;
  const trackW = Math.max(10, w - trackX - padX);
  const lanesTop = 34;
  const sparkH = 22;
  const lanesH = Math.max(40, h - lanesTop - sparkH - 16);
  const laneGap = 2.5;
  const laneH = (lanesH - laneGap * (state.lanes.length - 1)) / state.lanes.length;

  ctx.font = `600 8.5px ${MONO_FONT}`;
  ctx.textBaseline = "middle";

  // Subtle vertical chunk divider markers
  ctx.strokeStyle = rgba(palette.muted, 0.1);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < 4; i += 1) {
    const x = trackX + (trackW * i) / 4;
    ctx.moveTo(x, lanesTop);
    ctx.lineTo(x, lanesTop + lanesH);
  }
  ctx.stroke();

  let pulseSum = 0;

  for (let i = 0; i < state.lanes.length; i += 1) {
    const lane = state.lanes[i];
    const y = lanesTop + i * (laneH + laneGap);
    const cy = y + laneH * 0.5;

    // Lane label
    ctx.fillStyle = rgba(palette.muted, 0.72);
    ctx.fillText(`W${i}`, padX, cy + 0.5);

    // Track rail
    ctx.fillStyle = rgba(palette.text, 0.045);
    ctx.fillRect(trackX, y, trackW, laneH);

    // Streaming SIMD-style blocks
    const scroll = (t * lane.speed + lane.phase) % 1;
    const headFlash = smoothstep(0.88, 1, scroll);
    pulseSum += headFlash;

    ctx.save();
    ctx.beginPath();
    ctx.rect(trackX, y, trackW, laneH);
    ctx.clip();

    for (let b = 0; b < lane.blocks.length; b += 1) {
      const blk = lane.blocks[b];
      const rawStart = (blk.offset + scroll) % 1.15 - 0.12;
      const bx = trackX + rawStart * trackW;
      const bw = blk.len * trackW;

      const color =
        blk.kind === "secondary"
          ? palette.secondary
          : blk.kind === "primary"
            ? palette.primary
            : palette.muted;
      const alpha = blk.kind === "muted" ? 0.25 : 0.4 + 0.35 * (rawStart > 0.75 ? 1 : 0.65);

      ctx.fillStyle = rgba(color, alpha);
      ctx.fillRect(bx, y + 1, Math.max(2, bw - 1.5), Math.max(2, laneH - 2));

      // Crisp leading edge on primary blocks
      if (blk.kind === "primary" && bw > 6) {
        ctx.fillStyle = rgba(palette.primary, 0.9);
        ctx.fillRect(bx + bw - 3, y + 1, 1.5, Math.max(2, laneH - 2));
      }
    }

    // Moving chunk cursor glow
    const cursorX = trackX + scroll * trackW;
    const cGrad = ctx.createLinearGradient(cursorX - 18, 0, cursorX + 2, 0);
    cGrad.addColorStop(0, rgba(palette.primary, 0));
    cGrad.addColorStop(1, rgba(palette.primary, 0.75));
    ctx.fillStyle = cGrad;
    ctx.fillRect(cursorX - 18, y, 20, laneH);

    ctx.restore();

    // Right barrier completion flash dot
    ctx.fillStyle = headFlash > 0.05 ? rgba(palette.primary, 0.35 + headFlash * 0.65) : rgba(palette.muted, 0.2);
    ctx.fillRect(trackX + trackW - 2, y, 2, laneH);
  }

  // Bottom throughput sparkline
  const sparkTop = h - sparkH - 12;
  const sparkBottom = h - 14;
  const sparkSamples = 44;

  const sampleThroughput = (u) => {
    const x = u * 8.5 - t * 2.1;
    const base = 0.62;
    const w1 = Math.sin(x * 1.7) * 0.14;
    const w2 = Math.cos(x * 3.9 + 1.2) * 0.09;
    const w3 = Math.sin(x * 7.3) * 0.04;
    return clamp(base + w1 + w2 + w3 + item.hoverMix * 0.14 + pulseSum * 0.025, 0.18, 0.98);
  };

  ctx.beginPath();
  ctx.moveTo(trackX, sparkBottom);
  for (let i = 0; i <= sparkSamples; i += 1) {
    const u = i / sparkSamples;
    const px = trackX + u * trackW;
    const py = sparkBottom - sampleThroughput(u) * (sparkBottom - sparkTop);
    ctx.lineTo(px, py);
  }
  ctx.lineTo(trackX + trackW, sparkBottom);
  ctx.closePath();

  const areaGrad = ctx.createLinearGradient(0, sparkTop, 0, sparkBottom);
  areaGrad.addColorStop(0, rgba(palette.primary, 0.26));
  areaGrad.addColorStop(1, rgba(palette.primary, 0.02));
  ctx.fillStyle = areaGrad;
  ctx.fill();

  ctx.beginPath();
  for (let i = 0; i <= sparkSamples; i += 1) {
    const u = i / sparkSamples;
    const px = trackX + u * trackW;
    const py = sparkBottom - sampleThroughput(u) * (sparkBottom - sparkTop);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = rgba(palette.primary, 0.92);
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Telemetry readout
  const gbPerSec = (1.88 + Math.sin(t * 2.3) * 0.09 + item.hoverMix * 0.55).toFixed(2);
  ctx.font = `600 9.5px ${MONO_FONT}`;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = rgba(palette.text, 0.86);
  ctx.fillText("1.00B ROWS // 38x", padX, h - 3);
  ctx.textAlign = "right";
  ctx.fillStyle = rgba(palette.secondary, 0.9);
  ctx.fillText(`${gbPerSec} GB/S`, w - padX, h - 3);
  ctx.textAlign = "left";
};

/* ==========================================================================
   04 // Learn Linear Algebra (2D Linear Transformation & Determinant)
   ========================================================================== */
const drawLinalg = (ctx, w, h, _state, palette, item) => {
  const t = item.time;
  drawBackdrop(ctx, w, h, palette);

  const cx = w * 0.52;
  const cy = h * 0.5;
  const unit = Math.min(w, h) * 0.22;

  // Smoothly varying 2x2 transformation matrix A = [a b; c d]
  const angle = Math.sin(t * 0.48) * 0.42;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const shearX = Math.sin(t * 0.67 + 0.5) * 0.65;
  const shearY = Math.cos(t * 0.53) * 0.22;
  const scaleX = 1.02 + Math.sin(t * 0.81) * 0.2;
  const scaleY = 0.96 + Math.cos(t * 0.61) * 0.16;

  // Hover skews space smoothly toward pointer position
  const hShearX = (item.px - 0.5) * 1.6 * item.hoverMix;
  const hShearY = (item.py - 0.5) * 1.1 * item.hoverMix;

  // Combine rotation * shear * scale (y-axis visually upward)
  const m00 = scaleX;
  const m01 = shearX + hShearX;
  const m10 = shearY - hShearY;
  const m11 = scaleY;

  const a = cosA * m00 - sinA * m10;
  const b = cosA * m01 - sinA * m11;
  const c = sinA * m00 + cosA * m10;
  const d = sinA * m01 + cosA * m11;
  const det = a * d - b * c;

  const toScreen = (x, y) => ({
    x: cx + x * unit,
    y: cy - y * unit,
  });

  const applyA = (x, y) => toScreen(a * x + b * y, c * x + d * y);

  // Faint static reference grid
  ctx.strokeStyle = rgba(palette.muted, 0.11);
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  for (let i = -5; i <= 5; i += 1) {
    const p1 = toScreen(i, -4);
    const p2 = toScreen(i, 4);
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);

    const p3 = toScreen(-5, i);
    const p4 = toScreen(5, i);
    ctx.moveTo(p3.x, p3.y);
    ctx.lineTo(p4.x, p4.y);
  }
  ctx.stroke();

  // Transformed coordinate grid
  const gridRange = 5;
  ctx.lineWidth = 0.85;
  for (let i = -gridRange; i <= gridRange; i += 1) {
    const isAxis = i === 0;
    const p1 = applyA(i, -gridRange);
    const p2 = applyA(i, gridRange);
    ctx.strokeStyle = isAxis ? rgba(palette.primary, 0.35) : rgba(palette.primary, 0.16);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    const p3 = applyA(-gridRange, i);
    const p4 = applyA(gridRange, i);
    ctx.strokeStyle = isAxis ? rgba(palette.secondary, 0.35) : rgba(palette.secondary, 0.14);
    ctx.beginPath();
    ctx.moveTo(p3.x, p3.y);
    ctx.lineTo(p4.x, p4.y);
    ctx.stroke();
  }

  // Transformed unit circle -> ellipse (visualizes distortion/eigen-directions)
  ctx.beginPath();
  const segs = 40;
  for (let i = 0; i <= segs; i += 1) {
    const ang = (i / segs) * TAU;
    const p = applyA(Math.cos(ang), Math.sin(ang));
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.strokeStyle = rgba(palette.text, 0.24);
  ctx.lineWidth = 1;
  ctx.stroke();

  // Shaded unit determinant parallelogram
  const o = applyA(0, 0);
  const iHat = applyA(1, 0);
  const jHat = applyA(0, 1);
  const ij = applyA(1, 1);

  const paraColor = det >= 0 ? palette.primary : palette.secondary;
  ctx.beginPath();
  ctx.moveTo(o.x, o.y);
  ctx.lineTo(iHat.x, iHat.y);
  ctx.lineTo(ij.x, ij.y);
  ctx.lineTo(jHat.x, jHat.y);
  ctx.closePath();
  ctx.fillStyle = rgba(paraColor, 0.22);
  ctx.fill();
  ctx.strokeStyle = rgba(paraColor, 0.55);
  ctx.lineWidth = 1;
  ctx.stroke();

  // Draw glowing basis vector helper
  const drawArrow = (from, to, color, label) => {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const ang = Math.atan2(dy, dx);
    const len = Math.hypot(dx, dy);
    if (len < 3) return;

    ctx.save();
    ctx.strokeStyle = rgba(color, 0.96);
    ctx.fillStyle = rgba(color, 0.96);
    ctx.lineWidth = 2.1;
    ctx.shadowColor = rgba(color, 0.55);
    ctx.shadowBlur = 7;

    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();

    const head = 6.5;
    ctx.beginPath();
    ctx.moveTo(to.x, to.y);
    ctx.lineTo(to.x - head * Math.cos(ang - 0.45), to.y - head * Math.sin(ang - 0.45));
    ctx.lineTo(to.x - head * Math.cos(ang + 0.45), to.y - head * Math.sin(ang + 0.45));
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.font = `700 10px ${MONO_FONT}`;
    ctx.textBaseline = "middle";
    ctx.fillStyle = rgba(color, 0.95);
    const lx = clamp(to.x + Math.cos(ang) * 9, 8, w - 12);
    const ly = clamp(to.y + Math.sin(ang) * 9, 10, h - 18);
    ctx.fillText(label, lx, ly);
  };

  drawArrow(o, iHat, palette.primary, "î");
  drawArrow(o, jHat, palette.secondary, "ĵ");

  // Origin node
  ctx.fillStyle = rgba(palette.text, 0.95);
  ctx.beginPath();
  ctx.arc(o.x, o.y, 2.4, 0, TAU);
  ctx.fill();

  // Telemetry readout
  ctx.font = `600 9.5px ${MONO_FONT}`;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = rgba(paraColor, 0.95);
  ctx.fillText(`det(A) = ${det.toFixed(2)}`, 10, h - 8);

  ctx.textAlign = "right";
  ctx.fillStyle = rgba(palette.muted, 0.78);
  ctx.fillText(`[${a.toFixed(1)} ${b.toFixed(1)}; ${c.toFixed(1)} ${d.toFixed(1)}]`, w - 10, h - 8);
  ctx.textAlign = "left";
};

/* ==========================================================================
   05 // Tech Internships (Scraper Radar & Requirement-Tag Telemetry Feed)
   ========================================================================== */
const createInternshipsState = () => {
  const nodes = Array.from({ length: 10 }, (_, i) => ({
    angle: (i / 10) * TAU + seeded(i * 11) * 0.45,
    dist: 0.34 + seeded(i * 29 + 5) * 0.56,
    label: ["SWE", "CUDA", "C++", "SYS", "ML", "SWE", "C++", "ML", "SYS", "CUDA"][i],
    priority: i % 3 === 0,
  }));
  const tags = [
    { tag: "SWE", delta: "+14", pri: true },
    { tag: "CUDA", delta: "+03", pri: false },
    { tag: "C++", delta: "+08", pri: true },
    { tag: "SYS", delta: "+05", pri: false },
    { tag: "ML", delta: "+11", pri: true },
    { tag: "15m POLL", delta: "OK", pri: false },
  ];
  return { nodes, tags };
};

const drawInternships = (ctx, w, h, state, palette, item) => {
  const t = item.time;
  drawBackdrop(ctx, w, h, palette);

  const radius = Math.min(h * 0.41, w * 0.23);
  const cx = Math.max(radius + 18, w * 0.29);
  const cy = h * 0.5;
  const sweepAngle = (t * 1.15) % TAU;

  // Radar rings
  ctx.strokeStyle = rgba(palette.muted, 0.22);
  ctx.lineWidth = 0.9;
  for (let r = 1; r <= 3; r += 1) {
    ctx.beginPath();
    ctx.arc(cx, cy, (radius * r) / 3, 0, TAU);
    ctx.stroke();
  }

  // Radar crosshairs
  ctx.strokeStyle = rgba(palette.muted, 0.14);
  ctx.beginPath();
  ctx.moveTo(cx - radius - 4, cy);
  ctx.lineTo(cx + radius + 4, cy);
  ctx.moveTo(cx, cy - radius - 4);
  ctx.lineTo(cx, cy + radius + 4);
  ctx.stroke();

  // Sweep beam cone
  const coneSpan = 0.85;
  const coneSteps = 10;
  for (let s = 0; s < coneSteps; s += 1) {
    const u0 = s / coneSteps;
    const u1 = (s + 1) / coneSteps;
    const a0 = sweepAngle - coneSpan * (1 - u0);
    const a1 = sweepAngle - coneSpan * (1 - u1);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, a0, a1);
    ctx.closePath();
    ctx.fillStyle = rgba(palette.primary, u1 * u1 * 0.24);
    ctx.fill();
  }

  // Leading sweep line
  ctx.strokeStyle = rgba(palette.primary, 0.92);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(sweepAngle) * radius, cy + Math.sin(sweepAngle) * radius);
  ctx.stroke();

  // Find closest node to cursor on hover
  let hoverNode = null;
  if (item.hoverMix > 0.08) {
    const hx = item.px * w;
    const hy = item.py * h;
    let bestD = 30;
    for (const node of state.nodes) {
      const nx = cx + Math.cos(node.angle) * radius * node.dist;
      const ny = cy + Math.sin(node.angle) * radius * node.dist;
      const d = Math.hypot(nx - hx, ny - hy);
      if (d < bestD) {
        bestD = d;
        hoverNode = node;
      }
    }
  }

  // Ingestion nodes connected to central hub
  for (let i = 0; i < state.nodes.length; i += 1) {
    const node = state.nodes[i];
    const nx = cx + Math.cos(node.angle) * radius * node.dist;
    const ny = cy + Math.sin(node.angle) * radius * node.dist;

    // Angular lag behind sweep beam in [0, TAU)
    let diff = sweepAngle - node.angle;
    diff = ((diff % TAU) + TAU) % TAU;
    const ping = diff < 1.8 ? 1 - diff / 1.8 : 0;
    const isHover = hoverNode === node;
    const color = node.priority ? palette.primary : palette.secondary;

    // Spoke to central aggregator hub
    ctx.strokeStyle = rgba(color, 0.1 + ping * 0.34 + (isHover ? 0.35 : 0));
    ctx.lineWidth = isHover ? 1.2 : 0.75;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(nx, ny);
    ctx.stroke();

    // Packet traveling from node to hub after sweep hits
    if (ping > 0.12 && ping < 0.92) {
      const travel = 1 - ping;
      const px = lerp(nx, cx, travel);
      const py = lerp(ny, cy, travel);
      ctx.fillStyle = rgba(color, ping * 0.95);
      ctx.beginPath();
      ctx.arc(px, py, 1.5, 0, TAU);
      ctx.fill();
    }

    // Ping ring
    if (ping > 0.25) {
      const ringR = 2.5 + (1 - ping) * 10;
      ctx.strokeStyle = rgba(color, ping * 0.65);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(nx, ny, ringR, 0, TAU);
      ctx.stroke();
    }

    if (isHover) {
      ctx.strokeStyle = rgba(palette.text, 0.85);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(nx, ny, 7.5, 0, TAU);
      ctx.stroke();
    }

    ctx.fillStyle = rgba(color, 0.45 + ping * 0.55);
    ctx.beginPath();
    ctx.arc(nx, ny, isHover ? 3 : 2.1, 0, TAU);
    ctx.fill();
  }

  // Central hub
  ctx.fillStyle = rgba(palette.primary, 0.25);
  ctx.beginPath();
  ctx.arc(cx, cy, 6.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = rgba(palette.primary, 1);
  ctx.beginPath();
  ctx.arc(cx, cy, 2.8, 0, TAU);
  ctx.fill();

  // Right-side rolling requirement-tag telemetry feed
  const feedX = cx + radius + Math.max(16, w * 0.055);
  const feedW = w - feedX - 10;

  if (feedW > 74) {
    // Connector divider line
    ctx.strokeStyle = rgba(palette.muted, 0.16);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(feedX - 8, 18);
    ctx.lineTo(feedX - 8, h - 18);
    ctx.stroke();

    const rowCount = state.tags.length;
    const rowH = 17.5;
    const feedTop = 18;
    const feedBottom = feedTop + rowCount * rowH;

    // Header label
    ctx.font = `700 8.5px ${MONO_FONT}`;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = rgba(palette.muted, 0.72);
    ctx.fillText("REQ // TELEMETRY", feedX, feedTop - 4);

    ctx.save();
    ctx.beginPath();
    ctx.rect(feedX - 2, feedTop, feedW + 4, feedBottom - feedTop);
    ctx.clip();

    const scrollPx = (t * 14) % (rowCount * rowH);
    const totalH = rowCount * rowH;

    for (let i = 0; i < rowCount; i += 1) {
      const entry = state.tags[i];
      let ry = feedTop + ((i * rowH - scrollPx + totalH) % totalH);
      // Draw wrapped seamlessly across top and bottom clip bounds
      for (const offset of [-totalH, 0]) {
        const y = ry + offset;
        if (y + rowH < feedTop || y > feedBottom) continue;

        const normPos = clamp((y + rowH * 0.5 - feedTop) / (feedBottom - feedTop), 0, 1);
        const fade = smoothstep(0, 0.18, normPos) * (1 - smoothstep(0.82, 1, normPos));
        const tagColor = entry.pri ? palette.primary : palette.secondary;
        const barW = clamp(feedW - 34, 18, 90);
        const fillRatio = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.4 + i * 1.9));

        ctx.fillStyle = rgba(palette.text, 0.045 * fade);
        ctx.fillRect(feedX, y + 2, feedW, rowH - 4);

        // Status indicator dot
        ctx.fillStyle = rgba(tagColor, 0.9 * fade);
        ctx.fillRect(feedX + 3, y + 5, 2.5, rowH - 10);

        // Tag label
        ctx.font = `700 8.5px ${MONO_FONT}`;
        ctx.textBaseline = "middle";
        ctx.fillStyle = rgba(entry.pri ? palette.text : palette.secondary, 0.92 * fade);
        ctx.fillText(entry.tag, feedX + 9, y + rowH * 0.5 + 0.5);

        // Micro activity bar (only if space permits without crowding "15m POLL")
        if (feedW > 118) {
          const bx = feedX + 56;
          const bSpan = feedW - 88;
          ctx.fillStyle = rgba(palette.muted, 0.15 * fade);
          ctx.fillRect(bx, y + rowH * 0.5 - 1.5, bSpan, 3);
          ctx.fillStyle = rgba(tagColor, 0.65 * fade);
          ctx.fillRect(bx, y + rowH * 0.5 - 1.5, Math.max(4, Math.min(barW, bSpan * fillRatio)), 3);
        }

        // Right delta readout
        ctx.textAlign = "right";
        ctx.font = `600 8.5px ${MONO_FONT}`;
        ctx.fillStyle = rgba(entry.pri ? palette.primary : palette.muted, 0.85 * fade);
        ctx.fillText(entry.delta, feedX + feedW - 4, y + rowH * 0.5 + 0.5);
        ctx.textAlign = "left";
      }
    }

    ctx.restore();
  }

  // Bottom readout
  ctx.font = `600 9px ${MONO_FONT}`;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = rgba(palette.text, 0.78);
  ctx.fillText("15m POLL // LIVE", 10, h - 7);
};

/* ==========================================================================
   Registry & Shared Loop Engine
   ========================================================================== */
const VISUALIZERS = {
  backprop: { create: createBackpropState, draw: drawBackprop, hoverBoost: 1.4 },
  raytracing: { create: () => null, draw: drawRaytracing, hoverBoost: 0.45 },
  "1brc": { create: create1brcState, draw: draw1brc, hoverBoost: 1.9 },
  linalg: { create: () => null, draw: drawLinalg, hoverBoost: 0.35 },
  internships: { create: createInternshipsState, draw: drawInternships, hoverBoost: 0.85 },
};

export const attachProjectVisuals = (container) => {
  if (!container) {
    return { refreshColors: () => {}, destroy: () => {} };
  }

  const canvases = Array.from(container.querySelectorAll("[data-viz-type]")).filter(
    (el) => el instanceof HTMLCanvasElement && VISUALIZERS[el.dataset.vizType]
  );

  if (!canvases.length) {
    return { refreshColors: () => {}, destroy: () => {} };
  }

  let palette = readPalette();
  const motionQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
  let reducedMotion = motionQuery ? motionQuery.matches : false;

  const cleanups = [];
  const items = canvases.map((canvas) => {
    const type = canvas.dataset.vizType;
    const spec = VISUALIZERS[type];
    const ctx = canvas.getContext("2d");
    const target = canvas.closest(".project-viz-wrap") || canvas;

    const item = {
      canvas,
      ctx,
      target,
      type,
      spec,
      state: spec.create(),
      width: 0,
      height: 0,
      dpr: 1,
      visible: !("IntersectionObserver" in window),
      hover: false,
      hoverMix: 0,
      px: 0.5,
      py: 0.5,
      targetPx: 0.5,
      targetPy: 0.5,
      // Give static frames a rich, interesting phase
      time: type === "backprop" ? 0.65 : type === "linalg" ? 1.15 : type === "internships" ? 0.8 : 0.4,
    };

    const onPointerEnter = (event) => {
      item.hover = true;
      const rect = item.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        item.targetPx = clamp((event.clientX - rect.left) / rect.width, 0, 1);
        item.targetPy = clamp((event.clientY - rect.top) / rect.height, 0, 1);
      }
    };

    const onPointerMove = (event) => {
      const rect = item.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        item.targetPx = clamp((event.clientX - rect.left) / rect.width, 0, 1);
        item.targetPy = clamp((event.clientY - rect.top) / rect.height, 0, 1);
      }
    };

    const onPointerLeave = () => {
      item.hover = false;
      item.targetPx = 0.5;
      item.targetPy = 0.5;
    };

    target.addEventListener("pointerenter", onPointerEnter, { passive: true });
    target.addEventListener("pointermove", onPointerMove, { passive: true });
    target.addEventListener("pointerleave", onPointerLeave, { passive: true });

    cleanups.push(() => {
      target.removeEventListener("pointerenter", onPointerEnter);
      target.removeEventListener("pointermove", onPointerMove);
      target.removeEventListener("pointerleave", onPointerLeave);
    });

    return item;
  });

  const itemByCanvas = new Map(items.map((item) => [item.canvas, item]));

  const drawItem = (item) => {
    if (!item.ctx || item.width <= 0 || item.height <= 0) return;
    item.ctx.setTransform(item.dpr, 0, 0, item.dpr, 0, 0);
    item.spec.draw(item.ctx, item.width, item.height, item.state, palette, item);
  };

  const sizeItem = (item) => {
    const rect = item.canvas.getBoundingClientRect();
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (w <= 0 || h <= 0) return false;
    if (w === item.width && h === item.height && dpr === item.dpr) return false;

    item.width = w;
    item.height = h;
    item.dpr = dpr;
    item.canvas.width = Math.round(w * dpr);
    item.canvas.height = Math.round(h * dpr);
    drawItem(item);
    return true;
  };

  let rafId = null;
  let lastTs = 0;
  let destroyed = false;

  const hasVisibleItem = () => items.some((item) => item.visible);

  const stopLoop = () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastTs = 0;
  };

  const tick = (now) => {
    if (destroyed || reducedMotion || document.hidden || !hasVisibleItem()) {
      rafId = null;
      lastTs = 0;
      return;
    }

    const dt = lastTs ? Math.min((now - lastTs) / 1000, 0.05) : 1 / 60;
    lastTs = now;

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!item.visible) continue;
      if (item.width <= 0 || item.height <= 0) sizeItem(item);
      if (item.width <= 0 || item.height <= 0) continue;

      const hoverTarget = item.hover ? 1 : 0;
      const hoverEase = 1 - Math.exp(-dt * 8.5);
      const posEase = 1 - Math.exp(-dt * 11);

      item.hoverMix += (hoverTarget - item.hoverMix) * hoverEase;
      item.px += (item.targetPx - item.px) * posEase;
      item.py += (item.targetPy - item.py) * posEase;
      item.time += dt * (1 + item.hoverMix * item.spec.hoverBoost);

      drawItem(item);
    }

    rafId = window.requestAnimationFrame(tick);
  };

  const ensureLoop = () => {
    if (destroyed || reducedMotion || document.hidden || rafId !== null) return;
    if (!hasVisibleItem()) return;
    rafId = window.requestAnimationFrame(tick);
  };

  // Initial sizing & crisp initial frame for every canvas
  items.forEach((item) => {
    sizeItem(item);
  });

  // Visibility observer (only animate visible cards)
  let intersectionObserver = null;
  if ("IntersectionObserver" in window) {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const item = itemByCanvas.get(entry.target);
          if (!item) continue;
          item.visible = entry.isIntersecting;
          if (item.visible) {
            sizeItem(item);
            drawItem(item);
          }
        }
        if (hasVisibleItem()) {
          ensureLoop();
        } else {
          stopLoop();
        }
      },
      { threshold: 0.05, rootMargin: "40px 0px" }
    );
    items.forEach((item) => intersectionObserver.observe(item.canvas));
  } else {
    ensureLoop();
  }

  // Resize observer
  let resizeObserver = null;
  if ("ResizeObserver" in window) {
    resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const item = itemByCanvas.get(entry.target);
        if (item) {
          sizeItem(item);
        }
      }
    });
    items.forEach((item) => resizeObserver.observe(item.canvas));
  }

  const onWindowResize = () => {
    items.forEach((item) => {
      sizeItem(item);
      if (reducedMotion) drawItem(item);
    });
  };
  window.addEventListener("resize", onWindowResize, { passive: true });

  const onVisibilityChange = () => {
    if (document.hidden) {
      stopLoop();
    } else {
      ensureLoop();
    }
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  const onMotionChange = (event) => {
    reducedMotion = event.matches;
    if (reducedMotion) {
      stopLoop();
      items.forEach((item) => drawItem(item));
    } else {
      ensureLoop();
    }
  };

  if (motionQuery) {
    if (typeof motionQuery.addEventListener === "function") {
      motionQuery.addEventListener("change", onMotionChange);
    } else if (typeof motionQuery.addListener === "function") {
      motionQuery.addListener(onMotionChange);
    }
  }

  const refreshColors = () => {
    if (destroyed) return;
    palette = readPalette();
    items.forEach((item) => drawItem(item));
  };

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    stopLoop();
    if (intersectionObserver) intersectionObserver.disconnect();
    if (resizeObserver) resizeObserver.disconnect();
    window.removeEventListener("resize", onWindowResize);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    if (motionQuery) {
      if (typeof motionQuery.removeEventListener === "function") {
        motionQuery.removeEventListener("change", onMotionChange);
      } else if (typeof motionQuery.removeListener === "function") {
        motionQuery.removeListener(onMotionChange);
      }
    }
    cleanups.forEach((fn) => fn());
    itemByCanvas.clear();
  };

  return { refreshColors, destroy };
};
