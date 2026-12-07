import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createPeriodController } from './business-telemetry';
import { AnalyticsDayChart, DayTarget, DayTooltip, PeriodMetrics } from './BusinessAnalyticsPanel';
import type { AnalyticsDays, BusinessTelemetry } from '../lib/business-telemetry';

const report: BusinessTelemetry = { days: 30, summary: { totalViews: 26, totalQrScans: 4, totalWhatsappClicks: 9,
  totalDirectionsClicks: 3, conversionRate: 46.2 }, series: [
  { day: '2026-12-06', profile_views: 22, qr_scans: 4, whatsapp_clicks: 9, directions_clicks: 3 },
] };
function deferred() {
  let resolve!: (report: BusinessTelemetry) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<BusinessTelemetry>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
test('range request clears old data immediately, newest completion wins despite ignored abort', async () => {
  const requests: { days: AnalyticsDays; signal?: AbortSignal; task: ReturnType<typeof deferred> }[] = [];
  const c = createPeriodController({ businessId: 'one', token: 'token', allowed: () => true,
    read: async (id, days, token, signal) => {
      assert.equal(id, 'one'); assert.equal(token, 'token');
      const task = deferred(); requests.push({ days, signal, task }); return task.promise;
    } });
  const first = c.start();
  const next = c.select(7);
  assert.equal(requests[0].signal?.aborted, true);
  assert.deepEqual(c.getSnapshot(), { days: 7, loading: true, data: null, error: null });
  requests[1].task.resolve({ ...report, days: 7 }); await next;
  requests[0].task.resolve(report); await first;
  assert.equal(c.getSnapshot().data?.days, 7);
  const third = c.select(90);
  assert.equal(c.getSnapshot().data, null);
  requests[2].task.reject(new Error('offline')); await third;
  assert.equal(c.getSnapshot().days, 90);
  assert.equal(c.getSnapshot().data, null);
  assert.ok(c.getSnapshot().error);
});
test('ownership/logout loss, disposal and StrictMode restart cannot publish old private results', async () => {
  let allowed = true;
  const tasks: ReturnType<typeof deferred>[] = [];
  const c = createPeriodController({ businessId: 'one', token: 'old', allowed: () => allowed,
    read: () => { const t = deferred(); tasks.push(t); return t.promise; } });
  let notifications = 0;
  const unbind = c.subscribe(() => { notifications++; });
  const first = c.start();
  c.dispose();
  const second = c.start();
  tasks[0].resolve(report); await first;
  assert.equal(c.getSnapshot().data, null);
  allowed = false;
  tasks[1].resolve(report); await second;
  assert.equal(c.getSnapshot().data, null);
  assert.ok(c.getSnapshot().error);
  await c.select(7);
  assert.equal(tasks.length, 2);
  allowed = true;
  const retry = c.refresh();
  c.dispose();
  const count = notifications;
  tasks[2].reject(new Error('late')); await retry;
  assert.equal(notifications, count);
  unbind();
  const other = createPeriodController({ businessId: 'two', token: 'new', allowed: () => true,
    read: async (id, days, token) => { assert.equal(id, 'two'); assert.equal(token, 'new'); return { ...report, days }; } });
  assert.equal(other.getSnapshot().data, null);
  await other.start();
  assert.equal(other.getSnapshot().data?.summary.totalViews, 26);
});
test('four KPI cards include web/QR breakdown; accessible chart exposes original dates and exact day tooltip', () => {
  const metrics = renderToStaticMarkup(<PeriodMetrics data={report} />);
  assert.equal((metrics.match(/data-period-kpi/g) ?? []).length, 4);
  assert.match(metrics, /Web: 22 · QR: 4/);
  assert.match(metrics, /46.2%/);
  const chart = renderToStaticMarkup(<AnalyticsDayChart series={report.series} />);
  assert.match(chart, /2026-12-06/);
  assert.match(chart, /tabindex="0"/);
  assert.match(chart, /Ver tabla diaria/);
  const tooltip = renderToStaticMarkup(<DayTooltip row={report.series[0]} />);
  for (const value of ['Web: 22', 'QR: 4', 'WhatsApp: 9', 'Indicaciones: 3']) assert.match(tooltip, new RegExp(value));
  let selected = 0;
  const target = DayTarget({ row: report.series[0], x: 0, width: 20, select: () => { selected++; } });
  target.props.onFocus(); target.props.onMouseEnter();
  let prevented = false;
  target.props.onKeyDown({ key: 'Enter', preventDefault() { prevented = true; } });
  assert.equal(selected, 3); assert.equal(prevented, true);
  assert.match(renderToStaticMarkup(<AnalyticsDayChart series={[]} />), /Todavía no hay datos/);
});
