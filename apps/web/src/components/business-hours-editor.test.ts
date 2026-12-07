import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HoursEditorController, copyMonday, editHoursDay, createHoursEditor } from './business-hours-editor';
import { HoursEditorFields, BusinessHoursEditor } from './BusinessHoursEditor';
import { OwnerApiError } from '../lib/api';
import type { OpeningHours } from '../lib/business-hours';
import type { Business } from '../types/business';
import { selectOwnerSession } from './owner-session';

const hours: OpeningHours = { mon: [{ open: '08:00', close: '12:00' }] };
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

test('editing preserves loaded order, copies weekdays only, removes disabled invalid slots and resets null/object', async () => {
  const monday = { mon: [{ open: '17:00', close: '02:00' }, { open: '08:00', close: '12:00' }], sat: [] };
  const copied = copyMonday(monday)!;
  assert.deepEqual(copied.fri, monday.mon);
  assert.equal(copied.sun, undefined);
  assert.deepEqual(copied.sat, []);
  assert.notEqual(copied.tue, copied.mon);
  const writes: OpeningHours[] = [];
  const controller = new HoursEditorController(null, {
    write: async (value) => { writes.push(value); return { opening_hours: value }; },
    read: async () => ({ mon: [] }), confirmed() {},
  });
  controller.start();
  controller.edit(editHoursDay(null, 'mon', [{ open: '', close: '' }]));
  assert.equal(await controller.save(), false);
  assert.equal(writes.length, 0);
  controller.edit(editHoursDay(controller.getSnapshot().draft, 'mon', []));
  assert.equal(await controller.save(), true);
  assert.deepEqual(writes, [{ mon: [] }]);
  controller.edit(null);
  controller.reset();
  assert.deepEqual(controller.getSnapshot().draft, { mon: [] });
  controller.dispose();
  for (const initial of [null, {}]) {
    const session = new HoursEditorController(initial, { write: async () => ({ opening_hours: null }), read: async () => null, confirmed() {} });
    session.start(); session.edit(hours); session.reset();
    assert.deepEqual(session.getSnapshot().draft, initial);
    session.dispose();
  }
});

test('save is synchronously locked, publishes persisted values only, and reset follows confirmed response', async () => {
  const pending = deferred<{ opening_hours: OpeningHours }>();
  let writes = 0;
  const confirmed: OpeningHours[] = [];
  const controller = new HoursEditorController(hours, {
    write: () => { writes++; return pending.promise; },
    read: async () => ({ mon: [] }), confirmed: (value) => confirmed.push(value),
  });
  controller.start();
  const saving = controller.save();
  assert.equal(await controller.save(), false);
  controller.edit(null);
  assert.equal(writes, 1);
  assert.equal(controller.getSnapshot().notice, null);
  pending.resolve({ opening_hours: { mon: [] } });
  assert.equal(await saving, true);
  assert.deepEqual(confirmed, [{ mon: [] }, { mon: [] }]);
  assert.match(controller.getSnapshot().notice!, /guardado/);
  controller.edit(null); controller.reset();
  assert.deepEqual(controller.getSnapshot().draft, { mon: [] });
  controller.dispose();
});

test('explicit null clearing stays distinct from all closed and failed refresh stays truthfully saved', async () => {
  const confirmed: OpeningHours[] = [];
  const controller = new HoursEditorController(hours, {
    write: async (value) => ({ opening_hours: value }),
    read: async () => { throw new Error('offline'); }, confirmed: (value) => confirmed.push(value),
  });
  controller.start(); controller.edit(null);
  assert.equal(await controller.save(), true);
  assert.deepEqual(confirmed, [null]);
  assert.equal(controller.getSnapshot().loaded, null);
  assert.match(controller.getSnapshot().notice!, /guardado; no se pudo actualizar/);
  assert.equal(controller.getSnapshot().needsRefresh, true);
  assert.equal(await controller.save(), false);
  controller.dispose();
});

for (const status of [400, 401, 403, 404, 409, 422, 500, 502]) {
  test(`failed write ${status} never claims success and uncertain/identity outcomes block retry`, async () => {
    let writes = 0;
    const controller: HoursEditorController = new HoursEditorController(hours, {
      write: async () => { writes++; throw new OwnerApiError(status, 'Rejected'); },
      read: async () => hours, confirmed: () => assert.fail('unconfirmed publication'),
    });
    controller.start();
    assert.equal(await controller.save(), false);
    assert.equal(controller.getSnapshot().notice, null);
    const blocked = ![400, 422].includes(status);
    assert.equal(controller.getSnapshot().needsRefresh, blocked);
    await controller.save();
    assert.equal(writes, blocked ? 1 : 2);
    controller.dispose();
  });
}

