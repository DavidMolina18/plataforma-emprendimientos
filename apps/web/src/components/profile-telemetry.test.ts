import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recordProfileVisit } from './profile-telemetry';
import type { TelemetryEvent } from '../lib/telemetry';
import { readFileSync } from 'node:fs';

test('visit ref suppresses replay, chooses mutually exclusive event and permits new visits', () => {
  const events: TelemetryEvent[] = [];
  const send = (event: TelemetryEvent) => { events.push(event); };
  const guard = { current: null as string | null };
  recordProfileVisit(guard, 'one', 'qr', send);
  recordProfileVisit(guard, 'one', 'qr', send); // setup -> cleanup -> setup, same mounted ref
  recordProfileVisit(guard, 'one', null, send);
  recordProfileVisit(guard, 'two', 'QR', send);
  recordProfileVisit({ current: null }, 'one', 'qr', send); // real remount/next visit
  assert.deepEqual(events.map(({ eventType, source }) => [eventType, source]),
    [['qr_scan', 'qr'], ['profile_view', 'web'], ['profile_view', 'web'], ['qr_scan', 'qr']]);
  const source = readFileSync(new URL('./ProfileTelemetry.tsx', import.meta.url), 'utf8');
  assert.match(source, /useRef<string \| null>\(null\)/);
  assert.match(source, /recordProfileVisit\(recorded, businessId, referral\)/);
});
