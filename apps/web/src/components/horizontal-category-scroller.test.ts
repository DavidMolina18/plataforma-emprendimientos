import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { bindCategoryScroller, centerCategory, scrollCategoryPage, type ScrollEdges } from './horizontal-category-scroller';
import { resolveCatalogCategory } from './catalog-category';

class Target extends EventTarget {
  listeners = new Map<string, { callback: EventListenerOrEventListenerObject; options?: AddEventListenerOptions | boolean }[]>();
  override addEventListener(type: string, callback: EventListenerOrEventListenerObject | null, options?: AddEventListenerOptions | boolean) {
    if (!callback) return;
    this.listeners.set(type, [...this.listeners.get(type) ?? [], { callback, options }]);
    super.addEventListener(type, callback, options);
  }
  override removeEventListener(type: string, callback: EventListenerOrEventListenerObject | null, options?: EventListenerOptions | boolean) {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter((entry) => entry.callback !== callback));
    super.removeEventListener(type, callback, options);
  }
  count() { return [...this.listeners.values()].reduce((sum, entries) => sum + entries.length, 0); }
}

function fixture() {
  const document = new Target();
  const host = Object.assign(new Target(), {
    ownerDocument: document, scrollLeft: 0, clientWidth: 200, scrollWidth: 600,
    style: { userSelect: 'text' },
  });
  const content = {} as HTMLElement;
  const states: ScrollEdges[] = [];
  let resized: () => void = () => {};
  const observed: Element[] = [];
  let disconnected = false;
  class Observer {
    constructor(callback: () => void) { resized = callback; }
    observe(element: Element) { observed.push(element); }
    disconnect() { disconnected = true; }
  }
  const session = bindCategoryScroller(host as unknown as HTMLElement, content, (value) => states.push(value),
    Observer as unknown as typeof ResizeObserver);
  return { host, document, content, states, session, observed, resize: () => resized(), disconnected: () => disconnected };
}

function fire(target: EventTarget, type: string, props: Record<string, unknown> = {}) {
  const event = Object.assign(new Event(type, { cancelable: true, bubbles: true }), props);
  target.dispatchEvent(event);
  return event;
}
const pointer = (clientX: number, extra = {}) => ({ pointerType: 'mouse', pointerId: 7, button: 0, clientX, ...extra });

test('measures startup, scroll and both viewport/content resize with four-pixel tolerance', () => {
  const f = fixture();
  assert.deepEqual(f.states.at(-1), { canLeft: false, canRight: true });
  assert.deepEqual(f.observed, [f.host, f.content]);
  f.host.scrollLeft = 4;
  fire(f.host, 'scroll');
  assert.equal(f.states.at(-1)?.canLeft, false);
  f.host.scrollLeft = 4.1;
  fire(f.host, 'scroll');
  assert.equal(f.states.at(-1)?.canLeft, true);
  f.host.scrollLeft = 396;
  f.resize();
  assert.equal(f.states.at(-1)?.canRight, false);
  f.host.scrollLeft = 395.9;
  f.resize();
  assert.equal(f.states.at(-1)?.canRight, true);
  f.host.clientWidth = 600;
  f.host.scrollLeft = 0;
  f.resize();
  assert.deepEqual(f.states.at(-1), { canLeft: false, canRight: false });
  f.host.scrollWidth = 900;
  f.resize();
  assert.equal(f.states.at(-1)?.canRight, true);
  f.session.dispose();
  assert.equal(f.disconnected(), true);
  assert.equal(f.host.count(), 0);
});

test('wheel is explicitly non-passive and only translates overflowing vertical-dominant, non-zoom gestures', () => {
  const f = fixture();
  assert.deepEqual(f.host.listeners.get('wheel')?.[0].options, { passive: false });
  for (const props of [
    { deltaX: 20, deltaY: 10 }, { deltaX: 10, deltaY: -10 },
    { deltaX: 0, deltaY: 0 }, { deltaX: 0, deltaY: 30, ctrlKey: true },
  ]) {
    assert.equal(fire(f.host, 'wheel', props).defaultPrevented, false);
    assert.equal(f.host.scrollLeft, 0);
  }
  assert.equal(fire(f.host, 'wheel', { deltaX: 2, deltaY: 30 }).defaultPrevented, true);
  assert.equal(f.host.scrollLeft, 30);
  assert.equal(fire(f.host, 'wheel', { deltaX: 1, deltaY: -20 }).defaultPrevented, true);
  assert.equal(f.host.scrollLeft, 10);
  f.host.scrollWidth = f.host.clientWidth;
  assert.equal(fire(f.host, 'wheel', { deltaX: 0, deltaY: 30 }).defaultPrevented, false);
  assert.equal(f.host.scrollLeft, 10);
  f.session.dispose();
});

test('arrow paging requests exactly +/-260 smooth pixels and honors reduced motion', () => {
  const calls: ScrollToOptions[] = [];
  const host = { scrollBy: (options: ScrollToOptions) => { calls.push(options); } } as HTMLElement;
  scrollCategoryPage(host, -1);
  scrollCategoryPage(host, 1);
  scrollCategoryPage(host, 1, true);
  assert.deepEqual(calls, [
    { left: -260, behavior: 'smooth' }, { left: 260, behavior: 'smooth' }, { left: 260, behavior: 'auto' },
  ]);
});

