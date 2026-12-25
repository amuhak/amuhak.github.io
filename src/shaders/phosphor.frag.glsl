in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uPointer;
uniform vec2 uPointerVel;
uniform float uScroll;
uniform float uScrollVel;
uniform float uReducedMotion;

const vec3 COL_EMERALD = vec3(0.000, 1.000, 0.612); // #00ff9c
const vec3 COL_CYAN    = vec3(0.000, 0.898, 1.000); // #00e5ff
const vec3 COL_AMBER   = vec3(1.000, 0.722, 0.000); // #ffb800
const vec3 COL_ABYSS   = vec3(0.004, 0.028, 0.022);

const float CELL_SIZE = 5.4;
const float FLOOR_Y   = -2.55;

// Signed distance to infinite grid of towering cyberspace data-monoliths
// Leaves a guaranteed clear flight canyon around x = 0 so the camera never clips!
float mapScene(vec3 p, out vec2 cellId, out vec3 localQ, out vec3 boxHalf) {
  float dFloor = p.y - FLOOR_Y;

  cellId = floor(p.xz / CELL_SIZE);
  vec2 cellCenter = (cellId + 0.5) * CELL_SIZE;
  // Offset x = 0 lane so towers flank left & right symmetrically
  vec2 localXZ = p.xz - cellCenter;

  // Keep central corridor wide open (cellId.x == 0 or -1 has a guaranteed gap)
  float corridorDist = abs(cellCenter.x);
  if (corridorDist < 3.6) {
    localQ = vec3(localXZ.x, p.y - FLOOR_Y, localXZ.y);
    boxHalf = vec3(0.001, 0.001, 0.001);
    return dFloor;
  }

  float h1 = hash12(cellId + vec2(3.1, 7.4));
  float h2 = hash12(cellId * 1.9 + vec2(11.3, 2.7));
  float wX = mix(1.25, 1.95, h1);
  float wZ = mix(1.25, 2.05, h2);
  float towerH = mix(4.8, 13.5, hash12(cellId * 2.7 + vec2(5.2, 1.3)));

  boxHalf = vec3(wX, towerH * 0.5, wZ);
  localQ = vec3(localXZ.x, p.y - (FLOOR_Y + boxHalf.y), localXZ.y);

  vec3 q = abs(localQ) - boxHalf;
  float dBox = length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);

  return min(dFloor, dBox);
}

