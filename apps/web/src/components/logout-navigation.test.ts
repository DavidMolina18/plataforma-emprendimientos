import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LogoutButton } from './LogoutButton';
import { isProtectedLogoutPath, performLogout, shouldRedirectToLogin } from './logout-navigation';
import { createAuthOperations } from '../context/auth-operations';

test('protected logout matching is segment-safe for roots, descendants and lookalikes', () => {
  for (const root of ['/dashboard', '/admin', '/emprendimientos/nuevo']) {
    assert.equal(isProtectedLogoutPath(root), true);
    assert.equal(isProtectedLogoutPath(`${root}/child`), true);
    assert.equal(isProtectedLogoutPath(`${root}-other`), false);
  }
  for (const path of ['/', '/categorias', '/login', '/administrator', '/emprendimientos/a-business']) {
    assert.equal(isProtectedLogoutPath(path), false);
  }
});

test('both button variants expose disabled cyan pending status with reduced-motion-safe spinner', () => {
  for (const mobile of [false, true]) {
    const pending = renderToStaticMarkup(createElement(LogoutButton, { pending: true, mobile, onClick() {} }));
    assert.match(pending, /disabled=""/);
    assert.match(pending, /aria-busy="true"/);
    assert.match(pending, /role="status"/);
    assert.match(pending, /Cerrando sesión\.\.\./);
    assert.match(pending, /text-electricCyan/);
    assert.match(pending, /motion-safe:animate-spin/);
    assert.match(pending, /disabled:opacity-70/);
    const idle = renderToStaticMarkup(createElement(LogoutButton, { pending: false, mobile, onClick() {} }));
    assert.doesNotMatch(idle, /disabled=""|role="status"|motion-safe:animate-spin/);
    assert.match(idle, /Cerrar sesión/);
  }
});

function fixture() {
  let path = '/dashboard';
  let mounted = true;
  const pending: boolean[] = [];
  const navigations: string[] = [];
  const state = { isLoading: true, user: null as unknown, token: null as string | null };
  const auth = createAuthOperations({
    apiBase: 'http://local.invalid',
    storage: () => ({ getItem: () => null, setItem() {}, removeItem() {} }),
    fetch: async () => new Response(JSON.stringify({ success: true, data: {
      accessToken: 'new', user: { id: '1', name: 'Test', email: 'test@example.test', role: 'USER' },
    } })),
    update: (update) => Object.assign(state, update),
  });
  const options = {
    ...auth, lock: { current: false }, isMounted: () => mounted,
    setPending: (value: boolean) => pending.push(value), getPath: () => path,
    replace: (value: string) => navigations.push(value),
  };
  return { auth, state, options, pending, navigations,
    setPath: (value: string) => { path = value; }, unmount: () => { mounted = false; } };
}

test('shared action locks synchronously, awaits logout, then holds guard handoff through route commit', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const f = fixture();
  await f.auth.login('email', 'password');
  const first = performLogout(f.options);
  const duplicate = performLogout(f.options);
  assert.equal(f.options.lock.current, true);
  assert.deepEqual(f.pending, [true]);
  t.mock.timers.tick(599);
  assert.deepEqual(f.navigations, []);
  assert.equal(f.state.token, 'new');
  t.mock.timers.tick(1);
  // Guard sees the same phase even before the awaiting UI continuation runs.
  assert.equal(shouldRedirectToLogin(false, false, f.auth.getLogoutPhase()), false);
  await Promise.all([first, duplicate]);
  assert.deepEqual(f.navigations, ['/']);
  assert.deepEqual(f.pending, [true, false]);
  assert.equal(f.auth.getLogoutPhase(), 'complete');
  f.auth.acknowledgeLogout(); // Navbar observes the committed pathname.
  assert.equal(shouldRedirectToLogin(false, false, f.auth.getLogoutPhase()), true);
});

test('completion uses current route, leaving public locations in place', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const [start, end, expected] of [
    ['/dashboard', '/categorias', []],
    ['/categorias', '/admin/moderation', ['/']],
    ['/dashboard', '/dashboard-other', []],
  ] as const) {
    const f = fixture();
    f.setPath(start);
    const action = performLogout(f.options);
    f.setPath(end);
    t.mock.timers.tick(600);
    await action;
    assert.deepEqual(f.navigations, expected);
    if (!expected.length) assert.equal(f.auth.getLogoutPhase(), 'idle');
  }
});

test('supersession, disposal, unmount and post-resolution supersession never navigate', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const reason of ['login', 'dispose', 'unmount', 'resolved-then-login']) {
    const f = fixture();
    const action = performLogout(f.options);
    if (reason === 'login') await f.auth.login('email', 'password');
    if (reason === 'dispose') f.auth.dispose();
    if (reason === 'unmount') f.unmount();
    t.mock.timers.tick(600);
    if (reason === 'resolved-then-login') {
      // start() invalidates completed handoff synchronously, before either await resumes.
      const login = f.auth.login('email', 'password');
      await login;
    }
    await action;
    assert.deepEqual(f.navigations, []);
    assert.equal(f.options.lock.current, false);
    assert.deepEqual(f.pending, reason === 'unmount' ? [true] : [true, false]);
  }
});

test('ordinary dashboard guarding is unchanged outside an intentional logout handoff', () => {
  assert.equal(shouldRedirectToLogin(false, false, 'idle'), true);
  assert.equal(shouldRedirectToLogin(true, false, 'idle'), false);
  assert.equal(shouldRedirectToLogin(false, true, 'idle'), false);
  assert.equal(shouldRedirectToLogin(false, false, 'pending'), false);
  assert.equal(shouldRedirectToLogin(false, false, 'complete'), false);
});

test('Navbar wires one action to both surfaces and preserves pending feedback on dismissal', () => {
  // Structural wiring proof only; no mounted browser interaction is exercised.
  const source = readFileSync(join(process.cwd(), '../web/src/components/Navbar.tsx'), 'utf8');
  assert.equal((source.match(/onClick=\{handleLogout\}/g) ?? []).length, 2);
  assert.equal((source.match(/pending=\{isLoggingOut\}/g) ?? []).length, 2);
  assert.match(source, /getPath: \(\) => window\.location\.pathname/);
  assert.match(source, /profileDropdownOpen \|\| isLoggingOut/);
  assert.match(source, /mobileMenuOpen \|\| isLoggingOut/);
  assert.equal((source.match(/if \(logoutLock\.current\) return;/g) ?? []).length, 3);
  assert.match(source, /acknowledgeLogout\(\);/);
  assert.match(source, /if \(!isAuthenticated\) setProfileDropdownOpen\(false\)/);
  const guard = readFileSync(join(process.cwd(), '../web/src/app/dashboard/page.tsx'), 'utf8');
  assert.match(guard, /shouldRedirectToLogin\(isLoading, isAuthenticated, getLogoutPhase\(\)\)/);
  assert.match(guard, /router\.push\('\/login\?redirectTo=\/dashboard'\)/);
});
