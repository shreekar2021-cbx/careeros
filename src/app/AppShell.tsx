import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { Header } from '../components/Header';
import { TrajectoryStage } from '../components/TrajectoryStage';
import { PauseIcon, PlayIcon } from '../components/BrandMark';
import type { ClearingBoundsNdc } from '../visual/trajectoryEngine';

interface AppShellProps {
  children: ReactNode;
}

const DEFAULT_CLEARING_BOUNDS: ClearingBoundsNdc = {
  centerX: 0,
  centerY: 0,
  halfWidth: 0.45,
  halfHeight: 0.34,
};

const MIN_CLEARING_PAD_X_PX = 24;
const MIN_CLEARING_PAD_Y_PX = 28;
const CLEARING_PAD_VIEWPORT_RATIO = 0.04;
const MAX_CLEARING_HALF_NDC = 0.95;

const LANDING_INTENSITY = 1.0;
const DEMO_INTENSITY = 0.30;
const WORKSPACE_INTENSITY = 0.18;

function getRouteIntensity(pathname: string): number {
  if (pathname === '/') return LANDING_INTENSITY;
  if (pathname === '/demo') return DEMO_INTENSITY;
  return WORKSPACE_INTENSITY;
}

function getSystemReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function AppShell({ children }: AppShellProps) {
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement | null>(null);
  const prevPathnameRef = useRef(pathname);

  const [osReducedMotion, setOsReducedMotion] = useState<boolean>(getSystemReducedMotion);
  const [manualPaused, setManualPaused] = useState<boolean | null>(null);
  const [clearingBounds, setClearingBounds] = useState<ClearingBoundsNdc>(
    DEFAULT_CLEARING_BOUNDS,
  );

  useEffect(() => {
    if (!window.matchMedia) return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (event: MediaQueryListEvent) => {
      setOsReducedMotion(event.matches);
      if (event.matches) {
        setManualPaused(null);
      }
    };
    query.addEventListener('change', handleChange);
    return () => query.removeEventListener('change', handleChange);
  }, []);

  const measureClearingBounds = useCallback(() => {
    const main = mainRef.current;
    const firstChild = main?.firstElementChild;
    const contentBlock = firstChild instanceof HTMLElement ? firstChild : null;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!contentBlock || vw <= 0 || vh <= 0) return;

    const rect = contentBlock.getBoundingClientRect();
    const padX = Math.max(MIN_CLEARING_PAD_X_PX, vw * CLEARING_PAD_VIEWPORT_RATIO);
    const padY = Math.max(MIN_CLEARING_PAD_Y_PX, vh * CLEARING_PAD_VIEWPORT_RATIO);

    const centerPxX = rect.left + rect.width / 2;
    const centerPxY = rect.top + rect.height / 2;

    const ndcCenterX = (centerPxX / vw) * 2 - 1;
    const ndcCenterY = -((centerPxY / vh) * 2 - 1);
    const halfWidth = Math.min(MAX_CLEARING_HALF_NDC, (rect.width + padX * 2) / vw);
    const halfHeight = Math.min(MAX_CLEARING_HALF_NDC, (rect.height + padY * 2) / vh);

    setClearingBounds({
      centerX: ndcCenterX,
      centerY: ndcCenterY,
      halfWidth,
      halfHeight,
    });
  }, []);

  useEffect(() => {
    // Focus the new screen after client-side navigation and retarget the backdrop observer.
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      const main = mainRef.current;
      const heading = main?.querySelector<HTMLElement>('[data-route-heading="true"]');
      (heading ?? main)?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    measureClearingBounds();

    const target = mainRef.current?.firstElementChild ?? mainRef.current;
    if (!target || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => {
      measureClearingBounds();
    });
    observer.observe(target);
    window.addEventListener('resize', measureClearingBounds, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measureClearingBounds);
    };
  }, [pathname, measureClearingBounds]);

  const isPaused = manualPaused ?? osReducedMotion;
  const intensity = getRouteIntensity(pathname);

  const handleToggleMotion = () => {
    setManualPaused((prev) => {
      const current = prev ?? osReducedMotion;
      return !current;
    });
  };

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <TrajectoryStage
        paused={isPaused}
        intensity={intensity}
        clearingBounds={clearingBounds}
      />

      <div className="app-shell">
        <Header />

        <main ref={mainRef} id="main-content" tabIndex={-1} className="main-stage">
          {children}
        </main>

        <div className="stage-footer-bar">
          <button
            type="button"
            className="motion-toggle"
            onClick={handleToggleMotion}
            aria-label={isPaused ? 'Resume background animation' : 'Pause background animation'}
            title={isPaused ? 'Resume background animation' : 'Pause background animation'}
          >
            {isPaused ? <PlayIcon /> : <PauseIcon />}
          </button>
        </div>
      </div>
    </>
  );
}
