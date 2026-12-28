/**
 * @fileoverview Procedural HDR Image-Based Lighting (IBL) Environment System (`env-map.js`).
 * Uses `THREE.PMREMGenerator` to pre-bake 4 mode-specific procedural HDR cubemap environments
 * (`voltage`, `nocturne`, `phosphor`, `legacy`) from lightweight offscreen sky domes and
 * soft-feathered architectural/studio reflection light panels.
 *
 * Eliminates pitch-black unlit PBR surfaces and gives clearcoat supercar bodywork, curtain-wall
 * glass skyscrapers, wet concrete curbs, and liquid-chrome geometry realistic sky & city reflections.
 */

import {
  LEGACY_RAINBOW_HEX,
  MODE_IDS,
  getModePreset,
} from "./contracts.js";

const ENV_DOME_VERT = /* glsl */ `
varying vec3 vDir;

void main() {
  vDir = normalize( position );
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}
`;

const ENV_DOME_FRAG = /* glsl */ `
precision highp float;

varying vec3 vDir;

uniform vec3 uZenithColor;
uniform vec3 uHorizonColor;
uniform vec3 uGroundColor;
uniform vec3 uBounceColor;
uniform vec3 uSunGlowColor;
uniform vec3 uSunDir;
uniform float uHorizonHdr;
uniform float uSunGlowStrength;
uniform float uPhosphorGrid;
uniform float uLegacyRainbow;

vec3 sampleLegacyRainbow( float t ) {
  float x = fract( t ) * 12.0;
  int idx = int( floor( x ) );
  float f = fract( x );
  vec3 c0;
  vec3 c1;
  if ( idx == 0 ) { c0 = vec3( 1.000, 0.451, 0.000 ); c1 = vec3( 0.941, 0.882, 0.188 ); }
  else if ( idx == 1 ) { c0 = vec3( 0.941, 0.882, 0.188 ); c1 = vec3( 0.188, 0.882, 0.188 ); }
  else if ( idx == 2 ) { c0 = vec3( 0.188, 0.882, 0.188 ); c1 = vec3( 0.188, 0.882, 0.812 ); }
  else if ( idx == 3 ) { c0 = vec3( 0.188, 0.882, 0.812 ); c1 = vec3( 0.188, 0.075, 0.882 ); }
  else if ( idx == 4 ) { c0 = vec3( 0.188, 0.075, 0.882 ); c1 = vec3( 0.812, 0.075, 0.882 ); }
  else if ( idx == 5 ) { c0 = vec3( 0.812, 0.075, 0.882 ); c1 = vec3( 0.882, 0.188, 0.188 ); }
  else if ( idx == 6 ) { c0 = vec3( 0.882, 0.188, 0.188 ); c1 = vec3( 0.882, 0.812, 0.188 ); }
  else if ( idx == 7 ) { c0 = vec3( 0.882, 0.812, 0.188 ); c1 = vec3( 0.882, 0.188, 0.812 ); }
  else if ( idx == 8 ) { c0 = vec3( 0.882, 0.188, 0.812 ); c1 = vec3( 0.812, 0.188, 0.882 ); }
  else if ( idx == 9 ) { c0 = vec3( 0.812, 0.188, 0.882 ); c1 = vec3( 0.188, 0.882, 0.812 ); }
  else if ( idx == 10 ) { c0 = vec3( 0.188, 0.882, 0.812 ); c1 = vec3( 0.188, 0.882, 0.188 ); }
  else { c0 = vec3( 0.188, 0.882, 0.188 ); c1 = vec3( 1.000, 0.451, 0.000 ); }
  return mix( c0, c1, smoothstep( 0.0, 1.0, f ) );
}

void main() {
  vec3 dir = normalize( vDir );
  float y = dir.y;

  // Smooth sky zenith -> misty HDR horizon -> street-bounce ground hemisphere
  float skyT = pow( clamp( y, 0.0, 1.0 ), 0.52 );
  vec3 upperCol = mix( uHorizonColor * uHorizonHdr, uZenithColor, skyT );

  float groundT = pow( clamp( -y, 0.0, 1.0 ), 0.58 );
  float horizonBounceBand = exp( -abs( y + 0.04 ) * 8.5 );
  vec3 lowerCol = mix( uHorizonColor * ( uHorizonHdr * 0.72 ), uGroundColor, groundT );
  lowerCol += uBounceColor * horizonBounceBand * 0.65;

  vec3 col = y >= 0.0 ? upperCol : lowerCol;

  // Directional twilight / sunset horizon glow lobe
  float sunAmt = max( dot( dir, normalize( uSunDir ) ), 0.0 );
  float horizonMask = exp( -abs( y - 0.08 ) * 4.2 );
  col += uSunGlowColor * ( pow( sunAmt, 3.5 ) * 0.55 + pow( sunAmt, 14.0 ) * 0.85 ) * uSunGlowStrength * ( 0.45 + 0.55 * horizonMask );

  // GHOST_TERM (phosphor): crisp emerald/cyan meridian grid bands
  if ( uPhosphorGrid > 0.01 ) {
    float az = atan( dir.z, dir.x ) / 6.2831853 + 0.5;
    float el = asin( clamp( y, -1.0, 1.0 ) ) / 3.14159265 + 0.5;
    float mAz = smoothstep( 0.94, 0.995, cos( az * 6.2831853 * 16.0 ) * 0.5 + 0.5 );
    float mEl = smoothstep( 0.94, 0.995, cos( el * 6.2831853 * 10.0 ) * 0.5 + 0.5 );
    vec3 gridCol = mix( vec3( 0.0, 1.0, 0.4 ), vec3( 0.0, 0.94, 1.0 ), clamp( y * 0.5 + 0.5, 0.0, 1.0 ) );
    col += gridCol * max( mAz, mEl ) * 0.85 * uPhosphorGrid;
  }

  // OG_2024 (legacy): 12-stop April 2024 rainbow horizon studio dome
  if ( uLegacyRainbow > 0.01 ) {
    float az = atan( dir.z, dir.x ) / 6.2831853 + 0.5;
    vec3 rainbow = sampleLegacyRainbow( az + y * 0.22 );
    float band = exp( -pow( ( y - 0.10 ) * 3.1, 2.0 ) );
    col += rainbow * ( 0.42 + 1.25 * band ) * uLegacyRainbow;
  }

  gl_FragColor = vec4( max( col, vec3( 0.0 ) ), 1.0 );
}
`;