test('mouse drag starts strictly beyond six pixels and captures only the corresponding release click', () => {
  const f = fixture();
  assert.equal(f.host.listeners.get('click')?.[0].options, true);
  fire(f.host, 'pointerdown', pointer(100));
  assert.equal(f.document.count(), 3);
  assert.equal(fire(f.document, 'pointermove', pointer(94)).defaultPrevented, false);
  assert.equal(f.host.scrollLeft, 0);
  assert.equal(f.host.style.userSelect, 'text');
  assert.equal(fire(f.document, 'pointermove', pointer(93)).defaultPrevented, true);
  assert.equal(f.host.scrollLeft, 7);
  assert.equal(f.host.style.userSelect, 'none');
  // An outside release still ends dragging; no pointer capture retargets normal child clicks.
  fire(f.document, 'pointerup', pointer(80));
  assert.equal(f.document.count(), 0);
  assert.equal(f.host.style.userSelect, 'text');
  assert.equal(fire(f.host, 'click', { detail: 0 }).defaultPrevented, false);
  assert.equal(fire(f.host, 'click', { detail: 1, pointerId: 8 }).defaultPrevented, false);
  assert.equal(fire(f.host, 'click', { detail: 1, pointerId: 7 }).defaultPrevented, true);
  assert.equal(fire(f.host, 'click', { detail: 1, pointerId: 7 }).defaultPrevented, false);
  f.session.dispose();
});

test('normal clicks, keyboard activation and native touch gestures remain untouched', () => {
  const f = fixture();
  for (const pointerType of ['touch', 'pen']) {
    fire(f.host, 'pointerdown', pointer(100, { pointerType }));
    assert.equal(f.document.count(), 0);
    assert.equal(fire(f.host, 'pointermove', pointer(50, { pointerType })).defaultPrevented, false);
  }
  fire(f.host, 'pointerdown', pointer(100, { button: 2 }));
  assert.equal(f.document.count(), 0);
  fire(f.host, 'pointerdown', pointer(100));
  fire(f.document, 'pointermove', pointer(106));
  fire(f.document, 'pointerup', pointer(106));
  assert.equal(fire(f.host, 'click', { detail: 1 }).defaultPrevented, false);
  assert.equal(fire(f.host, 'click', { detail: 0 }).defaultPrevented, false);
  f.session.dispose();
});

test('cancel, missing release clicks, new gestures and unmount cannot leave stale suppression or global listeners', async () => {
  const f = fixture();
  const drag = () => {
    fire(f.host, 'pointerdown', pointer(100));
    fire(f.document, 'pointermove', pointer(80));
  };
  drag();
  fire(f.document, 'pointercancel', pointer(80));
  assert.equal(f.document.count(), 0);
  assert.equal(f.host.style.userSelect, 'text');
  assert.equal(fire(f.host, 'click', { detail: 1 }).defaultPrevented, false);
  drag();
  fire(f.document, 'pointerup', pointer(80));
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(fire(f.host, 'click', { detail: 1 }).defaultPrevented, false);
  drag();
  fire(f.document, 'pointerup', pointer(80));
  fire(f.host, 'pointerdown', pointer(100));
  fire(f.document, 'pointerup', pointer(100));
  assert.equal(fire(f.host, 'click', { detail: 1 }).defaultPrevented, false);
  drag();
  f.session.dispose();
  assert.equal(f.host.count(), 0);
  assert.equal(f.document.count(), 0);
  assert.equal(f.host.style.userSelect, 'text');
  assert.equal(f.disconnected(), true);
});

test('query snapshots center the active reference, including initial/dynamic categories; static React wiring preserves navigation', () => {
  const categories = [{ id: 'a', name: 'Arte', slug: 'arte' }, { id: 'b', name: 'Comida', slug: 'comida' }];
  const centered: string[] = [];
  const options: ScrollIntoViewOptions[] = [];
  for (const query of ['category=arte', 'category=comida', 'category=arte', '']) {
    const active = resolveCatalogCategory(query, categories).id ?? 'all';
    centerCategory({ scrollIntoView: (value: ScrollIntoViewOptions) => { centered.push(active); options.push(value); } } as HTMLElement);
  }
  assert.deepEqual(centered, ['a', 'b', 'a', 'all']);
  assert.ok(options.every((value) => value.behavior === 'smooth' && value.inline === 'center' && value.block === 'nearest'));
  centerCategory(null);
  centerCategory({ scrollIntoView: (value: ScrollIntoViewOptions) => { options.push(value); } } as HTMLElement, true);
  assert.equal(options.at(-1)?.behavior, 'auto');
  const filter = readFileSync('../web/src/components/CategoryFilter.tsx', 'utf8');
  const widget = readFileSync('../web/src/components/HorizontalCategoryScroller.tsx', 'utf8');
  const catalog = readFileSync('../web/src/components/CatalogExplorer.tsx', 'utf8');
  assert.match(filter, /ref=\{active \? activeRef : undefined\}/);
  assert.match(filter, /activeId=\{selectedCategoryId\}/);
  assert.match(filter, /contentKey=\{JSON.stringify\(categories\)\}/);
  assert.match(filter, /onClick=\{\(\) => onSelectCategory/);
  assert.match(widget, /\[activeId, activeRef, contentKey, reduced\]/);
  assert.match(widget, /return \(\) => session.dispose\(\)/);
  assert.match(widget, /observer|bindCategoryScroller/);
  assert.match(widget, /pointer-events-none/);
  assert.match(widget, /pointer-events-auto/);
  assert.match(widget, /left-0 justify-start bg-gradient-to-r/);
  assert.match(widget, /right-0 justify-end bg-gradient-to-l/);
  assert.match(catalog, /selectedCategoryId=\{selectedCategory\}/);
  assert.match(catalog, /window.history.pushState/);
});
