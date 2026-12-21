import { useCallback, useEffect, useRef, useState } from 'react';

export interface PopoutWindowOptions {
  readonly title: string;
  readonly windowName: string;
  readonly width?: number;
  readonly height?: number;
}

/** Copies active stylesheets from the opener document into the popup document. */
function copyStylesToWindow(source: Document, target: Document) {
  for (const node of Array.from(source.querySelectorAll('style, link[rel="stylesheet"]'))) {
    target.head.appendChild(node.cloneNode(true));
  }
}

/**
 * Manages a detached browser popup window that can host a React portal.
 * Returns the container element inside the popup (when popped out) plus controls.
 */
export function usePopoutWindow({
  title,
  windowName,
  width = 1040,
  height = 680,
}: PopoutWindowOptions) {
  const popupRef = useRef<Window | null>(null);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const [blocked, setBlocked] = useState(false);

  const closePopout = useCallback(() => {
    const win = popupRef.current;
    popupRef.current = null;
    setContainer(null);
    if (win && !win.closed) {
      win.close();
    }
  }, []);

  const openPopout = useCallback(() => {
    if (popupRef.current && !popupRef.current.closed) {
      popupRef.current.focus();
      return;
    }

    const left = Math.max(0, window.screenX + Math.round((window.outerWidth - width) / 2));
    const top = Math.max(0, window.screenY + Math.round((window.outerHeight - height) / 2));
    const features = `popup=yes,width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`;
    const win = window.open('', windowName, features);

    if (!win) {
      setBlocked(true);
      return;
    }

    setBlocked(false);
    popupRef.current = win;

    win.document.title = title;
    win.document.head.innerHTML = '';
    copyStylesToWindow(document, win.document);

    win.document.body.innerHTML = '';
    win.document.body.style.margin = '0';
    win.document.body.style.padding = '0';
    win.document.body.style.background = '#131722';
    win.document.body.style.color = '#d1d4dc';
    win.document.body.style.overflow = 'hidden';

    const mount = win.document.createElement('div');
    mount.style.width = '100vw';
    mount.style.height = '100vh';
    mount.style.display = 'flex';
    mount.style.flexDirection = 'column';
    win.document.body.appendChild(mount);

    const handleClosed = () => {
      if (popupRef.current === win) {
        popupRef.current = null;
        setContainer(null);
      }
    };

    win.addEventListener('beforeunload', handleClosed);
    win.addEventListener('pagehide', handleClosed);

    setContainer(mount);
    win.focus();
  }, [height, title, width, windowName]);

  useEffect(() => {
    return () => {
      if (popupRef.current && !popupRef.current.closed) {
        popupRef.current.close();
      }
      popupRef.current = null;
    };
  }, []);

  return {
    container,
    isPoppedOut: container !== null,
    blocked,
    openPopout,
    closePopout,
  };
}
