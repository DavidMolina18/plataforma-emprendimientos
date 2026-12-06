import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { activateBookmark, BookmarkControl } from './BookmarkButton';
import { BusinessCard } from './BusinessCard';
import { BookmarkButton } from './BookmarkButton';
import Link from 'next/link';
import type { FavoritesValue } from '../context/FavoritesContext';
import { emptyFavorites } from '../context/favorites-operations';

test('favorites public contract exposes an async toggleFavorite without a toggle alias', async () => {
  const calls: string[] = [];
  const favorites: FavoritesValue = {
    ...emptyFavorites(), available: true, isFavorite: () => false,
    toggleFavorite: async (businessId) => { calls.push(businessId); },
    retry: async () => {},
  };
  const result: Promise<void> = favorites.toggleFavorite('one');
  await result;
  assert.deepEqual(calls, ['one']);
  assert.equal('toggle' in favorites, false);
});

test('bookmark activation suppresses navigation/bubbling and redirects unauthenticated users without saving', () => {
  const calls: string[] = [];
  activateBookmark({
    preventDefault: () => calls.push('prevent'), stopPropagation: () => calls.push('stop'),
  }, {
    blocked: () => false, authenticated: false, login: () => calls.push('/login'),
    toggle: async () => { calls.push('save'); },
  });
  assert.deepEqual(calls, ['prevent', 'stop', '/login']);
});

test('blocked pending/logout/restoration activation never redirects or toggles', () => {
  let calls = 0;
  activateBookmark({ preventDefault() {}, stopPropagation() {} }, {
    blocked: () => true, authenticated: true, login: () => calls++,
    toggle: async () => { calls++; },
  });
  assert.equal(calls, 0);
});

test('native button click handler activates the async toggle once, including keyboard-generated clicks', async () => {
  let toggles = 0;
  const control = BookmarkControl({
    name: 'Café', saved: false, pending: false, disabled: false,
    onClick: (event) => activateBookmark(event, {
      blocked: () => false, authenticated: true, login() {},
      toggle: async () => { toggles++; },
    }),
  });
  control.props.onClick({ preventDefault() {}, stopPropagation() {}, detail: 0 });
  assert.equal(toggles, 1);
  assert.equal(control.type, 'button');
  assert.equal(control.props.type, 'button');
});

test('selected and pending markup exposes pressed/busy/disabled and Spanish labels without nested links', () => {
  const html = renderToStaticMarkup(<BookmarkControl name="Café" saved pending disabled={false} onClick={() => {}} />);
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /disabled/);
  assert.match(html, /Quitar de guardados: Café/);
  assert.match(html, /text-electricCyan/);
  assert.doesNotMatch(html, /<a[\s>]/);
});

test('actual card element tree keeps bookmark outside the history Link', () => {
  const card = BusinessCard({ business: {
    id: 'one', name: 'One', slug: 'one', tagline: '', logo_image: null, cover_image: null,
  } });
  let bookmarks = 0;
  function walk(node: React.ReactNode, insideLink = false) {
    if (!React.isValidElement<{ children?: React.ReactNode }>(node)) return;
    if (node.type === BookmarkButton) { bookmarks++; assert.equal(insideLink, false); }
    React.Children.forEach(node.props.children, (child) => walk(child, insideLink || node.type === Link));
  }
  walk(card);
  assert.equal(bookmarks, 1);
});
