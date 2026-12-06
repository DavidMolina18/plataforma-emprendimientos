/** Capture Escape before the parent preview's document listener can dismiss it. */
export function bindDirectionsDismissal(host: Pick<Document, 'addEventListener' | 'removeEventListener'>, options: {
  contains(target: EventTarget | null): boolean;
  close(restoreFocus: boolean): void;
}) {
  const outside = (event: Event) => {
    if (!options.contains(event.target)) options.close(false);
  };
  const escape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    options.close(true);
  };
  const capture = { capture: true };
  host.addEventListener('pointerdown', outside, capture);
  host.addEventListener('focusin', outside, capture);
  host.addEventListener('keydown', escape, capture);
  return () => {
    host.removeEventListener('pointerdown', outside, capture);
    host.removeEventListener('focusin', outside, capture);
    host.removeEventListener('keydown', escape, capture);
  };
}
