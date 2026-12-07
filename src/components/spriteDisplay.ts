import { useSyncExternalStore, type CSSProperties } from 'react';

function watchPixelRatio(change: () => void) {
  let media: MediaQueryList | undefined;
  function update() {
    media?.removeEventListener('change', update);
    media = window.matchMedia?.(`(resolution: ${window.devicePixelRatio}dppx)`);
    media?.addEventListener('change', update);
    change();
  }
  update();
  return () => media?.removeEventListener('change', update);
}

const pixelRatio = () => window.devicePixelRatio || 1;
const serverRatio = () => 1;

/** One shared sizing unit for the studio and all its thumbnails, including browser zoom. */
export function useSpriteDisplay() {
  const ratio = useSyncExternalStore(watchPixelRatio, pixelRatio, serverRatio);
  return { '--device-pixel': `${1 / ratio}px` } as CSSProperties;
}

export function spriteFrameStyle(columns: number, width: number) {
  return { '--art-columns': columns, '--art-width': `${width}px` } as CSSProperties;
}
