in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uPointer;
uniform vec2 uPointerVel;
uniform float uScroll;
uniform float uScrollVel;
uniform float uReducedMotion;

const vec3 COL_YELLOW = vec3(0.988, 0.933, 0.035);  // #fcee09
const vec3 COL_CRIMSON = vec3(1.000, 0.000, 0.235); // #ff003c
const vec3 COL_CYAN = vec3(0.080, 0.860, 0.960);

struct LayerSample {
  vec3 color;
  float alpha;
};

LayerSample sampleCityLayer(
  vec2 uv,
  float aspect,
  float horizonY,
  float density,
  float maxHeight,
  float seed,
  float time,
  float distFog,
  float signChance,
  float beaconChance,
  float frameBias
) {
  LayerSample res;
  res.color = vec3(0.0);
  res.alpha = 0.0;

  float x = uv.x * aspect;
  float sx = x * density + seed * 13.7;
  float id = floor(sx);
  float fx = fract(sx);

  float hRand = hash11(id + seed * 41.3);
  float wRand = hash11(id * 1.7 + seed * 19.1);
  float typeRand = hash11(id * 2.3 + seed * 7.9);

  // Subtle valley on the left-center so hero typography stays uncluttered & legible
  float centerScreenX = (uv.x - 0.30);
  float valley = 1.0 - 0.38 * exp(-centerScreenX * centerScreenX * 14.0) * frameBias;
  float bWidth = mix(0.62, 0.96, wRand);
  float gap = (1.0 - bWidth) * 0.5;
  if (fx < gap || fx > 1.0 - gap) {
    return res;
  }

  float bx = (fx - gap) / max(bWidth, 1e-4);
  float bHeight = mix(0.10, maxHeight, pow(max(hRand, 0.0), 1.35)) * valley;

  // Stepped arcology crown profile
  float tier1 = 0.0;
  float tier2 = 0.0;
  if (typeRand > 0.36) {
    tier1 = bHeight * mix(0.10, 0.24, hash11(id * 3.1 + seed));
    if (bx < 0.16 || bx > 0.84) {
      bHeight -= tier1;
    }
  }
  if (typeRand > 0.68) {
    tier2 = bHeight * mix(0.12, 0.22, hash11(id * 4.7 + seed));
    if (bx < 0.30 || bx > 0.70) {
      bHeight -= tier2;
    }
  }
  // Slanted brutalist wedge top
  if (typeRand < 0.20) {
    float slantDir = hash11(id * 5.9 + seed) > 0.5 ? 1.0 : -1.0;
    float slantSlope = mix(0.03, 0.09, hash11(id * 6.3 + seed));
    bHeight += (bx - 0.5) * slantDir * slantSlope;
  }

  float yAbove = uv.y - horizonY;
  if (yAbove < 0.0) {
    return res;
  }

  // Rooftop antenna + pulsing red aviation beacon
  float antX = mix(0.32, 0.68, hash11(id * 8.1 + seed));
  float antH = mix(0.025, 0.085, hash11(id * 9.3 + seed));
  float antDist = abs(bx - antX);
  float topY = bHeight;

  if (yAbove > topY && yAbove < topY + antH && beaconChance > 0.05) {
    float hasAnt = step(1.0 - beaconChance, hash11(id * 11.7 + seed));
    if (hasAnt > 0.5) {
      float pxAnt = 0.028 * density * 0.08;
      if (antDist < max(pxAnt, 0.012)) {
        res.color = mix(vec3(0.03, 0.03, 0.05), vec3(0.22, 0.08, 0.10), distFog);
        res.alpha = 0.85;
      }
      vec2 bp = vec2((bx - antX) * 0.45, (yAbove - (topY + antH)) * 3.8);
      float dBeacon = length(bp);
      float pulse = 0.35 + 0.65 * pow(max(0.5 + 0.5 * sin(time * 2.4 + id * 3.7), 0.0), 4.0);
      float glow = exp(-dBeacon * 22.0) * pulse;
      res.color += COL_CRIMSON * glow * mix(1.8, 0.8, distFog);
      res.alpha = max(res.alpha, clamp(glow * 0.8, 0.0, 1.0));
      return res;
    }
  }

  if (yAbove > bHeight) {
    return res;
  }

  // Solid megastructure silhouette
  float shade = mix(0.018, 0.055, distFog);
  vec3 wallBase = mix(vec3(shade, shade * 1.05, shade * 1.45), vec3(0.11, 0.045, 0.068), distFog * 0.8);
  // Subtle vertical structural rib shading
  float rib = 0.82 + 0.18 * sin(bx * PI * mix(4.0, 10.0, hash11(id * 12.1 + seed)));
  vec3 col = wallBase * rib;

  // Rim highlight facing right-upper searchlight zone
  float rightEdge = smoothstep(0.88, 1.0, bx);
  float leftEdge = 1.0 - smoothstep(0.0, 0.12, bx);
  float topEdge = smoothstep(bHeight - 0.008, bHeight, yAbove);
  col += COL_YELLOW * rightEdge * (0.04 + 0.10 * (1.0 - distFog));
  col += COL_CRIMSON * (leftEdge * 0.05 + topEdge * 0.08) * (0.55 + 0.45 * (1.0 - distFog));

  // Micro-window grid
  float cols = mix(10.0, 22.0, hash11(id * 14.3 + seed));
  float rows = mix(42.0, 88.0, hash11(id * 15.9 + seed));
  vec2 wUv = vec2(bx * cols, yAbove * rows);
  vec2 wId = floor(wUv);
  vec2 wF = fract(wUv);

  float winMask = smoothstep(0.16, 0.24, wF.x) * (1.0 - smoothstep(0.76, 0.84, wF.x));
  winMask *= smoothstep(0.24, 0.34, wF.y) * (1.0 - smoothstep(0.68, 0.78, wF.y));
  // Margin from building edges & base
  winMask *= step(0.08, bx) * step(bx, 0.92) * step(0.015, yAbove) * step(yAbove, bHeight - 0.012);

  float rowBand = step(0.22, hash11(wId.y * 1.9 + id * 3.3 + seed));
  float cellOn = step(0.66, hash12(wId + vec2(id * 17.0, seed * 23.0)));
  // Gentle rare power flicker
  float flick = 0.88 + 0.12 * sin(time * (1.2 + hash12(wId) * 3.0) + wId.x * 7.1 + wId.y);
  float winTint = hash12(wId * 2.1 + vec2(seed, id));
  vec3 winCol = mix(vec3(1.0, 0.78, 0.42), COL_YELLOW, smoothstep(0.3, 0.7, winTint));
  if (winTint > 0.83) {
    winCol = COL_CYAN * 0.85;
  } else if (winTint < 0.12) {
    winCol = COL_CRIMSON * 0.95;
  }
  float winBrightness = mix(0.68, 0.26, distFog);
  // Darken windows softly behind left-center hero text block
  float heroQuiet = 1.0 - 0.55 * exp(-pow((uv.x - 0.24) * 3.2, 2.0) - pow((uv.y - 0.56) * 2.6, 2.0));
  col += winCol * winMask * rowBand * cellOn * flick * winBrightness * heroQuiet;

  // Vertical glowing neon sign strip
  if (hash11(id * 19.7 + seed * 5.3) < signChance && bHeight > 0.18) {
    float signSide = hash11(id * 21.1 + seed) > 0.5 ? 0.14 : 0.86;
    float signTop = bHeight * mix(0.68, 0.92, hash11(id * 22.3 + seed));
    float signBot = bHeight * mix(0.18, 0.48, hash11(id * 23.9 + seed));
    if (yAbove > signBot && yAbove < signTop) {
      float dxSign = abs(bx - signSide);
      float bar = 1.0 - smoothstep(0.012, 0.055, dxSign);
      float halo = exp(-dxSign * 14.0);
      // Segmented glyph cadence inside the neon strip
      float seg = smoothstep(0.15, 0.35, fract((yAbove - signBot) * 36.0)) *
                  step(0.28, hash11(floor((yAbove - signBot) * 36.0) + id * 9.0));
      float isYellow = step(0.42, hash11(id * 27.3 + seed));
      vec3 sCol = mix(COL_CRIMSON, COL_YELLOW, isYellow);
      float sPulse = 0.82 + 0.18 * sin(time * 3.2 + id * 6.0);
      col += sCol * (bar * (0.45 + 0.95 * seg) + halo * 0.22) * sPulse * mix(1.0, 0.45, distFog) * (0.55 + 0.45 * heroQuiet);
    }
  }

  // Atmospheric distance haze blending toward smoggy horizon
  vec3 smogTint = mix(vec3(0.09, 0.04, 0.07), vec3(0.20, 0.06, 0.08), exp(-yAbove * 5.5));
  col = mix(col, smogTint, distFog * 0.58);

  res.color = col;
  res.alpha = 1.0;
  return res;
}

