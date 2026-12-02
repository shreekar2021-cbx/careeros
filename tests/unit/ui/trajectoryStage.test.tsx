// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TrajectoryStage } from '../../../src/components/TrajectoryStage';
import type {
  TrajectoryEngineHandle,
  TrajectoryEngineOptions,
} from '../../../src/visual/trajectoryEngine';

const engine = vi.hoisted(() => ({
  create: vi.fn<(settings: TrajectoryEngineOptions) => TrajectoryEngineHandle>(),
  setPaused: vi.fn(),
  setIntensity: vi.fn(),
  setClearingBounds: vi.fn(),
  dispose: vi.fn(),
}));

vi.mock('../../../src/visual/trajectoryEngine', () => ({
  createTrajectoryEngine: engine.create.mockReturnValue(engine),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('defers animation until activation and disposes the same engine after navigation', async () => {
  const bounds = { centerX: 0, centerY: 0, halfWidth: 0.4, halfHeight: 0.3 };
  const view = render(<TrajectoryStage paused intensity={1} clearingBounds={bounds} />);
  await act(async () => {});
  expect(engine.create).not.toHaveBeenCalled();

  view.rerender(<TrajectoryStage paused={false} intensity={1} clearingBounds={bounds} />);
  await waitFor(() => expect(engine.create).toHaveBeenCalledTimes(1));
  expect(engine.create).toHaveBeenCalledWith(expect.objectContaining({
    initialPaused: false,
    initialIntensity: 1,
    initialClearingBounds: bounds,
  }));

  const nextBounds = { ...bounds, halfWidth: 0.6 };
  view.rerender(<TrajectoryStage paused intensity={0.18} clearingBounds={nextBounds} />);
  expect(engine.setPaused).toHaveBeenLastCalledWith(true);
  expect(engine.setIntensity).toHaveBeenLastCalledWith(0.18);
  expect(engine.setClearingBounds).toHaveBeenLastCalledWith(nextBounds);
  expect(engine.create).toHaveBeenCalledTimes(1);

  view.unmount();
  expect(engine.dispose).toHaveBeenCalledTimes(1);
});
