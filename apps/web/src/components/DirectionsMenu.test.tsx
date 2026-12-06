import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DirectionsMenu, DirectionsOptions } from './DirectionsMenu';
import { bindDirectionsDismissal } from './directions-dismissal';
import { BusinessCard } from './BusinessCard';
import Link from 'next/link';

test('menu markup has exact safe external anchors; disclosure starts closed and ONLINE has no action', () => {
  const links = { google: 'https://www.google.com/maps/dir/?api=1&destination=0,0', waze: 'https://waze.com/ul?ll=0,0&navigate=yes' };
  const html = renderToStaticMarkup(<DirectionsOptions id="directions" links={links} close={() => {}} />);
  assert.equal((html.match(/target="_blank"/g) ?? []).length, 2);
  assert.equal((html.match(/rel="noopener noreferrer"/g) ?? []).length, 2);
  assert.match(html, /Google Maps/);
  const trigger = renderToStaticMarkup(<DirectionsMenu destination={{ latitude: 0, longitude: 0 }} />);
  assert.match(trigger, /Ir ahora/);
  assert.match(trigger, /aria-expanded="false"/);
  assert.equal(renderToStaticMarkup(<DirectionsMenu destination={{ modality: 'ONLINE', address: 'Real' }} />), '');
});

test('capture Escape stops parent preview dismissal, restores trigger focus, and listeners clean up', () => {
  const host = new EventTarget();
  const closes: boolean[] = [];
  const unbind = bindDirectionsDismissal(host as unknown as Document, {
    contains: () => true, close: (restore) => closes.push(restore),
  });
  let parent = 0;
  host.addEventListener('keydown', () => parent++);
  const escape = new Event('keydown', { cancelable: true });
  Object.assign(escape, { key: 'Escape' });
  host.dispatchEvent(escape);
  assert.deepEqual(closes, [true]);
  assert.equal(parent, 0);
  assert.equal(escape.defaultPrevented, true);
  unbind();
  const afterCleanup = new Event('keydown');
  Object.assign(afterCleanup, { key: 'Escape' });
  host.dispatchEvent(afterCleanup);
  assert.equal(parent, 1);
  assert.deepEqual(closes, [true]);
});

test('inside interactions remain open; outside pointer/focus close without stealing focus or preventing navigation', () => {
  const host = new EventTarget();
  const closes: boolean[] = [];
  let inside = true;
  const unbind = bindDirectionsDismissal(host as unknown as Document, {
    contains: () => inside, close: (restore) => closes.push(restore),
  });
  host.dispatchEvent(new Event('pointerdown'));
  assert.deepEqual(closes, []);
  inside = false;
  const pointer = new Event('pointerdown', { cancelable: true });
  host.dispatchEvent(pointer);
  host.dispatchEvent(new Event('focusin'));
  assert.deepEqual(closes, [false, false]);
  assert.equal(pointer.defaultPrevented, false);
  unbind();
  host.dispatchEvent(new Event('focusin'));
  assert.equal(closes.length, 2);
});

test('actual public card tree keeps directions outside its history Link', () => {
  const card = BusinessCard({ business: {
    id: 'one', name: 'One', slug: 'one', tagline: '', logo_image: null, cover_image: null,
    modality: 'PHYSICAL', latitude: 0, longitude: 0,
  } });
  let count = 0;
  function walk(node: React.ReactNode, inLink = false) {
    if (!React.isValidElement<{ children?: React.ReactNode }>(node)) return;
    if (node.type === DirectionsMenu) { count++; assert.equal(inLink, false); }
    React.Children.forEach(node.props.children, (child) => walk(child, inLink || node.type === Link));
  }
  walk(card);
  assert.equal(count, 1);
});
