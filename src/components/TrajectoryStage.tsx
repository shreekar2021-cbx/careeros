import { useEffect, useRef, useState } from 'react';
import type {
  ClearingBoundsNdc,
  TrajectoryEngineHandle,
} from '../visual/trajectoryEngine';

interface TrajectoryStageProps {
  paused: boolean;
  intensity: number;
  clearingBounds: ClearingBoundsNdc;
}

export function TrajectoryStage({
  paused,
  intensity,
  clearingBounds,
}: TrajectoryStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<TrajectoryEngineHandle | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const engineSettingsRef = useRef({ paused, intensity, clearingBounds });

  const [webglReady, setWebglReady] = useState(false);

  useEffect(() => {
    engineSettingsRef.current = { paused, intensity, clearingBounds };
  }, [paused, intensity, clearingBounds]);

  useEffect(() => {
    // Load Three.js on first activation, and keep the engine available while paused.
    if (paused || cleanupRef.current) return;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let cancelled = false;
    cleanupRef.current = () => {
      cancelled = true;
      engineRef.current?.dispose();
      engineRef.current = null;
    };

    void import('../visual/trajectoryEngine')
      .then(({ createTrajectoryEngine }) => {
        if (cancelled) return;
        const settings = engineSettingsRef.current;
        const handle = createTrajectoryEngine({
          canvas,
          container,
          initialPaused: settings.paused,
          initialIntensity: settings.intensity,
          initialClearingBounds: settings.clearingBounds,
          onReady: () => {
            if (!cancelled) {
              setWebglReady(true);
            }
          },
          onUnavailable: () => {
            if (!cancelled) {
              setWebglReady(false);
            }
          },
        });
        engineRef.current = handle;
      })
      .catch(() => {
        if (!cancelled) {
          setWebglReady(false);
        }
      });

  }, [paused]);

  useEffect(() => () => {
    cleanupRef.current?.();
    cleanupRef.current = null;
  }, []);

  useEffect(() => {
    engineRef.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    engineRef.current?.setIntensity(intensity);
  }, [intensity]);

  useEffect(() => {
    engineRef.current?.setClearingBounds(clearingBounds);
  }, [clearingBounds]);

  return (
    <div ref={containerRef} className="stage-backdrop" aria-hidden="true">
      <div
        className={`stage-atmosphere${intensity < 0.8 ? ' stage-atmosphere--subdued' : ''}`}
      />

      {/* Always-present static vector horizon composition for instant frame-0 depth, reduced-motion, and WebGL-free fallback */}
      <svg
        className={`stage-static-horizon${webglReady ? ' stage-static-horizon--behind-webgl' : ''}`}
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
      >
        <defs>
          <linearGradient id="horizonArcPrimary" x1="12%" y1="88%" x2="84%" y2="20%">
            <stop offset="0%" stopColor="#7DA8D4" stopOpacity="0" />
            <stop offset="42%" stopColor="#8DB8DE" stopOpacity="0.32" />
            <stop offset="82%" stopColor="#E6B873" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#F5D69E" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="horizonArcSecondary" x1="20%" y1="94%" x2="86%" y2="26%">
            <stop offset="0%" stopColor="#5C85AD" stopOpacity="0" />
            <stop offset="50%" stopColor="#8DB8DE" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#E6B873" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M 110 860 C 440 650, 790 360, 1255 182"
          fill="none"
          stroke="url(#horizonArcPrimary)"
          strokeWidth="1.25"
        />
        <path
          d="M 240 890 C 570 695, 895 420, 1300 220"
          fill="none"
          stroke="url(#horizonArcSecondary)"
          strokeWidth="1"
        />
        <path
          d="M -40 245 C 340 165, 820 140, 1320 198"
          fill="none"
          stroke="url(#horizonArcSecondary)"
          strokeWidth="0.9"
          opacity="0.7"
        />
      </svg>

      <canvas
        ref={canvasRef}
        className={`stage-canvas${webglReady ? ' stage-canvas--ready' : ''}`}
        tabIndex={-1}
      />

      <div className="stage-vignette" />
    </div>
  );
}
