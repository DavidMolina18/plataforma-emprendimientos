import type { Map as NativeMap, MapOptions } from 'maplibre-gl';

export type MapIssue = 'webgl' | 'operational' | 'resource' | null;

/** A hidden container is not a WebGL failure. Wait for measurable layout before construction. */
export function mountSizedMap(
  container: HTMLElement,
  library: typeof import('maplibre-gl'),
  options: Omit<MapOptions, 'container'>,
  setup: (map: NativeMap) => () => void,
  report: (issue: MapIssue) => void,
) {
  let map: NativeMap | undefined;
  let cleanup: (() => void) | undefined;
  let attempted = false;
  let disposed = false;
  const resourceError = () => { if (!disposed) report('resource'); };
  const recovered = () => { if (!disposed) report(null); };
  const loaded = () => { if (!disposed) { map?.resize(); recovered(); } };
  const sizeChanged = () => {
    if (disposed || !(container.clientWidth > 0 && container.clientHeight > 0)) return;
    if (map) { map.resize(); return; }
    if (attempted) return;
    attempted = true;
    try {
      map = new library.Map({ ...options, container });
    } catch (error) {
      report(typeof library.GPUInitializationError === 'function'
        && error instanceof library.GPUInitializationError ? 'webgl' : 'operational');
      return;
    }
    try {
      map.on('error', resourceError);
      map.on('load', loaded);
      map.on('idle', recovered);
      cleanup = setup(map);
    } catch {
      map.off('error', resourceError);
      map.off('load', loaded);
      map.off('idle', recovered);
      map.remove();
      map = undefined;
      report('operational');
    }
  };
  const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(sizeChanged);
  observer?.observe(container);
  window.addEventListener?.('resize', sizeChanged);
  sizeChanged();
  return () => {
    if (disposed) return;
    disposed = true;
    observer?.disconnect();
    window.removeEventListener?.('resize', sizeChanged);
    cleanup?.();
    map?.off('error', resourceError);
    map?.off('load', loaded);
    map?.off('idle', recovered);
    map?.remove();
  };
}
