import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AuthLoading } from './AuthLoading';

test('desktop skeleton renders an accessible noninteractive two-action placeholder', () => {
  const html = renderToStaticMarkup(createElement(AuthLoading));
  assert.match(html, /role="status"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /Cargando sesión…/);
  assert.equal((html.match(/aria-hidden="true"/g) ?? []).length, 2);
  assert.equal((html.match(/motion-safe:animate-pulse/g) ?? []).length, 2);
  assert.doesNotMatch(html, /<(a|button|input)\b|tabindex/);
  assert.match(html, /grid w-full/);
});

test('mobile skeleton reserves a profile row and two action rows, without public links', () => {
  const html = renderToStaticMarkup(createElement(AuthLoading, { mobile: true }));
  assert.equal((html.match(/aria-hidden="true"/g) ?? []).length, 3);
  assert.match(html, /h-14/);
  assert.equal((html.match(/h-10/g) ?? []).length, 2);
  assert.doesNotMatch(html, /href=|Iniciar sesión|Registrar Negocio/);
});

test('Navbar source keeps branding/nav outside auth branches and gates both action areas', () => {
  // Structural regression only: not a mounted interaction or measured layout test.
  const source = readFileSync(join(process.cwd(), '../web/src/components/Navbar.tsx'), 'utf8');
  assert.equal((source.match(/\{isLoading \? \(/g) ?? []).length, 2);
  assert.match(source, /<AuthLoading \/>/);
  assert.match(source, /<AuthLoading mobile \/>/);
  assert.ok(source.indexOf('Plataforma<span') < source.indexOf('{isLoading ? ('));
  assert.ok(source.indexOf('aria-label="Navegación principal"') < source.indexOf('{isLoading ? ('));
  assert.match(source, /h-12 w-\[19rem\] lg:w-\[21rem\] shrink-0/);
  assert.match(source, /min-h-\[11rem\]/);
  assert.match(source, /max-w-\[120px\] truncate/);
  assert.match(source, /aria-label=\{mobileMenuOpen \|\| isLoggingOut \? 'Cerrar menú' : 'Abrir menú'\}/);
});
