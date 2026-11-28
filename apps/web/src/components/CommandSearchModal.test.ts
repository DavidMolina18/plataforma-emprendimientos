import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SearchDialog } from './CommandSearchModal';
import { containSearchFocus, isSearchShortcut, nextSearchIndex } from './command-search-dialog';

test('shortcut is platform independent, rejects composition/alt, recognizes repeats for default suppression', () => {
  const base = { key: 'k', ctrlKey: true, metaKey: false, altKey: false, isComposing: false, repeat: false };
  assert.equal(isSearchShortcut(base), true);
  assert.equal(isSearchShortcut({ ...base, key: 'K', ctrlKey: false, metaKey: true }), true);
  assert.equal(isSearchShortcut({ ...base, repeat: true }), true);
  for (const patch of [{ ctrlKey: false }, { altKey: true }, { isComposing: true }, { key: 'x' }]) {
    assert.equal(isSearchShortcut({ ...base, ...patch }), false);
  }
});

test('flat selection wraps both directions, handles stale/empty indices', () => {
  assert.equal(nextSearchIndex(0, -1, 5), 4);
  assert.equal(nextSearchIndex(4, 1, 5), 0);
  assert.equal(nextSearchIndex(2, 1, 5), 3);
  assert.equal(nextSearchIndex(-1, 1, 5), 0);
  assert.equal(nextSearchIndex(9, -1, 5), 4);
  assert.equal(nextSearchIndex(0, 1, 0), -1);
});

test('focus adapter traps boundaries, escape/composition, restores overflow/focus and removes listeners', () => {
  // Contract fixtures test adapter behavior, not browser layout or native focus dispatch.
  const listeners = new Map<string, (event: never) => void>();
  let focused = '';
  let closed = 0;
  const element = (name: string) => ({
    hidden: false, isConnected: true, getClientRects: () => [1],
    focus: () => { focused = name; doc.activeElement = elements[name]!; },
  });
  const elements: Record<string, ReturnType<typeof element>> = {};
  const doc = {
    activeElement: null as ReturnType<typeof element> | null,
    body: { style: { overflow: 'scroll' } },
    addEventListener: (name: string, callback: (event: never) => void) => listeners.set(name, callback),
    removeEventListener: (name: string, callback: (event: never) => void) => {
      assert.equal(listeners.get(name), callback); listeners.delete(name);
    },
  };
  for (const name of ['previous', 'input', 'close', 'outside']) elements[name] = element(name);
  doc.activeElement = elements.previous!;
  const dialog = {
    querySelectorAll: () => [elements.input, elements.close],
    contains: (value: unknown) => value === elements.input || value === elements.close,
  };
  const release = containSearchFocus(dialog as unknown as HTMLElement, elements.input as unknown as HTMLElement,
    () => { closed++; }, doc as unknown as Document);
  assert.equal(focused, 'input');
  assert.equal(doc.body.style.overflow, 'hidden');
  function key(key: string, shiftKey = false, isComposing = false) {
    let prevented = false;
    listeners.get('keydown')!({ key, shiftKey, isComposing, defaultPrevented: false,
      preventDefault: () => { prevented = true; } } as never);
    return prevented;
  }
  assert.equal(key('Tab', true), true); assert.equal(focused, 'close');
  assert.equal(key('Tab'), true); assert.equal(focused, 'input');
  doc.activeElement = elements.outside!;
  listeners.get('focusin')!({ target: elements.outside } as never);
  assert.equal(focused, 'input');
  key('Escape', false, true); assert.equal(closed, 0);
  assert.equal(key('Escape'), true); assert.equal(closed, 1);
  release();
  assert.equal(doc.body.style.overflow, 'scroll');
  assert.equal(focused, 'previous');
  assert.equal(listeners.size, 0);
});

