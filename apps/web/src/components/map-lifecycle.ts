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
  let frame: number | undefined;
  const measurable = () => container.clientWidth > 0 && container.clientHeight > 0;
  const cancelResize = () => {
    if (frame !== undefined) window.cancelAnimationFrame(frame);
    frame = undefined;
  };
  const queueResize = () => {
    if (disposed || !map || frame !== undefined) return;
    // Construction can change host layout; measure again after the browser settles it.
    frame = window.requestAnimationFrame(() => {
      frame = undefined;
      if (!disposed && map && measurable()) map.resize();
    });
  };
  const resourceError = () => { if (!disposed) report('resource'); };
  const recovered = () => { if (!disposed) report(null); };
  const loaded = () => {
    if (disposed) return;
    // This listener runs before adapters install the platform's sources and layers.
    for (const layer of map?.getStyle()?.layers ?? []) {
      if (layer.id.toLowerCase().includes('poi')) map?.setLayoutProperty(layer.id, 'visibility', 'none');
    }
    queueResize();
    recovered();
  };
  const sizeChanged = () => {
    if (disposed || !measurable()) return;
    if (map) { queueResize(); return; }
    if (attempted) return;
    attempted = true;
    try {
      library.setWorkerUrl('/maplibre-gl-csp-worker.js');
    } catch {
      report('operational');
      return;
    }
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
      queueResize();
    } catch {
      cancelResize();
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
    cancelResize();
    observer?.disconnect();
    window.removeEventListener?.('resize', sizeChanged);
    cleanup?.();
    map?.off('error', resourceError);
    map?.off('load', loaded);
    map?.off('idle', recovered);
    map?.remove();
  };
}
