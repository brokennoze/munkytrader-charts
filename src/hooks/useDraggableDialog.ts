import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

export interface DialogPosition {
  x: number;
  y: number;
}

function loadPosition(storageKey: string): DialogPosition | null {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'x' in parsed &&
      'y' in parsed &&
      typeof (parsed as DialogPosition).x === 'number' &&
      typeof (parsed as DialogPosition).y === 'number'
    ) {
      return { x: (parsed as DialogPosition).x, y: (parsed as DialogPosition).y };
    }
  } catch {
    // Ignore storage or parse errors
  }
  return null;
}

export function useDraggableDialog(storageKey: string) {
  const [pos, setPos] = useState<DialogPosition | null>(() => loadPosition(storageKey));
  const posRef = useRef<DialogPosition | null>(pos);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    posRef.current = pos;
  }, [pos]);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  const onDragStart = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();

      const rect = e.currentTarget.parentElement?.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;
      const originX = posRef.current ? posRef.current.x : (rect ? rect.left : 8);
      const originY = posRef.current ? posRef.current.y : (rect ? rect.top : 8);

      const handleMouseMove = (ev: MouseEvent) => {
        const nextX = Math.min(Math.max(8, originX + (ev.clientX - startX)), window.innerWidth - 120);
        const nextY = Math.min(Math.max(8, originY + (ev.clientY - startY)), window.innerHeight - 60);
        const nextPos: DialogPosition = { x: nextX, y: nextY };
        posRef.current = nextPos;
        setPos(nextPos);
      };

      const handleMouseUp = () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
        cleanupRef.current = null;
        if (posRef.current) {
          try {
            localStorage.setItem(storageKey, JSON.stringify(posRef.current));
          } catch {
            // Ignore storage errors
          }
        }
      };

      cleanupRef.current?.();
      cleanupRef.current = () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };

      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    },
    [storageKey]
  );

  return { pos, onDragStart };
}
