import { useEffect } from 'react';

let activeVideoPages = 0;
let savedBodyBg: string | null = null;
let savedRootPos: string | null = null;
let savedRootZ: string | null = null;

/**
 * Reference-counted hook to manage body background transparency and root
 * stacking context for pages with full-screen video backgrounds.
 * Pass `enabled = false` when `prefers-reduced-motion` is active.
 */
export function useVideoBackground(enabled = true) {
  useEffect(() => {
    if (!enabled) return;

    const root = document.getElementById('root');

    if (activeVideoPages === 0) {
      savedBodyBg = document.body.style.background;
      savedRootPos = root?.style.position ?? '';
      savedRootZ = root?.style.zIndex ?? '';

      document.body.style.background = 'transparent';
      if (root) {
        root.style.position = 'relative';
        root.style.zIndex = '1';
      }
    }
    activeVideoPages += 1;

    return () => {
      activeVideoPages = Math.max(0, activeVideoPages - 1);
      if (activeVideoPages === 0) {
        document.body.style.background = savedBodyBg ?? '';
        if (root) {
          root.style.position = savedRootPos ?? '';
          root.style.zIndex = savedRootZ ?? '';
        }
        savedBodyBg = null;
        savedRootPos = null;
        savedRootZ = null;
      }
    };
  }, [enabled]);
}
