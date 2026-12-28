/**
 * @fileoverview Three.js r188 HDR Post-Processing Pipeline:
 * `RenderPass` -> `UnrealBloomPass` (viewport/quality-scaled) -> `CyberPostPass` (`ShaderPass`) -> `OutputPass`.
 *
 * Color-management verified against Three.js r188 (`WebGLPrograms.js` & `OutputPass.js`):
 * - Offscreen `EffectComposer` buffers (`HalfFloatType`) suppress material-level tone mapping
 *   and keep linear working color space so HDR emissives (> 1.0) drive `UnrealBloomPass` cleanly.
 * - `CyberPostPass` applies natural cinematic dusk grading (cool slate-blue shadow depth +
 *   delicate warm highlight balance in `voltage`, restrained natural saturation, subtle vignette,
 *   nitro/transition chromatic dispersion, and `GHOST_TERM` CRT micro-scanlines) strictly in
 *   linear HDR without highlight washout.
 * - `OutputPass` performs ACES Filmic tone mapping and linear-to-sRGB OETF conversion ONCE
 *   at the final screen output (zero double tone-mapping or double-gamma wash-out).
 */

import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { WORLD_MODE_PRESETS, createSharedUniforms } from "./contracts.js";

const CYBER_POST_VERTEX = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}
`;

const CYBER_POST_FRAGMENT = /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec2 uResolution;
uniform float uTime;
uniform float uBoost;
uniform float uTxPulse;
uniform float uSpeedNorm;
uniform float uDuskGradeMix;
uniform float uWireframeMix;
uniform float uIridescentMix;
uniform vec3 uAccentPrimary;
uniform vec3 uAccentSecondary;

varying vec2 vUv;

void main() {
  vec2 centered = vUv - 0.5;
  float aspect = uResolution.x / max( uResolution.y, 1.0 );
  vec2 aspectVec = centered * vec2( aspect, 1.0 );
  float radialDist = length( aspectVec );
  float edgeWeight = dot( centered, centered ) * 4.0;

  // 1. Optical Lens Micro-Dispersion:
  //    Razor-sharp center & edges at idle (0.00055), surging radially under nitro boost / mode transition
  float boostAmt = clamp( uBoost, 0.0, 1.5 );
  float txAmt = clamp( uTxPulse, 0.0, 1.5 );
  float caStrength =
    0.00055 * edgeWeight +
    0.0078 * boostAmt * ( 0.22 + 0.78 * edgeWeight ) +
    0.0100 * txAmt * ( 0.32 + 0.68 * edgeWeight );

  vec2 caOffset = centered * caStrength;
  vec2 uvR = clamp( vUv + caOffset, vec2( 0.001 ), vec2( 0.999 ) );
  vec2 uvG = clamp( vUv, vec2( 0.001 ), vec2( 0.999 ) );
  vec2 uvB = clamp( vUv - caOffset, vec2( 0.001 ), vec2( 0.999 ) );

  float r = texture2D( tDiffuse, uvR ).r;
  float g = texture2D( tDiffuse, uvG ).g;
  float b = texture2D( tDiffuse, uvB ).b;
  vec3 col = max( vec3( r, g, b ), vec3( 0.0 ) );

  // Subtle mode-transition holographic optic wave accent
  if ( txAmt > 0.005 ) {
    float pulseRing = exp( -pow( ( radialDist - ( 1.0 - txAmt ) * 1.15 ) * 6.5, 2.0 ) ) * txAmt;
    col += mix( uAccentPrimary, uAccentSecondary, 0.45 ) * ( pulseRing * 0.08 );
  }

  // 2. Natural Cinematic Color Grading (SHUTO dusk slate-blue shadow depth + warm highlight balance)
  float luma = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) );
  float duskAmt = clamp( uDuskGradeMix, 0.0, 1.0 ) * ( 1.0 - clamp( uWireframeMix + uIridescentMix, 0.0, 1.0 ) );

  if ( duskAmt > 0.005 ) {
    float hiWeight = smoothstep( 0.06, 0.72, luma );
    vec3 slateShadows = vec3( 0.955, 0.988, 1.042 );
    vec3 warmHighlights = vec3( 1.022, 1.004, 0.976 );
    vec3 splitTone = mix( slateShadows, warmHighlights, hiWeight );
    col *= mix( vec3( 1.0 ), splitTone, duskAmt );
  }

  // Restrained, photorealistic saturation (zero synthetic neon oversaturation)
  float satBoost = 1.032 + 0.02 * clamp( uIridescentMix, 0.0, 1.0 );
  luma = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) );
  col = max( mix( vec3( luma ), col, satBoost ), vec3( 0.0 ) );

  // Balanced filmic shadow contrast (preserves atmospheric twilight mist detail without crushing blacks)
  vec3 shadowCurve = col / ( col + vec3( 0.16 ) );
  col *= mix( vec3( 0.95 ), vec3( 1.0 ), shadowCurve );

  // Smooth highlight headroom rolloff before OutputPass ACES Filmic tone mapping
  vec3 excess = max( col - vec3( 0.96 ), vec3( 0.0 ) );
  col = min( col, vec3( 0.96 ) ) + excess / ( vec3( 1.0 ) + excess * 0.45 );

  // 3. Crisp Subtle CRT Phosphor Scanline Micro-Texture (strictly gated by uWireframeMix in GHOST_TERM)
  float wireAmt = clamp( uWireframeMix, 0.0, 1.0 );
  if ( wireAmt > 0.001 ) {
    float scanRow = sin( vUv.y * uResolution.y * 1.5707963 );
    float scanline = 1.0 - wireAmt * ( 0.072 * ( 0.5 - 0.5 * scanRow ) );
    float refreshBar = 1.0 - wireAmt * 0.028 * ( 1.0 - exp( -pow( fract( vUv.y + uTime * 0.09 ) - 0.5, 2.0 ) * 110.0 ) );
    col *= scanline * refreshBar;
  }

  // 4. Peripheral High-Speed Radial Anime Speed-Lines (strictly gated above ~85 MPH / Nitro)
  float spdAmt = clamp( uSpeedNorm, 0.0, 1.0 );
  if ( spdAmt > 0.02 ) {
    float ang = atan( aspectVec.y, aspectVec.x );
    float streakA = pow( max( 0.0, sin( ang * 34.0 + floor( uTime * 18.0 ) * 1.7 ) ), 18.0 );
    float streakB = pow( max( 0.0, sin( ang * 58.0 - uTime * 24.0 ) ), 24.0 );
    float radialMask = smoothstep( 0.42, 0.92, radialDist );
    float speedLine = ( streakA * 0.65 + streakB * 0.55 ) * radialMask * spdAmt;
    vec3 lineColor = mix( vec3( 0.85, 0.95, 1.0 ), uAccentPrimary, 0.45 );
    col += lineColor * min( speedLine * 0.22, 0.14 * spdAmt );
  }

  // 5. Subtle Natural Lens Vignette framing the boulevard
  float vigRadius = length( centered * vec2( 1.12, 1.0 ) );
  float vigStrength = 0.22 + 0.08 * clamp( boostAmt, 0.0, 1.0 );
  float vignette = 1.0 - smoothstep( 0.34, 1.02, vigRadius ) * vigStrength;
  col *= vignette;

  gl_FragColor = vec4( clamp( col, vec3( 0.0 ), vec3( 3.2 ) ), 1.0 );
}
`;