vec3 sampleSkyAndCity(vec2 uv, float aspect, float horizonY, float time, vec2 ptrShift) {
  float yAbove = max(uv.y - horizonY, 0.0);
  // Moody bruised indigo-carbon zenith to warm crimson/amber smog band
  vec3 zenith = vec3(0.012, 0.014, 0.032);
  vec3 midSky = vec3(0.042, 0.024, 0.052);
  vec3 smogLow = vec3(0.165, 0.042, 0.064);

  vec3 col = mix(smogLow, midSky, smoothstep(0.0, 0.26, yAbove));
  col = mix(col, zenith, smoothstep(0.20, 0.78, yAbove));

  // Layered drifting FBM smog clouds
  vec2 smogUv = vec2(uv.x * aspect * 1.4 + time * 0.018 + ptrShift.x * 0.12, yAbove * 2.4 - time * 0.008);
  float cloud1 = fbm(smogUv);
  float cloud2 = fbm(smogUv * 2.1 + vec2(4.2, -1.7) - vec2(time * 0.026, 0.0));
  float smogDensity = (cloud1 * 0.65 + cloud2 * 0.35) * exp(-yAbove * 2.6);
  col += mix(vec3(0.14, 0.02, 0.05), vec3(0.22, 0.14, 0.02), smoothstep(0.35, 0.85, uv.x)) * smogDensity * 0.62;

  // Volumetric diagonal searchlight shafts slicing through the smog (mostly right/center-right)
  vec2 beamUv = vec2((uv.x - 0.5) * aspect, uv.y - horizonY);
  // Beam 1: Acid yellow sweeping from lower right-center
  float b1Angle = -0.34 + sin(time * 0.32) * 0.14;
  vec2 b1p = rot2D(b1Angle) * (beamUv - vec2(0.36 * aspect, -0.06));
  float b1Width = mix(0.025, 0.16, clamp(b1p.y * 1.2, 0.0, 1.0));
  float b1 = exp(-pow(b1p.x / max(b1Width, 1e-4), 2.0)) * smoothstep(-0.04, 0.12, b1p.y) * exp(-b1p.y * 1.45);
  col += COL_YELLOW * b1 * (0.14 + 0.18 * cloud1);

  // Beam 2: Crimson sweeping counter-diagonal
  float b2Angle = 0.28 + cos(time * 0.27 + 1.1) * 0.12;
  vec2 b2p = rot2D(b2Angle) * (beamUv - vec2(0.12 * aspect, -0.04));
  float b2Width = mix(0.022, 0.14, clamp(b2p.y * 1.3, 0.0, 1.0));
  float b2 = exp(-pow(b2p.x / max(b2Width, 1e-4), 2.0)) * smoothstep(-0.04, 0.10, b2p.y) * exp(-b2p.y * 1.65);
  col += COL_CRIMSON * b2 * (0.16 + 0.20 * cloud2);

  // Beam 3: Faint distant left-back yellow rim shaft
  float b3Angle = -0.48 + sin(time * 0.21 + 2.4) * 0.08;
  vec2 b3p = rot2D(b3Angle) * (beamUv - vec2(-0.18 * aspect, -0.08));
  float b3Width = mix(0.03, 0.18, clamp(b3p.y * 1.1, 0.0, 1.0));
  float b3 = exp(-pow(b3p.x / max(b3Width, 1e-4), 2.0)) * smoothstep(-0.05, 0.18, b3p.y) * exp(-b3p.y * 2.1);
  col += COL_YELLOW * b3 * (0.055 + 0.08 * cloud1);

  // Layer 0: Distant towering arcology silhouettes
  vec2 uvL0 = vec2(uv.x + ptrShift.x * 0.025, uv.y + ptrShift.y * 0.010);
  LayerSample l0 = sampleCityLayer(uvL0, aspect, horizonY, 4.8, 0.52, 1.0, time, 0.80, 0.25, 0.30, 0.55);
  col = mix(col, l0.color, l0.alpha);

  // Mid-smog atmospheric separation sheet
  float midMist = exp(-yAbove * 6.5) * (0.28 + 0.18 * cloud2);
  col = mix(col, vec3(0.14, 0.035, 0.058), midMist);

  // Layer 1: Dense midground megastructures
  vec2 uvL1 = vec2(uv.x + ptrShift.x * 0.055, uv.y + ptrShift.y * 0.018);
  LayerSample l1 = sampleCityLayer(uvL1, aspect, horizonY, 6.2, 0.44, 3.7, time, 0.44, 0.42, 0.52, 0.85);
  col = mix(col, l1.color, l1.alpha);

  // Layer 2: Foreground framing towers (taller on far-right & outer-left edge)
  vec2 uvL2 = vec2(uv.x + ptrShift.x * 0.105, uv.y + ptrShift.y * 0.030);
  LayerSample l2 = sampleCityLayer(uvL2, aspect, horizonY, 4.0, 0.36, 7.2, time, 0.10, 0.55, 0.60, 1.0);
  col = mix(col, l2.color, l2.alpha);

  return col;
}

