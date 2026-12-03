import * as THREE from 'three';
import {
  TRAJECTORY_FRAGMENT_SHADER,
  TRAJECTORY_VERTEX_SHADER,
} from './trajectoryShaders';
import {
  REDUCED_DRAW_COUNT,
  createTrajectoryGeometry,
} from './trajectoryGeometry';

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

const BASE_PIXEL_RATIO_CAP = 1.75;
const DOWNGRADED_PIXEL_RATIO = 1.0;
const HIGH_PIXEL_RATIO_THRESHOLD = 1.05;
const INITIAL_EMA_FRAME_MS = 16.7;
const MAX_FRAME_DELTA_SECONDS = 0.05;
const MS_PER_SECOND = 1000;
const EMA_SMOOTHING_DECAY = 0.9;
const EMA_SAMPLE_WEIGHT = 0.1;
const MAX_EMA_SAMPLE_MS = 100;
const SLOW_FRAME_THRESHOLD_MS = 30;
const SLOW_FRAME_SAMPLE_LIMIT = 60;
const INTENSITY_SETTLE_EPSILON = 0.002;
const INTENSITY_LERP_RATE = 7.5;
const POINTER_LERP_RATE = 3.5;

const NARROW_ASPECT_THRESHOLD = 0.85;
const NARROW_CAMERA_Z = 8.6;
const DEFAULT_CAMERA_Z = 7.2;
const NARROW_SCALE_X = 0.68;
const CAMERA_FOV_DEG = 44;
const CAMERA_NEAR = 0.1;
const CAMERA_FAR = 40;
const CAMERA_BASE_Y = 0.15;
const CAMERA_POINTER_X_FACTOR = 0.24;
const CAMERA_POINTER_Y_FACTOR = 0.16;
const CAMERA_LOOK_AT: readonly [number, number, number] = [0, 0.1, -1.8];

interface AdaptiveQualityState {
  emaFrameMs: number;
  slowSampleCount: number;
  qualityTier: 0 | 1 | 2;
  activePixelRatio: number;
}

function setUniformVector2(
  material: THREE.ShaderMaterial,
  uniformName: string,
  x: number,
  y: number,
): void {
  const uniform = material.uniforms[uniformName]?.value;
  if (uniform instanceof THREE.Vector2) {
    uniform.set(x, y);
  }
}

function stepAdaptiveQuality(
  state: AdaptiveQualityState,
  rawDeltaMs: number,
  geometry: THREE.BufferGeometry | null,
  onPixelRatioDowngrade: () => void,
): void {
  state.emaFrameMs =
    state.emaFrameMs * EMA_SMOOTHING_DECAY +
    Math.min(rawDeltaMs, MAX_EMA_SAMPLE_MS) * EMA_SAMPLE_WEIGHT;

  if (state.emaFrameMs <= SLOW_FRAME_THRESHOLD_MS) {
    state.slowSampleCount = 0;
    return;
  }

  state.slowSampleCount += 1;
  if (state.slowSampleCount < SLOW_FRAME_SAMPLE_LIMIT) {
    return;
  }

  state.slowSampleCount = 0;
  if (state.qualityTier === 0 && state.activePixelRatio > HIGH_PIXEL_RATIO_THRESHOLD) {
    state.qualityTier = 1;
    state.activePixelRatio = DOWNGRADED_PIXEL_RATIO;
    onPixelRatioDowngrade();
  } else if (state.qualityTier < 2 && geometry) {
    state.qualityTier = 2;
    geometry.setDrawRange(0, REDUCED_DRAW_COUNT);
  }
}

function createUnavailableEngineHandle(): TrajectoryEngineHandle {
  return {
    setPaused: () => {},
    setIntensity: () => {},
    setClearingBounds: () => {},
    dispose: () => {},
  };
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
  const qualityState: AdaptiveQualityState = {
    emaFrameMs: INITIAL_EMA_FRAME_MS,
    slowSampleCount: 0,
    qualityTier: 0,
    activePixelRatio: Math.min(window.devicePixelRatio || 1, BASE_PIXEL_RATIO_CAP),
  };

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

    renderer.setPixelRatio(qualityState.activePixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = aspect;

    const isNarrowPortrait = aspect < NARROW_ASPECT_THRESHOLD;
    camera.position.z = isNarrowPortrait ? NARROW_CAMERA_Z : DEFAULT_CAMERA_Z;
    material.uniforms.uScaleX.value = isNarrowPortrait ? NARROW_SCALE_X : 1.0;
    material.uniforms.uPixelRatio.value = qualityState.activePixelRatio;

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
    const deltaSeconds = Math.min(rawDeltaMs / MS_PER_SECOND, MAX_FRAME_DELTA_SECONDS);
    lastFrameTimestamp = now;

    if (!paused) {
      elapsedTime += deltaSeconds;
      stepAdaptiveQuality(qualityState, rawDeltaMs, geometry, updateSize);
    }

    const intensityDiff = targetIntensity - currentIntensity;
    if (Math.abs(intensityDiff) > INTENSITY_SETTLE_EPSILON) {
      currentIntensity += intensityDiff * Math.min(1, deltaSeconds * INTENSITY_LERP_RATE);
    } else {
      currentIntensity = targetIntensity;
    }

    if (!paused && finePointerQuery.matches) {
      pointerCurrent.lerp(pointerTarget, Math.min(1, deltaSeconds * POINTER_LERP_RATE));
    }

    if (camera && material) {
      camera.position.x = pointerCurrent.x * CAMERA_POINTER_X_FACTOR;
      camera.position.y = CAMERA_BASE_Y + pointerCurrent.y * CAMERA_POINTER_Y_FACTOR;
      camera.lookAt(...CAMERA_LOOK_AT);

      material.uniforms.uTime.value = elapsedTime;
      material.uniforms.uIntensity.value = currentIntensity;
    }

    renderFrame();

    const intensitySettled =
      Math.abs(targetIntensity - currentIntensity) <= INTENSITY_SETTLE_EPSILON;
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

    renderer.setPixelRatio(qualityState.activePixelRatio);
    renderer.setClearColor(0x000000, 0);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, 1, CAMERA_NEAR, CAMERA_FAR);
    camera.position.set(0, CAMERA_BASE_Y, DEFAULT_CAMERA_Z);
    camera.lookAt(...CAMERA_LOOK_AT);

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
        uPixelRatio: { value: qualityState.activePixelRatio },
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
    return createUnavailableEngineHandle();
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
      setUniformVector2(material, 'uClearCenter', bounds.centerX, bounds.centerY);
      setUniformVector2(material, 'uClearHalfSize', bounds.halfWidth, bounds.halfHeight);
      if (paused) {
        renderFrame();
      }
    },
    dispose: cleanup,
  };
}