test('disconnected previous focus is not restored', () => {
  let restored = false;
  const previous = { isConnected: false, focus: () => { restored = true; } };
  const doc = { activeElement: previous, body: { style: { overflow: '' } }, addEventListener() {}, removeEventListener() {} };
  const input = { focus() {} };
  const release = containSearchFocus({} as HTMLElement, input as HTMLElement, () => {}, doc as unknown as Document);
  release();
  assert.equal(restored, false);
  assert.equal(doc.body.style.overflow, '');
});

test('explicit pre-mount return target survives input autofocus before effect setup', () => {
  let restored = '';
  const previous = { isConnected: true, focus: () => { restored = 'trigger'; } };
  const input = { isConnected: true, focus: () => { restored = 'input'; } };
  const doc = { activeElement: input, body: { style: { overflow: '' } }, addEventListener() {}, removeEventListener() {} };
  const release = containSearchFocus({} as HTMLElement, input as HTMLElement, () => {},
    doc as unknown as Document, previous as HTMLElement);
  release();
  assert.equal(restored, 'trigger');
});

test('SSR renders named modal/combobox/listbox, autofocus and exact DarkVoid contracts', () => {
  const html = renderToStaticMarkup(createElement(SearchDialog, {
    close() {}, navigate() {}, session: { current: null },
  }));
  assert.match(html, /role="dialog" aria-modal="true" aria-labelledby="([^"]+)"/);
  const title = /aria-labelledby="([^"]+)"/.exec(html)![1]!;
  assert.ok(html.includes(`id="${title}"`));
  assert.match(html, /Búsqueda global/);
  assert.match(html, /role="combobox"/);
  assert.match(html, /role="listbox"/);
  const list = /aria-controls="([^"]+)"/.exec(html)![1]!;
  assert.ok(html.includes(`id="${list}"`));
  assert.match(html, /autofocus=""/);
  assert.match(html, /Buscar emprendimientos, productos, historias o barrios\.\.\./);
  assert.match(html, /fixed inset-0 z-50 bg-deepInk\/80 backdrop-blur-md/);
  assert.match(html, /max-w-2xl w-full bg-carbon border border-slateVeil rounded-2xl shadow-2xl overflow-hidden/);
  assert.doesNotMatch(html, /aria-activedescendant=/);
  assert.match(html, /Cerrar búsqueda/);
});

test('controller/dialog wiring is public, global, guarded and independent of auth exits', () => {
  // Wiring evidence only: these assertions do not simulate a mounted UI.
  const source = readFileSync('../web/src/components/CommandSearchModal.tsx', 'utf8');
  const navbar = readFileSync('../web/src/components/Navbar.tsx', 'utf8');
  assert.equal((navbar.match(/<CommandSearchModal \/>/g) ?? []).length, 1);
  assert.ok(navbar.indexOf('<CommandSearchModal />') < navbar.indexOf('<AnimatePresence mode="wait"'));
  assert.match(source, /window\.addEventListener\('keydown', keydown\)/);
  assert.match(source, /window\.removeEventListener\('keydown', keydown\)/);
  assert.match(source, /event\.preventDefault\(\);\s+if \(!event\.repeat\) toggle\(\)/);
  assert.match(source, /createPortal\(/);
  assert.match(source, /document\.body/);
  assert.match(source, /\[pathname, query, close\]/);
  assert.match(source, /session\.current\?\.dispose\(\)/);
  assert.match(source, /previousFocus\.current = document\.activeElement/);
  assert.match(source, /event\.target === event\.currentTarget/);
  assert.match(source, /event\.nativeEvent\.isComposing/);
  assert.match(source, /event\.key === 'Enter' && !event\.repeat/);
  assert.match(source, /'Categorías', 'Emprendimientos'/);
  assert.match(source, /rememberSearch\(query/);
  assert.match(source, /clearRecent\(storage\)/);
  assert.match(source, /referrerPolicy="no-referrer"/);
  assert.match(source, /event\.currentTarget\.hidden = true/);
  assert.match(source, /mac \? '⌘K' : 'Ctrl K'/);
  assert.doesNotMatch(source, /AnimatePresence|Authorization|useAuth/);
});