vec3 drawKiroshiReticle(vec2 uv, float aspect, vec2 ptr, vec2 vel, float time) {
  vec2 p = (uv - ptr) * vec2(aspect, 1.0);
  float r = length(p);
  float ang = atan(p.y, p.x);

  float velBoost = clamp(length(vel) * 3.5, 0.0, 1.0);
  float px = 1.6 / max(uResolution.y, 1.0);

  vec3 hud = vec3(0.0);

  // Outer rotating segmented arc ring
  float rOuter = 0.068 + velBoost * 0.009;
  float segOuter = smoothstep(0.18, 0.32, abs(sin((ang + time * 0.42) * 3.0)));
  float ringOuter = (1.0 - smoothstep(0.0, px * 1.4, abs(r - rOuter))) * segOuter;
  hud += COL_YELLOW * ringOuter * 0.34;

  // Inner counter-rotating precision ring
  float rInner = 0.044;
  float segInner = smoothstep(0.45, 0.58, cos((ang - time * 0.68) * 4.0));
  float ringInner = (1.0 - smoothstep(0.0, px * 1.2, abs(r - rInner))) * segInner;
  hud += COL_CRIMSON * ringInner * 0.42;

  // Rotating micro compass ticks outside outer ring
  float tickBand = 1.0 - smoothstep(0.0, px * 1.1, abs(r - (rOuter + 0.011)));
  float tickPattern = step(0.86, cos((ang + time * 0.15) * 24.0));
  hud += COL_YELLOW * tickBand * tickPattern * 0.22;

  // 4 cardinal hairline brackets
  vec2 ap = abs(p);
  float crossLine = 1.0 - smoothstep(0.0, px * 1.1, min(ap.x, ap.y));
  float crossGap = step(0.018, r) * (1.0 - step(0.056, r));
  hud += COL_YELLOW * crossLine * crossGap * 0.30;

  // Tiny center diamond lock
  float diamond = abs(p.x) + abs(p.y);
  hud += COL_CRIMSON * (1.0 - smoothstep(0.0, px * 1.1, abs(diamond - 0.008))) * 0.48;
  hud += COL_YELLOW * (1.0 - smoothstep(0.0005, 0.0028, r)) * 0.55;

  // Faint radial lock halo
  hud += COL_YELLOW * exp(-r * 34.0) * (0.045 + velBoost * 0.04);

  return hud;
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  float anim = 1.0 - uReducedMotion;
  float time = uTime * anim;
  vec2 ptrShift = (uPointer - 0.5) * 2.0;

  float horizonY = 0.33 + ptrShift.y * 0.018 + (uScroll - 0.5) * 0.02;

  vec3 col;
  if (uv.y >= horizonY) {
    col = sampleSkyAndCity(uv, aspect, horizonY, time, ptrShift);
  } else {
    // Reflective perspective cyber-grid floor
    float depthRaw = max(horizonY - uv.y, 0.0025);
    float perspZ = 0.14 / depthRaw;
    float perspX = (uv.x - 0.5 + ptrShift.x * 0.08) * aspect * perspZ * 1.15;

    // Wet mirrored skyline reflection with ripple distortion
    float ripple = sin(perspZ * 12.0 - time * 2.8) * 0.003 + (noise2D(vec2(perspX * 3.0, perspZ * 5.0 - time)) - 0.5) * 0.006;
    vec2 reflUv = vec2(clamp(uv.x + ripple, 0.002, 0.998), clamp(horizonY + (horizonY - uv.y) * 0.85, horizonY + 0.001, 0.998));
    vec3 refl = sampleSkyAndCity(reflUv, aspect, horizonY, time, ptrShift);

    float floorFade = smoothstep(0.0, 0.24, depthRaw);
    vec3 asphalt = vec3(0.010, 0.011, 0.020);
    col = mix(refl * 0.62, asphalt + refl * 0.22, floorFade);

    // Moving perspective cyber-grid lines (analytic AA width, no derivative branch artifacts)
    float scrollZ = perspZ + time * 1.35 + uScroll * 12.0;
    vec2 gridUv = vec2(perspX * 0.72, scrollZ * 0.45);
    vec2 gf = abs(fract(gridUv - 0.5) - 0.5);
    float aaX = clamp(perspZ * 0.012, 0.014, 0.085);
    float aaY = clamp(perspZ * 0.016, 0.016, 0.110);
    float lineX = 1.0 - smoothstep(0.004, aaX, gf.x);
    float lineY = 1.0 - smoothstep(0.004, aaY, gf.y);
    float gridLine = max(lineX, lineY);
    float gridDistMask = exp(-perspZ * 0.085) * smoothstep(0.0, 0.025, depthRaw);
    col += mix(COL_YELLOW, COL_CRIMSON, smoothstep(0.45, 0.85, abs(uv.x - 0.5) * 2.0)) * gridLine * gridDistMask * 0.34;

    // Subtle rushing distance scan pulse along the floor
    float scanPulse = smoothstep(0.92, 1.0, sin(perspZ * 1.6 - time * 3.4));
    col += COL_YELLOW * scanPulse * gridDistMask * 0.10;
  }

  // Sharp glowing crimson-yellow horizon divider bar
  float dHoriz = abs(uv.y - horizonY);
  col += COL_CRIMSON * exp(-dHoriz * 145.0) * 0.62;
  col += COL_YELLOW * exp(-dHoriz * 420.0) * 0.45;

  // Kiroshi optical HUD layer
  // Ultra-fine horizontal scanlines
  float scan = 0.96 + 0.04 * sin(uv.y * uResolution.y * 1.55);
  col *= scan;

  // Velocity-driven chromatic edge fringe
  vec2 fromCenter = uv - 0.5;
  float edgeMask = dot(fromCenter, fromCenter) * 2.8;
  float velAmt = clamp(length(uPointerVel) * 2.6, 0.0, 1.0);
  float fringe = edgeMask * (0.045 + velAmt * 0.14);
  col.r += COL_CRIMSON.r * fringe * max(fromCenter.x, 0.0) * 0.35;
  col.g += COL_YELLOW.g * fringe * max(-fromCenter.x, 0.0) * 0.16;

  // Tactical cursor-tracking reticle
  col += drawKiroshiReticle(uv, aspect, uPointer, uPointerVel, time);

  // Subtle corner optical framing brackets (very clean & unobtrusive)
  vec2 cPos = vec2(min(uv.x, 1.0 - uv.x) * aspect, min(uv.y, 1.0 - uv.y));
  float px = 1.5 / max(uResolution.y, 1.0);
  float brX = (1.0 - smoothstep(0.0, px, abs(cPos.y - 0.032))) * step(0.032, cPos.x) * step(cPos.x, 0.068);
  float brY = (1.0 - smoothstep(0.0, px, abs(cPos.x - 0.032))) * step(0.032, cPos.y) * step(cPos.y, 0.068);
  col += COL_YELLOW * max(brX, brY) * 0.24;

  // Hero-text contrast pocket: moody obsidian veil on left-center so white text pops >7:1
  float heroPocket = exp(-pow((uv.x - 0.22) * 2.35, 2.0) - pow((uv.y - 0.52) * 2.15, 2.0));
  col *= mix(1.0, 0.44, heroPocket);

  // Subtle curved optical vignette
  float vig = 1.0 - smoothstep(0.42, 1.18, length(fromCenter * vec2(1.15, 1.25)));
  col *= mix(0.42, 1.0, vig);

  // Tonemap + subtle film dither
  col = toneMapACES(col * 1.15);
  col = pow(max(col, vec3(0.0)), vec3(0.95));
  col += (hash12(gl_FragCoord.xy + fract(time) * 97.0) - 0.5) * 0.008;

  fragColor = vec4(col, 1.0);
}