// Analytical axis-aligned face normal & glowing wireframe shading
vec3 shadeMonolith(vec3 hitPos, vec2 cellId, vec3 localQ, vec3 boxHalf, float time) {
  vec3 rel = abs(localQ) / max(boxHalf, vec3(1e-4));
  vec2 faceUv;
  vec2 faceSize;
  float onVertical = 0.0;

  if (rel.x > rel.y && rel.x > rel.z) {
    faceUv = localQ.zy;
    faceSize = boxHalf.zy;
    onVertical = 1.0;
  } else if (rel.z > rel.y) {
    faceUv = localQ.xy;
    faceSize = boxHalf.xy;
    onVertical = 1.0;
  } else {
    faceUv = localQ.xz;
    faceSize = boxHalf.xz;
    onVertical = 0.0;
  }

  // Distance to glowing wireframe monolith edges
  vec2 edgeDist = faceSize - abs(faceUv);
  float edgeMin = min(edgeDist.x, edgeDist.y);
  float wire = 1.0 - smoothstep(0.012, 0.085, edgeMin);
  float edgeGlow = exp(-edgeMin * 9.5);

  // Dark obsidian data-tower core with subtle emerald internal sheen
  float coreShade = 0.008 + 0.012 * hash12(cellId);
  vec3 col = vec3(coreShade * 0.35, coreShade * 1.45, coreShade * 1.10);

  float towerSeed = hash12(cellId * 3.7 + 1.9);
  vec3 wireCol = mix(COL_EMERALD, COL_CYAN, smoothstep(0.45, 0.85, towerSeed));

  col += wireCol * (wire * 1.15 + edgeGlow * 0.38);

  if (onVertical > 0.5) {
    // Horizontal floor rack subdivisions & scrolling data-bars
    float yNorm = hitPos.y - FLOOR_Y;
    float rackGridY = abs(fract(yNorm * 1.65) - 0.5);
    float rackGridX = abs(fract(faceUv.x * 1.45) - 0.5);
    float subWire = 1.0 - smoothstep(0.008, 0.06, min(rackGridY, rackGridX));
    col += wireCol * subWire * 0.24;

    // Illuminated data-node blocks inside racks
    vec2 nodeId = floor(vec2(faceUv.x * 1.45, yNorm * 1.65));
    float nRnd = hash12(nodeId + cellId * 17.3);
    float nFlick = 0.6 + 0.4 * step(0.35, sin(time * (1.2 + nRnd * 3.0) + nRnd * TAU));
    float nodeOn = step(0.76, nRnd) * nFlick;
    float nodeMask = (1.0 - smoothstep(0.28, 0.42, rackGridX)) * (1.0 - smoothstep(0.24, 0.42, rackGridY));
    vec3 nodeCol = nRnd > 0.945 ? COL_AMBER : (nRnd > 0.85 ? COL_CYAN : COL_EMERALD);
    col += nodeCol * nodeOn * nodeMask * 0.65;

    // Vertical glowing data-packet pulses climbing tower edges
    float pulseSpeed = mix(2.2, 5.4, hash12(cellId * 5.3));
    float pulseCoord = yNorm * 0.55 - time * pulseSpeed * 0.38 + towerSeed * 20.0;
    float packet = pow(max(0.5 + 0.5 * sin(pulseCoord * PI), 0.0), 16.0);
    float nearEdge = exp(-edgeDist.x * 11.0);
    vec3 pktCol = towerSeed > 0.87 ? COL_AMBER : (towerSeed > 0.45 ? COL_CYAN : COL_EMERALD);
    col += pktCol * packet * (nearEdge * 2.2 + 0.14);
  }

  return col;
}