test('network ambiguity requires explicit successful refresh before another write', async () => {
  let writes = 0;
  const controller = new HoursEditorController(hours, {
    write: async () => { writes++; throw new Error('connection lost'); },
    read: async () => ({ mon: [] }), confirmed() {},
  });
  controller.start(); await controller.save(); await controller.save();
  assert.equal(writes, 1);
  assert.equal(controller.getSnapshot().needsRefresh, true);
  await controller.refresh();
  assert.equal(controller.getSnapshot().needsRefresh, false);
  assert.deepEqual(controller.getSnapshot().loaded, { mon: [] });
  controller.dispose();
});

test('malformed success is ambiguous, never published', async () => {
  const controller = new HoursEditorController(hours, {
    write: async () => ({ opening_hours: { mon: [{ open: '25:00', close: '12:00' }] } }),
    read: async () => hours, confirmed: () => assert.fail('malformed publication'),
  });
  controller.start(); assert.equal(await controller.save(), false);
  assert.equal(controller.getSnapshot().needsRefresh, true);
  controller.dispose();
});

test('ignored-abort write and read cannot leak into a newer identity or replayed lifecycle', async () => {
  for (const operation of ['write', 'read'] as const) {
    const pending = deferred<OpeningHours>();
    let signal!: AbortSignal;
    let publications = 0;
    const controller: HoursEditorController = new HoursEditorController(hours, {
      write: async (_, abort) => { signal = abort; return { opening_hours: await pending.promise }; },
      read: async (abort) => { signal = abort; return pending.promise; },
      confirmed: () => { publications++; },
    });
    controller.start();
    const result = operation === 'write' ? controller.save() : controller.refresh();
    controller.dispose();
    assert.equal(signal.aborted, true);
    controller.start();
    pending.resolve(null); await result;
    assert.equal(publications, 0);
    assert.equal(controller.getSnapshot().notice, null);
    assert.deepEqual(controller.getSnapshot().draft, hours);
    assert.equal(controller.getSnapshot().needsRefresh, true);
    controller.dispose();
  }
  const first = selectOwnerSession(null, 'one', 'token-one', () => ({}));
  assert.notEqual(selectOwnerSession(first, 'one', 'token-two', () => ({})), first);
  assert.notEqual(selectOwnerSession(first, 'two', 'token-one', () => ({})), first);
});

test('identity-scoped refresh refuses another business and constructor makes no request', async () => {
  const original = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    return new Response(JSON.stringify({ success: true, data: null }), { status: 200 });
  };
  try {
    const controller = createHoursEditor('owned', 'token', null, () => assert.fail('wrong owner published'));
    assert.equal(requests, 0);
    controller.start(); await controller.refresh();
    assert.equal(requests, 1);
    assert.equal(controller.getSnapshot().needsRefresh, true);
    assert.match(controller.getSnapshot().error!, /activo cambió/);
    controller.dispose();
  } finally { globalThis.fetch = original; }
});

test('static editor has seven accessible toggles, split time inputs, explicit clear/reset and no token markup', () => {
  const state = { loaded: hours, draft: { ...hours, tue: [{ open: '09:00', close: '12:00' }, { open: '13:00', close: '18:00' }] },
    busy: false, needsRefresh: false, error: null, notice: null };
  const markup = renderToStaticMarkup(React.createElement(HoursEditorFields, { state, onChange() {} }));
  assert.equal((markup.match(/type="checkbox"/g) ?? []).length, 7);
  assert.equal((markup.match(/type="time"/g) ?? []).length, 6);
  assert.equal((markup.match(/Añadir franja/g) ?? []).length, 1);
  assert.match(markup, /Copiar lunes/);
  const editor = renderToStaticMarkup(React.createElement(BusinessHoursEditor, {
    business: { id: 'one', opening_hours: null } as Business, token: 'private-secret', onConfirmed() {},
  }));
  assert.match(editor, /Quitar horario/);
  assert.match(editor, /Restablecer/);
  assert.doesNotMatch(editor, /private-secret|Horario guardado/);
});
