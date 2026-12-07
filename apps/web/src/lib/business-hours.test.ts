import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateBusinessHours as evaluate, formatHoursTime, openingHoursSchema, weekDays } from './business-hours';

const at = (hours: unknown, stamp = '2026-12-07T14:00:00Z') => evaluate(hours, new Date(stamp));
test('normal hours include opening and exclude closing, with ordered Spanish weekly rows', () => {
  const hours = { mon: [{ open: '09:00', close: '17:00' }] };
  assert.equal(at(hours).isOpen, true);
  assert.match(at(hours).badgeText, /Cierra hoy a las 5:00 p. m./);
  assert.equal(at(hours, '2026-12-07T22:00:00Z').isOpen, false);
  assert.match(at(hours, '2026-12-07T22:00:00Z').badgeText, /el lunes/);
  assert.deepEqual(at(hours).weekly.map((row) => row.day), weekDays);
  assert.equal(at(hours).weekly[0].isToday, true);
  assert.equal(at(hours).weekly[1].text, 'Cerrado');
});
test('split gaps and unsorted slots use next opening today', () => {
  const hours = { mon: [{ open: '14:00', close: '18:00' }, { open: '09:00', close: '12:00' }] };
  assert.match(at(hours, '2026-12-07T17:00:00Z').badgeText, /Abre hoy a las 2:00 p. m./);
  assert.equal(at(hours, '2026-12-07T19:00:00Z').isOpen, true);
});
test('overnight looks back to previous day, including Sunday to Monday, exclusive at 02:00', () => {
  const hours = { sun: [{ open: '18:00', close: '02:00' }] };
  assert.equal(at(hours, '2026-12-07T06:59:00Z').isOpen, true);
  assert.equal(at(hours, '2026-12-07T07:00:00Z').isOpen, false);
  assert.match(at(hours, '2026-12-07T00:00:00Z').badgeText, /Cierra mañana a las 2:00 a. m./);
  assert.match(at(hours).weekly[6].text, /\(\+1 día\)/);
});
test('overlap and touching slots close at the continuous span end, including cross-day spans', () => {
  assert.match(at({ mon: [{ open: '08:00', close: '12:00' }, { open: '11:00', close: '17:00' }] }).badgeText, /5:00 p. m./);
  assert.match(at({ sun: [{ open: '18:00', close: '10:00' }], mon: [{ open: '09:00', close: '12:00' }] }).badgeText, /12:00 p. m./);
  assert.match(at({ mon: [{ open: '08:00', close: '12:00' }, { open: '12:00', close: '17:00' }] }).badgeText, /5:00 p. m./);
});
test('unknown and malformed schedules never invent status; explicitly closed days remain configured', () => {
  for (const value of [undefined, null, {}, [], 'bad', { mon: null }, { mon: [{ open: '9:00', close: '12:00' }] },
    { mon: [{ open: '09:00', close: '09:00' }] }, { mon: [{ open: '24:00', close: '12:00' }] },
    { mon: Array(3).fill({ open: '09:00', close: '12:00' }) }]) {
    assert.equal(at(value).hasSchedule, false);
    assert.equal(at(value).isOpen, false);
  }
  assert.equal(at({ mon: [] }).hasSchedule, true);
  assert.equal(at(Object.fromEntries(weekDays.map((day) => [day, []]))).badgeText, 'Cerrado');
  assert.equal(at({ mon: [] }, 'invalid').isOpen, false);
  assert.deepEqual(openingHoursSchema.parse({ ignored: 1 }), {});
});
test('week wrap, tomorrow, midnight and noon labels use Bogota irrespective of host zone', () => {
  const original = process.env.TZ;
  try {
    for (const zone of ['UTC', 'Asia/Tokyo', 'America/Los_Angeles']) {
      process.env.TZ = zone;
      const hours = { mon: [{ open: '00:00', close: '12:00' }] };
      assert.equal(at(hours, '2026-12-07T05:00:00Z').isOpen, true);
      assert.match(at(hours, '2026-12-07T04:59:00Z').badgeText, /mañana a las 12:00 a. m./);
      assert.match(at(hours, '2026-12-07T17:00:00Z').badgeText, /el lunes/);
    }
  } finally {
    if (original === undefined) delete process.env.TZ; else process.env.TZ = original;
  }
  assert.equal(formatHoursTime('00:00'), '12:00 a. m.');
  assert.equal(formatHoursTime('12:00'), '12:00 p. m.');
});
test('continuous recurring week has no fabricated closing time', () => {
  const hours = Object.fromEntries(weekDays.map((key) => [key, [{ open: '00:00', close: '12:00' }, { open: '12:00', close: '00:00' }]]));
  assert.equal(at(hours).badgeText, 'Abierto ahora');
});
