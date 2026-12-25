in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform int uFromMode;
uniform int uToMode;
uniform float uProgress;
uniform vec2 uResolution;
uniform float uTime;

const vec3 ACC_YELLOW  = vec3(0.988, 0.933, 0.035);
const vec3 ACC_CRIMSON = vec3(1.000, 0.000, 0.235);
const vec3 ACC_CYAN    = vec3(0.000, 0.941, 1.000);
const vec3 ACC_MAGENTA = vec3(1.000, 0.165, 0.522);
const vec3 ACC_EMERALD = vec3(0.000, 1.000, 0.612);

vec2 safeUv(vec2 u) {
  return clamp(u, vec2(0.001), vec2(0.999));
}

vec3 sampleVerticalBlur(sampler2D tex, vec2 uv, float spread) {
  vec3 acc = texture(tex, safeUv(uv)).rgb * 0.28;
  acc += texture(tex, safeUv(uv + vec2(0.0, spread * 0.5))).rgb * 0.20;
  acc += texture(tex, safeUv(uv - vec2(0.0, spread * 0.5))).rgb * 0.20;
  acc += texture(tex, safeUv(uv + vec2(0.0, spread))).rgb * 0.16;
  acc += texture(tex, safeUv(uv - vec2(0.0, spread))).rgb * 0.16;
  return acc;
}

vec3 sampleExitA(vec2 uv, float aspect, float outT) {
  if (uFromMode == 0) {
    // 0: voltage — block-band datamosh glitch tear + acid-yellow/crimson RGB split
    float band = floor(uv.y * 26.0);
    float bandRnd = hash11(band * 13.7 + floor(uTime * 18.0));
    float tear = (bandRnd - 0.5) * 0.14 * outT * step(0.42, bandRnd);
    float split = (0.012 + outT * 0.052) * (0.55 + 0.45 * hash11(band + 4.1));

    vec2 base = vec2(uv.x + tear, uv.y);
    float r = texture(uTexA, safeUv(base + vec2(split, 0.0))).r;
    float g = texture(uTexA, safeUv(base)).g;
    float b = texture(uTexA, safeUv(base - vec2(split * 0.85, 0.0))).b;
    vec3 col = vec3(r, g, b);
    col += mix(ACC_YELLOW, ACC_CRIMSON, step(0.55, bandRnd)) * step(0.76, bandRnd) * outT * 0.35;
    return col * (1.0 - outT * 0.45);
  }

  if (uFromMode == 1) {
    // 1: nocturne — 5-tap vertical rain-smear anamorphic bokeh blur
    float smear = 0.01 + outT * 0.12;
    vec2 driftUv = uv + vec2(0.0, outT * 0.055);
    vec3 col = sampleVerticalBlur(uTexA, driftUv, smear);
    col += mix(ACC_CYAN, ACC_MAGENTA, uv.x) * outT * 0.09;
    return col * (1.0 - outT * 0.40);
  }

  if (uFromMode == 2) {
    // 2: phosphor — CRT vertical UV pinch collapsing into emerald horizontal center beam
    float pinchScale = max(1.0 - outT * 0.96, 0.025);
    vec2 pUv = vec2(uv.x, (uv.y - 0.5) / pinchScale + 0.5);
    float inside = step(0.0, pUv.y) * step(pUv.y, 1.0);
    vec3 col = texture(uTexA, safeUv(pUv)).rgb * inside;

    float beam = exp(-abs(uv.y - 0.5) * mix(16.0, 95.0, outT));
    float beamWidth = 1.0 - smoothstep(0.0, 0.55, abs(uv.x - 0.5) * (0.45 + outT * 0.9));
    col += ACC_EMERALD * beam * (0.25 + outT * 1.45) * (0.35 + 0.65 * beamWidth);
    col += vec3(0.85, 1.0, 0.95) * exp(-abs(uv.y - 0.5) * 260.0) * outT * 1.1;
    return col;
  }

  // 3: legacy — radial prismatic chromatic dispersion warp
  vec2 fromC = uv - 0.5;
  float rDist = length(fromC * vec2(aspect, 1.0));
  vec2 dir = normalize(fromC + vec2(1e-4, 0.0));
  vec2 swirl = rot2D(outT * 0.42 * (1.0 - rDist)) * fromC + 0.5;
  float disp = outT * 0.065 * (0.35 + rDist);
  float r = texture(uTexA, safeUv(swirl + dir * disp)).r;
  float g = texture(uTexA, safeUv(swirl)).g;
  float b = texture(uTexA, safeUv(swirl - dir * disp)).b;
  return vec3(r, g, b) * (1.0 - outT * 0.35);
}

