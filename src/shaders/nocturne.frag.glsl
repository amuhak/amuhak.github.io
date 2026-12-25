in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uPointer;
uniform vec2 uPointerVel;
uniform float uScroll;
uniform float uScrollVel;
uniform float uReducedMotion;

const vec3 COL_MAGENTA = vec3(1.000, 0.165, 0.522); // #ff2a85
const vec3 COL_CYAN    = vec3(0.000, 0.941, 1.000); // #00f0ff
const vec3 COL_AMBER   = vec3(1.000, 0.604, 0.180); // #ff9a2e
const vec3 COL_NIGHT   = vec3(0.016, 0.027, 0.071); // #040712

// Procedural blurred skyline so glass raindrops genuinely refract & sharpen neon behind them
vec3 sampleNeonSkyline(vec2 uv, float aspect, float blur, float time) {
  float horizonY = 0.28;
  float yAbove = uv.y - horizonY;

  // Deep wet-asphalt midnight gradient
  vec3 zenith = vec3(0.010, 0.016, 0.048);
  vec3 mid = vec3(0.024, 0.032, 0.095);
  vec3 mistLow = vec3(0.068, 0.036, 0.105);
  vec3 col = mix(mistLow, mid, smoothstep(0.0, 0.34, max(yAbove, 0.0)));
  col = mix(col, zenith, smoothstep(0.28, 0.85, max(yAbove, 0.0)));

  // Layered volumetric rain-mist FBM
  vec2 mUv = vec2(uv.x * aspect * 1.5 - time * 0.035, uv.y * 2.2 + time * 0.015);
  float mist1 = fbm(mUv);
  float mist2 = fbm(mUv * 1.8 + vec2(3.1, -2.4) + vec2(time * 0.02, 0.0));
  col += mix(COL_CYAN * 0.035, COL_MAGENTA * 0.040, mist1) * (0.45 + 0.55 * mist2) * exp(-max(yAbove, 0.0) * 1.9);

  // Sweeping atmospheric aerial beams
  vec2 bOrig = vec2((uv.x - 0.72) * aspect, uv.y - 0.18);
  vec2 bp1 = rot2D(0.45 + sin(time * 0.24) * 0.18) * bOrig;
  float beam1 = exp(-pow(bp1.x / (0.06 + blur * 0.16), 2.0)) * smoothstep(-0.1, 0.2, bp1.y) * exp(-bp1.y * 1.8);
  col += COL_CYAN * beam1 * 0.13 * (0.65 + 0.35 * mist1);

  vec2 bOrig2 = vec2((uv.x - 0.28) * aspect, uv.y - 0.15);
  vec2 bp2 = rot2D(-0.52 + cos(time * 0.19) * 0.16) * bOrig2;
  float beam2 = exp(-pow(bp2.x / (0.07 + blur * 0.18), 2.0)) * smoothstep(-0.1, 0.2, bp2.y) * exp(-bp2.y * 2.0);
  col += COL_MAGENTA * beam2 * 0.10 * (0.65 + 0.35 * mist2);

  // Mirror coordinate below horizon for wet asphalt reflection
  float isFloor = step(uv.y, horizonY);
  float sampleY = mix(uv.y, horizonY + (horizonY - uv.y) * 1.15, isFloor);
  float reflWave = isFloor * (sin(uv.y * 140.0 + time * 1.8) * 0.004 + (noise2D(vec2(uv.x * 26.0, uv.y * 52.0)) - 0.5) * 0.012);
  float sx = (uv.x + reflWave) * aspect;

  // Distant tall glowing tower columns (magenta / cyan / sodium-amber)
  float colScale = 8.2;
  float tx = sx * colScale;
  float id = floor(tx);
  float fx = fract(tx) - 0.5;
  float hRand = hash11(id * 3.17 + 1.4);
  float cRand = hash11(id * 5.71 + 2.9);
  float towerH = mix(0.24, 0.88, hRand);
  float towerW = mix(0.22, 0.44, hash11(id * 2.13));

  // Softened silhouette edge controlled by blur
  float edgeW = 0.02 + blur * 0.20;
  float inTowerX = 1.0 - smoothstep(towerW - edgeW, towerW + edgeW, abs(fx));
  float inTowerY = (1.0 - smoothstep(towerH - edgeW * 0.7, towerH + edgeW * 0.7, sampleY)) * smoothstep(0.18, 0.28, sampleY);
  float towerMask = inTowerX * inTowerY;

  // Subtle dark tower core
  col = mix(col, vec3(0.012, 0.018, 0.044), towerMask * 0.78 * (1.0 - isFloor));

  // Pick tower neon accent
  vec3 neonCol = COL_CYAN;
  if (cRand > 0.60) {
    neonCol = COL_MAGENTA;
  } else if (cRand > 0.36) {
    neonCol = COL_AMBER;
  }

  // Vertical glowing neon strips & out-of-focus bokeh pools
  float stripX = mix(-0.18, 0.18, hash11(id * 7.1));
  float stripDist = abs(fx - stripX);
  float stripSharp = exp(-pow(stripDist / max(0.032 + blur * 0.14, 1e-4), 2.0));
  float stripBand = smoothstep(0.16, 0.34, sampleY) * (1.0 - smoothstep(towerH * 0.78, towerH + 0.04, sampleY));
  float stripPulse = 0.84 + 0.16 * sin(time * (1.1 + cRand * 1.4) + id * 4.3);
  col += neonCol * stripSharp * stripBand * stripPulse * mix(0.75, 0.42, blur);

  // Soft glowing window bokeh clusters on each column
  float winRows = 16.0 + floor(hash11(id * 4.9) * 14.0);
  float wY = sampleY * winRows;
  float wRowId = floor(wY);
  float wRowF = fract(wY) - 0.5;
  float wOn = step(0.56, hash12(vec2(id, wRowId)));
  float wSharp = exp(-pow(wRowF / max(0.18 + blur * 0.45, 1e-4), 2.0)) * exp(-pow(fx / max(0.24 + blur * 0.18, 1e-4), 2.0));
  vec3 winCol = mix(COL_AMBER, neonCol, step(0.42, hash12(vec2(id * 2.3, wRowId))));
  col += winCol * wOn * wSharp * inTowerY * mix(0.32, 0.18, blur);

  // Foreground distant bokeh orbs (classic shallow DOF rain-window look)
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float ox = fract(hash11(fi * 11.7) + time * mix(0.008, -0.012, hash11(fi * 4.3))) * aspect;
    float oy = mix(0.18, 0.72, hash11(fi * 17.3));
    float rad = mix(0.055, 0.115, hash11(fi * 6.1)) + blur * 0.06;
    float d = length(vec2(uv.x * aspect - ox, uv.y - oy));
    float orb = 1.0 - smoothstep(rad * 0.25, rad, d);
    vec3 orbCol = i % 3 == 0 ? COL_MAGENTA : (i % 3 == 1 ? COL_CYAN : COL_AMBER);
    col += orbCol * orb * (0.09 + 0.07 * blur);
  }

  // Arcing flying spinner tail-lights streaking through the mist
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float dir = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
    float speed = mix(0.14, 0.28, hash11(fi * 9.7)) * dir;
    float laneY = mix(0.38, 0.74, hash11(fi * 13.1));
    float headX = fract(time * speed * 0.42 + hash11(fi * 23.4)) * (aspect + 0.6) - 0.3;
    float arcOffset = sin((uv.x * aspect) * 1.45 + fi * 1.7) * 0.045;
    float trailLen = mix(0.16, 0.28, hash11(fi * 3.9));
    float relX = (uv.x * aspect - headX) * (-dir);
    if (relX > 0.0 && relX < trailLen) {
      float tailFade = exp(-relX / max(trailLen * 0.34, 1e-4));
      float dy = uv.y - (laneY + arcOffset - relX * 0.06 * dir);
      float streak = exp(-pow(dy / max(0.0045 + blur * 0.015, 1e-4), 2.0));
      vec3 tCol = dir > 0.0 ? mix(COL_MAGENTA, COL_AMBER, 0.45) : mix(COL_CYAN, vec3(0.75, 0.98, 1.0), 0.35);
      col += tCol * streak * tailFade * (0.65 + 0.25 * (1.0 - blur));
    }
  }

  // Darken & soften wet asphalt lower band
  if (isFloor > 0.5) {
    float dFloor = clamp((horizonY - uv.y) / max(horizonY, 1e-4), 0.0, 1.0);
    col = mix(col * 0.72, COL_NIGHT + col * 0.28, smoothstep(0.0, 0.85, dFloor));
  }

  return col;
}

