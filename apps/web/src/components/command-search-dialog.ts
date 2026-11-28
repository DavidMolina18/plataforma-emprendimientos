export function isSearchShortcut(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'isComposing' | 'repeat'>): boolean {
  return !event.isComposing && !event.altKey &&
    (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
}

export function nextSearchIndex(current: number, direction: 1 | -1, length: number): number {
  if (!length) return -1;
  if (current < 0 || current >= length) return direction === 1 ? 0 : length - 1;
  return (current + direction + length) % length;
}

/** A mounted search dialog owns focus/scroll until immediate removal, never an exit animation. */
export function containSearchFocus(dialog: HTMLElement, input: HTMLElement, close: () => void,
  doc: Document = document, previous: HTMLElement | null = doc.activeElement as HTMLElement | null) {
  const overflow = doc.body.style.overflow;
  doc.body.style.overflow = 'hidden';
  const focusables = () => Array.from(dialog.querySelectorAll<HTMLElement>(
    'button:not(:disabled), input:not(:disabled), a[href], [tabindex="0"]',
  )).filter((element) => !element.hidden && element.getClientRects().length > 0);
  input.focus();
  const keydown = (event: KeyboardEvent) => {
    if (event.isComposing || event.defaultPrevented) return;
    if (event.key === 'Escape') { event.preventDefault(); close(); return; }
    if (event.key !== 'Tab') return;
    const elements = focusables();
    const first = elements[0] ?? input;
    const last = elements.at(-1) ?? input;
    const outside = !dialog.contains(doc.activeElement);
    if (event.shiftKey && (doc.activeElement === first || outside)) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && (doc.activeElement === last || outside)) {
      event.preventDefault(); first.focus();
    }
  };
  const focusin = (event: FocusEvent) => {
    if (!dialog.contains(event.target as Node)) input.focus();
  };
  doc.addEventListener('keydown', keydown);
  doc.addEventListener('focusin', focusin);
  return () => {
    doc.removeEventListener('keydown', keydown);
    doc.removeEventListener('focusin', focusin);
    doc.body.style.overflow = overflow;
    if (previous?.isConnected) previous.focus?.();
  };
}
