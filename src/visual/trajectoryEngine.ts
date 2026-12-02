import * as THREE from 'three';
import {
  TRAJECTORY_FRAGMENT_SHADER,
  TRAJECTORY_VERTEX_SHADER,
} from './trajectoryShaders';

export interface ClearingBoundsNdc {
  centerX: number;
  centerY: number;
  halfWidth: number;
  halfHeight: number;
}

export interface TrajectoryEngineOptions {
  canvas: HTMLCanvasElement;
  container: HTMLElement;
  initialPaused: boolean;
  initialIntensity: number;
  initialClearingBounds: ClearingBoundsNdc;
  onReady?: () => void;
  onUnavailable?: () => void;
}

export interface TrajectoryEngineHandle {
  setPaused: (paused: boolean) => void;
  setIntensity: (intensity: number) => void;
  setClearingBounds: (bounds: ClearingBoundsNdc) => void;
  dispose: () => void;
}

const TOTAL_PARTICLES = 3400;
const REDUCED_DRAW_COUNT = 1850;
const BASE_PIXEL_RATIO_CAP = 1.75;

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Generates stratified, interleaved particles so reducing drawRange on slow
 * devices retains every trajectory lane, upper filament, and ambient dust.
 */
function createTrajectoryGeometry(): THREE.BufferGeometry {
  const rand = seededRandom(20261202);
  const geometry = new THREE.BufferGeometry();

  const positions = new Float32Array(TOTAL_PARTICLES * 3);
  const progress = new Float32Array(TOTAL_PARTICLES);
  const speed = new Float32Array(TOTAL_PARTICLES);
  const size = new Float32Array(TOTAL_PARTICLES);
  const colorMix = new Float32Array(TOTAL_PARTICLES);
  const alpha = new Float32Array(TOTAL_PARTICLES);
  const lane = new Float32Array(TOTAL_PARTICLES);
  const offset = new Float32Array(TOTAL_PARTICLES * 3);
  const phase = new Float32Array(TOTAL_PARTICLES);

  for (let i = 0; i < TOTAL_PARTICLES; i++) {
    // Stratified modulo pattern (period 20): 11 trajectory lane particles, 4 upper filament, 5 dust
    const stratum = i % 20;
    let laneId: number;

    if (stratum < 11) {
      laneId = i % 5;
    } else if (stratum < 15) {
      laneId = 5;
    } else {
      laneId = 6;
    }

    lane[i] = laneId;
    progress[i] = rand();
    phase[i] = rand() * Math.PI * 2;

    if (laneId < 5) {
      speed[i] = 0.014 + rand() * 0.022;
      const isWarmLead = laneId === 0 ? rand() < 0.24 : rand() < 0.12;
      colorMix[i] = isWarmLead ? 0.72 + rand() * 0.28 : 0.08 + rand() * 0.54;
      size[i] = isWarmLead ? 1.55 + rand() * 1.45 : 1.05 + rand() * 1.35;
      alpha[i] = isWarmLead ? 0.54 + rand() * 0.34 : 0.28 + rand() * 0.42;

      offset[i * 3] = (rand() - 0.5) * (laneId === 0 ? 0.65 : 1.05);
      offset[i * 3 + 1] = (rand() - 0.5) * 0.58;
      offset[i * 3 + 2] = (rand() - 0.5) * 0.95;
    } else if (laneId === 5) {
      speed[i] = 0.008 + rand() * 0.011;
      colorMix[i] = rand() < 0.10 ? 0.68 + rand() * 0.24 : 0.05 + rand() * 0.42;
      size[i] = 0.9 + rand() * 0.95;
      alpha[i] = 0.2 + rand() * 0.32;

      offset[i * 3] = (rand() - 0.5) * 0.8;
      offset[i * 3 + 1] = (rand() - 0.5) * 0.7;
      offset[i * 3 + 2] = (rand() - 0.5) * 1.1;
    } else {
      speed[i] = 0;
      colorMix[i] = rand() < 0.08 ? 0.75 : rand() * 0.45;
      size[i] = 0.7 + rand() * 0.85;
      alpha[i] = 0.1 + rand() * 0.24;

      offset[i * 3] = (rand() - 0.5) * 14.0;
      offset[i * 3 + 1] = (rand() - 0.5) * 9.0;
      offset[i * 3 + 2] = (rand() - 0.5) * 5.0;
    }
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geometry.setAttribute('aColorMix', new THREE.BufferAttribute(colorMix, 1));
  geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  geometry.setAttribute('aLane', new THREE.BufferAttribute(lane, 1));
  geometry.setAttribute('aOffset', new THREE.BufferAttribute(offset, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));

  return geometry;
}

export function createTrajectoryEngine(
  options: TrajectoryEngineOptions,
): TrajectoryEngineHandle {
  const {
    canvas,
    container,
    initialPaused,
    initialIntensity,
    initialClearingBounds,
    onReady,
    onUnavailable,
  } = options;

  let disposed = false;
  let paused = initialPaused;
  let targetIntensity = initialIntensity;
  let currentIntensity = initialIntensity;
  let rafId: number | null = null;
  let contextLost = false;
  let elapsedTime = 0;
  let lastFrameTimestamp = 0;
  let emaFrameMs = 16.7;
  let slowSampleCount = 0;
  let qualityTier: 0 | 1 | 2 = 0;
  let activePixelRatio = Math.min(window.devicePixelRatio || 1, BASE_PIXEL_RATIO_CAP);

  const pointerTarget = new THREE.Vector2(0, 0);
  const pointerCurrent = new THREE.Vector2(0, 0);
  const finePointerQuery = window.matchMedia('(pointer: fine)');

  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let geometry: THREE.BufferGeometry | null = null;
  let material: THREE.ShaderMaterial | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let listenersAttached = false;

  const stopLoop = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastFrameTimestamp = 0;
  };

  const renderFrame = () => {
    if (disposed || contextLost || !renderer || !scene || !camera || !material) return;
    renderer.render(scene, camera);
  };

  const updateSize = () => {
    if (disposed || !renderer || !camera || !material) return;
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    const aspect = width / height;

    renderer.setPixelRatio(activePixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = aspect;

    const isNarrowPortrait = aspect < 0.85;
    camera.position.z = isNarrowPortrait ? 8.6 : 7.2;
    material.uniforms.uScaleX.value = isNarrowPortrait ? 0.68 : 1.0;
    material.uniforms.uPixelRatio.value = activePixelRatio;

    camera.updateProjectionMatrix();
    renderFrame();
  };

  const handlePointerMove = (event: PointerEvent) => {
    if (paused || !finePointerQuery.matches) return;
    const width = Math.max(window.innerWidth, 1);
    const height = Math.max(window.innerHeight, 1);
    pointerTarget.set(
      (event.clientX / width - 0.5) * 2,
      -(event.clientY / height - 0.5) * 2,
    );
  };

  const tick = (now: number) => {
    rafId = null;
    if (disposed || contextLost || document.visibilityState === 'hidden') {
      return;
    }

    if (lastFrameTimestamp === 0) {
      lastFrameTimestamp = now;
    }
    const rawDeltaMs = now - lastFrameTimestamp;
    const deltaSeconds = Math.min(rawDeltaMs / 1000, 0.05);
    lastFrameTimestamp = now;

    if (!paused) {
      elapsedTime += deltaSeconds;

      // Rolling EMA frame budget check: reduce pixel ratio first, then stratified drawRange
      emaFrameMs = emaFrameMs * 0.9 + Math.min(rawDeltaMs, 100) * 0.1;
      if (emaFrameMs > 30) {
        slowSampleCount += 1;
        if (slowSampleCount >= 60) {
          slowSampleCount = 0;
          if (qualityTier === 0 && activePixelRatio > 1.05) {
            qualityTier = 1;
            activePixelRatio = 1.0;
            updateSize();
          } else if (qualityTier < 2 && geometry) {
            qualityTier = 2;
            geometry.setDrawRange(0, REDUCED_DRAW_COUNT);
          }
        }
      } else {
        slowSampleCount = 0;
      }
    }

    const intensityDiff = targetIntensity - currentIntensity;
    if (Math.abs(intensityDiff) > 0.002) {
      currentIntensity += intensityDiff * Math.min(1, deltaSeconds * 7.5);
    } else {
      currentIntensity = targetIntensity;
    }

    if (!paused && finePointerQuery.matches) {
      pointerCurrent.lerp(pointerTarget, Math.min(1, deltaSeconds * 3.5));
    }

    if (camera && material) {
      camera.position.x = pointerCurrent.x * 0.24;
      camera.position.y = 0.15 + pointerCurrent.y * 0.16;
      camera.lookAt(0, 0.1, -1.8);

      material.uniforms.uTime.value = elapsedTime;
      material.uniforms.uIntensity.value = currentIntensity;
    }

    renderFrame();

    const intensitySettled = Math.abs(targetIntensity - currentIntensity) <= 0.002;
    if (!paused || !intensitySettled) {
      rafId = requestAnimationFrame(tick);
    }
  };

  const startLoop = () => {
    if (disposed || contextLost || document.visibilityState === 'hidden') return;
    if (rafId === null) {
      lastFrameTimestamp = 0;
      rafId = requestAnimationFrame(tick);
    }
  };

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      stopLoop();
      return;
    }
    if (!paused) {
      startLoop();
    } else {
      renderFrame();
    }
  };

  const handleContextLost = (event: Event) => {
    event.preventDefault();
    contextLost = true;
    stopLoop();
    onUnavailable?.();
  };

  const handleContextRestored = () => {
    if (disposed) return;
    contextLost = false;
    updateSize();
    if (!paused) {
      startLoop();
    }
    onReady?.();
  };

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    stopLoop();

    resizeObserver?.disconnect();
    resizeObserver = null;

    if (listenersAttached) {
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      listenersAttached = false;
    }

    geometry?.dispose();
    material?.dispose();
    renderer?.dispose();

    geometry = null;
    material = null;
    scene = null;
    camera = null;
    renderer = null;
  };

  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      powerPreference: 'high-performance',
      depth: false,
      stencil: false,
    });

    renderer.setPixelRatio(activePixelRatio);
    renderer.setClearColor(0x000000, 0);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(44, 1, 0.1, 40);
    camera.position.set(0, 0.15, 7.2);
    camera.lookAt(0, 0.1, -1.8);

    geometry = createTrajectoryGeometry();
    material = new THREE.ShaderMaterial({
      vertexShader: TRAJECTORY_VERTEX_SHADER,
      fragmentShader: TRAJECTORY_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: activePixelRatio },
        uScaleX: { value: 1 },
        uIntensity: { value: currentIntensity },
        uClearCenter: {
          value: new THREE.Vector2(
            initialClearingBounds.centerX,
            initialClearingBounds.centerY,
          ),
        },
        uClearHalfSize: {
          value: new THREE.Vector2(
            initialClearingBounds.halfWidth,
            initialClearingBounds.halfHeight,
          ),
        },
      },
    });

    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    scene.add(points);

    // Explicitly verify shader compilation/linking before claiming WebGL is ready
    let shaderErrorOccurred = false;
    const prevOnShaderError = renderer.debug.onShaderError;
    renderer.debug.onShaderError = () => {
      shaderErrorOccurred = true;
    };
    renderer.compile(scene, camera);
    renderer.debug.onShaderError = prevOnShaderError;

    if (shaderErrorOccurred) {
      throw new Error('Trajectory shader compilation failed.');
    }

    resizeObserver = new ResizeObserver(() => {
      updateSize();
    });
    resizeObserver.observe(container);

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);
    listenersAttached = true;

    updateSize();
    onReady?.();

    if (!paused) {
      startLoop();
    }
  } catch {
    cleanup();
    onUnavailable?.();
    return {
      setPaused: () => {},
      setIntensity: () => {},
      setClearingBounds: () => {},
      dispose: () => {},
    };
  }

  return {
    setPaused: (nextPaused: boolean) => {
      if (disposed) return;
      paused = nextPaused;
      if (paused) {
        stopLoop();
        renderFrame();
      } else {
        startLoop();
      }
    },
    setIntensity: (nextIntensity: number) => {
      if (disposed) return;
      targetIntensity = nextIntensity;
      if (paused) {
        currentIntensity = nextIntensity;
        if (material) {
          material.uniforms.uIntensity.value = currentIntensity;
        }
        renderFrame();
      }
    },
    setClearingBounds: (bounds: ClearingBoundsNdc) => {
      if (disposed || !material) return;
      (material.uniforms.uClearCenter.value as THREE.Vector2).set(
        bounds.centerX,
        bounds.centerY,
      );
      (material.uniforms.uClearHalfSize.value as THREE.Vector2).set(
        bounds.halfWidth,
        bounds.halfHeight,
      );
      if (paused) {
        renderFrame();
      }
    },
    dispose: cleanup,
  };
}
