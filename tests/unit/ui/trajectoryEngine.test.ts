// @vitest-environment jsdom
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { REDUCED_DRAW_COUNT, createTrajectoryGeometry } from '../../../src/visual/trajectoryGeometry';
import { createTrajectoryEngine } from '../../../src/visual/trajectoryEngine';

const mockState = vi.hoisted(() => ({
  shaderError: false,
  rendererDispose: vi.fn(),
  setPixelRatio: vi.fn(),
  setSize: vi.fn(),
  render: vi.fn(),
  compile: vi.fn(),
  onShaderErrorRef: { current: null as ((...args: unknown[]) => void) | null },
  resizeCallbacks: [] as Array<() => void>,
  rafCallbacks: new Map<number, FrameRequestCallback>(),
  nextRafId: 1,
}));

vi.mock('three', async (importOriginal) => {
  const actual = await importOriginal<typeof import('three')>();
  class MockWebGLRenderer {
    domElement = document.createElement('canvas');
    debug = {
      get onShaderError() {
        return mockState.onShaderErrorRef.current;
      },
      set onShaderError(fn: ((...args: unknown[]) => void) | null) {
        mockState.onShaderErrorRef.current = fn;
      },
    };
    setPixelRatio = mockState.setPixelRatio;
    setSize = mockState.setSize;
    setClearColor = vi.fn();
    render = mockState.render;
    compile = () => {
      mockState.compile();
      if (mockState.shaderError && mockState.onShaderErrorRef.current) {
        mockState.onShaderErrorRef.current();
      }
    };
    dispose = mockState.rendererDispose;
  }
  return {
    ...actual,
    WebGLRenderer: MockWebGLRenderer,
  };
});

beforeEach(() => {
  mockState.shaderError = false;
  mockState.rendererDispose.mockReset();
  mockState.setPixelRatio.mockReset();
  mockState.setSize.mockReset();
  mockState.render.mockReset();
  mockState.compile.mockReset();
  mockState.resizeCallbacks = [];
  mockState.rafCallbacks.clear();
  mockState.nextRafId = 1;

  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: true,
      media: '(pointer: fine)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );

  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(cb: () => void) {
        mockState.resizeCallbacks.push(cb);
      }
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );

  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn((cb: FrameRequestCallback) => {
      const id = mockState.nextRafId++;
      mockState.rafCallbacks.set(id, cb);
      return id;
    }),
  );
  vi.stubGlobal(
    'cancelAnimationFrame',
    vi.fn((id: number) => {
      mockState.rafCallbacks.delete(id);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('createTrajectoryGeometry constructs stratified buffer attributes deterministically', () => {
  const g1 = createTrajectoryGeometry();
  const g2 = createTrajectoryGeometry();
  expect(g1).toBeInstanceOf(THREE.BufferGeometry);
  expect(g1.getAttribute('position').count).toBe(3400);
  expect(g1.getAttribute('aLane').array).toEqual(g2.getAttribute('aLane').array);
  expect(g1.getAttribute('aProgress').array).toEqual(g2.getAttribute('aProgress').array);
  expect(REDUCED_DRAW_COUNT).toBe(1850);
  g1.dispose();
  g2.dispose();
});

test('preserves every particle attribute in the verified trajectory geometry', () => {
  const geometry = createTrajectoryGeometry();
  const hash = createHash('sha256');
  for (const name of Object.keys(geometry.attributes).toSorted()) {
    hash.update(JSON.stringify(Array.from(geometry.getAttribute(name).array)));
  }
  expect(hash.digest('hex')).toBe('eeaca00c5dcd5aa8c2f9db10b023d976ceb8da3264e525f6f82c1cdcf300361a');
  geometry.dispose();
});

test('createTrajectoryEngine animates, steps adaptive quality, responds to visibility and WebGL context events, and disposes cleanly', () => {
  const canvas = document.createElement('canvas');
  const container = document.createElement('div');
  Object.defineProperty(container, 'clientWidth', { value: 400, configurable: true });
  Object.defineProperty(container, 'clientHeight', { value: 800, configurable: true });
  Object.defineProperty(window, 'devicePixelRatio', { value: 2, configurable: true });
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });

  const onReady = vi.fn();
  const onUnavailable = vi.fn();

  const handle = createTrajectoryEngine({
    canvas,
    container,
    initialPaused: false,
    initialIntensity: 1.0,
    initialClearingBounds: { centerX: 0, centerY: 0, halfWidth: 0.4, halfHeight: 0.3 },
    onReady,
    onUnavailable,
  });

  expect(onReady).toHaveBeenCalledTimes(1);
  expect(mockState.setSize).toHaveBeenCalledWith(400, 800, false);
  expect(mockState.setPixelRatio).toHaveBeenCalledWith(1.75);

  window.dispatchEvent(new Event('pointermove'));

  const setDrawRangeSpy = vi.spyOn(THREE.BufferGeometry.prototype, 'setDrawRange');
  let timestamp = 1000;
  for (let frame = 0; frame < 130; frame++) {
    const entries = [...mockState.rafCallbacks.entries()];
    mockState.rafCallbacks.clear();
    timestamp += 50;
    for (const [, cb] of entries) cb(timestamp);
  }

  expect(mockState.setPixelRatio).toHaveBeenCalledWith(1);
  expect(setDrawRangeSpy).toHaveBeenCalledWith(0, REDUCED_DRAW_COUNT);

  Object.defineProperty(container, 'clientWidth', { value: 1200, configurable: true });
  Object.defineProperty(container, 'clientHeight', { value: 700, configurable: true });
  mockState.resizeCallbacks.forEach((cb) => cb());
  expect(mockState.setSize).toHaveBeenCalledWith(1200, 700, false);

  handle.setIntensity(0.18);
  handle.setPaused(true);
  handle.setIntensity(0.3);
  handle.setClearingBounds({ centerX: 0.1, centerY: -0.1, halfWidth: 0.5, halfHeight: 0.4 });

  Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));

  canvas.dispatchEvent(new Event('webglcontextlost'));
  expect(onUnavailable).toHaveBeenCalledTimes(1);
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  expect(onReady).toHaveBeenCalledTimes(2);

  handle.setPaused(false);
  handle.dispose();
  handle.setPaused(true);
  expect(mockState.rendererDispose).toHaveBeenCalledTimes(1);
});

test('createTrajectoryEngine falls back gracefully when shader compilation fails', () => {
  mockState.shaderError = true;
  const onReady = vi.fn();
  const onUnavailable = vi.fn();
  const canvas = document.createElement('canvas');
  const container = document.createElement('div');

  const handle = createTrajectoryEngine({
    canvas,
    container,
    initialPaused: false,
    initialIntensity: 1,
    initialClearingBounds: { centerX: 0, centerY: 0, halfWidth: 0.4, halfHeight: 0.3 },
    onReady,
    onUnavailable,
  });

  expect(onReady).not.toHaveBeenCalled();
  expect(onUnavailable).toHaveBeenCalledTimes(1);
  handle.setPaused(true);
  handle.setIntensity(0.5);
  handle.setClearingBounds({ centerX: 0, centerY: 0, halfWidth: 0.2, halfHeight: 0.2 });
  handle.dispose();
});
