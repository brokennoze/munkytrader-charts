import React, { useEffect, useRef, useState } from 'react';

export interface UseResizablePaneOptions {
  storageKey?: string;
  defaultSize: number;
  minSize: number;
  maxSize: number;
  /** Direction in which increasing clientX grows the pane. */
  growDirection?: 'left' | 'right';
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function useResizablePane({
  storageKey,
  defaultSize,
  minSize,
  maxSize,
  growDirection = 'left',
}: UseResizablePaneOptions) {
  const [size, setSize] = useState<number>(() => {
    if (!storageKey) return defaultSize;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw !== null) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) return clamp(parsed, minSize, maxSize);
      }
    } catch {
      // Ignore storage errors
    }
    return defaultSize;
  });

  const [isResizing, setIsResizing] = useState(false);
  const dragStartPosRef = useRef(0);
  const dragStartSizeRef = useRef(defaultSize);

  useEffect(() => {
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, String(size));
    } catch {
      // Ignore storage errors
    }
  }, [storageKey, size]);

  useEffect(() => {
    if (!isResizing) return;

    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const handleMouseMove = (ev: MouseEvent) => {
      const delta =
        growDirection === 'left'
          ? dragStartPosRef.current - ev.clientX
          : ev.clientX - dragStartPosRef.current;
      setSize(clamp(dragStartSizeRef.current + delta, minSize, maxSize));
    };

    const handleMouseUp = () => setIsResizing(false);

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing, growDirection, minSize, maxSize]);

  const onMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragStartPosRef.current = e.clientX;
    dragStartSizeRef.current = size;
    setIsResizing(true);
  };

  return { size, isResizing, onMouseDown };
}
