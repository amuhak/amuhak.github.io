in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uPointer;
uniform vec2 uPointerVel;
uniform float uScroll;
uniform float uScrollVel;
uniform float uReducedMotion;

// Exact April 2024 12-stop rainbow palette
vec3 palette12(float t) {
  float x = fract(t) * 12.0;
  int idx = int(floor(x));
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);

  vec3 c[12];
  c[0]  = vec3(1.000, 0.451, 0.000); // #ff7300
  c[1]  = vec3(0.941, 0.882, 0.188); // #f0e130
  c[2]  = vec3(0.188, 0.882, 0.188); // #30e130
  c[3]  = vec3(0.188, 0.882, 0.812); // #30e1cf
  c[4]  = vec3(0.188, 0.075, 0.882); // #3013e1
  c[5]  = vec3(0.812, 0.075, 0.882); // #cf13e1
  c[6]  = vec3(0.882, 0.188, 0.188); // #e13030
  c[7]  = vec3(0.882, 0.812, 0.188); // #e1cf30
  c[8]  = vec3(0.882, 0.188, 0.812); // #e130cf
  c[9]  = vec3(0.812, 0.188, 0.882); // #cf30e1
  c[10] = vec3(0.188, 0.882, 0.812); // #30e1cf
  c[11] = vec3(0.188, 0.882, 0.188); // #30e130

  vec3 a = c[0];
  vec3 b = c[1];
  int nextI = (idx + 1) >= 12 ? 0 : (idx + 1);
  for (int i = 0; i < 12; i++) {
    if (i == idx) {
      a = c[i];
    }
    if (i == nextI) {
      b = c[i];
    }
  }
  return mix(a, b, f);
}

// 2-stage domain-warped liquid silk height field
float silkField(vec2 p, float time, vec2 ptr) {
  vec2 q = vec2(
    fbm(p + vec2(0.0, 0.0) + vec2(time * 0.14, -time * 0.09)),
    fbm(p + vec2(5.2, 1.3) + vec2(-time * 0.11, time * 0.13))
  );

  // Subtle pull toward cursor
  vec2 toPtr = p - ptr;
  float ptrPull = exp(-dot(toPtr, toPtr) * 1.45);
  q += toPtr * ptrPull * 0.35;

  vec2 r = vec2(
    fbm(p + 3.2 * q + vec2(1.7, 9.2) + time * 0.16),
    fbm(p + 3.2 * q + vec2(8.3, 2.8) - time * 0.13)
  );

  return fbm(p + 2.85 * r + vec2(time * 0.06, -time * 0.05));
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  float anim = 1.0 - uReducedMotion;
  float time = uTime * anim;

  vec2 p = (uv - 0.5) * vec2(aspect, 1.0) * 2.15;
  p += vec2(0.0, (uScroll - 0.5) * 0.45);
  vec2 ptr = (uPointer - 0.5) * vec2(aspect, 1.0) * 2.15;

  // Cursor-reactive prismatic caustic ripple
  float dPtr = length(p - ptr);
  float velBoost = clamp(length(uPointerVel) * 3.0, 0.0, 1.0);
  float ripple = sin(dPtr * 18.0 - time * 4.6) * exp(-dPtr * 2.8) * (0.045 + velBoost * 0.085);
  vec2 pWarp = p + normalize(p - ptr + vec2(1e-4, 0.0)) * ripple;

  // Evaluate field & finite-difference silk normal
  float eps = 0.032;
  float h  = silkField(pWarp, time, ptr);
  float hx = silkField(pWarp + vec2(eps, 0.0), time, ptr);
  float hy = silkField(pWarp + vec2(0.0, eps), time, ptr);

  vec3 nrm = normalize(vec3(-(hx - h) / eps * 1.45, -(hy - h) / eps * 1.45, 1.0));
  vec3 lightDir = normalize(vec3(0.55, 0.65, 0.52));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 halfVec = normalize(lightDir + viewDir);

  float diff = clamp(dot(nrm, lightDir), 0.0, 1.0);
  float spec = pow(max(dot(nrm, halfVec), 0.0), 22.0);
  float fresnel = pow(max(1.0 - clamp(dot(nrm, viewDir), 0.0, 1.0), 0.0), 2.8);

  // Sample exact 12-stop April 2024 rainbow along warped silk phase + ripple dispersion
  float phase = h * 1.15 + (uv.x * 0.35 - uv.y * 0.22) + time * 0.045;
  vec3 cR = palette12(phase + ripple * 0.95 + fresnel * 0.06);
  vec3 cG = palette12(phase);
  vec3 cB = palette12(phase - ripple * 0.95 - fresnel * 0.06);
  vec3 silkCol = vec3(cR.r, cG.g, cB.b);

  // Sculptural velvet-dark troughs & glowing iridescent crests
  float crest = smoothstep(0.24, 0.88, h);
  vec3 baseObsidian = vec3(0.025, 0.022, 0.038);
  vec3 col = mix(baseObsidian, silkCol * (0.42 + 0.58 * diff), crest * 0.88);

  // Thin-film iridescent specular sheen along folds
  vec3 iridEdge = palette12(phase + 0.28 + fresnel * 0.35);
  col += iridEdge * fresnel * 0.58;
  col += mix(vec3(1.0), silkCol, 0.45) * spec * 0.52;

  // Prismatic caustic sparkle around cursor ripple rings
  float causticRing = pow(max(0.5 + 0.5 * sin(dPtr * 18.0 - time * 4.6), 0.0), 8.0) * exp(-dPtr * 2.5);
  col += palette12(dPtr * 0.85 - time * 0.25) * causticRing * (0.20 + velBoost * 0.36);

  // Tasteful dark contrast veil so foreground white typography achieves crisp >7:1 contrast
  float heroScrim = exp(-pow((uv.x - 0.24) * 2.15, 2.0) - pow((uv.y - 0.52) * 2.05, 2.0));
  col = mix(col, col * 0.26 + vec3(0.015, 0.012, 0.024), heroScrim * 0.82);

  // Overall velvety obsidian vignette
  vec2 fc = uv - 0.5;
  float vig = 1.0 - smoothstep(0.36, 1.18, length(fc * vec2(1.08, 1.22)));
  col *= mix(0.30, 0.90, vig);

  col = toneMapACES(col * 1.12);
  col = pow(max(col, vec3(0.0)), vec3(0.95));
  col += (hash12(gl_FragCoord.xy + fract(time) * 61.0) - 0.5) * 0.008;

  fragColor = vec4(col, 1.0);
}
