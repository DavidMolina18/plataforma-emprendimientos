import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchPeriodAnalytics, type BusinessTelemetry } from './business-telemetry';

export const report: BusinessTelemetry = {
  days: 30, summary: { totalViews: 26, totalQrScans: 4, totalWhatsappClicks: 9, totalDirectionsClicks: 3, conversionRate: 46.2 },
  series: [{ day: '2026-12-06', profile_views: 14, qr_scans: 3, whatsapp_clicks: 5, directions_clicks: 2 },
    { day: '2026-12-05', profile_views: 8, qr_scans: 1, whatsapp_clicks: 4, directions_clicks: 1 }],
};
test('period request uses explicit business, range, bearer/no-store and preserves server dates/order/summary', async () => {
  const signal = new AbortController().signal;
  const data = await fetchPeriodAnalytics('business/id', 30, 'token', signal, async (url, init) => {
    assert.match(String(url), /\/businesses\/business%2Fid\/analytics\?days=30$/);
    assert.equal(init?.cache, 'no-store');
    assert.equal(init?.signal, signal);
    assert.equal(init?.credentials, 'omit');
    assert.deepEqual(init?.headers, { Accept: 'application/json', Authorization: 'Bearer token' });
    return Response.json({ success: true, data: report });
  });
  assert.deepEqual(data, report);
});
test('missing/auth/transport/non-JSON/malformed/wrong-range errors never fabricate zeros', async () => {
  await assert.rejects(fetchPeriodAnalytics('id', 30, '', undefined, async () => { throw new Error('must not send'); }), /sesión/);
  for (const status of [401, 403, 404, 500]) {
    await assert.rejects(fetchPeriodAnalytics('id', 30, 'token', undefined, async () => new Response('', { status })));
  }
  for (const value of [null, {}, { ...report, days: 7 }, { ...report, series: null },
    { ...report, summary: { ...report.summary, totalViews: -1 } },
    { ...report, series: [{ ...report.series[0], qr_scans: '3' }] }]) {
    await assert.rejects(fetchPeriodAnalytics('id', 30, 'token', undefined, async () => Response.json({ success: true, data: value })));
  }
  await assert.rejects(fetchPeriodAnalytics('id', 30, 'token', undefined, async () => new Response('bad')));
  await assert.rejects(fetchPeriodAnalytics('id', 30, 'token', undefined, async () => { throw new Error('offline'); }), /offline/);
});
test('genuine zero/empty and conversion above100 remain valid', async () => {
  for (const value of [
    { ...report, series: [], summary: { totalViews: 0, totalQrScans: 0, totalWhatsappClicks: 0, totalDirectionsClicks: 0, conversionRate: 0 } },
    { ...report, summary: { ...report.summary, conversionRate: 250 } },
  ]) assert.deepEqual(await fetchPeriodAnalytics('id', 30, 'token', undefined, async () => Response.json({ success: true, data: value })), value);
});