/**
 * Resolves quality tier (`'high' | 'medium' | 'low' | number`) to bloom enablement and resolution scale.
 *
 * @param {'high' | 'medium' | 'low' | number} tier
 * @returns {{ bloomEnabled: boolean, bloomScale: number }}
 */
function resolvePostQuality(tier) {
  if (tier === "low") {
    return { bloomEnabled: false, bloomScale: 0.4 };
  }
  if (tier === "medium") {
    return { bloomEnabled: true, bloomScale: 0.65 };
  }
  if (tier === "high" || tier === undefined || tier === null) {
    return { bloomEnabled: true, bloomScale: 1.0 };
  }
  if (typeof tier === "number" && Number.isFinite(tier)) {
    if (tier <= 0.32) {
      return { bloomEnabled: false, bloomScale: 0.4 };
    }
    if (tier < 0.78) {
      return { bloomEnabled: true, bloomScale: 0.65 };
    }
    return { bloomEnabled: true, bloomScale: 1.0 };
  }
  return { bloomEnabled: true, bloomScale: 1.0 };
}

/**
 * Configures the Three.js `EffectComposer` post-processing chain (`RenderPass` ->
 * `UnrealBloomPass` -> `CyberPostPass` -> `OutputPass`) with quality tier scaling.
 *
 * @type {import('./contracts.js').CreatePostPipelineFn}
 */
