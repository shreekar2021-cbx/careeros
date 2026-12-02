export const TRAJECTORY_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uScaleX;
  uniform vec2 uClearCenter;
  uniform vec2 uClearHalfSize;

  attribute float aProgress;
  attribute float aSpeed;
  attribute float aSize;
  attribute float aColorMix;
  attribute float aAlpha;
  attribute float aLane;
  attribute vec3 aOffset;
  attribute float aPhase;

  varying float vColorMix;
  varying float vAlpha;

  vec3 evaluateLane(float laneId, float t) {
    // 7 distinct sweeping horizon trajectory lanes + peripheral horizon arcs
    // Lanes 0..4: ascending asymmetric trajectories from lower-left/bottom toward upper-right horizon
    // Lane 5: wide subtle upper orbital horizon filament
    // Lane 6: deep spatial background scatter
    if (laneId < 0.5) {
      float x = mix(-5.4, 3.9, pow(t, 0.92));
      float y = -2.35 + 4.15 * smoothstep(0.0, 1.0, t) - 0.55 * sin(t * 3.14159);
      float z = mix(1.05, -2.55, t);
      return vec3(x, y, z);
    } else if (laneId < 1.5) {
      float x = mix(-4.8, 4.2, pow(t, 0.96));
      float y = -2.75 + 4.40 * pow(t, 1.15);
      float z = mix(0.65, -2.95, t);
      return vec3(x, y, z);
    } else if (laneId < 2.5) {
      float x = mix(-3.6, 4.5, t);
      float y = -2.95 + 4.50 * pow(t, 1.32);
      float z = mix(-0.35, -3.40, t);
      return vec3(x, y, z);
    } else if (laneId < 3.5) {
      float x = mix(-5.6, 3.6, pow(t, 0.85));
      float y = -1.75 + 3.75 * smoothstep(0.0, 1.0, t) + 0.35 * sin(t * 3.14159);
      float z = mix(-0.6, -2.8, t);
      return vec3(x, y, z);
    } else if (laneId < 4.5) {
      float x = mix(-0.6, 4.8, pow(t, 0.88));
      float y = -3.05 + 4.65 * pow(t, 1.18);
      float z = mix(1.2, -2.4, t);
      return vec3(x, y, z);
    } else if (laneId < 5.5) {
      float x = mix(-5.8, 4.4, t);
      float y = 2.05 + 0.65 * sin(t * 3.14159) - 0.35 * t;
      float z = mix(-4.4, -2.7, t);
      return vec3(x, y, z);
    } else {
      return vec3(0.0, 0.0, -3.5);
    }
  }

  void main() {
    // Freeze uTime in the engine when paused so particles stay at exact current coordinates
    float t = aLane < 5.5 ? fract(aProgress + uTime * aSpeed) : aProgress;

    vec3 basePos = evaluateLane(aLane, t);

    float convergence = aLane < 5.5 ? mix(1.18, 0.24, smoothstep(0.15, 0.98, t)) : 1.0;

    vec3 drift = vec3(
      sin(uTime * 0.42 + aPhase) * 0.09,
      cos(uTime * 0.36 + aPhase * 1.37) * 0.08,
      sin(uTime * 0.28 + aPhase * 0.73) * 0.11
    ) * (aLane < 5.5 ? mix(0.95, 0.35, t) : 1.15);

    vec3 worldPos = basePos + aOffset * convergence + drift;
    worldPos.x *= uScaleX;

    vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float depthScale = 22.0 / max(-mvPosition.z, 2.0);
    gl_PointSize = clamp(aSize * depthScale * uPixelRatio, 1.25, 11.0 * uPixelRatio);

    float streamEdgeFade = aLane < 5.5
      ? smoothstep(0.0, 0.10, t) * (1.0 - smoothstep(0.88, 1.0, t))
      : 1.0;

    // Responsive rounded-box clearing mask measured from actual hero/route content bounds
    vec2 ndc = gl_Position.xy / max(gl_Position.w, 0.001);
    vec2 rel = abs(ndc - uClearCenter);
    vec2 halfSize = max(uClearHalfSize, vec2(0.18, 0.14));
    vec2 q = max(rel - halfSize * 0.72, vec2(0.0)) / max(halfSize * 0.48, vec2(0.05));
    float boxDist = length(q);
    float contrastClearing = mix(0.05, 1.0, smoothstep(0.0, 1.35, boxDist));

    vColorMix = aColorMix + (aLane < 4.5 ? 0.18 * smoothstep(0.55, 0.95, t) : 0.0);
    vAlpha = aAlpha * streamEdgeFade * contrastClearing;
  }
`;

export const TRAJECTORY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uIntensity;

  varying float vColorMix;
  varying float vAlpha;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float distSq = dot(centered, centered);
    if (distSq > 0.25) discard;

    float core = exp(-distSq * 24.0);
    float halo = exp(-distSq * 8.5) * 0.45;
    float falloff = core + halo;

    vec3 coolSlate = vec3(0.56, 0.74, 0.91);
    vec3 iceWhite = vec3(0.88, 0.93, 0.98);
    vec3 warmAmber = vec3(0.92, 0.74, 0.46);

    float clampedMix = clamp(vColorMix, 0.0, 1.0);
    vec3 coolColor = mix(coolSlate, iceWhite, smoothstep(0.0, 0.65, clampedMix));
    vec3 finalColor = mix(coolColor, warmAmber, smoothstep(0.62, 1.0, clampedMix));

    float alpha = falloff * vAlpha * uIntensity;
    if (alpha < 0.004) discard;

    gl_FragColor = vec4(finalColor, alpha);
  }
`;
