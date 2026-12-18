import { useEffect, useState } from 'react';

export interface ViewportState {
  width: number;
  isMobile: boolean;
}

const MOBILE_BREAKPOINT = 768;

function readWidth(): number {
  return typeof window === 'undefined' ? 1280 : window.innerWidth;
}

/** Tracks viewport width and returns `{ width, isMobile }` (`width < 768`). */
export function useViewport(): ViewportState {
  const [width, setWidth] = useState<number>(readWidth);

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return { width, isMobile: width < MOBILE_BREAKPOINT };
}
