import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trackTelemetry, type TelemetryTransport } from './telemetry';

const event = { businessId: 'one', eventType: 'profile_view', source: 'web' } as const;
test('accepted JSON Blob beacon sends exactly once and returns without waiting', async () => {
  let payload: Blob | undefined;
  let calls = 0;
  const result = trackTelemetry(event, {
    beacon: (url, body) => { assert.match(url, /\/api\/v1\/telemetry$/); payload = body; calls++; return true; },
    fetch: async () => { throw new Error('must not fall back'); },
  });
  assert.equal(result, undefined);
  assert.equal(calls, 1);
  assert.equal(payload?.type, 'application/json');
  assert.deepEqual(JSON.parse(await payload!.text()), { ...event, metadata: {} });
});
test('absent/refused/throwing beacon falls back once with JSON, no auth and keepalive', () => {
  for (const beacon of [undefined, () => false, () => { throw new Error('blocked'); }]) {
    let calls = 0;
    const transport: TelemetryTransport = {
      beacon, fetch: (_url, init) => {
        calls++;
        assert.equal(init?.method, 'POST');
        assert.equal(init?.keepalive, true);
        assert.equal(init?.credentials, 'omit');
        assert.deepEqual(init?.headers, { 'Content-Type': 'application/json' });
        assert.deepEqual(JSON.parse(String(init?.body)), { ...event, metadata: {} });
        return new Promise(() => {});
      },
    };
    assert.equal(trackTelemetry(event, transport), undefined);
    assert.equal(calls, 1);
  }
});
test('sync/rejected fetch and unserializable metadata never escape', async () => {
  for (const send of [() => { throw new Error('offline'); }, () => Promise.reject(new Error('offline'))]) {
    assert.doesNotThrow(() => trackTelemetry(event, { fetch: send }));
  }
  const cyclic: Record<string, unknown> = {};
  cyclic.self = cyclic;
  let called = false;
  trackTelemetry({ ...event, metadata: cyclic }, { fetch: async () => { called = true; return new Response(); } });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(called, false);
});