vec3 shadeFloor(vec3 p, float time, float diveZ) {
  vec2 g = p.xz * 0.58;
  vec2 f = abs(fract(g - 0.5) - 0.5);
  float lineX = 1.0 - smoothstep(0.008, 0.055, f.x);
  float lineZ = 1.0 - smoothstep(0.008, 0.055, f.y);
  float grid = max(lineX, lineZ);

  // Bright central highway guide rails echoing Ghost in the Shell dive vector
  float centerRail = exp(-abs(abs(p.x) - 1.35) * 14.0);
  float centerSpine = exp(-abs(p.x) * 18.0);

  // Rushing radial scan rings down the corridor
  float pulseWave = pow(max(0.5 + 0.5 * sin(p.z * 0.42 + time * 4.2), 0.0), 14.0);

  vec3 col = COL_ABYSS;
  col += COL_EMERALD * grid * 0.44;
  col += COL_CYAN * centerRail * 0.68;
  col += COL_EMERALD * centerSpine * 0.35;
  col += mix(COL_EMERALD, COL_CYAN, 0.5) * pulseWave * (grid * 0.85 + 0.10);

  // Rare amber coordinate markers along the highway
  float zMarker = floor(p.z * 0.25);
  float mFlick = step(0.86, hash11(zMarker * 7.3));
  float mBox = (1.0 - smoothstep(0.04, 0.18, abs(fract(p.z * 0.25) - 0.5))) * exp(-abs(abs(p.x) - 2.3) * 10.0);
  col += COL_AMBER * mFlick * mBox * 0.72;

  return col;
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  float anim = 1.0 - uReducedMotion;
  float time = uTime * anim;

  vec2 ptrShift = (uPointer - 0.5) * 2.0;
  float speedBoost = clamp(uScrollVel, 0.0, 1.0);

  // Continuous forward dive along -Z driven by time, scroll & scroll velocity
  float diveZ = -(time * (2.6 + speedBoost * 5.8) + uScroll * 28.0);

  // Camera sits in the clear central canyon with gentle pointer pitch/yaw/bank
  vec3 ro = vec3(ptrShift.x * 1.15, 0.85 + ptrShift.y * 0.72 + sin(time * 0.45) * 0.16, diveZ);
  vec2 screenP = (uv - 0.5) * vec2(aspect, 1.0);

  // Subtle camera roll/bank on horizontal pointer & scroll speed
  screenP = rot2D(-ptrShift.x * 0.085 - uPointerVel.x * 0.22) * screenP;

  // Dynamic FOV warp boost on fast scroll
  float fov = mix(1.22, 0.98, speedBoost);
  vec3 rd = normalize(vec3(screenP.x, screenP.y + ptrShift.y * 0.06, -fov));
  // Subtle yaw
  rd.xz = rot2D(-ptrShift.x * 0.14) * rd.xz;
  rd = normalize(rd);

  // Bounded 42-step raymarch for smooth 60fps
  float t = 0.2;
  float tMax = 44.0;
  float hit = 0.0;
  float glowAccum = 0.0;
  vec2 cellId = vec2(0.0);
  vec3 localQ = vec3(0.0);
  vec3 boxHalf = vec3(1.0);

  for (int i = 0; i < 42; i++) {
    vec3 p = ro + rd * t;
    float d = mapScene(p, cellId, localQ, boxHalf);
    glowAccum += exp(-max(d, 0.0) * 6.5) * 0.011;
    if (d < 0.018) {
      hit = 1.0;
      break;
    }
    if (t > tMax) {
      break;
    }
    float stepSize = max(d * 0.88, 0.07);
    if (abs(p.x) < 6.0) {
      // Prevent overshooting out of the clear central canyon into flanking monoliths
      stepSize = min(stepSize, max(6.15 - abs(p.x), 0.14));
    }
    t += stepSize;
  }

  vec3 col = COL_ABYSS;
  if (hit > 0.5) {
    vec3 hitPos = ro + rd * t;
    if (hitPos.y <= FLOOR_Y + 0.045) {
      col = shadeFloor(hitPos, time, diveZ);
    } else {
      col = shadeMonolith(hitPos, cellId, localQ, boxHalf, time);
    }
  }

  // Atmospheric volumetric wireframe glow accumulated along the ray
  col += mix(COL_EMERALD, COL_CYAN, 0.35) * glowAccum * 1.15;

  // Distant cyberspace horizon vanishing core
  float coreGlow = exp(-length(screenP * vec2(0.85, 1.85)) * 3.4);
  vec3 fogCol = mix(COL_ABYSS, vec3(0.008, 0.095, 0.082), coreGlow * 0.95);
  float fogAmt = 1.0 - exp(-t * 0.068);
  col = mix(col, fogCol, clamp(fogAmt, 0.0, 1.0));

  // Faint upper vanishing grid veil when looking toward the horizon core
  col += COL_CYAN * pow(max(coreGlow, 0.0), 3.0) * 0.16;
  col += COL_EMERALD * pow(max(coreGlow, 0.0), 2.0) * 0.10;

  // Authentic subtle CRT aperture grille & scanlines
  float scanline = 0.93 + 0.07 * sin(uv.y * uResolution.y * 1.45);
  float aperture = 0.975 + 0.025 * sin(uv.x * uResolution.x * 2.1);
  col *= scanline * aperture;

  // Subtle hero-text contrast pocket on left-center so white text stays crisp >7:1
  float heroPocket = exp(-pow((uv.x - 0.22) * 2.35, 2.0) - pow((uv.y - 0.52) * 2.15, 2.0));
  col *= mix(1.0, 0.44, heroPocket);

  // Gentle CRT corner vignette
  vec2 fc = uv - 0.5;
  float vig = 1.0 - smoothstep(0.38, 1.16, length(fc * vec2(1.16, 1.24)));
  col *= mix(0.38, 1.0, vig);

  col = toneMapACES(col * 1.18);
  col = pow(max(col, vec3(0.0)), vec3(0.96));
  col += (hash12(gl_FragCoord.xy + fract(time) * 89.0) - 0.5) * 0.008;

  fragColor = vec4(col, 1.0);
}