export function createPostPipeline(THREE, renderer, scene, camera, sharedUniforms) {
  const shared = sharedUniforms || createSharedUniforms();
  const initialPreset = WORLD_MODE_PRESETS.voltage;

  // Ensure ACES + sRGB are enabled on the renderer so OutputPass performs single-pass tone mapping + OETF
  if (renderer) {
    if (renderer.toneMapping === undefined || renderer.toneMapping === THREE.NoToneMapping) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
    }
    if (!Number.isFinite(renderer.toneMappingExposure) || renderer.toneMappingExposure <= 0) {
      renderer.toneMappingExposure = 1.0;
    }
    if (!renderer.outputColorSpace) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    }
  }

  const sizeVec = new THREE.Vector2(1280, 720);
  if (renderer && typeof renderer.getSize === "function") {
    renderer.getSize(sizeVec);
  }
  let logicalWidth = Math.max(1, Math.floor(sizeVec.x || 1280));
  let logicalHeight = Math.max(1, Math.floor(sizeVec.y || 720));
  let pixelRatio =
    renderer && typeof renderer.getPixelRatio === "function"
      ? Math.max(0.5, renderer.getPixelRatio() || 1)
      : 1;

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(pixelRatio);

  // 1. Scene beauty pass (renders linear HDR into EffectComposer HalfFloatType buffer)
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // 2. HDR UnrealBloomPass tuned from modePreset
  const effW = Math.max(2, Math.round(logicalWidth * pixelRatio));
  const effH = Math.max(2, Math.round(logicalHeight * pixelRatio));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(effW, effH),
    initialPreset.bloomStrength,
    initialPreset.bloomRadius,
    initialPreset.bloomThreshold
  );
  composer.addPass(bloomPass);

  // 3. Custom CyberPostPass (optical CA, natural twilight split-tone grade, CRT scanlines, vignette)
  const cyberShader = {
    name: "CyberPostShader",
    uniforms: {
      tDiffuse: { value: null },
      uResolution: { value: new THREE.Vector2(effW, effH) },
      uTime: { value: 0 },
      uBoost: { value: 0 },
      uTxPulse: { value: 0 },
      uSpeedNorm: { value: 0 },
      uDuskGradeMix: { value: 1.0 },
      uWireframeMix: { value: initialPreset.wireframeMix },
      uIridescentMix: { value: initialPreset.iridescentMix },
      uAccentPrimary: { value: new THREE.Color(initialPreset.accentPrimary) },
      uAccentSecondary: { value: new THREE.Color(initialPreset.accentSecondary) },
    },
    vertexShader: CYBER_POST_VERTEX,
    fragmentShader: CYBER_POST_FRAGMENT,
  };

  const cyberPass = new ShaderPass(cyberShader);
  cyberPass.material.toneMapped = false;

  // Bind shared uniform references directly so mode transitions & boost pulses stay in O(1) sync
  cyberPass.uniforms.uTime = shared.uTime;
  cyberPass.uniforms.uWireframeMix = shared.uWireframeMix;
  cyberPass.uniforms.uIridescentMix = shared.uIridescentMix;
  cyberPass.uniforms.uAccentPrimary = shared.uAccentPrimary;
  cyberPass.uniforms.uAccentSecondary = shared.uAccentSecondary;

  composer.addPass(cyberPass);

  // 4. Final OutputPass (single ACESFilmicToneMapping + linear-to-sRGB transfer to screen)
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  let qualityState = resolvePostQuality("high");

  function applyBloomResolution() {
    const scaledW = Math.max(2, Math.round(logicalWidth * pixelRatio * qualityState.bloomScale));
    const scaledH = Math.max(2, Math.round(logicalHeight * pixelRatio * qualityState.bloomScale));
    bloomPass.enabled = qualityState.bloomEnabled;
    bloomPass.setSize(scaledW, scaledH);
  }

  applyBloomResolution();

  /**
   * Resizes the composer and internal bloom/post buffers cleanly.
   *
   * @param {number} w - Logical viewport width in CSS pixels.
   * @param {number} h - Logical viewport height in CSS pixels.
   * @param {number} [pr] - Device pixel ratio.
   */
  function setSize(w, h, pr) {
    logicalWidth = Math.max(1, Math.floor(Number.isFinite(w) && w > 0 ? w : logicalWidth));
    logicalHeight = Math.max(1, Math.floor(Number.isFinite(h) && h > 0 ? h : logicalHeight));
    if (Number.isFinite(pr) && pr > 0) {
      pixelRatio = pr;
    } else if (renderer && typeof renderer.getPixelRatio === "function") {
      pixelRatio = Math.max(0.5, renderer.getPixelRatio() || 1);
    }

    composer.setPixelRatio(pixelRatio);
    composer.setSize(logicalWidth, logicalHeight);

    const curEffW = Math.max(2, Math.round(logicalWidth * pixelRatio));
    const curEffH = Math.max(2, Math.round(logicalHeight * pixelRatio));
    cyberPass.uniforms.uResolution.value.set(curEffW, curEffH);

    // Re-apply tier-scaled bloom dimensions after EffectComposer.setSize
    applyBloomResolution();
  }

  /**
   * Sets post-processing quality tier (`'high' | 'medium' | 'low'` or numeric `0..1`).
   * Disables `UnrealBloomPass` cleanly on `'low'` and scales bloom resolution on `'medium'`.
   *
   * @param {'high' | 'medium' | 'low' | number} tier
   */
  function setQuality(tier) {
    qualityState = resolvePostQuality(tier);
    applyBloomResolution();
  }

  /**
   * Updates bloom thresholds/strengths, dusk film grading mix, and boost/transition uniforms.
   *
   * @param {number} dt
   * @param {number} time
   * @param {import('./contracts.js').WorldModePreset} [modePreset]
   * @param {number} [boostAmount=0]
   * @param {number} [txPulse=0]
   * @param {number} [speedNorm=0]
   */
  function update(dt, time, modePreset, boostAmount = 0, txPulse = 0, speedNorm = 0) {
    if (!sharedUniforms && Number.isFinite(time)) {
      shared.uTime.value = time;
    }

    const preset = modePreset || WORLD_MODE_PRESETS.voltage;
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0.016;
    const alpha = 1.0 - Math.exp(-14.0 * safeDt);

    const sharedBoost = Number.isFinite(shared.uBoostIntensity?.value)
      ? shared.uBoostIntensity.value
      : 0;
    const activeBoost = Math.max(
      0,
      Number.isFinite(boostAmount) ? Math.max(boostAmount, sharedBoost) : sharedBoost
    );
    const activeTx = Math.max(0, Number.isFinite(txPulse) ? txPulse : 0);

    const baseStrength = Number.isFinite(preset.bloomStrength)
      ? preset.bloomStrength
      : initialPreset.bloomStrength;
    const targetStrength = baseStrength + activeBoost * 0.035 + activeTx * 0.06;
    const targetThreshold = Number.isFinite(preset.bloomThreshold)
      ? preset.bloomThreshold
      : initialPreset.bloomThreshold;
    const targetRadius = Number.isFinite(preset.bloomRadius)
      ? preset.bloomRadius
      : initialPreset.bloomRadius;

    bloomPass.strength += (targetStrength - bloomPass.strength) * alpha;
    bloomPass.threshold += (targetThreshold - bloomPass.threshold) * alpha;
    bloomPass.radius += (targetRadius - bloomPass.radius) * alpha;

    const targetDuskGrade =
      preset.id === "voltage" || preset.index === 0
        ? 1.0
        : preset.id === "nocturne" || preset.index === 1
          ? 0.45
          : 0.0;
    cyberPass.uniforms.uDuskGradeMix.value +=
      (targetDuskGrade - cyberPass.uniforms.uDuskGradeMix.value) * alpha;

    cyberPass.uniforms.uBoost.value += (activeBoost - cyberPass.uniforms.uBoost.value) * 0.35;
    cyberPass.uniforms.uTxPulse.value = activeTx;
    const targetSpeedNorm = Math.max(0, Math.min(1, Number.isFinite(speedNorm) ? speedNorm : 0));
    cyberPass.uniforms.uSpeedNorm.value +=
      (targetSpeedNorm - cyberPass.uniforms.uSpeedNorm.value) * alpha;
  }

  /**
   * Executes the post-processing pass chain.
   */
  function render() {
    composer.render();
  }

  /**
   * Frees all render targets, fullscreen quads, and pass materials.
   */
  function dispose() {
    if (typeof renderPass.dispose === "function") {
      renderPass.dispose();
    }
    bloomPass.dispose();
    cyberPass.dispose();
    outputPass.dispose();
    composer.dispose();
  }

  return {
    composer,
    bloomPass,
    cyberPass,
    setSize,
    setQuality,
    update,
    render,
    dispose,
  };
}
