import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import Link from 'next/link';
import { renderToStaticMarkup } from 'react-dom/server';
import { BusinessCard } from './BusinessCard';
import { BookmarkButton } from './BookmarkButton';
import { BusinessHoursBadge, HoursPill } from './BusinessHours';
import { DirectionsMenu, DirectionsOptions } from './DirectionsMenu';
import { DropBadge } from './DropBadge';
import { WhatsAppAnchor, WhatsAppButton } from './WhatsAppButton';
import { evaluateBusinessHours } from '../lib/business-hours';
import type { CatalogBusiness } from '../types/business';

const business: CatalogBusiness = {
  id: 'one', slug: 'one', name: 'A very long business name',
  tagline: 'A long tagline that can use two lines without moving the actions',
  logo_image: null, cover_image: null, category: { id: 'food', name: 'Food', slug: 'food' },
  modality: 'PHYSICAL', latitude: 0, longitude: 0, whatsapp: '+573001234567',
  opening_hours: { mon: [{ open: '09:00', close: '11:00' }] },
};

type Element = React.ReactElement<{
  children?: React.ReactNode; className?: string; compact?: boolean; href?: string;
}>;
function elements(tree: React.ReactNode, predicate: (node: Element) => boolean): Element[] {
  if (!React.isValidElement<Element['props']>(tree)) return [];
  return [
    ...(predicate(tree) ? [tree] : []),
    ...React.Children.toArray(tree.props.children).flatMap((child) => elements(child, predicate)),
  ];
}
function parentOf(tree: React.ReactNode, type: unknown): Element {
  const parent = elements(tree, (node) =>
    React.Children.toArray(node.props.children).some((child) => React.isValidElement(child) && child.type === type))[0];
  assert.ok(parent);
  return parent;
}

test('actual card image has separate corner controls and a lower drop slot outside their strip', () => {
  const card = BusinessCard({ business });
  const bookmark = parentOf(card, BookmarkButton);
  const status = parentOf(card, BusinessHoursBadge);
  const drop = parentOf(card, DropBadge);
  assert.match(bookmark.props.className!, /absolute right-3 top-3/);
  assert.match(status.props.className!, /absolute left-3 top-3/);
  assert.equal(elements(status, (node) => node.type === BusinessHoursBadge)[0].props.compact, true);
  assert.match(drop.props.className!, /absolute inset-x-0 top-14/);
  const image = parentOf(card, Link);
  assert.equal(image.props.className, 'relative');
  for (const overlay of [bookmark, status]) {
    assert.ok(React.Children.toArray(image.props.children).some((child) =>
      React.isValidElement<Element['props']>(child) && child.props.className === overlay.props.className));
  }
});

test('actual card reserves equal text slots, truncates metadata, and has one nonwrapping bottom row', () => {
  for (const tagline of [business.tagline, 'Short', '']) {
    const card = BusinessCard({ business: { ...business, tagline } });
    assert.match(card.props.className, /flex h-full min-w-0 flex-col/);
    const category = elements(card, (node) => node.type === 'span' && node.props.children === 'Food')[0];
    assert.equal(category.props.className, 'truncate text-xs font-medium text-cyan-400/90');
    assert.doesNotMatch(category.props.className!, /border|rounded|bg-/);
    assert.match(elements(card, (node) => node.type === 'h3')[0].props.className!, /truncate/);
    const description = elements(card, (node) => node.type === 'p')[0];
    assert.match(description.props.className!, /min-h-\[2.5rem\] line-clamp-2 text-sm leading-5 text-zinc-400/);
    const footer = parentOf(card, DirectionsMenu);
    assert.match(footer.props.className!, /mt-auto pt-3 flex/);
    assert.match(footer.props.className!, /items-center gap-2/);
    assert.doesNotMatch(footer.props.className!, /flex-wrap|flex-col/);
    const contact = elements(footer, (node) => node.type === WhatsAppButton)[0];
    assert.match(contact.props.className!, /flex-1 justify-center/);
    assert.deepEqual(React.Children.toArray(footer.props.children)
      .filter(React.isValidElement).map((child) => child.type), [WhatsAppButton, DirectionsMenu]);
    const contactProps = contact.props as React.ComponentProps<typeof WhatsAppButton>;
    assert.equal(contactProps.businessId, business.id);
    assert.equal(contactProps.source, 'card');
    assert.equal(elements(footer, (node) => node.type === DirectionsMenu)[0].props.compact, true);
    assert.ok(elements(card, (node) => /flex-1 flex-col/.test(node.props.className ?? '')).length);
  }
});

