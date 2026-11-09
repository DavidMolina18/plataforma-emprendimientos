import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AnimatePresence } from 'framer-motion';
import { authControlsMotion, AuthControlsTransition } from './AuthControlsTransition';

test('normal auth motion matches the exact requested contract; reduced motion removes travel and time', () => {
  assert.deepEqual(authControlsMotion(false), {
    initial: { opacity: 0, y: -6 }, animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: 6 }, transition: { duration: 0.25, ease: 'easeInOut' },
  });
  assert.deepEqual(authControlsMotion(true), {
    initial: { opacity: 0, y: 0 }, animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: 0 }, transition: { duration: 0, ease: 'easeInOut' },
  });
});

test('present transition renders accessible contents in a reserved slot', () => {
  const html = renderToStaticMarkup(createElement(AnimatePresence, { mode: 'wait', initial: false },
    createElement(AuthControlsTransition, { className: 'min-h-[11rem]', children: createElement('button', null, 'Test') }),
  ));
  assert.match(html, /min-h-\[11rem\]/);
  assert.match(html, /<button>Test<\/button>/);
  assert.doesNotMatch(html, / inert=|aria-hidden=/);
});

test('both Navbar auth slots use wait keys, distinct loading, and preserve reserved geometry', () => {
  // Source proof of wiring only, not measured layout or animation execution.
  const source = readFileSync(join(process.cwd(), '../web/src/components/Navbar.tsx'), 'utf8');
  assert.equal((source.match(/<AnimatePresence mode="wait" initial=\{false\}>/g) ?? []).length, 2);
  for (const key of ['user-menu', 'public-buttons', 'auth-loading']) {
    assert.equal((source.match(new RegExp(`key="${key}"`, 'g')) ?? []).length, 2);
  }
  assert.match(source, /h-12 w-\[19rem\] lg:w-\[21rem\] shrink-0/);
  assert.equal((source.match(/min-h-\[11rem\]/g) ?? []).length, 2);
  assert.match(source, /max-w-\[120px\] truncate/);
  assert.match(source, /duration: reducedMotion \? 0 : 0\.15/);
  assert.match(source, /duration: reducedMotion \? 0 : 0\.2/);
});

test('exiting auth controls become inert/hidden and the transition consumes reduced-motion preference', () => {
  // Browser focus and actual useIsPresent exit timing still require a mounted harness.
  const source = readFileSync(join(process.cwd(), '../web/src/components/AuthControlsTransition.tsx'), 'utf8');
  assert.match(source, /const present = useIsPresent\(\)/);
  assert.match(source, /inert=\{!present\}/);
  assert.match(source, /aria-hidden=\{!present \|\| undefined\}/);
  assert.match(source, /const reduced = useReducedMotion\(\)/);
  assert.match(source, /authControlsMotion\(Boolean\(reduced\)\)/);
});