void sampleEntryB(vec2 uv, float aspect, float inT, out vec3 colB, out float maskB) {
  float reveal = 1.0 - inT; // 0 -> 1 as Frame B finishes entering

  if (uToMode == 0) {
    // 0: voltage — angled Kiroshi chamfer iris wipe + acid-yellow/crimson edge flash
    vec2 p = abs((uv - 0.5) * vec2(aspect, 1.0));
    float chamfer = max(p.x * 0.72 + p.y * 0.62, max(p.x * 0.54, p.y * 0.90));
    float radius = reveal * (0.58 * aspect + 0.42);
    maskB = 1.0 - smoothstep(radius - 0.025, radius + 0.015, chamfer);
    float edgeBand = exp(-abs(chamfer - radius) * 38.0) * sin(clamp(uProgress, 0.0, 1.0) * PI);
    colB = texture(uTexB, safeUv(uv)).rgb;
    colB += mix(ACC_YELLOW, ACC_CRIMSON, step(0.5, fract(chamfer * 12.0))) * edgeBand * 1.15;
    return;
  }

  if (uToMode == 1) {
    // 1: nocturne — wet-glass rack-focus pull from soft bokeh into crisp skyline
    float bokehSpread = inT * 0.11;
    colB = sampleVerticalBlur(uTexB, uv, bokehSpread);
    float rad = length((uv - 0.5) * vec2(aspect, 1.0));
    float focusRing = exp(-abs(rad - reveal * 1.15) * 14.0) * inT;
    colB += ACC_CYAN * focusRing * 0.25;
    maskB = smoothstep(0.0, 1.0, reveal);
    return;
  }

  if (uToMode == 2) {
    // 2: phosphor — CRT degauss wobble + top-to-bottom emerald raster scan beam
    float wobble = sin(uv.y * 38.0 + uTime * 28.0) * 0.018 * inT * inT;
    colB = texture(uTexB, safeUv(vec2(uv.x + wobble, uv.y))).rgb;
    float scanY = 1.0 - reveal;
    maskB = smoothstep(scanY - 0.03, scanY + 0.015, uv.y);
    float beam = exp(-abs(uv.y - scanY) * 44.0) * sin(clamp(uProgress, 0.0, 1.0) * PI);
    colB += ACC_EMERALD * beam * 1.25;
    return;
  }

  // 3: legacy — expanding prismatic caustic wave unfolding Frame B
  vec2 fromC = (uv - 0.5) * vec2(aspect, 1.0);
  float dist = length(fromC);
  float maxRad = length(vec2(0.5 * aspect, 0.5)) + 0.12;
  float waveRad = reveal * maxRad;
  float ringDist = dist - waveRad;
  vec2 dir = normalize(fromC + vec2(1e-4, 0.0));
  vec2 refr = dir * exp(-abs(ringDist) * 14.0) * 0.032 * inT;

  float r = texture(uTexB, safeUv(uv + refr)).r;
  float g = texture(uTexB, safeUv(uv)).g;
  float b = texture(uTexB, safeUv(uv - refr)).b;
  colB = vec3(r, g, b);
  float caustic = exp(-abs(ringDist) * 28.0) * sin(clamp(uProgress, 0.0, 1.0) * PI);
  vec3 prism = 0.5 + 0.5 * cos(TAU * (vec3(0.0, 0.33, 0.67) + dist * 1.8 - uTime * 0.6));
  colB += prism * caustic * 0.65;
  maskB = 1.0 - smoothstep(waveRad - 0.06, waveRad + 0.04, dist);
}

vec3 modeAccent(int modeIdx) {
  if (modeIdx == 0) return ACC_YELLOW;
  if (modeIdx == 1) return ACC_CYAN;
  if (modeIdx == 2) return ACC_EMERALD;
  return ACC_MAGENTA;
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  float p = clamp(uProgress, 0.0, 1.0);

  float outT = smoothstep(0.0, 0.58, p);
  float inT  = 1.0 - smoothstep(0.42, 1.0, p);
  float mixT = smoothstep(0.30, 0.70, p);

  vec3 colA = sampleExitA(uv, aspect, outT);
  vec3 colB;
  float maskB;
  sampleEntryB(uv, aspect, inT, colB, maskB);

  float blendWeight = mix(mixT, clamp(maskB * mix(0.35, 1.0, mixT) + smoothstep(0.75, 1.0, p), 0.0, 1.0), 0.72);
  // Guarantee exact clean endpoints at p=0 and p=1
  if (p <= 0.001) blendWeight = 0.0;
  if (p >= 0.999) blendWeight = 1.0;

  vec3 col = mix(colA, colB, blendWeight);

  // Subtle optical handoff flash tinted by destination mode accent
  float handoff = sin(p * PI);
  col += modeAccent(uToMode) * handoff * handoff * 0.095;

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