test('optional real contacts and controls never nest in any history anchor, even without a tagline', () => {
  for (const [whatsapp, count] of [[undefined, 0], ['', 0], ['invalid', 0], [business.whatsapp, 1]] as const) {
    const card = BusinessCard({ business: { ...business, whatsapp, tagline: '' } });
    assert.equal(elements(card, (node) => node.type === WhatsAppButton).length, count);
    assert.match(parentOf(card, DirectionsMenu).props.className!, /min-h-\[3rem\]/);
    for (const link of elements(card, (node) => node.type === Link)) {
      assert.equal(link.props.href, '/emprendimientos/one');
      assert.equal(elements(link, (node) =>
        node.type === BookmarkButton || node.type === WhatsAppButton || node.type === DirectionsMenu
        || node.type === 'a' || node.type === 'button' || node.type === Link).length, 1);
    }
  }
  const contact = elements(BusinessCard({ business }), (node) => node.type === WhatsAppButton)[0];
  const anchor = WhatsAppAnchor(contact.props as React.ComponentProps<typeof WhatsAppButton>);
  assert.match(anchor.props.href, /^https:\/\/wa.me\/573001234567\?text=/);
  assert.match(anchor.props.className, /flex-1 justify-center/);
  const online = { ...business, whatsapp: undefined, modality: 'ONLINE' as const };
  const onlineCard = BusinessCard({ business: online });
  assert.equal(elements(onlineCard, (node) => node.type === WhatsAppButton).length, 0);
  assert.match(parentOf(onlineCard, DirectionsMenu).props.className!, /mt-auto.*min-h-\[3rem\]/);
  assert.equal(renderToStaticMarkup(<DirectionsMenu destination={online} compact />), '');
});

test('compact status has only open/closed text and blur; shared default keeps next transition details', () => {
  for (const [time, label, dot] of [
    ['2026-12-07T15:00:00Z', 'Abierto', 'bg-emerald-400'],
    ['2026-12-07T13:00:00Z', 'Cerrado', 'bg-zinc-400'],
  ]) {
    const evaluation = evaluateBusinessHours(business.opening_hours, new Date(time));
    const compact = renderToStaticMarkup(<HoursPill evaluation={evaluation} compact />);
    assert.match(compact, /bg-carbon\/70/);
    assert.match(compact, /backdrop-blur-md/);
    assert.ok(compact.includes(dot));
    assert.equal(compact.replace(/<[^>]*>/g, ''), label);
    assert.doesNotMatch(compact, /title=|Abre|Cierra|a\. m\./);
    const full = renderToStaticMarkup(<HoursPill evaluation={evaluation} />);
    assert.ok(full.includes(evaluation.badgeText));
    assert.notEqual(evaluation.badgeText, label);
  }
  assert.equal(renderToStaticMarkup(<HoursPill evaluation={evaluateBusinessHours(null)} compact />), '');
  assert.equal(renderToStaticMarkup(<BusinessHoursBadge business={business} compact />), '');
  const trigger = renderToStaticMarkup(<DirectionsMenu destination={business} compact />);
  assert.match(trigger, /aria-label="Ir ahora"/);
  assert.match(trigger, /aria-expanded="false"/);
  assert.match(trigger, /aria-hidden="true"/);
  assert.match(trigger, /lucide-navigation/);
  assert.doesNotMatch(trigger, /<a /);
  const options = renderToStaticMarkup(<DirectionsOptions id="card-directions" align="end"
    links={{ google: 'https://maps.example', waze: 'https://waze.example' }} close={() => {}} />);
  assert.match(options, /absolute right-0 top-full/);
  assert.equal((options.match(/rel="noopener noreferrer"/g) ?? []).length, 2);
});