// Analytical raindrop layer returning xy = 2D refraction normal, z = trail mask, w = drop mask
vec4 rainDropLayer(vec2 uv, float time, float scale, float speed, float windSlant) {
  vec2 aspectVec = vec2(2.0, 1.0);
  vec2 p = uv * scale * aspectVec;
  p.x += uv.y * windSlant * scale * 0.6;
  p.y += time * speed;

  vec2 gv = fract(p) - 0.5;
  vec2 id = floor(p);

  float n = hash12(id);
  float t = time * 0.95 + n * TAU;

  // Gentle horizontal meander as drop slides down glass
  float w = uv.y * 10.0;
  float x = (n - 0.5) * 0.72;
  x += (0.36 - abs(x)) * sin(3.0 * w) * pow(max(sin(w), 0.0), 4.0) * 0.42;

  // Sawtooth vertical slip-stick cycle
  float y = -sin(t + sin(t + sin(t) * 0.5)) * 0.41;
  y -= (gv.x - x) * (gv.x - x);

  vec2 dropPos = (gv - vec2(x, y)) / aspectVec;
  float dropDist = length(dropPos);
  float dropMask = 1.0 - smoothstep(0.026, 0.056, dropDist);

  // Subtle trailing micro-droplets above the sliding drop
  vec2 trailPos = (gv - vec2(x, 0.0)) / aspectVec;
  trailPos.y = (fract(uv.y * scale * 4.2 + n * 13.0) - 0.5) / 8.0;
  float trailW = max(0.004, 0.028 * smoothstep(-0.04, 0.50, gv.y - y));
  float mainTrail = (1.0 - smoothstep(trailW * 0.32, trailW, abs(gv.x - x) / aspectVec.x)) *
                    smoothstep(-0.02, 0.06, gv.y - y) * (1.0 - smoothstep(0.25, 0.50, gv.y));
  float beads = (1.0 - smoothstep(0.009, 0.032, length(trailPos))) * smoothstep(-0.01, 0.06, gv.y - y);

  // Analytical 2D normal on curved water meniscus
  vec2 normal = dropPos * dropMask * 26.0;
  normal += vec2((gv.x - x) * 4.5, (trailPos.y) * 14.0) * beads * 0.35;

  return vec4(normal, clamp(mainTrail * 0.8 + beads, 0.0, 1.0), dropMask);
}

