export interface ScrollEdges { canLeft: boolean; canRight: boolean }

export function scrollCategoryPage(host: HTMLElement, direction: -1 | 1, reduced = false) {
  host.scrollBy({ left: direction * 260, behavior: reduced ? 'auto' : 'smooth' });
}

export function centerCategory(active: HTMLElement | null, reduced = false) {
  active?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
}

/** Native, non-passive wheel handling and a mouse-only drag lifecycle. */
export function bindCategoryScroller(
  host: HTMLElement, content: HTMLElement, publish: (edges: ScrollEdges) => void,
  Observer: typeof ResizeObserver | undefined = typeof ResizeObserver === 'undefined' ? undefined : ResizeObserver,
) {
  const document = host.ownerDocument;
  let drag: { id: number; x: number; left: number; moved: boolean } | null = null;
  let suppressedPointer: number | null = null;
  let clearClick: ReturnType<typeof setTimeout> | undefined;
  const originalSelect = host.style.userSelect;
  const measure = () => publish({
    canLeft: host.scrollLeft > 4,
    canRight: host.scrollLeft + host.clientWidth < host.scrollWidth - 4,
  });
  const clearSuppression = () => {
    clearTimeout(clearClick);
    suppressedPointer = null;
  };
  const wheel = (event: WheelEvent) => {
    if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX) || host.scrollWidth <= host.clientWidth) return;
    event.preventDefault();
    host.scrollLeft += event.deltaY;
    measure();
  };
  const detachDrag = () => {
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerup', up);
    document.removeEventListener('pointercancel', cancel);
    host.style.userSelect = originalSelect;
    drag = null;
  };
  const move = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) <= 6) return;
    drag.moved = true;
    host.style.userSelect = 'none';
    event.preventDefault();
    host.scrollLeft = drag.left - dx;
    measure();
  };
  const up = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.id) return;
    if (drag.moved) {
      suppressedPointer = drag.id;
      // A click follows pointerup in the same task. Never consume a later unrelated click.
      clearClick = setTimeout(clearSuppression, 0);
    }
    detachDrag();
  };
  const cancel = (event: PointerEvent) => {
    if (event.pointerId !== drag?.id) return;
    clearSuppression();
    detachDrag();
  };
  const down = (event: PointerEvent) => {
    clearSuppression();
    if (event.pointerType !== 'mouse' || event.button !== 0 || drag || host.scrollWidth <= host.clientWidth) return;
    drag = { id: event.pointerId, x: event.clientX, left: host.scrollLeft, moved: false };
    // Document listeners preserve child click targets and handle releases outside the rail.
    document.addEventListener('pointermove', move, { passive: false });
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', cancel);
  };
  const click = (event: MouseEvent) => {
    if (suppressedPointer === null || event.detail === 0) return;
    if ('pointerId' in event && event.pointerId !== suppressedPointer) return;
    event.preventDefault();
    event.stopPropagation();
    clearSuppression();
  };
  const dragstart = (event: DragEvent) => { if (drag) event.preventDefault(); };
  host.addEventListener('scroll', measure);
  host.addEventListener('wheel', wheel, { passive: false });
  host.addEventListener('pointerdown', down);
  host.addEventListener('click', click, true);
  host.addEventListener('dragstart', dragstart);
  const observer = Observer ? new Observer(measure) : undefined;
  observer?.observe(host);
  observer?.observe(content);
  measure();
  return {
    measure,
    dispose() {
      detachDrag();
      clearSuppression();
      observer?.disconnect();
      host.removeEventListener('scroll', measure);
      host.removeEventListener('wheel', wheel);
      host.removeEventListener('pointerdown', down);
      host.removeEventListener('click', click, true);
      host.removeEventListener('dragstart', dragstart);
    },
  };
}