const LIGHT_CARD_VERT = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}
`;

const LIGHT_CARD_FRAG = /* glsl */ `
precision highp float;

varying vec2 vUv;

uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uIntensity;
uniform float uWindowStripes;

void main() {
  // Smooth optical studio softbox edge feathering (prevents harsh polygon reflection edges)
  vec2 edge = smoothstep( vec2( 0.0 ), vec2( 0.18, 0.16 ), vUv ) *
              smoothstep( vec2( 0.0 ), vec2( 0.18, 0.16 ), vec2( 1.0 ) - vUv );
  float mask = edge.x * edge.y;

  // Optional architectural curtain-wall floor band modulation for skyscraper reflection panels
  float stripes = 1.0;
  if ( uWindowStripes > 0.5 ) {
    float floorBand = 0.55 + 0.45 * smoothstep( -0.2, 0.6, sin( vUv.y * 62.8318 ) );
    float mullion = 0.72 + 0.28 * smoothstep( -0.3, 0.5, sin( vUv.x * 37.699 ) );
    stripes = floorBand * mullion;
  }

  vec3 col = mix( uColorA, uColorB, clamp( vUv.y, 0.0, 1.0 ) ) * ( uIntensity * stripes * mask );
  if ( mask < 0.002 ) discard;

  gl_FragColor = vec4( col, mask );
}
`;

/**
 * Mode-specific procedural IBL dome + HDR reflection light-card recipes.
 */
function getEnvRecipes() {
  const rainbowCards = LEGACY_RAINBOW_HEX.map((hex, idx) => {
    const angle = (idx / LEGACY_RAINBOW_HEX.length) * Math.PI * 2;
    const radius = 28;
    const nextHex = LEGACY_RAINBOW_HEX[(idx + 1) % LEGACY_RAINBOW_HEX.length];
    return {
      x: Math.cos(angle) * radius,
      y: 7.5 + (idx % 3) * 2.5,
      z: Math.sin(angle) * radius,
      w: 11.5,
      h: 16.0,
      colorA: hex,
      colorB: nextHex,
      intensity: 1.35,
      stripes: 0,
    };
  });

  return {
    // 01 // NIGHT_CITY — SHUTO / EDENFALL misty blue-slate twilight + golden-amber street bounce
    voltage: {
      zenith: "#3a5270",
      horizon: "#8ba4bc",
      ground: "#1d2736",
      bounce: "#ff9447",
      sunGlow: "#ffc488",
      sunDir: [0.38, 0.22, -0.9],
      horizonHdr: 1.05,
      sunGlowStrength: 0.68,
      phosphorGrid: 0.0,
      legacyRainbow: 0.0,
      cards: [
        // Warm golden-amber & coral-red street-level shopfront / lamp horizon bounce strips
        { x: -24, y: 3.6, z: -10, w: 26, h: 6.5, colorA: "#ffaa55", colorB: "#ffd29e", intensity: 1.25, stripes: 0 },
        { x: 24, y: 3.6, z: -8, w: 26, h: 6.5, colorA: "#ff5533", colorB: "#ffaa55", intensity: 1.18, stripes: 0 },
        { x: -22, y: 3.4, z: 18, w: 22, h: 5.8, colorA: "#ff8844", colorB: "#ffd099", intensity: 1.12, stripes: 0 },
        { x: 22, y: 3.4, z: 18, w: 22, h: 5.8, colorA: "#ffaa55", colorB: "#ffe2bd", intensity: 1.12, stripes: 0 },
        // Cool slate-cyan & warm interior office high-rise curtain-wall reflection panels
        { x: -28, y: 17, z: -18, w: 15, h: 24, colorA: "#ffd8a6", colorB: "#8ec5e8", intensity: 1.15, stripes: 1 },
        { x: 28, y: 18, z: -16, w: 15, h: 25, colorA: "#6ad8e8", colorB: "#b6d8f2", intensity: 1.12, stripes: 1 },
        { x: -28, y: 16, z: 14, w: 14, h: 22, colorA: "#9dc6e6", colorB: "#ffe4bd", intensity: 1.08, stripes: 1 },
        { x: 28, y: 16, z: 14, w: 14, h: 22, colorA: "#ffb870", colorB: "#8fb8dc", intensity: 1.08, stripes: 1 },
        // Overhead misty twilight sky ribbon (gives curved car roof, hood & rear deck continuous sheen)
        { x: 0, y: 34, z: -10, w: 22, h: 42, colorA: "#9cb8d4", colorB: "#d0e2f5", intensity: 1.05, stripes: 0, lookDown: true },
        // Distant north vanishing-point twilight glow card
        { x: 0, y: 10, z: -34, w: 28, h: 16, colorA: "#ffbe82", colorB: "#94b4d1", intensity: 1.05, stripes: 0 },
      ],
    },

    // 02 // NEO_TOKYO — Moody indigo-blue rain sky + electric cyan & magenta skyscraper cards
    nocturne: {
      zenith: "#142442",
      horizon: "#32527a",
      ground: "#0c1526",
      bounce: "#1a4d7a",
      sunGlow: "#00e5ff",
      sunDir: [-0.25, 0.25, -0.93],
      horizonHdr: 1.08,
      sunGlowStrength: 0.72,
      phosphorGrid: 0.0,
      legacyRainbow: 0.0,
      cards: [
        { x: -25, y: 13, z: -14, w: 16, h: 24, colorA: "#00e5ff", colorB: "#6ceeff", intensity: 1.5, stripes: 1 },
        { x: 25, y: 14, z: -12, w: 16, h: 25, colorA: "#ff2a85", colorB: "#ff7eb6", intensity: 1.45, stripes: 1 },
        { x: -25, y: 12, z: 16, w: 15, h: 22, colorA: "#ff2a85", colorB: "#00e5ff", intensity: 1.32, stripes: 1 },
        { x: 25, y: 12, z: 16, w: 15, h: 22, colorA: "#00e5ff", colorB: "#5498ff", intensity: 1.36, stripes: 1 },
        { x: 0, y: 4.5, z: -32, w: 24, h: 10, colorA: "#00e5ff", colorB: "#ff2a85", intensity: 1.3, stripes: 0 },
        { x: 0, y: 34, z: -6, w: 18, h: 40, colorA: "#3c6ba3", colorB: "#7ce8ff", intensity: 1.05, stripes: 0, lookDown: true },
      ],
    },

    // 03 // GHOST_TERM — Dark obsidian-emerald dome + crisp emerald/cyan meridian light strips
    phosphor: {
      zenith: "#03120b",
      horizon: "#0a3320",
      ground: "#020a06",
      bounce: "#00b85c",
      sunGlow: "#00ff66",
      sunDir: [0.0, 0.3, -0.95],
      horizonHdr: 1.05,
      sunGlowStrength: 0.6,
      phosphorGrid: 1.0,
      legacyRainbow: 0.0,
      cards: [
        { x: -26, y: 12, z: -12, w: 5.5, h: 26, colorA: "#00ff66", colorB: "#00f0ff", intensity: 2.0, stripes: 0 },
        { x: 26, y: 12, z: -12, w: 5.5, h: 26, colorA: "#00f0ff", colorB: "#00ff66", intensity: 2.0, stripes: 0 },
        { x: -26, y: 12, z: 14, w: 5.0, h: 24, colorA: "#00ff66", colorB: "#00c88a", intensity: 1.75, stripes: 0 },
        { x: 26, y: 12, z: 14, w: 5.0, h: 24, colorA: "#00f0ff", colorB: "#00ff66", intensity: 1.75, stripes: 0 },
        { x: 0, y: 34, z: 0, w: 8.0, h: 44, colorA: "#00ff66", colorB: "#00f0ff", intensity: 1.6, stripes: 0, lookDown: true },
      ],
    },

    // 00 // OG_2024 — Glossy studio dome with 12-stop April 2024 rainbow bands + overhead softboxes
    legacy: {
      zenith: "#180d36",
      horizon: "#3a1c63",
      ground: "#0d081c",
      bounce: "#cf13e1",
      sunGlow: "#30e1cf",
      sunDir: [0.2, 0.28, -0.94],
      horizonHdr: 1.18,
      sunGlowStrength: 0.9,
      phosphorGrid: 0.0,
      legacyRainbow: 1.0,
      cards: [
        ...rainbowCards,
        { x: -7, y: 34, z: 0, w: 10, h: 42, colorA: "#fff6eb", colorB: "#d6f6ff", intensity: 1.35, stripes: 0, lookDown: true },
        { x: 7, y: 34, z: 0, w: 10, h: 42, colorA: "#f7e8ff", colorB: "#fff8f0", intensity: 1.25, stripes: 0, lookDown: true },
      ],
    },
  };
}

/**
 * Builds and bakes 4 mode-specific procedural HDR `PMREMGenerator` environment maps.
 *
 * @param {typeof import('three')} THREE - Three.js namespace.
 * @param {import('three').WebGLRenderer} renderer - Active WebGL2 renderer.
 * @returns {{
 *   applyMode: (scene: import('three').Scene, modeId: string, intensityOverride?: number) => import('three').Texture | null,
 *   getEnvMap: (modeId: string) => import('three').Texture | null,
 *   dispose: () => void
 * }}
 */
export function createEnvironmentSystem(THREE, renderer) {
  /** @type {Record<string, import('three').WebGLRenderTarget>} */
  const bakedTargets = Object.create(null);
  let disposed = false;

  if (renderer && typeof THREE?.PMREMGenerator === "function") {
    const pmrem = new THREE.PMREMGenerator(renderer);
    if (typeof pmrem.compileEquirectangularShader === "function") {
      pmrem.compileEquirectangularShader();
    }
    if (typeof pmrem.compileCubemapShader === "function") {
      pmrem.compileCubemapShader();
    }

    const domeGeom = new THREE.SphereGeometry(58, 40, 24);
    const cardGeom = new THREE.PlaneGeometry(1, 1);
    const recipes = getEnvRecipes();
    const origin = new THREE.Vector3(0, 2.0, 0);

    for (let i = 0; i < MODE_IDS.length; i += 1) {
      const modeId = MODE_IDS[i];
      const recipe = recipes[modeId] || recipes.voltage;
      const envScene = new THREE.Scene();
      const tempMaterials = [];

      const domeMat = new THREE.ShaderMaterial({
        vertexShader: ENV_DOME_VERT,
        fragmentShader: ENV_DOME_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          uZenithColor: { value: new THREE.Color(recipe.zenith) },
          uHorizonColor: { value: new THREE.Color(recipe.horizon) },
          uGroundColor: { value: new THREE.Color(recipe.ground) },
          uBounceColor: { value: new THREE.Color(recipe.bounce) },
          uSunGlowColor: { value: new THREE.Color(recipe.sunGlow) },
          uSunDir: { value: new THREE.Vector3(...recipe.sunDir) },
          uHorizonHdr: { value: recipe.horizonHdr },
          uSunGlowStrength: { value: recipe.sunGlowStrength },
          uPhosphorGrid: { value: recipe.phosphorGrid },
          uLegacyRainbow: { value: recipe.legacyRainbow },
        },
      });
      tempMaterials.push(domeMat);

      const domeMesh = new THREE.Mesh(domeGeom, domeMat);
      envScene.add(domeMesh);

      for (let c = 0; c < recipe.cards.length; c += 1) {
        const card = recipe.cards[c];
        const cardMat = new THREE.ShaderMaterial({
          vertexShader: LIGHT_CARD_VERT,
          fragmentShader: LIGHT_CARD_FRAG,
          side: THREE.DoubleSide,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
          uniforms: {
            uColorA: { value: new THREE.Color(card.colorA) },
            uColorB: { value: new THREE.Color(card.colorB) },
            uIntensity: { value: card.intensity },
            uWindowStripes: { value: card.stripes ? 1.0 : 0.0 },
          },
        });
        tempMaterials.push(cardMat);

        const mesh = new THREE.Mesh(cardGeom, cardMat);
        mesh.position.set(card.x, card.y, card.z);
        if (card.lookDown) {
          mesh.rotation.x = Math.PI * 0.5;
        } else {
          mesh.lookAt(origin);
        }
        mesh.scale.set(card.w, card.h, 1);
        envScene.add(mesh);
      }

      // Bake HDR GGX-prefiltered PMREM cubemap (near=0.1, far=100 encloses radius=58 dome)
      bakedTargets[modeId] = pmrem.fromScene(envScene, 0, 0.1, 100);

      for (let m = 0; m < tempMaterials.length; m += 1) {
        tempMaterials[m].dispose();
      }
    }

    domeGeom.dispose();
    cardGeom.dispose();
    pmrem.dispose();
  }

  /**
   * Returns the pre-baked PMREM environment `THREE.Texture` for `modeId`.
   *
   * @param {string} modeId
   * @returns {import('three').Texture | null}
   */
  function getEnvMap(modeId) {
    if (disposed) return null;
    const preset = getModePreset(modeId);
    const target = bakedTargets[preset.id] || bakedTargets.voltage;
    return target ? target.texture : null;
  }

  /**
   * Applies the pre-baked PMREM environment texture and `envIntensity` for `modeId` to `scene`.
   *
   * @param {import('three').Scene} scene
   * @param {string} modeId
   * @param {number} [intensityOverride]
   * @returns {import('three').Texture | null}
   */
  function applyMode(scene, modeId, intensityOverride) {
    if (disposed || !scene) return null;
    const preset = getModePreset(modeId);
    const envTex = getEnvMap(preset.id);
    if (envTex) {
      scene.environment = envTex;
    }
    if ("environmentIntensity" in scene) {
      scene.environmentIntensity = Number.isFinite(intensityOverride)
        ? intensityOverride
        : preset.envIntensity;
    }
    return envTex;
  }

  /**
   * Disposes all pre-baked PMREM render targets.
   */
  function dispose() {
    if (disposed) return;
    disposed = true;
    const keys = Object.keys(bakedTargets);
    for (let i = 0; i < keys.length; i += 1) {
      const target = bakedTargets[keys[i]];
      if (target && typeof target.dispose === "function") {
        target.dispose();
      }
      delete bakedTargets[keys[i]];
    }
  }

  return {
    applyMode,
    getEnvMap,
    dispose,
  };
}