// Fine static condensation mist droplets
vec3 staticCondensation(vec2 uv, float time) {
  vec2 p = uv * vec2(44.0, 26.0);
  vec2 id = floor(p);
  vec2 gv = fract(p) - 0.5;
  vec2 rnd = hash22(id);
  float show = smoothstep(0.32, 0.92, rnd.x);
  vec2 off = (rnd - 0.5) * 0.52;
  vec2 dp = gv - off;
  float d = length(dp);
  float life = 0.55 + 0.45 * sin(time * 0.25 + rnd.y * TAU);
  float m = (1.0 - smoothstep(0.04, 0.18, d)) * show * life;
  return vec3(dp * m * 3.8, m);
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  float anim = 1.0 - uReducedMotion;
  float time = uTime * anim;

  vec2 ptrShift = (uPointer - 0.5) * 2.0;
  float windSlant = clamp(-0.14 + uPointerVel.x * 1.15, -0.65, 0.65);

  // Subtle parallax shifted backdrop UV
  vec2 baseUv = uv + vec2(ptrShift.x * 0.025, ptrShift.y * 0.016);

  // Combine 3 analytical rain layers on wet glass
  vec3 cond = staticCondensation(uv, time);
  vec4 d1 = rainDropLayer(uv, time, 6.2, 0.32, windSlant);
  vec4 d2 = rainDropLayer(uv + vec2(0.37, 0.19), time * 0.85, 10.5, 0.20, windSlant * 0.8);

  vec2 refractNormal = d1.xy * 1.25 + d2.xy * 0.85 + cond.xy * 0.12;
  float trailClear = clamp(d1.z + d2.z * 0.8, 0.0, 1.0);
  float dropMask = clamp(d1.w + d2.w * 0.85, 0.0, 1.0);

  // Softly clear condensation mist near the cursor
  float ptrDist = length((uv - uPointer) * vec2(aspect, 1.0));
  float wipeMask = 1.0 - smoothstep(0.04, 0.24, ptrDist);

  // Blur is highest in foggy condensation, crystal-sharp inside drops, trails & cursor wipe
  float focusBlur = mix(0.68, 0.08, max(max(dropMask, trailClear * 0.85), wipeMask * 0.90));

  // Refracted UV lookup — raindrops bend & magnify the neon skyline behind them
  vec2 refractedUv = baseUv + refractNormal * mix(0.032, 0.056, dropMask);
  vec3 col = sampleNeonSkyline(refractedUv, aspect, focusBlur, time);

  // Subtle chromatic dispersion inside heavy drops
  if (dropMask > 0.05) {
    vec2 ca = refractNormal * 0.014;
    float rCh = sampleNeonSkyline(baseUv + refractNormal * 0.046 + ca, aspect, 0.10, time).r;
    float bCh = sampleNeonSkyline(baseUv + refractNormal * 0.046 - ca, aspect, 0.10, time).b;
    col.r = mix(col.r, rCh, dropMask * 0.42);
    col.b = mix(col.b, bCh, dropMask * 0.42);
  }

  // Crisp meniscus specular highlights on raindrops
  float rimLight = clamp(dot(normalize(vec3(refractNormal + 1e-4, 0.65)), normalize(vec3(0.45, 0.72, 0.52))), 0.0, 1.0);
  float spec = pow(max(rimLight, 0.0), 14.0) * dropMask;
  col += mix(COL_CYAN, vec3(0.95, 0.98, 1.0), 0.55) * spec * 0.48;
  col += COL_MAGENTA * smoothstep(0.15, 0.85, -refractNormal.y) * dropMask * 0.14;

  // Fine falling wind-slanted rain streaks outside the pane
  vec2 streakUv = uv * vec2(aspect * 38.0, 6.5);
  streakUv.x += uv.y * windSlant * 16.0;
  streakUv.y += time * 4.8;
  vec2 sId = floor(streakUv);
  vec2 sF = fract(streakUv);
  float sRnd = hash12(sId);
  float sMask = (1.0 - smoothstep(0.0, 0.05, abs(sF.x - sRnd))) * step(0.84, sRnd) * (1.0 - smoothstep(0.1, 0.95, sF.y));
  vec3 streakCol = sRnd > 0.91 ? COL_MAGENTA : COL_CYAN;
  col += streakCol * sMask * 0.16 * (0.45 + 0.55 * wipeMask);

  // Faint condensation sheen around unwiped pane
  float paneFog = (1.0 - max(trailClear, max(dropMask, wipeMask * 0.92)));
  col = mix(col, col + vec3(0.015, 0.022, 0.042), paneFog * 0.30);

  // Hero-text contrast pocket: keep left-center deep wet midnight for crisp >7:1 white typography
  float heroPocket = exp(-pow((uv.x - 0.22) * 2.4, 2.0) - pow((uv.y - 0.52) * 2.2, 2.0));
  col *= mix(1.0, 0.46, heroPocket);

  // Cinematic vignette
  vec2 fc = uv - 0.5;
  float vig = 1.0 - smoothstep(0.40, 1.18, length(fc * vec2(1.12, 1.24)));
  col *= mix(0.40, 1.0, vig);

  col = toneMapACES(col * 1.22);
  col = pow(max(col, vec3(0.0)), vec3(0.95));
  col += (hash12(gl_FragCoord.xy + fract(time) * 73.0) - 0.5) * 0.008;

  fragColor = vec4(col, 1.0);
}
